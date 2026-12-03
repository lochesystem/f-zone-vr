import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from 'three';
import {createDuskSky,DUSK_SUN_DIRECTION,DUSK_PANORAMA_PATH} from '../app/game/helix-dusk.ts';

test('panorama is a small 2:1 JPEG bundled with the game',async()=>{
 const data=await readFile(new URL('../public/'+DUSK_PANORAMA_PATH,import.meta.url));assert.ok(data.length<250000);assert.equal(data.readUInt16BE(0),0xffd8);
 let width=0,height=0;
 for(let i=2;i<data.length-9;){if(data[i]!==255){i++;continue;}const marker=data[i+1],size=data.readUInt16BE(i+2);if([0xc0,0xc1,0xc2].includes(marker)){height=data.readUInt16BE(i+5);width=data.readUInt16BE(i+7);break;}i+=2+size;}
 assert.equal(width,2*height);assert.ok(width>=1500);
});
test('sky follows viewpoint translation without moving the scene or overriding head rotation',()=>{
 const sky=createDuskSky(false),scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera();scene.add(sky,camera);
 assert.equal(sky.material.depthWrite,false);assert.equal(sky.material.fog,false);assert.equal(sky.material.toneMapped,false);
 for(const position of [[0,1.28,0],[500,160,-230],[-350,70,400]]){
  camera.position.set(...position);camera.quaternion.setFromEuler(new THREE.Euler(.2,.8,.1));const rotation=camera.quaternion.clone();
  sky.onBeforeRender(null,scene,camera,null,null,null);
  assert.ok(sky.position.distanceTo(camera.position)<1e-8);assert.deepEqual(camera.quaternion.toArray(),rotation.toArray());
 }
 const sunAzimuth=new THREE.Vector3(1,0,0).applyAxisAngle(new THREE.Vector3(0,1,0),sky.rotation.y);
 const lightAzimuth=DUSK_SUN_DIRECTION.clone().setY(0).normalize();assert.ok(sunAzimuth.distanceTo(lightAzimuth)<1e-8);
 sky.geometry.dispose();sky.material.dispose();
});
