import { Box3, Matrix4, Vector3 } from 'three';
import { inkCanopyBounds } from './ink-flora.js';
import { indexTreeCrowns } from './soundscape-math.js';

const treeKinds = new Set([
  'broad', 'pine', 'willow', 'plum',
  'ezCamphor', 'ezAsh', 'ezPine', 'ezAspen',
  'ezMetasequoia', 'ezMaple', 'ezOsmanthus', 'ezShorePterocarya', 'ezShoreWillow',
]);

export function sceneTreeIndex(...roots) {
  const crowns = [];
  const localBounds = new Map();
  const instance = new Matrix4(), transform = new Matrix4();
  const bounds = new Box3(), center = new Vector3(), size = new Vector3();
  for (const root of roots) {
    root.updateWorldMatrix(true, true);
    // Use accepted instances even when their render LOD is temporarily hidden.
    // Vegetation's distant render copies have no plantKind.
    root.traverse(plant => {
      const kind = plant.userData.plantKind;
      if (!treeKinds.has(kind)) return;
      if (!localBounds.has(kind)) {
        const canopy = new Box3();
        for (const band of inkCanopyBounds(kind)) if (band.max.y > .39) canopy.union(band);
        localBounds.set(kind, canopy);
      }
      const canopy = localBounds.get(kind);
      const count = plant.isInstancedMesh ? plant.count : 1;
      for (let i = 0; i < count; i++) {
        transform.copy(plant.matrixWorld);
        if (plant.isInstancedMesh) {
          plant.getMatrixAt(i, instance);
          transform.multiply(instance);
        }
        bounds.copy(canopy).applyMatrix4(transform);
        bounds.getCenter(center);
        bounds.getSize(size);
        crowns.push({
          x: center.x, z: center.z, bottom: bounds.min.y, top: bounds.max.y,
          radius: Math.max(size.x, size.z) / 2,
        });
      }
    });
  }
  return indexTreeCrowns(crowns);
}
