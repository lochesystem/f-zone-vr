import * as THREE from "three";
import {magneticBank, isGap, isDropZone, type TrackLayout} from "./track-data.ts";

const SAMPLES=480;
const transportedFrameCache=new WeakMap<THREE.CatmullRomCurve3,{rights:THREE.Vector3[];ups:THREE.Vector3[]}>();
function transportedFrame(curve:THREE.CatmullRomCurve3,progress:number){
  let cached=transportedFrameCache.get(curve);
  if(!cached){
    const tangents=Array.from({length:SAMPLES+1},(_,index)=>curve.getTangentAt(index/SAMPLES).normalize()),rights:THREE.Vector3[]=[],ups:THREE.Vector3[]=[];
    const initialUp=new THREE.Vector3(0,1,0),initialRight=tangents[0].clone().cross(initialUp).normalize();rights.push(initialRight);ups.push(initialRight.clone().cross(tangents[0]).normalize());
    for(let index=1;index<=SAMPLES;index++){const rotation=new THREE.Quaternion().setFromUnitVectors(tangents[index-1],tangents[index]),up=ups[index-1].clone().applyQuaternion(rotation),right=tangents[index].clone().cross(up).normalize();rights.push(right);ups.push(right.clone().cross(tangents[index]).normalize());}
    const seamAxis=tangents[0],seamAngle=Math.atan2(seamAxis.dot(ups[SAMPLES].clone().cross(ups[0])),ups[SAMPLES].dot(ups[0]));for(let index=1;index<=SAMPLES;index++){const correction=seamAngle*index/SAMPLES;rights[index].applyAxisAngle(tangents[index],correction);ups[index].applyAxisAngle(tangents[index],correction);}
    cached={rights,ups};transportedFrameCache.set(curve,cached);
  }
  const scaled=((progress%1)+1)%1*SAMPLES,index=Math.floor(scaled)%SAMPLES,next=(index+1)%SAMPLES,alpha=scaled-index,forward=curve.getTangentAt(progress).normalize(),right=cached.rights[index].clone().lerp(cached.rights[next],alpha);right.addScaledVector(forward,-right.dot(forward)).normalize();return {right,up:right.clone().cross(forward).normalize()};
}

export function frame(curve:THREE.CatmullRomCurve3,progress:number,layout:TrackLayout){
  const p=((progress%1)+1)%1,center=curve.getPointAt(p),forward=curve.getTangentAt(p).normalize();
  const transported=layout.verticalLoops?.length?transportedFrame(curve,p):null;
  const worldUp=Math.abs(forward.y)>.94?new THREE.Vector3(0,0,1):new THREE.Vector3(0,1,0);
  const right=transported?.right??forward.clone().cross(worldUp).normalize(),up=transported?.up??right.clone().cross(forward).normalize(),bank=magneticBank(p,layout);
  right.applyAxisAngle(forward,bank);up.applyAxisAngle(forward,bank);
  const matrix=new THREE.Matrix4().makeBasis(right,up,forward.clone().negate());
  return {center,forward,right,up,bank,quaternion:new THREE.Quaternion().setFromRotationMatrix(matrix)};
}

export type RoadFrame = Pick<ReturnType<typeof frame>, "center"|"right"|"up"|"quaternion">;
export type Section = RoadFrame & {p:number; gap:boolean; open:boolean};

export function point(f:RoadFrame,x:number,y:number) {
  return f.center.clone().addScaledVector(f.right,x).addScaledVector(f.up,y);
}

// One set of stations, including exact takeoff, landing and rail boundaries.
// Refine by geometric error at BOTH edges (a straight can still be twisting).
export function sections(curve:THREE.CatmullRomCurve3, layout:TrackLayout,
  sample:(p:number)=>RoadFrame=p=>frame(curve,p,layout)) {
  const keys = new Set<number>([0,1]);
  for (const [a,b] of [...layout.gaps,...layout.dropZones,...layout.magnetic,...layout.energy]) {
    keys.add(a);keys.add(b);
  }
  const count=Math.ceil(curve.getLength()/8);
  for(let i=1;i<count;i++)keys.add(i/count);
  const rows:Section[]=[];
  function segment(a:number,b:number,f:RoadFrame,g:RoadFrame) {
    const p=(a+b)/2,mid=sample(p);
    if ((b-a)*curve.getLength()>1 && [-24,24].some(x=>
      point(f,x,0).lerp(point(g,x,0),.5).distanceToSquared(point(mid,x,0))>.035**2)){
      segment(a,p,f,mid);segment(p,b,mid,g);return;
    }
    rows.push({...f,p:a,gap:isGap(p,layout),open:isDropZone(p,layout)});
  }
  let a=0,f=sample(0);
  for(const b of Array.from(keys).sort((x,y)=>x-y)){
    if(b-a<1e-10)continue;
    const g=sample(b);
    segment(a,b,f,g);a=b;f=g;
  }
  rows.push({...f,p:1,gap:false,open:false});
  return rows;
}

export function pavement(rows:Section[],length:number,layout:TrackLayout) {
  const shelter:number[]=[],vertices:number[]=[],normals:number[]=[],colors:number[]=[],uv:number[]=[],indices:number[]=[];
  const base=new THREE.Color(layout.id==="helix-verge"?0x495d71:layout.id==="magma-crown"?0x635856:0x536679);
  const tint=new THREE.Color(layout.theme.magnetic),color=new THREE.Color();
  const repeats=Math.round(length/24);
  for(let i=0;i<rows.length;i++){
    const f=rows[i];
    let weight=0;
    for(const [a,b] of layout.magnetic)weight=Math.max(weight,Math.min(1,(f.p-a)*length/32,(b-f.p)*length/32));
    for(let k=0;k<=8;k++){
      const x=k*6-24;
      vertices.push(...point(f,x,-.07).toArray());
      const prev=rows[i===0?rows.length-2:i-1],next=rows[i===rows.length-1?1:i+1];
      const tangent=point(next,x,0).sub(point(prev,x,0));
      normals.push(...f.right.clone().cross(tangent).normalize().toArray());
      color.copy(base).lerp(tint,weight*.34).multiplyScalar(k===0||k===8?1.45:1);
      shelter.push(weight);
      colors.push(color.r,color.g,color.b);
      uv.push(k/8,f.p*repeats);
      if(i<rows.length-1 && !f.gap && k<8){
        const a=i*9+k;
        indices.push(a,a+1,a+9,a+1,a+10,a+9);
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute("normal",new THREE.Float32BufferAttribute(normals,3));
  g.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  g.setAttribute("shelter",new THREE.Float32BufferAttribute(shelter,1));
  g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  return g;
}

export class Panels {
  private positions:number[]=[];
  private colors:number[]=[];
  private indices:number[]=[];
  quad(a:THREE.Vector3,b:THREE.Vector3,c:THREE.Vector3,d:THREE.Vector3,color:number){
    const index=this.positions.length/3;
    const tint=new THREE.Color(color);
    for(const v of [a,b,c,d]){
      this.positions.push(v.x,v.y,v.z);
      this.colors.push(tint.r,tint.g,tint.b);
    }
    this.indices.push(index,index+1,index+2,index,index+2,index+3);
  }
  strip(a:RoadFrame,b:RoadFrame,x:number,y:number,u:number,v:number,color:number){
    this.quad(point(a,x,y),point(a,u,v),point(b,u,v),point(b,x,y),color);
  }
  mesh(name:string,light=false){
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(this.positions,3));
    g.setAttribute("color",new THREE.Float32BufferAttribute(this.colors,3));
    g.setIndex(this.indices);
    const config={side:THREE.DoubleSide,vertexColors:true};
    if(!light)g.computeVertexNormals();
    const mesh=new THREE.Mesh(g,light?new THREE.MeshBasicMaterial({...config,toneMapped:false}):
      new THREE.MeshStandardMaterial({...config,metalness:.45,roughness:.59}));
    mesh.name=name;
    return mesh;
  }
}

export function fascia(rows:Section[],name:string,color:number) {
  const shell=new Panels();
  for(let i=0;i<rows.length-1;i++){
    const a=rows[i],b=rows[i+1];
    if(a.gap)continue;
    for(const side of [-1,1]){
      shell.strip(a,b,24*side,-.07,24*side,-1.25,color);
      shell.strip(a,b,24*side,-1.25,21*side,-2.8,0x28364a);
    }
    shell.strip(a,b,-21,-2.8,21,-2.8,0x192839);
    for(const edge of [rows[i-1]?.gap?a:null,b.gap?b:null]){
      if(!edge)continue;
      shell.quad(point(edge,-24,-.07),point(edge,24,-.07),point(edge,24,-1.25),point(edge,-24,-1.25),color);
      shell.quad(point(edge,-24,-1.25),point(edge,24,-1.25),point(edge,21,-2.8),point(edge,-21,-2.8),0x28364a);
    }
  }
  return shell.mesh(name);
}

export function barriers(rows:Section[],layout:TrackLayout) {
  const casing=new Panels(),lights=new Panels(),root=new THREE.Group();
  for(let i=0;i<rows.length-1;i++){
    const a=rows[i],b=rows[i+1];
    if(a.gap)continue;
    for(const s of [-1,1]){
      lights.strip(a,b,24.025*s,-.17,24.025*s,-.33,layout.theme.rail);
      if(a.open)continue;
      casing.strip(a,b,s*24,-.07,s*24.15,.62,0x233445);
      casing.strip(a,b,s*24.15,.62,s*24.65,.62,0x668193);
      lights.strip(a,b,s*24.08,.39,s*24.12,.54,layout.theme.rail);
    }
  }
  root.add(casing.mesh("Rail housings"),lights.mesh("Continuous edge lighting",true));
  return root;
}

// Screen only. At the edge of a twisting ribbon the grade behind the craft
// can differ greatly from the centreline. Follow the lane, not the XR rig.
export function laneOrientation(curve:THREE.CatmullRomCurve3,layout:TrackLayout,progress:number,lateral:number){
  const f=frame(curve,progress,layout);
  if(Math.abs(lateral)<.01)return f.quaternion;
  const step=5/curve.getLength();
  const back=point(frame(curve,progress-step,layout),lateral,0);
  const front=point(frame(curve,progress+step,layout),lateral,0);
  const forward=front.sub(back);
  forward.addScaledVector(f.right,-forward.dot(f.right)).normalize();
  const up=f.right.clone().cross(forward);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f.right,up,forward.negate()));
}
