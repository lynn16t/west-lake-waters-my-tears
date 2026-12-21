"""Blender 5.3.1. Generate the woody network first. Only its terminal nodes carry sprays."""
from pathlib import Path
import sys,random
sys.path.insert(0,str(Path(__file__).resolve().parent))
from westlake import *

# Mature height, horizontal spread of the branch framework, height of first fork.
SPECIES={
 'ezCamphor':('camphor',[(10,.33,.29),(8.1,.405,.23),(11,.29,.34)]),
 'ezOsmanthus':('osmanthus',[(4.1,.411,.14),(5.3,.35,.16)]),
 'ezShoreWillow':('willow',[(7.9,.37,.29),(7.1,.42,.24),(8.6,.34,.34)]),
 'ezMetasequoia':('redwood',[(14,.133,.17),(10,.172,.14)]),
 'ezPine':('pine',[(9,.34,.36),(7.5,.39,.33)]),
 'ezMaple':('maple',[(6.1,.40,.25),(5.3,.435,.28)]),
 'ezGinkgo':('ginkgo',[(9.2,.26,.27),(7.8,.305,.32)]),
 'ezBamboo':('bamboo',[(6.3,.23,.42),(4.8,.21,.36)]),
 'shrubAzalea':('azalea',[(1.14,.52,.075),(1.43,.48,.09)]),
 'shrubShore':('shore',[(.91,.74,.055),(1.22,.62,.062)]),
 'reed':('reed',[(1.75,.26,.28),(1.32,.25,.3)]),
 'ezShorePterocarya':('wingnut',[(9.3,.38,.25),(10.1,.34,.27)]),
 'ezAsh':('ash',[(9.2,.32,.28),(10.3,.29,.37)]),
 'ezAspen':('aspen',[(8.9,.24,.28),(11,.23,.32)])
}

def ray(a): return X*cos(a)+Y*sin(a)
def shoot(a,b,r,t,n=3): wood.rod('bark',a,b,r,t,n,caps=False)


def limb(path,radii,sides,flute=False):
    # Parallel transport a continuous ring along a stem, widening the base without extra root objects.
    u=X
    v=0
    for i,(p,r) in enumerate(zip(path,radii)):
        tangent=(path[min(i+1,len(path)-1)]-path[max(i-1,0)]).normalized()
        if abs(u.dot(tangent))>.995: u=Y
        w=tangent.cross(u).normalized()
        u=w.cross(tangent)
        ring=[]
        for j in range(sides):
            a=tau*j/sides
            b=r*(1+(.105 if i<2 else .033)*sin(4*a+.4*i)+.04*sin(3*a)) if flute else r
            point=p+b*(u*cos(a)+w*sin(a))
            if flute and i==0: point.z=0
            ring.append(point)
        if i:
            y=v+(path[i]-path[i-1]).length/1.65
            for j in range(sides):
                x=j/sides
                right=(j+1)/sides
                wood.face('bark',[prev[j-1],prev[j],ring[j],ring[j-1]],[(x,v),(right,v),(right,y),(x,y)])
            v=y
        prev=ring


def crown():
    lowplant=kind in ('azalea','shore')
    willow=kind=='willow'
    pine=kind=='pine'
    slim=kind in ('ginkgo','maple')
    radius=H*(.038 if willow else .022 if slim or lowplant else .031)
    lean=[.155,.74,.295][variant-1] if willow else .42 if kind=='wingnut' else .016
    def stem(t):
        wave=.064 if pine else .029 if willow else .017
        return H*V((wave*(sin(seed+t*10)-sin(seed)),-lean*t**1.35+wave*sin(8*t),t))
    bases=[low+f*(.777-low) for f in (0,.106,.25,.43,.62,.81,1)]
    path=[stem(t) for t in (0,.012,.033,low*.56,low*.83,*bases)]
    limb(path,[radius*s for s in (1.72,1.35,1.13,1.04,1,.96,.83,.71,.61,.46,.31,.15)],10,True)
    # Each of the six boughs carries a group of secondary forks. The seventh shoot continues the leader.
    for i in range(7):
        f=i/6
        a=seed+i*2.39996+rand(-.32,.32)
        d=ray(a)
        start=path[5+i]
        length=W*rand(.77,1.06)*(1-.83*f**2)
        rise=H*(.247-.126*f+rand(-.05,.036))
        if pine: rise*=.55
        if willow: rise=H*(.34-.2*f+rand(-.042,.038))
        if lowplant or kind=='osmanthus': rise+=H*.055*(1-f)
        mid=ray(a+rand(-.42,.42))
        arm=[start,start+mid*length*.18+Z*rise*.43,
             start+d*length*.42+Z*rise*(.97 if willow else .59),
             start+d*length*.73+mid*.06*length+Z*rise*(1.14 if willow else .87),
             start+d*length+Z*rise]
        r=radius*(.59-.415*f)
        limb(arm,[r,r*.82,r*.61,r*.39,r*.12],5)
        for j in range(5):
            paired=kind in ('maple','ash','osmanthus')
            q=1.24+1.37*(j//2) if paired else 1.35+j*.66
            p=arm[int(q)].lerp(arm[int(q)+1],q%1)
            outward=a+(-1)**j*rand(.49,1.67)
            if paired:
                if j%2==0: direction=a+rand(.81,1.47)
                outward=direction+(j%2)*pi if j<4 else a
            span=W*rand(.24,.48)*(1-.26*f)
            rise2=H*rand(.02,.16)*(.53 if pine else 1-.47*f)
            joint=p+ray(outward)*span*.44+Z*(rise2*.71)
            fork=joint+ray(outward+rand(-.59,.59))*span*.56+Z*(rise2*.29+rand(-.04,.03)*H)
            limb([p,joint,fork],[r*.39,r*.222,r*.067],4)
            for k in range(3):
                o=joint.lerp(fork,[.01,.51,1][k])
                yaw=outward+rand(-1.5,1.5)
                if paired and k<2:
                    o=joint.lerp(fork,.34)
                    yaw=outward+(-1)**k*1.18
                if kind=='ginkgo': yaw=outward+(-1)**k*1.08
                axis=(ray(yaw)+Z*rand(-.65,1.5)).normalized()
                tip=o+axis*rand(.12,.30)*W
                if willow: tip.z-=W*(.03+.04*k)
                if kind=='ginkgo' and k!=2: tip=o+axis*rand(.05,.125)*W
                shoot(o,tip,H*.0018 if slim else H*.0023,H*.00052)
                tips.append((tip,axis,rand(.82,1.16)))


def spire():
    def stem(t): return H*V((.0023*sin(t*9),.002*sin(t*8),t))
    levels=[0,.012,.038,.087]+[low+i*(.972-low)/12 for i in range(13)]
    limb([stem(t) for t in levels],[H*.017*s for s in [1.67,1.31,1.11,1]+[1-t for t in levels[4:]]],10,True)
    for i in range(38):
        f=i/37
        if i%2==0: az=(i//2)*1.571+seed+rand(-.44,.44)
        a=az+pi*(i%2)+rand(-.08,.08)
        d=ray(a)
        p=stem(low+(i//2)/18*(.977-low))
        reach=W*rand(.79,1.12)*(1-.92*f**1.38)
        up=H*rand(.009,.041)
        elbow=p+d*reach*.43+Z*up*.22
        end=p+ray(a+rand(-.11,.11))*reach+Z*up
        r=H*.0045*(1-.8*f)
        limb([p,elbow,end],[r,r*.59,r*.11],4)
        for j in range(3):
            origin=p.lerp(elbow,.61) if j==0 else elbow.lerp(end,.33 if j==1 else 1)
            axis=(ray(a+(-1)**j*rand(.45,1.42))+Z*rand(.12,.92)).normalized()
            tip=origin+axis*(.092+rand(.18,.38)*reach)
            shoot(origin,tip,r*.37,r*.12)
            tips.append((tip,axis,rand(.86,1.11)*(1-.53*f**3)))


def bamboo():
    for i in range(6):
        a=i*2.4
        d=ray(a)
        root=d*rand(.023,.37)
        h=H*rand(.69,1.02)
        def node(t): return root+d*W*(.36*t**2+.44*t)+Z*t*h
        path,rs=[node(0)],[.04]
        for j in range(1,13):
            t=j/12
            r=.04-.026*t
            path.extend([node(t-.006),node(t)])
            rs.extend([r,r*1.34])
            if j<5: continue
            yaw=a+(-1)**j*rand(.6,1.54)
            joint=node(t)+ray(yaw)*W*rand(.16,.43)+Z*rand(.19,.37)
            shoot(node(t),joint,.013,.006,4)
            for sign in (-1,1):
                axis=(ray(yaw+sign*.65)+Z*rand(-.25,1)).normalized()
                tip=joint+axis*.21
                shoot(joint,tip,.006,.002)
                tips.append((tip,axis,rand(.75,1.18)))
        limb(path,rs,5)


def reeds():
    for i in range(38):
        a=rand(0,tau)
        d=ray(a)
        base=rand(.01,.78)*W*d
        h=rand(.46,.94)*H
        tilt=rand(.1,.56)
        path=[base+d*h*t*t*tilt+Z*h*t for t in (0,.28,.49,.76,1)]
        limb(path,[.009,.007,.005,.003,.002],4)
        for j in range(1,4):
            direction=ray(a+(-1)**j*rand(.09,1.67))
            p=path[j]
            width=Z.cross(direction)*rand(.014,.024)
            v=rand(.25,.43)*H
            mid=p+(direction*.51+Z*.58)*v
            blades.face('bark',[p-width*.26,p+width*.26,mid+width,mid-width])
            blades.face('bark',[mid-width,mid+width,p+(direction+Z*rand(.19,.71))*v])
        if i%2==0: tips.append((path[-1],(Z+d*tilt).normalized(),rand(.74,1)))

def dress(scale):
    # Four offset, bent shoots diverge from the same endpoint. Their UV origins meet the wood.
    rng.seed(seed+230+(13 if name=='ezPine_v1' else 0))
    for p,axis,size in tips:
        start=math.atan2(axis.y,axis.x)
        for j in range(fan):
            yaw=start+rand(-.33,.33)+(j-(fan-1)*.5)*.91
            out=ray(yaw)
            if kind=='willow' and j<4:
                drop=min(p.z-.26,H*rand(.097,.43)*size)
                delta=out*rand(.19,.58)-Z*drop
                width=rand(.17,.32)*scale
                curve=out*rand(.075,.21)+Z*.07
                lateral=ray(yaw+rand(.67,2.53))
            else:
                l=H*{'redwood':.053,'willow':.057,'bamboo':.127,'reed':.132,'pine':.112,'maple':.115,'shore':.22,'azalea':.167}.get(kind,.093)*size*rand(.68,1.19)*scale
                axis2=(axis*.56+out+Z*rand(-.87,1.73)).normalized()
                if kind=='redwood': axis2=(axis*.58+out+Z*rand(-.24,.93)).normalized()
                if kind=='willow': axis2=(out+Z*rand(-.85,.43)).normalized()
                if kind=='reed': axis2=(axis+out*.21).normalized()
                delta=axis2*l
                width=l*({'reed':.18,'willow':.32,'bamboo':.52}.get(kind,.62))*rand(.81,1.13)
                roll=rand(-1.46,1.46)
                cross=Z.cross(axis2).normalized()
                lateral=cross*cos(roll)+axis2.cross(cross)*sin(roll)
                curve=axis2.cross(lateral)*l*rand(.045,.123)
            repeats=max(1,round(delta.length/.52)) if kind=='willow' and j<4 else 1
            repeatsList.extend([repeats]*2)
            for t in (0,.5):
                uv=[(0,t),(1,t),(1,t+.5),(0,t+.5)]
                leaf.face('leaves',[p+v*delta+curve*sin(v*pi)+lateral*(u-.5)*width for u,v in uv],[(u,v*repeats) for u,v in uv])


def holes(mask,angle,tilt,res=360):
    # Orthographic coverage, using actual MASK texels. Work in the inner 80% of each crown hull.
    from mathutils.geometry import convex_hull_2d
    basis=np.array([ray(angle),Z*cos(tilt)+ray(angle+pi/2)*sin(tilt)]).T
    pts=np.array(leaf.points)@basis
    origin=pts.min(axis=0)
    factor=(res-3)/np.ptp(pts,axis=0).max()
    pts=(pts-origin)*factor+1
    result=np.zeros((res,res),bool)
    for i,(o,b,c,d) in enumerate(pts.reshape(-1,4,2)):
        u,v=b-o,d-o
        det=u[0]*v[1]-u[1]*v[0]
        if abs(det)<.01: continue
        x,y=np.minimum.reduce([o,b,c,d]).astype(int)
        xx,yy=np.maximum.reduce([o,b,c,d]).astype(int)+1
        dx=np.arange(x,xx)[None,:]-o[0]
        dy=np.arange(y,yy)[:,None]-o[1]
        a=(dx*v[1]-dy*v[0])/det
        h=(dy*u[0]-dx*u[1])/det
        times=repeatsList[i]
        valid=(a>=0)&(a<1)&(h>=0)&(h<1)
        result[y:yy,x:xx][valid]|=mask[(((h[valid]+i%2)*times*512).astype(int)%1024),(a[valid]*512).astype(int)]
    coords=np.argwhere(result)[:,::-1]
    hull=coords[convex_hull_2d([V(p) for p in coords])]
    hull=hull*.80+coords.mean(axis=0)*.20
    y,x=np.indices(result.shape)
    inside=np.zeros(result.shape,bool)
    for (a,b),(c,d) in zip(hull,np.roll(hull,1,axis=0)):
        if b!=d: inside^=((b>y)!=(d>y))&(x<(c-a)*(y-b)/(d-b)+a)
    return round(100*(1-result[inside].mean()),2)


# Crown normal smoothing, interior light, rim gain, top-to-bottom gradient.
# More sky light through an open willow than through dense camphor or pine.
CROWN_LIGHT = {
    'camphor':   (.68,.48,.43,.25), 'osmanthus':(.63,.50,.41,.24),
    'pine':      (.40,.46,.42,.22), 'redwood':  (.49,.55,.36,.24),
    'willow':    (.36,.71,.24,.15), 'bamboo':   (.39,.62,.32,.18),
    'maple':     (.54,.59,.35,.21), 'ginkgo':   (.59,.63,.32,.20),
    'wingnut':   (.60,.57,.36,.23), 'ash':      (.56,.56,.38,.23),
    'aspen':     (.47,.62,.32,.19),
}

def normals(ob, kind):
    # Bake energy loss before mixing face and enclosing ellipsoid split normals.
    xyz = np.array([tuple(v.co) for v in ob.data.vertices])
    center = (xyz.max(axis=0)+xyz.min(axis=0))*.5
    radius = np.ptp(xyz,axis=0)*.56
    q = (xyz-center)/radius
    smoothing, interior, rim, top = CROWN_LIGHT.get(kind, (.5,.55,.36,.24))
    light = np.clip(interior+rim*np.linalg.norm(q,axis=1)+top*q[:,2],.41,1.1)
    attr = ob.data.color_attributes.new(name='CanopyAO',type='FLOAT_COLOR',domain='POINT')
    tone=np.random.default_rng(seed).uniform(-.19,.19,(len(q)+7)//8).repeat(8)[:len(q)]
    # Vary brightness per shoot without tinting the sunlit leaves yellow.
    if kind in CROWN_LIGHT:
        rgb=np.repeat((light*(1+.55*tone))[:,None],3,axis=1)
    else:
        rgb=np.column_stack((light*(1+tone),light*(1+.67*tone),light*(1-.24*tone)))
    attr.data.foreach_set('color',np.column_stack((rgb,np.ones(len(q)))).astype(np.float32).ravel())
    # Orient each spray outwards so the normal blend never folds back at the rim.
    for f in ob.data.polygons:
        if f.normal.dot(f.center-V(center)) < 0: f.flip()
    ob.data.update()
    bpy.ops.mesh.primitive_uv_sphere_add(segments=40,ring_count=24,location=center)
    proxy = bpy.context.object
    proxy.scale = radius
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    bpy.ops.object.shade_smooth()
    bpy.context.view_layer.objects.active = ob
    mod = ob.modifiers.new('Canopy normals','DATA_TRANSFER')
    mod.object = proxy
    mod.use_loop_data = True
    mod.data_types_loops = {'CUSTOM_NORMAL'}
    mod.loop_mapping = 'POLYINTERP_NEAREST'
    mod.mix_mode = 'MIX'
    mod.mix_factor = smoothing
    bpy.ops.object.modifier_apply(modifier=mod.name)
    assert ob.data.has_custom_normals
    bpy.data.objects.remove(proxy,do_unlink=True)



for index,(species,(kind,variants)) in enumerate(SPECIES.items()):
    for variant,(H,spread,low) in enumerate(variants,1):
        name=species+'_v'+str(variant)
        if ARGS and name not in ARGS: continue
        reset()
        seed=24+index*61+variant*7
        rng=random.Random(seed)
        if kind=='shore' and variant==1: rng.seed(seed+4)
        rand=rng.uniform
        W=H*spread*{'maple':.83,'bamboo':.81,'pine':.83,'redwood':.80,'ash':.88}.get(kind,1)
        wood,tips,blades=Shape(),[],Shape()
        MATS['leaves']=('sprays/'+kind,(.96,.99,.91),1)
        MATS['bark']=('tree-bark',{'bamboo':(.35,.68,.16),'reed':(.56,.72,.23),'redwood':(.58,.31,.22)}.get(kind,(.49,.414,.36)),1.65)
        {'redwood':spire,'bamboo':bamboo,'reed':reeds}.get(kind,crown)()
        shoot_id='beni' if kind=='maple' and variant==2 else kind
        path=TEX/'sprays'/(shoot_id+'.webp')
        mask=np.asarray(bpy.data.images.load(str(path)).pixels[:],np.float32).reshape(1024,512,4)[:,:,3]>.5
        fan=4 if kind in ('bamboo','reed') else 5
        scale=1
        for attempt in range(18):
            leaf=Shape()
            repeatsList=[]
            dress(scale)
            if kind=='reed': break
            gaps=[holes(mask,.38,0),holes(mask,.38,.52)]
            print('GAPS',name,round(scale,3),gaps,flush=True)
            if min(gaps)>=25 and max(gaps)<=35: break
            if attempt<17: scale*=min(1.32,max(.78,(np.mean(gaps)/30)**(.42 if kind in ('willow','redwood') else .28)))
        for p in wood.points+leaf.points: p.z=max(0,p.z)
        trunk=wood.object('trunk')
        for f in trunk.data.polygons: f.use_smooth=True
        if kind=='reed':
            for face in blades.faces: leaf.face('leaves',[blades.points[q] for q in face],[(.502,.006)]*len(face))
        normals(leaf.object('foliage',weld=False),kind)
        export('trees',name,{('leaves','diffuse'):path,('leaves','normal'):None,('leaves','roughness'):None})
        manifest=ASSET/'models/trees/manifest.json'
        records=json.loads(manifest.read_text())
        item=records[name]
        item.update(shoot=shoot_id,twigTips=len(tips),sprays=len(tips)*fan,maskRepeats=max(repeatsList),scale=round(scale,3))
        if kind!='reed': item['leafGapPctSideAndUp']=gaps
        manifest.write_text(json.dumps(records,indent=2,sort_keys=True)+chr(10))
