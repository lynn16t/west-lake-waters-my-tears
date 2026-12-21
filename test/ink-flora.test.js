import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Color, DoubleSide, Group, InstancedMesh, Matrix4, ShaderLib, Vector3 } from 'three';
import { createInkTree, finishPlantBatch, inkBounds, inkCanopyBounds, inkGeometry, inkLeafMaterials,
  inkMaterial, inkTreeLevels, updateTreeLOD } from '../src/ink-flora.js';
import { isFern, isHerbOrReed, isUnderstoryShrub, nativeUnderstorySpecies, understoryMaterial } from '../src/native-understory.js';
import { keepSceneryPlants, walkwayClearance } from '../src/building-collision.js';
import { meters } from '../src/world.js';

const species=['broad','pine','willow','plum','shrub'];

test('三类草地植被保留有厚度的闭合网格与不透明材质', () => {
  assert.equal(inkMaterial.transparent,false);
  assert.equal(inkMaterial.alphaTest,0);
  assert.equal(inkMaterial.map,null);
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  for (const kind of ['grass','reed','shortGrass']) {
    const geometry = inkGeometry(kind);
    for (const detail of [0,1,2]) assert.equal(inkGeometry(kind,detail),geometry);
    const indices = geometry.index.array;
    const positions = geometry.getAttribute('position');
    const edges = new Map();
    let sixTimesVolume = 0;
    for (let i=0;i<indices.length;i+=3) {
      a.fromBufferAttribute(positions,indices[i]);
      b.fromBufferAttribute(positions,indices[i+1]);
      c.fromBufferAttribute(positions,indices[i+2]);
      sixTimesVolume += a.dot(b.cross(c));
      for (let j=0;j<3;j++) {
        const a = indices[i+j], b = indices[i+(j+1)%3];
        const edge = a<b ? `${a}/${b}` : `${b}/${a}`;
        edges.set(edge,(edges.get(edge)??0)+1);
      }
    }
    assert.ok(sixTimesVolume>0,kind);
    assert.ok([...edges.values()].every(count=>count===2),kind);
  }
});

test('五种木本植被以有体积的树皮网格和镂空叶簇分层渲染', () => {
  const a=new Vector3(),b=new Vector3(),c=new Vector3();
  for (const kind of species) {
    const tree=createInkTree(kind), crown=tree.children[0];
    const {material,depth}=inkLeafMaterials(kind);
    assert.equal(crown.material,material);
    assert.equal(crown.customDepthMaterial,depth);
    assert.equal(material.transparent,false);
    assert.equal(material.side,DoubleSide);
    assert.equal(depth.side,DoubleSide);
    assert.match(material.map.name,new RegExp(`tree-${kind}\\.webp$`));
    assert.equal(depth.map,material.map);
    assert.ok(material.alphaTest>=.42 && material.alphaTest<=.48);
    assert.equal(depth.alphaTest,material.alphaTest);
    assert.equal(crown.castShadow,true);
    for (const name of ['map','normalMap','roughnessMap']) assert.ok(tree.material[name]?.isTexture);
    const compile=(shader,material)=>{
      const compiled={...shader,uniforms:{}};
      material.onBeforeCompile(compiled);
      return compiled;
    };
    const color=compile(ShaderLib.lambert,material), shadow=compile(ShaderLib.depth,depth);
    assert.equal(color.uniforms.uPlantTime,shadow.uniforms.uPlantTime);
    for (const shader of [color,shadow]) {
      assert.match(shader.vertexShader,/flutter\*plantFlex\.y/);
      assert.doesNotMatch(shader.vertexShader,/uTreeViewer|plantDetail|vTreeDetail/);
      assert.match(shader.fragmentShader,/<map_fragment>[\s\S]+clamp\(mipLevel\*\.28,0\.,\.85\)[\s\S]+<alphatest_fragment>/);
      assert.doesNotMatch(shader.fragmentShader,/vTreeDetail/);
    }
    const levels=inkTreeLevels(kind);
    const {bark,foliage}=levels.at(-1);
    assert.ok(levels.every(model=>model===levels.at(-1)),kind);
    assert.ok(bark.index.count/3>=3000 && foliage.index.count/3>=100,kind);
    const {position,normal,uv,plantFlex}=bark.attributes;
    assert.ok(position.count>0 && normal.count===position.count && uv.count===position.count,kind);
    let sixTimesVolume=0;
    for (let i=0;i<bark.index.count;i+=3) {
      a.fromBufferAttribute(position,bark.index.getX(i));
      b.fromBufferAttribute(position,bark.index.getX(i+1));
      c.fromBufferAttribute(position,bark.index.getX(i+2));
      sixTimesVolume+=a.dot(b.cross(c));
    }
    assert.ok(sixTimesVolume>0 && bark.boundingBox.min.y<0 && bark.boundingBox.max.y>.5,kind);
    assert.equal(plantFlex.count,position.count);
    assert.ok(foliage.attributes.uv.array.every(value=>value>0 && value<1));
    assert.ok(foliage.attributes.plantFlex.array.some((value,i)=>i%2 && value>0));
  }
});

test('树冠与树干在贴近、跨湖眺望和返回时共用完整几何与材质', () => {
  for (const kind of species) {
    const {bark,foliage}=inkTreeLevels(kind).at(-1);
    const bounds=inkBounds(kind);
    assert.ok(inkCanopyBounds(kind).every(band=>bounds.containsBox(band)));
    assert.ok(bounds.containsBox(bark.boundingBox) && bounds.containsBox(foliage.boundingBox),kind);
    const tree=createInkTree(kind,2), crown=tree.children[0];
    const wood=tree.material, leaves=crown.material;
    for (const distance of [2,60,115,450,3200,6800,30,5]) {
      updateTreeLOD(tree,meters(distance));
      assert.equal(tree.geometry,bark);
      assert.equal(crown.geometry,foliage);
      assert.equal(tree.material,wood);
      assert.equal(crown.material,leaves);
      assert.equal(tree.userData.treeDetail,2);
    }
  }
});

test('地被始终保留根部和叶尖，风动最远处落在净空包络内', () => {
  for (const m of [inkMaterial,understoryMaterial]) {
    const shader={...ShaderLib.lambert,uniforms:{}};
    m.onBeforeCompile(shader);
    assert.ok(shader.uniforms.uPlantTime && shader.uniforms.uPlantFrost && shader.uniforms.uPlantWarmth);
    assert.match(shader.vertexShader,/plantFlex/);
    assert.doesNotMatch(shader.vertexShader,/transformed\.y\s*[-*]=/);
  }
  for (const kind of nativeUnderstorySpecies) {
    assert.equal([isFern,isUnderstoryShrub,isHerbOrReed].filter(fn=>fn(kind)).length,1,kind);
    const g=inkGeometry(kind), {position,plantFlex,normal}=g.attributes, bounds=inkBounds(kind);
    assert.equal(inkGeometry(kind,0),inkGeometry(kind,2));
    assert.ok(g.boundingBox.min.y<0 && g.boundingBox.max.y>.5,kind);
    const p=new Vector3();
    for (let i=0;i<position.count;i++) {
      assert.ok(Math.abs(p.fromBufferAttribute(normal,i).length()-1)<1e-5,kind);
      const reach=1.32*Math.abs(plantFlex.getX(i))+Math.abs(plantFlex.getY(i));
      for (const sign of [-1,1]) {
        p.fromBufferAttribute(position,i);
        p.x+=sign*reach;
        p.z+=sign*reach;
        assert.ok(bounds.containsPoint(p),kind);
      }
    }
  }
});

test('矮竹保留六根竹秆，玉簪宽展，溪荪叶片直立', () => {
  const {attributes:{position},index}=inkGeometry('shrubBamboo');
  const roots=Array.from({length:position.count},(_,i)=>i);
  const root=i=>roots[i]===i ? i : root(roots[i]);
  for (let i=0;i<index.count;i+=3) {
    const a=root(index.getX(i));
    roots[root(index.getX(i+1))]=a;
    roots[root(index.getX(i+2))]=a;
  }
  const atGround=new Set();
  for (let i=0;i<position.count;i++) if (position.getY(i)<0) atGround.add(root(i));
  assert.equal(atGround.size,6);
  const size=kind=>inkGeometry(kind).boundingBox.getSize(new Vector3());
  const hosta=size('herbHosta'), iris=size('herbIris');
  assert.ok(hosta.x/hosta.y>1.8 && hosta.z/hosta.y>1.8);
  assert.ok(iris.y>iris.x && iris.y>iris.z);
});

test('矮竹、玉簪与溪荪按叶缘留出道路净空', () => {
  const path=new Box3(new Vector3(-5,-1,-1),new Vector3(0,1,1));
  const clear=walkwayClearance({intersectsWalkway:box=>box.intersectsBox(path)});
  for (const kind of ['shrubBamboo','herbHosta','herbIris']) {
    const box=inkBounds(kind).clone().applyMatrix4(new Matrix4().makeScale(meters(1.5),meters(1.5),meters(1.5)));
    box.translate(new Vector3(meters(.55)-box.min.x,0,0));
    assert.equal(clear(box),false,kind);
    box.translate(new Vector3(meters(.10),0,0));
    assert.equal(clear(box),true,kind);
  }
});

test('重新筛除芦苇和灌木时同步保留的叶层实例、颜色与包围球', () => {
  for (const kind of ['reed','shrubShore','shrubAzalea']) {
    const g=inkGeometry(kind);
    const batch=new InstancedMesh(g,understoryMaterial,3);
    const leaves=new InstancedMesh(g,understoryMaterial,3);
    batch.add(leaves);
    leaves.instanceMatrix=batch.instanceMatrix;
    batch.setColorAt(0,new Color(0x559944));
    for (const count of [2,0,1]) {
      finishPlantBatch(batch,count,meters(1));
      assert.equal(leaves.count,count);
      assert.equal(leaves.instanceColor,batch.instanceColor);
      assert.equal(leaves.boundingSphere,batch.boundingSphere);
    }
  }
});

test('建筑、步道及人物净空按含风动的冠层筛选，两层共同压缩实例', () => {
  const root=new Group(), batch=createInkTree('willow',4);
  const crown=batch.children[0], matrix=new Matrix4();
  root.add(batch);
  const exclusions=[0,12,24].map(x=>new Box3(new Vector3(meters(x-.45),0,meters(-.45)),
    new Vector3(meters(x+.45),meters(4),meters(.45))));
  for (let i=0;i<4;i++) batch.setMatrixAt(i,matrix.makeScale(meters(7),meters(7),meters(7))
    .setPosition(meters(i*12),0,0));
  finishPlantBatch(batch,4,meters(1));
  const band=new Box3();
  keepSceneryPlants(root,(_bounds,trunk,crown,matrix)=>exclusions.every(exclusion=>
    !exclusion.intersectsBox(trunk) && crown.every(part=>!exclusion.intersectsBox(band.copy(part).applyMatrix4(matrix)))),()=>{});
  assert.equal(batch.count,1);
  assert.equal(crown.count,1);
  assert.equal(crown.instanceMatrix,batch.instanceMatrix);
  assert.equal(crown.boundingSphere,batch.boundingSphere);
  crown.getMatrixAt(0,matrix);
  assert.ok(Math.abs(matrix.elements[12]-meters(36))<1e-6);
});
