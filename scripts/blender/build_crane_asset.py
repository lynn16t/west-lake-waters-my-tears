"""Build and photograph the release crane. Blender 5.x, no external assets.

D:/Blender/blender.exe -b -t 6 --factory-startup --python-exit-code 1 -P scripts/blender/build_crane_asset.py
Metres. Forward +Y in Blender, -Z in Three.js. Rotate local Z in Three.js
by -beat for wing_left and +beat for wing_right to raise the wings.
"""
import json
import struct
from math import cos, sin, pi, tau, radians
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector as V, Quaternion, Matrix

ROOT = Path(__file__).resolve().parents[2]
GLB = ROOT / 'public/assets/models/wildlife/crane_release.glb'
PREVIEW = ROOT / '.qa/crane_preview.png'
WHITE = (0.99, 0.976, 0.926)
PEARL = (0.86, 0.91, 0.885)
INK = (0.016, 0.026, 0.032)
BLACK = (0.005, 0.009, 0.012)
RED = (0.81, 0.023, 0.011)
GOLD = (0.91, 0.39, 0.065)
SHOULDER = (0.078, 0.078, 0.145)


def tint(rgb, factor):
    return tuple(min(1, c * factor) for c in rgb)


def plumage():
    # One shared feather tile. The margin is neutral for skin, beak and eyes.
    y, x = np.mgrid[0:256, 0:96] / np.array([255, 95])[:, None, None]
    u = abs(x - .5) / .44
    phase = 62 * y - 7 * u - 2 * u**2 + .22 * np.sin(y * 66)
    barbs = .033 * np.sin(tau * phase) + .018 * np.sin(phase * 17)
    shaft = np.exp(-((u / (.045 - .028 * y)) ** 2))
    value = .94 - .17 * u**3 - .09 * (1 - y)**2 + barbs + .12 * shaft
    rough = .81 - .16 * shaft + 1.45 * barbs + .046 * u
    mat = bpy.data.materials.new('Silk and slate')
    if not mat.node_tree:
        mat.use_nodes = True
    mat.use_backface_culling = False
    tree = mat.node_tree
    bsdf = tree.nodes.get('Principled BSDF')
    for name, data, margin in [('Base Color', value, 1), ('Roughness', rough, .73)]:
        img = bpy.data.images.new(name, width=96, height=256, alpha=False)
        img.colorspace_settings.name = 'Non-Color' if name == 'Roughness' else 'sRGB'
        pixels = np.ones((256, 96, 4), dtype=np.float32)
        pixels[:, :, :3] = np.where(u > 1.05, margin, data.clip(0, 1))[:, :, None]
        img.pixels.foreach_set(pixels.ravel())
        img.pack()
        tex = tree.nodes.new('ShaderNodeTexImage')
        tex.image = img
        tree.links.new(tex.outputs[0], bsdf.inputs[name])
    return mat


class Mesh:
    """A single indexed glTF primitive, with smooth normals across paint seams."""
    def __init__(self, name, side=1):
        self.name, self.side = name, side
        self.points, self.uvs, self.colors, self.faces = [], [], [], []

    def point(self, xyz, color, uv=(.022, .5)):
        self.points.append(V(xyz))
        self.uvs.append(uv)
        self.colors.append(color)
        return len(self.points) - 1

    def face(self, vertices, paint=None):
        self.faces.append((vertices if self.side > 0 else vertices[::-1], paint))

    def bridge(self, a, b, paint=None):
        for j in range(len(a)):
            k = (j + 1) % len(a)
            self.face([a[j], a[k], b[k], b[j]], paint(j) if paint else None)

    def finish(self, parent, mat, pivot=(0, 0, 0)):
        offset = V(pivot)
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata([(self.side * p.x, p.y, p.z) for p in self.points], [],
                         [indices for indices, _ in self.faces])
        mesh.transform(Matrix.Translation(-offset))
        mesh.materials.append(mat)
        uv = mesh.uv_layers.new(name='Vanes')
        color = mesh.color_attributes.new(name='Pigment', type='FLOAT_COLOR', domain='CORNER')
        for poly, (indices, paint) in zip(mesh.polygons, self.faces):
            poly.use_smooth = True
            for i, v in zip(poly.loop_indices, indices):
                uv.data[i].uv = self.uvs[v]
                color.data[i].color = (*(paint or self.colors[v]), 1)
        mesh.update()
        mesh.calc_loop_triangles()
        print(self.name, len(mesh.loop_triangles), 'triangles', flush=True)
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(obj)
        obj.parent = parent
        obj.location = offset
        return obj


def loft(mesh, path, n, pigment, markings=None, angle=None):
    # Each elliptical section is normal to the centreline, even in the neck bend.
    centers = [V(row[:3]) for row in path]
    previous = None
    for i, (x, y, z, width, depth) in enumerate(path):
        tangent = (centers[min(i + 1, len(path)-1)] - centers[max(i-1, 0)]).normalized()
        up = V((1, 0, 0)).cross(tangent).normalized()
        across = tangent.cross(up)
        ring = []
        for j in range(n):
            a = angle(i, j) if angle else tau*j/n
            p = centers[i] + across*(width*sin(a)) + up*(depth*cos(a))
            ring.append(mesh.point(p, pigment(i, a)))
        if previous is None:
            mesh.face(ring[::-1])
        else:
            mesh.bridge(previous, ring, (lambda j: markings(i, j)) if markings else None)
        previous = ring
    mesh.face(previous)


def head_and_body(m):
    # Rump through keel, crop, extended cervical S and skull in one surface.
    profile = [(-.390,.055,.016,.012), (-.338,.067,.068,.037), (-.268,.076,.104,.071),
               (-.167,.080,.132,.103), (-.069,.078,.153,.128), (.034,.080,.158,.142),
               (.124,.086,.146,.143), (.192,.098,.122,.121), (.247,.118,.094,.096),
               (.291,.143,.069,.070), (.333,.173,.053,.054), (.373,.215,.043,.045),
               (.398,.265,.038,.040), (.405,.321,.035,.037), (.401,.374,.032,.034),
               (.400,.419,.030,.031), (.405,.462,.029,.031), (.422,.501,.029,.031),
               (.451,.534,.030,.032), (.487,.554,.031,.034), (.521,.564,.034,.037),
               (.546,.568,.040,.043), (.566,.571,.046,.051), (.592,.574,.049,.055),
               (.615,.575,.048,.054), (.635,.573,.042,.046), (.653,.572,.032,.033),
               (.667,.571,.017,.019)]

    def pigment(i, a):
        if i <= 9:
            return tint(WHITE, .91 + .09*cos(a) - .08*max(0, 3-i))
        return tint(INK, .77 + .28*cos(a))

    def markings(i, j):
        sector = min(j, 11-j)
        if i >= 10:
            if 22 <= i <= 26 and sector < 2:
                return RED if i != 22 else tint(RED, .72)
            if sector < 2 and i <= 21:
                return PEARL if i < 19 else WHITE
            return BLACK if i > 20 else INK

    # Let the two colour boundaries follow the nape and the rounded crown.
    def paint_angle(i, j):
        if i < 9:
            return tau*j/12
        border = [39, 32, 34, 39, 43, 47, 49, 52, 54, 57, 60, 63, 62,
                  46, 56, 61, 58, 45, 17, 34][i-9]
        k = min(j, 12-j)
        degrees = border*k/2 if k < 2 else border+(180-border)*(k-2)/4
        return radians(degrees if j <= 6 else -degrees)

    # Subdivide the belly and neck silhouette selectively, saving the budget
    # for individual flight feathers. Keep the painted landmarks at their knots.
    sections = []
    knots = []
    for i, p in enumerate(profile):
        if i in (4, 5, 7, 8, 12):
            a, b, c, d = profile[i-2:i+2]
            mid = tuple((9*(v+w)-u-x)/16 for u, v, w, x in zip(a,b,c,d))
            sections.append((0, *mid))
            knots.append(i-1)
        sections.append((0, *p))
        knots.append(i)
    loft(m, sections, 12, lambda i,a: pigment(knots[i],a),
         lambda i,j: markings(knots[i],j), lambda i,j: paint_angle(knots[i],j))
    # Slightly convex culmen and a darker lower mandible meet at a fine point.
    bill = [(.644,.570,.022,.021), (.667,.570,.020,.019), (.707,.568,.014,.015),
            (.780,.562,.007,.008), (.833,.556,.0009,.001)]
    def horn(i, a):
        return tint((.51, .43, .22), (.48, .77, 1, 1.18, .51)[i] * (.8 + .2*cos(a)))
    loft(m, [(0, *r) for r in bill], 8, horn)
    for s in (-1, 1):
        # Nested iris, pupil and tear-film glint on the lateral plane of the face.
        for radius, x, y, z, c in [(.0115,.048,.607,.579,INK), (.0085,.049,.607,.579,GOLD),
                                    (.0057,.050,.607,.579,BLACK), (.0019,.051,.609,.582,WHITE),
                                    (.0023,.0179,.682,.576,BLACK)]:
            rim = [m.point((s*x, y+radius*cos(j*tau/12)*(2.6 if y>.65 else 1),
                            z+s*radius*sin(j*tau/12)), c) for j in range(12)]
            m.face(rim)
        for i in range(len(bill)-1):
            line = []
            for y, z, w, d in bill[i:i+2]:
                for v in (-.16, -.025):
                    line.append(m.point((s*(w+.00015), y, z+d*v), BLACK))
            m.face([line[0], line[1], line[3], line[2]])


def legs(m):
    for s in (-1, 1):
        # Stagger the hocks and lifted feet as the toes leave the lake.
        drop = .066 if s == 1 else 0
        leg = [(-.070,.035,.038), (-.166,.007,.035), (-.224,-.013,.020),
               (-.253,-.025,.011), (-.419,-.086,.009), (-.478,-.107,.013),
               (-.496,-.111,.014), (-.518,-.118,.009), (-.722,-.200,.007),
               (-.785,-.229,.010), (-.798,-.237,.009)]
        def shade(i, a):
            base = WHITE if i < 3 else ((.065,.072,.071) if i in (5,6,9) else (.034,.046,.049))
            return tint(base, .88 + .21 * sin(a))
        loft(m, [(s*(.041+.002*i), y, z-drop*i/10, r, r) for i, (y,z,r) in enumerate(leg)], 6, shade)
        for toe in (-1, 0, 1, 2):
            length = (.132, .111, .041)[abs(toe)]
            spread = .034*toe if toe != 2 else -.008*s
            base = V((s*.061, -.789, -.232-drop))
            path = []
            for t, r in [(0,.0058), (.52,.0047), (.86,.0036), (1,.0007)]:
                p = base + V((spread*t, -length*t, length*t*(1 if toe == 2 else -.44-.34*t*t)))
                path.append((*p, r, r))
            loft(m, path, 4, lambda i, a: BLACK if i == 3 else (.047,.055,.052))


def vane(m, start, end, width, color, *, sweep=0, bow=0, full=True):
    # An asymmetric, arched vane. Two slopes share the rachis. The tip is
    # tapered separately so the outer primaries can separate under load.
    stem, tip = V(start), V(end)
    axis = tip - stem
    normal = V((-axis.y, axis.x, 0)).normalized()
    steps = [(0, .34), (.34, .97), (.66, 1), (.86, .74), (.96, .39)] if full else [
        (0, .46), (.54, 1), (.84, .63)]
    previous = None
    for t, taper in steps:
        curve = 4*t*(1-t)
        p = stem.lerp(tip, t) + normal*(sweep*curve)
        p.z += bow * curve
        row = []
        for v in (-1, 0, 1):
            q = p + normal * (width*taper*v*(.57 if v<0 else .43))
            # Carry the local span slope through the vane to avoid a staircase
            # across adjoining secondaries on the raised wing.
            if m.name != 'crane_body':
                slope = .54 * min(1, max(0, (.77-p.x)*6))
                q.z += (q.x-p.x)*slope
            q.z += width*taper*(.070 if v == 0 else -.013*v)
            row.append(m.point(q, tint(color, .83 + .16*t + (.055 if not v else 0)),
                               (.5 + .43*taper*v, t)))
        if previous:
            for j in (0, 1):
                m.face([previous[j], row[j], row[j+1], previous[j+1]])
        previous = row
    finish = m.point(tip, color, (.5, 1))
    for j in (0, 1):
        m.face([previous[j], finish, previous[j+1]])


def tail(m):
    for i in range(-4, 5):
        f = abs(i)/4
        vane(m, (.015*i, -.19, .094-.012*f), (.029*i, -.515+.073*f*f, .011+.028*f),
             .061, tint(INK, 1.15+f), sweep=.004*i, bow=.029)
    for i in range(-2, 3):
        vane(m, (.023*i, -.172, .15), (.039*i, -.435+.015*abs(i), .065),
             .076, PEARL, bow=.024, full=False)


def wing(m):
    # Leading edge, trailing edge, elevation and half thickness of the arm.
    stations = [(.052,.198,-.136,.146,.064), (.128,.190,-.155,.169,.060),
                (.235,.163,-.153,.212,.051), (.355,.142,-.145,.279,.044),
                (.482,.168,-.102,.354,.034), (.580,.197,-.055,.404,.029),
                (.656,.212,-.019,.429,.025), (.730,.204,.033,.441,.020),
                (.807,.164,.084,.441,.011), (.849,.134,.113,.436,.005)]
    foil = [(1,0), (.93,.78), (.68,1), (.31,.77), (0,.04), (.32,-.39), (.76,-.71), (.95,-.66)]
    for i, (x, leading, trailing, z, depth) in enumerate(stations):
        row = []
        for u, v in foil:
            p = (x, trailing + u*(leading-trailing), z + depth*v + .048*(u-.45))
            row.append(m.point(p, tint(WHITE, .89 + .11*u + .035*v)))
        if i:
            m.bridge(previous, row)
        else:
            m.face(row[::-1])
        previous = row
    m.face(row)

    def level(x):
        for a, b in zip(stations, stations[1:]):
            if x <= b[0]:
                return a[3]+(b[3]-a[3])*(x-a[0])/(b[0]-a[0])
        return stations[-1][3]

    # Long white fingers, swept backward, with the distal joints flexed down.
    fingers = [(1.134,.230,.407), (1.206,.139,.366), (1.230,.045,.327),
               (1.229,-.053,.300), (1.209,-.145,.280), (1.162,-.220,.271),
               (1.098,-.282,.270), (1.021,-.314,.275), (.947,-.338,.277),
               (.876,-.352,.278), (.811,-.361,.275)]
    for i, tip in enumerate(fingers):
        x = .759 - .013*i
        vane(m, (x,.150-.013*i,level(x)-.006), tip, .090 if i < 6 else .116,
             tint(WHITE, 1-.009*i), sweep=.027, bow=.036-.002*i)

    # Black secondaries and the longer, drooping tertials nearest the back.
    for i in range(14):
        t = i/13
        x = .104 + t*.517
        end = (.135+.61*t, -.512+.155*t+.037*sin(t*pi), .016+.243*t-.026*sin(t*tau))
        vane(m, (x,-.099+.107*t**3,level(x)-.020), end, .096+.016*(1-t),
             tint(INK, 1.23+.26*cos(i*2.4)), sweep=.012, bow=.021)

    # Two staggered rows of coverts overlap the dark remiges and wrist.
    for row, count in enumerate((17, 13)):
        for i in range(count):
            t = i/(count-1)
            x = .089 + .602*t
            height = level(x)
            y = .111+.026*cos(t*tau)
            d = .072 - .045*t
            end_x = x+.031+.202*t**4
            end_y = -.227+.186*t**3+.012*cos(t*tau)+row*.108+.012*sin(i*3.8)
            end_z = level(end_x)-.021-.048*t**5 + row*(.073-.037*t)
            vane(m, (x,y+row*.017,height+d*.65), (end_x,end_y,end_z),
                 .090+row*.019+.021*t**3, tint(WHITE, .967+.031*sin(3.4*i)),
                 sweep=.009, bow=.041-.015*t+row*.001, full=False)


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    root = bpy.data.objects.new('crane_release', None)
    bpy.context.collection.objects.link(root)
    material = plumage()
    body = Mesh('crane_body')
    head_and_body(body)
    legs(body)
    tail(body)
    body.finish(root, material)
    x, y, z = SHOULDER
    for side, name in [(-1,'wing_left'), (1,'wing_right')]:
        surface = Mesh(name, side)
        wing(surface)
        surface.finish(root, material, (side*x, y, z))
    GLB.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(GLB), export_format='GLB', export_yup=True,
        export_vertex_color='ACTIVE', export_animations=False, export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=8, export_draco_position_quantization=16,
        export_draco_normal_quantization=12, export_draco_texcoord_quantization=13)
    data = GLB.read_bytes()
    size, = struct.unpack_from('<I', data, 12)
    doc = json.loads(data[20:20+size])
    assert 'KHR_draco_mesh_compression' in doc['extensionsRequired']
    triangles = 0
    for mesh in doc['meshes']:
        primitive, = mesh['primitives']
        assert 'KHR_draco_mesh_compression' in primitive['extensions']
        assert {'NORMAL', 'COLOR_0', 'TEXCOORD_0'} <= primitive['attributes'].keys()
        triangles += doc['accessors'][primitive['indices']]['count']//3
    print('Exported', triangles, 'triangles,', len(data), 'bytes', flush=True)
    assert 1500 <= triangles <= 3500
    assert len(doc['images']) == 2
    return triangles


def preview(count):
    # Reopen the compressed file and arrange three instances on one orthographic
    # plate. No intermediate PNGs, lights or camera nodes in the shipped asset.
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=str(GLB))
    root = sc.objects['crane_release']
    parts = list(root.children)
    assert sum(len(p.data.polygons) for p in parts) == count
    for sign, name in [(-1,'wing_left'), (1,'wing_right')]:
        obj = sc.objects[name]
        assert obj.parent == root and obj.type == 'MESH'
        assert (obj.location - V((sign*SHOULDER[0], *SHOULDER[1:]))).length < 1e-5
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 12
    sc.cycles.max_bounces = 3
    sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = 2400, 1440
    sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.world = bpy.data.worlds.new('Lake fill')
    if not sc.world.node_tree:
        sc.world.use_nodes = True
    tree = sc.world.node_tree
    light = tree.nodes.get('Background')
    light.inputs[0].default_value = (.72, .82, .87, 1)
    light.inputs[1].default_value = .82
    paper = tree.nodes.new('ShaderNodeBackground')
    ramp = tree.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = (.098, .174, .186, 1)
    ramp.color_ramp.elements[1].color = (.28, .393, .372, 1)
    separate = tree.nodes.new('ShaderNodeSeparateXYZ')
    tree.links.new(tree.nodes.new('ShaderNodeTexCoord').outputs['Window'], separate.inputs[0])
    tree.links.new(separate.outputs[1], ramp.inputs[0])
    tree.links.new(ramp.outputs[0], paper.inputs[0])
    mix = tree.nodes.new('ShaderNodeMixShader')
    tree.links.new(tree.nodes.new('ShaderNodeLightPath').outputs[0], mix.inputs[0])
    tree.links.new(light.outputs[0], mix.inputs[1])
    tree.links.new(paper.outputs[0], mix.inputs[2])
    tree.links.new(mix.outputs[0], tree.nodes.get('World Output').inputs[0])
    bpy.ops.object.camera_add(location=(0, 0, 12))
    sc.camera = bpy.context.object
    sc.camera.data.type = 'ORTHO'
    sc.camera.data.ortho_scale = 6
    for direction, power, color in [((-.4,.7,1), 2.2,(1,.946,.821)),
                                     ((.45,-.7,-.3), 1.4,(.73,.88,1))]:
        bpy.ops.object.light_add(type='SUN')
        sun = bpy.context.object
        sun.rotation_euler = V(direction).to_track_quat('Z','Y').to_euler()
        sun.data.angle = .46
        sun.data.energy = power
        sun.data.color = color

    def display(center, bounds, direction, roll, beat):
        rotation = Quaternion((0,0,1), radians(roll)) @ V(direction).to_track_quat('Z','Y').inverted()
        objects = []
        vertices = []
        for part in parts:
            copy = part.copy()
            copy.parent = None
            side = {'wing_left':-1, 'wing_right':1}.get(part.name, 0)
            transform = rotation.to_matrix().to_4x4() @ part.matrix_local @ Matrix.Rotation(
                radians(-side*beat), 4, 'Y')
            objects.append((copy, transform))
            vertices.extend(transform @ v.co for v in part.data.vertices)
        lo, hi = V(np.min(vertices, axis=0)), V(np.max(vertices, axis=0))
        scale = min(bounds[i]/(hi[i]-lo[i]) for i in range(2))
        offset = V((*center, 0)) - (hi+lo)*(.5*scale)
        for obj, transform in objects:
            sc.collection.objects.link(obj)
            obj.matrix_world = Matrix.Translation(offset) @ Matrix.Scale(scale, 4) @ transform

    display((-.99, -.02), (3.77, 3.12), (-1, -.69, .64), -11, 5)
    display((2, .80), (1.76, 1.33), (-1, .081, .065), 0, 15)
    display((2, -.88), (1.76, 1.30), (0, -.001, 1), 0, 0)
    for o in [*parts, root]:
        bpy.data.objects.remove(o, do_unlink=True)
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGB'
    PREVIEW.parent.mkdir(exist_ok=True)
    sc.render.filepath = str(PREVIEW)
    bpy.ops.render.render(write_still=True)
    print('Preview', PREVIEW.stat().st_size, 'bytes')


if __name__ == '__main__':
    preview(build())
