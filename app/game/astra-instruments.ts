export type AstraTelemetry={shipName?:string;speed:number;energy:number;charging:boolean;position:number;racers:number;lap:number;laps:number;lives:number;shield:number;slots:string[];activeSlot:number};

/** Opaque LCD art only. The housing and its position remain physical cockpit geometry. */
export function drawAstraInstruments(ctx:CanvasRenderingContext2D,s:AstraTelemetry){
  const paper="#f2f0e8",muted="#b5b6b2",accent="#ff4d2a",energy=s.energy<24?"#ff6677":s.charging?"#a2dfba":"#65d7df";
  ctx.clearRect(0,0,512,256);ctx.fillStyle="#141719";ctx.fillRect(0,0,512,256);
  ctx.textAlign="left";ctx.textBaseline="alphabetic";ctx.shadowBlur=0;
  const text=(value:string,x:number,y:number,size:number,color=paper,bold=false)=>{ctx.font=`${bold?"800":"600"} ${size}px Arial,sans-serif`;ctx.fillStyle=color;ctx.fillText(value,x,y);};
  text(s.shipName?.toUpperCase()??"ASTRA V9",16,23,15,muted);ctx.fillStyle=accent;ctx.fillRect(16,32,28,3);
  text(String(Math.round(s.speed)),12,126,104,paper,true);text("km/h",222,126,18,muted);
  text("POSIÇÃO",316,37,15,muted);text(`${s.position}/${s.racers}`,316,78,39,paper,true);
  text("VOLTA",422,37,15,muted);text(`${s.lap}/${s.laps}`,422,78,39,paper,true);
  for(let i=0;i<3;i++){ctx.fillStyle=i<s.lives?paper:"#484c4f";ctx.fillRect(316+i*28,104,21,10);}
  if(s.shield)text(`ESC ${s.shield}/2`,422,117,17,"#a2dfba");
  s.slots.forEach((slot,i)=>{const x=12+i*250;ctx.fillStyle=i===s.activeSlot?"#34383a":"#202426";ctx.fillRect(x,148,238,35);if(i===s.activeSlot){ctx.fillStyle=accent;ctx.fillRect(x,148,4,35);}text(`${i+1}  ${slot}`,x+13,172,18,i===s.activeSlot?paper:muted);});
  text(s.charging?"RECARGA":"NITRO",16,213,18,s.charging?energy:muted);text(`${Math.round(s.energy)}%`,451,213,18,paper,true);
  const reserve=Math.max(0,Math.min(100,s.energy));for(let i=0;i<20;i++){ctx.fillStyle=i<Math.round(reserve/5)?energy:"#34383a";ctx.fillRect(16+i*24.2,226,20,15);}
}
