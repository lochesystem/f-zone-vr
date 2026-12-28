import * as THREE from 'three';
import type {TrackLayout} from './track-data';

type Frame={center:THREE.Vector3;right:THREE.Vector3;up:THREE.Vector3;quaternion:THREE.Quaternion};
type Clearance=(curve:THREE.CatmullRomCurve3,position:THREE.Vector3,half:THREE.Vector3,padding?:number,ownProgress?:number)=>boolean;

function panelArt(layout:TrackLayout,kind:'brand'|'turn'){
  const surface=document.createElement('canvas');surface.width=1024;surface.height=192;
  const ctx=surface.getContext('2d')!;
  const accent='#'+layout.theme.rail.toString(16).padStart(6,'0');
  ctx.fillStyle='#081328';ctx.fillRect(0,0,1024,192);
  ctx.fillStyle=accent;ctx.fillRect(0,0,1024,8);ctx.fillRect(0,184,1024,8);
  const draw=()=>{
  ctx.fillStyle='#081328';ctx.fillRect(0,8,1024,176);
  if(kind==='brand'){
    ctx.fillStyle=accent;ctx.save();ctx.transform(1,0,-.18,1,38,0);
    for(let i=0;i<3;i++){ctx.fillStyle=i===2?'#fe5b39':accent;ctx.fillRect(i*38,40,26,112);}
    ctx.fillStyle='white';ctx.font='900 116px Geist,Arial, sans-serif';ctx.fillText('F-ZONE',147,138,456);
    ctx.fillStyle=accent;ctx.font='bold 44px Geist,Arial, sans-serif';ctx.fillText(layout.name.toUpperCase(),642,92,314);
    ctx.fillStyle='#a5b5d2';ctx.font='bold 28px Geist,Arial, sans-serif';ctx.fillText('ORBITAL  /  01',642,136);
    ctx.restore();
  }else{
    ctx.fillStyle='#ffbd54';
    for(let i=0;i<7;i++){
      const x=23+140*i;ctx.beginPath();ctx.moveTo(x,28);ctx.lineTo(x+62,28);
      ctx.lineTo(x+142,96);ctx.lineTo(x+62,164);ctx.lineTo(x,164);ctx.lineTo(x+80,96);ctx.fill();
    }
  }
  ctx.fillStyle='#02081130';for(let i=0;i<192;i+=5)ctx.fillRect(0,i,1024,1);
  };
  draw();
  const map=new THREE.CanvasTexture(surface);
  if(kind==='brand'&&document.fonts&&!document.fonts.check('900 116px Geist')){
    let alive=true;
    map.addEventListener('dispose',()=>{alive=false;});
    void document.fonts.load('900 116px Geist').then(()=>{
      if(alive){draw();map.needsUpdate=true;}
    }).catch(()=>{/* Retain system font if the page font is unavailable. */});
  }
  map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;map.userData.sceneryOwned=true;
  return new THREE.MeshBasicMaterial({map,toneMapped:false});
}

/** Signs face approaching racers. No solid barriers on an open edge. */
export function signs(curve:THREE.CatmullRomCurve3,layout:TrackLayout,getFrame:(p:number)=>Frame,clear:Clearance){
  const root=new THREE.Group(),brand:THREE.Matrix4[]=[],turns:THREE.Matrix4[]=[],supports:THREE.Matrix4[]=[];
  const length=curve.getLength();
  const skip=(p:number)=>layout.gaps.some(([a,b])=>p>a-.014&&p<b+.014);
  for(let i=0;i<length/78;i++){
    const p=(i*78+50)/length;
    if(p>=1||skip(p)||layout.magnetic.some(([a,b])=>p>a-.004&&p<b+.004))continue;
    const f=getFrame(p);
    if(Math.abs(f.up.y)<.83)continue;
    const bend=curve.getTangentAt((p+40/length)%1).dot(f.right);
    const corner=Math.abs(bend)>.23,side=corner?(bend>0?-1:1):(i%2?1:-1);
    if(!corner&&i%3===2)continue;
    const origin=f.center.clone().addScaledVector(f.right,side*36).addScaledVector(f.up,4);
    if(!clear(curve,origin,new THREE.Vector3(11,6,11),6,p))continue;
    const q=f.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),-side*.91));
    const width=corner?13:18;
    const matrix=new THREE.Matrix4().compose(origin,q,new THREE.Vector3(width,width*3/16,1));
    // Rotate the whole panel in its own plane for the opposite turn (positive determinant).
    if(corner&&bend<0)matrix.multiply(new THREE.Matrix4().makeRotationZ(Math.PI));
    (corner?turns:brand).push(matrix);
    const base=f.center.clone().addScaledVector(f.right,side*29.95).addScaledVector(f.up,-.55);
    supports.push(new THREE.Matrix4().compose(base,f.quaternion,new THREE.Vector3(12.5,.48,.56)));
    supports.push(new THREE.Matrix4().compose(origin.clone().addScaledVector(f.up,-2.3),f.quaternion,new THREE.Vector3(.56,4.9,.5)));
  }
  const add=(matrices:THREE.Matrix4[],g:THREE.BufferGeometry,m:THREE.Material,name:string)=>{
    const mesh=new THREE.InstancedMesh(g,m,matrices.length);
    matrices.forEach((mat,i)=>mesh.setMatrixAt(i,mat));mesh.name=name;mesh.computeBoundingSphere();root.add(mesh);
  };
  if(brand.length)add(brand,new THREE.PlaneGeometry(),panelArt(layout,'brand'),'Race boards');
  if(turns.length)add(turns,new THREE.PlaneGeometry(),panelArt(layout,'turn'),'Corner markers');
  if(supports.length)add(supports,new THREE.BoxGeometry(),new THREE.MeshStandardMaterial({color:0x29364a,metalness:.48}),'Board mounts');
  return root;
}

/** One illuminated gantry, with both feet beyond the rideable ribbon. */
export function gantry(f:Frame,layout:TrackLayout){
  const root=new THREE.Group();
  root.name="Timing gantry";
  root.position.copy(f.center);root.quaternion.copy(f.quaternion);
  const shell=new THREE.MeshStandardMaterial({color:0x27354a,metalness:.65,roughness:.44});
  const strip=new THREE.MeshBasicMaterial({color:layout.theme.rail,toneMapped:false});
  function bar(x:number,y:number,w:number,h:number,d:number,material:THREE.Material,angle=0){
    const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
    m.position.set(x,y,0);m.rotation.z=angle;root.add(m);
  }
  for(const s of [-1,1]){
    bar(s*25.5,3.3,2.6,8.8,2.5,shell);
    bar(s*22.9,8.55,8,2.4,2.5,shell,s*-.67);
    bar(s*25.5,3.3,.42,7.7,2.55,strip);
    bar(s*22.9,8.55,7.08,.39,2.55,strip,s*-.67);
  }
  bar(0,10.64,41.4,3.5,2.55,shell);
  bar(0,8.88,40,.18,2.65,strip);
  const canvas=document.createElement("canvas");
  canvas.width=2048;canvas.height=160;
  const ctx=canvas.getContext("2d")!;
  ctx.fillStyle="#0a1427";ctx.fillRect(0,0,2048,160);
  ctx.fillStyle="#f2fbff";ctx.textAlign="center";
  ctx.font="italic 900 119px Arial, sans-serif";ctx.fillText("F-ZONE",1024,123);
  ctx.fillStyle="#"+layout.theme.rail.toString(16).padStart(6,"0");
  ctx.font="bold 52px Arial, sans-serif";
  for(const x of [435,1613])ctx.fillText(layout.name.toUpperCase(),x,97);
  for(let i=0;i<6;i++)for(let j=0;j<5;j++){
    if((i+j)%2)continue;
    for(const x of [0,1856])ctx.fillRect(x+i*32,j*32,32,32);
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;map.userData.sceneryOwned=true;
  const face=new THREE.Mesh(new THREE.PlaneGeometry(40,3.125),
    new THREE.MeshBasicMaterial({map,toneMapped:false}));
  face.position.set(0,10.66,1.29);root.add(face);
  return root;
}
