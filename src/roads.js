import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { roadMaterial, roadTile } from './road-materials.js';
import { resolveRoadSurfaces } from './road-junctions.js';
import { lineDistance, meters } from './world.js';
import { modernRoads } from './modern-survey.js';
import { fishToSu, jadeToSu } from './modern-plans.js';

const {clamp, lerp, smoothstep} = T.MathUtils;
const step = meters(2.35);
const weld = meters(.24);
const snap = meters(3.2);
const deckClearance = meters(.42);
export const roadGroundOffset = meters(.075);
const terrainProbes = [[.5,.5],[0,.5],[.5,0],[1/3,1/3],[.25,.25],[.5,.25],[.25,.5]];
const unit = (dx,dz) => {
  const length = Math.hypot(dx,dz);
  return [dx / length, dz / length];
};
const distance = ([x,z], [a,b]) => Math.hypot(x-a,z-b);
const roadBrightness = (x,z) => .97+.025*Math.sin(x*1.4+z*1.12)+.024*Math.sin(x*.47-z*.92);

function clean(points) {
  const result = [];
  for (const point of points) if (!result.length || distance(point,result.at(-1)) > meters(.025)) result.push(point);
  return result;
}

// Merge the two halves of a through route before rounding so its tangents and UVs
// continue through the old feature boundary. Leave branches for endpoint snapping.
function weldRoutes(routes) {
  for (let i = 0; i < routes.length; i++) {
    const route = routes[i];
    if (route.closed || route.connect === false) continue;
    for (const atStart of [false,true]) {
      while (!route.closed) {
        const end = atStart ? route.points[0] : route.points.at(-1);
        const opposite = atStart ? route.points.at(-1) : route.points[0];
        if (route.points.length>3 && distance(end,opposite) <= weld) {
          route.points.pop();
          route.closed = true;
          break;
        }
        const matches = [];
        for (let j = i + 1; j < routes.length; j++) {
          const other = routes[j];
          if (other.closed || other.connect === false) continue;
          for (const first of [true,false]) {
            const point = first ? other.points[0] : other.points.at(-1);
            if (distance(end,point) <= weld) matches.push({j,other,first});
          }
        }
        if (matches.length !== 1) break;
        const [{j,other,first}] = matches;
        if (route.layer !== other.layer || route.kind !== other.kind || route.width !== other.width || route.grade !== other.grade) break;
        const points = first === atStart ? other.points.slice().reverse() : other.points;
        route[atStart?'taperStart':'taperEnd']=other[first?'taperEnd':'taperStart'];
        if (atStart) route.points.unshift(...points.slice(0,-1));
        else route.points.push(...points.slice(1));
        routes.splice(j,1);
      }
    }
  }
}

// Quadratic fillets keep both tangent directions. Where two survey controls are
// too close for the full width, limit the offset by the local radius of curvature.
export function roadSections(points, width, closed = false) {
  const cuts = points.map(([x,z], i) => {
    if (!closed && (!i || i === points.length-1)) return {inlet:[x,z],outlet:[x,z]};
    const prior = points[(i+points.length-1)%points.length], next = points[(i+1)%points.length];
    const before = distance(prior,[x,z]), after = distance(next,[x,z]);
    const [ax,az] = unit(x-prior[0],z-prior[1]), [bx,bz] = unit(next[0]-x,next[1]-z);
    const angle = Math.acos(clamp(ax*bx+az*bz,-1,1));
    const trim = Math.min(before*.46,after*.46,Math.max(width*1.1,meters(.75))*Math.tan(angle/2));
    if (trim < meters(.03)) return {inlet:[x,z],outlet:[x,z]};
    return {inlet:[x-ax*trim,z-az*trim],outlet:[x+bx*trim,z+bz*trim],control:[x,z],angle};
  });
  const rows = [];
  const row = (x,z,dx,dz,halfWidth = width/2) => {
    const [tx,tz] = unit(dx,dz);
    const previous=rows.at(-1);
    if (previous && distance([x,z],[previous.x,previous.z]) < meters(.002)) {
      previous.halfWidth=Math.min(previous.halfWidth,halfWidth);
      return;
    }
    rows.push({x,z,tx,tz,halfWidth,along:0});
  };
  const line = ([ax,az],[bx,bz]) => {
    const dx=bx-ax,dz=bz-az;
    const divisions = Math.ceil(Math.hypot(dx,dz)/step);
    if (!divisions) return;
    for (let i=0;i<=divisions;i++) row(lerp(ax,bx,i/divisions),lerp(az,bz,i/divisions),dx,dz);
  };
  const turn = ({inlet:[ax,az],outlet:[bx,bz],control:[x,z],angle}) => {
    const count = Math.max(2,Math.ceil(angle/.29),Math.ceil((Math.hypot(x-ax,z-az)+Math.hypot(bx-x,bz-z))/step));
    const ddx = 2*(bx-2*x+ax), ddz = 2*(bz-2*z+az);
    for (let n=0;n<=count;n++) {
      const t=n/count, u=1-t;
      const dx=2*(u*(x-ax)+t*(bx-x)), dz=2*(u*(z-az)+t*(bz-z));
      const radius=Math.hypot(dx,dz)**3 / Math.max(1e-12,Math.abs(dx*ddz-dz*ddx));
      row(u*u*ax+2*u*t*x+t*t*bx,u*u*az+2*u*t*z+t*t*bz,dx,dz,Math.min(width/2,radius*.77));
    }
  };
  for (let i=0;i<cuts.length;i++) {
    if (cuts[i].control) turn(cuts[i]);
    if (closed || i<cuts.length-1) line(cuts[i].outlet,cuts[(i+1)%cuts.length].inlet);
  }
  for (let i=1;i<rows.length;i++) {
    const a=rows[i-1], b=rows[i];
    b.along=a.along+Math.hypot(a.x-b.x,a.z-b.z);
  }
  const taper = (a,b) => { b.halfWidth = Math.min(b.halfWidth,a.halfWidth+Math.abs(a.along-b.along)*.48); };
  for (let i=1;i<rows.length;i++) taper(rows[i-1],rows[i]);
  if (closed) rows.at(-1).halfWidth=rows[0].halfWidth=Math.min(rows.at(-1).halfWidth,rows[0].halfWidth);
  for (let i=rows.length-1;i>0;i--) taper(rows[i],rows[i-1]);
  if (closed) rows.at(-1).halfWidth=rows[0].halfWidth;
  return rows;
}

export function roadAlignment(points,width) {
  const rows=roadSections(clean(points),width*2);
  const length=rows.at(-1).along;
  const sectionAt=t=>{
    const along=length*t;
    let lo=0,hi=rows.length-1;
    while (hi-lo>1) {
      const mid=(lo+hi)>>1;
      if (rows[mid].along<along) lo=mid;
      else hi=mid;
    }
    const a=rows[lo],b=rows[hi],f=(along-a.along)/(b.along-a.along);
    const [tx,tz]=unit(lerp(a.tx,b.tx,f),lerp(a.tz,b.tz,f));
    return {x:lerp(a.x,b.x,f),z:lerp(a.z,b.z,f),tx,tz,along,halfWidth:lerp(a.halfWidth,b.halfWidth,f)};
  };
  return {
    getLength:()=>length,
    getPointAt(t) { const {x,z}=sectionAt(t); return new T.Vector3(x,0,z); },
    getTangentAt(t) { const {tx,tz}=sectionAt(t); return new T.Vector3(tx,0,tz); },
    sections(lo,hi) {
      return [sectionAt(lo),...rows.filter(row=>row.along>lo*length && row.along<hi*length),sectionAt(hi)];
    },
  };
}

// A paving triangle can span a terrain diagonal even with all corners clear.
export function terrainClearances(positions,indices,elevation,{bankDistance,deckOnly=false}={}) {
  const lift=new Float32Array(positions.length/3);
  for (let i=0;i<indices.length;i+=3) {
    if (deckOnly && (i%36<12 || i%36>=24)) continue;
    const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
    let rise=0;
    for (const [u,v] of terrainProbes) {
      const w=1-u-v;
      const x=positions[a]*u+positions[b]*v+positions[c]*w;
      const y=positions[a+1]*u+positions[b+1]*v+positions[c+1]*w;
      const z=positions[a+2]*u+positions[b+2]*v+positions[c+2]*w;
      let target=elevation(x,z)+roadGroundOffset;
      if (bankDistance && bankDistance(x,z)<0) target=Math.max(deckClearance,target);
      rise=Math.max(rise,target-y);
    }
    lift[indices[i]]=Math.max(lift[indices[i]],rise);
    lift[indices[i+1]]=Math.max(lift[indices[i+1]],rise);
    lift[indices[i+2]]=Math.max(lift[indices[i+2]],rise);
  }
  return lift;
}

function snapRoutes(routes) {
  const centerlines = routes.map(route => route.connect===false ? [] : roadSections(route.points,route.width,route.closed));
  for (const [i,route] of routes.entries()) {
    if (route.closed || route.connect === false) continue;
    for (const start of [true,false]) {
      const index = start ? 0 : route.points.length-1;
      const [x,z] = route.points[index];
      const [px,pz] = route.points[index+(start ? 1 : -1)];
      let best, limit = snap;
      for (const [j,rows] of centerlines.entries()) {
        if (i===j || routes[j].connect===false) continue;
        for (let k=1;k<rows.length;k++) {
          const a=rows[k-1], b=rows[k];
          const dx=b.x-a.x,dz=b.z-a.z;
          const t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz),0,1);
          const ax=a.x+dx*t,az=a.z+dz*t;
          const d=Math.hypot(ax-x,az-z);
          if (d>=limit || (ax-x)*(x-px)+(az-z)*(z-pz)<-.35*d*Math.hypot(x-px,z-pz)) continue;
          const terminal=!routes[j].closed && ((t===0 && k===1) || (t===1 && k===rows.length-1));
          best={x:ax,z:az,overlap:terminal ? Math.min(route.width,routes[j].width)*.34 : 0};
          limit=d;
        }
      }
      if (!best) continue;
      const [dx,dz]=unit(best.x-px,best.z-pz);
      const anchor=[best.x+dx*best.overlap,best.z+dz*best.overlap];
      if (limit<=weld) route.points[index]=anchor;
      else if (start) route.points.unshift(anchor);
      else route.points.push(anchor);
    }
    route.points=clean(route.points);
  }
}

function pave(route, elevation, bankDistance, stonework) {
  const {rows,kind,width,closed,grade=elevation,levelAcross=false} = route;
  if (rows.length<2) return;
  const columns=width>meters(6) ? 5 : 3;
  const positions=[], colors=[], uv=[], profile=[], indices=[];
  const length=rows.at(-1).along;
  const tile=roadTile(kind);
  const repeat=closed ? Math.max(1,Math.round(length/tile))/length : 1/tile;
  const gradeLimit=route.layer==='arterials' ? .04 : .13;
  for (const [i,section] of rows.entries()) {
    const {x,z,tx,tz,halfWidth,along}=section;
    let wet=false;
    section.samples=[];
    for (let c=0;c<columns;c++) {
      const lateral = 2*c/(columns-1)-1;
      const ax=x-tz*halfWidth*lateral, az=z+tx*halfWidth*lateral;
      const y=elevation(ax,az);
      wet ||= bankDistance(ax,az)<0 && y<deckClearance;
      section.samples.push({x:ax,y:Math.max(y,grade===elevation ? y : grade(ax,az)),z:az,lateral});
    }
    section.wet=wet;
    section.lift=wet ? deckClearance : -Infinity;
    if (i>0) section.lift=Math.max(section.lift,rows[i-1].lift-(along-rows[i-1].along)*gradeLimit);
  }
  for (let i=rows.length-2;i>=0;i--) {
    rows[i].lift=Math.max(rows[i].lift,rows[i+1].lift-(rows[i+1].along-rows[i].along)*gradeLimit);
  }
  if (closed) {
    // Carry the approach falloff through the UV seam in both directions.
    rows[0].lift=rows.at(-1).lift=Math.max(rows[0].lift,rows.at(-1).lift);
    for (let i=1;i<rows.length;i++) rows[i].lift=Math.max(rows[i].lift,rows[i-1].lift-(rows[i].along-rows[i-1].along)*gradeLimit);
    for (let i=rows.length-2;i>=0;i--) rows[i].lift=Math.max(rows[i].lift,rows[i+1].lift-(rows[i+1].along-rows[i].along)*gradeLimit);
  }
  for (const [i,{halfWidth,along,samples,lift,wet}] of rows.entries()) {
    const end = closed || route.squareEnds ? 1 : clamp(Math.min(route.taperStart?Infinity:along,route.taperEnd?Infinity:length-along)/Math.max(width*.45,meters(.25)),0,1);
    const crown=levelAcross ? Math.max(...samples.map(({y})=>y)) : -Infinity;
    for (const [j,{x,y,z,lateral}] of samples.entries()) {
      const goesOverWater=wet || rows[i-1]?.wet || rows[i+1]?.wet;
      const bankLift=goesOverWater ? Math.max(deckClearance,lift) : lift;
      const surface=Math.max(y,bankLift,crown);
      positions.push(x,surface+roadGroundOffset,z);
      const brightness=roadBrightness(x,z);
      colors.push(brightness,brightness,brightness);
      uv.push(x/tile,z/tile);
      profile.push(lateral,end,smoothstep(surface-y,meters(.08),meters(.33)));
      if (i<rows.length-1 && j<columns-1) {
        const a=i*columns+j,b=a+columns;
        indices.push(a,a+1,b,a+1,b+1,b);
      }
    }
  }
  const liftAt=terrainClearances(positions,indices,elevation,{bankDistance});
  if (closed) for (let i=0;i<columns;i++) {
    const last=liftAt.length-columns+i;
    liftAt[i]=liftAt[last]=Math.max(liftAt[i],liftAt[last]);
  }
  if (levelAcross) for (let i=0;i<liftAt.length;i+=columns) {
    const lift=Math.max(...liftAt.subarray(i,i+columns));
    liftAt.fill(lift,i,i+columns);
  }
  for (let i=0;i<liftAt.length;i++) positions[3*i+1]+=liftAt[i];
  bridgeStonework(rows,positions,columns,elevation,stonework);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setAttribute('roadProfile',new T.Float32BufferAttribute(profile,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function bridgeStonework(rows, positions, columns, elevation, stonework) {
  const point = (row,col) => positions.slice((row*columns+col)*3,(row*columns+col+1)*3);
  const slab = meters(.23);
  const middle=Math.floor(columns/2);
  const fasciaAt=(row,col)=>{
    const edge=point(row,col), center=point(row,middle);
    const [x,y,z]=edge.map((coordinate,i)=>lerp(coordinate,center[i],.095));
    const ground=elevation(x,z);
    const bottom=Math.min(y,Math.max(y-slab,ground-meters(.035)));
    const exposure=smoothstep(y-ground,meters(.12),meters(.37));
    return {x,z,bottom,top:lerp(bottom,Math.max(bottom,y-meters(.023)),exposure)};
  };
  let nextPier = -Infinity;
  const walls = [];
  for (const [i,section] of rows.entries()) {
    if (!section.wet && !rows[i-1]?.wet) continue;
    if (i>0) for (const col of [0,columns-1]) {
      const a=fasciaAt(i-1,col),b=fasciaAt(i,col);
      if (a.top>a.bottom) walls.push(a.x,a.top,a.z,b.x,b.top,b.z,a.x,a.bottom,a.z);
      if (b.top>b.bottom) walls.push(b.x,b.top,b.z,b.x,b.bottom,b.z,a.x,a.bottom,a.z);
    }
    if (!section.wet || section.along<nextPier || elevation(section.x,section.z)>meters(.09)) continue;
    const [x,y,z]=point(i,middle);
    const top=y-meters(.13), base=Math.min(-meters(.13),elevation(x,z)-meters(.23));
    const block=new T.BoxGeometry(meters(.82),top-base,section.halfWidth*1.39);
    const pier=block.toNonIndexed();
    block.dispose();
    pier.rotateY(-Math.atan2(section.tz,section.tx));
    pier.translate(x,(top+base)/2,z);
    pier.deleteAttribute('uv');
    stonework.push(pier);
    nextPier=section.along+meters(5.2);
  }
  if (!walls.length) return;
  const fascia=new T.BufferGeometry();
  fascia.setAttribute('position',new T.Float32BufferAttribute(walls,3));
  fascia.computeVertexNormals();
  stonework.push(fascia);
}

export function stoneDeckPaving(sections, originX, originZ) {
  const scale=meters(1), tile=roadTile('flagstone');
  const positions=[], colors=[], uv=[], profile=[], indices=[];
  let along=0;
  for (const [i,[a,b]] of sections.entries()) {
    if (i) along+=a.distanceTo(sections[i-1][0])*scale;
    for (const [j,p] of [a,b].entries()) {
      const wx=originX+p.x*scale, wz=originZ+p.z*scale;
      const brightness=roadBrightness(wx,wz);
      positions.push(wx,(p.y+.012)*scale,wz);
      profile.push(j ? 1 : -1,1,1);
      colors.push(brightness,brightness,brightness);
      uv.push(wx/tile,wz/tile);
    }
    if (i<sections.length-1) {
      const at=i*2;
      indices.push(at,at+2,at+1,at+1,at+2,at+3);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setAttribute('roadProfile',new T.Float32BufferAttribute(profile,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function addCurbs(road) {
  const {index,attributes:{position,roadProfile}}=road.geometry;
  const vertices=[],coords=[],indices=[];
  const first=new T.Vector3(),last=new T.Vector3(),tangent=new T.Vector3();
  const profile=[[-.072,-.095],[-.072,.042],[-.056,.058],[.056,.058],[.072,.042],[.072,-.095]];
  for (let offset=0;offset<index.count;offset+=3) {
    if (road.userData.staticEmbankment && !road.userData.pavingOnly && (offset%36<12 || offset%36>=24)) continue;
    for (let side=0;side<3;side++) {
      const start=index.getX(offset+side),end=index.getX(offset+(side+1)%3);
      if (roadProfile.getX(start)*roadProfile.getX(end)<.999 ||
          Math.abs(Math.abs(roadProfile.getX(start))-1)>.001 || Math.abs(Math.abs(roadProfile.getX(end))-1)>.001 ||
          [start,end].some(point=>Math.abs(roadProfile.getY(point)-1)>.01)) continue;
      first.fromBufferAttribute(position,start);
      last.fromBufferAttribute(position,end);
      // The two south-facing piers are built separately from the street mesh.
      // Leave their landings open without removing the opposite curb.
      if (!road.userData.staticEmbankment && first.z> -18.53 && first.z< -18.39 &&
          (Math.abs(first.x+12.18)<meters(2.1) || Math.abs(first.x+11.02)<meters(2.82) ||
           Math.abs(last.x+12.18)<meters(2.1) || Math.abs(last.x+11.02)<meters(2.82))) continue;
      tangent.subVectors(last,first).setY(0);
      const length=tangent.length()/meters(1);
      if (length<.009) continue;
      tangent.normalize();
      const sections=Math.ceil(length/1.2);
      for (let section=0;section<sections;section++) {
        // Trim the stone edging on both the causeway and its overlapping
        // approach. Leave the full intersecting carriageway clear.
        const mid=first.clone().lerp(last,(section+.5)/sections);
        if (Math.abs(mid.x+25.9021)<.4 && Math.abs(mid.z+22.8689)<.4 &&
            lineDistance(mid.x,mid.z,modernRoads.beishan[0])<meters(6.8)) continue;
        if (mid.z>35 && mid.x<8 && mid.x> -16 &&
            modernRoads.nanshan.slice(0,4).some(line=>lineDistance(mid.x,mid.z,line)<meters(6.8))) continue;
        if (road.userData.pavingOnly) {
          if ((mid.z>29 && mid.z<32 && lineDistance(mid.x,mid.z,fishToSu)<meters(1.65)) ||
              (mid.z> -14 && mid.z< -11 && lineDistance(mid.x,mid.z,jadeToSu)<meters(1.9))) continue;
        }
        const base=vertices.length/3;
        for (const along of [section/sections+.004/length,(section+1)/sections-.004/length]) {
          const center=first.clone().lerp(last,along);
          for (const [width,height] of profile) {
            vertices.push(center.x-tangent.z*meters(width),center.y+meters(height),center.z+tangent.x*meters(width));
            coords.push(along*length/1.7,(width+height)*2);
          }
        }
        for (let row=base;row<base+5;row++) indices.push(row,row+1,row+6,row+1,row+7,row+6);
        for (let row=1;row<5;row++) indices.push(base,base+row,base+row+1,base+6,base+row+7,base+row+6);
      }
    }
  }
  if (!indices.length) return;
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(coords,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const {map,normalMap,roughnessMap,aoMap,aoMapIntensity,normalScale}=road.material;
  const trim=new T.Mesh(geometry,new T.MeshStandardMaterial({
    map,normalMap,roughnessMap,aoMap,aoMapIntensity,normalScale,color:0xc9d6d5,roughness:.89,side:T.DoubleSide,
  }));
  trim.name='青石道牙';
  trim.userData.gazePass=true;
  trim.raycast=()=>{};
  trim.receiveShadow=true;
  road.add(trim);
}

export function prepareRoadRoutes(entries) {
  // Keep reference lines out of junction snapping, paving and walkway collision.
  const routes=entries.filter(route=>route.layer!=='trails')
    .map(route=>({...route,points:clean(route.points)})).filter(route=>route.points.length>1);
  weldRoutes(routes);
  snapRoutes(routes);
  const prepared=[];
  for (const route of routes) {
    const rows=roadSections(route.points,route.width,route.closed);
    if (route.bridgeFan) {
      // Carry the full 8.24 m clear bridge deck through the fork.
      for (const row of rows) row.halfWidth=lerp(meters(4.12),row.halfWidth,smoothstep(row.along,meters(3),meters(25)));
    }
    if ((route.taperStart || route.taperEnd) && rows.length) {
      for (const row of rows) {
        const taper=(width,d)=>lerp(width??route.width,route.width,smoothstep(d,0,meters(38)))/2;
        row.halfWidth=Math.min(row.halfWidth,taper(route.taperStart,row.along),
          taper(route.taperEnd,rows.at(-1).along-row.along));
      }
    }
    if (rows.length>1) prepared.push({...route,rows});
  }
  return prepared;
}

export function buildRoads(parent, entries, elevation, bankDistance, pavedDecks = []) {
  const routes=prepareRoadRoutes(entries);
  const priority=['gravel','flagstone','dirt'];
  const stonework=[];
  const embankments=parent.children.filter(child=>child.userData.staticEmbankment);
  const surfaces=[
    ...pavedDecks.map(geometry=>({geometry,kind:'flagstone'})),
    ...embankments.map(({geometry,userData})=>({geometry,mask:true,accept:i=>userData.pavingOnly || (i%36>=12 && i%36<24)})),
  ];
  routes.sort((a,b)=>priority.indexOf(a.kind)-priority.indexOf(b.kind) || b.width-a.width);
  for (const route of routes) {
    const geometry=pave(route,elevation,bankDistance,stonework);
    if (geometry) surfaces.push({geometry,kind:route.kind,route});
  }
  resolveRoadSurfaces(surfaces);
  const batches=new Map();
  const paved=[];
  for (const {kind,geometry,mask,route} of surfaces) {
    if (mask) continue;
    if (!geometry.index.count) {
      geometry.dispose();
      continue;
    }
    if (route) paved.push(route);
    if (!batches.has(kind)) batches.set(kind,[]);
    batches.get(kind).push(geometry);
  }
  for (const [kind,parts] of batches) {
    const geometry=mergeGeometries(parts);
    for (const part of parts) part.dispose();
    const road=new T.Mesh(geometry,roadMaterial(kind));
    road.name=`道路 · ${kind}`;
    // Transparent paving draws after water (-2) and before contact shadows (-1).
    road.renderOrder=-1.75+.25*priority.indexOf(kind);
    road.receiveShadow=true;
    road.userData.gazePass=true;
    road.userData.plantWalkway=true;
    road.userData.footing=true;
    if (kind==='flagstone') addCurbs(road);
    parent.add(road);
  }
  if (stonework.length) {
    const geometry=mergeGeometries(stonework);
    for (const part of stonework) part.dispose();
    const stone=new T.Mesh(geometry,new T.MeshStandardMaterial({color:0xa5a391,roughness:.94,side:T.DoubleSide}));
    stone.name='道路 · 涉水桥石墩';
    stone.receiveShadow=true;
    stone.userData.gazePass=true;
    parent.add(stone);
  }
  return paved;
}
