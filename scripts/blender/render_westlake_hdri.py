import bpy
from math import radians
from pathlib import Path

output = Path(__file__).resolve().parents[2] / 'public/assets/hdri'
output.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 4
scene.cycles.use_denoising = False
scene.render.resolution_x, scene.render.resolution_y = 1024, 512
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'HDR'
bpy.ops.object.camera_add(rotation=(radians(90), 0, 0))
scene.camera = bpy.context.object
scene.camera.data.type = 'PANO'
scene.camera.data.panorama_type = 'EQUIRECTANGULAR'
world = bpy.data.worlds.new('West Lake')
scene.world = world
world.use_nodes = True
nodes = world.node_tree.nodes
sky = nodes.new('ShaderNodeTexSky')
sky.sky_type = 'MULTIPLE_SCATTERING'
sky.altitude = 10
sky.sun_rotation = radians(135)
sky.sun_disc = False
background = nodes.get('Background')
world.node_tree.links.new(sky.outputs[0], background.inputs[0])
for name, elevation, haze, exposure in [('day', 34, 1.25, .085), ('gold', 7, 1.8, .25), ('mist', 16, 3.2, .17)]:
    sky.sun_elevation = radians(elevation)
    sky.aerosol_density = haze
    background.inputs[1].default_value = exposure
    scene.render.filepath = str(output / f'{name}.hdr')
    bpy.ops.render.render(write_still=True)
