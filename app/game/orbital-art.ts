import * as THREE from 'three';

/** Static radiance probe per circuit. No cube camera, framebuffer copies or XR pose reads. */
const palettes:Record<string,number[]>={
  'helix-verge':[0x294898,0xff9562,0x142440,0x51faff,0xff577f],
  'rift-ascent':[0x203466,0x90dfff,0x23354e,0x53ffbd,0xbb99ff],
  'solar-foundry':[0x2784c3,0xffdc97,0x482627,0xffb339,0x4fffee],
  'magma-crown':[0x45375e,0xff6034,0x6a1a0a,0xff5825,0xffcd63],
  'cloudline-metro':[0x1686cc,0xffe6c9,0x425576,0x65ffff,0xff566e],
};
export function radiance(id:string){
  const [sky,horizon,floor,a,b]=palettes[id].map(c=>new THREE.Color(c));
  const w=256,h=128,pixels=new Uint16Array(w*h*4),c=new THREE.Color(),shine=new THREE.Color();
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const v=(y+.5)/h-.5,u=(x+.5)/w;
    c.copy(horizon).lerp(v>0?sky:floor,1-Math.exp(-Math.abs(v)*10));
    if(v>-.06&&v<.09+.05*Math.sin(Math.floor(x/6)*43)){
      c.lerp(floor,.72);
      if(x%13<2)c.add(shine.copy(x%2?a:b).multiplyScalar(1.65));
    }
    const sun=(u-(id==='helix-verge'?.116:.575))**2+(v-.065)**2;
    c.add(shine.copy(horizon).multiplyScalar(10*Math.exp(-sun*1450)));
    const i=(y*w+x)*4;
    pixels[i]=THREE.DataUtils.toHalfFloat(c.r);pixels[i+1]=THREE.DataUtils.toHalfFloat(c.g);
    pixels[i+2]=THREE.DataUtils.toHalfFloat(c.b);pixels[i+3]=THREE.DataUtils.toHalfFloat(1);
  }
  const tex=new THREE.DataTexture(pixels,w,h,THREE.RGBAFormat,THREE.HalfFloatType);
  tex.mapping=THREE.EquirectangularReflectionMapping;tex.needsUpdate=true;return tex;
}

/** One tiled texture packs microrelief, roughness and metallic wear. */
export function deckFinish(material:THREE.MeshStandardMaterial,id:string){
  const n=256,data=new Uint8Array(n*n*4);
  for(let i=0;i<n*n;i++){
    const x=i%n,y=Math.floor(i/n),a=x%32,b=y%128;
    const grain=(Math.imul(i^0x7852,2654435761)>>>26);
    const brush=Math.sin(x*52.9+Math.sin(y*.054)*.23);
    const joint=a===0||b===0,bevel=a===1||b===1;
    const polish=Math.pow(Math.cos(x*Math.PI/32),6);
    data[i*4]=joint?45:bevel?191:110+grain*.36+brush*4;
    data[i*4+1]=joint?220:Math.min(240,(id==='helix-verge'?70:106)+grain*.42+brush*10+polish*47);
    data[i*4+2]=joint?90:185+grain;data[i*4+3]=255;
  }
  const map=new THREE.DataTexture(data,n,n);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;map.generateMipmaps=true;
  map.minFilter=THREE.LinearMipmapLinearFilter;map.magFilter=THREE.LinearFilter;map.anisotropy=4;map.needsUpdate=true;
  material.roughnessMap=material.metalnessMap=material.bumpMap=map;
  material.bumpScale=.045;material.roughness=1;material.metalness=.65;
  material.addEventListener('dispose',()=>map.dispose());
  // Painted luminous service strips use the deck UV, which ends at every jump.
  const trim=new THREE.Color(palettes[id][3]);
  material.onBeforeCompile=s=>{
    s.uniforms.rushTrim={value:trim};
    s.vertexShader='attribute float shelter; varying float roof;\n'+s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nroof=shelter;');
    s.fragmentShader='varying float roof; uniform vec3 rushTrim;\n'+s.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      vec2 st=vMapUv;
      float edge=min(st.x,1.-st.x);
      float line=abs(edge-.048);
      float mask=1.-smoothstep(.002,.002+max(fwidth(edge),.0008),line);
      float dash=1.-smoothstep(.70,.72,fract(st.y*2.));
      float guide=1.-smoothstep(.001,.006,abs(edge-.092+.014*fract(st.y*2.)));
      float aa=max(fwidth(edge),.0005);
      float distanceFade=1.-smoothstep(.004,.022,aa);
      float phase=fract(st.y);
      float split=abs(abs(st.x-.5)-.168);
      float lane=(1.-smoothstep(.0012,.0012+aa,split))*(1.-smoothstep(.32,.34,phase));
      float arrow=abs(phase-.60+abs(edge-.22)*5.);
      float chevron=(1.-smoothstep(.033,.048+fwidth(st.y),arrow))*(1.-smoothstep(.037,.04,abs(edge-.22)));
      float barcode=step(.53,fract(st.y*12.+edge*19.))*step(edge,.032);
      // Short paired reflectors 4.5 m from the racing line. Fade before
      // subpixel aliasing and keep them locked to the deck through banking.
      float beat=fract(st.y*2.+.5*step(.5,st.x));
      float offset=abs(st.x-.5)-.094+.009*beat;
      float studs=1.-smoothstep(.0015,.002+aa,min(abs(offset),abs(offset-.009)));
      float visibleNear=1.-smoothstep(.003,.022,fwidth(st.y));
      float glint=studs*visibleNear*(1.-smoothstep(.11,.19,abs(beat-.45)));
      totalEmissiveRadiance+=(rushTrim*.55+vec3(.24,.28,.32))*glint;
      float paint=distanceFade*max(lane,max(chevron*.8,barcode*.65));
      totalEmissiveRadiance+=vec3(.42,.53,.62)*paint;
      totalEmissiveRadiance+=rushTrim*(mask*1.25+dash*guide*.5+.24*exp(-line*95.));
    `).replace('#include <opaque_fragment>',`
      // Static light pools inside the vaults; no dynamic lights per bay.
      float pool=pow(.5+.5*cos(6.2831853*vMapUv.y),4.);
      outgoingLight*=1.-roof*(.52-.14*pool);
      outgoingLight+=roof*rushTrim*(.02+.09*pool)*(.35+abs(vMapUv.x-.5));
      #include <opaque_fragment>
    `);
  };
}

/** Box-projected rooms. Eye direction comes from the per-eye shader uniform. */
export function glassDistrict(m:THREE.MeshStandardMaterial,id:string){
  const [,warm,,cool,pink]=palettes[id].map(c=>new THREE.Color(c));
  m.metalness=.48;m.roughness=.32;
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{warmRoom:{value:warm},coolRoom:{value:cool},neonSign:{value:pink}});
    const vary='varying vec3 roomCoord; varying vec3 roomView; varying float tower;\n';
    s.vertexShader=vary+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 size=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      vec3 eye=cameraPosition-(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
      vec3 tangent=vec3(normal.z,0.,-normal.x);
      roomView=vec3(dot(eye,tangent),eye.y,dot(eye,normal));
      roomCoord=vec3(uv*max(vec2(1.),floor(vec2(dot(abs(tangent),size)/4.,size.y/4.))),abs(normal.y));
      tower=fract(dot(instanceMatrix[3].xz,vec2(.07131,.01823)));
    `);
    s.fragmentShader=vary+'uniform vec3 warmRoom, coolRoom, neonSign;\n'+s.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      vec2 cell=roomCoord.xy;
      vec2 pane=fract(cell)-.5;
      float aa=max(fwidth(cell.x),fwidth(cell.y));
      if(roomCoord.z<.5){
        vec2 ray=-roomView.xy/max(1.,roomView.z);
        vec2 walls=(.5-sign(ray)*pane)/max(abs(ray),vec2(.001));
        float depth=min(.65,min(walls.x,walls.y));
        vec2 hit=pane+depth*ray;
        float frame=1.-smoothstep(.33,.43+min(.16,aa),max(abs(pane.x),abs(pane.y)*1.32));
        vec2 unit=floor(cell);
        vec3 noise=fract(vec3(unit.xyx+vec3(tower*188.,tower*33.,.3))*.1031);
        noise+=dot(noise,noise.yzx+33.33);
        float seed=fract((noise.x+noise.y)*noise.z);
        float lit=step(.75,seed)*.52+step(.84,fract(unit.y*.071+tower*13.))*.22;
        float light=.09+depth*.32+.19*step(.32,hit.y);
        light*=1.-.6*step(hit.y,-.17)*step(abs(hit.x),.3);
        float fade=1.-smoothstep(.32,1.1,aa);
        vec3 tint=mix(warmRoom,coolRoom,step(.55,tower));
        float rail=1.-smoothstep(.003,.01+fwidth(vMapUv.x),abs(vMapUv.x-.12));
        float band=1.-smoothstep(.004,.012+fwidth(vMapUv.y),abs(vMapUv.y-.89));
        float rib=1.-smoothstep(.02,.07+aa*.2,abs(fract(cell.x*.25)-.5));
        diffuseColor.rgb=mix(vec3(.013,.032,.066),vec3(.077,.124,.191),tower)+vec3(.053)*rib;
        diffuseColor.rgb*=.58+.42*vMapUv.y;
        totalEmissiveRadiance+=tint*.034*step(.83,fract(unit.y*.042+tower))*(1.-rib);
        totalEmissiveRadiance+=tint*mix(.026,frame*light*lit,fade);
        totalEmissiveRadiance+=mix(neonSign,coolRoom,step(.4,tower))*(rail*.56+band*.38)*step(.68,tower);
      }
    `);
  };
}

/** Decorative skyline outside the full radial extent of the course. */
export function skyline(curve:THREE.CatmullRomCurve3,ground:number,id:string){
  const extent=Math.max(...curve.getSpacedPoints(720).map(p=>Math.hypot(p.x,p.z)));
  const count=192,m=new THREE.MeshStandardMaterial({color:0x465975,metalness:.45,roughness:.42});
  // Map provides UVs to the room shader.
  const tex=new THREE.DataTexture(new Uint8Array([255,255,255,255]),1,1);
  tex.needsUpdate=true;tex.userData.sceneryOwned=true;m.map=tex;
  glassDistrict(m,id);
  const towers=new THREE.InstancedMesh(new THREE.BoxGeometry(),m,count),matrix=new THREE.Matrix4();
  towers.name='Outer city';
  for(let i=0;i<count;i++){
    const a=i*2.399963,r=extent+165+(i%11)*52,h=66+(i*97)%320,w=18+(i*31)%38;
    matrix.makeScale(w,h,w*.86).setPosition(Math.cos(a)*r,ground+h/2,Math.sin(a)*r);
    towers.setMatrixAt(i,matrix);
  }
  towers.computeBoundingSphere();return towers;
}

/** Per-eye atmospheric tint and soft solar shafts baked into the background pass. */
export function atmosphere(m:THREE.MeshBasicMaterial,id:string){
  const before=m.onBeforeCompile.bind(m),key=m.customProgramCacheKey();
  const color=new THREE.Color(palettes[id][1]);
  m.customProgramCacheKey=()=>key+'-atmosphere';
  m.onBeforeCompile=(s,r)=>{
    before(s,r);
    s.uniforms.afterglow={value:color};
    s.uniforms.sunAxis={value:new THREE.Vector3(...(id==='helix-verge'?[-1,.12,-.9]:id==='rift-ascent'?[.52,.31,-.61]:[1,.58,.75])).normalize()};
    s.vertexShader='varying vec3 bearing;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      bearing=mat3(modelMatrix)*position;
    `);
    s.fragmentShader='varying vec3 bearing; uniform vec3 afterglow, sunAxis;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 dir=normalize(bearing);
      float haze=exp(-abs(dir.y)*7.);
      float scatter=max(0.,1.-max(0.,dot(dir,sunAxis)));
      vec3 rel=dir-sunAxis;
      float az=atan(rel.y,dot(rel.xz,vec2(sunAxis.z,-sunAxis.x))+.0001);
      float shafts=.5+.24*sin(az*21.)+.16*sin(az*47.)+.1*sin(az*73.);
      outgoingLight=mix(outgoingLight,afterglow,.15*haze);
      outgoingLight+=afterglow*(.55*exp(-scatter*80.)+shafts*.11*smoothstep(0.,.002,scatter)*exp(-scatter*11.));
      #include <opaque_fragment>
    `);
  };
}

/** Traffic flies above the highest track point. One instanced draw, motion on GPU. */
export function airLanes(curve:THREE.CatmullRomCurve3,id:string){
  const ceiling=Math.max(...curve.getSpacedPoints(720).map(p=>p.y))+90;
  const time={value:0},m=new THREE.MeshBasicMaterial({toneMapped:false});
  m.onBeforeCompile=s=>{
    s.uniforms.laneTime=time;
    s.vertexShader='uniform float laneTime;\n'+s.vertexShader.replace('#include <project_vertex>',`
      float stream=instanceMatrix[3].x;
      float dir=mod(float(gl_InstanceID),2.)*2.-1.;
      float x=mod(stream+laneTime*dir*42.+1000.,2000.)-1000.;
      transformed.x+=(x-stream)/instanceMatrix[0].x;
      #include <project_vertex>
    `);
  };
  const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(),m,96);
  mesh.name='Transit';mesh.frustumCulled=false;
  for(let i=0;i<mesh.count;i++){
    const row=i%12;
    mesh.setMatrixAt(i,new THREE.Matrix4().makeScale(9+i%5,1.5,2).setPosition((i*379)%2000-1000,ceiling+row%3*20,row*137-760));
    mesh.setColorAt(i,new THREE.Color(palettes[id][3+i%2]));
  }
  return {mesh,time};
}

/** Static mountain mesh. Rain routes sediment down the steepest adjacent slope. */
export function erodedRidge(curve:THREE.CatmullRomCurve3,ground:number,snow:boolean){
  const n=384,rows=25,h=new Float32Array(n*rows),index=(x:number,z:number)=>z*n+(x+n)%n;
  const radius=Math.max(...curve.getSpacedPoints(720).map(p=>Math.hypot(p.x,p.z)))+150;
  for(let x=0;x<n;x++)for(let z=0;z<rows;z++){
    const a=x/n*Math.PI*2,t=z/(rows-1);
    const peak=300+105*Math.sin(a*7)+70*Math.sin(a*13)+50*Math.sin(a*33)+Math.cos(a*61+t*5)*23;
    h[index(x,z)]=Math.sin(Math.PI*t)*(peak+18*Math.cos(a*117+t*9)+9*Math.sin(a*71+t*17));
  }
  for(let d=0;d<5500;d++){
    let pos=index((d*79)%n,4+((d*127)%17)),sediment=0;
    for(let k=0;k<22;k++){
      const x=pos%n,z=Math.floor(pos/n);
      if(!z||z===rows-1)break;
      let next=pos;
      for(const j of [index(x-1,z),index(x+1,z),pos+n,pos-n])if(h[j]<h[next])next=j;
      if(next===pos)break;
      const load=Math.min(4,(h[pos]-h[next])*.13),delta=(load-sediment)*.38;
      h[pos]-=delta;sediment+=delta;pos=next;
    }
    h[pos]+=sediment;
  }
  const xyz=[],rgb=[],faces=[],rock=new THREE.Color(snow?0x273e5d:0x341e2a),cap=new THREE.Color(snow?0xeafcff:0xb75634);
  for(let z=0;z<rows;z++)for(let x=0;x<n;x++){
    const i=index(x,z),a=x/n*Math.PI*2,r=radius+z*18;
    xyz.push(Math.cos(a)*r,ground+h[i]-2,Math.sin(a)*r);
    const slope=Math.abs(h[index(x-1,z)]-h[index(x+1,z)]);
    const blend=THREE.MathUtils.smoothstep(h[i]-slope*1.3,85,280);
    rgb.push(...rock.clone().lerp(cap,blend).toArray());
    if(z<rows-1){const j=index(x+1,z);faces.push(i,j,i+n,j,j+n,i+n);}
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));g.setIndex(faces);g.computeVertexNormals();
  return g;
}

/** Periodic fractal cloud field, evaluated once per sky, with no time-varying noise in VR. */
export function weatherMap(id:string,source:THREE.DataTexture){
  const w=source.image.width,h=source.image.height,data=source.image.data as Uint8Array;
  const magma=id==='magma-crown',ice=id==='rift-ascent';
  const cloud=new THREE.Color(magma?0x4b2939:ice?0x6294b2:0xfff8ec).convertLinearToSRGB();
  const lattice=new Float32Array(256*256);
  let seed=31049;
  for(let i=0;i<lattice.length;i++){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;lattice[i]=seed/4294967296;
  }
  const value=(x:number,y:number,period:number)=>lattice[((y&255)<<8)+(x&(period-1))];
  const noise=(u:number,v:number,period:number)=>{
    const x=u*period,y=v*period,ix=Math.floor(x),iy=Math.floor(y);
    let a=x-ix,b=y-iy;a=a*a*(3-2*a);b=b*b*(3-2*b);
    return ((1-a)*value(ix,iy,period)+a*value(ix+1,iy,period))*(1-b)
      +((1-a)*value(ix,iy+1,period)+a*value(ix+1,iy+1,period))*b;
  };
  for(let j=Math.floor(h*.49);j<h;j++)for(let i=0;i<w;i++){
    const y=(j/h-.5)*2,u=i/w,v=Math.log(.1+y)*.4;
    let f=0;
    for(let k=0;k<6;k++)f+=noise(u,v,8<<k)*(.5/(1<<k));
    const cloudCover=THREE.MathUtils.smoothstep(f,.43,.76)*THREE.MathUtils.smoothstep(y,0,.16)*(1-THREE.MathUtils.smoothstep(y,.6,.99));
    const strength=cloudCover*(magma?.82:ice?.28:.69),idx=4*(j*w+i);
    data[idx]=data[idx]*(1-strength)+cloud.r*255*strength;
    data[idx+1]=data[idx+1]*(1-strength)+cloud.g*255*strength;
    data[idx+2]=data[idx+2]*(1-strength)+cloud.b*255*strength;
  }
  source.needsUpdate=true;
}
