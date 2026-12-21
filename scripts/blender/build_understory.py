"""blender -b --factory-startup --python-exit-code 1 -P scripts/blender/build_understory.py

Build an editable specimen sheet from the same indexed meshes used by the game.
No public assets are written. Each object's origin is its planting point.
"""
import json
from pathlib import Path
import subprocess

import bpy
from mathutils import Vector


HERE = Path(__file__).resolve().parent
OUT = HERE / 'previews'
OUT.mkdir(exist_ok=True)
NAMES = {
    'shrubAzalea': '杜鹃', 'shrubBamboo': '矮竹', 'shrubShore': '滨水灌丛', 'reed': '芦苇',
    'fernCyrtomium': '贯众', 'fernWoodwardia': '狗脊蕨', 'fernBracken': '芒萁', 'herbHosta': '玉簪',
    'herbOphiopogon': '麦冬', 'grass': '岸草', 'herbIris': '溪荪', 'shortGrass': '草坪',
}

# Keep the source geometry, wind weights and colour gradients in one place.
source = """
import { inkGeometry } from './src/ink-flora.js';
const rows=[];
for (const name of process.argv.slice(1)) {
  const g=inkGeometry(name);
  const a=g.attributes;
  const data={name,indices:Array.from(g.index.array)};
  for(const key of ['position','normal','color','plantFlex']) {
    if(a[key].count!==a.position.count || !a[key].array.every(Number.isFinite)) throw Error(name+' '+key);
    data[key]=Array.from(a[key].array);
  }
  g.computeBoundingBox();
  if(g.boundingBox.min.y>0 || g.boundingBox.max.y<=0) throw Error(name+' missing soil contact');
  rows.push(data);
}
process.stdout.write(JSON.stringify(rows));
"""
rows = json.loads(subprocess.check_output(
    ['node', '--input-type=module', '-e', source, *NAMES], cwd=HERE.parents[1]))

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.name = '西湖林下植物'
sc.unit_settings.system = 'METRIC'
sc.render.engine = 'CYCLES'
sc.cycles.samples = 10
sc.cycles.max_bounces = 3
sc.cycles.use_denoising = True
sc.render.resolution_x, sc.render.resolution_y = 1600, 1080
sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = 'JPEG'
sc.render.image_settings.quality = 96
sc.world = bpy.data.worlds.new('Skylight')
sc.world.color = (.45, .51, .6)
sc.view_settings.view_transform = 'AgX'
sc.view_settings.look = 'AgX - Medium High Contrast'

def collection(name):
    group = bpy.data.collections.new(name)
    sc.collection.children.link(group)
    return group

specimens = collection('林下与岸边植物')
studio = collection('摄影台')
mat = bpy.data.materials.new('叶色与叶脉')
if bpy.app.version < (5, 0, 0):
    mat.use_nodes = True
nt = mat.node_tree
colors = nt.nodes.new('ShaderNodeVertexColor')
colors.layer_name = 'LeafColor'
colors.location = (-450, 160)
bsdf = nt.nodes.get('Principled BSDF')
bsdf.inputs['Roughness'].default_value = .72
nt.links.new(colors.outputs['Color'], bsdf.inputs['Base Color'])

def triples(a):
    return list(zip(a[0::3], a[1::3], a[2::3]))

for row in rows:
    key = row['name']
    name = NAMES[key]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(x, -z, y) for x,y,z in triples(row['position'])], [], triples(row['indices']))
    if mesh.validate() or any(f.area == 0 for f in mesh.polygons):
        raise ValueError(name)
    mesh.polygons.foreach_set('use_smooth', [True]*len(mesh.polygons))
    # Cycles shades closed blades using their geometric normals. The web
    # renderer's upward grass normals are intended for distant direct light.
    if key not in ('shortGrass', 'grass'):
        mesh.normals_split_custom_set_from_vertices([(x, -z, y) for x,y,z in triples(row['normal'])])
    attr = mesh.color_attributes.new(name='LeafColor', type='FLOAT_COLOR', domain='POINT')
    attr.data.foreach_set('color', [c for rgb in triples(row['color']) for c in (*rgb, 1)])
    for i, channel in enumerate(('Sway', 'Flutter')):
        mesh.attributes.new(channel, 'FLOAT', 'POINT').data.foreach_set('value', row['plantFlex'][i::2])
    mesh.materials.append(mat)
    mesh.update()
    ob = bpy.data.objects.new(name, mesh)
    ob['plantKind'] = key
    n = list(NAMES).index(key)
    ob.location = ((n%4-1.5)*2.68, [3.15, 0, -3.15][n//4], 0)
    specimens.objects.link(ob)

def place(obj, xyz, focus):
    studio.objects.link(obj)
    obj.location = xyz
    obj.rotation_euler = (Vector(focus)-obj.location).to_track_quat('-Z', 'Y').to_euler()

floor = bpy.data.meshes.new('Ground')
floor.from_pydata([(-30,-30,0),(30,-30,0),(30,30,0),(-30,30,0)], [], [(0,1,2,3)])
ground = bpy.data.materials.new('暖灰')
ground.diffuse_color = (.43,.425,.37,1)
floor.materials.append(ground)
studio.objects.link(bpy.data.objects.new('地平面', floor))
light = bpy.data.lights.new('Softbox', 'AREA')
light.energy, light.size = 1450, 4
place(bpy.data.objects.new('主光', light), (-4,-3,7), (0,0,0))
camera = bpy.data.cameras.new('Orthographic')
camera.type = 'ORTHO'
camera.ortho_scale = 10.9
sc.camera = bpy.data.objects.new('全景', camera)
place(sc.camera, (0,-12,10), (0,0,.27))
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == 'VIEW_3D':
            area.spaces.active.shading.color_type = 'VERTEX'
            area.spaces.active.region_3d.view_perspective = 'CAMERA'
            area.spaces.active.overlay.show_overlays = False

sc.render.filepath = '//understory-mixed.jpg'
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / 'understory-mixed.blend'), compress=True, relative_remap=False)
bpy.ops.render.render(write_still=True)
print('Understory meshes', len(rows), 'triangles', sum(len(row['indices'])//3 for row in rows))
