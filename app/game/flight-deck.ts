import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { WHEEL_POSE } from "./pilot-controls.ts";
import { SHIPS, type ShipSpec } from "./game-data.ts";

let template:Promise<THREE.Group>|undefined;
export function loadDeck(){
  return template??=new GLTFLoader().loadAsync(new URL("models/cockpit.glb",document.baseURI).href)
    .then(asset=>asset.scene).catch(error=>{template=undefined;throw error;});
}

// Match the hull enamels from the Blender fleet, with a distinct secondary lamp.
const finishes:Record<string,[number,number]>={
  "astra-v9":[0x009399,0xff613b],"kestrel-rx":[0xdf165e,0xff981f],
  "titan-forge":[0xeb8012,0xffce49],"pulse-wraith":[0x7934e8,0x05ffea],
  "vanta-grip":[0x068b50,0xd4ff31]
};

function finish(base:THREE.MeshStandardMaterial,ship:ShipSpec){
  const m=base.clone();
  const [enamel,secondary]=finishes[ship.id];
  if(m.name==="Enamel")m.color.setHex(enamel);
  if(m.name==="Optic"||m.name==="Switch"){
    m.color.set(m.name==="Optic"?ship.accent:secondary);
    m.emissive.copy(m.color);
    m.emissiveIntensity=1.15;
  }
  m.envMapIntensity=1.45;
  if(m.metalness>.3){
    // Reflections of the bright canopy and the two narrow dashboard light strips.
    // View-space normals are supplied per eye. No extra lights or render targets.
    m.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",`
        vec3 ray=reflect(-normalize(vViewPosition),normal);
        float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
        float line=abs(ray.y+.17*abs(ray.x)-.58);
        float glint=(1.-smoothstep(.018,.095,line))+.36*(1.-smoothstep(.015,.06,abs(ray.y+.32)));
        outgoingLight+=(vec3(.52,.72,1.)+diffuseColor.rgb)*(.08*rim+.87*glint*metalnessFactor*metalnessFactor)*(1.-roughnessFactor);
        #include <opaque_fragment>`);
    };
  }
  return m;
}

export function buildDeck(asset:THREE.Group,ship:ShipSpec){
  const variant=SHIPS.findIndex(s=>s.id===ship.id);
  const cell=new THREE.Group(),wheel=new THREE.Group();
  cell.name=ship.id+"-cell";wheel.name="BlenderYoke";
  const materials=new Map<string,THREE.MeshStandardMaterial>();
  for(const key of ["Cell","Cowl"+variant,"Yoke"]){
    const section=asset.getObjectByName(key);
    if(!section)throw new Error("Missing cockpit section "+key);
    const part=section.clone(true);
    part.traverse(obj=>{
      if(!(obj instanceof THREE.Mesh))return;
      const name=obj.material.name;
      if(!materials.has(name))materials.set(name,finish(obj.material,ship));
      obj.material=materials.get(name);
      obj.geometry=obj.geometry.clone();
    });
    (key==="Yoke"?wheel:cell).add(part);
  }
  return {cell,wheel};
}

/** Left MFD uses the same refresh cadence as the main instrument panel. */
export function drawDriveDisplay(ctx:CanvasRenderingContext2D,ship:ShipSpec,angle:number,throttle:number,brake:number){
  ctx.fillStyle="#060e1c";ctx.fillRect(0,0,384,272);
  ctx.textAlign="left";ctx.fillStyle=ship.accent;ctx.font="bold 20px Geist, sans-serif";
  ctx.fillText(ship.name.toUpperCase(),19,31);
  ctx.fillStyle="#87a7bc";ctx.fillText("SYS  /  01",272,31);
  ctx.fillStyle="#253955";ctx.fillRect(18,45,348,2);
  const turn=-angle/WHEEL_POSE.maxAngle;
  ctx.textAlign="center";
  for(let j=-14;j<=14;j++){
    const a=-Math.PI/2+j*.074;
    ctx.strokeStyle=Math.abs(j-14*turn)<1.1?"#ffffff":j*turn>=0&&Math.abs(j)<=14*Math.abs(turn)?ship.accent:"#334760";
    ctx.lineWidth=8;ctx.beginPath();ctx.arc(192,215,144,a,a+.045);ctx.stroke();
  }
  ctx.fillStyle="#f1fcff";ctx.font="bold 42px Geist, sans-serif";
  ctx.fillText(Math.round(-angle*180/Math.PI)+"°",192,139);
  for(let i=0;i<2;i++){
    const input=i?brake:throttle,y=179+i*45;
    ctx.font="bold 17px Geist, sans-serif";ctx.fillStyle="#b6d4ec";
    ctx.fillText(i?"FREIO":"ACEL",52,y+14);
    for(let j=0;j<19;j++){
      ctx.fillStyle=j<Math.round(input*19)?i?"#ff7948":ship.accent:"#263752";
      ctx.fillRect(99+j*13.5,y,10,15);
    }
  }
}
