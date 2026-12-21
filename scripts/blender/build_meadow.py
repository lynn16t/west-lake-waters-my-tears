"""blender -b --factory-startup --python-exit-code 1 -P scripts/blender/build_meadow.py

Create the planted GLB and a small editable Cycles scene in metric units.
The five mesh origins mark soil height. Vertex colours are linear RGB.
"""
from math import cos, sin, sqrt, tau
from pathlib import Path
from random import Random

import bpy
from mathutils import Vector


here = Path(__file__).resolve().parent
out = here.parents[1] / 'public/assets/models/grass'
preview = here / 'previews'
out.mkdir(parents=True, exist_ok=True)
preview.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.render.engine = 'CYCLES'
scene.world = bpy.data.worlds.new('Sky')
scene.world.color = (.50, .62, .76)
material = bpy.data.materials.new('Meadow')
nodes = material.node_tree.nodes
leaf_colour = nodes.new('ShaderNodeVertexColor')
leaf_colour.layer_name = 'LeafColor'
leaf_colour.location = (-460, 240)
bsdf = nodes.get('Principled BSDF')
bsdf.inputs['Roughness'].default_value = .76
material.node_tree.links.new(leaf_colour.outputs['Color'], bsdf.inputs['Base Color'])
Z = Vector((0, 0, 1))
rng = Random(71420)
uniform = rng.uniform


def ray(a):
    return Vector((cos(a), sin(a), 0))


class Clump:
    def __init__(self):
        self.points, self.colours, self.faces = [], [], []

    def shoot(self, path, radii, tones, yaw, fold=.20, twist=0):
        # Taper a closed triangular section to a single tip along the bent midrib.
        for i, radius in enumerate(radii):
            tangent = (path[i+1] - path[max(0, i-1)]).normalized()
            v = tangent.cross(ray(yaw + i*twist)).normalized()
            u = v.cross(tangent)
            base = len(self.points)
            for side, ridge, value in ((-1, -.4, .89), (1, -.4, 1), (0, .6, 1.17)):
                self.points.append(path[i] + radius*(u*side + v*(fold*ridge)))
                self.colours.append(tones[i]*value)
            if i == 0:
                self.faces.append((base, base+2, base+1))
            else:
                for j in range(3):
                    a, b = base+j, base+(j+1)%3
                    self.faces.append((a-3, b-3, b, a))
        tip = len(self.points)
        self.points.append(path[-1])
        self.colours.append(tones[-1])
        for j in range(3):
            self.faces.append((base+j, base+(j+1)%3, tip))

    def object(self, name):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points, [], self.faces)
        if mesh.validate() or any(f.area <= 0 for f in mesh.polygons):
            raise ValueError(name)
        mesh.polygons.foreach_set('use_smooth', [True]*len(mesh.polygons))
        attr = mesh.color_attributes.new(name='LeafColor', type='FLOAT_COLOR', domain='POINT')
        attr.data.foreach_set('color', [k for c in self.colours for k in (*c, 1)])
        mesh.materials.append(material)
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        scene.collection.objects.link(obj)
        return obj


def grass(name, count, height, spread, half_width, tint):
    clump = Clump()
    for i in range(count):
        a = 2.39996*i + uniform(-.3, .3)
        root = ray(a)*(.13*sqrt(rng.random())) - .018*Z
        tall = rng.random()
        reach = spread*uniform(.6, 1.1)*(1.23 - .58*tall)
        length = height*(.54 + .55*tall)
        d = ray(a + uniform(-.96, .96))
        bend = uniform(.14, .67) + .42*(1-tall)
        side = Z.cross(d)*uniform(-.03, .03)
        blade = [root + d*(reach*t*(.16+.84*t)) + side*t**3 + Z*(length*t*(1+bend-bend*t*1.22))
                 for t in (0, .40, .74, 1)]
        w = half_width*uniform(.66, 1.21)
        tone = Vector(tint)*uniform(.73, 1.26)
        tip = tone.lerp(Vector((.38, .32, .074)), uniform(.05, .65) if i%7 == 0 else .07)
        clump.shoot(blade, [w*.66, w, w*.59], [tone*.23, tone*.72, tone, tip*1.26],
                    a + tau/4, twist=uniform(-.35, .35))
    if name == 'foxtail':
        for i in range(3):
            a = i*2.1
            base = ray(a)*.055 - Z*.017
            neck = base + Z*uniform(.37, .54) + ray(a)*.09
            stem = Vector((.155, .21, .042))
            clump.shoot([base, base.lerp(neck, .48)-ray(a)*.03, neck], [.0028, .0019],
                        [stem*.26, stem, stem], a, .95)
            axis = Z*.055 + ray(a)*.048
            head = Vector((.48, .40, .096))
            clump.shoot([neck + axis*t - Z*(.021*t*t) for t in (0, .26, .75, 1)],
                        [.002, .008, .007], [stem, head*.77, head, head*1.2], a, 1.4)
    return clump.object(name)


def clover():
    clump = Clump()
    for i in range(8):
        a = i*2.39996
        base = ray(a)*uniform(.012, .115) - Z*.019
        crown = base + ray(a)*uniform(.02, .05) + Z*uniform(.09, .17)
        green = Vector((.068, .235, .052))*uniform(.63, 1.1)
        clump.shoot([base, base.lerp(crown, .48), crown], [.002, .0017], [green*.29, green*.7, green], a, 1)
        for j in range(3):
            b = a + tau*j/3
            d = ray(b)*uniform(.033, .051) + Z*uniform(-.009, .016)
            leaf = [crown + d*t + Z*(.009*t*(1-t)) for t in (0, .51, .82, 1)]
            clump.shoot(leaf, [.0017, .015, .0155], [green*.5, green*1.48, green, green*.93], b + tau/4)
    return clump.object('clover')


plants = [grass('carpet', 30, .15, .095, .0064, (.142, .248, .042)),
          grass('arch', 24, .29, .19, .008, (.119, .207, .035)),
          grass('foxtail', 18, .31, .13, .007, (.185, .24, .046)),
          grass('sedge', 22, .52, .22, .011, (.094, .22, .063)), clover()]
bpy.ops.export_scene.gltf(filepath=str(out/'meadow.glb'), export_format='GLB', export_yup=True,
                          export_vertex_color='ACTIVE', export_animations=False)

# An editable nursery row and a linked, mixed stand for checking the silhouettes.
for i, obj in enumerate(plants):
    obj.location = ((i-2)*.56, 0, 0)
stand = bpy.data.collections.new('Mixed stand')
scene.collection.children.link(stand)
for i in range(260):
    obj = rng.choices(plants, [.35, .35, .08, .09, .13])[0].copy()
    stand.objects.link(obj)
    obj.location = (uniform(-1.6, 1.6), uniform(.58, 1.78), 0)
    obj.rotation_euler.z = rng.random()*tau
    obj.scale *= uniform(.66, 1.15)
bpy.ops.mesh.primitive_plane_add(size=24)
soil = bpy.data.materials.new('Ground')
soil.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value = (.146, .14, .082, 1)
bpy.context.object.data.materials.append(soil)
bpy.ops.object.light_add(type='SUN', rotation=(.6, -.65, -.28))
bpy.context.object.data.energy = 3.4
bpy.context.object.data.angle = .20
bpy.ops.object.camera_add(location=(.35, -3.6, 1.92))
camera = scene.camera = bpy.context.object
camera.rotation_euler = (Vector((0, .80, .22)) - camera.location).to_track_quat('-Z', 'Y').to_euler()
camera.data.type = 'ORTHO'
camera.data.ortho_scale = 3.06
scene.render.resolution_x, scene.render.resolution_y = 1600, 760
scene.render.resolution_percentage = 100
scene.cycles.samples = 8
scene.cycles.max_bounces = 3
scene.cycles.use_denoising = True
scene.render.image_settings.file_format = 'JPEG'
scene.render.image_settings.quality = 95
scene.render.filepath = '//meadow.jpg'
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(preview/'meadow.blend'))
bpy.ops.render.render(write_still=True)
