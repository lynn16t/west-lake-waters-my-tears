"""Shared geometry, Cycles UV2 baking and WebP/Draco glTF packing. XYZ, front -Y."""
import json, struct, sys, math
from math import sin, cos, pi, tau
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector as V

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
ASSET = ROOT/'public/assets'
TEX = ASSET/'textures'
CACHE = ROOT/'.qa/bake'
CACHE.mkdir(exist_ok=True, parents=True)
ARGS = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
Z = V((0,0,1))
X = V((1,0,0))
Y = V((0,1,0))
# map stem, linear tint, nominal UV repeat in m
MATS = {
    'tile': ('chinese/xiaoxingwa', (1,1,1), 1.8),
    'copper': ('chinese/xiaoxingwa', (.64,.95,.91), 2.8),
    'timber': ('chinese/lacquer-wood', (.55,.58,.56), 1.8),
    'red': ('chinese/lacquer-wood', (1,.6,.5), 1.8),
    'fret': ('chinese/lattice-window', (1,1,1), .85),
    'stone': ('flagstone', (.94,1,1), 2.4),
    'wet': ('rock', (.69,.75,.77), 2),
    'moss': ('rock', (.76,.96,.72), 1.45),
    'lime': ('plaster', (1,.96,.83), 2.5),
    'brick': ('chinese/brick', (.85,.91,.92), 1.5),
    'gold': (None, (.56,.32,.093), 1), 'ink': (None, (.015,.022,.019), 1),
    'interior': (None, (.038,.029,.021), 1), 'wick': (None, (.88,.58,.26),1),
    'bark': ('tree-bark', (.55,.51,.47), 1.65),
}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 12
    scene.cycles.max_bounces = 3
    scene.cycles.transparent_max_bounces = 12
    scene.unit_settings.system = 'METRIC'
    return scene


class Shape:
    def __init__(self):
        self.points, self.faces, self.uv, self.ids, self.names = [], [], [], [], []

    def face(self, name, pts, uv=None):
        pts = list(map(V, pts))
        if name not in self.names:
            self.names.append(name)
        self.ids.append(self.names.index(name))
        self.faces.append(tuple(range(len(self.points),len(self.points)+len(pts))))
        self.points.extend(pts)
        if uv is None:
            n = (pts[1]-pts[0]).cross(pts[-1]-pts[0])
            axis = max(range(3),key=lambda i:abs(n[i]))
            a,b = [(1,2),(0,2),(0,1)][axis]
            r = MATS[name][2]
            uv = [(p[a]/r,p[b]/r) for p in pts]
        self.uv.extend(uv)

    def solid(self, name, bottom, top):
        self.face(name,bottom[::-1])
        self.face(name,top)
        for i in range(len(top)):
            self.face(name,[bottom[i-1], bottom[i], top[i], top[i-1]])

    def box(self, name, c, w, d, h, angle=0):
        a = V((cos(angle),sin(angle),0))*w*.5
        b = V((-sin(angle),cos(angle),0))*d*.5
        self.solid(name,*[[V(c)+Z*z+offset for offset in (-a-b,a-b,a+b,b-a)] for z in (-h*.5,h*.5)])

    def rod(self, name, begin, end, r, top=None, sides=8, phase=0, caps=True):
        a,b = V(begin),V(end)
        v = (b-a).normalized()
        if v.length < .1: return
        u = X if abs(v.z)>.99999 else v.cross(Z).normalized()
        w = v.cross(u)
        rays = [u*cos(tau*i/sides+phase)+w*sin(tau*i/sides+phase) for i in range(sides)]
        lo,hi = [a+p*r for p in rays],[b+p*(r if top is None else top) for p in rays]
        if caps:
            self.face(name,lo[::-1])
            self.face(name,hi)
        height,step = (a-b).length/MATS[name][2],tau*r/sides/MATS[name][2]
        for i in range(sides):
            l,s = i*step,(i+1)*step
            self.face(name,[lo[i-1],lo[i],hi[i],hi[i-1]],[(l,0),(s,0),(s,height),(l,height)])

    def lathe(self,name,c,levels,sides=12):
        for (h,r),(h2,r2) in zip(levels,levels[1:]):
            self.rod(name,V(c)+Z*h,V(c)+Z*h2,r,r2,sides,pi/sides)

    def object(self, name, weld=True):
        import bmesh
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points,[],self.faces)
        for key in self.names:
            mat = bpy.data.materials.get(key) or bpy.data.materials.new(key)
            mat.use_nodes = True
            bsdf = mat.node_tree.nodes.get('Principled BSDF')
            bsdf.inputs['Base Color'].default_value = (*MATS[key][1],1)
            bsdf.inputs['Metallic'].default_value = .64 if key=='gold' else 0
            mesh.materials.append(mat)
        mesh.polygons.foreach_set('material_index',np.array(self.ids,np.int32))
        uv = mesh.uv_layers.new(name='UVMap')
        uv.data.foreach_set('uv',np.array(self.uv,np.float32).ravel())
        if weld:
            bm = bmesh.new()
            bm.from_mesh(mesh)
            bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.00005)
            bm.to_mesh(mesh)
            bm.free()
        mesh.update()
        obj = bpy.data.objects.new(name,mesh)
        bpy.context.scene.collection.objects.link(obj)
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        return obj


def bake(ob, size):
    mesh = ob.data
    mesh.uv_layers.new(name='UV2',do_init=False)
    mesh.uv_layers.active_index = 1
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.12,island_margin=1.25/size,margin_method='FRACTION',rotate_method='AXIS_ALIGNED')
    bpy.ops.object.mode_set(mode='OBJECT')
    image = bpy.data.images.new('AO',size,size,is_data=True)
    for mat in mesh.materials:
        node = mat.node_tree.nodes.new('ShaderNodeTexImage')
        node.image = image
        mat.node_tree.nodes.active = node
    bpy.ops.object.bake(type='AO',margin=2,margin_type='EXTEND',uv_layer='UV2')
    mesh.uv_layers.active_index = 0
    mesh.uv_layers[0].active_render = True
    image.file_format = 'WEBP'
    image.filepath_raw = str(CACHE/(ob.name+'.webp'))
    image.save(quality=84)
    return Path(image.filepath_raw)


def pack(path, ao, maps):
    # Store each original WebP only once. Keep AO on a separate UV set from tiled materials.
    src = path.read_bytes()
    n = struct.unpack_from('<I',src,12)[0]
    doc = json.loads(src[20:20+n])
    data = bytearray(src[28+n:])
    assert 'KHR_draco_mesh_compression' in doc['extensionsUsed']
    for key in ['extensionsUsed','extensionsRequired']:
        doc.setdefault(key,[]).append('EXT_texture_webp')
    doc['textures'],doc['images'] = [],[]
    textures = {}
    def tex(p):
        if p not in textures:
            buf = p.read_bytes()
            idx = len(textures)
            textures[p] = idx
            data.extend(bytes(-len(data)%4))
            doc['images'].append(dict(bufferView=len(doc['bufferViews']),mimeType='image/webp',name=p.stem))
            doc['bufferViews'].append(dict(buffer=0,byteOffset=len(data),byteLength=len(buf)))
            doc['textures'].append(dict(extensions={'EXT_texture_webp':dict(source=idx)}))
            data.extend(buf)
        return dict(index=textures[p])
    for mat in doc['materials']:
        name = mat['name']
        stem,color,_ = MATS[name]
        pbr = mat['pbrMetallicRoughness']
        if stem:
            for channel,slot in [('diffuse','baseColorTexture'),('normal','normalTexture'),('roughness','metallicRoughnessTexture')]:
                p = maps.get((name,channel),TEX/(stem+'-'+channel+'.webp'))
                if p is None: continue
                if channel=='normal': mat[slot] = dict(**tex(p),scale=.64)
                else: pbr[slot] = tex(p)
            pbr['roughnessFactor'] = 1
        if name in ('fret','leaves'):
            mat.update(alphaMode='MASK',alphaCutoff=.5 if name=='leaves' else .35,doubleSided=True)
        if name=='wick': mat['emissiveFactor'] = [.59,.28,.069]
        if ao: mat['occlusionTexture'] = dict(**tex(ao),texCoord=1,strength=.78)
    data.extend(bytes(-len(data)%4))
    doc['buffers'][0]['byteLength'] = len(data)
    js = json.dumps(doc,separators=(',',':')).encode()
    js += b' '*(-len(js)%4)
    path.write_bytes(struct.pack('<4sIII4s',b'glTF',2,len(data)+len(js)+28,len(js),b'JSON')+js+struct.pack('<II',len(data),0x004e4942)+data)
    return doc


def export(folder, name, maps=None):
    out = ASSET/'models'/folder
    out.mkdir(exist_ok=True,parents=True)
    objects = list(bpy.context.scene.objects)
    coords = np.array([tuple(v.co) for ob in objects for v in ob.data.vertices])
    size = np.ptp(coords,axis=0)
    ao = bake(objects[0],1024 if size.max()>4 else 512) if folder=='arch' else None
    path = out/(name+'.glb')
    bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_yup=True,export_image_format='NONE',
        export_draco_mesh_compression_enable=True,export_draco_mesh_compression_level=7,
        export_draco_position_quantization=16,export_draco_texcoord_quantization=16,
        export_draco_normal_quantization=11,export_vertex_color='ACTIVE', export_animations=False)
    doc = pack(path, ao, maps or {})
    prims = [p for mesh in doc['meshes'] for p in mesh['primitives']]
    faces = sum(doc['accessors'][p['indices']]['count']//3 for p in prims)
    entry = dict(path=path.relative_to(ROOT/'public').as_posix(),dimensions_m=size[[0,2,1]].round(4).tolist(),
                 triangles=faces,KB=round(path.stat().st_size/1000,2))
    manifest = out/'manifest.json'
    records = json.loads(manifest.read_text()) if manifest.exists() else {}
    records[name] = entry
    manifest.write_text(json.dumps(records,indent=2,sort_keys=True)+chr(10))
    print('SAVED',name,entry,flush=True)
