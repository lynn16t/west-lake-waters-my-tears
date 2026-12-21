# 西湖留影

## 下载与部署

从 [GitHub Releases](https://github.com/lynn16t/west-lake-waters-my-tears/releases/latest) 下载文件名以 `-site.zip` 结尾的部署包。解压后将包含 `index.html`、`assets/` 和 `draco/` 的目录整体发布到静态服务器。支持网站根目录及子目录，无需在服务器安装 Node.js、Blender 或数据库。

本地预览、GitHub Pages 设置和资源加载排查见 [部署说明](public/DEPLOY.txt)。游戏需要支持 WebGL 2 的浏览器。存档保存在浏览器本地。

从源码生成相同结构的发布包，可用 Node.js 22.19 或更高的 22.x 版本运行

```sh
npm ci
npm run package:site
```

`dist/` 可直接作为静态托管的发布目录。`delivery/` 中会生成带版本号的 ZIP 和 SHA-256 校验文件。

## 游戏介绍

一卷湖山，千年相逢。游戏默认从西湖今景开始，可以在地面附近或高空飞行。七处故事地点对应九个年代场景。

## 本地运行

```sh
npm ci
npm run dev
```

打开本地预览。点击画面接管鼠标，右键停在当前镜头并释放鼠标，Esc 返回飞行。WASD 飞行，空格上升，C 下降，Shift 加速。Q、E 转向，Page Up、Page Down 抬头或低头。触屏可用屏幕按键。 [本地预览](http://127.0.0.1:5173/)

F 或「定位人物」会把镜头移到能看见所选人物的位置，R 或「高空总览」用于从高处看地形。点击画面标记、时间轴或者「导航」里的目的地，可以飞往对应地点。苏堤篇从北岸的开阔水面起步，镜头再拉高，展示土堤延伸与六桥合拢。移动鼠标或按飞行键可随时接管镜头。

苏堤主线中，六桥合拢后到压堤桥打卡，靠近南桥头或北桥头，选择「栽下柳苗 · 重返今景」。柳苗种在离你较近的一侧，随后镜头从北宋叠化到今天同一处的柳荫。这段演绎用两代柳树寄托前人栽树、后人乘凉的心意。点「跳过」或按 Esc 仍会保留植柳位置并回到今景。用「堤成后」和「回到今景」可原地对照，孤山放鹤可另行体验。

人物是常驻岸边的故事讲述者。准星认出人物时会显示名字和进度，短暂注视、左键或 `G` 均可互动。`G` 也可触发近处视野内的人物。演出结束后人物在原地恢复待机姿态，可以重播。

靠近配角时可注视或点击人物印记，也可从场景右侧直接进入支线。「孤山疏影」有童子开笼报客，「一堤初筑」和「重开西湖」有两代舟工，「湖心看雪」有舟子一叹。支线不推进主线的筑堤时序，原文与场景演绎见各章「湖山史料」。

「导航」可选十景和沿岸建筑，或打开历史人物目录。平湖秋月、断桥残雪碑亭和苏堤春晓碑亭依清代沿革入景，现式集贤亭、夕影亭及双投桥进入今景。位置与原始资料见「查看场景考据」。

运行 `npm test` 检查世界比例、地点触发和地标年代规则，运行 `npm run build` 生成 `dist/`。`npm run preview` 可以预览生产构建。3D 场景需要 WebGL 2。

## 九场展演

| 年代 | 人物与史料 | 画面动作 |
| --- | --- | --- |
| 唐 781–784 | 李泌引湖水作六井。 [苏轼《乞开杭州西湖状》](https://zh.wikisource.org/zh-hant/乞開杭州西湖狀) · [杭州政协文史资料](https://www.hzzx.gov.cn/hzzx/content/2010-10/26/content_5138746.htm) | 在湖滨俯身看引水口。城中的六口井通过场景文字交代。 |
| 唐 823–824 | 白居易写白沙堤、绿杨与马蹄，另有湖岸水利工程。 [《钱塘湖春行》](https://zh.wikisource.org/zh/錢塘湖春行) · [《钱塘湖石记》](https://zh.wikisource.org/zh-hans/钱塘湖石记) | 从诗意取材，在白沙堤骑马缓行。 |
| 吴越 977 | 钱俶兴建雷峰塔。出土经卷的乙亥题记对应975年，杭州文保导览以977年系建塔，记初建八面七层。 [杭州文保导览](https://wbdl.hzwbzx.cn/house?id=85) · [上博藏雷峰塔经卷](https://www.shanghaimuseum.net/mu/frontend/pg/article/id/CI00162284) | 在已有塔影的夕照山附近展开经卷。 |
| 北宋 约1020 | 林逋结庐孤山。《梦溪笔谈》记童子放鹤报客。 [《咸淳临安志》卷六十五](https://ctext.org/wiki.pl?chapter=589827&if=gb) · [《梦溪笔谈》卷十](https://www.wenlinshe.com/tw/chapter/zhuzibaijia/meng-xi-bi-tan/juan-shi-ren-shi-er.html) · [《山园小梅》](https://zh.wikisource.org/zh-hant/山園小梅_(林逋)) | 林逋拂过梅枝，目送飞鹤。 |
| 北宋 1090 | 苏轼上奏疏湖，用葑泥筑长堤。 [《乞开杭州西湖状》](https://zh.wikisource.org/zh-hant/乞開杭州西湖狀) · [《宋史》卷三三八](https://zh.wikisource.org/zh-hant/宋史/卷338) | 苏轼和舟工在北岸指出堤线。镜头随后抬高，展示土堤分段成形、六孔通航。施工次序为演绎。 |
| 明 1508 | 杨孟瑛疏浚西湖，恢复被葑田挤占的湖面，随后在苏堤以西筑堤。 [《西湖游览志》卷一](https://ctext.org/wiki.pl?chapter=185349&if=gb) · [《西湖志纂》卷四](https://upload.wikimedia.org/wikipedia/commons/4/4d/NLC403-312001080005-22988_西湖志纂_清乾隆23年%281758%29_卷四.pdf#page=31) | 持图看水道，船工运泥，杨堤逐段出现。 |
| 明 崇祯五年十二月 | 张岱记雪后三日夜乘小舟往湖心亭。面板以崇祯五年的起始公历年1632标记，十二月沿用原文农历。 [《湖心亭看雪》](https://zh.wikisource.org/zh/湖心亭看雪) · [湖心亭沿革](https://www.hzzx.gov.cn/hzzx/content/2010-10/26/content_5139270.htm) | 张岱和舟子常驻岸边。乌篷小舟停在岸外，船中点着小炉。 |
| 民国 1924 | 古雷峰塔倒塌后，居杭州的陈曾寿觅得经卷，留下题画与唱和。 [上海博物馆藏品说明](https://www.shanghaimuseum.net/mu/frontend/pg/article/id/CI00162284) | 在塔基附近捧经。取经地点采用演绎。 |
| 今景 | 新雷峰塔2002年建成，西湖文化景观于2011年列入世界遗产名录。 [雷峰塔重建](https://www.hzzx.gov.cn/cshz/content/2024-09/26/content_8792870_0.htm) · [UNESCO](https://whc.unesco.org/en/list/1334/) | 一位虚构游人与观众同看今日湖光。 |

## 容易误置的地标

- **白沙堤、白公堤、苏堤。** 白沙堤对应今白堤。白居易主持的白公堤属于另一处水利工程。苏堤从1090年章节出现，1921年改建的现断桥只出现在民国及今景。 [杭州网白堤与断桥沿革](https://pic.hangzhou.com.cn/hzyx/content/content_8705449_0.html)
- **湖心亭和两个岛。** 1552年湖心亭始建，1600年改建清喜阁。张岱篇出现明代亭阁和万历年间形成的小瀛洲。阮公墩则是1800年阮元引导疏湖堆泥形成的人工岛。今景采用1953年重修后亭形。 [杭州政协《西湖三岛匾联》](https://www.hzzx.gov.cn/hzzx/content/2010-10/26/content_5139270.htm) · [杭州湖心亭石牌坊修缮方案](https://zjjcmspublic.oss-cn-hangzhou-zwynet-d01-a.internet.cloud.zj.gov.cn/jcms_files/jcms1/web3174/site/attach/0/969fa1a028dd4341b3ba40d9c094c1dc.pdf#page=6) · [杭州亭台沿革](https://zj.people.com.cn/GB/187016/347759/index.html)
- **雷峰塔和保俶塔。** 雷峰塔有吴越七层塔、南宋五层塔、明末残存砖心、民国塔址和当代重建塔五个模型。保俶塔以吴越初塔、北宋重建后的七级塔和1933年修复后的现塔为阶段。 [雷峰塔遗址文保导览](https://wbdl.hzwbzx.cn/house?id=85) · [杭州文旅保俶塔沿革](https://hzwwx.hangzhou.com.cn/2020rwwhql/detail2.php?id=72&keyword=&scrollheight=20032&type=2)
- **旧杨堤和今天的杨公堤。** 西里湖一带的明代土堤与2003年整治开放的杨公堤近似线位分别建模。旧堤上清代重建的景行古桥进入民国及今景。 [景行古桥](https://pic.hangzhou.com.cn/hzyx/content/content_8744674_0.html) · [2003年工程开放报道](https://zjnews.zjol.com.cn/system/2003/10/01/001985907.shtml)
- **唐以前的古湖名。** 《西湖游览志》援引《水经注》，将明圣湖列为西湖古称。《定乡小识》对两湖是否同址提出异说。前唐湖名和湖岸定位在原型中保留为文献讨论，第一场取纪年和人物都较明确的六井工程。 [《西湖游览志》卷一](https://ctext.org/wiki.pl?chapter=185349&if=gb) · [《定乡小识》](https://ctext.org/wiki.pl?chapter=245075&if=gb)

## 画面参考与工作区

- 今景使用 Copernicus GLO-30，按约 24 米间隔采样到 `public/assets/west-lake-glo30.bin`，与既有历史地形使用同一套本地坐标。北高峰、南高峰与玉皇山由 DEM 生成，湖面裁形、堤桥、北山街、南山路和部分建筑基址来自 OpenStreetMap。仅选取湖畔低层建筑，立面与园林细节为依据实景照片和遗产资料简化的三维重建。 [Copernicus 数据说明](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM) · [OSM 西湖几何](https://www.openstreetmap.org/relation/2308774) · [西湖十景实地摄影](https://zjnews.zjol.com.cn/zjnews/hznews/201910/t20191007_11143839.shtml)
- `scripts/update-elevation.py` 下载覆盖环湖的高程窗口并导出本地网格。运行需 Python 的 NumPy、Pillow、Requests、Rasterio 和 SciPy。`scripts/update-west-lake.py` 可重建现状几何，按面积差逐档选择可保留测绘轮廓的平滑参数。运行 `npm test` 校验水线、三塔间距、主要峰高和故事出处。
- 今景地面近处混合 Poly Haven CC0 草叶材质与短草网格，远处使用淡彩笔刷表现坡面。 [Leafy Grass](https://polyhaven.com/a/leafy_grass)
- 场景内可切换十景与历史人物导航，右下小地图的标记可以打开对应条目。十景各有常驻水墨角色，抵达后注视可触发。苏堤接入 1090 年疏湖筑堤章节，花港观鱼和南屏晚钟基于弘历题诗与杨万里送别诗。其余七景用无名角色演绎有出处的景观风物，沿革和原文可在导航的景点详情查看。
- 今景可在同一地点遇见历代人物。孤山聚合白居易、林逋与苏轼，花港聚合南宋卢允升和清代弘历，苏堤、断桥、柳浪、雷峰及净慈寺也新增可独立触发的角色。景点详情按时代列出人物和出处。苏轼筑堤与钱俶起塔使用历史地景，点右侧返回按钮可回到原来的今景机位。
- 两位访客的立绘由内置 ImageGen 生成，保存在 `public/assets/ink-scenic-visitors.png`。弘历面容参考故宫藏姚文瀚《弘历鉴古图像》，杨万里按南宋文人服饰演绎。 [故宫博物院](https://intl.dpm.org.cn/Ceramics/94371.html)

> produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.

<details><summary>十景访客立绘生成提示词</summary>

Create one exact 2-column by 2-row 1:1 character sprite sheet on a truly transparent background for a playable Chinese ink-and-light-color historical landscape. Each of four equal cells is a completely separate isolated full-body figure with generous 12 percent transparent gutters, no framing, centered feet at the same baseline, same size and near front three-quarter view. Left column in both rows is Qing Qianlong Emperor Hongli around age 40, as a historical artistic interpretation of Palace Museum Yao Wenhan's Portrait of the Qianlong Emperor Appraising Antiquities and the facial appearance of his Palace Museum court portraits, lightly bearded, narrow eyes, early to mid eighteenth-century Qing dark round travel cap, restrained blue-gray Manchu travel changpao robe and simple dark boots with subtle chest weave, appropriate for 1751 spring tour; his upper row is watching something on the water with hands lowered and carrying a loosely closed light paper scroll; lower row has his elbows flex as he opens that same handscroll in front of his body with both hands and slightly tilts head down. Right column both rows is elderly southern Song poet Yang Wanli about 60 years old, long fine pepper-grey beard, elegant Southern Song black fabric scholar headwear, pale muted jade robe over light inner collar, loose long sleeves and black cloth shoes. Upper row upright hands joined gently at waist, lower row inclines head and lifts joined sleeves in a brief farewell salutation. Make face, costume, feet, and full proportions consistent per column across the two rows. Classical gongbi ink outlines and transparent muted wash, detailed faces, softly colored ink drawing like fine historical Chinese illustration, delicate warm greys, toned pigments. NO paper background, NO edge halo, no labels, lettering, captions, margins drawn, dividing lines, objects around them, environmental shadows, puddles or ground. Feet fully visible, all transparent gaps, actual alpha channel 0 for all background.

</details>

- 草木由三维枝干、叶簇、草叶和芦苇穗组成。近景保留草叶与分枝，远景用简化网格保留树冠轮廓。 [Three.js 实例化](https://github.com/mrdoob/three.js/blob/dev/docs/pages/InstancedMesh.html.md)

- 雪夜小舟参考绍兴乌篷船的尖翘首尾、半圆竹篾篷和窄木船身。苏轼的勘测舟配低篷，运泥用敞舱船。模型尺寸和古代西湖船只的具体外形为演绎。 [浙江省政府 · 绍兴乌篷船制作技艺](https://www.ezhejiang.gov.cn/2018-12/16/c_305869.htm)

- 配角水墨图集由内置 ImageGen 生成，存放在 `public/assets/ink-support.png`。

<details><summary>配角图集生成提示词</summary>

Use case: historical-scene. One transparent PNG game sprite atlas for a West Lake Chinese ink wash scroll. Exact evenly spaced FOUR equal columns by TWO equal rows, wide landscape 2:1 layout. Each of 8 cells has one isolated fully visible figure, a consistent 10% transparent gap on every side, feet grounded on the same relative baseline in both rows. Row 1 at rest, row 2 the same person and same height doing an action. Genuine Chinese delicate gongbi outlines and textured charcoal monochrome ink washes, sparse subdued warm grey, paper figure silhouette with no background. Slight 3/4 view, full body, clear strong silhouette. Column 1 Northern Song young male attendant about 13, double hair knot, plain knee-length ink tunic and tied trousers, slender. Above waiting, below reaching out slightly and lifting open a low latch with empty hands. Column 2 Northern Song adult mud boat laborer, broad back, folded grey cloth head wrap and tied short work robe, trousers, aged sleeves. Above upright and looking left, below holding a small round wicker basket of lake mud at waist. Column 3 late Ming night boatman, older with short beard, bamboo rain hat and textured straw rain cape above simple muted charcoal robe. Above steady, below lowers elbows as if pushing an oar next to him with empty hands. Column 4 Ming West Lake dredging laborer, rolled sleeves on coarse short brown-grey robe, folded head cloth, loin sash, lighter than column 2, above alert, below lifts a compact wicker mud basket at hip. Match feet and figure scale between poses. No large props, no floor shadows, no water, no scenery, no boat, no text, no frames or labels. Strictly transparent pixels between all figures. Flat painted shapes, not 3D renders, not anime.

</details>

- 以西湖公开湖面面积 **6.38 平方公里**校准水平尺度，简化湖图的一个坐标单位约等于 40 米。人物、观察高度、舟船与堤桥采用同一套米制。早期岸线和建筑形制采用示意。地图数据 © OpenStreetMap contributors，简化的地理坐标沿用 ODbL 1.0。 [杭州市生态环境局](https://epb.hangzhou.gov.cn/module/download/downfile.jsp?classid=0&filename=f5180062ad554501bba9d2ce49cba4d1.pdf#page=9) · [UNESCO](https://whc.unesco.org/en/list/1334/maps/) · [OpenStreetMap 地图](https://www.openstreetmap.org/#map=14/30.246/120.143) · [数据许可](https://www.openstreetmap.org/copyright)
- 历史章节的地形底图沿用 Mapzen Terrarium z13，网格在 `public/assets/west-lake-elevation.bin`，记录 267 × 227 个小端 int16 高程数值，以分米为单位。 [AWS 开放数据](https://registry.opendata.aws/terrain-tiles/) · [Terrarium 格式](https://www.mapzen.com/blog/terrain-tiles-v1.1/)
- 山脊远近参照申遗文本的实景图和高程层次。北、西、南面呈现林山，东岸呈现湖岸地形与植被。林木按坡度、山麓与水岸分布，湖边以白鹭、鸭类、冬季鸬鹚和林缘赤腹松鼠呈现生境。历史章节的植被分布和动物动线依据现代调查与地形演绎。 [西湖申遗材料](https://whc.unesco.org/uploads/nominations/1334.pdf#page=57) · [西湖水鸟记录](https://hznews.hangzhou.com.cn/wghz/content/2024-05/29/content_8736641.htm) · [赤腹松鼠调查](https://www.forestry.gov.cn/c/www/ztq/63065.jhtml)
- 简化苏堤线位以现状约2797米校准，堤宽35米，六桥按现状桥长、宽度及净跨造型。现代白堤宽33米，断桥长8.8米，重建雷峰塔通高约71.7米，1933年修葺后的保俶塔高45.3米。历史模型借现状和遗址尺度推定体量。 [杭州市政府 · 苏堤六桥](https://m.thepaper.cn/newsDetail_forward_19443734) · [白堤与断桥申遗资料](https://z.hangzhou.com.cn/011xhsy/content/2011-06/21/content_3773072.htm) · [杭州西湖风景名胜区 · 雷峰塔](https://ywhz.hangzhou.com.cn/yjls/content/content_6218549.htm) · [杭州文旅 · 保俶塔](https://hzwwx.hangzhou.com.cn/2020rwwhql/detail2.php?id=72&keyword=&scrollheight=20032&type=2)
- 用户提供的长卷可与上海博物馆藏《西湖图卷》对照。卷首「湖山佳处」为沈周题字，馆方认为画心的李嵩款为后加。该卷用于考察湖面留白、堤桥、塔影和船形。也检索并查看了开源西湖三维漫游项目，场景中的前景几何和交互为本项目制作。 [上海博物馆](https://www.shanghaimuseum.net/mu/frontend/pg/article/id/CI00001004) · [体素西湖项目](https://github.com/sanqiushili/theTenScenesOfWestLake)
- `src/history.js` 管理章节、方位、地标状态和人物参考。`src/world.js` 管理湖面比例、地点触发和脚下高度。`src/terrain.js` 加载高程并构建山地。`src/scenery.js` 构建历史地标与植被。`src/figures.js` 管理岸边的二维人物与动作。`src/scene.js` 管理第一人称镜头、追踪路线与注视触发。
- 内置 ImageGen 生成三套透明人物图集 `ink-tang.png`、`ink-song.png` 和 `ink-late.png`，都在 `public/assets/`。人物以竖直的二维画面置于空间中，每人有两个手绘姿态。苏轼的眉眼与须形参照清代濮森摹本，白居易按杭州任上的年龄改画。可在各章「湖山史料」的「人物画法」核对出处。原远山水墨素材只用于无法开启 3D 时的静态页面。 [国博馆刊的苏轼像研究](https://m.thepaper.cn/newsDetail_forward_33124931) · [白居易《香山居士写真诗并序》](https://www.shidianguji.com/book/SBCK161/chapter/SBCK161_3382)

## 声景

页眉右侧的「声景」按钮控制静音，旁边的滑块调节总音量。点击页面或按键即可开启声音，初次开启用 2 秒渐入。音量与静音设定保存在当前浏览器。

树叶阵风取样于净空裁剪后保留的树冠，进入林区后等待 5–14 秒，阵风之间留白 18–42 秒。湖水在低空近岸轻拍 1–3 下，拍间 0.32–0.68 秒，簇间静默 1.8–4.5 秒。净慈寺钟声与林间鸟鸣随位置出现。控制台的 `window.__westLakeAudioDebug()` 提供只读快照。`foliageGain` 和 `shoreGain` 表示空间增益，`foliage` 和 `shore` 显示事件状态及剩余秒数，`levels` 显示总音量之前各声道的当前增益。

`src/soundscape-dsp.js` 可直接在 Node 中导入。`renderShoreLapBuffer(sampleRate, seed, variant = 1)` 生成一次轻拍，`variant` 为相对强度。`renderShoreClusterBuffer(sampleRate, seed, count)` 生成包含拍间静默的一组轻拍，可省略 `count` 以按种子生成 1–3 下。`renderFoliageGustBuffer(sampleRate, undefined, seed)` 生成完整阵风，也可通过第二个参数指定总秒数。三个函数均返回单声道 `Float32Array` PCM，传入相同参数可复现波形。网页用 24 kHz 生成轻拍与阵风，再施加空间与总音量增益。

<details>
<summary>远山素材生成提示词</summary>

Stylized historical landscape asset for a museum-grade interactive Three.js West Lake handscroll. Create a very wide panoramic Chinese ink wash painting of West Lake Hangzhou as seen low from the lake, only natural landforms. Sparse Song dynasty ink realism with fine hand-brushed texture and subtle blue-green ink, layered distant mountain ridges of varied heights, a dominant elegant soft ridge in right half and softer low landforms on left half, rising white vapor and restrained depth. Soft warm pale off-white sky top 22%, hills occupy middle, distant waterline exactly at 57 percent image height, lower 43 percent is very lightly washed calm water fading to warm pale grey paper at bottom, horizontal dry-brush water marks. Tonal contrast in hills, semi-matte paper, contemplative quiet morning, high craft traditional landscape. Edge to edge bleed, very wide 3:1 if possible. Natural clean composition like an unmarked cropped section of a Chinese handscroll. Absolutely no manmade objects: no bridges, no islands near camera, no towers, no houses, no people, no boats, no text, no calligraphy, no seals, no sun disk, no framing. The image will be projected behind real 3D water, bridges and actors; only landscape and mist.

</details>

<details>
<summary>人物图集生成和脸部修订提示词</summary>

Create an actual transparent PNG sprite atlas for a first-person West Lake historic game. Museum-grade traditional Chinese hand-painted monochrome shuimo (gongbi fine brush outlines under dry ink and transparent gray washes, warm black, smoke gray, faded cream highlights, vigorous irregular bristle edges). Flat 2D scroll painting, absolutely no rendered 3D, no pixel art, no sticker border. Isolated full-body figures, very readable dark outlines and expressive brush ink at game scale. Perfect REGULAR GRID: columns equal width and two equal height rows. Exactly one separate silhouette inside each cell, centered horizontally in its cell and with matching floor level, head and all extremities inside its cell, with a full 8% transparent gutter all around each cell. Row one is the calm waiting pose; row two contains the SAME character/assets facing the same way and at the SAME SCALE doing the described action. Each column top and bottom are paired animation cels. Background true alpha everywhere outside figures, NO paper background, no frames, no cell lines, no text, no shadows outside figure, no labels, no landscape, no seals. Wide 3:2 image (cells are approximately square). Keep consistent contemplative visual style and genuine East Asian historical costume details. EXACTLY THREE COLUMNS × TWO ROWS (six silhouettes). Column 1 Tang dynasty Li Mi: middle aged civil official, plain dark round collar robe, black Tang futou soft headwear, moderate beard. Top standing upright with hands tucked; bottom inclines down and extends one hand near waist level examining Lake water. Column 2 Tang poet Bai Juyi: old scholar with narrow Tang cap and plain robe on a whole horse shown mostly side view facing RIGHT. Top whole horse and full rider calmly at rest; bottom same entire horse with a long slow forward walking gait and the rider looking toward hills. Only the pair of horse and rider is the silhouette in each cell of that column, keep entire hoofs and muzzle within cell. Column 3 Wuyue king Qian Chu: late 10th-century narrow court futou, stately round collar robe and beard. Top holding a partly rolled sutra. Bottom raising and opening a horizontal ink scroll with both hands.

Create an actual transparent PNG sprite atlas for a first-person West Lake historic game. Museum-grade traditional Chinese hand-painted monochrome shuimo (gongbi fine brush outlines under dry ink and transparent gray washes, warm black, smoke gray, faded cream highlights, vigorous irregular bristle edges). Flat 2D scroll painting, absolutely no rendered 3D, no pixel art, no sticker border. Isolated full-body figures, very readable dark outlines and expressive brush ink at game scale. Perfect REGULAR GRID: columns equal width and two equal height rows. Exactly one separate silhouette inside each cell, centered horizontally in its cell and with matching floor level, head and all extremities inside its cell, with a full 8% transparent gutter all around each cell. Row one is the calm waiting pose; row two contains the SAME character/assets facing the same way and at the SAME SCALE doing the described action. Each column top and bottom are paired animation cels. Background true alpha everywhere outside figures, NO paper background, no frames, no cell lines, no text, no shadows outside figure, no labels, no landscape, no seals. Wide 3:2 image (cells are approximately square). Keep consistent contemplative visual style and genuine East Asian historical costume details. EXACTLY THREE COLUMNS × TWO ROWS (six silhouettes). Column 1 northern Song recluse and plum poet Lin Bu: dignified Chinese man older than 50 with neat graying beard, broad unadorned wrapped soft scholar cap, graceful unadorned flowing pale charcoal robe. Top resting both sleeve-covered hands together. Bottom hand lifting a small plum branch, looking skyward. Column 2 northern Song official Su Shi: sturdy middle aged with mustache and long partly gray beard, dark flat-winged Song futou with clearly horizontal narrow wings, round collar ink-dark robe. Top one hand holding sleeve, alert. Bottom points across water with one clearly extended arm towards image left, dramatic brush folds. Column 3 early Ming prefect Yang Mengying: an older man in Ming gauze winged wushamao and a dark official robe with subtle square embroidered chest panel. Top holds rolled map at waist. Bottom unfolds a map with both hands and looks down while stepping lightly.

Create an actual transparent PNG sprite atlas for a first-person West Lake historic game. Museum-grade traditional Chinese hand-painted monochrome shuimo (gongbi fine brush outlines under dry ink and transparent gray washes, warm black, smoke gray, faded cream highlights, vigorous irregular bristle edges). Flat 2D scroll painting, absolutely no rendered 3D, no pixel art, no sticker border. Isolated full-body figures, very readable dark outlines and expressive brush ink at game scale. Perfect REGULAR GRID: columns equal width and two equal height rows. Exactly one separate silhouette inside each cell, centered horizontally in its cell and with matching floor level, head and all extremities inside its cell, with a full 8% transparent gutter all around each cell. Row one is the calm waiting pose; row two contains the SAME character/assets facing the same way and at the SAME SCALE doing the described action. Each column top and bottom are paired animation cels. Background true alpha everywhere outside figures, NO paper background, no frames, no cell lines, no text, no shadows outside figure, no labels, no landscape, no seals. Wide 3:2 image (cells are approximately square). Keep consistent contemplative visual style and genuine East Asian historical costume details. EXACTLY FOUR COLUMNS × TWO ROWS (eight distinct silhouettes). Column 1 Zhang Dai, late Ming scholar in dark winter fur-lined cloak, soft cloth winter hat, visible face with a short beard; top arms wrapped close for warmth, bottom leans forward slightly and raises sleeve as he gazes outward. Column 2 Chen Zengshou in 1924 China, middle-aged scholar in a long gray changshan and plain black cloth cap with wire eyeglasses; top brings folded silk toward chest, bottom holds an unrolled horizontal sutra fragment. Column 3 contemporary male Chinese lake visitor wearing a neutral gray coat, trousers and a small shoulder satchel; top quietly standing, bottom lifts his forearm to shade eyes as he looks across the water. Column 4 a historical Chinese wooden boat worker, dark simple rough fabric knee-length robe and conical straw hat; top stands balancing at the gunwale holding a single full wooden paddle diagonally; bottom draws that same single paddle outwards in a stroke. Keep full paddle within its cell. Overall image WIDE 2:1 aspect ratio in this sheet so the four columns have equal generous room, with no grid marks.

Edit this transparent two-row, three-column atlas. Same format, precisely the same grid, pose, feet, costumes, full image extent and genuine transparent background. Keep third column untouched. In both middle-column panels only refine Su Shi's face using Qing Pu Sen's traced image of Su Shi from National Museum of China, as described by the museum journal: discerning upward outer eye corners, subtly furrowed brow and faintly hollow cheeks, subtle dark beauty marks on the subject's right below the eye and on the right cheek, dignified expression, wispy mustache and beard with slight gray. He is aged about 53, alert and practical here. Keep the Northern Song office hat with long straight wings and his gesture in each pose. In both first-column poses refine Lin Bu's face to a slender older reclusive scholar with a carefully combed narrow beard and gentler eyes. Maintain the ink-wash brushwork, eyes painted in ink with no added make-up or glossy rendering. Only make these face adjustments; same cell contents, style, placement, original limbs and footprints. Both ages and faces are historical artistic interpretations. Output transparent PNG, no extra marks, no checkerboard image, no gradient backdrop.

Edit this existing transparent three-column, two-row sprite atlas only in the face of the middle column rider Bai Juyi, both poses. Bai was about 51–52 years old when he wrote the Hangzhou spring poem, some twenty years before the Xiangshan writings; preserve the literati iconography of the National Palace Museum's transmitted painting Xiangshan Gathering, but depict the middle-aged Hangzhou official with a shorter black beard slightly graying at the chin, dark brow, alert eyes, a clean and thoughtful face rather than that of a very elderly white-bearded man. Keep the original hat, the full horse, harness, entire poses, all other pixels/cells untouched if possible. Preserve genuine alpha transparency. Same 1536x1024-style landscape aspect ratio and cell centers. Small face-only adjustments within the two middle cels, no new text.

</details>
