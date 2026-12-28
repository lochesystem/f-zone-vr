import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {SHIPS} from '../app/game/game-data.ts';
import {ASTRA_DISPLAYS} from '../app/game/astra-cabin.ts';
import {buildDeck} from '../app/game/flight-deck.ts';
import {PilotArms} from "../app/game/pilot-hands.ts";
import {createPilotGlove,mountPilotGlove,createPilotWheel,poseVrCockpit,WHEEL_POSE} from '../app/game/pilot-controls.ts';

const data=await readFile(new URL('../public/models/cockpit.glb',import.meta.url));
const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer,'');
const point=(...v)=>new THREE.Vector3(...v);

for(const ship of SHIPS)test(ship.name+' has a closed footwell, clear horizon and unobstructed display centres',()=>{
  const {cell,wheel}=buildDeck(scene,ship);
  cell.updateMatrixWorld(true);
  let triangles=0;
  for(const root of [cell,wheel])root.traverse(o=>{
    if(o.isMesh)triangles+=o.geometry.index.count/3;
  });
  assert.ok(triangles<15000);
  for(const x of [-.58,-.31,0,.33,.58])for(const z of [-1.18,-.7,-.32,.15,.54]){
    const ray=new THREE.Raycaster(point(x,1.18,z),point(0,-1,0),0,1.18);
    assert.ok(ray.intersectObject(cell,true).length,'floor '+[x,z]);
  }
  for(const x of [-.032,.032]){
    const eye=point(x,1.18,.12);
    assert.equal(new THREE.Raycaster(eye,point(0,0,-1)).intersectObject(cell,true).length,0);
    for(const spec of Object.values(ASTRA_DISPLAYS)){
      const v=point(...spec.position).sub(eye);
      const hits=new THREE.Raycaster(eye,v.clone().normalize(),0,v.length()-.001).intersectObject(cell,true);
      assert.equal(hits.length,0,'display '+spec.position);
    }
  }
});

test('steering spindle stays seated in its bearing through lock, yaw and reversal',()=>{
  const {mount,rotor}=createPilotWheel(),ship=new THREE.Group(),deck=new THREE.Group();
  const {cell,wheel}=buildDeck(scene,SHIPS[0]);
  deck.add(cell,mount);rotor.add(wheel);
  const pivot=point(...WHEEL_POSE.position);
  for(const steer of [-1,.3,0,1,-.6])for(const heading of [-.48,0,.48]){
    poseVrCockpit(ship,deck,steer,heading);
    rotor.rotation.z=-steer*WHEEL_POSE.maxAngle;
    deck.updateMatrixWorld(true);
    assert.ok(wheel.getWorldPosition(point()).distanceTo(pivot)<1e-8);
    const collar=point(0,0,-.12).applyEuler(mount.rotation).add(pivot);
    assert.ok(cell.localToWorld(collar).distanceTo(wheel.localToWorld(point(0,0,-.12)))<1e-8);
    assert.ok(ship.position.distanceTo(cell.localToWorld(point(0,.02,.62)))<1e-8);
  }
});

test('arms meet at the elbow and stay attached through snap, turns and release',()=>{
 for(const side of [-1,1]){
   const rig=new THREE.Group(),arms=new PilotArms(),{mount,rotor}=createPilotWheel();
   const grip=new THREE.Group(),glove=createPilotGlove(side<0);
   rig.add(arms,mount,grip);
   grip.position.set(side*.2,1.17,-.34);
   grip.rotation.x=1.1;
   const original=grip.quaternion.clone();
   mount.position.y+=.1;
   let last;
   for(const angle of [null,-.68,0,.68,null]){
     const held=angle!==null,height=held?1.28:1.5;
     rotor.rotation.z=angle??0;
     mountPilotGlove(glove,grip,rotor,held);
     arms.count=0;
     arms.follow(glove,held,height);
     rig.updateMatrixWorld(true);
     assert.equal(arms.count,2);
     const fore=new THREE.Matrix4(),upper=new THREE.Matrix4();
     arms.getMatrixAt(0,fore);
     arms.getMatrixAt(1,upper);
     const wrist=point(side*.026,-.009,.061).applyMatrix4(glove.matrixWorld);
     assert.ok(wrist.distanceTo(point().applyMatrix4(fore))<1e-6);
     const elbow=point(0,1,0).applyMatrix4(fore);
     assert.ok(elbow.distanceTo(point(0,1,0).applyMatrix4(upper))<1e-6);
     assert.ok(point().applyMatrix4(upper).distanceTo(point(side*.202,height-.205,.22))<1e-6);
     if(last)assert.ok(last.distanceTo(elbow)>.01);
     last=elbow;
     if(!held)assert.ok(Math.abs(point(0,0,-1).transformDirection(glove.matrixWorld).y)<.5);
     assert.ok(grip.quaternion.equals(original));
   }
 }
});
