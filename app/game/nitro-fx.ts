import * as THREE from "three";

export const NITRO_LEVELS=[{id:"off",label:"Desligado"},{id:"light",label:"Leve"},{id:"medium",label:"Médio"}] as const;
export type NitroLevel=typeof NITRO_LEVELS[number]["id"];
export function nitroLevel(value:unknown):NitroLevel{return NITRO_LEVELS.find(level=>level.id===value)?.id??"light";}
export function loadNitroLevel():NitroLevel{try{return nitroLevel(localStorage.getItem("f-zone-nitro-fx-v1"));}catch{return "light";}}
export function saveNitroLevel(level:NitroLevel){try{localStorage.setItem("f-zone-nitro-fx-v1",level);}catch{/* Effect remains configured for this visit. */}}
export function nextNitroLevel(level:NitroLevel,direction=1):NitroLevel{const index=NITRO_LEVELS.findIndex(item=>item.id===level);return NITRO_LEVELS[(index+(direction<0?-1:1)+NITRO_LEVELS.length)%NITRO_LEVELS.length].id;}
/** Roughly 95% attack in .15 s and release in .3 s, independent of frame rate. */
export function nitroEnvelope(current:number,active:boolean,dt:number){return current+((active?1:0)-current)*(1-Math.exp(-Math.max(0,dt)*(active?20:10)));}
export function nitroBlurAmount(level:NitroLevel){return level==="medium"?.024:level==="light"?.012:0;}
export function nitroPeripheralMask(u:number,v:number){const radius=Math.hypot((u-.5)*1.6,v-.5),t=THREE.MathUtils.clamp((radius-.46)/.39,0,1);return t*t*(3-2*t);}

/** Copies the already tone-mapped screen, so nitro does not change sky/exposure.
 * Never called for XR: each eye stays on the renderer's normal stereo path. */
export class NitroScreenBlur {
  private renderer:THREE.WebGLRenderer;
  private texture:THREE.FramebufferTexture|null=null;
  private scene=new THREE.Scene();
  private camera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  private size=new THREE.Vector2();
  private material=new THREE.ShaderMaterial({
    uniforms:{image:{value:null},amount:{value:0},samples:{value:5}},
    vertexShader:"varying vec2 uvScreen;void main(){uvScreen=uv;gl_Position=vec4(position.xy,0.0,1.0);}",
    fragmentShader:`uniform sampler2D image;uniform float amount;uniform int samples;varying vec2 uvScreen;
      void main(){
        vec2 direction=uvScreen-vec2(.5);
        float edge=smoothstep(.46,.85,length(direction*vec2(1.6,1.0)));
        vec4 original=texture2D(image,uvScreen);
        if(edge<.001){gl_FragColor=original;return;}
        vec4 color=vec4(0.0);
        for(int i=0;i<7;i++){if(i>=samples)break;float t=float(i)/float(samples-1)-.5;
          color+=texture2D(image,clamp(uvScreen+direction*t*amount,vec2(.001),vec2(.999)));}
        gl_FragColor=mix(original,color/float(samples),edge);
      }`,
    depthTest:false,depthWrite:false,toneMapped:false,
  });
  private quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),this.material);
  constructor(renderer:THREE.WebGLRenderer){this.renderer=renderer;this.quad.frustumCulled=false;this.scene.add(this.quad);}
  apply(strength:number,level:NitroLevel){
    if(this.renderer.xr.isPresenting||strength<.002||level==="off")return false;
    this.renderer.getDrawingBufferSize(this.size);
    if(!this.texture||this.texture.image.width!==this.size.x||this.texture.image.height!==this.size.y){
      this.texture?.dispose();this.texture=new THREE.FramebufferTexture(this.size.x,this.size.y);
      // Screen pixels are already display-encoded: no decoding/tone mapping a second time.
      this.texture.colorSpace=THREE.NoColorSpace;this.texture.minFilter=this.texture.magFilter=THREE.LinearFilter;
      this.material.uniforms.image.value=this.texture;
    }
    this.renderer.copyFramebufferToTexture(this.texture);
    this.material.uniforms.amount.value=nitroBlurAmount(level)*strength;
    this.material.uniforms.samples.value=level==="medium"?7:5;
    const autoClear=this.renderer.autoClear;this.renderer.autoClear=false;
    try{this.renderer.render(this.scene,this.camera);}finally{this.renderer.autoClear=autoClear;}
    return true;
  }
  release(){this.texture?.dispose();this.texture=null;this.material.uniforms.image.value=null;}
  dispose(){this.release();this.material.dispose();this.quad.geometry.dispose();}
}

/** Batched, soft-edged peripheral trails fixed to the vehicle, not to head rotation. */
export class NitroTrails extends THREE.Group {
  private elapsed=0;
  private material=new THREE.ShaderMaterial({
    uniforms:{strength:{value:0}},
    vertexShader:"varying vec2 trailUv;void main(){trailUv=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.0);}",
    fragmentShader:`uniform float strength;varying vec2 trailUv;void main(){
      float across=exp(-pow((trailUv.x-.5)*5.0,2.0));
      float along=pow(max(0.0,sin(trailUv.y*3.14159265)),2.0);
      gl_FragColor=vec4(.55,.88,1.0,across*along*strength);
    }`,
    transparent:true,blending:THREE.AdditiveBlending,depthTest:true,depthWrite:false,toneMapped:false,side:THREE.DoubleSide,
  });
  private mesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),this.material,20);
  private instanceTransform=new THREE.Matrix4();private instanceRotation=new THREE.Quaternion();private point=new THREE.Vector3();private instanceScale=new THREE.Vector3();private axis=new THREE.Vector3(0,0,1);
  constructor(){super();this.name="Soft peripheral nitro trails";this.mesh.frustumCulled=false;this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.add(this.mesh);this.visible=false;}
  update(strength:number,dt:number,speed:number,level:NitroLevel){
    this.elapsed+=Math.max(0,dt);if(strength<.002||level==="off"){this.material.uniforms.strength.value=0;return;}this.material.uniforms.strength.value=strength*(level==="medium"?.22:.12);
    for(let i=0;i<20;i++){
      const side=i%2===0?1:-1,angle=(side===1?0:Math.PI)+((i*7%11)/10-.5)*1.05;
      const phase=(this.elapsed*(.7+speed*.004)+i*.173)%1,radius=3.7+phase*1.5;
      this.point.set(Math.cos(angle)*radius,Math.sin(angle)*radius,-5.5+phase*2);
      this.instanceRotation.setFromAxisAngle(this.axis,angle-Math.PI/2);this.instanceScale.set((.06+phase*.035)*Math.sin(phase*Math.PI),.65+phase*.8,1);
      this.instanceTransform.compose(this.point,this.instanceRotation,this.instanceScale);this.mesh.setMatrixAt(i,this.instanceTransform);
    }
    this.mesh.instanceMatrix.needsUpdate=true;
  }
}

/** Peripheral streamlines in screen space. One draw, no framebuffer copy or camera motion. */
export class Slipstream extends THREE.Mesh<THREE.BufferGeometry,THREE.ShaderMaterial> {
  constructor(){
    const geometry=new THREE.BufferGeometry();
    const corners=[],seeds=[],indices=[];
    for(let i=0;i<80;i++){
      const k=i*4;
      corners.push(0,-1,0,1,-1,0,1,1,0,0,1,0);
      for(let j=0;j<4;j++)seeds.push((i*.618034)%1, (i*.324718)%1, (i%2?1:-1)*(1+(i*.754878)%1));
      indices.push(k,k+1,k+2,k,k+2,k+3);
    }
    geometry.setAttribute("position",new THREE.Float32BufferAttribute(corners,3));
    geometry.setAttribute("seed",new THREE.Float32BufferAttribute(seeds,3));
    geometry.setIndex(indices);
    super(geometry,new THREE.ShaderMaterial({
      uniforms:{travel:{value:0},power:{value:0}},
      transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,depthTest:false,side:THREE.DoubleSide,
      vertexShader:`
        attribute vec3 seed;
        uniform float travel,power;
        varying vec2 strip;
        varying float brightness;
        void main(){
          float r=abs(seed.z)-1.;
          float t=fract(seed.x+travel*(2.+floor(r*4.)));
          float head=.43+.82*t*t;
          float reach=head+position.x*(.055+.26*r)*power;
          vec2 p=vec2(sign(seed.z)*reach,.34+reach*(seed.y*2.2-1.55));
          p.y+=position.y*(.002+.004*r)*(.5+.5*position.x);
          gl_Position=vec4(p,0.,1.);
          strip=position.xy;
          brightness=power*(.15+.27*r)*sin(3.14159*t);
        }`,
      fragmentShader:`
        varying vec2 strip;
        varying float brightness;
        void main(){
          float alpha=(1.-abs(strip.y))*sin(strip.x*3.14159)*brightness;
          gl_FragColor=vec4(mix(vec3(.32,.76,1.),vec3(.93,.98,1.),strip.x),alpha);
        }`
    }));
    this.material.forceSinglePass=true;
    this.frustumCulled=false;
    this.renderOrder=980;
    this.visible=false;
  }

  update(speed:number,dt:number,boost:number,level:NitroLevel){
    this.visible=level!=="off"&&speed>48;
    if(!this.visible)return;
    const u=this.material.uniforms;
    u.travel.value=(u.travel.value+dt*speed/180)%1;
    u.power.value=THREE.MathUtils.smoothstep(speed,48,137)*((level==="medium"?1:.78)+boost*.42);
  }
}
