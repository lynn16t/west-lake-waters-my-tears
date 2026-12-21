"""Typeset the Cycles elevations at a common scale and pair detail renders with their source masks."""
from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
import json
from branch_atlas import PLANTS, OUT, ROOT

cache=ROOT/'.qa/bake'
out=Path(__file__).parent/'previews'
records=json.loads((ROOT/'public/assets/models/trees/manifest.json').read_text())
names=dict(zip(PLANTS,'香樟 桂花 垂柳 水杉 马尾松 鸡爪槭 银杏 竹丛 杜鹃 海桐 芦苇 枫杨 白蜡 山杨'.split()))
names['beni']='红枫'
ink='#293e37'
bg='#f4f3ed'
def font(n): return ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',n)

def base(w,h,title,line):
    im=Image.new('RGB',(w,h),bg)
    d=ImageDraw.Draw(im)
    d.text((72,48),title,font=font(54),fill=ink)
    d.text((w-72,82),line,anchor='rm',font=font(29),fill=ink)
    d.line((72,147,w-72,147),fill='#94a699',width=2)
    return im,d

for bare in (False,True):
    rows=[Image.open(cache/('row'+str(j)+('-wood' if bare else '')+'.png')) for j in range(5)]
    im,d=base(3984,230+sum(r.height+104 for r in rows),'西湖植被   /   '+('去叶骨架' if bare else '全株对照'),'30 株及群落     ·     各行同比例     ·     1 m = 58.2 px')
    y=180
    for j,r in enumerate(rows):
        im.paste(r,(72,y),r)
        y+=r.height
        d.line((72,y-15,3912,y-15),fill='#b4bcb3',width=2)
        for i in range(67):
            x=72+3840*i/66
            d.line((x,y-15,x,y-15-(16 if i%5==0 else 7)),fill='#849485',width=2)
        for model,x in json.loads((cache/('row'+str(j)+'.json')).read_text()):
            m=records[model]
            d.text((72+x*3840,y+10),names[m['shoot']]+'   0'+model[-1]+'    '+str(round(m['dimensions_m'][1],1))+' m',font=font(31),anchor='mt',fill=ink)
        y+=104
    im.save(out/('skeletons.jpg' if bare else 'trees.jpg'),quality=96,subsampling=0)
for stem in ['camphor','willow','redwood','maple','flare']:
    src=Image.open(cache/(stem+'.png'))
    if stem=='flare':
        img=Image.new('RGB',src.size,bg)
        img.paste(src,(0,0),src)
        img.save(out/'root-flare.jpg',quality=96)
        continue
    tex=Image.open(OUT/(stem+'.webp'))
    im,d=base(2340,1470,names[stem]+'   /   枝梢局部',('单短枝   ' if stem=='redwood' else '单枝   ')+str(PLANTS[stem][0])+' 叶     ·     512 × 1024     ·     Alpha Clip 0.5')
    im.paste(src,(42,195),src)
    d.line((1740,208,1740,1378),fill='#b4bcb3',width=2)
    if stem=='redwood':
        # Short shoot and the larger attached branch used on the GLB.
        tip=Image.open(OUT/'redwood-tip.webp').resize((256,512))
        im.paste(tip,(1894,192),tip)
        tex=tex.resize((321,642))
        im.paste(tex,(1860,736),tex)
    else: im.paste(tex,(1788,278),tex)
    im.save(out/(stem+'.jpg'),quality=97,subsampling=0)
seasons=['spring','summer','autumn','winter']
im,d=base(3392,1792,'红枫   /   同一株鸡爪槭的四季','Acer palmatum     ·     02     ·     同一骨架、机位与光照')
for j,season in enumerate(seasons):
    x=102+j*808
    tex=Image.open(OUT/(season if j!=1 else '')/'beni.webp').resize((368,736),Image.Resampling.LANCZOS)
    src=Image.open(cache/('acer-'+season+'.png')).resize((794,613),Image.Resampling.LANCZOS)
    im.paste(src,(x,233),src)
    im.paste(tex,(x+210,938),tex)
    caption=['春    新叶泛红，花序下垂','夏    叶片转绿，果翅成对','秋    叶色转红，翅果成熟','冬    落叶后露出对生的芽'][j]
    d.text((x+390,879),caption,font=font(34),fill=ink,anchor='mm')
    if j: d.line((x-8,213,x-8,1701),fill='#b4bcb3',width=2)
im.save(out/'maple-seasons.jpg',quality=96,subsampling=0)
for season,cn in zip(seasons,'春夏秋冬'):
    im,d=base(3320,2120,'枝叶物候   /   '+cn,'512 × 1024    ·    枝梢放大对照    ·    每种依叶形单独绘制')
    for i,(key,label) in enumerate(names.items()):
        file='redwood-tip' if key=='redwood' else key
        tex=Image.open(OUT/(season if season!='summer' else '')/(file+'.webp')).resize((282,564),Image.Resampling.LANCZOS)
        x,y=90+(i%5)*635,188+i//5*636
        im.paste(tex,(x+169,y),tex)
        d.text((x+309,y+591),label,font=font(32),anchor='mm',fill=ink)
    im.save(out/('shoots-'+season+'.jpg'),quality=96,subsampling=0)
