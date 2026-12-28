import { paintVrMenu,type VrMenuStep } from "./vr-menu";
import { PilotArms,animateFingers } from "./pilot-hands";
import { buildDeck,drawDriveDisplay,loadDeck } from "./flight-deck";
import {frame, laneOrientation, sections, pavement, barriers, Panels, type Section} from "./ribbon";
import {buildDistrict} from "./district";
import {magneticTunnel} from "./magnetic-tunnel";
import {gantry,signs} from "./track-furniture";
import {Wake} from "./wake";
import {airLanes,atmosphere,deckFinish,erodedRidge,glassDistrict,radiance,skyline,weatherMap} from "./orbital-art";
import {screenPad} from "./screen-pad";
import * as THREE from "three";
import {CIRCUIT_ART,batchCircuitEnvironment,createLavaSurfaceMaterial,createCircuitRoadMaterial,createCircuitSky,createCircuitStructure,createCircuitDistrict} from "./circuit-art";
import { WHEEL_POSE,nearHandle,poseVrCockpit,tintPilotGear,PILOT_CABIN_LIFT,WheelGrip,gripToWheel,setPilotGloveHandedness,mountPilotGlove,createPilotGlove,createPilotWheel,createShipCannons,shipCannonPose } from "./pilot-controls";
import { createDuskSection,createDuskCity,createDuskRoadMaterial,clearsRoad,DUSK_SUN_DIRECTION } from "./helix-dusk";
import { ChaseCamera } from "./chase-camera";
import { Slipstream,NitroScreenBlur,NitroTrails,NITRO_LEVELS,loadNitroLevel,saveNitroLevel,nitroLevel,nextNitroLevel,nitroEnvelope,type NitroLevel } from "./nitro-fx";
import { VRQualityController,type VRQualityId } from "./vr-quality";
import { VrOrigin } from "./vr-origin";
import { createAstraCabin,mountAstraDisplay } from "./astra-cabin";
import { drawAstraInstruments } from "./astra-instruments";
import { attachHull, spinTurbines } from "./fleet";
import { attachPulseModel } from "./pulse-model";
import { attachAstraModel } from "./astra-model";
import { collisionRetention,menuHit,steerShip,sweptHit } from "./race-systems";
import { DEFAULT_AUDIO_SETTINGS,RaceAudio,type AudioSettings } from "./audio";
import { attackInterval,STORY_LIVES,applyAttack,circularDistance,RACER_RESPAWN_SECONDS,rollWeapon,SHIELD_HITS,STARTING_LIVES,storeWeapon,WEAPON_COLORS,WEAPON_LABELS,WEAPON_RESPAWN_SECONDS,weaponAmmo } from "./combat";
import { GAME_MODES,RIVAL_NAMES,SHIPS,STORY_EVENTS,TRACKS,storyTrackId,type GameModeId,type ShipSpec } from "./game-data";
import { updateRivalDetail } from "./fleet";
import { gridSlot,racePace,advanceSpeed,clamp,deadzone,displaySpeedKmh,rivalTargetSpeed,updateBoostEnergy } from "./mechanics";
import { gapLift,getTrackLayout,isDropZone,isEnergyZone,isGap,magneticBank,trackSector,type TrackLayout } from "./track-data";
import { createTrackPreviewModel,disposeTrackPreview } from "./track-preview";
import { INITIAL_SNAPSHOT,type InputMode,type RaceSnapshot,type WeaponId,type WeaponSlot } from "./types";

type ControlState={steer:number;throttle:number;brake:number;boost:boolean;fire:boolean;switchWeapon:boolean;map:boolean;pause:boolean;mode:InputMode};
type Rival={boostUntil:number;nextBoost:number;heading?:number;lateralVelocity?:number;root:THREE.Group;shield:THREE.Group;name:string;distance:number;speed:number;lane:number;targetLane:number;decisionTimer:number;color:number;lives:number;shieldHits:number;weapon:WeaponId|null;ammo:number;respawnTimer:number;invulnerable:number;fireCooldown:number;eliminated:boolean};
type RacerRef="player"|Rival;
type WeaponPickup={root:THREE.Group;model:THREE.Group;progress:number;lane:number;cooldown:number;phase:number};
type Projectile={root:THREE.Group;kind:"machine-gun"|"missile";owner:RacerRef;target:RacerRef|null;distance:number;lane:number;speed:number;life:number;freeFlight:boolean;velocity:THREE.Vector3};
type ExplosionFx={root:THREE.Group;age:number;duration:number};

const AMBER=0xffc25e,MAGENTA=0xff3e93,TRACK_WIDTH=48,TOTAL_LAPS=4,FALL_DURATION=.72;

function signedTrackDelta(a:number,b:number,length:number){let delta=(a-b)%length;if(delta>length/2)delta-=length;if(delta<-length/2)delta+=length;return delta;}

function makeTrack(layout:TrackLayout){return new THREE.CatmullRomCurve3(layout.points.map(point=>new THREE.Vector3(...point).multiplyScalar(layout.scale)),true,"centripetal");}

let exhaustParticleTexture:THREE.DataTexture|undefined;
function getExhaustParticleTexture(){
  if(exhaustParticleTexture)return exhaustParticleTexture;
  const size=32,data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const dx=(x+.5)/size*2-1,dy=(y+.5)/size*2-1,distance=Math.sqrt(dx*dx+dy*dy),alpha=Math.pow(Math.max(0,1-distance),2.15),offset=(y*size+x)*4;
    data[offset]=data[offset+1]=data[offset+2]=255;data[offset+3]=Math.round(alpha*255);
  }
  exhaustParticleTexture=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);exhaustParticleTexture.needsUpdate=true;exhaustParticleTexture.colorSpace=THREE.SRGBColorSpace;return exhaustParticleTexture;
}

export function createRacer(spec:ShipSpec,variant=0,cockpit=false){
  const root=new THREE.Group(),accent=new THREE.Color(spec.accent),enginePorts:Array<{x:number;y:number;z:number;radius:number}>=[],shell=new THREE.MeshPhysicalMaterial({color:spec.color,metalness:.92,roughness:.18,clearcoat:1,clearcoatRoughness:.08,emissive:accent,emissiveIntensity:.12}),shellLight=new THREE.MeshPhysicalMaterial({color:new THREE.Color(spec.color).lerp(new THREE.Color(0xffffff),.2),metalness:.86,roughness:.2,clearcoat:1,emissive:accent,emissiveIntensity:.08}),dark=new THREE.MeshStandardMaterial({color:0x01060b,metalness:.9,roughness:.23}),glow=new THREE.MeshBasicMaterial({color:accent,toneMapped:false}),glass=new THREE.MeshPhysicalMaterial({color:0x061a24,metalness:.12,roughness:.04,transmission:.42,transparent:true,opacity:.82,clearcoat:1,emissive:accent,emissiveIntensity:.24});
  root.name=spec.name;root.userData.shipId=spec.id;root.userData.variant=variant;
  const planform=(points:Array<[number,number]>,thickness:number,material:THREE.Material,y=.18)=>{const shape=new THREE.Shape();points.forEach(([x,z],index)=>index?shape.lineTo(x,z):shape.moveTo(x,z));shape.closePath();const geometry=new THREE.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:true,bevelSegments:2,bevelSize:.07,bevelThickness:.05,curveSegments:4});geometry.center();geometry.rotateX(Math.PI/2);const mesh=new THREE.Mesh(geometry,material);mesh.position.y=y;root.add(mesh);return mesh;};
  const plate=(width:number,height:number,length:number,x:number,y:number,z:number,material:THREE.Material,ry=0)=>{const mesh=new THREE.Mesh(new THREE.BoxGeometry(width,height,length,2,1,3),material);mesh.position.set(x,y,z);mesh.rotation.y=ry;root.add(mesh);return mesh;};
  const engine=(x:number,z:number,radius=.28,length=.92)=>{const housing=new THREE.Mesh(new THREE.CylinderGeometry(radius*.88,radius*1.2,length,20,1,false),dark),rim=new THREE.Mesh(new THREE.TorusGeometry(radius*.82,.055,8,20),shellLight),core=new THREE.Mesh(new THREE.CircleGeometry(radius*.62,20),glow);housing.rotation.x=rim.rotation.x=core.rotation.x=Math.PI/2;housing.position.set(x,.29,z);rim.position.set(x,.29,z+length*.51);core.position.set(x,.29,z+length*.525);root.add(housing,rim,core);enginePorts.push({x,y:.29,z:z+length*.54,radius});};
  const lightRail=(x:number,z:number,length:number,ry=0)=>{const rail=plate(.055,.045,length,x,.31,z,glow,ry);rail.renderOrder=2;return rail;};
  const canopy=(x=0,z=-.42,sx=.72,sz=1.05)=>{if(cockpit)return;const bubble=new THREE.Mesh(new THREE.SphereGeometry(.62,28,14,0,Math.PI*2,0,Math.PI/2),glass);bubble.scale.set(sx,.62,sz);bubble.position.set(x,.69,z);root.add(bubble);const collar=new THREE.Mesh(new THREE.TorusGeometry(.43,.055,8,28,Math.PI),dark);collar.rotation.x=Math.PI/2;collar.rotation.z=Math.PI;collar.scale.x=sx/.72;collar.position.set(x,.54,z+.22);root.add(collar);};
  if(variant===0){planform([[0,-3.1],[.52,-2.15],[2.55,-.35],[2.18,.72],[.9,.36],[.72,2.25],[0,2.65],[-.72,2.25],[-.9,.36],[-2.18,.72],[-2.55,-.35],[-.52,-2.15]],.2,shell,.2);planform([[0,-2.72],[.36,-1.9],[.55,1.72],[0,2.2],[-.55,1.72],[-.36,-1.9]],.3,shellLight,.39);canopy();for(const side of [-1,1]){engine(side*.86,1.92,.3);lightRail(side*1.74,.05,2.25,side*.2);plate(.1,.4,1.15,side*1.16,.54,.72,dark,side*.18);}}
  else if(variant===1){planform([[0,-3.35],[.34,-2.18],[2.7,-.72],[1.7,.15],[.72,.18],[.48,2.36],[0,2.7],[-.48,2.36],[-.72,.18],[-1.7,.15],[-2.7,-.72],[-.34,-2.18]],.13,shell,.18);planform([[0,-2.95],[.28,-1.65],[.48,1.82],[0,2.22],[-.48,1.82],[-.28,-1.65]],.22,dark,.31);canopy(0,-.58,.54,.94);for(const side of [-1,1]){engine(side*.58,1.98,.21,.82);lightRail(side*1.72,-.72,2.25,side*.62);const fin=plate(.07,.66,1.2,side*1.48,.51,-.15,dark,side*.38);fin.rotation.z=side*.2;}}
  else if(variant===2){planform([[0,-2.72],[1.18,-2.05],[2.5,-1.06],[2.58,1.78],[1.64,2.48],[.58,2.28],[0,2.62],[-.58,2.28],[-1.64,2.48],[-2.58,1.78],[-2.5,-1.06],[-1.18,-2.05]],.38,shell,.25);planform([[0,-2.45],[.7,-1.68],[.92,1.36],[0,1.9],[-.92,1.36],[-.7,-1.68]],.4,shellLight,.52);canopy(0,-.25,.9,1.08);for(const side of [-1,1]){plate(.74,.55,3.5,side*1.68,.36,.46,dark);plate(.17,.24,3.25,side*2.13,.42,.38,shellLight);engine(side*1.7,2.03,.4,1.06);lightRail(side*2.22,.25,2.95);}plate(1.06,.18,.62,0,.62,1.78,dark);}
  else if(variant===3){for(const side of [-1,1]){planform([[side*.22,-2.72],[side*1.16,-2.22],[side*1.55,-.15],[side*1.3,2.25],[side*.42,2.62]],.24,shell,.22);const hull=new THREE.Mesh(new THREE.CapsuleGeometry(.42,3.55,10,22),shellLight);hull.rotation.x=Math.PI/2;hull.position.set(side*.84,.46,-.02);root.add(hull);engine(side*.84,2.08,.35,1.05);const pulse=new THREE.Mesh(new THREE.TorusGeometry(.47,.075,10,32),glow);pulse.position.set(side*.84,.47,1.72);root.add(pulse);lightRail(side*1.3,-.08,2.4,side*.06);}plate(1.3,.14,1.65,0,.28,.28,dark);canopy(0,-.42,.58,.88);}
  else{planform([[0,-3.05],[.46,-2.15],[1.15,-1.52],[2.58,-1.08],[1.82,.18],[2.18,1.7],[.72,1.1],[.58,2.46],[0,2.72],[-.58,2.46],[-.72,1.1],[-2.18,1.7],[-1.82,.18],[-2.58,-1.08],[-1.15,-1.52],[-.46,-2.15]],.18,shell,.2);planform([[0,-2.7],[.35,-1.72],[.52,1.82],[0,2.28],[-.52,1.82],[-.35,-1.72]],.28,dark,.36);canopy(0,-.5,.64,1.08);for(const side of [-1,1]){engine(side*.7,2.02,.27,.9);lightRail(side*1.78,-.03,2.8,side*-.12);const stabilizer=plate(.08,.82,1.5,side*1.45,.58,.94,dark,side*-.2);stabilizer.rotation.z=side*.3;}const dorsal=plate(.08,.84,1.65,0,.69,.98,shellLight);dorsal.rotation.x=-.08;}
  const propulsionTrail=new THREE.Group();propulsionTrail.name="propulsion-trail";enginePorts.forEach((port,index)=>{
    const jet=new THREE.Group(),outerLength=.78,innerLength=.46,outer=new THREE.Mesh(new THREE.CylinderGeometry(.035,port.radius*.48,outerLength,14,3,true),new THREE.MeshBasicMaterial({color:accent,transparent:true,opacity:.13,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false,side:THREE.DoubleSide})),inner=new THREE.Mesh(new THREE.CylinderGeometry(.018,port.radius*.22,innerLength,12,2,true),new THREE.MeshBasicMaterial({color:0xe9ffff,transparent:true,opacity:.42,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false,side:THREE.DoubleSide})),flare=new THREE.Mesh(new THREE.RingGeometry(port.radius*.4,port.radius*.8,18),new THREE.MeshBasicMaterial({color:spec.accent,transparent:true,opacity:.72,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false,side:THREE.DoubleSide}));
    outer.rotation.x=inner.rotation.x=Math.PI/2;outer.position.z=outerLength/2;inner.position.z=innerLength/2;outer.name="exhaust-outer";inner.name="exhaust-core";flare.name="exhaust-flare";jet.position.set(port.x,port.y,port.z);jet.userData.phase=index*1.7;jet.userData.radius=port.radius;jet.add(outer,inner,flare);
    for(let particleIndex=0;particleIndex<9;particleIndex++){const particle=new THREE.Sprite(new THREE.SpriteMaterial({map:getExhaustParticleTexture(),color:particleIndex%3===0?0xeaffff:spec.accent,transparent:true,opacity:.6,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));particle.name="exhaust-particle";particle.userData.flowPhase=particleIndex/9;particle.userData.seed=index*2.7+particleIndex*.93;particle.userData.radius=port.radius;particle.position.z=.16+particleIndex*.22;particle.scale.setScalar(port.radius);jet.add(particle);}
    propulsionTrail.add(jet);
  });propulsionTrail.visible=true;root.userData.propulsionTrail=propulsionTrail;root.add(propulsionTrail);
  const hoverGlow=new THREE.Mesh(new THREE.CircleGeometry(1.3,32),new THREE.MeshBasicMaterial({color:accent,transparent:true,opacity:.13,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));hoverGlow.rotation.x=-Math.PI/2;hoverGlow.scale.set(1.45,2.2,1);hoverGlow.position.y=-.08;root.add(hoverGlow);
  if(new URLSearchParams(location.search).get("fleet")!=="classic"){
    void attachHull(root,spec.id,cockpit,propulsionTrail);
  }else if(variant===0){root.addEventListener("removed",()=>{root.userData.disposed=true;});attachAstraModel(root,cockpit);}
  else if(variant===3){root.addEventListener("removed",()=>{root.userData.disposed=true;});attachPulseModel(root,cockpit);}
  return root;
}

export function updatePropulsionTrail(root:THREE.Object3D,speed:number,nitro:boolean,time:number){
  let trail=root.userData.propulsionTrail as THREE.Group|undefined;if(!trail){const nested=root.getObjectByName("propulsion-trail");if(nested instanceof THREE.Group){trail=nested;root.userData.propulsionTrail=trail;}}if(!trail)return;
  spinTurbines(trail,time);
  trail.visible=root.visible&&speed>7;const speedFactor=clamp(speed/126,0,1.25),nitroStretch=nitro?2.35:1,bodyPulse=1+Math.sin(time*23)*.055;
  trail.children.forEach((jet,index)=>{
    const radius=jet.userData.radius??.28,jetPhase=jet.userData.phase??index,flowSpeed=nitro?2.75:1.55;jet.scale.set(bodyPulse,bodyPulse,1);
    jet.children.forEach(effect=>{
      if(effect instanceof THREE.Sprite&&effect.material instanceof THREE.SpriteMaterial){const phase=(time*flowSpeed+(effect.userData.flowPhase??0)+index*.11)%1,envelope=Math.sin(Math.PI*phase),seed=effect.userData.seed??index,spread=radius*(.12+phase*.72),size=radius*(.72+phase*2.25)*(nitro?1.42:1)*(1+Math.sin(time*18+seed)*.11);effect.position.set(Math.sin(time*15+seed+phase*9)*spread,Math.cos(time*13+seed*.7+phase*8)*spread*.72,.1+phase*(1.9+speedFactor*1.4)*nitroStretch);effect.scale.set(size,size,1);effect.material.opacity=(nitro?.9:.48+speedFactor*.22)*envelope*(1-phase*.5);return;}
      if(!(effect instanceof THREE.Mesh)||!(effect.material instanceof THREE.MeshBasicMaterial))return;
      if(effect.name==="exhaust-outer"){effect.scale.z=(.68+speedFactor*.28)*(nitro?1.18:1)*(1+Math.sin(time*16+jetPhase)*.08);effect.material.opacity=nitro?.34:.12+speedFactor*.08;}
      else if(effect.name==="exhaust-core"){effect.scale.z=(.7+speedFactor*.22)*(nitro?1.22:1)*(1+Math.sin(time*21+jetPhase)*.07);effect.material.opacity=nitro?.78:.4+speedFactor*.16;}
      else{const flarePulse=1+Math.sin(time*27+jetPhase)*.16;effect.scale.setScalar(flarePulse);effect.rotation.z=time*(nitro?2.4:1.1)+index;effect.material.opacity=nitro?.96:.5+speedFactor*.2;}
    });
  });
}

function createPlayerCraft(spec:ShipSpec=SHIPS[0],interior=true){const variant=Math.max(0,SHIPS.findIndex(ship=>ship.id===spec.id)),root=createRacer(spec,variant,interior);root.name=`${spec.name} cockpit craft`;root.scale.set(.72,.72,.72);root.userData.shipId=spec.id;const guns=createShipCannons();
  // The gun shoulders are inside the sealed footwell in first person.
  // Keep the flashes and the simulation's muzzle transforms intact.
  if(interior)for(const part of guns.children)if(!part.name.startsWith("cannon-flash"))part.visible=false;
  root.add(guns);return root;}

function createShieldDome(color:number,radius=2.75){const root=new THREE.Group(),shell=new THREE.Mesh(new THREE.SphereGeometry(radius,28,18),new THREE.MeshPhysicalMaterial({color,emissive:color,emissiveIntensity:.32,transparent:true,opacity:.075,roughness:.08,metalness:.18,clearcoat:1,side:THREE.BackSide,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false}));shell.scale.y=.66;root.add(shell);for(const [rotation,scale] of [[[Math.PI/2,0,0],[1,.66,1]],[[0,0,Math.PI/2],[1,.66,1]]] as const){const ring=new THREE.Mesh(new THREE.TorusGeometry(radius*.94,.025,7,56),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.58,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false}));ring.rotation.set(rotation[0],rotation[1],rotation[2]);ring.scale.set(scale[0],scale[1],scale[2]);root.add(ring);}const crown=new THREE.Mesh(new THREE.TorusGeometry(radius*.58,.018,6,48),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.34,depthWrite:false,toneMapped:false}));crown.rotation.x=Math.PI/2;crown.position.y=radius*.5;root.add(crown);root.visible=false;root.name="Escudo prismático de dois impactos";return root;}

export class FZoneEngine{
  private ambientLight=new THREE.HemisphereLight(0x75ecff,0x05050d,1.8);
  private worldLight=new THREE.DirectionalLight(0xbfefff,3.2);
  private nitroLevel:NitroLevel=loadNitroLevel();
  private nitroStrength=0;
  private readonly slipstream=new Slipstream();
  private nitroBlur!:NitroScreenBlur;
  private vrQuality!:VRQualityController;
  private chase=new ChaseCamera();
  private exterior:THREE.Group|null=null;
  private wasPresenting=false;
  private currentShip:ShipSpec=SHIPS[0];private currentTrack=TRACKS[0];private trackLayout=getTrackLayout(this.currentTrack.id);private storyEventIndex=0;private totalLaps=TOTAL_LAPS;
  readonly enhanced=(()=>{try{return (new URLSearchParams(location.search).get("art")??localStorage.getItem("fz-art"))!=="classic";}catch{return true;}})();
  private renderer:THREE.WebGLRenderer;private scene=new THREE.Scene();private trackWorld=new THREE.Group();private environmentWorld=new THREE.Group();private weaponWorld=new THREE.Group();private camera=new THREE.PerspectiveCamera(72,1,.05,1800);private clock=new THREE.Clock();private curve=makeTrack(this.trackLayout);private trackLength=this.curve.getLength();private rig=new THREE.Group();private pilotCabin=new THREE.Group();private cockpit=new THREE.Group();private ship=createPlayerCraft();private playerShield=createShieldDome(0x8af8ff);private keys=new Set<string>();private listeners:Array<()=>void>=[];private audio=new RaceAudio();private snapshot:RaceSnapshot={...INITIAL_SNAPSHOT,weaponSlots:[{weapon:null,ammo:0},{weapon:null,ammo:0}]};private gameMode:GameModeId="story";private distance=0;private previousProgress=0;private lateral=0;private lateralVelocity=0;private headingOffset=0;private speed=0;private boost=100;private boosting=false;private lastBoosting=false;private energyCharging=false;private lap=1;private lapTime=0;private bestLap:number|null=null;private elapsed=0;private lastEmit=0;private lastMapDraw=0;private hitCooldown=0;private messageTimeout=0;private countdownTime=0;private goTime=0;private countdownLabel:string|null=null;private lastCountdownLabel="";private drafting=false;private drifting=false;private rivals:Rival[]=[];private boostStreaks=new NitroTrails();private weaponPadPositions=[...this.trackLayout.boostPads];private weaponPickups:WeaponPickup[]=[];private projectilePool:Record<"machine-gun"|"missile",THREE.Group[]>={"machine-gun":[],missile:[]};private projectiles:Projectile[]=[];private explosions:ExplosionFx[]=[];private playerSlots:[WeaponSlot,WeaponSlot]=[{weapon:null,ammo:0},{weapon:null,ammo:0}];private activeWeaponSlot=0;private playerWeapon:WeaponId|null=null;private playerAmmo=0;private playerLives=STARTING_LIVES;private nextPlayerAttack=0;private playerShieldHits=0;private playerRespawnTimer=0;private playerInvulnerable=0;private playerFallTime=0;private playerEliminated=false;private fireCooldown=0;private weaponButtonReady=true;private switchWeaponReady=true;private mapButtonReady=true;private lastAirborne=false;private lastMagnetic=false;private mapSamples:THREE.Vector3[]=[];private mapCanvas=document.createElement("canvas");private mapTexture=new THREE.CanvasTexture(this.mapCanvas);private mapPanel=new THREE.Mesh(new THREE.PlaneGeometry(.48,.34),new THREE.MeshBasicMaterial({map:this.mapTexture,transparent:true,side:THREE.DoubleSide,depthTest:false,toneMapped:false}));private speedCanvas=document.createElement("canvas");private speedTexture=new THREE.CanvasTexture(this.speedCanvas);private speedPanel=new THREE.Mesh(new THREE.PlaneGeometry(.38,.2),new THREE.MeshBasicMaterial({map:this.speedTexture,transparent:true,side:THREE.DoubleSide,depthTest:false,toneMapped:false}));private countdownCanvas=document.createElement("canvas");private countdownTexture=new THREE.CanvasTexture(this.countdownCanvas);private countdownPanel=new THREE.Mesh(new THREE.PlaneGeometry(.78,.38),new THREE.MeshBasicMaterial({map:this.countdownTexture,transparent:true,depthTest:false,toneMapped:false}));private destroyed=false;
  private vrMenuCanvas=document.createElement("canvas");private vrMenuTexture=new THREE.CanvasTexture(this.vrMenuCanvas);private vrMenuPanel=new THREE.Mesh(new THREE.PlaneGeometry(2.46,1.73),new THREE.MeshBasicMaterial({map:this.vrMenuTexture,transparent:true,side:THREE.DoubleSide,toneMapped:false}));private previewShipKey="";private previewTrackKey="";private vrShipPreview=new THREE.Group();private vrTrackPreview=new THREE.Group();private vrMenuStep:VrMenuStep="mode";private vrMenuIndex=0;private vrMenuActive=false;private vrMenuButtonReady=true;private vrMenuAxisReady=true;private vrMenuAdjustReady=true;private vrPauseButtonReady=true;private vrOptionsReturn:"mode"|"pause"="mode";private audioSettings:AudioSettings={...DEFAULT_AUDIO_SETTINGS};
  private vrRaycaster=new THREE.Raycaster();private vrControllers:Array<ReturnType<THREE.WebGLRenderer["xr"]["getController"]>>=[];private vrPointerLines:THREE.Line[]=[];private vrPointerCursors:THREE.Mesh[]=[];private vrGrips:THREE.Group[]=[];private vrGloves:THREE.Group[]=[];private pilotWheel=createPilotWheel();private wheelGrip=new WheelGrip();private muzzleSide=1;private muzzleFlash=0;private vrPointerTargets:Array<number|null>=[null,null];
  constructor(private canvas:HTMLCanvasElement,private emit:(snapshot:RaceSnapshot)=>void,private syncAudioSettings?:(settings:AudioSettings)=>void,private syncVRQuality?:(quality:VRQualityId)=>void,private syncNitroLevel?:(level:NitroLevel)=>void){
    const quest=/OculusBrowser|Meta Quest/i.test(navigator.userAgent);this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:"high-performance"});this.renderer.setPixelRatio(Math.min(devicePixelRatio,quest?1:1.2));this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.35;this.renderer.xr.enabled=true;this.renderer.xr.setReferenceSpaceType("local-floor");this.vrQuality=new VRQualityController(this.renderer.xr);this.vrQuality.prepareSession();this.syncVRQuality?.(this.vrQuality.quality);this.scene.background=new THREE.Color(0x01040a);this.scene.fog=new THREE.FogExp2(0x020913,.0018);
    this.nitroBlur=new NitroScreenBlur(this.renderer);this.syncNitroLevel?.(this.nitroLevel);this.buildWorld();this.bindEvents();this.resize();void this.checkVR();this.emitSnapshot(true);this.renderer.setAnimationLoop((_time,xrFrame)=>{this.vrOrigin.update(xrFrame,this.vrMenuActive?1.5:1.28);this.loop();});
  }
  private buildWorld(){
    this.scene.add(this.ambientLight);const sun=this.worldLight;sun.position.set(60,100,30);this.scene.add(sun,this.trackWorld,this.environmentWorld,this.weaponWorld);this.buildTrackWorld();this.buildEnvironmentWorld();
    this.rig.add(this.vrOrigin.root);this.vrOrigin.root.add(this.camera);this.camera.position.set(0,1.28,.12);this.pilotCabin.position.y=PILOT_CABIN_LIFT;this.rig.add(this.pilotCabin);this.pilotCabin.add(this.ship,this.cockpit,this.playerShield);this.playerShield.position.set(0,.55,.15);this.ship.position.set(0,.02,.62);this.ship.visible=false;this.buildCockpit();this.buildVrMenu();this.buildVrControllers();this.buildBoostStreaks();this.scene.add(this.rig,this.slipstream);
    RIVAL_NAMES.forEach((name,index)=>{
      const variant=index%SHIPS.length,color=[MAGENTA,AMBER,0x795cff,0x4cff83,0xff5b3d,0x51dcff,0xff75cb][index%7];
      const root=createRacer(SHIPS[variant],variant),shield=createShieldDome(color,3.45);shield.position.y=.4;root.add(shield);root.scale.setScalar(.82);this.scene.add(root);const {lane,distance}=gridSlot(index);
      this.rivals.push({root,shield,boostUntil:0,nextBoost:0,name,distance,speed:rivalTargetSpeed(this.gameMode,index,this.storyEventIndex),lane,targetLane:lane,decisionTimer:.55+index*.23,color,lives:STARTING_LIVES,shieldHits:0,weapon:null,ammo:0,respawnTimer:0,invulnerable:0,fireCooldown:1+index*.3,eliminated:false});});this.updateTransforms(0);
  }
  private perfStart=0;
  private perfFrames=0;
  private perfDraws=0;
  private perfTarget:HTMLElement|null=null;
  watchPerformance(target:HTMLElement|null){
    this.perfTarget=target;
    this.perfStart=performance.now();this.perfFrames=0;this.perfDraws=0;
  }
  private recordFrame(extra:number){
    if(!this.perfTarget)return;
    const now=performance.now(),span=now-this.perfStart;
    this.perfFrames++;this.perfDraws+=this.mainCalls+extra;
    if(span>=1000){
      this.perfTarget.textContent=(this.enhanced?"RUSH":"CLÁSSICO")+"  ·  "+Math.round(1000*this.perfFrames/span)+" FPS  ·  "+Math.round(this.perfDraws/this.perfFrames)+" draws";
      this.perfStart=now;this.perfFrames=0;this.perfDraws=0;
    }
  }
  private mainCalls=0;
  private trafficClock?:{value:number};
  private upgradeScenery(){
    if(!this.enhanced)return;
    const id=this.trackLayout.id,city=id==="helix-verge"||id==="cloudline-metro";
    this.scene.environment?.dispose();
    const hdr=this.renderer.extensions.has("EXT_color_buffer_float")||this.renderer.extensions.has("EXT_color_buffer_half_float");
    this.scene.environment=hdr?radiance(id):null;
    this.scene.environmentIntensity=.78;
    const ground=id==="helix-verge"?-18.1:CIRCUIT_ART[id as keyof typeof CIRCUIT_ART].ground;
    if(city||id==="solar-foundry")this.environmentWorld.add(buildDistrict(this.curve,id,ground,clearsRoad));
    this.environmentWorld.traverse(obj=>{
      if(!(obj instanceof THREE.Mesh))return;
      if(obj.userData.dynamicSky)weatherMap(id,obj.material.map);
      if(obj.name==="Orbital Dusk panorama"||obj.userData.dynamicSky)atmosphere(obj.material,id);
      if(obj.name==="District blocks"||obj.name==="Batched dusk towers"||obj.name==="Grounded circuit buildings")glassDistrict(obj.material,id);
      if(obj.name==="Snow ridge backdrop"||obj.name==="Basalt crater backdrop"){
        obj.geometry.dispose();
        obj.geometry=erodedRidge(this.curve,ground,id==="rift-ascent");
      }
    });
    this.trafficClock=undefined;
    if(city||id==="solar-foundry"){
      const lanes=airLanes(this.curve,id);
      this.trafficClock=lanes.time;this.environmentWorld.add(lanes.mesh);
    }
    if(city)this.environmentWorld.add(skyline(this.curve,ground,id));
    if(id==="helix-verge")this.scene.fog=new THREE.FogExp2(0x978ea5,.00083);
  }
  private buildTrackWorld(){
    const layout=this.trackLayout,curve=this.curve;
    const sample=(p:number)=>frame(curve,p,layout);
    const rows=sections(curve,layout,sample),dusk=layout.id==="helix-verge";
    const deck=new THREE.Mesh(pavement(rows,curve.getLength(),layout),dusk?createDuskRoadMaterial():createCircuitRoadMaterial());
    deck.name="Racing surface";
    if(this.enhanced)deckFinish(deck.material,layout.id);
    this.trackWorld.add(deck,dusk?createDuskSection(curve,layout,sample,rows):createCircuitStructure(curve,layout,sample,clearsRoad,rows));
    this.addDropZoneWarnings();this.addEnergyStrips(rows);this.addJumpGates();this.addGate();
    if(this.enhanced){
      batchCircuitEnvironment(this.trackWorld);
      this.trackWorld.add(signs(this.curve,this.trackLayout,p=>frame(this.curve,p,this.trackLayout),clearsRoad));
    }
    this.addRails(rows);this.addWeaponPickups();this.addMagneticTunnels();}
  private disposeWorld(group:THREE.Group){group.traverse(object=>{if(object instanceof THREE.Sprite){object.material.map?.dispose();object.material.dispose();return;}if(!(object instanceof THREE.Mesh||object instanceof THREE.Points||object instanceof THREE.Line))return;if(object instanceof THREE.InstancedMesh)object.dispose();object.geometry.dispose();const materials=Array.isArray(object.material)?object.material:[object.material];materials.forEach(material=>{if((material instanceof THREE.MeshStandardMaterial||material instanceof THREE.MeshBasicMaterial)&&(material.map?.userData.helixOwned||material.map?.userData.sceneryOwned))material.map.dispose();material.dispose();});});group.clear();}
  private applyTrackTheme(){const dusk=this.trackLayout.id==="helix-verge";this.ambientLight.color.setHex(dusk?0xb2c0cc:0x75ecff);this.ambientLight.groundColor.setHex(dusk?0x8d7881:0x05050d);this.ambientLight.intensity=dusk?3.1:1.8;this.worldLight.color.setHex(dusk?0xffc497:0xbfefff);this.worldLight.intensity=dusk?2.8:3.2;if(dusk)this.worldLight.position.copy(DUSK_SUN_DIRECTION).multiplyScalar(1000);else this.worldLight.position.set(60,100,30);const theme=this.trackLayout.theme;this.scene.background=new THREE.Color(theme.sky);this.scene.fog=new THREE.FogExp2(theme.fog,theme.fogDensity);}
  private buildEnvironmentWorld(){this.applyTrackTheme();const environment=this.trackLayout.theme.environment;if(environment==="aurora-ridge")this.addAuroraRidge();else if(environment==="solar-foundry")this.addSolarFoundry();else if(environment==="magma-crown")this.addMagmaCrown();else if(environment==="cloudline-metro")this.addCloudlineMetro();else{this.environmentWorld.add(createDuskCity(this.curve));this.scene.fog=new THREE.FogExp2(0xaba6a0,.00055);}if(environment==="aurora-ridge")this.addStars();if(this.trackLayout.id!=="helix-verge"){const id=this.trackLayout.id as keyof typeof CIRCUIT_ART,art=CIRCUIT_ART[id];this.environmentWorld.add(createCircuitSky(id),createCircuitDistrict(this.curve,this.trackLayout,clearsRoad));this.scene.fog=new THREE.FogExp2(art.haze,art.density);this.ambientLight.color.setHex(art.light);this.ambientLight.groundColor.setHex(art.stone);this.ambientLight.intensity=id==="rift-ascent"?2.4:2.8;this.worldLight.color.setHex(art.light);this.worldLight.intensity=id==="magma-crown"?2:2.8;batchCircuitEnvironment(this.environmentWorld);}this.upgradeScenery();}
  private rebuildTrack(trackId:string){const next=TRACKS.find(track=>track.id===trackId&&track.available)??TRACKS[0];if(next.id===this.currentTrack.id)return;this.currentTrack=next;this.trackLayout=getTrackLayout(next.id);this.curve=makeTrack(this.trackLayout);this.trackLength=this.curve.getLength();this.mapSamples=[];this.weaponPadPositions=[...this.trackLayout.boostPads];this.clearCombatVisuals();this.disposeWorld(this.trackWorld);this.disposeWorld(this.environmentWorld);this.buildTrackWorld();this.buildEnvironmentWorld();this.updateTransforms(0);}
  private addRails(rows:Section[]){
    this.trackWorld.add(barriers(rows,this.trackLayout));
    const postMatrices:[THREE.Matrix4[],THREE.Matrix4[]]=[[],[]],postScale=new THREE.Vector3(1,1,1);for(let i=0;i<96;i++){const progress=i/96;if(isGap(progress,this.trackLayout)||isDropZone(progress,this.trackLayout))continue;const f=frame(this.curve,progress,this.trackLayout),bucket=i%8===0?0:1;for(const side of [-1,1]){const position=f.center.clone().addScaledVector(f.right,side*(TRACK_WIDTH/2+.12)).addScaledVector(f.up,.38);postMatrices[bucket].push(new THREE.Matrix4().compose(position,f.quaternion,postScale));}}const postGeometry=new THREE.BoxGeometry(.09,.85,.09);postMatrices.forEach((matrices,index)=>{const posts=new THREE.InstancedMesh(postGeometry,new THREE.MeshBasicMaterial({color:index===0?this.trackLayout.theme.accent:this.trackLayout.theme.rail,toneMapped:false}),matrices.length);matrices.forEach((matrix,matrixIndex)=>posts.setMatrixAt(matrixIndex,matrix));posts.instanceMatrix.needsUpdate=true;this.trackWorld.add(posts);});
  }
  private addDropZoneWarnings(){const material=new THREE.MeshBasicMaterial({color:0xff5b3d,toneMapped:false}),dark=new THREE.MeshStandardMaterial({color:0x120305,emissive:0x5c1008,emissiveIntensity:.7,metalness:.72,roughness:.3});for(const [start,end] of this.trackLayout.dropZones){for(const progress of [start,end]){const f=frame(this.curve,progress,this.trackLayout),group=new THREE.Group();group.position.copy(f.center);group.quaternion.copy(f.quaternion);for(const side of [-1,1]){const pillar=new THREE.Mesh(new THREE.BoxGeometry(.32,2.8,.32),dark);pillar.position.set(side*(TRACK_WIDTH/2+.15),1.4,0);group.add(pillar);for(let index=0;index<3;index++){const warning=new THREE.Mesh(new THREE.ConeGeometry(.3,.72,3),material);warning.rotation.z=side*-Math.PI/2;warning.position.set(side*(TRACK_WIDTH/2-.55-index*.85),.18,0);group.add(warning);}}this.trackWorld.add(group);}}}
  private addWeaponPickups(){this.weaponPickups=[];this.weaponPadPositions.forEach((progress,index)=>{const f=frame(this.curve,progress,this.trackLayout),lane=[-11,0,11][index%3],root=new THREE.Group(),model=new THREE.Group(),accent=index%2?this.trackLayout.theme.accent:this.trackLayout.theme.rail,crystal=new THREE.Mesh(new THREE.OctahedronGeometry(1.3,1),new THREE.MeshPhysicalMaterial({color:0x07131c,emissive:accent,emissiveIntensity:.48,metalness:.82,roughness:.16,clearcoat:1,transparent:true,opacity:.94}));crystal.rotation.y=Math.PI/4;model.add(crystal);const cageMaterial=new THREE.MeshBasicMaterial({color:accent,transparent:true,opacity:.86,toneMapped:false}),cage=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(2.7,2.7,2.7)),new THREE.LineBasicMaterial({color:accent,transparent:true,opacity:.82,toneMapped:false}));cage.userData.detail=true;model.add(cage);for(let ringIndex=0;ringIndex<2;ringIndex++){const ring=new THREE.Mesh(new THREE.TorusGeometry(1.72+ringIndex*.24,.035,6,36),cageMaterial);ring.rotation.set(Math.PI/2,ringIndex?Math.PI/2:0,0);ring.userData.detail=true;model.add(ring);}const core=new THREE.Mesh(new THREE.IcosahedronGeometry(.38,1),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.92,toneMapped:false}));model.add(core);const base=new THREE.Mesh(new THREE.CylinderGeometry(2.25,2.5,.08,8),new THREE.MeshBasicMaterial({color:accent,transparent:true,opacity:.32,toneMapped:false}));base.position.y=-1.68;root.add(base,model);root.position.copy(f.center).addScaledVector(f.right,lane).addScaledVector(f.up,1.72);root.quaternion.copy(f.quaternion);root.name="Caixa holográfica de armamento";this.trackWorld.add(root);this.weaponPickups.push({root,model,progress,lane,cooldown:0,phase:index*1.37});});}
  private addEnergyStrips(rows:Section[]){
    const charge=new Panels();
    for(let i=0;i<rows.length-1;i++){
      const a=rows[i],b=rows[i+1];
      if(a.gap||!isEnergyZone((a.p+b.p)/2,this.trackLayout))continue;
      for(const s of [-1,1]){
        charge.strip(a,b,s*19,-.017,s*23,-.017,0x116c60);
        for(const x of [19,22.77])charge.strip(a,b,s*x,.002,s*(x+.21),.002,0x50ffc1);
        if(Math.floor(a.p*this.trackLength/10)%2===0){
          charge.strip(a,b,s*20.85,.01,s*21.15,.01,0xa2ffe2);
        }
      }
    }
    this.trackWorld.add(charge.mesh("Energy lanes",true));
  }
  private addJumpGates(){for(const [start,end] of this.trackLayout.gaps){for(const [progress,color] of [[start-.006,this.trackLayout.theme.accent],[end+.006,this.trackLayout.theme.rail]] as const){const f=frame(this.curve,progress,this.trackLayout),group=new THREE.Group();group.position.copy(f.center);group.quaternion.copy(f.quaternion);const bar=new THREE.Mesh(new THREE.BoxGeometry(TRACK_WIDTH,.08,.65),new THREE.MeshBasicMaterial({color,toneMapped:false}));bar.position.y=.04;group.add(bar);for(const side of [-1,1]){const beacon=new THREE.Mesh(new THREE.ConeGeometry(.16,.9,6),new THREE.MeshBasicMaterial({color,toneMapped:false}));beacon.position.set(side*(TRACK_WIDTH/2-.3),.48,0);group.add(beacon);}this.trackWorld.add(group);}}}
  private addMagneticTunnels(){
    for(const range of this.trackLayout.magnetic){
      this.trackWorld.add(magneticTunnel(this.curve,this.trackLayout,range));
    }
  }
  private addGate(){
    this.trackWorld.add(gantry(frame(this.curve,0,this.trackLayout),this.trackLayout));
  }
  private addCity(){const towers=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:0x07131d,emissive:0x082b38,emissiveIntensity:.45,metalness:.68,roughness:.35}),260),matrix=new THREE.Matrix4(),color=new THREE.Color();for(let i=0;i<260;i++){const angle=i*2.399,radius=95+(i%23)*12,height=8+(i*13%19);matrix.compose(new THREE.Vector3(Math.cos(angle)*radius,height/2-8,Math.sin(angle)*radius),new THREE.Quaternion(),new THREE.Vector3(5+i%5,height,5+(i*3)%7));towers.setMatrixAt(i,matrix);color.setHex(i%9===0?0x114a5d:0x06121b);towers.setColorAt(i,color);}this.environmentWorld.add(towers);const floor=new THREE.Mesh(new THREE.CircleGeometry(520,72),new THREE.MeshBasicMaterial({color:this.trackLayout.theme.ground}));floor.rotation.x=-Math.PI/2;floor.position.y=-8.2;this.environmentWorld.add(floor);}
  private addAuroraRidge(){
    const ground=new THREE.Mesh(new THREE.CircleGeometry(1500,96),new THREE.MeshStandardMaterial({color:this.trackLayout.theme.ground,roughness:.95,metalness:.08}));ground.rotation.x=-Math.PI/2;ground.position.y=-240;this.environmentWorld.add(ground);
    const colors=[0x65ffb5,0x58d9ff,0xc889ff];for(let layer=0;layer<3;layer++){const positions:number[]=[],indices:number[]=[],segments=54;for(let index=0;index<=segments;index++){const phase=index/segments,x=-1100+phase*2200,z=-690+layer*280+Math.sin(phase*Math.PI*3+layer)*95,centerY=720+layer*48+Math.sin(phase*Math.PI*4+layer*.8)*44,height=125+Math.sin(phase*Math.PI*2+layer)*32;positions.push(x,centerY-height/2,z,x,centerY+height/2,z);}for(let index=0;index<segments;index++){const a=index*2,b=a+1,c=a+2,d=a+3;indices.push(a,c,b,b,c,d);}const geometry=new THREE.BufferGeometry();geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));geometry.setIndex(indices);geometry.computeVertexNormals();const curtain=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color:colors[layer],transparent:true,opacity:.08+layer*.025,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));if(this.enhanced){
      const alpha=[];
      for(let i=0;i<=segments;i++)alpha.push(i/segments,0,i/segments,1);
      geometry.setAttribute("uv",new THREE.Float32BufferAttribute(alpha,2));
      curtain.material.opacity=.44;
      curtain.material.onBeforeCompile=s=>{
        s.vertexShader="varying vec2 arc;\n"+s.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n arc=uv;");
        s.fragmentShader="varying vec2 arc;\n"+s.fragmentShader.replace("#include <opaque_fragment>",`
          float h=arc.y+.12*sin(arc.x*43.)+.08*cos(arc.x*26.);
          float veil=smoothstep(.0,.24,h)*(1.-smoothstep(.24,.86,h));
          float column=.71+.13*sin(arc.x*420.)+.08*cos(arc.x*929.)+.06*sin(arc.x*117.);
          diffuseColor.a*=veil*column*smoothstep(0.,.15,min(arc.x,1.-arc.x));
          #include <opaque_fragment>
        `);
      };
    }
    curtain.rotation.y=-.22+layer*.18;this.environmentWorld.add(curtain);}
    const sun=new THREE.Mesh(new THREE.SphereGeometry(42,28,18),new THREE.MeshBasicMaterial({color:0xffd6a3,toneMapped:false}));sun.position.set(520,310,-610);this.environmentWorld.add(sun);
  }
  private addSolarFoundry(){
    const ground=new THREE.Mesh(new THREE.CircleGeometry(1700,96),new THREE.MeshStandardMaterial({color:this.trackLayout.theme.ground,roughness:.92,metalness:.18}));ground.rotation.x=-Math.PI/2;ground.position.y=-58;this.environmentWorld.add(ground);
    const sunCanvas=document.createElement("canvas");sunCanvas.width=sunCanvas.height=128;const sunContext=sunCanvas.getContext("2d");if(sunContext){const glow=sunContext.createRadialGradient(64,64,8,64,64,64);glow.addColorStop(0,"rgba(255,255,226,1)");glow.addColorStop(.42,"rgba(255,220,145,1)");glow.addColorStop(.72,"rgba(255,157,70,.48)");glow.addColorStop(1,"rgba(255,125,45,0)");sunContext.fillStyle=glow;sunContext.fillRect(0,0,128,128);}const sunTexture=new THREE.CanvasTexture(sunCanvas),sun=new THREE.Sprite(new THREE.SpriteMaterial({map:sunTexture,color:0xffffff,transparent:true,blending:THREE.AdditiveBlending,depthTest:false,depthWrite:false,sizeAttenuation:false,toneMapped:false}));sun.position.set(-900,620,-780);sun.scale.set(.17,.17,1);sun.renderOrder=-1;this.environmentWorld.add(sun);const sunLight=new THREE.DirectionalLight(0xffd09b,3.6);sunLight.position.copy(sun.position);this.environmentWorld.add(sunLight);
    const panelGeometry=new THREE.BoxGeometry(30,1.1,18),panelMaterial=new THREE.MeshPhysicalMaterial({color:0x17354b,emissive:0x164560,emissiveIntensity:.32,metalness:.86,roughness:.2,clearcoat:.7}),panels=new THREE.InstancedMesh(panelGeometry,panelMaterial,88),matrix=new THREE.Matrix4(),quaternion=new THREE.Quaternion(),scale=new THREE.Vector3(1,1,1);for(let index=0;index<88;index++){const angle=index/88*Math.PI*2,radius=1180+(index%6)*45,x=Math.cos(angle)*radius,z=Math.sin(angle)*radius,y=-43+(index%4)*2;quaternion.setFromEuler(new THREE.Euler(-.16,angle+.3,0));matrix.compose(new THREE.Vector3(x,y,z),quaternion,scale);panels.setMatrixAt(index,matrix);}this.environmentWorld.add(panels);
    const towerMaterial=new THREE.MeshStandardMaterial({color:0x5b3826,emissive:0x39170c,emissiveIntensity:.38,metalness:.72,roughness:.42});for(let index=0;index<14;index++){const angle=index/14*Math.PI*2+.16,radius=1120+(index%3)*150,height=85+(index%4)*28,tower=new THREE.Mesh(new THREE.CylinderGeometry(18+(index%2)*7,25+(index%2)*8,height,10),towerMaterial);tower.position.set(Math.cos(angle)*radius,-58+height/2,Math.sin(angle)*radius);this.environmentWorld.add(tower);const crown=new THREE.Mesh(new THREE.TorusGeometry(22+(index%2)*8,2.4,7,24),new THREE.MeshBasicMaterial({color:index%2?this.trackLayout.theme.rail:this.trackLayout.theme.accent,toneMapped:false}));crown.rotation.x=Math.PI/2;crown.position.set(tower.position.x,-58+height,tower.position.z);this.environmentWorld.add(crown);}
    const channelMaterial=new THREE.MeshBasicMaterial({color:0xff5a24,transparent:true,opacity:.58,toneMapped:false});for(const radius of [420,610]){const channel=new THREE.Mesh(new THREE.TorusGeometry(radius,2.4,6,96),channelMaterial);channel.rotation.x=Math.PI/2;channel.position.y=-54;this.environmentWorld.add(channel);}
    const refineryMaterial=new THREE.MeshStandardMaterial({color:0x713823,emissive:0x2b0d08,emissiveIntensity:.28,metalness:.78,roughness:.38}),coolMaterial=new THREE.MeshStandardMaterial({color:0x203d46,emissive:0x0d2933,emissiveIntensity:.42,metalness:.88,roughness:.26});for(let index=0;index<18;index++){const progress=(.035+index*.057)%1,f=frame(this.curve,progress,this.trackLayout),side=index%2===0?-1:1,distance=76+(index%3)*15,candidate=f.center.clone().addScaledVector(f.right,side*distance);candidate.y=-58;if(!this.hasTrackClearance(candidate,18))continue;const refinery=new THREE.Group(),base=new THREE.Mesh(new THREE.CylinderGeometry(10,13,18,10),refineryMaterial),stack=new THREE.Mesh(new THREE.CylinderGeometry(3.2,5.2,38,10),coolMaterial),cap=new THREE.Mesh(new THREE.TorusGeometry(4.2,.7,6,16),new THREE.MeshBasicMaterial({color:index%3===0?0x69d9e8:0xff9a48,toneMapped:false}));base.position.y=9;stack.position.y=35;cap.rotation.x=Math.PI/2;cap.position.y=54;refinery.add(base,stack,cap);refinery.position.copy(candidate);this.environmentWorld.add(refinery);}

  }
  private addMagmaCrown(){
    const basalt=new THREE.Mesh(new THREE.CircleGeometry(1750,96),new THREE.MeshStandardMaterial({color:this.trackLayout.theme.ground,roughness:.96,metalness:.12}));basalt.rotation.x=-Math.PI/2;basalt.position.y=-205;this.environmentWorld.add(basalt);
    const lavaMaterial=createLavaSurfaceMaterial(),lava=new THREE.Mesh(new THREE.CircleGeometry(570,72),lavaMaterial);lava.rotation.x=-Math.PI/2;lava.position.y=-201;this.environmentWorld.add(lava);
    for(const radius of [180,345,510]){const current=new THREE.Mesh(new THREE.TorusGeometry(radius,4.5,8,96),new THREE.MeshBasicMaterial({color:radius===345?0xffb33c:0xff5a1f,transparent:true,opacity:.7,toneMapped:false}));current.rotation.x=Math.PI/2;current.position.y=-198;this.environmentWorld.add(current);}
    const craterWall=new THREE.Mesh(new THREE.TorusGeometry(625,72,10,88),new THREE.MeshStandardMaterial({color:0x281013,emissive:0x3a0b07,emissiveIntensity:.42,roughness:.88,flatShading:true}));craterWall.rotation.x=Math.PI/2;craterWall.position.y=-260;this.environmentWorld.add(craterWall);
    const spireMaterial=new THREE.MeshStandardMaterial({color:0x180d13,emissive:0x2c0a0c,emissiveIntensity:.28,roughness:.9,flatShading:true});for(let index=0;index<38;index++){const angle=index/38*Math.PI*2+.11,radius=1180+(index%5)*58,height=90+(index*37%180),spire=new THREE.Mesh(new THREE.ConeGeometry(24+(index%4)*9,height,6),spireMaterial);spire.position.set(Math.cos(angle)*radius,-205+height/2,Math.sin(angle)*radius);spire.rotation.y=angle;this.environmentWorld.add(spire);}
    const platformMaterial=new THREE.MeshPhysicalMaterial({color:0x40363a,emissive:0x56120c,emissiveIntensity:.3,metalness:.84,roughness:.3});for(let index=0;index<14;index++){const progress=(.04+index*.071)%1,f=frame(this.curve,progress,this.trackLayout),side=index%2===0?-1:1,candidate=f.center.clone().addScaledVector(f.right,side*(82+(index%3)*14));candidate.y=Math.max(-155,candidate.y-28);if(!this.hasTrackClearance(candidate,20))continue;const platform=new THREE.Mesh(new THREE.CylinderGeometry(17,22,12,8),platformMaterial);platform.position.copy(candidate);this.environmentWorld.add(platform);const foundationHeight=candidate.y-6-(-205);if(foundationHeight>0){const foundation=new THREE.Mesh(new THREE.CylinderGeometry(11,16,foundationHeight,8),platformMaterial);foundation.position.set(candidate.x,-205+foundationHeight/2,candidate.z);this.environmentWorld.add(foundation);}const beacon=new THREE.Mesh(new THREE.CylinderGeometry(1.1,1.8,28,8),new THREE.MeshBasicMaterial({color:index%2?0xffa43a:0xff4a1f,toneMapped:false}));beacon.position.copy(candidate);beacon.position.y+=20;this.environmentWorld.add(beacon);}
    const furnaceLight=new THREE.PointLight(0xff4a1f,11,1500,1.4);furnaceLight.position.set(0,-40,0);this.environmentWorld.add(furnaceLight);
    const emberPositions:number[]=[];for(let index=0;index<420;index++){const angle=index*2.399,radius=160+(index*47%1060),height=-80+(index*67%690);emberPositions.push(Math.cos(angle)*radius,height,Math.sin(angle)*radius);}const emberGeometry=new THREE.BufferGeometry();emberGeometry.setAttribute("position",new THREE.Float32BufferAttribute(emberPositions,3));this.environmentWorld.add(new THREE.Points(emberGeometry,new THREE.PointsMaterial({color:0xff7a32,size:1.45,transparent:true,opacity:.72,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false})));
    const volcanicGlow=new THREE.Mesh(new THREE.SphereGeometry(95,24,14),new THREE.MeshBasicMaterial({color:0xff5a24,transparent:true,opacity:.28,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));volcanicGlow.position.set(1250,620,900);this.environmentWorld.add(volcanicGlow);
  }
  private addCloudlineMetro(){
    const cloudDeck=new THREE.Mesh(new THREE.CircleGeometry(1900,96),new THREE.MeshBasicMaterial({color:this.trackLayout.theme.ground,transparent:true,opacity:.88}));cloudDeck.rotation.x=-Math.PI/2;cloudDeck.position.y=105;this.environmentWorld.add(cloudDeck);
    const cloudMaterial=new THREE.MeshBasicMaterial({color:0xf1ffff,transparent:true,opacity:.34,depthWrite:false}),cloudGeometry=new THREE.SphereGeometry(1,10,7),clouds=new THREE.InstancedMesh(cloudGeometry,cloudMaterial,72),matrix=new THREE.Matrix4(),quaternion=new THREE.Quaternion();for(let index=0;index<72;index++){const angle=index*2.399,radius=340+(index%12)*105,x=Math.cos(angle)*radius,z=Math.sin(angle)*radius,y=105+(index%5)*11;matrix.compose(new THREE.Vector3(x,y,z),quaternion,new THREE.Vector3(75+(index%4)*25,12+(index%3)*6,42+(index%5)*14));clouds.setMatrixAt(index,matrix);}this.environmentWorld.add(clouds);
    const towerMaterial=new THREE.MeshPhysicalMaterial({color:0x315a70,emissive:0x17445c,emissiveIntensity:.34,metalness:.82,roughness:.24,clearcoat:.45}),windowMaterial=new THREE.MeshBasicMaterial({color:0x9ff5ff,toneMapped:false});for(let index=0;index<28;index++){const angle=index/28*Math.PI*2,radius=150+(index%4)*55,height=80+(index*29%155),tower=new THREE.Mesh(new THREE.BoxGeometry(38+(index%3)*12,height,38+(index%4)*9),towerMaterial);tower.position.set(Math.cos(angle)*radius,105+height/2,Math.sin(angle)*radius);tower.rotation.y=-angle+.25;
      if(!clearsRoad(this.curve,tower.position,new THREE.Vector3(32,height/2+5,33))){
        tower.geometry.dispose();continue;
      }
      this.environmentWorld.add(tower);const crown=new THREE.Mesh(new THREE.BoxGeometry(30+(index%3)*10,2,30+(index%4)*8),windowMaterial);crown.position.set(tower.position.x,105+height+2,tower.position.z);crown.rotation.y=tower.rotation.y;this.environmentWorld.add(crown);}
    const flightLevel=Math.max(...this.curve.getSpacedPoints(720).map(p=>p.y))+64;
    const transitMaterial=new THREE.MeshBasicMaterial({color:0xff4fa3,toneMapped:false});for(let lane=0;lane<3;lane++){const points:Array<THREE.Vector3>=[];for(let index=0;index<=32;index++){const phase=index/32*Math.PI*2,radius=1040+lane*115;points.push(new THREE.Vector3(Math.cos(phase)*radius,flightLevel+lane*42+Math.sin(phase*3)*18,Math.sin(phase)*radius*.56));}this.environmentWorld.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points,true,"centripetal"),96,.65,5,true),transitMaterial));}
    const trafficGeometry=new THREE.BoxGeometry(12,3,4),trafficMaterial=new THREE.MeshBasicMaterial({color:0xff4fa3,toneMapped:false}),traffic=new THREE.InstancedMesh(trafficGeometry,trafficMaterial,34),trafficMatrix=new THREE.Matrix4(),trafficRotation=new THREE.Quaternion();for(let index=0;index<34;index++){const angle=index/34*Math.PI*2,radius=1080+(index%3)*115;trafficRotation.setFromEuler(new THREE.Euler(0,-angle,0));trafficMatrix.compose(new THREE.Vector3(Math.cos(angle)*radius,flightLevel+20+(index%4)*44,Math.sin(angle)*radius*.56),trafficRotation,new THREE.Vector3(1,1,1));traffic.setMatrixAt(index,trafficMatrix);}this.environmentWorld.add(traffic);
    const skySun=new THREE.Mesh(new THREE.SphereGeometry(72,28,18),new THREE.MeshBasicMaterial({color:0xfff1b0,toneMapped:false}));skySun.position.set(1450,900,1100);this.environmentWorld.add(skySun);
    const daylight=new THREE.DirectionalLight(0xfff6dc,3.2);daylight.position.set(-540,850,-260);this.environmentWorld.add(daylight);
  }
  private hasTrackClearance(position:THREE.Vector3,radius:number){const clearance=TRACK_WIDTH/2+radius+12;for(let index=0;index<1440;index++){const trackPoint=this.curve.getPointAt(index/1440),dx=position.x-trackPoint.x,dz=position.z-trackPoint.z;if(dx*dx+dz*dz<clearance*clearance)return false;}return true;}
  private addStars(){const positions:number[]=[],aurora=this.trackLayout.theme.environment==="aurora-ridge",count=aurora?540:900;for(let i=0;i<count;i++){const radius=(aurora?420:180)+(i*43%(aurora?520:460)),angle=i*4.17,y=(aurora?210:35)+(i*29%(aurora?420:230));positions.push(Math.cos(angle)*radius,y,Math.sin(angle)*radius);}const geometry=new THREE.BufferGeometry();geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));this.environmentWorld.add(new THREE.Points(geometry,new THREE.PointsMaterial({color:aurora?0xe5fbff:0xbbefff,size:aurora?.75:.6,sizeAttenuation:true})));}
  private throttleInput=0;
  private brakeInput=0;
  private deckVersion=0;
  private driveCanvas=document.createElement("canvas");
  private driveTexture=new THREE.CanvasTexture(this.driveCanvas);
  private loadInterior(){
    const version=++this.deckVersion;
    const fallback=this.cockpit.getObjectByName(this.currentShip.id+"-interior");
    if(!fallback)return;
    void loadDeck().then(asset=>{
      if(this.destroyed||version!==this.deckVersion||fallback.parent!==this.cockpit)return;
      const {cell,wheel}=buildDeck(asset,this.currentShip);
      const display=new THREE.Mesh(new THREE.PlaneGeometry(.31,.22),
        new THREE.MeshBasicMaterial({map:this.driveTexture,toneMapped:false}));
      display.position.set(-.528,.87,-.807);display.rotation.set(-.32,.35,0);
      cell.add(display);
      this.cockpit.remove(fallback);
      this.disposeWorld(fallback as THREE.Group);
      this.cockpit.add(cell);
      const rotor=this.pilotWheel.rotor;
      for(const mesh of rotor.children.slice(0,3))mesh.visible=false;
      rotor.add(wheel);
      this.drawSpeedPanel(this.speed*3.6,this.boost,this.energyCharging);
    }).catch(error=>console.warn("Using backup flight instruments",error));
  }
  private buildCockpit(){
    this.deckVersion++;
    this.cockpit.remove(this.pilotWheel.mount);
    const rotor=this.pilotWheel.rotor,previous=rotor.getObjectByName("BlenderYoke");
    if(previous){rotor.remove(previous);this.disposeWorld(previous as THREE.Group);}
    for(const mesh of rotor.children.slice(0,3))mesh.visible=true;
    this.driveCanvas.width=384;this.driveCanvas.height=272;
    this.cockpit.remove(this.mapPanel,this.speedPanel,this.countdownPanel);this.cockpit.traverse(object=>{if(!(object instanceof THREE.Mesh))return;if(object instanceof THREE.InstancedMesh)object.dispose();object.geometry.dispose();const materials=Array.isArray(object.material)?object.material:[object.material];materials.forEach(material=>material.dispose());});this.cockpit.clear();
    this.cockpit.add(createAstraCabin(this.currentShip));
    this.cockpit.add(this.pilotWheel.mount);
    if(this.renderer.xr.isPresenting)this.loadInterior();
    tintPilotGear(this.pilotWheel.rotor,this.currentShip.accent);
    for(const glove of this.vrGloves)tintPilotGear(glove,this.currentShip.accent);
    this.mapCanvas.width=512;this.mapCanvas.height=360;this.mapPanel.visible=false;this.cockpit.add(this.mapPanel);this.drawCockpitMap(0);
    this.speedCanvas.width=512;this.speedCanvas.height=256;this.speedPanel.visible=false;this.cockpit.add(this.speedPanel);this.drawSpeedPanel(0,100,false);
    this.countdownCanvas.width=512;this.countdownCanvas.height=256;this.countdownPanel.position.set(0,1.58,-2.35);this.countdownPanel.renderOrder=20;this.countdownPanel.visible=false;this.cockpit.add(this.countdownPanel);this.drawCountdownPanel(null);
    mountAstraDisplay(this.speedPanel,"speed");
    mountAstraDisplay(this.mapPanel,"map");
  }
  private buildVrMenu(){this.vrMenuCanvas.width=1536;this.vrMenuCanvas.height=1080;
    this.vrMenuTexture.colorSpace=THREE.SRGBColorSpace;
    this.vrMenuPanel.position.set(0,1.5,-2.05);this.vrMenuPanel.renderOrder=24;this.vrMenuPanel.visible=false;this.vrShipPreview.position.set(.49,1.75,-1.69);this.vrShipPreview.scale.setScalar(.51);
    this.vrShipPreview.rotation.x=.32;this.vrShipPreview.visible=false;this.vrTrackPreview.position.set(.49,1.78,-1.69);this.vrTrackPreview.scale.setScalar(.48);this.vrTrackPreview.visible=false;this.rig.add(this.vrMenuPanel,this.vrShipPreview,this.vrTrackPreview);this.drawVrMenu();}
  private readonly pilotArms=new PilotArms();
  private buildVrControllers(){this.rig.add(this.pilotArms);for(let index=0;index<2;index++){
    const controller=this.renderer.xr.getController(index),grip=this.renderer.xr.getControllerGrip(index),glove=createPilotGlove(index===0),lineGeometry=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3(0,0,-1)]),line=new THREE.Line(lineGeometry,new THREE.LineBasicMaterial({color:0xf2f0e8,transparent:true,opacity:.55,depthTest:false,toneMapped:false})),cursor=new THREE.Mesh(new THREE.RingGeometry(.012,.022,20),new THREE.MeshBasicMaterial({color:0xff4d2a,side:THREE.DoubleSide,depthTest:false,toneMapped:false}));
    line.scale.z=4;line.renderOrder=28;line.visible=false;cursor.renderOrder=29;cursor.visible=false;glove.visible=false;tintPilotGear(glove,this.currentShip.accent);controller.add(line);grip.add(glove);
    const onSelect=()=>this.selectVrPointer(index),onConnected=(event:THREE.Event&{data?:XRInputSource})=>{const handedness=event.data?.handedness??"none";controller.userData.handedness=handedness;grip.userData.handedness=handedness;grip.userData.source=event.data;setPilotGloveHandedness(glove,handedness);this.updatePilotHands();},onDisconnected=()=>{controller.userData.handedness="none";grip.userData.handedness="none";delete grip.userData.source;glove.visible=false;this.wheelGrip.disconnect(index);};
    controller.addEventListener("selectstart",onSelect);controller.addEventListener("connected",onConnected);controller.addEventListener("disconnected",onDisconnected);this.listeners.push(()=>{controller.removeEventListener("selectstart",onSelect);controller.removeEventListener("connected",onConnected);controller.removeEventListener("disconnected",onDisconnected);});
    this.vrOrigin.root.add(controller,grip);this.scene.add(cursor);this.vrControllers.push(controller);this.vrGrips.push(grip);this.vrGloves.push(glove);this.vrPointerLines.push(line);this.vrPointerCursors.push(cursor);
  }}
  private buildBoostStreaks(){this.boostStreaks.position.set(0,1.28,.12);this.rig.add(this.boostStreaks);}
  private bindEvents(){
    const unlock=()=>{void this.audio.start();};
    this.addEvent(window,"pointerup",unlock);
    this.addEvent(window,"click",unlock);
    this.addEvent(window,"keydown",unlock);
    this.addEvent(window,"resize",()=>this.resize());this.addEvent(window,"keydown",event=>{this.keys.add(event.code);if(event.code==="Escape")this.togglePause();if(event.code==="KeyM"&&!event.repeat)this.toggleMinimap();});this.addEvent(window,"keyup",event=>this.keys.delete(event.code));this.renderer.xr.addEventListener("sessionstart",()=>{this.loadInterior();this.snapshot.vrActive=true;this.snapshot.inputMode="vr";const racing=this.snapshot.phase==="racing"||this.snapshot.phase==="countdown";this.cockpit.visible=racing;this.ship.visible=racing;this.mapPanel.visible=racing&&this.snapshot.minimapVisible;this.speedPanel.visible=racing;this.vrMenuPanel.visible=this.vrMenuActive;this.vrShipPreview.visible=this.vrMenuActive&&(this.vrMenuStep==="ship"||this.vrMenuStep==="mode");this.vrTrackPreview.visible=this.vrMenuActive&&this.vrMenuStep==="track";this.renderer.setPixelRatio(1);this.vrQuality.onSessionStart();this.nitroBlur.release();this.updatePilotHands();this.emitSnapshot(true);});this.renderer.xr.addEventListener("sessionend",()=>{this.ship.position.set(0,.02,.62);this.vrQuality.onSessionEnd();this.snapshot.vrActive=false;this.vrMenuActive=false;this.vrMenuPanel.visible=false;this.vrShipPreview.visible=false;this.vrTrackPreview.visible=false;const racing=this.snapshot.phase==="racing"||this.snapshot.phase==="countdown";this.cockpit.visible=racing;this.ship.visible=racing;this.hideVrPointers();this.pilotArms.count=0;this.vrGloves.forEach(glove=>glove.visible=false);this.wheelGrip.reset();this.mapPanel.visible=false;this.speedPanel.visible=false;this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.2));this.resize();this.emitSnapshot(true);});}
  private addEvent<K extends keyof WindowEventMap>(target:Window,type:K,fn:(event:WindowEventMap[K])=>void){target.addEventListener(type,fn);this.listeners.push(()=>target.removeEventListener(type,fn));}
  private async checkVR(){const xr=navigator.xr;this.snapshot.vrApiAvailable=Boolean(xr);this.snapshot.vrChecked=true;this.emitSnapshot(true);if(!xr)return;try{this.snapshot.vrSupported=await xr.isSessionSupported("immersive-vr");}catch{this.snapshot.vrSupported=false;}this.emitSnapshot(true);}
  setAudioSettings(settings:AudioSettings){this.audioSettings={master:clamp(settings.master,0,1),music:clamp(settings.music,0,1),sfx:clamp(settings.sfx,0,1),muted:Boolean(settings.muted),leftHanded:Boolean(settings.leftHanded)};this.audio.setSettings(this.audioSettings);this.updatePilotHands();this.syncAudioSettings?.({...this.audioSettings});}
  setNitroLevel(value:unknown){this.nitroLevel=nitroLevel(value);saveNitroLevel(this.nitroLevel);this.syncNitroLevel?.(this.nitroLevel);if(this.nitroLevel==="off")this.nitroStrength=0;}
  setVRQuality(value:unknown){this.vrQuality.select(value);this.syncVRQuality?.(this.vrQuality.quality);}
  private adjustVrAudio(index:number,direction=1){if(index===6){this.setNitroLevel(nextNitroLevel(this.nitroLevel,direction));return;}if(index===5){this.vrQuality.cycle(direction);this.syncVRQuality?.(this.vrQuality.quality);return;}if(index===3){this.setAudioSettings({...this.audioSettings,muted:!this.audioSettings.muted});return;}if(index===4){this.setAudioSettings({...this.audioSettings,leftHanded:!this.audioSettings.leftHanded});return;}const keys=["master","music","sfx"] as const,key=keys[index];if(!key)return;const value=Math.round(clamp(this.audioSettings[key]+direction*.05,0,1)*20)/20;this.setAudioSettings({...this.audioSettings,[key]:value});}
  configureRace(mode:GameModeId,shipId=SHIPS[0].id,storyEventIndex=0,trackId=TRACKS[0].id){this.gameMode=mode;this.currentShip=SHIPS.find(ship=>ship.id===shipId)??SHIPS[0];if(this.ship.userData.shipId!==this.currentShip.id)this.replacePlayerCraft();this.storyEventIndex=clamp(Math.round(storyEventIndex),0,STORY_EVENTS.length-1);this.rebuildTrack(mode==="story"?storyTrackId(this.storyEventIndex):trackId);const event=STORY_EVENTS[this.storyEventIndex],support=RIVAL_NAMES.filter(name=>name!==event.rival);this.totalLaps=mode==="story"?event.laps:this.currentTrack.laps;this.rivals.forEach((rival,index)=>{rival.root.visible=mode!=="arcade";rival.name=mode==="story"?(index===this.rivals.length-1?event.rival:support[index]):RIVAL_NAMES[index];});this.resetRaceState();this.countdownLabel=null;this.snapshot.phase="menu";this.emitSnapshot(true);}
  private replacePlayerCraft(){if(this.exterior){this.pilotCabin.remove(this.exterior);this.disposeWorld(this.exterior);this.exterior=null;}this.chase.reset();const previous=this.ship,next=createPlayerCraft(this.currentShip);next.position.set(0,.02,.62);next.rotation.copy(previous.rotation);next.visible=previous.visible;this.pilotCabin.remove(previous);previous.traverse(object=>{if(!(object instanceof THREE.Mesh))return;if(object instanceof THREE.InstancedMesh)object.dispose();object.geometry.dispose();const materials=Array.isArray(object.material)?object.material:[object.material];materials.forEach(material=>material.dispose());});this.ship=next;this.pilotCabin.add(this.ship);this.buildCockpit();}
  returnToMenu(){this.audio.selectMusic("menu");this.snapshot.phase="menu";this.speed=0;this.boosting=false;this.lastBoosting=false;this.energyCharging=false;this.countdownPanel.visible=false;this.audio.update(0,0,false,false);if(this.renderer.xr.isPresenting){this.openVrMenu("mode");}this.emitSnapshot(true);}
  private vrOrigin=new VrOrigin();
  private async requestVrSession(){if(!globalThis.isSecureContext)throw new Error("O modo VR exige uma página HTTPS segura");if(!navigator.xr)throw new Error("A API WebXR não apareceu. Abra no Meta Quest Browser e recarregue a página");this.vrQuality.prepareSession();const session=await navigator.xr.requestSession("immersive-vr",{optionalFeatures:["local-floor","bounded-floor","hand-tracking"]});await this.renderer.xr.setSession(session);const space=this.renderer.xr.getReferenceSpace();if(space)this.vrOrigin.begin(space);const end=()=>{this.vrOrigin.end();this.camera.position.set(0,1.28,.12);this.camera.quaternion.identity();};session.addEventListener("end",end,{once:true});}
  async enterVRLobby(){this.audio.selectMusic("menu");void this.audio.start();this.snapshot.phase="menu";this.vrMenuActive=true;this.vrMenuStep="mode";this.vrMenuIndex=0;this.drawVrMenu();try{await this.requestVrSession();this.vrMenuPanel.visible=true;this.speedPanel.visible=false;this.mapPanel.visible=false;this.emitSnapshot(true);}catch(error){this.vrMenuActive=false;throw error;}}
  async enterVR(){void this.audio.start();const shouldStart=this.snapshot.phase==="menu"||this.snapshot.phase==="finished";await this.requestVrSession();if(shouldStart)this.start();}
  start(){this.audio.selectMusic(this.trackLayout.id);void this.audio.start();if(this.snapshot.phase==="paused"){this.resumeRace();return;}this.vrMenuActive=false;this.vrMenuPanel.visible=false;this.vrShipPreview.visible=false;this.vrTrackPreview.visible=false;this.cockpit.visible=true;this.ship.visible=true;this.speedPanel.visible=this.renderer.xr.isPresenting;this.mapPanel.visible=this.renderer.xr.isPresenting&&this.snapshot.minimapVisible;this.resetRaceState();this.snapshot.phase="countdown";this.drawCountdownPanel("3");this.countdownPanel.visible=true;this.pulse(.18,45);this.emitSnapshot(true);this.clock.getDelta();}
  private resetRaceState(){this.throttleInput=0;this.brakeInput=0;this.ship.position.set(0,.02,.62);this.ship.rotation.set(0,0,0);this.cockpit.rotation.set(0,0,0);this.cockpit.position.set(0,0,0);this.wheelGrip.reset();this.pilotWheel.rotor.rotation.z=0;this.muzzleFlash=0;this.chase.reset();this.distance=0;this.previousProgress=0;this.lateral=0;this.lateralVelocity=0;this.headingOffset=0;this.speed=0;this.boost=100;this.boosting=false;this.lastBoosting=false;this.energyCharging=false;this.lap=1;this.lapTime=0;this.bestLap=null;this.elapsed=0;this.lastEmit=0;this.lastMapDraw=0;this.drafting=false;this.drifting=false;this.hitCooldown=0;this.messageTimeout=0;this.mapButtonReady=true;this.weaponButtonReady=true;this.switchWeaponReady=true;this.fireCooldown=0;this.lastAirborne=false;this.lastMagnetic=false;this.playerSlots=[{weapon:null,ammo:0},{weapon:null,ammo:0}];this.activeWeaponSlot=0;this.syncActiveWeapon();this.playerLives=this.gameMode==="story"?STORY_LIVES:STARTING_LIVES;
    this.nextPlayerAttack=this.gameMode==="story"?12:2;
    this.playerShieldHits=0;this.playerRespawnTimer=0;this.playerInvulnerable=0;this.playerFallTime=0;this.playerEliminated=false;this.playerShield.visible=false;this.clearCombatVisuals();this.weaponPickups.forEach(pickup=>{pickup.cooldown=0;pickup.root.visible=true;});this.snapshot.message="";this.snapshot.speed=0;this.snapshot.displaySpeed=0;this.snapshot.boost=100;this.snapshot.progress=0;this.snapshot.opponents=[];this.snapshot.weapon=null;this.snapshot.ammo=0;this.snapshot.weaponSlots=[{weapon:null,ammo:0},{weapon:null,ammo:0}];this.snapshot.activeWeaponSlot=0;this.snapshot.shieldHits=0;this.snapshot.lives=this.snapshot.maxLives=this.playerLives;this.snapshot.eliminated=false;this.countdownTime=3.05;this.goTime=0;this.countdownLabel="3";this.lastCountdownLabel="3";this.drawSpeedPanel(0,100,false);this.rivals.forEach((rival,index)=>{const {lane,distance}=gridSlot(index);rival.heading=0;rival.lateralVelocity=0;rival.distance=distance;rival.boostUntil=0;rival.nextBoost=10+(index%2)*7;rival.speed=rivalTargetSpeed(this.gameMode,index,this.storyEventIndex);rival.lane=lane;rival.targetLane=lane;rival.decisionTimer=.55+(index%5)*.23;rival.lives=STARTING_LIVES;rival.shieldHits=0;rival.weapon=null;rival.ammo=0;rival.respawnTimer=0;rival.invulnerable=0;rival.fireCooldown=1+index*.3;rival.eliminated=false;rival.shield.visible=false;rival.root.visible=this.gameMode!=="arcade";});}
  toggleMinimap(){this.snapshot.minimapVisible=!this.snapshot.minimapVisible;this.mapPanel.visible=this.snapshot.vrActive&&this.snapshot.minimapVisible;if(this.mapPanel.visible)this.drawCockpitMap((this.distance/this.trackLength)%1);this.emitSnapshot(true);}
  pauseScreen(){if(!this.renderer.xr.isPresenting&&this.snapshot.phase==="racing"){this.keys.clear();this.togglePause();}}
  private togglePause(){if(this.snapshot.phase==="racing"){this.snapshot.phase="paused";this.boosting=false;this.lastBoosting=false;if(this.renderer.xr.isPresenting)this.openVrMenu("pause");}else if(this.snapshot.phase==="paused")this.resumeRace();this.audio.update(this.speed,0,false,false);this.emitSnapshot(true);}
  private resumeRace(){this.snapshot.phase="racing";this.vrMenuActive=false;this.vrMenuPanel.visible=false;this.hideVrPointers();this.cockpit.visible=this.ship.visible=this.playerRespawnTimer<=0;this.playerShield.visible=this.playerShieldHits>0;this.speedPanel.visible=this.renderer.xr.isPresenting;this.mapPanel.visible=this.renderer.xr.isPresenting&&this.snapshot.minimapVisible;this.clock.getDelta();this.emitSnapshot(true);}
  private vrPausePressed(sources:XRInputSource[]){const offhand=sources.find(source=>source.handedness===(this.audioSettings.leftHanded?'right':'left'))?.gamepad;return Boolean(offhand?.buttons[4]?.pressed&&offhand?.buttons[5]?.pressed)||sources.some(source=>Array.from(source.gamepad?.buttons??[]).slice(6).some(button=>button.pressed));}
  private readControls(dt:number):ControlState{let steer=(this.keys.has("KeyD")||this.keys.has("ArrowRight")?1:0)-(this.keys.has("KeyA")||this.keys.has("ArrowLeft")?1:0),throttle=this.keys.has("KeyW")||this.keys.has("ArrowUp")?1:0,brake=this.keys.has("KeyS")||this.keys.has("ArrowDown")?1:0,boost=this.keys.has("ShiftLeft")||this.keys.has("ShiftRight")||this.keys.has("Space"),fire=this.keys.has("KeyE")||this.keys.has("KeyF"),switchWeapon=this.keys.has("KeyQ"),map=false,pause=false,mode:InputMode="keyboard";const sources=Array.from(this.renderer.xr.getSession()?.inputSources??[]);if(sources.length){const left=sources.find(source=>source.handedness==="left")?.gamepad,right=sources.find(source=>source.handedness==="right")?.gamepad,dominant=this.audioSettings.leftHanded?left:right,offhand=this.audioSettings.leftHanded?right:left,axes=offhand?.axes??[];steer=deadzone(axes.length>=4?axes[2]??0:axes[0]??0);throttle=dominant?.buttons[1]?.value??0;brake=offhand?.buttons[0]?.value??0;boost=Boolean(dominant?.buttons[4]?.pressed);fire=Boolean(dominant?.buttons[0]?.pressed);switchWeapon=Boolean(dominant?.buttons[5]?.pressed);map=Boolean(offhand?.buttons[4]?.pressed||offhand?.buttons[5]?.pressed);pause=this.vrPausePressed(sources);const wheelSteer=this.readWheel(sources,dt,steer);if(wheelSteer!==null)steer=wheelSteer;mode="vr";}else{this.wheelGrip.reset();this.pilotWheel.rotor.rotation.z=0;const pad=screenPad();if(pad&&!this.renderer.xr.isPresenting){steer=deadzone(pad.axes[0]??0)||steer;throttle=Math.max(throttle,pad.buttons[7]?.value??0);brake=Math.max(brake,pad.buttons[6]?.value??0);boost||=Boolean(pad.buttons[0]?.pressed||pad.buttons[5]?.pressed);fire||=Boolean(pad.buttons[1]?.pressed||pad.buttons[2]?.pressed);switchWeapon||=Boolean(pad.buttons[3]?.pressed);map=Boolean(pad.buttons[8]?.pressed);pause=Boolean(pad.buttons[9]?.pressed);mode="gamepad";}}return{steer,throttle,brake,boost,fire,switchWeapon,map,pause,mode};}
  private loop(){if(this.destroyed)return;const dt=Math.min(this.clock.getDelta(),.05);if(this.snapshot.phase==="countdown")this.updateCountdown(dt);else if(this.snapshot.phase==="racing")this.updateRace(dt);else{this.audio.update(0,0,false,false);if(this.renderer.xr.isPresenting&&this.vrMenuActive){this.updateVrPointers();this.updateVrMenu();if(this.vrShipPreview.visible){const now=performance.now();this.vrShipPreview.rotation.y+=dt*.42;this.vrShipPreview.position.y=1.75+Math.sin(now*.0015)*.011;updatePropulsionTrail(this.vrShipPreview,96,Math.sin(now*.00135)>.5,now/1000);}if(this.vrTrackPreview.visible)this.vrTrackPreview.rotation.y+=dt*.2;}this.updateTransforms(dt);}this.renderView(dt);}
  private updateCountdown(dt:number){this.audio.update(0,0,false,true);if(this.renderer.xr.isPresenting){
      const controls=this.readControls(dt);
      poseVrCockpit(this.ship,this.cockpit,controls.steer,0);
    }
    this.countdownTime=Math.max(0,this.countdownTime-dt);const label=this.countdownTime>2?"3":this.countdownTime>1?"2":this.countdownTime>0?"1":"GO";if(label!==this.lastCountdownLabel){this.lastCountdownLabel=label;this.countdownLabel=label;this.drawCountdownPanel(label);this.pulse(label==="GO"?.42:.2,label==="GO"?90:45);this.emitSnapshot(true);}if(this.countdownTime<=0){this.snapshot.phase="racing";this.goTime=.8;this.showMessage("Propulsores liberados");this.emitSnapshot(true);}this.updateTransforms(dt);}
  private updateRace(dt:number){
    const controls=this.readControls(dt);this.throttleInput=controls.throttle;this.brakeInput=controls.brake;this.snapshot.inputMode=controls.mode;if(!controls.pause)this.vrPauseButtonReady=true;if(controls.pause&&this.vrPauseButtonReady){this.vrPauseButtonReady=false;this.togglePause();return;}
    this.updateCombatTimers(dt);this.updateWeaponPickups(dt);this.updateCombat(dt);if(this.snapshot.phase==="finished")return;if(this.playerFallTime>0){this.playerFallTime=Math.max(0,this.playerFallTime-dt);this.lapTime+=dt;this.elapsed+=dt;this.speed=Math.max(0,this.speed-42*dt);this.distance+=this.speed*dt*.08;this.audio.update(this.speed,0,false,true);this.updateRivals(dt,0);this.updateRivalWeapons(dt);if(this.playerFallTime===0)this.damageRacer("player","fall");else this.updateTransforms(dt);if(this.elapsed-this.lastEmit>.05){this.lastEmit=this.elapsed;this.emitSnapshot();}return;}if(this.playerRespawnTimer>0){this.lapTime+=dt;this.elapsed+=dt;this.audio.update(0,0,false,true);this.updateRivals(dt,0);this.updateRivalWeapons(dt);this.updateTransforms(dt);if(this.elapsed-this.lastEmit>.05){this.lastEmit=this.elapsed;this.emitSnapshot();}return;}
    if(this.goTime>0){this.goTime-=dt;if(this.goTime<=0){this.countdownLabel=null;this.countdownPanel.visible=false;this.emitSnapshot(true);}}
    if(controls.map&&this.mapButtonReady){this.toggleMinimap();this.mapButtonReady=false;}else if(!controls.map)this.mapButtonReady=true;
    if(controls.switchWeapon&&this.switchWeaponReady){this.switchWeaponSlot();this.switchWeaponReady=false;}else if(!controls.switchWeapon)this.switchWeaponReady=true;
    this.handlePlayerWeapon(controls.fire,dt);
    this.boosting=controls.boost&&this.boost>1&&this.speed>24;
    if(this.boosting&&!this.lastBoosting){this.audio.boostHit();this.showMessage("Nitro acionado");this.pulse(.24,55);}this.lastBoosting=this.boosting;
    const acceleration=.82+this.currentShip.stats.acceleration*.07,topSpeed=104+this.currentShip.stats.topSpeed*5.5,boostPower=.75+this.currentShip.stats.boost*.08;this.speed=advanceSpeed(this.speed,controls.throttle,controls.brake,this.boosting,dt,{topSpeed,acceleration,boostPower});if(controls.throttle<.03&&controls.brake<.03&&!this.boosting&&this.speed<.75)this.speed=0;
    const projectedProgress=((this.distance+this.speed*dt)/this.trackLength)%1,airborne=isGap(projectedProgress,this.trackLayout),magnetic=Math.abs(magneticBank(projectedProgress,this.trackLayout))>.1;
    this.audio.update(this.speed,controls.throttle,this.boosting,true,magnetic);
    const currentFrame=frame(this.curve,(this.distance/this.trackLength)%1,this.trackLayout),nextForward=this.curve.getTangentAt(projectedProgress),trackTurn=Math.atan2(nextForward.dot(currentFrame.right),nextForward.dot(currentFrame.forward)),steering=steerShip(this.headingOffset,this.lateralVelocity,controls.steer,this.speed,this.currentShip.stats.handling,controls.brake,airborne,trackTurn,dt);
    this.headingOffset=steering.heading;this.lateralVelocity=steering.lateralVelocity;this.lateral+=this.lateralVelocity*dt;
    this.drifting=!airborne&&controls.brake>.12&&Math.abs(controls.steer)>.28&&this.speed>46;
    if(this.renderer.xr.isPresenting){
      poseVrCockpit(this.ship,this.cockpit,controls.steer,this.headingOffset);
    }else{
      this.ship.rotation.y+=(-this.headingOffset-this.ship.rotation.y)*Math.min(1,dt*7);
      this.ship.rotation.z+=(-controls.steer*.13-this.ship.rotation.z)*Math.min(1,dt*6);
    }
    this.distance+=steering.forwardSpeed*dt;const progress=(this.distance/this.trackLength)%1,edge=TRACK_WIDTH/2-1.65,dropZone=!airborne&&isDropZone(progress,this.trackLayout);this.energyCharging=!airborne&&isEnergyZone(progress,this.trackLayout)&&Math.abs(this.lateral)>TRACK_WIDTH/2-5.5;this.boost=updateBoostEnergy(this.boost,this.boosting,this.energyCharging,dt);if(this.energyCharging&&this.boost<99&&this.messageTimeout<=0)this.showMessage("Recarga lateral ativa");
    if(dropZone&&Math.abs(this.lateral)>TRACK_WIDTH/2+1.2)this.beginPlayerFall();else if(!airborne&&!dropZone&&Math.abs(this.lateral)>edge){const side=Math.sign(this.lateral)||1;this.lateral=side*edge;this.lateralVelocity=-side*Math.max(4,Math.abs(this.lateralVelocity)*.42);if(this.hitCooldown<=0){this.speed*=collisionRetention(this.currentShip.stats.body);this.snapshot.impactPulse+=1;this.hitCooldown=.42;this.showMessage("Rebote na barreira");this.pulse(.38,78);}}
    if(airborne&&!this.lastAirborne){this.speed=Math.max(this.speed,88);this.showMessage("Salto orbital");this.pulse(.28,65);}
    if(magnetic&&!this.lastMagnetic){this.showMessage("Aderência magnética");this.pulse(.18,45);}
    this.lastAirborne=airborne;this.lastMagnetic=magnetic;this.hitCooldown-=dt;this.lapTime+=dt;this.elapsed+=dt;
    if(progress<this.previousProgress&&this.speed>10){this.bestLap=this.bestLap===null?this.lapTime:Math.min(this.bestLap,this.lapTime);this.lap+=1;this.lapTime=0;if(this.lap>this.totalLaps){this.lap=this.totalLaps;this.snapshot.phase="finished";this.boosting=false;this.lastBoosting=false;this.audio.update(this.speed,0,false,false);this.speed*=.7;this.showMessage("Prova concluída");if(this.renderer.xr.isPresenting)this.openVrMenu("results");}else {
      if(this.gameMode==="story"&&this.playerShieldHits===0){this.playerShieldHits=1;this.playerShield.visible=true;}
      this.showMessage(`Volta ${this.lap}`);
    }}
    this.previousProgress=progress;this.updateRivals(dt,controls.throttle);this.checkWeaponPickups(progress);this.updateRivalWeapons(dt);this.resolveRivalCollisions();this.updateTransforms(dt);
    if(this.messageTimeout>0){this.messageTimeout-=dt;if(this.messageTimeout<=0)this.snapshot.message="";}
    if(this.elapsed-this.lastEmit>.05){this.lastEmit=this.elapsed;this.emitSnapshot();}
  }
  private activeRivals(){return this.gameMode==="arcade"?[]:this.rivals;}
  private updateRivals(dt:number,throttle:number){
    const laneLimit=TRACK_WIDTH/2-2.3,active=this.activeRivals();
    // Select by race distance, not by starting slot. A retiree or a pilot
    // stuck far behind must not leave a permanent hole at the front.
    let first:Rival|undefined,second:Rival|undefined;
    for(const rival of active){
      if(!this.racerAlive(rival))continue;
      if(!first||rival.distance>first.distance){second=first;first=rival;}
      else if(!second||rival.distance>second.distance)second=rival;
    }
    active.forEach((rival,index)=>{
      if(rival.eliminated||rival.respawnTimer>0)return;
      const base=rivalTargetSpeed(this.gameMode,index,this.storyEventIndex);
      const lead=rival.distance-this.distance;
      // Two challengers can make a short pass, without moving or teleporting
      // any racer. They must catch up and leave a lane free first.
      const contender=rival===first||rival===second;
      if(contender&&lead< -14&&this.elapsed>=rival.nextBoost&&this.speed>100){
        rival.boostUntil=this.elapsed+4.6;
        rival.nextBoost=this.elapsed+17;
        rival.decisionTimer=0;
      }
      const passing=contender&&this.elapsed<rival.boostUntil&&lead<28;
      const pace=passing?Math.min(148,this.speed+18):racePace(base,index,lead,this.speed,contender);
      rival.speed+=(pace-rival.speed)*(1-Math.exp(-dt*1.8));
      const previousLap=Math.floor(rival.distance/this.trackLength);
      const launch=Math.min(1,(this.elapsed+.35)/2.7);
      rival.distance+=(rival.speed+Math.sin(this.elapsed*.7+index)*3.2)*dt*launch;
      if(this.gameMode==="story"&&rival.shieldHits===0&&Math.floor(rival.distance/this.trackLength)>previousLap){
        rival.shieldHits=1;
        rival.shield.visible=true;
      }
      rival.decisionTimer-=dt;
      if(rival.decisionTimer<=0){rival.decisionTimer=.75+(index%3)*.24;const rivalProgress=((rival.distance/this.trackLength)%1+1)%1,nextPickup=!rival.weapon?this.weaponPickups.map(pickup=>({pickup,ahead:(pickup.progress-rivalProgress+1)%1})).filter(candidate=>candidate.pickup.cooldown<=0&&candidate.ahead>0&&candidate.ahead<.018).sort((a,b)=>a.ahead-b.ahead)[0]?.pickup:null,aheadOfPlayer=signedTrackDelta(rival.distance,this.distance,this.trackLength);if(passing)rival.targetLane=clamp(this.lateral+(index%2?7:-7),-laneLimit,laneLimit);else if(nextPickup)rival.targetLane=nextPickup.lane;else if(this.gameMode==="cup"&&aheadOfPlayer>5&&aheadOfPlayer<30&&index%2===0)rival.targetLane=clamp(this.lateral+(index%4===0?-1.4:1.4),-laneLimit,laneLimit);else rival.targetLane=clamp(Math.sin(this.elapsed*.42+index*1.73)*laneLimit*.82,-laneLimit,laneLimit);}
      for(const other of active){if(other===rival||other.eliminated||other.respawnTimer>0)continue;const delta=signedTrackDelta(other.distance,rival.distance,this.trackLength);if(delta>0&&delta<10&&Math.abs(other.lane-rival.lane)<3.2)rival.targetLane=clamp(rival.lane+(index%2===0?-4.2:4.2),-laneLimit,laneLimit);}
      const rivalProgress=(rival.distance/this.trackLength)%1,rf=frame(this.curve,rivalProgress,this.trackLayout),ahead=this.curve.getTangentAt((rivalProgress+rival.speed*dt/this.trackLength)%1),turn=Math.atan2(ahead.dot(rf.right),ahead.dot(rf.forward)),steer=clamp((rival.targetLane-rival.lane)*.12-(rival.heading??0)*2,-1,1),motion=steerShip(rival.heading??0,rival.lateralVelocity??0,steer,rival.speed,SHIPS[index%SHIPS.length].stats.handling,0,isGap(rivalProgress,this.trackLayout),turn,dt);rival.heading=motion.heading;rival.lateralVelocity=motion.lateralVelocity;rival.lane+=motion.lateralVelocity*dt;if(!isGap(rivalProgress,this.trackLayout)){if(isDropZone(rivalProgress,this.trackLayout)&&Math.abs(rival.lane)>TRACK_WIDTH/2+1.2)this.damageRacer(rival,"fall");else if(!isDropZone(rivalProgress,this.trackLayout))rival.lane=clamp(rival.lane,-laneLimit,laneLimit);}
    });
    this.drafting=false;if(this.speed>32&&throttle>.15)for(const rival of active){if(rival.eliminated||rival.respawnTimer>0)continue;const ahead=signedTrackDelta(rival.distance,this.distance,this.trackLength);if(ahead>5&&ahead<30&&Math.abs(rival.lane-this.lateral)<2.8){this.drafting=true;break;}}
    if(this.drafting)this.speed=Math.min(164,this.speed+11*dt);
  }
  private resolveRivalCollisions(){
    if(this.hitCooldown>0)return;
    const active=this.activeRivals();for(let index=0;index<active.length;index++){const rival=active[index];if(rival.eliminated||rival.respawnTimer>0)continue;const longitudinal=signedTrackDelta(rival.distance,this.distance,this.trackLength),lateralGap=this.lateral-rival.lane;if(Math.abs(longitudinal)>4.5||Math.abs(lateralGap)>2.65)continue;const side=Math.abs(lateralGap)>.15?Math.sign(lateralGap):(index%2===0?-1:1);const story=this.gameMode==="story";this.lateralVelocity+=(story ? .32 : 1)*side*(7.5+Math.min(5,this.speed*.025))*(1.25-this.currentShip.stats.body*.1);rival.lane=clamp(rival.lane-side*(1.8+this.currentShip.stats.body*.35),-21.7,21.7);rival.targetLane=rival.lane;this.speed*=story ? .985 : longitudinal>0?collisionRetention(this.currentShip.stats.body):.94;rival.speed=Math.max(82,rival.speed*(longitudinal>0?1.025:.96));this.snapshot.impactPulse+=1;this.hitCooldown=story?1.1:.48;this.showMessage(longitudinal>0?"Choque frontal":"Contato lateral");this.pulse(.46,95);break;}
  }
  private updateWeaponPickups(dt:number){for(const pickup of this.weaponPickups){if(pickup.cooldown>0){pickup.cooldown=Math.max(0,pickup.cooldown-dt);if(pickup.cooldown===0)pickup.root.visible=true;}pickup.model.rotation.y+=dt*.85;pickup.model.rotation.x=Math.sin(this.elapsed*.7+pickup.phase)*.08;pickup.model.position.y=Math.sin(this.elapsed*2.1+pickup.phase)*.2;}}
  private syncActiveWeapon(){const slot=this.playerSlots[this.activeWeaponSlot];this.playerWeapon=slot.weapon;this.playerAmmo=slot.ammo;this.updatePilotHands();}
  private updateActiveSlot(ammo:number,weapon=this.playerWeapon){this.playerSlots[this.activeWeaponSlot]={weapon,ammo};this.syncActiveWeapon();}
  private switchWeaponSlot(){this.activeWeaponSlot=this.activeWeaponSlot===0?1:0;this.syncActiveWeapon();const label=this.playerWeapon?WEAPON_LABELS[this.playerWeapon]:"slot vazio";this.showMessage(`Slot ${this.activeWeaponSlot+1} · ${label}`);this.pulse(.12,28);}
  private updatePilotHands(dt=0){
    const {rotor}=this.pilotWheel;
    this.pilotArms.count=0;
    this.vrGloves.forEach((glove,index)=>{
      const grip=this.vrGrips[index],held=this.wheelGrip.held.has(index);
      mountPilotGlove(glove,grip,rotor,held);
      glove.visible=this.renderer.xr.isPresenting&&grip.visible&&grip.userData.handedness!=="none"&&Boolean(grip.userData.handedness);
      if(glove.visible){
        const source:XRInputSource|undefined=grip.userData.source;
        animateFingers(glove,source?.gamepad?.buttons??[],held,dt);
        this.pilotArms.follow(glove,held,this.vrMenuActive?1.5:1.28);
      }
      if(!this.vrMenuActive)this.vrPointerLines[index].visible=false;
    });
  }
  private gripColor=new THREE.Color();
  private readWheel(sources:XRInputSource[],dt:number,stick:number){
    const inverse=gripToWheel(this.vrOrigin.root,this.pilotCabin,this.pilotWheel.mount);
    const hands=this.vrGrips.map((grip,id)=>{
      const source=sources.find(s=>s.handedness===grip.userData.handedness);
      return {id,side:source?.handedness==="left"?-1:1,
        position:grip.position.clone().applyMatrix4(inverse),
        snap:source?.gamepad?.buttons[3]?.pressed?1:0,
        tracked:Boolean(source?.gripSpace)&&grip.visible};
    });
    const previous=this.wheelGrip.held.size,steer=this.wheelGrip.update(hands,dt,(this.snapshot.phase==="racing"||this.snapshot.phase==="countdown")&&!this.vrMenuActive&&!this.vrPausePressed(sources)&&!this.playerEliminated&&this.playerRespawnTimer<=0&&this.playerFallTime<=0);
    if(steer===null)this.wheelGrip.angle=-stick*WHEEL_POSE.maxAngle;
    this.pilotWheel.rotor.rotation.z=this.wheelGrip.angle;
    for(const hand of hands){
      this.gripColor.set(this.wheelGrip.held.has(hand.id)?this.currentShip.accent:nearHandle(hand,this.wheelGrip.angle)?0xffffff:0x405367);
      this.pilotWheel.targets.setColorAt(hand.side<0?0:1,this.gripColor);
    }
    this.pilotWheel.targets.instanceColor!.needsUpdate=true;
    if(this.wheelGrip.held.size>previous)this.pulse(.14,30);
    return steer;
  }
  private checkWeaponPickups(progress:number){if(!this.playerEliminated&&this.playerRespawnTimer<=0)for(const pickup of this.weaponPickups){const gap=Math.min(Math.abs(progress-pickup.progress),1-Math.abs(progress-pickup.progress));if(pickup.cooldown<=0&&gap<.006&&Math.abs(this.lateral-pickup.lane)<4){this.grantWeapon("player",pickup);break;}}for(const rival of this.activeRivals()){if(rival.weapon||rival.eliminated||rival.respawnTimer>0)continue;const rivalProgress=((rival.distance/this.trackLength)%1+1)%1;for(const pickup of this.weaponPickups){const gap=Math.min(Math.abs(rivalProgress-pickup.progress),1-Math.abs(rivalProgress-pickup.progress));if(pickup.cooldown<=0&&gap<.006&&Math.abs(rival.lane-pickup.lane)<4){this.grantWeapon(rival,pickup);break;}}}}
  private grantWeapon(racer:RacerRef,pickup:WeaponPickup){const weapon=rollWeapon(),ammo=weaponAmmo(weapon);pickup.cooldown=WEAPON_RESPAWN_SECONDS;pickup.root.visible=false;if(racer==="player"){const stored=storeWeapon(this.playerSlots,this.activeWeaponSlot,weapon);this.playerSlots=stored.slots;this.activeWeaponSlot=stored.target;this.syncActiveWeapon();this.showMessage(`${WEAPON_LABELS[weapon]} no slot ${stored.target+1}${stored.replaced?` · substituiu ${WEAPON_LABELS[stored.replaced]}`:""}`);this.pulse(.2,50);}else{racer.weapon=weapon;racer.ammo=ammo;racer.fireCooldown=.65+Math.random()*.8;}this.audio.weaponPickup();}
  private racerDistance(racer:RacerRef){return racer==="player"?this.distance:racer.distance;}
  private racerLane(racer:RacerRef){return racer==="player"?this.lateral:racer.lane;}
  private racerWorldPosition(racer:RacerRef){return racer==="player"?this.rig.getWorldPosition(new THREE.Vector3()):racer.root.getWorldPosition(new THREE.Vector3());}
  private racerAlive(racer:RacerRef){return racer==="player"?!this.playerEliminated&&this.playerRespawnTimer<=0&&this.playerFallTime<=0:!racer.eliminated&&racer.respawnTimer<=0;}
  private nearestTarget(owner:RacerRef,maxDistance=330){const candidates:RacerRef[]=[];if(owner!=="player"&&this.elapsed>=this.nextPlayerAttack&&this.playerInvulnerable<=0)candidates.push("player");for(const rival of this.activeRivals())if(rival!==owner)candidates.push(rival);let target:RacerRef|null=null,best=maxDistance;for(const candidate of candidates){if(!this.racerAlive(candidate))continue;const ahead=circularDistance(this.racerDistance(candidate),this.racerDistance(owner),this.trackLength);if(ahead>4&&ahead<best){best=ahead;target=candidate;}}return target;}
  private shipAim(side=1){this.ship.updateWorldMatrix(true,false);return shipCannonPose(this.ship.matrixWorld,side);}
  private aimedTarget(){const aim=this.shipAim();let target:RacerRef|null=null,best=Infinity;for(const rival of this.activeRivals()){if(!this.racerAlive(rival))continue;const offset=rival.root.getWorldPosition(new THREE.Vector3()).sub(aim.origin),distance=offset.length(),alignment=offset.normalize().dot(aim.direction);if(alignment>.72&&distance<best){best=distance;target=rival;}}return target;}
  private handlePlayerWeapon(fire:boolean,dt:number){this.fireCooldown=Math.max(0,this.fireCooldown-dt);if(!fire)this.weaponButtonReady=true;if(!fire||!this.playerWeapon)return;if(this.playerWeapon==="machine-gun"){if(this.fireCooldown<=0){this.spawnProjectile("machine-gun","player",this.aimedTarget()??this.nearestTarget("player",180));const ammo=this.playerAmmo-1;this.updateActiveSlot(Math.max(0,ammo),ammo>0?"machine-gun":null);this.fireCooldown=.105;if(ammo<=0)this.showMessage("Carregador esgotado");}return;}if(!this.weaponButtonReady)return;this.weaponButtonReady=false;if(this.playerWeapon==="shield"){this.playerShieldHits=SHIELD_HITS;this.playerShield.visible=true;this.audio.shieldOn();this.showMessage("Domo prismático ativo · outro slot permanece livre");this.pulse(.3,80);this.updateActiveSlot(0,null);return;}const target=this.aimedTarget();if(!target){this.showMessage("Nenhum alvo à frente da nave");return;}this.spawnProjectile("missile","player",target);this.updateActiveSlot(0,null);}
  private updateRivalWeapons(dt:number){for(const rival of this.activeRivals()){if(!this.racerAlive(rival)||!rival.weapon)continue;rival.fireCooldown-=dt;if(rival.fireCooldown>0)continue;if(rival.weapon==="shield"){rival.shieldHits=SHIELD_HITS;rival.shield.visible=true;rival.weapon=null;rival.ammo=0;rival.fireCooldown=2;continue;}const target=this.nearestTarget(rival,rival.weapon==="machine-gun"?120:300);if(!target){rival.fireCooldown=.6;continue;}const laneGap=Math.abs(this.racerLane(target)-rival.lane);if(rival.weapon==="machine-gun"&&laneGap>5.5){rival.fireCooldown=.28;continue;}if(target==="player")this.nextPlayerAttack=this.elapsed+attackInterval(this.gameMode==="story",this.storyEventIndex,this.trackLength*this.totalLaps);
      this.spawnProjectile(rival.weapon,rival,target);rival.ammo-=1;rival.fireCooldown=rival.weapon==="machine-gun"?(this.gameMode==="story" ? .55 : .28):1.8;if(rival.ammo<=0){rival.weapon=null;rival.ammo=0;}}}
  private spawnProjectile(kind:"machine-gun"|"missile",owner:RacerRef,target:RacerRef|null){const root=this.projectilePool[kind].pop()??new THREE.Group();root.visible=true;if(!root.children.length){const color=WEAPON_COLORS[kind],bodyMaterial=new THREE.MeshStandardMaterial({color:kind==="missile"?0x342016:0xdffeff,emissive:color,emissiveIntensity:kind==="missile"?.42:1.2,metalness:.68,roughness:.2}),glowMaterial=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false});if(kind==="machine-gun"){const core=new THREE.Mesh(new THREE.CapsuleGeometry(.11,.82,3,6),bodyMaterial);core.rotation.x=Math.PI/2;const flare=new THREE.Mesh(new THREE.CylinderGeometry(.05,.22,1.25,6,1,true),glowMaterial);flare.rotation.x=Math.PI/2;flare.position.z=.72;root.add(core,flare);}else{const body=new THREE.Mesh(new THREE.CylinderGeometry(.22,.3,1.45,10),bodyMaterial),nose=new THREE.Mesh(new THREE.ConeGeometry(.28,.72,10),glowMaterial),engine=new THREE.Mesh(new THREE.ConeGeometry(.32,.9,8,1,true),glowMaterial);body.rotation.x=nose.rotation.x=engine.rotation.x=Math.PI/2;nose.position.z=-1.05;engine.position.z=.96;engine.rotation.x=-Math.PI/2;root.add(body,nose,engine);for(const side of [-1,1]){const fin=new THREE.Mesh(new THREE.BoxGeometry(.55,.055,.48),bodyMaterial);fin.position.set(side*.35,0,.38);fin.rotation.z=side*.18;root.add(fin);}}}const sourceSpeed=owner==="player"?this.speed:owner.speed,aim=owner==="player"?this.shipAim(this.muzzleSide):null,freeFlight=Boolean(aim);if(aim){root.position.copy(aim.origin);root.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,-1),aim.direction);this.muzzleFlash=.065;this.muzzleSide*=-1;}this.weaponWorld.add(root);this.projectiles.push({root,kind,owner,target,distance:this.racerDistance(owner)+5,lane:this.racerLane(owner),speed:Math.max(kind==="missile"?205:265,sourceSpeed+(kind==="missile"?105:175)),life:kind==="missile"?4.2:1.8,freeFlight,velocity:aim?aim.direction.multiplyScalar(sourceSpeed+(kind==="missile"?150:245)):new THREE.Vector3()});this.audio.weaponFire(kind);}
  private updateCombat(dt:number){for(let index=this.projectiles.length-1;index>=0;index--){const projectile=this.projectiles[index];projectile.life-=dt;if(projectile.freeFlight){if(projectile.kind==="missile"&&projectile.target&&this.racerAlive(projectile.target)){const desired=this.racerWorldPosition(projectile.target).sub(projectile.root.position).normalize().multiplyScalar(Math.min(225,projectile.velocity.length()+22*dt));projectile.velocity.lerp(desired,Math.min(1,dt*3.8));}const previous=projectile.root.position.clone();projectile.root.position.addScaledVector(projectile.velocity,dt);projectile.root.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,-1),projectile.velocity.clone().normalize());const candidates=projectile.owner==="player"?this.activeRivals():["player" as const];for(const candidate of candidates){if(!this.racerAlive(candidate))continue;if(sweptHit(previous,projectile.root.position,this.racerWorldPosition(candidate),projectile.kind==="missile"?Math.sqrt(15):Math.sqrt(5.2))){this.damageRacer(candidate,projectile.kind);this.removeProjectile(index);break;}}if(!this.projectiles[index]||this.projectiles[index]!==projectile)continue;}else{if(projectile.kind==="missile"&&projectile.target&&this.racerAlive(projectile.target)){const laneTarget=this.racerLane(projectile.target);projectile.lane+=(laneTarget-projectile.lane)*Math.min(1,dt*3.8);projectile.speed=Math.min(310,projectile.speed+22*dt);}projectile.distance+=projectile.speed*dt;const progress=((projectile.distance/this.trackLength)%1+1)%1,f=frame(this.curve,progress,this.trackLayout);projectile.root.position.copy(f.center).addScaledVector(f.right,projectile.lane).addScaledVector(f.up,1.05+gapLift(progress,this.trackLayout));projectile.root.quaternion.copy(f.quaternion);if(projectile.kind==="missile")projectile.root.rotateZ(Math.sin(this.elapsed*8)*.025);const target=projectile.target;if(target&&this.racerAlive(target)){const gap=Math.abs(circularDistance(this.racerDistance(target),projectile.distance,this.trackLength)),laneGap=Math.abs(this.racerLane(target)-projectile.lane),hitRange=projectile.kind==="missile"?9:5.5;if(gap<hitRange&&laneGap<(projectile.kind==="missile"?4.2:2.8)){this.damageRacer(target,projectile.kind);this.removeProjectile(index);continue;}}}if(projectile.life<=0)this.removeProjectile(index);}for(let index=this.explosions.length-1;index>=0;index--){const effect=this.explosions[index];effect.age+=dt;effect.root.children.forEach(child=>{if(!(child instanceof THREE.Mesh))return;const velocity=child.userData.velocity as THREE.Vector3|undefined;if(velocity)child.position.addScaledVector(velocity,dt);child.scale.multiplyScalar(1+dt*1.7);const material=child.material as THREE.MeshBasicMaterial;material.opacity=Math.max(0,1-effect.age/effect.duration);});if(effect.age>=effect.duration){this.disposeEffect(effect.root);this.explosions.splice(index,1);}}}
  private removeProjectile(index:number){const projectile=this.projectiles[index];if(!projectile)return;this.weaponWorld.remove(projectile.root);projectile.root.visible=false;if(this.projectilePool[projectile.kind].length<32)this.projectilePool[projectile.kind].push(projectile.root);else this.disposeEffect(projectile.root);this.projectiles.splice(index,1);}
  private beginPlayerFall(){if(this.playerFallTime>0||this.playerRespawnTimer>0||this.playerEliminated)return;this.playerFallTime=FALL_DURATION;this.playerInvulnerable=0;this.boosting=false;this.lastBoosting=false;this.energyCharging=false;this.lateralVelocity*=.35;this.showMessage("Borda sem proteção · queda crítica");this.snapshot.impactPulse+=1;this.pulse(.65,145);}
  private damageRacer(racer:RacerRef,kind:"machine-gun"|"missile"|"fall"){if(racer==="player"){if(this.playerInvulnerable>0||this.playerRespawnTimer>0||this.playerEliminated)return;const result=kind==="fall"?applyAttack(this.playerLives,0):applyAttack(this.playerLives,this.playerShieldHits);this.playerLives=result.lives;this.playerShieldHits=kind==="fall"?0:result.shieldHits;this.playerShield.visible=this.playerShieldHits>0;if(result.absorbed){this.showMessage(`Escudo absorveu o ataque · ${this.playerShieldHits} carga${this.playerShieldHits===1?"":"s"}`);this.audio.shieldImpact();this.pulse(.34,80);return;}this.spawnExplosion(this.rig.position.clone(),new THREE.Color(this.currentShip.color).getHex());this.audio.explosion();this.snapshot.impactPulse+=1;this.pulse(.75,180);this.playerFallTime=0;this.lateral=0;this.lateralVelocity=0;if(result.eliminated){this.playerEliminated=true;this.ship.visible=false;this.cockpit.visible=false;this.finishEliminated();return;}this.playerRespawnTimer=RACER_RESPAWN_SECONDS;this.playerInvulnerable=RACER_RESPAWN_SECONDS+(this.gameMode==="story"?5:1.4);this.speed=0;this.ship.visible=false;this.cockpit.visible=false;this.showMessage(kind==="fall"?"Queda destruiu a nave · retorno em 1s":`${kind==="missile"?"Míssil":"Rajada"} destruiu a nave · retorno em 1s`);return;}if(racer.invulnerable>0||racer.respawnTimer>0||racer.eliminated)return;const result=applyAttack(racer.lives,kind==="fall"?0:racer.shieldHits);racer.lives=result.lives;racer.shieldHits=result.shieldHits;racer.shield.visible=racer.shieldHits>0;if(result.absorbed){this.audio.shieldImpact();return;}this.spawnExplosion(racer.root.position.clone(),racer.color);this.audio.explosion();racer.heading=0;racer.lateralVelocity=0;racer.lane=0;racer.targetLane=0;racer.weapon=null;racer.ammo=0;racer.root.visible=false;if(result.eliminated){racer.eliminated=true;this.showMessage(`${racer.name} foi eliminado`);}else{racer.respawnTimer=RACER_RESPAWN_SECONDS;racer.invulnerable=RACER_RESPAWN_SECONDS+1.4;}}
  private updateCombatTimers(dt:number){this.playerInvulnerable=Math.max(0,this.playerInvulnerable-dt);if(this.playerRespawnTimer>0){this.playerRespawnTimer=Math.max(0,this.playerRespawnTimer-dt);if(this.playerRespawnTimer===0&&!this.playerEliminated){this.ship.visible=true;this.cockpit.visible=true;this.speed=78;this.showMessage(`Nave restaurada · ${this.playerLives} vidas`);}}for(const rival of this.activeRivals()){rival.invulnerable=Math.max(0,rival.invulnerable-dt);if(rival.respawnTimer>0){rival.respawnTimer=Math.max(0,rival.respawnTimer-dt);if(rival.respawnTimer===0&&!rival.eliminated){rival.root.visible=true;rival.speed=Math.max(88,rival.speed);}}}}
  private spawnExplosion(position:THREE.Vector3,color:number){const root=new THREE.Group(),materialColor=new THREE.Color(color).lerp(new THREE.Color(0xffb14f),.46);root.position.copy(position);for(let index=0;index<12;index++){const spark=new THREE.Mesh(new THREE.IcosahedronGeometry(.14+(index%3)*.045,0),new THREE.MeshBasicMaterial({color:index%3===0?0xffffff:materialColor,transparent:true,opacity:1,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false})),direction=new THREE.Vector3(Math.sin(index*2.399),-.2+(index%7)*.08,Math.cos(index*2.399)).normalize().multiplyScalar(7+(index%5)*2.2);spark.userData.velocity=direction;root.add(spark);}this.weaponWorld.add(root);this.explosions.push({root,age:0,duration:.72});}
  private finishEliminated(){this.snapshot.phase="finished";this.boosting=false;this.lastBoosting=false;this.audio.update(0,0,false,false);this.showMessage("Sem vidas · nave eliminada");if(this.renderer.xr.isPresenting)this.openVrMenu("results");this.emitSnapshot(true);}
  private disposeEffect(root:THREE.Group){this.weaponWorld.remove(root);root.traverse(object=>{if(!(object instanceof THREE.Mesh))return;if(object instanceof THREE.InstancedMesh)object.dispose();object.geometry.dispose();const materials=Array.isArray(object.material)?object.material:[object.material];materials.forEach(material=>material.dispose());});}
  private clearCombatVisuals(){Object.values(this.projectilePool).forEach(pool=>{pool.forEach(root=>this.disposeEffect(root));pool.length=0;});this.projectiles.forEach(projectile=>this.disposeEffect(projectile.root));this.explosions.forEach(effect=>this.disposeEffect(effect.root));this.projectiles=[];this.explosions=[];}
  private renderView(dt:number){
    if(this.trafficClock)this.trafficClock.value=this.elapsed;
    // Only thin decorative rings on distant pickups are culled. Keep core, pad and cooldown live.
    if(this.enhanced)for(const pickup of this.weaponPickups){
      const detailed=pickup.root.position.distanceToSquared(this.rig.position)<180*180;
      for(const part of pickup.model.children)if(part.userData.detail)part.visible=detailed;
    }
    const presenting=this.renderer.xr.isPresenting;
    this.pilotWheel.mount.visible=presenting&&this.cockpit.visible&&!this.vrMenuActive;
    const racing=this.snapshot.phase==="racing";
    this.nitroStrength=racing&&this.nitroLevel!=="off"?nitroEnvelope(this.nitroStrength,this.boosting,dt):0;
    this.slipstream.update(racing&&!presenting?this.speed:0,dt,this.nitroStrength,this.nitroLevel);
    this.boostStreaks.update(this.nitroStrength,dt,this.speed,this.nitroLevel);
    this.boostStreaks.visible=presenting&&racing&&this.nitroStrength>.002;

    if(presenting){
      if(this.exterior)this.exterior.visible=false;
      this.wasPresenting=true;
      this.renderer.render(this.scene,this.camera);
      return;
    }
    if(this.wasPresenting){this.chase.reset();this.wasPresenting=false;}
    if(!this.exterior){
      this.exterior=createPlayerCraft(this.currentShip,false);
      this.exterior.position.set(0,.02,.62);
      this.pilotCabin.add(this.exterior);
    }
    const attitude=laneOrientation(this.curve,this.trackLayout,this.distance/this.trackLength,this.lateral);
    this.exterior.quaternion.copy(this.rig.quaternion).invert().multiply(attitude).multiply(this.ship.quaternion);
    this.exterior.visible=this.ship.visible;
    updatePropulsionTrail(this.exterior,this.speed,this.boosting,this.elapsed);
    if(this.enhanced){
      let wake=this.exterior.userData.wake as Wake|undefined;
      if(!wake){
        const span=[2.85,2.55,2.6,2.65,2.4][this.exterior.userData.variant];
        wake=new Wake(this.exterior.userData.propulsionTrail,span,this.currentShip.accent);
        this.exterior.userData.wake=wake;this.exterior.add(wake);
      }
      wake.visible=this.nitroLevel!=="off";
      if(wake.visible)wake.animateFlow(this.speed,this.boosting,this.elapsed,this.drifting);
    }
    const progress=((this.distance+18+this.speed*.05)/this.trackLength)%1;
    const ahead=frame(this.curve,progress,this.trackLayout);
    const target=ahead.center.clone().addScaledVector(ahead.right,this.lateral*.65).addScaledVector(ahead.up,1.1+gapLift(progress,this.trackLayout));
    this.chase.update(this.rig.position,attitude,target,this.speed,this.boosting&&this.nitroLevel!=="off",dt);
    // Hide only for the screen render; restore the cockpit state for XR transitions.
    const shipVisible=this.ship.visible,cockpitVisible=this.cockpit.visible;
    this.ship.visible=false;this.cockpit.visible=false;
    try{this.renderer.render(this.scene,this.chase.camera);}
    finally{this.ship.visible=shipVisible;this.cockpit.visible=cockpitVisible;}
    this.mainCalls=this.renderer.info.render.calls;
    const blurred=this.nitroBlur.apply(this.nitroStrength,this.nitroLevel);
    if(this.perfTarget)this.recordFrame(blurred?this.renderer.info.render.calls:0);
  }
  private updateTransforms(dt:number){this.muzzleFlash=Math.max(0,this.muzzleFlash-dt);for(const craft of [this.ship,this.exterior])if(craft){for(const side of [-1,1]){const flash=craft.getObjectByName(side<0?'cannon-flash-left':'cannon-flash-right');if(flash)flash.visible=this.muzzleFlash>0&&side===-this.muzzleSide;}}const progress=(this.distance/this.trackLength)%1,f=frame(this.curve,progress,this.trackLayout),lift=gapLift(progress,this.trackLayout),fallProgress=this.playerFallTime>0?1-this.playerFallTime/FALL_DURATION:0,fallDepth=fallProgress*fallProgress*24;this.rig.position.copy(f.center).addScaledVector(f.right,this.lateral).addScaledVector(f.up,.35+lift-fallDepth);this.rig.quaternion.slerp(f.quaternion,dt>0?Math.min(1,dt*6):1);this.playerShield.rotation.y+=dt*.32;this.playerShield.scale.setScalar(1+Math.sin(this.elapsed*3.4)*.018);updatePropulsionTrail(this.ship,this.speed,this.boosting,this.elapsed);this.rivals.forEach((rival,index)=>{
      rival.root.visible=this.gameMode!=="arcade"&&!this.vrMenuActive&&this.racerAlive(rival);
      if(!rival.root.visible)return;
      const rivalProgress=(rival.distance/this.trackLength)%1,rf=frame(this.curve,rivalProgress,this.trackLayout),yaw=-(rival.heading??0),roll=Math.sin(this.elapsed*.8+index)*.035;rival.root.position.copy(rf.center).addScaledVector(rf.right,rival.lane).addScaledVector(rf.up,.48+gapLift(rivalProgress,this.trackLayout));rival.root.quaternion.copy(rf.quaternion);rival.root.rotateY(yaw);rival.root.rotateZ(roll);rival.shield.rotation.y+=dt*.3;
      const range=rival.root.position.distanceToSquared(this.rig.position);
      const trail=rival.root.userData.propulsionTrail as THREE.Group;
      trail.visible=range<29**2;
      if(trail.visible){
        const particles=range<13**2;
        if(trail.userData.particles!==particles){
          trail.userData.particles=particles;
          trail.traverse(o=>{if(o instanceof THREE.Sprite)o.visible=particles;});
        }
      }
      if(trail.visible)updatePropulsionTrail(rival.root,rival.speed,rival.boostUntil>this.elapsed,this.elapsed+index*.37);
      updateRivalDetail(rival.root,range);
    });if(this.mapPanel.visible&&this.elapsed-this.lastMapDraw>.1){this.lastMapDraw=this.elapsed;this.drawCockpitMap(progress);}this.updatePilotHands(dt);}
  private position(){return this.playerEliminated?this.activeRivals().length+1:1+this.activeRivals().filter(rival=>!rival.eliminated&&rival.distance>this.distance).length;}
  private rivalPosition(rival:Rival){const active=this.activeRivals(),index=active.indexOf(rival);if(rival.eliminated){const racingCount=(this.playerEliminated?0:1)+active.filter(candidate=>!candidate.eliminated).length,eliminatedBefore=active.slice(0,index).filter(candidate=>candidate.eliminated).length;return racingCount+eliminatedBefore+1;}return 1+(!this.playerEliminated&&this.distance>=rival.distance?1:0)+active.filter(candidate=>candidate!==rival&&!candidate.eliminated&&(candidate.distance>rival.distance||candidate.distance===rival.distance&&active.indexOf(candidate)<index)).length;}
  private showMessage(message:string){this.snapshot.message=message;this.snapshot.messagePulse+=1;this.messageTimeout=1.35;}
  private pulse(intensity:number,duration:number){for(const source of Array.from(this.renderer.xr.getSession()?.inputSources??[])){const actuator=source.gamepad?.hapticActuators?.[0];if(actuator)void actuator.pulse(intensity,duration);}}
  private openVrMenu(step:VrMenuStep){this.wheelGrip.reset();this.pilotWheel.rotor.rotation.z=0;this.vrMenuActive=true;this.vrMenuStep=step;this.vrMenuIndex=0;this.vrMenuButtonReady=false;this.vrMenuAxisReady=false;this.vrMenuAdjustReady=false;this.vrMenuPanel.visible=true;this.cockpit.visible=false;this.ship.visible=false;this.playerShield.visible=false;this.speedPanel.visible=false;this.mapPanel.visible=false;this.countdownPanel.visible=false;this.pilotArms.count=0;this.vrGloves.forEach(glove=>glove.visible=false);this.wheelGrip.reset();this.drawVrMenu();}
  private hideVrPointers(){this.vrPointerLines.forEach(line=>line.visible=false);this.vrPointerCursors.forEach(cursor=>cursor.visible=false);this.vrPointerTargets=[null,null];}
  private vrMenuIndexFromUv(uv:THREE.Vector2){return menuHit(this.vrMenuStep,this.vrMenuChoices().length,uv.x*1024,(1-uv.y)*720);}
  private updateVrPointers(){this.scene.updateMatrixWorld(true);const panelQuaternion=this.vrMenuPanel.getWorldQuaternion(new THREE.Quaternion());this.vrControllers.forEach((controller,index)=>{const line=this.vrPointerLines[index],cursor=this.vrPointerCursors[index];line.visible=true;if(line.material instanceof THREE.LineBasicMaterial)line.material.opacity=.9;this.vrRaycaster.setFromXRController(controller);const hit=this.vrRaycaster.intersectObject(this.vrMenuPanel,false)[0];if(!hit){line.scale.z=4;cursor.visible=false;this.vrPointerTargets[index]=null;return;}line.scale.z=Math.max(.1,hit.distance);cursor.visible=true;cursor.position.copy(hit.point);cursor.quaternion.copy(panelQuaternion);const target=hit.uv?this.vrMenuIndexFromUv(hit.uv):null;const moved=this.vrPointerTargets[index]!==target;this.vrPointerTargets[index]=target;if(moved&&target!==null&&target!==this.vrMenuIndex){this.vrMenuIndex=target;this.drawVrMenu();this.pulse(.08,18);}});}
  private selectVrPointer(controllerIndex:number){if(!this.vrMenuActive)return;const target=this.vrPointerTargets[controllerIndex];if(target===null||target===undefined)return;this.vrMenuIndex=target;this.pulse(.18,35);this.confirmVrMenu();}
  private selectableTracks(){if(this.gameMode==="story"){const eventTrack=TRACKS.find(track=>track.id===storyTrackId(this.storyEventIndex));return eventTrack?[eventTrack]:[TRACKS[0]];}return TRACKS.filter(track=>track.available);}
  private vrMenuChoices(){if(this.vrMenuStep==="mode")return [...GAME_MODES.map(mode=>mode.name),"Opções"];if(this.vrMenuStep==="ship")return SHIPS.map(ship=>ship.name);if(this.vrMenuStep==="track")return this.selectableTracks().map(track=>track.name);if(this.vrMenuStep==="pause")return ["Retomar corrida","Reiniciar corrida","Opções","Menu principal","Sair do VR"];if(this.vrMenuStep==="options")return [`Volume geral · ${Math.round(this.audioSettings.master*100)}%`,`Música · ${Math.round(this.audioSettings.music*100)}%`,`Efeitos e motor · ${Math.round(this.audioSettings.sfx*100)}%`,`Silenciar tudo · ${this.audioSettings.muted?"Ligado":"Desligado"}`,`Mão dominante · ${this.audioSettings.leftHanded?"Esquerda":"Direita"}`,`Nitidez VR · ${this.vrQuality.profile.label}${this.vrQuality.pending?" (reentrar)":""}`,`Efeito do nitro · ${NITRO_LEVELS.find(level=>level.id===this.nitroLevel)!.label}`,"Voltar"];const canAdvance=this.gameMode==="story"&&this.position()<=3&&this.storyEventIndex<STORY_EVENTS.length-1;return [canAdvance?"Próxima corrida":"Correr novamente","Menu principal","Sair do VR"];}
  private updateVrMenu(){const sources=Array.from(this.renderer.xr.getSession()?.inputSources??[]),left=sources.find(source=>source.handedness==="left")?.gamepad,right=sources.find(source=>source.handedness==="right")?.gamepad,axes=left?.axes??[],axisX=axes.length>=4?axes[2]??0:axes[0]??0,axisY=axes.length>=4?axes[3]??0:axes[1]??0,confirm=Boolean(right?.buttons[4]?.pressed),back=Boolean(left?.buttons[5]?.pressed||right?.buttons[5]?.pressed),pause=this.vrPausePressed(sources),choices=this.vrMenuChoices();if(!pause)this.vrPauseButtonReady=true;if(pause&&this.vrPauseButtonReady&&this.vrMenuStep==="pause"){this.vrPauseButtonReady=false;this.resumeRace();return;}const navigationAxis=this.vrMenuStep==="options"||Math.abs(axisY)>Math.abs(axisX)?axisY:axisX;if(Math.abs(navigationAxis)<.3)this.vrMenuAxisReady=true;if(Math.abs(navigationAxis)>.65&&this.vrMenuAxisReady){this.vrMenuIndex=(this.vrMenuIndex+(navigationAxis>0?1:-1)+choices.length)%choices.length;this.vrMenuAxisReady=false;this.drawVrMenu();this.pulse(.12,24);}if(this.vrMenuStep==="options"){if(Math.abs(axisX)<.3)this.vrMenuAdjustReady=true;if(Math.abs(axisX)>.65&&this.vrMenuAdjustReady&&this.vrMenuIndex<7){this.vrMenuAdjustReady=false;this.adjustVrAudio(this.vrMenuIndex,axisX>0?1:-1);this.drawVrMenu();this.pulse(.1,20);}}if(!confirm&&!back)this.vrMenuButtonReady=true;if(this.vrMenuButtonReady&&(confirm||back)){this.vrMenuButtonReady=false;if(back){if(this.vrMenuStep==="options"){this.openVrMenu(this.vrOptionsReturn);return;}if(this.vrMenuStep==="pause"){this.resumeRace();return;}if(this.vrMenuStep==="ship")this.openVrMenu("mode");else if(this.vrMenuStep==="track")this.openVrMenu("ship");return;}this.confirmVrMenu();}}
  private confirmVrMenu(){if(this.vrMenuStep==="mode"){if(this.vrMenuIndex===GAME_MODES.length){this.vrOptionsReturn="mode";this.openVrMenu("options");return;}this.gameMode=GAME_MODES[this.vrMenuIndex]?.id??"story";if(this.gameMode==="story")this.storyEventIndex=0;this.openVrMenu("ship");return;}if(this.vrMenuStep==="ship"){this.currentShip=SHIPS[this.vrMenuIndex]??SHIPS[0];this.openVrMenu("track");return;}if(this.vrMenuStep==="track"){const track=this.selectableTracks()[this.vrMenuIndex]??TRACKS[0];this.hideVrPointers();this.configureRace(this.gameMode,this.currentShip.id,this.storyEventIndex,track.id);this.start();return;}if(this.vrMenuStep==="options"){if(this.vrMenuIndex===7){this.openVrMenu(this.vrOptionsReturn);return;}this.adjustVrAudio(this.vrMenuIndex);this.drawVrMenu();return;}if(this.vrMenuStep==="pause"){if(this.vrMenuIndex===0){this.resumeRace();return;}if(this.vrMenuIndex===1){this.snapshot.phase="menu";this.configureRace(this.gameMode,this.currentShip.id,this.storyEventIndex,this.currentTrack.id);this.start();return;}if(this.vrMenuIndex===2){this.vrOptionsReturn="pause";this.openVrMenu("options");return;}if(this.vrMenuIndex===3){this.returnToMenu();return;}void this.renderer.xr.getSession()?.end();return;}const canAdvance=this.gameMode==="story"&&this.position()<=3&&this.storyEventIndex<STORY_EVENTS.length-1;if(this.vrMenuIndex===0){this.hideVrPointers();if(canAdvance)this.storyEventIndex+=1;const nextTrackId=this.gameMode==="story"?storyTrackId(this.storyEventIndex):this.currentTrack.id;this.configureRace(this.gameMode,this.currentShip.id,this.storyEventIndex,nextTrackId);this.start();}else if(this.vrMenuIndex===1){this.audio.selectMusic("menu");this.snapshot.phase="menu";this.openVrMenu("mode");this.emitSnapshot(true);}else void this.renderer.xr.getSession()?.end();}
  private refreshVrShipPreview(){const key=this.vrMenuStep==="ship"?String(this.vrMenuIndex):this.vrMenuStep==="mode"?"0":"";this.vrShipPreview.visible=key!=="";if(key===this.previewShipKey)return;this.previewShipKey=key;delete this.vrShipPreview.userData.propulsionTrail;this.vrShipPreview.traverse(object=>{if(object instanceof THREE.Sprite){object.material.dispose();return;}if(!(object instanceof THREE.Mesh))return;if(object instanceof THREE.InstancedMesh)object.dispose();object.geometry.dispose();const materials=Array.isArray(object.material)?object.material:[object.material];materials.forEach(material=>material.dispose());});this.vrShipPreview.clear();if(!key)return;this.vrShipPreview.rotation.y=-2.3;const spec=SHIPS[Number(key)]??SHIPS[0],variant=Math.max(0,SHIPS.findIndex(ship=>ship.id===spec.id)),model=createRacer(spec,variant);model.scale.setScalar(.17);model.rotation.x=-.06;this.vrShipPreview.add(model);const pedestal=new THREE.Mesh(new THREE.CylinderGeometry(.58,.68,.035,40),new THREE.MeshPhysicalMaterial({color:0x06131c,metalness:.9,roughness:.2,transparent:true,opacity:.82,emissive:new THREE.Color(spec.accent),emissiveIntensity:.18}));pedestal.position.y=-.18;this.vrShipPreview.add(pedestal);const ring=new THREE.Mesh(new THREE.TorusGeometry(.58,.014,8,48),new THREE.MeshBasicMaterial({color:spec.accent,toneMapped:false}));ring.rotation.x=Math.PI/2;ring.position.y=-.155;this.vrShipPreview.add(ring);const light=new THREE.PointLight(spec.accent,7,4);light.position.set(-.35,.8,.35);this.vrShipPreview.add(light);this.vrShipPreview.visible=true;}
  private refreshVrTrackPreview(){const key=this.vrMenuStep==="track"?this.selectableTracks()[this.vrMenuIndex]?.id??"":"";this.vrTrackPreview.visible=key!=="";if(key===this.previewTrackKey)return;this.previewTrackKey=key;disposeTrackPreview(this.vrTrackPreview);this.vrTrackPreview.clear();this.vrTrackPreview.rotation.set(.68,0,0);if(this.vrMenuStep!=="track"){this.vrTrackPreview.visible=false;return;}const tracks=this.selectableTracks(),track=tracks[this.vrMenuIndex]??tracks[0],layout=getTrackLayout(track.id),model=createTrackPreviewModel(track.id,1.22);this.vrTrackPreview.add(model);const pedestal=new THREE.Mesh(new THREE.CylinderGeometry(.62,.72,.035,40),new THREE.MeshPhysicalMaterial({color:0x120c08,metalness:.88,roughness:.24,transparent:true,opacity:.84,emissive:new THREE.Color(layout.theme.accent),emissiveIntensity:.16}));pedestal.position.y=-.21;this.vrTrackPreview.add(pedestal);const ring=new THREE.Mesh(new THREE.TorusGeometry(.64,.014,8,48),new THREE.MeshBasicMaterial({color:layout.theme.rail,toneMapped:false}));ring.rotation.x=Math.PI/2;ring.position.y=-.185;this.vrTrackPreview.add(ring);const light=new THREE.PointLight(layout.theme.accent,8,4);light.position.set(-.3,.8,.4);this.vrTrackPreview.add(light);this.vrTrackPreview.visible=true;}
  private drawVrMenu(){
    const context=this.vrMenuCanvas.getContext("2d");if(!context)return;
    const step=this.vrMenuStep,selected=this.vrMenuIndex;
    this.refreshVrShipPreview();this.refreshVrTrackPreview();
    paintVrMenu(context,{step,choices:this.vrMenuChoices(),selected,mode:this.gameMode,
      track:step==="track"?this.selectableTracks()[selected]??TRACKS[0]:this.currentTrack,
      event:STORY_EVENTS[this.storyEventIndex],place:this.position(),racers:this.activeRivals().length+1,
      lap:this.lap,laps:this.totalLaps,best:this.bestLap,elapsed:this.elapsed,
      eliminated:this.playerEliminated,pending:this.vrQuality.pending});
    this.vrMenuTexture.needsUpdate=true;
  }
  private emitSnapshot(force=false){if(this.destroyed&&!force)return;const progress=(this.distance/this.trackLength)%1,active=this.activeRivals(),opponents=active.map(rival=>({name:rival.name,progress:((rival.distance/this.trackLength)%1+1)%1,lane:rival.lane,place:this.rivalPosition(rival),color:`#${rival.color.toString(16).padStart(6,"0")}`,delta:signedTrackDelta(rival.distance,this.distance,this.trackLength),lives:rival.lives,shieldHits:rival.shieldHits,eliminated:rival.eliminated})).sort((a,b)=>a.place-b.place),displaySpeed=displaySpeedKmh(this.speed);this.snapshot={...this.snapshot,speed:this.speed,displaySpeed,boost:this.boost,boosting:this.boosting,energyCharging:this.energyCharging,lap:this.lap,totalLaps:this.totalLaps,lapTime:this.lapTime,bestLap:this.bestLap,position:this.position(),racers:active.length+1,opponents,progress,trackId:this.currentTrack.id,trackName:this.currentTrack.name,sector:trackSector(progress,this.trackLayout),airborne:isGap(progress,this.trackLayout),magnetic:Math.abs(magneticBank(progress,this.trackLayout))>.1,drafting:this.drafting,drifting:this.drifting,countdown:this.countdownLabel,weapon:this.playerWeapon,ammo:this.playerAmmo,weaponSlots:this.playerSlots.map(slot=>({...slot})) as [WeaponSlot,WeaponSlot],activeWeaponSlot:this.activeWeaponSlot,shieldHits:this.playerShieldHits,lives:this.playerLives,eliminated:this.playerEliminated};this.drawSpeedPanel(displaySpeed,this.boost,this.energyCharging);this.emit({...this.snapshot});}
  private drawSpeedPanel(speed:number,energy:number,charging:boolean){
    const context=this.speedCanvas.getContext("2d");if(!context)return;
    if(this.renderer.xr.isPresenting){
      const drive=this.driveCanvas.getContext("2d");
      if(drive){drawDriveDisplay(drive,this.currentShip,this.pilotWheel.rotor.rotation.z,this.throttleInput,this.brakeInput);this.driveTexture.needsUpdate=true;}
    }
    const weaponNames={"machine-gun":"METR.",missile:"MÍSSIL",shield:"ESCUDO"};
    drawAstraInstruments(context,{shipName:this.currentShip.name,trim:this.currentShip.accent,speed,energy,charging,position:this.position(),racers:this.activeRivals().length+1,lap:this.lap,laps:this.totalLaps,lives:this.playerLives,maxLives:this.snapshot.maxLives,shield:this.playerShieldHits,slots:this.playerSlots.map(slot=>slot.weapon?`${weaponNames[slot.weapon]} ${slot.ammo}`:"VAZIO"),activeSlot:this.activeWeaponSlot});this.speedTexture.needsUpdate=true;
  }
  private drawCountdownPanel(label:string|null){const context=this.countdownCanvas.getContext("2d");if(!context)return;context.clearRect(0,0,512,256);context.shadowBlur=0;if(label){context.textAlign="center";context.textBaseline="alphabetic";context.font="italic 900 155px Geist,Arial,sans-serif";context.fillStyle="#f2f0e8";context.fillText(label==="GO"?"VAI!":label,256,178);context.font="600 22px Geist,Arial,sans-serif";context.fillStyle="#b5b6b2";context.fillText(this.currentTrack.name.toUpperCase(),256,224);}this.countdownTexture.needsUpdate=true;this.countdownPanel.visible=label!==null;}
  private drawCockpitMap(progress:number){
    const context=this.mapCanvas.getContext("2d");if(!context)return;const width=this.mapCanvas.width,height=this.mapCanvas.height,samples=this.mapSamples.length?this.mapSamples:(this.mapSamples=Array.from({length:241},(_,index)=>this.curve.getPointAt(index/240))),minX=Math.min(...samples.map(point=>point.x)),maxX=Math.max(...samples.map(point=>point.x)),minZ=Math.min(...samples.map(point=>point.z)),maxZ=Math.max(...samples.map(point=>point.z)),spanX=Math.max(1,maxX-minX),spanZ=Math.max(1,maxZ-minZ),scale=Math.min((width-56)/spanX,(height-48)/spanZ),offsetX=(width-spanX*scale)/2,offsetY=(height-spanZ*scale)/2,project=(point:THREE.Vector3)=>({x:offsetX+(point.x-minX)*scale,y:height-offsetY-(point.z-minZ)*scale}),mapPoint=(p:number,lane=0)=>{const f=frame(this.curve,p,this.trackLayout);return project(f.center.clone().addScaledVector(f.right,lane));};
    context.clearRect(0,0,width,height);context.fillStyle="#061222";context.fillRect(0,0,width,height);    context.lineWidth=8;context.lineCap="round";context.strokeStyle="#f2f0e8";let drawing=false;for(let i=0;i<=240;i++){const p=i/240;if(isGap(p,this.trackLayout)){if(drawing)context.stroke();drawing=false;continue;}const point=project(samples[i]);if(!drawing){context.beginPath();context.moveTo(point.x,point.y);drawing=true;}else context.lineTo(point.x,point.y);}if(drawing)context.stroke();context.setLineDash([8,8]);context.strokeStyle="#ffc25e";context.lineWidth=3;for(const [start,end] of this.trackLayout.gaps){context.beginPath();for(let i=0;i<=12;i++){const point=project(this.curve.getPointAt(start+(end-start)*i/12));if(i===0)context.moveTo(point.x,point.y);else context.lineTo(point.x,point.y);}context.stroke();}context.setLineDash([]);
    this.activeRivals().forEach(rival=>{const rivalProgress=((rival.distance/this.trackLength)%1+1)%1,point=mapPoint(rivalProgress,rival.lane);context.fillStyle=`#${rival.color.toString(16).padStart(6,"0")}`;context.beginPath();context.arc(point.x,point.y,6,0,Math.PI*2);context.fill();});const player=mapPoint(progress,this.lateral);context.fillStyle="#ff4d2a";context.shadowColor="transparent";context.shadowBlur=0;context.beginPath();context.arc(player.x,player.y,11,0,Math.PI*2);context.fill();context.strokeStyle="#fff";context.lineWidth=3;context.stroke();context.shadowBlur=0;context.fillStyle="#dffeff";context.font="700 18px Geist,monospace";context.fillText(this.currentTrack.name.toUpperCase(),22,28);this.mapTexture.needsUpdate=true;
  }
  private resize(){const width=this.canvas.clientWidth||innerWidth,height=this.canvas.clientHeight||innerHeight;this.renderer.setSize(width,height,false);this.chase.camera.aspect=width/Math.max(1,height);this.chase.camera.updateProjectionMatrix();this.camera.aspect=width/Math.max(1,height);this.camera.updateProjectionMatrix();}
  destroy(){this.destroyed=true;this.scene.environment?.dispose();this.nitroBlur.dispose();this.vrOrigin.end();this.renderer.setAnimationLoop(null);this.listeners.forEach(dispose=>dispose());this.clearCombatVisuals();this.scene.traverse(object=>{const renderable=object as THREE.Mesh;if(object instanceof THREE.InstancedMesh)object.dispose();if(renderable.geometry)renderable.geometry.dispose();if(renderable.material){const materials=Array.isArray(renderable.material)?renderable.material:[renderable.material];materials.forEach(material=>{if((material instanceof THREE.MeshStandardMaterial||material instanceof THREE.MeshBasicMaterial)&&(material.map?.userData.helixOwned||material.map?.userData.sceneryOwned))material.map.dispose();material.dispose();});}});this.driveTexture.dispose();this.mapTexture.dispose();this.speedTexture.dispose();this.countdownTexture.dispose();this.vrMenuTexture.dispose();this.audio.destroy();this.renderer.dispose();}
}
