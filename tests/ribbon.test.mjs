import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {TRACK_LAYOUTS,isGap} from '../app/game/track-data.ts';
import {frame,sections,pavement,point,barriers,laneOrientation} from '../app/game/ribbon.ts';
import {magneticTunnel} from '../app/game/magnetic-tunnel.ts';
import {createCircuitStructure} from '../app/game/circuit-art.ts';
import {createDuskSection,clearsRoad} from '../app/game/helix-dusk.ts';

for(const layout of Object.values(TRACK_LAYOUTS)){
  const curve=new THREE.CatmullRomCurve3(layout.points.map(p=>new THREE.Vector3(...p).multiplyScalar(layout.scale)),true,'centripetal');
  const sample=p=>frame(curve,p,layout);
  const rows=sections(curve,layout,sample);
  const structure=layout.id==='helix-verge'?createDuskSection(curve,layout,sample,rows):createCircuitStructure(curve,layout,sample,clearsRoad,rows);

  test(layout.name+' • closed seam, exact jumps and consistent normals',()=>{
    const deck=pavement(rows,curve.getLength(),layout);
    const vertex=i=>new THREE.Vector3().fromBufferAttribute(deck.attributes.position,i);
    for(let k=0;k<9;k++)assert.deepEqual(vertex(k),vertex((rows.length-1)*9+k));
    for(const p of layout.gaps.flat())assert.ok(rows.some(r=>Math.abs(r.p-p)<1e-9));
    const triangles=deck.index.array;
    const side=structure.children[0].geometry.attributes.position;
    let offset=0,edge=0;
    for(let i=0;i<rows.length-1;i++){
      const row=rows[i],next=rows[i+1];
      assert.equal(row.gap,isGap((row.p+next.p)/2,layout));
      if(row.gap)continue;
      for(const k of [0,8]){
        const v=new THREE.Vector3().fromBufferAttribute(side,edge+(k===8?8:0));
        assert.deepEqual(v,vertex(i*9+k),'fascia must meet the asphalt');
      }
      edge+=20+(rows[i-1]?.gap?8:0)+(next.gap?8:0);
      for(let t=0;t<16;t++){
        const a=vertex(triangles[offset++]),b=vertex(triangles[offset++]),c=vertex(triangles[offset++]);
        assert.ok(b.sub(a).cross(c.sub(a)).dot(row.up)>0,'no folded faces');
      }
    }
    assert.equal(offset,triangles.length);
    assert.equal(edge,side.count);
    const walls=barriers(rows,layout);
    assert.equal(walls.children[0].geometry.index.count,24*rows.slice(0,-1).filter(r=>!r.gap&&!r.open).length);
  });

  test(layout.name+' • structural piers stay clear of the entire running surface',()=>{
    const piers=structure.children.find(o=>o.isInstancedMesh);
    const box=new THREE.Box3(),m=new THREE.Matrix4(),triangle=new THREE.Triangle();
    for(let i=0;i<piers.count;i++){
      piers.getMatrixAt(i,m);
      assert.ok(sample(piers.userData.progress[i]).up.y>.88);
      box.setFromCenterAndSize(new THREE.Vector3(),new THREE.Vector3(1,1,1)).applyMatrix4(m);
      box.expandByScalar(.25);
      for(let j=0;j<rows.length-1;j++){
        const f=rows[j],g=rows[j+1];
        if(box.distanceToPoint(f.center)>36)continue;
        const a=point(f,-24,0),b=point(f,24,0),c=point(g,-24,0),d=point(g,24,0);
        assert.ok(!box.intersectsTriangle(triangle.set(a,b,c))&&!box.intersectsTriangle(triangle.set(b,c,d)), 'pier '+i+' at '+f.p);
      }
    }
  });

  test(layout.name+' • vaults leave the camera and all driving lanes clear',()=>{
    for(const range of layout.magnetic){
      const gallery=magneticTunnel(curve,layout,range);
      assert.equal(gallery.children.length,2);
      const ray=new THREE.Raycaster();
      for(let i=0;i<=24;i++){
        const f=sample(range[0]+(range[1]-range[0])*i/24);
        for(const x of [-23,-16,0,16,23]){
          ray.set(point(f,x,0),f.up);ray.far=7;
          assert.equal(ray.intersectObject(gallery).length,0);
        }
      }
    }
  });
}

test('chase boom stays above the shoulders through both Helix wall rides',()=>{
  const layout=TRACK_LAYOUTS['helix-verge'];
  const curve=new THREE.CatmullRomCurve3(layout.points.map(p=>new THREE.Vector3(...p).multiplyScalar(layout.scale)),true,'centripetal');
  const length=curve.getLength();
  for(const [a,b] of layout.magnetic)for(let p=a;p<=b+.005;p+=1/length){
    for(const lateral of [-23,0,23]){
      const attitude=laneOrientation(curve,layout,p,lateral);
      const camera=new THREE.Vector3(0,4.65,7.95).applyQuaternion(attitude).add(point(frame(curve,p,layout),lateral,.35));
      let rear=p-8/length;
      // Solve for the cross-section below the camera, not below the racer.
      for(let i=0;i<6;i++){
        const f=frame(curve,rear,layout);
        rear+=camera.clone().sub(f.center).dot(f.forward)/length;
      }
      const f=frame(curve,rear,layout);
      assert.ok(camera.sub(f.center).dot(f.up)>2.4,'camera below the bank at '+p);
    }
  }
});
