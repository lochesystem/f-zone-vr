export function clamp(value:number,min:number,max:number){return Math.min(max,Math.max(min,value));}
export function deadzone(value:number,threshold=.14){const magnitude=Math.abs(value);if(magnitude<=threshold)return 0;return Math.sign(value)*(magnitude-threshold)/(1-threshold);}
export function advanceSpeed(speed:number,throttle:number,brake:number,boosting:boolean,dt:number,tuning={topSpeed:126,acceleration:1,boostPower:1}){const topSpeed=boosting?tuning.topSpeed+38*tuning.boostPower:tuning.topSpeed;const drive=throttle*(speed<35?62:39)*tuning.acceleration;const braking=brake*88;const drag=5.4+speed*.035;return clamp(speed+(drive-braking-drag)*dt,0,topSpeed);}
export const RACE_BALANCE={boostDrain:29,energyRecovery:18,passiveBoostRecovery:0,displaySpeedCap:600} as const;
export function updateBoostEnergy(boost:number,boosting:boolean,energyCharging:boolean,dt:number){const rate=boosting?-RACE_BALANCE.boostDrain:energyCharging?RACE_BALANCE.energyRecovery:RACE_BALANCE.passiveBoostRecovery;return clamp(boost+rate*dt,0,100);}
export function displaySpeedKmh(speed:number){return speed<.75?0:Math.min(RACE_BALANCE.displaySpeedCap,Math.round(Math.max(0,speed)*3.6));}
export const RIVAL_BALANCE={storyBase:103,cupBase:108,rivalStep:3.1,storyStep:1.55} as const;
// The fastest five retain the old championship pace. Slower classes
// create overtaking opportunities again when the leaders lap them.
export function rivalTargetSpeed(mode:"story"|"arcade"|"cup",index:number,storyEventIndex:number){
  const base=mode==="cup"?RIVAL_BALANCE.cupBase:RIVAL_BALANCE.storyBase;
  const difficulty=mode==="story"?clamp(storyEventIndex,0,4)*RIVAL_BALANCE.storyStep:0;
  const offset=index<6 ? -46+index*6 : index<14 ? -16+(index-6)*2 : Math.min(4,index-14)*RIVAL_BALANCE.rivalStep;
  return base+offset+difficulty;
}
export function gridSlot(index:number){
  const row=Math.floor(index/4),col=index%4;
  return {lane:(col-1.5)*10+(row%2?2:-2),distance:10+row*14+col*1.3};
}
export function racePace(speed:number,index:number,gap:number,playerSpeed:number,contender:boolean){
  // Only the frontrunners chase. Use absolute race distance, so a lapped
  // pilot never brakes for a player a whole lap behind.
  if(gap>45)return Math.max(speed*.7,speed-(gap>90?12:5));
  if(contender&&gap< -15&&playerSpeed>100){
    return Math.max(speed,Math.min(138,playerSpeed+Math.min(11,(-gap-15)*.18)));
  }
  if(index<14 || gap>=-32)return speed;
  const chase=clamp((-gap-32)/70,0,1);
  return speed+chase*clamp(playerSpeed+2-speed,0,17);
}
export function formatTime(seconds:number){const minutes=Math.floor(seconds/60);const remainder=Math.max(0,seconds-minutes*60);return `${String(minutes).padStart(2,"0")}:${remainder.toFixed(2).padStart(5,"0")}`;}
