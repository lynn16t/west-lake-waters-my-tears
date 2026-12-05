"""Export the West Lake study area from Copernicus GLO-30 to the browser grid."""

from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
import os
from pathlib import Path

import numpy as np
from PIL import Image
import requests
import rasterio
from rasterio.windows import Window
from scipy.ndimage import gaussian_filter, map_coordinates


LAYER = "Copernicus_DSM_COG_10_N30_00_E120_00_DEM"
URL = f"https://copernicus-dem-30m.s3.eu-central-1.amazonaws.com/{LAYER}/{LAYER}.tif"
CACHE = Path(os.environ.get("TEMP", "/tmp")) / "west-lake-copernicus-window.tif"
WORKSPACE = Path(__file__).resolve().parents[1]


def read_range(start, end):
    response = requests.get(URL, headers={"Range": f"bytes={start}-{end}"}, timeout=55)
    response.raise_for_status()
    if response.status_code != 206 or len(response.content) != end - start + 1:
        raise ValueError(f"Server did not return the requested byte range {start}-{end}")
    return start, response.content


def open_study_area():
    if not CACHE.exists():
        _, header = read_range(0, 32767)
        with Image.open(BytesIO(header)) as image:
            slot = 8  # Third row, first column. This COG tile covers the complete scene.
            start = image.tag_v2[324][slot]
            end = start + image.tag_v2[325][slot]
        block = 256 * 1024
        requests_to_make = [(i, min(i + block, end) - 1) for i in range(start, end, block)]
        with ThreadPoolExecutor(max_workers=12) as executor:
            chunks = list(executor.map(lambda pair: read_range(*pair), requests_to_make))
        temp = CACHE.with_suffix(".part")
        with temp.open("wb") as sparse:
            sparse.write(header)
            for offset, content in chunks:
                sparse.seek(offset)
                sparse.write(content)
        temp.replace(CACHE)
    with rasterio.open(CACHE) as dataset:
        return dataset.read(1, window=Window(0, 2048, 1024, 1024))


def build():
    tile = open_study_area()
    x = -159 + .6 * np.arange(533)
    z = -129 + .6 * np.arange(453)
    lon = 120.142 + x * .00043
    lat = 30.2455 - z * .00037
    y_px, x_px = np.meshgrid((31 - lat) * 3600 - .5 - 2048, (lon - 120) * 3600 - .5, indexing="ij")
    assert x_px.min() >= 0 and x_px.max() < 1024 and y_px.min() >= 0 and y_px.max() < 1024
    field = map_coordinates(tile, (y_px, x_px), order=1, mode="nearest")
    # GLO-30 includes vegetation/buildings as a DSM. In the low eastern city plain,
    # damp high-frequency roof returns because the scene depicts parkland and low heritage buildings.
    city = np.clip((x - 35) / 12, 0, 1)[None, :] * np.clip((25 - z) / 10, 0, 1)[:, None]
    plain = np.clip((34 - field) / 13, 0, 1)
    field += city * plain * (gaussian_filter(field, sigma=4) - field)
    if not 360 < field.max() < 600 or not np.isfinite(field).all():
        raise ValueError("Unexpected elevation range for West Lake")
    np.round(field * 10).astype("<i2").tofile(WORKSPACE / "public/assets/west-lake-glo30.bin")
    print(f"{field.shape[1]} × {field.shape[0]}, elevations {field.min():.1f}–{field.max():.1f} m")


if __name__ == "__main__":
    build()
