"""Render paired elevation plates and canopy details from shipped glTF files."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from westlake import *

OUT=HERE/'previews'
OUT.mkdir(exist_ok=True)
rows=[['ezCamphor_v1','ezCamphor_v2','ezCamphor_v3','ezOsmanthus_v1','ezOsmanthus_v2'],
      ['ezShoreWillow_v1','ezShoreWillow_v2','ezShoreWillow_v3','ezMetasequoia_v1','ezMetasequoia_v2'],
      ['ezPine_v1','ezPine_v2','ezMaple_v1','ezMaple_v2','ezGinkgo_v1','ezGinkgo_v2'],
      [s+'_v'+str(i) for s in ['ezBamboo','shrubAzalea','shrubShore','reed'] for i in (1,2)],
      [s+'_v'+str(i) for s in ['ezShorePterocarya','ezAsh','ezAspen'] for i in (1,2)]]

def plate(names,width,height,center,stem,tilt=0,rotation=-.38,season='summer'):
    if ARGS and stem not in ARGS: return
    sc=reset()
    sc.world=bpy.data.worlds.new('Sky')
    sc.world.use_nodes=True
    nt=sc.world.node_tree
    sky=nt.nodes.new('ShaderNodeTexEnvironment')
    sky.image=bpy.data.images.load(str(ASSET/'hdri/day.hdr'))
    bg=nt.nodes.get('Background')
    nt.links.new(sky.outputs[0],bg.inputs[0])
    bg.inputs[1].default_value=1.05
    sc.cycles.samples=5 if len(names)>1 else 9
    sc.cycles.transparent_max_bounces=64
    sc.cycles.max_bounces=2
    sc.cycles.use_denoising=False
    sc.render.film_transparent=True
    sc.render.image_settings.file_format='PNG'
    sc.render.image_settings.color_mode='RGBA'
    sc.render.resolution_percentage=100
    sc.render.resolution_x=3840 if len(names)>1 else 1680
    sc.render.resolution_y=round(sc.render.resolution_x*height/width)
    sc.view_settings.view_transform='AgX'
    sc.view_settings.look='AgX - Medium High Contrast'
    leaves=[]
    positions=[]
    for i,name in enumerate(names):
        before=set(sc.objects)
        bpy.ops.import_scene.gltf(filepath=str(ASSET/'models/trees'/(name+'.glb')))
        parts=set(sc.objects)-before
        for ob in parts:
            if not ob.parent: ob.rotation_euler.z=rotation if 'Willow' not in name else -.96
            if ob.type=='MESH' and not ob.data.materials[0].name.startswith('bark'): leaves.append(ob)
        if season!='summer':
            for leaf in leaves:
                for node in leaf.data.materials[0].node_tree.nodes:
                    if node.type=='TEX_IMAGE': node.image=bpy.data.images.load(str(TEX/'sprays'/season/'beni.webp'))
        bpy.context.view_layer.update()
        xx=[(ob.matrix_world@v.co).x for ob in parts if ob.type=='MESH' for v in ob.data.vertices]
        positions.append((parts,min(xx),max(xx)))
    if len(names)>1:
        gap=(width-sum(b-a for _,a,b in positions))/(len(names)+1)
        x=-width/2+gap
        xs=[]
        for parts,a,b in positions:
            for ob in parts:
                if not ob.parent: ob.location.x=x-a
            xs.append((x+(b-a)*.5)/width+.5)
            x+=b-a+gap
        (CACHE/(stem+'.json')).write_text(json.dumps(list(zip(names,xs))))
    bpy.ops.object.light_add(type='SUN',rotation=(.78,-.62,-.1))
    bpy.context.object.data.energy=3.1
    bpy.context.object.data.angle=.14
    bpy.ops.object.camera_add(location=V(center)+V((0,-cos(tilt),sin(tilt)))*65,rotation=(pi/2-tilt,0,0))
    sc.camera=bpy.context.object
    sc.camera.data.type='ORTHO'
    sc.camera.data.ortho_scale=width
    for bare in ([False,True] if len(names)>1 else [False]):
        for ob in leaves: ob.hide_render=bare
        sc.render.filepath=str(CACHE/(stem+('-wood' if bare else '')+'.png'))
        bpy.ops.render.render(write_still=True)

for j,items in enumerate(rows): plate(items,66,[12.4,15.7,11.9,9.35,13.2][j],(0,0,[5.85,7.5,5.54,4.32,6.27][j]),'row'+str(j))
plate(['ezCamphor_v1'],5.6,4,(.6,0,6.27),'camphor',-.32)
plate(['ezShoreWillow_v2'],5.1,3.65,(-2.55,-1.2,4.85),'willow',-.12)
plate(['ezMetasequoia_v1'],3.75,2.68,(.55,0,6.25),'redwood',-.25)
plate(['ezCamphor_v1'],2.65,1.89,(0,0,.79),'flare',.11)
for season in ['spring','summer','autumn','winter']:
    plate(['ezMaple_v2'],10.1,7.8,(0,0,3.45),'acer-'+season,season=season)
plate(['ezMaple_v1'],1.62,1.13,(1.29,-.21,4.42),'maple',-.2)
