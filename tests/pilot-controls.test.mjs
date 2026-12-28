import {animateFingers} from '../app/game/pilot-hands.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {PILOT_CABIN_LIFT,WheelGrip,WHEEL_POSE,shipCannonPose,createPilotGlove,createPilotWheel,createShipCannons,setPilotGloveHandedness,mountPilotGlove,wheelInputFrame,gripToWheel,nearHandle,poseVrCockpit} from '../app/game/pilot-controls.ts';
const hand=(id,angle=0,snap=1,tracked=true)=>({id,snap,tracked,position:new THREE.Vector3(WHEEL_POSE.radius*Math.cos(angle),WHEEL_POSE.radius*Math.sin(angle),0)});
test('click near the wheel snaps and another click releases, without holding the button',()=>{
 const w=new WheelGrip();const far=hand(0);far.position.z=.8;assert.equal(w.update([far],1/72),null);assert.equal(w.update([hand(0)],1/72),null,'held click cannot latch on arrival');w.update([hand(0,0,0)],1/72);assert.equal(w.update([hand(0)],1/72),0);assert.equal(w.held.size,1);assert.ok(w.update([hand(0,-.2,0)],1/72)>.25);assert.equal(w.held.size,1,'button release keeps snap');const drift=hand(0,-.2,0);drift.position.multiplyScalar(2);drift.position.z=.6;w.update([drift],1/72);assert.equal(w.held.size,1,'depth and radius drift do not detach');assert.equal(w.update([hand(0,-.2)],1/72),null,'second click detaches');
});
test('two hands snap together, transfer without a jump and saturate at the stop',()=>{
 const w=new WheelGrip();w.update([hand(0),hand(1,Math.PI)],1/90);const first=w.update([hand(0,-.2,0),hand(1,Math.PI-.2,0)],1/90);assert.ok(Math.abs(first-.2/WHEEL_POSE.maxAngle)<1e-9);const one=w.update([hand(0,-.2),hand(1,Math.PI-.2,0)],1/90);assert.ok(Math.abs(one-first)<1e-9);assert.deepEqual([...w.held],[1]);for(let a=.3;a<1;a+=.1)w.update([hand(1,Math.PI-a,0)],1/90);assert.equal(w.angle,-WHEEL_POSE.maxAngle);assert.equal(w.update([hand(1,Math.PI-1,0)],1/90),1);
});
test('tracking loss and menus release snap; discontinuous poses rebase without detaching',()=>{
 const w=new WheelGrip();w.update([hand(0)],.01);w.update([hand(0,-.2,0)],.01);assert.equal(w.update([hand(0,-.2,0,false)],.01),null);assert.equal(w.held.size,0);w.update([hand(0)],.01);const angle=w.angle;w.update([hand(0,1,0)],.01);assert.equal(w.angle,angle);assert.equal(w.held.size,1,'tracking jump does not make the wheel escape');assert.equal(w.update([hand(0,1)],.01,false),null);assert.equal(w.held.size,0);
});
test('hand shells keep thumbs inside and respect reversed XR connection order',()=>{
 for(const baseLeft of [true,false])for(const actual of ['left','right']){const glove=createPilotGlove(baseLeft);setPilotGloveHandedness(glove,actual);glove.updateMatrixWorld(true);
 const joints=glove.getObjectByName('finger-joints'),tip=new THREE.Matrix4();
 joints.getMatrixAt(13,tip);
 const center=new THREE.Vector3().setFromMatrixPosition(tip).applyMatrix4(joints.matrixWorld);
 assert.equal(Math.sign(center.x),actual==='left'?1:-1,'thumb points towards the other hand');const grip=new THREE.Group(),rotor=new THREE.Group();grip.position.set(actual==='left'?-.4:.4,1,-.5);grip.add(glove);mountPilotGlove(glove,grip,rotor,true);assert.equal(glove.parent,rotor);assert.equal(Math.sign(glove.position.x),actual==='left'?-1:1);grip.position.set(3,2,1);assert.equal(glove.parent,rotor,'physical grip drift cannot move snapped glove');mountPilotGlove(glove,grip,rotor,false);assert.equal(glove.parent,grip);assert.deepEqual(glove.position.toArray(),[0,0,0]);}
});
test('wheel produces the same angle at 72 and 120 Hz',()=>{
 const run=hz=>{const w=new WheelGrip();w.update([hand(0)],1/hz);for(let i=1;i<=hz;i++)w.update([hand(0,-.4*i/hz)],1/hz);return w.angle;};assert.ok(Math.abs(run(72)-run(120))<1e-9);
});
test('ship guns preserve forward direction through bank, scale and translated rooms',()=>{
 const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(.6,1.2,-.9));const matrix=new THREE.Matrix4().compose(new THREE.Vector3(21,9,-35),q,new THREE.Vector3(.72,.72,.72));const a=shipCannonPose(matrix,-1),b=shipCannonPose(matrix,1);const forward=new THREE.Vector3(0,0,-1).applyQuaternion(q);assert.ok(a.direction.distanceTo(forward)<1e-9);assert.ok(b.direction.distanceTo(forward)<1e-9);assert.ok(Math.abs(a.origin.distanceTo(b.origin)-1.24*.72)<1e-9);assert.ok(a.origin.clone().applyMatrix4(matrix.clone().invert()).distanceTo(new THREE.Vector3(-.62,.48,-2.65))<1e-9);
});
test('gloves and wheel stay small and batched, cannons are at the nose',()=>{
 for(const model of [createPilotGlove(),createPilotGlove(true),createPilotWheel().mount,createShipCannons()]){let meshes=0,triangles=0;model.traverse(o=>{if(o.isMesh){meshes++;const g=o.geometry;triangles+=(g.index?.count??g.attributes.position.count)/3;assert.ok([...g.attributes.position.array].every(Number.isFinite));}});assert.ok(meshes<=5);assert.ok(triangles<9000);}
 const wheel=createPilotWheel();assert.deepEqual(wheel.mount.position.toArray(),[...WHEEL_POSE.position]);assert.ok(createShipCannons().getObjectByName('cannon-flash-left'));
});

test('oversteering either stop returns to the original center, repeatedly with one or two hands',()=>{
 for(const count of [1,2])for(const direction of [-1,1]){const w=new WheelGrip();const poses=(angle,snap=0)=>Array.from({length:count},(_,id)=>hand(id,angle+id*Math.PI,snap));w.update(poses(0,1),1/72);for(let cycle=0;cycle<5;cycle++){for(let i=1;i<=28;i++)w.update(poses(direction*i*.05),1/72);assert.equal(w.angle,direction*WHEEL_POSE.maxAngle);for(let i=27;i>=0;i--)w.update(poses(direction*i*.05),1/72);assert.equal(w.angle,0,'physical neutral remains neutral after overshoot');assert.equal(w.held.size,count);}}
});
test('animated cockpit bank, yaw and shift cannot feed back into the steering input',()=>{
 const rig=new THREE.Group(),cockpit=new THREE.Group(),mount=createPilotWheel().mount,controller=new THREE.Object3D();rig.position.set(20,30,40);rig.rotation.set(.3,1.2,-.5);rig.add(cockpit,controller);cockpit.add(mount);rig.updateMatrixWorld(true);controller.position.set(.235,0,0).applyMatrix4(mount.matrix);controller.updateWorldMatrix(true,false);const world=controller.getWorldPosition(new THREE.Vector3()),before=world.clone().applyMatrix4(wheelInputFrame(rig,mount).invert());
 cockpit.rotation.set(.2,-.4,.6);cockpit.position.x=.055;mount.children[0].rotation.z=WHEEL_POSE.maxAngle;rig.updateMatrixWorld(true);const after=world.clone().applyMatrix4(wheelInputFrame(rig,mount).invert());assert.ok(before.distanceTo(after)<1e-9,'stationary controllers remain stationary in the input frame');assert.ok(after.distanceTo(new THREE.Vector3(.235,0,0))<1e-9);
});

test('changing hands at full lock preserves the unsaturated neutral reference',()=>{
 for(const addHand of [false,true]){const w=new WheelGrip();const poses=(a,oneClick=0,twoClick=0)=>[hand(0,a,oneClick),hand(1,a+Math.PI,twoClick)];w.update(poses(0,1,addHand?0:1),1/90);for(let i=1;i<=28;i++)w.update(poses(i*.05),1/90);w.update(poses(1.4,addHand?0:1,addHand?1:0),1/90);assert.equal(w.angle,WHEEL_POSE.maxAngle);for(let i=27;i>=0;i--)w.update(poses(i*.05),1/90);assert.equal(w.angle,0,'adding/removing a hand at the stop cannot redefine center');}
});

test('raising the complete cabin also raises the neutral wheel frame without moving the player',()=>{
 const rig=new THREE.Group(),player=new THREE.Object3D(),cabin=new THREE.Group(),cockpit=new THREE.Group(),wheel=createPilotWheel();player.position.set(0,1.28,.12);rig.add(player,cabin);cabin.add(cockpit);cockpit.add(wheel.mount);rig.updateMatrixWorld(true);const head=player.getWorldPosition(new THREE.Vector3()),before=wheel.mount.getWorldPosition(new THREE.Vector3());cabin.position.y=PILOT_CABIN_LIFT;rig.updateMatrixWorld(true);const after=wheel.mount.getWorldPosition(new THREE.Vector3());assert.ok(Math.abs(after.y-before.y-.1)<1e-9);assert.ok(player.getWorldPosition(new THREE.Vector3()).distanceTo(head)<1e-9);const grip=new THREE.Vector3(.235,0,0).applyMatrix4(wheelInputFrame(cabin,wheel.mount));assert.ok(grip.applyMatrix4(wheelInputFrame(cabin,wheel.mount).invert()).distanceTo(new THREE.Vector3(.235,0,0))<1e-9);cockpit.rotation.z=.13;assert.ok(wheelInputFrame(cabin,wheel.mount).elements.every(Number.isFinite));
});

test('first XR frame maps both grips without waiting for world matrix propagation',()=>{
 const rig=new THREE.Group(),origin=new THREE.Group(),cabin=new THREE.Group(),{mount}=createPilotWheel();
 rig.add(origin,cabin);cabin.add(mount);rig.updateMatrixWorld(true);
 rig.position.set(10,-15,45);rig.rotation.set(.6,2.1,.45);
 origin.position.set(-2,-.45,3.12);cabin.position.y=PILOT_CABIN_LIFT;
 const input=gripToWheel(origin,cabin,mount);
 const hands=[1,-1].map((side,id)=>({id,side,snap:1,tracked:true,
   position:new THREE.Vector3(2+side*.235,1.41,-3.51).applyMatrix4(input)}));
 for(const h of hands){
   assert.ok(h.position.distanceTo(new THREE.Vector3(.235*h.side,0,0))<1e-8);
   assert.ok(nearHandle(h,0));
   assert.ok(!nearHandle({...h,side:-h.side},0));
 }
 const wheel=new WheelGrip();
 assert.equal(wheel.update(hands,1/72),0);
 assert.equal(wheel.held.size,2);
});

test('uneven steering survives release or disconnection of one controller',()=>{
 for(const lost of [true,false]){
   const w=new WheelGrip();
   w.update([hand(0),hand(1,Math.PI)],1/90);
   const held=w.update([hand(0,.3,0),hand(1,Math.PI+.1,0)],1/90);
   if(lost)w.disconnect(0);
   const one=w.update(lost?[hand(1,Math.PI+.1,0)]:[hand(0,.3),hand(1,Math.PI+.1,0)],1/90);
   assert.ok(Math.abs(held-one)<1e-8);
   assert.ok(w.update([hand(1,Math.PI+.16,0)],1/90)<one);
 }
});

test('hull and panel follow a reversal on the same frame with a fixed steering center',()=>{
 const cabin=new THREE.Group(),ship=new THREE.Group(),cockpit=new THREE.Group(),{mount}=createPilotWheel();
 cabin.add(ship,cockpit,mount);ship.position.set(0,.02,.62);
 const center=mount.position.clone();
 for(const steer of [1,-1,0]){
   poseVrCockpit(ship,cockpit,steer,0);
   assert.ok(Math.abs(cockpit.rotation.z+steer*.085)<1e-8);
   assert.ok(cockpit.quaternion.angleTo(ship.quaternion)<1e-7);
   assert.ok(mount.position.equals(center));
 }
});
test('trigger, squeeze and thumb inputs move independent chains and release to rest',()=>{
 const glove=createPilotGlove(true),joints=glove.getObjectByName('finger-joints');
 const pose=(index,held=false)=>{
   const buttons=[];
   if(index!=null)buttons[index]={value:1};
   animateFingers(glove,buttons,held,1);
   return Array.from({length:14},(_,i)=>Array.from(joints.instanceMatrix.array.slice(i*16,i*16+16)));
 };
 const rest=pose();
 for(const [input,start,end] of [[0,0,3],[1,3,12],[3,12,14],[4,12,14],[5,12,14]]){
   const active=pose(input);
   active.forEach((m,i)=>assert.equal(m.some((v,j)=>v!==rest[i][j]),i>=start&&i<end));
   assert.deepEqual(pose(),rest);
 }
 const held=pose(null,true);
 assert.notDeepEqual(held,rest);
 assert.notDeepEqual(pose(0,true),held);
 assert.deepEqual(pose(),rest);
});
