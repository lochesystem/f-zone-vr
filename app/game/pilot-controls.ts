import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Neutral cockpit pose, measured in the pilot rig rather than the animated cockpit.
export const PILOT_CABIN_LIFT=.1;
export const WHEEL_POSE={position:[0,.86,-.39],rotation:[-.39,0,0],radius:.235,maxAngle:.68} as const;
type Hand={id:number;position:THREE.Vector3;snap:number;tracked:boolean;side?:number};
const wrap=(v:number)=>Math.atan2(Math.sin(v),Math.cos(v));
export function nearHandle(hand:Hand,angle:number){
  const {x,y,z}=hand.position;
  const side=hand.side??(x<0?-1:1);
  return hand.tracked&&Math.hypot(x-side*WHEEL_POSE.radius*Math.cos(angle),y-side*WHEEL_POSE.radius*Math.sin(angle))<.19&&Math.abs(z)<.23;
}
export class WheelGrip {
  private lastRequest=0;
  angle=0;held=new Set<number>();
  private previous=new Map<number,boolean>();private anchors=new Map<number,{polar:number;travel:number;wheel:number}>();
  disconnect(id:number){
    this.previous.delete(id);
    this.anchors.delete(id);
    if(this.held.delete(id)&&this.held.size===1){
      const remaining=this.anchors.get([...this.held][0])!;
      remaining.wheel=this.lastRequest-remaining.travel;
    }
  }
  reset(){this.angle=0;this.held.clear();this.previous.clear();this.anchors.clear();}
  update(hands:Hand[],_dt:number,enabled=true):number|null{
    if(!enabled){this.reset();for(const h of hands)this.previous.set(h.id,h.snap>.55);return null;}
    const before=new Set(this.held);
    const ids=new Set(hands.map(h=>h.id));
    for(const id of this.held)if(!ids.has(id)){this.held.delete(id);this.anchors.delete(id);}
    for(const hand of hands){const pressed=hand.snap>(this.previous.get(hand.id)?.35:.65),fresh=pressed&&!this.previous.get(hand.id);this.previous.set(hand.id,pressed);
      const p=hand.position,theta=Math.atan2(p.y,p.x),radius=Math.hypot(p.x,p.y),near=nearHandle(hand,this.angle);
      if(!hand.tracked){this.held.delete(hand.id);this.anchors.delete(hand.id);continue;}
      if(fresh&&this.held.has(hand.id)){this.held.delete(hand.id);this.anchors.delete(hand.id);continue;}
      if(!this.held.has(hand.id)){if(fresh&&near){let reference=this.angle;if(this.held.size){reference=0;for(const id of this.held){const anchor=this.anchors.get(id)!;reference+=anchor.wheel+anchor.travel;}reference/=this.held.size;}this.held.add(hand.id);this.anchors.set(hand.id,{polar:theta,travel:0,wheel:reference});}continue;}
      const anchor=this.anchors.get(hand.id)!;
      // Integrate physical travel, never the clamped visual angle: overshooting a stop
      // must not move the neutral reference when the hands return.
      const delta=wrap(theta-anchor.polar);if(radius>.08&&Math.abs(delta)<.35)anchor.travel+=delta;
      else{anchor.travel=0;anchor.wheel=this.angle;}anchor.polar=theta;
    }
    if(this.held.size){
      // If one hand leaves, keep the pair's last steering reference,
      // even if the two wrists had not turned by exactly the same amount.
      if(before.size===2&&this.held.size===1){
        const remaining=this.anchors.get([...this.held][0])!;
        remaining.wheel+=this.lastRequest-(remaining.wheel+remaining.travel);
      }
      let sum=0;for(const id of this.held){const anchor=this.anchors.get(id)!;sum+=anchor.wheel+anchor.travel;}
      const requested=sum/this.held.size;this.lastRequest=requested;this.angle=Math.abs(requested)<1e-8?0:THREE.MathUtils.clamp(requested,-WHEEL_POSE.maxAngle,WHEEL_POSE.maxAngle);
      return this.angle===0?0:-this.angle/WHEEL_POSE.maxAngle;
    }
    this.angle=0;return null;
  }
}

/** The ship's animated yaw/roll and the yoke's rotation are output, never input. */
export function wheelInputFrame(cabin:THREE.Object3D,mount:THREE.Object3D){
  cabin.updateMatrix();mount.updateMatrix();
  return new THREE.Matrix4().multiplyMatrices(cabin.matrix,mount.matrix);
}

/** Both branches share the pilot rig. Cancel that common ancestor instead of
 * sampling two world matrices that can belong to different XR frames. */
export function gripToWheel(origin:THREE.Object3D,cabin:THREE.Object3D,mount:THREE.Object3D){
  origin.updateMatrix();
  return wheelInputFrame(cabin,mount).invert().multiply(origin.matrix);
}

function batched(name:string,build:(add:(g:THREE.BufferGeometry,material:number,p:number[],r?:number[])=>void)=>void){
  const group=new THREE.Group();group.name=name;const batches:THREE.BufferGeometry[][]=[[],[],[]];
  const materials=[new THREE.MeshStandardMaterial({color:0x20282e,roughness:.8,metalness:.12}),new THREE.MeshStandardMaterial({color:0xc6ceca,roughness:.5,metalness:.3}),new THREE.MeshBasicMaterial({color:0xff4d2a,toneMapped:false})];
  build((g,index,p,r=[0,0,0])=>{const matrix=new THREE.Matrix4().compose(new THREE.Vector3(...p),new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)),new THREE.Vector3(1,1,1));const plain=g.index?g.toNonIndexed():g;plain.deleteAttribute('uv');plain.applyMatrix4(matrix);if(plain!==g)g.dispose();batches[index].push(plain);});
  batches.forEach((list,index)=>{if(!list.length){materials[index].dispose();return;}const geometry=mergeGeometries(list,false);list.forEach(g=>g.dispose());if(geometry)group.add(new THREE.Mesh(geometry,materials[index]));});return group;
}

function armorBox(w:number,h:number,d:number){const x=w/2,y=h/2,c=Math.min(.008,h*.2,w*.15),shape=new THREE.Shape();shape.moveTo(-x+c,-y);shape.lineTo(x-c,-y);shape.lineTo(x,-y+c);shape.lineTo(x,y-c);shape.lineTo(x-c,y);shape.lineTo(-x+c,y);shape.lineTo(-x,y-c);shape.lineTo(-x,-y+c);shape.closePath();const g=new THREE.ExtrudeGeometry(shape,{depth:d,bevelEnabled:true,bevelSegments:1,steps:1,bevelSize:.003,bevelThickness:.003});g.translate(0,0,-d/2);return g;}

/** A curled flight glove, built in grip space. The handle runs along local Y.
 * Mirror the shell only, never the controller or the tracking reference. */
export function createPilotGlove(left=false){
  const s=left?1:-1;
  const glove=batched('pilot-glove',add=>{
    const pad=(x:number,y:number,z:number,w:number,h:number,d:number,m=0,angle=0)=>{
      const g=new THREE.SphereGeometry(1,12,7);
      g.scale(w,h,d);add(g,m,[s*x,y,z],[0,s*angle,0]);
    };
    // Palm, metacarpals, layered dorsal plate and pressure suit gauntlet.
    pad(-.033,0,.013,.023,.053,.046);
    pad(-.021,-.004,.04,.035,.048,.033);
    add(armorBox(.016,.076,.044),1,[-s*.052,0,.016],[0,-s*.23,0]);
    for(let j=-1;j<=1;j++)add(armorBox(.007,.006,.022),0,[-s*.062,.016*j,.016],[0,-s*.23,.12*s]);
    for(const [z,r1,r2,length,m] of [[.068,.039,.046,.05,0],[.09,.048,.049,.012,1],[.102,.05,.05,.006,2],[.133,.049,.056,.056,0],[.16,.057,.057,.009,1]]){
      add(new THREE.CylinderGeometry(r2,r1,length,14),m,[-s*(.008+z*.31),-.008-z*.16,z],[1.72,0,s*.3]);
    }
    add(armorBox(.054,.012,.039),1,[-s*.05,.024,.13],[.16,-s*.3,0]);
    add(armorBox(.027,.004,.013),0,[-s*.05,.033,.13],[.16,-s*.3,0]);
    // Four independent curved fingers with articulated knuckle guards.
    for(let i=0;i<4;i++){
      const y=.033-i*.022,short=i===3?.005:0;
      const points=[[-.038,.006],[-.038,-.023],[-.016,-.041],[.013-short,-.039],[.033-short,-.017]];
      const path=new THREE.CatmullRomCurve3(points.map(([x,z])=>new THREE.Vector3(s*x,y,z)));
      add(new THREE.TubeGeometry(path,11,.0108-short*.2,7),0,[0,0,0]);
      pad(.032-short,y,-.017,.011,.01,.012);
      pad(-.042,y,-.018,.012,.0105,.016,1,-.2);
      pad(-.023,y,-.039,.014,.009,.007,1,-.43);
    }
    // Opposing thumb crosses the inside of the rim.
    pad(.02,.019,.038,.026,.024,.016,0,.43);
    pad(.048,.031,.014,.016,.016,.032,0,-.39);
    pad(.054,.033,-.009,.013,.014,.019,1,.2);
    pad(.043,.033,.028,.015,.017,.008,1,.52);
  });
  glove.userData.baseHand=left?'left':'right';
  setPilotGloveHandedness(glove,glove.userData.baseHand);
  return glove;
}

export function setPilotGloveHandedness(glove:THREE.Group,hand:string){
  glove.scale.x=hand===glove.userData.baseHand?1:-1;
  glove.userData.handedness=hand;glove.name='pilot-glove-'+hand;
}

export function mountPilotGlove(glove:THREE.Group,grip:THREE.Group,rotor:THREE.Group,snapped:boolean){
  const parent=snapped?rotor:grip;
  if(glove.parent!==parent)parent.add(glove);
  glove.position.set(snapped?(glove.userData.handedness==='left'?-1:1)*WHEEL_POSE.radius:0,0,0);
  glove.quaternion.identity();
}

// One telescoping sleeve per snapped glove. Work in the stationary mount's
// coordinates, keeping the forearms out of both tracking and steering input.
const pitchAxis=new THREE.Vector3(1,0,0);
const sleeveAxis=new THREE.Vector3(0,1,0);
const steeringAxis=new THREE.Vector3(0,0,1);
export class PilotSleeves extends THREE.InstancedMesh<THREE.LatheGeometry,THREE.MeshStandardMaterial>{
  private pose=new THREE.Object3D();
  private wrist=new THREE.Vector3();
  private elbow=new THREE.Vector3();
  constructor(){
    const profile=[[0,-.1],[.042,-.06],[.051,0],[.053,.08],[.05,.11],
      [.055,.14],[.052,.17],[.057,.2],[.06,.32],[.067,.61],[.07,.84],[.068,.92],[.056,1],[0,1.07]];
    const geometry=new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),16);
    const colors=[];
    for(let i=0;i<geometry.attributes.position.count;i++){
      const row=i%profile.length,column=Math.floor(i/profile.length);
      const tint=new THREE.Color(row===7||row===8?0x56627a:column%8===0?0x303848:0x151e2b);
      colors.push(tint.r,tint.g,tint.b);
    }
    geometry.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
    super(geometry,new THREE.MeshStandardMaterial({vertexColors:true,metalness:.18,roughness:.62}),2);
    this.frustumCulled=false;
    this.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.count=0;
  }
  follow(mount:THREE.Group,angle:number,side:number){
    this.wrist.set(side*(WHEEL_POSE.radius+.046),-.027,.126).applyAxisAngle(steeringAxis,angle);
    this.elbow.set(side*.356,.61,.14).sub(mount.position).applyAxisAngle(pitchAxis,-mount.rotation.x);
    this.pose.position.copy(this.wrist);
    const direction=this.elbow.sub(this.wrist);
    this.pose.scale.y=direction.length();
    this.pose.quaternion.setFromUnitVectors(sleeveAxis,direction.normalize());
    this.pose.updateMatrix();
    this.setMatrixAt(this.count++,this.pose.matrix);
    this.instanceMatrix.needsUpdate=true;
  }
}

/** Open-top race yoke leaves a sight line to the central telemetry panel. */
export function createPilotWheel(){
  const mount=new THREE.Group();mount.name='pilot-wheel-mount';
  mount.position.set(...WHEEL_POSE.position);mount.rotation.set(...WHEEL_POSE.rotation);
  const rotor=batched('pilot-wheel',add=>{
    const dial=(x:number,y:number,z:number,r:number,d:number,m:number,n=12)=>
      add(new THREE.CylinderGeometry(r,r,d,n),m,[x,y,z],[Math.PI/2,0,0]);
    // Recessed hub, splined boss, central arrow and index marks.
    dial(0,0,-.138,.046,.27,0);
    dial(0,0,-.008,.068,.055,0,8);
    dial(0,0,.023,.052,.011,1,8);
    dial(0,0,.031,.044,.009,0,8);
    add(new THREE.TorusGeometry(.036,.002,5,32),2,[0,0,.036]);
    for(const side of [-1,1]){
      const x=side*WHEEL_POSE.radius;
      add(armorBox(.011,.039,.006),2,[side*.01,0,.036],[0,0,side*.5]);
      // Lower carbon bridge, machined spokes and inlaid switches.
      const bridge=[[0,-.045],[.083,-.119],[.173,-.125],[.221,-.095],[.235,-.054]];
      const spline=new THREE.CatmullRomCurve3(bridge.map(([a,b])=>new THREE.Vector3(side*a,b,-.014)));
      add(new THREE.TubeGeometry(spline,16,.015,8),0,[0,0,0]);
      add(new THREE.TubeGeometry(spline,16,.003,5),2,[0,0,.014]);
      add(armorBox(.169,.053,.032),0,[side*.13,-.006,0],[0,0,side*.1]);
      add(armorBox(.129,.012,.012),1,[side*.126,-.025,.018],[0,0,side*.1]);
      add(armorBox(.055,.088,.025),0,[side*.176,.016,.005],[0,0,-side*.14]);
      for(let i=0;i<4;i++)add(armorBox(.007,.012,.005),i===3?1:2,[side*(.082+.015*i),.002,.018],[0,0,side*-.22]);
      for(const y of [-.004,.033]){
        dial(side*.174,y,.022,.015,.009,1);
        dial(side*.174,y,.029,.011,.008,y>0?2:0);
      }
      add(new THREE.CylinderGeometry(.029,.03,.178,16),0,[x,0,0]);
      for(let i=-4;i<=4;i++)add(new THREE.TorusGeometry(.029,.0016,4,16),0,[x,i*.014,0],[Math.PI/2,0,0]);
      for(const end of [-1,1]){
        add(new THREE.CylinderGeometry(.035,.035,.021,12),1,[x,end*.086,0]);
        add(new THREE.CylinderGeometry(.032,.032,.012,12),0,[x,end*.102,0]);
      }
    }
    add(armorBox(.012,.018,.01),2,[0,.054,.021]);
  });
  const targets=new THREE.InstancedMesh(new THREE.CylinderGeometry(.033,.033,.009,16),
    new THREE.MeshBasicMaterial({toneMapped:false}),2);
  for(const [index,side] of [-1,1].entries()){
    targets.setMatrixAt(index,new THREE.Matrix4().makeTranslation(side*WHEEL_POSE.radius,.071,0));
    targets.setColorAt(index,new THREE.Color(0x405367));
  }
  rotor.add(targets);
  const sleeves=new PilotSleeves();
  mount.add(rotor,sleeves);
  return {mount,rotor,targets,sleeves};
}

export function tintPilotGear(group:THREE.Group,accent:string){
  const light=group.children[2] as THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>;
  light.material.color.set(accent);
}

/** Apply the instantaneous command to the body, retaining simulated heading.
 * Camera and XR tracking space are deliberately outside both objects. */
const steeringPivot=new THREE.Vector3(...WHEEL_POSE.position);
export function poseVrCockpit(ship:THREE.Group,cockpit:THREE.Group,steer:number,heading:number){
  const yaw=-heading*.58-steer*.035,roll=-steer*.085;
  ship.rotation.set(0,yaw,roll);
  cockpit.rotation.copy(ship.rotation);
  // Keep the bearing at a fixed reach. The column, wheel mount and hull
  // share one pivot while the XR origin stays on its own branch of the rig.
  cockpit.position.copy(steeringPivot).applyQuaternion(ship.quaternion).negate().add(steeringPivot);
  ship.position.set(0,.02,.62).applyQuaternion(ship.quaternion).add(cockpit.position);
}

/** Ship-local cannon origin. No head or controller pose enters this calculation. */
export function shipCannonPose(matrix:THREE.Matrix4,side=1){const origin=new THREE.Vector3(side*.62,.48,-2.65).applyMatrix4(matrix);const direction=new THREE.Vector3(0,0,-1).transformDirection(matrix);return {origin,direction};}

export function createShipCannons(){const cannons=batched('ship-front-cannons',add=>{for(const side of [-1,1]){// Tie the muzzle to the shoulder even on the narrowest nose.
    add(armorBox(.17,.13,.46),0,[side*.62,.48,-2.37]);
    add(armorBox(.17,.14,1.02),0,[side*.53,.41,-1.86],[.14,-side*.22,0]);
    add(armorBox(.063,.023,.71),1,[side*.554,.49,-1.95],[.14,-side*.22,0]);
    add(new THREE.CylinderGeometry(.042,.055,.28,8),1,[side*.62,.48,-2.55],[Math.PI/2,0,0]);add(new THREE.BoxGeometry(.07,.012,.1),2,[side*.62,.553,-2.37]);}});
  for(const side of [-1,1]){const flash=new THREE.Mesh(new THREE.ConeGeometry(.09,.42,7,1,true),new THREE.MeshBasicMaterial({color:0xffcf91,transparent:true,opacity:.8,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));flash.name=side<0?'cannon-flash-left':'cannon-flash-right';flash.rotation.x=-Math.PI/2;flash.position.set(side*.62,.48,-2.8);flash.visible=false;cannons.add(flash);}return cannons;}
