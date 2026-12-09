import * as T from 'three';
import { metersPerUnit } from './world.js';

const surfaces = {
  flagstone: { tile: 2.65, tint: 0xa2a497, shoulder: 0x89866e, feather: .22, curb: .08 },
  dirt: { tile: 3.4, tint: 0x9e8c6c, shoulder: 0x8e815d, feather: .34, curb: 0 },
  gravel: { tile: 2.65, tint: 0x999d93, shoulder: 0x8a8b77, feather: .24, curb: .07 },
};
const maps = new Map();

function textures(kind) {
  if (typeof Image === 'undefined' || typeof globalThis.document?.createElementNS !== 'function') return {};
  if (!maps.has(kind)) {
    const loader = new T.TextureLoader();
    const load = (channel, colorSpace) => {
      const url = `${import.meta.env?.BASE_URL ?? '/'}assets/textures/${kind}-${channel}.webp`;
      const texture = loader.load(url);
      texture.name = `road-${kind}-${channel}`;
      texture.colorSpace = colorSpace;
      texture.wrapS = texture.wrapT = T.RepeatWrapping;
      texture.anisotropy = 8;
      texture.generateMipmaps = true;
      texture.minFilter = T.LinearMipmapLinearFilter;
      return texture;
    };
    maps.set(kind, {
      map: load('diffuse', T.SRGBColorSpace),
      normalMap: load('normal', T.NoColorSpace),
      roughnessMap: load('roughness', T.NoColorSpace),
    });
  }
  return maps.get(kind);
}

export function roadTile(surface) {
  return surfaces[surface].tile / metersPerUnit;
}

export function roadMaterial(kind, { embankment = false } = {}) {
  const {tint, shoulder, feather, curb} = surfaces[kind];
  const material = new T.MeshStandardMaterial({
    ...textures(kind),
    name: `road-${kind}`,
    vertexColors: true,
    roughness: .99,
    normalScale: new T.Vector2(.55, .55),
    transparent: !embankment,
    depthWrite: embankment,
    polygonOffset: !embankment,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  material.customProgramCacheKey = () => embankment ? 'embankment-paving' : 'road-paving';
  material.onBeforeCompile = shader => {
    shader.uniforms.roadTint = {value: new T.Color(tint)};
    shader.uniforms.roadShoulder = {value: new T.Color(shoulder)};
    shader.uniforms.roadEdge = {value: new T.Vector2(feather, curb)};
    shader.vertexShader = `attribute vec3 roadProfile;
      varying vec3 vRoad;
      varying vec2 vRoadGround;
    ` + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vRoad = roadProfile;
      vRoadGround = (modelMatrix * vec4(position, 1.)).xz * ${metersPerUnit.toFixed(6)};
    `);
    shader.fragmentShader = `varying vec3 vRoad;
      varying vec2 vRoadGround;
      uniform vec3 roadTint, roadShoulder;
      uniform vec2 roadEdge;
    ` + shader.fragmentShader.replace('#include <map_fragment>', '').replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 paving = roadTint;
      #ifdef USE_MAP
        paving = texture2D(map, vMapUv).rgb;
      #endif
      float ripple = sin(dot(vRoadGround, vec2(3.7, 1.7))) *
        sin(dot(vRoadGround, vec2(-1.1, 4.1)));
      float edge = abs(vRoad.x) + ripple * .035;
      float shoulder = smoothstep(1. - roadEdge.x * 1.6, 1., edge);
      float curb = smoothstep(.72, .84, edge) * (1. - smoothstep(.85, .97, edge));
      paving = mix(paving, roadShoulder, shoulder * .78) * (1. + curb * roadEdge.y);
      ${embankment ? `
        float pavingMask = 1. - smoothstep(.7, 1., edge);
        diffuseColor.rgb = mix(diffuseColor.rgb, paving, pavingMask);
      ` : `
        float endCorner = max(0., 1. - vRoad.y);
        float outline = length(vec2(edge, endCorner));
        float fade = max(roadEdge.x, min(.58, fwidth(outline) * .52));
        float bankBlend = 1. - smoothstep(1. - fade, 1., outline);
        float bridgeBlend = 1. - smoothstep(.91, 1., outline);
        float junction = smoothstep(1., 1.78, vRoad.y);
        diffuseColor.rgb *= mix(paving, roadTint, vRoad.z * .20);
        diffuseColor.a *= mix(mix(bankBlend, bridgeBlend, vRoad.z), 1., junction);
      `}
    `).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      ${embankment ? 'roughnessFactor = mix(1., roughnessFactor, pavingMask);' : ''}
    `).replace('#include <normal_fragment_maps>', T.ShaderChunk.normal_fragment_maps
      .replace('mapN.xy *= normalScale;', `mapN.xy *= normalScale${embankment ? ' * pavingMask' : ' * (1. - shoulder * .75)'};`));
  };
  return material;
}
