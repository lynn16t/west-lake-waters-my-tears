import * as T from 'three';
import { ball, box, link, mesh, pigment } from './scenery.js';

const forms = {
  snow: { length:5.58, beam:1.43, roof:[[-.95,.38],[.33,1.06]], crown:.89 },
  inspection: { length:5.15, beam:1.36, roof:[[-1.06,.05]], crown:.72 },
  cargo: { length:5.72, beam:1.62, roof:[], crown:0 },
};

function skin(rows, material, parent) {
  const width = rows[0].length;
  const positions = rows.flat(2);
  const indices = [];
  const uvs = [];
  for (let row = 0; row < rows.length; row++) for (let col = 0; col < width; col++) {
    uvs.push(col/(width-1),row/(rows.length-1));
    if (row === rows.length-1 || col === width-1) continue;
    const a = row*width+col;
    indices.push(a,a+1,a+width,a+1,a+width+1,a+width);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return mesh(parent,geometry,material);
}

function trim(parent, points, material, detail, radius) {
  const path = new T.CatmullRomCurve3(points.map(point=>new T.Vector3(...point)));
  mesh(parent,new T.TubeGeometry(path,detail,radius,5),material);
}

export function vessel(parent, kind) {
  const form = forms[kind];
  const root = new T.Group();
  parent.add(root);
  const boards = [0x453e31,0x635747,0x514636].map(color=>pigment(color,{side:T.DoubleSide}));
  const rim = pigment(0x322d25);
  const deck = pigment(0x766651,{side:T.DoubleSide});
  const seam = pigment(0x524637);
  const canvas = pigment(0x363630,{side:T.DoubleSide});
  canvas.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 weaveUv;\n' + shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nweaveUv = uv;');
    shader.fragmentShader = 'varying vec2 weaveUv;\n' + shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float grain = sin(weaveUv.x*395.+sin(weaveUv.y*91.)*.75);
      float stitch = sin(weaveUv.y*216. + sin(weaveUv.x*70.)*.64);
      diffuseColor.rgb *= .87 + .08*grain + .068*stitch + .07*sin(weaveUv.x*16.)*cos(weaveUv.y*10.);
    `);
  };
  const cane = pigment(0x625849);
  const curve = (t,side,level) => {
    const fullness = Math.max(.008,Math.sin(Math.PI*t)**.72);
    const kick = .31 * (1 - Math.sin(Math.PI*t))**2.7;
    const halfBeam = form.beam*.5*fullness;
    return [side*halfBeam*(.65+.35*level),-.195+.535*level+kick,(t-.5)*form.length];
  };
  const stations = Array.from({length:37},(_,i)=>i/36);
  for (const side of [-1,1]) {
    const courses = [0,.29,.61,.83,1];
    for (let i = 0; i < courses.length-1; i++) {
      skin(stations.map(t=>[curve(t,side,courses[i]),curve(t,side,courses[i+1]+.008)]),boards[i%3],root);
    }
    for (const level of [.62,1]) trim(root,stations.map(t=>curve(t,side,level)),rim,40,level === 1?.028:.013);
  }
  skin(stations.map(t=>[curve(t,-1,0),curve(t,1,0)]),boards[0],root);
  const floorStations = stations.filter(t=>t>=.1 && t<=.9);
  skin(floorStations.map(t=>[-1,1].map(side=>{
    const [x,,z] = curve(t,side,.76);
    return [x*.98,.215,z];
  })),deck,root);
  for (let i=0;i<16;i++) {
    const t = .126+i*.049;
    const [x,,z] = curve(t,1,.76);
    box(root,i%4===0?seam:boards[1],0,.220,z,x*1.94,.014,.019);
  }
  for (const z of [-form.length*.39,form.length*.39]) {
    box(root,seam,0,.3,z,form.beam*.44,.11,.23);
    link(root,rim,[0,.34,z],[0,.44,z],.037,.031,6);
  }
  if (kind !== 'inspection') box(root,seam,.46,.37,form.length*.295,.10,.21,.13);

  const roofHalf = form.beam*.482;
  const arc = (angle,z,radius = roofHalf) => [radius*Math.cos(angle),.315+form.crown*Math.sin(angle)**.87,z];
  const arch = Array.from({length:21},(_,i)=>i*Math.PI/20);
  for (const [start,end] of form.roof) {
    const span = end-start;
    skin(Array.from({length:9},(_,i)=>arch.map(a=>arc(a,start+span*i/8))),canvas,root);
    for (const t of [0,.06,.32,.66,.94,1]) trim(root,arch.map(a=>arc(a,start+span*t,roofHalf+.009)),t===0 || t===1?cane:rim,22,t===0 || t===1?.023:.007);
    for (const side of [-1,1]) {
      link(root,cane,[side*roofHalf,.326,start],[side*roofHalf,.326,end],.021,.021,6);
      for (const z of [start,end]) link(root,cane,[side*roofHalf,.23,z],[side*roofHalf,.51,z],.020,.014,6);
    }
  }
  if (kind === 'cargo') {
    for (const [x,z] of [[-.29,-.90],[.29,-.67],[-.10,-.20]]) {
      mesh(root,new T.CylinderGeometry(.222,.169,.247,13),cane,x,.34,z);
      mesh(root,new T.TorusGeometry(.21,.021,5,18),rim,x,.457,z).rotation.x = -Math.PI/2;
      ball(root,boards[0],x,.447,z,.202,.09,.192);
    }
  }
  for (const part of root.children) part.castShadow=part.receiveShadow=true;
  return root;
}
