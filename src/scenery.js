import stairs from './leifeng-stairs.json' with { type: 'json' };
import * as T from 'three';
import { variantCount } from './ez-woodland.js';
import { replaceShell } from './model-assets.js';
import { SHELTER_SPOTS } from './shelters.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { architectureMaterial, finishArchitectureGeometry } from './architecture-materials.js';
import { gardenWall, hallFront, ornament, pavilionBay, pillarBase, wallSkirt } from './architecture-details.js';
import { closedSpans } from './building-collision.js';
import { createInkTree, finishPlantBatch, updateTreeLOD } from './ink-flora.js';
import { geography, landmarksAt, shoreLandmarksAt } from './history.js';
import { historicShore, modernBankDistance, modernCoast } from './lake-layout.js';
import { shoreDetails, shoreLandings, tenScenes, baochuSite, lakePavilion, moonTerrace, ruanIsland, towerSite } from './modern-sites.js';
import { bridgeCenters, modernPaths } from './modern-survey.js';
import { modernGardens } from './modern-scenery.js';
import { roadMaterial, roadTile } from './road-materials.js';
import { addCurbs, roadAlignment, roadGroundOffset, stoneDeckPaving, terrainClearances } from './roads.js';
import { deckHeight, historicSuBridgeFractions, meters, metersPerUnit, structureMeters, suDeckHeight, widths } from './world.js';

const boxGeometry = new T.BoxGeometry(1, 1, 1);
const ballGeometry = new T.SphereGeometry(1, 14, 10);
boxGeometry.userData.shared = ballGeometry.userData.shared = true;
const TAU = Math.PI * 2;

export function pigment(color, {surface,...options} = {}, terrain = false, grassTexture = null) {
  const material = new T.MeshStandardMaterial({ color, roughness: .97, ...options });
  if (!options.vertexColors && !surface) return material;
  material.onBeforeCompile = shader => {
    if (grassTexture) shader.uniforms.uGrassTexture={value:grassTexture};
    shader.vertexShader = 'varying vec3 vGround;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vGround = (modelMatrix * vec4(position,1.)).xyz;');
    shader.fragmentShader = `
      varying vec3 vGround;
      ${grassTexture?'uniform sampler2D uGrassTexture;':''}
      float groundHash(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.54); }
      float groundWash(vec2 p){
        vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(groundHash(i),groundHash(i+vec2(1,0)),f.x),
                    mix(groundHash(i+vec2(0,1)),groundHash(i+vec2(1,1)),f.x),f.y);
      }
    ` + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 p = vGround.xz + vGround.y*vec2(.53,.28);
      float filterWidth = max(length(dFdx(p)),length(dFdy(p)));
      float micro = 1.-smoothstep(.005,.026,filterWidth);
      float midStroke = 1.-smoothstep(.018,.085,filterWidth);
      vec2 bristle = vec2(p.x*.86+p.y*.56,p.y*.86-p.x*.56);
      float stroke = mix(.5, groundWash(bristle*vec2(1.8,7.4)+groundWash(p*.42)*1.2), midStroke);
      float grain = (groundWash(p*24.)-.5)*micro;
      diffuseColor.rgb *= .92 + groundWash(p*.95)*.14 + (stroke-.5)*.14 + grain*.11;
      ${terrain ? `float height=vGround.y*${metersPerUnit};
      float rim=height+(stroke-.5)*.26+(groundWash(p*4.7)-.5)*.19;
      float wet=1.-smoothstep(.08,.78,rim);
      float sand=1.-smoothstep(.50,2.25,rim);
      float mottling=smoothstep(.34,.77,groundWash(p*14.7+17.))*micro;
      vec3 mud=mix(vec3(.19,.165,.096),vec3(.13,.164,.077),mottling);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.38,.326,.19)*(1.+(stroke-.5)*.18),sand*.42);
      diffuseColor.rgb=mix(diffuseColor.rgb,mud,wet*.57);
      ${grassTexture ? `vec2 grassUV=vGround.xz*11.5+vec2(stroke,-stroke)*.10;
      float grassField=(1.-smoothstep(.05,.32,max(length(dFdx(grassUV)),length(dFdy(grassUV)))))
        *(1.-smoothstep(${meters(16)},${meters(38)},distance(vGround,cameraPosition)))*(1.-sand*.93);
      if (grassField>.001) {
        vec3 turf=texture2D(uGrassTexture,grassUV).rgb;
        float fine=dot(turf,vec3(.2126,.7152,.0722));
        float fibre=mix(.68,1.34,smoothstep(.06,.44,fine));
        float clumps=.86+.18*groundWash(p*vec2(8.5,11.2));
        diffuseColor.rgb *= mix(vec3(1.),vec3(fibre*clumps)*(vec3(.92,1.08,.89)+turf*.20),grassField*.78);
      }` : ''}` : ''}
      ${surface ? `
      vec2 metre = p*${metersPerUnit};
      float texel = max(length(dFdx(metre)),length(dFdy(metre)));
      float closeDetail = (1.-smoothstep(${meters(21)},${meters(48)},distance(vGround,cameraPosition)))
        *(1.-smoothstep(.22,.88,texel));
      float fleck = groundWash(metre*vec2(8.2,13.3));
      float damp = groundWash(metre*.81);
      float moss = smoothstep(.47,.78,damp)*(.5+.5*groundWash(metre*2.6));
      float earth = smoothstep(.48,.76,groundWash(metre*.46+17.));
      vec3 patina = mix(vec3(1.),vec3(.76,.88,.67),moss*.66);
      patina *= mix(vec3(1.),vec3(1.19,1.06,.85),earth*.42)*(.88+.25*fleck);
      diffuseColor.rgb *= mix(vec3(1.),patina,closeDetail);
      ` : ''}
    `);
    if (terrain) shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.59,wet*.85);');
    if (terrain) shader.fragmentShader=shader.fragmentShader.replace('#include <tonemapping_fragment>',`
      #ifdef TONE_MAPPING
        float nearGround=1.-smoothstep(${meters(95)},${meters(360)},distance(vGround,cameraPosition));
        gl_FragColor.rgb=mix(gl_FragColor.rgb,toneMapping(gl_FragColor.rgb),nearGround);
      #endif
    `);
  };
  if (terrain) material.customProgramCacheKey = () => grassTexture ? 'terrain-turf-pigment' : 'terrain-pigment';
  else if (surface) material.customProgramCacheKey = () => `pigment-${surface}`;
  return material;
}

export function randomizer(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const object = new T.Mesh(geometry, material);
  object.position.set(x, y, z);
  parent.add(object);
  if (material.isMeshStandardMaterial) {
    for (let owner=parent;owner;owner=owner.parent) {
      if (!owner.userData.structure) continue;
      object.castShadow=object.receiveShadow=true;
      break;
    }
  }
  return object;
}

export function box(parent, material, x, y, z, width, height, depth) {
  const object = mesh(parent, boxGeometry, material, x, y, z);
  object.scale.set(width, height, depth);
  return object;
}

// Building groups use metres in local space and scene units at their origin.
export function foundationGrade(root,elevation,x,z,width,depth) {
  const angle=root.rotation.y, scale=root.scale.x;
  const c=Math.cos(angle), s=Math.sin(angle);
  const heights=[];
  const cols=Math.max(2,Math.ceil(width*scale/meters(8)));
  const rows=Math.max(2,Math.ceil(depth*scale/meters(8)));
  for (let i=0;i<=cols;i++) for (let j=0;j<=rows;j++) {
    const dx=x+(i/cols-.5)*width, dz=z+(j/rows-.5)*depth;
    const y=elevation(root.position.x+(dx*c+dz*s)*scale,root.position.z+(dz*c-dx*s)*scale);
    heights.push((y-root.position.y)/scale);
  }
  return {low:Math.min(...heights),high:Math.max(...heights)};
}

// Positive local Z points out from the doorway. The lowest tread ends on the
// paved grade, while every riser extends below its own lowest terrain sample.
export function entranceSteps(root,material,elevation,{edge,width,top,side=1}) {
  const tread=.34;
  const landingAt=run=>{
    const {low,high}=foundationGrade(root,elevation,0,side*(edge+run),width,.12);
    return (low+high)*.5 + roadGroundOffset/root.scale.x;
  };
  let count=1;
  while (count<64 && top-landingAt(count*tread)>count*.155) count++;
  const landing=landingAt(count*tread);
  for (let i=0;i<count;i++) {
    const z=side*(edge+(i+.5)*tread);
    const y=T.MathUtils.lerp(top,landing+.012,(i+1)/count);
    const step=stoneFooting(root,material,elevation,{z,width,depth:tread+.025,top:y});
    step.userData.footing=step.userData.plantWalkway=true;
  }
  const audit=siteAudit(root);
  if (audit) (audit.entrances??=[]).push({name:root.userData.structure,root,edge,width,top,side,run:count*tread,landing,count});
}

export function stoneFooting(root,material,elevation,{x=0,z=0,width,depth=width,top=0,corners=4}) {
  const bottom=Math.min(top-.35,foundationGrade(root,elevation,x,z,width,depth).low-.28);
  const height=top-bottom;
  if (corners===4) return box(root,material,x,(top+bottom)/2,z,width,height,depth);
  const radius=width/2;
  const foot=mesh(root,new T.CylinderGeometry(radius,radius+.055,height,corners),material,x,(top+bottom)/2,z);
  foot.rotation.y=Math.PI/corners;
  return foot;
}

function siteAudit(object) {
  while (object && !object.userData.siteAudit) object=object.parent;
  return object?.userData.siteAudit;
}

function worldVertices(parts) {
  const result=[];
  const point=new T.Vector3();
  for (const part of parts) part.traverse(mesh=>{
    if (!mesh.isMesh) return;
    const positions=mesh.geometry.attributes.position;
    for (let i=0;i<positions.count;i++) result.push(point.fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld).toArray());
  });
  return result;
}

export function auditBuilding(frame,name,floor,xRadius,zRadius,roof,shell) {
  const audit=siteAudit(frame);
  const base=[[-1,-1],[1,-1],[1,1],[-1,1],[0,0]].map(([x,z])=>
    frame.localToWorld(new T.Vector3(x*xRadius,floor,z*zRadius)).toArray());
  const xs=base.map(p=>p[0]), zs=base.map(p=>p[2]);
  frame.userData.roadExclusion={minX:Math.min(...xs),maxX:Math.max(...xs),minZ:Math.min(...zs),maxZ:Math.max(...zs)};
  if (!audit) return;
  frame.updateWorldMatrix(true,true);
  audit.buildings.push({name,base,roof:worldVertices(roof),shell:worldVertices(shell)});
}

export function auditWall(frame,name,parts=frame.children) {
  const audit=siteAudit(frame);
  if (!audit) return;
  frame.updateWorldMatrix(true,true);
  (audit.walls??=[]).push({name,vertices:worldVertices(parts)});
}

export function stoneWalk(parent,palette,elevation,points,{name,width=2.5,rail=true,railHeight=.72,railGaps=[],railSide,landingClearance=0,stairs=false,
  abutment=false,landings=[false,false],pavedDecks}={}) {
  const [ox,,oz]=points[0];
  const root=new T.Group();
  root.position.set(ox,0,oz);
  root.scale.setScalar(meters(1));
  root.userData.structure=name;
  parent.add(root);
  root.userData.walkLine=points.map(([x,,z])=>[x,z]);
  const local=points.map(([x,y,z])=>new T.Vector3((x-ox)*metersPerUnit,y*metersPerUnit,(z-oz)*metersPerUnit));
  const segmentNormals=local.slice(1).map((p,i)=>{
    const d=p.clone().sub(local[i]);
    return new T.Vector3(-d.z,0,d.x).normalize();
  });
  const sections=local.map((p,i)=>{
    const a=segmentNormals[Math.max(0,i-1)], b=segmentNormals[Math.min(i,segmentNormals.length-1)];
    const side=a.clone().add(b).normalize();
    const inset=width/2 / Math.max(landingClearance ? .45 : .64,side.dot(b));
    return [p.clone().addScaledVector(side,inset),p.clone().addScaledVector(side,-inset)];
  });
  for (const [end,ground] of landings.entries()) {
    if (!ground) continue;
    const i=end ? local.length-1 : 0;
    for (const p of sections[i]) {
      p.y=(elevation(ox+meters(p.x),oz+meters(p.z))+roadGroundOffset)*metersPerUnit;
    }
    local[i].y=(sections[i][0].y+sections[i][1].y)/2;
  }
  const audit=siteAudit(parent);
  if (audit) {
    const world=p=>[ox+meters(p.x),meters(p.y),oz+meters(p.z)];
    audit.bridges.push({name,width,landings,root,sections:sections.map(section=>section.map(world)),points:local.map(world)});
  }
  const paving=stairs ? sections.slice(0,-1) : sections;
  if (pavedDecks && paving.length>1) {
    const surface=stoneDeckPaving(paving,ox,oz);
    // Carry the opening through the low stone edging as well as the handrail.
    if (railSide!==undefined) for (const index of railGaps) {
      surface.attributes.roadProfile.setX(index*2+railSide,0);
    }
    pavedDecks.push(surface);
  }
  const positions=[], indexes=[];
  const thickness=.33;
  for (const [i,[a,b]] of sections.entries()) {
    positions.push(a.x,a.y,a.z,b.x,b.y,b.z,a.x,a.y-thickness,a.z,b.x,b.y-thickness,b.z);
    if (i===sections.length-1) break;
    if (stairs && i===sections.length-2) continue;
    const j=i*4;
    indexes.push(j,j+1,j+4,j+4,j+1,j+5, j+2,j+6,j+3,j+3,j+6,j+7,
      j,j+4,j+2,j+2,j+4,j+6, j+1,j+3,j+5,j+5,j+3,j+7);
  }
  const end=(sections.length-1)*4;
  indexes.push(0,2,1,1,2,3,end,end+1,end+2,end+1,end+3,end+2);
  for (let i=0;i<indexes.length;i+=3) [indexes[i+1],indexes[i+2]]=[indexes[i+2],indexes[i+1]];
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setIndex(indexes);
  const faces=geometry.toNonIndexed();
  geometry.dispose();
  faces.computeVertexNormals();
  const deck=mesh(root,faces,palette.stoneLight);
  deck.userData.footing=deck.userData.plantWalkway=true;
  const footing=(x,z,yaw,width,depth,top,material=palette.stone)=>{
    const frame=new T.Group();
    frame.position.set(ox+meters(x),0,oz+meters(z));
    frame.scale.copy(root.scale);
    frame.rotation.y=yaw;
    const stone=stoneFooting(frame,material,elevation,{width,depth,top});
    stone.position.x=x;
    stone.position.z=z;
    stone.rotation.y=yaw;
    root.add(stone);
    return stone;
  };
  for (let i=1;i<local.length;i++) {
    const a=local[i-1], b=local[i];
    const length=Math.hypot(b.x-a.x,b.z-a.z);
    if (stairs && i===local.length-1) continue;
    const count=Math.max(1,Math.ceil(length/5.2));
    const rotation=-Math.atan2(b.z-a.z,b.x-a.x);
    for (let j=0;j<count;j++) {
      const at=a.clone().lerp(b,(j+.5)/count);
      if (elevation(ox+meters(at.x),oz+meters(at.z))*metersPerUnit<at.y-.29) {
        footing(at.x,at.z,rotation,.85,width*.65,at.y-.22);
      }
    }
    if (rail) for (const side of [0,1]) {
      const left=sections[i-1][side].clone().lerp(a,.085);
      const right=sections[i][side].clone().lerp(b,.085);
      // Recess the terminal posts behind the crossing path on dry banks.
      const trim=railSide===undefined ? Math.min(.31,1.1/length) : Math.min(.42,1.3/length);
      if (landingClearance) {
        const inset=Math.min(.4,landingClearance/left.distanceTo(right));
        if (landings[0] && i===1) left.lerp(right,inset);
        if (landings[1] && i===local.length-1) right.lerp(left,inset);
      }
      const openAt=index=>railGaps.includes(index) && (railSide===undefined || railSide===side);
      if (openAt(i-1)) left.lerp(right,trim);
      if (openAt(i)) right.lerp(left,trim);
      const posts=Math.max(1,Math.ceil(left.distanceTo(right)/2.8));
      for (let j=0;j<=posts;j++) {
        if (j===0 && i>1 && !openAt(i-1)) continue;
        const post=left.clone().lerp(right,j/posts);
        if (abutment && i===local.length-2 && j===posts) {
          box(root,palette.stone,post.x,post.y+.06,post.z,.38,.12,.38);
          box(root,palette.stoneLight,post.x,post.y+.42,post.z,.26,.67,.26);
          box(root,palette.stone,post.x,post.y+.80,post.z,.35,.10,.35);
        } else box(root,palette.stone,post.x,post.y+railHeight/2,post.z,.16,railHeight,.16);
      }
      left.y+=railHeight-.02; right.y+=railHeight-.02;
      link(root,palette.stoneLight,left.toArray(),right.toArray(),.073,.073,4);
    }
  }
  if (stairs) {
    const finish=local.at(-1), start=local.at(-2);
    const run=Math.hypot(finish.x-start.x,finish.z-start.z);
    const yaw=-Math.atan2(finish.z-start.z,finish.x-start.x);
    const count=Math.max(2,Math.ceil(Math.abs(finish.y-start.y)/.16)+1);
    const stairWidth=width+(abutment ? .42 : .08);
    if (abutment) {
      const bank=start.clone().lerp(finish,-.52/run);
      footing(bank.x,bank.z,yaw,1.04,stairWidth+.20,start.y-.17);
      const cap=box(root,palette.stoneLight,bank.x,start.y-.10,bank.z,1.04,.15,stairWidth+.30);
      cap.rotation.y=yaw;
      cap.userData.footing=cap.userData.plantWalkway=true;
    }
    for (let i=0;i<count;i++) {
      const t=(i+.5)/count;
      const step=start.clone().lerp(finish,t);
      const top=T.MathUtils.lerp(start.y,finish.y,i/(count-1));
      const stone=footing(step.x,step.z,yaw,run/count,stairWidth,top,palette.stoneLight);
      stone.userData.footing=stone.userData.plantWalkway=true;
    }
  }
  for (const [end,i] of [[0,0],[1,local.length-1]]) {
    const p=local[i],inside=local[end?i-1:1];
    const yaw=-Math.atan2(inside.z-p.z,inside.x-p.x);
    const at=p.clone().lerp(inside,Math.min(.5,.38/Math.hypot(p.x-inside.x,p.z-inside.z)));
    footing(at.x,at.z,yaw,.76,width,Math.min(...sections[i].map(p=>p.y))-.065);
  }
  batchMasonry(root);
  return root;
}

export function ball(parent, material, x, y, z, sx, sy, sz) {
  const object = mesh(parent, ballGeometry, material, x, y, z);
  object.scale.set(sx, sy, sz);
  return object;
}

export function link(parent, material, start, end, bottom, top = bottom, sides = 7) {
  const a = new T.Vector3(...start);
  const b = new T.Vector3(...end);
  const delta = b.clone().sub(a);
  const item = mesh(parent, new T.CylinderGeometry(top, bottom, delta.length(), sides), material);
  item.position.copy(a).addScaledVector(delta, .5);
  item.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize());
  return item;
}

export function removeTree(root) {
  const geometries = new Set();
  const materials = new Set();
  root?.traverse(object => {
    if (object.isInstancedMesh) object.dispose();
    if (object.geometry && !object.geometry.userData.shared) geometries.add(object.geometry);
    if (object.material && !object.material.userData.shared) materials.add(object.material);
  });
  root?.removeFromParent();
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) {
    material.userData.ownedMap?.dispose();
    material.dispose();
  }
}

export function batchMasonry(root) {
  const groups = new Map();
  root.updateWorldMatrix(true,true);
  const local = root.matrixWorld.clone().invert();
  root.traverse(part => {
    if (!part.isMesh || part.userData.modelProxy) return;
    if (!groups.has(part.material)) groups.set(part.material,new Map());
    const flags=[part.castShadow,part.receiveShadow,Boolean(part.userData.gazePass),Boolean(part.userData.closeDetail),Boolean(part.userData.plantWalkway)].join('/');
    const batches=groups.get(part.material);
    if (!batches.has(flags)) batches.set(flags,[]);
    batches.get(flags).push(part);
  });
  for (const [material,batches] of groups) for (const parts of batches.values()) {
    const first=parts[0];
    if (parts.length < 2) {
      if (material.userData.finish && !first.geometry.userData.finish) {
        if (first.geometry.userData.shared) {
          first.geometry=first.geometry.clone();
          first.geometry.userData={};
        }
        finishArchitectureGeometry(first.geometry,first);
      }
      continue;
    }
    const keepUv=material.userData.finish || parts.every(part=>part.geometry.hasAttribute('uv'));
    const spans=[];
    const footingSpans=[];
    let offset=0;
    const copies = parts.map(part => {
      const copy=part.geometry.clone();
      copy.userData={...part.geometry.userData};
      if (!copy.index) copy.setIndex(Array.from({length:copy.attributes.position.count},(_,i)=>i));
      const count=copy.index.count;
      if (root.userData.structure) {
        for (const [lo,hi] of closedSpans(part.geometry)) spans.push([lo+offset,hi+offset]);
      }
      if (part.userData.footing===true) footingSpans.push([offset,offset+count]);
      else for (const [lo,hi] of part.userData.footing??[]) footingSpans.push([offset+lo,offset+hi]);
      offset+=count;
      if (!keepUv) copy.deleteAttribute('uv');
      if (material.userData.finish) finishArchitectureGeometry(copy,part);
      const transform=new T.Matrix4().multiplyMatrices(local,part.matrixWorld);
      copy.applyMatrix4(transform);
      return copy;
    });
    const merged = mergeGeometries(copies);
    if (root.userData.structure) merged.userData.closedSpans=spans;
    if (material.userData.finish) merged.userData.finish=material.userData.finish;
    copies.forEach(copy => copy.dispose());
    for (const part of parts) {
      part.removeFromParent();
      if (!part.geometry.userData.shared) part.geometry.dispose();
    }
    const batch=mesh(root,merged,material);
    batch.castShadow=first.castShadow;
    batch.receiveShadow=first.receiveShadow;
    batch.userData.gazePass=first.userData.gazePass;
    batch.userData.closeDetail=first.userData.closeDetail;
    if (first.userData.plantWalkway) batch.userData.plantWalkway=true;
    if (footingSpans.length) batch.userData.footing=footingSpans;
  }
}

function mound(parent, material, x, z, rx, rz, top, bottom = -.22, seed = 3) {
  const rng = randomizer(seed);
  const width = 36;
  const rings = 9;
  const positions = [];
  const colors = [];
  const indices = [];
  const tint = new T.Color();
  for (let row = 0; row <= rings; row++) {
    const r = row / rings;
    for (let column = 0; column < width; column++) {
      const a = column / width * TAU;
      const scallop = 1 + .07 * Math.sin(a * 5 + seed) + .045 * Math.sin(a * 11);
      const y = bottom + (top - bottom) * Math.pow(1 - r * r, .68) + (rng() - .5) * Math.sin(r * Math.PI) * meters(.51);
      positions.push(Math.cos(a) * rx * r * scallop, y, Math.sin(a) * rz * r * scallop);
      const wash = .7 + rng() * .25 + .075 * Math.sin(a * 3 + r * 11) + (1 - r) * .055;
      tint.setRGB(wash, wash * 1.005, wash * .98);
      colors.push(tint.r, tint.g, tint.b);
      if (row < rings) {
        const next = (column + 1) % width;
        const offset = row * width;
        indices.push(offset + column, offset + next, offset + width + column, offset + next, offset + width + next, offset + width + column);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return mesh(parent, geometry, material, x, 0, z);
}

export function tree(parent, x, y, z, scale, kind, seed, yaw) {
  const rng = randomizer(seed);
  const plant = createInkTree(kind);
  plant.position.set(x,y,z);
  parent.add(plant);
  const baseMeters = kind === 'plum' ? 6.5
    : kind === 'ezOsmanthus' ? 5.8
      : kind === 'ezMetasequoia' ? 14.5
        : kind === 'ezMaple' ? 8.2 : 9.6;
  const height = meters(baseMeters * scale);
  const width=.88+rng()*.26;
  plant.rotation.y = yaw ?? rng()*TAU;
  plant.scale.set(height*width,height,height*(.92+rng()*.18));
  plant.userData.tint = new T.Color().setRGB(.84+rng()*.16,.88+rng()*.14,.80+rng()*.18);
  return plant;
}

function terraceSlabs(root) {
  const {left,right,back,front,top}=moonTerrace;
  const stone=[0x8e948c,0x969b90,0xa2a599,0xa6a497].map(color=>pigment(color,{surface:'stone'}));
  const random=randomizer(157);
  const rows=15, columns=24;
  const depth=(front-back)/rows, span=(right-left)/columns;
  for (let row=0;row<rows;row++) {
    const offset=row%2*.5;
    for (let col=-1;col<columns;col++) {
      const a=Math.max(left,left+(col+offset)*span);
      const b=Math.min(right,left+(col+offset+1)*span);
      if (b-a<.03) continue;
      box(root,stone[Math.floor(random()*stone.length)],(a+b)*.5,top-.033,back+(row+.5)*depth,
        b-a-.021,.066,depth-.024).userData.footing=true;
    }
  }
}

export function modelPalette(chapter) {
  const frost = chapter.id === 'snow';
  return {
    earth: pigment(frost ? 0xb0b2a2 : 0x9cac6b, { vertexColors: true }),
    hills: pigment(frost ? 0xb3b3a1 : 0x838870, { vertexColors: true }),
    mud: pigment(frost ? 0xa19d8b : 0x6c5e43, { vertexColors: true }),
    sand: pigment(frost ? 0xe2dccb : 0xc7b689, { vertexColors: true }),
    stone: architectureMaterial(frost ? 0xb1b4a6 : 0x999e94,'stone-masonry'),
    stoneLight: architectureMaterial(frost ? 0xd4cfbd : 0xbabca9,'stone-masonry',{normalScale:new T.Vector2(.47,.47)}),
    darkerStone: pigment(0x665d49),
    brick: architectureMaterial(0x777f78,'temple-wall'),
    wall: architectureMaterial(0xe8dfc9,'plaster'),
    temple: architectureMaterial(0xa26449,'temple-wall'),
    recess: pigment(0x554a3b),
    paper: architectureMaterial(0xe2cba6,'paper',{emissive:0x9b6b38,emissiveIntensity:.16}),
    brass: pigment(0xb29a5e,{roughness:.57,metalness:.22}),
    rock: architectureMaterial(0xf3f5ed,'rock',{vertexColors:true}),
    roof: architectureMaterial(frost ? 0x85938b : 0x596f6c,'roof-tile',{side:T.DoubleSide}),
    ridge: pigment(frost ? 0xbcc2b6 : 0x536563),
    timber: architectureMaterial(0x905943,'wood-timber'),
    templeTimber: architectureMaterial(0xa75a42,'wood-timber'),
  };
}

function curveThrough(data) {
  const curve=new T.CatmullRomCurve3(data.map(([x, z]) => new T.Vector3(x, 0, z)));
  curve.arcLengthDivisions=Math.max(200,data.length*32);
  return curve;
}

const dykeMaterials=new WeakMap();

export function embankment(parent, path, lo, hi, width, baseY, materials, joins = {}) {
  const positions = [];
  const colors = [];
  const indices = [];
  const uvs = [], edgeProfile = [];
  const rng = randomizer(Math.floor(lo * 7087) + 21);
  const {surface='dirt',length=path.getLength(),elevation,growing=false,paveEdge=.44}=joins;
  const steps = Math.max(2, Math.ceil((hi-lo)*length/meters(2.35)));
  const turf=materials[0].color ?? new T.Color(materials[0]);
  const road=materials[1].color ?? new T.Color(materials[1]);
  const shoulder=turf.clone().lerp(road,.18);
  const textureTile=roadTile(surface);
  // Stop the north Su deck inside the feathered edge of Beishan Street.
  // Its former end at the centreline masked half the carriageway.
  const start=joins.streetStart && lo===0 ? meters(5.35)/length : lo;
  const finish=joins.suSouth && hi===1 ? 1-meters(4.05)/length : hi;
  const sections=path.sections?.(start,finish)??Array.from({length:steps+1},(_,i)=>{
    const at=T.MathUtils.lerp(lo,hi,i/steps);
    const {x,z}=path.getPointAt(at);
    const {x:tx,z:tz}=path.getTangentAt(at);
    return {x,z,tx,tz,along:at*length,halfWidth:Infinity};
  });
  const outerEdge = Math.min(.78, paveEdge + .16);
  // Modern causeways already have surveyed banks. Only historical scenes
  // need a generated earth skirt outside the paved road.
  const profileEdges = joins.pavingOnly ? [-paveEdge,0,paveEdge] :
    [-1, -outerEdge, -paveEdge, 0, paveEdge, outerEdge, 1];
  const columns=profileEdges.length;
  for (const [i,section] of sections.entries()) {
    const at = section.along/length;
    const left = joins.left ? T.MathUtils.lerp(joins.left,width,T.MathUtils.smoothstep((at-lo)*length,0,meters(24))) : width;
    const right = joins.right ? T.MathUtils.lerp(joins.right,width,T.MathUtils.smoothstep((hi-at)*length,0,meters(24))) : width;
    const shoreWidth = Math.min(left,right,section.halfWidth);
    profileEdges.forEach((edge, j) => {
      const rim=Math.abs(edge)===1;
      const y=rim ? -meters(.33) : Math.abs(edge)===outerEdge ? baseY*.83 : baseY+meters(.07*(1-Math.abs(edge)));
      const extent=shoreWidth*edge*(Math.abs(edge)>outerEdge*.95 ? 1+rng()*.08 : 1);
      const x=section.x-section.tz*extent,z=section.z+section.tx*extent;
      const terrain=elevation ? elevation(x,z)+(rim ? -roadGroundOffset : roadGroundOffset) : -Infinity;
      positions.push(x,Math.max(y+(rim?(rng()-.5)*meters(.13):0),terrain),z);
      const shade = .85 + rng()*.19;
      const color = Math.abs(edge)>outerEdge ? turf : shoulder;
      colors.push(color.r*shade,color.g*shade,color.b*shade);
      uvs.push(x/textureTile,z/textureTile);
      const streetDistance=Math.min(joins.streetStart?section.along:Infinity,joins.streetEnd?length-section.along:Infinity);
      const streetBlend=1-T.MathUtils.smoothstep(streetDistance,meters(6.4),meters(14));
      // Suppress the grass feather inside the street texture transition.
      const feather=joins.suSouth ? T.MathUtils.smoothstep(streetDistance,meters(6.7),meters(9)) : 1;
      edgeProfile.push(edge/paveEdge*(.82+.18*feather),1,streetBlend);
      if (i < sections.length-1 && j < columns-1) {
        const a = i * columns + j;
        indices.push(a,a+1,a+columns,a+1,a+1+columns,a+columns);
      }
    });
  }
  if (elevation) {
    const lift=terrainClearances(positions,indices,elevation,{deckOnly:!joins.pavingOnly});
    for (let i=0;i<lift.length;i++) positions[3*i+1]+=lift[i];
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  geometry.setAttribute('roadProfile',new T.Float32BufferAttribute(edgeProfile,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  if (!dykeMaterials.has(parent)) dykeMaterials.set(parent,new Map());
  const batch=dykeMaterials.get(parent);
  if (!batch.has(surface)) batch.set(surface,roadMaterial(surface,{embankment:true}));
  const material=batch.get(surface);
  const ground=mesh(parent, geometry, material);
  ground.receiveShadow=true;
  ground.userData.walkLine=sections.map(({x,z})=>[x,z]);
  ground.userData.plantWalkway='deck';
  ground.userData.footing=true;
  ground.userData.gazePass=true;
  ground.userData.staticEmbankment=!growing;
  ground.userData.pavingOnly=Boolean(joins.pavingOnly);
  ground.name=`堤道 · ${surface}`;
  return ground;
}

function batchEmbankments(root) {
  const batches=new Map();
  for (const part of root.children) if (part.userData.staticEmbankment) {
    // Collision and curb indexing depend on the cross-section layout.
    const key=part.material.uuid+'/'+part.userData.pavingOnly;
    if (!batches.has(key)) batches.set(key,[]);
    batches.get(key).push(part);
  }
  for (const parts of batches.values()) {
    // Keep all embankments after ordinary road meshes, including singletons.
    if (parts.length===1) { root.add(parts[0]); continue; }
    const material=parts[0].material;
    const combined=mesh(root,mergeGeometries(parts.map(part=>part.geometry)),material);
    combined.receiveShadow=true;
    combined.name=parts[0].name;
    combined.userData={...parts[0].userData};
    for (const part of parts) {
      root.remove(part);
      part.geometry.dispose();
    }
  }
}

export function archedBridge(parent, path, t, width, length, palette, modern, profile = {}, elevation = ()=>-meters(1.76)) {
  const root = new T.Group();
  root.userData.structure='石拱桥';
  const center = path.getPointAt(t);
  const tangent = path.getTangentAt(t);
  root.position.copy(center);
  root.userData.walkLine=[-.5,.5].map(k=>[center.x+k*length*tangent.x,center.z+k*length*tangent.z]);
  root.rotation.y = -Math.atan2(tangent.z, tangent.x);
  parent.add(root);
  const span = profile.span ? meters(profile.span / 2) : length * .335;
  const rise = profile.rise ? meters(profile.rise) : profile.span ? Math.min(span * .55, meters(2.65)) : length * .17;
  const floor = -meters(.5);
  const height = x => (profile.deck ?? deckHeight) + rise * Math.cos(Math.min(1, Math.abs(x) / (length / 2)) * Math.PI * .5);
  const shape = new T.Shape();
  shape.moveTo(-length / 2, floor);
  for (let i = 0; i <= 22; i++) {
    const x = -length / 2 + (i / 22) * length;
    shape.lineTo(x, height(x));
  }
  shape.lineTo(length / 2, floor);
  shape.lineTo(span, floor);
  for (let i = 0; i <= 22; i++) {
    const a = (i / 22) * Math.PI;
    shape.lineTo(Math.cos(a) * span, Math.sin(a) * (rise + meters(.29)) + floor);
  }
  shape.lineTo(-length / 2, floor);
  const depth = profile.width ? meters(profile.width) : width * 1.04;
  const geometry = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 4 });
  geometry.translate(0, 0, -depth / 2);
  mesh(root, geometry, palette.stone).userData.footing=true;
  const footingWidth=length/2-span+meters(.14);
  const c=Math.cos(root.rotation.y), s=Math.sin(root.rotation.y);
  for (const side of [-1,1]) {
    const x=side*(length/2-footingWidth/2+meters(.045));
    const levels=[];
    for (const dx of [-footingWidth/2,footingWidth/2]) for (const dz of [-depth/2,depth/2]) {
      levels.push(elevation(center.x+(x+dx)*c+dz*s,center.z-(x+dx)*s+dz*c));
    }
    const bottom=Math.min(floor-meters(.20),...levels)-meters(.24);
    box(root,palette.stone,x,(bottom+floor)/2+meters(.025),0,footingWidth,floor-bottom+meters(.06),depth);
  }
  const foundations=root.children.slice(1);
  for (let side of [-1, 1]) {
    for (let i = 0; i < 11; i++) {
      const x = ((i / 10) - .5) * length;
      const y = height(x);
      const z = side * (depth / 2 + meters(.08));
      const block = box(root, palette.stoneLight, x, y, z, length / 10.6, meters(.25), meters(.25));
      block.rotation.z = (height(x + .08) - height(x - .08)) / .16;
      if (i % 2 === 0) box(root, palette.stoneLight, x, y + meters(modern ? .57 : .25), z, meters(.29), meters(modern ? 1.12 : .46), meters(.41));
      if (i < 10 && modern) {
        const x2 = x + length / 10;
        link(root, palette.stoneLight, [x, y + meters(.89), z], [x2, height(x2) + meters(.89), z], meters(.085), meters(.085), 4);
      }
    }
    for (let i = 1; i < 9; i++) {
      const a = i / 10 * Math.PI;
      const x = Math.cos(a) * span * 1.12;
      const y = Math.sin(a) * (rise + meters(.54)) + floor;
      if (y > meters(.18)) {
        const brick = box(root, i % 2 ? palette.stoneLight : palette.stone, x, y, side * (depth / 2 + meters(.13)), meters(.52), meters(.35), meters(.12));
        brick.rotation.z = a - Math.PI / 2;
      }
    }
  }
  if (profile.model) {
    root.remove(...foundations);
    replaceShell(root,0,profile.model,[0,floor,0],Array(3).fill(meters(1)));
    root.add(...foundations);
  }
  batchMasonry(root);
  // Unified curved flagstone walking deck matching adjoining causeways & roads seamlessly.
  const deckSurface = profile.surface ?? (modern ? 'flagstone' : 'dirt');
  if (!dykeMaterials.has(parent)) dykeMaterials.set(parent, new Map());
  const deckBatch = dykeMaterials.get(parent);
  if (!deckBatch.has(deckSurface)) deckBatch.set(deckSurface, roadMaterial(deckSurface, { embankment: true }));
  const deckMat = deckBatch.get(deckSurface);
  const tile = roadTile(deckSurface);
  const segs = 26;
  const halfDeck = Math.max(meters(.5), depth / 2 - meters(.08));
  const apron = meters(.22);
  const dPos = [], dCol = [], dUv = [], dProf = [], dIdx = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const lx = T.MathUtils.lerp(-length / 2 - apron, length / 2 + apron, u);
    const ly = height(T.MathUtils.clamp(lx, -length / 2, length / 2)) + meters(.022);
    for (const [j, side] of [-1, 0, 1].entries()) {
      const lz = side * halfDeck;
      const wx = center.x + lx * c + lz * s;
      const wz = center.z - lx * s + lz * c;
      dPos.push(lx, ly, lz);
      const shade = .97 + .02 * Math.sin(wx * 1.4 + wz * 1.12);
      dCol.push(shade, shade, shade);
      dUv.push(wx / tile, wz / tile);
      dProf.push(side * .64, 1, 0);
      if (i < segs && j < 2) {
        const a = i * 3 + j;
        dIdx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3);
      }
    }
  }
  const deckGeo = new T.BufferGeometry();
  deckGeo.setAttribute('position', new T.Float32BufferAttribute(dPos, 3));
  deckGeo.setAttribute('color', new T.Float32BufferAttribute(dCol, 3));
  deckGeo.setAttribute('uv', new T.Float32BufferAttribute(dUv, 2));
  deckGeo.setAttribute('roadProfile', new T.Float32BufferAttribute(dProf, 3));
  deckGeo.setIndex(dIdx);
  deckGeo.computeVertexNormals();
  const deckMesh = mesh(root, deckGeo, deckMat);
  deckMesh.receiveShadow = true;
  deckMesh.userData.footing = true;
  deckMesh.userData.gazePass = true;
  deckMesh.userData.plantWalkway = 'deck';
  return root;
}

function causeway(parent, path, width, palette, options) {
  const rng = randomizer(options.seed);
  const bridgeLocations = options.bridges;
  const bridgeLength = options.length;
  const foliage = new T.Group();
  const state = { tail: [], progress: null, length: path.getLength() };
  const markers = [0, ...bridgeLocations, 1];
  const profileAt = index => options.profiles?.[index] ?? options.profile;
  const lengthAt = index => profileAt(index)?.length ? meters(profileAt(index).length) : bridgeLength;
  const paveEdge = width > meters(14) ? .28 : .44;
  for (let i = 0; i < markers.length - 1; i++) {
    const lo = markers[i] + (i > 0 ? lengthAt(i-1) / state.length * .485 : 0);
    const hi = markers[i + 1] - (i < bridgeLocations.length ? lengthAt(i) / state.length * .485 : 0);
    if (hi > lo) {
      const left = i > 0 && profileAt(i-1) ? meters(profileAt(i-1).width / (paveEdge * 2)) : 0;
      const right = i < bridgeLocations.length && profileAt(i) ? meters(profileAt(i).width / (paveEdge * 2)) : 0;
      const shoulder=options.surface==='flagstone' || options.surface==='gravel' ? palette.earth : palette.mud;
      const ground = embankment(parent,path,lo,hi,width,options.deck??deckHeight,options.inks??[shoulder,palette.sand],{
        left,right,length:state.length,pavingOnly:options.surface==='flagstone'||options.surface==='gravel',
        suSouth:options.id==='su' && options.surface==='flagstone',
        streetStart:options.id==='su' && options.surface==='flagstone',
        streetEnd:(options.id==='bai'||options.id==='su') && options.surface==='flagstone',elevation:options.elevation,surface:options.surface,growing:options.growing,paveEdge,
      });
      state.tail.push({ object:ground, start:lo, end:hi, kind:'soil' });
    }
    if (i < bridgeLocations.length) {
      const bridge = archedBridge(parent,path,markers[i+1],width,lengthAt(i),palette,options.modern,{
        ...(profileAt(i) ?? {}),
        surface: options.surface ?? (options.modern ? 'flagstone' : 'dirt'),
      },options.elevation);
      if (options.growing) bridge.userData.plantFinalY=true;
      state.tail.push({ object:bridge, start:markers[i+1], kind:'bridge' });
    }
  }
  for (const {object} of state.tail) object.userData.causeway=options.id;
  for (let i = 0; i < options.trees; i++) {
    const t = (i + .55) / options.trees;
    if (bridgeLocations.some(at => Math.abs(at - t) < .043)) continue;
    const p = path.getPointAt(t);
    const tangent = path.getTangentAt(t);
    const side = (i % 3 === 1 ? -1 : 1) * width * .76;
    const x = p.x - tangent.z * side;
    const z = p.z + tangent.x * side;
    if (options.clearing && Math.hypot(x - options.clearing[0], z - options.clearing[2]) < meters(15)) continue;
    const light = options.modern && (i % 4 >= 2);
    const edgeHeight = (options.deck ?? deckHeight) * .61;
    // Causeway trees lean gracefully outward over the lake, shading the walkway and framing the bank
    const lakeYaw = Math.atan2(-tangent.z * Math.sign(side), tangent.x * Math.sign(side)) + (rng() - .5) * .36;
    const causewayKind = options.growing
      ? (light ? 'plum' : 'willow')
      : light
        ? (i % 8 === 6 ? 'ezMaple' : 'plum')
        : (i % 5 === 0 ? 'ezShorePterocarya' : 'ezShoreWillow');
    const crown = tree(options.growing ? parent : foliage,
      x,edgeHeight,z,.62+rng()*.62,causewayKind,i+options.seed,lakeYaw);
    if (options.growing) state.tail.push({ object:crown, start:t, kind:'tree' });
  }
  if (!options.growing) batchTrees(parent,foliage);
  return {
    update(fraction, masonry = fraction) {
      if (state.progress === fraction && state.masonry === masonry) return;
      state.progress = fraction;
      state.masonry = masonry;
      for (const {object,start,end,kind} of state.tail) {
        if (kind === 'soil') {
          const visible = T.MathUtils.clamp((fraction - start) / (end - start), 0, 1);
          object.visible = visible > 0;
          const steps = object.geometry.index.count / 36;
          object.geometry.setDrawRange(0, Math.ceil(steps * visible) * 36);
          object.position.y = -meters(.63) * (1 - T.MathUtils.smoothstep(visible,0,.12));
        } else if (kind === 'bridge') {
          const lift = T.MathUtils.smoothstep(masonry,start-.08,start+.08);
          object.visible = lift > 0;
          object.position.y = -meters(3.2) * (1 - lift);
        } else object.visible = fraction >= start;
      }
    },
  };
}

function curvedRoof(parent, mat, borderMat, x, y, z, radius, height, sides = 4, aspect = 1, ridge = 0, detailed = false) {
  const positions = [];
  const indices = [];
  const tracks = [];
  const flow=[];
  const spin = Math.PI / sides;
  const alongSide=detailed?6:5;
  const divisions = sides*alongSide;
  const courses=detailed ? [0,.13,.31,.51,.67,.84,1] : [0,.19,.38,.59,.80,1];
  const rows=courses.length-1;
  const hips=Array.from({length:sides},()=>[]);
  const metresAround=[];
  const metresUp=new Float32Array(divisions+1);
  const previous=[];
  for (let row = 0; row <= rows; row++) {
    for (let i = 0; i <= divisions; i++) {
      const side = Math.min(sides - 1, Math.floor(i / alongSide));
      const t = (i - side * alongSide) / alongSide;
      const a = side * TAU / sides + spin;
      const b = (side + 1) * TAU / sides + spin;
      const progress=courses[row];
      const r = T.MathUtils.lerp(1, .035, progress);
      const curl = (Math.abs(t - .5)*2)**4 * Math.min(.34,.57/height) * (1-progress)**3;
      const slope = ridge > 0 && sides === 4 ? T.MathUtils.smoothstep(progress,0,.80) : progress;
      const run = T.MathUtils.lerp(radius,radius*.035+ridge*.965,slope);
      const pitch = .58*progress**1.40+.42*progress**2.25;
      const pt = new T.Vector3(x + run*T.MathUtils.lerp(Math.cos(a),Math.cos(b),t),
        y + height * (pitch + curl),
        z + radius * r * T.MathUtils.lerp(Math.sin(a), Math.sin(b), t) * aspect);
      positions.push(...pt.toArray());
      if (row===0) {
        metresAround[i]=i ? metresAround[i-1]+pt.distanceTo(tracks[i-1]) : 0;
        tracks.push(pt);
      } else {
        metresUp[i]+=pt.distanceTo(previous[i]);
      }
      previous[i]=pt;
      flow.push(metresAround[i],metresUp[i]);
      if (i%alongSide===0 && i<divisions) hips[side].push(pt);
      if (row < rows && i < divisions) {
        const index = row * (divisions + 1) + i;
        indices.push(index, index + divisions + 1, index + 1, index + 1, index + divisions + 1, index + divisions + 2);
      }
    }
  }
  const ridgeTop=positions.length/3;
  positions.push(x,y+height,z);
  flow.push(metresAround[divisions]*.5,metresUp[0]);
  const innerRow=rows*(divisions+1);
  for (let i=0;i<divisions;i++) indices.push(ridgeTop,innerRow+i+1,innerRow+i);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('tileFlow',new T.Float32BufferAttribute(flow,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  mesh(parent, geometry, mat);
  const eave=Math.min(.123,Math.max(.047,radius*.016));
  mesh(parent,new T.TubeGeometry(new T.CatmullRomCurve3(tracks.slice(0,-1),true),divisions,eave,5,true),borderMat);
  for (const hip of hips) {
    const guide=hip.map(point=>point.clone().add(new T.Vector3(0,eave*.75,0)));
    const terminal=guide[0].clone().lerp(guide[1],-.19);
    terminal.y+=eave*1.45;
    guide.unshift(terminal);
    mesh(parent,new T.TubeGeometry(new T.CatmullRomCurve3(guide),rows+2,eave*.81,4),borderMat);
    if (detailed) {
      const scroll=terminal.clone().lerp(guide[1],-.12);
      scroll.y+=eave*1.23;
      link(parent,borderMat,terminal.toArray(),scroll.toArray(),eave*.85,eave*.43,5);
    }
  }
  if (ridge>0 && sides===4) {
    for (const edge of [-1,1]) {
      const run=(radius*.035+ridge*.965)*Math.cos(spin);
      const tip=x+edge*(run+eave*1.6);
      link(parent,borderMat,[x,y+height+eave*.45,z],[x+edge*run,y+height+eave*.45,z],eave*1.42,eave,6);
      link(parent,borderMat,[x+edge*(run-eave),y+height+eave*.45,z],[tip,y+height+eave*2.35,z],eave*1.22,eave*.79,6);
      link(parent,borderMat,[tip,y+height+eave*2.35,z],[tip-edge*eave*.93,y+height+eave*3.15,z],eave*.84,eave*.34,5);
    }
  }
}

function eaveJoinery(frame,palette,width,depth,y) {
  const front=depth*.43, side=width*.46;
  const rafter=(...dimensions)=>ornament(box(frame,palette.timber,...dimensions));
  for (const sign of [-1,1]) {
    box(frame,palette.ridge,0,y-.32,sign*front,width+.16,.075,.25);
    box(frame,palette.ridge,sign*side,y-.32,0,.25,.075,depth);
    const across=Math.min(40,Math.ceil(width/.62)), along=Math.min(28,Math.ceil(depth/.62));
    for (let i=0;i<across;i++) {
      const x=((i+.5)/across-.5)*width*1.11;
      rafter(x,y-.085,sign*depth*.54,.071,.11,depth*.23);
    }
    for (let i=0;i<along;i++) {
      const z=((i+.5)/along-.5)*depth*1.08;
      rafter(sign*width*.53,y-.085,z,width*.22,.11,.071);
    }
  }
}

function gableBoards(frame,palette,width,depth,y,rise,ridge) {
  const run=ridge*Math.SQRT1_2*.965+width*.88*.035*Math.SQRT1_2;
  const half=depth*.235, floor=y+rise*.40, peak=y+rise*.96;
  const shape=new T.Shape();
  shape.moveTo(-half,0); shape.lineTo(half,0); shape.lineTo(0,peak-floor); shape.closePath();
  for (const sign of [-1,1]) {
    const panel=mesh(frame,new T.ExtrudeGeometry(shape,{depth:.12,bevelEnabled:false}),palette.timber,
      sign*(run-.08),floor,0);
    panel.rotation.y=sign*Math.PI/2;
    for (const side of [-1,1]) {
      link(frame,palette.ridge,[sign*(run+.025),floor,side*half],[sign*(run+.025),peak,0],.078,.055,4);
    }
  }
}

export function shorePlaque(parent, label, y, z, width) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ink = canvas.getContext('2d');
  ink.fillStyle = '#292924';
  ink.fillRect(0,0,256,64);
  ink.strokeStyle = '#baa580';
  ink.lineWidth = 2;
  ink.strokeRect(4,4,248,56);
  ink.fillStyle = '#e4d5b8';
  ink.font = '32px KaiTi, STKaiti, serif';
  ink.textAlign = 'center';
  ink.textBaseline = 'middle';
  ink.fillText(label,128,33);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const material = new T.MeshBasicMaterial({ map });
  material.userData.ownedMap = map;
  mesh(parent,new T.PlaneGeometry(width,width*.25),material,0,y,z);
}

export function shorePavilion(parent,palette,{x=0,z=0,width,depth,eaves,rise,corners=4,bays=1,double=false,ridge=0,label,
  stele=false,hall=false,temple=false,passage=false,doors,elevation}) {
  const frame = new T.Group();
  frame.position.set(x,0,z);
  parent.add(frame);
  const base = .20;
  if (corners===4) {
    if (elevation) stoneFooting(parent,palette.stone,elevation,{x,z,width:width+.62,depth:depth+.62,top:-.12});
    box(frame,palette.stone,0,-.035,0,width+.62,.23,depth+.62);
    box(frame,palette.stoneLight,0,.155,0,width+.76,.13,depth+.76).userData.footing=true;
    const column=Math.min(.24,Math.max(.102,width/bays*.043,eaves*.038));
    const post=i=>(i/bays-.5)*width*.92;
    for (const front of [-1,1]) {
      for (let i=0;i<=bays;i++) {
        const px = post(i);
        const pz = front*depth*.43;
        link(frame,palette.timber,[px,base,pz],[px,eaves,pz],column,column*.86,8);
        pillarBase(frame,palette,px,pz,base,column);
        box(frame,palette.ridge,px,eaves-.22,pz,.40,.14,.29);
      }
      box(frame,palette.timber,0,eaves-.18,front*depth*.43,width+.1,.19,.22);
      for (let i=0;i<bays;i++) {
        const seat=!hall&&!passage&&front<0&&(!stele||bays>1);
        pavilionBay(frame,palette,[post(i),front*depth*.43],[post(i+1),front*depth*.43],eaves,column,seat);
      }
    }
    for (const side of [-1,1]) {
      box(frame,palette.timber,side*width*.46,eaves-.18,0,.21,.19,depth);
      pavilionBay(frame,palette,[side*width*.46,-side*depth*.43],[side*width*.46,side*depth*.43],
        eaves,column,!passage&&(!hall||depth>6.5)&&side<0);
    }
    eaveJoinery(frame,palette,width,depth,eaves);
  } else {
    const radius = width*.43;
    if (elevation) {
      const footing=stoneFooting(parent,palette.stone,elevation,{x,z,width:2*(radius+.32),top:.07,corners});
      if (stele && passage) footing.rotation.y=0;
    }
    const deck=mesh(frame,new T.CylinderGeometry(radius+.39,radius+.44,.17,corners),palette.stoneLight,0,.135,0);
    deck.rotation.y=stele && passage ? 0 : Math.PI/corners;
    deck.userData.footing=true;
    const column=Math.max(.107,width*.024);
    for (let i=0;i<corners;i++) {
      const a = Math.PI*2*(i+.5)/corners;
      const px = Math.cos(a)*radius, pz = Math.sin(a)*radius;
      link(frame,palette.timber,[px,base,pz],[px,eaves,pz],column,column*.86,8);
      pillarBase(frame,palette,px,pz,base,column);
      const next = a+Math.PI*2/corners;
      const nextX=Math.cos(next)*radius, nextZ=Math.sin(next)*radius;
      link(frame,palette.timber,[px,eaves-.18,pz],[nextX,eaves-.18,nextZ],.12,.12,4);
      pavilionBay(frame,palette,[px,pz],[nextX,nextZ],eaves,column,!passage&&i%2===0);
      for (const t of [.22,.50,.78]) {
        const rx=T.MathUtils.lerp(px,nextX,t), rz=T.MathUtils.lerp(pz,nextZ,t);
        const end=[rx*1.23,eaves-.02,rz*1.23];
        ornament(link(frame,palette.timber,[rx*.91,eaves-.13,rz*.91],end,.045,.040,4));
      }
    }
  }
  const topRadius = width*(corners===4?.88:.68);
  const aspect = depth/width;
  if (hall) {
    wallSkirt(frame,palette,width*.92,depth*.80,.04,temple?.21:.11);
    if (temple) {
      box(frame,palette.stone,0,-.105,0,width+.76,.12,depth+.76);
      box(frame,palette.stoneLight,0,-.044,0,width+.66,.052,depth+.66);
      box(frame,palette.stoneLight,0,.074,0,width+.66,.056,depth+.66);
    }
    if (doors) {
      for (const sign of [-1,1]) {
        const face=new T.Group();
        face.rotation.y=sign<0 ? Math.PI : 0;
        frame.add(face);
        if (doors.includes(sign)) hallFront(face,palette,{width,depth,height:eaves,bays,openDoor:true});
        else gardenWall(face,palette,{width:width*.90,height:eaves-.36,depth:.30,y:.17,z:depth*.30,roof:false});
      }
    } else {
      hallFront(frame,palette,{width,depth,height:eaves,bays,temple});
      gardenWall(frame,palette,{width:width*.90,height:eaves-.36,depth:.30,y:.17,z:-depth*.385,roof:false,temple});
    }
    for (const side of [-1,1]) {
      gardenWall(frame,palette,{width:depth*(doors?.60:.685),height:eaves-.36,depth:.32,x:side*width*.451,y:.17,z:doors?0:-depth*.043,
        angle:side*Math.PI/2,roof:false,temple});
    }
  }
  const firstRoof=frame.children.length;
  const lowerRise=double?rise*.63:rise, lowerRidge=double?ridge*.72:ridge;
  curvedRoof(frame,palette.roof,palette.ridge,0,eaves,0,topRadius,lowerRise,corners,aspect,lowerRidge,true);
  if (ridge>0 && width>6) gableBoards(frame,palette,width,depth,eaves,lowerRise,lowerRidge);
  if (double) {
    const drum=width*.63, high=eaves+rise*.52;
    const lantern=(parent,x,z,span)=>{
      box(parent,palette.paper,x,high,z,span*.74,rise*.167,.058);
      const outward=Math.sign(z)*.034;
      for (const j of [-1,0,1]) ornament(box(parent,palette.timber,x+j*span*.20,high,z+outward,.075,rise*.179,.054));
    };
    if (corners===4) {
      box(frame,palette.timber,0,high,0,drum,rise*.30,depth*.48);
      const count=Math.min(bays,5), span=drum/count;
      for (const side of [-1,1]) for (let i=0;i<count;i++) {
        lantern(frame,(i+.5-count/2)*span,side*(depth*.24+.027),span);
      }
    } else {
      const radius=width*.29, face=radius*Math.cos(Math.PI/corners);
      mesh(frame,new T.CylinderGeometry(radius,radius,rise*.30,corners),palette.timber,0,high,0)
        .rotation.y=Math.PI/corners;
      for (let i=0;i<corners;i++) {
        const panel=new T.Group();
        panel.rotation.y=i*TAU/corners;
        frame.add(panel);
        lantern(panel,0,face+.031,radius*2*Math.sin(Math.PI/corners));
      }
    }
    const upperRun=ridge*.79;
    curvedRoof(frame,palette.roof,palette.ridge,0,eaves+rise*.68,0,topRadius*.74,rise*.72,corners,aspect,upperRun,true);
    if (ridge>0 && width>6) gableBoards(frame,palette,width*.74,depth*.74,eaves+rise*.68,rise*.72,upperRun);
  }
  if (ridge===0) {
    const top=eaves+rise*(double?1.40:1);
    const finial=Math.max(.093,width*.025);
    mesh(frame,new T.CylinderGeometry(finial*.73,finial*1.45,finial*.66,8),palette.ridge,0,top+finial*.27,0);
    mesh(frame,new T.SphereGeometry(finial,9,6).scale(.81,1.02,.81),palette.ridge,0,top+finial*.98,0);
    mesh(frame,new T.ConeGeometry(finial*.44,finial*.90,8),palette.ridge,0,top+finial*2.14,0);
  }
  const inscription=stele && passage ? new T.Group() : frame;
  if (inscription!==frame) {
    inscription.rotation.y=-Math.PI/corners;
    frame.add(inscription);
  }
  if (stele) {
    box(inscription,palette.stoneLight,0,1.37,0,.85,2.1,.25);
    box(inscription,palette.stone,0,.23,0,1.32,.16,.72);
    box(inscription,palette.stoneLight,0,.34,0,1.18,.09,.63);
    box(inscription,palette.stone,0,.43,0,.98,.13,.46);
    box(inscription,palette.stoneLight,0,.53,0,1.15,.10,.55);
    box(inscription,palette.stoneLight,0,2.44,0,.98,.27,.33);
    mesh(inscription,new T.SphereGeometry(.39,8,5).scale(1,.33,.45),palette.stoneLight,0,2.58,0);
  }
  {
    const xRadius=corners===4 ? width/2+.38 : width*.43;
    const zRadius=corners===4 ? depth/2+.38 : width*.43;
    auditBuilding(frame,stele && label ? `${label}碑亭` : label??parent.userData.structure,.22,xRadius,zRadius,
      frame.children.slice(firstRoof),frame.children.slice(0,firstRoof));
  }
  if (label) shorePlaque(inscription,label,stele?2.02:eaves-.39,stele?.132:depth*.45+.035,stele?.76:Math.min(3.85,width*.63));
}

function terracePost(root,palette,x,z) {
  box(root,palette.stone,x,.21,z,.32,.13,.32);
  box(root,palette.stoneLight,x,.50,z,.22,.58,.22);
  box(root,palette.stoneLight,x,.82,z,.30,.09,.30);
  mesh(root,new T.CylinderGeometry(.058,.107,.12,8),palette.stoneLight,x,.92,z);
}

function connectShore(parent,palette,elevation,site,base,pavedDecks) {
  const [x,z]=site.position, [lx,lz]=shoreLandings[site.id];
  const length=Math.hypot(lx-x,lz-z);
  const at=(t,height)=>[T.MathUtils.lerp(x,lx,t),height,T.MathUtils.lerp(z,lz,t)];
  const long=site.id==='xiying';
  const start=meters(long?2.93:3.23)/length;
  const landing=Math.max(start+.05,1-meters(long?3.2:1.35)/length);
  const landHeight=elevation(lx,lz)+roadGroundOffset;
  const deck=base+meters(.22);
  const [ax,,az]=at(landing,0);
  const approach=long ? [at(landing-meters(1.04)/length,deck+meters(.22))] : [];
  stoneWalk(parent,palette,elevation,[at(start,deck),at((start+landing)/2,deck+meters(long?.14:.04)),...approach,
    at(landing,Math.max(deck+meters(long?.22:0),landHeight+meters(.14),elevation(ax,az)+meters(.17))),at(1,landHeight)],
  {name:long?'双投桥':'集贤亭 · 连岸石栈道',width:long?2.80:2.45,
    stairs:long,abutment:long,landings:[false,true],pavedDecks});
}

function shoreBuildings(parent,palette,chapter,elevation,pavedDecks) {
  const sites = new Map();
  const modern=chapter.id==='today';
  const available=modern ? [...tenScenes.filter(site=>['moon','broken','su-stele'].includes(site.id)),...shoreDetails.slice(0,2)] : shoreLandmarksAt(chapter.id);
  for (const site of available) {
    const [x,z] = site.position;
    const root = new T.Group();
    root.userData.structure=site.name;
    const y = site.id==='su-stele' ? suDeckHeight+meters(modern ? .25 : 0) : Math.max(meters(.59),elevation(x,z));
    root.position.set(x,y,z);
    root.scale.setScalar(meters(1));
    parent.add(root);
    const deck = (width,depth,px=0,pz=0) => {
      stoneFooting(root,palette.stone,elevation,{x:px,z:pz,width,depth,top:.015});
      box(root,palette.stone,px,.055,pz,width+.03,.10,depth+.03);
      box(root,palette.stoneLight,px,.108,pz,width+.14,.075,depth+.14).userData.footing=true;
    };
    if (site.id==='moon') {
      const edge=modern?18.4:14.2;
      const west=modern?moonTerrace.left+.6:-edge;
      deck(modern?moonTerrace.right-moonTerrace.left:30,15,modern?(moonTerrace.right+moonTerrace.left)/2:0,2.8);
      if (modern) terraceSlabs(root);
      shorePavilion(root,palette,{x:-1.5,z:1.0,width:15,depth:9.6,eaves:4.69,rise:4.36,bays:3,double:true,ridge:4.7,label:'平湖秋月',hall:true});
      shorePavilion(root,palette,{x:modern?12.8:9.5,z:3.4,width:3.9,depth:3.9,eaves:3.61,rise:1.73,stele:true,label:'平湖秋月'});
      shorePavilion(root,palette,{x:modern?-16.8:-12.5,z:modern?3.6:1.8,width:5,depth:3.1,eaves:3.2,rise:1.41,bays:3,ridge:1.02,label:'月波亭'});
      for (const at of [west,edge]) {
        box(root,palette.stone,at,.164,2.8,.25,.026,14.9);
        box(root,palette.stoneLight,at,.74,2.8,.21,.12,14.55);
        box(root,palette.stoneLight,at,.34,2.8,.16,.085,14.55);
        for (let i=0;i<8;i++) terracePost(root,palette,at,10-i*2.05);
      }
      for (const [left,right] of [[west,1.8],[6.2,edge]]) {
        const mid=(left+right)*.5;
        box(root,palette.stone,mid,.164,9.65,right-left,.026,.27);
        box(root,palette.stoneLight,mid,.74,10,right-left,.12,.21);
        box(root,palette.stoneLight,mid,.34,10,right-left,.085,.16);
        const bays=Math.ceil((right-left)/2.1);
        terracePost(root,palette,left>0 ? left : right,10);
        for (let i=1;i<bays;i++) terracePost(root,palette,T.MathUtils.lerp(left,right,i/bays),10);
      }
      for (let i=0;i<5;i++) stoneFooting(root,palette.stoneLight,elevation,
        {x:4,z:10.43+i*.36,width:4.32,depth:.40,top:.17-i*.155}).userData.footing=true;
      if (!modern) {
        for (const px of [-8.25,.15,8.4]) box(root,palette.brick,px,.156,7.68,.091,.02,3.89);
        box(root,palette.brick,0,.156,8.9,28.12,.02,.11);
      }
    } else if (site.id==='broken') {
      deck(modern?13.8:14,modern?14.6:10,modern?-.4:3,modern?-4.2:-1.3);
      shorePavilion(root,palette,{width:3.65,depth:3.65,eaves:3.18,rise:1.42,corners:6,stele:true,label:'断桥残雪'});
      shorePavilion(root,palette,{x:modern?-.6:7.6,z:modern?-8.0:-2,width:7.5,depth:4.3,eaves:3.1,rise:1.45,bays:3,ridge:1.58,label:'云水光中'});
    } else if (site.id==='su-stele') {
      root.rotation.y = .30;
      shorePavilion(root,palette,{width:3.49,depth:3.49,eaves:3.26,rise:1.51,stele:true,label:'苏堤春晓',elevation});
    } else if (site.id==='jixian') {
      const [lx,lz]=shoreLandings.jixian;
      root.rotation.y=Math.atan2(lx-x,lz-z);
      shorePavilion(root,palette,{width:6.72,depth:5.7,eaves:3.24,rise:1.57,bays:2,double:true,ridge:1.60,label:'集贤亭',elevation});
      connectShore(parent,palette,elevation,site,y,pavedDecks);
    } else {
      const [lx,lz]=shoreLandings.xiying;
      root.rotation.y=Math.atan2(lx-x,lz-z);
      shorePavilion(root,palette,{width:6.45,depth:6.45,eaves:3.26,rise:1.73,corners:8,double:true,label:'夕影亭',elevation});
      connectShore(parent,palette,elevation,site,y,pavedDecks);
    }
    batchMasonry(root);
    sites.set(site.id,{...site,base:y});
  }
  return sites;
}

function pavilion(parent, x, y, z, palette, style, elevation) {
  const root = new T.Group();
  root.userData.structure='湖心亭';
  root.position.set(x,y,z);
  parent.add(root);
  root.scale.setScalar(meters(style === 'ming' ? 3.65 : style === 'decline' ? 2.58 : 4.22));
  stoneFooting(root,palette.stone,elevation,{width:2.45,depth:1.87,top:-.045});
  box(root, palette.stone, 0, .06, 0, 2.45, .25, 1.87);
  box(root, palette.stoneLight, 0, .14, 0, 2.12, .16, 1.69).userData.footing=true;
  const joinery=new T.Group();
  joinery.scale.setScalar(.27);
  root.add(joinery);
  const pillars = [-.92, 0, .92];
  for (const px of pillars) for (const pz of [-.66, .66]) {
    if (px === 0 && pz > 0) continue;
    link(root, palette.timber, [px, .2, pz], [px, 1.53, pz], .061, .054);
    pillarBase(joinery,palette,px/.27,pz/.27,.20/.27,.061/.27);
  }
  if (style === 'decline') {
    box(root, palette.timber, .29,.75,-.64,1.34,1.05,.12);
    box(root, palette.timber, -.9,.8,0,.11,1.15,1.33);
    const surviving = new T.Group();
    surviving.position.set(-.19,0,0);
    surviving.scale.x = .81;
    root.add(surviving);
    curvedRoof(surviving, palette.roof, palette.ridge, 0, 1.49, 0, 1.62, .51, 4, .82);
    batchMasonry(root);
    return root;
  }
  for (const pz of [-.68, .68]) {
    box(root, palette.timber, 0, 1.46, pz, 2.05, .12, .12);
    box(root, palette.timber, 0, .63, pz, 1.9, .046, .052);
    if (style === 'ming') {
      for (const px of [-.58, .58]) link(root, palette.timber, [px,1.81,pz*.75],[px,2.42,pz*.75],.038,.038,6);
    }
  }
  for (const sign of [-1,1]) {
    pavilionBay(joinery,palette,[sign*.92/.27,-.66/.27],[sign*.92/.27,.66/.27],1.53/.27,.20,sign<0,.20/.27);
    pavilionBay(joinery,palette,[sign*.92/.27,-.66/.27],[0,-.66/.27],1.53/.27,.20,true,.20/.27);
  }
  const beforeRoof=root.children.length;
  curvedRoof(root, palette.roof, palette.ridge, 0, 1.55, 0, 1.93, .58, 4, .79,.49,true);
  curvedRoof(root, palette.roof, palette.ridge, 0, style === 'ming' ? 2.26 : 1.99, 0, 1.42, .59, 4, .8,.39,true);
  box(root, palette.ridge, 0, style === 'ming' ? 2.84 : 2.59, 0, .78, .075, .13);
  if (siteAudit(root)) auditBuilding(root,root.userData.structure,.22,1.20,.92,
    root.children.slice(beforeRoof),root.children.slice(1,beforeRoof));
  batchMasonry(root);
  return root;
}

function tower(parent, x, y, z, palette, style, elevation) {
  const root = new T.Group();
  root.userData.structure=style.startsWith('bao-')?'保俶塔':'雷峰塔';
  root.position.set(x, y, z);
  parent.add(root);
  const slender = style.startsWith('bao-');
  const modern = style === 'modern';
  const core = style === 'brick-core' || style === 'bao-current';
  const early = style === 'early' || style === 'bao-early';
  const levels = style === 'bao-early' ? 9 : style === 'early' || slender ? 7 : 5;
  const dimensions = modern ? structureMeters.modernLeifeng : style === 'bao-current' ? structureMeters.modernBaochu
    : slender ? { height:49, spire:5.5, bodyWidth:7.8 }
    : { ...structureMeters.historicLeifeng, height:style === 'early' ? 61 : core ? 39 : 50 };
  const radiusOf = diameter => diameter / (2 * Math.cos(Math.PI / 8));
  const width = radiusOf(dimensions.bodyWidth);
  const baseY = modern ? 9.7 : slender ? 1.0 : 2.6;
  const spire = modern ? 16.1 : dimensions.spire ?? (core ? 0 : 5.2);
  const bodyHeight = (dimensions.height - baseY - .04 - spire) / levels;
  const baseWidth = radiusOf(dimensions.baseWidth ?? dimensions.bodyWidth * 1.28);
  const apron=baseWidth*Math.cos(Math.PI/8)*2;
  root.scale.setScalar(meters(1));
  if (style === 'ruins') {
    stoneFooting(root,palette.stone,elevation,{width:apron,top:.12,corners:8});
    mesh(root, new T.CylinderGeometry(baseWidth*.96,baseWidth,1.9,8),palette.stone,0,.16,0);
    const rng = randomizer(120);
    for (let i = 0; i < 26; i++) {
      const a = rng() * TAU;
      const r = Math.sqrt(rng()) * width * .97;
      const piece = box(root,i % 3 ? palette.brick : palette.stone,Math.cos(a)*r,1.15+rng()*1.55,Math.sin(a)*r,1.1+rng()*2.3,1.1+rng()*2.2,1+rng()*1.7);
      piece.rotation.set(rng() * .3, rng() * TAU, rng() * .35);
    }
    batchMasonry(root);
    return root;
  }
  const bottom=Math.min(-.38,foundationGrade(root,elevation,0,0,apron,apron).low-.40);
  const bronze=modern ? architectureMaterial(0x8c7954,'roof-tile',{side:T.DoubleSide}) : palette.roof;
  if (modern) {
    // The proxy stays available to the ground walker after the GLB loads.
    const decks=new T.Group();
    root.add(decks);
    const rise=baseY/2;
    box(decks,palette.stone,0,(rise+bottom)/2,0,68,rise-bottom,68).userData.footing=true;
    const radius=22/Math.cos(Math.PI/6);
    const upper=mesh(decks,new T.CylinderGeometry(radius,radius,rise,6),palette.stone,0,1.5*rise,0);
    upper.rotation.y=Math.PI/6;
    upper.userData.footing=true;
    function guard(x,z,y,ex,ez,ey) {
      const run=Math.hypot(ex-x,ez-z);
      const bar=box(decks,palette.stoneLight,(x+ex)/2,(y+ey)/2+.58,(z+ez)/2,.22,1.16,Math.hypot(run,y-ey));
      bar.rotation.set(Math.atan2(y-ey,run),Math.atan2(ex-x,ez-z),0,'YXZ');
    }
    for (const [a,b,h,w] of stairs.landings) {
      box(decks,palette.stone,0,h-.48,(a+b)/2,w,.96,b-a).userData.footing=true;
      if (a<47) {
        for (const side of [-3.7,3.7]) guard(side,a,h,side,b,h);
        continue;
      }
      for (const sign of [-1,1]) {
        const edge=sign*(w/2-.23);
        guard(edge,a+.2,h,edge,b-.2,h);
        for (const d of [a+.2,b-.2]) guard(edge,d,h,sign*3.7,d,h);
      }
    }
    for (const [x,z,y,ex,ez,ey,n,w] of stairs.flights) {
      const run=Math.hypot(ex-x,ez-z),yaw=Math.atan2(ex-x,ez-z);
      const rx=Math.cos(yaw),rz=-Math.sin(yaw);
      for (let i=0;i<n;i++) {
        const t=(i+.5)/n,top=T.MathUtils.lerp(y,ey,i/n);
        const h=z<44 ? top-ey : 1.1;
        const tread=box(decks,palette.stoneLight,x+t*(ex-x),top-h/2,z+t*(ez-z),w,h,run/n);
        tread.rotation.y=yaw;
        tread.userData.footing=true;
      }
      for (const side of [-1,1]) {
        const d=side*(w/2-.1);
        if (!x || rz*d>0) guard(x+rx*d,z+rz*d,y,ex+rx*d,ez+rz*d,ey);
      }
      if (x) {
        const sign=Math.sign(x);
        box(decks,palette.stone,sign*11,y-rise/2,z,3,rise,w).userData.footing=true;
        guard(x,25.7,y,sign*12.4,25.7,y);
        guard(sign*12.4,25.7,y,sign*12.4,21.6,y);
      }
    }
    for (const [sides,d,y] of [[4,33.6,rise],[6,21.6,baseY]]) {
      const end=d*Math.tan(Math.PI/sides);
      for (let k=0;k<sides;k++) {
        const angle=k*TAU/sides,c=Math.cos(angle),s=Math.sin(angle);
        const gaps=sides===4 ? [[-end,-3.7],[3.7,end]] : [[-9.5,9.5]];
        for (const [l,r] of k ? [[-end,end]] : gaps) {
          const mid=(l+r)/2;
          box(decks,palette.stoneLight,c*mid+s*d,y+.58,c*d-s*mid,r-l,1.16,.24).rotation.y=angle;
        }
      }
    }
  } else {
    const platform=mesh(root,new T.CylinderGeometry(baseWidth*.98,baseWidth,baseY-bottom,8),palette.stone,0,(baseY+bottom)/2,0);
    platform.rotation.y=Math.PI/8;
    platform.userData.footing=true;
  }
  const tierParts=root.children.length;
  let y0 = baseY + .04;
  let radius;
  const octagon=Math.cos(Math.PI/8);
  const tier=i=>{
    const t=i/(levels-1);
    return width*(slender ? 1-.63*t**1.23 : 1-.28*t-.035*t*t);
  };
  for (let i = 0; i < levels; i++) {
    radius=tier(i);
    const coreRadius=radius*(modern ? .82 : 1);
    const topRadius=modern ? coreRadius*.96 : Math.min(coreRadius*.975,tier(Math.min(i+1,levels-1))*1.015);
    const body=mesh(root,new T.CylinderGeometry(topRadius,coreRadius,bodyHeight,8),
      core?palette.brick:palette.timber,0,y0+bodyHeight*.5,0);
    body.rotation.y=Math.PI/8;
    const sill=mesh(root,new T.CylinderGeometry(radius*1.10,radius*1.135,bodyHeight*(slender?.058:.085),8),
      palette.stone,0,y0+.035,0);
    sill.rotation.y=Math.PI/8;
    for (let side = 0; side < 8; side++) {
      const a = side * Math.PI / 4;
      const face=(offset,y,surface)=>[Math.sin(a)*surface+Math.cos(a)*offset,y,Math.cos(a)*surface-Math.sin(a)*offset];
      if (!slender || side%2===0) {
        const mid=slender?.58:.42;
        const inset=T.MathUtils.lerp(coreRadius,topRadius,mid)*octagon+.032;
        const w=radius*(slender?.19:.34), h=bodyHeight*(slender?.17:.44);
        const facade=new T.Group();
        facade.position.set(...face(0,y0+bodyHeight*mid,inset));
        facade.rotation.set(-Math.atan2((coreRadius-topRadius)*octagon,bodyHeight),a,0,'YXZ');
        root.add(facade);
        const trim=slender?palette.stone:palette.templeTimber;
        box(facade,core?palette.recess:palette.paper,0,0,.018,w,h,.12);
        for (const sign of [-1,1]) {
          box(facade,trim,sign*w*.56,0,.082,w*.14,h,.14);
          box(facade,trim,0,sign*h*.51,.10,w*1.31,h*.125,.19);
        }
        if (!core) {
          for (const at of [-.25,0,.25]) box(facade,trim,w*at,0,.109,.077,h,.11);
          box(facade,trim,0,-h*.22,.118,w,.11,.11);
        }
      }
      if (modern) {
        const terrace=radius*1.08*octagon;
        const roofY=y0+bodyHeight*.69;
        for (const offset of [-.32,.32]) {
          link(root,palette.timber,face(radius*offset,y0+.34,terrace-.40),face(radius*offset,roofY+.42,terrace-.40),.225,.19,8);
          box(root,palette.timber,...face(radius*offset,roofY+.12,terrace-.40),.64,.28,.54).rotation.y=a;
        }
        const halfSide=terrace*Math.tan(Math.PI/8);
        for (let post=0;post<6;post++) {
          const position=face(halfSide*(post/3-1),y0+.76,terrace);
          box(root,palette.stoneLight,...position,.19,1.09,.19);
        }
        const rail=box(root,palette.stoneLight,...face(0,y0+1.32,terrace),halfSide*2+.075,.16,.20);
        rail.rotation.y=a;
        box(root,palette.stone,...face(0,y0+.38,terrace),halfSide*2,.13,.23).rotation.y=a;
      }
    }
    if (core) {
      const belt=mesh(root,new T.CylinderGeometry(topRadius*1.06,topRadius*1.13,slender?.37:.9,8),
        slender?palette.brick:palette.darkerStone,0,y0+bodyHeight-(slender?.16:.45),0);
      belt.rotation.y=Math.PI/8;
      const drip=mesh(root,new T.CylinderGeometry(topRadius*1.11,topRadius*1.17,slender?.095:.19,8),
        palette.stone,0,y0+bodyHeight-(slender?.069:.21),0);
      drip.rotation.y=Math.PI/8;
    } else {
      curvedRoof(root,bronze,palette.ridge,0,y0+bodyHeight*(modern?.69:.88),0,radius*(modern?1.38:1.51),
        Math.min(bodyHeight*.43,radius*(early?.45:.49)),8);
      if (modern) for (let side=0;side<8;side++) {
        const a=(side+.5)*TAU/8, rim=radius*1.36, roofY=y0+bodyHeight*.69;
        const x=Math.cos(a)*rim, z=Math.sin(a)*rim;
        ornament(link(root,palette.brass,[x,roofY+.33,z],[x,roofY-.07,z],.021,.021,4));
        ornament(mesh(root,new T.CylinderGeometry(.062,.13,.17,6),palette.brass,x,roofY-.13,z));
      }
    }
    y0 += bodyHeight;
  }
  if (spire) {
    link(root,palette.darkerStone,[0,y0,0],[0,y0+spire,0],radius*.25,.08,8);
    for (let i = 0; i < 5; i++) {
      const r = radius * (.30 - i*.043);
      mesh(root,new T.CylinderGeometry(r*.55,r,Math.min(r*.68,.72),8),
        modern?palette.brass:palette.darkerStone,0,y0+spire*(.25+i*.123),0);
    }
  }
  if (siteAudit(root)) {
    // The plinth meets the ground and the tower body has a separate envelope.
    auditBuilding(root,root.userData.structure,0,apron*.36,apron*.36,root.children.slice(tierParts),[]);
  }
  if (modern || style==='bao-current') {
    replaceShell(root,modern?0:1,modern?'pagoda_leifeng':'pagoda_baochu');

  }
  batchMasonry(root);
  return root;
}

function shoreline(modern) {
  return new T.CatmullRomCurve3((modern?modernCoast:historicShore).map(([x,z])=>new T.Vector3(x,0,z)),true,'centripetal');
}

export function batchTrees(root, trees) {
  const patches = new Map();
  for (const plant of trees.children) {
    const {plantKind} = plant.userData;
    const {x,z} = plant.position;
    // Local batches keep the full-resolution branch network near the viewer.
    const key = [plantKind,Math.floor(x/3),Math.floor(z/3)].join('/');
    if (!patches.has(key)) patches.set(key,[]);
    patches.get(key).push(plant);
  }
  // Merge neighbouring patches only when their original GLB variant matches.
  const groups=new Map();
  for (const patch of patches.values()) {
    const {plantKind}=patch[0].userData;
    const {x,z}=patch[0].position;
    const variant=1+Math.abs(Math.floor(371*Math.fround(x)+913*Math.fround(z)))%variantCount(plantKind);
    const key=[plantKind,variant,Math.floor(x/12),Math.floor(z/12)].join('/');
    if (!groups.has(key)) groups.set(key,{plantKind,variant,plants:[]});
    groups.get(key).plants.push(...patch);
  }
  for (const {plantKind,variant,plants} of groups.values()) {
    const batch = createInkTree(plantKind,plants.length);
    batch.userData.variant=variant;
    for (const [i,plant] of plants.entries()) {
      plant.updateMatrix();
      batch.setMatrixAt(i,plant.matrix);
      batch.setColorAt(i,plant.userData.tint);
    }
    finishPlantBatch(batch,plants.length,meters(1.1));
    root.add(batch);
  }
}

function shoreTrees(root, shore, seed, elevation, clearing,modern) {
  const trees = new T.Group();
  const rng = randomizer(seed);
  for (let i = 0; i < 600; i++) {
    const at = i / 600;
    const point = shore.getPointAt(at);
    const tangent = shore.getTangentAt(at);
    const frontRow = i % 2 === 0;
    const out = meters(frontRow ? 3.2 + rng() * 10.5 : 12.0 + rng() * 22);
    const side = modern && modernBankDistance(point.x+tangent.z*.25,point.z-tangent.x*.25)<0 ? -1 : 1;
    const x = point.x + tangent.z * out * side;
    const z = point.z - tangent.x * out * side;
    if (clearing && Math.hypot(x-clearing[0], z-clearing[2]) < meters(12)) continue;
    const y = elevation(x,z);
    if (y < meters(.20)) continue;
    // Outward normal pointing straight back toward open lake water
    const lakeYaw = Math.atan2(-tangent.z * side, tangent.x * side) + (rng() - .5) * .40;
    let kind, scale, yaw;
    if (frontRow) {
      const r = rng();
      kind = r < .46 ? 'ezShorePterocarya' : r < .84 ? 'ezShoreWillow' : 'ezMaple';
      scale = .96 + rng() * .64;
      yaw = lakeYaw;
    } else {
      const r = rng();
      kind = r < .045 ? 'ezMetasequoia' : r < .48 ? 'ezCamphor' : r < .76 ? 'ezMaple' : r < .84 ? 'ezAsh' : 'ezOsmanthus';
      scale = .90 + rng() * .82;
      yaw = undefined;
    }
    tree(trees,x,y,z,scale,kind,i*19+seed,yaw);
  }
  batchTrees(root, trees);
}

function enclosure(root, palette, x, z) {
  const radius = .57;
  mesh(root, new T.RingGeometry(radius * .66, radius, 16), new T.MeshBasicMaterial({ color: 0x486059, side: T.DoubleSide }), x, .57, z).rotation.x = Math.PI / 2;
  mesh(root, new T.CylinderGeometry(radius, radius * 1.08, .39, 16, 1, true), palette.stone, x, .38, z);
  box(root, palette.timber, x, .27, z + .8, .18, .15, 1.2);
}

export function scenery(chapter, elevation, audit) {
  const root = new T.Group();
  if (audit) root.userData.siteAudit=audit;
  const palette = modelPalette(chapter);
  const state = landmarksAt(chapter.id);
  const rng = randomizer(89);
  const pavedDecks=[];
  const sites = shoreBuildings(root,palette,chapter,elevation,state.modern?pavedDecks:undefined);
  if (chapter.id === 'causeway') {
    const shelter = SHELTER_SPOTS.find(spot => spot.id === 'BLD-SU-001');
    const [x, z] = shelter.pos;
    const pavilion = new T.Group();
    pavilion.userData.structure = shelter.name;
    pavilion.scale.setScalar(meters(1));
    pavilion.position.set(x, elevation(x, z), z);
    root.add(pavilion);
    shorePavilion(pavilion, palette, {
      width: 5.6, depth: 5.6, eaves: 3.3, rise: 1.6, passage: true, elevation,
    });
  }
  const modern=state.modern;
  const shore = shoreline(modern);
  shoreTrees(root, shore, 29, elevation, chapter.position,modern);
  const islandTrees = new T.Group();
  for (let i = 0; i < 165; i++) {
    const a = rng() * TAU;
    const r = Math.sqrt(rng()) * 5.6;
    const plum = chapter.id === 'plum' && i < 16;
    const x = geography.gushan[0] + Math.cos(a)*r;
    const z = geography.gushan[1] + Math.sin(a)*r*.68;
    const y = elevation(x,z);
    if (y <= meters(.35) || chapter.id === 'plum' && Math.hypot(x-chapter.position[0], z-chapter.position[2]) < meters(11)) continue;
    const rim = r > 4.2 && y < meters(4.2);
    const yaw = rim ? Math.atan2(x - geography.gushan[0], z - geography.gushan[1]) + (rng() - .5) * .4 : undefined;
    const kind = plum ? 'plum'
      : rim ? (i % 2 === 0 ? 'ezShorePterocarya' : 'ezShoreWillow')
        : i % 19 === 0 ? 'ezMetasequoia'
          : i % 13 === 0 ? 'ezPine'
            : i % 4 === 0 ? 'ezMaple'
              : i % 3 === 0 ? 'ezOsmanthus' : 'ezCamphor';
    tree(islandTrees,x,y,z,.84+rng()*.86,kind,i+50,yaw);
  }
  batchTrees(root,islandTrees);
  const bridgeAt = (path,center) => {
    let nearest=Infinity, fraction=0;
    for (let i=0;i<=900;i++) {
      const p=path.getPointAt(i/900);
      const squared=(p.x-center[0])**2+(p.z-center[1])**2;
      if (squared<nearest) { nearest=squared; fraction=i/900; }
    }
    return fraction;
  };
  const waterGapAt = (path, nearT, searchSpan = .03) => {
    const samples = 240;
    const t0 = Math.max(0, nearT - searchSpan), t1 = Math.min(1, nearT + searchSpan);
    let inW = false, start = 0, best = null;
    for (let i = 0; i <= samples; i++) {
      const t = T.MathUtils.lerp(t0, t1, i / samples);
      const p = path.getPointAt(t);
      const wet = modernBankDistance(p.x, p.z) < 0;
      if (wet && !inW) { inW = true; start = t; }
      if ((!wet || i === samples) && inW) {
        inW = false;
        const mid = (start + t) * .5;
        if (!best || Math.abs(mid - nearT) < Math.abs(best.mid - nearT)) {
          best = { mid, widthM: (t - start) * path.getLength() * metersPerUnit };
        }
      }
    }
    return best;
  };
  if (state.bai) {
    const stone = state.bai === 'modern-bridge';
    const width=stone?widths.baiModern:widths.bai;
    const bai=roadAlignment(modern?modernPaths.bai:geography.bai,width);
    const baiBridges = modern ? [bridgeAt(bai, [3.861, -31.137]), bridgeAt(bai, bridgeCenters[6])] : stone ? [.96] : [];
    const baiProfiles = modern ? [structureMeters.jindai, {...structureMeters.duan,model:'bridge_duan'}] : undefined;
    causeway(root,bai,width,palette,{
      id:'bai',bridges:baiBridges, length:meters(structureMeters.duan.length), profile:structureMeters.duan, profiles:baiProfiles,
      trees:stone?95:40,seed:54,modern:stone,clearing:chapter.position,elevation,
      surface:modern?'flagstone':'dirt',
    });
  }
  let su;
  let yang;
  if (state.su) {
    const growing = state.su === 'building';
    const path=roadAlignment(modern?modernPaths.su:geography.su,widths.su);
    const suSlots = modern ? bridgeCenters.slice(0,6).map((center, idx)=>{
      const rawT = bridgeAt(path, center);
      const gap = waterGapAt(path, rawT, .025);
      const baseProf = structureMeters.suBridges[idx];
      if (!gap || gap.widthM < 4) return { t: rawT, profile: {...baseProf, deck: suDeckHeight} };
      const span = Math.max(8.4, Math.min(gap.widthM * .72, 12.8));
      const length = Math.max(gap.widthM + 10.5, span + 11.5);
      return { t: gap.mid, profile: { length, width: baseProf.width, span, deck: suDeckHeight } };
    }) : null;
    su = causeway(root,path,widths.su,palette,{
      id:'su',bridges:modern?suSlots.map(s=>s.t):historicSuBridgeFractions,
      length:meters(17), trees:growing?0:145,
      profiles:modern?suSlots.map((s,i)=>({...s.profile,model:'bridge_su'+(i+1)})):structureMeters.suBridges.map(profile=>({...profile,deck:suDeckHeight})), deck:suDeckHeight,
      inks:growing?[0x433f31,0x605a47]:null,
      growing,seed:93,modern:chapter.id==='today',clearing:chapter.position,elevation,
      surface:modern?'flagstone':'dirt',
    });
    if (growing) su.update(0,0);
  }
  if (state.yang === 'trace' || state.yang === 'restored') {
    archedBridge(root, curveThrough(geography.yang), .81, meters(3.3), meters(7.5), palette, false,{},elevation);
  }
  if (state.yang === 'trace') {
    for (const at of [.16, .28, .61, .81]) {
      const p = curveThrough(geography.yang).getPoint(at);
      mound(root, palette.mud, p.x, p.z, meters(8), meters(30), meters(.45), -meters(.18), 23);
    }
  } else if (state.yang) {
    const modern = state.yang === 'restored';
    const path=roadAlignment(state.modern ? modernPaths.yang : modern ? geography.yangModern : geography.yang,widths.yang);
    // Sample actual channel edges instead of placing bridges on dry hills.
    const channels=state.modern ? [[-32.9,5.18],[-18.78,42.82]].map(center=>{
      const gap=waterGapAt(path,bridgeAt(path,center),.012);
      if (!gap) throw new Error('杨公堤桥位缺少水道');
      return {t:gap.mid,profile:{length:gap.widthM+12,width:7.92,span:gap.widthM,
        rise:.48,deck:deckHeight}};
    }) : null;
    yang = causeway(root,path,widths.yang,palette,{
      id:'yang',bridges:channels ? channels.map(c=>c.t) : state.yang === 'building' ? [] : [.16,.29,.44,.59,.72,.86],
      profiles:channels?.map(c=>c.profile),
      length: meters(21), trees: modern ? 40 : 13, seed: 33, modern, growing:state.yang==='building',clearing: chapter.position,elevation,
      surface:state.modern?'gravel':'dirt',
    });
    if (state.yang === 'building') yang.update(.61);
  }
  const leifeng=modern?towerSite:geography.leifeng;
  const baochu=modern?baochuSite:geography.baochu;
  if (state.leifeng) tower(root, leifeng[0], elevation(...leifeng), leifeng[1], palette, state.leifeng,elevation);
  if (state.baochu) tower(root, baochu[0], elevation(...baochu), baochu[1], palette, state.baochu === 'restored' ? 'bao-current' : state.baochu === 'early' ? 'bao-early' : 'bao-old',elevation);
  if (state.center) {
    const center=modern?lakePavilion:geography.center;
    if (!modern) mound(root, palette.earth, ...center, meters(2.3), -meters(.2), 18);
    const y=modern?Math.max(meters(.75),elevation(...center)):meters(2.2);
    pavilion(root, center[0],y,center[1],palette,state.center,elevation);
    if (!modern) tree(root,center[0]-.62,meters(1.67),center[1]+.23,.93,'willow',3);
  }
  if (state.xiaoying && !modern) {
    const [cx,cz,rx,rz] = geography.xiaoying;
    const ring = Array.from({ length: 27 }, (_, i) => {
      const a = i / 26 * TAU;
      return [cx + rx * Math.cos(a), cz + rz * Math.sin(a)];
    });
    embankment(root, curveThrough(ring), 0, 1, meters(10), meters(.75), [palette.earth, palette.sand],{elevation});
    embankment(root, curveThrough([[cx-rx,cz],[cx,cz],[cx+rx,cz]]), 0, 1, meters(7), meters(.75), [palette.earth, palette.sand],{elevation});
    embankment(root, curveThrough([[cx,cz-rz],[cx,cz],[cx,cz+rz]]), 0, 1, meters(7), meters(.75), [palette.earth, palette.sand],{elevation});
    for (let i = 0; i < 5; i++) {
      const [x,z] = ring[i * 5];
      tree(root, x, meters(.72), z, .71, 'broad', i + 87);
    }
    for (const [x,z] of [[cx-1.4,cz+4.9],[cx,cz+5.6],[cx+1.39,cz+5]]) {
      const pillar = new T.Group();
      pillar.userData.structure='古石塔';
      pillar.position.set(x,0,z);
      pillar.scale.setScalar(meters(3.34));
      root.add(pillar);
      stoneFooting(pillar,palette.stone,elevation,{width:.38,top:.09,corners:9});
      mesh(pillar, new T.CylinderGeometry(.12,.19,.36,9), palette.stone, 0, .22, 0);
      ball(pillar, palette.stone, 0, .42, 0, .14,.12,.14);
      mesh(pillar, new T.ConeGeometry(.1,.14,8), palette.stoneLight, 0, .55, 0);
      batchMasonry(pillar);
    }
  }
  if (state.yuan) {
    const [x,z]=modern?ruanIsland:geography.yuan;
    if (!modern) mound(root,palette.earth,...geography.yuan,meters(2.1),-meters(.2),38);
    tree(root,x,modern?elevation(x,z):meters(2.05),z,.86,'broad',308);
  }
  const landscape=modern ? modernGardens(root,palette,sites,elevation,chapter.position,pavedDecks) : null;
  if (chapter.id === 'plum') {
    const [x,,z] = chapter.position;
    const px = x - meters(5.5);
    const pz = z - meters(3.8);
    tree(root, px, Math.max(0,elevation(px,pz)), pz, .69, 'plum', 121);
  }
  if (chapter.id === 'wells') {
    const [x,,z] = chapter.position;
    const inlet = new T.Group();
    inlet.userData.structure='六井引水口';
    const px = x - meters(1.38);
    const pz = z + meters(.66);
    inlet.position.set(px,Math.max(0,elevation(px,pz)),pz);
    inlet.scale.setScalar(meters(1));
    root.add(inlet);
    enclosure(inlet, palette, 0, 0);
    batchMasonry(inlet);
  }
  batchEmbankments(root);
  for (const part of root.children) if (part.userData.staticEmbankment && part.material.name==='road-flagstone') addCurbs(part);
  const treeBatches=[];
  const specimenTrees=[];
  const closeDetails=[];
  root.updateMatrixWorld(true);
  root.traverse(part=>{
    if (part.userData.treeDetail!==undefined) {
      if (part.isInstancedMesh) treeBatches.push(part);
      else specimenTrees.push({part,position:part.getWorldPosition(new T.Vector3())});
    }
    if (!part.userData.closeDetail) return;
    part.geometry.computeBoundingSphere();
    const sphere=part.geometry.boundingSphere.clone().applyMatrix4(part.matrixWorld);
    closeDetails.push({part,sphere});
  });
  const lastView = new T.Vector3(Infinity,Infinity,Infinity);
  const lastProj = new T.Matrix4();
  const proj = new T.Matrix4();
  const frustum = new T.Frustum();
  return {
    root,state,sites,palette,roadNetwork:landscape?.roadNetwork,
    animate(time,camera,reduced) { landscape?.update(time,camera,reduced); },
    updateVegetation(position,camera) {
      const moved = lastView.distanceToSquared(position)>=meters(6.5)**2;
      let projChanged = false;
      if (camera) {
        proj.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
        projChanged = !lastProj.equals(proj);
        if (projChanged) {
          lastProj.copy(proj);
          frustum.setFromProjectionMatrix(proj);
        }
      }
      if (!moved && !projChanged) return;
      if (moved) {
        lastView.copy(position);
        for (const {part,sphere} of closeDetails) part.visible=sphere.distanceToPoint(position)<meters(35);
      }
      for (const batch of treeBatches) {
        const sphere = batch.boundingSphere;
        const wasVisible = batch.visible;
        if (camera) {
          const inFrustum = frustum.intersectsSphere(sphere);
          if (!inFrustum) {
            batch.visible = false;
            continue;
          }
          batch.visible = true;
        }
        if (moved || !wasVisible) {
          const dist = Math.max(0,sphere.center.distanceTo(position)-sphere.radius);
          updateTreeLOD(batch,dist);
          if (batch.castShadow) batch.castShadow = batch.children[0].castShadow = false;
        }
      }
      if (moved) {
        for (const {part,position:anchor} of specimenTrees) {
          if (!part.parent) continue;
          const dist = anchor.distanceTo(position);
          updateTreeLOD(part,dist);
          if (part.castShadow) part.castShadow = part.children[0].castShadow = false;
        }
      }
    },
    update(progress, masonry) {
      if (state.su === 'building') su.update(progress,masonry);
      if (state.yang === 'building') yang.update(.61 + progress * .39);
    },
  };
}
