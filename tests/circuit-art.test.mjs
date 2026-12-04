import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {CIRCUIT_ART,createCircuitSky,createCircuitRoadMaterial,createLavaSurfaceMaterial,createCircuitDistrict,createCircuitStructure,batchCircuitEnvironment} from '../app/game/circuit-art.ts';
import {getTrackLayout,isGap,magneticBank} from '../app/game/track-data.ts';
import {clearsRoad} from '../app/game/helix-dusk.ts';
const make=id=>{const layout=getTrackLayout(id),curve=new THREE.CatmullRomCurve3(layout.points.map(p=>new THREE.Vector3(...p).multiplyScalar(layout.scale)),true,'centripetal');return {layout,curve};};
for(const id of Object.keys(CIRCUIT_ART)){
 test(`${id}: buildings are grounded and their full equipment envelope clears the road`,()=>{
  const {layout,curve}=make(id),before=JSON.stringify(layout),root=createCircuitDistrict(curve,layout,clearsRoad),buildings=root.getObjectByName('Grounded circuit buildings');assert.ok(buildings?.count>0);const m=new THREE.Matrix4(),p=new THREE.Vector3(),q=new THREE.Quaternion(),s=new THREE.Vector3();
  for(let i=0;i<buildings.count;i++){buildings.getMatrixAt(i,m);m.decompose(p,q,s);assert.ok(Math.abs(p.y-s.y/2-CIRCUIT_ART[id].ground)<.001);const w=s.x;assert.ok(clearsRoad(curve,new THREE.Vector3(p.x,CIRCUIT_ART[id].ground+(s.y+42)/2,p.z),new THREE.Vector3((w+16)/2,(s.y+42)/2,(w+16)/2)));}assert.equal(JSON.stringify(layout),before);assert.ok(root.children.length<8);
 });
 test(`${id}: structural piers avoid gaps and other decks`,()=>{
  const {layout,curve}=make(id),frame=p=>{const center=curve.getPointAt(p),f=curve.getTangentAt(p),right=f.clone().cross(Math.abs(f.y)>.94?new THREE.Vector3(0,0,1):new THREE.Vector3(0,1,0)).normalize(),up=right.clone().cross(f).normalize(),bank=magneticBank(p,layout);right.applyAxisAngle(f,bank);up.applyAxisAngle(f,bank);return {center,right,up,quaternion:new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right,up,f.negate()))};},root=createCircuitStructure(curve,layout,frame,clearsRoad),piers=root.getObjectByName('Grounded track piers'),m=new THREE.Matrix4(),p=new THREE.Vector3(),q=new THREE.Quaternion(),s=new THREE.Vector3();assert.ok(piers?.count>0);for(let i=0;i<piers.count;i++){piers.getMatrixAt(i,m);m.decompose(p,q,s);assert.equal(isGap(piers.userData.progress[i],layout),false);assert.ok(Math.abs(p.y-s.y/2-CIRCUIT_ART[id].ground)<.001);assert.ok(clearsRoad(curve,p,s.clone().multiplyScalar(.5),.6,piers.userData.progress[i]));}assert.ok(root.getObjectByName('Segmented circuit fascia').geometry.attributes.position.count>1000);
 });
}
test('sky follows the already calculated eye matrix without mutating XR eye transforms',()=>{
 for(const id of Object.keys(CIRCUIT_ART)){const sky=createCircuitSky(id),eye=new THREE.PerspectiveCamera();eye.matrixAutoUpdate=false;eye.matrixWorld.makeTranslation(5,12,-8);const before=eye.matrixWorld.toArray();sky.onBeforeRender(null,null,eye);assert.deepEqual(eye.matrixWorld.toArray(),before);assert.deepEqual(sky.position.toArray(),[5,12,-8]);assert.equal(sky.material.depthWrite,false);assert.equal(sky.material.fog,false);assert.equal(sky.material.map.image.width,512);assert.equal(sky.material.map.image.height,256);assert.equal(sky.material.map.userData.sceneryOwned,true);}
});
test('road and lava textures remain small, mipmapped and deterministically generated',()=>{
 for(const create of [createCircuitRoadMaterial,createLavaSurfaceMaterial]){const a=create(),b=create();assert.equal(a.map.image.width,256);assert.equal(a.map.generateMipmaps,true);assert.equal(a.map.minFilter,THREE.LinearMipmapLinearFilter);assert.deepEqual(a.map.image.data,b.map.image.data);assert.equal(a.map.userData.sceneryOwned,true);}
});
test('opaque batching preserves transformed bounds and excludes sky, transparency and instances',()=>{
 const root=new THREE.Group(),material=new THREE.MeshStandardMaterial({color:0x747474});for(let i=0;i<5;i++){const group=new THREE.Group(),mesh=new THREE.Mesh(new THREE.BoxGeometry(2,4,3),material);group.position.set(i*5,6,4);group.rotation.y=.3*i;group.add(mesh);root.add(group);}const sky=createCircuitSky('cloudline-metro'),cloud=new THREE.Mesh(new THREE.SphereGeometry(1),new THREE.MeshBasicMaterial({transparent:true,opacity:.3}));root.add(sky,cloud);const visible=new THREE.Group();root.children.filter(o=>o!==sky&&o!==cloud).forEach(o=>visible.add(o.clone()));const before=new THREE.Box3().setFromObject(visible);assert.equal(batchCircuitEnvironment(root),5);const merged=root.getObjectByName('Batched static circuit props');assert.ok(merged);const after=new THREE.Box3().setFromObject(merged);assert.ok(before.min.distanceTo(after.min)<1e-5);assert.ok(before.max.distanceTo(after.max)<1e-5);assert.equal(sky.parent,root);assert.equal(cloud.parent,root);
});
