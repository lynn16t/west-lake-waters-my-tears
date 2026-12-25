import { prepareRoadRoutes, roadAlignment } from './roads.js';
import { palaceStairs } from './gushan-pads.js';
import { modernSites, towerSite, shoreLandings } from './modern-sites.js';
import { islandParkPaths, islandDyke, huagangLinks, towerApproach, fishPlan, fishToSu, jadeToSu, gardenCurve, gushanInnerPaths, modernWaterWalks, xilingBridgePlan } from './modern-plans.js';
import { modernParkSurfaces, modernPaths, modernRoads } from './modern-survey.js';
import { westlakeTrails } from './westlake-trails.js';
import { meters, widths } from './world.js';

const eastWalks = [
  // Zhongshan Park south entry from 孤山路 through 光华复旦牌坊 to guardian lions & stairs
  [6.2, [[-11.02, -18.58], [-11.02, -18.88], [palaceStairs.x, palaceStairs.profile[0][0] - meters(.08)]]],
  // 浙博临湖西馆 front entrance from 孤山路
  [4.2, [[-7.658, -19.302], [-7.774, -19.79]]],
  // 浙博中院主馆（陶瓷馆）central courtyard approach between West & East wings
  [3.6, gardenCurve([-7.08,-19.44],[-6.99,-20.09],[-7.036,-20.52],[-7.170,-21.076])],
  // 浙博漆器馆 entrance from 孤山路
  [3.6, [[-5.690, -20.045], [-5.955, -20.525]]],
  // 浙江西湖美术馆 broad entrance plaza from 孤山路
  [4.8, gardenCurve([-4.172,-21.654],[-4.04,-22.01],[-4.337,-22.215],[-4.585,-22.476])],
  // 白居易纪念馆 entrance extending northeast inner path
  [3.0, gardenCurve([-4.92,-23.985],[-5.006,-24.146],[-4.954,-24.413],[-5.141,-24.626])],
  // 林社 entrance from 孤山后山路
  [3.0, gardenCurve([-6.842,-28.316],[-6.85,-28.07],[-6.95,-27.89],[-6.95,-27.606])],
  // Garden path linking 林社 courtyard to south flank of 放鹤亭
  [2.4, gardenCurve([-6.95,-27.76],[-6.56,-27.80],[-6.59,-28.32],[-6.39,-28.32])],
  // 敬一书院 branch from north-central inner hillside trail
  [2.6, gardenCurve([-7.8,-25.68],[-8.045,-25.59],[-8.212,-25.57],[-8.2343,-25.793])],
  // 四照亭 hilltop ridge branch from central trail
  [2.2, gardenCurve([-7.40,-24.10],[-8.18,-24.29],[-9.25,-23.91],[-9.25,-24.346],22)],
];
const westWalks = [
  // 秋瑾墓 forecourt approach from Gushan Road
  { points: [[-18.354, -21.15], [-18.14, -21.15]], width: 3.4 },
  // 鉴亭 spur from west-hill scenic path
  { points: gardenCurve([-17.59,-20.88],[-17.63,-20.56],[-17.55,-20.407],[-17.421,-20.499]), width: 2.0 },
  // 俞曲园纪念馆 entrance walk from Gushan Road
  { points: gardenCurve([-17.15,-18.83],[-17.065,-19.08],[-17.075,-19.215],[-17.12,-19.462]), width: 3.2 },
  // 西泠印社 Moon Gate entry axis from Gushan Road up to Baitang
  { points: [[-15.48, -18.57], [-15.48,-19.10],[-15.42,-19.22],[-15.42,-19.276]], width: 2.4 },
  // 竹阁 courtyard branch west from Xiling entry axis
  { points: [[-15.48, -19.10], [-15.94,-19.08],[-16.039,-19.10],[-16.04,-19.151]], width: 2.2 },
  // 仰贤亭 & 四照阁 hillside spurs off Xiling central stair path
  { points: gardenCurve([-15.09,-19.69],[-15.31,-19.69],[-15.52,-19.625],[-15.52,-19.885]), width: 2.2 },
  { points: gardenCurve([-15.119,-20.123],[-14.94,-20.14],[-14.81,-20.197],[-14.851,-20.407]), width: 2.2 },
  // 观乐楼·题襟馆 & 华严经塔 summit spurs off west-hill path
  { points: [...gardenCurve([-16.55,-21.21],[-16.5,-21.03],[-16.45,-20.56],[-16.26,-20.53]),
    ...gardenCurve([-16.26,-20.53],[-16.12,-20.508],[-16.01,-20.506],[-16.032,-20.686]).slice(1)], width: 2.2 },
  { points: [...gardenCurve([-14.32,-19.43],[-13.90,-19.43],[-14.10,-19.78],[-13.83,-19.80]),...gardenCurve([-13.83,-19.8],[-13.62,-19.816],[-13.45,-19.76],[-13.45,-19.954]).slice(1)], width: 2.6 },
  // 楼外楼 Main Hall, West Courtyard, and East Hall entries off Gushan Road
  { points: [[-13.55, -18.568], [-13.55, -19.019]], width: 4.8 },
  { points: [[-14.32, -18.568], [-14.32, -19.517]], width: 3.2 },
  { points: [[-12.18, -18.548], [-12.18, -19.029]], width: 4.2 },
];

export const causewayRoutes = [
  ['yang', widths.yang], ['bai', widths.baiModern], ['su', widths.su],
].map(([id, width]) => ({ id, points: modernPaths[id], width }));

function shoreApproach(id, distance, side = 0) {
  const [x,z] = shoreLandings[id], [px,pz] = modernSites.find(site => site.id === id).position;
  const length = Math.hypot(x-px,z-pz);
  const dx=(x-px)/length, dz=(z-pz)/length;
  return [x+meters(dx*distance+dz*side),z+meters(dz*distance-dx*side)];
}

const walk = (points, width, options) => ({ points, width: meters(width), kind: 'flagstone',
  squareEnds: true, levelAcross: true, connect: false, ...options });
const street = points => walk(points,12.4,{kind:'gravel',layer:'arterials',connect:true,
  squareEnds:false,taperStart:points===modernRoads.beishan[0]?meters(7.92):undefined,
  taperEnd:points===modernRoads.beishan.at(-1)?meters(4.9):points===modernRoads.nanshan[0]?meters(7.92):undefined});
const junction = shoreApproach('xiying',5.4);
export const surveyRoads = [
  ...modernWaterWalks.map(entry => ({...entry, layer:'waterWalks'})),
  ...[...modernRoads.beishan,...modernRoads.nanshan].map(street),
  ...islandParkPaths.map((points,i) => walk(i===4 ?
    [shoreApproach('xiying',5.36),...points.slice(1)] : points, 2.65,
    {kind:modernParkSurfaces[i], connect:true, squareEnds:i>=4})),
  ...islandDyke.map(points=>walk(points,2.8,{connect:false})),
  ...huagangLinks.map(points=>walk(points,2.45,{connect:true})),
  walk(towerApproach,7.6,{connect:true}),
  walk(jadeToSu,3.2),
  // Weld to the west garden walk before building its curbs.
  walk(fishToSu,2.65,{connect:true,squareEnds:false}),
  walk(fishPlan.approach,2.5),
  walk([shoreLandings.xiying,junction],3.36,{levelAcross:false}),
  walk([shoreLandings.jixian,shoreApproach('jixian',2.05)],2.55,{levelAcross:false}),
  walk(xilingBridgePlan.northApproach,8.2,{connect:true}),
  ...gushanInnerPaths.map(points => walk(points,3.2,{connect:true,squareEnds:points===gushanInnerPaths[2]})),
  ...westWalks.map(({points,width}) => walk(points,width)),
  ...eastWalks.map(([width,points]) => walk(points,width)),
  walk(modernPaths.bai.slice(-2),9.2,{connect:true,squareEnds:false}),
];

export const stairLine = [...palaceStairs.profile.map(([z]) => [palaceStairs.x,z]),[palaceStairs.x,-21.675]];
// Map-only survey lines have no paving width or material.
export const surveyedTrails = westlakeTrails.map((points, surveyId) => ({
  points, surveyId, layer:'trails',
}));

// Project the exact rounded cross-sections used to build the meshes. Bridges use
// their straight deck axis between the curved sections of each causeway.
export function projectRoadNetwork(routes,root) {
  // The dashed layer keeps the original OSM lines, including off-road sections.
  const network={trails:westlakeTrails,waterWalks:[],parks:[stairLine,[towerSite,towerApproach[0]]],arterials:[],causeways:[]};
  for (const {rows,layer='parks',closed} of routes) {
    if (layer==='trails') continue;
    const points=rows.map(({x,z})=>[x,z]);
    network[layer].push(layer==='waterWalks' ? {points,closed} : points);
  }
  const axes=new Map(causewayRoutes.map(({id})=>[id,[]]));
  root?.traverse(({userData:{causeway,walkLine}})=>{
    if (!walkLine) return;
    if (causeway) axes.get(causeway).push(...walkLine);
    else network.waterWalks.push({points:walkLine});
  });
  for (const {id,points,width} of causewayRoutes) {
    const line=axes.get(id);
    if (!root) line.push(...roadAlignment(points,width).sections(0,1).map(({x,z})=>[x,z]));
    if (line.length) network.causeways.push(line);
    if (id==='su') network.su=line;
  }
  return network;
}

let reference;
export function referenceRoadNetwork() {
  return reference??=projectRoadNetwork(prepareRoadRoutes(surveyRoads));
}
