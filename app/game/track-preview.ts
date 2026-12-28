import {frame,point,sections} from "./ribbon";
import * as THREE from "three";
import { getTrackLayout,isEnergyZone } from "./track-data";

const PREVIEW_SAMPLES=240;


function previewCurve(trackId:string){
  const layout=getTrackLayout(trackId);
  return {layout,curve:new THREE.CatmullRomCurve3(layout.points.map(point=>new THREE.Vector3(...point).multiplyScalar(layout.scale)),true,"centripetal")};
}

function addRibbon(group:THREE.Group,trackId:string){
  const {layout,curve}=previewCurve(trackId);
  const rows=sections(curve,layout);
  const positions:number[]=[],colors:number[]=[],rails:number[]=[],energy:number[]=[];
  const base=new THREE.Color(layout.theme.track).lerp(new THREE.Color(layout.theme.rail),.22);
  const tunnel=new THREE.Color(layout.theme.magnetic);
  for(let i=0;i<rows.length-1;i++){
    const a=rows[i],b=rows[i+1],p=(a.p+b.p)/2;
    if(a.gap)continue;
    const color=layout.magnetic.some(([start,end])=>p>=start&&p<end)?tunnel:base;
    const [l,r,u,v]=[point(a,-24,0),point(a,24,0),point(b,-24,0),point(b,24,0)];
    for(const vertex of [l,r,u,r,v,u]){
      positions.push(...vertex.toArray());colors.push(color.r,color.g,color.b);
    }
    if(!a.open)rails.push(...l.toArray(),...u.toArray(),...r.toArray(),...v.toArray());
    if(isEnergyZone(p,layout))for(const x of [-21,21]){
      energy.push(...point(a,x,1).toArray(),...point(b,x,1).toArray());
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  group.add(new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,metalness:.52,roughness:.42,side:THREE.DoubleSide})));
  for(const [coords,color] of [[rails,layout.theme.rail],[energy,0x4dffb8]] as const){
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(coords,3));
    group.add(new THREE.LineSegments(g,new THREE.LineBasicMaterial({color,toneMapped:false})));
  }
  for(const [start,end] of layout.gaps){const points=Array.from({length:18},(_,index)=>curve.getPointAt(start+(end-start)*index/17)),geometry=new THREE.BufferGeometry().setFromPoints(points),line=new THREE.Line(geometry,new THREE.LineDashedMaterial({color:0xffc25e,dashSize:10,gapSize:7,toneMapped:false}));line.computeLineDistances();group.add(line);}
  const markerGeometry=new THREE.OctahedronGeometry(5.5,0),markerMaterial=new THREE.MeshBasicMaterial({color:layout.theme.accent,toneMapped:false});for(const progress of layout.boostPads){const marker=new THREE.Mesh(markerGeometry,markerMaterial);marker.position.copy(point(frame(curve,progress,layout),0,3));marker.rotation.y=Math.PI/4;group.add(marker);}
}

export function createTrackPreviewModel(trackId:string,targetSpan=5.2){
  const {curve}=previewCurve(trackId),content=new THREE.Group(),root=new THREE.Group();addRibbon(content,trackId);
  const samples=Array.from({length:PREVIEW_SAMPLES},(_,index)=>curve.getPointAt(index/PREVIEW_SAMPLES)),bounds=new THREE.Box3().setFromPoints(samples),center=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3()),scale=targetSpan/Math.max(size.x,size.z,1);content.scale.setScalar(scale);content.position.copy(center).multiplyScalar(-scale);root.add(content);root.userData.trackId=trackId;root.userData.previewScale=scale;return root;
}

export function disposeTrackPreview(root:THREE.Object3D){
  const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>();root.traverse(object=>{if(!(object instanceof THREE.Mesh||object instanceof THREE.Line||object instanceof THREE.LineSegments))return;geometries.add(object.geometry);const entries=Array.isArray(object.material)?object.material:[object.material];entries.forEach(material=>materials.add(material));});geometries.forEach(geometry=>geometry.dispose());materials.forEach(material=>material.dispose());
}
