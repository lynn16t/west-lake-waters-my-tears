"""Generate the original, tileable West Lake paving textures (NumPy and Pillow)."""
from pathlib import Path

import numpy as np
from PIL import Image


SIZE = 512
Y, X = np.mgrid[:SIZE, :SIZE] / SIZE
OUT = Path(__file__).resolve().parents[1] / "public" / "assets" / "textures"


def noise(rng, frequency):
    lattice = rng.random((frequency, frequency))
    x, y = X * frequency, Y * frequency
    i, j = x.astype(int), y.astype(int)
    u, v = x - i, y - j
    u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
    east, south = (i + 1) % frequency, (j + 1) % frequency
    return (lattice[j, i] * (1 - u) + lattice[j, east] * u) * (1 - v) + (
        lattice[south, i] * (1 - u) + lattice[south, east] * u
    ) * v


def mix(a, b, factor):
    factor = factor[..., None]
    return a * (1 - factor) + b * factor


def stone(rng, wash, grain):
    course = (Y + .006 * (wash - .5)) * 5
    row = np.floor(course).astype(int) % 5
    across = (X + np.array([.0, .14, .045, .225, .09])[row] + .006 * (grain - .5)) % 1
    block = np.minimum((across * 3).astype(int), 2)
    joint_x = np.minimum.reduce([np.abs(across - i / 3) for i in range(4)])
    joint_y = np.abs(course - np.round(course)) / 5
    face = np.clip((np.minimum(joint_x, joint_y) - .002) / .008, 0, 1)
    weather = rng.uniform(-7, 7, (5, 3))[row, block] + 13 * (wash - .5) + 12 * (grain - .5)
    slabs = np.array([157, 160, 147]) + weather[..., None]
    seam = mix(np.array([119, 113, 94]), np.array([110, 124, 90]), noise(rng, 21))
    return mix(seam, slabs, face), face * .45 + grain * .16, .94 - face * .14 + grain * .07


def dirt(rng, wash, grain):
    tracks = (1 - (.5 + .5 * np.cos(4 * np.pi * X + .42 * np.sin(2 * np.pi * Y))) ** 5)
    grit = np.maximum(0, noise(rng, 145) - .58)
    tone = 21 * (wash - .5) + 12 * (grain - .5) + 5 * tracks + 24 * grit
    return np.array([158, 140, 108]) + tone[..., None], grain * .26 + grit * .34, .93 + grain * .06


def gravel(rng, wash, grain):
    chips = np.maximum(0, noise(rng, 112) - .38) ** .65
    grit = 30 * (chips - .35) + 11 * (grain - .5) + 10 * (wash - .5)
    return np.array([140, 148, 141]) + grit[..., None], chips * .33 + grain * .15, .90 + grain * .08


def save(kind, surface, seed):
    rng = np.random.default_rng(seed)
    wash = .5 * noise(rng, 5) + .5 * noise(rng, 13)
    grain = .62 * noise(rng, 86) + .38 * noise(rng, 176)
    diffuse, height, roughness = surface(rng, wash, grain)
    dx = 1.9 * (np.roll(height, -1, 1) - np.roll(height, 1, 1))
    dy = 1.9 * (np.roll(height, -1, 0) - np.roll(height, 1, 0))
    normals = np.stack([-dx, dy, np.ones_like(dx)], axis=-1)
    normals /= np.linalg.norm(normals, axis=-1, keepdims=True)
    for channel, image, quality in (
        ("diffuse", diffuse, 86),
        ("normal", 127.5 * (normals + 1), 88),
        ("roughness", roughness * 255, 79),
    ):
        data = np.uint8(np.clip(np.round(image), 0, 255))
        Image.fromarray(data).save(OUT / f"{kind}-{channel}.webp", quality=quality, method=6)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for material, function, seed in (("flagstone", stone, 605), ("dirt", dirt, 891), ("gravel", gravel, 948)):
        save(material, function, seed)
