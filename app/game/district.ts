import * as THREE from "three";

/** Equal-weight wave function collapse. Four elevation bands, neighbours differ by at most one.
 * Low entropy first. An axis-aligned distance bound guarantees the remaining domains are nonempty. */
export function districtPlan(n:number,seed:number){
  const domains=Array.from({length:n*n},()=>[0,1,2,3]);
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for(;;){
    let min=5;
    const options:number[]=[];
    domains.forEach((d,i)=>{
      if(d.length<=1||d.length>min)return;
      if(d.length<min){options.length=0;min=d.length;}
      options.push(i);
    });
    if(!options.length)break;
    const k=options[Math.floor(random()*options.length)],choices=domains[k];
    const value=choices[Math.floor(random()*choices.length)];
    domains.forEach((d,i)=>{
      const distance=Math.abs(k%n-i%n)+Math.abs(Math.floor(k/n)-Math.floor(i/n));
      if(distance<3)domains[i]=d.filter(v=>Math.abs(v-value)<=distance);
    });
  }
  return domains.map(d=>d[0]);
}

type Clearance=(curve:THREE.CatmullRomCurve3,origin:THREE.Vector3,half:THREE.Vector3,padding?:number)=>boolean;
export function buildDistrict(curve:THREE.CatmullRomCurve3,id:string,ground:number,clear:Clearance){
  const solar=id==='solar-foundry',metro=id==='cloudline-metro';
  const n=solar?14:metro?16:10,spacing=solar?131:metro?114:80;
  const plan=districtPlan(n,solar?41:metro?84:17);
  const buildings:THREE.Matrix4[]=[],tops:THREE.Matrix4[]=[],accents:THREE.Matrix4[]=[];
  const root=new THREE.Group();root.name='Modular district';
  plan.forEach((band,i)=>{
    const x=(i%n-(n-1)*.5)*spacing,z=(Math.floor(i/n)-(n-1)*.5)*spacing;
    if(!solar&&!metro&&Math.hypot(x,z)>412)return;
    const height=(solar?58:18)+band*(solar?76:metro?61:29)+(i*53%23),width=solar?46:24+i*7%18;
    const center=new THREE.Vector3(x,ground+height/2,z);
    if(!clear(curve,center,new THREE.Vector3(width*.57,height*.5+12,width*.57),12))return;
    buildings.push(new THREE.Matrix4().makeScale(width,height,width).setPosition(center));
    const cap=solar?width*.78:width*.68;
    tops.push(new THREE.Matrix4().makeScale(cap,9,cap).setPosition(x,ground+height+4.5,z));
    for(const offset of solar?[0,.12,.62]:[0,.18]){
      const w=solar?width*(.82+.26*offset):width+1;
      accents.push(new THREE.Matrix4().makeScale(w,1.7,w).setPosition(x,ground+height*(1-offset),z));
    }
  });
  const add=(name:string,matrices:THREE.Matrix4[],material:THREE.Material,geo:THREE.BufferGeometry)=>{
    const batch=new THREE.InstancedMesh(geo,material,matrices.length);
    batch.name=name;matrices.forEach((m,i)=>batch.setMatrixAt(i,m));batch.computeBoundingSphere();root.add(batch);
  };
  const shell=new THREE.MeshStandardMaterial({color:solar?0xa4633b:0x455472,roughness:.46,metalness:.58});
  if(solar){
    // Baked steel courses, louvers, service pipes and hazard markings.
    const data=new Uint8Array(256*512*4);
    for(let y=0;y<512;y++)for(let x=0;x<256;x++){
      const i=(y*256+x)*4,u=x%64,v=y%64;
      const hazard=(y<40||y>470)&&((x+(y>>1))%32<16);
      const grille=u>14&&u<54&&v>12&&v<27;
      const panel=115+Math.floor(x/16)*17%65+((x*y)%13);
      const steel=hazard?34:u<3||v<2?60:grille?v%3===0?133:41:u<7?230:panel;
      data[i]=steel;data[i+1]=steel;data[i+2]=steel;data[i+3]=255;
    }
    const map=new THREE.DataTexture(data,256,512);
    map.generateMipmaps=true;map.minFilter=THREE.LinearMipmapLinearFilter;map.magFilter=THREE.LinearFilter;
    map.colorSpace=THREE.SRGBColorSpace;map.needsUpdate=true;map.userData.sceneryOwned=true;
    shell.map=map;
  }else{
    const map=new THREE.DataTexture(new Uint8Array([255,255,255,255]),1,1);
    map.needsUpdate=true;map.userData.sceneryOwned=true;shell.map=map;
  }
  add(solar?'Heat exchangers':'District blocks',buildings,shell,solar?new THREE.CylinderGeometry(.4,.5,1,10,1,true):new THREE.BoxGeometry());
  add('Roof modules',tops,new THREE.MeshStandardMaterial({color:solar?0x633d32:0x253651,metalness:.55}),solar?new THREE.CylinderGeometry(.5,.5,1,10):new THREE.BoxGeometry());
  add('Service lights',accents,new THREE.MeshBasicMaterial({color:solar?0xffbc44:metro?0x4ed2eb:0xff9166,toneMapped:false}),solar?new THREE.CylinderGeometry(.5,.5,1,10,1,true):new THREE.BoxGeometry());
  return root;
}
