import * as T from 'three';
import { metersPerUnit } from './world.js';
import { surfaceMaps, terrainMaps } from './surface-maps.js';

const surfaces = {
  flagstone: { tile: 2.4, tint: 0xa2a497, shoulder: 0x817f6e, feather: .065, curb: .01 },
  dirt: { tile: 3.4, tint: 0x9e8c6c, shoulder: 0x8e815d, feather: .34, curb: 0 },
  gravel: { tile: 1.85, tint: 0x999d93, shoulder: 0x979074, feather: .155, curb: .012 },
};
const maps = new Map();

function textures(kind) {
  if (typeof Image === 'undefined' || typeof globalThis.document?.createElementNS !== 'function') return {};
  if (!maps.has(kind)) {
    maps.set(kind, surfaceMaps(kind, { tint: surfaces[kind].tint, anisotropy: 8, prefix: 'road-', ao:true }));
  }
  return maps.get(kind);
}

export function roadTile(surface) {
  return surfaces[surface].tile / metersPerUnit;
}

export function roadMaterial(kind, { embankment = false } = {}) {
  const {tint, shoulder, feather, curb} = surfaces[kind];
  const bank=embankment && terrainMaps();
  const material = new T.MeshStandardMaterial({
    ...textures(kind),
    aoMapIntensity: .62,
    name: `road-${kind}`,
    vertexColors: true,
    roughness: .76,
    normalScale: new T.Vector2(.68, .68),
    transparent: !embankment,
    depthWrite: embankment,
    polygonOffset: !embankment,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  material.customProgramCacheKey = () => embankment ? 'embankment-paving' : 'road-paving';
  material.onBeforeCompile = shader => {
    if (bank) {
      shader.uniforms.grassAlbedo={value:bank.grass.albedo};
      shader.uniforms.grassDetail={value:bank.grass.detail};
      shader.uniforms.shoreAlbedo={value:bank.shore.albedo};
      shader.uniforms.shoreDetail={value:bank.shore.detail};
    }
    shader.uniforms.roadTint = {value: new T.Color(tint)};
    shader.uniforms.roadShoulder = {value: new T.Color(shoulder)};
    shader.uniforms.roadEdge = {value: new T.Vector2(feather, curb)};
    shader.vertexShader = `attribute vec3 roadProfile;
      varying vec3 vRoad;
      varying vec3 vRoadWorld;
    ` + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vRoad = roadProfile;
      vRoadWorld = (modelMatrix * vec4(position, 1.)).xyz * ${metersPerUnit.toFixed(6)};
    `);
    shader.fragmentShader = `varying vec3 vRoad;
      varying vec3 vRoadWorld;
      ${bank ? 'uniform sampler2D grassAlbedo, grassDetail, shoreAlbedo, shoreDetail;' : ''}
      uniform vec3 roadTint, roadShoulder;
      uniform vec2 roadEdge;
    ` + shader.fragmentShader.replace('#include <map_fragment>', '').replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 vRoadGround=vRoadWorld.xz;
      vec3 paving = roadTint;
      #ifdef USE_MAP
        paving = texture2D(map, vMapUv).rgb;
      #endif
      float ripple = sin(dot(vRoadGround, vec2(3.7, 1.7))) *
        sin(dot(vRoadGround, vec2(-1.1, 4.1)));
      float edge = abs(vRoad.x) + ripple * min(.035,roadEdge.x*.18);
      float shoulder = smoothstep(1. - roadEdge.x * 1.6, 1., edge);
      float curb = smoothstep(.72, .84, edge) * (1. - smoothstep(.85, .97, edge));
      paving = mix(paving, roadShoulder, shoulder * .78) * (1. + curb * roadEdge.y);
      ${embankment ? `
        float pavingMask = 1. - smoothstep(1.-roadEdge.x, 1., edge);
        ${bank ? `
          float waterLine=1.-smoothstep(.03,.46,vRoadWorld.y+.05*ripple);
          float wetBank=waterLine*smoothstep(1.1,1.75,edge);
          vec4 bankScan=mix(texture2D(grassAlbedo,vRoadGround/2.9),texture2D(shoreAlbedo,vRoadGround/2.1),wetBank);
          vec4 bankDetail=mix(texture2D(grassDetail,vRoadGround/2.9),texture2D(shoreDetail,vRoadGround/2.1),wetBank);
          diffuseColor.rgb=mix(diffuseColor.rgb,bankScan.rgb*(.74+.26*bankScan.a)*mix(1.12,.8,wetBank),.90);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.40,.50,.34),wetBank*wetBank);
        ` : ''}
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
      ${bank ? 'roughnessFactor=mix(clamp(bankDetail.a*.89+.09-.29*wetBank,.38,1.),roughnessFactor,pavingMask);' : ''}
    `).replace('#include <normal_fragment_maps>', T.ShaderChunk.normal_fragment_maps
      .replace('mapN.xy *= normalScale;', bank
        ? 'mapN=mix(bankDetail.xyz*2.-1.,mapN,pavingMask); mapN.xy*=normalScale;'
        : 'mapN.xy *= normalScale * (1. - shoulder * .75);'));
    if (bank) shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',
      T.ShaderChunk.aomap_fragment.replace(' * aoMapIntensity', ' * pavingMask * aoMapIntensity'));
  };
  return material;
}
