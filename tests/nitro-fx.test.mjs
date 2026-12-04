import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {nitroLevel,nextNitroLevel,loadNitroLevel,saveNitroLevel,nitroEnvelope,nitroPeripheralMask,NitroScreenBlur,NitroTrails} from '../app/game/nitro-fx.ts';

test('boost attack and release are smooth and independent of frame rate',()=>{
 const simulate=(hz,active,seconds,initial)=>{let v=initial;for(let i=0;i<Math.round(hz*seconds);i++)v=nitroEnvelope(v,active,1/hz);return v;};
 for(const hz of [60,120]){assert.ok(simulate(hz,true,.15,0)>.95);assert.ok(simulate(hz,false,.3,1)<.05);}
 assert.ok(Math.abs(simulate(60,true,.2,0)-simulate(120,true,.2,0))<1e-12);
 assert.equal(nitroEnvelope(.4,true,0),.4);
});
test('radial mask preserves ship and central road and affects peripheral corners',()=>{
 for(const [u,v] of [[.5,.5],[.5,.25],[.25,.5],[.75,.5]])assert.equal(nitroPeripheralMask(u,v),0);
 assert.ok(nitroPeripheralMask(0,.5)>.9);assert.equal(nitroPeripheralMask(0,0),1);
 for(const u of [.03,.1,.2,.4])assert.ok(Math.abs(nitroPeripheralMask(u,.2)-nitroPeripheralMask(1-u,.8))<1e-12);
});
test('screen blur never captures or renders an XR frame, including after desktop use',()=>{
 let copies=0,draws=0,disposed=0;
 const renderer={xr:{isPresenting:true},autoClear:true,getDrawingBufferSize:size=>size.set(320,180),copyFramebufferToTexture(texture){copies++;texture.addEventListener('dispose',()=>disposed++);},render(scene){draws++;assert.equal(this.autoClear,false);assert.equal(scene.children[0].material.uniforms.amount.value,.024);}};
 const blur=new NitroScreenBlur(renderer);assert.equal(blur.apply(1,'medium'),false);assert.equal(copies,0);assert.equal(draws,0);
 renderer.xr.isPresenting=false;assert.equal(blur.apply(0,'medium'),false);assert.equal(blur.apply(1,'off'),false);
 assert.equal(blur.apply(1,'medium'),true);assert.equal(copies,1);assert.equal(draws,1);assert.equal(renderer.autoClear,true);
 renderer.xr.isPresenting=true;assert.equal(blur.apply(1,'medium'),false);assert.equal(copies,1);blur.release();assert.equal(disposed,1);blur.dispose();
});
test('screen renderer state is restored after a failed post-process draw',()=>{
 const renderer={xr:{isPresenting:false},autoClear:true,getDrawingBufferSize:size=>size.set(32,32),copyFramebufferToTexture(){},render(){throw Error('draw failed');}};
 const blur=new NitroScreenBlur(renderer);assert.throws(()=>blur.apply(1,'light'),/draw failed/);assert.equal(renderer.autoClear,true);blur.dispose();
});
test('VR trails stay peripheral, soft and behind opaque cockpit surfaces',()=>{
 const trails=new NitroTrails();assert.ok(trails.rotation.isEuler);assert.ok(trails.scale.isVector3);trails.update(1,1/72,150,'light');
 const mesh=trails.children[0],matrix=new THREE.Matrix4(),position=new THREE.Vector3(),rotation=new THREE.Quaternion(),scale=new THREE.Vector3();
 assert.equal(mesh.count,20);assert.equal(mesh.material.depthTest,true);assert.equal(mesh.material.depthWrite,false);
 for(let i=0;i<mesh.count;i++){mesh.getMatrixAt(i,matrix);assert.ok(matrix.elements.every(Number.isFinite));matrix.decompose(position,rotation,scale);assert.ok(position.z<0);assert.ok(Math.abs(position.x/-position.z)>.55);}
 trails.update(0,1/72,150,'off');assert.equal(mesh.material.uniforms.strength.value,0);mesh.geometry.dispose();mesh.material.dispose();
});
test('effect preference is persistent, cycles safely and tolerates blocked storage',()=>{
 const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');let value=null;
 try{
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>value,setItem:(_key,v)=>{value=v;}}});
  assert.equal(loadNitroLevel(),'light');saveNitroLevel('off');assert.equal(loadNitroLevel(),'off');assert.equal(nitroLevel('bad'),'light');
  assert.equal(nextNitroLevel('light'),'medium');assert.equal(nextNitroLevel('medium'),'off');assert.equal(nextNitroLevel('off',-1),'medium');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw Error('blocked');}});assert.equal(loadNitroLevel(),'light');assert.doesNotThrow(()=>saveNitroLevel('medium'));
 }finally{if(previous)Object.defineProperty(globalThis,'localStorage',previous);else delete globalThis.localStorage;}
});
