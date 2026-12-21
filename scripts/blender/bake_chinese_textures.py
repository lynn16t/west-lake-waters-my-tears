"""Bake a periodic tile relief and generate PBR maps in Blender's image buffers."""
from pathlib import Path
import bpy
import numpy as np

OUT = Path(__file__).resolve().parents[2] / 'public/assets/textures/chinese'
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 8
N = 1024
rng = np.random.default_rng(1241)
y, x = (np.mgrid[:N, :N] + .5) / N


def field(w, h):
    g = rng.standard_normal((h, w))
    u, v = x*w, y*h
    a, b = u.astype(int), v.astype(int)
    s, t = u-a, v-b
    s, t = s*s*(3-2*s), t*t*(3-2*t)
    return ((1-s)*g[b,a]+s*g[b,(a+1)%w])*(1-t)+((1-s)*g[(b+1)%h,a]+s*g[(b+1)%h,(a+1)%w])*t


def write(name, value, opacity=None):
    img = bpy.data.images.new(name, N, N, alpha=opacity is not None, is_data=True)
    rgba = np.ones((N,N,4), np.float32)
    rgba[:,:,:3] = (value[:,:,None] if value.ndim == 2 else value)/255
    if opacity is not None:
        rgba[:,:,3] = opacity
    img.pixels.foreach_set(rgba.clip(0,1).ravel())
    img.file_format = 'WEBP'
    img.filepath_raw = str(OUT / (name+'.webp'))
    img.save(quality=94)
    bpy.data.images.remove(img)


def normal(h, factor):
    v = np.stack([(np.roll(h,1,i)-np.roll(h,-1,i))*factor for i in (1,0)]+[np.ones_like(h)],axis=2)
    return (1+v/np.linalg.norm(v,axis=2,keepdims=True))*127.5


def bake_tiles(height):
    # Extend the surface across the seam for neighbouring AO hits.
    grid = np.arange(-16,273)
    j, i = np.meshgrid(grid,grid,indexing='ij')
    verts = np.stack([i/256,j/256,height[j*4%N,i*4%N]],axis=-1).reshape(-1,3)
    ids = np.arange(289**2).reshape(289,289)[:-1,:-1].ravel()
    faces = ids[:,None]+[0,1,290,289]
    mesh = bpy.data.meshes.new('瓦垄')
    mesh.from_pydata(verts.tolist(), [], faces.tolist())
    mesh.update()
    uv = mesh.uv_layers.new()
    uv.data.foreach_set('uv',np.ascontiguousarray(verts[faces.ravel(),:2],np.float32).ravel())
    ob = bpy.data.objects.new('瓦垄',mesh)
    scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    mat = bpy.data.materials.new('烧青')
    mat.use_nodes = True
    mesh.materials.append(mat)
    image = bpy.data.images.new('tileAO', N,N, is_data=True)
    node = mat.node_tree.nodes.new('ShaderNodeTexImage')
    node.image = image
    mat.node_tree.nodes.active = node
    bpy.ops.object.bake(type='AO',margin=0)
    return np.array(image.pixels[:]).reshape(N,N,4)[:,:,0]


grain = field(480,480)
wash = field(15,13)+.55*field(55,58)+.26*field(160,150)
u = (x*8+.5)%1-.5
cap = np.sqrt(np.maximum(0,1-(u/.198)**2))
course = (y*9+np.where(abs(u)<.20,.5,0))%1
join = np.exp(-(course/.05)**2)
height = .022*cap+.009*(1-abs(u)*2)**2+.006*(1-course)-.002*join+.00022*wash+.00008*grain
height += .0018*np.exp(-((course-.94)/.045)**2)*cap
moss = np.clip((field(32,22)+wash*.4)*.53,0,1)*np.exp(-((abs(u)-.20)/.08)**2)
ao = bake_tiles(height)
shade = 5*wash+4*grain-18*join+7*cap+field(8,9)*6+14*(ao-1)
write('xiaoxingwa-diffuse', [65,70,73]+shade[...,None]+moss[...,None]*[6,13,-13])
write('xiaoxingwa-normal', normal(height,350))
write('xiaoxingwa-roughness', 179+9*wash+11*grain-24*moss)
write('xiaoxingwa-ao',ao*255)
warp = x+.013*field(7,3)+.0028*field(32,4)
wood = np.cos(2*np.pi*(warp*48+.28*field(49,5)))+field(212,6)+.42*field(374,48)
woodshade = wood*5+field(28,2)*8+grain*2+wash*2
write('lacquer-wood-diffuse', [121,62,39]+woodshade[...,None])
write('lacquer-wood-normal', normal(wood+.3*grain,.085))
write('lacquer-wood-roughness',123+wood*6+grain*4)
a,b = abs((x*2)%1-.5),abs((y*2)%1-.5)
frame = np.minimum(np.abs(np.maximum(a,b)-.32), np.minimum(.5-a,.5-b))
step = np.minimum(np.maximum(abs(a-.146),.32-b),np.maximum(abs(b-.146),.32-a))
fret = np.minimum(np.minimum(frame,step), np.abs(np.maximum(a,b)-.15))
fret = np.minimum(fret,np.maximum(np.minimum(a,b),.15-np.maximum(a,b)))
mask = np.clip((.023-fret)*512,0,1)
write('lattice-window-alpha', mask*255)
write('lattice-window-diffuse', [99,58,34]+(woodshade+np.clip((.021-fret)*1100,0,7))[...,None], mask)
write('lattice-window-normal', normal(np.clip(.023-fret,0,.009)+.00028*wood,85))
write('lattice-window-roughness',154+wood*7+grain*4)
a,b = (x*6+.5*(np.floor(y*16)%2))%1, (y*16)%1
dist = np.minimum(np.minimum(a,1-a)*2.67,np.minimum(b,1-b))
bevel = np.clip((dist-.024)*22,0,1)
joint = np.where(dist<.023,1,0)
var = rng.normal(0,9,(16,6))[(y*16).astype(int),((x*6+.5*(np.floor(y*16)%2))%6).astype(int)]
write('brick-diffuse',[97,101,101]+(7*wash+7*grain+var-20*(1-bevel)+31*joint)[...,None])
write('brick-normal',normal(bevel+.014*grain+.025*wash,.65))
write('brick-roughness',201+8*grain+4*wash)
