import * as THREE from "three";

const flexion=[.23,1.33,2.58];
const lengths=[.038,.036,.034];
const up=new THREE.Vector3(0,1,0);
const back=new THREE.Vector3(0,0,1);
const clamp=THREE.MathUtils.clamp;
type Buttons=ReadonlyArray<Pick<GamepadButton,"value"|"pressed"|"touched">>;
const pressure=(button?:Buttons[number])=>clamp(button?.value || (button?.pressed?1:0),0,1);

/** Joint chains in palm coordinates. An open hand extends down -Z. The
 * opposing thumb travels across the face of the grip, toward the switches. */
class Fingers {
  private readonly segments=new THREE.InstancedMesh(
    new THREE.CapsuleGeometry(.01,.018,3,10),
    new THREE.MeshStandardMaterial({color:0x222938,metalness:.18,roughness:.57}),14);
  private readonly plates=new THREE.InstancedMesh(
    new THREE.SphereGeometry(1,10,6),
    new THREE.MeshStandardMaterial({color:0xd6dde3,metalness:.46,roughness:.27}),9);
  private readonly pose=new THREE.Object3D();
  private readonly start=new THREE.Vector3();
  private readonly end=new THREE.Vector3();
  private readonly axis=new THREE.Vector3();
  private readonly bend=[1,1,1,1,1];
  private readonly sign:number;
  private snapped=true;
  private initialized=false;

  constructor(group:THREE.Group,left:boolean){
    this.sign=left?1:-1;
    this.segments.name="finger-joints";this.plates.name="finger-guards";
    for(const mesh of [this.segments,this.plates]){
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled=false;
      group.add(mesh);
    }
    this.rebuild();
  }

  update(buttons:Buttons,held:boolean,dt:number){
    const index=pressure(buttons[0]),grip=pressure(buttons[1]);
    const thumb=Math.max(pressure(buttons[3]),pressure(buttons[4]),pressure(buttons[5]));
    const thumbRest=buttons[3]?.touched||buttons[4]?.touched||buttons[5]?.touched;
    const immediate=!this.initialized||held!==this.snapped;
    const mix=immediate?1:1-Math.exp(-32*Math.max(dt,0));
    let dirty=immediate;
    for(let i=0;i<5;i++){
      let target:number;
      if(i===4)target=thumb || (thumbRest ? .55 : held ? .38 : .1);
      else if(i===0)target=THREE.MathUtils.lerp(held ? .68 : buttons[0]?.touched ? .26 : .08,1,index);
      else target=THREE.MathUtils.lerp(held ? .87 : .12+i*.065,1,grip);
      const angle=this.bend[i]+(target-this.bend[i])*mix;
      const next=Math.abs(angle-target)<.001?target:angle;
      if(next!==this.bend[i])dirty=true;
      this.bend[i]=next;
    }
    this.initialized=true;this.snapped=held;
    if(dirty)this.rebuild();
  }

  private bone(x:number,y:number,z:number,r:number,guard:boolean){
    const p=this.pose;
    this.end.set(x,y,z);
    this.axis.subVectors(this.end,this.start);
    const length=this.axis.length();
    p.position.lerpVectors(this.start,this.end,.5);
    p.quaternion.setFromUnitVectors(up,this.axis.normalize());
    p.scale.set(r*100,(length+1.4*r)/.038,r*100);
    p.updateMatrix();
    this.segments.setMatrixAt(this.segments.count++,p.matrix);
    if(guard){
      p.position.x+=this.sign*this.axis.z*r*.8;
      p.position.z-=this.sign*this.axis.x*r*.8;
      p.scale.set(.78*r,length*.4,.78*r);
      p.updateMatrix();
      this.plates.setMatrixAt(this.plates.count++,p.matrix);
    }
    this.start.copy(this.end);
  }

  private rebuild(){
    const s=this.sign;
    this.segments.count=0;this.plates.count=0;
    for(let i=0;i<4;i++){
      const curl=this.bend[i],y=.033-i*.022;
      const spread=(1.5-i)*.004*(1-curl);
      const size=i===3 ? .92 : i===1 ? 1.035 : 1;
      this.start.set(-s*.042,y,-.004);
      for(let j=0;j<3;j++){
        const angle=flexion[j]*curl;
        const len=lengths[j]*size;
        this.bone(this.start.x+s*Math.sin(angle)*len,this.start.y+spread,
          this.start.z-Math.cos(angle)*len,(.0114-j*.0008)*size,j!==2);
      }
    }
    const t=this.bend[4];
    this.start.set(s*.008,.012,.044);
    this.bone(s*(.033+.007*t),.054-.028*t,.052,.016,false);
    this.bone(s*(.042+.022*t),.082-.067*t,.036-.009*t,.014,true);
    this.segments.instanceMatrix.needsUpdate=this.plates.instanceMatrix.needsUpdate=true;
  }
}

const rigs=new WeakMap<THREE.Group,Fingers>();
export function rigFingers(glove:THREE.Group,left:boolean){rigs.set(glove,new Fingers(glove,left));}
export function animateFingers(glove:THREE.Group,buttons:Buttons,held:boolean,dt:number){
  rigs.get(glove)?.update(buttons,held,dt);
}

/** Each frame uses rig-local data, not the last rendered world transforms.
 * The controller remains the authority on position and the wheel on steering.
 * In free flight, limit pitch relative to the forearm, retaining wrist roll. */
export class PilotArms extends THREE.InstancedMesh<THREE.LatheGeometry,THREE.MeshStandardMaterial>{
  private readonly pose=new THREE.Object3D();
  private readonly wrist=new THREE.Vector3();
  private readonly elbow=new THREE.Vector3();
  private readonly shoulder=new THREE.Vector3();
  private readonly axis=new THREE.Vector3();
  private readonly pole=new THREE.Vector3();
  private readonly offset=new THREE.Vector3();
  private readonly orientation=new THREE.Quaternion();
  private readonly correction=new THREE.Quaternion();
  private readonly neutral=new THREE.Quaternion();
  private readonly frame=new THREE.Matrix4();

  constructor(){
    const profile=[[0,-.09],[.041,-.065],[.046,0],[.048,.05],[.05,.09],[.05,.12],
      [.05,.14],[.05,.16],[.052,.22],[.052,.245],[.054,.26],[.053,.31],
      [.056,.36],[.062,.62],[.065,.85],[.064,.99],[.053,1.07],[0,1.12]];
    const geometry=new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),16);
    const colors=[];
    for(let i=0;i<geometry.attributes.position.count;i++){
      const row=i%profile.length,column=Math.floor(i/profile.length);
      const tint=new THREE.Color(row===4||row===5?0xd2dce2:row===9||row===10?0x657590:
        column%8===0?0x374152:0x171f31);
      colors.push(tint.r,tint.g,tint.b);
    }
    geometry.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
    super(geometry,new THREE.MeshStandardMaterial({vertexColors:true,metalness:.19,roughness:.53}),4);
    this.frustumCulled=false;
    this.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.count=0;
  }

  private link(a:THREE.Vector3,b:THREE.Vector3,width:number){
    this.axis.subVectors(b,a);
    const length=this.axis.length();
    if(length<.001)return;
    this.pose.position.copy(a);
    this.pose.scale.set(width,length,width);
    this.pose.quaternion.setFromUnitVectors(up,this.axis.normalize());
    this.pose.updateMatrix();
    this.setMatrixAt(this.count++,this.pose.matrix);
    this.instanceMatrix.needsUpdate=true;
  }

  follow(glove:THREE.Group,held:boolean,eyeHeight:number){
    const side=glove.userData.handedness==="left"?-1:1;
    const parent=glove.parent!;
    // Stop at this group's parent (the pilot rig), before the racing transform.
    this.frame.identity();
    for(let p:THREE.Object3D|null=parent;p&&p!==this.parent;p=p.parent){
      if(p.matrixAutoUpdate)p.updateMatrix();
      this.frame.premultiply(p.matrix);
    }
    this.shoulder.set(side*.202,eyeHeight-.205,.22);
    this.wrist.copy(glove.position).applyMatrix4(this.frame);
    this.orientation.setFromRotationMatrix(this.frame);
    if(!held){
      this.offset.subVectors(this.shoulder,this.wrist);
      // A relaxed hand normally points forward even if the handle is upright.
      this.offset.y=clamp(this.offset.y-.18,-.19,.19);
      this.offset.z=Math.max(.19,this.offset.z);
      this.offset.normalize().applyQuaternion(this.orientation.invert());
      this.correction.setFromUnitVectors(back,this.offset);
      const angle=this.correction.angleTo(this.neutral);
      glove.quaternion.copy(this.correction).slerp(this.neutral,Math.min(1,.31/Math.max(angle,.001)));
      this.orientation.invert().multiply(glove.quaternion);
    }
    this.wrist.add(this.offset.set(side*.026,-.009,.061).applyQuaternion(this.orientation));
    // Two-link IK. The outward/downward pole selects the natural elbow,
    // with a softer extension limit for pilots with a longer reach.
    this.axis.subVectors(this.wrist,this.shoulder);
    const reach=this.axis.length();
    if(reach<.02||reach>1.05)return;
    this.axis.normalize();
    this.pole.set(side*.53,-1,.08);
    this.pole.addScaledVector(this.axis,-this.pole.dot(this.axis));
    if(this.pole.lengthSq()<.0001)this.pole.crossVectors(this.axis,back);
    const mid=reach*.52;
    const depth=Math.min(.254,Math.sqrt(Math.max(0,.315**2-mid**2)));
    this.elbow.copy(this.shoulder).addScaledVector(this.axis,mid).addScaledVector(this.pole.normalize(),depth);
    this.link(this.wrist,this.elbow,1);
    this.link(this.shoulder,this.elbow,1.21);
  }
}
