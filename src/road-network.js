import { prepareRoadRoutes, roadAlignment } from './roads.js';
import { palaceStairs } from './gushan-pads.js';
import { modernSites, shoreLandings } from './modern-sites.js';
import { gushanInnerPaths, modernWaterWalks, xilingBridgePlan } from './modern-plans.js';
import { beishanLink, modernParkSurfaces, modernPaths, modernRoads } from './modern-survey.js';
import { westlakeTrails } from './westlake-trails.js';
import { meters, widths } from './world.js';

const eastWalks = [
  // Zhongshan Park south entry from 孤山路 through 光华复旦牌坊 to guardian lions & stairs
  [6.2, [[-11.02, -18.58], [-11.02, -18.88], [palaceStairs.x, palaceStairs.profile[0][0] - meters(.08)]]],
  // 浙博临湖西馆 front entrance from 孤山路
  [4.2, [[-7.658, -19.302], [-7.774, -19.79]]],
  // 浙博中院主馆（陶瓷馆）central courtyard approach between West & East wings
  [3.6, [[-7.08, -19.44], [-7.14, -20.32], [-7.17, -21.07]]],
  // 浙博漆器馆 entrance from 孤山路
  [3.6, [[-5.690, -20.045], [-5.955, -20.525]]],
  // 浙江西湖美术馆 broad entrance plaza from 孤山路
  [4.8, [[-4.172, -21.654], [-4.39, -22.09], [-4.585, -22.476]]],
  // 白居易纪念馆 entrance extending northeast inner path
  [3.0, [[-5.26, -24.07], [-5.141, -24.626]]],
  // 林社 entrance from 孤山后山路
  [3.0, [[-6.842, -28.316], [-6.95, -27.607]]],
  // Garden path linking 林社 courtyard to south flank of 放鹤亭
  [2.4, [[-6.95, -27.607], [-6.57,-27.83], [-6.51,-28.28],[-6.25,-28.315],[-6.25,-28.262]]],
  // 敬一书院 branch from north-central inner hillside trail
  [2.6, [[-7.92, -26.15], [-8.08, -25.95], [-8.234, -25.791]]],
  // 四照亭 hilltop ridge branch from central trail
  [2.2, [[-7.40, -24.10], [-8.28, -24.28], [-9.12,-24.30],[-9.25,-24.30],[-9.25,-24.346]]],
];
const westWalks = [
  // 慕才亭 branch off Xiling Bridge north approach
  { points: [[-19.32, -23.75], [-19.38,-23.42], [-19.49,-23.27], [-19.63,-23.32], [-19.602,-23.365]], width: 2.4 },
  // 秋瑾墓 forecourt approach from Gushan Road
  { points: [[-18.354, -21.15], [-18.14, -21.15]], width: 3.4 },
  // 鉴亭 spur from west-hill scenic path
  { points: [[-17.48, -20.775], [-17.55,-20.56],[-17.47,-20.465],[-17.42,-20.50]], width: 2.0 },
  // 俞曲园纪念馆 entrance walk from Gushan Road
  { points: [[-17.15, -18.83], [-17.12, -19.462]], width: 3.2 },
  // 西泠印社 Moon Gate entry axis from Gushan Road up to Baitang
  { points: [[-15.48, -18.57], [-15.48,-19.10],[-15.42,-19.22],[-15.42,-19.276]], width: 2.4 },
  // 竹阁 courtyard branch west from Xiling entry axis
  { points: [[-15.48, -19.10], [-15.94,-19.08],[-16.039,-19.10],[-16.04,-19.151]], width: 2.2 },
  // 仰贤亭 & 四照阁 hillside spurs off Xiling central stair path
  { points: [[-15.084, -19.98], [-15.29,-19.85],[-15.52,-19.83],[-15.52,-19.885]], width: 2.2 },
  { points: [[-15.192, -20.55], [-15.10,-20.36],[-14.84,-20.35],[-14.851,-20.407]], width: 2.2 },
  // 观乐楼·题襟馆 & 华严经塔 summit spurs off west-hill path
  { points: [[-16.05, -21.16], [-16.36,-21.09],[-16.40,-20.70],[-16.28,-20.60],[-16.025,-20.63],[-16.032,-20.686]], width: 2.2 },
  { points: [[-15.80, -21.25], [-15.63, -21.30]], width: 2.2 },
  { points: [[-14.32,-19.43],[-13.98,-19.49],[-13.87,-19.82],[-13.45,-19.89],[-13.45,-19.954]], width: 2.6 },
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
const street = points => walk(points,12.4,{kind:'gravel',layer:'arterials',connect:true,squareEnds:false});
const junction = shoreApproach('xiying',5.4);
export const surveyRoads = [
  ...modernWaterWalks.map(entry => ({...entry, layer:'waterWalks'})),
  ...[...modernRoads.beishan,beishanLink,...modernRoads.nanshan].map(street),
  ...modernRoads.parks.map((points,i) => walk(i===4 ?
    [shoreApproach('xiying',5.4,1.9),junction,...points.slice(1)] : points, 2.65,
    {kind:modernParkSurfaces[i], connect:true, squareEnds:i===4})),
  walk([shoreLandings.xiying,junction],3.36,{levelAcross:false}),
  walk([shoreLandings.jixian,shoreApproach('jixian',2.05)],2.55,{levelAcross:false}),
  walk(xilingBridgePlan.northApproach,8.2,{connect:true}),
  ...gushanInnerPaths.map(points => walk(points,3.2,{connect:true,squareEnds:false})),
  ...westWalks.map(({points,width}) => walk(points,width)),
  ...eastWalks.map(([width,points]) => walk(points,width)),
  ...[modernPaths.su.slice(0,2),modernPaths.su.slice(-2),modernPaths.bai.slice(-2)]
    .map(points => walk(points,9.2,{connect:true,squareEnds:false})),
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
  const network={trails:westlakeTrails,waterWalks:[],parks:[stairLine],arterials:[],causeways:[]};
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
