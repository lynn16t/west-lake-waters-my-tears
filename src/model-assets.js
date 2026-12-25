import { Group } from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const base=import.meta.env?.BASE_URL ?? '/';
const assets=new Map();
let loader;

export function browserAssets() {
  return typeof globalThis.document?.createElementNS==='function' && typeof fetch==='function' && typeof Worker==='function';
}

export async function loadModel(name) {
  if (!browserAssets()) return null;
  if (!loader) loader=new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath(`${base}draco/`).setWorkerLimit(2));
  if (!assets.has(name)) {
    assets.set(name,loader.loadAsync(`${base}assets/models/${name}.glb`).then(({scene})=>{
      scene.traverse(part=>{
        if (!part.isMesh) return;
        part.castShadow=part.receiveShadow=true;
        part.geometry.userData.shared=true;
        const material=part.material;
        material.userData.shared=true;
        material.aoMapIntensity=.78;
        if (material.name==='tread') {
          // Blend the alternating riser and tread normals as their projected
          // separation falls below a couple of pixels. Keep the close bevel.
          material.aoMapIntensity=.18;
          material.roughness=1;
          material.onBeforeCompile=shader=>{
            shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',`
              #include <normal_fragment_begin>
              vec3 stairUp=normalize(mat3(viewMatrix)*vec3(0.,1.,0.));
              float farSteps=smoothstep(1.1,3.4,length(vViewPosition));
              normal=normalize(mix(normal,stairUp,0.97*farSteps));
            `);
          };
        }
        if (material.name==='interior') {
          material.emissive.setHex(0xffb76b);
          material.emissiveIntensity=windowLight;
          interiors.add(material);
        }
        if (material.name==='lime') {
          material.onBeforeCompile=shader=>{
            shader.vertexShader='varying float wallHeight;\n'+shader.vertexShader.replace('#include <begin_vertex>',
              '#include <begin_vertex>\nwallHeight=position.y;');
            shader.fragmentShader='varying float wallHeight;\n'+shader.fragmentShader.replace('#include <map_fragment>',
              '#include <map_fragment>\ndiffuseColor.rgb*=mix(vec3(.55,.60,.52),vec3(1.),smoothstep(.4,1.43,wallHeight));');
          };
        }
        for (const texture of Object.values(material)) if (texture?.isTexture) texture.anisotropy=8;
      });
      scene.updateMatrixWorld();
      return scene;
    }).catch(error=>{
      assets.delete(name);
      console.warn(`保留程序化模型 ${name}`,error);
      return null;
    }));
  }
  return assets.get(name);
}

const interiors=new Set();
let windowLight=.012;
export function setWindowLight(sky) {
  windowLight=sky==='gold'?.30:sky==='mist'?.16:.012;
  for (const material of interiors) material.emissiveIntensity=windowLight;
}

// Retain synchronous collision meshes and keep courtyard batching outside the replaceable shell.
export function replaceShell(root,start,name,position,scale,decorate) {
  if (!browserAssets()) return;
  const fallback=new Group();
  fallback.add(...root.children.slice(start));
  fallback.traverse(part=>{part.userData.modelProxy=true;});
  root.add(fallback);
  placeModel(root,name,position,scale,model=>{
    decorate?.(model);
    fallback.visible=false;
  });
}

export async function placeModel(root,name,position=[0,0,0],scale=[1,1,1],decorate) {
  const source=await loadModel('arch/'+name);
  if (!source) return;
  const model=source.clone();
  model.name=name;
  model.position.fromArray(position);
  model.scale.fromArray(scale);
  decorate?.(model);
  root.add(model);
}
