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

/** Decorative geometry only; the source spline and gameplay collision rules are untouched. */
export function createDuskSection(curve:THREE.CatmullRomCurve3,layout:TrackLayout,roadFrame:(p:number)=>RoadFrame){
  const root=new THREE.Group();root.name="Helix Dusk · visual demonstration";
  const hull:number[]=[],trim:number[]=[],joints:THREE.Matrix4[]=[],columns:THREE.Matrix4[]=[],columnProgress:number[]=[];
  const addQuad=(out:number[],a:THREE.Vector3,b:THREE.Vector3,c:THREE.Vector3,d:THREE.Vector3)=>out.push(...a.toArray(),...b.toArray(),...c.toArray(),...a.toArray(),...c.toArray(),...d.toArray());
  const [start,end]=DUSK_SECTION,steps=100;
  for(let i=0;i<steps;i++){
    const p=start+(end-start)*i/steps,q=start+(end-start)*(i+1)/steps;
    if(layout.gaps.some(([a,b])=>(p>=a&&p<=b)||(q>=a&&q<=b)))continue;
    const a=roadFrame(p),b=roadFrame(q);
    for(const side of [-1,1]){
      const at=(f:RoadFrame,y:number)=>f.center.clone().addScaledVector(f.right,side*(WIDTH/2+.15)).addScaledVector(f.up,y);
      addQuad(hull,at(a,-.12),at(b,-.12),at(b,-2),at(a,-2));
      // Light strip stays outside the racing surface and does not close open edges.
      addQuad(trim,at(a,-.35),at(b,-.35),at(b,-.44),at(a,-.44));
    }
    const corner=(f:RoadFrame,side:number)=>f.center.clone().addScaledVector(f.right,side*WIDTH/2).addScaledVector(f.up,-2);
    addQuad(hull,corner(a,-1),corner(a,1),corner(b,1),corner(b,-1));
    if(i%8===0)joints.push(new THREE.Matrix4().compose(a.center.clone().addScaledVector(a.up,.006),a.quaternion,new THREE.Vector3(WIDTH-.8,.012,.12)));
    if(i%25===0){
      const top=a.center.clone().addScaledVector(a.up,-2.3),height=top.y+8,center=top.clone().setY((top.y-8)/2),half=new THREE.Vector3(2,height/2,2);
      if(height>0&&clearsRoad(curve,center,half,.6,p)){columns.push(new THREE.Matrix4().compose(center,new THREE.Quaternion(),half.clone().multiplyScalar(2)));columnProgress.push(p);}
    }
  }
  for(const [name,data,color,emissive] of [["Segmented titanium fascia",hull,0x5c6871,0x000000],["Cyan edge inlay",trim,0x8fe3ed,0x28606c]] as const){
    const geometry=new THREE.BufferGeometry();geometry.setAttribute("position",new THREE.Float32BufferAttribute(data,3));geometry.computeVertexNormals();
    const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color,emissive,metalness:.55,roughness:.52,side:THREE.DoubleSide}));mesh.name=name;root.add(mesh);
  }
  root.add(instances("Deck expansion joints",new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:0x263a43,roughness:.8}),joints));
  root.add(instances("Safe structural piers",new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:0x667078,metalness:.35,roughness:.65}),columns));
  root.getObjectByName("Safe structural piers")!.userData.progress=columnProgress;
  return root;
}

export function createDuskCity(curve:THREE.CatmullRomCurve3){
  const root=new THREE.Group();root.name="Orbital Dusk · skyline";
  const buildings:THREE.Matrix4[]=[],crowns:THREE.Matrix4[]=[];
  for(let i=0;i<130;i++){
    const angle=i*2.399963,radius=420+(i%13)*37,height=35+(i*37%140),width=12+i%5*4;
    const center=new THREE.Vector3(Math.cos(angle)*radius,height/2-18,Math.sin(angle)*radius),half=new THREE.Vector3(width/2,height/2,width/2);
    if(!clearsRoad(curve,center,half))continue;
    buildings.push(new THREE.Matrix4().compose(center,new THREE.Quaternion(),half.clone().multiplyScalar(2)));
    crowns.push(new THREE.Matrix4().compose(center.clone().setY(height-18),new THREE.Quaternion(),new THREE.Vector3(width+1,.6,width+1)));
  }
  root.add(instances("Batched dusk towers",new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:0x344b59,metalness:.3,roughness:.8}),buildings));
  root.add(instances("Warm skyline crowns",new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial({color:0xeeb775}),crowns));
  // Opaque sky dome: no per-frame textures, transparency layers or expensive post-processing.
  const skyGeometry=new THREE.SphereGeometry(1100,32,16),colors:number[]=[];
  const positions=skyGeometry.getAttribute("position"),top=new THREE.Color(0x234956),horizon=new THREE.Color(0xe9af82),bottom=new THREE.Color(0x465868);
  for(let i=0;i<positions.count;i++){
    const y=positions.getY(i)/1100,color=y>=0?horizon.clone().lerp(top,Math.min(1,y*2.5)):horizon.clone().lerp(bottom,Math.min(1,-y*4));colors.push(color.r,color.g,color.b);
  }
  skyGeometry.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  const sky=new THREE.Mesh(skyGeometry,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.BackSide,depthWrite:false}));sky.name="Dusk gradient sky";sky.renderOrder=-10;root.add(sky);
  const sun=new THREE.Mesh(new THREE.SphereGeometry(52,16,12),new THREE.MeshBasicMaterial({color:0xffdca0}));sun.position.set(-720,90,-730);sun.name="Distant setting sun";root.add(sun);
  return root;
}
