import * as THREE from 'three';

/** Local exhaust only. No references to the player rig or a tracked camera. */
export class Wake extends THREE.Group {
  private diamonds:THREE.InstancedMesh<THREE.CylinderGeometry,THREE.MeshBasicMaterial>;
  private sheets:THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>;
  private vapor:THREE.Mesh<THREE.CylinderGeometry,THREE.MeshBasicMaterial>;
  private transform=new THREE.Matrix4();
  private burst=0;
  private previous=false;
  private lastTime=0;
  private jets:THREE.Object3D[];
  constructor(trail:THREE.Object3D,width:number,color:string){
    super();this.name='Engine wake';this.jets=trail.children;
    const light=(tint:string)=>new THREE.MeshBasicMaterial({color:tint,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false});
    const plume=new THREE.CylinderGeometry(.04,1,1,12,44,true);
    plume.rotateX(Math.PI/2);
    const xyz=plume.attributes.position;
    for(let i=0;i<xyz.count;i++){
      const t=plume.attributes.uv.getY(i),scale=.55+.45*Math.abs(Math.cos(t*14.2));
      xyz.setXY(i,xyz.getX(i)*scale,xyz.getY(i)*scale);
    }
    const jetLight=light(color);
    jetLight.onBeforeCompile=s=>{
      s.vertexShader='varying float flow; varying float rim;\n'+s.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        flow=uv.y;
        rim=abs(dot(normalize(normalMatrix*normal),normalize(-mvPosition.xyz)));
      `);
      s.fragmentShader='varying float flow; varying float rim;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
        float diamond=pow(abs(cos(flow*14.2)),3.);
        diffuseColor.a*=smoothstep(0.,.8,rim)*(1.-flow)*(.42+diamond*.58);
        outgoingLight+=vec3(.32,.45,.5)*diamond;
        #include <opaque_fragment>
      `);
    };
    this.diamonds=new THREE.InstancedMesh(plume,jetLight,this.jets.length);
    this.diamonds.frustumCulled=false;
    const points=[],rgb=[],index=[];
    for(const side of [-1,1])for(let i=0;i<=18;i++){
      const t=i/18,j=points.length/3;
      for(const offset of [-1,1]){
        points.push(side*(width+.24*t+offset*.052*(1-t)),.24+.16*t+Math.sin(t*4)*.06,.7+t*6);
        const k=(1-t)**2;rgb.push(k*.74,k*.91,k);
      }
      if(i)index.push(j-2,j-1,j,j,j-1,j+1);
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));g.setIndex(index);
    this.sheets=new THREE.Mesh(g,light('#dcffff'));this.sheets.material.side=THREE.DoubleSide;this.sheets.material.vertexColors=true;
    const cone=new THREE.CylinderGeometry(width*1.3,.45,2.8,32,8,true);
    cone.rotateX(Math.PI/2);
    const shades=[];
    for(let i=0;i<cone.attributes.uv.count;i++){
      const k=Math.sin(Math.PI*cone.attributes.uv.getY(i))**2;shades.push(k*.74,k*.94,k);
    }
    cone.setAttribute('color',new THREE.Float32BufferAttribute(shades,3));
    this.vapor=new THREE.Mesh(cone,light('#dcffff'));this.vapor.material.vertexColors=true;
    this.add(this.diamonds,this.sheets,this.vapor);
  }
  animateFlow(speed:number,boost:boolean,time:number,turn:boolean){
    const dt=Math.max(0,Math.min(.1,time-this.lastTime));this.lastTime=time;
    if(time===0||speed<5)this.burst=0;
    if(boost&&!this.previous&&speed>35)this.burst=1;
    this.previous=boost;
    this.visible=speed>20;
    if(!this.visible)return;
    const power=THREE.MathUtils.smoothstep(speed,20,135),length=boost?1.3:.5+.52*power;
    this.diamonds.material.opacity=boost?.85:.26+power*.38;
    this.jets.forEach((jet,j)=>{
      const {x,y,z}=jet.position,r=(jet.userData.radius??.25)*(boost?1.18:.84);
      const extent=length*(3.7+.09*Math.sin(time*22));
      this.transform.makeScale(r,r,extent).setPosition(x,y,z+extent*.5);
      this.diamonds.setMatrixAt(j,this.transform);
    });
    this.diamonds.instanceMatrix.needsUpdate=true;
    this.sheets.material.opacity=(boost?.78:turn?.69:.16+.39*power)*power;
    this.sheets.visible=this.sheets.material.opacity>.04;
    this.burst=Math.max(0,this.burst-dt*2.8);
    this.vapor.visible=this.burst>0;
    this.vapor.position.z=1+(1-this.burst)*3;
    this.vapor.scale.setScalar(1.35-this.burst*.6);
    this.vapor.material.opacity=.23*Math.sin(Math.PI*this.burst);
  }
}
