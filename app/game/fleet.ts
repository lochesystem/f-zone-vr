import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const templates = new Map<string, Promise<THREE.Group>>();
const turbines = new WeakMap<THREE.Object3D, [THREE.Object3D, THREE.Object3D]>();

function loadHull(id: string) {
  let pending = templates.get(id);
  if (!pending) {
    const url = new URL(`models/${id}.glb`, document.baseURI);
    pending = new GLTFLoader().loadAsync(url.href).then(asset => asset.scene).catch(error => {
      templates.delete(id);
      throw error;
    });
    templates.set(id, pending);
  }
  return pending;
}

// Each hangar, player or rival is independently disposable. Never parent the
// camera or instruments to the asynchronously loaded shell.
export function prepareHull(template: THREE.Group, interior: boolean) {
  const hull = template.clone(true);
  const left = hull.getObjectByName("RotorL");
  const right = hull.getObjectByName("RotorR");
  if (!left || !right) throw new Error("Missing fleet rotors");
  hull.traverse(part => {
    if (!(part instanceof THREE.Mesh)) return;
    part.geometry = part.geometry.clone();
    const material: THREE.MeshStandardMaterial = part.material.clone();
    part.material = material;
    // The canopy is an opaque studio material. XR already has its own cockpit.
    if (interior && material.name.startsWith("07 •")) part.visible = false;
    // Recess the cockpit only in the player hull. The outside shell, rivals
    // and hangar keep the original monocoque. Cut edges stay inside the walls.
    if (interior && part.name.startsWith("Monocoque")) {
      material.onBeforeCompile=shader=>{
        shader.vertexShader="varying vec3 cellPoint;\n"+shader.vertexShader.replace(
          "#include <begin_vertex>", "#include <begin_vertex>\ncellPoint=position*.72+vec3(0.,.02,.62);");
        shader.fragmentShader="varying vec3 cellPoint;\n"+shader.fragmentShader.replace(
          "#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
          if(abs(cellPoint.x)<.751 && cellPoint.z> -1.36 && cellPoint.z<.82)discard;`);
      };
    }
  });
  return { hull, left, right };
}

export function spinTurbines(trail: THREE.Object3D, time: number) {
  const pair = turbines.get(trail);
  if (!pair) return;
  // Equivalent to the two-second Turbinas clip, without a mixer per rival.
  pair[0].rotation.z = -Math.PI * time;
  pair[1].rotation.z = Math.PI * time;
}

export async function attachHull(root: THREE.Group, id: string, interior: boolean,
  trail: THREE.Group, source = loadHull(id)) {
  // Capture only the placeholder. Shields, guns and wakes mount after this call.
  const placeholder = root.children.filter(child => child !== trail);
  let disposed = false;
  const cancel = () => { disposed = true; };
  // React's hangar and engine teardown dispose geometry even without removing root.
  const sentinel = placeholder.find(child => child instanceof THREE.Mesh)?.geometry;
  root.addEventListener("removed", cancel);
  sentinel?.addEventListener("dispose", cancel);
  try {
    const template = await source;
    if (disposed) return;
    const { hull, left, right } = prepareHull(template, interior);
    hull.name = id + "-hull";
    root.add(hull);
    turbines.set(trail, [left, right]);
    root.userData.modelLoaded = true;
    for (const child of placeholder) {
      root.remove(child);
      child.traverse(part => {
        if (!(part instanceof THREE.Mesh)) return;
        part.geometry.dispose();
        const materials = Array.isArray(part.material) ? part.material : [part.material];
        for (const material of materials) material.dispose();
      });
    }
  } catch (error) {
    if (!disposed) console.warn("Keeping procedural hull for " + id, error);
  } finally {
    root.removeEventListener("removed", cancel);
    sentinel?.removeEventListener("dispose", cancel);
  }
}

// Distant rivals share a single vertex-coloured mesh per hull design.
// Keep the same roots for targeting, collisions and respawn at both distances.
const distantHulls=new Map<string,THREE.BufferGeometry>();
const detailPairs=new WeakMap<THREE.Group,{near:THREE.Object3D;far:THREE.Mesh}>();
function distantHull(id:string){
  const existing=distantHulls.get(id);
  if(existing)return existing;
  const variant=["astra-v9","kestrel-rx","titan-forge","pulse-wraith","vanta-grip"].indexOf(id);
  const paint=[0x1298a4,0xaa3577,0xf18722,0x8854bc,0x4eb77d][variant]??0x12babc;
  const positions:number[]=[],colors:number[]=[];
  const point=(x:number,y:number,z:number,color:number)=>{
    positions.push(x,y,z);
    const c=new THREE.Color(color);
    colors.push(c.r,c.g,c.b);
  };
  const width=variant===2?2.58:variant===1?1.92:2.32;
  for(const side of [-1,1]){
    const w=side*width;
    point(0,.52,-3,paint);point(w,.25,1.6,paint);point(0,.88,2.3,0xedffff);
    point(0,.52,-3,paint);point(w,.25,1.6,paint);point(0,-.24,2.3,0x344756);
    point(0,.88,2.3,0xeaf1ff);point(w,.25,1.6,paint);point(0,-.24,2.3,0x283d50);
    point(0,1.14,.25,0x152340);point(0,.52,-2.2,0x386486);point(.73*side,.48,.65,0x192538);
    for(let i=0;i<8;i++){
      point(side,.32,3.45,paint);
      for(const a of [i*Math.PI/4,(i+1)*Math.PI/4])
        point(side+.4*Math.sin(a),.32+.4*Math.cos(a),2.04,0x8bffff);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  distantHulls.set(id,geo);
  return geo;
}
export function updateRivalDetail(root:THREE.Group,rangeSquared:number){
  let pair=detailPairs.get(root);
  if(!pair){
    const near=root.getObjectByName(root.userData.shipId+"-hull");
    if(!near)return;
    const far=new THREE.Mesh(distantHull(root.userData.shipId),
      new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false}));
    root.add(far);
    pair={near,far};detailPairs.set(root,pair);
  }
  pair.near.visible=rangeSquared<=48**2;
  pair.far.visible=!pair.near.visible;
}
