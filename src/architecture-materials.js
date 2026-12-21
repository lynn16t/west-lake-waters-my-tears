import * as T from 'three';
import { metersPerUnit } from './world.js';
import { surfaceMaps } from './surface-maps.js';

const finishes = {
  plaster: { repeat: [2.50, 2.10], normal: .54, roughness: .90, wall: true },
  'temple-wall': { repeat: [1.95, 1.28], normal: .64, roughness: .88, wall: true },
  'roof-tile': { repeat: [.92, 1.24], normal: .92, roughness: .56 },
  'stone-masonry': { repeat: [1.88, .92], normal: .88, roughness: .72 },
  'wood-timber': { repeat: [.63, 1.84], normal: .68, roughness: .52, wood: true },
  paper: { repeat: [.52, .68], normal: .18, roughness: .86, source: 'plaster' },
  rock: { repeat: [.73, .78], normal: .92, roughness: .82, source: 'plaster' },
};

const textures = new Map();

function loadFinish(finish) {
  if (typeof Image === 'undefined' || typeof globalThis.document?.createElementNS !== 'function') return {};
  if (textures.has(finish)) return textures.get(finish);
  const maps = surfaceMaps(finish);
  textures.set(finish, maps);
  return maps;
}

export function architectureMaterial(color, finish, options) {
  const { roughness, normal, wall, source = finish } = finishes[finish];
  const material = new T.MeshStandardMaterial({
    color, roughness, normalScale: new T.Vector2(normal, normal), ...loadFinish(source), ...options,
  });
  material.userData.finish = finish;
  if (wall) {
    material.customProgramCacheKey = () => 'wall-weathering';
    material.onBeforeCompile = shader => {
      shader.vertexShader = 'attribute float wallHeight; varying float vWallHeight;\n' +
        shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\n vWallHeight = wallHeight;');
      shader.fragmentShader = 'varying float vWallHeight;\n' +
        shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          float damp = 1. - smoothstep(.02, .29, vWallHeight);
          float eaves = smoothstep(.66, 1., vWallHeight);
          diffuseColor.rgb *= mix(vec3(1.), vec3(.78,.84,.82), damp*.50)*(1.-eaves*.16);
        `);
    };
  }
  return material;
}

// Bake metres into the UVs before batching, so thin trim and full-height walls share textures.
export function finishArchitectureGeometry(geometry, part) {
  if (geometry.userData.finish) return;
  const finish = part.material.userData.finish;
  const { repeat, wall, wood } = finishes[finish];
  const positions = geometry.attributes.position;
  const normals = geometry.attributes.normal;
  const tiles = geometry.attributes.tileFlow;
  const original = geometry.attributes.uv;
  const scale = new T.Vector3().setFromMatrixScale(part.matrixWorld).multiplyScalar(metersPerUnit);
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  const size = geometry.boundingBox.getSize(new T.Vector3()).multiply(scale).toArray();
  const grain = size.indexOf(Math.max(...size));
  const uv = new Float32Array(positions.count * 2);
  const heights = wall ? new Float32Array(positions.count) : null;
  const p = new T.Vector3(), n = new T.Vector3();
  for (let i = 0; i < positions.count; i++) {
    p.fromBufferAttribute(positions, i).multiply(scale);
    n.fromBufferAttribute(normals, i);
    const axis = Math.abs(n.y) > Math.max(Math.abs(n.x), Math.abs(n.z)) ? 1 :
      Math.abs(n.x) > Math.abs(n.z) ? 0 : 2;
    let u = axis === 0 ? 2 : 0, v = axis === 1 ? 2 : 1;
    if (wood && (u === grain || v === grain)) {
      v = grain;
      u = 3 - axis - grain;
    }
    if (tiles) {
      uv[i * 2] = tiles.getX(i) * scale.x / repeat[0];
      uv[i * 2 + 1] = tiles.getY(i) * scale.y / repeat[1];
    } else if (wood && part.geometry.type === 'CylinderGeometry' && original && Math.abs(n.y) < .93) {
      uv[i * 2] = original.getX(i) * Math.PI * Math.max(size[0], size[2]) / repeat[0];
      uv[i * 2 + 1] = p.y / repeat[1];
    } else {
      uv[i * 2] = p.getComponent(u) / repeat[0];
      uv[i * 2 + 1] = p.getComponent(v) / repeat[1];
    }
    if (heights) heights[i] = (positions.getY(i) - min.y) / Math.max(.001, max.y - min.y);
  }
  geometry.setAttribute('uv', new T.BufferAttribute(uv, 2));
  geometry.deleteAttribute('tileFlow');
  if (heights) geometry.setAttribute('wallHeight', new T.BufferAttribute(heights, 1));
  geometry.userData.finish = finish;
}
