"""Generate original botanical shoot masks, bottom attachment at UV (.5,0)."""
from pathlib import Path
from math import sin, cos, pi, tau, exp
from random import Random
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT/'public/assets/textures/sprays'
# Number of laminas, leaflets, needles or panicle branches, mature / new / senescent pigments.
PLANTS = {
 'camphor': (21,'294b29','819c49',None), 'osmanthus':(18,'26442b','76944c',None),
 'willow':(27,'567739','b2bd67','cfac43'), 'redwood':(28,'336348','90a952','be5f28'),
 'pine':(30,'254b36','789257',None), 'maple':(16,'365829','91ae49','c4331f'),
 'ginkgo':(20,'487532','98ab4f','e5b824'), 'bamboo':(21,'325936','8aa553',None),
 'azalea':(20,'38552d','8d9b4b',None), 'shore':(20,'2e512f','8eaa56',None),
 'reed':(23,'90784f','dbc998','c59f60'), 'wingnut':(20,'405c2d','9caa54','938c44'),
 'ash':(21,'44602f','8bad55','cb9a42'), 'aspen':(17,'376747','90a964','eab739')
}
# Mature and sunlit greens. Preserve the original mask, fruit and winter dormancy.
CANOPY = {
    'pine':     ('214735','608a56'), 'camphor':   ('285133','76a45b'),
    'osmanthus':('274e32','6c9753'), 'redwood':   ('2e6040','7baa5c'),
    'willow':   ('548640','a0cb70'), 'wingnut':   ('376537','86b65b'),
    'maple':    ('366036','89b95e'), 'beni':      ('2e5835','74aa56'),
    'ash':      ('39653a','84b25c'), 'aspen':     ('376945','8fba69'),
    'ginkgo':   ('46753d','93c465'), 'bamboo':    ('33613a','83ad56'),
}
SEASONS=('summer','spring','autumn','winter')

def rgb(s): return tuple(bytes.fromhex(s))
def shade(c,k): return tuple(min(255,max(0,round(x*k))) for x in c)
def mix(a,b,t): return tuple(round(x+(y-x)*t) for x,y in zip(a,b))
def polar(p,a,l): return p[0]+sin(a)*l,p[1]+cos(a)*l
def lerp(a,b,t): return tuple(x+(y-x)*t for x,y in zip(a,b))
def px(p): return round(p[0]*2),round(2048-p[1]*2)

def bake(args):
    key,season=args
    kind='maple' if key=='beni' else key
    count,lo,hi,fall=PLANTS[kind]
    spring,autumn,winter=[season==s for s in SEASONS[1:]]
    if not winter and key in CANOPY: lo,hi=CANOPY[key]
    dormant=winter and fall and kind!='reed'
    leaf_rng=Random(kind)
    rand=leaf_rng.uniform
    flower_rng=Random(key+'-organs')
    fr=flower_rng.uniform
    canvas=Image.new('RGBA',(1024,2048))
    pen=ImageDraw.Draw(canvas)
    def line(path,c,w=1): pen.line([px(p) for p in path],c,max(1,round(w*2)),joint='curve')
    def poly(path,c): pen.polygon([px(p) for p in path],c)
    def oval(o,r,c,h=1):
        x,y=px(o)
        pen.ellipse((x-r*2,y-r*h*2,x+r*2,y+r*h*2),c)
    def branch(a,b,w,c=(108,82,49)):
        line([a,b],shade(c,.76),w)
        line([a,b],shade(c,1.32),w*.46)
    def stem(y):
        sway=6 if kind=='willow' else 19
        return 256+sway*(sin(y*.006)+.32*sin(y*.017)),y
    def pigment(y):
        t=rand(.01,.52)+.32*(y/1000)**2
        c=mix(rgb(lo),rgb(hi),t)
        if spring:
            c=mix(c,rgb(hi),.56 if fall else .21)
        if winter: c=mix(c,(96,76,40),.27)
        return c
    def flower(o,r,n,color):
        for j in range(n):
            a=j*tau/n
            poly([o]+[polar(o,a+t*.54,r*(1-.65*abs(t)**3)) for t in [k/10 for k in range(-10,11)]],shade(color,fr(.83,1.14)))
        oval(o,r*.22,(224,172,64))
        if r>20:
            for j in range(9):
                z=polar(o,fr(-.72,.72),fr(.24,.7)*r)
                oval(z,r*.034,(124,30,45))
    def samara(o,j):
        col=(123,162,80)
        for sign in [-1,1]:
            a=pi+sign*(.83+.12*j)+.23*j
            def wing(u,v): return polar(polar(o,a,42*u),a+pi/2,v*9)
            poly([wing(u,sign*v) for u,v in [(0,0),(.42,-.21),(.76,-.18),(.96,.15),(1,.7),(.91,1.25),(.71,1.38),(.33,.78)]],col)
            line([o,wing(.56,-.16),wing(.92,.08)],(236,166,87),1.5)
            for k in range(3): line([wing(.21,0),wing(.9,.34*k+.25)],(223,128,71),.7)
            oval(wing(.115,.13*sign),5,(134,169,78))
    def cone(o,r):
        c=(138,81,42) if autumn or kind=='pine' else (103,129,70)
        oval(o,r,shade(c,.54),1.38)
        for i in range(7):
            w=r*(1-((i-3)/4)**2)**.5
            for j in range(-1,2):
                x=o[0]+w*(j*.61+.12*(-1)**i)
                y=o[1]+r*(i-3)*.37
                oval((x,y),w*.39,shade(c,fr(.79,1.28)),.65)
                line([(x-w*.25,y),(x,y-r*.07),(x+w*.25,y)],shade(c,.54),1.4)
    def bud(p,a,L=10):
        tip=polar(p,a,L)
        poly([p,polar(p,a-.53,L*.51),tip,polar(p,a+.5,L*.5)],(128,47,28))
        line([p,tip],(189,97,52),1.3)
    def palmate(o,a,L,c):
        # One continuous blade with shared basal tissue and radial primary veins.
        m=3 if rand(0,1)>.21 else 2
        roll=rand(.76,1.04)
        def xy(b,r): return polar(polar(o,a,L*cos(b)*r),a+pi/2,L*sin(b)*roll*r)
        step=1.99/m if m==3 else .81
        for j in range(-m,m+1):
            b=step*j+rand(-.035,.035)
            extent=[1,.88,.655,.41][abs(j)]*rand(.94,1.05)
            for sign in [-1,1]:
                valley=.13 if j*sign==m else .31 if abs(j+sign*.5)<1 else .205
                outline=[o]
                for k in range(34):
                    t=k/33
                    r=valley+(extent-valley)*t
                    theta=b+sign*step*(.53*(1-t)**1.36+.105*sin(t*pi)**1.6+[0,.067,-.039][k%3]*sin(t*pi)**.55)
                    outline.append(xy(theta,r))
                shade_lobe=shade(c,1+.049*sign+.035*sin(j))
                poly(outline,shade_lobe)
                if key=='beni' and season=='summer': line(outline[1:],shade(c,.81),1.65)
                for k in (9,15,21,27): line([xy(b,extent*k/38),outline[k]],shade(shade_lobe,1.12),.56)
            line([o,xy(b,extent*.92)],mix(c,(212,183,98),.42),1.05)
    def fan(o,a,L,c):
        half=rand(.78,1.11)
        split=rand(.18,.49)
        def arc(t,r=1): return polar(o,a+t*half,L*r*(1-split*exp(-abs(t)*12)+.027*sin(27*t)+.014*cos(49*t)))
        poly([o]+[arc(i/84) for i in range(-84,85)],c)
        for k in range(-9,10,2):
            node=arc(k/10,.38)
            line([o,node],shade(c,1.26),1.2)
            for s in (-1,1):
                q=arc(k/10+s*.044,.69)
                line([node,q],shade(c,1.22),.89)
                for f in (-1,1): line([q,arc(k/10+s*.044+f*.022,.985)],shade(c,1.24),.77)
    made=0
    def blade(base,a,L,w,pet=0,curve=0):
        nonlocal made
        made+=1
        c=pigment(base[1])
        if dormant:
            if kind!='redwood': bud(base,a*.62,8 if kind=='willow' else 12)
            return
        if spring: L*=.95 if fall else .99
        o=polar(base,a,pet)
        if pet: line([base,polar(base,a+.09,pet*.58),o],(153,60,44) if kind=='maple' else (133,126,65),2.7)
        if kind=='maple': return palmate(o,a+rand(-.24,.24),L,c)
        if kind=='ginkgo': return fan(o,a,L,c)
        def shape(u):
            if u<=0 or u>=1: return 0
            if kind=='redwood': return sin(pi*u)**.31
            if kind=='pine': return (1-u)**.39
            if kind=='shore': return (u**.94*(1-u)**.34)*2.14
            if kind=='aspen': return sin(pi*u**.73)**.55
            if kind=='camphor': return sin(pi*u**.85)**.62*(1-.60*u**7+.045*sin(u*6*pi))
            if kind=='azalea': return sin(pi*u**1.24)**.7
            if kind in ('bamboo','willow'): return sin(pi*u**.82)**.83
            return sin(pi*u**1.02)**.74
        def p(u,v=0): return polar(polar(o,a,L*u),a+pi/2,v*w+curve*4*u*(1-u))
        for side in (-1,1):
            tooth=.078 if kind in ('ash','wingnut','willow','aspen') else .055 if kind=='osmanthus' else .012
            outline=[p(k/78,side*shape(k/78)*(1+(1 if k%3==1 else -.25)*tooth)) for k in range(79)]
            fill=shade(c,1+.088*side)
            poly(outline+[p(i/24) for i in range(24,-1,-1)],fill)
            if kind=='camphor':
                line([p(.097+.74*t/36,side*.725*sin(pi*t/36)**.77) for t in range(37)],mix(c,(224,209,139),.44),1.65)
            if kind in ('redwood','pine'): continue
            if kind=='bamboo':
                for j in (1,2,3): line([p(i/30,side*j*.22*shape(i/30)) for i in range(1,30)],shade(fill,1.18),.8)
            else:
                for i in range(1,9):
                    u=.058+.086*i
                    line([p(u),p(u+.052,side*.44*shape(u+.052)),p(u+.154,side*.83*shape(u+.154))],shade(fill,1.21),.98)
        line([p(i/40) for i in range(38)],mix(c,(226,218,147),.47),1.46 if w>14 else .88)

    top={'pine':648,'maple':888,'bamboo':801,'willow':878,'azalea':844,'shore':844,'ash':868,'ginkgo':850,'redwood':941,'wingnut':899,'reed':900}.get(kind,855)
    if dormant and kind in ('redwood','wingnut','ash'): top=60
    if kind!='reed' or not spring:
        for y in range(0,top,10):
            branch(stem(y),stem(min(top,y+10)),(12-8*y/top)*(1.74 if kind=='wingnut' else .67 if kind in ('willow','reed') else 1),
                   {'pine':(103,68,36),'wingnut':(91,111,36),'maple':(134,67,40),'redwood':(115,127,60),'reed':(164,135,79)}.get(kind,(101,87,46)))
    if dormant and kind in ('redwood','wingnut','ash'):
        made=count
        bud(stem(top),.19)
    elif kind=='maple':
        for i,y in enumerate([84,199,313,450,572,685,789,888]):
            o=stem(y)
            for s in [-1,1]:
                blade(o,s*rand(1.16,1.59) if i<7 else s*.57,rand(75,97) if i<7 else 66,0,rand(78,115) if i<7 else 67)
        if not winter:
            root=stem(450)
            for i in (-1,0,1):
                p=(root[0]+31*i+24,root[1]-68-24*i)
                line([root,lerp(root,p,.55),p],(170,62,42),2.5)
                if spring:
                    for j in range(-2,3):
                        t=polar(p,pi+j*.57,fr(13,25))
                        line([p,t],(132,41,37),1.4)
                        flower(t,8,5,(169,47,54))
                else: samara(p,i)
    elif kind=='ginkgo':
        for i,y in enumerate([128,301,474,665,850]):
            o=stem(y)
            spur=polar(o,(-1)**i*1.31,rand(8,42))
            branch(o,spur,12)
            for a in [-1.66,-.65,.56,1.71]: blade(spur,a+rand(-.22,.22),rand(72,93),0,rand(54,86))
            if i==2 and season in ('autumn','summer'):
                for s in (-1,1):
                    p=polar(spur,pi+s*.31,88)
                    branch(spur,p,3)
                    oval(p,21,(223,152,41) if autumn else (128,155,64),1.15)
                    oval(polar(p,-.78,10),5,(234,209,127))
    elif kind in ('azalea','shore','bamboo'):
        for i in range(7 if kind=='bamboo' else 4):
            s=(-1)**i
            o=stem((44+117*i) if kind=='bamboo' else 90+250*i)
            p=polar(o,s*rand(.51,1.1),rand(65,104) if i<3 or kind=='bamboo' else 31)
            branch(o,p,5.3)
            if kind=='bamboo':
                for j in range(3): blade(lerp(o,p,.77+j*.115),s*(.07+.53*j+rand(-.19,.12)),rand(142,175) if j<2 else 125,rand(12,19),7,rand(-17,20))
            else:
                for j in range(5): blade(lerp(o,p,.83+.042*j),s*((j-2)*.84+.19+rand(-.09,.09)),rand(104,134),rand(28,40),12,rand(-12,12))
                if spring and i==3:
                    for j in range(3 if kind=='azalea' else 6):
                        q=polar(p,.4+tau*j/(3 if kind=='azalea' else 6),46)
                        line([p,q],(111,93,53),3)
                        flower(q,46 if kind=='azalea' else 21,5,(190,54,78) if kind=='azalea' else (235,221,171))
                if autumn and i==3:
                    if kind=='shore':
                        flower(p,32,3,(206,158,63))
                        for j in range(7): oval(polar(p,2.4*j,6+j*2),6,(180,42,23))
                    else:
                        for j in (-1,1): oval(polar(p,j*1.31,7),7,(117,77,37),2.27)
    elif kind=='ash':
        for j in (-1,1,0):
            o=stem(107 if j else 610)
            p=(250+j*119,523 if j else 868)
            branch(o,p,5)
            for i in range(3):
                for s in (-1,1): blade(lerp(o,p,.19+.32*i),s*rand(.94,1.33)+j*.22,rand(93,113),26,11,rand(-8,11))
            blade(p,j*.13,128,36,10)
        if autumn:
            for i in range(8):
                p=polar(stem(610),pi+fr(-.52,.52),fr(56,129))
                line([stem(610),p],(128,107,47),2)
                oval(p,6,(173,134,59),4.6)
    elif kind=='pine':
        for i in range(15):
            s=(-1)**i
            p=stem(79+40*i)
            a=s*rand(.23,.71)
            q=polar(p,a,23)
            branch(p,q,10)
            for j in (-1,1): blade(q,a+j*.07,rand(249,315),rand(4,8),0,s*rand(6,18))
        if not spring:
            branch(stem(299),(322,255),6)
            cone((322,213),37)
    elif kind=='reed':
        if not spring:
            for i in range(count):
                o=stem(142+i*33)
                a=(-1)**i*rand(.32,1.16)
                L=rand(153,228)*(1-.45*(i/22)**2)
                line([o,polar(o,a,L)],rgb(lo),3)
                for j in range(14):
                    z=polar(o,a,L*(.21+j*.06))
                    u=a+rand(-.66,.66)
                    c=mix(rgb(lo),rgb(hi),rand(.14,.98))
                    line([z,polar(z,u,rand(26,58))],c,rand(2,6))
        oval((256,6),8,(99,122,63) if not winter and not autumn else (166,134,76))
    elif kind in ('redwood','wingnut','osmanthus'):
        for i in range(count//2):
            t=i/(count//2-1)
            y=74+(top-74)*t
            for s in (-1,1):
                p=stem(y)
                if kind=='redwood': blade(p,s*rand(1.27,1.42),rand(181,217)*(1-.55*t**6),rand(12,16),0,s*rand(1,6))
                elif kind=='wingnut': blade(p,s*rand(1.05,1.37),rand(148,202),rand(29,42),4,rand(-16,14))
                else: blade(p,s*rand(.76,1.42),rand(154,195),rand(35,47),23,rand(-11,14))
                if kind=='osmanthus' and autumn and i in [1,3,6]:
                    for j in range(7):
                        q=polar(p,s*fr(.17,1.02),fr(17,54))
                        line([p,q],(163,126,46),2)
                        flower(q,9,4,(243,179,50))
        if kind=='redwood' and season in ('summer','autumn'):
            fruiting=canvas.copy()
            line([stem(181),(320,163),(342,86)],(125,114,53),5)
            cone((342,70),41)
        if kind=='wingnut' and not winter:
            o=stem(450)
            for i in range(22):
                p=polar(o,2.91,55+14*i)
                line([o,p],(113,110,46),3)
                if spring: oval(p,8,(139,148,52))
                else:
                    for s in (-1,1): poly([p,polar(p,s*.94,28),polar(p,s*1.52,24)],(146,94,47) if autumn else (145,155,66))
                    oval(p,5,(87,80,26))
    else:
        for i in range(count):
            s=(-1)**i
            y=58+(top-58)*i/(count-1)+rand(-12,9)
            o=stem(y)
            if kind=='willow':
                blade(o,s*rand(.26,.91),rand(136,210) if y<785 else 114,rand(12,18),9,s*rand(9,27))
                if spring and i in (4,13):
                    for j in range(47): oval(polar(o,-s*.95+fr(-.12,.12),fr(13,106)),fr(2,6),(201,174,72))
            elif kind=='aspen': blade(o,s*rand(.91,1.71),rand(91,138),rand(41,58),rand(57,84),rand(-8,10))
            else: blade(o,s*rand(.72,1.68),rand(119,158),rand(33,45),rand(22,39),rand(-12,12))
        if kind=='camphor' and not winter:
            o=stem(511)
            p=polar(o,-.51,85)
            branch(o,p,4)
            for i in range(5):
                t=polar(p,i*2.4,fr(26,77))
                line([p,t],(141,135,67),2.7)
                if spring: flower(t,8,6,(214,204,129))
                else:
                    oval(lerp(p,t,.75),7,(113,104,47))
                    oval(t,11,(41,31,43) if autumn else (108,140,43))
                    oval(polar(t,-.53,5),3,(171,172,122))
    assert made==count or kind=='reed'
    # Continuous willow whip across the boundaries of repeated UV segments.
    if kind=='willow': branch(stem(top),(256,1024),3.2,(93,99,46))
    if kind=='maple' and winter:
        for direction in [-.55,.55]: bud(stem(top),direction,15)
    if kind=='redwood':
        save(canvas,'redwood-tip',season)
        # Render each of the 28-leaf tips along a curved main axis, with a staggered terminal edge.
        src=fruiting if season in ('summer','autumn') else canvas
        canvas=Image.new('RGBA',(1024,2048))
        pen=ImageDraw.Draw(canvas)
        for y in range(0,911,10): branch(stem(y),stem(y+10),9-y/127,(96,87,46))
        if not winter:
            if season in ('summer','autumn'):
                line([stem(194),(302,141),(315,95)],(129,98,55),4)
                cone((315,78),19)
            for i in range(15):
                y=58+i*57+rand(-13,9)
                for s in (-1,1):
                    a=s*rand(.69,1.35)*(1-.6*(i/15)**3)
                    L=rand(147,212)*(1-.54*(i/15)**3)
                    w=rand(.34,.51)*L
                    spr=src.resize((int(2*w),int(2*L)),Image.Resampling.LANCZOS).rotate(-a*180/pi,Image.Resampling.BICUBIC,expand=True)
                    x,y0=px(polar(stem(y),a,L*.5))
                    canvas.alpha_composite(spr,(x-spr.width//2,y0-spr.height//2))
    return save(canvas,key,season)

def save(canvas,key,season):
    ar=np.asarray(canvas.resize((512,1024),Image.Resampling.LANCZOS)).copy()
    mask=ar[:,:,3]>=128
    ar[:,:,:3]=ar[tuple(distance_transform_edt(~mask,return_distances=False,return_indices=True))][:,:,:3]
    # Fine local luminance variation only inside the hard silhouette.
    tone=np.random.default_rng(2468).normal(0,1.7,mask.shape)
    ar[:,:,:3]=np.clip(ar[:,:,:3].astype(float)+tone[:,:,None],0,255)
    ar[:,:,3]=255*mask
    dest=OUT if season=='summer' else OUT/season
    dest.mkdir(exist_ok=True,parents=True)
    Image.fromarray(ar).save(dest/(key+'.webp'),quality=96,method=4,exact=True)
    return key,season,round(mask.mean(),3),int(mask[:,[0,-1]].sum()+mask[0].sum())

if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(5) as pool:
        for result in pool.map(bake,[(k,s) for k in [*PLANTS,'beni'] for s in SEASONS]): print(*result)
