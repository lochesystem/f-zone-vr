import * as THREE from "three";
import type { MagneticRange, TrackLayout } from "./track-data";
import { frame, Panels, point } from "./ribbon.ts";

type Profile = [number,number][];
// Half profiles in the road frame. Even the lowest shoulder starts outside
// the drivable edge, including on the inverted part of the Nimbus loop.
const profiles:Record<string,Profile>={
  "helix-verge":[[27,-3],[27,3],[26,8],[20,14],[9,17],[0,17]],
  "rift-ascent":[[27,-3],[27,3],[27,8],[18,16],[6,20],[0,20]],
  "solar-foundry":[[27,-3],[27,3],[27,10],[21,15],[12,15],[0,15]],
  "magma-crown":[[27,-3],[27,3],[26,8],[19,13],[6,16],[0,16]],
  "cloudline-metro":[[27,-3],[27,3],[26,9],[21,15],[11,18],[0,19]]
};

export function magneticTunnel(curve:THREE.CatmullRomCurve3,layout:TrackLayout,[start,end]:MagneticRange){
  const group=new THREE.Group(),shell=new Panels(),light=new Panels();
  group.name="Magnetic gallery";
  const profile=profiles[layout.id],length=curve.getLength();
  const industrial=layout.id==="solar-foundry"||layout.id==="magma-crown";
  const metro=layout.id==="cloudline-metro";
  const bays=Math.ceil((end-start)*length/(metro?26:21));
  const at=(i:number)=>frame(curve,start+(end-start)*i/bays,layout);
  const {rail,accent}=layout.theme;
  const metal=industrial?0x574443:0x445777;
  const dark=industrial?0x241d24:0x111d34;
  const skin=industrial?0x362835:0x243451;
  const shellColors=[metal,dark,skin,metal,dark];
  for(let i=0;i<bays;i++){
    const terminal=i===0||i===bays-1;
    const window=!terminal&&(metro||i%(industrial?4:3)!==0);
    const skylight=window&&(metro||i%3===1);
    const subdivisions=4;
    for(let k=0;k<subdivisions;k++){
      const a=at(i+k/subdivisions),b=at(i+(k+1)/subdivisions);
      for(const s of [-1,1]){
        for(let j=0;j<profile.length-1;j++){
          if((j===1&&window)||(j===4&&skylight))continue;
          const [x,y]=profile[j],[u,v]=profile[j+1];
          shell.strip(a,b,s*x,y,s*u,v,shellColors[j]);
        }
        // Recessed base and two steady longitudinal guide lights.
        shell.strip(a,b,s*27,2.9,s*26.1,2.6,0x8293a4);
        shell.strip(a,b,s*26.1,2.6,s*26.1,1.9,dark);
        light.strip(a,b,s*26.06,2.38,s*26.06,2.56,rail);
        light.strip(a,b,s*26.88,.32,s*26.88,.53,accent);
        const [x,y]=profile[3],[u,v]=profile[4];
        const onRoof=(t:number)=>[s*(x+(u-x)*t),y+(v-y)*t-.18] as const;
        light.strip(a,b,...onRoof(.18),...onRoof(.215),rail);
        if(k!==3){
          light.strip(a,b,...onRoof(.67),...onRoof(.75),0xd4efff);
          light.strip(a,b,...onRoof(.78),...onRoof(.795),accent);
        }
        if(!skylight){
          const h=profile[5][1],offset=(h-v)*1.4/u;
          light.strip(a,b,s*1.4,h-offset-.13,s*1.58,h-offset-.16,rail);
        }
        if(!window){
          // Forward slashes cut into the solid service bays.
          light.quad(point(a,s*26.78,4),point(a,s*26.78,4.7),point(b,s*26.23,7),point(b,s*26.23,6.3),accent);
        }
      }
    }
  }
  // A continuous folded cross-section with inset illuminated leading faces.
  for(let i=0;i<=bays;i++){
    const portal=i===0||i===bays,heavy=portal||i%4===0;
    const depth=heavy?1.6:.65;
    const f=at(i),a=at(i-depth*.5*bays/((end-start)*length)),b=at(i+depth*.5*bays/((end-start)*length));
    for(const s of [-1,1]){
      for(let j=0;j<profile.length-1;j++){
        const [x,y]=profile[j],[u,v]=profile[j+1];
        const scale=heavy?.935:.967;
        const outer=portal?1.14:1.012;
        for(const face of [a,b]){
          shell.quad(point(face,s*x*outer,y*outer),point(face,s*u*outer,v*outer),
            point(face,s*u*scale,v*scale),point(face,s*x*scale,y*scale),heavy?metal:skin);
        }
        shell.strip(a,b,s*x*scale,y*scale,s*u*scale,v*scale,dark);
        if(portal)shell.strip(a,b,s*x*outer,y*outer,s*u*outer,v*outer,metal);
        const t=scale-.004;
        light.strip(a,f,s*x*t,y*t,s*u*t,v*t,heavy?accent:rail);
      }
    }
  }
  group.add(shell.mesh("Vault panels and ribs"),light.mesh("Vault lighting",true));
  return group;
}
