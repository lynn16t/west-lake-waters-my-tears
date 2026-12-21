from concurrent.futures import ThreadPoolExecutor
from hashlib import md5
from io import BytesIO
from pathlib import Path
from shutil import copyfile
from tempfile import TemporaryDirectory
from time import sleep

import requests
from PIL import Image, ImageEnhance

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / 'public'
TEXTURES = PUBLIC / 'assets/textures'
ASSETS = {
    'flagstone': 'slate_floor_02', 'gravel': 'bicolour_gravel', 'dirt': 'forest_ground_05',
    'grass': 'leafy_grass', 'shore': 'coast_land_rocks_01', 'rock': 'mossy_rock',
    'tree-bark': 'japanese_camphor_bark', 'plaster': 'clay_plaster',
}
CHANNELS = {'diffuse': 'Diffuse', 'normal': 'nor_gl', 'roughness': 'Rough', 'ao': 'AO'}


def request(url):
    for attempt in range(4):
        try:
            response = requests.get(url, headers={'User-Agent': 'WestLakeArtBuilder/1.0'}, timeout=60)
            response.raise_for_status()
            return response
        except requests.RequestException:
            if attempt == 3:
                raise
            sleep(2 ** attempt)


def convert(folder, kind, channel, entry):
    url = entry['url']
    if not url.startswith(('https://dl.polyhaven.org/', 'https://dl.polyhaven.com/')):
        raise ValueError(url)
    data = request(url).content
    if md5(data).hexdigest() != entry['md5']:
        raise ValueError(f'校验失败 {url}')
    image = Image.open(BytesIO(data)).convert('RGB').resize((1024, 1024), Image.Resampling.LANCZOS)
    if channel == 'diffuse':
        saturation = {'flagstone': .24, 'grass': .72, 'plaster': .08, 'gravel': .52}.get(kind, .88)
        image = ImageEnhance.Color(image).enhance(saturation)
    image.save(folder / f'{kind}-{channel}.webp', quality=92 if channel == 'normal' else 86, method=5)
    print(kind, channel, flush=True)


def pack_terrain(folder):
    for kind in ['grass', 'dirt', 'shore', 'rock']:
        for rgb, alpha in [('diffuse', 'ao'), ('normal', 'roughness')]:
            image = Image.open(folder / f'{kind}-{rgb}.webp').convert('RGB')
            image.putalpha(Image.open(folder / f'{kind}-{alpha}.webp').convert('L'))
            image.save(folder / f'{kind}-{rgb}-{alpha}.webp', quality=91, method=4)


def build(folder):
    lines = ['# 西湖扫描材质来源', '', '[Powered by Poly Haven](https://polyhaven.com/) · '
             '[CC0 1.0](https://polyhaven.com/license) · [构建期 API](https://polyhaven.com/our-api)', '',
             '运行 `python scripts/fetch_cc0_assets.py` 需要 requests、Pillow 和已安装的 three。'
             '脚本按 API 的 MD5 校验原图，调整漫反射饱和度，输出 1024 × 1024 WebP。法线使用 OpenGL 方向。', '',
             '|本地前缀|Poly Haven ID|许可|原始文件|', '|---|---|---|---|']
    with ThreadPoolExecutor(4) as pool:
        jobs = []
        for kind, asset in ASSETS.items():
            files = request(f'https://api.polyhaven.com/files/{asset}').json()
            links = []
            for channel, key in CHANNELS.items():
                entry = files[key]['1k']['jpg']
                jobs.append(pool.submit(convert, folder, kind, channel, entry))
                links.append(f"[{channel}]({entry['url']})")
            lines.append(f"|{kind}|[{asset}](https://polyhaven.com/a/{asset})|CC0|{' · '.join(links)}|")
        for job in jobs:
            job.result()
    pack_terrain(folder)
    decoder = PUBLIC / 'draco'
    decoder.mkdir(exist_ok=True)
    for filename in ['draco_decoder.js', 'draco_wasm_wrapper.js', 'draco_decoder.wasm']:
        copyfile(ROOT / 'node_modules/three/examples/jsm/libs/draco/gltf' / filename, decoder / filename)
    license_data = request('https://raw.githubusercontent.com/google/draco/main/LICENSE').content
    if b'Apache License' not in license_data:
        raise ValueError('Draco LICENSE')
    (decoder / 'LICENSE').write_bytes(license_data)
    lines.extend(['', '## 本地派生资源与重建', '',
                  '草地、林地、山岩、湿岸各有两张合并贴图。`diffuse-ao` 的 RGB 为 sRGB 漫反射，Alpha 为 AO。'
                  '`normal-roughness` 的 RGB 为线性 OpenGL 法线，Alpha 为粗糙度。道路的四张单通道用途贴图共用同一套世界坐标 UV。', '',
                  '三张 1024 × 512 HDRI 由 Blender 5.3.1 Cycles 在本地生成。用 '
                  '`blender --background --python scripts/blender/render_westlake_hdri.py` '
                  '重建 `public/assets/hdri/` 中的 `day.hdr`、`gold.hdr` 和 `mist.hdr`。'
                  'Nishita 多重散射天空关闭日盘，场景方向光提供太阳直射。', '',
                  '离线解码器来自 three 0.187.0 随附的 [Google Draco](https://github.com/google/draco) glTF 版。'
                  '代码许可为 Apache-2.0，见 `public/draco/LICENSE`。', ''])
    TEXTURES.mkdir(parents=True, exist_ok=True)
    for path in folder.glob('*.webp'):
        pending = TEXTURES / (path.name + '.pending')
        copyfile(path, pending)
        pending.replace(TEXTURES / path.name)
    (ROOT / 'docs/assets-cc0-licenses.md').write_text('\n'.join(lines), encoding='utf8')


if __name__ == '__main__':
    print('Powered by Poly Haven — https://polyhaven.com/', flush=True)
    with TemporaryDirectory(dir=ROOT) as temp:
        build(Path(temp))
