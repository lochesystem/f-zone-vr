import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createDuskSection,createDuskCity,createDuskRoadMaterial,CITY_GROUND_Y,clearsRoad,DUSK_SECTION} from '../app/game/helix-dusk.ts';
import {getTrackLayout,isGap} from '../app/game/track-data.ts';
const layout=getTrackLayout('helix-verge');
const curve=new THREE.CatmullRomCurve3(layout.points.map(p=>new THREE.Vector3(...p).multiplyScalar(layout.scale)),true,'centripetal');
function frame(p){const center=curve.getPointAt(p),forward=curve.getTangentAt(p),right=forward.clone().cross(new THREE.Vector3(0,1,0)).normalize(),up=right.clone().cross(forward).normalize();return {center,right,up,quaternion:new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right,up,forward.negate()))};}
test('reference viewing sector precedes the first jump and the finish does not mutate the route',()=>{
 const before=JSON.stringify(layout),root=createDuskSection(curve,layout,frame);
 assert.equal(JSON.stringify(layout),before);
 for(let i=0;i<=100;i++)assert.equal(isGap(DUSK_SECTION[0]+(DUSK_SECTION[1]-DUSK_SECTION[0])*i/100,layout),false);
 assert.ok(root.getObjectByName('Safe structural piers').count>0);
 root.traverse(o=>{if(o.geometry)for(const value of o.geometry.getAttribute('position').array)assert.ok(Number.isFinite(value));});
});
test('buildings and support columns avoid other road decks, including crossings',()=>{
 assert.equal(clearsRoad(curve,curve.getPointAt(.3),new THREE.Vector3(10,20,10)),false);
 const scenery=createDuskCity(curve),section=createDuskSection(curve,layout,frame),m=new THREE.Matrix4(),position=new THREE.Vector3(),q=new THREE.Quaternion(),scale=new THREE.Vector3();
 for(const [root,name,padding] of [[scenery,'Batched dusk towers',7],[section,'Safe structural piers',.6]]){
  const mesh=root.getObjectByName(name);assert.ok(mesh.count>0);
  for(let i=0;i<mesh.count;i++){mesh.getMatrixAt(i,m);m.decompose(position,q,scale);assert.ok(clearsRoad(curve,position,scale.clone().multiplyScalar(.5),padding,mesh.userData.progress?.[i]));}
 }
 assert.ok(scenery.children.length<11,'skyline must be batched for VR');
});

test('expanded fascia leaves both jumps open and road texture stays small and mipmapped',()=>{
 const root=createDuskSection(curve,layout,frame);root.updateMatrixWorld(true);
 const hull=root.getObjectByName('Segmented titanium fascia');
 for(const [start,end] of layout.gaps){const f=frame((start+end)/2);const ray=new THREE.Raycaster(f.center.clone().addScaledVector(f.up,5),f.up.clone().negate(),0,15);assert.equal(ray.intersectObject(hull).length,0);}
 const material=createDuskRoadMaterial();assert.equal(material.map.image.width,256);assert.equal(material.map.image.height,512);assert.equal(material.map.generateMipmaps,true);assert.equal(material.map.userData.helixOwned,true);material.map.dispose();material.dispose();
});

test('tower podiums connect to terrain and fit inside street blocks',()=>{
 const root=createDuskCity(curve),mesh=root.getObjectByName('Grounded tower podiums'),sidewalk=root.getObjectByName('Tower sidewalks'),matrix=new THREE.Matrix4(),position=new THREE.Vector3(),rotation=new THREE.Quaternion(),scale=new THREE.Vector3();
 assert.ok(mesh.count>0);assert.equal(mesh.count,sidewalk.count);
 for(let i=0;i<mesh.count;i++){mesh.getMatrixAt(i,matrix);matrix.decompose(position,rotation,scale);assert.ok(Math.abs(position.y-scale.y/2-CITY_GROUND_Y)<1e-5);assert.ok(position.y+scale.y/2>-18,'tower bottom must overlap its podium');assert.ok(scale.x<60&&scale.z<60);assert.ok(Math.abs(((position.x%80)+80)%80-40)<1e-5);}
 const ground=root.getObjectByName('Continuous city ground');assert.equal(ground.position.y,CITY_GROUND_Y);assert.equal(ground.material.map.repeat.x,60);
});
