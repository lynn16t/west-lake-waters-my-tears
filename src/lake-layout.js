import { geography } from './history.js';
import { modernPaths, modernWater } from './modern-survey.js';

export function smoothHistoricShore(points) {
  let ring = points;
  for (let pass=0; pass<2; pass++) {
    ring = ring.flatMap(([x,z],i) => {
      const [nx,nz] = ring[(i+1)%ring.length];
      return [[x*.85+nx*.15,z*.85+nz*.15],[x*.15+nx*.85,z*.15+nz*.85]];
    });
  }
  return ring;
}

export const historicShore = smoothHistoricShore(geography.lake);
const [gx,gz,grx,grz]=geography.gushan;
const historicLandforms=[
  [gx,gz,grx*Math.sqrt(.94),grz*Math.sqrt(.94)],
  [6.9,32.8,7.1*Math.sqrt(.695),6.05*Math.sqrt(.695)],
];
export const historicBanks=[historicShore,...historicLandforms.map(([x,z,rx,rz])=>
  Array.from({length:96},(_,i)=>{
    const angle=i*Math.PI/48;
    return [x+rx*Math.cos(angle),z+rz*Math.sin(angle)];
  }))];
const margin = 2;

function waterSurvey(polygons) {
  const rows = new Map();
  let minX = Infinity, maxX = -Infinity;
  for (const [polygon,rings] of polygons.entries()) for (const ring of rings) {
    for (let i=0;i<ring.length;i++) {
      const [x,z] = ring[i];
      const [nx,nz] = ring[(i+1)%ring.length];
      minX = Math.min(minX,x);
      maxX = Math.max(maxX,x);
      const dx = nx-x, dz = nz-z;
      const length2 = dx*dx+dz*dz;
      if (!length2) continue;
      const edge = { x,z,nx,nz,dx,dz,minX:Math.min(x,nx)-margin,maxX:Math.max(x,nx)+margin,
        mask:1<<polygon,length2 };
      for (let row = Math.floor(Math.min(z,nz)-margin);row<=Math.floor(Math.max(z,nz)+margin);row++) {
        if (!rows.has(row)) rows.set(row,[]);
        rows.get(row).push(edge);
      }
    }
  }
  return (x,z) => {
    const edges = rows.get(Math.floor(z));
    if (!edges || x<minX-margin || x>maxX+margin) return margin;
    let crossings = 0, best = margin*margin;
    for (const edge of edges) {
      if ((edge.z>z)!==(edge.nz>z) && x<edge.x+(z-edge.z)*edge.dx/edge.dz) crossings ^= edge.mask;
      if (x<edge.minX || x>edge.maxX) continue;
      const t = Math.max(0,Math.min(1,((x-edge.x)*edge.dx+(z-edge.z)*edge.dz)/edge.length2));
      best = Math.min(best,(x-edge.x-t*edge.dx)**2+(z-edge.z-t*edge.dz)**2);
    }
    return Math.sqrt(best)*(crossings ? -1 : 1);
  };
}

const outerHistoricBank=waterSurvey([[historicShore]]);
export function historicBankDistance(x,z) {
  let distance=outerHistoricBank(x,z);
  for (const [cx,cz,rx,rz] of historicLandforms) {
    const radius=Math.hypot((x-cx)/rx,(z-cz)/rz);
    distance=Math.max(distance,(1-radius)*Math.min(rx,rz));
  }
  return distance;
}
const surveyedBank=waterSurvey(modernWater);
// The lake polygons omit the approaches to Jindai and Broken Bridge.
// Extend the actual bank to the abutments, leaving the arch openings wet.
const baiBanks=[[2,3.861,-31.137,.187],[4,11.6985,-41.6239,.205]].map(([i,cx,cz,gap])=>{
  const [x,z]=modernPaths.bai[i],[u,v]=modernPaths.bai[i+1];
  const len=Math.hypot(u-x,v-z);
  return {cx,cz,gap,dx:(u-x)/len,dz:(v-z)/len};
});
export function modernBankDistance(x,z) {
  let d=surveyedBank(x,z);
  // The widened Guozhuang court ends at the masonry quay.
  if (x> -34.8 && x< -32.7 && z> -2.5 && z<.4)
    d=Math.max(d,Math.min(-33.04-x,x+34.65,1.09-Math.abs(z+1.07)));
  if (x<1 || x>15 || z> -28 || z< -45) return d;
  for (const {cx,cz,gap,dx,dz} of baiBanks) {
    const along=Math.abs((x-cx)*dx+(z-cz)*dz);
    const across=Math.abs((x-cx)*dz-(z-cz)*dx);
    const halfWidth=.175+.15*Math.min(1,Math.max(0,along-gap)/.9);
    const bank=Math.min(halfWidth-across,along-gap,2.05-along);
    d=Math.max(d,bank);
  }
  return d;
}
export const fishPoolDistance = waterSurvey([modernWater[6]]);
export const modernCoast = modernWater.reduce((longest,[ring])=>ring.length>longest.length ? ring : longest,[]);
export const closedRing = ring => [...ring,ring[0]];
