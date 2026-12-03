import * as THREE from "three";
import type { TrackLayout } from "./track-data";

type RoadFrame={center:THREE.Vector3;right:THREE.Vector3;up:THREE.Vector3;quaternion:THREE.Quaternion};
export const DUSK_SECTION=[.095,.165] as const;
const WIDTH=48;

/** Reject scenery whose bounds overlap any drivable ribbon, including lower crossings. */
export function clearsRoad(curve:THREE.CatmullRomCurve3,position:THREE.Vector3,half:THREE.Vector3,verticalPadding=7,ownProgress?:number){
  for(let i=0;i<720;i++){
    if(ownProgress!==undefined){const delta=Math.abs(i/720-ownProgress);if(Math.min(delta,1-delta)<.035)continue;}
    const p=curve.getPointAt(i/720);
    if(p.y>=position.y-half.y-verticalPadding&&p.y<=position.y+half.y+verticalPadding&&Math.hypot(p.x-position.x,p.z-position.z)<WIDTH/2+Math.hypot(half.x,half.z)+5)return false;
  }
  return true;
}
function instances(name:string,geometry:THREE.BufferGeometry,material:THREE.Material,matrices:THREE.Matrix4[]){
  const mesh=new THREE.InstancedMesh(geometry,material,matrices.length);mesh.name=name;
  matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.instanceMatrix.needsUpdate=true;
  mesh.computeBoundingSphere();return mesh;
}

/** Small deterministic textures, no external downloads or high-cost shader effects. */
function surfaceTexture(facade=false){
  const width=256,height=512,data=new Uint8Array(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=(y*width+x)*4,noise=((x*73+y*151+x*y*3)%23)/23;
    if(facade){
      const frame=x%16<3||y%12<3,lit=((Math.floor(x/16)*7+Math.floor(y/12)*13)%11)<3;
      const rgb=frame?[48,65,73]:lit?[183,145,100]:[72+noise*15,103+noise*15,120+noise*15];
      data[i]=rgb[0];data[i+1]=rgb[1];data[i+2]=rgb[2];
    }else{
      const seam=x%64<2||y<3||y>508,service=(x<8||x>247),value=seam?150:service?175:200+noise*12;
      data[i]=value;data[i+1]=value;data[i+2]=value;
      // Repeated slim maintenance dashes and small corner fasteners.
      if((x===4||x===251)&&y%64<25){data[i]=222;data[i+1]=191;data[i+2]=113;}
      if((x%64===6||x%64===58)&&(y%128===8||y%128===120)){data[i]=110;data[i+1]=120;data[i+2]=125;}
    }
    data[i+3]=255;
  }
  const texture=new THREE.DataTexture(data,width,height);texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.magFilter=THREE.LinearFilter;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.anisotropy=4;texture.userData.helixOwned=true;texture.needsUpdate=true;return texture;
}
export function createDuskRoadMaterial(){return new THREE.MeshStandardMaterial({vertexColors:true,map:surfaceTexture(),metalness:.25,roughness:.78,side:THREE.DoubleSide});}

/** Decorative geometry only; the source spline and gameplay collision rules are untouched. */
export function createDuskSection(curve:THREE.CatmullRomCurve3,layout:TrackLayout,roadFrame:(p:number)=>RoadFrame){
  const root=new THREE.Group();root.name="Helix Dusk · visual demonstration";
  const hull:number[]=[],trim:number[]=[],edge:number[]=[],arrows:THREE.Matrix4[]=[],joints:THREE.Matrix4[]=[],columns:THREE.Matrix4[]=[],columnProgress:number[]=[];
  const addQuad=(out:number[],a:THREE.Vector3,b:THREE.Vector3,c:THREE.Vector3,d:THREE.Vector3)=>out.push(...a.toArray(),...b.toArray(),...c.toArray(),...a.toArray(),...c.toArray(),...d.toArray());
  const [start,end]=[0,1],steps=720;
  for(let i=0;i<steps;i++){
    const p=start+(end-start)*i/steps,q=start+(end-start)*(i+1)/steps;
    if(layout.gaps.some(([a,b])=>(p>=a&&p<=b)||(q>=a&&q<=b)))continue;
    const a=roadFrame(p),b=roadFrame(q);
    for(const side of [-1,1]){
      const at=(f:RoadFrame,y:number)=>f.center.clone().addScaledVector(f.right,side*(WIDTH/2+.15)).addScaledVector(f.up,y);
      addQuad(hull,at(a,-.08),at(b,-.08),at(b,-3.2),at(a,-3.2));
      // Light strip stays outside the racing surface and does not close open edges.
      addQuad(trim,at(a,-.18),at(b,-.18),at(b,-.34),at(a,-.34));
      const stripe=(f:RoadFrame,inset:number)=>f.center.clone().addScaledVector(f.right,side*(WIDTH/2-inset)).addScaledVector(f.up,-.045);
      addQuad(edge,stripe(a,.8),stripe(b,.8),stripe(b,1.05),stripe(a,1.05));
    }
    const corner=(f:RoadFrame,side:number)=>f.center.clone().addScaledVector(f.right,side*WIDTH/2).addScaledVector(f.up,-3.2);
    addQuad(hull,corner(a,-1),corner(a,1),corner(b,1),corner(b,-1));
    if(i%12===0)joints.push(new THREE.Matrix4().compose(a.center.clone().addScaledVector(a.up,.006),a.quaternion,new THREE.Vector3(WIDTH-.8,.012,.12)));
    if(i%18===0){
      for(const side of [-1,1])arrows.push(new THREE.Matrix4().compose(a.center.clone().addScaledVector(a.right,side*15).addScaledVector(a.up,-.035),a.quaternion,new THREE.Vector3(1,1,1)));
    }
    if(i%36===0){
      const top=a.center.clone().addScaledVector(a.up,-3.5),height=top.y+8,center=top.clone().setY((top.y-8)/2),half=new THREE.Vector3(2,height/2,2);
      if(height>0&&clearsRoad(curve,center,half,.6,p)){columns.push(new THREE.Matrix4().compose(center,new THREE.Quaternion(),half.clone().multiplyScalar(2)));columnProgress.push(p);}
    }
  }
  for(const [name,data,color,emissive] of [["Segmented titanium fascia",hull,0x5c6871,0x000000],["Cyan edge inlay",trim,0x8fe3ed,0x28606c],["Deck edge paint",edge,0xa9eef2,0x316971]] as const){
    const geometry=new THREE.BufferGeometry();geometry.setAttribute("position",new THREE.Float32BufferAttribute(data,3));geometry.computeVertexNormals();
    const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color,emissive,metalness:.55,roughness:.52,side:THREE.DoubleSide}));mesh.name=name;root.add(mesh);
  }
  const arrowGeometry=new THREE.BufferGeometry(),arrowPoints:number[]=[];
  for(const side of [-1,1]){
    for(const [x,z] of [[-2,1.5],[0,-1.5],[-1.1,1.5],[-1.1,1.5],[0,-1.5],[0,-.3]])arrowPoints.push(x*side,0,z);
  }
  arrowGeometry.setAttribute("position",new THREE.Float32BufferAttribute(arrowPoints,3));arrowGeometry.computeVertexNormals();
  root.add(instances("Racing direction chevrons",arrowGeometry,new THREE.MeshBasicMaterial({color:0xe0e5dc,side:THREE.DoubleSide}),arrows));
  root.add(instances("Deck expansion joints",new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:0x263a43,roughness:.8}),joints));
  root.add(instances("Safe structural piers",new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:0x667078,metalness:.35,roughness:.65}),columns));
  root.getObjectByName("Safe structural piers")!.userData.progress=columnProgress;
  return root;
}

export const CITY_GROUND_Y=-18.1;
function cityGroundTexture(){
  const size=256,data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4,road=x<20||x>235||y<20||y>235,curb=!road&&(x<26||x>229||y<26||y>229),noise=(x*37+y*61)%9;
    const rgb=road?[38+noise,46+noise,52+noise]:curb?[129,135,132]:[81+noise,91+noise,95+noise];
    if(((x<2||x>253)&&y%48<20)||((y<2||y>253)&&x%48<20)){rgb[0]=185;rgb[1]=157;rgb[2]=100;}
    data[i]=rgb[0];data[i+1]=rgb[1];data[i+2]=rgb[2];data[i+3]=255;
  }
  const texture=new THREE.DataTexture(data,size,size);texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(60,60);texture.generateMipmaps=true;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;texture.anisotropy=4;texture.userData.helixOwned=true;texture.needsUpdate=true;return texture;
}

export const DUSK_SUN_DIRECTION=new THREE.Vector3(-1,.12,-.9).normalize();
export const DUSK_PANORAMA_PATH="textures/helix-orbital-dusk-v1.jpg";
/** One camera-centred sphere for both flat rendering and the XR stereo camera. */
export function createDuskSky(loadPanorama=typeof document!=="undefined"){

  const skyGeometry=new THREE.SphereGeometry(900,32,16),colors:number[]=[];
  const positions=skyGeometry.getAttribute("position"),top=new THREE.Color(0x396579),horizon=new THREE.Color(0xffc490),bottom=new THREE.Color(0x465868);
  for(let i=0;i<positions.count;i++){
    const y=positions.getY(i)/900,color=y>=0?horizon.clone().lerp(top,Math.min(1,y*2.5)):horizon.clone().lerp(bottom,Math.min(1,-y*4));colors.push(color.r,color.g,color.b);
  }
  skyGeometry.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  const sky=new THREE.Mesh(skyGeometry,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.BackSide,depthWrite:false,fog:false}));sky.name="Orbital Dusk panorama";sky.renderOrder=-10;
  const skyPosition=new THREE.Vector3();
  // XR eye cameras are parentless, with a renderer-owned world matrix that
  // already includes the vehicle and floor-origin calibration. getWorldPosition()
  // would recompute that matrix from the raw headset pose and erase the offset.
  sky.onBeforeRender=(_renderer,_scene,camera)=>{skyPosition.setFromMatrixPosition(camera.matrixWorld);sky.position.copy(skyPosition);sky.updateMatrixWorld();};


  sky.rotation.y=Math.atan2(-DUSK_SUN_DIRECTION.z,DUSK_SUN_DIRECTION.x);
  const material=sky.material;material.toneMapped=false;
  let disposed=false;material.addEventListener("dispose",()=>{disposed=true;});
  if(loadPanorama){
    const texture=new THREE.TextureLoader().load(new URL(DUSK_PANORAMA_PATH,document.baseURI).href,loaded=>{
      if(disposed){loaded.dispose();return;}
      loaded.colorSpace=THREE.SRGBColorSpace;loaded.wrapS=THREE.RepeatWrapping;loaded.wrapT=THREE.ClampToEdgeWrapping;
      loaded.generateMipmaps=true;loaded.minFilter=THREE.LinearMipmapLinearFilter;loaded.magFilter=THREE.LinearFilter;
      material.map=loaded;material.vertexColors=false;material.needsUpdate=true;sky.userData.panoramaLoaded=true;
    },undefined,()=>{sky.userData.panoramaFailed=true;});
    texture.userData.helixOwned=true;
  }
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace("#include <map_fragment>",`
#ifdef USE_MAP

      vec2 skyUV=vec2(vMapUv.x,clamp(vMapUv.y-.04,0.001,0.999));
      vec4 skyColor=texture2D(map,skyUV);
      float seamDistance=min(skyUV.x,1.0-skyUV.x);
      if(seamDistance<.035){
        vec4 seamColor=.5*(texture2D(map,vec2(.001,skyUV.y))+texture2D(map,vec2(.999,skyUV.y)));
        skyColor=mix(seamColor,skyColor,smoothstep(0.0,.035,seamDistance));
      }
      float poleDistance=min(vMapUv.y,1.0-vMapUv.y);
      if(poleDistance<.025)skyColor=mix(texture2D(map,vec2(.5,skyUV.y)),skyColor,smoothstep(0.0,.025,poleDistance));
      diffuseColor*=skyColor;
#endif
`);
  };
  material.customProgramCacheKey=()=>"helix-panorama-v1";
  return sky;
}

export function createDuskCity(curve:THREE.CatmullRomCurve3){
  const root=new THREE.Group();root.name="Orbital Dusk · skyline";
  const buildings:THREE.Matrix4[]=[],crowns:THREE.Matrix4[]=[],spires:THREE.Matrix4[]=[],foundations:THREE.Matrix4[]=[],sidewalks:THREE.Matrix4[]=[],contacts:THREE.Matrix4[]=[];
  const occupied=new Set<string>();
  for(let i=0;i<130;i++){
    const angle=i*2.399963,radius=520+(i%13)*28,height=110+(i*37%240),width=16+i%5*5;
    const x=Math.floor(Math.cos(angle)*radius/80)*80+40,z=Math.floor(Math.sin(angle)*radius/80)*80+40,key=`${x},${z}`;if(occupied.has(key))continue;occupied.add(key);
    const center=new THREE.Vector3(x,height/2-18,z),half=new THREE.Vector3(width/2,height/2,width/2);
    if(!clearsRoad(curve,center,half))continue;
    buildings.push(new THREE.Matrix4().compose(center,new THREE.Quaternion(),half.clone().multiplyScalar(2)));
    const base=center.clone().setY(CITY_GROUND_Y+3);
    foundations.push(new THREE.Matrix4().compose(base,new THREE.Quaternion(),new THREE.Vector3(width+8,6,width+8)));
    sidewalks.push(new THREE.Matrix4().compose(base.clone().setY(CITY_GROUND_Y+.4),new THREE.Quaternion(),new THREE.Vector3(width+18,.8,width+18)));
    contacts.push(new THREE.Matrix4().compose(base.clone().setY(CITY_GROUND_Y+.015),new THREE.Quaternion(),new THREE.Vector3(width+24,.02,width+24)));

    crowns.push(new THREE.Matrix4().compose(center.clone().setY(height-18),new THREE.Quaternion(),new THREE.Vector3(width+1,.6,width+1)));
    if(i%3===0){
      const capHeight=height*.18;
      buildings.push(new THREE.Matrix4().compose(center.clone().setY(height-18+capHeight/2),new THREE.Quaternion(),new THREE.Vector3(width*.58,capHeight,width*.58)));
      spires.push(new THREE.Matrix4().compose(center.clone().setY(height-18+capHeight+14),new THREE.Quaternion(),new THREE.Vector3(1.4,28,1.4)));
    }
  }
  root.add(instances("Batched dusk towers",new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:0xa7b2b8,map:surfaceTexture(true),metalness:.25,roughness:.7}),buildings));
  root.add(instances("Warm skyline crowns",new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial({color:0xeeb775}),crowns));
  root.add(instances("Skyline spires",new THREE.CylinderGeometry(.12,.65,1,5),new THREE.MeshStandardMaterial({color:0xa6b2bc,metalness:.45,roughness:.6}),spires));
  root.add(instances("Grounded tower podiums",new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:0x62747d,roughness:.85}),foundations));
  root.add(instances("Tower sidewalks",new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:0x9c9c90,roughness:1}),sidewalks));
  root.add(instances("Tower contact footprints",new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial({color:0x26343b}),contacts));
  root.add(createDuskSky());
  const ground=new THREE.Mesh(new THREE.CircleGeometry(2400,64),new THREE.MeshStandardMaterial({color:0xffffff,map:cityGroundTexture(),roughness:1,metalness:0}));ground.rotation.x=-Math.PI/2;ground.position.y=CITY_GROUND_Y;ground.name="Continuous city ground";root.add(ground);
  return root;
}
