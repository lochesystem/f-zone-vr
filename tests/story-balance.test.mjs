import assert from "node:assert/strict";
import test from "node:test";
import { STORY_EVENTS,storyTrackId } from "../app/game/game-data.ts";
import { rivalTargetSpeed } from "../app/game/mechanics.ts";

test("campanha percorre as cinco pistas na ordem da temporada",()=>{
  assert.deepEqual(STORY_EVENTS.map(event=>event.trackId),[
    "helix-verge",
    "rift-ascent",
    "solar-foundry",
    "magma-crown",
    "cloudline-metro",
  ]);
  STORY_EVENTS.forEach((event,index)=>assert.equal(storyTrackId(index),event.trackId));
  assert.equal(storyTrackId(-5),"helix-verge");
  assert.equal(storyTrackId(99),"cloudline-metro");
});

test("IA ocupa uma faixa intermediária e progride sem superar automaticamente o jogador",()=>{
  const openingGrid=Array.from({length:5},(_,index)=>rivalTargetSpeed("story",index+14,0));
  const finalGrid=Array.from({length:5},(_,index)=>rivalTargetSpeed("story",index+14,4));
  assert.deepEqual(openingGrid.map(value=>Number(value.toFixed(1))),[103,106.1,109.2,112.3,115.4]);
  assert.deepEqual(finalGrid.map(value=>Number(value.toFixed(1))),[109.2,112.3,115.4,118.5,121.6]);
  assert.ok(finalGrid.at(-1)<126,"a rival mais rápida deve permanecer abaixo da velocidade-base máxima do jogador");
  assert.ok(openingGrid[0]>99,"a abertura precisa ser mais competitiva que o balanceamento anterior");
});

import {RIVAL_NAMES} from "../app/game/game-data.ts";
import {gridSlot,racePace} from "../app/game/mechanics.ts";
import {attackInterval,STORY_LIVES,STARTING_LIVES} from "../app/game/combat.ts";

test("19 unique rivals fit on the ribbon without overlapping the player or each other",()=>{
  assert.equal(new Set(RIVAL_NAMES).size,19);
  assert.equal(RIVAL_NAMES.length,19);
  const field=[{distance:0,lane:0},...RIVAL_NAMES.map((_,i)=>gridSlot(i))];
  for(const [i,a] of field.entries()){
    assert.ok(Math.abs(a.lane)<21);
    for(const b of field.slice(0,i))assert.ok(Math.hypot(a.distance-b.distance,a.lane-b.lane)>8);
  }
  for(const event of STORY_EVENTS)assert.ok(RIVAL_NAMES.includes(event.rival));
});
test("the larger grid has lapped traffic and only the front pair can challenge at full throttle",()=>{
  const speeds=RIVAL_NAMES.map((_,i)=>rivalTargetSpeed("story",i,0));
  assert.equal(speeds.filter(v=>v<126*.75).length>=6,true);
  assert.ok(Math.max(...speeds)<120);
  assert.equal(speeds.filter((v,i)=>racePace(v,i,-45,126,i>=17)>126).length,2);
  assert.ok(racePace(speeds[15],15,-45,126,true)>126);
  assert.ok(racePace(speeds[18],18,120,115,true)<speeds[18]);
  assert.equal(racePace(speeds[0],0,-3700,126,false),speeds[0]);
});
test("story protects the player for longer on long tracks while Cup retains three lives",()=>{
  assert.equal(STORY_LIVES,5);
  assert.equal(STARTING_LIVES,3);
  for(let i=0;i<5;i++){
    assert.ok(attackInterval(true,i)>=10);
    assert.equal(attackInterval(true,i,28800),attackInterval(true,i)*2);
    assert.equal(attackInterval(false,i,28800),2);
  }
});
