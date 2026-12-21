import * as T from 'three';

/**
 * Chinese subtropical native woodland & lakeside understory generator for Hangzhou West Lake:
 *  - fernCyrtomium  (贯众 / 鳞毛蕨 Cyrtomium fortunei): arching pinnate rosette fern
 *  - fernWoodwardia (狗脊蕨 / 凤尾蕨 Woodwardia japonica): tall fountain-arching moist-slope fern
 *  - fernBracken    (芒萁 Dicranopteris pedata): forked hillside mat fern
 *  - herbOphiopogon (麦冬 Ophiopogon japonicus): arching ribbon clump
 *  - herbHosta      (玉簪): shade-tolerant rosette with broad veined leaves
 *  - herbIris       (溪荪): upright sword leaves in bankside fans
 *  - shrubBamboo    (矮竹): spreading clump of jointed culms
 *  - shrubAzalea    (杜鹃 / 茶梅 Rhododendron / Camellia): evergreen woodland shrub with upright sprays
 *  - shrubShore     (滨水海桐 / 迎春灌丛): spreading branches with drooping leaves
 *
 * Instances share the same mesh and wind envelope at every viewing distance.
 */

const TAU = Math.PI * 2;
const ferns = new Set(['fernCyrtomium', 'fernWoodwardia', 'fernBracken']);
const herbs = new Set(['herbOphiopogon', 'herbHosta', 'herbIris']);
const shrubs = new Set(['shrubAzalea', 'shrubShore', 'shrubBamboo']);
const UNDERSTORY_SPECIES = new Set([...ferns, ...herbs, ...shrubs]);
export const isFern = kind => ferns.has(kind);
export const isHerbOrReed = kind => kind === 'grass' || kind === 'reed' || herbs.has(kind);
export const isUnderstoryShrub = kind => shrubs.has(kind);

const geometryCache = new Map();
const boundsCache = new Map();

const breeze = { value: 0 };
const frost = { value: 0 };
const warmth = { value: 0 };
const styleInkMix = { value: 1 };

export function isNativeUnderstory(kind) {
  return UNDERSTORY_SPECIES.has(kind);
}

export const nativeUnderstorySpecies = [...UNDERSTORY_SPECIES];

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

class UnderstoryBuilder {
  constructor() {
    this.positions = [];
    this.normals = [];
    this.colors = [];
    this.flex = [];
    this.indices = [];
  }

  addVertex(x, y, z, nx, ny, nz, r, g, b, sway, flutter) {
    const idx = this.positions.length / 3;
    this.positions.push(x, y, z);
    this.normals.push(nx, ny, nz);
    this.colors.push(r, g, b);
    this.flex.push(sway, flutter);
    return idx;
  }

  addTri(a, b, c) {
    this.indices.push(a, b, c);
  }

  // The rachis and pinnae share attachment vertices and wind weights.
  addPinnateFrond({azimuth, length, maxWidth, archHeight, droop, pairs, baseColor, tipColor, swayAmp, ribbon=false}) {
    const dx=Math.cos(azimuth), dz=Math.sin(azimuth);
    const curve=Math.sin(azimuth*5.3)*.11;
    const roll=Math.sin(azimuth*3.8)*.32;
    const steps=pairs+2;
    const height=t=>-.045+archHeight*Math.sin(2.40*t)-droop*t*t*t;
    const at=(t,side,lift,tone,anchor=t)=>{
      const offset=curve*t*t+side;
      const along=length*t*(.49+.51*t);
      const shade=tone*(.45+.55*Math.min(1,anchor*2.1));
      const mix=c=>T.MathUtils.lerp(baseColor[c],tipColor[c],Math.min(t,1))*shade;
      const tilt=side*roll*(.2+.8*t);
      return this.addVertex(dx*along-dz*offset, height(t)+lift+tilt, dz*along+dx*offset,
        dx*.25-dz*roll,.94,dz*.25+dx*roll,mix(0),mix(1),mix(2),swayAmp*anchor*anchor,swayAmp*.16*anchor);
    };
    let prev;
    for (let j=0;j<=steps;j++) {
      const t=j/steps;
      const profile=Math.sin(Math.PI*t**.8)**.74;
      const width=ribbon ? Math.max(.00065,maxWidth*(.07*(1-t)+.48*profile)) : .006*(1-.78*t);
      const row=[at(t,-width,0,.87),at(t,width,0,1.03)];
      if (prev) {
        this.addTri(prev[0],prev[1],row[0]);
        this.addTri(row[0],prev[1],row[1]);
      }
      prev=row;
      if (ribbon || j<2 || j===steps) continue;
      for (const sign of [-1,1]) {
        const phase=Math.sin(azimuth*9+j*2.31+sign*.9);
        const span=maxWidth*.56*profile*(1+.14*phase);
        const sweep=(.032+.066*profile+.011*phase)*(1+.21*sign);
        const half=(.39+.055*phase)/steps;
        const side=sign*span;
        const midT=t+sweep*.44;
        const root=row[sign===1?1:0];
        const left=at(midT-sign*half,side*.42,-span*.09,.82,t);
        const right=at(midT+sign*half,side*.42,-span*.04,1.02,t);
        const tip=at(t+sweep,side,-span*(.21+.14*phase),1.18,t);
        const rib=at(midT,side*.46,span*.045,1.08,t);
        this.addTri(root,left,rib);
        this.addTri(root,rib,right);
        this.addTri(left,tip,rib);
        this.addTri(rib,tip,right);
      }
    }
  }

  // Fold each blade around a raised midrib. The width profile also describes
  // the petiole, so the leaf stays attached all the way down to its stem.
  addBlade(origin, angle, reach, rise, arch, widths, color, sway, rootBend=0) {
    const dx=Math.cos(angle), dz=Math.sin(angle);
    const [x,y,z]=origin;
    for (let j=0;j<widths.length;j++) {
      const t=j/(widths.length-1);
      const h=y+rise*t+arch*4*t*(1-t);
      const slope=rise+arch*4*(1-2*t);
      const along=reach*t;
      const row=this.positions.length/3;
      for (const side of [-1,0,1]) {
        const w=side*widths[j];
        const shade=(.48+.56*t)*(side===0 ? 1.18 : 1+side*.09);
        this.addVertex(x+dx*along-dz*w, h-.24*Math.abs(w), z+dz*along+dx*w,
          -dx*slope-dz*side*.15, reach+.18, -dz*slope+dx*side*.15,
          color[0]*shade,color[1]*shade,color[2]*shade,rootBend+sway*t*t,.007*t);
      }
      if (j===0) continue;
      for (const a of [row,row+1]) {
        this.addTri(a-3,a-2,a);
        this.addTri(a,a-2,a+1);
      }
    }
  }

  addBamboo(rand) {
    const sides=5;
    for (let i=0;i<6;i++) {
      const angle=i*2.39996, dx=Math.cos(angle), dz=Math.sin(angle);
      const base=.03+rand()*.10;
      const reach=.045+rand()*.17, height=.58+rand()*.42;
      const width=.007+rand()*.005;
      for (let j=0;j<=6;j++) {
        const t=j/6;
        const x=dx*(base+reach*t*t), z=dz*(base+reach*t*t), y=height*t-.055;
        const bend=.027*t*t;
        // Two rings form a raised collar at each joint.
        for (const collar of [false,true]) {
          const row=this.positions.length/3;
          const r=width*(1-.56*t)*(collar ? 1.28 : 1);
          for (let k=0;k<sides;k++) {
            const nx=Math.cos(TAU*k/sides), nz=Math.sin(TAU*k/sides);
            this.addVertex(x+nx*r,y+(collar ? .009 : 0),z+nz*r,nx,.15,nz,
              collar ? .22 : .097,collar ? .32 : .19,.046,bend,0);
            if (j===0 && !collar) continue;
            const a=row+k, b=row+(k+1)%sides;
            this.addTri(a-sides,a,b-sides);
            this.addTri(a,b,b-sides);
          }
        }
      }
      for (let j=2;j<=6;j++) {
        const t=j/6, at=angle+j*2.63+rand()*.27;
        const origin=[dx*(base+reach*t*t),height*t-.046,dz*(base+reach*t*t)];
        for (const s of [-1,0,1]) {
          const span=.115+.11*rand();
          this.addBlade(origin,at+s*.72,span,.12*rand()-.07,span*.23,
            [.002,.021,.014,.0005],[.10+.07*t,.22+.1*t,.049],.018,.027*t*t);
        }
      }
    }
  }

  // Five woody shoots support the leaf-bearing branchlets.
  addShrubStems(shoots) {
    const sides=5;
    for (const [i,[x,y,z]] of shoots.entries()) {
      const radius=i===0 ? .049 : .024;
      const first=this.positions.length/3;
      for (const t of [0,1]) for (let j=0;j<sides;j++) {
        const a=TAU*j/sides+i, dx=Math.cos(a), dz=Math.sin(a);
        const r=radius*(1-.54*t);
        this.addVertex(x*t+dx*r,t ? y : -.052,z*t+dz*r,dx,.32,dz,
          .069+.045*t,.046+.03*t,.023+.014*t,.015*t,0);
      }
      for (let j=0;j<sides;j++) {
        const a=first+j,b=first+(j+1)%sides;
        this.addTri(a,a+sides,b);
        this.addTri(b,a+sides,b+sides);
      }
      for (let j=1;j<sides-1;j++) {
        this.addTri(first,first+j,first+j+1);
        this.addTri(first+sides,first+sides+j+1,first+sides+j);
      }
    }
  }

  // Leaves share a vertex with their twig. Stems and tips sway together at
  // the joints, with gradually more flutter at the outer edge of each leaf.
  addShrubSprays([x,y,z,rx,ry,rz],shore,rand) {
    const twist=rand()*TAU;
    for (let i=0;i<10;i++) {
      const angle=twist+2.39996*i, dx=Math.cos(angle), dz=Math.sin(angle);
      const lift=(i+.5)/10, spread=(.67+.17*rand())*Math.sqrt(1-lift*lift);
      const rise=ry*(1.16*lift-(shore ? .48 : .25));
      const first=this.positions.length/3;
      for (const t of [0,.58,1]) {
        const h=y+t*rise+.32*ry*Math.sin(t*Math.PI);
        const bend=.015+.015*t*t;
        const radius=.013-.009*t;
        for (let k=0;k<3;k++) {
          const a=angle+TAU*k/3, nx=Math.cos(a), nz=Math.sin(a);
          const v=this.addVertex(x+rx*dx*spread*t+radius*nx,h,z+rz*dz*spread*t+radius*nz,
            nx,.32,nz,.102,.067,.027,bend,0);
          if (!t) continue;
          const next=k===2 ? v-2 : v+1;
          this.addTri(v-3,v,next-3);
          this.addTri(v,next,next-3);
        }
      }
      for (const [node,count] of [[first+3,3],[first+6,5]]) {
        const point=node*3;
        const px=this.positions[point], py=this.positions[point+1], pz=this.positions[point+2];
        const light=(.76+.29*lift+.2*rand())*(node===first+3 ? .79 : 1);
        for (let k=0;k<count;k++) {
          const yaw=angle+(k-(count-1)*.5)*1.08+.26*rand();
          const ux=Math.cos(yaw), uz=Math.sin(yaw);
          const span=(shore ? .16 : .115)+.096*rand();
          const height=span*((shore ? -.35 : -.09)+.89*rand()+.43*lift);
          const width=span*(shore ? .22 : .30);
          const leaf=(t,w,arch,shade)=>{
            const g=light*shade;
            return this.addVertex(px+ux*t*span-uz*w*width,py+t*height+arch*span,pz+uz*t*span+ux*w*width,
              ux*.32-uz*w*.2,.9,uz*.32+ux*w*.2,g*(shore ? .53 : .42),g,g*(shore ? .23 : .33),
              this.flex[node*2]+.012*t,.006*t);
          };
          const left=leaf(.55,1,.105,.218),right=leaf(.55,-1,.105,.255);
          const mid=leaf(.54,0,.19,.302),tip=leaf(1,0,0,.324);
          this.addTri(node,left,mid);
          this.addTri(node,mid,right);
          this.addTri(left,tip,mid);
          this.addTri(mid,tip,right);
        }
      }
    }
  }

  build() {
    const geom = new T.BufferGeometry();
    geom.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
    geom.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3));
    geom.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3));
    geom.setAttribute('plantFlex', new T.Float32BufferAttribute(this.flex, 2));
    geom.setIndex(this.indices);
    // Use the authored canopy normals on both sides of the thin blades.
    geom.normalizeNormals();
    geom.computeBoundingBox();
    geom.computeBoundingSphere();
    geom.userData.shared = true;
    return geom;
  }
}

function buildUnderstoryGeometry(kind) {
  const b = new UnderstoryBuilder();

  if (isFern(kind) || kind==='herbOphiopogon') {
    const ribbon=kind==='herbOphiopogon';
    const [seed,count,pairs,reach,width,rise,baseColor,tipColor]={
      fernCyrtomium:[3101,9,7,.94,.30,.67,[.026,.071,.019],[.13,.30,.061]],
      fernWoodwardia:[4217,9,12,1.21,.29,.88,[.028,.084,.026],[.17,.34,.079]],
      fernBracken:[5381,7,9,1.04,.38,.74,[.04,.095,.021],[.21,.36,.063]],
      herbOphiopogon:[6197,22,5,.75,.043,.65,[.018,.066,.023],[.10,.26,.073]],
    }[kind];
    const rand=seeded(seed);
    for (let i=0;i<count;i++) {
      const inner=(i*.382+rand()*.23)%1;
      const archHeight=rise*(.72+.35*inner+.11*rand());
      b.addPinnateFrond({
        azimuth:i*2.39996+(rand()-.5)*.5,
        length:reach*(1.16-.58*inner+.18*rand()),
        maxWidth:width*(.78+.31*rand()),
        archHeight,droop:archHeight*(.51-.38*inner+.12*rand()),
        pairs,baseColor,tipColor,swayAmp:ribbon ? .066 : .048,ribbon,
      });
    }
  } else if (kind==='herbHosta') {
    const rand=seeded(6791);
    for (let i=0;i<12;i++) {
      const inner=i/12;
      b.addBlade([0,-.048,0],i*2.39996+rand()*.32,.88-.54*inner+rand()*.2,
        .22+inner*.64,.23+rand()*.16,[.012,.017,.044,.19,.22,.14,.065,.001],
        [.086+inner*.065,.24+inner*.09,.11],.035);
    }
  } else if (kind==='herbIris') {
    const rand=seeded(6907);
    for (const fan of [-1,0,1]) for (let i=-3;i<=3;i++) {
      const spread=Math.abs(i)/3;
      b.addBlade([fan*.085,-.055,fan*.072],fan*1.86+(i<0 ? Math.PI : 0)+rand()*.35,
        .055+.37*spread,.86+rand()*.2-.44*spread,.018+.088*spread,
        [.012,.035,.029,.021,.0006],[.087,.25+.065*rand(),.121],.055);
    }
  } else if (kind==='shrubBamboo') {
    b.addBamboo(seeded(7211));
  } else if (kind === 'shrubAzalea' || kind === 'shrubShore') {
    const shore=kind==='shrubShore';
    const rand=seeded(shore ? 8527 : 7411);
    const shoots = !shore ? [
      [0.00, 0.52, 0.00, 0.58, 0.44, 0.54],
      [-0.36, 0.36, 0.22, 0.42, 0.34, 0.40],
      [0.38, 0.38, -0.18, 0.44, 0.35, 0.42],
      [0.12, 0.34, 0.38, 0.38, 0.30, 0.38],
      [-0.22, 0.34, -0.34, 0.40, 0.32, 0.38],
    ] : [
      [0.00, 0.50, 0.14, 0.68, 0.44, 0.62],
      [-0.46, 0.36, 0.26, 0.48, 0.34, 0.48],
      [0.48, 0.38, 0.22, 0.50, 0.35, 0.48],
      [0.08, 0.26, 0.54, 0.52, 0.30, 0.44], // low branch over water
      [-0.24, 0.40, -0.24, 0.42, 0.34, 0.38],
    ];
    b.addShrubStems(shoots);
    for (const shoot of shoots) b.addShrubSprays(shoot,shore,rand);
  }

  return b.build();
}

export function understoryGeometry(kind) {
  if (!geometryCache.has(kind)) {
    geometryCache.set(kind, buildUnderstoryGeometry(kind));
  }
  return geometryCache.get(kind);
}

export function understoryBounds(kind) {
  if (!boundsCache.has(kind)) {
    const geometry=understoryGeometry(kind);
    const box=geometry.boundingBox.clone();
    // Enclose the extrema of the vertex shader's bend and flutter.
    let sway=.06;
    const flex=geometry.attributes.plantFlex;
    for (let i=0;i<flex.count;i++) sway=Math.max(sway,1.32*Math.abs(flex.getX(i))+Math.abs(flex.getY(i)));
    box.expandByVector(new T.Vector3(sway,.06,sway));
    boundsCache.set(kind, box);
  }
  return boundsCache.get(kind);
}

export const understoryMaterial = new T.MeshLambertMaterial({
  vertexColors: true,
  side: T.DoubleSide,
});
understoryMaterial.userData.shared = true;
understoryMaterial.onBeforeCompile = (shader) => {
  shader.uniforms.uPlantTime = breeze;
  shader.uniforms.uPlantFrost = frost;
  shader.uniforms.uPlantWarmth = warmth;
  shader.uniforms.uTreeInkMix = styleInkMix;

  shader.vertexShader = 'attribute vec2 plantFlex;\nuniform float uPlantTime;\n' + shader.vertexShader
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 uSeed = modelMatrix[3].xyz;
      #ifdef USE_INSTANCING
      uSeed += mat3(modelMatrix) * instanceMatrix[3].xyz;
      #endif
      float uPhase = uSeed.x * 13.1 + uSeed.z * 9.7;
      float uT = uPlantTime * 1.05 + uPhase;
      float uBend = sin(uT) + 0.32 * sin(uT * 0.53 + uPhase * 0.17);
      float uFlutter = sin(uPlantTime * 5.6 + uPhase + position.y * 11.0);
      transformed.x += uBend * plantFlex.x + uFlutter * plantFlex.y;
      transformed.z += (cos(uT * 0.86) * plantFlex.x + uFlutter * plantFlex.y) * 0.42;
    `);

  shader.fragmentShader = 'uniform float uPlantFrost, uPlantWarmth, uTreeInkMix;\n' + shader.fragmentShader
    .replace('#include <normal_fragment_begin>',T.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''))
    .replace('#include <opaque_fragment>', `
      float uLum = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
      outgoingLight = mix(outgoingLight, vec3(uLum), 0.12 + 0.09 * uTreeInkMix + 0.46 * uPlantFrost);
      outgoingLight += vec3(0.022, 0.030, 0.042) * uPlantFrost;
      outgoingLight *= mix(vec3(1.0), vec3(1.16, 1.03, 0.78), uPlantWarmth);
      #include <opaque_fragment>
    `);
};
understoryMaterial.customProgramCacheKey = () => 'west-lake-native-understory';

export function setUnderstoryWind(time) {
  breeze.value = time;
}

export function setUnderstorySeason(theme) {
  frost.value = theme === 'snow' ? 1 : theme === 'winter' ? 0.25 : 0;
  warmth.value = theme === 'amber' ? 0.63 : theme === 'winter' ? 0.35 : 0;
}

export function setUnderstoryInkMix(value) {
  styleInkMix.value = value;
}
