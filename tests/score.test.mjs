import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { RaceScore, musicCues } from '../app/game/score.ts';
import { Slipstream } from '../app/game/nitro-fx.ts';

test('menu and five circuits each ship a different soundtrack',async()=>{
  const tracks=new Set();
  for(const cue of musicCues){
    const mp3=await readFile(new URL('../public/audio/'+cue+'.mp3',import.meta.url));
    assert.ok(mp3.length>100000);
    tracks.add(createHash('sha256').update(mp3).digest('hex'));
  }
  assert.equal(tracks.size,6);
});

test('late decodes cannot replace a newer selection or restart disposed audio',async t=>{
  const starts=[],stops=[],pending=new Map();
  const noop=()=>{};
  const context={
    currentTime:1,
    decodeAudioData:id=>new Promise(resolve=>pending.set(id,()=>resolve(id))),
    createGain:()=>({connect:noop,disconnect:noop,gain:{setValueAtTime:noop,linearRampToValueAtTime:noop,cancelScheduledValues:noop}}),
    createBufferSource:()=>({connect:noop,disconnect:noop,start(){assert.ok(this.loop);starts.push(this.buffer);},stop(){stops.push(this.buffer);}})
  };
  globalThis.document={baseURI:'https://example.org/f-zone-vr/'};
  t.after(()=>{delete globalThis.document;});
  t.mock.method(globalThis,'fetch',async url=>{
    assert.ok(url.pathname.startsWith('/f-zone-vr/audio/'));
    return {ok:true,arrayBuffer:async()=>url.pathname.split('/').pop().slice(0,-4)};
  });
  const score=new RaceScore(context,{});
  const begin=async id=>{
    const done=score.select(id);
    await new Promise(resolve=>setImmediate(resolve));
    assert.ok(pending.has(id));
    return async()=>{pending.get(id)();await done;};
  };
  const menu=await begin('menu');await menu();
  const slow=await begin('helix-verge'),fast=await begin('rift-ascent');
  await fast();await slow();
  await score.select('rift-ascent');
  assert.deepEqual(stops,['menu']);
  const last=await begin('solar-foundry');
  score.dispose();await last();
  assert.deepEqual(starts,['menu','rift-ascent']);
  assert.deepEqual(stops,starts);
});

test('speed streaks scale with pace and disappear immediately when disabled',()=>{
  const lines=new Slipstream(),u=lines.material.uniforms;
  lines.update(35,.02,0,'medium');assert.equal(lines.visible,false);
  lines.update(80,.02,0,'light');const medium=u.power.value;
  lines.update(125,.02,0,'light');assert.ok(lines.visible&&u.power.value>medium);
  const high=u.power.value;
  lines.update(125,.02,1,'light');assert.ok(u.power.value>high);
  lines.update(125,.02,1,'off');assert.equal(lines.visible,false);
  lines.update(0,.02,0,'medium');assert.equal(lines.visible,false);
});
