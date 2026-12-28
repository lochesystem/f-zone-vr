import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {TRACK_LAYOUTS} from '../app/game/track-data.ts';
import {clearsRoad} from '../app/game/helix-dusk.ts';
import {airLanes,deckFinish,erodedRidge,radiance,skyline,weatherMap} from '../app/game/orbital-art.ts';
import {CIRCUIT_ART,createCircuitSky} from '../app/game/circuit-art.ts';
import {buildDistrict,districtPlan} from '../app/game/district.ts';
import {Wake} from '../app/game/wake.ts';
import {menuInput} from '../app/game/screen-pad.ts';

test('district collapse is repeatable, varied and propagates height constraints',()=>{
  for(const [n,seed] of [[10,17],[14,41],[16,84]]){
    const cells=districtPlan(n,seed);
    assert.deepEqual(cells,districtPlan(n,seed));
    assert.equal(new Set(cells).size,4);
    cells.forEach((h,i)=>{
      if(i%n)assert.ok(Math.abs(h-cells[i-1])<=1);
      if(i>=n)assert.ok(Math.abs(h-cells[i-n])<=1);
    });
  }
});

for(const layout of Object.values(TRACK_LAYOUTS)){
  test(layout.id+' · visual geometry stays outside the course and never changes the route',()=>{
    const before=JSON.stringify(layout),id=layout.id;
    const curve=new THREE.CatmullRomCurve3(layout.points.map(pt=>new THREE.Vector3(...pt).multiplyScalar(layout.scale)),true,'centripetal');
    const samples=curve.getSpacedPoints(720),extent=Math.max(...samples.map(p=>Math.hypot(p.x,p.z)));
    const highest=Math.max(...samples.map(p=>p.y)),ground=CIRCUIT_ART[id]?.ground??-18.1;
    const matrix=new THREE.Matrix4(),size=new THREE.Vector3(),point=new THREE.Vector3(),q=new THREE.Quaternion();
    if(['helix-verge','solar-foundry','cloudline-metro'].includes(id)){
      const group=buildDistrict(curve,id,ground,clearsRoad);
      for(const mesh of group.children){
        assert.ok(mesh.count>0);
        for(let i=0;i<mesh.count;i++){
          mesh.getMatrixAt(i,matrix);matrix.decompose(point,q,size);
          assert.ok(clearsRoad(curve,point,size.multiplyScalar(.5),10));
        }
      }
      const {mesh}=airLanes(curve,id);
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,matrix);matrix.decompose(point,q,size);
        assert.ok(point.y-size.y*.5>highest+80);
      }
      if(id!=='solar-foundry'){
        const towers=skyline(curve,ground,id);
        for(let i=0;i<towers.count;i++){
          towers.getMatrixAt(i,matrix);matrix.decompose(point,q,size);
          assert.ok(Math.hypot(point.x,point.z)>extent+Math.hypot(size.x,size.z)/2+90);
        }
      }
    }else{
      const ridge=erodedRidge(curve,ground,id==='rift-ascent').attributes.position;
      for(let j=0;j<ridge.count;j++){
        assert.ok(Math.hypot(ridge.getX(j),ridge.getZ(j))>extent+140);
        assert.ok(Number.isFinite(ridge.getY(j)));
      }
    }
    const probe=radiance(id);
    assert.equal(probe.image.width,256);assert.equal(probe.mapping,THREE.EquirectangularReflectionMapping);
    if(id!=='helix-verge'){
      const map=createCircuitSky(id).material.map;
      weatherMap(id,map);assert.equal(map.image.data.length,512*256*4);
    }
    assert.deepEqual(curve.getSpacedPoints(720),samples);
    assert.equal(JSON.stringify(layout),before);
  });
}

test('one packed deck map, released when the circuit is replaced',()=>{
  const material=new THREE.MeshStandardMaterial();deckFinish(material,'helix-verge');
  assert.equal(material.bumpMap,material.metalnessMap);assert.equal(material.bumpMap,material.roughnessMap);
  let disposed=0;material.bumpMap.addEventListener('dispose',()=>disposed++);material.dispose();
  assert.equal(disposed,1);
});

test('burst and wing trails do not move the rig, cabin or jet sockets',()=>{
  const rig=new THREE.Group(),cabin=new THREE.Group(),trail=new THREE.Group();
  rig.add(cabin);cabin.add(trail);rig.position.set(61,235,-150);rig.rotation.set(.4,1.5,2.8);
  for(const side of [-1,1]){
    const jet=new THREE.Group();jet.position.set(side,.6,2.2);trail.add(jet);
  }
  const wake=new Wake(trail,2.5,'#52dcff');cabin.add(wake);
  const snapshot=()=>{rig.updateMatrixWorld(true);return [rig,cabin,...trail.children].map(o=>o.matrixWorld.toArray());};
  const before=snapshot();
  for(let i=0;i<240;i++)wake.animateFlow(135,i>60&&i<130,i/60,true);
  assert.deepEqual(snapshot(),before);
  assert.equal(wake.children[2].visible,false);
  wake.animateFlow(0,false,0,false);assert.equal(wake.visible,false);
});

test('standard controller uses deadzone, d-pad, A/B and Start',()=>{
  const pad={axes:[.2,-.21],buttons:Array.from({length:17},()=>({pressed:false}))};
  assert.equal(menuInput(pad),'');
  pad.axes[0]=.9;assert.equal(menuInput(pad),'right');pad.axes[0]=0;
  for(const [index,key] of [[0,'accept'],[1,'back'],[9,'start'],[12,'up'],[13,'down'],[14,'left'],[15,'right']]){
    pad.buttons[index].pressed=true;assert.equal(menuInput(pad),key);pad.buttons[index].pressed=false;
  }
});
