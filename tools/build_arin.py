#!/usr/bin/env python3
"""Rebuild Arin's sheet, portraits and race art from assets-src/sprites/cast/arin-*.webp.

    python3 tools/build_arin.py

The sources were drawn over the older, slimmer sheet (commit c076f88) with the same poses. Every frame
goes back to the place its older version had, so timing, hit boxes and strides stay valid.
Outputs: hero-arin.png, portrait-arin*.png, hud-arin.png. Run build_jimothy.py afterwards: it makes
Arin's rows of the race sheets too.
"""
import io
import subprocess

import numpy as np
from PIL import Image

import qa_asset_harness as qa
from build_cast_sprites import JOBS, SRC, clean, components, key_out
from build_rowling_sprites import ART, ROOT, SPRITES, bevel, breathe, grade, sheet, shrink

CELL, FOOT, COLS = 120, 114, 8
OLD = "c076f88:public/assets/sprites/hero-arin.png"
GROUPS = ("arin-a", "arin-b", "arin-c", "arin-d", "arin-e", "arin-f", "arin-g", "arin-h", "arin-i")
ONLY = {"arin-i": (29, 30)}  # the two passing steps; the rest of that sheet is not used
WIDER = {"arin-e": 1.09}  # this sheet came out a little slim
WALK, SPRINT = [0, 1, 2, 3, 4, 5, 6, 7, 29, 30], [34, 35, 36, 37, 38, 39]
IDLE = {9: 1, 10: 2, 31: 1}  # breathing frames are the first idle frame, the chest a little lower


def old_frames() -> list:
    blob = subprocess.run(["git", "show", OLD], cwd=ROOT, capture_output=True, check=True).stdout
    im = Image.open(io.BytesIO(blob)).convert("RGBA")
    return [np.asarray(im.crop((i % COLS * CELL, i // COLS * CELL, i % COLS * CELL + CELL, i // COLS * CELL + CELL))).astype(np.float32)
            for i in range(64)]


def cut_cells(name: str) -> list:
    """The 8 figures of a sheet, sorted into cells by their middle. Loose sparks go to the nearest figure."""
    rgba = key_out(Image.open(SRC / f"{name}.webp"), "green")
    h, w = rgba.shape[:2]
    half = (rgba[:h // 2 * 2, :w // 2 * 2, 3] > 100).reshape(h // 2, 2, w // 2, 2).any((1, 3))
    figures = {}
    for size, ys, xs in sorted(components(half), key=lambda c: -c[0]):
        if size < 6:
            continue
        cell = min(3, int(xs.mean() * 8 / w)) + 4 * min(1, int(ys.mean() * 4 / h))
        mask = figures.setdefault(cell, np.zeros((h, w), bool))
        for dy in (0, 1):
            for dx in (0, 1):
                mask[ys * 2 + dy, xs * 2 + dx] = True
    out = []
    for cell in range(8):
        art = np.where(figures[cell][..., None], rgba, 0)
        ys, xs = np.nonzero(art[..., 3] > 100)
        out.append(art[ys.min():ys.max() + 1, xs.min():xs.max() + 1])
    return out


def box(frame: np.ndarray) -> tuple:
    ys, xs = np.nonzero(frame[..., 3] > 100)
    return xs.min(), xs.max(), ys.min(), ys.max()


def feet(frame: np.ndarray) -> float:
    ys, xs = np.nonzero(frame[..., 3] > 100)
    low = ys > ys.max() - 0.12 * (ys.max() - ys.min())
    return (xs[low].min() + xs[low].max()) / 2


def head_x(frame: np.ndarray) -> float:
    im = Image.fromarray(frame.round().clip(0, 255).astype(np.uint8), "RGBA")
    mask, _, lo, hi, *_ = qa.extract_frame_mask_and_stats(im, 0, 0, CELL, CELL)
    return qa.measure_head_x_frame(im, mask, 0, 0, CELL, CELL, lo, hi, "hero_v2", ignore_red_cloth=False)


def shift(frame: np.ndarray, dx: int) -> np.ndarray:
    x0, x1, *_ = box(frame)
    return np.roll(frame, max(1 - x0, min(CELL - 2 - x1, dx)), axis=1)


def lock_heads(out: list, cycle: list, target: float) -> None:
    """Keep the head at one place through a whole cycle."""
    for f in cycle:
        for _ in range(3):
            out[f] = shift(out[f], round(target - head_x(out[f])))


def put(art: np.ndarray, old: np.ndarray, scale: float) -> np.ndarray:
    small = shrink(art, scale)
    if small.shape[1] > CELL - 2:
        small = shrink(art, scale * (CELL - 2) / small.shape[1])
    x0, x1, _, bottom = box(old)
    h, w = small.shape[:2]
    out = np.zeros((CELL, CELL, 4), np.float32)
    x = round((x0 + x1 - w) / 2)
    x = max(1, min(CELL - 1 - w, x))
    top = max(0, bottom + 1 - h)
    out[top:top + h, x:x + w] = small[:CELL - top]
    return shift(out, round(feet(old) - feet(out)))


def frames() -> list:
    old, out = old_frames(), [None] * 64
    for name in GROUPS:
        cells = cut_cells(name)
        if name in WIDER:
            wide = lambda a: np.dstack([np.asarray(Image.fromarray(a[..., c].astype(np.float32)).resize((round(a.shape[1] * WIDER[name]), a.shape[0]), Image.BICUBIC)) for c in range(4)])
            cells = [wide(a) for a in cells]
        order = JOBS[name]["frames"]
        # One scale for the whole picture: the drawn figures keep their sizes to each other.
        ratio = [(box(old[f])[3] - box(old[f])[2] + 1) / art.shape[0] for f, art in zip(order, cells) if f not in (27, 41)]
        for f, art in zip(order, cells):
            if f in ONLY.get(name, order):
                out[f] = put(art, old[f], float(np.median(ratio)))
    out[11] = shift(out[11], 5)  # rising in a jump: the head stays above where it was
    for f, drop in IDLE.items():
        out[f] = out[8]
        for _ in range(drop):
            out[f] = breathe(out[f], 74)
    # Measured on the finished pixels, the same way the asset check measures them.
    out = [clean(grade(f)) for f in out]
    for cycle in (WALK, SPRINT):
        lock_heads(out, cycle, float(np.mean([head_x(old[f]) for f in cycle])))
    out[1] = shift(out[1], -1)  # keeps it a little apart from the next step, which looks much the same
    return out


def portraits() -> None:
    src = Image.open(SRC / "arin-portrait.webp").convert("RGB")
    half = src.width / 2

    def crop(i: int, x: float, y: float, z: float, size: int) -> Image.Image:
        left, top = i % 2 * half + x * half, i // 2 * half + y * half
        return src.crop(tuple(round(v) for v in (left, top, left + z * half, top + z * half))).resize((size, size), Image.LANCZOS)

    talk = (0.02, 0.02, 0.96)
    roi = qa.build_portrait_roi_mask("portrait-arin-anim.png")
    base = crop(0, *talk, 96)
    strip = Image.new("RGB", (384, 96))
    for i in range(4):
        frame = crop(i, *talk, 96)
        strip.paste(bevel(Image.composite(frame, base, roi) if i < 3 else frame), (i * 96, 0))
    strip.save(ART / "portrait-arin-anim.png", optimize=True)
    bevel(base.copy()).save(ART / "portrait-arin.png", optimize=True)
    bevel(crop(0, 0.2, 0.0, 0.64, 36)).save(ART / "hud-arin.png", optimize=True)


def main() -> None:
    portraits()
    sheet(frames(), COLS, SPRITES / "hero-arin.png")


if __name__ == "__main__":
    main()
