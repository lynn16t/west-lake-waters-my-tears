import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, DoubleSide, Group, Matrix4, ShaderLib, Vector3 } from 'three';
import { createInkTree, finishPlantBatch, inkBounds, inkCanopyBounds, inkGeometry, inkLeafMaterials,
  inkMaterial, inkTreeLevels, updateTreeLOD } from '../src/ink-flora.js';
import { keepSceneryPlants } from '../src/building-collision.js';
import { meters } from '../src/world.js';

const species=['broad','pine','willow','plum','shrub'];

test('三类草地植被保留有厚度的闭合网格与不透明材质', () => {
  assert.equal(inkMaterial.transparent,false);
  assert.equal(inkMaterial.alphaTest,0);
  assert.equal(inkMaterial.map,null);
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  for (const kind of ['grass','reed','shortGrass']) {
    let previousIndexCount = 0;
    for (const detail of [0,1,2]) {
      const geometry = inkGeometry(kind,detail);
      const indices = geometry.index.array;
      const positions = geometry.getAttribute('position');
      assert.ok(indices.length>previousIndexCount,kind);
      previousIndexCount = indices.length;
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
    for (const name of ['uPlantTime','uTreeViewer']) assert.equal(color.uniforms[name],shadow.uniforms[name]);
    for (const shader of [color,shadow]) {
      assert.match(shader.vertexShader,/flutter\*plantFlex\.y/);
      assert.match(shader.vertexShader,/distance\(seed,uTreeViewer\)/);
      assert.match(shader.fragmentShader,/<map_fragment>[\s\S]+clamp\(mipLevel\*\.28,0\.,\.85\)[\s\S]+<alphatest_fragment>/);
      assert.match(shader.fragmentShader,/<alphatest_fragment>[\s\S]+if \(vTreeDetail<=grain\) discard/);
    }
    let previous=0;
    for (const {bark,foliage} of inkTreeLevels(kind)) {
      const {position,normal,uv,plantFlex}=bark.attributes;
      assert.ok(position.count>previous && normal.count===position.count && uv.count===position.count,kind);
      previous=position.count;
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
  }
});

test('树冠各档共用轮廓卡片与包络，滞回期间两层同步', () => {
  for (const kind of species) {
    const levels=inkTreeLevels(kind);
    const core=levels[0].foliage;
    const bounds=inkBounds(kind);
    assert.ok(inkCanopyBounds(kind).every(band=>bounds.containsBox(band)));
    let previous=0;
    for (const {bark,foliage} of levels) {
      assert.ok(bounds.containsBox(bark.boundingBox) && bounds.containsBox(foliage.boundingBox),kind);
      assert.ok(core.boundingBox.equals(foliage.boundingBox),kind);
      assert.ok(foliage.index.count>previous,kind);
      previous=foliage.index.count;
      for (const name of ['position','normal','color','plantFlex','uv']) {
        const {array,itemSize}=foliage.attributes[name];
        const outline=[];
        const tiers=foliage.attributes.plantDetail;
        for (let i=0;i<tiers.count;i++) if (!tiers.getX(i)) outline.push(...array.slice(i*itemSize,(i+1)*itemSize));
        assert.deepEqual(outline,Array.from(core.attributes[name].array),`${kind} ${name}`);
      }
    }
    const tree=createInkTree(kind,2);
    for (const [distance,detail] of [[115,0],[98,1],[110,1],[30,2],[36,2],[41,1],[124,0]]) {
      updateTreeLOD(tree,meters(distance));
      assert.equal(tree.geometry,levels[detail].bark);
      assert.equal(tree.children[0].geometry,levels[detail].foliage);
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
