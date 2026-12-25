import { shoreLandmarks, shoreLandmarksAt } from './history.js';

// This local projection is aligned with the existing Mapzen elevation tile frame.
export const westLakePoint = (lat,lon) => [(lon-120.142)/.00043,(30.2455-lat)/.00037];
const inventory = 'https://www.ttbz.org.cn/Home/PdfFileStreamGet/c3QsMTU2MzEy#page=20';
const classic = shoreLandmarks.slice(0,3);
const sourceSite = index => ({...classic[index], url:classic[index].url});
const moonPosition = westLakePoint(30.2542019,120.1416133);
export const moonTerrace = {left:-21.5,right:19,back:-4.7,front:10.3,top:.18};
export const shoreLandings = {
  jixian:[35.325,-20.216], // Water-side edge of the paved Hubin promenade.
  xiying:[19.7065,28.5641], // Long Bridge Park's surveyed lakeside path.
};

export const northPeak = westLakePoint(30.2479298,120.0920867);
export const southPeak = westLakePoint(30.2240207,120.1175872);
export const towerSite = westLakePoint(30.233859,120.145);
export const baochuSite = westLakePoint(30.2633417,120.1433748);
export const lakePavilion = westLakePoint(30.2485652,120.1397171);
export const ruanIsland = westLakePoint(30.2488080,120.1367910);
const stoneMark = westLakePoint(30.2394106,120.139741);
export const poolTowers = [
  stoneMark,
  [stoneMark[0]+1.46,stoneMark[1]+.41],
  [stoneMark[0]+.37,stoneMark[1]+1.49],
];

export const poolsStele = [-3.72,14.78];
export const tenScenes = [
  {...sourceSite(2),name:'苏堤春晓',position:westLakePoint(30.2461187,120.1332642),view:[.64,.77],distance:53,
    note:'压堤桥南侧的御碑亭。由北向南沿现状堤线可见六座石拱桥，堤畔种桃柳。'},
  {id:'lotus',name:'曲院风荷',position:[-30.28,-16.85],view:[.73,-.68],distance:85,height:20,
    composition:{eye:[74,38,-72],target:[12,3,-10],width:118},
    note:'岳湖与荷塘水际的湛碧楼、迎薰阁、波香亭、御碑亭与荷池曲桥，南接金沙堤与玉带桥，北岸近北山街为曲院竹石雅院。',url:'https://z.hangzhou.com.cn/011xhsy/content/2011-06/21/content_3772927.htm'},
  {...sourceSite(0),position:moonPosition,view:[.22,.976],distance:27.3,
    composition:{eye:[6,3.2,26.6],target:[-1.25,2.85,2.7],width:39},
    note:'孤山东端的临水御书楼、月波亭、观月平台与碑亭。'},
  {...sourceSite(1),name:'断桥残雪',position:westLakePoint(30.261531,120.147367),view:[-.55,.84],distance:53,
    note:'白堤东端的单孔石桥，桥头有御碑亭与“云水光中”水榭，两侧可见北里湖和外湖。'},
  {id:'fish',name:'花港观鱼',position:westLakePoint(30.234504,120.137262),view:[.30,1],distance:34,height:8.8,
    composition:{eye:[6.8,14.0,31],target:[2.3,1.55,2.2],width:42},
    note:'小南湖与西里湖之间，从苏堤东入口附近看题景院落的鱼池、石岸、假山和御碑亭。',url:'https://z.hangzhou.com.cn/011xhsy/content/2011-06/21/content_3773098.htm'},
  {id:'willow',name:'柳浪闻莺',position:westLakePoint(30.24610,120.15285),view:[-1,.56],distance:71,
    note:'沿湖柳岸与滨水亭榭，向南接钱王祠。',url:'https://z.hangzhou.com.cn/2021/syjy/content/content_8148543.html'},
  {id:'pools',name:'三潭印月',position:westLakePoint(30.2400516,120.1401848),view:[.20,1],distance:142,height:25,
    note:'小瀛洲外环堤、中轴曲桥和岛南石塔。三座明代石塔呈等边三角形，各相距约62米。',url:'https://z.hangzhou.com.cn/011xhsy/content/2011-06/21/content_3773112.htm'},
  {id:'peaks',name:'双峰插云',position:westLakePoint(30.249925,120.118097),view:[.75,-.58],distance:370,height:89,
    look:[northPeak[0]*.50+southPeak[0]*.50,northPeak[1]*.50+southPeak[1]*.50],targetHeight:170,
    note:'洪春桥畔题景，借景西部北高峰与南高峰。浏览视点略升高，以看清两座山峰及中间的山谷。',url:inventory},
  {id:'leifeng-view',name:'雷峰夕照',position:towerSite,view:[1,-.23],distance:370,height:11,targetHeight:37,
    note:'从长桥水域方向回望夕照山上的塔与亭，按现存2002年复建形态呈现。',url:'https://z.hangzhou.com.cn/2021/syjy/content/content_8115764.html'},
  {id:'jingci',name:'南屏晚钟',position:[5.34,38.76],view:[-.12,-.993],distance:78,height:15,
    note:'南屏山麓净慈寺，放生池在寺门北侧，红墙、钟楼、主殿依地势向南展开。',url:inventory},
];

export const shoreDetails = [
  {...shoreLandmarks[3],position:westLakePoint(30.253142,120.1569882),view:[-1,.45],distance:55},
  {...shoreLandmarks[4],position:westLakePoint(30.2356583,120.1501051),view:[-.58,-.82],distance:50},
  {id:'yue',name:'岳王庙',position:[-27.97,-24.77],view:[-.23,.97],distance:115,height:49,
    composition:{eye:[-45,66,123],target:[-27,12,-13],width:164},
    note:'北山街旁的忠烈祠在东，岳飞与岳云墓园在西，启忠祠在墓园北侧。',url:'https://www.hzarchives.org.cn/info/6769'},
  {id:'qianwang',name:'钱王祠',position:[26.95,.18],view:[-.98,.19],distance:146,height:36,
    composition:{eye:[-166,69,33],target:[-64,5,10],width:144},
    note:'柳浪闻莺东侧，沿湖由五间六柱功德石牌坊进入，经功德门、铜献殿至五王殿。',url:'https://z.hangzhou.com.cn/2020/rwwhql/content/content_7752302.htm'},
  {id:'guozhuang',name:'郭庄',position:westLakePoint(30.245895,120.1275924),view:[1,.22],distance:51,
    composition:{eye:[72,42,14],target:[-8,3,-2],width:92},
    note:'杨公堤东侧“宅园分离、东借西隔”的临水古典园林：南院静必居、水心两宜轩、北池一镜天开及临湖景苏阁、乘风邀月轩、赏心悦目亭。',url:'https://zjjcmspublic.oss-cn-hangzhou-zwynet-d01-a.internet.cloud.zj.gov.cn/jcms_files/jcms1/web2678/site/attach/0/88634ed1db70493b9f6b7d552c3f3829.pdf#page=10'},
  {id:'beishan',name:'北山街 · 秋水山庄',position:westLakePoint(30.257905,120.13816),view:[.12,1],distance:62,height:9,
    composition:{eye:[24,34,58],target:[0,6,-8],width:62},
    note:'北山街临湖民国私家花园别墅，仿怡红院格局，由临街门楼入鱼池假山与东游廊琴台，北侧为背山面湖主楼与东侧轩。',url:'https://ywhz.hangzhou.com.cn/czjq/content/content_6220218.htm'},
  {id:'wenlan',name:'孤山 · 文澜阁',position:westLakePoint(30.253331,120.137855),view:[.15,1],distance:65,height:12,
    composition:{eye:[26,52,74],target:[2,10,-4],width:92},
    note:'孤山南麓清代皇家藏书阁园林：自垂花门、狮象假山、御座房入仙人峰方池与文澜阁主楼，东设御碑亭与太乙分青室，西绕曲廊与叠石趣亭。',url:'https://whc.unesco.org/uploads/nominations/1334.pdf#page=36'},
  {id:'tianxiajing',name:'孤山 · 西湖天下景亭',position:[-11.02,-21.75],view:[0,1],distance:24,height:8,targetHeight:2.2,
    note:'位于中山轴线北端，入口经石阶与中山公园一带相接。'},
];

export const modernSites = [...tenScenes,...shoreDetails];
export const visibleSitesAt = epoch => epoch==='today' ? modernSites : shoreLandmarksAt(epoch);
