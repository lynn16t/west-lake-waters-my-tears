"""Re-import the shipped GLBs and photograph them under the local day sky."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from westlake import *


def render(title,folder,items,width,pitch=.26,angle=.37):
    if ARGS and title not in ARGS: return
    sc = reset()
    sc.cycles.samples = 8
    sc.cycles.use_denoising = True
    sc.world = bpy.data.worlds.new('day')
    sc.world.use_nodes = True
    nt = sc.world.node_tree
    sky = nt.nodes.new('ShaderNodeTexEnvironment')
    sky.image = bpy.data.images.load(str(ASSET/'hdri/day.hdr'))
    nt.links.new(sky.outputs[0],nt.nodes.get('Background').inputs[0])
    sc.world.node_tree.nodes.get('Background').inputs[1].default_value = .75
    sc.render.resolution_x,sc.render.resolution_y = 1560,880
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'JPEG'
    sc.render.image_settings.quality = 92
    out = HERE/'previews'
    out.mkdir(exist_ok=True)
    sc.render.filepath = str(out/(title+'.jpg'))
    for name,x,y,scale in items:
        old = set(sc.objects)
        bpy.ops.import_scene.gltf(filepath=str(ASSET/'models'/folder/(name+'.glb')))
        for ob in set(sc.objects)-old:
            if not ob.parent:
                ob.location = (x,y,0)
                ob.scale *= scale
                ob.rotation_euler.z = -angle
    if title=='leifeng_terrace':
        sections=[(-500,0),(47,0),(79,-8.45),(99,-8.45),(131,-16.9),(147,-16.9),(185.8,-26),(500,-26)]
        ground=Shape()
        for (a,ha),(b,hb) in zip(sections,sections[1:]):
            ground.face('stone',[(-500,-b,hb-.09),(500,-b,hb-.09),(500,-a,ha-.09),(-500,-a,ha-.09)])
        ground.object('Hillside').data.materials.clear()
    else:
        bpy.ops.mesh.primitive_plane_add(size=width*10,location=(0,0,-.009))
    mat = bpy.data.materials.new('clay')
    mat.use_nodes = True
    mat.node_tree.nodes.get('Principled BSDF').inputs[0].default_value = (.36,.38,.32,1)
    bpy.context.object.data.materials.append(mat)
    bpy.ops.object.light_add(type='SUN',rotation=(.68,-.58,-.14))
    bpy.context.object.data.energy = 3.2
    bpy.context.object.data.angle = .098
    bpy.ops.object.camera_add(location=(0,-width,width*(.18+math.tan(pitch))),rotation=(pi/2-pitch,0,0))
    sc.camera = bpy.context.object
    if title=='leifeng_terrace':
        sc.camera.location.z = width*math.tan(pitch)+13
        sc.camera.location.x = width*sin(angle)
        sc.camera.location.y = -width*cos(angle)-74
        sc.camera.rotation_euler.z = angle
    sc.camera.data.type = 'ORTHO'
    sc.camera.data.ortho_scale = width
    bpy.ops.render.render(write_still=True)


render('pavilions','arch',[('pavilion_tianxiajing',-5.9,-1,1),('pavilion_fanghe',4.12,1,.89)],21)
render('wenlan','arch',[('hall_wenlan',0,0,1)],32,.18)
render('louwailou','arch',[('hall_louwailou',0,0,1)],39,.2)
render('garden','arch',[('garden_taihu',0,1,1),('garden_bench',-2.49,-.8,1),('garden_mooring',1.58,-1,1),('garden_lantern',3.1,-.6,1),('garden_planter',-2.8,2,1)],9,.33)
render('bridge','arch',[('bridge_duan',0,0,1)],29,.152,.32)
render('leifeng_terrace','arch',[('pagoda_leifeng',0,0,1)],269,.48,1.03)
render('pagodas','arch',[('pagoda_leifeng',-27,-13,1),('pagoda_baochu',43,2,1.5)],164,.21)
