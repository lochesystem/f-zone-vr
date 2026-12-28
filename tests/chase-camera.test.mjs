import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {ChaseCamera} from '../app/game/chase-camera.ts';
import {VrOrigin} from '../app/game/vr-origin.ts';

const origin=new THREE.Vector3();
const forward=new THREE.Vector3(0,1.1,-22);
test('external view keeps the complete ship below center and inside the frame',()=>{
  for(const aspect of [9/16,16/9]){
    const chase=new ChaseCamera();chase.camera.aspect=aspect;
    chase.update(origin,new THREE.Quaternion(),forward,160,true,0);
    chase.camera.updateMatrixWorld(true);
    const center=new THREE.Vector3(0,0,.62).project(chase.camera);
    assert.ok(center.y<0 && center.y>-.9);
    for(const x of [-2.5,2.5])for(const z of [-3,3]){
      const point=new THREE.Vector3(x,.5,z).project(chase.camera);
      assert.ok(Math.abs(point.x)<1 && Math.abs(point.y)<1 && point.z<1);
    }
  }
});
test('banked turns and loops use the track orientation without changing input poses',()=>{
  for(const roll of [0,Math.PI/2,Math.PI]){
    const chase=new ChaseCamera(),q=new THREE.Quaternion().setFromEuler(new THREE.Euler(.6,.4,roll));
    const position=new THREE.Vector3(20,40,60),ahead=forward.clone().applyQuaternion(q).add(position);
    const before=q.clone();chase.update(position,q,ahead,100,false,0);
    const local=chase.camera.position.clone().sub(position).applyQuaternion(q.clone().invert());
    assert.ok(local.z>=7 && local.z<9 && local.y>4.5);
    assert.ok(chase.camera.up.distanceTo(new THREE.Vector3(0,1,0).applyQuaternion(q))<1e-8);
    assert.deepEqual(q,before);
  }
});
test('speed and boost widen the view smoothly and reset snaps to a new race',()=>{
  const chase=new ChaseCamera(),q=new THREE.Quaternion();chase.update(origin,q,forward,0,false,0);
  const baseline=chase.camera.fov;chase.update(origin,q,forward,160,true,1/60);
  assert.ok(chase.camera.fov>baseline && chase.camera.fov<80);
  chase.reset();chase.update(new THREE.Vector3(500,0,0),q,new THREE.Vector3(500,1,-22),0,false,1/60);
  assert.equal(chase.camera.position.x,500);
});
test('screen updates leave the XR camera and calibrated origin untouched',()=>{
  const xr=new VrOrigin(),head=new THREE.PerspectiveCamera();xr.root.add(head);
  head.position.set(0,1.28,.12);xr.root.position.set(1,2,3);
  const pose=head.matrix.clone(),offset=xr.root.position.clone();
  const chase=new ChaseCamera();for(let i=0;i<60;i++)chase.update(new THREE.Vector3(i,0,0),new THREE.Quaternion(),forward,160,true,1/60);
  assert.deepEqual(head.matrix,pose);assert.deepEqual(xr.root.position,offset);
});

test('full boost cannot pull the camera away as the craft advances',()=>{
  for(const hz of [24,60,90]){
    const chase=new ChaseCamera();
    chase.camera.aspect=844/390;
    for(let i=0;i<2*hz;i++){
      const p=new THREE.Vector3(0,0,-160*i/hz);
      chase.update(p,new THREE.Quaternion(),forward.clone().add(p),160,true,1/hz);
      assert.ok(Math.abs(chase.camera.position.z-p.z-7.95)<1e-6);
      assert.equal(chase.camera.position.y,4.65);
      chase.camera.updateMatrixWorld(true);
      for(const x of [-2,2]){
        const screen=new THREE.Vector3(x,0,2.6).add(p).project(chase.camera);
        assert.ok(screen.y>-.76&&screen.y<0 && Math.abs(screen.x)<.55);
      }
    }
  }
});
