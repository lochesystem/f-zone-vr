import {sections,fascia} from "./ribbon.ts";
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import type {TrackLayout} from './track-data';
type Clearance=(curve:THREE.CatmullRomCurve3,position:THREE.Vector3,half:THREE.Vector3,padding?:number,ownProgress?:number)=>boolean;
const isGap=(progress:number,layout:TrackLayout)=>{const p=((progress%1)+1)%1;return layout.gaps.some(([a,b])=>p>=a&&p<=b);};
type RoadFrame={center:THREE.Vector3;right:THREE.Vector3;up:THREE.Vector3;quaternion:THREE.Quaternion};
export const CIRCUIT_ART={
 'rift-ascent':{ground:-240,zenith:0x11253d,horizon:0x708eaa,haze:0x7397ae,density:.00057,stone:0x344e60,trim:0xc0d7dc,light:0xb3d6ed},
 'solar-foundry':{ground:-58,zenith:0x376e9c,horizon:0xf2c49b,haze:0xcdb195,density:.00043,stone:0x6f6359,trim:0xf5b54a,light:0xffdfb2},
 'magma-crown':{ground:-205,zenith:0x211a2c,horizon:0xb54c38,haze:0x85483d,density:.0005,stone:0x4c3634,trim:0xff9b42,light:0xffc2a3},
 'cloudline-metro':{ground:105,zenith:0x307cb1,horizon:0xd4e8eb,haze:0xc9e2e9,density:.00036,stone:0x52768a,trim:0xdee9de,light:0xf7ebcd},
} as const;
type Art=typeof CIRCUIT_ART[keyof typeof CIRCUIT_ART];
function texture(data:Uint8Array,w:number,h:number){const t=new THREE.DataTexture(data,w,h);t.colorSpace=THREE.SRGBColorSpace;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;t.userData.sceneryOwned=true;t.needsUpdate=true;return t;}
export function createCircuitRoadMaterial(){const w=256,h=256,data=new Uint8Array(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let hash=Math.imul(x+17,374761393)^Math.imul(y+31,668265263);hash=Math.imul(hash^(hash>>>13),1274126177);const i=(y*w+x)*4,noise=(hash>>>24)%11-5,seam=x%64<2||y%128<2,edge=x<10||x>245,chevron=edge&&(Math.floor((y+x)/20)%2===0);const c=seam?76:edge?chevron?205:90:193+noise;data[i]=c;data[i+1]=c;data[i+2]=edge?c*.82:c;data[i+3]=255;}return new THREE.MeshStandardMaterial({map:texture(data,w,h),vertexColors:true,roughness:.84,metalness:.18,side:THREE.DoubleSide});}
function batch(root:THREE.Group,name:string,geometry:THREE.BufferGeometry,material:THREE.Material,matrices:THREE.Matrix4[]){if(!matrices.length){geometry.dispose();material.dispose();return;}const m=new THREE.InstancedMesh(geometry,material,matrices.length);m.name=name;matrices.forEach((matrix,i)=>m.setMatrixAt(i,matrix));m.instanceMatrix.needsUpdate=true;m.computeBoundingSphere();root.add(m);return m;}
const mat=(p:THREE.Vector3,s:THREE.Vector3,q=new THREE.Quaternion())=>new THREE.Matrix4().compose(p,q,s);

export function createCircuitSky(id:keyof typeof CIRCUIT_ART){const art=CIRCUIT_ART[id],w=512,h=256,data=new Uint8Array(w*h*4),top=new THREE.Color(art.zenith),horizon=new THREE.Color(art.horizon),cloud=new THREE.Color(id==='magma-crown'?0xd8a293:0xf4ecde);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const u=x/w*Math.PI*2,v=y/(h-1),elevation=v*2-1,t=Math.min(1,Math.max(0,elevation)),c=horizon.clone().lerp(top,Math.pow(t,.6));let wave=0;for(let k=1;k<=4;k++)wave+=Math.sin(u*(k*3)+Math.sin(v*24+k)*2+k)*Math.cos(v*(18+k*11)+k)/k;const band=Math.exp(-Math.pow((elevation-.22)/.23,2)),coverage=THREE.MathUtils.smoothstep(wave,.05,1.25)*band*.62;c.lerp(cloud,coverage);if(id==='rift-ascent'){const ribbon=Math.exp(-Math.pow((elevation-(.52+.05*Math.sin(u*3)))/.025,2))*(.5+.5*Math.sin(u*2));c.lerp(new THREE.Color(0x77ceba),ribbon*.36);}c.convertLinearToSRGB();const i=(y*w+x)*4;data[i]=Math.round(THREE.MathUtils.clamp(c.r,0,1)*255);data[i+1]=Math.round(THREE.MathUtils.clamp(c.g,0,1)*255);data[i+2]=Math.round(THREE.MathUtils.clamp(c.b,0,1)*255);data[i+3]=255;}
 // Interpolate in linear RGB, encode to sRGB before quantizing the small sky map.
 const t=texture(data,w,h);t.wrapT=THREE.ClampToEdgeWrapping;
 const sky=new THREE.Mesh(new THREE.SphereGeometry(1400,48,24),new THREE.MeshBasicMaterial({map:t,side:THREE.BackSide,depthWrite:false,fog:false,toneMapped:false}));sky.name=`${id} layered sky`;sky.renderOrder=-20;sky.frustumCulled=false;sky.userData.dynamicSky=true;
 sky.onBeforeRender=(_r,_s,camera)=>{sky.position.setFromMatrixPosition(camera.matrixWorld);sky.updateMatrixWorld();};return sky;}

export function createCircuitStructure(curve:THREE.CatmullRomCurve3,layout:TrackLayout,frame:(p:number)=>RoadFrame,clearsRoad:Clearance,rows=sections(curve,layout,frame)){
 const art=CIRCUIT_ART[layout.id as keyof typeof CIRCUIT_ART],root=new THREE.Group();
 root.name=layout.id+' engineered ribbon';
 const piers:THREE.Matrix4[]=[],progress:number[]=[];
 root.add(fascia(rows,'Segmented circuit fascia',art.stone));
 for(let i=0;i<28;i++){
   const p=(i+.35)/28,f=frame(p);
   // A vertical support on the inverted half of a loop would pierce its own deck.
   if(f.up.y<.89||isGap(p,layout)||isGap(p-.002,layout)||isGap(p+.002,layout))continue;
   for(const side of [-1,1]){
     const top=f.center.clone().addScaledVector(f.right,side*17).addScaledVector(f.up,-2.7);
     const height=top.y-art.ground;
     if(height<15)continue;
     const center=new THREE.Vector3(top.x,art.ground+height/2,top.z),half=new THREE.Vector3(2.1,height/2,2.1);
     if(!clearsRoad(curve,center,half,.6,p))continue;
     piers.push(mat(center,half.clone().multiplyScalar(2)));progress.push(p);
   }
 }
 const supports=batch(root,'Grounded track piers',new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:art.stone,roughness:.83,metalness:.12}),piers);if(supports)supports.userData.progress=progress;return root;}

function facadeTexture(id:string){const w=128,h=256,data=new Uint8Array(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4,frame=x%16<3||y%12<3,lit=(Math.floor(x/16)*7+Math.floor(y/12)*11)%9<2;const c=frame?[58,73,83]:lit?id==='solar-foundry'?[230,172,92]:[160,199,209]:[92,124,144];data[i]=c[0];data[i+1]=c[1];data[i+2]=c[2];data[i+3]=255;}return texture(data,w,h);}

export function createCircuitDistrict(curve:THREE.CatmullRomCurve3,layout:TrackLayout,clearsRoad:Clearance){const id=layout.id as keyof typeof CIRCUIT_ART,art=CIRCUIT_ART[id],root=new THREE.Group();root.name=`${id} grounded district`;const towers:THREE.Matrix4[]=[],bases:THREE.Matrix4[]=[],crowns:THREE.Matrix4[]=[],masts:THREE.Matrix4[]=[];
 const count=id==='rift-ascent'?18:id==='magma-crown'?24:id==='solar-foundry'?32:48;for(let i=0;i<count;i++){const p=(i+.2)/count,point=curve.getPointAt(p),forward=curve.getTangentAt(p),right=new THREE.Vector3(-forward.z,0,forward.x).normalize(),side=i%2?1:-1,distance=86+(i%4)*27,width=id==='cloudline-metro'?24+(i%3)*7:id==='rift-ascent'?14+(i%3)*4:20+(i%3)*5,top=Math.max(art.ground+48,point.y+(i%4)*14-(id==='rift-ascent'?95:20)),height=top-art.ground,position=point.clone().addScaledVector(right,side*distance);position.y=art.ground+height/2;
  if(!clearsRoad(curve,new THREE.Vector3(position.x,art.ground+(height+42)/2,position.z),new THREE.Vector3((width+16)/2,(height+42)/2,(width+16)/2)))continue;
  towers.push(mat(position,new THREE.Vector3(width,height,width*.82)));bases.push(mat(new THREE.Vector3(position.x,art.ground+3,position.z),new THREE.Vector3(width+16,6,width+16)));crowns.push(mat(new THREE.Vector3(position.x,top+1.5,position.z),new THREE.Vector3(width+3,3,width*.82+3)));
  if(i%3===0){const mastHeight=id==='solar-foundry'?30:12;masts.push(mat(new THREE.Vector3(position.x,top+3+mastHeight/2,position.z),new THREE.Vector3(id==='solar-foundry'?7:2,mastHeight,id==='solar-foundry'?7:2)));}
 }
 const material=new THREE.MeshStandardMaterial({map:facadeTexture(id),color:id==='magma-crown'?0x94827a:0xffffff,roughness:.65,metalness:.36});const buildings=batch(root,'Grounded circuit buildings',new THREE.BoxGeometry(1,1,1),material,towers);if(buildings)buildings.userData.ground=art.ground;
 batch(root,'District foundations',new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:art.stone,roughness:.94}),bases);
 if(id==='rift-ascent')batch(root,'Alpine observatory domes',new THREE.SphereGeometry(.5,12,7,0,Math.PI*2,0,Math.PI/2),new THREE.MeshStandardMaterial({color:0xccdadb,roughness:.5,metalness:.3}),crowns.map(m=>{const p=new THREE.Vector3(),q=new THREE.Quaternion(),s=new THREE.Vector3();m.decompose(p,q,s);p.y+=1.5;return mat(p,new THREE.Vector3(s.x*.85,s.x*.65,s.z*.85));}));
 batch(root,'District roof bands',new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:art.trim,roughness:.65,emissive:art.trim,emissiveIntensity:.08}),crowns);
 batch(root,'District equipment',new THREE.CylinderGeometry(.5,.6,1,8),new THREE.MeshStandardMaterial({color:art.stone,roughness:.65,metalness:.55}),masts);
 if(id==='rift-ascent'||id==='magma-crown')root.add(createMountainRing(curve,art,id==='rift-ascent'));return root;}

function createMountainRing(curve:THREE.CatmullRomCurve3,art:Art,snow:boolean){const radius=Math.max(...curve.getPoints(120).map(p=>Math.hypot(p.x,p.z)))+330,positions:number[]=[],colors:number[]=[],indices:number[]=[],stone=new THREE.Color(art.stone),ice=new THREE.Color(snow?0xd5dfe1:0x854c40);for(let row=0;row<4;row++)for(let i=0;i<=128;i++){const a=i/128*Math.PI*2,peak=330+Math.sin(a*11+1)*130+Math.sin(a*23)*80+Math.sin(a*7)*110,r=radius+row*140,y=art.ground+(row===0?0:row===1?peak:row===2?peak*.68:80),color=stone.clone().lerp(ice,row===1?.72:row===2?.35:0);positions.push(Math.cos(a)*r,y,Math.sin(a)*r);colors.push(color.r,color.g,color.b);if(row<3&&i<128){const n=row*129+i;indices.push(n,n+129,n+1,n+1,n+129,n+130);}}
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.setIndex(indices);geometry.computeVertexNormals();const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.97,side:THREE.DoubleSide,flatShading:true}));mesh.name=snow?'Snow ridge backdrop':'Basalt crater backdrop';return mesh;}

export function createLavaSurfaceMaterial(){const w=256,h=256,data=new Uint8Array(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const a=x/w*Math.PI*2,b=y/h*Math.PI*2,fault=Math.abs(Math.sin(a*7+Math.sin(b*5)*1.3)+Math.sin(b*9+Math.cos(a*3)*1.1)),hot=fault<.11,edge=fault<.23,i=(y*w+x)*4,noise=(x*17+y*29)%18;const c=hot?[255,158+noise,46]:edge?[206,62+noise,18]:[43+noise,27+noise*.4,27+noise*.3];data[i]=c[0];data[i+1]=c[1];data[i+2]=c[2];data[i+3]=255;}const t=texture(data,w,h);t.repeat.set(6,6);return new THREE.MeshBasicMaterial({map:t,color:0xffffff});}


/** Merge opaque static props only. Keep sky callbacks, transparency and instances intact. */
export function batchCircuitEnvironment(root:THREE.Group){
 const groups=new Map<string,THREE.Mesh[]>();root.updateMatrixWorld(true);const inverse=root.matrixWorld.clone().invert();
 root.traverse(o=>{if(!(o instanceof THREE.Mesh)||o instanceof THREE.InstancedMesh||o.userData.dynamicSky||Array.isArray(o.material)||o.material.transparent)return;const m=o.material;if(!(m instanceof THREE.MeshStandardMaterial||m instanceof THREE.MeshBasicMaterial))return;const p=m as THREE.MeshPhysicalMaterial;const key=JSON.stringify([m.type,m.color.getHex(),p.emissive?.getHex(),p.emissiveIntensity,p.roughness,p.metalness,p.clearcoat,p.clearcoatRoughness,m.side,m.toneMapped,m.vertexColors,p.flatShading,m.map?.uuid]);const list=groups.get(key)??[];list.push(o);groups.set(key,list);});
 const removed:THREE.Mesh[]=[];for(const list of groups.values()){if(list.length<2)continue;const material=list[0].material as THREE.MeshStandardMaterial,geometries=list.map(o=>{const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();g.clearGroups();if(!material.map)g.deleteAttribute('uv');if(!material.vertexColors)g.deleteAttribute('color');g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse,o.matrixWorld));return g;});const merged=mergeGeometries(geometries,false);geometries.forEach(g=>g.dispose());if(!merged)continue;const mesh=new THREE.Mesh(merged,material);mesh.name='Batched static circuit props';list.forEach(o=>{o.removeFromParent();removed.push(o);});root.add(mesh);}
 const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>();root.traverse(o=>{if(o instanceof THREE.Mesh||o instanceof THREE.Points||o instanceof THREE.Line){geometries.add(o.geometry);(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>materials.add(m));}});const disposedG=new Set<THREE.BufferGeometry>(),disposedM=new Set<THREE.Material>();for(const o of removed){if(!geometries.has(o.geometry)&&!disposedG.has(o.geometry)){o.geometry.dispose();disposedG.add(o.geometry);}const m=o.material as THREE.Material;if(!materials.has(m)&&!disposedM.has(m)){m.dispose();disposedM.add(m);}}return removed.length;
}
