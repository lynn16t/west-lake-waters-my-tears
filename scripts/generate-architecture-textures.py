"""Generate tileable 512 px architectural finishes for the lake scene."""

from pathlib import Path

import numpy as np
from PIL import Image


SIZE = 512
OUTPUT = Path(__file__).resolve().parents[1] / "public/assets/textures"
RNG = np.random.default_rng(732)
Y, X = np.mgrid[:SIZE, :SIZE] / SIZE


def noise(columns, rows):
    field = RNG.uniform(-1, 1, (rows, columns))
    gx, gy = X * columns, Y * rows
    ix, iy = gx.astype(int), gy.astype(int)
    u, v = gx % 1, gy % 1
    u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
    near = field[iy, ix] * (1 - u) + field[iy, (ix + 1) % columns] * u
    far = field[(iy + 1) % rows, ix] * (1 - u) + field[(iy + 1) % rows, (ix + 1) % columns] * u
    return near * (1 - v) + far * v


def save(name, tone, height, roughness, tint):
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * .5
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * .5
    normal = np.stack((-dx, dy, np.ones_like(dx)), axis=-1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    maps = {
        "diffuse": tone[..., None] * np.array(tint),
        "normal": 127.5 * (normal + 1),
        "roughness": np.repeat((roughness * 255)[..., None], 3, axis=-1),
    }
    for suffix, pixels in maps.items():
        image = Image.fromarray(np.rint(pixels).clip(0, 255).astype(np.uint8))
        image.save(OUTPUT / f"{name}-{suffix}.webp", quality=88 if suffix == "diffuse" else 82, method=6)


def courses(columns, rows, gap):
    row = (Y * rows).astype(int)
    course = X * columns + .5 * (row % 2)
    joint = np.minimum(np.abs((course + .5) % 1 - .5), np.abs((Y * rows + .5) % 1 - .5))
    edge = np.clip(joint / gap, 0, 1)
    field = RNG.uniform(-1, 1, (rows, columns))
    return edge * edge * (3 - 2 * edge), field[row, course.astype(int) % columns]


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    grain = noise(126, 126)
    clouds = .60 * noise(5, 5) + .29 * noise(17, 16) + .11 * grain
    streaks = np.maximum(0, noise(37, 4) + noise(9, 3) * .4) ** 2
    pits = grain * .47 + noise(62, 67) * .48
    save("plaster", .96 + .10 * clouds - .058 * streaks + .030 * pits,
         1.15 * pits + .64 * clouds, .87 + .052 * clouds + .028 * pits, (255, 253, 246))

    brick, batch = courses(5, 8, .07)
    save("temple-wall", .91 + .10 * clouds + .023 * batch * brick - .067 * (1 - brick) - .044 * streaks,
         2.5 * brick + 1.1 * pits, .87 + .055 * clouds + .039 * (1 - brick), (254, 247, 233))

    u = (X * 4) % 1
    channel = .5 + .5 * np.cos(u * np.pi * 2)
    lap = np.exp(-(((Y * 4 - .060 + .5) % 1 - .5) / .043) ** 2)
    seam = np.exp(-((u - .5) / .085) ** 2)
    save("roof-tile", .83 + .18 * channel - .19 * lap - .12 * seam + .072 * clouds + .021 * grain,
         12 * channel - 5.2 * lap - 3.2 * seam + .53 * pits,
         .73 - .14 * channel + .10 * lap + .073 * clouds, (241, 249, 246))

    block, batch = courses(2, 2, .075)
    stone = .45 * noise(38, 40) + .35 * grain + .20 * noise(11, 19)
    save("stone-masonry", .88 + .10 * clouds + .071 * batch * block + .076 * stone - .21 * (1 - block),
         7.1 * block + 2.8 * stone, .86 + .11 * stone + .082 * (1 - block), (244, 251, 249))

    bend = noise(5, 7)
    ribbon = np.sin((X * 78 + 1.9 * bend + .42 * noise(11, 6)) * np.pi * 2)
    fibre = .48 * ribbon + .52 * noise(161, 9)
    figured = noise(22, 7)
    save("wood-timber", .88 + .075 * fibre + .14 * figured + .05 * clouds,
         1.2 * fibre + 1.05 * figured, .68 + .14 * fibre + .08 * figured, (252, 243, 229))


if __name__ == "__main__":
    main()
