import { geography, visitMetadata } from './history.js';
import { roadAlignment } from './roads.js';
import { namedBridges as surveyedBridges } from './westlake-trails.js';
import { historicSuBridgeFractions, meters, widths } from './world.js';

// The render path runs north to south, opposite the six-bridge itinerary.
const suPath = roadAlignment(geography.su, widths.su);
function suPoint(fraction, westM = 0) {
  const { x, z } = suPath.getPointAt(fraction);
  if (!westM) return [x, z];
  const tangent = suPath.getTangentAt(fraction);
  return [x - tangent.z * meters(westM), z + tangent.x * meters(westM)];
}

const bridgeNames = ['映波桥', '锁澜桥', '望山桥', '压堤桥', '东浦桥', '跨虹桥'];
export const bridgeNotes = {
  映波桥: '苏堤南端第一桥。风过湖面，桥影随波舒展，恰合“映波”二字。',
  锁澜桥: '从南往北第二桥。两侧湖水在桥下收成一道窄流，像是把满湖波澜锁在一孔之中。',
  望山桥: '过了锁澜桥，堤上的视野渐渐开阔。向西隔湖望去，层层山色尽收眼底。',
  压堤桥: '苏堤自南数来的第四桥。站在桥顶，两边的长堤贴着水面，向南北伸去。',
  东浦桥: '旧时也写作“束浦桥”。明代《杭州府志》所附的西湖图上，标的已是“东浦”。',
  跨虹桥: '苏堤最北一桥。桥拱横跨水道，远望如一道落在湖上的长虹。',
  西泠桥: '桥的一头连着孤山，另一头通往北山街。从桥上回望，可以看见孤山北岸的林木。',
  锦带桥: '白堤上，断桥与孤山之间，桥身像一段系在长堤上的锦带。',
  断桥: '雪后初晴，向阳一面先露出桥面，远望白堤仿佛从这里断开。',
  玉带桥: '白石桥身横过水面，宛如一条玉带。',
  双投桥: '桥下水道穿过湖堤，岸边的树影一直垂到水面。',
};
export const suSixBridges = bridgeNames.map((name, index) => ({
  id: 'bridge-' + name, name, belong: '苏堤', category: '桥梁', order: index + 1,
  pos: surveyedBridges.find(bridge => bridge.name === name).pos,
  note: bridgeNotes[name],
  historicPos: suPoint(historicSuBridgeFractions.at(-1 - index)),
  visibleWorlds: ['W3', 'W4'], source: 'HIS-105', credibility: '苏堤六桥',
}));

const historicBridges = suSixBridges.map(bridge => ({
  ...bridge,
  pos: bridge.historicPos,
  visibleWorlds: ['W3'], source: 'HIS-103', credibility: '苏堤六桥',
}));

export const suSurveyPoints = [
  { id: 'SURVEY-WEED', name: '西北葑田 · 浅水测点', belong: '苏堤', category: '测深点', pos: [-27.8, -19.7], simulated: true, simulatedDepthLabel: '浅水淤积（约三尺余，草根裹泥）', source: 'HIS-101', credibility: '水深估计' },
  { id: 'SURVEY-OPEN', name: '东南湖心 · 深水测点', belong: '湖心', category: '测深点', pos: [9, 10], simulated: true, simulatedDepthLabel: '通航深水（约七尺余，水势尚通）', source: 'HIS-101', credibility: '水深估计' },
];

export const suPrologue = {
  title: '湖何以病',
  summary: '元祐四年，苏轼再到杭州。西湖葑草丛生，泥沙淤塞，城中六井和岸边稻田都等着湖水。',
  firstObjective: '先在北岸草边的浅水处测深，再到开阔水面下杆。',
  firstTargetId: suSurveyPoints[0].id,
  source: 'HIS-102',
};

// Staged dialogue, with each line timed in game seconds.
export const suIntroDialogue = [
  { speaker: '苏轼', text: '元祐四年我再来杭州，西湖的葑草已长成了田。', duration: 4.5 },
  { speaker: '苏轼', text: '你看，草根裹着淤泥，水道一堵，六井和稻田都要缺水。', duration: 5 },
  { speaker: '苏轼', text: '开湖挖出的葑泥，正好用来筑堤。往后南北两岸就有路走了。', duration: 5.5 },
  { speaker: '苏轼', text: '拿好这张图。先去岸边葑草旁测深，再量一量开阔处的水深。', duration: 5.5 },
];

export const suFengField = {
  id: 'GEO-FENG-NORTH', name: '北岸葑田示意区', belong: '苏堤', category: '历史推定面', estimated: true,
  polygon: [[-35.5, -24.5], [-28.5, -24.0], [-26.2, -19.5], [-29.0, -14.0], [-34.5, -15.5], [-36.5, -20.5]],
  source: 'HIS-101', credibility: '北岸葑田',
};

function campaignNpc(person) {
  return {
    ...person, targetPos: person.pos,
    ...visitMetadata(['北宋', person.place, person.theme ?? person.role].join(' · '), 'song_sushi'),
    dialogue: [{ speaker: person.role, text: person.quote, duration: Math.ceil(person.quote.length / 5) }],
    marker: { icon: person.icon, label: person.role, pos: person.pos },
  };
}

const folkCredibility = '主题据《杭州乞度牒开西湖状》，受访者与对白为合成演绎';
const memorialSource = '——苏轼《杭州乞度牒开西湖状》';
export const suFolkInterviews = [
  {
    id: 'FOLK-MONK', role: '僧人', theme: '放生与生灵', pos: [4.4, 27.4],
    place: '南屏寺院石径', action: 'release_fish', icon: 'fish',
    callName: '明澈师父', portrait: 'yang-wanli', question: '要把这片水草都清掉吗？',
    quote: '我刚把鱼放进水里，它们却一直在岸边打转。你瞧，水草把通往湖里的路堵住了。',
    reply: '清出一条水道就好。旁边的芦苇留着，小鱼还能躲在里头。',
    after: '今天一松手，小鱼就顺着水道游进湖里了。',
    afterQuestion: '岸边的芦苇也留住了？',
    afterReply: '留住了。你往水里瞧，芦苇根旁还藏着一群小鱼呢。',
    oralSummary: '僧人谈及清理淤塞后水域与生灵的关系。', evidenceNote: '主题取自奏状所述湖中生灵与放生。',
    memorialLabel: '西湖五不可废 · 其一',
    memorialQuote: '「若一旦堙塞，使蛟龙鱼鳖同为涸辙之鲋，臣子坐观，亦何心哉！此西湖之不可废者，一也。」',
    memorialSource,
  },
  {
    id: 'FOLK-WELL', role: '汲水人', theme: '六井供水', pos: [28.3, -5],
    place: '东城井巷', action: 'carry_water', icon: 'bucket',
    callName: '沈二娘', portrait: 'water-carrier', question: '井里的水也跟西湖有关？',
    quote: '今早我在井边等了半天，只打上来半桶水。得先给婆婆煎药，淘米还得再跑一趟。',
    reply: '是啊，城里的六口井都靠西湖供水。东岸的引水口一堵，井里的水就少了。',
    after: '今早挑回两大桶水，粥都熬好了，我还洗了床被单。',
    afterQuestion: '现在打水还要等吗？',
    afterReply: '不用了。引水口一通，井里的水又涨上来了。你听，这扁担都压得吱呀响！',
    oralSummary: '汲水人讲述湖水与城中水井的联系。', evidenceNote: '主题取自奏状提及的六井水源。',
    memorialLabel: '西湖五不可废 · 其二',
    memorialQuote: '「今湖狭水浅，六井渐坏，若二十年之后，尽为葑田，则举城之人，复饮咸苦，其势必自耗散。此西湖之不可废者，二也。」',
    memorialSource,
  },
  {
    id: 'FOLK-FARMER', role: '老农', theme: '田地灌溉', pos: [-38.8, -16],
    place: '西岸菱塘田埂', action: 'clear_ditch', icon: 'rice',
    callName: '田阿公', portrait: 'lake-farmer', question: '哪条沟通到您家的稻田？',
    quote: '湖里明明有水，我这块稻田却快干了。水草和烂泥把沟口堵得严严实实。',
    reply: '瞧见那根歪竹竿了吗？旁边就是沟口。挖开那一段，湖水就能流进田里了。',
    after: '昨晚沟里来了水，我提着灯，一直跟着水走到田头。',
    afterQuestion: '最远那块田也浇上了？',
    afterReply: '浇上了。我看着最后一行稻子也泡上了水，才舍得回家。',
    oralSummary: '农人谈及葑田与灌溉用水。', evidenceNote: '主题取自奏状所述灌溉与农田。',
    memorialLabel: '西湖五不可废 · 其三',
    memorialQuote: '「若蓄泄及时，则濒河千顷，可无凶岁……下湖数十里间，茭菱谷米，所获不赀。此西湖之不可废者，三也。」',
    memorialSource,
  },
  {
    id: 'FOLK-BOAT', role: '船户', theme: '运河通航', pos: [-27.42, 24],
    place: '西南渔家埠头', action: 'moor_boat', icon: 'boat',
    callName: '陆七郎', portrait: 'snow-boatman', question: '河道挖深了，再筑一道堤，船怎么过？',
    quote: '这段河道一年比一年浅。如今船装满了菱角，到了这里就得卸下一半，船底才不会碰着泥。',
    reply: '得在堤上架桥。桥洞还得宽些，好让出湖和回来的两条船能迎面划过去。',
    after: '方才我运菱角出湖，正碰上我爹收网回来。两条船在桥下擦肩而过，谁也没停。',
    afterQuestion: '这回还得卸菱角吗？',
    afterReply: '一筐也没卸！我爹隔着船还喊，叫我给他留一筐最嫩的。',
    oralSummary: '船户讲述疏浚对水路往来的影响。', evidenceNote: '主题取自奏状对河港通行的关切。',
    memorialLabel: '西湖五不可废 · 其四',
    memorialQuote: '「西湖深阔，则运河可以取足于湖水。若湖水不足，则必取足于江潮。潮之所过，泥沙浑浊，一石五斗……此西湖之不可废者，四也。」',
    memorialSource,
  },
  {
    id: 'FOLK-WINE', role: '掌柜', theme: '酒坊营生', pos: [17.45, 15],
    place: '东南湖滨酒肆', action: 'unload_jars', icon: 'jar',
    callName: '顾掌柜', portrait: 'song-worker', question: '要是能从堤上走，能赶上午市吗？',
    quote: '这车酒要送到北岸。绕湖走了半天，午市都散了，路上还颠破了两坛酒的封泥。',
    reply: '那就近多了。只盼桥头的坡缓一点，车子少颠几下，酒也洒得少。',
    after: '头一车酒赶上了北岸的午市，连一坛都没洒！',
    afterQuestion: '桥头那段坡好走吗？',
    afterReply: '好走。过去我得一路扶着酒坛，如今腾得出手跟桥上的熟人打招呼了。',
    oralSummary: '酒坊掌柜讲述湖岸交通与市井生计。', evidenceNote: '以奏状中的通行与沿岸营生作主题演绎。',
    memorialLabel: '西湖五不可废 · 其五',
    memorialQuote: '「天下酒税之盛，未有如杭者也，岁课二十余万缗。而水泉之用，仰给于湖，若湖渐浅狭，水不应沟，则当劳人远取山泉。此西湖之不可废者，五也。」',
    memorialSource,
  },
].map(folk => campaignNpc({
  ...folk, name: folk.theme, belong: '沿岸', category: '民情点',
  stagingNote: '人物与对白为场景合成演绎。', source: 'HIS-101', credibility: folkCredibility,
}));

// Only FOLK ids count towards the five interviews. The crew stays on dry land before the dyke exists.
export const suConstructionNpcs = [
  {
    id: 'CREW-MUD', role: '施工民工', place: '北岸堤口', pos: [-33, -23.3],
    action: 'carry_mud', icon: 'basket', portrait: 'song-worker',
    callName: '石头哥', question: '这些泥要挑到哪儿去？',
    quote: '你看这堆泥，才从湖里挖上来。要是一直堆在岸边，下场大雨，又得冲回湖里。',
    reply: '挑到筑堤的地方去。倒一层，夯实一层，脚下这条路就慢慢高起来了。',
    after: '从这儿到桥头，那一段堤是我们几个挑泥筑起来的。',
    afterQuestion: '每天得挑多少趟？',
    afterReply: '数不过来。记得头一天还得蹚水送泥，后来就能踩着自己铺的路走了。',
  },
  {
    id: 'CREW-BOAT', role: '船夫', place: '西岸装船处', pos: [-39.6, 0],
    action: 'load_boat', icon: 'boat', portrait: 'song-worker',
    callName: '钱老艄', question: '那得先挖哪一段？',
    quote: '空船能过这段浅滩，一装上泥，船底就碰着湖底了。',
    reply: '先挖深船头这一小段。运泥的船能来回跑了，岸上的人就能少挑好多趟。',
    after: '今早我满载着泥过了桥，船底一点也没蹭着。',
    afterQuestion: '就是从前老搁浅的地方？',
    afterReply: '可不是嘛。以前到这儿，我和伙计都得下水推船。',
  },
  {
    id: 'CREW-STAKE', role: '打桩民工', place: '南岸堤口', pos: [-6.6, 38.85],
    action: 'set_stake', icon: 'hammer', portrait: 'song-worker',
    callName: '鲁木匠', question: '您怎么知道木桩打稳了？',
    quote: '这根木桩得再往下打一截。底下都是软泥，桩子还在晃。',
    reply: '你听，刚才一锤下去，声音发闷，木桩往下一沉。等锤声变脆，桩子也不再往下沉，就稳了。',
    after: '方才两辆车从桥上过去，我这碗茶连晃都没晃。',
    afterQuestion: '当初打桩，哪儿最费劲？',
    afterReply: '就你脚下这处。底下的软泥厚，换了根更长的木桩才打到底。',
  },
].map(worker => campaignNpc({
  ...worker, name: worker.role, belong: '苏堤', category: '施工现场',
  visibleWorlds: ['W1', 'W2', 'W3'], source: 'HIS-103', credibility: '施工动作及对白为场景演绎。',
})).concat(suFolkInterviews);

export const suHistorySources = [
  { id: 'HIS-101', title: '《乞开杭州西湖状》', period: '北宋', note: '疏浚西湖、六井供水、农田灌溉与河港通行相关史料。' },
  { id: 'HIS-102', title: '苏轼杭州任职与治湖记录', period: '北宋', note: '用于梳理苏轼在杭治湖背景。' },
  { id: 'HIS-103', title: '西湖苏堤沿革资料', period: '历代', note: '用于苏堤及沿湖景观沿革参照。' },
  { id: 'HIS-104', title: '西湖水系与堤岸地理资料', period: '今景参照', note: '用于水系、岸线与堤路空间定位。' },
  { id: 'HIS-105', title: '苏堤六桥今景位置参照', period: '今景', note: '六桥坐标参照今景，宋代桥位另作考证。' },
];

export const worldStages = [
  { id: 'W1', name: '治湖之前', description: '葑草堵住水道，湖边人家正为用水发愁。' },
  { id: 'W2', name: '治湖工程', description: '湖底的葑泥运上堤，水道一段段疏通。' },
  { id: 'W3', name: '北宋治湖之后', description: '长堤连起南北两岸，六处桥孔仍可行船。' },
  { id: 'W4', name: '今景参照', description: '六桥串起苏堤，桃柳一路相随。' },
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
  bridgeId: bridge.id,
  requiresBridgeStructuresVisible: true,
  name: bridge.name + '拟建留口',
  category: '拟建留口',
  visibleWorlds: ['W1', 'W2'],
  note: bridge.note,
}));

export function suBridgesAtStage(worldStage) {
  if (worldStage === 'W1' || worldStage === 'W2') return suGaps;
  return worldStage === 'W3' ? historicBridges : suSixBridges;
}

// A shared viewpoint spans both the reconstructed and surveyed bridge centres.
const yadi = suSixBridges.find(bridge => bridge.name === '压堤桥');
export const historicYadi = yadi.historicPos;
export const yadiMidpoint = historicYadi.map((value, i) => (value + yadi.pos[i]) / 2);

// Beyond the arch and its tapered approaches, between the path and the waterline.
const yadiFraction = historicSuBridgeFractions.at(-yadi.order);
// The official moves from the north overlook to the works, then to the north approach of Yadi.
export const suPosts = {
  W1: {place:'北岸望湖台',pos:[-5,-34]},
  W2: {place:'苏堤北工段',pos:[-26.4,-23.55]},
  W3: {place:'压堤桥北堍',pos:suPoint(yadiFraction-meters(24)/suPath.getLength(),1.8)},
};

export const suWillowPlantingSpots = [
  { id: 'WILLOW-SOUTH', name: '压堤桥南堍', southM: 42, westM: 8 },
  { id: 'WILLOW-NORTH', name: '压堤桥北堍', southM: -42, westM: -8 },
].map(({ id, name, southM, westM }) => ({
  id, name, belong: '苏堤', category: '植柳点',
  ...visitMetadata('北宋 · ' + name + ' · 植柳告别', 'song_sushi'),
  pos: suPoint(yadiFraction + meters(southM) / suPath.getLength(), westM),
  prompt: '到' + name + (westM > 0 ? '西侧' : '东侧') + '的光圈里，栽下一株柳树。',
  highlightRadius: meters(3), highlightRadiusM: 3, cgEvent: 'willow_planting',
}));

export function buildQueryableFeatures({ worldStage = 'W4', modernSites = [], chapters = [], namedBridges = [] } = {}) {
  const bridges = namedBridges
    .filter(bridge => !suSixBridges.some(item => item.name === bridge.name))
    .map(bridge => ({
      ...bridge,
      note: bridgeNotes[bridge.name],
      id: bridge.id ?? 'bridge-' + bridge.name,
      category: '桥梁',
      belong: featureBelong(bridge.name),
      pos: bridge.pos ?? bridge.position,
      visibleWorlds: bridge.visibleWorlds ?? ['W4'],
      source: bridge.source ?? 'OSM',
      credibility: bridge.credibility ?? '今景',
    }));
  const sites = modernSites.map(site => ({
    ...site,
    ...visitMetadata(site.subtitle ?? '当代 · ' + site.name.replace(' · ', '、') + ' · 湖畔寻访'),
    title: site.name,
    category: '十景名胜',
    belong: featureBelong(site.name),
    pos: site.position.slice(0, 2),
    visibleWorlds: ['W4'],
    source: 'OSM',
    credibility: '今景',
  }));
  const people = chapters.filter(chapter => chapter.id !== 'today').map(chapter => ({
    ...chapter,
    title: chapter.person,
    category: '历史人物',
    belong: '沿岸',
    pos: chapter.id==='causeway' && suPosts[worldStage] ? suPosts[worldStage].pos : [chapter.position[0], chapter.position[2]],
    visibleWorlds: Number(String(chapter.date).match(/\d{3,4}/)?.[0]) <= 1127
      ? ['W1', 'W2', 'W3', 'W4'] : ['W4'],
    source: chapter.credit ?? chapter.era,
    credibility: chapter.staging ?? '历史人物与场景按章节呈现',
  }));
  const willows = worldStage === 'W3' ? suWillowPlantingSpots : [];
  const features = [...suBridgesAtStage(worldStage), ...bridges, ...suSurveyPoints, ...suConstructionNpcs, ...willows, ...sites, ...people];
  return features.filter(feature => !feature.visibleWorlds || feature.visibleWorlds.includes(worldStage));
}

export function queryMapFeatures(features, { category = '全部', belong = '全部', keyword = '', worldStage = 'W4' } = {}) {
  const query = keyword.trim().toLocaleLowerCase();
  return features.filter(feature =>
    (!feature.visibleWorlds || feature.visibleWorlds.includes(worldStage)) &&
    (category === '全部' || feature.category === category) &&
    (belong === '全部' || feature.belong === belong) &&
    (!query || ['name', 'title', 'subtitle', 'place', 'role', 'belong', 'category', 'note'].some(key => String(feature[key] ?? '').toLocaleLowerCase().includes(query))),
  );
}
