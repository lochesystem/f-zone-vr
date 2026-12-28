import {GAME_MODES,SHIPS, type GameModeId,type StoryEvent,type TrackSpec} from "./game-data";
import {menuCardLayout} from "./race-systems";
import {formatTime} from "./mechanics";

export type VrMenuStep="mode"|"ship"|"track"|"results"|"pause"|"options";
type Menu={step:VrMenuStep;choices:string[];selected:number;mode:GameModeId;event:StoryEvent;
  track:TrackSpec;place:number;racers:number;lap:number;laps:number;best:number|null;
  elapsed:number;eliminated:boolean;pending:boolean};

export function paintVrMenu(c:CanvasRenderingContext2D,m:Menu){
  const {step,selected,choices,track,event}=m;
  const ship=SHIPS[selected]??SHIPS[0],story=m.mode==="story";
  const paper="#f6f8f4",dim="#b2cbd9",orange="#ff6646",cyan="#73f7ff",ink="#07141e";
  const trim=step==="ship"?ship.accent:cyan;
  const titles={mode:"Escolha o modo",ship:"Hangar",track:story?event.title:"Circuitos",
    results:m.eliminated?"Nave eliminada":m.place<=3&&m.racers>1?"Pódio confirmado":"Prova concluída",
    pause:"Corrida pausada",options:"Opções"};
  const tag={mode:"01   /   MODO",ship:"02   /   NAVE",track:"03   /   PISTA",
    pause:"PAUSA",results:"RESULTADO",options:"CONFIGURAÇÕES"};
  c.save();c.setTransform(c.canvas.width/1024,0,0,c.canvas.height/720,0,0);
  c.clearRect(0,0,1024,720);
  const rect=(x:number,y:number,w:number,h:number,color:string|CanvasGradient)=>{
    c.fillStyle=color;c.fillRect(x,y,w,h);
  };
  const label=(value:string,x:number,y:number,size:number,color=paper,width=900,heavy=false)=>{
    c.font=(heavy?"900 ":"600 ")+size+"px Geist,Arial,sans-serif";
    c.fillStyle=color;c.fillText(value,x,y,width);
  };
  const panel=(x:number,y:number,w:number,h:number,color:string|CanvasGradient)=>{
    c.beginPath();c.moveTo(x+15,y);c.lineTo(x+w,y);c.lineTo(x+w,y+h-15);
    c.lineTo(x+w-15,y+h);c.lineTo(x,y+h);c.lineTo(x,y+15);c.closePath();c.fillStyle=color;c.fill();
  };
  const glow=c.createRadialGradient(770,273,10,770,273,517);
  glow.addColorStop(0,"#17485a");glow.addColorStop(.6,"#0c2636");glow.addColorStop(1,ink);
  panel(4,4,1016,712,glow);
  c.save();c.clip();c.transform(1,0,-.29,1,0,0);
  for(let j=0;j<18;j++)rect(506+j*46,0,1.4,720,"#92faff10");
  rect(898,0,91,720,"#ffffff05");c.restore();
  c.save();c.transform(1,0,-.19,1,0,0);
  label("F-ZONE",67,72,40,paper,155,true);label("VR",231,72,32,orange,63,true);c.restore();
  c.textAlign="right";label(tag[step],965,67,23,dim);c.textAlign="left";
  rect(55,96,912,2,"#375369");rect(55,96,90,5,orange);
  label(titles[step],52,163,52,paper,855,true);
  const box=menuCardLayout(step,choices.length);
  choices.forEach((choice,i)=>{
    const {x,width:w,height:h}=box,y=box.top+i*(h+box.gap),on=selected===i;
    panel(x,y,w,h,on?trim:"#183044");
    const mid=y+h/2+9,fg=on?ink:paper;
    label(String(i+1).padStart(2,"0"),x+20,mid-1,20,on?ink:trim);
    label(choice,x+69,mid,step==="options"?24:28,fg,w-110,on);
    if(on){rect(x,y+17,6,h-17,orange);label("›",x+w-37,mid+1,34,ink);}
  });
  const right=(title:string,lines:string[])=>{
    label(title,558,449,34,trim,404,true);
    lines.forEach((line,i)=>label(line,558,496+38*i,24,paper,398));
  };
  if(step==="mode"){
    const mode=GAME_MODES[selected];
    if(!mode)right("Opções",["Áudio, mão dominante,","nitidez e efeito do nitro."]);
    else if(mode.id==="story")right("História",["5 provas   /   20 pilotos","Chegue ao pódio para avançar.","5 vidas por prova"]);
    else if(mode.id==="cup")right("Cup",["20 pilotos   /   3 vidas","Dispute posições e use","as armas da pista."]);
    else right("Arcade",["Pista livre, sem rivais.","Bata seu melhor tempo."]);
  }else if(step==="ship"){
    label(ship.role,555,407,26,trim,394,true);
    const stats=ship.stats;
    [stats.acceleration,stats.topSpeed,stats.handling,stats.boost,stats.body].forEach((v,i)=>{
      const y=444+i*38;
      label(["Aceleração","Velocidade","Controle","Nitro","Resistência"][i],555,y,21,dim);
      for(let j=0;j<5;j++)rect(731+46*j,y-14,39,13,j<v?trim:"#405364");
    });
  }else if(step==="track"){
    right(track.name,[track.region,track.features[0]+"   /   "+(story?event.laps:track.laps)+" voltas",
      story?"Rival   /   "+event.rival:track.features[1]??""]);
    if(story){
      label("EVENTO   "+event.chapter,57,341,23,orange);
      label("Chegue entre os três primeiros",57,396,25,paper,443);
      label("para avançar na temporada.",57,431,25,paper,443);
    }
  }else if(step==="results"||step==="pause"){
    label(track.name,554,248,28,dim,400);
    label(m.racers===1?"Solo":m.place+"º / "+m.racers,548,353,84,trim,425,true);
    label("Volta   "+m.lap+" / "+m.laps,558,416,26);
    label("Tempo   "+formatTime(m.elapsed),558,468,26);
    label("Melhor   "+(m.best===null?"—":formatTime(m.best)),558,520,26);
    if(story)label("Evento   "+event.chapter+" / 05",558,587,24,orange);
  }else if(m.pending)label("Reentre no VR para aplicar a nitidez",340,157,23,cyan,621);
  rect(56,636,910,2,"#375369");
  label(step==="options"?"↑ ↓  Selecionar      ‹ ›  Ajustar      Gatilho  Alterar      B  Voltar":
    step==="track"?"Gatilho / A   Largar       B   Voltar       Clique no analógico para segurar o volante":
    "Analógico   Selecionar       Gatilho / A   Confirmar"+(step==="mode"||step==="results"?"":"       B   Voltar"),
    56,682,22,dim,914);
  c.restore();
}
