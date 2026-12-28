import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { SHIPS } from "../app/game/game-data.ts";
import { attachHull, spinTurbines } from "../app/game/fleet.ts";

function fixture() {
  const root = new THREE.Group(), trail = new THREE.Group(), placeholder = new THREE.Mesh();
  root.position.set(1,.02,.62);
  root.rotation.set(.1,.4,-.06);
  root.scale.setScalar(.72);
  root.add(placeholder,trail);
  root.updateMatrix();
  return { root, trail, placeholder };
}

for (const ship of SHIPS) test(ship.name+" keeps the rig, trail and weapons while swapping shells", async () => {
  const data = await readFile(new URL("../public/models/"+ship.id+".glb",import.meta.url));
  const { scene, animations } = await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer,"");
  assert.equal(animations[0].duration,2);
  const { root, trail, placeholder } = fixture(), matrix = root.matrix.clone();
  const other = fixture(), guns = new THREE.Group();
  const ready = attachHull(root,ship.id,true,trail,Promise.resolve(scene));
  root.add(guns);
  await ready;
  await attachHull(other.root,ship.id,false,other.trail,Promise.resolve(scene));
  assert.equal(placeholder.parent,null);
  assert.equal(guns.parent,root);
  assert.equal(trail.parent,root);
  const hull = root.getObjectByName(ship.id+"-hull");
  assert.ok(hull);
  const canopy = hull.getObjectByProperty("visible",false);
  assert.match(canopy.material.name,/^07 •/);
  const outside = other.root.getObjectByName(canopy.name);
  assert.ok(outside.visible);
  assert.notEqual(canopy.geometry,outside.geometry);
  assert.notEqual(canopy.material,outside.material);
  const left = hull.getObjectByName("RotorL"), right = hull.getObjectByName("RotorR");
  const axis = left.position.clone();
  spinTurbines(trail,.5);
  assert.equal(left.rotation.z,-Math.PI/2);
  assert.equal(right.rotation.z,Math.PI/2);
  assert.ok(left.position.equals(axis));
  assert.equal(Math.abs(other.root.getObjectByName("RotorR").rotation.z),0);
  root.updateMatrix();
  assert.ok(matrix.equals(root.matrix));
});

test("late GLB cannot repopulate a discarded preview", async () => {
  for(const remove of [true,false]){
    const { root, placeholder, trail } = fixture();
    const parent = new THREE.Group();
    parent.add(root);
    let cloned = false;
    const pending = attachHull(root,"test",false,trail,Promise.resolve({clone(){cloned=true;}}));
    if (remove) parent.remove(root);
    else placeholder.geometry.dispose();
    await pending;
    assert.equal(cloned,false);
    assert.equal(root.children.length,2);
  }
});

test("rival switches to one distant mesh without changing target, shield or pose", async()=>{
  const {updateRivalDetail}=await import('../app/game/fleet.ts');
  for(const {id} of SHIPS){
    const root=new THREE.Group(),hull=new THREE.Group(),shield=new THREE.Group();
    root.userData.shipId=id;
    hull.name=id+'-hull';
    root.add(hull,shield);
    root.position.set(1,2,3);
    for(const range of [80,20,120,12]){
      updateRivalDetail(root,range**2);
      assert.equal(root.children.length,3);
      assert.equal(hull.visible,range<48);
      assert.equal(root.children[2].visible,!hull.visible);
      assert.ok(shield.visible);
      assert.deepEqual(root.position.toArray(),[1,2,3]);
    }
  }
});
