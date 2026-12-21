import * as T from 'three';
import { ConvexHull } from 'three/addons/math/ConvexHull.js';

const tau = 2*Math.PI;
const golden = 2.399963;
const up = new T.Vector3(0,1,0);
const east = new T.Vector3(1,0,0);
const v = (x,y,z) => new T.Vector3(x,y,z);
const polar = (radius,y,angle) => v(Math.cos(angle)*radius,y,Math.sin(angle)*radius);
const curve = (a,b,c,d) => new T.CubicBezierCurve3(a,b,c,d);
const seeds = { broad:17, pine:37, willow:49, plum:73, shrub:81 };
const sprayScale = { broad:1.62, pine:1.45, willow:1.09, plum:1.70, shrub:1.65 };
const innerGreen = [.66,.81,.76];

export function isWoodland(kind) {
  return Object.hasOwn(seeds,kind);
}

function skeleton(kind) {
  let seed = seeds[kind];
  const random = (lo,hi) => {
    seed = (Math.imul(seed,1664525)+1013904223)>>>0;
    return lo+(hi-lo)*seed/4294967296;
  };
  const limbs = [];
  const sprays = [];
  const wood = (path,base,tip,role='branch',flex=0) => {
    limbs.push({path,base,tip,role,flex,length:path.getLength()});
    return path;
  };
  const spray = (anchor,width,height,axis,turn,flex,inner=false,rootAt=.43,pigment) => {
    width *= sprayScale[kind];
    height *= sprayScale[kind];
    const localUp = axis.clone().normalize();
    const reference = Math.abs(localUp.y)>.93 ? east : up;
    const side = new T.Vector3().crossVectors(localUp,reference).normalize().applyAxisAngle(localUp,turn);
    const normal = new T.Vector3().crossVectors(side,localUp);
    const center = anchor.clone().addScaledVector(localUp,height*rootAt);
    const tile = Math.floor(random(0,4));
    const tint = random(.85,1.11);
    sprays.push({center,side,localUp,normal,width,height,flex,inner,tile,tint,pigment});
  };

  if (kind==='willow') {
    const trunk = new T.CatmullRomCurve3([v(0,-.026,0),v(-.034,.19,.008),v(-.018,.39,.016),
      v(.049,.57,.012),v(.125,.76,-.017),v(.12,.91,-.026)]);
    wood(trunk,.053,.004,'trunk',.019);
    for (let i=0;i<8;i++) {
      const angle = i*golden+.21;
      const base = trunk.getPoint(.43+i*.067);
      const reach = random(.24,.39)*(1-i*.027);
      const arch = wood(curve(base,base.clone().add(polar(reach*.16,.22,angle-.30)),
        base.clone().add(polar(reach*.89,.34-i*.018,angle+.04)),
        base.clone().add(polar(reach,.13-i*.011,angle+.20))),.025-i*.0019,.002,'branch',.029);
      for (let j=0;j<6;j++) {
        const fork = arch.getPoint(.43+j*.094);
        const turn = angle+Math.sin(j*golden)*1.21;
        const reach = random(.064,.12);
        const drop = random(.27,.53)+.068*Math.sin(j*.8);
        const start = fork.clone().add(polar(reach*.46,.036,turn));
        const top = fork.clone().add(polar(reach,.008,turn+.25));
        const end = top.clone().add(polar(reach*.36,-drop,turn+.52));
        const inner = j%3!==1;
        if (inner) top.lerp(arch.getPoint(.72),.12);
        wood(curve(fork,start,top.clone().add(polar(reach*.48,-drop*.32,turn+.36)),end),
          .0042,.00065,'shoot',.062);
        const axis = top.clone().sub(end);
        spray(top,random(.145,.219),drop*1.08,axis,turn,.060,inner,-.43);
        if (!inner) spray(top,random(.14,.19),drop*.90,axis,turn+1.31,.062,false,-.43);
      }
    }
    return {limbs,sprays,center:v(.05,.64,0),shape:v(1,.75,1)};
  }

  if (kind==='plum') {
    const trunk = new T.CatmullRomCurve3([v(0,-.032,0),v(-.040,.13,.025),v(-.13,.29,.01),
      v(-.108,.45,-.036),v(.010,.57,-.038),v(.048,.77,-.019),v(-.041,.89,.014)]);
    wood(trunk,.060,.006,'trunk',.012);
    for (let i=0;i<7;i++) {
      const angle = i*golden+.38;
      const base = trunk.getPoint(.27+i*.086);
      const reach = random(.26,.43)*(1-i*.039);
      const arm = new T.CatmullRomCurve3([base,base.clone().add(polar(reach*.19,.116,angle+.48)),
        base.clone().add(polar(reach*.53,.116,angle-.16)),base.clone().add(polar(reach*.77,.196,angle+.03)),
        base.clone().add(polar(reach,.212,angle+.04))]);
      wood(arm,.030-i*.0024,.0022,'branch',.023);
      for (let j=0;j<5;j++) {
        const start = arm.getPoint(.32+j*.16);
        const at = angle+(j%2 ? -1 : 1)*random(.48,1.18);
        const reach = random(.07,.15);
        const rise = random(.09,.21)*(1-j*.057);
        const end = start.clone().add(polar(reach,rise,at));
        const inner = j%3!==0;
        wood(curve(start,start.clone().add(polar(reach*.36,rise*.52,at-.48)),
          end.clone().sub(polar(reach*.33,rise*.40,at+.28)),end),.006,.0007,'shoot',.032);
        spray(start.clone().lerp(end,.36),random(.12,.19),random(.14,.22),end.clone().sub(start),at,.034,inner,.30);
        if (!inner) spray(start.clone().lerp(end,.50),.123,.147,end.clone().sub(start),at+1.43,.034,false,.33);
      }
    }
    return {limbs,sprays,center:v(-.02,.51,0),shape:v(1,.77,1)};
  }

  if (kind==='shrub') {
    for (let i=0;i<8;i++) {
      const angle = i*golden;
      const base = polar(.046,-.027,angle);
      const reach = random(.17,.38);
      const rise = random(.53,.94)*(1-reach*.33);
      const stem = wood(curve(base,base.clone().add(polar(.051,rise*.39,angle-.48)),
        polar(reach*.46,rise*.84,angle+.10),polar(reach,rise,angle)),.022,.0017,'trunk',.020);
      for (let j=0;j<4;j++) {
        const fork = stem.getPoint(.42+j*.18);
        const at = angle+random(-1.25,1.25);
        const extension = j===3 ? .025 : random(.09,.14);
        const axis = polar(extension,random(.09,.19),at);
        const inner = j===0 || j===2;
        spray(fork,random(.27,.40),random(.25,.37),axis,at,.039,inner,.27);
        if (j===1) spray(fork,.29,.26,axis,at+1.45,.037,false,.30);
      }
    }
    return {limbs,sprays,center:v(0,.45,0),shape:v(1,1,1)};
  }

  const pine = kind==='pine';
  const trunk = new T.CatmullRomCurve3([v(0,-.029,0),v(-.028,.19,.018),v(-.049,.38,.027),
    v(.011,.57,-.019),v(.043,.75,-.013),v(-.025,.92,.022),v(-.066,.99,.036)]);
  wood(trunk,pine?.041:.051,.004,'trunk',.014);
  const branches = pine ? 8 : 6;
  for (let i=0;i<branches;i++) {
    const angle = i*golden+random(-.22,.22);
    const base = trunk.getPoint((pine?.43:.37)+i*(pine?.065:.090));
    const reach = random(pine?.37:.32,pine?.49:.45)*(1-.073*i);
    const lift = pine ? random(.055,.115) : random(.145,.238)*(1-i*.055);
    const end = base.clone().add(polar(reach,lift,angle+.18));
    const arm = wood(curve(base,base.clone().add(polar(reach*.23,lift*.70,angle-.35)),
      base.clone().add(polar(reach*.76,lift*(pine?.47:.91),angle+.04)),end),
      (pine?.023:.028)*(1-.068*i),.0023,'branch',.024);
    for (let j=0;j<(pine ? 6 : 7);j++) {
      const start = arm.getPoint(.36+j*(pine?.119:.099));
      const at = angle+(j%2 ? -1 : 1)*random(.38,1.16);
      const spread = random(.076,.164)*(1-.034*i);
      const rise = pine ? random(.018,.065) : random(.07,.147);
      const delta = polar(spread,rise,at);
      const tip = start.clone().add(delta);
      const inner = j!==1 && j!==4 && j!==5;
      wood(curve(start,start.clone().lerp(tip,.33).add(polar(spread*.17,.017,at+.91)),
        start.clone().lerp(tip,.69),tip),.007,.00085,'shoot',.033);
      const axis = polar(pine?.92:.63,pine?.28:.82,at);
      const size = random(.81,1.13)*(1-.037*i);
      const attach = start.clone().lerp(tip,.48);
      spray(attach,(pine?.215:.275)*size,(pine?.213:.273)*size,axis,at,.035,inner,.34);
      if (inner) continue;
      if (!pine && j===4) {
        // Move one crossed card per branch into the shaded inner crown for varied density.
        const shadePoint=base.clone().add(polar(reach*.30,.076,angle+.46));
        spray(shadePoint,.27,.28,polar(.71,.74,angle),at+1.36,.025,false,.32,innerGreen);
      } else {
        spray(attach,(pine?.183:.23)*size,(pine?.20:.251)*size,axis,at+1.36,.035,false,.34);
      }
    }
  }
  for (let i=0;i<5;i++) {
    const at=i*golden;
    spray(trunk.getPoint(.86+i*.023),pine?.164:.18,pine?.16:.197,polar(.71,.5,at),at,.038,false,.31);
  }
  return {limbs,sprays,center:v(0,pine?.73:.69,0),shape:v(1,pine?.63:.93,1)};
}

class Surface {
  positions = [];
  normals = [];
  uv = [];
  colors = [];
  flex = [];
  faces = [];

  vertex(p,n,u,v,shade,bend,flutter,pigment) {
    this.positions.push(p.x,p.y,p.z);
    this.normals.push(n.x,n.y,n.z);
    this.uv.push(u,v);
    if (pigment) this.colors.push(pigment[0]*shade,pigment[1]*shade,pigment[2]*shade);
    else this.colors.push(shade,shade,shade);
    this.flex.push(bend,flutter);
  }

  geometry() {
    const g = new T.BufferGeometry();
    for (const [key,values,size] of [['position',this.positions,3],['normal',this.normals,3],['uv',this.uv,2],
      ['color',this.colors,3],['plantFlex',this.flex,2]]) {
      g.setAttribute(key,new T.Float32BufferAttribute(values,size));
    }
    g.setIndex(this.faces);
    g.computeBoundingBox();
    g.userData.shared = true;
    return g;
  }
}

function addTube(surface,{path,base,tip,role,flex,length},kind) {
  const trunk = role==='trunk';
  const shoot = role==='shoot';
  const sides = trunk ? 12 : shoot ? 5 : 7;
  const rings = trunk ? 15 : shoot ? 6 : 9;
  const start = surface.positions.length/3;
  const reference = Math.abs(path.getTangent(.44).y)>.76 ? east : up;
  const center = new T.Vector3(), tangent = new T.Vector3();
  const side = new T.Vector3(), depth = new T.Vector3();
  const radial = new T.Vector3(), position = new T.Vector3(), normal = new T.Vector3();
  const grain = kind==='pine' ? .11 : kind==='plum' ? .15 : .079;
  const ringWidth = sides+1;
  for (let i=0;i<=rings;i++) {
    // Place more trunk sections at the root flare.
    const fraction=i/rings;
    const t=trunk ? fraction**1.52 : fraction;
    path.getPoint(t,center);
    path.getTangent(t,tangent);
    side.crossVectors(reference,tangent).normalize();
    depth.crossVectors(tangent,side).normalize();
    const flare=trunk ? .43*Math.exp(-30*t) : .17*Math.exp(-21*t);
    const radius=tip+(base-tip)*((1-t)**.86+flare);
    const bend=trunk ? flex*t*t : flex*(.29+.71*t*t);
    const shade=.88+.18*T.MathUtils.smoothstep(center.y,-.02,.45);
    for (let j=0;j<=sides;j++) {
      const angle=(j%sides)/sides*tau;
      const ridge=1+grain*(.62*Math.cos(3*angle+.72*t)+.38*Math.sin(5*angle-1.2*t));
      radial.copy(side).multiplyScalar(Math.cos(angle)).addScaledVector(depth,Math.sin(angle));
      position.copy(center).addScaledVector(radial,radius*ridge);
      normal.copy(radial).addScaledVector(tangent,Math.min(.47,(base-tip)/length+flare*.50)).normalize();
      surface.vertex(position,normal,j/sides+t*.065,length*t*(trunk ? 1.7 : 3.4),shade,bend,0);
      if (!i || j===sides) continue;
      const a=start+(i-1)*ringWidth+j;
      surface.faces.push(a,a+1,a+ringWidth+1,a,a+ringWidth+1,a+ringWidth);
    }
  }
  const end=start+rings*ringWidth;
  for (let j=1;j<sides-1;j++) surface.faces.push(start,start+j+1,start+j,end,end+j,end+j+1);
}

function addSpray(surface,spray,model,fitDetail) {
  const {center,side,localUp,normal,width,height,flex,inner,tile,tint,pigment} = spray;
  const start = surface.positions.length/3;
  const rows = inner ? 2 : 1;
  const uvInset=1/1024;
  const u0=(tile%2)*.5+uvInset;
  const v0=1-(1+Math.floor(tile/2))*.5+uvInset;
  const uvSize=.5-2*uvInset;
  for (let row=0;row<=rows;row++) {
    const y=row/rows;
    for (const x of [0,1]) {
      const point=center.clone().addScaledVector(side,(x-.5)*width).addScaledVector(localUp,(y-.5)*height)
        .addScaledVector(normal,Math.sin(y*Math.PI)*height*.16);
      if (inner) fitDetail(point);
      const radial=point.clone().sub(model.center).multiply(model.shape);
      const outward=radial.clone().normalize();
      const face=normal.clone().multiplyScalar(outward.dot(normal)<0 ? -1 : 1);
      const n=outward.lerp(face,.19).normalize();
      const shade=tint*(.67+.34*T.MathUtils.smoothstep(radial.length(),.08,.42));
      surface.vertex(point,n,u0+x*uvSize,v0+y*uvSize,shade,flex*(.58+.42*(1-y)),.0045*(1-y),pigment);
    }
    if (row) {
      const a=start+2*(row-1);
      surface.faces.push(a,a+1,a+3,a,a+3,a+2);
    }
  }
}

export function buildWoodland(kind) {
  const model=skeleton(kind);
  const crown=new ConvexHull();
  const center=new T.Vector3();
  // The outer sprays define the convex canopy used to constrain the inner leaves.
  // Match the precision of the GPU position buffer when constructing its hull.
  const outline=[];
  for (const {inner,center:anchor,side,localUp,width,height} of model.sprays) {
    if (inner) continue;
    for (const y of [-.5,.5]) for (const x of [-.5,.5]) {
      const p=anchor.clone().addScaledVector(side,x*width).addScaledVector(localUp,y*height);
      p.set(Math.fround(p.x),Math.fround(p.y),Math.fround(p.z));
      outline.push(p);
      center.add(p);
    }
  }
  crown.setFromPoints(outline);
  center.divideScalar(outline.length);
  const fitDetail=point=>{
    let scale=1;
    for (const face of crown.faces) {
      const outside=face.distanceToPoint(point);
      if (outside<=0) continue;
      const inside=face.distanceToPoint(center);
      scale=Math.min(scale,inside/(inside-outside));
    }
    point.lerp(center,1-scale);
  };
  const timber=new Surface(), leaves=new Surface();
  for (const limb of model.limbs) addTube(timber,limb,kind);
  for (const spray of model.sprays) addSpray(leaves,spray,model,fitDetail);
  return {bark:timber.geometry(),foliage:leaves.geometry()};
}
