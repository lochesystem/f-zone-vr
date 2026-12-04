import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {WheelGrip,WHEEL_POSE,shipCannonPose,createPilotGlove,createPilotWheel,createShipCannons} from '../app/game/pilot-controls.ts';
const hand=(id,angle=0,squeeze=1,tracked=true)=>({id,squeeze,tracked,position:new THREE.Vector3(WHEEL_POSE.radius*Math.cos(angle),WHEEL_POSE.radius*Math.sin(angle),0)});
test('wheel grabs only on a new squeeze near a side handle and releases to analog',()=>{
 const w=new WheelGrip();const far=hand(0);far.position.z=.5;assert.equal(w.update([far],1/72),null);assert.equal(w.update([hand(0)],1/72),null,'held button cannot latch on arrival');w.update([hand(0,0,0)],1/72);assert.equal(w.update([hand(0)],1/72),0);assert.equal(w.held.size,1);assert.ok(w.update([hand(0,-.2)],1/72)>.25);assert.equal(w.update([hand(0,-.2,0)],1/72),null);assert.equal(w.held.size,0);
});
test('two hands agree, transfer without a steering jump and saturate at the stop',()=>{
 const w=new WheelGrip();w.update([hand(0),hand(1,Math.PI)],1/90);const first=w.update([hand(0,-.2),hand(1,Math.PI-.2)],1/90);assert.ok(Math.abs(first-.2/WHEEL_POSE.maxAngle)<1e-9);const one=w.update([hand(0,-.2,0),hand(1,Math.PI-.2)],1/90);assert.equal(one,first);for(let a=.3;a<1;a+=.1)w.update([hand(1,Math.PI-a)],1/90);assert.equal(w.angle,-WHEEL_POSE.maxAngle);assert.equal(w.update([hand(1,Math.PI-1)],1/90),1);
});
test('tracking loss, menu reset and position discontinuities cannot leave steering latched',()=>{
 const w=new WheelGrip();w.update([hand(0)],.01);w.update([hand(0,-.2)],.01);assert.equal(w.update([hand(0,-.2,1,false)],.01),null);assert.equal(w.update([hand(0,-.2)],.01),null,'fresh press required after lost tracking');w.reset();w.update([hand(0)],.01);assert.equal(w.update([hand(0,1)],.01),null,'large pose jump rejected');w.update([hand(0,1,0)],.01);assert.equal(w.update([hand(0,1)],.01,false),null);assert.equal(w.held.size,0);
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
