import * as T from 'three';
import { meters } from './world.js';

const tile = () => meters(10);
const epsilon = 1e-10;
const cross = (a,b,p) => (b[0]-a[0])*(p[2]-a[2])-(b[2]-a[2])*(p[0]-a[0]);

function bounds(points) {
  return [Math.min(...points.map(p=>p[0])),Math.min(...points.map(p=>p[2])),
    Math.max(...points.map(p=>p[0])),Math.max(...points.map(p=>p[2]))];
}

function* cells([left,top,right,bottom],size) {
  for (let z=Math.floor(top/size);z<=Math.floor(bottom/size);z++) {
    for (let x=Math.floor(left/size);x<=Math.floor(right/size);x++) yield x+65536*z;
  }
}

function barycentric(p,[a,b,c]) {
  const denom=cross(a,b,c);
  if (Math.abs(denom)<=epsilon) return null;
  const w0=cross(b,c,p)/denom, w1=cross(c,a,p)/denom;
  return [w0,w1,1-w0-w1];
}

function split(polygon,a,b) {
  const inside=[],outside=[];
  let previous=polygon.at(-1),d=cross(a,b,previous);
  for (const point of polygon) {
    const e=cross(a,b,point);
    if ((d>0 && e<0) || (d<0 && e>0)) {
      const t=d/(d-e);
      const intersection=previous.map((value,i)=>value+(point[i]-value)*t);
      inside.push(intersection);
      outside.push(intersection);
    }
    if (e>=0) inside.push(point);
    if (e<=0) outside.push(point);
    previous=point;
    d=e;
  }
  return [inside,outside];
}

function area(polygon) {
  let sum=0;
  for (let i=2;i<polygon.length;i++) sum+=cross(polygon[0],polygon[i-1],polygon[i]);
  return Math.abs(sum);
}

function partition(polygon,triangle) {
  let inside=polygon;
  const outside=[];
  for (let i=0;i<3;i++) {
    const a=triangle[i], b=triangle[(i+1)%3];
    if (!inside.some(point=>cross(a,b,point)>epsilon)) return {inside:null,outside:[polygon]};
    const [kept,rejected]=split(inside,a,b);
    if (rejected.length>=3 && area(rejected)>epsilon) outside.push(rejected);
    inside=kept;
    if (inside.length<3 || area(inside)<=epsilon) return {inside:null,outside:[polygon]};
  }
  return {inside,outside};
}

function subtract(polygon,triangle) {
  return partition(polygon,triangle).outside;
}

export function blendProfile(vertex,triangle,sameKind,snapHeight=true) {
  const w=barycentric(vertex,triangle);
  if (!w || w.some(weight=>weight<-1e-3 || weight>1+1e-3)) return vertex;
  const c0=Math.max(0,Math.min(1,w[0])), c1=Math.max(0,Math.min(1,w[1])), c2=Math.max(0,Math.min(1,w[2]));
  const sum=c0+c1+c2 || 1;
  const a=c0/sum, b=c1/sum, c=c2/sum;
  const copy=vertex.slice();
  if (snapHeight) {
    const targetY=a*triangle[0][1]+b*triangle[1][1]+c*triangle[2][1];
    if (Math.abs(copy[1]-targetY)<meters(.30)) copy[1]=targetY;
  }
  if (sameKind) {
    const latOther=Math.abs(a*triangle[0][8]+b*triangle[1][8]+c*triangle[2][8]);
    const endOther=a*triangle[0][9]+b*triangle[1][9]+c*triangle[2][9];
    if (latOther<Math.abs(copy[8])) copy[8]=(copy[8]<0 ? -1 : 1)*latOther;
    if (endOther>copy[9]) copy[9]=endOther;
  } else {
    copy[9]=2;
  }
  return copy;
}

// Subtract projected coverage in priority order, including same-material junctions.
// Heights, texture coordinates and edge profiles are matched continuously across seams.
export function resolveRoadSurfaces(surfaces) {
  const size=tile();
  const grid=new Map();
  const output=[];
  for (const surface of surfaces) {
    const {geometry,mask=false,accept=()=>true}=surface;
    const names=mask?['position']:['position','color','uv','roadProfile'];
    const attributes=names.map(name=>geometry.getAttribute(name));
    const source=geometry.index.array;
    const kept=[];
    for (let i=0;i<source.length;i+=3) {
      if (!accept(i)) continue;
      const ids=[source[i],source[i+1],source[i+2]];
      const triangle=ids.map(id=>attributes.flatMap(attribute=>Array.from(
        attribute.array.subarray(id*attribute.itemSize,(id+1)*attribute.itemSize))));
      const signed=cross(...triangle);
      if (Math.abs(signed)<=epsilon) continue;
      const oriented=signed>0 ? triangle : [triangle[0],triangle[2],triangle[1]];
      const box=bounds(triangle), buckets=[...cells(box,size)];
      const cutters=new Set();
      if (!mask) for (const key of buckets) for (const candidate of grid.get(key)??[]) {
        const [x0,z0,x1,z1]=candidate.box;
        if (box[0]<x1 && box[2]>x0 && box[1]<z1 && box[3]>z0) cutters.add(candidate);
      }
      const produced=[];
      if (!mask) {
        let fragments=[triangle];
        const hitCutters=[];
        for (const cutter of cutters) {
          let hit=false;
          fragments=fragments.flatMap(fragment=>{
            const result=subtract(fragment,cutter.triangle);
            if (result[0]!==fragment && cutter.surface!==surface) hit=true;
            return result;
          });
          if (hit) {
            hitCutters.push(cutter);
            if (cutter.surface.kind===surface.kind) cutter.overlaps?.push(oriented);
            else if (!cutter.surface.mask) cutter.diffJoin?.();
          }
          if (!fragments.length) break;
        }
        for (const polygon of fragments) for (let j=2;j<polygon.length;j++) {
          let corners=[polygon[0],polygon[j-1],polygon[j]];
          const projected=corners.map(([x,y,z])=>[Math.fround(x),y,Math.fround(z)]);
          if (Math.abs(cross(...projected))<=epsilon) continue;
          if (hitCutters.length) {
            corners=corners.map(corner=>{
              let adjusted=corner;
              for (const cutter of hitCutters) {
                if (cutter.surface.mask) continue;
                adjusted=blendProfile(adjusted,cutter.triangle,cutter.surface.kind===surface.kind,true);
              }
              return adjusted;
            });
          }
          const piece={corners,overlaps:[],diff:false};
          kept.push(piece);
          produced.push(piece);
        }
      }
      const entry={box,triangle:oriented,surface};
      if (!mask && produced.length) {
        entry.overlaps=[];
        entry.diffJoin=()=>{ for (const piece of produced) piece.diff=true; };
        for (const piece of produced) piece.overlaps=entry.overlaps;
      }
      for (const key of buckets) {
        if (!grid.has(key)) grid.set(key,[]);
        grid.get(key).push(entry);
      }
    }
    if (!mask) output.push({geometry,names,attributes,kept});
  }
  for (const {geometry,names,attributes,kept} of output) {
    const values=attributes.map(()=>[]);
    const indices=[];
    const vertex=new Map();
    const emit=corners=>{
      const projected=corners.map(([x,y,z])=>[Math.fround(x),y,Math.fround(z)]);
      if (Math.abs(cross(...projected))<=epsilon) return;
      for (const p of corners) {
        const key=p.join(',');
        if (!vertex.has(key)) {
          vertex.set(key,vertex.size);
          let offset=0;
          for (const [index,attribute] of attributes.entries()) {
            values[index].push(...p.slice(offset,offset+attribute.itemSize));
            offset+=attribute.itemSize;
          }
        }
        indices.push(vertex.get(key));
      }
    };
    for (const {corners,overlaps,diff} of kept) {
      if (!overlaps.length) {
        if (diff) emit(corners.map(p=>{ const c=p.slice(); c[9]=2; return c; }));
        else emit(corners);
        continue;
      }
      let polygons=[corners];
      for (const other of overlaps) {
        const next=[];
        for (const poly of polygons) {
          const {inside,outside}=partition(poly,other);
          for (const out of outside) next.push(out);
          if (inside) next.push(inside.map(p=>blendProfile(p,other,true,false)));
        }
        polygons=next;
      }
      for (const poly of polygons) for (let j=2;j<poly.length;j++) {
        emit([poly[0],poly[j-1],poly[j]]);
      }
    }
    names.forEach((name,i)=>geometry.setAttribute(name,new T.Float32BufferAttribute(values[i],attributes[i].itemSize)));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
  }
}
