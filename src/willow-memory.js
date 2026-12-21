import * as T from 'three';
import { createInkTree, updateTreeLOD } from './ink-flora.js';
import { meters } from './world.js';
import { historicYadi, suWillowPlantingSpots } from './su-campaign-data.js';
import { removeTree } from './scenery.js';
import { willowVisitor } from './figures.js';

export function plantedSite(state) {
  if (!state?.willowPlanted) return null;
  return suWillowPlantingSpots.find(s=>s.id===state.willowPlantingSpotId) ?? suWillowPlantingSpots[0];
}

// The two mapped planting sites share the same horizontal anchor in both eras.
// Local coordinates point inward across the path and along it away from the arch.
function frame(site) {
  const [x,z]=site.pos;
  const bearing=Math.atan2(x-historicYadi[0],z-historicYadi[1]) + Math.atan2(8,42);
  const tx=Math.sin(bearing),tz=Math.cos(bearing);
  return (across,along)=>[x+meters(tz*across+tx*along),z+meters(-tx*across+tz*along)];
}

// Create tapered shoots with folded, lance-shaped leaves, in metres.
function sprays(paths) {
  const points=[],colors=[],indices=[];
  function triangle(a,b,c,tint) {
    const i=points.length/3;
    points.push(...a,...b,...c);
    for (let j=0;j<3;j++) colors.push(...tint);
    indices.push(i,i+1,i+2);
  }
  const group=new T.Group();
  const bark=new T.MeshLambertMaterial({color:0x67562d});
  paths.forEach((path,k)=>{
    const curve=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)));
    group.add(new T.Mesh(new T.TubeGeometry(curve,14,.004,4,false),bark));
    for (let j=1;j<=17;j++) {
      const t=j/18, base=curve.getPointAt(t);
      const yaw=k*1.37+j*2.85;
      const dir=new T.Vector3(Math.cos(yaw),0,Math.sin(yaw));
      const reach=.085+.065*Math.sin(t*Math.PI);
      const half=new T.Vector3(-dir.z,0,dir.x).multiplyScalar(.013+.005*Math.sin(j));
      const mid=base.clone().addScaledVector(dir,reach*.54);
      mid.y-=.018+t*.018;
      const end=base.clone().addScaledVector(dir,reach*.8);
      end.y-=.09+.065*t;
      const ridge=mid.clone();ridge.y+=.009;
      for (const sign of [-1,1]) {
        const edge=mid.clone().addScaledVector(half,sign);
        const color=new T.Color([0x74a832,0x95be49,0x568e34,0x87b640][(k+j)%4]).multiplyScalar(1+sign*.14);
        triangle(base,edge,ridge,color);
        triangle(ridge,edge,end,color);
      }
    }
  });
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const leaves=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
  leaves.castShadow=true;
  group.add(leaves);
  return group;
}

function sapling() {
  const paths=[];
  for (let k=0;k<9;k++) {
    const h=.59+k*.109,a=k*2.4, r=.47-k*.032;
    const point=(d,y)=>[.045*h+Math.cos(a)*r*d,y,Math.sin(a)*r*d];
    paths.push([point(0,h),point(.45,h+.19),point(.91,h+.23),point(1,h+.04+k*.021)]);
  }
  const root=sprays(paths);
  const stem=new T.Mesh(new T.CylinderGeometry(.009,.033,1.68,8),new T.MeshLambertMaterial({color:0x705334}));
  stem.position.set(.036,.79,0);
  stem.rotation.z=-.045;
  stem.castShadow=true;
  root.add(stem);
  const soil=new T.Group();
  soil.name='soil';
  const clod=new T.DodecahedronGeometry(1,0);
  const dirt=new T.MeshLambertMaterial({color:0x655133,flatShading:true});
  for (let i=0;i<27;i++) {
    const angle=i*2.4,r=.065*Math.sqrt(i);
    const piece=new T.Mesh(clod,dirt);
    piece.scale.set(.16-r*.25,.12-r*.19,.12-r*.14);
    piece.position.set(r*Math.sin(angle),.018,r*Math.cos(angle));
    piece.rotation.y=angle;
    piece.receiveShadow=true;
    soil.add(piece);
  }
  root.add(soil);
  root.scale.setScalar(meters(1));
  return root;
}

export function syncWillow(scene) {
  const site=scene.handlers?.willowSite?.();
  const age=site && (scene.modern?'today':scene.campaignStage==='W3'?'song':null);
  const key=age && age+site.id;
  if (scene.world.willow?.name===key) return scene.world.willow;
  if (scene.world.willow) {
    scene.world.willow.visible=false;
    removeTree(scene.world.willow);
  }
  scene.world.willow=null;
  if (!age) return;
  const [x,z]=site.pos;
  const root=age==='song'?sapling():createInkTree('ezShoreWillow');
  if (age==='today') {
    root.userData.variant=1;
    updateTreeLOD(root,0);
    root.scale.set(meters(9),meters(10.6),meters(9));
    const [inX,inZ]=frame(site)(1,0);
    root.rotation.y=Math.atan2(x-inX,z-inZ);
  }
  root.position.set(x,scene.floor(x,z,true)-meters(.025),z);
  root.name=key;
  scene.world.root.add(root);
  root.updateMatrixWorld(true);
  scene.world.willow=root;
  return root;
}

const ease=t=>T.MathUtils.smoothstep(t,0,1);

// Capture the last Song frame before unloading its world. Keep it on screen
// through collider rebuild and shader compilation, then dissolve over live W4.
export async function willowMontage(scene,site,dialog,returnToday) {
  const reduced=scene.handlers.reduced;
  const canvas=dialog.querySelector('canvas'), label=dialog.querySelector('small');
  const skip=dialog.querySelector('button');
  const local=frame(site);
  const [x,z]=site.pos;
  let skipped=false,visitor,fronds;
  const stop=event=>{event.preventDefault();skipped=true;};
  const fit=()=>{
    const box=scene.container.getBoundingClientRect();
    Object.assign(dialog.style,{left:box.left+'px',top:box.top+'px',width:box.width+'px',height:box.height+'px'});
  };
  const animate=(duration,draw)=>new Promise((resolve,reject)=>{
    let start;
    function step(now) {
      start??=now;
      const t=skipped?1:Math.min(1,(now-start)/duration);
      try { draw(t); } catch (error) { reject(error); return; }
      if (t===1) resolve(); else requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  });
  const pose=t=>{
    const [cx,cz]=local(3.5+4.3*t,2.3+7.7*t);
    scene.camera.position.set(cx,meters(3.25+1.1*t),cz);
    scene.pointCamera({x,y:meters(1.55+4.05*t),z});
    scene.updateView();
  };
  scene.stopTravel();
  scene.endWalking();
  scene.clearInput();
  scene.velocity.setScalar(0);
  fit();
  window.addEventListener('resize',fit);
  window.addEventListener('scroll',fit,true);
  dialog.addEventListener('cancel',stop);
  skip.onclick=stop;
  dialog.dataset.phase='plant';
  label.textContent='北宋 · 压堤桥';
  canvas.style.opacity='0';
  dialog.showModal();
  try {
    await scene.sceneReady;
    const young=syncWillow(scene);
    pose(0);
    const soil=young.getObjectByName('soil');
    const ground=young.position.y;
    young.visible=false;
    await animate(reduced?1200:2600,t=>{
      const settle=reduced?1:ease((t-.08)/.46);
      young.position.y=ground+meters(.18)*(1-settle);
      young.rotation.z=(settle-1)*.27;
      young.visible=reduced || t>.075;
      soil.visible=settle>.95;
      soil.scale.setScalar(reduced?1:ease((t-.48)/.22));
    });
    if (!skipped) {
      const source=scene.renderer.domElement;
      canvas.width=source.width;canvas.height=source.height;
      scene.drawScene(performance.now());
      canvas.getContext('2d').drawImage(source,0,0);
      canvas.style.opacity='1';
      dialog.dataset.phase='passing';
      await new Promise(requestAnimationFrame);
    }
    returnToday();
    await scene.sceneReady;
    pose(0);
    scene.drawScene(performance.now());
    label.textContent='今景 · 压堤桥';
    dialog.dataset.phase='return';
    await animate(reduced?120:1650,t=>{canvas.style.opacity=String(1-ease(t));});
    if (!skipped && !reduced) {
      fronds=sprays(Array.from({length:6},(_,i)=>{
        const x=i*.16,y=.05*Math.cos(i*7),tip=.5+.32*Math.sin(i*4);
        return [[x,0,0],[x+.04,y-.21,0],[x+.1,y-.39,.04],[x+.18,y-.44-tip,.08]];
      }));
      scene.stage.add(fronds);
      fronds.scale.setScalar(meters(1));
    }
    await animate(reduced?1:2450,t=>{
      pose(ease(t));
      if (!fronds) return;
      const width=1.1*scene.camera.aspect;
      fronds.position.set(-width-.99+(width*2+1.16)*ease(t),.74+.15*Math.cos(t*6),-1.15)
        .multiplyScalar(meters(1)).applyQuaternion(scene.camera.quaternion).add(scene.camera.position);
      fronds.quaternion.copy(scene.camera.quaternion);
    });
    if (!skipped) {
      dialog.dataset.phase='today';
      if (!reduced) visitor=willowVisitor(scene.stage);
      await animate(4600,t=>{
        if (!visitor) return;
        const [px,pz]=local(6.2,-6.4+5.4*t);
        visitor.walk(px,scene.floor(px,pz,true),pz,t,scene.camera);
      });
    }
  } finally {
    removeTree(fronds);
    visitor?.dispose();
    canvas.width=canvas.height=1;
    dialog.close();
    skip.onclick=null;
    dialog.removeEventListener('cancel',stop);
    window.removeEventListener('resize',fit);
    window.removeEventListener('scroll',fit,true);
    scene.reportNavigation();
  }
}
