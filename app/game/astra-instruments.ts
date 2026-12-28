export type AstraTelemetry={shipName?:string;trim?:string;speed:number;energy:number;charging:boolean;position:number;racers:number;lap:number;laps:number;lives:number;maxLives?:number;shield:number;slots:string[];activeSlot:number};

/** Opaque LCD art only. The housing and its position remain physical cockpit geometry. */
export function drawAstraInstruments(ctx:CanvasRenderingContext2D,s:AstraTelemetry){
  const paper="#f5fbff",muted="#a7c8e8",accent="#ff7858",energy=s.energy<24?"#ff6677":s.charging?"#a2dfba":"#75f7ff";
  ctx.clearRect(0,0,512,256);ctx.fillStyle="#061222";ctx.fillRect(0,0,512,256);
  ctx.textAlign="left";ctx.textBaseline="alphabetic";ctx.shadowBlur=0;
  const text=(value:string,x:number,y:number,size:number,color=paper,bold=false)=>{ctx.font=`${bold?"800":"600"} ${size}px Geist,Arial,sans-serif`;ctx.fillStyle=color;ctx.fillText(value,x,y);};
  text(s.shipName?.toUpperCase()??"ASTRA V9",16,25,19,s.trim??"#75f7ff");ctx.fillStyle=accent;ctx.fillRect(16,32,28,3);
  text(String(Math.round(s.speed)),12,126,104,paper,true);text("km/h",222,126,18,muted);
  text("POSIÇÃO",306,34,18,muted);text(`${s.position}/${s.racers}`,306,81,s.racers>=10?33:44,paper,true);
  text("VOLTA",416,34,18,muted);text(`${s.lap}/${s.laps}`,416,81,44,paper,true);
  const lives=s.maxLives??3,spacing=84/lives;
  for(let i=0;i<lives;i++){ctx.fillStyle=i<s.lives?accent:"#484c4f";ctx.fillRect(316+i*spacing,104,spacing-4,10);}
  if(s.shield)text(`ESC ${s.shield}/2`,422,117,17,"#a2dfba");
  s.slots.forEach((slot,i)=>{const x=12+i*250;ctx.fillStyle=i===s.activeSlot?"#164251":"#122334";ctx.fillRect(x,148,238,35);if(i===s.activeSlot){ctx.fillStyle=accent;ctx.fillRect(x,148,4,35);}text(`${i+1}  ${slot}`,x+13,173,21,i===s.activeSlot?paper:muted);});
  text(s.charging?"RECARGA":"NITRO",16,214,21,s.charging?energy:muted);text(`${Math.round(s.energy)}%`,439,214,21,paper,true);
  const reserve=Math.max(0,Math.min(100,s.energy));for(let i=0;i<20;i++){ctx.fillStyle=i<Math.round(reserve/5)?energy:"#34383a";ctx.fillRect(16+i*24.2,226,20,15);}
}
