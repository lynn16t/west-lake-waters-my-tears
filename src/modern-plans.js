import { CubicBezierCurve, Vector2 } from 'three';
﻿import { gushanGradingPads } from './gushan-pads.js';
import { baochuSite, lakePavilion, modernSites, towerSite } from './modern-sites.js';
import { modernBankDistance, modernCoast } from './lake-layout.js';
import { modernRoads, modernWater, xiaoyingShore } from './modern-survey.js';
import { meters } from './world.js';

const site = id => modernSites.find(entry => entry.id===id).position;

export function offsetPoint([x,z],angle,east,south) {
  const c=Math.cos(angle), s=Math.sin(angle);
  return [x+meters(c*east+s*south),z+meters(c*south-s*east)];
}

// Modern scene plans anchored to the survey shoreline and streets. Dimensions
// are in metres and include open courts between the independent roofs.
const compound = (anchor,angle,width,depth,height,buildings,{court=[0,0],transition=9,grade,walls,courts,pools,temple=false,shoreBlend}={}) => {
  const point=(x,z)=>offsetPoint(anchor,angle,x,z);
  return {
    point, angle, buildings, walls, courts, pools, temple,
    pad:{center:point(...court),angle,width,depth,height,transition,grade,
      ...(shoreBlend===undefined?{}:{shoreBlend})},
  };
};

const clamp01=value=>Math.min(1,Math.max(0,value));
const smooth01=(value,lo,hi)=>{
  const t=clamp01((value-lo)/(hi-lo));
  return t*t*(3-2*t);
};
const poolRecess=(x,z,pools=[])=>pools.reduce((drop,[cx,cz,w,d,depth=.56])=>{
  const edge=Math.max(Math.abs(x-cx)-w/2,Math.abs(z-cz)-d/2);
  return Math.max(drop,depth*(1-smooth01(edge,-.35,.28)));
},0);

export const jingciSteps = [
  [21,13,12,8.9,11.6],[-27,-35,10,11.6,14.5],[-53,-61,8,14.5,17.3],
];

const jingciGround=z=>jingciSteps.reduce((height,[from,to,,low,high])=>
  height+(high-low)*clamp01((from-z)/(from-to)),8.9);

const yueGround=(x,z)=>{
  const west=clamp01((-x-42)/16);
  return 2.1+west*(.35+.30*clamp01((-z-32)/13));
};

export const wenlanSteps = [
  [25,20,7.4,7.6,9.4],[-16.5,-21.0,11.0,9.4,11.4],
];

const wenlanPools = [[0,-8.0,11.6,9.6,.56]];
const wenlanGround=(x,z)=>wenlanSteps.reduce((height,[from,to,,low,high])=>
  height+(high-low)*clamp01((from-z)/(from-to)),7.6)-poolRecess(x,z,wenlanPools);

const guozhuangPools = [[-4.0,9.5,13.5,8.2,.56],[-3.5,-18.5,15.6,18.6,.56]];
export const guoLevel=2.25;
const guozhuangGround=(x,z)=>guoLevel-poolRecess(x,z-1,guozhuangPools);

const beishanPools = [[-2.0,.5,8.0,6.8,.56]];
const villaLevel=1.25;
const beishanGround=(x,z)=>villaLevel-poolRecess(x,z-7,beishanPools);

export const modernCompounds = {
  jingci:compound([5.34,38.76],Math.PI+.12,111,168,11.6,[
    ['净慈寺 · 山门',0,48,16,7,'gate'],
    ['净慈寺 · 大雄宝殿',0,-12,34,23,'double'],
    ['净慈寺 · 演法堂',0,-44,22,9,'hall'],
    ['净慈寺 · 释迦殿',0,-69,16,8,'hall'],
    ['净慈寺 · 钟楼',-31,34,9,9,'bell'],
    ['净慈寺 · 鼓楼',33,37,9,9,'drum'],
    ['净慈寺 · 东厢济公殿',-35,-9,17,8,'hall',Math.PI/2],
    ['净慈寺 · 西厢配殿',36,-8,19,8,'hall',-Math.PI/2],
    ['净慈寺 · 东连廊',-45,1,23,3.2,'gallery',Math.PI/2],
    ['净慈寺 · 西连廊',46,0,23,3.2,'gallery',-Math.PI/2],
  ],{temple:true,court:[0,2],transition:12,grade:(_x,z)=>jingciGround(z+2),
    walls:[
      [[-52,55],[-52,-24],[-42,-42],[-42,-76],[42,-76],[42,-42],[52,-24],[52,55]],
      [[-52,48],[-12.4,48]],[[12.4,48],[52,48]],
    ],
    courts:[
      [12,[0,21],[0,52]], [45,[0,22],[0,38]], [12,[0,.19],[0,13]],
      [57,[0,2],[0,11]], [12,[0,-27],[0,-26.25]], [14,[0,-39],[0,-35]],
      [8,[0,-53],[0,-51.0]], [11,[0,-63.4],[0,-61]],
      [19,[0,53],[0,81]], [5,[-36,49],[-36,69],[-23,76],[0,76],[0,86]],
      [5,[0,76],[27,76],[34,69],[34,51]], [4,[-20,43],[-42,43],[-42,37]],
    ],
  }),
  qianwang:compound(site('qianwang'),-1.39,89,132,4.7,[
    ['钱王祠 · 功德门',0,48,15,5.2,'gate'],
    ['钱王祠 · 铜献殿',0,20,13.4,13.4,'bronze'],
    ['钱王祠 · 五王殿',0,-14,29,19,'double'],
    ['钱王祠 · 阅礼堂',0,-41,22,9,'gallery'],
    ['钱王祠 · 北功臣堂',-33,-7,23,8,'hall',Math.PI/2],
    ['钱王祠 · 南功臣堂',33,-7,23,8,'hall',-Math.PI/2],
    ['钱王祠 · 北御碑亭',-22,31,7,7,'stele'],
    ['钱王祠 · 南御碑亭',22,31,7,7,'stele'],
    ['钱王祠 · 北游廊',-34,-35,16,3.4,'gallery',Math.PI/2],
    ['钱王祠 · 南游廊',34,-35,16,3.4,'gallery',-Math.PI/2],
  ],{temple:true,court:[0,5],walls:[
    [[-42,55],[-42,-53],[42,-53],[42,55]], [[-42,55],[-12,48]],[[12,48],[42,55]],
  ],courts:[
    [53,[0,57],[0,140]], [8,[0,46],[0,58]], [26,[0,34],[0,44]], [8,[0,28.7],[0,34]],
    [31,[0,-1],[0,9]], [11,[0,-2.8],[0,-1]], [4,[-16,9],[-22,18],[-22,32]],
    [4,[16,9],[22,18],[22,32]], [4,[-23,9],[-24,-32],[24,-32],[23,9]],
  ]}),
  yue:compound(site('yue'),0,163,141,2.1,[
    ['岳王庙 · 山门',0,49,15,7,'gate'],
    ['岳王庙 · 忠烈祠',0,-10,25,19,'double'],
    ['岳王庙 · 启忠祠',-76,-57,20,11],
    ['岳王庙 · 西庑辅文侯祠',-24,18,18,7,'hall',Math.PI/2],
    ['岳王庙 · 东庑烈文侯祠',25,17,18,7,'hall',-Math.PI/2],
    ['岳王庙 · 精忠柏亭',-63,13,6.3,5.6,'open'],
    ['岳王庙 · 碑廊',-61,-28,13,3.6,'gallery'],
  ],{temple:true,court:[-39,-3],transition:11,grade:(x,z)=>yueGround(x-39,z-3),
    walls:[
      [[-36,42],[-12,49]], [[12,49],[36,49],[36,-27],[-36,-27],[-36,-18.6]],
      [[-36,-9.4],[-36,42],[-118,30],[-118,-68],[-56,-68],[-56,-41],[-39,-41]],
      [[-118,-38],[-82,-38]],[[-70,-38],[-56,-38],[-56,-41]],
    ],
    courts:[
      [9,[0,52],[0,67]], [8,[0,39],[0,52]], [30,[0,5],[0,39]], [8,[0,1.4],[0,5]],
      [4,[0,7],[-13,6],[-17,-14],[-57,-14]], [5.2,[-57,-14],[-92,-14]],
      [4,[-92,-22],[-92,-5]], [4,[-43,-14],[-46,6],[-63,8]], [4,[-61,-14],[-61,-24]],
      [4.5,[-76,-11],[-76,-49]], [18,[-76,-48],[-76,-39]],
    ],
  }),
  beishan:compound(site('beishan'),.43,44,58,villaLevel,[
    ['秋水山庄 · 园门',0,18.5,5.4,2.8,'gate'],
    ['秋水山庄 · 主楼',-5.0,-21.0,16.5,9.4,'double'],
    ['秋水山庄 · 东侧轩',12.8,-18.0,5.6,5.0,'hall'],
    ['秋水山庄 · 东游廊',12.5,1.5,13.5,2.8,'gallery',-Math.PI/2],
  ],{court:[0,-7],transition:11,grade:beishanGround,pools:beishanPools,
    walls:[
      [[-19.0,18.5],[-19.0,-31.5],[19.0,-31.5],[19.0,18.5]],
    ],
    courts:[
      [3.4,[0,19.5],[0,10.5]],
      [2.8,[0,10.5],[6.8,8.5],[7.4,-1.0],[5.6,-9.0],[-4.8,-11.5],[-4.8,-15.5]],
      [2.4,[6.8,8.5],[11.0,6.5]],
      [2.4,[5.6,-9.0],[12.8,-12.5],[12.8,-15.0]],
      [2.2,[0,10.5],[-9.6,8.2],[-10.6,-.5],[-10.6,-9.5],[-4.8,-11.5]],
    ],
  }),
  quyuan:compound([-31.10,-21.95],0,40,34,2.1,[
    ['曲院风荷 · 曲院园门',-5.0,-13.5,5.4,2.8,'gate',Math.PI],
    ['曲院风荷 · 酒坊轩舍',5.5,3.5,11.2,6.0,'hall',Math.PI],
    ['曲院风荷 · 竹石曲廊',-11.5,1.5,10.6,2.8,'gallery',Math.PI/2],
  ],{transition:8,
    walls:[
      [[-18.0,-13.5],[-9.8,-13.5]],[[-.2,-13.5],[18.0,-13.5],[18.0,13.5],[9.6,13.5]],
      [[1.4,13.5],[-18.0,13.5],[-18.0,-13.5]],
    ],
    courts:[
      [3.2,[-5.0,-14.0],[-5.0,-7.5]],
      [2.6,[-5.0,-7.5],[-11.0,-5.5],[-11.0,9.5],[5.5,10.5]],
      [2.8,[-5.0,-7.5],[5.5,-5.5],[5.5,-.45]],
      [3.2,[5.5,10.5],[5.5,13.5]],
    ],
  }),
  wenlan:compound([-9.57,-21.15],.25,74,84,9.4,[
    ['文澜阁 · 垂花门',0,31.5,7.2,3.6,'gate'],
    ['文澜阁 · 御座房',0,10.0,13.0,6.0,'waterside'],
    ['文澜阁',0,-29.2,21.0,11.4,'double'],
    ['文澜阁 · 御碑亭',13.5,-8.0,4.6,4.6,'stele'],
    ['文澜阁 · 太乙分青室',26.5,-8.0,11.4,6.0,'hall',-Math.PI/2],
    ['文澜阁 · 西南游廊',-14.5,6.0,10.5,2.8,'gallery',Math.PI/2],
    ['文澜阁 · 西北游廊',-18.2,-11.5,11.0,2.8,'gallery',Math.PI/2],
    ['文澜阁 · 趣亭',-26.0,-5.0,4.6,4.6,'hex',Math.PI/2],
  ],{court:[0,0],transition:12,grade:wenlanGround,pools:wenlanPools,
    walls:[
      [[-33.0,31.5],[-6.4,31.5]],[[6.4,31.5],[33.0,31.5],[33.0,-38.8],[-33.0,-38.8],[-33.0,31.5]],
      [[19.5,-24.0],[19.5,-12.2]],[[19.5,-3.8],[19.5,18.0]],
    ],
    courts:[
      [5.4,[0,33.5],[0,25.0]],
      [4.4,[0,20.0],[0,13.5]],
      [3.8,[0,6.5],[0,-1.5]],
      [3.2,[-9.2,-1.5],[9.2,-1.5]],
      [3.2,[-9.2,-15.0],[9.2,-15.0]],
      [3.0,[-9.2,-1.5],[-9.2,-15.0]],
      [3.0,[9.2,-1.5],[9.2,-15.0]],
      [3.2,[9.2,-8.0],[23.5,-8.0]],
      [3.2,[23.0,-15.0],[23.0,1.0]],
      [2.8,[-9.2,6.0],[-14.5,6.0],[-14.5,-1.5],[-18.2,-4.0],[-18.2,-16.5],[-11.0,-16.5]],
      [2.6,[-18.2,-5.0],[-22.5,-5.0]],
      [7.4,[0,-15.0],[0,-16.5]],
      [14.0,[0,-21.0],[0,-22.6]],
    ],
  }),
  guozhuang:compound([-33.53,-1.07],0,48,82,guoLevel,[
    ['郭庄 · 园门',-20.0,28.0,5.4,2.8,'gate',-Math.PI/2],
    ['郭庄 · 静必居',-4.5,26.5,13.0,7.4,'hall'],
    ['郭庄 · 两宜轩',-4.0,-.5,10.6,5.4,'waterside'],
    ['郭庄 · 西游廊',-16.0,-18.0,16.0,2.8,'gallery',Math.PI/2],
    ['郭庄 · 北游廊',-3.5,-34.0,14.0,2.8,'gallery'],
    ['郭庄 · 景苏阁',13.5,16.5,10.6,6.4,'double',Math.PI/2],
    ['郭庄 · 乘风邀月轩',13.5,-4.0,9.0,5.2,'waterside',Math.PI/2],
    ['郭庄 · 赏心悦目亭',24.0,-22.5,4.8,4.8,'hex',Math.PI/2],
  ],{court:[0,-1],transition:8,shoreBlend:1.1,grade:guozhuangGround,pools:guozhuangPools,
    walls:[
      [[-20.0,38.0],[-20.0,32.8]],[[-20.0,23.2],[-20.0,-38.5],[18.5,-38.5]],
      [[-20.0,38.0],[18.5,38.0]],
      [[-20.0,16.5],[-9.0,16.5]],[[.2,16.5],[8.0,16.5]],
    ],
    courts:[
      [3.4,[-20.0,28.0],[-14.0,28.0],[-14.0,34.5],[4.5,34.5],[4.5,24.0]],
      [11.0,[-4.5,31.0],[-4.5,34.8]],
      [3.0,[-4.5,22.0],[-4.5,15.5]],
      [2.8,[-14.0,28.0],[-14.0,4.0],[-14.0,-7.0]],
      [2.6,[-14.0,-7.0],[-16.0,-7.0],[-16.0,-30.5],[8.5,-30.5]],
      [3.6,[8.5,34.5],[8.5,-30.5]],
      [3.4,[17.8,35.5],[17.8,-35.5]],
      [2.8,[8.5,-.5],[2.0,-.5]],
      [2.8,[8.5,-22.5],[17.8,-22.5]],
      [2.6,[8.5,16.5],[10.0,16.5]],
      [2.6,[8.5,-4.0],[10.0,-4.0]],
      [2.8,[-14.0,4.0],[8.5,4.0]],
    ],
  }),
};

export const jingciGuests = [-3.4,3.4].map(x=>modernCompounds.jingci.point(x,28));
export const jingciVisit = {
  eye:modernCompounds.jingci.point(0,39),
  look:modernCompounds.jingci.point(0,5),
  height:2.9,
  lookHeight:3.3,
};

export const jingciPool = {center:[0,64.5],width:14.2,depth:8.2};
export const jingciStele = modernCompounds.jingci.point(-42,35.5);
export const yueTombs = [['岳飞墓',-101,-5,6.2],['岳云墓',-101,-22,4.8]];
export const yueSpiritWay = {entrance:[-56,-14],end:[-92,-14],statues:[-65,-72,-79,-86],offset:4.15};
// Ease into a constant slope beyond the arch and level out at the lakeside path.
function qianwangSlope(z) {
  const t=clamp01((z-118)/50),u=Math.min(t,1-t);
  const run=(u<.1 ? 5*u*u : u-.05)/.9;
  return 4.7-3.96*(t<.5 ? run : 1-run);
}
export const qianwangArchway = {point:[0,113],width:20.6,height:7.4,bays:5};
export const qianwangArchways = [qianwangArchway.point];

export const quyuanWaterfront = {
  zhanbi:{point:[-29.02,-17.02],angle:Math.PI-.35,width:11.4,depth:6.6,height:1.13},
  yingxun:{point:[-30.72,-17.16],angle:Math.PI+.12,width:9.6,depth:5.6,height:1.13},
  boxiang:{point:[-28.56,-15.10],angle:Math.PI/2,width:4.8,depth:4.8,height:1.13},
  stele:[-29.65,-17.37],
  walk:[
    [-31.65,-17.92],[-31.71,-17.73],[-31.30,-17.52],[-30.72,-17.38],[-30.33,-17.42],[-30.05,-17.42],
    [-29.88,-17.39],[-29.74,-17.30],[-29.62,-17.15],[-29.48,-16.92],[-29.27,-16.73],
    [-29.04,-16.59],[-28.89,-16.34],[-28.78,-15.77],[-28.75,-15.30],[-28.75,-15.10],[-28.75,-14.95],
    [-28.68,-14.12],[-28.54,-13.46],[-28.32,-13.01],[-28.04,-12.71],
    [-27.64,-12.49],[-27.23,-12.38],[-26.81,-12.37],
  ],
};

// Tangents at both ends follow the road or the axis of the receiving gate.
export function gardenCurve(a,b,c,d,segments=12) {
  return new CubicBezierCurve(...[a,b,c,d].map(p=>new Vector2(...p)))
    .getPoints(segments).map(p=>p.toArray());
}

// The last few metres of each path overlap the Su deck and open its west curb.
export const jadeToSu=gardenCurve([-25.1277,-12.938],[-24.18,-13.245],[-23.26,-12.88],[-23.045,-12.43],22);
export const fishToSu=gardenCurve([-10.4209,30.2027],[-9.91,30.16],[-9.49,30.24],[-9.16,30.81],18);

// OSM-verified Gushan Road (孤山路 WAY 28538249 / 692105784 / 565661260 / 1423000710 / 1423000709 + 白堤 west end 4326974)
export const gushanSouthWalk = [
  ...gardenCurve([-18.3342,-22.6797],[-18.08,-22.40],[-18.337,-22.23],[-18.344,-21.90]),[-18.3584,-20.7786],[-18.3814,-19.7514],[-18.3419,-19.4551],
  [-18.0777,-19.2100],[-17.3867,-18.9308],[-16.5507,-18.5708],[-15.0998,-18.5692],
  [-12.7807,-18.5670],[-11.2872,-18.5203],[-9.9233,-18.8146],[-9.1800,-18.9750],
  [-7.7995,-19.2730],[-6.6460,-19.5543],[-5.8900,-19.8327],[-5.0079,-20.7684],
  [-4.5558,-21.2476],[-4.1723,-21.6543],[-3.5088,-22.4389],[-2.7570,-23.2819],
  [-2.0874,-24.0341],[-1.6707,-24.5019],
];

// OSM-verified Gushan North Shore Road (孤山后山路 WAY 1469986416 + 62124956), completing the full island loop
// from Xiling Bridge south head to Bai Causeway west head.
export const gushanNorthWalk = [
  ...gardenCurve([-18.3342,-22.6797],[-18.075,-22.40],[-17.94,-22.47],[-17.566,-22.471]),[-17.0280,-22.5110],
  [-15.1620,-22.7750],[-14.8170,-22.9020],[-12.7840,-24.0210],[-12.4620,-24.4800],
  [-12.2530,-24.9860],[-12.7160,-25.6800],[-13.075,-26.19],[-13.115,-26.42],[-12.9750,-26.64],
  [-11.649,-27.19],[-10.052,-27.64],[-9.188,-27.76],[-7.9600,-27.9820],
  // Skirt the north face of the reconstructed 放鹤亭 terrace and meet its lowest step.
  [-6.8420,-28.3160],[-6.3860,-28.3100],[-6.10,-28.3100],[-5.9250,-28.20],[-5.4140,-28.1280],
  [-3.3870,-26.1390],[-1.8790,-24.6990],[-1.6707,-24.5019],
];

// OSM-verified Xiling Bridge (西泠桥 WAY 28538250) & North Approach to Beishan Street (WAY 4326973)
export const xilingBridgePlan = {
  northApproach: [[-19.9200,-24.4040],[-19.4350,-23.8840],[-19.1130,-23.5290]],
  northEnd: [-19.1130,-23.5290],
  southEnd: [-18.3342,-22.6797],
  center: [-18.7236,-23.1044],
};

// Gushan internal scenic connectors (museum east approach & west-hill Xiling Society link)
export const gushanInnerPaths = [
  gardenCurve([-2.82,-23.21],[-3.61,-24.04],[-4.49,-23.18],[-4.92,-23.985],20),
  gardenCurve([-15.0998,-18.5692],[-14.98,-20.01],[-15.36,-21.22],[-15.162,-22.775],24),
  gardenCurve([-18.3584,-20.7786],[-17.49,-20.71],[-16.86,-21.33],[-15.605,-21.32],24),
  [[-7.96,-27.982],[-7.92,-26.15],[-7.40,-24.10],...gardenCurve([-7.05,-22.4],[-6.69,-20.65],[-6.39,-20.36],[-7.062,-20.13],28)],
];

// OSM-verified Xiaoyingzhou outer west & southwest perimeter walks (WAY 62124951 & WAY 62124947),
// completing modernRoads.parks[7] cleanly with zero duplicate ring or pavilion-crossing path.
const westFork=[-6.1544,10.9365];
export const xiaoyingWestWalk = [
  [-5.0191,9.0157],[-5.17,9.325],[-5.32,9.5651],
  [-5.4914,9.7630],[-5.6428,9.9911],[-5.8472,10.0935],[-5.9760,10.4014],[-6.0819,10.6332],
  westFork,[-6.2512,11.1673],[-6.3063,11.4924],[-6.35,11.8797],[-6.45,12.12],
  [-6.5130,12.3432],
];
export const xiaoyingSouthWestWalk = [
  [-5.4863,14.0592],[-5.0316,14.1768],[-4.7077,14.3081],[-4.4458,14.4257],
  [-4.2786,14.5378],[-4.0867,14.6578],
];

// The north inner path joins the north quay without the old hairpin.
// Retain the surveyed end nodes so map lines and adjoining walks share a seam.
const [, , , , , sw,inner,outer]=modernRoads.parks;
export const islandParkPaths=[
  ...modernRoads.parks.slice(0,5),
  roundShore([sw[0],[-6.49,12.54],[-6.44,12.89],[-6.04,13.42],[-5.74,13.73],sw.at(-1)]),
  roundShore([inner[0],[-4.82,9.04],[-4.50,8.85],[-4.09,8.44],[-3.77,8.28],
    [-3.39,8.15],[-3.08,8.19],[-2.83,8.31],[-2.55,8.55],inner.at(-1)]),
  roundShore([outer[0],[-4.78,8.53],[-4.47,8.16],[-4.08,7.83],[-3.69,7.71],[-3.39,7.72],
    [-2.92,7.84],[-2.51,7.91],outer[15],[-1.96,7.955],[-1.71,8.11],[-1.42,8.39],
    [-.98,8.87],[-.61,8.98],[-.28,9.24],[-.14,9.55],[-.14,10.30],[-.12,10.83],
    [-.27,11.28],[-.37,11.97],[-.3784,12.6273],[-.30,13.47],[-.36,14.03],
    [-.57,14.42],[-.97,14.70],[-1.65,14.84],[-2.52,14.88],[-3.08,14.77],[-3.62,14.65],outer.at(-1)]),
];
export const islandDyke=[
  [westFork,[-5.78,10.96],[-5.48,11.04],[-4.12,11.57],[-3.58,11.77],
    [-3.15,11.85],[-2.51,12.13],[-2.08,12.31],[-1.67,12.42],[-1.22,12.535]],
  [[-.81,12.675],[-.61,12.65],[-.3784,12.6273]],
];

export const guozhuangBridge = [
  [-11.8,-15.5],[-7.5,-15.5],[-7.5,-21.5],[-3.5,-21.5],[-3.5,-28.3],
];
export const guozhuangJetty = [[17.2,-22.5],[22.0,-22.5]];

const fishCenter=site('fish');
const fishPoint=(x,z)=>offsetPoint(fishCenter,0,x,z);
const fishShore=modernWater[6][0];
// Intersect the adjoining offsets so walls, coping and paving share each corner.
export function fishRing(offset) {
  return fishShore.map(([x,z],i)=>{
    const normal=([ax,az],[bx,bz])=>{
      const dx=bx-ax,dz=bz-az,length=Math.hypot(dx,dz);
      return [-dz/length,dx/length];
    };
    const a=normal(fishShore.at(i-1),[x,z]), b=normal([x,z],fishShore[(i+1)%fishShore.length]);
    const distance=meters(offset)/(1+a[0]*b[0]+a[1]*b[1]);
    return [x+(a[0]+b[0])*distance,z+(a[1]+b[1])*distance];
  });
}

const fishLanding=(i,t)=>{
  const ring=fishRing(2.7), a=ring[i],b=ring[(i+1)%ring.length];
  return a.map((value,j)=>value+(b[j]-value)*t);
};

// Keep both woodland links narrow. Cross the two channels on the road system's
// raised stone spans, leaving the surveyed banks intact.
export const huagangLinks = [
  [...gardenCurve(modernRoads.parks[3][0],[-14.55,37.18],[-14.69,37.56],[-14.59,38.36]),
   ...gardenCurve([-14.57,38.55],[-14.25,39.56],[-14.86,40.35],[-14.73,41.25]),
   ...gardenCurve([-14.7,41.44],[-14.56,42.22],[-14.41,42.94],[-14.25,43.54])],
  gardenCurve(modernRoads.parks[3].at(-1),[-13.31,32.44],[-12.29,31.39],modernRoads.parks[2][6],22),
];
export const towerApproach = [[towerSite[0],towerSite[1]+meters(185.76)],[towerSite[0],36.31]];

export const fishPlan = {
  point:fishPoint, ground:.75, cap:.825, bed:-1.35, wallFoot:-1.63,
  capEdges:[-.23,.64], pathEdges:[.64,3.45],
  gate:{point:fishPoint(22.9,3.8),angle:-Math.PI/2,width:5.25,depth:2.4,wallInner:3.86,wallWidth:5.0,wallHeight:1.83},
  bridge:[fishLanding(6,.76),fishPoint(9.5,-6.2),fishPoint(7.85,-2.4),fishPoint(10.1,2.35),fishPoint(7.55,6.0),fishLanding(3,.56)],
  approach:[fishPoint(16.2,3.8),fishPoint(22.9,3.8),...gardenCurve(fishPoint(26.2,3.8),fishPoint(36,3.8),fishPoint(39,14),fishToSu[7])],
  stele:fishPoint(2.45,17.2), rockery:fishPoint(-8.0,14.4),
};

function waterWalks(ring,offset,width,where=()=>true) {
  const at=i=>ring[(i+ring.length)%ring.length];
  const selected=ring.map(([x,z],i)=>where(x,z,at(i+1)[0]));
  const points=ring.map(([x,z],i)=>{
    const [ax,az]=at(i-1), [bx,bz]=at(i+1);
    const dx=bx-ax,dz=bz-az, scale=offset/(Math.hypot(dx,dz)||1);
    const nx=-dz*scale,nz=dx*scale;
    const side=modernBankDistance(x+nx,z+nz)>modernBankDistance(x-nx,z-nz) ? 1 : -1;
    return [x+nx*side,z+nz*side];
  });
  const route=(points,closed=false)=>({points,width:meters(width),kind:'flagstone',connect:false,closed,levelAcross:true});
  const firstGap=selected.indexOf(false);
  if (firstGap<0) return [route(points,true)];
  const walks=[];
  let run=[];
  for (let i=1;i<=ring.length;i++) {
    const k=(firstGap+i)%ring.length;
    if (selected[k]) run.push(points[k]);
    else if (run.length) {
      walks.push(route([...run,points[k]]));
      run=[];
    }
  }
  return walks;
}

const shoreRuns = waterWalks(modernCoast,.105,4.9,(x,z,nx)=>x>20.3&&nx>20.3&&z>-43&&z<34).map(walk=>{
  const [x,z]=walk.points[0];
  if (Math.hypot(x-22.71,z-.94)>=.05) return walk;
  // Offset lines at the concave inlet cross. Round the inner bank before
  // connecting it to the promenade, with room for the full pavement width.
  return {...walk,points:[[19.95,4.06],[21.32,2.50],[x,z],
    [23.10,.37],[23.235,.072],[23.30,-.028],[23.39,-.060],[23.56,-.065],
    ...walk.points.slice(5)]};
});

// Cut back both sides of a bend before roadSections builds the tangent fillets.
function roundShore(points) {
  const out=[points[0]];
  for (let i=1;i<points.length-1;i++) {
    const [x,z]=points[i];
    for (const [a,b] of [points[i-1],points[i+1]]) {
      const f=Math.min(.32,.24/Math.hypot(a-x,b-z));
      out.push([x+(a-x)*f,z+(b-z)*f]);
    }
  }
  return [...out,points.at(-1)];
}

// The coast filter splits at x=20.3. Join across the wooded peninsulas,
// retaining the long pond circuit but bypassing the tiny offset-line loops.
const [south,pond,cove,north]=shoreRuns.map(run=>run.points);
const promenade=[
  ...roundShore([[20.98,26.85],...south.slice(0,5),[21.62,22.61],[21.77,21.82],
    [21.75,21.32],[22.35,20.75],...south.slice(17,19),[23.85,19.86],
    [23.97,19.29],[24.69,18.76],[25.24,18.12],[25.33,17.57],[25.17,17.12],
    [24.89,16.62],[25.14,15.92],[24.96,15.43],[24.4,15.23],[23.83,14.96],
    [23.33,15.17],[22.51,16.52],[21.94,16.91],[21.16,17.04],
    [20.47,16.76],[20.12,15.78],[20.08,14.38],[20.26,13.19],
    ...pond.slice(0,20),[21.28,11.76],[21.04,11.38],[20.61,11.29],
    [20.34,10.85],[20.24,9.45],...cove.slice(0,6),[20.19,6.94],
    [19.91,6.21],[19.78,4.86],north[0]]),
  ...north.slice(1,17),
  ...roundShore([...north.slice(17,24),[31.42,-9.94],[31.19,-9.53],
    ...north.slice(27,55),[29.13,-13.66],[29.02,-13.94],...north.slice(58,62),
    [31.53,-17.09],...north.slice(65,74),[31.99,-17.58],north[76],
    [34.04,-19.04],[34.39,-19.1],[34.63,-19.22],north[82]]),
  ...north.slice(83,106),
  ...roundShore([[24.41,-39.34],[24.14,-39.41],[23.99,-39.92],
    [24.31,-40.32],...north.slice(112,115),[23.61,-43.38],[23.63,-44.27],
    [23.56,-46.19],[23.49,-46.84]]),
];
const eastPaving={...shoreRuns[0],grade:()=>meters(.74),squareEnds:true,shoreShelf:true};
const eastShoreWalks=[
  {...eastPaving,points:promenade},
  ...[[[32.61,-14.65],[32.69,-15.21],[32.79,-15.82]],
      [[34.20,-16.89],[34.44,-17.55],[34.52,-18.38],[34.39,-19.1]]]
    .map(points=>({...eastPaving,points})),
];

export const modernWaterWalks=[
  ...eastShoreWalks,
  {points:xiaoyingWestWalk,width:meters(2.65),squareEnds:true,kind:'flagstone',connect:false,closed:false,levelAcross:true},
  {points:xiaoyingSouthWestWalk,width:meters(2.65),squareEnds:true,kind:'flagstone',connect:false,closed:false,levelAcross:true},
  {points:quyuanWaterfront.walk,width:meters(2.75),kind:'flagstone',connect:false,closed:false,levelAcross:true,benchHeight:[.80,1.65]},
  {points:gushanSouthWalk,width:meters(5.2),kind:'flagstone',connect:false,closed:false,levelAcross:true,bridgeFan:true,squareEnds:true,benchHeight:[1.05,4.8]},
  {points:gushanNorthWalk,width:meters(4.2),kind:'flagstone',connect:false,closed:false,levelAcross:true,bridgeFan:true,squareEnds:true,benchHeight:[1.05,4.6]},
];

export const islandBuildings = {
  gate:[-2.004,8.2982,15.4,13.9,-.37],
  northHall:[-2.13,9.06,8.7,5.2,-Math.PI/2],
  centralHall:[-2.90,12.64,20,11,1.08],
  eastHall:[-.40,9.63,13,7,1.05],
  guestHouse:[-.99,9.36,12,6,-.52],
};

const pad=(id,center,width,depth,height,transition,angle=0)=>({id,center,width,depth,height,transition,angle});

export const modernGradingPads = [
  ...Object.entries(modernCompounds).map(([id,{pad}])=>({...pad,id})),
  pad('guozhuang-west',modernCompounds.guozhuang.point(-32,28),24,14,guoLevel,10),
  {...pad('wenlan-approach',modernCompounds.wenlan.point(0,60),18,52,5.575,12,modernCompounds.wenlan.angle),
    grade:(_x,z)=>7.6-4.05*clamp01((z+26)/52)},
  {...pad('fish',fishPlan.point(10,15),76,68,fishPlan.ground,8),shoreBlend:.55},
  {...pad('qianwang-plaza',modernCompounds.qianwang.point(0,107),59,81,4.7,9,modernCompounds.qianwang.angle),
    grade:(_x,z)=>qianwangSlope(107+z)},
  {...pad('qianwang-lakeside',modernCompounds.qianwang.point(0,157),13,38,qianwangSlope(157),9,modernCompounds.qianwang.angle),
    shoreBlend:.70,grade:(_x,z)=>qianwangSlope(157+z)},
  pad('moon',[-1.31,-23.96],54,45,.46,7),
  pad('broken',offsetPoint(site('broken'),0,-.4,-4.2),22,22,1.25,6),
  pad('leifeng',towerSite,72,72,33.1,12),
  pad('baochu',baochuSite,12,12,66.7,8),
  pad('lake-pavilion',lakePavilion,14,12,2.2,8),
  pad('su-stele',site('su-stele'),8,8,.55,5),
  pad('willow-stele',site('willow'),8,8,.65,5),
  pad('peaks-stele',site('peaks'),9,9,16.6,7),
  pad('xiaoying-north',[-2.004,8.2982],20,18,1.06,6,-.37),
  pad('xiaoying-east',[-.73,9.46],49,33,1.15,6,.85),
  pad('xiaoying-center',[-2.89,12.68],25,14,1.03,5,1.08),
  pad('xiaoying-south',[-4.05,14.68],48,18,.74,5,-.35),
  {...pad('quyuan-landing',[-30.05,-17.55],12,13,.945,8),shoreBlend:.8},
  {...pad('quyuan-west-landing',[-31.65,-17.92],11,10,.81,6),shoreBlend:.8},
  {...pad('quyuan-yingxun',quyuanWaterfront.yingxun.point,20,16,quyuanWaterfront.yingxun.height,7),shoreBlend:1.0},
  {...pad('quyuan-stele',quyuanWaterfront.stele,12,12,1.13,5),shoreBlend:.8},
  {...pad('quyuan-zhanbi',quyuanWaterfront.zhanbi.point,22,18,quyuanWaterfront.zhanbi.height,7),shoreBlend:1.0},
  {...pad('quyuan-boxiang',quyuanWaterfront.boxiang.point,16,20,quyuanWaterfront.boxiang.height,7),shoreBlend:1.0},
  pad('jade-west',[-26.0617,-12.6351],10,10,1.05,5),
  pad('jade-east',[-25.1277,-12.938],10,10,.78,5),
  ...gushanGradingPads,
];
