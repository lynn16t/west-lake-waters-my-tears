// node scripts/check-plant-clearance.mjs [--fallback]
// Inspect all static placements before the camera filters the visible batches.
// The scene's collision meshes are synchronous. No avatars or streamed lawn here.
import assert from 'node:assert/strict';
import { resolveObjectURL } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const fallback = process.argv.includes('--fallback');
const local = path => new URL('../public/' + path, import.meta.url);
const decoded = new Set();
globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect(){}, strokeRect(){}, fillText(){} }) }) };
T.TextureLoader.prototype.load = (_, done) => {
  const texture = new T.Texture();
  done?.(texture);
  return texture;
};

if (!fallback) {
  // Let Three.js parse the local GLBs and run the same Draco worker code and WASM
  // as the renderer. Geometry and UVs affect the envelopes. Texture pixels do not.
  globalThis.document.createElementNS = () => ({});
  globalThis.self = globalThis;
  globalThis.Worker = class {
    constructor(url) {
      const worker = { console, TextDecoder, setTimeout, clearTimeout,
        postMessage: data => this.onmessage({ data: structuredClone(data) }) };
      worker.self = worker;
      this.ready = resolveObjectURL(url).text().then(source => {
        runInNewContext(source, worker, { filename: 'three-draco-worker.js' });
        return worker;
      });
    }
    async postMessage(data) {
      const message=structuredClone(data);
      (await this.ready).onmessage({ data:message });
    }
  };
  T.FileLoader.prototype.load = function(url, done, progress, fail) {
    assert.match(url, /^\/draco\/(?:draco_wasm_wrapper\.js|draco_decoder\.wasm)$/);
    readFile(local(url.slice(1))).then(bytes => done(this.responseType === 'arraybuffer'
      ? bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) : bytes.toString()), fail);
  };
  GLTFLoader.prototype.loadAsync = async function(url) {
    assert.match(url, /^\/assets\/models\/trees\/\w+\.glb$/);
    const bytes = await readFile(local(url.slice(1)));
    const model = await this.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
    for (const part of ['trunk', 'foliage']) assert.ok(model.scene.getObjectByName(part)?.geometry.index.count, url);
    decoded.add(url.split('/').at(-1).slice(0,-4));
    return model;
  };
}

// Load the asset-aware modules after the Node loader adapters are installed.
const { prepareWoodland, ezWoodlandSpecies, variantCount, isEzWoodland, ezBounds, ezCanopyBounds } =
  await import('../src/ez-woodland.js');
const { inkBounds, inkCanopyBounds, updateTreeLOD } = await import('../src/ink-flora.js');
const glbKinds = [...ezWoodlandSpecies, 'shrubShore', 'shrubAzalea', 'reed'];
if (!fallback) {
  await prepareWoodland(inkBounds, inkCanopyBounds);
  for (const kind of glbKinds) for (let i=1; i<=variantCount(kind); i++) {
    assert.ok(decoded.has(kind+'_v'+i), 'Missing or invalid Blender asset '+kind+'_v'+i);
  }
  // Keep architecture on the same synchronous collision proxies as scene.js.
  delete globalThis.Worker;
  delete globalThis.document.createElementNS;
}

const { vegetation } = await import('../src/vegetation.js');
const { meters, innerForestBounds } = await import('../src/world.js');
const { modernBankDistance, modernCoast, closedRing } = await import('../src/lake-layout.js');
const { terrainSurface } = await import('../src/terrain.js');
const { scenery } = await import('../src/scenery.js');
const { chapters } = await import('../src/history.js');
const { buildingCollision, keepSceneryPlants, walkwayClearance, trunkBounds } = await import('../src/building-collision.js');

const bytes = await readFile(local('assets/west-lake-glo30.bin'));
const { heightAt } = terrainSurface(new T.Group(), bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset+bytes.byteLength), true);
const world = scenery(chapters.at(-1), heightAt);
const structures = buildingCollision(world.root);
const clearRoad = walkwayClearance(structures), band = new T.Box3();
const clear = (bounds, trunk=bounds, crown, matrix) => clearRoad(bounds,trunk,crown,matrix) &&
  (crown ? crown.every(part => !structures.intersectsPlant(band.copy(part).applyMatrix4(matrix).expandByScalar(meters(.055))))
    : !structures.intersectsPlant(bounds));
keepSceneryPlants(world.root, clear, structures.addBody);
const wild = vegetation(heightAt, {
  shore: closedRing(modernCoast), waterAt: (x,z) => modernBankDistance(x,z)<0, bankDistance: modernBankDistance,
});
wild.setClearance(clear, structures.addBody, world.root);

const matrix = new T.Matrix4(), instance = new T.Matrix4(), point = new T.Vector3();
const envelope = new T.Box3(), probe = new T.Box3();
const roadHit = (box,pad) => structures.intersectsWalkway(probe.copy(box).expandByScalar(meters(pad)));
const buildingHit = box => structures.intersectsPlant(probe.copy(box).expandByScalar(meters(.055)));
const categories = () => ({trees:0, understory:0, stones:0});
const report = {models:decoded.size, windVertices:0, checked:0, problems:0, examples:[]};

// Match the extrema of the two wind terms in injectEzWind. Check each normalized
// GLB mesh once, including garden forms scaled to legacy species envelopes.
const verified = new Set();
function checkWind(mesh,local,crown) {
  if (verified.has(mesh.geometry)) return;
  verified.add(mesh.geometry);
  const {position,plantFlex}=mesh.geometry.attributes;
  for (let i=0; i<position.count; i++) {
    const x=position.getX(i), y=position.getY(i), z=position.getZ(i);
    const bend=Math.abs(plantFlex.getX(i)), flutter=Math.abs(plantFlex.getY(i));
    const dx=1.30*bend+flutter, dz=.42*(bend+flutter);
    probe.min.set(x-dx,y,z-dz);
    probe.max.set(x+dx,y,z+dz);
    assert.ok(local.containsBox(probe), 'GLB extends beyond the placement bounds');
    if (crown) assert.ok(crown.some(box=>box.containsBox(probe)), 'Missing GLB crown band');
    report.windVertices++;
  }
}

function inspect(root) {
  const stats = {placements:0, byKind:{}, inner:categories(), gushan:categories(), shore20m:categories(),
    outside:categories(), conflicts:{trunkRoad:0, lowCrownRoad:0, groundRoad:0, building:0}};
  const {west,east,north,south} = innerForestBounds;
  root.updateMatrixWorld(true);
  root.traverse(plant => {
    const {plantKind:kind, plantGround:ground, variant} = plant.userData;
    assert.ok(!plant.userData.farPlant, 'Unexpected billboard '+plant.userData.farPlant);
    if (!kind) return;
    const count = plant.isInstancedMesh ? plant.count : 1;
    if (!count) return;
    if (root === world.root && !ground) updateTreeLOD(plant,0);
    const {specimen} = plant.userData;
    if (!fallback && (glbKinds.includes(kind)||['pine','broad','willow','shrub'].includes(kind))) {
      assert.ok(decoded.has(specimen), 'Missing specimen for '+kind);
      if (isEzWoodland(kind) && variant) assert.equal(specimen, kind+'_v'+variant);
    }
    const category = kind==='stone' ? 'stones' : ground ? 'understory' : 'trees';
    const treeVariant = isEzWoodland(kind) && specimen ? Number(specimen.split('_v')[1]) : undefined;
    const local = kind==='stone' ? plant.geometry.boundingBox : treeVariant ? ezBounds(kind,treeVariant) : inkBounds(kind);
    const crown = ground ? null : treeVariant ? ezCanopyBounds(kind,treeVariant) : inkCanopyBounds(kind);
    if (specimen) {
      checkWind(plant,local,crown);
      checkWind(plant.children[0],local,crown);
    }
    stats.placements += count;
    stats.byKind[kind] = (stats.byKind[kind]??0)+count;
    report.checked += count;
    for (let i=0; i<count; i++) {
      if (plant.isInstancedMesh) {
        plant.getMatrixAt(i,instance);
        matrix.multiplyMatrices(plant.matrixWorld, instance);
      } else matrix.copy(plant.matrixWorld);
      point.setFromMatrixPosition(matrix);
      const {x,y,z}=point, m=matrix.elements, height=Math.hypot(m[4],m[5],m[6]);
      assert.ok(Number.isFinite(x+y+z+height) && height>0, 'Invalid transform for '+kind+' #'+i);
      if (x>=west && x<east && z>=north && z<south) {
        stats.inner[category]++;
        if (((x+11.5)/8.75)**2+((z+22.7)/5.65)**2<1) stats.gushan[category]++;
        if (modernBankDistance(x,z)<meters(20)) stats.shore20m[category]++;
      } else stats.outside[category]++;

      // Replay the clearance limits independently against the final Float32 instances.
      const hits=[];
      if (ground) {
        envelope.copy(local).applyMatrix4(matrix);
        if (root===wild.root) envelope.expandByPoint(point);
        if (roadHit(envelope,.60+.055)) hits.push('groundRoad');
        if (buildingHit(envelope)) hits.push('building');
      } else {
        if (roadHit(trunkBounds(x,y,z,height),1.70)) hits.push('trunkRoad');
        let low=false, wall=false;
        for (const part of crown) {
          band.copy(part).applyMatrix4(matrix);
          if (band.min.y<y+meters(4.2) && roadHit(band,.12)) low=true;
          if (buildingHit(band)) wall=true;
        }
        if (low) hits.push('lowCrownRoad');
        if (wall) hits.push('building');
      }
      if (!hits.length) continue;
      for (const key of hits) stats.conflicts[key]++;
      report.problems++;
      if (report.examples.length<12) report.examples.push({kind,specimen,x,y,z,hits});
    }
  });
  return stats;
}

report.wild = inspect(wild.root);
report.garden = inspect(world.root);
console.log(JSON.stringify(report,null,2));
assert.ok(report.wild.inner.trees && report.wild.outside.trees && report.wild.inner.understory && report.garden.inner.trees);
if (report.problems) process.exitCode=1;
