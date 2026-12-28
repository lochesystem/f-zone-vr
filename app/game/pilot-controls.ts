import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Neutral cockpit pose, measured in the pilot rig rather than the animated cockpit.
export const PILOT_CABIN_LIFT=.1;
export const WHEEL_POSE={position:[0,.79,-.35],rotation:[-.18,0,0],radius:.235,maxAngle:.68} as const;
type Hand={id:number;position:THREE.Vector3;snap:number;tracked:boolean};
const wrap=(v:number)=>Math.atan2(Math.sin(v),Math.cos(v));
export class WheelGrip {
  angle=0;held=new Set<number>();
  private previous=new Map<number,boolean>();private anchors=new Map<number,{polar:number;travel:number;wheel:number}>();
  reset(){this.angle=0;this.held.clear();this.previous.clear();this.anchors.clear();}
  update(hands:Hand[],dt:number,enabled=true):number|null{
    if(!enabled){this.reset();for(const h of hands)this.previous.set(h.id,h.snap>.55);return null;}
    const ids=new Set(hands.map(h=>h.id));
    for(const id of this.held)if(!ids.has(id)){this.held.delete(id);this.anchors.delete(id);}
    for(const hand of hands){const pressed=hand.snap>(this.previous.get(hand.id)?.35:.65),fresh=pressed&&!this.previous.get(hand.id);this.previous.set(hand.id,pressed);
      const p=hand.position,theta=Math.atan2(p.y,p.x),radius=Math.hypot(p.x,p.y),near=Math.abs(radius-WHEEL_POSE.radius)<.16&&Math.abs(p.z)<.24;
      if(!hand.tracked){this.held.delete(hand.id);this.anchors.delete(hand.id);continue;}
      if(fresh&&this.held.has(hand.id)){this.held.delete(hand.id);this.anchors.delete(hand.id);continue;}
      if(!this.held.has(hand.id)){if(fresh&&near&&Math.abs(Math.cos(theta-this.angle))>.5){let reference=this.angle;if(this.held.size){reference=0;for(const id of this.held){const anchor=this.anchors.get(id)!;reference+=anchor.wheel+anchor.travel;}reference/=this.held.size;}this.held.add(hand.id);this.anchors.set(hand.id,{polar:theta,travel:0,wheel:reference});}continue;}
      const anchor=this.anchors.get(hand.id)!;
      // Integrate physical travel, never the clamped visual angle: overshooting a stop
      // must not move the neutral reference when the hands return.
      const delta=wrap(theta-anchor.polar);if(radius>.08&&Math.abs(delta)<.35)anchor.travel+=delta;
      else{anchor.travel=0;anchor.wheel=this.angle;}anchor.polar=theta;
    }
    if(this.held.size){
      let sum=0;for(const id of this.held){const anchor=this.anchors.get(id)!;sum+=anchor.wheel+anchor.travel;}
      const requested=sum/this.held.size;this.angle=Math.abs(requested)<1e-8?0:THREE.MathUtils.clamp(requested,-WHEEL_POSE.maxAngle,WHEEL_POSE.maxAngle);
      return this.angle===0?0:-this.angle/WHEEL_POSE.maxAngle;
    }
    this.angle*=Math.exp(-8*Math.max(0,dt));return null;
  }
}

/** The ship's animated yaw/roll and the yoke's rotation are output, never input. */
export function wheelInputFrame(rig:THREE.Object3D,mount:THREE.Object3D){rig.updateWorldMatrix(true,false);mount.updateMatrix();return new THREE.Matrix4().multiplyMatrices(rig.matrixWorld,mount.matrix);}

function batched(name:string,build:(add:(g:THREE.BufferGeometry,material:number,p:number[],r?:number[])=>void)=>void){
  const group=new THREE.Group();group.name=name;const batches:THREE.BufferGeometry[][]=[[],[],[]];
  const materials=[new THREE.MeshStandardMaterial({color:0x20282e,roughness:.8,metalness:.12}),new THREE.MeshStandardMaterial({color:0xc6ceca,roughness:.5,metalness:.3}),new THREE.MeshBasicMaterial({color:0xff4d2a,toneMapped:false})];
  build((g,index,p,r=[0,0,0])=>{const matrix=new THREE.Matrix4().compose(new THREE.Vector3(...p),new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)),new THREE.Vector3(1,1,1));const plain=g.index?g.toNonIndexed():g;plain.deleteAttribute('uv');plain.applyMatrix4(matrix);if(plain!==g)g.dispose();batches[index].push(plain);});
  batches.forEach((list,index)=>{if(!list.length){materials[index].dispose();return;}const geometry=mergeGeometries(list,false);list.forEach(g=>g.dispose());if(geometry)group.add(new THREE.Mesh(geometry,materials[index]));});return group;
}

function armorBox(w:number,h:number,d:number){const x=w/2,y=h/2,c=Math.min(.008,h*.2,w*.15),shape=new THREE.Shape();shape.moveTo(-x+c,-y);shape.lineTo(x-c,-y);shape.lineTo(x,-y+c);shape.lineTo(x,y-c);shape.lineTo(x-c,y);shape.lineTo(-x+c,y);shape.lineTo(-x,y-c);shape.lineTo(-x,-y+c);shape.closePath();const g=new THREE.ExtrudeGeometry(shape,{depth:d,bevelEnabled:true,bevelSegments:1,steps:1,bevelSize:.003,bevelThickness:.003});g.translate(0,0,-d/2);return g;}

/** Stylized controller-driven pilot glove, not optical finger tracking. */
export function createPilotGlove(left=false){const side=left?1:-1;const glove=batched(left?'pilot-glove-left':'pilot-glove-right',add=>{
  add(armorBox(.075,.044,.086),0,[0,0,-.02]);
  add(armorBox(.078,.013,.06),1,[0,.027,-.025]);
  add(armorBox(.071,.052,.04),0,[0,-.004,.044]);
  add(armorBox(.074,.009,.016),2,[0,.029,.042]);
  for(let i=0;i<4;i++){const x=(i-1.5)*.019;add(new THREE.CapsuleGeometry(.009,.031,3,6),0,[x,-.011,-.073],[Math.PI/2-.3,0,0]);add(new THREE.CapsuleGeometry(.009,.023,3,6),1,[x,-.034,-.065],[.25,0,0]);}
  add(new THREE.CapsuleGeometry(.014,.039,3,7),0,[side*.046,-.018,-.025],[.5,0,side*-.55]);
  add(armorBox(.017,.008,.021),2,[side*.017,.037,-.024]);
});glove.userData.baseHand=left?'left':'right';setPilotGloveHandedness(glove,left?'left':'right');return glove;}

/** Keep XR positions untouched: only mirror the shell to match the reported hand. */
export function setPilotGloveHandedness(glove:THREE.Group,hand:string){glove.scale.x=hand===glove.userData.baseHand?1:-1;glove.userData.handedness=hand;glove.name=`pilot-glove-${hand}`;}

export function mountPilotGlove(glove:THREE.Group,grip:THREE.Group,rotor:THREE.Group,snapped:boolean){
  const parent=snapped?rotor:grip;if(glove.parent!==parent)parent.add(glove);
  glove.position.set(snapped?(glove.userData.handedness==='left'?-.235:.235):0,0,snapped?.035:0);glove.quaternion.identity();
}

export function createPilotWheel(){const mount=new THREE.Group();mount.name='pilot-wheel-mount';mount.position.set(...WHEEL_POSE.position);mount.rotation.set(...WHEEL_POSE.rotation);
  const rotor=batched('pilot-wheel',add=>{add(new THREE.TorusGeometry(WHEEL_POSE.radius,.022,7,40,Math.PI*1.2),0,[0,0,0],[0,0,Math.PI*.9]);
    for(const side of [-1,1]){add(new THREE.BoxGeometry(.13,.045,.036),1,[side*.125,-.015,0],[0,0,side*.18]);add(new THREE.CapsuleGeometry(.032,.078,3,8),0,[side*.223,.005,.01]);add(new THREE.BoxGeometry(.025,.012,.012),2,[side*.226,.033,.039]);}
    add(new THREE.BoxGeometry(.105,.075,.05),0,[0,-.015,0]);add(new THREE.BoxGeometry(.027,.009,.007),2,[0,.006,.029]);add(new THREE.BoxGeometry(.025,.009,.007),1,[0,.035,.029]);
  });mount.add(rotor);return {mount,rotor};}

/** Ship-local cannon origin. No head or controller pose enters this calculation. */
export function shipCannonPose(matrix:THREE.Matrix4,side=1){const origin=new THREE.Vector3(side*.62,.48,-2.65).applyMatrix4(matrix);const direction=new THREE.Vector3(0,0,-1).transformDirection(matrix);return {origin,direction};}

export function createShipCannons(){const cannons=batched('ship-front-cannons',add=>{for(const side of [-1,1]){// Tie the muzzle to the shoulder even on the narrowest nose.
    add(armorBox(.17,.13,.46),0,[side*.62,.48,-2.37]);
    add(armorBox(.17,.14,1.02),0,[side*.53,.41,-1.86],[.14,-side*.22,0]);
    add(armorBox(.063,.023,.71),1,[side*.554,.49,-1.95],[.14,-side*.22,0]);
    add(new THREE.CylinderGeometry(.042,.055,.28,8),1,[side*.62,.48,-2.55],[Math.PI/2,0,0]);add(new THREE.BoxGeometry(.07,.012,.1),2,[side*.62,.553,-2.37]);}});
  for(const side of [-1,1]){const flash=new THREE.Mesh(new THREE.ConeGeometry(.09,.42,7,1,true),new THREE.MeshBasicMaterial({color:0xffcf91,transparent:true,opacity:.8,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));flash.name=side<0?'cannon-flash-left':'cannon-flash-right';flash.rotation.x=-Math.PI/2;flash.position.set(side*.62,.48,-2.8);flash.visible=false;cannons.add(flash);}return cannons;}
