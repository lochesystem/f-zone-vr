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
