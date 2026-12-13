const bridgeCredibility = '今景实测位置参照，宋代桥位另作考证';

export const suSixBridges = [
  { id: 'bridge-映波桥', name: '映波桥', belong: '苏堤', category: '桥梁', order: 1, pos: [-7.71, 33.91], visibleWorlds: ['W3', 'W4'], source: 'HIS-105', credibility: bridgeCredibility },
  { id: 'bridge-锁澜桥', name: '锁澜桥', belong: '苏堤', category: '桥梁', order: 2, pos: [-13.12, 23.19], visibleWorlds: ['W3', 'W4'], source: 'HIS-105', credibility: bridgeCredibility },
  { id: 'bridge-望山桥', name: '望山桥', belong: '苏堤', category: '桥梁', order: 3, pos: [-16.73, 11.09], visibleWorlds: ['W3', 'W4'], source: 'HIS-105', credibility: bridgeCredibility },
  { id: 'bridge-压堤桥', name: '压堤桥', belong: '苏堤', category: '桥梁', order: 4, pos: [-20.10, -2.37], visibleWorlds: ['W3', 'W4'], source: 'HIS-105', credibility: bridgeCredibility },
  { id: 'bridge-东浦桥', name: '东浦桥', belong: '苏堤', category: '桥梁', order: 5, pos: [-23.45, -13.82], visibleWorlds: ['W3', 'W4'], source: 'HIS-105', credibility: bridgeCredibility },
  { id: 'bridge-跨虹桥', name: '跨虹桥', belong: '苏堤', category: '桥梁', order: 6, pos: [-24.95, -19.68], visibleWorlds: ['W3', 'W4'], source: 'HIS-105', credibility: bridgeCredibility },
];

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

export function queryMapFeatures(features, { category = '全部', belong = '全部', keyword = '', worldStage = 'W4' } = {}) {
  const query = keyword.trim().toLocaleLowerCase();
  return features.filter(feature =>
    (!feature.visibleWorlds || feature.visibleWorlds.includes(worldStage)) &&
    (category === '全部' || feature.category === category) &&
    (belong === '全部' || feature.belong === belong) &&
    (!query || ['name', 'title', 'belong', 'category', 'note'].some(key => String(feature[key] ?? '').toLocaleLowerCase().includes(query))),
  );
}
