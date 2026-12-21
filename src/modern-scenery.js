import * as T from 'three';
import { replaceShell } from './model-assets.js';
import { gardenWall } from './architecture-details.js';
import { architectureMaterial } from './architecture-materials.js';
import { vessel } from './boats.js';
import { gushanGradingPads } from './gushan-pads.js';
import { buildGushanEast } from './gushan-east.js';
import { buildGushanWest } from './gushan-west.js';
import { inkGeometry, inkMaterial } from './ink-flora.js';
import { modernBankDistance } from './lake-layout.js';
import { modernSites, poolsStele, poolTowers, shoreLandings, towerSite, westLakePoint } from './modern-sites.js';
import { fishPlan, fishRing, gushanSouthWalk, guozhuangBridge, guozhuangJetty, islandBuildings, jingciPool, jingciStele, jingciSteps,
  jingciVisit, modernCompounds, qianwangArchway, quyuanWaterfront, wenlanSteps, xilingBridgePlan, yueSpiritWay,
  yueTombs } from './modern-plans.js';
import { modernPaths, xiaoyingShore } from './modern-survey.js';
import { archedBridge, auditBuilding, auditWall, ball, batchMasonry, batchTrees, box, embankment, entranceSteps, foundationGrade, mesh, pigment,
  randomizer, shorePavilion, shorePlaque, stoneFooting, stoneWalk, tree } from './scenery.js';
import { meters, metersPerUnit } from './world.js';
import { surveyRoads, projectRoadNetwork } from './road-network.js';
import { buildRoads, roadAlignment, roadGroundOffset, stoneDeckPaving } from './roads.js';

const TAU = Math.PI*2;
const hallFoundationOverhang = .69;

function situated(parent,[x,z],elevation,rotation=0,minimum=.75) {
  const root=new T.Group();
  root.position.set(x,Math.max(meters(minimum),elevation(x,z)),z);
  root.rotation.y=rotation;
  root.scale.setScalar(meters(1));
  parent.add(root);
  return root;
}

function courtyardHall(parent,footprint,elevation,palette,{temple=false,label,double=false,deck,gate=false,batch=true,style}={}) {
  const [x,z,width,depth,angle]=footprint;
  const root=situated(parent,[x,z],elevation,angle,deck===undefined?.75:0);
  root.userData.structure=label??'园林院落';
  const corners=style==='oct' ? 8 : style==='hex' ? 6 : 4;
  const foundationWidth=width+2*hallFoundationOverhang, foundationDepth=depth+2*hallFoundationOverhang;
  const grade=foundationGrade(root,elevation,0,0,foundationWidth,foundationDepth);
  root.position.y=deck===undefined ? root.position.y+meters(Math.max(0,grade.high+.10)) : meters(deck-.22);
  const gallery=style==='gallery', pavilion=corners>4, waterside=style==='waterside', doubleOpen=style==='double-open';
  const open=['gallery','open','stele','bronze','bell','drum','waterside','hex','oct','double-open'].includes(style);
  const levels=gallery ? 2.72 : pavilion ? 2.95 : waterside ? 3.05 : doubleOpen ? 3.42
    : temple && width>19 ? 5.03 : Math.min(4.55,2.68+width*.091);
  const bays=gallery ? Math.max(3,Math.round(width/3)) : width>31 ? 7 : width>16 ? 5 : width>6.7 ? 3 : 1;
  const timber=style==='bronze' ? palette.bronzeTimber : temple ? palette.templeTimber : palette.timber;
  stoneFooting(root,palette.stone,elevation,{width:pavilion ? width*.86+.68 : foundationWidth,
    depth:pavilion ? width*.86+.68 : foundationDepth,top:.07,corners});
  if (deck===undefined) for (const side of [-1,1]) {
    const edge=pavilion ? (width*.43+.39)*Math.cos(Math.PI/corners) : depth*.5+.38;
    entranceSteps(root,palette.stoneLight,elevation,{edge,width:width*.38,top:.22,side});
  }
  const shellStart=root.children.length;
  const finish=style==='bronze' ? {...palette,timber,roof:palette.bronzeRoof,ridge:palette.bronzeRidge} : {...palette,timber};
  shorePavilion(root,finish,{width,depth,eaves:gate ? 3.55 : levels,
    rise:gate ? 1.58 : gallery ? 1.18 : pavilion ? 1.65 : 2.01+width*.058,
    corners,bays,double:double || ['bronze','bell','drum','double-open'].includes(style),
    ridge:pavilion ? 0 : width*.38,
    label,hall:!gate&&!open,passage:gate||gallery||style==='bronze'||doubleOpen,stele:style==='stele',temple});
  if (style==='bronze') {
    for (const [y,lip] of [[-.095,1.30],[.02,1.10],[.115,1.22]]) {
      box(root,palette.stoneLight,0,y,0,width+lip,.13,depth+lip).userData.footing=true;
    }
  }
  if (style==='bell') {
    mesh(root,new T.CylinderGeometry(.64,1.14,1.60,16),palette.bronzeRidge,0,1.83,0);
    mesh(root,new T.CylinderGeometry(1.15,1.19,.13,16),palette.bronzeRidge,0,1.06,0);
    box(root,palette.timber,0,2.72,0,.22,.42,.22);
  }
  if (style==='drum') {
    const drum=mesh(root,new T.CylinderGeometry(.93,.93,.83,16),palette.temple,0,1.59,.24);
    drum.rotation.x=Math.PI/2;
    const face=mesh(root,new T.CylinderGeometry(.87,.87,.055,16),palette.brass,0,1.59,.68);
    face.rotation.x=Math.PI/2;
    box(root,palette.timber,0,.71,.22,1.75,.95,.91);
  }
  if (label==='文澜阁') replaceShell(root,shellStart,'hall_wenlan',[0,.17,0],undefined,
    model=>shorePlaque(model,label,2.86,6.578,3.07));
  if (batch) batchMasonry(root);
  return root;
}

function entranceWings(parent,point,angle,elevation,palette,{name,inner,width,height,depth}) {
  const root=situated(parent,point,elevation,angle);
  root.userData.structure=name;
  for (const side of [-1,1]) {
    const x=side*(inner+width/2);
    const wall=gardenWall(root,palette,{x,width,height,depth});
    const foot=stoneFooting(root,palette.stone,elevation,{x,width:width+.05,depth:depth+.08,top:.051});
    auditWall(root,name,[wall,foot]);
  }
  batchMasonry(root);
  return root;
}

function compoundWall(parent,{point},line,elevation,palette,{temple=true,height=temple?1.96:1.72}={}) {
  const material=temple ? palette.temple : palette.wall;
  const footTop=temple ? .28 : .24, bodyDepth=temple ? .40 : .30;
  const footDepth=temple ? .55 : .44, bandDepth=temple ? .60 : .48, capDepth=temple ? .47 : .38;
  for (let i=1;i<line.length;i++) {
    const [ax,az]=point(...line[i-1]), [bx,bz]=point(...line[i]);
    const angle=-Math.atan2(bz-az,bx-ax);
    const length=Math.hypot(bx-ax,bz-az)*metersPerUnit;
    const runs=Math.ceil(length/2.6);
    const sample=j=>[T.MathUtils.lerp(ax,bx,j/runs),T.MathUtils.lerp(az,bz,j/runs)];
    const land=Array.from({length:runs+1},(_,j)=>elevation(...sample(j)));
    for (let start=0;start<runs;) {
      let end=start+1;
      while (end<runs && Math.abs(land[end]-land[start])<meters(.07) &&
          Math.abs(land[end+1]-land[start])<meters(.07)) end++;
      const root=situated(parent,sample((start+end)/2),elevation,angle);
      const width=length*(end-start)/runs;
      stoneFooting(root,palette.stone,elevation,{width,depth:footDepth,top:footTop});
      box(root,material,0,footTop+height/2,0,width,height,bodyDepth);
      box(root,palette.ridge,0,footTop+height+.06,0,width,.12,bandDepth);
      const ridge=box(root,palette.roof,0,footTop+height+.15,0,width,.11,capDepth);
      ridge.rotation.x=Math.PI/4;
      auditWall(root,parent.userData.structure);
      start=end;
    }
  }
}

function axialSteps(parent,{angle,point},steps,elevation,palette) {
  for (const [front,back,width,low,high] of steps) {
    const count=Math.ceil((high-low)/.165);
    const run=(front-back)/count;
    for (let i=0;i<count;i++) {
      const step=situated(parent,point(0,front-(i+.5)*run),()=>meters(low),angle);
      if (!i) step.userData.walkLine=[point(0,front),point(0,back)];
      stoneFooting(step,palette.stoneLight,elevation,{width,depth:run,top:(high-low)*(i+1)/count+.075}).userData.footing=true;
    }
  }
}

function gardenPool(parent,{point,angle},[cx,cz,width,depth],baseHeight,elevation,palette) {
  const pool=situated(parent,point(cx,cz),()=>meters(baseHeight),angle,0);
  const rim=.62;
  const bed=box(pool,palette.darkerStone,0,-.50,0,width+.28,.12,depth+.28);
  bed.castShadow=false;
  const waterMaterial=palette.pondWater ??= pigment(0x4f7f78,{roughness:.20,metalness:.24});
  const water=box(pool,waterMaterial,0,-.05,0,width+.08,.04,depth+.08);
  water.castShadow=false;
  water.receiveShadow=true;
  water.userData.gazePass=true;
  for (const side of [-1,1]) {
    const z=side*(depth+rim)/2;
    box(pool,palette.stone,0,-.30,z,width+2*rim,.82,rim);
    const cap=box(pool,palette.stoneLight,0,.08,z,width+2*rim+.08,.12,rim+.06);
    cap.userData.footing=true;
  }
  for (const side of [-1,1]) {
    const x=side*(width+rim)/2;
    box(pool,palette.stone,x,-.30,0,rim,.82,depth);
    const cap=box(pool,palette.stoneLight,x,.08,0,rim+.06,.12,depth+.04);
    cap.userData.footing=true;
  }
  return pool;
}

function moonGateWall(parent,{point,angle},[cx,cz],yaw,width,height,elevation,palette,name,temple=false) {
  const gate=situated(parent,point(cx,cz),elevation,angle+yaw);
  gardenWall(gate,palette,{width,height,depth:.36,temple,moon:true});
  const wing=(width-2.75)/2;
  for (const side of [-1,1]) {
    if (wing>.2) stoneFooting(gate,palette.stone,elevation,{x:side*(width/2-wing/2),width:wing,depth:.48,top:.21});
    box(gate,palette.stoneLight,0,.12,side*.32,2.25,.12,.30).userData.footing=true;
  }
  box(gate,palette.stoneLight,0,.13,0,2.10,.22,.40).userData.footing=true;
  auditWall(gate,name);
  return gate;
}

function taihuPeak(parent,palette,point,baseHeight,seed,{height=3.6,width=1.55,depth=1.50,plinth=false}={}) {
  const rng=randomizer(seed);
  const root=situated(parent,point,()=>meters(baseHeight),0,0);
  if (plinth) {
    box(root,palette.stone,0,-.22,0,width*1.35,.58,depth*1.25);
    box(root,palette.stoneLight,0,.11,0,width*1.44,.12,depth*1.34).userData.footing=true;
  }
  const base=plinth ? .14 : -.18;
  const start=root.children.length;
  const main=mesh(root,rockProfile(rng,'pierced'),palette.rock,0,base,0);
  main.scale.set(width,height,depth);
  main.rotation.set((rng()-.5)*.10,rng()*TAU,(rng()-.5)*.10);
  for (const [ox,oz,sx,sy,sz,kind] of [
    [-width*.58,depth*.22,width*.62,height*.42,depth*.58,'ridge'],
    [width*.56,-depth*.24,width*.54,height*.36,depth*.52,'pierced'],
    [width*.18,depth*.48,width*.48,height*.26,depth*.46,'ridge'],
  ]) {
    const piece=mesh(root,rockProfile(rng,kind),palette.rock,ox,base-.08,oz);
    piece.scale.set(sx,sy,sz);
    piece.rotation.set((rng()-.5)*.16,rng()*TAU,(rng()-.5)*.16);
  }
  replaceShell(root,start,'garden_taihu',[0,base,0],[width/2.016,height/3.384,depth/1.718]);
  return root;
}

function gardenRockCluster(parent,palette,point,elevation,seed,scale=1) {
  const rng=randomizer(seed);
  const root=situated(parent,point,elevation);
  const pieces=[
    [-.40,-.22,1.35,2.75,1.45,.25,'pierced'], [.76,-.52,1.05,2.25,1.32,-.24,'pierced'],
    [-1.42,-.46,1.22,1.92,1.40,-.54,'ridge'], [1.46,-.12,1.25,1.62,1.42,.68,'ridge'],
    [-.95,.46,1.18,1.25,1.30,.24,'ridge'], [.24,.58,1.18,1.05,1.45,-.34,'ridge'],
    [-2.20,-.08,1.25,.88,1.18,-.60,'ridge'], [2.15,.22,1.12,.82,1.12,.76,'ridge'],
  ];
  for (const [x,z,w,h,d,ang,kind] of pieces) {
    const px=x*scale, pz=z*scale;
    const ground=(elevation(point[0]+meters(px),point[1]+meters(pz))-root.position.y)/meters(1);
    const rock=mesh(root,rockProfile(rng,kind),palette.rock,px,ground-.16,pz);
    rock.scale.set(w*scale,h*scale,d*scale);
    rock.rotation.set((rng()-.5)*.16,ang+(rng()-.5)*.30,(rng()-.5)*.18);
  }
  return root;
}

function jingciForecourt(parent,{angle,point},elevation,palette) {
  axialSteps(parent,{angle,point},jingciSteps,elevation,palette);
  const {center,width,depth}=jingciPool;
  const pool=situated(parent,point(...center),elevation,angle);
  box(pool,palette.stone,0,.14,0,width,.72,depth);
  const water=box(pool,pigment(0x5f8d82,{roughness:.29,metalness:.16}),0,.54,0,width-.82,.05,depth-.82);
  water.castShadow=false;
  water.userData.gazePass=true;
  for (const side of [-1,1]) for (const [span,across,yaw] of [[width,depth,0],[depth,width,Math.PI/2]]) {
    const bank=new T.Group();
    bank.rotation.y=yaw;
    pool.add(bank);
    const z=side*(across-.42)/2;
    box(bank,palette.stoneLight,0,.65,z,span,.20,.43);
    const count=Math.ceil(span/1.75);
    for (let i=0;i<=count;i++) box(bank,palette.stone,((i/count)-.5)*(span-.4),.94,z,.19,.48,.21);
    box(bank,palette.stoneLight,0,1.14,z,span-.22,.105,.17);
  }
  const screen=situated(parent,point(-17,75),elevation,angle);
  gardenWall(screen,palette,{width:11,height:2.7,depth:.54,temple:true});
  stoneFooting(screen,palette.stone,elevation,{width:11.2,depth:.68,top:.06});
  shorePlaque(screen,'净慈禅寺',1.81,.31,3.25);
  auditWall(screen,'净慈寺 · 照壁');
}

function stoneArch(parent,position,angle,elevation,palette,name,width,height,bays,roofed) {
  const arch=situated(parent,position,elevation,angle);
  const shell=[], roof=[];
  if (bays===5) {
    // Grand 5-bay 6-pillar imperial stone archway (五间六柱冲天楼阁式石牌坊).
    const pillars=[-10.3,-6.9,-2.8,2.8,6.9,10.3];
    const pillarTop=[5.25,6.35,7.65,7.65,6.35,5.25];
    for (const [i,x] of pillars.entries()) {
      const h=pillarTop[i], major=i===2||i===3;
      const thick=major ? .62 : i===1||i===4 ? .54 : .48;
      shell.push(stoneFooting(arch,palette.stone,elevation,{x,width:thick+1.05,depth:2.25,top:.20}));
      shell.push(box(arch,palette.stoneLight,x,.56,0,thick+.34,.72,1.98));
      for (const side of [-1,1]) {
        shell.push(box(arch,palette.stone,x,.52,side*.76,thick*.72,.78,.54));
        shell.push(box(arch,palette.stoneLight,x,.96,side*.72,thick*.62,.18,.42));
      }
      shell.push(box(arch,palette.stone,x,(h+.65)/2,0,thick,h-.65,thick+.08));
      shell.push(box(arch,palette.stoneLight,x,h+.08,0,thick+.22,.20,thick+.24));
      shell.push(box(arch,palette.stone,x,h+.30,0,thick*.62,.28,thick*.62));
    }
    const spans=[
      [0,5.6,5.35,6.20,6.85,6.65,true],
      [-4.85,4.1,4.45,5.15,5.72,4.72,false],[4.85,4.1,4.45,5.15,5.72,4.72,false],
      [-8.60,3.4,3.65,4.25,4.72,3.96,false],[8.60,3.4,3.65,4.25,4.72,3.96,false],
    ];
    for (const [cx,clear,lowBeam,highBeam,eaveY,roofSpan,center] of spans) {
      shell.push(box(arch,palette.stone,cx,lowBeam,0,clear,.34,.56));
      shell.push(box(arch,palette.stoneLight,cx,(lowBeam+highBeam)/2,0,clear-.18,highBeam-lowBeam-.24,.34));
      shell.push(box(arch,palette.stoneLight,cx,highBeam,0,clear+.12,.32,.62));
      const brackets=center ? 5 : 3;
      for (let b=0;b<brackets;b++) {
        const bx=cx+(b/(brackets-1)-.5)*(clear-.75);
        roof.push(box(arch,palette.stone,bx,eaveY-.28,0,.28,.24,.88));
      }
      roof.push(box(arch,palette.stoneLight,cx,eaveY-.08,0,roofSpan,.22,1.28));
      roof.push(box(arch,palette.roof,cx,eaveY+.16,0,roofSpan+.36,.18,1.56));
      roof.push(box(arch,palette.stoneLight,cx,eaveY+.36,0,roofSpan-.14,.16,1.02));
      roof.push(box(arch,palette.ridge,cx,eaveY+.52,0,roofSpan-.32,.18,.34));
      if (center) {
        roof.push(box(arch,palette.stoneLight,cx,eaveY+.92,0,1.45,.72,.44));
        roof.push(box(arch,palette.roof,cx,eaveY+1.34,0,1.95,.18,.96));
        roof.push(box(arch,palette.ridge,cx,eaveY+1.49,0,1.65,.14,.32));
      }
    }
    shorePlaque(arch,name,5.78,.32,3.25);
    auditBuilding(arch,name,.18,width/2,.98,roof,shell);
    return;
  }
  for (let i=0;i<=bays;i++) {
    const x=(i/bays-.5)*(width-.85);
    shell.push(stoneFooting(arch,palette.stone,elevation,{x,width:1.02,depth:1.18,top:.18}));
    shell.push(box(arch,palette.stoneLight,x,.36,0,.82,.36,.95));
    shell.push(box(arch,palette.stone,x,(height+.47)/2,0,.48,height-.47,.56));
    shell.push(box(arch,palette.stoneLight,x,height-.35,0,.74,.18,.77));
  }
  roof.push(box(arch,palette.stoneLight,0,height-.16,0,width,.40,.68));
  roof.push(box(arch,palette.stone,0,height+.16,0,width+.14,.23,.80));
  if (roofed) {
    for (const [x,span,y] of [[0,width*.43,height+.65],[-width*.36,width*.27,height+.30],[width*.36,width*.27,height+.30]]) {
      roof.push(box(arch,palette.stoneLight,x,y,0,span,.30,.67));
      roof.push(box(arch,palette.stone,x,y+.20,0,span+.30,.14,1.12));
      roof.push(box(arch,palette.stoneLight,x,y+.33,0,span+.08,.14,.79));
    }
  }
  shorePlaque(arch,name,height-.15,.355,Math.min(2.2,width*.47));
  auditBuilding(arch,name,.18,width/2,.60,roof,shell);
}

function yueMemorial(parent,{point,angle},elevation,palette) {
  const divider=situated(parent,point(-36,-14),elevation,angle+Math.PI/2);
  gardenWall(divider,palette,{width:9.2,height:3.2,depth:.44,temple:true,moon:true});
  for (const side of [-1,1]) {
    stoneFooting(divider,palette.stone,elevation,{x:side*3.07,width:3.06,depth:.55,top:.21});
    box(divider,palette.stoneLight,0,.132,side*.34,2.37,.13,.32).userData.footing=true;
  }
  box(divider,palette.stoneLight,0,.141,0,2.18,.25,.43).userData.footing=true;
  auditWall(divider,'岳王庙 · 月洞门');
  stoneArch(parent,point(...yueSpiritWay.entrance),angle+Math.PI/2,elevation,palette,'墓阙门',7.4,4.1,1,false);
  for (const side of [-1,1]) {
    const root=situated(parent,point(-56,-14+side*5.1),elevation,angle);
    stoneFooting(root,palette.stone,elevation,{width:1.6,depth:1.55,top:.73});
    box(root,palette.stoneLight,0,.77,0,1.73,.12,1.67);
  }
  for (const [i,x] of yueSpiritWay.statues.entries()) for (const side of [-1,1]) {
    const figure=situated(parent,point(x,-14+side*yueSpiritWay.offset),elevation,angle+side*Math.PI/2);
    stoneFooting(figure,palette.stone,elevation,{width:1.15,depth:1.34,top:.23});
    if (i<2) {
      ball(figure,palette.stoneLight,0,1.47,.03,.23,.27,.22);
      mesh(figure,new T.CylinderGeometry(.26,.39,1.16,7),palette.stone,0,.81,0);
      box(figure,palette.stoneLight,0,1.03,.26,.22,.53,.15);
    } else {
      ball(figure,palette.stone,0,.89,0,.33,.32,.64);
      ball(figure,palette.stoneLight,0,1.23,.44,.21,.39,.27);
      for (const x of [-.23,.23]) for (const z of [-.37,.38]) {
        box(figure,palette.stone,x,.49,z,.16,.57,.17);
      }
    }
  }
  const turf=pigment(0x788752,{roughness:.99});
  for (const [name,x,z,radius] of yueTombs) {
    const tomb=situated(parent,point(x,z),elevation,angle+Math.PI/2);
    mesh(tomb,new T.CylinderGeometry(radius,radius+.10,.85,32),palette.stone,0,.27,0);
    mesh(tomb,new T.CylinderGeometry(radius+.10,radius+.10,.15,32),palette.stoneLight,0,.76,0);
    mesh(tomb,new T.SphereGeometry(radius-.16,32,10,0,TAU,0,Math.PI/2).scale(1,.45,1),turf,0,.81,0);
    box(tomb,palette.stone,0,.88,radius+.52,1.25,1.60,.29);
    box(tomb,palette.stoneLight,0,.18,radius+.52,1.64,.24,.72);
    shorePlaque(tomb,name,1.12,radius+.68,1.02);
    const barrier=radius+1.05;
    for (let i=0;i<14;i++) {
      const a=(i/14-.5)*Math.PI,b=((i+1)/14-.5)*Math.PI;
      const px=(Math.sin(a)+Math.sin(b))*barrier/2, pz=-(Math.cos(a)+Math.cos(b))*barrier/2;
      const span=2*barrier*Math.sin((b-a)/2)+.042;
      const wall=box(tomb,palette.stone,px,.46,pz,span,1.05,.33);
      const cap=box(tomb,palette.stoneLight,px,1.01,pz,span,.12,.46);
      wall.rotation.y=cap.rotation.y=-(a+b)/2;
    }
  }
  const gallery=situated(parent,point(-61,-28),elevation,angle);
  for (const x of [-4.6,-3.05,-1.5,0,1.5,3.05,4.6]) {
    box(gallery,palette.stone, x,1.06,-.85,1.12,1.47,.18);
    box(gallery,palette.stoneLight,x,.33,-.85,1.26,.15,.29);
  }
  const cypress=situated(parent,point(-63,13),elevation,angle);
  for (const x of [-1.30,1.30]) box(cypress,palette.stone,x,.60,0,.53,.70,.90);
  const log=mesh(cypress,new T.CylinderGeometry(.31,.40,3.65,9),palette.darkerStone,0,.99,0);
  log.rotation.z=Math.PI/2;
}

function qianwangForecourt(parent,{point,angle},elevation,palette,roads) {
  const {point:[x,z],width,height,bays}=qianwangArchway;
  stoneArch(parent,point(x,z),angle,elevation,palette,'功德坊',width,height,bays,true);
  roads.push({points:[point(0,139),point(0,154),point(0,173.2)],width:meters(5.3),kind:'flagstone',squareEnds:true,levelAcross:true});
}

function guozhuangGarden(compound,worldRoot,plan,elevation,palette,roads,pavedDecks) {
  const {point,angle,pools}=plan;
  for (const spec of pools) gardenPool(compound,plan,spec,1.65,elevation,palette);
  moonGateWall(compound,plan,[-4.4,16.5],0,9.2,2.25,elevation,palette,'郭庄 · 宅园月洞门');
  taihuPeak(compound,palette,point(-9.6,-25.8),1.60,401,{height:2.45,width:1.15,depth:1.10,plinth:true});
  taihuPeak(compound,palette,point(2.8,-26.2),1.60,402,{height:1.95,width:.98,depth:.96,plinth:true});
  taihuPeak(compound,palette,point(-9.2,11.2),1.60,403,{height:1.85,width:.95,depth:.92,plinth:true});
  // East lakeside stone quay framing West Lake without obstructing the borrowed Su Causeway view.
  const quay=situated(compound,point(19.6,0),()=>meters(1.65),angle,0);
  box(quay,palette.stone,0,-1.15,0,1.45,2.45,76.8);
  const cap=box(quay,palette.stoneLight,0,.09,0,1.62,.14,77.0);
  cap.userData.footing=true;
  for (const [from,to] of [[-38,-25.2],[-19.8,-10.5],[2.6,8.8],[23.5,38]]) {
    const mid=(from+to)/2, span=to-from;
    box(quay,palette.stoneLight,.58,.48,mid,.20,.64,span);
    for (let i=0;i<=Math.ceil(span/3.5);i++) {
      const pz=T.MathUtils.lerp(from,to,i/Math.max(1,Math.ceil(span/3.5)));
      box(quay,palette.stone,.58,.52,pz,.28,.76,.28);
    }
  }
  const bridgePoints=[[-12.2,-15.5],[-7.5,-15.5],[-7.5,-21.5],[-3.5,-21.5],[-3.5,-28.7]];
  stoneWalk(worldRoot,palette,elevation,bridgePoints.map(([x,z])=>[...point(x,z),meters(1.81)]).map(([wx,wz,y])=>[wx,y,wz]),
    {name:'郭庄 · 镜池曲桥',width:1.85,railHeight:.44,railGaps:[0,bridgePoints.length-1],landings:[true,true],pavedDecks});
  stoneWalk(worldRoot,palette,elevation,guozhuangJetty.map(([x,z])=>[...point(x,z),meters(1.81)]).map(([wx,wz,y])=>[wx,y,wz]),
    {name:'郭庄 · 赏心悦目亭栈桥',width:2.15,railHeight:.48,railGaps:[0,1],landings:[true,false],pavedDecks});
  roads.push({points:[point(-20.0,28.0),point(-28.5,28.0),[-34.62,-.37]],width:meters(3.4),kind:'flagstone',squareEnds:true});
}

function wenlanGarden(compound,plan,elevation,palette,roads) {
  const {point,angle,pools}=plan;
  axialSteps(compound,plan,wenlanSteps,elevation,palette);
  for (const spec of pools) gardenPool(compound,plan,spec,9.4,elevation,palette);
  // Iconic tall multi-pierced Xianren Peak rising from the center of the square pool.
  taihuPeak(compound,palette,point(0,-8.0),9.35,512,{height:4.45,width:1.72,depth:1.62,plinth:true});
  taihuPeak(compound,palette,point(-1.8,-7.4),9.35,513,{height:1.45,width:.82,depth:.78,plinth:true});
  taihuPeak(compound,palette,point(1.7,-8.6),9.35,514,{height:1.30,width:.76,depth:.74,plinth:true});
  // Lion & Elephant front rockeries flanking the central entry court.
  gardenRockCluster(compound,palette,point(-8.5,17.2),elevation,521,.82);
  gardenRockCluster(compound,palette,point(8.5,17.2),elevation,522,.82);
  // East courtyard divider moon gate & scholar court rockery.
  moonGateWall(compound,plan,[19.5,-8.0],Math.PI/2,8.4,2.45,elevation,palette,'文澜阁 · 东院月洞门');
  gardenRockCluster(compound,palette,point(26.2,4.2),elevation,525,.64);
  // West raised rockery plinth (叠石台) under Qu Pavilion with steps from the zigzag gallery.
  const plinth=situated(compound,point(-26.0,-5.0),()=>meters(9.4),angle,0);
  box(plinth,palette.stone,0,.32,0,6.4,.92,6.4);
  box(plinth,palette.stoneLight,0,.78,0,6.65,.14,6.65).userData.footing=true;
  for (let i=0;i<5;i++) {
    box(plinth,palette.stoneLight,3.35+i*.34,.72-i*.14,0,.36,.16,2.1).userData.footing=true;
  }
  gardenRockCluster(compound,palette,point(-26.0,-10.2),elevation,531,.66);
  gardenRockCluster(compound,palette,point(-26.0,.2),elevation,532,.62);
  roads.push({points:[point(0,32.5),point(0,41.5),[-9.18,-19.96],[-9.18,-18.975]],width:meters(4.6),kind:'flagstone',squareEnds:true});
}

function beishanGarden(compound,worldRoot,plan,elevation,palette,roads) {
  const {point,angle,pools}=plan;
  for (const spec of pools) gardenPool(compound,plan,spec,5.0,elevation,palette);
  gardenRockCluster(compound,palette,point(-6.8,-5.2),elevation,611,.72);
  taihuPeak(compound,palette,point(-4.6,1.8),4.95,612,{height:1.55,width:.78,depth:.74,plinth:true});
  // Yihongyuan guqin stone table & stools beside the east gallery.
  const qin=situated(compound,point(6.5,6.5),()=>meters(5.0),angle,0);
  box(qin,palette.stoneLight,0,.09,0,2.85,.12,2.25).userData.footing=true;
  box(qin,palette.stone,0,.44,0,1.25,.58,.46);
  box(qin,palette.stoneLight,0,.76,0,1.56,.11,.76);
  for (const sx of [-.98,.98]) {
    mesh(qin,new T.CylinderGeometry(.24,.26,.46,10),palette.stone,sx,.35,0);
    mesh(qin,new T.CylinderGeometry(.27,.27,.07,10),palette.stoneLight,sx,.60,0);
  }
  entranceWings(worldRoot,point(0,18.5),angle,elevation,palette,
    {name:'秋水山庄 · 临街院墙',inner:4.5,width:14.5,height:1.72,depth:.34});
  roads.push({points:[point(0,18.5),point(0,26.5),point(0,32.8)],width:meters(3.0),kind:'flagstone',squareEnds:true});
}

function quyuanNorthGarden(compound,plan,elevation,palette,roads) {
  const {point,angle}=plan;
  moonGateWall(compound,plan,[5.5,13.5],0,8.2,2.30,elevation,palette,'曲院风荷 · 曲院月洞门');
  gardenRockCluster(compound,palette,point(-4.5,-1.5),elevation,641,.68);
  const table=situated(compound,point(1.5,-4.5),()=>meters(4.2),angle,0);
  mesh(table,new T.CylinderGeometry(.22,.28,.64,10),palette.stone,0,.38,0);
  mesh(table,new T.CylinderGeometry(.68,.68,.10,14),palette.stoneLight,0,.74,0);
  for (const a of [0,Math.PI/2,Math.PI,Math.PI*1.5]) {
    mesh(table,new T.CylinderGeometry(.22,.24,.44,10),palette.stone,Math.cos(a)*.96,.28,Math.sin(a)*.96);
  }
  roads.push({points:[point(-5.0,-14.0),[-31.22,-22.85],[-31.14,-23.67]],width:meters(3.2),kind:'flagstone',squareEnds:true});
  roads.push({points:[point(5.5,13.5),[-30.96,-21.25]],width:meters(2.6),kind:'flagstone',squareEnds:true});
}

function compoundBuildings(parent,elevation,palette,roads,pavedDecks) {
  const bronzeRoof=architectureMaterial(0x756045,'roof-tile',{side:T.DoubleSide,metalness:.36,roughness:.64});
  const shrinePalette={...palette,bronzeRoof,bronzeRidge:pigment(0x69583c,{metalness:.41,roughness:.56}),
    bronzeTimber:architectureMaterial(0x64563e,'wood-timber',{metalness:.31,roughness:.72})};
  const fixedDecks={'郭庄 · 赏心悦目亭':1.81,'文澜阁 · 趣亭':10.37};
  for (const [id,plan] of Object.entries(modernCompounds)) {
    const {point,angle,buildings,walls,courts,temple}=plan;
    const compound=new T.Group();
    compound.userData.structure=buildings[0][0].split(' · ')[0];
    parent.add(compound);
    for (const [label,x,z,width,depth,style,rotation=0] of buildings) {
      const hall=courtyardHall(compound,[...point(x,z),width,depth,angle+rotation],elevation,shrinePalette,
        {temple:Boolean(temple),label:label.split(' · ').at(-1),double:style==='double',gate:style==='gate',
          deck:fixedDecks[label],batch:false,style});
      delete hall.userData.structure;
    }
    for (const line of walls??[]) compoundWall(compound,plan,line,elevation,palette,{temple:Boolean(temple)});
    for (const [width,...line] of courts??[]) {
      roads.push({points:line.map(([x,z])=>point(x,z)),width:meters(width),kind:'flagstone',squareEnds:true,connect:false});
    }
    if (id==='jingci') jingciForecourt(compound,plan,elevation,palette);
    if (id==='yue') yueMemorial(compound,plan,elevation,palette);
    if (id==='qianwang') qianwangForecourt(compound,plan,elevation,palette,roads);
    if (id==='guozhuang') guozhuangGarden(compound,parent,plan,elevation,palette,roads,pavedDecks);
    if (id==='wenlan') wenlanGarden(compound,plan,elevation,palette,roads);
    if (id==='beishan') beishanGarden(compound,parent,plan,elevation,palette,roads);
    if (id==='quyuan') quyuanNorthGarden(compound,plan,elevation,palette,roads);
    batchMasonry(compound);
  }
}

function quyuanShore(root,elevation,palette,roads,pavedDecks) {
  const east=[-30.05,-17.68],west=[-31.65,-17.92],water=[-30.80,-18.08];
  const terrace=situated(root,[-30.05,-17.55],elevation,0,0);
  terrace.position.y=meters(.97);
  terrace.userData.structure='曲院风荷 · 亲水石台';
  stoneFooting(terrace,palette.stone,elevation,{width:13.0,depth:10.42,top:0}).userData.footing=true;
  const paving=box(terrace,palette.stoneLight,0,.02,0,13,.06,10.42);
  paving.userData.footing=true;
  batchMasonry(terrace);
  const join=(name,points,options)=>stoneWalk(root,palette,elevation,points.map(([x,z,h])=>[x,meters(h),z]),
    {name,pavedDecks,...options});
  join('曲院风荷 · 荷池石曲桥',[
    [...east,1.02],[-30.24,-17.86,1.04],[-30.51,-17.90,1.04],[-30.65,-18.02,1.04],
    [...water,1.04],[-31.14,-18.14,1.04],[-31.44,-18.02,1.00],[...west,.89],
  ],{width:2.55,landings:[false,true],railGaps:[4]});
  const [x,z]=[-30.81,-18.30];
  const pavilion=situated(root,[x,z],elevation,0,0);
  pavilion.position.y=meters(.82);
  pavilion.userData.structure='曲院风荷 · 荷池水榭';
  shorePavilion(pavilion,palette,{width:5.6,depth:4.4,eaves:3.05,rise:1.65,bays:3,ridge:1.7,elevation});
  batchMasonry(pavilion);
  join('曲院风荷 · 水榭栈桥',[[...water,1.04],[x,z+meters(2.55),1.04]],{width:1.65,railGaps:[0]});
  // Waterfront lotus pavilions (湛碧楼, 迎薰阁, 波香亭) + moon-gate framing wall.
  const {zhanbi,yingxun,boxiang,stele:steleAt}=quyuanWaterfront;
  courtyardHall(root,[...zhanbi.point,zhanbi.width,zhanbi.depth,zhanbi.angle],elevation,palette,
    {label:'湛碧楼',style:'double-open'});
  const zhanbiFrame=situated(root,zhanbi.point,elevation,zhanbi.angle);
  zhanbiFrame.userData.structure='曲院风荷 · 湛碧月洞墙';
  const zhanbiWall=gardenWall(zhanbiFrame,palette,{x:-11.4,width:5.4,height:2.45,depth:.34,moon:true});
  const zhanbiFoot=stoneFooting(zhanbiFrame,palette.stone,elevation,{x:-11.4,width:5.5,depth:.46,top:.20});
  auditWall(zhanbiFrame,'曲院风荷 · 湛碧月洞墙',[zhanbiWall,zhanbiFoot]);
  // Waterside lotus-viewing stone deck projecting toward Yue Lake from Zhanbi Lou's open ground floor.
  stoneFooting(zhanbiFrame,palette.stone,elevation,{z:6.6,width:11.0,depth:5.2,top:.06}).userData.footing=true;
  box(zhanbiFrame,palette.stoneLight,0,.11,6.6,11.2,.10,5.4).userData.footing=true;
  for (const sx of [-5.3,5.3]) box(zhanbiFrame,palette.stoneLight,sx,.48,6.6,.22,.64,5.0);
  box(zhanbiFrame,palette.stoneLight,0,.48,9.1,10.8,.64,.22);
  batchMasonry(zhanbiFrame);
  courtyardHall(root,[...yingxun.point,yingxun.width,yingxun.depth,yingxun.angle],elevation,palette,
    {label:'迎薰阁',double:true,style:'double'});
  courtyardHall(root,[...boxiang.point,boxiang.width,boxiang.depth,boxiang.angle],elevation,palette,
    {label:'波香亭',style:'hex'});
  roads.push({points:[yingxun.point,[-30.72,-17.38]],width:meters(2.8),kind:'flagstone',squareEnds:true});
  roads.push({points:[steleAt,[-29.65,-17.20]],width:meters(2.4),kind:'flagstone',squareEnds:true});
  roads.push({points:[zhanbi.point,[-29.10,-17.00]],width:meters(3.0),kind:'flagstone',squareEnds:true});
  roads.push({points:[boxiang.point,[-28.66,-15.10]],width:meters(2.2),kind:'flagstone',squareEnds:true});
}

function stele(parent,site,elevation,palette,corners=4,deck) {
  const root=situated(parent,site.position,elevation,Math.atan2(site.view[0],site.view[1]));
  if (deck!==undefined) root.position.y=meters(deck-.22);
  root.userData.structure=`${site.name}碑亭`;
  shorePavilion(root,palette,{width:3.8,depth:3.8,eaves:3.25,rise:1.42,corners,stele:true,passage:site.id==='pools',label:site.name,elevation});
  batchMasonry(root);
}

function stoneTower(parent,point,palette,elevation) {
  const root=situated(parent,point,()=>0,0,0);
  root.userData.structure='三潭石塔';
  stoneFooting(root,palette.stone,elevation,{width:.92,top:.07,corners:10});
  mesh(root,new T.CylinderGeometry(.35,.43,.39,10),palette.stone,0,.15,0);
  // Open breather holes repeated five times around the stone sphere.
  const shell=new T.SphereGeometry(.46,55,20);
  const indices=shell.index.array;
  const position=shell.attributes.position;
  const keep=[];
  for (let i=0;i<indices.length;i+=3) {
    const a=indices[i], b=indices[i+1], c=indices[i+2];
    const x=(position.getX(a)+position.getX(b)+position.getX(c))/3;
    const y=(position.getY(a)+position.getY(b)+position.getY(c))/3;
    const z=(position.getZ(a)+position.getZ(b)+position.getZ(c))/3;
    const angle=Math.atan2(z,x);
    const azimuth=angle-Math.round(angle/TAU*5)*TAU/5;
    if ((azimuth*.46)**2+(y-.025)**2>.085**2) keep.push(a,b,c);
  }
  shell.setIndex(keep);
  mesh(root,shell,palette.poolStone,0,.80,0);
  ball(root,palette.recess,0,.80,0,.33,.36,.33);
  mesh(root,new T.CylinderGeometry(.31,.41,.13,8),palette.stoneLight,0,1.24,0);
  mesh(root,new T.CylinderGeometry(.22,.27,.32,6),palette.stone,0,1.47,0);
  mesh(root,new T.CylinderGeometry(.13,.43,.22,8),palette.stoneLight,0,1.72,0);
  ball(root,palette.stone,0,1.91,0,.13,.16,.13);
  ball(root,palette.stoneLight,0,2.07,0,.09,.10,.09);
  mesh(root,new T.ConeGeometry(.067,.17,8),palette.stone,0,2.23,0);
  batchMasonry(root);
}

function lotusBeds(parent,centers,seed) {
  function whorl(flower) {
    const vertices=[],faces=[],colors=[];
    for (let i=0;i<24;i++) {
      const a=flower?i*2.39996:i*TAU/24;
      const u=new T.Vector3(Math.cos(a),0,Math.sin(a));
      const w=new T.Vector3(-u.z,0,u.x);
      const base=vertices.length/3;
      const r=flower ? .98-i*.03 : .95+.06*Math.sin(a*5);
      for (let j=0;j<=3;j++) for (const side of [-1,1]) {
        const t=j/3;
        const spread=flower?.21*Math.sin(t*3.05):.132*t;
        const point=u.clone().multiplyScalar(r*t).addScaledVector(w,spread*side);
        point.y=flower?t*(.5+.023*i)-.14*Math.sin(t*3.14):t*t*(.12+.075*Math.sin(7*a))-.04;
        vertices.push(...point.toArray());
        colors.push(...(flower?[.95,.28+t*.41,.32+t*.32]:[.09+.05*t,.19+.105*t,.065+.062*t]));
        const k=base+j*2;
        if (side===1 && j) faces.push(k-2,k,k+1,k-2,k+1,k-1);
      }
    }
    const geom=new T.BufferGeometry();
    geom.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geom.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geom.setIndex(faces);
    geom.computeVertexNormals();
    return geom;
  }
  const mat=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true});
  const leaf=new T.InstancedMesh(whorl(false),mat,centers.length*160);
  const bloom=new T.InstancedMesh(whorl(true),mat,centers.length*160);
  const rng=randomizer(seed), transform=new T.Object3D(), wash=new T.Color();
  leaf.count=0; bloom.count=0;
  for (const [cx,cz,rx,rz] of centers) for (let i=0;i<160;i++) {
    const angle=rng()*TAU, dis=Math.sqrt(rng());
    const x=cx+Math.cos(angle)*rx*dis, z=cz+Math.sin(angle)*rz*dis;
    if (modernBankDistance(x,z)>-.055) continue;
    const size=meters(.25+rng()*.41);
    transform.position.set(x,meters(.02+rng()*.11),z);
    transform.rotation.set((rng()-.5)*.29,angle,(rng()-.5)*.26);
    transform.scale.setScalar(size);
    transform.updateMatrix();
    leaf.setMatrixAt(leaf.count,transform.matrix);
    leaf.setColorAt(leaf.count++,wash.setScalar(.68+rng()*.32));
    if (i%6===0) {
      transform.position.y+=meters(.19+rng()*.29);
      transform.scale.setScalar(size*.48);
      transform.updateMatrix();
      bloom.setMatrixAt(bloom.count++,transform.matrix);
    }
  }
  leaf.computeBoundingSphere();
  bloom.computeBoundingSphere();
  leaf.userData.gazePass=bloom.userData.gazePass=true;
  parent.add(leaf,bloom);
}

function pondFish(parent,[x,z]) {
  const root=situated(parent,[x,z],()=>0,0,0);
  const pigments=[pigment(0xbb592d),pigment(0xedb16f),pigment(0xe3c28e),pigment(0x9b4d34)];
  const rng=randomizer(530);
  const fish=Array.from({length:19},(_,i)=>{
    const color=pigments[i%4];
    const body=new T.Group();
    root.add(body);
    const size=.41+rng()*.49;
    body.scale.setScalar(size);
    ball(body,color,0,0,0,.55,.12,.19);
    const tail=mesh(body,new T.ConeGeometry(.21,.39,3),color,-.55,0,0);
    tail.rotation.z=-Math.PI/2;
    return {body,tail,phase:rng()*TAU,radius:1.4+rng()*5.3,height:.035+rng()*.055};
  });
  return time=>{
    for (const {body,tail,phase,radius,height} of fish) {
      const angle=phase+time*(.14+.067*Math.sin(phase));
      body.position.set(Math.cos(angle)*radius,height,Math.sin(angle)*radius*.59);
      body.rotation.y=-Math.atan2(.59*Math.cos(angle),-Math.sin(angle));
      tail.rotation.y=Math.sin(time*4.3+phase)*.27;
    }
  };
}

function rockProfile(rng, kind) {
  const contour=[
    [-.44,0], [.40,0], [.49,.15], [.35,.28], [.47,.40], [.28,.57], [.39,.70],
    [.26,.87], [.13,.85], [.04,1], [-.17,.94], [-.34,.78], [-.32,.61], [-.48,.48], [-.35,.27], [-.52,.12],
  ];
  const outline=new T.Shape();
  for (const [i,[x,y]] of contour.entries()) {
    const method=i===0 ? 'moveTo' : 'lineTo';
    outline[method](x+(rng()-.5)*.085,y+(rng()-.5)*.062);
  }
  outline.closePath();
  if (kind==='pierced') for (const [cx,cy,rx,ry] of [[.064,.39,.151,.143],[-.085,.701,.130,.127]]) {
    const hole=new T.Path();
    for (let i=0;i<7;i++) {
      const angle=-i*TAU/7, r=.84+rng()*.27;
      const method=i===0 ? 'moveTo' : 'lineTo';
      hole[method](cx+Math.cos(angle)*rx*r,cy+Math.sin(angle)*ry*r);
    }
    hole.closePath();
    outline.holes.push(hole);
  }
  const geometry=new T.ExtrudeGeometry(outline,{depth:.32,steps:1,bevelEnabled:true,
    bevelThickness:.18,bevelSize:.048,bevelSegments:1});
  const p=geometry.attributes.position;
  const color=new Float32Array(p.count*3), shade=new T.Color();
  const grey=new T.Color(0x989e95), vein=new T.Color(0x5c6860), moss=new T.Color(0x666d48);
  const phase=rng()*TAU;
  for (let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i)-.16;
    const fold=Math.sin(y*29+x*9+phase)+.52*Math.sin(y*73-x*15+phase);
    const fault=Math.sin(x*18-y*7+phase);
    p.setXYZ(i,x+y*.12+.042*fold,y+.026*fault,z*(.85+.21*fault)+x*.18+.045*fold);
    const dark=T.MathUtils.smoothstep(fold,.10,1.6)*.44+T.MathUtils.smoothstep(Math.abs(z),.26,.35)*.12;
    const damp=(1-T.MathUtils.smoothstep(y,.10,.38))*(.59+fault*.22);
    shade.copy(grey).lerp(vein,dark).lerp(moss,damp).multiplyScalar(.93+.09*fault);
    shade.toArray(color,i*3);
  }
  geometry.computeVertexNormals();
  geometry.setAttribute('color',new T.BufferAttribute(color,3));
  return geometry;
}

function gardenRockery(parent,palette,point,elevation,seed) {
  const rng=randomizer(seed);
  const root=situated(parent,point,elevation);
  root.userData.structure='叠石假山';
  const pieces=[
    [-.44,-.26,1.48,3.28,1.67,.26,'pierced'], [.82,-.61,1.14,2.73,1.45,-.23,'pierced'],
    [-1.62,-.57,1.34,2.39,1.58,-.56,'ridge'], [1.66,-.13,1.41,1.99,1.63,.71,'ridge'],
    [-1.08,.51,1.32,1.46,1.48,.26,'ridge'], [.26,.68,1.32,1.22,1.71,-.36,'ridge'],
    [-2.72,-.09,1.48,1.02,1.37,-.63,'ridge'], [2.61,.27,1.26,.98,1.26,.80,'ridge'],
    [1.30,1.06,1.72,.72,1.79,.31,'ridge'], [-2.02,1.13,1.32,.67,1.37,.42,'ridge'],
    [-3.18,.71,1.05,.49,1.18,-.71,'ridge'], [3.37,.49,1.21,.44,1.09,.96,'ridge'],
  ];
  for (const [x,z,width,height,depth,angle,kind] of pieces) {
    const ground=(elevation(point[0]+meters(x),point[1]+meters(z))-root.position.y)/meters(1);
    const rock=mesh(root,rockProfile(rng,kind),palette.rock,x,ground-.16,z);
    rock.scale.set(width,height,depth);
    rock.rotation.set((rng()-.5)*.17,angle+(rng()-.5)*.32,(rng()-.5)*.21);
  }
  batchMasonry(root);
}

function fallingPlumPetals(root,x,z) {
  const random=randomizer(725);
  const seeds=Array.from({length:28},()=>[random(),random(),random(),random()]).flat();
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(28*3),3));
  geometry.setAttribute('petalSeed',new T.Float32BufferAttribute(seeds,4));
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{clock:{value:0},haze:{value:0}},
    vertexShader:`
      attribute vec4 petalSeed;
      uniform float clock;
      varying float vTurn,vLife,vTint;
      void main(){
        vec4 s=petalSeed;
        float life=fract(s.x+clock*(.083+s.w*.057));
        float breeze=clock*.81+s.y*6.283;
        vec3 point=position+vec3((s.y-.5)*2.8-life*4.6+sin(breeze)*.33,
          (1.-life)*(2.7+s.w*1.5), (s.z-.5)*2.6+life*3.6+cos(breeze*.74)*.24);
        vec4 view=modelViewMatrix*vec4(point,1.);
        gl_Position=projectionMatrix*view;
        gl_PointSize=clamp(${meters(63)}*(.72+s.w*.55)/-view.z,1.,5.3);
        vTurn=s.z*6.283+clock*(1.+s.w);
        vLife=smoothstep(.015,.15,life)*(1.-smoothstep(.83,1.,life));
        vTint=s.y;
      }`,
    fragmentShader:`
      uniform float haze;
      varying float vTurn,vLife,vTint;
      void main(){
        vec2 uv=gl_PointCoord-.5;
        float s=sin(vTurn), c=cos(vTurn);
        vec2 q=mat2(c,-s,s,c)*uv;
        float shape=1.-smoothstep(.29,.49,length(q*vec2(1.68,1.)));
        vec3 paint=mix(vec3(.55,.29,.32),vec3(.90,.72,.67),vTint);
        gl_FragColor=vec4(paint,shape*vLife*haze);
        #include <colorspace_fragment>
      }`,
  });
  const petals=new T.Points(geometry,material);
  petals.position.set(x,.6,z);
  petals.frustumCulled=false;
  petals.visible=false;
  petals.renderOrder=2;
  root.add(petals);
  return petals;
}

function moonShore(root,site,elevation,palette,roads) {
  const point=(x,z)=>[site.position[0]+meters(x),site.position[1]+meters(z)];
  const random=randomizer(527);
  const basin=situated(root,site.position,()=>0,0,0);
  const willow=[-29.1,-12.7];
  const curve=new T.CatmullRomCurve3([
    [-41,-12],[-35,-9.5],[-30,-7.5],[-25,-3.4],[-22,2.0],[-21.5,6.6],[-18,9.5],[-14.7,9.9],
    [-9,10.02],[-2,10.12],[4,10.07],[11,10.12],[14.7,9.95],
    [17.6,8.75],[19.0,5.75],[18.45,2.25],[17,-1.4],[14.5,-5.7],[9.9,-9.5],[3.2,-14.4],
  ].map(([x,z])=>new T.Vector3(x,0,z)));
  const outline=curve.getSpacedPoints(82);
  const border=new T.Shape(outline.map(({x,z})=>new T.Vector2(x,-z)));
  border.lineTo(-4,30);
  border.lineTo(-20,36);
  border.lineTo(-38,24);
  const treeBed=new T.Path();
  treeBed.absarc(willow[0],-willow[1],.83,0,TAU,true);
  border.holes.push(treeBed);
  const floor=new T.ShapeGeometry(border);
  floor.rotateX(-Math.PI/2);
  const courtyard=mesh(basin,floor,pigment(0x858b6c,{surface:'stone'}),0,.505,0);
  courtyard.receiveShadow=true;
  courtyard.userData.gazePass=true;
  courtyard.userData.plantWalkway=true;
  const soil=mesh(basin,new T.CircleGeometry(.83,16),pigment(0x727451),willow[0],.498,willow[1]);
  soil.rotation.x=-Math.PI/2;
  soil.receiveShadow=true;
  const bank=new T.Group();
  basin.add(bank);
  bank.userData.structure='平湖秋月 · 石驳岸';
  const ashlar=[0x77796c,0x888775,0x959385,0x9da094].map(color=>pigment(color,{surface:'stone'}));
  for (const [a,b] of outline.slice(0,-1).map((a,i)=>[a,outline[i+1]])) {
    const x=(a.x+b.x)*.5, z=(a.z+b.z)*.5;
    const yaw=-Math.atan2(b.z-a.z,b.x-a.x);
    const length=a.distanceTo(b);
    const grade=Math.min(...[a,b].map(({x,z})=>elevation(...point(x,z))/meters(1)));
    const bottom=Math.min(-.51,grade-.26);
    box(bank,ashlar[0],x,(bottom-.20)/2,z,length+.06,-.20-bottom,.98).rotation.y=yaw;
    for (let row=0;row<2;row++) {
      const stone=box(bank,ashlar[Math.floor(random()*ashlar.length)],x,row*.38-.18,z,
        length+.014,.46+random()*.13,.95-row*.11);
      stone.rotation.set((random()-.5)*.10,yaw,(random()-.5)*.075);
    }
    const coping=box(bank,ashlar[2+(random()>.61)],x,.442,z,length-.025,.19,.89+random()*.12);
    coping.rotation.y=yaw;
  }
  batchMasonry(bank);

  roads.push({
    points:[point(-12,-4.4),point(-14.3,-11.2),point(-20.8,-21),point(-27,-32),modernPaths.bai[0]],
    grade:(x,z)=>Math.max(meters(.39),elevation(x,z),meters(.92)*T.MathUtils.smoothstep(site.position[1]-z,meters(19),meters(36))),
    width:meters(3),kind:'flagstone',
  });

  for (const [x,z,scale,turn] of [[-16.7,11.1,.74,-.48],[15.6,10.9,.61,.49]]) {
    const rocks=situated(basin,[0,0],()=>0,turn,0);
    rocks.position.set(x,.17,z);
    rocks.scale.setScalar(scale);
    rocks.userData.structure='平湖秋月 · 太湖石';
    for (const [px,py,pz,sx,sy,sz] of [[-.7,.13,.19,.81,.33,.56],[.44,.13,.38,.66,.40,.52],
      [-.42,.65,-.21,.45,.66,.36],[.43,.61,-.02,.37,.59,.31],[-.06,1.12,-.11,.68,.38,.34],
      [-.21,1.42,-.28,.44,.32,.27],[.83,.13,-.12,.39,.29,.44]]) {
      const piece=mesh(rocks,rockProfile(random,py>.6 ? 'pierced' : 'ridge'),palette.rock,px,py-sy*.4,pz);
      piece.scale.set(sx*2.1,sy*1.95,sz*2.3);
      piece.rotation.set(px*.60,py*.48,-px*.48);
    }
    batchMasonry(rocks);
  }

  const plum=[16.55,3.1];
  for (const [px,pz,kind,scale,seed,footing=.51] of [[...willow,'willow',.73,201],[...plum,'plum',.89,121],
    [-18.3,-3.2,'plum',.72,195],[-39,-5,'willow',.81,221,.14]]) {
    const [tx,tz]=point(px,pz);
    const plant=tree(root,tx,Math.max(elevation(tx,tz),meters(footing)),tz,scale,kind,seed);
    plant.userData.gazePass=false;
  }

  const pose=new T.Object3D();
  for (const [kind,patches] of [
    ['reed',[[-18.6,10.7],[-15.4,11.0],[16.7,9.7],[18.8,7.5],[-23.6,3.0],[-30,-6.6]]],
    ['grass',[[-19.4,5.1],[-18.2,6.7],[-21.2,4.1],[-20.6,-1.3],[16.9,4.5],[17.1,6.8],[-24.4,-7.3]]],
  ]) {
    const plants=new T.InstancedMesh(inkGeometry(kind,1),inkMaterial,patches.length*5);
    let index=0;
    for (const [px,pz] of patches) for (let i=0;i<5;i++) {
      const size=kind==='reed' ? .65+random()*.76 : .22+random()*.30;
      pose.position.set(px+(random()-.5)*1.2,kind==='reed' ? -.07 : .505,pz+(random()-.5)*.8);
      pose.scale.set(size*.91,size,size*.91);
      pose.rotation.y=random()*TAU;
      pose.updateMatrix();
      plants.setMatrixAt(index++,pose.matrix);
    }
    plants.receiveShadow=true;
    plants.userData.gazePass=true;
    plants.userData.plantKind=kind;
    plants.userData.plantGround=true;
    basin.add(plants);
  }

  const petals=fallingPlumPetals(basin,...plum);
  const boat=vessel(root,'snow');
  const [bx,bz]=point(-2.8,16.85);
  boat.position.set(bx,meters(.05),bz);
  boat.rotation.y=Math.PI*.43;
  boat.scale.setScalar(meters(1));
  boat.name='平湖秋月 · 泊岸乌篷';
  batchMasonry(boat);
  return (time,camera,reduced)=>{
    boat.position.y=meters(.05+Math.sin(time*1.27)*.034);
    boat.rotation.x=Math.sin(time*1.08)*.012;
    boat.rotation.z=Math.sin(time*.91)*.018;
    if (!camera) return;
    const radius=Math.hypot(camera.x-site.position[0],camera.z-site.position[1]);
    const haze=.73*(1-T.MathUtils.smoothstep(radius,meters(29),meters(57)))*
      (1-T.MathUtils.smoothstep(camera.y,meters(12),meters(32)));
    petals.visible=!reduced && haze>.005;
    if (petals.visible) {
      petals.material.uniforms.clock.value=time;
      petals.material.uniforms.haze.value=haze;
    }
  };
}

function stonePrism(parent,material,points,bottom,top) {
  const shape=new T.Shape();
  for (const [i,[x,z]] of points.entries()) {
    if (i) shape.lineTo(x,-z);
    else shape.moveTo(x,-z);
  }
  shape.closePath();
  const geometry=new T.ExtrudeGeometry(shape,{depth:top-bottom,bevelEnabled:false});
  geometry.rotateX(-Math.PI/2).translate(0,bottom,0);
  return mesh(parent,geometry,material);
}

function fishCourtyard(parent,elevation,palette,roads,pavedDecks) {
  const [x,z]=fishPlan.point(0,0);
  const root=situated(parent,[x,z],()=>0,0,0);
  root.userData.structure='花港鱼池石岸';
  const local=offset=>fishRing(offset).map(([px,pz])=>[(px-x)*metersPerUnit,(pz-z)*metersPerUnit]);
  const band=(inner,outer)=>{
    const near=local(inner),far=local(outer);
    return near.map((a,i)=>[a,near[(i+1)%near.length],far[(i+1)%near.length],far[i]]);
  };
  for (const [a,b,c,d] of band(...fishPlan.capEdges)) {
    stonePrism(root,palette.stone,[a,b,c,d],fishPlan.wallFoot,fishPlan.cap-.17);
    const stones=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/1.65);
    const at=(a,b,t)=>a.map((v,i)=>T.MathUtils.lerp(v,b[i],t));
    for (let i=0;i<stones;i++) {
      const from=i/stones,to=(i+1)/stones;
      stonePrism(root,i%3===1?palette.stone:palette.stoneLight,
        [at(a,b,from),at(a,b,to),at(d,c,to),at(d,c,from)],fishPlan.cap-.17,fishPlan.cap).userData.footing=true;
    }
  }
  for (const points of band(...fishPlan.pathEdges)) {
    stonePrism(root,palette.stone,points,fishPlan.bed-.05,fishPlan.cap-.028).userData.footing=true;
  }
  const [inner,outer]=fishPlan.pathEdges.map(local);
  const sections=inner.map(([px,pz],i)=>[
    new T.Vector3(px,fishPlan.cap-.012,pz),
    new T.Vector3(outer[i][0],fishPlan.cap-.012,outer[i][1]),
  ]).reverse();
  const loop=[...sections,sections[0]];
  root.userData.walkLine=loop.map(([a,b])=>[x+meters((a.x+b.x)/2),z+meters((a.z+b.z)/2)]);
  pavedDecks.push(stoneDeckPaving(loop,x,z));
  batchMasonry(root);

  const gate=fishPlan.gate;
  const entrance=situated(parent,gate.point,elevation,gate.angle);
  entrance.userData.structure='花港园门';
  shorePavilion(entrance,palette,{width:gate.width,depth:gate.depth,eaves:2.85,rise:1.24,bays:3,ridge:1.36,
    passage:true,label:'花港观鱼',elevation});
  for (const side of [-1,1]) {
    const run=1.72, rise=.22-(fishPlan.cap-fishPlan.ground);
    const ramp=box(entrance,palette.stoneLight,0,.22-rise/2-.04,side*(gate.depth/2+.38+run/2),1.5,.08,run);
    ramp.rotation.x=side*Math.atan2(rise,run);
    ramp.userData.footing=true;
  }
  batchMasonry(entrance);
  entranceWings(parent,gate.point,gate.angle,elevation,palette,
    {name:'花港园门 · 白墙',inner:gate.wallInner,width:gate.wallWidth,height:gate.wallHeight,depth:.38});
  stoneWalk(parent,palette,elevation,fishPlan.bridge.map(([x,z])=>[x,meters(fishPlan.cap),z]),
    {name:'花港观鱼 · 红鱼池曲桥',width:2.10,railHeight:.46,railGaps:[0,fishPlan.bridge.length-1],pavedDecks});
  roads.push({points:fishPlan.approach,width:meters(2.5),kind:'flagstone',squareEnds:true});
  roads.push({points:[[5,12.1],[7.5,14.65],[13.2,14.65],[17.1,17.4]].map(p=>fishPlan.point(...p)),
    width:meters(2.30),kind:'flagstone',squareEnds:true});
  roads.push({points:[[5,12.1],[3.1,15.2]].map(p=>fishPlan.point(...p)),width:meters(1.7),kind:'flagstone'});
}

function islandCrossings(root,elevation,palette,mark,roads,pavedDecks) {
  const level=.96;
  const quqiao=modernPaths.quqiao;
  const [opening,west,central]=[[-2.49,9.20],[-2.65,10.40],[-3.03,11.15]];
  const branch=quqiao[10], north=quqiao.at(-1), south=quqiao[0];
  const gate=islandBuildings.gate;
  const landmark=[-2.4238,11.0434];
  const inland=[-3.15,11.85];
  const moon=mark.position, stelePoint=poolsStele;
  const toEdge=(from,to,inset)=>{
    const distance=Math.hypot(to[0]-from[0],to[1]-from[1]);
    const t=meters(inset)/distance;
    return from.map((value,i)=>T.MathUtils.lerp(value,to[i],t));
  };
  const rectangularRim=([x,z,w,d,angle],toward)=>{
    const dx=toward[0]-x,dz=toward[1]-z,c=Math.cos(angle),s=Math.sin(angle);
    const across=dx*c-dz*s, along=dx*s+dz*c;
    const scale=Math.min(meters(w/2+.31)/Math.abs(across),meters(d/2+.31)/Math.abs(along));
    return [x+dx*scale,z+dz*scale];
  };
  const walk=(name,points,options={})=>{
    const {start=level,end=level,...details}=options;
    stoneWalk(root,palette,elevation,points.map(([x,z],i)=>[x,meters(i===0?start:i===points.length-1?end:level),z]),
      {name,pavedDecks,...details});
  };
  walk('小瀛洲 · 九曲桥',[[-1.96,10.16],...quqiao],{landings:[true,false],railGaps:[0,1,11]});
  const gateEdge=[gate[0]+Math.sin(gate[4])*meters(gate[3]*.50+.34),
    gate[1]+Math.cos(gate[4])*meters(gate[3]*.50+.34)];
  walk('先贤祠 · 北步桥',[north,[-2.35,8.53],gateEdge],{width:2.65,end:1.28,stairs:true});
  walk('开网亭 · 曲桥支线',[branch,toEdge(opening,branch,1.45)],{width:1.85});
  const hallEdge=rectangularRim(islandBuildings.northHall,opening);
  walk('小瀛洲 · 北水榭栈桥',[toEdge(opening,hallEdge,1.84),hallEdge],{width:1.75});

  walk('小瀛洲 · 内池北桥',[south,[-2.20,10.25],toEdge(west,[-2.20,10.25],1.85)]);
  walk('小瀛洲 · 内池平桥',[toEdge(west,landmark,1.83),[-2.55,10.69],toEdge(landmark,west,1.92)]);
  walk('小瀛洲 · 内池折桥',[toEdge(landmark,central,1.92),[-2.77,11.10],toEdge(central,landmark,1.82)]);
  walk('小瀛洲 · 中岛北桥',[toEdge(central,inland,1.82),[-3.13,11.70],inland],
    {end:(elevation(...inland)+roadGroundOffset)/meters(1),stairs:true,landings:[false,true]});
  const northCenter=[-3.32,13.01], southCenter=[-3.55,13.58], outerSouth=[-4.2786,14.5378];
  roads.push({points:[inland,[-3.18,12.28],[-3.28,12.65],northCenter],width:meters(2.8),kind:'flagstone',squareEnds:true});
  const crossDyke=[[-6.513,12.3432],[-6.80,11.42],[-6.14,11.21],[-5.05,11.53],[-4.20,11.82],
    inland,[-2.36,12.21],[-1.35,12.31],[-.3784,12.3859]];
  const width=meters(4.25);
  embankment(root,roadAlignment(crossDyke,width),0,1,width,meters(.52),[palette.earth,palette.sand],{surface:'flagstone',elevation});
  const approach=(name,points,startGround,endGround)=>{
    const start=startGround ? (elevation(...points[0])+roadGroundOffset)/meters(1) : level;
    const end=endGround ? (elevation(...points.at(-1))+roadGroundOffset)/meters(1) : level;
    walk(name,points,{start,end,width:2.65,landings:[startGround,endGround]});
  };
  approach('小瀛洲 · 中步桥',[northCenter,...modernPaths.centerBridge.slice().reverse(),southCenter],true,false);
  approach('小瀛洲 · 南步桥',[southCenter,...modernPaths.southBridge.slice().reverse(),outerSouth],false,true);
  // Single clean OSM-aligned shore approaches to Wo Xin Xiang Yin Pavilion and Stele Pavilion (no duplicate bridges)
  const moonEntry=toEdge(moon,outerSouth,2.95);
  walk('我心相印亭 · 接岸步桥',[outerSouth,moonEntry],
    {start:(elevation(...outerSouth)+roadGroundOffset)/meters(1),end:level,width:2.45,landings:[true,false]});
  // The stele stands on dry ground. Join the path to the open hexagonal bay.
  const steleShore=[stelePoint[0],14.646];
  roads.push({points:[steleShore,toEdge(stelePoint,steleShore,1.79)],width:meters(1.32),
    kind:'flagstone',levelAcross:true,connect:true,squareEnds:true});
  for (const [point,width,corners,label] of [[opening,4.05,4,'开网亭'],[west,4.25,4,'西池亭'],
    [central,4.4,6,'中池亭'],[landmark,4.5,4,'折桥亭']]) {
    const frame=situated(root,point,()=>0,-.37,0);
    frame.position.y=meters(level-.22);
    frame.userData.structure=`小瀛洲 · ${label}`;
    shorePavilion(frame,palette,{width,depth:width,eaves:2.83,rise:1.30,corners,elevation});
    batchMasonry(frame);
  }
  return {moon,stelePoint,level};
}

export function modernGardens(root,palette,sites,elevation,actorPosition,pavedDecks) {
  const roads=[...surveyRoads];
  palette.poolStone=pigment(0xb3a789,{side:T.DoubleSide});
  const byId=new Map(modernSites.map(site=>[site.id,site]));
  const sitePoint=id=>byId.get(id).position;
  for (const entry of modernSites) {
    if (!sites.has(entry.id)) sites.set(entry.id,{...entry,base:Math.max(0,elevation(...entry.position)),
      visit:entry.id==='jingci' ? jingciVisit : undefined});
  }
  const updateMooring=moonShore(root,byId.get('moon'),elevation,palette,roads);
  // Xiling Bridge (西泠桥) connecting Beishan Street to Gushan Island + Gushan internal loop roads
  const xilingPath=new T.CatmullRomCurve3([
    new T.Vector3(xilingBridgePlan.northEnd[0],0,xilingBridgePlan.northEnd[1]),
    new T.Vector3(xilingBridgePlan.southEnd[0],0,xilingBridgePlan.southEnd[1]),
  ]);
  const xilingLen=Math.hypot(
    xilingBridgePlan.southEnd[0]-xilingBridgePlan.northEnd[0],
    xilingBridgePlan.southEnd[1]-xilingBridgePlan.northEnd[1],
  )*metersPerUnit;
  const xilingBridge=archedBridge(root,xilingPath,.5,meters(8.4),meters(xilingLen+2.4),palette,true,{
    span:16.8,width:8.4,rise:2.35,deck:meters(1.12),surface:'flagstone',model:'bridge_xiling',
  },elevation);
  xilingBridge.name='西泠桥';
  compoundBuildings(root,elevation,palette,roads,pavedDecks);
  quyuanShore(root,elevation,palette,roads,pavedDecks);
  const gardenTrees = new T.Group();
  const rng=randomizer(1151);
  const grove=(center,count,rx,rz,kind,min=.14,max=.36)=>{
    for (let i=0;i<count;i++) {
      const a=rng()*TAU, r=.32+rng()*.68;
      const x=center[0]+Math.cos(a)*rx*r,z=center[1]+Math.sin(a)*rz*r;
      const y=elevation(x,z);
      if (y<meters(.20) || modernBankDistance(x,z)<.055 ||
          Math.hypot(x-actorPosition[0],z-actorPosition[2])<meters(8)) continue;
      const scale=min+rng()*(max-min);
      tree(gardenTrees,x,y,z,scale,kind,i+320);
    }
  };

  for (const [key,label,deck] of [['gate','先贤祠',1.28],['northHall','北水榭',.96],['centralHall','岛心厅',undefined],
    ['eastHall','东岸花厅',undefined],['guestHouse','东岸客舍',undefined]]) {
    courtyardHall(root,islandBuildings[key],elevation,palette,{label,deck});
  }
  const guo=sitePoint('guozhuang');

  for (const id of ['lotus','fish','willow','peaks','jingci']) {
    const site=byId.get(id);
    const shifted=id==='fish' ? {...site,position:fishPlan.stele}
      : id==='jingci' ? {...site,position:jingciStele}
        : id==='lotus' ? {...site,position:[-29.65,-17.37]} : site;
    stele(root,shifted,elevation,palette,id==='willow' ? 6 : 4);
  }
  const lei=[towerSite[0]+.9,towerSite[1]+.41];
  const leiPavilion=situated(root,lei,elevation,-.16);
  leiPavilion.userData.structure='夕照亭';
  shorePavilion(leiPavilion,palette,{width:6.2,depth:6.2,eaves:3.53,rise:1.94,corners:8,double:true,label:'夕照亭',elevation});
  batchMasonry(leiPavilion);
  const willow=sitePoint('willow');
  for (let i=0;i<6;i++) grove([willow[0]-i*.63,willow[1]+i*2.3],18,1.15,1.08,i%2?'ezAsh':'willow',.68,1.18);
  grove([20.2,28.8],34,1.65,1.35,'ezCamphor',.65,1.10);
  grove(sitePoint('lotus'),46,1.65,1.85,'ezCamphor',.62,1.15);
  grove(sitePoint('fish'),42,1.05,.92,'ezAsh',.58,1.08);
  grove([guo[0]-.18,guo[1]-.53],32,1.35,1.40,'ezCamphor',.64,1.14);
  // Dense woodland cover on Ruan Gongdun (阮公墩) & Huxinting (湖心亭) islands matching real West Lake aerials
  grove([-12.1,-8.9],42,1.05,.95,'ezCamphor',.72,1.22);
  grove([-5.3,-8.2],26,.78,.72,'ezAsh',.64,1.08);
  // Curated Jiangnan garden trees & hillside backdrops softening terrace cuts.
  const placeGardenTree=(p,scale,kind,seed)=>{
    const y=elevation(p[0],p[1]);
    if (y>meters(.25) && modernBankDistance(p[0],p[1])>.04) tree(gardenTrees,p[0],y,p[1],scale,kind,seed);
  };
  for (const [id,entries] of [
    ['guozhuang',[[12.5,-34.5,.58,'willow'],[13.5,32.5,.55,'plum'],[-16.5,10.5,.48,'plum'],[13.5,6.0,.52,'willow']]],
    ['wenlan',[
      [-26.0,22.0,.58,'plum'],[-24.0,10.0,.54,'broad'],[26.5,20.0,.56,'plum'],[26.0,-26.5,.58,'broad'],
      [-40.5,-36.0,.88,'broad'],[-41.0,-20.0,.85,'broad'],[-40.5,-4.0,.80,'broad'],[-39.5,14.0,.76,'plum'],
      [-24.0,-45.5,.92,'broad'],[-8.0,-46.0,.90,'broad'],[12.0,-46.0,.88,'broad'],[28.0,-45.0,.86,'broad'],
    ]],
    ['beishan',[
      [-13.5,11.5,.52,'plum'],[-13.5,-10.5,.50,'plum'],[14.0,12.5,.46,'plum'],
      [-26.5,-34.0,.82,'broad'],[-27.0,-16.0,.84,'broad'],[-26.0,2.0,.78,'broad'],
      [-12.0,-38.5,.86,'broad'],[6.0,-38.5,.84,'broad'],[25.0,-24.0,.78,'broad'],
    ]],
    ['quyuan',[[-6.5,5.5,.48,'plum'],[-2.5,-7.5,.46,'plum'],[13.5,-7.5,.52,'plum'],[13.5,9.5,.48,'willow']]],
  ]) {
    const {point}=modernCompounds[id];
    entries.forEach(([lx,lz,sc,kind],i)=>placeGardenTree(point(lx,lz),sc,kind,900+i*17+id.charCodeAt(0)));
  }
  for (const [wx,wz,sc,kind,seed] of [
    [-29.90,-17.05,.52,'willow',961],[-29.35,-16.72,.56,'willow',962],[-28.48,-16.05,.58,'willow',963],
    [-28.35,-14.30,.55,'willow',964],[-31.22,-17.12,.54,'plum',965],
  ]) placeGardenTree([wx,wz],sc,kind,seed);
  fishCourtyard(root,elevation,palette,roads,pavedDecks);
  gardenRockery(root,palette,fishPlan.rockery,elevation,92);

  const mark=byId.get('pools');
  const island=islandCrossings(root,elevation,palette,mark,roads,pavedDecks);
  const moon=situated(root,island.moon,elevation,-.40);
  moon.position.y=meters(island.level-.22);
  moon.userData.structure='我心相印亭';
  shorePavilion(moon,palette,{width:12.2,depth:5.7,eaves:3.37,rise:1.72,bays:3,ridge:3.8,label:'我心相印',passage:true,elevation});
  gardenWall(moon,palette,{width:10,height:2.86,depth:.31,z:1.73,moon:true,roof:false});
  batchMasonry(moon);
  stele(root,{...mark,position:island.stelePoint,view:[.5,Math.sqrt(.75)]},elevation,palette,6,island.level);
  // Dense staggered outer-ring woodland on Xiaoyingzhou (三潭印月, matching real aerial photo):
  // Outer band leans gracefully out over West Lake hiding bare trunks; inner band mixes 水杉/香樟/鸡爪槭/桂花!
  const islandTrack=new T.CatmullRomCurve3(xiaoyingShore.map(([x,z])=>new T.Vector3(x,0,z)),true);
  for (let i=0;i<260;i++) {
    const at=islandTrack.getPointAt(i/260), tangent=islandTrack.getTangentAt(i/260);
    for (const band of [0,1]) {
      for (const side of [-1,1]) {
        const offset=band===0 ? (.06+rng()*.16) : (.21+rng()*.26);
        const x=at.x+tangent.z*offset*side,z=at.z-tangent.x*offset*side;
        const y=elevation(x,z);
        if (modernBankDistance(x,z)<.030 || y<meters(.12)) continue;
        if (Math.hypot(x-mark.position[0],z-mark.position[1])<meters(11) ||
            Math.hypot(x-island.stelePoint[0],z-island.stelePoint[1])<meters(6.5)) continue;
        const lakeYaw = band===0 ? Math.atan2(-tangent.z*side, tangent.x*side) + (rng()-.5)*.4 : undefined;
        const kind = band===0
          ? (i%5===0 ? 'ezMaple' : i%2===0 ? 'ezShorePterocarya' : 'ezShoreWillow')
          : (i%23===0 ? 'ezMetasequoia' : i%7===0 ? 'plum' : i%4===0 ? 'ezMaple' : i%3===0 ? 'ezOsmanthus' : 'ezCamphor');
        tree(gardenTrees,x,y,z,band===0 ? .92+rng()*.52 : .84+rng()*.72,kind,i*13+band*7,lakeYaw);
        break;
      }
    }
  }
  poolTowers.forEach(point=>stoneTower(root,point,palette,elevation));
  gardenRockery(root,palette,[-3.44,9.26],elevation,713);
  lotusBeds(root,[[-30.22,-18.36,.46,.24],[-31.27,-18.49,.4,.25],[-29.08,-17.88,.50,.34],[-27.95,-15.18,.46,.62],
    [-30.85,-20.15,.62,.34],[-30.15,-14.12,.54,.49],[-28.9,-13.06,1.15,.45],[-29.9,-12.25,.9,.46],
    [-26.95,-17.05,.79,.8],[-25.6,-19.37,.61,.67],[-5.45,12.79,.58,.82],[-4.19,10.94,.62,.37]],670);

  const jadeWest=[-26.0617,-12.6351], jadeEast=[-25.1277,-12.9380];
  const jadeMid=[(jadeWest[0]+jadeEast[0])*.5,(jadeWest[1]+jadeEast[1])*.5];
  const jade=new T.CatmullRomCurve3([new T.Vector3(jadeWest[0],0,jadeWest[1]),new T.Vector3(jadeEast[0],0,jadeEast[1])]);
  const jadeLen=25.4;
  archedBridge(root,jade,.5,meters(6.4),meters(jadeLen),palette,true,{span:13.2,width:6.4,deck:meters(1.18),rise:2.45,surface:'flagstone'},elevation);
  const jadeDirection=jade.getTangentAt(.5);
  for (const [side,[x,z]] of [[-1,jadeWest],[1,jadeEast]]) {
    const sx=jadeMid[0]+side*jadeDirection.x*meters(jadeLen*.5-.45), sz=jadeMid[1]+side*jadeDirection.z*meters(jadeLen*.5-.45);
    const approach=[T.MathUtils.lerp(sx,x,.55),meters(1.18),T.MathUtils.lerp(sz,z,.55)];
    stoneWalk(root,palette,elevation,[[sx,meters(1.18),sz],approach,[x,elevation(x,z)+roadGroundOffset,z]],
      {name:'玉带桥 · 桥台踏步',width:6.3,stairs:true,pavedDecks,landings:[false,true],railGaps:[0]});
    const path=side<0 ? [[-26.15,-12.56],[-26.45,-12.49],[-26.81,-12.37]] : [[-25.00,-12.96],[-24.79,-12.77],[-24.59,-12.56]];
    roads.push({points:[[x,z],...path],width:meters(3.2),kind:'flagstone',squareEnds:true});
  }
  buildGushanWest(root,palette,elevation);
  buildGushanEast(root,palette,elevation);
  const routes=buildRoads(root,roads,elevation,modernBankDistance,pavedDecks);
  const roadNetwork=projectRoadNetwork(routes,root);
  // Stagger camphor and willow crowns on either side of the south walk.
  const avenue=roadAlignment(gushanSouthWalk,meters(5.2));
  const nearby=routes.flatMap(({rows})=>rows.filter(({x,z})=>x>-20 && x<0 && z>-25 && z<-17));
  const shade=randomizer(726);
  const count=Math.floor(avenue.getLength()/meters(7.4));
  for (let i=0;i<count;i++) for (const side of [1,-1]) {
    const t=(i+(side===1 ? .24 : .74))/count;
    const at=avenue.getPointAt(t), tangent=avenue.getTangentAt(t);
    const offset=side*meters(8.2+shade()*1.25);
    const x=at.x-tangent.z*offset,z=at.z+tangent.x*offset;
    if (x<-18.1 || x>-3.35 || modernBankDistance(x,z)<meters(1.1) || elevation(x,z)<meters(.32)) continue;
    if (nearby.some(p=>Math.hypot(p.x-x,p.z-z)<p.halfWidth+meters(1.65))) continue;
    if (gushanGradingPads.some(({center:[cx,cz],angle,width,depth})=>{
      const dx=(x-cx)*metersPerUnit,dz=(z-cz)*metersPerUnit;
      return Math.abs(dx*Math.cos(angle)-dz*Math.sin(angle))<width/2+1 &&
        Math.abs(dx*Math.sin(angle)+dz*Math.cos(angle))<depth/2+1;
    })) continue;
    const kind=side>0 && i%3===0 ? 'willow' : i%5===0 ? 'ezOsmanthus'
      : i%3===1 ? 'ezMetasequoia' : 'ezCamphor';
    const plant=tree(gardenTrees,x,elevation(x,z),z,.85+shade()*.16,kind,4400+i*2+(side>0?1:0),i%4*Math.PI/2);
    // Narrow the lateral spread of avenue trees, retaining full crown height.
    if (kind!=='ezMetasequoia') {
      plant.scale.x*=.65;
      plant.scale.z*=.65;
    }
  }
  batchTrees(root,gardenTrees);
  const updateFish=pondFish(root,sitePoint('fish'));
  return {roadNetwork,update(time,camera,reduced) { updateFish(time); updateMooring(time,camera,reduced); }};
}
