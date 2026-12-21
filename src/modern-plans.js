import { gushanGradingPads } from './gushan-pads.js';
import { baochuSite, lakePavilion, modernSites, towerSite } from './modern-sites.js';
import { modernBankDistance, modernCoast } from './lake-layout.js';
import { modernWater, xiaoyingShore } from './modern-survey.js';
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
  return 11.3+west*(.35+.30*clamp01((-z-32)/13));
};

export const wenlanSteps = [
  [25,20,7.4,7.6,9.4],[-16.5,-21.0,11.0,9.4,11.4],
];

const wenlanPools = [[0,-8.0,11.6,9.6,.56]];
const wenlanGround=(x,z)=>wenlanSteps.reduce((height,[from,to,,low,high])=>
  height+(high-low)*clamp01((from-z)/(from-to)),7.6)-poolRecess(x,z,wenlanPools);

const guozhuangPools = [[-4.0,9.5,13.5,8.2,.56],[-3.5,-18.5,15.6,18.6,.56]];
const guozhuangGround=(x,z)=>1.65-poolRecess(x,z-1,guozhuangPools);

const beishanPools = [[-2.0,.5,8.0,6.8,.56]];
const beishanGround=(x,z)=>5.0-poolRecess(x,z-7,beishanPools);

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
  yue:compound(site('yue'),0,163,141,11.3,[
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
  beishan:compound(site('beishan'),.43,44,58,5.0,[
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
  quyuan:compound([-31.10,-21.95],0,40,34,4.2,[
    ['曲院风荷 · 曲院园门',-5.0,-13.5,5.4,2.8,'gate',Math.PI],
    ['曲院风荷 · 酒坊轩舍',5.5,3.5,11.2,6.0,'hall'],
    ['曲院风荷 · 竹石曲廊',-11.5,1.5,10.6,2.8,'gallery',Math.PI/2],
  ],{transition:8,
    walls:[
      [[-18.0,-13.5],[-9.8,-13.5]],[[-.2,-13.5],[18.0,-13.5],[18.0,13.5],[9.6,13.5]],
      [[1.4,13.5],[-18.0,13.5],[-18.0,-13.5]],
    ],
    courts:[
      [3.2,[-5.0,-14.0],[-5.0,-7.5]],
      [2.6,[-5.0,-7.5],[-11.0,-5.5],[-11.0,9.5],[5.5,10.5]],
      [2.8,[-5.0,-7.5],[5.5,-5.5],[5.5,.5]],
      [3.2,[5.5,7.0],[5.5,13.5]],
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
  guozhuang:compound([-33.65,-1.07],0,48,82,1.65,[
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
  zhanbi:{point:[-29.02,-17.02],angle:Math.PI-.35,width:11.4,depth:6.6,height:1.60},
  yingxun:{point:[-30.72,-17.16],angle:Math.PI+.12,width:9.6,depth:5.6,height:1.60},
  boxiang:{point:[-28.56,-15.10],angle:Math.PI/2,width:4.8,depth:4.8,height:1.50},
  stele:[-29.65,-17.37],
  walk:[
    [-31.65,-17.92],[-31.71,-17.73],[-31.30,-17.52],[-30.72,-17.38],[-30.05,-17.42],
    [-29.65,-17.20],[-29.10,-17.00],[-28.82,-16.25],[-28.66,-15.10],[-28.56,-13.70],
    [-28.20,-12.82],[-27.50,-12.50],[-26.81,-12.37],
  ],
};

// OSM-verified Gushan Road (孤山路 WAY 28538249 / 692105784 / 565661260 / 1423000710 / 1423000709 + 白堤 west end 4326974)
export const gushanSouthWalk = [
  [-18.3342,-22.6797],[-18.3584,-20.7786],[-18.3814,-19.7514],[-18.3419,-19.4551],
  [-18.0777,-19.2100],[-17.3867,-18.9308],[-16.5507,-18.5708],[-15.0998,-18.5692],
  [-12.7807,-18.5670],[-11.2872,-18.5203],[-9.9233,-18.8146],[-9.1800,-18.9750],
  [-7.7995,-19.2730],[-6.6460,-19.5543],[-5.8900,-19.8327],[-5.0079,-20.7684],
  [-4.5558,-21.2476],[-4.1723,-21.6543],[-3.5088,-22.4389],[-2.7570,-23.2819],
  [-2.0874,-24.0341],[-1.6707,-24.5019],
];

// OSM-verified Gushan North Shore Road (孤山后山路 WAY 1469986416 + 62124956), completing the full island loop
// from Xiling Bridge south head to Bai Causeway west head.
export const gushanNorthWalk = [
  [-18.3342,-22.6797],[-17.8110,-22.4910],[-17.5660,-22.4710],[-17.0280,-22.5110],
  [-15.1620,-22.7750],[-14.8170,-22.9020],[-12.7840,-24.0210],[-12.4620,-24.4800],
  [-12.2530,-24.9860],[-12.7160,-25.6800],[-13.2650,-26.4720],[-12.9750,-26.7320],
  [-11.6490,-27.3310],[-10.0520,-27.7610],[-9.1880,-27.9250],[-7.9600,-27.9820],
  // Skirt the north face of the reconstructed 放鹤亭 terrace and meet its lowest step.
  [-6.8420,-28.3160],[-6.3860,-28.3210],[-6.10,-28.3210],[-5.9250,-28.20],[-5.4140,-28.1280],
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
  [[-2.8200,-23.2100],[-3.4700,-23.8300],[-4.5900,-23.3300],[-5.2600,-24.0700]],
  [[-15.0998,-18.5692],[-15.0500,-19.8000],[-15.2200,-20.7000],[-15.1620,-22.7750]],
  [[-18.3584,-20.7786],[-17.6000,-20.7500],[-16.6500,-20.9500],[-15.8000,-21.2500]],
  [[-7.9600,-27.9820],[-7.9200,-26.1500],[-7.4000,-24.1000],[-7.0500,-22.4000]],
];

// OSM-verified Xiaoyingzhou outer west & southwest perimeter walks (WAY 62124951 & WAY 62124947),
// completing modernRoads.parks[8] cleanly with zero duplicate ring or pavilion-crossing path.
export const xiaoyingWestWalk = [
  [-5.0191,9.0157],[-5.0637,9.1357],[-5.1621,9.2119],[-5.2074,9.3905],[-5.3098,9.5651],
  [-5.4914,9.7630],[-5.6428,9.9911],[-5.8472,10.0935],[-5.9760,10.4014],[-6.0819,10.6332],
  [-6.1544,10.9365],[-6.2512,11.1673],[-6.3063,11.4924],[-6.3133,11.8797],[-6.3684,12.0735],
  [-6.5130,12.3432],
];
export const xiaoyingSouthWestWalk = [
  [-5.4863,14.0592],[-5.0316,14.1768],[-4.7077,14.3081],[-4.4458,14.4257],
  [-4.2786,14.5378],[-4.0867,14.6578],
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

export const fishPlan = {
  point:fishPoint, ground:.75, cap:.825, bed:-1.35, wallFoot:-1.63,
  capEdges:[-.23,.64], pathEdges:[.64,3.45],
  gate:{point:fishPoint(22.9,3.8),angle:-Math.PI/2,width:5.25,depth:2.4,wallInner:3.86,wallWidth:5.0,wallHeight:1.83},
  bridge:[fishLanding(6,.76),fishPoint(9.5,-6.2),fishPoint(7.85,-2.4),fishPoint(10.1,2.35),fishPoint(7.55,6.0),fishLanding(3,.56)],
  approach:[fishPoint(16.9,3.8),fishPoint(22.9,3.8),fishPoint(26.2,3.8),fishPoint(27.5,9),[-10.4209,30.2027]],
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

const eastShoreWalks = waterWalks(modernCoast,.105,4.9,(x,z,nx)=>x>20.3&&nx>20.3&&z>-43&&z<34).map(walk=>{
  const [x,z]=walk.points[0];
  if (Math.hypot(x-22.71,z-.94)>=.05) return walk;
  // Offset lines at the concave inlet cross. Round the inner bank before
  // connecting it to the promenade, with room for the full pavement width.
  return {...walk,points:[[19.95,4.06],[21.32,2.50],[x,z],
    [23.10,.37],[23.235,.072],[23.30,-.028],[23.39,-.060],[23.56,-.065],
    ...walk.points.slice(5)]};
});

export const modernWaterWalks=[
  ...eastShoreWalks,
  {points:xiaoyingWestWalk,width:meters(2.1),kind:'flagstone',connect:false,closed:false,levelAcross:true},
  {points:xiaoyingSouthWestWalk,width:meters(2.1),kind:'flagstone',connect:false,closed:false,levelAcross:true},
  {points:quyuanWaterfront.walk,width:meters(2.75),kind:'flagstone',connect:false,closed:false,levelAcross:true,benchHeight:[.80,1.65]},
  {points:gushanSouthWalk,width:meters(5.2),kind:'flagstone',connect:false,closed:false,levelAcross:true,benchHeight:[1.05,4.8]},
  {points:gushanNorthWalk,width:meters(4.2),kind:'flagstone',connect:false,closed:false,levelAcross:true,benchHeight:[1.05,4.6]},
];

export const islandBuildings = {
  gate:[-2.004,8.2982,15.4,13.9,-.37],
  northHall:[-2.13,9.06,8.7,5.2,-.38],
  centralHall:[-2.90,12.64,20,11,1.08],
  eastHall:[-.40,9.63,13,7,1.05],
  guestHouse:[-.99,9.36,12,6,-.52],
};

const pad=(id,center,width,depth,height,transition,angle=0)=>({id,center,width,depth,height,transition,angle});

export const modernGradingPads = [
  ...Object.entries(modernCompounds).map(([id,{pad}])=>({...pad,id})),
  {...pad('guozhuang-west',modernCompounds.guozhuang.point(-29.5,28.0),13,12,3.55,6,0),
    grade:(x,_z)=>5.45-3.80*clamp01((x+6.5)/13)},
  {...pad('wenlan-approach',modernCompounds.wenlan.point(0,38.5),14,10,6.25,6,modernCompounds.wenlan.angle),
    grade:(_x,z)=>7.6-2.7*clamp01((z+5)/10)},
  {...pad('beishan-approach',modernCompounds.beishan.point(0,26.5),14,11,3.25,6,modernCompounds.beishan.angle),
    grade:(_x,z)=>5.0-3.5*clamp01((z+5.5)/11)},
  {...pad('fish',fishPlan.point(10,15),76,68,fishPlan.ground,8),shoreBlend:.55},
  {...pad('qianwang-plaza',modernCompounds.qianwang.point(0,107),59,81,4.7,9,modernCompounds.qianwang.angle),
    grade:(_x,z)=>qianwangSlope(107+z)},
  {...pad('qianwang-lakeside',modernCompounds.qianwang.point(0,157),13,38,qianwangSlope(157),9,modernCompounds.qianwang.angle),
    shoreBlend:.70,grade:(_x,z)=>qianwangSlope(157+z)},
  pad('moon',[-1.31,-23.96],54,45,.46,7),
  pad('broken',offsetPoint(site('broken'),0,-.4,-4.2),22,22,1.25,6),
  pad('leifeng',towerSite,64,64,33.1,12),
  pad('leifeng-pavilion',[towerSite[0]+.9,towerSite[1]+.41],11,11,32.4,8),
  pad('baochu',baochuSite,12,12,66.7,8),
  pad('lake-pavilion',lakePavilion,14,12,2.2,8),
  pad('su-stele',site('su-stele'),8,8,.55,5),
  pad('willow-stele',site('willow'),8,8,.65,5),
  pad('peaks-stele',site('peaks'),9,9,16.6,7),
  pad('xiaoying-north',[-2.004,8.2982],20,18,1.06,6,-.37),
  pad('xiaoying-east',[-.73,9.46],49,33,1.15,6,.85),
  pad('xiaoying-center',[-2.89,12.68],25,14,1.03,5,1.08),
  pad('xiaoying-south',[-4.05,14.68],48,18,.74,5,-.35),
  {...pad('quyuan-terrace',[-30.05,-17.55],20,12,.90,6),shoreBlend:.8},
  {...pad('quyuan-west-landing',[-31.65,-17.92],11,10,.81,6),shoreBlend:.8},
  {...pad('quyuan-yingxun',quyuanWaterfront.yingxun.point,20,16,quyuanWaterfront.yingxun.height,7),shoreBlend:1.0},
  {...pad('quyuan-stele',quyuanWaterfront.stele,12,12,1.50,5),shoreBlend:.8},
  {...pad('quyuan-zhanbi',quyuanWaterfront.zhanbi.point,22,18,quyuanWaterfront.zhanbi.height,7),shoreBlend:1.0},
  {...pad('quyuan-boxiang',quyuanWaterfront.boxiang.point,16,20,quyuanWaterfront.boxiang.height,7),shoreBlend:1.0},
  pad('jade-west',[-26.0617,-12.6351],10,10,.38,5),
  pad('jade-east',[-25.1277,-12.938],10,10,.45,5),
  ...gushanGradingPads,
];
