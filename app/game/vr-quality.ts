export const VR_QUALITY_PROFILES=[
  {id:"performance",label:"Desempenho",scale:.9,foveation:.55},
  {id:"balanced",label:"Equilibrado",scale:1,foveation:.25},
  {id:"sharp",label:"Mais nítido",scale:1.15,foveation:.1},
] as const;
export type VRQualityId=typeof VR_QUALITY_PROFILES[number]["id"];
const STORAGE_KEY="f-zone-vr-quality-v1";
export function vrQualityProfile(value:unknown){return VR_QUALITY_PROFILES.find(profile=>profile.id===value)??VR_QUALITY_PROFILES[1];}
export function loadVRQuality(storage?:Pick<Storage,"getItem">):VRQualityId{try{return vrQualityProfile((storage??localStorage).getItem(STORAGE_KEY)).id;}catch{return "balanced";}}
export function saveVRQuality(value:VRQualityId,storage?:Pick<Storage,"setItem">){try{(storage??localStorage).setItem(STORAGE_KEY,value);}catch{/* Preference remains active for this visit. */}}
interface XRQualityTarget {isPresenting:boolean;setFramebufferScaleFactor(value:number):void;setFoveation(value:number):void;}
/** Resolution belongs to the XR layer and must be selected BEFORE opening a session. */
export class VRQualityController {
  quality:VRQualityId;
  private activeScale:number|null=null;
  private xr:XRQualityTarget;
  constructor(xr:XRQualityTarget,quality:VRQualityId=loadVRQuality()){this.xr=xr;this.quality=vrQualityProfile(quality).id;}
  get profile(){return vrQualityProfile(this.quality);}
  get pending(){return this.xr.isPresenting&&this.activeScale!==null&&this.activeScale!==this.profile.scale;}
  select(value:unknown){this.quality=vrQualityProfile(value).id;saveVRQuality(this.quality);if(this.xr.isPresenting)this.xr.setFoveation(this.profile.foveation);else this.prepareSession();}
  cycle(direction=1){const index=VR_QUALITY_PROFILES.findIndex(profile=>profile.id===this.quality);this.select(VR_QUALITY_PROFILES[(index+(direction<0?-1:1)+VR_QUALITY_PROFILES.length)%VR_QUALITY_PROFILES.length].id);}
  prepareSession(){if(this.xr.isPresenting)return;this.xr.setFramebufferScaleFactor(this.profile.scale);}
  onSessionStart(){this.activeScale=this.profile.scale;this.xr.setFoveation(this.profile.foveation);}
  onSessionEnd(){this.activeScale=null;}
}
