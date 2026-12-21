import * as T from 'three';
import { buildWoodland, isWoodland } from './tree-geometry.js';
import {
  createEzTree, ezBounds, ezCanopyBounds, isEzWoodland,
  setEzTreeInkMix, setEzTreeSeason, setEzTreeWind, showSpecimen, updateEzTreeLOD,
} from './ez-woodland.js';
import {
  isNativeUnderstory, setUnderstoryInkMix, setUnderstorySeason, setUnderstoryWind,
  understoryBounds, understoryGeometry,
} from './native-understory.js';

const tau = Math.PI * 2;
const up = new T.Vector3(0,1,0);
const across = new T.Vector3(1,0,0);
const geometryCache = new Map();
const treeCache = new Map();
const leafMaterials = new Map();
const boundsCache = new Map();
const canopyCache = new Map();
const seeds = { grass:92, reed:124, shortGrass:217 };
const foliage = {
  grass:[1.05,1.29,.72],reed:[1.21,1.39,.79],shortGrass:[1.16,1.32,.58],
};
const bark = [1.23,1.03,.83];
const breeze = { value:0 };
const frost = { value:0 };
const warmth = { value:0 };
const styleInkMix = { value:1 };
const vector = (x,y,z) => new T.Vector3(x,y,z);
const polar = (radius,y,angle) => vector(Math.cos(angle)*radius,y,Math.sin(angle)*radius);

class PlantMesh {
  constructor(kind) {
    this.seed = seeds[kind];
    this.pigment = foliage[kind];
    this.positions = [];
    this.colors = [];
    this.wind = [];
    this.faces = [];
  }

  sample() {
    this.seed = (Math.imul(this.seed,1664525)+1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  vertex(point,tone,flex,paint=this.pigment,flutter=0) {
    const index = this.positions.length / 3;
    this.positions.push(point.x,point.y,point.z);
    this.colors.push(tone*paint[0],tone*paint[1],tone*paint[2]);
    this.wind.push(flex,flutter);
    return index;
  }

  // Successive elliptical rings form tapered bark, folded leaves and grass blades.
  stem(points,widths,sides,tone,flex,flatten=1,paint=Array.isArray(flex) || flex<.015 ? bark : this.pigment,flutter=0) {
    const direction = points.at(-1).clone().sub(points[0]).normalize();
    const reference = Math.abs(direction.y) < .88 ? up : across;
    const side = new T.Vector3();
    const depth = new T.Vector3();
    const start = this.positions.length/3;
    for (const [i,point] of points.entries()) {
      const tangent = points[Math.min(i+1,points.length-1)].clone()
        .sub(points[Math.max(i-1,0)]).normalize();
      side.crossVectors(reference,tangent).normalize();
      depth.crossVectors(tangent,side).normalize();
      const [width,thickness] = [widths[i], widths[i]*flatten];
      for (let j=0;j<sides;j++) {
        const angle = j*tau/sides;
        const position = point.clone().addScaledVector(side,Math.cos(angle)*width)
          .addScaledVector(depth,Math.sin(angle)*thickness);
        const grain=.025*Math.sin(j*2.4)*Math.cos(i*.74);
        const along=i/(points.length-1);
        const sway=Array.isArray(flex) ? flex[i] : flex*Math.max(0,point.y)*(.20+.80*along);
        this.vertex(position,tone*(.90+.15*Math.cos(angle+.7)+along*.055+grain),sway,paint,flutter*along);
        if (i===0) continue;
        const a = start+(i-1)*sides+j;
        const b = start+(i-1)*sides+(j+1)%sides;
        this.faces.push(a,b,b+sides,a,b+sides,a+sides);
      }
    }
    const end = start+(points.length-1)*sides;
    for (let j=1;j<sides-1;j++) this.faces.push(start,start+j+1,start+j,end,end+j,end+j+1);
  }

  geometry() {
    const geometry = new T.BufferGeometry();
    geometry.setIndex(this.faces);
    geometry.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));
    geometry.setAttribute('plantFlex',new T.Float32BufferAttribute(this.wind,2));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    geometry.userData.shared = true;
    return geometry;
  }
}

// Closed triangular sections turn with each blade. A single pointed tip avoids
// the dark end caps and abrupt folds of a flattened, capped stem.
function turf(mesh,short) {
  const count=short ? 16 : 12;
  for (let i=0;i<count;i++) {
    const angle=i*2.39996+mesh.sample()*.69;
    const height=.46+.53*mesh.sample();
    const spread=(.23+.32*mesh.sample())*(1.37-height*.83);
    const root=polar(mesh.sample()*.18,-.055,angle+.52);
    const width=(short ? .014 : .012)+.015*mesh.sample();
    const bend=mesh.sample()*.65-.325;
    const tone=.082+.086*mesh.sample();
    const drop=.22+.53*mesh.sample();
    const steps=short && drop<.56 ? 4 : 5;
    const start=mesh.positions.length/3;
    for (let j=0;j<=steps;j++) {
      const t=j/steps;
      const yaw=angle+bend*t;
      const y=height*(1.56*t-(.42+drop*.61)*t*t);
      const center=root.clone().add(polar(spread*t*(.19+.81*t),y,yaw));
      const shade=tone*(.37+.95*t);
      const sway=.055*t*t;
      if (j===steps) {
        const tip=mesh.vertex(center,shade,sway,mesh.pigment,.009);
        for(let k=0;k<3;k++) mesh.faces.push(tip-3+k,tip-3+(k+1)%3,tip);
        continue;
      }
      const half=width*(1-.90*t**1.65);
      const cross=polar(half,0,yaw+Math.PI/2);
      const ridge=polar(half*.27,half*.12,yaw);
      const a=mesh.vertex(center.clone().sub(cross),shade*.94,sway,mesh.pigment,.009*t);
      mesh.vertex(center.clone().add(cross),shade,sway,mesh.pigment,.009*t);
      mesh.vertex(center.add(ridge),shade*1.18,sway,mesh.pigment,.009*t);
      if (j===0) mesh.faces.push(start,start+2,start+1);
      else for(let k=0;k<3;k++) {
        const b=a+k,c=a+(k+1)%3;
        mesh.faces.push(b-3,c-3,c,b-3,c,b);
      }
    }
  }
}

function reeds(mesh) {
  for (let i=0;i<12;i++) {
    const angle = i*2.399+(mesh.sample()-.5)*1.30;
    const height = .47+.43*mesh.sample();
    const spread = (.19+.30*mesh.sample())*(1.53-height);
    const base = polar(spread*.24,-.022,angle);
    const arch = base.clone().add(polar(spread*.76,height*.73,angle));
    const tip = base.clone().add(polar(spread*1.48,height*(.68+.12*Math.sin(i)),angle));
    const width = .012+.018*mesh.sample();
    const tone = .082+.094*mesh.sample();
    if (i%3===0) {
      const stemTop = base.clone().add(polar(spread*.32,height,angle));
      const seedTop = stemTop.clone().add(polar(spread*.28,height*.19,angle));
      const bend = height*.085;
      mesh.stem([base,base.clone().lerp(stemTop,.57),stemTop],[.009,.006,.003],4,tone,[0,bend*.33,bend],1,mesh.pigment);
      mesh.stem([stemTop,stemTop.clone().lerp(seedTop,.39),seedTop],[.004,.023,.001],5,.24,[bend,bend*1.16,bend*1.4],.72,[1.33,1.09,.58]);
    }
    const mid=base.clone().add(polar(spread*.25,height*.44,angle));
    const bend=arch.clone().lerp(tip,.44).addScaledVector(up,height*.032);
    const points = [base,mid,arch,bend,tip];
    const widths = [width*.38,width,width*.67,width*.38,.0008];
    mesh.stem(points,widths,4,tone,.13,.20);
  }
}

export function inkGeometry(kind) {
  if (isNativeUnderstory(kind)) return understoryGeometry(kind);
  if (isWoodland(kind)) return inkTreeLevels(kind).at(-1).bark;
  if (!geometryCache.has(kind)) {
    const mesh = new PlantMesh(kind);
    if (kind==='reed') reeds(mesh);
    else turf(mesh,kind==='shortGrass');
    const geometry=mesh.geometry();
    if (kind!=='reed') {
      // Blend toward the shared grass canopy normal on both faces.
      const normals=geometry.attributes.normal;
      for(let i=0;i<normals.count;i++) normals.setXYZ(i,normals.getX(i)*.47,.86+normals.getY(i)*.25,normals.getZ(i)*.47);
      geometry.normalizeNormals();
    }
    geometryCache.set(kind,geometry);
  }
  return geometryCache.get(kind);
}

function partsOf(kind) {
  if (!isWoodland(kind)) return [inkGeometry(kind)];
  const {bark,foliage}=inkTreeLevels(kind).at(-1);
  return [bark,foliage];
}

export function inkTreeLevels(kind) {
  if (!treeCache.has(kind)) {
    const model=buildWoodland(kind);
    // The complete woody mesh defines both placement and visibility bounds.
    const {bark,foliage}=model;
    const bounds=windBounds([bark,foliage]);
    const sphere=bounds.getBoundingSphere(new T.Sphere());
    bark.boundingSphere=foliage.boundingSphere=sphere;
    // Existing audit tools index this array by treeDetail (0–2).
    treeCache.set(kind,[model,model,model]);
    boundsCache.set(kind,bounds);
  }
  return treeCache.get(kind);
}

function windBounds(geometries) {
  const bounds=new T.Box3();
  const point=new T.Vector3();
  for (const geometry of geometries) {
    const {position,plantFlex}=geometry.attributes;
    for (let i=0;i<position.count;i++) {
      point.fromBufferAttribute(position,i);
      const margin=1.33*plantFlex.getX(i)+plantFlex.getY(i);
      const {x,y,z}=point;
      bounds.expandByPoint(point.set(x-margin,y,z-margin));
      bounds.expandByPoint(point.set(x+margin,y,z+margin));
    }
  }
  return bounds;
}

export function inkBounds(kind) {
  if (isEzWoodland(kind)) return ezBounds(kind);
  if (isNativeUnderstory(kind)) return understoryBounds(kind);
  if (isWoodland(kind)) inkTreeLevels(kind);
  else if (!boundsCache.has(kind)) boundsCache.set(kind,windBounds(partsOf(kind)));
  return boundsCache.get(kind);
}

// Slice the wind-expanded envelope by height so a crown over a shore wall
// doesn't reserve its whole width at the foot of the trunk.
export function inkCanopyBounds(kind) {
  if (isEzWoodland(kind)) return ezCanopyBounds(kind);
  if (!canopyCache.has(kind)) {
    const limits=[-Infinity,.14,.39,.65,Infinity];
    const boxes=limits.slice(1).map(()=>new T.Box3());
    const a=new T.Vector3(),b=new T.Vector3();
    for (const {attributes:{position,plantFlex},index} of partsOf(kind)) {
      for (let i=0;i<index.count;i+=3) {
        let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity;
        for (let corner=0;corner<3;corner++) {
          const at=index.getX(i+corner);
          const margin=1.33*plantFlex.getX(at)+plantFlex.getY(at);
          const x=position.getX(at),y=position.getY(at),z=position.getZ(at);
          minX=Math.min(minX,x-margin);maxX=Math.max(maxX,x+margin);
          minY=Math.min(minY,y);maxY=Math.max(maxY,y);
          minZ=Math.min(minZ,z-margin);maxZ=Math.max(maxZ,z+margin);
        }
        for (let band=0;band<boxes.length;band++) {
          const lo=Math.max(minY,limits[band]),hi=Math.min(maxY,limits[band+1]);
          if (lo>hi) continue;
          boxes[band].expandByPoint(a.set(minX,lo,minZ));
          boxes[band].expandByPoint(b.set(maxX,hi,maxZ));
        }
      }
    }
    canopyCache.set(kind,boxes.filter(box=>!box.isEmpty()));
  }
  return canopyCache.get(kind);
}

export const inkMaterial = new T.MeshLambertMaterial({ vertexColors:true });
inkMaterial.userData.shared = true;

function bendInk(shader) {
  shader.uniforms.uPlantTime = breeze;
  shader.vertexShader = 'attribute vec2 plantFlex;\nuniform float uPlantTime;\n' + shader.vertexShader
    .replace('#include <begin_vertex>',`#include <begin_vertex>
      vec3 seed = modelMatrix[3].xyz;
      #ifdef USE_INSTANCING
      seed += mat3(modelMatrix) * instanceMatrix[3].xyz;
      #endif
      float phase = seed.x*12.7+seed.z*8.1;
      float t = uPlantTime*.98+phase;
      float bend = sin(t)+.33*sin(t*.49+phase*.13);
      float flutter = sin(uPlantTime*5.8+phase+position.y*13.-.68);
      transformed.x += bend*plantFlex.x + flutter*plantFlex.y;
      transformed.z += (cos(t*.84)*plantFlex.x + flutter*plantFlex.y)*.39;
    `);
}

function inkColor(shader) {
  bendInk(shader);
  shader.uniforms.uPlantFrost = frost;
  shader.uniforms.uPlantWarmth = warmth;
  shader.uniforms.uTreeInkMix = styleInkMix;
  shader.fragmentShader = `uniform float uPlantFrost,uPlantWarmth,uTreeInkMix;\n` + shader.fragmentShader
    .replace('#include <opaque_fragment>',`float ink = dot(outgoingLight,vec3(.2126,.7152,.0722));
      outgoingLight = mix(outgoingLight,vec3(ink),.14+.06*uTreeInkMix+.49*uPlantFrost);
      outgoingLight += vec3(.022,.03,.043)*uPlantFrost;
      outgoingLight *= mix(vec3(1.),vec3(1.18,1.04,.78),uPlantWarmth);
      #include <opaque_fragment>
    `);
}
inkMaterial.onBeforeCompile=inkColor;

function treeTexture(name,{color=false,tile=false}={}) {
  const path=`${import.meta.env?.BASE_URL??'/'}assets/textures/tree-${name}.webp`;
  const texture=typeof document==='undefined' ? new T.Texture() : new T.TextureLoader().load(path);
  texture.name=path;
  if (color) texture.colorSpace=T.SRGBColorSpace;
  if (tile) texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.anisotropy=4;
  return texture;
}

const leafLighting = T.ShaderChunk.lights_lambert_pars_fragment.replace(
  'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
  `float sun = dot( geometryNormal, directLight.direction );
   float dotNL = saturate( sun ) + .20 * saturate( .48 - sun );`);

const canopyNormals = T.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;','');

function preserveLeafCoverage(shader) {
  // Estimate the sampled mip footprint with the atlas's 4x anisotropy.
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
    vec2 footprint = vec2(length(dFdx(vMapUv)),length(dFdy(vMapUv)))*1024.;
    float mipLevel = log2(max(1.,max(min(footprint.x,footprint.y),.25*max(footprint.x,footprint.y))));
    diffuseColor.a *= 1. + clamp(mipLevel*.28,0.,.85);
    // Keep highly minified samples from revealing neighbouring atlas tiles at the card edge.
    vec2 tileUV = fract(vMapUv*2.);
    vec2 gutter = min(tileUV,1.-tileUV)*512.;
    diffuseColor.a *= smoothstep(0.,12.,min(gutter.x,gutter.y));`);
}

function treeDepth(options) {
  const material=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,...options});
  material.userData.shared=true;
  material.onBeforeCompile=shader=>{
    bendInk(shader);
    if (options.map) preserveLeafCoverage(shader);
  };
  material.customProgramCacheKey=()=>options.map ? 'tree-depth-cutout' : 'tree-depth';
  return material;
}

let barkMaterial;
let barkDepth;
function trunkMaterials() {
  if (!barkMaterial) {
    barkMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:.94,
      map:treeTexture('bark-diffuse',{color:true,tile:true}),normalMap:treeTexture('bark-normal',{tile:true}),
      roughnessMap:treeTexture('bark-roughness',{tile:true}),normalScale:new T.Vector2(.64,.64)});
    barkMaterial.userData.shared=true;
    barkMaterial.onBeforeCompile=inkColor;
    barkDepth=treeDepth({});
  }
  return {material:barkMaterial,depth:barkDepth};
}

export function inkLeafMaterials(kind) {
  if (!leafMaterials.has(kind)) {
    const map=treeTexture(kind,{color:true});
    const options={map,alphaTest:.45,side:T.DoubleSide};
    const material=new T.MeshLambertMaterial({...options,vertexColors:true});
    material.shadowSide=T.DoubleSide;
    material.userData.shared=true;
    material.onBeforeCompile=shader=>{
      inkColor(shader);
      preserveLeafCoverage(shader);
      shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',canopyNormals)
        .replace('#include <lights_lambert_pars_fragment>',leafLighting);
    };
    material.customProgramCacheKey=()=>'tree-leaves';
    leafMaterials.set(kind,{material,depth:treeDepth(options)});
  }
  return leafMaterials.get(kind);
}

// The trunk owns placement and collision metadata. Its leaf child shares the same transforms.
export function createInkTree(kind,count) {
  if (isEzWoodland(kind)) return createEzTree(kind,count);
  const {bark,foliage}=inkTreeLevels(kind).at(-1);
  const wood=trunkMaterials(),leaves=inkLeafMaterials(kind);
  const Layer=count===undefined ? T.Mesh : T.InstancedMesh;
  const trunk=new Layer(bark,wood.material,count);
  const crown=new Layer(foliage,leaves.material,count);
  if (trunk.isInstancedMesh) crown.instanceMatrix=trunk.instanceMatrix;
  trunk.add(crown);
  for (const [layer,depth] of [[trunk,wood.depth],[crown,leaves.depth]]) {
    layer.castShadow=true;
    layer.receiveShadow=true;
    layer.customDepthMaterial=depth;
    layer.userData.gazePass=true;
  }
  trunk.userData.plantKind=kind;
  trunk.userData.treeDetail=2;
  return trunk;
}

export function finishPlantBatch(batch,count,margin) {
  batch.count=count;
  batch.instanceMatrix.needsUpdate=true;
  if (batch.instanceColor) batch.instanceColor.needsUpdate=true;
  batch.computeBoundingSphere();
  batch.boundingSphere.radius+=margin;
  const crown=batch.children[0];
  // A GLB shrub or reed can also have a separate leaf layer after decoding.
  if (!crown?.isInstancedMesh || crown.instanceMatrix!==batch.instanceMatrix) return;
  crown.count=count;
  crown.instanceColor=batch.instanceColor;
  crown.boundingSphere=batch.boundingSphere;
}

export function updateTreeLOD(tree,distance) {
  const kind=tree.userData.plantKind;
  if (isEzWoodland(kind)) return updateEzTreeLOD(tree,distance);
  showSpecimen(tree,kind,true,inkBounds(kind));
}

export function setInkWind(time,position) {
  breeze.value=time;
  setEzTreeWind(time,position);
  setUnderstoryWind(time);
}

export function setInkSeason(theme) {
  frost.value = theme==='snow' ? 1 : theme==='winter' ? .25 : 0;
  warmth.value = theme==='amber' ? .63 : theme==='winter' ? .35 : 0;
  setEzTreeSeason(theme);
  setUnderstorySeason(theme);
}

export function setInkFloraStyleMix(value) {
  styleInkMix.value = value;
  setEzTreeInkMix(value);
  setUnderstoryInkMix(value);
}
