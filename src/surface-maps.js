import * as T from 'three';

// Keep the surface lit while the WebPs load. A missing normal must point out
// of the surface, and roughness must leave the material's own value intact.
export function surfaceMaps(kind, { tint = 0xffffff, anisotropy = 4, prefix = '' } = {}) {
  const loader = new T.TextureLoader();
  function load(channel, fallback, colorSpace = T.NoColorSpace) {
    const url = `${import.meta.env?.BASE_URL ?? '/'}assets/textures/${kind}-${channel}.webp`;
    const texture = loader.load(url, loaded => {
      // Release any 1x1 GPU storage before uploading the full-size image.
      loaded.dispose();
    }, undefined, () => console.warn(`贴图加载失败，使用备用材质 ${url}`));
    texture.name = `${prefix}${kind}-${channel}`;
    texture.colorSpace = colorSpace;
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.anisotropy = anisotropy;
    const pixel = new ImageData(1, 1);
    pixel.data.set([fallback >> 16, (fallback >> 8) & 255, fallback & 255, 255]);
    texture.image = pixel;
    texture.needsUpdate = true;
    return texture;
  }
  return {
    map: load('diffuse', tint, T.SRGBColorSpace),
    normalMap: load('normal', 0x8080ff),
    roughnessMap: load('roughness', 0xffffff),
  };
}
