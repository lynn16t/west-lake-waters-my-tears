import { geography } from './history.js';
import { namedBridges as surveyedBridges } from './westlake-trails.js';
import { historicSuBridgeFractions, pathPrefix } from './world.js';

const bridgeNames = ['映波桥', '锁澜桥', '望山桥', '压堤桥', '东浦桥', '跨虹桥'];
export const suSixBridges = bridgeNames.map((name, index) => ({
  id: 'bridge-' + name, name, belong: '苏堤', category: '桥梁', order: index + 1,
  pos: surveyedBridges.find(bridge => bridge.name === name).pos,
  visibleWorlds: ['W3', 'W4'], source: 'HIS-105', credibility: '今景实测位置参照',
}));

const historicBridges = suSixBridges.map(bridge => ({
  ...bridge,
  pos: pathPrefix(geography.su, historicSuBridgeFractions.at(-bridge.order)).at(-1)
    .map(value => Number(value.toFixed(2))),
  visibleWorlds: ['W3'], source: 'HIS-103', credibility: '按历史场景堤线示意，宋代桥位待考',
}));

export const suSurveyPoints = [
  { id: 'SURVEY-WEED', name: '草边浅水测点', belong: '苏堤', category: '测深点', pos: [-27.8, -22.2], simulated: true, simulatedDepthLabel: '浅水淤积（教学模拟相对值：约三尺余，草根裹泥）', source: 'HIS-101', credibility: '教学模拟演绎值，非北宋实测米数' },
  { id: 'SURVEY-OPEN', name: '开阔水面测点', belong: '苏堤', category: '测深点', pos: [-24.1, -18.2], simulated: true, simulatedDepthLabel: '通航深水（教学模拟相对值：约七尺余，水势尚通）', source: 'HIS-101', credibility: '教学模拟演绎值，非北宋实测米数' },
];

export const suFengField = {
  id: 'GEO-FENG-NORTH', name: '北岸葑田示意区', belong: '苏堤', category: '历史推定面', estimated: true,
  polygon: [[-35.5, -24.5], [-28.5, -24.0], [-26.2, -19.5], [-29.0, -14.0], [-34.5, -15.5], [-36.5, -20.5]],
  source: 'HIS-101', credibility: '历史推定示意范围（虚线边界，非实测界线）',
};

const folkCredibility = '主题据《乞开杭州西湖状》，受访者与对白为合成演绎';
export const suFolkInterviews = [
  { id: 'FOLK-MONK', name: '放生与生灵', role: '僧人', theme: '放生与生灵', belong: '沿岸', category: '民情点', pos: [-9.2, 29.4], targetPos: [-10.4, 28.1], quote: '湖水稍清，鱼鸟便有安身之所。', oralSummary: '僧人谈及清理淤塞后水域与生灵的关系。', stagingNote: '人物与对白为场景合成演绎。', evidenceNote: '主题取自奏状所述湖中生灵与放生。', source: 'HIS-101', credibility: folkCredibility },
  { id: 'FOLK-WELL', name: '六井供水', role: '汲水人', theme: '六井供水', belong: '沿岸', category: '民情点', pos: [7.8, 23.2], targetPos: [6.4, 22.1], quote: '井脉通了，街坊担水也少绕些路。', oralSummary: '汲水人讲述湖水与城中水井的联系。', stagingNote: '人物与对白为场景合成演绎。', evidenceNote: '主题取自奏状提及的六井水源。', source: 'HIS-101', credibility: folkCredibility },
  { id: 'FOLK-FARMER', name: '田地灌溉', role: '老农', theme: '田地灌溉', belong: '沿岸', category: '民情点', pos: [-33.4, -19.4], targetPos: [-31.9, -20.5], quote: '水能引到田边，旱时便有指望。', oralSummary: '农人谈及葑田与灌溉用水。', stagingNote: '人物与对白为场景合成演绎。', evidenceNote: '主题取自奏状所述灌溉与农田。', source: 'HIS-101', credibility: folkCredibility },
  { id: 'FOLK-BOAT', name: '运河通航', role: '船户', theme: '运河通航', belong: '沿岸', category: '民情点', pos: [-21.2, -26.8], targetPos: [-20.1, -24.7], quote: '河港不淤，载货的船才走得顺。', oralSummary: '船户讲述疏浚对水路往来的影响。', stagingNote: '人物与对白为场景合成演绎。', evidenceNote: '主题取自奏状对河港通行的关切。', source: 'HIS-101', credibility: folkCredibility },
  { id: 'FOLK-WINE', name: '酒坊营生', role: '掌柜', theme: '酒坊营生', belong: '沿岸', category: '民情点', pos: [-3.4, -6.8], targetPos: [-5.1, -7.5], quote: '往来人多了，岸边铺子也有生意。', oralSummary: '酒坊掌柜讲述湖岸交通与市井生计。', stagingNote: '人物与对白为场景合成演绎。', evidenceNote: '以奏状中的通行与沿岸营生作主题演绎。', source: 'HIS-101', credibility: folkCredibility },
];

export const suHistorySources = [
  { id: 'HIS-101', title: '《乞开杭州西湖状》', period: '北宋', note: '疏浚西湖、六井供水、农田灌溉与河港通行相关史料。' },
  { id: 'HIS-102', title: '苏轼杭州任职与治湖记录', period: '北宋', note: '用于梳理苏轼在杭治湖背景。' },
  { id: 'HIS-103', title: '西湖苏堤沿革资料', period: '历代', note: '用于苏堤及沿湖景观沿革参照。' },
  { id: 'HIS-104', title: '西湖水系与堤岸地理资料', period: '今景参照', note: '用于水系、岸线与堤路空间定位。' },
  { id: 'HIS-105', title: '苏堤六桥今景位置参照', period: '今景实测参照', note: '六桥坐标参照今景，宋代桥位另作考证。' },
];

export const worldStages = [
  { id: 'W1', name: '治湖之前', description: '工程发生前的湖岸与民生背景。' },
  { id: 'W2', name: '治湖工程', description: '疏浚与堤岸建设的过程演示。' },
  { id: 'W3', name: '北宋治湖之后', description: '苏堤与六桥形成后的历史场景。' },
  { id: 'W4', name: '今景参照', description: '以今景位置辅助理解历史空间。' },
];

function featureBelong(name) {
  if (['断桥', '锦带桥', '断桥残雪'].includes(name)) return '白堤';
  if (['西泠桥', '平湖秋月', '孤山 · 文澜阁'].includes(name)) return '孤山';
  if (name === '苏堤春晓') return '苏堤';
  return '沿岸';
}

export const suGaps = historicBridges.map(bridge => ({
  ...bridge,
  id: 'gap-' + bridge.id,
  name: bridge.name + '拟建留口',
  category: '拟建留口',
  visibleWorlds: ['W1', 'W2'],
  note: '拟建桥孔保留水路，此处尚未成桥。' + bridge.credibility,
}));

export function suBridgesAtStage(worldStage) {
  if (worldStage === 'W1' || worldStage === 'W2') return suGaps;
  return worldStage === 'W3' ? historicBridges : suSixBridges;
}

// A shared viewpoint spans both the reconstructed and surveyed bridge centres.
export const historicYadi = historicBridges.find(bridge => bridge.name === '压堤桥').pos;
const modernYadi = suSixBridges.find(bridge => bridge.name === '压堤桥').pos;
export const yadiMidpoint = historicYadi.map((value, i) => (value + modernYadi[i]) / 2);

export function buildQueryableFeatures({ worldStage = 'W4', modernSites = [], chapters = [], namedBridges = [] } = {}) {
  const bridges = namedBridges
    .filter(bridge => !suSixBridges.some(item => item.name === bridge.name))
    .map(bridge => ({
      ...bridge,
      id: bridge.id ?? 'bridge-' + bridge.name,
      category: '桥梁',
      belong: featureBelong(bridge.name),
      pos: bridge.pos ?? bridge.position,
      visibleWorlds: bridge.visibleWorlds ?? ['W4'],
      source: bridge.source ?? 'OSM',
      credibility: bridge.credibility ?? '今景实测',
    }));
  const sites = modernSites.map(site => ({
    ...site,
    title: site.name,
    category: '十景名胜',
    belong: featureBelong(site.name),
    pos: site.position.slice(0, 2),
    visibleWorlds: ['W4'],
    source: 'OSM',
    credibility: '今景实测',
  }));
  const people = chapters.filter(chapter => chapter.id !== 'today').map(chapter => ({
    ...chapter,
    title: chapter.person,
    category: '历史人物',
    belong: '沿岸',
    pos: [chapter.position[0], chapter.position[2]],
    visibleWorlds: Number(String(chapter.date).match(/\d{3,4}/)?.[0]) <= 1127
      ? ['W1', 'W2', 'W3', 'W4'] : ['W4'],
    source: chapter.credit ?? chapter.era,
    credibility: chapter.staging ?? '历史人物与场景按章节呈现',
  }));
  const features = [...suBridgesAtStage(worldStage), ...bridges, ...suSurveyPoints, ...suFolkInterviews, ...sites, ...people];
  return features.filter(feature => !feature.visibleWorlds || feature.visibleWorlds.includes(worldStage));
}

export function queryMapFeatures(features, { category = '全部', belong = '全部', keyword = '', worldStage = 'W4' } = {}) {
  const query = keyword.trim().toLocaleLowerCase();
  return features.filter(feature =>
    (!feature.visibleWorlds || feature.visibleWorlds.includes(worldStage)) &&
    (category === '全部' || feature.category === category) &&
    (belong === '全部' || feature.belong === belong) &&
    (!query || ['name', 'title', 'belong', 'category', 'note'].some(key => String(feature[key] ?? '').toLocaleLowerCase().includes(query))),
  );
}
