import { modernPaths } from './modern-survey.js';

const suMemorial = ['苏轼《乞开杭州西湖状》', 'https://zh.wikisource.org/zh-hant/乞開杭州西湖狀'];
const songHistory = ['《宋史》卷三三八〈苏轼传〉', 'https://zh.wikisource.org/zh-hant/宋史/卷338'];
const leifeng = ['杭州文保导览 · 雷峰塔遗址', 'https://wbdl.hzwbzx.cn/house?id=85'];
const islandRecords = ['杭州政协文史 · 西湖三岛匾联', 'https://www.hzzx.gov.cn/hzzx/content/2010-10/26/content_5139270.htm'];
const craneRecord = ['沈括《梦溪笔谈》卷十〈人事二〉', 'https://www.wenlinshe.com/tw/chapter/zhuzibaijia/meng-xi-bi-tan/juan-shi-ren-shi-er.html'];
const snowRecord = ['张岱《陶庵梦忆》〈湖心亭看雪〉', 'https://zh.wikisource.org/zh-hans/湖心亭看雪'];
const yangRecord = ['《古今图书集成》〈西湖水利〉', 'https://zh.wikisource.org/zh-hans/欽定古今圖書集成/方輿彙編/職方典/第0936卷'];
const wupeng = ['浙江省政府 · 绍兴乌篷船制作技艺', 'https://www.ezhejiang.gov.cn/2018-12/16/c_305869.htm'];

// The era in a subtitle describes the story. Only the Su campaign uses the Song world.
export function visitMetadata(subtitle, sceneBucket = 'modern_full') {
  return { subtitle, sceneBucket, replayDykeIntro: false };
}

export const supportStories = {
  plum: {
    ...visitMetadata('北宋 · 孤山南麓 · 一鹤报客'),
    actor:'attendant', role:'林家童子', title:'一鹤报客', duration:7.8,
    beats:[[0,'童子迎住来客，请客人稍候。'], [2.1,'他抬手打开鹤笼。鹤一离岸，湖上的林逋便知道家里来了客人。'], [5.2,'沈括记下的这只鹤，是孤山与小舟之间的信使。']],
    evidence:'沈括记林逋泛舟时，童子在门前迎客，开笼放鹤。取景地点、衣着和开笼动作按记载演绎。', sources:[craneRecord],
  },
  causeway: {
    ...visitMetadata('北宋 · 苏堤北岸 · 舟工运泥', 'song_sushi'),
    actor:'song-worker', role:'运泥舟工', title:'一篮葑泥', duration:7.8,
    beats:[[0,'舟工在岸边俯身握住泥篮。'], [2.3,'他提起一篮带草根的湖泥。这里挖出的葑泥，被运去堆筑长堤。'], [5.5,'一篮接一篮，疏浚出的葑泥最终连起了南北两岸。']],
    evidence:'《宋史》记载苏轼取葑田积于湖中为长堤。舟工无名，岸边提篮是对工地日常的演绎。', sources:[suMemorial,songHistory],
  },
  survey: {
    ...visitMetadata('明 · 西里湖 · 葑田复水'),
    actor:'ming-worker', role:'疏浚舟工', title:'葑田复水', duration:7.8,
    beats:[[0,'舟工把清出来的草根和淤泥拢到一处。'], [2.3,'他提起泥篮，给浅水里的船让出行路。'], [5.5,'杨孟瑛疏湖后，原先被葑田挤占的地方重新见水。']],
    evidence:'地方文献记杨孟瑛清退葑田、疏湖筑堤。舟工及搬运细节为演绎。', sources:[yangRecord],
  },
  snow: {
    ...visitMetadata('明 · 外西湖岸 · 舟子一叹'),
    actor:'snow-boatman', role:'雪夜舟子', title:'舟子一叹', duration:9.3,
    beats:[[0,'小舟泊在岸外，舟子拢了拢蓑衣。'], [2.8,'亭上早已有两位看雪的人。舟子想起这番相遇，低声念叨。'], [5.2,'「莫说相公痴，更有痴似相公者。」']],
    evidence:'张岱在《湖心亭看雪》结尾记下舟子的这句话。小舟借鉴江南乌篷船形制，原文只称「小舟」。', sources:[snowRecord,wupeng],
  },
};

export const chapters = [
  {
    id: 'wells', date: '781–784', era: '唐', reign: '建中至兴元', title: '六井引湖',
    ...visitMetadata('唐 · 钱塘湖东岸 · 六井引湖'),
    person: '李泌', place: '钱塘湖东岸', theme: 'spring', voice: '一瓢湖水，流入人间。', caption: '李泌在湖滨俯身，察看新开的引水口。',
    quote: '自唐李泌始引湖水作六井。', credit: '苏轼《乞开杭州西湖状》',
    history: '李泌在杭州刺史任内组织开凿六井，引西湖水供城中居民使用。苏轼在三个世纪后的奏状中追述了这项工程。',
    staging: '湖畔试水、李泌俯身察看为演绎。场景只呈现取水一端，六井主要分布于当时的杭州城内。',
    sources: [suMemorial, ['杭州政协文史 · 南宋杭州的众多古井', 'https://www.hzzx.gov.cn/hzzx/content/2010-10/26/content_5138746.htm']],
    position: [30.7, .59, -11.5], view: [25.7, 2.54, -4.7], facing: -1.05,
  },
  {
    id: 'spring', date: '823–824', era: '唐', reign: '长庆年间', title: '白沙堤上',
    ...visitMetadata('唐 · 白沙堤口 · 驻马春行'),
    person: '白居易', place: '孤山东端 · 白沙堤口', theme: 'spring', voice: '绿杨阴里，春光正好。', caption: '白居易驻马堤口，望向柳阴下的白沙堤。',
    quote: '最爱湖东行不足，\n绿杨阴里白沙堤。', credit: '白居易《钱塘湖春行》',
    history: '《钱塘湖春行》写到孤山、白沙堤和浅草马蹄。白沙堤即今白堤一带。白居易另主持湖岸水利工程，并于长庆四年作《钱塘湖石记》。',
    staging: '堤口驻马取材于诗意，具体动作属演绎。采用沙土堤与柳树表现唐代春游。',
    sources: [['《钱塘湖春行》原文', 'https://zh.wikisource.org/zh/錢塘湖春行'], ['《钱塘湖石记》原文', 'https://zh.wikisource.org/zh-hans/钱塘湖石记']],
    position: [-5.9, .585, -24.18], view: [0, 2.5, -21.4], facing: 2.48,
  },
  {
    id: 'relic', date: '977', era: '吴越', reign: '太平兴国二年', title: '夕照起塔',
    ...visitMetadata('吴越 · 夕照山 · 建雷峰塔'),
    person: '钱俶', place: '南岸夕照山', theme: 'amber', voice: '山前新塔，照入湖光。', caption: '钱俶展开经卷，抬眼望向山上的新塔。',
    quote: '舍入西关砖塔，永充供养。', credit: '吴越王雷峰塔陀罗尼经卷题记',
    history: '吴越国王钱俶兴建雷峰塔。经卷题记纪于乙亥（975），杭州文保导览将建塔系于977年，记初建为八面七层。此章采用977年作叙事节点。',
    staging: '钱俶在岸边展开经卷是演绎。塔体按初建层数作水墨示意，具体构件采用概括造型。',
    sources: [leifeng, ['上海博物馆藏 · 吴越王雷峰塔经卷', 'https://www.shanghaimuseum.net/mu/frontend/pg/article/id/CI00162284'], ['浙江省社科联 · 雷峰塔考古与经卷', 'https://www.zjskw.gov.cn/art/2024/8/29/art_1229515903_60323.html']],
    position: [4.85, .78, 29.45], view: [-2.15, 2.25, 26.45],
  },
  {
    id: 'plum', date: '约1020', era: '北宋', reign: '真宗朝 · 取景年代', title: '孤山疏影',
    ...visitMetadata('北宋 · 孤山南麓 · 赏梅观鹤'),
    person: '林逋', place: '孤山南麓', theme: 'winter', voice: '梅影横斜，暗香自来。', caption: '林逋拨开梅枝，目送一只鹤飞过水面。',
    quote: '疏影横斜水清浅，\n暗香浮动月黄昏。', credit: '林逋《山园小梅》',
    history: '《咸淳临安志》载林逋结庐孤山。《梦溪笔谈》记他常泛舟，家中养鹤，童子以放鹤报客。约1020年为其居孤山时期的取景年份。',
    staging: '赏梅与飞鹤合为一幕。童子开笼、林逋观鹤，支线可从童子身边重看报客的经过。',
    sources: [['《咸淳临安志》卷六十五', 'https://ctext.org/wiki.pl?chapter=589827&if=gb'], ['沈括《梦溪笔谈》卷十〈人事二〉', 'https://www.wenlinshe.com/tw/chapter/zhuzibaijia/meng-xi-bi-tan/juan-shi-ren-shi-er.html'], ['林逋《山园小梅》', 'https://zh.wikisource.org/zh-hant/山園小梅_(林逋)']],
    position: [-11.9, .88, -18.4], view: [-4.9, 2.45, -13.2], facing: .78,
  },
  {
    id: 'causeway', date: '1090', era: '北宋', reign: '元祐五年', title: '一堤初筑',
    ...visitMetadata('北宋 · 苏堤北岸 · 开湖筑堤', 'song_sushi'),
    person: '苏轼', place: '苏堤北岸 · 筑堤工地', theme: 'mist', voice: '一抔葑泥，堆成南北长堤。', caption: '苏轼和舟工站在北岸，沿湖面察看将要筑起的堤线。',
    quote: '杭州之有西湖，\n如人之有眉目。', credit: '苏轼《乞开杭州西湖状》',
    history: '元祐五年，苏轼上奏请疏浚西湖。《宋史》记载取葑田堆于湖中，筑长堤沟通南北，成为后来所称的苏堤。',
    staging: '从北岸见证运泥、堤身合拢和六处留孔通航。分段次序和施工细节为场景演绎，年份以奏状纪年为锚。',
    sources: [suMemorial, songHistory, ['《读史方舆纪要》卷九十', 'https://zh.wikisource.org/zh-hans/讀史方輿紀要/卷九十']],
    position: [-26.4, .57, -23.55], view: [-20.8, 2.53, -19.3], boat: [-25.05,-22.57,-.49],
  },
  {
    id: 'survey', date: '1508', era: '明', reign: '正德三年', title: '重开西湖',
    ...visitMetadata('明 · 西里湖 · 清淤筑杨堤'),
    person: '杨孟瑛', place: '西里湖 · 杨堤初筑', theme: 'amber', voice: '归田为水，重新见湖。', caption: '杨孟瑛持图踏勘，船工把挖出的湖泥向西运送。',
    quote: '正德三年，郡守杨孟瑛锐情恢拓，力排群议。', credit: '《古今图书集成》〈西湖水利〉',
    history: '杭州知府杨孟瑛推动疏浚西湖，清退湖中葑田。《西湖志纂》引《西湖游览志》，记疏湖后在苏堤以西筑杨堤。',
    staging: '岸边踏勘、指图与运泥为演绎。画面采用明代土堤的示意形态，今天的杨公堤道路和复建桥段归入今景。',
    sources: [['《古今图书集成》西湖水利条', 'https://zh.wikisource.org/zh-hans/欽定古今圖書集成/方輿彙編/職方典/第0936卷'], ['《西湖志纂》卷四 · 杨堤条', 'https://upload.wikimedia.org/wikipedia/commons/4/4d/NLC403-312001080005-22988_西湖志纂_清乾隆23年%281758%29_卷四.pdf#page=31'], ['杭州政协文史 · 漫谈杨公堤', 'https://www.hzzx.gov.cn/xh/zxzy/content/2010-10/26/content_5048811.htm']],
    position: [-40.8, .58, 6.9], view: [-35.2, 2.44, 11.6], boat: [-39.31,6.53,-.45], facing: .69,
  },
  {
    id: 'snow', date: '1632', era: '明', reign: '崇祯五年 冬', title: '湖心看雪',
    ...visitMetadata('明 · 外西湖岸 · 夜看湖心亭雪'),
    person: '张岱', place: '外西湖岸 · 遥望湖心亭', theme: 'snow', voice: '长堤一痕，湖心亭一点。', caption: '张岱裹着毳衣，和舟子在岸边望向雪中的湖心亭。',
    quote: '天与云、与山、与水，\n上下一白。', credit: '张岱《陶庵梦忆》〈湖心亭看雪〉',
    history: '张岱自记崇祯五年十二月，大雪三日后乘小舟往湖心亭。湖心亭在1552年始建，1600年改建清喜阁，早于这次夜游。',
    staging: '以崇祯五年的起始公历年标记章节，原文十二月为农历。张岱与舟子常驻岸边，泊在岸外的小舟借鉴江南乌篷船的翘首、木船身与竹篾弧篷。',
    sources: [snowRecord,islandRecords,wupeng],
    position: [17.55, .27, 17.5], view: [23.9, 2.15, 20.5], boat: [16.84,17.68,-.35], facing: -.98,
  },
  {
    id: 'rubble', date: '1924', era: '民国', reign: '民国十三年 · 塔圮之后', title: '塔倒经存',
    ...visitMetadata('民国 · 雷峰塔遗址 · 塔倒经存'),
    person: '陈曾寿', place: '雷峰塔遗址', theme: 'mist', voice: '塔影已去，文字尚在。', caption: '陈曾寿在塔基旁捧起一卷旧经。',
    quote: '', credit: '',
    history: '1924年雷峰塔倒塌，塔砖中的经卷散出。上海博物馆记诗人陈曾寿当时居杭州，觅得数卷，后来围绕塔与经卷题画、邀友人题跋。',
    staging: '陈曾寿在遗址旁展开经卷是演绎。馆藏资料记他得到经卷，具体取得地点未载。',
    sources: [leifeng, ['上海博物馆藏 · 吴越王雷峰塔经卷', 'https://www.shanghaimuseum.net/mu/frontend/pg/article/id/CI00162284']],
    position: [5.63, .78, 30], view: [-1.01, 2.3, 23.02],
  },
  {
    id: 'today', date: '今', era: '当代', reign: '今景 · 2011年列入世界遗产', title: '今人同游',
    ...visitMetadata('当代 · 西湖 · 今人同游'),
    person: '湖上游人', place: '西湖 · 今景', theme: 'spring', voice: '湖光仍在，轮到你来。', caption: '一位游人停步望湖，与你看见同一片山水。',
    quote: '', credit: '',
    history: '新雷峰塔2002年建成，覆盖和保护旧塔遗址。杨公堤一带2003年整治并开放。2011年杭州西湖文化景观列入《世界遗产名录》。',
    staging: '今景取世界遗产图的相对位置和轮廓，以水墨表现湖山与重点文物。导览中的游客为虚构人物。',
    sources: [['UNESCO · 杭州西湖文化景观', 'https://whc.unesco.org/en/list/1334/'], ['UNESCO · 遗产地地图', 'https://whc.unesco.org/en/documents/200246'], ['杭州政协 · 雷峰塔重生记', 'https://www.hzzx.gov.cn/cshz/content/2024-09/26/content_8792870_0.htm'], ['2003年杨公堤景区开放报道', 'https://zjnews.zjol.com.cn/system/2003/10/01/001985907.shtml']],
    position: [20, .11, 28.41], view: [21.8, 1.5, 29.06],
  },
];

// OpenStreetMap contributors, ODbL 1.0. Hand-simplified reference positions
// in a local coordinate system with east +x and south +z.
export const geography = {
  lake: [[-38,-23],[-28,-23],[-20,-24],[-15,-29],[-4,-34],[5,-42],[11,-43],[19,-45],[25,-46],[28,-40],[31,-30],[36,-22],[37,-19],[32,-16],[30,-12],[29,-7],[27,-3],[24,1],[20,4],[17,9],[17,15],[17.5,22],[19,28],[18,34],[14,36],[10,30],[7.1,24],[4.6,26],[3.1,29],[-2.7,30],[-2.6,33],[-.1,36],[-5.4,38],[-11,40],[-19,44],[-25,44],[-28,37],[-30,33],[-28,27],[-27,23],[-24,19],[-23,14],[-23,11],[-27,8],[-31,9],[-34,11],[-40,11],[-40,3],[-38,-6],[-39,-12]],
  bai: [[-4.7,-22.45],[-2.1,-24.46],[1.2,-29.08],[4.4,-33.55],[8.2,-38.44],[12.6,-42.1]],
  su: [[-26.99,-25.73], ...modernPaths.su, [-5.64,40.57]],
  yang: [[-35.9,-25.2],[-34.25,-15.5],[-32.5,-5.4],[-30.3,3.4],[-31.55,11.1],[-34.6,18],[-29.5,26.4],[-23.2,33.4],[-19.3,43.3]],
  yangModern: [[-37.5,-25],[-36.6,-13.1],[-35.6,-3.4],[-34.6,4.4],[-32.9,8.5],[-39.9,14.1],[-38.1,21.3],[-34.1,25.8],[-26.1,28.4],[-22.7,33.1],[-19.6,43.8]],
  gushan: [-11.5,-22.7,7.65,4.55],
  center: [-5.55,-7.62,1.46,1.21],
  xiaoying: [-4.05,12.35,3.45,3.57],
  yuan: [-12.35,-8.3,1.12,1.03],
  leifeng: [6.8,31.6],
  baochu: [3.5,-47.53],
};

export const shoreLandmarks = [
  { id:'moon', name:'平湖秋月', position:[-4.91,-21.22], view:[.42,1], since:1699,
    note:'孤山南麓东端。清康熙年间形成临湖水院，御书楼作两层三开间重檐歇山式，东侧设碑亭。', url:'https://z.hangzhou.com.cn/011xhsy/content/2011-06/21/content_3773065.htm' },
  { id:'broken', name:'断桥残雪碑亭', position:[12.71,-42.50], view:[.12,1], since:1702,
    note:'北岸断桥桥头，1702年勒碑。碑亭为六角攒尖顶，通高约4.6米，亭侧配“云水光中”水榭。', url:'https://z.hangzhou.com.cn/011xhsy/content/2011-06/21/content_3773072.htm' },
  { id:'su-stele', name:'苏堤春晓碑亭', position:[-20.02,1.13], view:[-1,0], since:1699,
    note:'压堤桥南约21米的堤西缘。亭为四角攒尖顶，通高约4.8米。', url:'https://z.hangzhou.com.cn/011xhsy/content/2011-06/21/content_3772923.htm' },
  { id:'jixian', name:'集贤亭', position:[19.92,4.31], view:[-1,-.5], since:2013,
    note:'湖滨一公园临水处，六柱双重檐歇山式。当前亭身以2013年复建形态为参照。', url:'https://zjnews.zjol.com.cn/system/2013/03/09/019197360.shtml' },
  { id:'xiying', name:'夕影亭 · 双投桥', position:[8.93,25.67], view:[0,-1], since:2002,
    note:'长桥公园岸外，2002年建，八柱重檐攒尖式木亭，亭与岸之间有双投桥。', url:'https://hznews.hangzhou.com.cn/chengshi/content/2025-02/25/content_8867658.htm' },
];

export function shoreLandmarksAt(chapterId) {
  if (chapterId === 'today') return shoreLandmarks;
  if (chapterId === 'rubble') return shoreLandmarks.filter(site=>site.since<=1924);
  return [];
}

export const spatialSources = [
  ['UNESCO · 杭州西湖世界遗产地图', 'https://whc.unesco.org/en/list/1334/maps/'],
  ['OpenStreetMap · 现代湖岸与各地标方位', 'https://www.openstreetmap.org/#map=14/30.246/120.143'],
  ['杭州市生态环境局 · 杭州的生物多样性保护（西湖湖面面积）', 'https://epb.hangzhou.gov.cn/module/download/downfile.jsp?classid=0&filename=f5180062ad554501bba9d2ce49cba4d1.pdf#page=9'],
  ['AWS 开放数据 · Mapzen Terrain Tiles', 'https://registry.opendata.aws/terrain-tiles/'],
  ['Copernicus · GLO-30 高程与数据许可', 'https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM'],
  ['浙江在线 · 西湖十景实地摄影对照', 'https://zjnews.zjol.com.cn/zjnews/hznews/201910/t20191007_11143839.shtml'],
  ['西湖申遗文本 · 环湖山形、天际线与实景照片', 'https://whc.unesco.org/uploads/nominations/1334.pdf#page=57'],
  ['浙江政务网 · 西湖山地植被调查', 'https://zjjcmspublic.oss-cn-hangzhou-zwynet-d01-a.internet.cloud.zj.gov.cn/jcms_files/jcms1/web3249/site/attach/0/ba90badd16c54e629759afca4baab74b.pdf#page=136'],
  ['西湖景区 · 水鸟观察图录与记录', 'https://hznews.hangzhou.com.cn/wghz/content/2024-05/29/content_8736641.htm'],
  ['国家林业和草原局 · 西湖赤腹松鼠调查', 'https://www.forestry.gov.cn/c/www/ztq/63065.jhtml'],
  ['上海博物馆藏 · 《西湖图卷》与沈周“湖山佳处”引首', 'https://www.shanghaimuseum.net/mu/frontend/pg/article/id/CI00001004'],
];

export const portraitNotes = {
  wells: {
    detail: '参考唐代文官俑的冠带与宽袖，按李泌任杭州刺史时的年龄绘制。眉眼以水墨人物画演绎。',
    sources: [['中国国家博物馆藏 · 三彩釉陶文官俑', 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202111/t20211116_252266.shtml']],
  },
  spring: {
    detail: '《香山居士写真诗》自述壮年与晚年的两次写真。杭州任上约五十出头，采用略见灰鬓的中年面貌。传世《香山高会图》提供后世画中的文人形象。',
    sources: [['白居易《香山居士写真诗并序》', 'https://www.shidianguji.com/book/SBCK161/chapter/SBCK161_3382'], ['国立故宫博物院藏 · 宋人《香山高会图》', 'https://digitalarchive.npm.gov.tw/Collection/Detail/14143?dep=P']],
  },
  relic: {
    detail: '以五代后期吴越君主为造型依据，持卷动作取意于钱俶刊经供养。面容采用配合服制和年龄的艺术推想。',
    sources: [[leifeng[0], leifeng[1]]],
  },
  plum: {
    detail: '借鉴林玉山1934年《林和靖》的文人头巾、理须和仰望梅花姿态。它是近代画家对孤山隐士形象的处理。',
    sources: [['国立台湾美术馆藏 · 林玉山《林和靖》', 'https://tcmb.culture.tw/zh-tw/detail?id=12000020012&indexCode=MOCCOLLECTIONS']],
  },
  causeway: {
    detail: '眉眼、微凹面颊和须形参考国博藏清代濮森摹《苏轼像》。1090年在任场景采用宋代官服式样。清代摹本是后世传像。',
    sources: [['《中国国家博物馆馆刊》 · 濮森摹《苏轼像》考释', 'https://m.thepaper.cn/newsDetail_forward_33124931'], ['故宫博物院 · 苏东坡肖像的生成与传播', 'https://img.dpm.org.cn/Uploads/file/2026/03/27/1774599469ZQAjCtxHa218985.pdf']],
  },
  survey: {
    detail: '知府身份参考地方志，服装参考明代官服。眉眼和须形按角色年龄与水墨风格演绎。',
    sources: [['故宫博物院 · 明代官员补服研究', 'https://www.dpm.org.cn/journal/372848.html?_list=1']],
  },
  snow: {
    detail: '毛衣和袖口取自文中所记毳衣。面容按崇祯五年时的成年文人形象演绎。',
    sources: [['张岱《湖心亭看雪》', 'https://zh.wikisource.org/zh/湖心亭看雪']],
  },
  rubble: {
    detail: '长衫、布帽和眼镜属于民国文人造型演绎。陈曾寿的面部细节按水墨画处理。',
    sources: [['上海博物馆藏 · 吴越王雷峰塔经卷及陈曾寿题画', 'https://www.shanghaimuseum.net/mu/frontend/pg/article/id/CI00162284']],
  },
  today: { detail: '当代湖畔游人为虚构人物，采用日常服装与小挎包。' },
};

export const fabricNotes = [
  {
    title: '唐以前 · 明圣湖',
    detail: '《西湖游览志》沿用“明圣湖”旧称，援引《水经注》。地方文献也对古明圣湖与今西湖的对应提出异说。前唐湖岸难以据此定线，首个展演取史料较明确的唐代六井。',
    sources: [['田汝成《西湖游览志》卷一', 'https://ctext.org/wiki.pl?chapter=185349&if=gb'], ['《定乡小识》卷七至十二', 'https://ctext.org/wiki.pl?chapter=245075&if=gb']],
  },
  {
    title: '白沙堤、白公堤与断桥',
    detail: '白居易诗里的是白沙堤。白居易主持的白公堤属于湖岸水利工程，和今天的白堤是两处。今天所见断桥的缓坡拱形来自1921年改建，放入民国及今景。较早章节以白沙堤线位示意。',
    sources: [['白居易《钱塘湖春行》', 'https://zh.wikisource.org/zh/錢塘湖春行'], ['杭州网 · 白堤、白公堤与断桥', 'https://pic.hangzhou.com.cn/hzyx/content/content_8705449_0.html']],
  },
  {
    title: '苏堤与杨堤',
    detail: '苏堤随1090年工程从水面上形成。堤线沿今天的六处水口延伸，两端接上南北岸。',
    sources: [songHistory,['杭州发布 · 苏堤六桥测量资料','https://m.thepaper.cn/newsDetail_forward_19443734'],['杭州 · 苏堤春晓申遗资料','https://z.hangzhou.com.cn/011xhsy/content/2011-06/21/content_3772923.htm'],['杭州网 · 景行古桥与杨堤旧址', 'https://pic.hangzhou.com.cn/hzyx/content/content_8744674_0.html'],['2003年西湖综合保护工程开放报道', 'https://zjnews.zjol.com.cn/system/2003/10/01/001985907.shtml']],
  },
  {
    title: '雷峰塔与保俶塔',
    detail: '雷峰塔随章节依次呈现吴越七层塔、南宋重修后五层塔、张岱时代的残存砖心、1924年倒塌后的遗址、2002年重建的新塔。保俶塔采用吴越初塔、北宋重建后七级塔、1933年修复后的现塔三种示意。',
    sources: [leifeng, ['杭州政协 · 雷峰塔重生记', 'https://www.hzzx.gov.cn/cshz/content/2024-09/26/content_8792870_0.htm'], ['杭州文旅 · 保俶塔历代修葺', 'https://hzwwx.hangzhou.com.cn/2020rwwhql/detail2.php?id=72&keyword=&scrollheight=20032&type=2']],
  },
  {
    title: '湖心亭、小瀛洲与阮公墩',
    detail: '湖心亭从1552年始建，1600年改建清喜阁。张岱篇按明代阁形示意，1924年篇采用仅存少量旧屋的状态，现亭按1953年重修后的重檐造型示意。小瀛洲使用明万历年间形成的园林轮廓及后期石塔。阮公墩1800年由阮元疏湖堆成。',
    sources: [islandRecords, ['杭州 · 湖心亭石牌坊修缮方案 · 沿革', 'https://zjjcmspublic.oss-cn-hangzhou-zwynet-d01-a.internet.cloud.zj.gov.cn/jcms_files/jcms1/web3174/site/attach/0/969fa1a028dd4341b3ba40d9c094c1dc.pdf#page=6'], ['胡祥翰《西湖新志》电子本', 'https://ctext.org/wiki.pl?chapter=1776465&if=en&remap=gb'], ['人民网浙江 · 杭州亭台沿革', 'https://zj.people.com.cn/GB/187016/347759/index.html']],
  },
];

export function landmarksAt(id) {
  const index = chapters.findIndex(chapter => chapter.id === id);
  if (index < 0) throw new RangeError(`Unknown chapter: ${id}`);
  return {
    modern: index === chapters.length-1,
    bai: index >= 1 ? (index >= 7 ? 'modern-bridge' : 'sand') : null,
    su: index === 4 ? 'building' : index > 4 ? 'complete' : null,
    yang: index === 5 ? 'building' : index === 6 ? 'historic' : index === 7 ? 'trace' : index === 8 ? 'restored' : null,
    leifeng: [null, null, 'early', 'early', 'early', 'song-rebuilt', 'brick-core', 'ruins', 'modern'][index],
    baochu: index < 2 ? null : index === 2 ? 'early' : index < 8 ? 'historic' : 'restored',
    center: index >= 6 ? ['ming', 'decline', 'restored'][index - 6] : null,
    xiaoying: index >= 6,
    yuan: index >= 7,
  };
}
