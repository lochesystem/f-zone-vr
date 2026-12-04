import test from 'node:test';
import assert from 'node:assert/strict';
import {VR_QUALITY_PROFILES,VRQualityController,loadVRQuality,saveVRQuality,vrQualityProfile} from '../app/game/vr-quality.ts';

function target(){const calls=[];return {calls,isPresenting:false,setFramebufferScaleFactor(value){assert.equal(this.isPresenting,false,'cannot rebuild layer inside an XR session');calls.push(['scale',value]);},setFoveation(value){calls.push(['foveation',value]);}};}
test('default restores native-scale rendering and avoids aggressive foveation',()=>{
 const xr=target(),controller=new VRQualityController(xr,'balanced');controller.prepareSession();
 assert.deepEqual(xr.calls,[['scale',1]]);xr.isPresenting=true;controller.onSessionStart();
 assert.deepEqual(xr.calls.at(-1),['foveation',.25]);assert.equal(controller.pending,false);
 for(const profile of VR_QUALITY_PROFILES){assert.ok(profile.scale>.78);assert.ok(profile.foveation<.9);}
});
test('in-session changes defer resolution until re-entry and apply foveation immediately',()=>{
 const xr=target(),controller=new VRQualityController(xr,'balanced');controller.prepareSession();xr.isPresenting=true;controller.onSessionStart();
 xr.calls.length=0;controller.select('sharp');controller.prepareSession();
 assert.deepEqual(xr.calls,[['foveation',.1]]);assert.equal(controller.pending,true);
 controller.select('balanced');assert.equal(controller.pending,false);
 controller.select('sharp');xr.isPresenting=false;controller.onSessionEnd();controller.prepareSession();
 assert.deepEqual(xr.calls.at(-1),['scale',1.15]);xr.isPresenting=true;controller.onSessionStart();assert.equal(controller.pending,false);
});
test('profiles cycle both directions and a fresh session can select performance',()=>{
 const xr=target(),controller=new VRQualityController(xr,'balanced');controller.cycle();assert.equal(controller.quality,'sharp');controller.cycle();assert.equal(controller.quality,'performance');controller.cycle(-1);assert.equal(controller.quality,'sharp');
 controller.select('performance');assert.deepEqual(xr.calls.at(-1),['scale',.9]);
});
test('quality storage rejects unknown values and handles unavailable storage',()=>{
 let value='sharp';const storage={getItem:()=>value,setItem:(_key,v)=>{value=v;}};
 assert.equal(loadVRQuality(storage),'sharp');saveVRQuality('performance',storage);assert.equal(loadVRQuality(storage),'performance');value='bad';assert.equal(loadVRQuality(storage),'balanced');
 assert.equal(vrQualityProfile(null).id,'balanced');assert.equal(loadVRQuality({getItem(){throw Error('blocked');}}),'balanced');assert.doesNotThrow(()=>saveVRQuality('sharp',{setItem(){throw Error('blocked');}}));
});
