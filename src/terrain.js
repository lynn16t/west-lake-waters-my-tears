import * as T from 'three';
import { gushanGradingPads, palaceStairs } from './gushan-pads.js';
import { fishPoolDistance, historicBankDistance, modernBankDistance } from './lake-layout.js';
import { fishPlan, gushanInnerPaths, gushanNorthWalk, gushanSouthWalk, jingciSteps, modernCompounds, modernGradingPads, modernWaterWalks, wenlanSteps, xilingBridgePlan } from './modern-plans.js';
import { beishanLink, modernPaths, modernRoads } from './modern-survey.js';
import { roadSections } from './roads.js';
import { meters, metersPerUnit } from './world.js';
import { mesh, pigment } from './scenery.js';
import { terrainMaps } from './surface-maps.js';

// Two independently sourced elevation grids in the same local coordinate frame.
const historicGrid={width:267,height:227,x:-159,z:-129,step:1.2,baseline:9.4,file:'west-lake-elevation.bin'};
const modernGrid={width:533,height:453,x:-159,z:-129,step:.6,baseline:7.5,file:'west-lake-glo30.bin'};
const {clamp, lerp, smoothstep, smootherstep} = T.MathUtils;

export function triangleHeight(fx,fz,topLeft,topRight,bottomLeft,bottomRight) {
  if (fx+fz<=1) return topLeft+fx*(topRight-topLeft)+fz*(bottomLeft-topLeft);
  return bottomRight+(1-fx)*(bottomLeft-bottomRight)+(1-fz)*(topRight-bottomRight);
}

function smoothSamples(view,grid) {
  const field = new Float32Array(grid.width*grid.height);
  const height = (x,z) => view.getInt16((clamp(z,0,grid.height-1)*grid.width+clamp(x,0,grid.width-1))*2,true)/10 - grid.baseline;
  for (let z=0;z<grid.height;z++) for (let x=0;x<grid.width;x++) {
    const center = height(x,z);
    const cardinal = (height(x-1,z)+height(x+1,z)+height(x,z-1)+height(x,z+1))*.25;
    const diagonal = (height(x-1,z-1)+height(x+1,z-1)+height(x-1,z+1)+height(x+1,z+1))*.25;
    field[z*grid.width+x] = center*.71+cardinal*.23+diagonal*.06;
  }
  return field;
}

// Clamped cubic interpolation rounds the raster without overshooting the surveyed ridge heights.
function cubic(a,b,c,d,t) {
  const slope0 = (c-a)*.5, slope1 = (d-b)*.5;
  return clamp(b+t*(slope0+t*((3*(c-b)-2*slope0-slope1)+t*(2*(b-c)+slope0+slope1))),Math.min(b,c),Math.max(b,c));
}

function sampleDem(field,grid,x,z) {
  const u = clamp((x-grid.x)/grid.step,0,grid.width-1.001);
  const v = clamp((z-grid.z)/grid.step,0,grid.height-1.001);
  const i = Math.floor(u), j = Math.floor(v);
  const h = (a,b) => field[clamp(b,0,grid.height-1)*grid.width+clamp(a,0,grid.width-1)];
  const across = b => cubic(h(i-1,b),h(i,b),h(i+1,b),h(i+2,b),u-i);
  return cubic(across(j-1),across(j),across(j+1),across(j+2),v-j);
}

function axis(start,end,innerStart,innerEnd,fineRanges) {
  const values = [start];
  for (let v=start;v<end;) {
    let next=Math.min(end,v+(v>=innerStart && v<innerEnd ? .31 : 1.0));
    for (const [from,to,stride] of fineRanges) {
      if (v<from) next=Math.min(next,from);
      else if (v<to) next=Math.min(next,to,v+stride);
    }
    v=next;
    values.push(v);
  }
  return Float32Array.from(values);
}

function stairRanges(dimension) {
  const stepSpans = (compound, steps) => steps.map(([front,back,width])=>{
    const corners=[-width/2,width/2].flatMap(x=>[front,back].map(z=>compound.point(x,z)[dimension]));
    return [Math.min(...corners)-meters(2.5),Math.max(...corners)+meters(2.5),.09];
  });
  const poolSpans = Object.values(modernCompounds).flatMap(({point,pools=[]})=>pools.map(([cx,cz,w,d])=>{
    const corners=[cx-w/2-1,cx+w/2+1].flatMap(x=>[cz-d/2-1,cz+d/2+1].map(z=>point(x,z)[dimension]));
    return [Math.min(...corners)-meters(1.5),Math.max(...corners)+meters(1.5),.08];
  }));
  const {x,profile}=palaceStairs;
  const axisSpan=dimension ? [profile.at(-1)[0]-.05,profile[0][0]+.12,.045] : [x-.16,x+.16,.045];
  return [axisSpan,...stepSpans(modernCompounds.jingci,jingciSteps),...stepSpans(modernCompounds.wenlan,wenlanSteps),...poolSpans];
}

function cell(values,coordinate) {
  let lo=0, hi=values.length-1;
  while (hi-lo>1) {
    const mid = (lo+hi) >> 1;
    if (values[mid]<=coordinate) lo=mid;
    else hi=mid;
  }
  return lo;
}

function landProfile(field,grid,modern) {
  const shore = modern ? modernBankDistance : historicBankDistance;
  return (x,z) => {
    const edge = shore(x,z);
    if (edge<=0) return meters(lerp(-1.76,.02,smoothstep(edge,-.44,0)));
    const bank = .02+.44*smoothstep(edge,0,meters(2.7))+.50*smoothstep(edge,meters(2.7),.70);
    const relief = Math.max(bank,sampleDem(field,grid,x,z));
    return meters(lerp(bank,relief,smootherstep(edge,.085,1.37)));
  };
}

export function gradingProfile(pads,base,bank=modernBankDistance) {
  const regions=pads.map(({center:[x,z],angle,width,depth,height,transition,grade,shoreBlend=2.2})=>{
    const c=Math.cos(angle),s=Math.sin(angle),radius=meters(Math.hypot(width,depth)/2+transition);
    return {x,z,c,s,radius,width:meters(width/2),depth:meters(depth/2),height:meters(height),
      transition:meters(transition),grade,shoreBlend};
  });
  return (x,z)=>{
    let result=base(x,z);
    let shore;
    for (const pad of regions) {
      const dx=x-pad.x,dz=z-pad.z;
      if (Math.abs(dx)>pad.radius || Math.abs(dz)>pad.radius) continue;
      const east=dx*pad.c-dz*pad.s, south=dx*pad.s+dz*pad.c;
      const outside=Math.hypot(Math.max(0,Math.abs(east)-pad.width),Math.max(0,Math.abs(south)-pad.depth));
      if (outside>=pad.transition) continue;
      shore??=bank(x,z)*metersPerUnit;
      if (shore<=0) break;
      const shoreWeight=smootherstep(shore,0,pad.shoreBlend);
      const target=pad.grade ? meters(pad.grade(east*metersPerUnit,south*metersPerUnit)) : pad.height;
      result=lerp(result,target,(1-smootherstep(outside,0,pad.transition))*shoreWeight);
    }
    return result;
  };
}

function weldPolylineGroup(polylines, tolerance = meters(2.5)) {
  const chains = polylines.map(points => points.map(p => [p[0], p[1]]));
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let i = 0; i < chains.length; i++) {
      for (let j = i + 1; j < chains.length; j++) {
        const a = chains[i], b = chains[j];
        if (dist(a.at(-1), b[0]) <= tolerance) {
          a.push(...b.slice(1));
        } else if (dist(a.at(-1), b.at(-1)) <= tolerance) {
          a.push(...b.slice(0, -1).reverse());
        } else if (dist(a[0], b.at(-1)) <= tolerance) {
          a.unshift(...b.slice(0, -1));
        } else if (dist(a[0], b[0]) <= tolerance) {
          a.unshift(...b.slice(1).reverse());
        } else continue;
        chains.splice(j, 1);
        merged = true;
        break outer;
      }
    }
  }
  return chains;
}

function smoothCorridorHeights(rows, base, targetBase, width, { minH, maxH, maxGrade, smoothPasses = 18 }) {
  const probe = Math.max(width * 0.45, meters(2.2));
  const pinned = new Uint8Array(rows.length);
  const raw = rows.map(({ x, z, tx, tz }, i) => {
    const centerBase = base(x, z);
    const centerTarget = targetBase(x, z);
    // Where an adjacent compound grading pad or higher-priority arterial already sets the ground,
    // follow that surveyed elevation directly so roads ramp smoothly into gates and junctions.
    if (Math.abs(centerTarget - centerBase) > meters(0.05) && modernBankDistance(x, z) > 0) {
      pinned[i] = 1;
      return Math.max(meters(minH), centerTarget);
    }
    const samples = [];
    for (const s of [-1, -0.5, 0, 0.5, 1]) {
      const px = x - tz * probe * s;
      const pz = z + tx * probe * s;
      if (modernBankDistance(px, pz) > 0) samples.push(base(px, pz));
    }
    if (!samples.length) return meters(minH);
    samples.sort((a, b) => a - b);
    // GLO-30 is a DSM (canopy/roof peaks skew upward), so favor lower-quartile bare-ground samples.
    const low = samples[Math.floor(samples.length * 0.25)];
    return clamp(low, meters(minH), meters(maxH));
  });
  let heights = raw.slice();
  for (let pass = 0; pass < smoothPasses; pass++) {
    const next = heights.slice();
    for (let i = 1; i < heights.length - 1; i++) {
      const avg = heights[i - 1] * 0.25 + heights[i] * 0.5 + heights[i + 1] * 0.25;
      next[i] = pinned[i] ? lerp(avg, raw[i], 0.85) : avg;
    }
    heights = next;
  }
  for (let i = 1; i < heights.length; i++) {
    if (pinned[i]) continue;
    const ds = rows[i].along - rows[i - 1].along;
    const limit = ds * maxGrade;
    heights[i] = clamp(heights[i], heights[i - 1] - limit, heights[i - 1] + limit);
  }
  for (let i = heights.length - 2; i >= 0; i--) {
    if (pinned[i]) continue;
    const ds = rows[i + 1].along - rows[i].along;
    const limit = ds * maxGrade;
    heights[i] = clamp(heights[i], heights[i + 1] - limit, heights[i + 1] + limit);
  }
  for (let pass = 0; pass < 4; pass++) {
    const next = heights.slice();
    for (let i = 1; i < heights.length - 1; i++) {
      const avg = heights[i - 1] * 0.25 + heights[i] * 0.5 + heights[i + 1] * 0.25;
      next[i] = pinned[i] ? lerp(avg, raw[i], 0.85) : avg;
    }
    heights = next;
  }
  return heights;
}

function roadCorridors(base, padBase) {
  const cells = new Map();
  const spans = [];
  const cellKey = (x, z) => x + 1024 * z;
  const beishanChains = weldPolylineGroup([
    ...modernRoads.beishan,
    beishanLink,
  ]);
  const nanshanChains = weldPolylineGroup(modernRoads.nanshan);
  const parkChains = weldPolylineGroup(modernRoads.parks, meters(0.6));
  const groups = [
    { chains: beishanChains, width: meters(12.4), crown: meters(1.6), shoulder: meters(11), minH: 0.68, maxH: 5.8, maxGrade: 0.032, smoothPasses: 48, priority: 3 },
    { chains: nanshanChains, width: meters(12.4), crown: meters(1.6), shoulder: meters(11), minH: 0.68, maxH: 8.6, maxGrade: 0.032, smoothPasses: 48, priority: 3 },
    { chains: [modernPaths.yang], width: meters(10.4), crown: meters(1.0), shoulder: meters(6.4), minH: 0.72, maxH: 3.8, maxGrade: 0.042, priority: 3 },
    { chains: [modernPaths.su, modernPaths.bai], width: meters(8.4), crown: meters(0.8), shoulder: meters(4.6), minH: 0.66, maxH: 2.1, maxGrade: 0.036, priority: 2 },
    { chains: [xilingBridgePlan.northApproach, gushanSouthWalk], width: meters(6.4), crown: meters(0.9), shoulder: meters(5.2), minH: 1.05, maxH: 5.0, maxGrade: 0.035, smoothPasses: 32, priority: 2 },
    { chains: [gushanNorthWalk], width: meters(4.6), crown: meters(0.75), shoulder: meters(4.2), minH: 1.05, maxH: 4.8, maxGrade: 0.052, priority: 2 },
    { chains: [...parkChains, ...gushanInnerPaths], width: meters(2.85), crown: meters(0.7), shoulder: meters(3.8), minH: 0.64, maxH: 14.0, maxGrade: 0.072, priority: 1 },
  ];
  const sampleGrade = (x, z, y) => {
    const list = cells.get(cellKey(Math.floor(x), Math.floor(z)));
    if (!list) return y;
    let total = 0, weight = 0, height = 0;
    for (const { a, dx, dz, length2, flatHalf, extent, priority, low, high } of list) {
      const ax = x - a.x, az = z - a.z;
      const t = clamp((ax * dx + az * dz) / length2, 0, 1);
      const dist = Math.hypot(ax - dx * t, az - dz * t);
      if (dist >= extent) continue;
      const w = 1 - smootherstep(dist, flatHalf, extent);
      // A continuous kernel avoids switching grade at the bisector of two roads.
      const influence = w*w * Math.sqrt(length2) * 16**(priority-1) / (1 + (dist/meters(2))**2);
      total += influence;
      height += lerp(low, high, t) * influence;
      weight = Math.max(weight,w);
    }
    if (!weight) return y;
    const shore = modernBankDistance(x, z) * metersPerUnit;
    if (shore <= 0) return y;
    return lerp(y, height / total, weight * smootherstep(shore, 0, 1.35));
  };
  for (const group of groups) {
    const { width, crown, shoulder, priority } = group;
    const flatHalf = width / 2 + crown;
    const extent = width / 2 + shoulder;
    const refineHalf = flatHalf + meters(2.2);
    // Lower-priority park paths also see already-graded arterial corridors so junctions stay flush.
    const targetBase = priority < 2
      ? (x, z) => {
        const p = padBase(x, z);
        const b = base(x, z);
        return Math.abs(p - b) > meters(0.05) ? p : sampleGrade(x, z, b);
      }
      : padBase;
    for (const points of group.chains) {
      if (points.length < 2) continue;
      const rows = roadSections(points, width, false);
      if (rows.length < 2) continue;
      const heights = smoothCorridorHeights(rows, base, targetBase, width, group);
      for (let i = 1; i < rows.length; i++) {
        const a = rows[i - 1], b = rows[i];
        const dx = b.x - a.x, dz = b.z - a.z, length2 = dx * dx + dz * dz;
        if (!length2) continue;
        if (modernBankDistance(a.x, a.z) < -extent && modernBankDistance(b.x, b.z) < -extent) continue;
        const span = { a, dx, dz, length2, flatHalf, extent, priority, low: heights[i - 1], high: heights[i] };
        spans.push([
          Math.min(a.x, b.x) - refineHalf,
          Math.min(a.z, b.z) - refineHalf,
          Math.max(a.x, b.x) + refineHalf,
          Math.max(a.z, b.z) + refineHalf,
        ]);
        const minX = Math.min(a.x, b.x) - extent, maxX = Math.max(a.x, b.x) + extent;
        const minZ = Math.min(a.z, b.z) - extent, maxZ = Math.max(a.z, b.z) + extent;
        for (let z = Math.floor(minZ); z <= Math.floor(maxZ); z++) {
          for (let x = Math.floor(minX); x <= Math.floor(maxX); x++) {
            const key = cellKey(x, z);
            if (!cells.has(key)) cells.set(key, []);
            cells.get(key).push(span);
          }
        }
      }
    }
  }
  return { spans, grade: sampleGrade };
}

function shoreBenches(base) {
  const cells=new Map();
  const spans=[];
  const cellKey=(x,z)=>x+1024*z;
  for (const {points,width,closed,benchHeight} of modernWaterWalks) {
    const rows=roadSections(points,width,closed);
    const wide=width>meters(2);
    const [low,high]=benchHeight ?? [.62,wide?.83:1.17];
    const heights=rows.map(({x,z})=>{
      const h=clamp(base(x,z),meters(low),meters(high));
      const eastBank=smootherstep(x,19.9,21)*(1-smootherstep(x,24,25))*(1-smootherstep(Math.abs(z),3,4));
      return lerp(h,meters(.74),eastBank);
    });
    for (let i=1;i<rows.length;i++) {
      const a=rows[i-1],b=rows[i];
      const dx=b.x-a.x,dz=b.z-a.z, length2=dx*dx+dz*dz;
      if (!length2) continue;
      const extent=width/2+meters(wide?3.7:2.8);
      const span={a,dx,dz,length2,extent,width,low:heights[i-1],high:heights[i]};
      const minX=Math.min(a.x,b.x)-extent,maxX=Math.max(a.x,b.x)+extent;
      const minZ=Math.min(a.z,b.z)-extent,maxZ=Math.max(a.z,b.z)+extent;
      spans.push([minX,minZ,maxX,maxZ]);
      for (let z=Math.floor(minZ);z<=Math.floor(maxZ);z++) for (let x=Math.floor(minX);x<=Math.floor(maxX);x++) {
        const key=cellKey(x,z);
        if (!cells.has(key)) cells.set(key,[]);
        cells.get(key).push(span);
      }
    }
  }
  return {spans,grade(x,z,y) {
    let total=0, weight=0, height=0;
    for (const {a,dx,dz,length2,extent,width,low,high} of cells.get(cellKey(Math.floor(x),Math.floor(z)))??[]) {
      const ax=x-a.x,az=z-a.z;
      const t=clamp((ax*dx+az*dz)/length2,0,1);
      const distance2=(ax-dx*t)**2+(az-dz*t)**2;
      if (distance2>=extent*extent) continue;
      const w=1-smootherstep(Math.sqrt(distance2),width/2+meters(.45),extent);
      const influence=w*w*Math.sqrt(length2)/(meters(1.5)**2+distance2);
      total+=influence;
      height+=lerp(low,high,t)*influence;
      weight=Math.max(weight,w);
    }
    return weight ? lerp(y,height/total,weight*smootherstep(modernBankDistance(x,z)*metersPerUnit,0,.78)) : y;
  }};
}

// GLO-30 over wooded Gushan is a canopy DSM that sits ~5-15 m above the bare ground
// the heritage buildings were levelled to, so they end up buried under a smooth
// tree-canopy mound. Rebuild the island ground from the surveyed building pads (they
// carry the real site elevations) and blend it back over the canopy DEM, fading out
// at the shoreline. Historic terrain is untouched.
const gushanGround = (() => {
  const points = gushanGradingPads.map(({ center: [x, z], height }) => [x, z, height]);
  return (x, z) => {
    let num = 0, den = 0;
    for (const [px, pz, height] of points) {
      const dx = x - px, dz = z - pz;
      const d2 = dx * dx + dz * dz;
      if (d2 < 1e-6) return height;
      const w = 1 / (d2 * Math.sqrt(d2)); // inverse distance cubed: passes through each pad
      num += w * height;
      den += w;
    }
    return den > 1e-9 ? num / den : 0;
  };
})();

function gushanInfluence(x, z) {
  const dx = (x + 11.5) / 11, dz = (z + 22.7) / 8;
  const radius = Math.hypot(dx, dz);
  if (radius >= 1) return 0;
  const inland = smootherstep(modernBankDistance(x, z), meters(2.5), meters(11));
  return (1 - smootherstep(radius, 0.80, 1.0)) * inland;
}

function scannedGround(scans) {
  const material=pigment(0xffffff,{vertexColors:true},true);
  if (!scans) return material;
  const base=material.onBeforeCompile;
  material.customProgramCacheKey=()=>'westlake-ground';
  material.onBeforeCompile=shader=>{
    base(shader);
    for (const [kind,channels] of Object.entries(scans)) {
      for (const [key,value] of Object.entries(channels)) shader.uniforms[kind+key]={value};
    }
    shader.vertexShader='attribute float bankWeight; varying vec2 vRelief;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vRelief=vec2(bankWeight,1.-normal.y);`);
    shader.fragmentShader=`varying vec2 vRelief;
      uniform sampler2D grassalbedo, grassdetail, dirtalbedo, dirtdetail;
      uniform sampler2D rockalbedo, rockdetail, shorealbedo, shoredetail;
    `+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      vec3 terrainM=vGround*${metersPerUnit};
      vec2 floorUV=terrainM.xz;
      vec2 rockUV=(floorUV+terrainM.y*vec2(.38,.76))/3.6;
      float patchiness=groundWash(floorUV*.12)+.32*groundWash(floorUV*.71);
      float humus=smoothstep(.58,1.12,patchiness+.12*smoothstep(8.,72.,terrainM.y));
      float cliff=smoothstep(.10,.40,vRelief.y);
      float shoreline=smoothstep(.12,.86,vRelief.x+.26*(patchiness-.63));
      float damp=shoreline*(1.-smoothstep(.045,.23,terrainM.y+.17*(patchiness-.6)));
      float beach=shoreline*(1.-smoothstep(.09,.55,terrainM.y+.42*(patchiness-.6)));
      vec4 weights=vec4((1.-humus)*(1.-cliff),humus*(1.-cliff),cliff,0.)*(1.-beach);
      weights.w=beach;
      vec4 albedo=texture2D(grassalbedo,floorUV/2.9)*weights.x+texture2D(dirtalbedo,floorUV/2.25)*weights.y
        +texture2D(rockalbedo,rockUV)*weights.z+texture2D(shorealbedo,floorUV/2.1)*weights.w;
      vec4 relief=texture2D(grassdetail,floorUV/2.9)*weights.x+texture2D(dirtdetail,floorUV/2.25)*weights.y
        +texture2D(rockdetail,rockUV)*weights.z+texture2D(shoredetail,floorUV/2.1)*weights.w;
      float localDetail=1.-smoothstep(55.,340.,length(vViewPosition)*${metersPerUnit});
      diffuseColor.rgb=mix(diffuseColor.rgb,albedo.rgb*(.74+.26*albedo.a)*mix(1.12,.80,beach),.28+.62*localDetail);
      // Damp silt at the waterline, with moss creeping up onto the grass.
      float moss=shoreline*smoothstep(.29,.85,patchiness)*smoothstep(.06,.34,terrainM.y);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.58,.82,.52),moss);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.60,.62,.46),damp);
      float roughnessFactor=clamp(relief.a*.89+.09-.12*beach-.27*damp,.36,1.);
    `).replace('#include <normal_fragment_maps>',`
      vec3 grainN=mat3(viewMatrix)*vec3(relief.r-.5,0.,relief.g-.5);
      normal=normalize(normal+grainN*localDetail*1.17);`);
  };
  return material;
}

// Keep the interpolated ground beneath each tread, including the flat landings.
function palaceGrade(x,z,y,street) {
  const {x:axis,width,foot,crest,profile}=palaceStairs;
  const side=Math.abs(x-axis)*metersPerUnit;
  if (side>width/2+6 || z> -18.53 || z<profile.at(-1)[0]-.18) return y;
  let fraction=0;
  for (let i=1;i<profile.length;i++) {
    const [start,a]=profile[i-1], [end,b]=profile[i];
    if (z>=start) break;
    fraction=lerp(a,b,Math.min(1,(z-start)/(end-start)));
    if (z>=end) break;
  }
  const blend=(1-smootherstep(side,width/2+1.2,width/2+6)) *
    (1-smootherstep(z,-18.60,-18.53))*smootherstep(z,profile.at(-1)[0]-.18,profile.at(-1)[0]);
  const target=z>=-18.88 ? lerp(street,meters(palaceStairs.gate),clamp((-18.58-z)/.30,0,1))
    : z>profile[0][0] ? meters(lerp(palaceStairs.gate,foot,smootherstep(-z,18.88,-profile[0][0])))
    : meters(lerp(foot,crest,fraction));
  return lerp(y,target,blend);
}

export function terrainSurface(stage,buffer,modern,turf) {
  const grid=modern ? modernGrid : historicGrid;
  const view=new DataView(buffer);
  if (view.byteLength!==grid.width*grid.height*2) throw new Error('西湖高程网格尺寸不符');
  const dem=landProfile(smoothSamples(view,grid),grid,modern);
  const base=modern ? (x,z)=>{
    const influence=gushanInfluence(x,z);
    return influence>0.001 ? lerp(dem(x,z),meters(gushanGround(x,z)),influence) : dem(x,z);
  } : dem;
  const pads=modern ? modernGradingPads : [];
  const padPreview=modern ? gradingProfile(pads,base) : base;
  const corridors=modern && roadCorridors(base,padPreview);
  const roadBase=modern ? (x,z)=>corridors.grade(x,z,base(x,z)) : base;
  const grade=modern ? gradingProfile(pads,roadBase) : base;
  const benches=modern && shoreBenches(grade);
  const street=modern && benches.grade(palaceStairs.x,-18.58,grade(palaceStairs.x,-18.58));
  const [fishX,fishZ]=fishPlan.point(0,0);
  const elevation=modern ? (x,z)=>{
    let y=palaceGrade(x,z,benches.grade(x,z,grade(x,z)),street);
    // A uniform cross-section through the waterline prevents a sawtooth edge
    // where the sloped bank meets the pavement on diagonal terrain triangles.
    if (x>19 && x<25 && z>-2 && z<5) {
      const d=modernBankDistance(x,z)*metersPerUnit;
      const w=smootherstep(x,19,20)*(1-smootherstep(x,24,25))*smootherstep(z,-2,-1)*(1-smootherstep(z,4,5));
      const bank=meters(clamp(.43*d,-1.3,.74));
      y=lerp(y,bank,w*(1-smootherstep(d,6.8,10))*smootherstep(d,-6,-3));
    }
    if (Math.abs(x-fishX)>meters(19) || Math.abs(z-fishZ)>meters(17)) return y;
    // Cut below the vertical masonry face. The flat apron covers the buried transition.
    const distance=fishPoolDistance(x,z)*metersPerUnit;
    return lerp(meters(fishPlan.bed),y,smootherstep(distance,.04,.52));
  } : grade;
  const xs = axis(grid.x,grid.x+(grid.width-1)*grid.step,-55,40,modern?[[fishX-.64,fishX+.61,.055],[19.8,24,.087],...stairRanges(0)]:[]);
  const zs = axis(grid.z,grid.z+(grid.height-1)*grid.step,-49,47,modern?[[fishZ-.57,fishZ+.56,.055],[-.65,4.2,.087],...stairRanges(1)]:[]);
  const width = xs.length, height = zs.length;
  const positions=[], indices=[], fine=new Map(), sharedEdges=new Map(), tiles=new Map();
  const add=(x,z)=>{
    const index=positions.length/3;
    positions.push(x,elevation(x,z),z);
    return index;
  };
  for (const z of zs) for (const x of xs) add(x,z);
  const refined=new Set();
  const refine=(left,top,right,bottom)=>{
    for (let j=cell(zs,top);j<height-1 && zs[j]<=bottom;j++) {
      for (let i=cell(xs,left);i<width-1 && xs[i]<=right;i++) refined.add(j*width+i);
    }
  };
  for (const {center:[x,z],width:wide,depth,transition,angle} of pads) {
    const c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle));
    const rx=meters((wide*c+depth*s)/2+transition);
    const rz=meters((wide*s+depth*c)/2+transition);
    refine(x-rx,z-rz,x+rx,z+rz);
  }
  if (modern) refine(palaceStairs.x-.2, palaceStairs.profile.at(-1)[0]-.2, palaceStairs.x+.2, -18.58);
  for (const span of corridors?.spans??[]) refine(...span);
  for (const span of benches?.spans??[]) refine(...span);
  const divisions=4;
  const tileSpan=42;
  const edge=(a,b)=>{
    const key=a*width*height+b;
    if (!sharedEdges.has(key)) {
      sharedEdges.set(key,Array.from({length:divisions+1},(_,i)=>i===0?a:i===divisions?b:
        add(lerp(positions[a*3],positions[b*3],i/divisions),lerp(positions[a*3+2],positions[b*3+2],i/divisions))));
    }
    return sharedEdges.get(key);
  };
  for (let row=0;row<height;row++) for (let col=0;col<width;col++) {
    if (row===height-1 || col===width-1) continue;
    const a=row*width+col,b=a+1,c=a+width,d=c+1;
    const start=indices.length;
    if (refined.has(a)) {
      const north=edge(a,b),south=edge(c,d),west=edge(a,c),east=edge(b,d);
      const nodes=Array.from({length:divisions+1},(_,j)=>j===0?north:j===divisions?south:
        Array.from({length:divisions+1},(_,i)=>i===0?west[j]:i===divisions?east[j]:
          add(lerp(xs[col],xs[col+1],i/divisions),lerp(zs[row],zs[row+1],j/divisions))));
      for (let j=0;j<divisions;j++) for (let i=0;i<divisions;i++) {
        const p=nodes[j][i],q=nodes[j][i+1],r=nodes[j+1][i],s=nodes[j+1][i+1];
        indices.push(p,r,q,q,r,s);
      }
      fine.set(a,{nodes});
    } else {
      const north=refined.has(a-width), south=refined.has(a+width);
      const west=col>0 && refined.has(a-1),east=col<width-2 && refined.has(a+1);
      if (north || south || west || east) {
        const perimeter=[...(west?edge(a,c):[a,c]).slice(0,-1),...(south?edge(c,d):[c,d]).slice(0,-1),
          ...(east?edge(b,d).slice().reverse():[d,b]).slice(0,-1),...(north?edge(a,b).slice().reverse():[b,a]).slice(0,-1)];
        const center=add((xs[col]+xs[col+1])/2,(zs[row]+zs[row+1])/2);
        for (let i=0;i<perimeter.length;i++) indices.push(center,perimeter[i],perimeter[(i+1)%perimeter.length]);
        fine.set(a,{start,end:indices.length});
      } else indices.push(a,c,b,b,c,d);
    }
    const tile=Math.floor(row/tileSpan)*width+Math.floor(col/tileSpan);
    if (!tiles.has(tile)) tiles.set(tile,[]);
    const strips=tiles.get(tile);
    for (let i=start;i<indices.length;i++) strips.push(indices[i]);
  }
  const geometry = new T.BufferGeometry();
  const vertices=Float32Array.from(positions);
  const colors=new Float32Array(vertices.length);
  const faces=Uint32Array.from(indices);
  geometry.setAttribute('position',new T.BufferAttribute(vertices,3));
  geometry.setAttribute('color',new T.BufferAttribute(colors,3));
  geometry.setIndex(new T.BufferAttribute(faces,1));
  geometry.computeVertexNormals();
  const normal = geometry.getAttribute('normal');
  const banks=new Float32Array(normal.count);
  geometry.setAttribute('bankWeight',new T.BufferAttribute(banks,1));
  const bankColor=new T.Color(0x80855b), gardens=new T.Color(0x7ea865), hills=new T.Color(0x4b7d72), rockColor=new T.Color(0x7d8074);
  const shore=modern ? modernBankDistance : historicBankDistance;
  const shade = new T.Color();
  for (let i=0;i<normal.count;i++) {
    const offset=i*3, x=vertices[offset], y=vertices[offset+1], z=vertices[offset+2];
    const mountain = smoothstep(y,meters(18),meters(120));
    const slope = 1-Math.max(0,normal.getY(i));
    const cliff = smoothstep(.14,.42,slope);
    const patch = .64+.18*Math.sin(x*.46+z*.61)+.13*Math.cos(z*.38-x*.64);
    const bankDistance=Math.abs(shore(x,z))+(patch-.64)*meters(2.4);
    const bank = (1-smootherstep(bankDistance,meters(.6),meters(15)))*(1-smoothstep(y,meters(.52),meters(3.6)));
    banks[i]=bank;
    shade.copy(gardens).lerp(bankColor,bank*.56).lerp(hills,mountain*.82).lerp(rockColor,cliff*.62)
      .multiplyScalar(.85+patch*.22-slope*.10);
    colors.set([shade.r,shade.g,shade.b],offset);
  }
  const ground=new T.Group();
  stage.add(ground);
  const material=scannedGround(turf);
  const point=new T.Vector3();
  for (const strips of tiles.values()) {
    const tile=new T.BufferGeometry();
    for (const [name,attribute] of Object.entries(geometry.attributes)) tile.setAttribute(name,attribute);
    tile.setIndex(new T.Uint32BufferAttribute(strips,1));
    tile.boundingBox=new T.Box3();
    for (const i of strips) tile.boundingBox.expandByPoint(point.fromArray(vertices,i*3));
    tile.boundingSphere=tile.boundingBox.getBoundingSphere(new T.Sphere());
    mesh(ground,tile,material).receiveShadow=true;
  }
  return {
    ground,elevation,
    heightAt(x,z) {
      const i=cell(xs,x), j=cell(zs,z);
      const u=clamp((x-xs[i])/(xs[i+1]-xs[i]),0,1), v=clamp((z-zs[j])/(zs[j+1]-zs[j]),0,1);
      const a=j*width+i, patch=fine.get(a);
      const y=index=>vertices[index*3+1];
      if (patch?.nodes) {
        const px=Math.min(divisions-1,Math.floor(u*divisions)),pz=Math.min(divisions-1,Math.floor(v*divisions));
        const {nodes}=patch;
        return triangleHeight(u*divisions-px,v*divisions-pz,y(nodes[pz][px]),y(nodes[pz][px+1]),
          y(nodes[pz+1][px]),y(nodes[pz+1][px+1]));
      }
      if (patch) for (let k=patch.start;k<patch.end;k+=3) {
        const p=faces[k]*3,q=faces[k+1]*3,r=faces[k+2]*3;
        const ax=vertices[q]-vertices[p],az=vertices[q+2]-vertices[p+2];
        const bx=vertices[r]-vertices[p],bz=vertices[r+2]-vertices[p+2];
        const dx=x-vertices[p],dz=z-vertices[p+2],det=ax*bz-az*bx;
        const s=(dx*bz-dz*bx)/det,t=(ax*dz-az*dx)/det;
        if (s>=-1e-5 && t>=-1e-5 && s+t<=1+1e-5) return vertices[p+1]+s*(vertices[q+1]-vertices[p+1])+t*(vertices[r+1]-vertices[p+1]);
      }
      return triangleHeight(u,v,y(a),y(a+1),y(a+width),y(a+width+1));
    },
  };
}

export async function loadTerrain(stage) {
  const turf=terrainMaps();
  const [historic,modern]=await Promise.all([historicGrid,modernGrid].map(async(grid,i)=>{
    const response=await fetch(`${import.meta.env?.BASE_URL ?? '/'}assets/${grid.file}`);
    if (!response.ok) throw new Error(`西湖高程数据 ${response.status}`);
    return terrainSurface(stage,await response.arrayBuffer(),i===1,turf);
  }));
  return {
    historic,modern,
    setModern(active) {
      historic.ground.visible=!active;
      modern.ground.visible=active;
    },
  };
}
