#!/usr/bin/env python3
"""Build looping stage layers from assets-src/sprites/cast/{stage,mid}-*.webp.

    python3 tools/build_stage_layers.py [name...]

  stage-<name>: three bands. The top one becomes sky-<name>.png, the bottom one road-<name>.png.
  mid-<name>:   two strips, joined into one mid-<name>.png of about 1100x166 with the sky cut out.
Every join, including the loop point, follows the path of least colour difference through an overlap.
"""
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "assets-src/sprites/cast"
ART = ROOT / "public/assets/art"
JOBS = json.loads((SRC / "prompts.json").read_text())["jobs"]

# Vertical ranges of the sky and road bands, as fractions of the source height.
BANDS = {
    "prenzlberg": ((0.0, 0.25), (0.735, 1)), "club": ((0.0, 0.322), (0.707, 1)),
    "kotti": ((0.0, 0.328), (0.665, 1)), "glasgow": ((0.0, 0.328), (0.665, 1)),
    "exchange": ((0.0, 0.3), (0.76, 1)), "cliff": ((0.0, 0.328), (0.67, 1)),
    "orcrimmar": ((0.0, 0.328), (0.67, 1)), "lair": ((0.0, 0.328), (0.67, 1)),
    "greengrill": ((0.0, 0.326), (0.668, 0.858)), "crystaltemple": ((0.0, 0.328), (0.67, 1)),
    "vicebeach": ((0.0, 0.328), (0.694, 1)), "fleet": ((0.0, 0.328), (0.67, 1)),
    "tipsybear": (None, (0.65, 1)), "brexit": ((0.0, 0.303), (0.735, 1)),
}
# These windows glow in the key colour, so only sky connected to the top edge is removed.
TOP_ONLY = {"club"}
# Dividing lines that are not in the middle of the source.
DIVIDERS = {"glasgow": 487}


def resize(px: np.ndarray, w: int, h: int) -> np.ndarray:
    if px.shape[2] == 4:
        pre = px.copy()
        pre[..., :3] *= px[..., 3:] / 255
    else:
        pre = px
    out = np.dstack([
        np.asarray(Image.fromarray(pre[..., c].astype(np.float32)).resize((w, h), Image.LANCZOS))
        for c in range(px.shape[2])
    ])
    if px.shape[2] == 4:
        solid = out[..., 3] >= 128
        out[..., :3] /= np.clip(out[..., 3:], 1, 255) / 255
        out[..., 3] = solid * 255.0
        out[~solid] = 0
    return np.clip(out, 0, 255)


def seam(left: np.ndarray, right: np.ndarray) -> tuple:
    """Cheapest top-to-bottom path through two overlapping pictures: (cost per row, x per row)."""
    diff = np.abs(left - right).sum(2)
    cost = diff + np.roll(diff, 1, 1) + np.roll(diff, -1, 1)
    cost[:, 0] = cost[:, -1] = 1e6
    total = cost.copy()
    for y in range(1, len(cost)):
        up = total[y - 1]
        best = np.minimum(up, np.minimum(np.r_[1e9, up[:-1]], np.r_[up[1:], 1e9]))
        total[y] += best
    x = int(total[-1].argmin())
    path = [x]
    for y in range(len(cost) - 2, -1, -1):
        lo, hi = max(0, x - 1), min(cost.shape[1], x + 2)
        x = lo + int(total[y, lo:hi].argmin())
        path.append(x)
    return total[-1].min() / len(cost), np.array(path[::-1])


def merge(left: np.ndarray, right: np.ndarray) -> tuple:
    cost, path = seam(left, right)
    use_right = np.arange(left.shape[1])[None, :] >= path[:, None]
    return cost, np.where(use_right[..., None], right, left)


def join(a: np.ndarray, b: np.ndarray, sizes: range) -> np.ndarray:
    n = min(sizes, key=lambda k: seam(a[:, -k:], b[:, :k])[0])
    return np.hstack([a[:, :-n], merge(a[:, -n:], b[:, :n])[1], b[:, n:]])


def loop(px: np.ndarray, sizes: range) -> np.ndarray:
    """Overlap the right end with the left end, then start the picture at its calmest column."""
    n = min(sizes, key=lambda k: seam(px[:, -k:], px[:, :k])[0])
    out = np.hstack([merge(px[:, -n:], px[:, :n])[1], px[:, n:-n]])
    step = np.abs(out - np.roll(out, 1, 1)).sum(2).mean(0)
    if out.shape[2] == 4:
        step += 8 * np.abs(out[..., 3] - np.roll(out[..., 3], 1, 1)).mean(0)
    return np.roll(out, -int(step.argmin()), axis=1)


def save(px: np.ndarray, name: str) -> None:
    im = Image.fromarray(px.round().astype(np.uint8))
    if px.shape[2] == 4:
        solid = px[..., 3] > 0
        flat = Image.fromarray(px[solid][:, :3].round().astype(np.uint8).reshape(1, -1, 3))
        pal = flat.quantize(255, Image.MEDIANCUT, kmeans=2)
        index = np.zeros(solid.shape, np.uint8)
        index[solid] = np.asarray(flat.quantize(palette=pal, dither=Image.NONE)).ravel() + 1
        im = Image.fromarray(index, "P")
        im.putpalette([0, 0, 0] + pal.getpalette()[:255 * 3])
        im.save(ART / name, transparency=0, optimize=True)
    else:
        im.quantize(256, Image.MEDIANCUT, kmeans=2, dither=Image.NONE).save(ART / name, optimize=True)
    print(f"{name}: {im.width}x{im.height}, {(ART / name).stat().st_size // 1024} KB")


def band(name: str, span: tuple, width: int, height: int, out: str, squash: float = 1.0) -> None:
    im = np.asarray(Image.open(SRC / f"stage-{name}.webp").convert("RGB")).astype(np.float32)
    h, w = im.shape[:2]
    strip = im[int(h * span[0]):int(h * span[1])]
    full = max(width + 60, round(w * height / strip.shape[0] / squash))
    px = resize(strip, full, height)
    if full > width + 160:
        px = px[:, (full - width - 100) // 2:][:, :width + 100]
    n = px.shape[1] - width
    save(loop(px, range(n, n + 1)), out)


def cut_sky(px: np.ndarray, key: str, top_only: bool) -> np.ndarray:
    r, g, b = px[..., 0], px[..., 1], px[..., 2]
    spill = g - np.maximum(r, b) if key == "green" else np.minimum(r, b) - g
    alpha = np.clip(1.0 - (spill - 60) / 90, 0, 1)
    if top_only:
        open_sky = np.zeros(alpha.shape, bool)
        open_sky[0] = alpha[0] < 0.9
        clear = alpha < 0.9
        while True:
            grown = open_sky.copy()
            grown[1:] |= open_sky[:-1]
            grown[:-1] |= open_sky[1:]
            grown[:, 1:] |= open_sky[:, :-1]
            grown[:, :-1] |= open_sky[:, 1:]
            grown &= clear
            if (grown == open_sky).all():
                break
            open_sky = grown
        alpha = np.where(open_sky, alpha, 1.0)
    out = px.copy()
    gone = Image.fromarray(((alpha < 0.5) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(13))
    edge = (np.asarray(gone) > 0) & (spill > 0)
    for c in ((1,) if key == "green" else (0, 2)):
        out[..., c][edge] -= spill[edge]
    return np.dstack([out, alpha * 255])


def midground(name: str) -> None:
    job = JOBS[f"mid-{name}"]
    im = np.asarray(Image.open(SRC / f"mid-{name}.webp").convert("RGB")).astype(np.float32)
    h, w = im.shape[:2]
    # The dividing line is the strongest horizontal edge within a few pixels of the middle.
    row = np.abs(im[1:] - im[:-1]).mean((1, 2))
    lo = h // 2 - 6
    cut = DIVIDERS.get(name) or lo + int(row[lo:h // 2 + 6].argmax()) + 1
    strips = []
    for part in (im[3:cut - 3], im[cut + 3:h - 3]):
        px = cut_sky(part, job["skykey"], name in TOP_ONLY) if job.get("skykey") else part
        strips.append(resize(px, round(w * 166 / px.shape[0]), 166))
    save(loop(join(*strips, range(30, 110, 6)), range(30, 110, 6)), f"mid-{name}.png")


def build(name: str) -> None:
    sky, road = BANDS[name]
    if sky:
        band(name, sky, 768, 166, f"sky-{name}.png")
    band(name, road, 1024, 150, f"road-{name}.png")
    if f"mid-{name}" in JOBS:
        midground(name)


if __name__ == "__main__":
    with ProcessPoolExecutor() as pool:
        list(pool.map(build, sys.argv[1:] or BANDS))
