"""Run after bake_chinese_textures.py. Optional arguments after -- select model names."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from westlake import *


def sides(w,d):
    for i in range(4):
        a = i*pi/2
        yield a,V((cos(a),sin(a),0)),V((sin(a),-cos(a),0)), *((d,w) if i%2 else (w,d))


def roof(w,d,z,h,ridge=0,hip=True,mat='tile'):
    # Four ruled surfaces with a concave pitch and a convex corner kick.
    for a,u,v,width,depth in sides(w,d):
        end = abs(u.y)>.5
        if end and not hip: continue
        base = v*(ridge*.5 if end else 0)+Z*(z+h)
        def p(s,t):
            reach = depth*.5*t+(ridge*.5 if end else 0)*(1-t)
            kick = min(.94,h*.44)*abs(s)**4*t**3 if hip else .15*s*s
            return v*reach+u*s*(width*t+(0 if end else max(.045,ridge))*(1-t))*.5+Z*(z+h*(1-t)**1.72+kick)
        n = max(10,round(width/.48))
        for j in range(8):
            l,r = j/8,(j+1)/8
            for i in range(n):
                s,b = i*2/n-1,(i+1)*2/n-1
                quad = [p(s,r),p(b,r),p(b,l),p(s,l)]
                if end and l==0: quad.pop()
                g.face(mat,quad,[(q.dot(u)/1.8,q.dot(v)/1.8) for q in quad])
                if j==7:
                    x,y = quad[:2]
                    g.face('timber',[y,x,x-Z*.145,y-Z*.145])
                    g.rod(mat,x,y,.077,sides=6,caps=False)
            if not end:
                for sign in [-1,1]:
                    x,y = p(sign,l),p(sign,r)
                    g.rod(mat,x+Z*.08,y+Z*.08,.125,sides=7,caps=False)
                    if hip and j==7:
                        g.rod(mat,y,y+Z*.43+u*sign*.23+v*.22,.17,.018,7)
        # Convex tile caps, exposed fly rafters and round drip ends.
        count = round(width/(.287 if width>12 else .225))
        for i in range(count):
            s = (i+.5)*2/count-1
            q = p(s,1)
            g.rod('timber',p(s,.64)-Z*.14,q-Z*.144+v*.035,.055,sides=6)
            for j in range(3):
                g.rod(mat,p(s,.37+j*.21)+Z*.027,p(s,.58+j*.21)+Z*.027,.052,sides=5,caps=False)
            g.rod(mat,q-v*.015,q+v*.076,.068,sides=8)
    if ridge:
        g.rod(mat,(-ridge/2-.12,0,z+h+.09),(ridge/2+.12,0,z+h+.09),.18,sides=9)
        for sign in (-1,1):
            x = sign*ridge/2
            g.rod(mat,(x,0,z+h),(x+sign*.21,0,z+h+.56),.22,.06,7)
    else:
        g.lathe('gold',(0,0,z+h-.04),[(0,.25),(.14,.13),(.25,.19),(.39,.079),(.68,.014)])


def column(p,h,mat='timber'):
    g.lathe('stone',p,[(0,.28),(.07,.28),(.1,.205),(.19,.236),(.27,.19),(.31,.17)])
    g.rod(mat,p+Z*.3,p+Z*h,.158,.139,12)
    for z,w,d in [(h-.49,.35,.35),(h-.38,.62,.29),(h-.26,.31,.86),(h-.13,.94,.34)]:
        g.box(mat,p+Z*z,w,d,.135)


def seat(o,u,v,length,angle):
    for y in [-.14,0,.14]: g.box('timber',o+Z*.46+v*y,length,.127,.076,angle)
    for i in range(1+round(length/.31)):
        c = o+u*length*(i/round(length/.31)-.5)
        if i%2==0: g.box('timber',c+Z*.22,.09,.28,.44,angle)
        curve = [c+v*x+Z*z for x,z in [(.12,.44),(.19,.61),(.32,.8),(.343,1.01)]]
        for x,y in zip(curve,curve[1:]): g.rod('timber',x,y,.033,sides=5)
    g.box('timber',o+Z*1.02+v*.34,length+.04,.13,.095,angle)


def plaque(pos,w,h):
    g.box('timber',pos,w+.13,.14,h+.12)
    g.box('gold',pos-Y*.08,w+.034,.036,h+.034)
    g.box('ink',pos-Y*.105,w,.025,h)


def pavilion(big):
    w,h = (8.6,3.2) if big else (4.8,2.9)
    r = w*.44
    for a,u,v,_,_ in sides(w,w):
        for t in ([-1,-.36,.36] if big else [-1]): column((v+u*t)*r,h)
        g.box('timber',v*r+Z*(h-.15),2*r+.42,.27,.31,a)
        g.box('red',v*r+Z*(h-.37),2*r+.13,.19,.105,a)
        if v.y>-.5: seat(v*(r-.2),u,v,r*2-.32,a)
        for sign in [-1,1]:
            g.rod('timber',(v+u*sign)*r+Z*(h-1),(v+u*sign)*r-u*sign*.78+Z*(h-.24),.082,sides=6)
    if big:
        for x in (-1.95,1.95):
            for y in (-1.95,1.95): column(V((x,y,0)),4.96)
        g.box('stone',(0,.65,.19),1.6,.88,.38)
        g.box('wet',(0,.65,1.51),1.26,.41,2.35)
        g.box('stone',(0,.65,2.73),1.39,.61,.15)
        roof(10.35,10.35,h,.99,1.7)
        g.box('timber',(0,0,4.41),4.44,4.44,1.09)
        g.box('fret',(0,0,4.53),4.49,4.49,.59)
        roof(7.45,7.45,5.02,2.35,2.55)
    else: roof(6.38,6.38,h,1.92)
    plaque(V((0,-r-.22,h-.53)),2.38,.63)


def hall(w,d,h,bays,style):
    wood = 'red' if style=='restaurant' else 'timber'
    for st in range(2):
        z = st*h
        inset = .53*st if style!='museum' else 0
        width,depth = w-2*inset,d-2*inset
        g.box('brick',(0,0,z+.34),width,depth-.93,.68)
        g.box('lime',(0,0,z+.68+(h-.68)/2),width-.08,depth-1,h-.68)
        g.box('stone',(0,0,z+.68),width+.07,depth-.88,.095)
        for a,u,v,span,dep in sides(width,depth):
            end = abs(u.y)>.5
            n = max(2,round((span-2)/3)) if end else bays
            pitch = (span-1.77)/n
            origin = v*(dep/2-(0 if end else .46))+Z*z
            g.box(wood,origin+Z*(h-.135),span,.46,.29,a)
            for j in range(n):
                o = origin+u*((j+.5-n*.5)*pitch)
                door = not st and not end and j in ((n//2,) if n%2 else (n//2-1,n//2))
                bottom = .045 if door else .86
                high = h-.5-bottom
                m = o+Z*(bottom+high/2)
                # Dark inset, 190 mm deep reveals, lattice and projecting sill.
                g.box('interior',m+v*.055,pitch-.32,.09,high,a)
                g.box('fret',m+v*.215,pitch-.32,.035,high,a)
                for k in range(5):
                    g.box(wood,m+u*(pitch-.31)*(k/4-.5)+v*.16,.117 if k in (0,4) else .07,.235,high,a)
                for dz in [bottom,h-.97,h-.5]: g.box(wood,o+Z*dz+v*.165,pitch-.18,.31,.1,a)
                if door: g.box(wood,o+v*.225+Z*.43,pitch-.32,.1,.78,a)
            if not end:
                for i in range(n+1): column(origin+u*pitch*(i-n/2)+v*.81,h,wood)
                g.box(wood,origin+v*.82+Z*(h-.18),span+.3,.34,.38,a)
                if st and style=='restaurant':
                    g.box(wood,origin+v*.52,span,1.63,.23,a)
                    g.box(wood,origin+v*1.19+Z*.94,span,.12,.12,a)
                    for k in range(8*n+1): g.box(wood,origin+u*span*(k/(8*n)-.5)+v*1.19+Z*.47,.069,.1,.94,a)
        if st==0 and style!='museum': roof(w+3.55,d+3.35,h,1.68,w*.56)
    if style=='museum':
        for s in (-1,1):
            for k in range(3):
                a = 2*h+(k+1)*1.05
                b = d*(1-k*.31)
                g.box('lime',(s*w/2,0,a/2),.31,b,a)
                g.box('tile',(s*w/2,0,a),.54,b+.28,.22)
    roof(w+2.84,d+2.98,2*h,3.13,w*.63 if style!='museum' else w+2.84,style!='museum')
    plaque(V((0,-d/2-.75,h-.56)),3.15,.76)


def bridge(length,width,span,deck,rise=None):
    rise = rise or min(span*.275,2.65)
    def height(x): return deck+.5+rise*cos(pi*x/length)
    def wall(quad,y,thick,mat):
        g.solid(mat,*[[V((x,t,z)) for x,z in q] for t,q in [(y-thick/2,quad[::-1]),(y+thick/2,quad[::-1])]])
    def arch(i,r=0):
        a = pi*(1-i/36)
        return cos(a)*(span/2+r),sin(a)*(rise+.29+r)
    low = [(-length/2,0)]+[arch(i) for i in range(37)]+[(length/2,0)]
    for (x,z),(b,h) in zip(low,low[1:]):
        wall([(x,z),(b,h),(b,height(b)-.035),(x,height(x)-.035)],0,width,'wet')
    for sign in (-1,1):
        y = sign*width*.5
        for i in range(36):
            wall([arch(i+.018),arch(i+.982),arch(i+.982,.366),arch(i+.018,.366)],y,.245,'stone')
        n = 2*round(length/4)
        for i in range(n+1):
            x = length*(i/n-.5)
            z = height(x)
            c = V((x,y,z))
            g.box('stone',c+Z*.535,.258,.31,1.18)
            g.lathe('stone',c,[(1.08,.22),(1.15,.16),(1.23,.21),(1.32,.142),(1.415,.056)],8)
            if i==n: break
            b = x+length/n
            h = height(b)
            for bottom,top,d in [(-.123,.106,.4),(.23,.67,.138),(.74,.85,.227),(.89,.988,.192)]:
                wall([(x,z+bottom),(b,h+bottom),(b,h+top),(x,z+top)],y,d,'stone')
            for j in range(5):
                t = (j+1)/6
                p = V((x+t*(b-x),y+sign*.079,z+(h-z)*t+.45))
                for a in [-1,1]:
                    for e in [-1,1]: g.rod('stone',p+X*a*.144,p+Z*e*.148,.023,sides=4,caps=False)


def leifeng_terraces():
    plan = json.loads((ROOT/'src/leifeng-stairs.json').read_text())
    MATS['granite'] = (None,(.29,.31,.30),1)
    MATS['tread'] = (None,(.123,.139,.145),1)
    # South entrance, in metres. Keep the walkable profiles in scenery.js aligned.
    def rail(a,b,n):
        for i in range(n+1):
            p=a.lerp(b,i/n)
            g.box('granite',p+Z*.57,.26,.26,1.14)
            g.box('granite',p+Z*1.12,.35,.35,.105)
            g.lathe('granite',p+Z*1.17,[(0,.15),(.14,.12),(.23,.044)],6)
        for h,r in [(.16,.12),(.96,.115)]:
            g.rod('granite',a+Z*h,b+Z*h,r,sides=8)
        for i in range(n*4):
            if i%4:
                g.box('granite',a.lerp(b,i/(n*4))+Z*.55,.11,.11,.78)
    g.box('stone',(0,0,2.35),67.4,67.4,4.7)
    g.box('stone',(0,0,.32),68,68,.64)
    g.box('granite',(0,0,4.65),68,68,.4)
    for k in range(4):
        a=k*pi/2
        u,v=V((cos(a),sin(a),0)),V((sin(a),-cos(a),0))
        for i in range(-7,8):
            if k or abs(i)>1:
                g.box('stone',v*33.76+u*(i*4.4)+Z*2.53,.56,.48,3.83,a)
        for l,r in ([(-33.6,-3.7),(3.7,33.6)] if not k else [(-33.6,33.6)]):
            rail(v*33.6+u*l+Z*4.85,v*33.6+u*r+Z*4.85,round((r-l)/2.8))
    # Hexagon with horizontal north and south faces.
    for low,high,d in [(4.85,5.36,22),(5.36,9.24,21.6),(9.24,9.7,22)]:
        g.rod('granite' if high==9.7 else 'stone',Z*low,Z*high,d/cos(pi/6),sides=6)
    # Flush masonry backing for the stair stringers along the south face.
    g.box('stone',(0,-21.8,7.3),24.8,.4,3.88)
    for k in range(6):
        a=k*pi/3
        u,v=V((cos(a),sin(a),0)),V((sin(a),-cos(a),0))
        for i in range(-3,4):
            if k:
                g.box('stone',v*21.68+u*(i*3.65)+Z*7.3,.46,.36,3.8,a)
        edge=21.6*sin(pi/6)/cos(pi/6)
        for l,r in ([(-9.5,9.5)] if not k else [(-edge,edge)]):
            rail(v*21.6+u*l+Z*9.7,v*21.6+u*r+Z*9.7,max(1,round((r-l)/2.5)))
    for a,b,h,w in plan['landings']:
        g.box('stone',(0,-(a+b)/2,h-.52),w,b-a,.88)
        # Continue the tread stone through each opening without transverse bands.
        g.box('tread',(0,-(a+b)/2,h-.04),w,b-a,.08)
        if a==44.8:
            for side in [-1,1]:
                rail(V((side*3.7,-a,h)),V((side*3.7,-b,h)),1)
            continue
        for side in (-1,1):
            x=side*(w/2-.23)
            rail(V((x,-a-.2,h)),V((x,-b+.2,h)),round(w/2.5))
            for d in [a+.2,b-.2]:
                rail(V((x,-d,h)),V((side*3.7,-d,h)),round((w/2-3.7)/2.5))
    for x,z,h,ex,ez,low,n,width in plan['flights']:
        a,b=V((x,-z,h)),V((ex,-ez,low))
        along=(b-a)/n
        right=Z.cross(along).normalized()
        r=right*(width/2)
        if x:
            # The two flights rise parallel to the wall from the centre.
            sign=1 if x>0 else -1
            g.box('stone',(sign*11,-z,7.235),3,width,4.77)
            g.box('tread',(sign*11,-z,h-.04),3,width,.08)
            rail(V((x,-25.7,h)),V((sign*12.4,-25.7,h)),1)
            rail(V((sign*12.4,-25.7,h)),V((sign*12.4,-21.6,h)),2)
        for side in [-1,1]:
            v=right*side*(width/2-.1)
            if x and v.y>0: continue
            rail(a+v,b+v,round((b-a).length/2.45))
        # One exposed skin. Neighbouring treads share an edge, never a coplanar wall.
        for i in range(n):
            p,q=a+along*i,a+along*(i+1)
            corner=q-Z*along.z
            bevel=corner-(along-Z*along.z).normalized()*.025
            front=corner-Z*.025
            for u,v in [(p,bevel),(bevel,front),(front,q)]:
                g.face('tread',[u-r,v-r,v+r,u+r])
            foot=lambda point: V((point.x,point.y,low if z<44 else point.z-1.1))
            for side in [-1,1]:
                pts=[p,bevel,front,q,foot(q),foot(p)]
                g.face('stone',[v+r*side for v in (pts if side==1 else pts[::-1])])
        if z>=44:
            g.face('stone',[b-r,b-r-Z*1.1,b+r-Z*1.1,b+r])


def tower(slim):
    if slim:
        g.lathe('stone',(0,0,0),[(0,5.45),(.65,5.2),(1,4.69)],8)
        for j in range(7):
            z,r = 1+j*4.85,4.27-j*.456
            g.lathe('brick',(0,0,z),[(0,r),(4.28,r-.285),(4.59,r+.32),(4.85,r+.25)],8)
            for k in range(8):
                a = k*pi/4
                out = V((sin(a),-cos(a),0))
                g.box('ink',out*(r-.1)*cos(pi/8)+Z*(z+2.44),r*.22,.17,1.59,a)
        g.lathe('gold',(0,0,34.95),[(0,1.51),(.53,.86),(1.29,.62),(2.56,.44),(10.35,.024)])
        for j in range(8): g.lathe('gold',(0,0,36+j*.75),[(0,.86-j*.07),(.21,.62-j*.055)])
        return
    leifeng_terraces()
    for j in range(5):
        z,r = 9.7+9.14*j,15.14-j*1.22
        g.lathe('red',(0,0,z),[(0,r),(5.36,r),(5.46,r+.36),(5.94,r),(6.33,r-1.35)],8)
        g.lathe('stone',(0,0,z),[(0,r+2.56),(.59,r+2.56)],8)
        for k in range(8):
            a = k*pi/4
            u,v = V((cos(a),sin(a),0)),V((sin(a),-cos(a),0))
            m = v*r*cos(pi/8)+Z*z
            b = r*sin(pi/8)
            for i in range(5):
                p = m+u*b*(i*.5-1)
                g.rod('red',p+v*.34,p+v*.34+Z*6.04,.29,sides=8)
                if i<4:
                    for key,offset in [('interior',.08),('fret',.24)]: g.box(key,p+u*b*.25+Z*3.11+v*offset,b*.41,.095,4.15,a)
            g.box('red',m+v*2.23+Z*1.78,2*b+2,.21,.22,a)
            for i in range(12): g.box('red',m+v*2.23+u*(b+1)*(i/6-1)+Z*1.04,.115,.155,1.44,a)
            def edge(t,s):
                radius = (r+5)*(1-t)+(.16 if j==4 else r-1)*t
                return (v*cos(pi/8)+u*s*sin(pi/8))*radius+Z*(z+5.8+(3.4 if j==4 else 2.98)*t**1.7+abs(s)**4*(1-t)*1.54)
            for i in range(12):
                l,q = i/6-1,(i+1)/6-1
                for f in range(5):
                    t,b1 = f/5,(f+1)/5
                    pts = [edge(t,l),edge(t,q),edge(b1,q),edge(b1,l)]
                    g.face('copper',pts,[(p.dot(u)/2.6,p.dot(v)/2.6) for p in pts])
                    if i==0: g.rod('gold',pts[0],pts[3],.143,sides=6,caps=False)
                g.rod('gold',edge(0,l),edge(0,q),.137,sides=6,caps=False)
                g.rod('red',edge(0,l)-Z*.21,edge(.77,l)-Z*.21,.15,sides=5)
    g.lathe('gold',(0,0,55),[(0,2.34),(1.29,1.4),(2.12,1.95),(3.05,1.1),(16.68,.048)])
    for i in range(9): g.lathe('gold',(0,0,58+i*1.14),[(0,2.03-i*.163),(.53,1.32-i*.095)])


def prop(kind):
    if kind=='lantern':
        g.lathe('wet',(0,0,0),[(0,.38),(.12,.37),(.21,.24),(.29,.235),(.36,.15),(.74,.128),(.83,.25),(.9,.36),(.96,.35)],6)
        g.lathe('wick',(0,0,.96),[(0,.206),(.46,.22)],6)
        for i in range(6):
            a = i*pi/3+pi/6
            g.box('stone',(.251*cos(a),.251*sin(a),1.19),.058,.07,.46,a)
        g.lathe('stone',(0,0,1.41),[(0,.33),(.056,.484),(.105,.478),(.163,.31),(.32,.126),(.39,.15),(.457,.091),(.53,.12),(.68,.009)],6)
    elif kind=='bench':
        seat(V((0,-.063,0)),X,Y,2.17,0)
        for sign in (-1,1): g.box('wet',(sign*.84,0,.165),.235,.46,.33)
    elif kind=='mooring':
        g.lathe('wet',(0,0,0),[(0,.23),(.098,.23),(.17,.174),(.48,.146),(.526,.194),(.617,.186),(.654,.136)],8)
    elif kind=='planter':
        for i in range(20):
            a = i*pi/10
            g.box('wet',(1.14*cos(a),1.14*sin(a),.172),.235,.35,.344,a)
            g.box('stone',(1.14*cos(a),1.14*sin(a),.365),.28,.354,.076,a)
    else:
        # Voxel union of irregular loops leaves several genuinely open tunnels.
        for x,z,r,tilt in [(-.21,1.17,.558,.15),(.27,2.075,.433,-.32),(-.143,2.72,.364,.21),(.43,.57,.299,.65)]:
            def point(a): return V((x+r*cos(a),tilt*cos(a)+.11*sin(3*a),z+1.26*r*sin(a)))
            for i in range(13):
                a = i*tau/13
                g.rod('moss',point(a),point(a+tau/13),r*(.54+.172*sin(4*a)),r*(.56+.13*cos(3*a)),8)
        g.lathe('moss',(0,0,0),[(0,.63),(.25,.75),(.59,.45),(.85,.29)])


models = {**{'garden_'+k:(prop,k) for k in ['lantern','bench','mooring','planter','taihu']},'pavilion_tianxiajing':(pavilion,False),'pavilion_fanghe':(pavilion,True),
          'hall_museum':(hall,26,11.6,3.3,7,'museum'),'hall_wenlan':(hall,21,11.4,3.42,6,'library'),
          'hall_louwailou':(hall,28,12.2,3.45,7,'restaurant'),
          'pagoda_leifeng':(tower,False),'pagoda_baochu':(tower,True),
          'bridge_duan':(bridge,24,8.8,12.2,.96),'bridge_xiling':(bridge,48.543247,8.4,16.8,1.12,2.35)}
for i,gap in enumerate([16.458888,12.069851,14.812999,9.875333,17.007518,14.26437]):
    span = max(8.4,min(gap*.72,12.8))
    models['bridge_su'+str(i+1)] = (bridge,max(gap+10.5,span+11.5),8.4,span,.4)


def textures():
    maps = {}
    for name in g.names:
        stem = MATS[name][0]
        if not stem: continue
        for ch in ('diffuse','normal','roughness'):
            if name in ('moss','stone') or (name=='wet' and 'tile' not in g.names): continue
            if ch=='diffuse' and name not in ('lime','wet','brick'): continue
            filename = stem+'-'+ch+'.webp'
            p = CACHE/Path(filename).name
            if not p.exists():
                im = bpy.data.images.load(str(TEX/filename))
                im.colorspace_settings.name = 'Non-Color'
                if name=='lime' and ch=='diffuse':
                    pixels = np.array(im.pixels[:],np.float32).reshape(-1,4)
                    pixels[:,:3] = np.clip(pixels[:,:3]*1.35+.32,0,1)
                    im.pixels.foreach_set(pixels.ravel())
                else: im.scale(512,512)
                im.filepath_raw = str(p)
                im.file_format = 'WEBP'
                im.save(quality=90)
            maps[name,ch] = p
    return maps


for name,(builder,*params) in models.items():
    if ARGS and name not in ARGS: continue
    reset()
    g = Shape()
    builder(*params)
    bottom = min(p.z for p in g.points)
    if name!='pagoda_leifeng':
        for p in g.points: p.z -= bottom
    ob = g.object(name)
    if name=='garden_taihu':
        ob.data.remesh_voxel_size = .066
        bpy.ops.object.voxel_remesh()
        for modtype,strength in [('SMOOTH',.83),('DISPLACE',.143),('SMOOTH',.54)]:
            mod = ob.modifiers.new(modtype,modtype)
            if modtype=='DISPLACE':
                mod.texture = bpy.data.textures.new('karst','CLOUDS')
                mod.texture.noise_scale = .212
                mod.strength = strength
            else: mod.factor = strength
            bpy.ops.object.modifier_apply(modifier=mod.name)
        bpy.ops.object.shade_smooth()
        base = min(v.co.z for v in ob.data.vertices)
        for v in ob.data.vertices: v.co.z -= base
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.cube_project(cube_size=1.34,scale_to_bounds=False)
        bpy.ops.object.mode_set(mode='OBJECT')
    elif builder==prop:
        mod = ob.modifiers.new('Soft edges','BEVEL')
        mod.width = .012
        mod.segments = 1
        mod.limit_method = 'ANGLE'
        mod.angle_limit = 1.24
        bpy.ops.object.modifier_apply(modifier=mod.name)
    if name=='pagoda_leifeng':
        bpy.context.preferences.filepaths.save_version=0
        bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'pagoda_leifeng.blend'),copy=True)
    export('arch',name,textures())
