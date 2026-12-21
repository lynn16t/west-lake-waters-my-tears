import { visitMetadata } from './history.js';
import { tenScenes, westLakePoint } from './modern-sites.js';
import { jingciGuests } from './modern-plans.js';
import { meters } from './world.js';

const prefecture='https://www.shidianguji.com/book/CADAL02086000/chapter/1lct1e3p1yasu';
const records='https://www.shidianguji.com/zh/book/SK1052/chapter/1laoynofp4svz';
const petition='https://zh.wikisource.org/wiki/乞開杭州西湖狀';
const temple='https://www.edb.gov.hk/attachment/tc/curriculum-development/kla/chi-edu/resources/primary/lang/pdp/20250411_PDF.pdf#page=13';
const inscription='https://z.hangzhou.com.cn/011xhsy/content/2011-06/21/content_3773098.htm';
const yuanLake='https://zh.wikisource.org/zh/西湖雜記_(袁宏道)';
export const fieldPhotos='https://zjnews.zjol.com.cn/zjnews/hznews/201910/t20191007_11143839.shtml';
export const amapFishPark='https://ditu.amap.com/place/B023B0ACME';
export const amapLeifeng='https://ditu.amap.com/place/B023B09LKR';

const recordedPoem=(name,note)=>({
  ...visitMetadata('清 · ' + name + ' · 乾隆题咏'),
  person:'弘历',title:'《题西湖十景》· ' + name,note,url:prefecture,
});
export const scenicStories = {
  'su-stele':{person:'苏轼',title:'《乞开杭州西湖状》',quote:'杭州之有西湖，如人之有眉目，盖不可废也。',
    ...visitMetadata('北宋 · 苏堤春晓 · 上疏请开西湖'),
    note:'奏状陈述疏浚的理由，筑堤的位置在今天的苏堤一线。南宋时才有“苏堤春晓”题名。',url:petition,chapter:'causeway'},
  lotus:recordedPoem('曲院风荷','乾隆按“曲院风荷”题景作诗。杨万里的荷花诗题写的是晓出净慈寺，游览中在净慈寺讲述那场送别。'),
  moon:{person:'苏轼',title:'《腊日游孤山访惠勤惠思二僧》',quote:'天欲雪，云满湖，楼台明灭山有无。',
    ...visitMetadata('北宋 · 孤山东端 · 腊日访僧'),
    note:'苏轼在诗中明确写游孤山访僧。平湖秋月御书楼与水院是后世形成的景观，此处借相邻的孤山讲诗。',url:'https://zh.wikisource.org/zh/臘日遊孤山訪惠勤惠思二僧',chapter:'plum'},
  broken:{person:'白居易',title:'《钱塘湖春行》',quote:'最爱湖东行不足，绿杨阴里白沙堤。',
    ...visitMetadata('唐 · 断桥 · 诗咏白沙堤'),
    note:'诗中的白沙堤对应今天白堤一带。白居易句中写的是春行，断桥今式石桥与“断桥残雪”题景各有后来的沿革。',url:'https://zh.wikisource.org/zh/錢塘湖春行',chapter:'spring'},
  fish:{person:'弘历',title:'乾隆十六年 · 花港题诗',quote:'花家山下流花港，花著鱼身鱼嘬花。',
    ...visitMetadata('清 · 花港观鱼 · 乾隆南巡题诗'),
    note:'《西湖志纂》记录乾隆十六年春的题诗。展演设在如今题景院落的鱼池旁，观鱼与展卷取意自诗。今日公园另有后建的红鱼池。',url:records,context:inscription,guest:'qianlong'},
  willow:recordedPoem('柳浪闻莺','御制诗收录于《杭州府志》。此景由南宋聚景园一带的旧景演变而来，今景沿东岸柳林取景。'),
  pools:{person:'苏轼',title:'《乞开杭州西湖状》与后世三塔',
    ...visitMetadata('北宋 · 三潭印月 · 立界护湖'),
    note:'苏轼疏浚时设界防止侵湖种植。宋代标志塔废毁后，明代形成今天石塔与小瀛洲相映的格局。',url:'https://z.hangzhou.com.cn/011xhsy/content/2011-06/21/content_3773112.htm',chapter:'causeway'},
  peaks:recordedPoem('双峰插云','此处在洪春桥题景点借望南高峰、北高峰，诗题记录其题咏，登山路径和当日位置未据此推定。'),
  'leifeng-view':{person:'陈曾寿',title:'题雷峰塔经卷',
    ...visitMetadata('民国 · 雷峰夕照 · 题画记经'),
    note:'光景跨两层时间。现在眼前的是复建雷峰塔，陈曾寿的文字见于旧塔倒塌后所出的经卷题画。',url:'https://www.shanghaimuseum.net/mu/frontend/pg/article/id/CI00162284',chapter:'rubble'},
  jingci:{person:'杨万里',title:'《晓出净慈寺送林子方二首》',quote:'接天莲叶无穷碧，映日荷花别样红。',
    ...visitMetadata('南宋 · 净慈寺 · 晓送林子方'),
    note:'诗题直接点明净慈寺和送别对象。前一首也写了出寺后的行路，展演以揖别呈现这段记载，建筑采用现在的寺院格局。',url:temple,guest:'yang-wanli'},
};

const fish=westLakePoint(30.234369,120.137386);
const [yangWanli,yuanJingci]=jingciGuests;
const [moonX,moonZ]=tenScenes.find(site=>site.id==='moon').position;
const atMoonTerrace=(x,z)=>({position:[moonX+meters(x),0,moonZ+meters(z)],terrace:true});
const localEvent=(site,person,portrait,action,title,duration,beats,appearance)=>({
  id:`scene-${site}`,site,person,portrait,action,title,duration,beats,staged:true,...appearance,
});
export const scenicGuests = [
  {
    id:'scene-su-stele',site:'su-stele',person:'苏轼',era:'北宋',portrait:'causeway',
    title:'碑前读开湖状',action:'visit',duration:10,
    source:{title:scenicStories['su-stele'].title,url:petition,quote:scenicStories['su-stele'].quote,
      note:'借今景碑亭读苏轼的奏状。碑亭建于后世，北宋的筑堤工地在主线中呈现。'},
    beats:[[0,'苏轼指向堤外的湖面，念起当年写给朝廷的奏状。'],
      [3.2,scenicStories['su-stele'].quote],[6.8,'桥下，一道水波从堤这边漾到了那边。']],
  },
  localEvent('lotus','荷塘园丁','ming-worker','lotus','园丁理荷',8,[
    [0,'康熙题名碑和历代栽荷见于曲院风荷的景观记载。'],
    [2,'园丁俯身，从池边拣去一片折倒的荷叶。'],
    [4.8,'他举叶看风，荷叶随夏风伏下又抬起。'],
  ],{wash:0xccbd91}),
  localEvent('moon','水院游人','yang-wanli','moon','倚栏候月',8,[
    [0,'平湖秋月的水院与平台临湖，供人赏月。'],
    [2,'游人倚栏举手，循着水面光色抬头。'],
    [5,'一轮月从湖上的薄云间显出。'],
  ],{...atMoonTerrace(8.45,8.0),wash:0xb9d4bd,flip:true}),
  localEvent('broken','白堤行人','snow-boatman','snow','驻足看雪',8,[
    [0,'白堤和断桥相接，积雪和向阳处雪消的差异是题景的一部分。'],
    [2,'行人在桥头收住脚步，伸手接雪。'],
    [5,'他拂去衣袖上的雪，望向石桥的向阳一侧。'],
  ],{wash:0xb6c4d3}),
  {id:'qianlong',person:'乾隆（弘历）',site:'fish',title:'弘历观鱼题诗',era:'清',date:'1751',place:'花港观鱼',position:[fish[0],0,fish[1]],view:[fish[0]+.40,0,fish[1]+.20],
    duration:8.5,beats:[[0,'乾隆十六年春，《西湖志纂》记下了这一首花港题诗。'],[2.3,'游鱼间有花影。他低头望向池面。'],[5.0,'花家山下流花港，花著鱼身鱼嘬花。']]},
  localEvent('willow','柳岸游人','yang-wanli','willow','停步闻莺',8,[
    [0,'柳岸的树影与莺声，一同构成“柳浪闻莺”题景。'],
    [1.8,'游人偏头侧耳，抬手指向柳枝。'],
    [4.4,'鸟从树梢掠过，飞向湖边的另一丛柳。'],
  ],{wash:0xd0b18f}),
  localEvent('pools','掌灯人','snow-boatman','lantern','举灯映月',9,[
    [0,'今日岛南的三座石塔为明代所建。'],
    [2,'掌灯人双手提灯，借岸上灯火示意旧时赏月的方式。'],
    [4.8,'塔孔透出点点灯光，和月色一起落在湖上。'],
  ],{wash:0xc6a69e,flip:true}),
  localEvent('peaks','洪春桥游客','yang-wanli','peaks','指看双峰',8,[
    [0,'洪春桥是题景点，南、北高峰是远处借来的景。'],
    [1.9,'游客在碑旁展卷，比对卷中的峰形。'],
    [4.6,'他抬手指向山脊，薄雾从两峰之间经过。'],
  ],{wash:0xaabecf,flip:true}),
  localEvent('leifeng-view','夕照山游人','yang-wanli','sunset','隔湖送夕阳',8.5,[
    [0,'夕照山上的雷峰塔毁于1924年，2002年复建。'],
    [2.1,'游人抬袖遮光，回身向塔。'],
    [4.7,'晚霞落在塔檐，隔水仍能看清塔影。'],
  ],{wash:0xc4b090}),
  {id:'yang-wanli',person:'杨万里',site:'jingci',title:'晓出净慈送林子方',era:'南宋',date:'南宋',place:'净慈寺',position:[yangWanli[0],0,yangWanli[1]],
    duration:7.5,beats:[[0,'《晓出净慈寺送林子方》记下一个六月清晨。'],[2.4,'从净慈寺出发，诗人揖别将行的林子方。'],[4.65,'接天莲叶无穷碧，映日荷花别样红。']]},
  {
    id:'yuan-causeway',site:'su-stele',person:'袁宏道',era:'明',portrait:'survey',action:'petals',
    title:'雨后再游六桥',duration:8,wash:0xd9bd8e,
    source:{title:'《雨后游六桥记》',url:`${yuanLake}#雨後遊六橋記`,note:'袁宏道记寒食后一场雨，自己与友人到苏堤第三桥，遇到载茶的僧人。展演借今天的堤岸回望这次春游。'},
    beats:[[0,'寒食后雨，袁宏道和友人趁初晴到苏堤第三桥。'],[2.7,'他俯身看雨打下来的桃花，掬起几片花瓣。'],[5.4,'载茶的小艇从花间出来。一行人喝茶后泛舟归去。']],
  },
  {
    id:'bai-gushan',site:'moon',person:'白居易',era:'唐',portrait:'wells',action:'rain',
    ...atMoonTerrace(-4.45,6.55),
    title:'孤山寺避雨',duration:8,wash:0xadc3d5,
    source:{title:'《孤山寺遇雨》',url:'https://zh.wikisource.org/zh-hans/孤山寺遇雨',quote:'拂波云色重，洒叶雨声繁。',note:'白居易写在孤山寺遇雨，甚至想把舟留在寺门度夜。今景从孤山东端借叙，孤山寺和后世平湖秋月的楼台分属不同时期。'},
    beats:[[0,'白居易在孤山寺遇雨，隔着湖水望向北岸。'],[2.6,'他抬袖避雨，看风起时一片荷叶翻过来。'],[5.0,'拂波云色重，洒叶雨声繁。']],
  },
  {
    id:'lin-gushan',site:'moon',person:'林逋',era:'北宋',portrait:'plum',action:'tea',
    ...atMoonTerrace(-9.4,7.45),
    title:'孤山结庐',duration:8,wash:0xacbaab,
    source:{title:'《宋史》卷四五七·林逋传',url:'https://zh.wikisource.org/wiki/宋史/卷457#林逋',quote:'結廬西湖之孤山。',note:'《宋史》记载林逋归杭州后结庐孤山。此处从孤山东端演绎他的山居日常。'},
    beats:[[0,'《宋史》记林逋归杭州后，在西湖孤山结庐。'],[2.5,'他拂去衣袖上的枝屑，慢慢捧起茶盏。'],[5.1,'隔水向北，城郭和湖山各在一边。']],
  },
  {
    id:'su-gushan',site:'moon',person:'苏轼',era:'北宋',portrait:'causeway',action:'overcast',
    ...atMoonTerrace(2.85,8.85),
    title:'腊日访孤山二僧',duration:8,wash:0xb5c3d8,
    source:{title:'《腊日游孤山访惠勤惠思二僧》',url:'https://zh.wikisource.org/zh/臘日遊孤山訪惠勤惠思二僧',quote:'天欲雪，云满湖，楼台明灭山有无。',note:'诗从孤山访僧写到出山回望，还提及追摹林逋。林逋卒于1028年，苏轼生于1037年。'},
    beats:[[0,'苏轼腊日到孤山探访惠勤与惠思。'],[2.6,'他从寺中折回，拢袖回望湖上的云和山。'],[5.0,'天欲雪，云满湖，楼台明灭山有无。']],
  },
  {
    id:'zhang-broken',site:'broken',person:'张祜',era:'唐',portrait:'wells',action:'listen',
    title:'循诗听孤山晚钟',duration:8,wash:0xd8c6a0,
    source:{title:'《全唐诗》卷五一〇·题杭州孤山寺',url:'https://ctext.org/text.pl?if=gb&node=208263',note:'诗写孤山寺环境，并提到断桥、落花与晚钟。这里用今天的白堤东端作取景参照，唐代诗中桥梁的确切位置和形制仍有考辨空间。'},
    beats:[[0,'张祜在《题杭州孤山寺》中写到一径入湖、桥边青苔。'],[2.5,'他抬手静听，念及山寺的钟声。'],[5.0,'诗里从桥转到空院落花，最后写入林的晚钟。']],
  },
  {
    id:'lu-fish',site:'fish',person:'卢允升',era:'南宋',portrait:'yang-wanli',action:'inlet',
    title:'卢园引水养鱼',duration:8,wash:0xb3cbaf,
    source:{title:'《西湖志》卷首图上·花港观鱼',url:'https://www.shidianguji.com/book/HY0230/chapter/1kasejy5txyxm',note:'旧志载卢园凿池筑石，引湖水养鱼。南宋卢园在望山桥以西的花家山一带，花港题景在清代迁建；眼前鱼池用于讲述两段沿革。'},
    beats:[[0,'南宋的花港观鱼起于望山桥以西的卢园。'],[2.6,'卢允升俯看池口，举手示意引水的方向。'],[5.1,'《西湖志》记下了引湖水、蓄养多种鱼的园景。']],
  },
  {
    id:'xiaozong-willow',site:'willow',person:'宋孝宗',era:'南宋',portrait:'causeway',action:'tea',
    title:'聚景园奉亲',duration:8,wash:0xcbbba7,
    source:{title:'《武林旧事》卷七·乾淳奉亲',url:'https://www.shidianguji.com/book/NGJ892411999012515120164/chapter/1lmub9zc4e78z',note:'周密记淳熙六年，孝宗奉太上皇等往聚景园游赏，亲捧玉酒船上寿。此事由今柳浪闻莺所在的旧园一带引出。'},
    beats:[[0,'淳熙六年（1179），宋孝宗奉太上皇等游聚景园。'],[2.7,'孝宗双手奉盏，席间向长辈祝寿。'],[5.0,'《武林旧事》记着这次春游的仪节。']],
  },
  {
    id:'yuan-jingci',site:'jingci',person:'袁宏道',era:'明',portrait:'survey',action:'visit',
    position:[yuanJingci[0],0,yuanJingci[1]],
    title:'傍晚渡湖访净寺',duration:8,wash:0xd4c39d,
    source:{title:'《初至西湖记》',url:`${yuanLake}#初至西湖記`,quote:'晚同子公渡淨寺，覓阿賓舊住僧房。',note:'袁宏道记万历丁酉（1597）二月十四日初游西湖。傍晚与子公过湖到净慈寺，找阿宾旧住的僧房。'},
    beats:[[0,'万历二十五年，袁宏道初到西湖，傍晚与子公渡湖。'],[2.5,'他在净慈寺前停步，拱手探问阿宾旧住的僧房。'],[5.0,'随后他由苏堤六桥、岳坟一带返回。']],
  },
  {
    id:'qian-leifeng',site:'leifeng-view',person:'钱俶',era:'吴越',portrait:'relic',
    title:'遥指旧塔基',action:'visit',duration:9,wash:0xd0b7a6,
    source:{title:'雷峰塔遗址与出土经卷',url:'https://wbdl.hzwbzx.cn/house?id=85',note:'杭州文保导览记载雷峰塔由吴越国王钱弘俶兴建。今景借复建塔回望旧塔基。'},
    beats:[[0,'钱俶在夕照山前停步，抬手指向塔下。'],[3,'吴越时，他下令在这里建塔藏经。'],[6,'如今，旧塔的遗址仍保存在新塔下。']],
  },
  {
    id:'yin-leifeng',site:'leifeng-view',person:'尹廷高',era:'元',portrait:'yang-wanli',action:'sunset',
    title:'展卷读雷峰落照',duration:8,wash:0xc4a493,
    source:{title:'《玉井樵唱》·雷峰落照',url:'https://www.dpm.org.cn/Uploads/File/2019/01/07/u5c330b3a2b6e7.pdf#page=8',quote:'湖上画船归欲尽，孤峰犹带夕阳红。',note:'故宫博物院的研究引录《玉井樵唱》原诗。此处把诗人作为题咏的讲述者，从今景述说元代诗中的浮图、画船和余晖。'},
    beats:[[0,'元代尹廷高留下《雷峰落照》，把塔和归船写进同一首诗。'],[2.6,'他抬袖举目，湖上的游船逐渐收尽。'],[5.0,'湖上画船归欲尽，孤峰犹带夕阳红。']],
  },
].map(guest => {
  const place = guest.place ?? tenScenes.find(site => site.id === guest.site).name;
  return { ...guest, ...visitMetadata([guest.era ?? '当代', place, guest.title].join(' · ')) };
});

export const scenicGuestsBySite = new Map();
for (const guest of scenicGuests) {
  if (!scenicGuestsBySite.has(guest.site)) scenicGuestsBySite.set(guest.site,[]);
  scenicGuestsBySite.get(guest.site).push(guest);
}
