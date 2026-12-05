import * as T from 'three';
import { readFile } from 'node:fs/promises';
import { LakeScene } from '../src/scene.js';
import { chapters } from '../src/history.js';
import { modernPaths } from '../src/modern-survey.js';
import { shoreLandings } from '../src/modern-sites.js';
import { meters as m } from '../src/world.js';
import { audit, silhouette } from './round4-audit.mjs';

// Substitute image data for this geometry-only run. Terrain still uses both shipped DEM grids.
const handleFetch=globalThis.fetch;
globalThis.fetch=async (input,options)=>{
  if (!String(input).startsWith('/assets/')) return handleFetch(input,options);
  return new Response(await readFile(new URL('../public'+input,import.meta.url)));
};
T.TextureLoader.prototype.load=function(url,loaded) {
  const size=240;
  const texture=new T.Texture({width:size,height:size});
  if (loaded) queueMicrotask(()=>loaded(texture));
  return texture;
};
const pixels=new Uint8ClampedArray(240*240*4).fill(255);
const context={drawImage(){},getImageData:()=>({data:pixels}),fillRect(){},strokeRect(){},fillText(){}};
globalThis.document={createElement:()=>({getContext:()=>context})};

const noop=()=>{};
const s=Object.assign(Object.create(LakeScene.prototype),{
  stage:new T.Scene(),camera:new T.PerspectiveCamera(64,2.1,m(.1),320),
  renderer:{domElement:{height:620}},
  water:{setModern:noop},handlers:{reduced:true},snow:{mesh:new T.Group()},
  applyLakeLight:noop,refreshBlockers:noop,sightGuides:noop,peopleGuides:noop,
  enter(chapter) { this.loadWorld(chapter); },
});
const vec=(x,y,z)=>new T.Vector3(x,y,z);
const report={epochs:{},routeGrass:{},silhouette:silhouette(s)};
const today=chapters.at(-1);
await s.start(today);
const paths={
  bai:modernPaths.bai,
  su:modernPaths.su,
  xiying:[shoreLandings.xiying,s.world.sites.get('xiying').position],
  moon:[s.world.sites.get('moon').position,modernPaths.bai[0]],
};
const numbered=['scenery','walkway','feet','stoneShrub'];
for (const [name,points] of Object.entries(paths)){
  const curve=new T.CatmullRomCurve3(points.map(([x,z])=>vec(x,0,z)));
  const samples={poses:0,checked:0,maximumGrass:0,scenery:0,walkway:0,feet:0};
  for(let i=0;i<=16;i++){
    const {x,z}=curve.getPointAt(i/16);
    const y=s.floor(x,z)+m(3.75);
    s.lawn.update(vec(x,y,z));
    const result=audit({...s,world:{root:new T.Group()},vegetation:{root:new T.Group()}});
    samples.poses++;
    samples.checked+=result.checked;
    samples.maximumGrass=Math.max(samples.maximumGrass,result.checked);
    for(const key of numbered.slice(0,3)) samples[key]+=result[key];
  }
  report.routeGrass[name]=samples;
}
for(const chapter of chapters){
  s.loadWorld(chapter);
  const [x,,z]=chapter.position;
  s.lawn.update(vec(x,s.terrainHeight(x,z)+m(4),z));
  report.epochs[chapter.id]=audit(s);
}
console.log(JSON.stringify(report,null,2));
if ([...Object.values(report.epochs),...Object.values(report.routeGrass)]
  .some(result=>numbered.some(key=>result[key]>0))) process.exitCode=1;
if (!report.epochs.today.moonSpecimenWillows) {
  console.error('平湖秋月的沿岸柳树未通过净空筛选');
  process.exitCode=1;
}
