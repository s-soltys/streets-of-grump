#!/usr/bin/env python3
"""Build the two-form Rowling boss sheets and portraits from the green-screen sources.

    python3 tools/build_rowling_sprites.py

Sources (assets-src/sprites/rowling/*.webp) are 4x2 pose grids on #00FF00. Outputs:
  boss-jk.png           640x640  4x4 of 160  human form, standard 16-frame boss layout
  boss-jk-beast.png     832x832  4x4 of 208  abomination, same layout (frame 14 = claw wind-up)
  mutation-jk.png       832x416  4x2 of 208  human to abomination, played once between the forms
  portrait-jk*.png, portrait-boss-jk*-anim.png, hud-jk*.png
"""
from pathlib import Path

import numpy as np
from PIL import Image

import qa_asset_harness as qa

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "assets-src/sprites/rowling"
SPRITES = ROOT / "public/assets/sprites"
ART = ROOT / "public/assets/art"
HUMAN_H, BEAST_H = 108, 176


def key_green(im: Image.Image) -> np.ndarray:
    """Soft alpha from green dominance, with the spill removed from the edge colours."""
    px = np.asarray(im.convert("RGB")).astype(np.float32)
    other = np.maximum(px[..., 0], px[..., 2])
    spill = np.clip(px[..., 1] - other, 0, None)
    alpha = np.clip(1.0 - (spill - 20) / 110, 0, 1)
    px[..., 1] = np.minimum(px[..., 1], other)
    return np.dstack([px, alpha * 255])


def components(mask: np.ndarray) -> list:
    """8-connected components as (size, ys, xs)."""
    h, w = mask.shape
    seen = np.zeros_like(mask)
    out = []
    for y0, x0 in zip(*np.nonzero(mask)):
        if seen[y0, x0]:
            continue
        seen[y0, x0] = True
        stack, ys, xs = [(y0, x0)], [], []
        while stack:
            y, x = stack.pop()
            ys.append(y)
            xs.append(x)
            for ny in range(max(0, y - 1), min(h, y + 2)):
                for nx in range(max(0, x - 1), min(w, x + 2)):
                    if mask[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        stack.append((ny, nx))
        out.append((len(ys), np.array(ys), np.array(xs)))
    return out


def poses(name: str) -> list:
    """Cut a 4x2 grid into 8 RGBA crops. Limbs may cross cell lines, so split by connectivity."""
    rgba = key_green(Image.open(SRC / f"{name}.webp"))
    h, w = rgba.shape[:2]
    cells = [np.zeros_like(rgba) for _ in range(8)]
    parts = sorted(components(rgba[..., 3] > 100), key=lambda c: -c[0])
    bodies = {}
    for size, ys, xs in parts:
        if size < 60:
            continue
        cx, cy = xs.mean(), ys.mean()
        cell = min(3, int(cx / (w / 4))) + 4 * min(1, int(cy / (h / 2)))
        if size < 4000 and bodies:
            # Loose bits (a dropped quill) belong to the nearest body in the same row.
            row = [c for c in bodies if c // 4 == cell // 4]
            cell = min(row or bodies, key=lambda c: abs(bodies[c] - cx))
        else:
            bodies.setdefault(cell, cx)
        cells[cell][ys, xs] = rgba[ys, xs]
    out = []
    for cell in cells:
        ys, xs = np.nonzero(cell[..., 3])
        out.append(cell[ys.min():ys.max() + 1, xs.min():xs.max() + 1])
    return out


def shrink(pose: np.ndarray, scale: float) -> np.ndarray:
    """Premultiplied resize, then a hard pixel edge."""
    a = pose[..., 3:] / 255
    pre = np.dstack([pose[..., :3] * a, pose[..., 3:]])
    size = (max(1, round(pose.shape[1] * scale)), max(1, round(pose.shape[0] * scale)))
    chans = [np.asarray(Image.fromarray(pre[..., c]).resize(size, Image.LANCZOS)) for c in range(4)]
    small = np.dstack(chans)
    alpha = np.clip(small[..., 3:], 1, 255) / 255
    rgb = np.clip(small[..., :3] / alpha, 0, 255)
    # Slight contrast lift: the area average flattens the painted highlights at this size.
    rgb = np.clip((rgb - 118) * 1.08 + 122, 0, 255)
    solid = small[..., 3] >= 128
    for size_, ys, xs in components(solid):
        if size_ < 12:
            solid[ys, xs] = False
    ys, xs = np.nonzero(solid)
    out = np.dstack([rgb, solid * 255.0])
    out[~solid] = 0
    return out[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def band_x(pose: np.ndarray, top: float, bottom: float) -> float:
    h = pose.shape[0]
    return float(np.nonzero(pose[int(h * top):max(1, int(h * bottom)), :, 3])[1].mean())


def place(cell: int, foot: int, pose: np.ndarray, ax: float, at: float) -> np.ndarray:
    """Put the pose on its ground line with source column `ax` at cell column `at`."""
    out = np.zeros((cell, cell, 4))
    h, w = pose.shape[:2]
    if w > cell - 2 or h > foot + 1:
        raise SystemExit(f"pose {w}x{h} does not fit a {cell}px cell")
    x = min(max(1, round(at - ax)), cell - 1 - w)
    y = foot + 1 - h
    out[y:y + h, x:x + w] = pose
    return out


def breathe(frame: np.ndarray, waist: int) -> np.ndarray:
    """Drop everything above the waist by one pixel."""
    out = frame.copy()
    out[1:waist + 1] = frame[:waist]
    out[0] = 0
    return out


# Brightness curve that puts new art on the same scale as the hero sheets: no pure black, no paper white.
TONE = ([0, 30, 60, 100, 150, 200, 255], [20, 35, 57, 88, 126, 165, 208])
SHADOW = np.array([29, 21, 35], np.float32)  # the heroes' darkest colour


def grade(frame: np.ndarray) -> np.ndarray:
    """Match the hero sheets: contours in a dark tone of the colour next to them, soft shadows and highlights."""
    rgb, solid = frame[..., :3].astype(np.float32).copy(), frame[..., 3] > 0
    luma = lambda c: c @ np.array([0.299, 0.587, 0.114], np.float32)

    def around(values: np.ndarray, reach: int = 2) -> np.ndarray:
        pad = [(reach, reach), (reach, reach)] + [(0, 0)] * (values.ndim - 2)
        p, (h, w) = np.pad(values, pad), values.shape[:2]
        return sum(p[y:y + h, x:x + w] for y in range(2 * reach + 1) for x in range(2 * reach + 1))

    light = luma(rgb)
    lit = solid & (light > 52)
    count = around(lit.astype(np.float32))
    beside = around(np.where(lit[..., None], rgb, 0)) / np.maximum(count, 1)[..., None]
    rim = solid & (around((~solid).astype(np.float32)) > 0)
    # A contour is a dark line with something lit beside it. Large dark areas (black clothes) stay as they are.
    line = solid & (light < 46) & (count > 1)
    tone = np.where(rim, 0.40, 0.34)[..., None]
    rgb = np.where(line[..., None], np.maximum(beside * tone, rgb), rgb)

    light = np.maximum(luma(rgb), 1)
    # Art that is already as dark as the heroes only gets its shadows lifted.
    bright = np.interp(np.percentile(light[solid], 90), [145, 185], [0, 1]) if solid.any() else 0
    goal = np.interp(light, *TONE)
    goal = goal * bright + np.maximum(light, np.minimum(goal, 57)) * (1 - bright)
    rgb = rgb * (goal / light)[..., None].clip(0, 1.6)
    grey = luma(rgb)[..., None]
    span = (rgb.max(-1) - rgb.min(-1)) / np.maximum(rgb.max(-1), 1)
    rgb = grey + (rgb - grey) * np.interp(span, [0, 0.72, 1], [1, 1, 0.8])[..., None]
    dark = np.clip((44 - luma(rgb)) / 30, 0, 1)[..., None] * 0.7
    rgb = rgb * (1 - dark) + np.maximum(SHADOW, rgb) * dark
    return np.where(solid[..., None], np.dstack([rgb.clip(0, 255), frame[..., 3]]), 0)


def sheet(frames: list, cols: int, path: Path) -> None:
    cell = frames[0].shape[0]
    rows = len(frames) // cols
    full = np.zeros((rows * cell, cols * cell, 4), np.uint8)
    for i, frame in enumerate(frames):
        y, x = (i // cols) * cell, (i % cols) * cell
        full[y:y + cell, x:x + cell] = frame.round().astype(np.uint8)
    solid = full[..., 3] > 0
    rgb = full[solid][:, :3]
    # Build the palette from an even spread of colours, so the small violet quill keeps its hue.
    spread = np.unique(rgb // 6, axis=0) * 6 + 3
    train = np.vstack([rgb[::4], np.repeat(spread, 3, axis=0)]).astype(np.uint8)
    pal = Image.fromarray(train.reshape(1, -1, 3)).quantize(127, Image.MEDIANCUT, kmeans=4)
    index = np.zeros(solid.shape, np.uint8)
    index[solid] = np.asarray(Image.fromarray(rgb.reshape(1, -1, 3)).quantize(palette=pal, dither=Image.NONE)).ravel() + 1
    im = Image.fromarray(index, "P")
    im.putpalette([0, 0, 0] + pal.getpalette()[:127 * 3])
    im.save(path, transparency=0, optimize=True)
    print(f"{path.name}: {im.width}x{im.height}, {path.stat().st_size // 1024} KB")


def steady_walk(frames: list, mode: str) -> list:
    """Shift each frame so the QA head anchor matches the first one."""
    def head_x(frame: np.ndarray) -> float:
        cell = frame.shape[0]
        im = Image.fromarray(frame.round().astype(np.uint8), "RGBA")
        mask, _, lo, hi, *_ = qa.extract_frame_mask_and_stats(im, 0, 0, cell, cell)
        return qa.measure_head_x_frame(im, mask, 0, 0, cell, cell, lo, hi, mode)
    base = head_x(frames[0])
    return [np.roll(f, round(base - head_x(f)), axis=1) for f in frames]


def build_human() -> None:
    cell, foot = 160, 152
    art = poses("human-poses")
    scale = HUMAN_H / art[1].shape[0]
    p = [shrink(a, scale) for a in art]
    walk_src = poses("human-walk")
    walk = [shrink(a, HUMAN_H / walk_src[1].shape[0]) for a in walk_src]
    walk = steady_walk([place(cell, foot, w, band_x(w, 0, 0.2), 80) for w in walk], "jk_face")
    idle = place(cell, foot, p[1], band_x(p[1], 0, 0.2), 80)
    feet = lambda pose, at: place(cell, foot, pose, band_x(pose, 0.86, 1), at)
    out = [None] * 16
    out[0], out[3] = idle, breathe(idle, foot - 44)
    out[4], out[5] = feet(p[2], 74), feet(p[3], 78)
    out[6], out[14], out[15] = feet(p[4], 82), feet(p[6], 80), feet(p[7], 80)
    out[7] = place(cell, foot, p[5], p[5].shape[1] / 2, 80)
    for slot, frame in zip([8, 9, 10, 11, 12, 13, 1, 2], walk):
        out[slot] = frame
    sheet([grade(f) for f in out], 4, SPRITES / "boss-jk.png")


def build_beast() -> None:
    cell, foot = 208, 198
    a, m = poses("beast-poses"), poses("beast-moves")
    scale = BEAST_H / a[0].shape[0]
    a = [shrink(x, scale) for x in a]
    m = [shrink(x, scale) for x in m]
    body = lambda pose, at=104: place(cell, foot, pose, band_x(pose, 0.86, 1), at)
    steps = steady_walk([body(w) for w in m[:4]], "skull_top")
    walk = [f for s in steps for f in (s, breathe(s, foot - 70))]
    out = [None] * 16
    out[0], out[3] = body(a[0]), body(a[1])
    out[4], out[5], out[14] = body(m[5], 96), body(m[6], 96), body(m[4])
    out[6], out[15] = body(a[4]), body(a[7])
    out[7] = place(cell, foot, m[7], m[7].shape[1] / 2, 104)
    for slot, frame in zip([8, 9, 10, 11, 12, 13, 1, 2], walk):
        out[slot] = frame
    sheet([grade(f) for f in out], 4, SPRITES / "boss-jk-beast.png")

    raw = poses("mutation")
    first = HUMAN_H * 0.95 / raw[0].shape[0]
    last = BEAST_H / raw[7].shape[0]
    grown = [shrink(x, first + (last - first) * (i / 7) ** 1.3) for i, x in enumerate(raw)]
    sheet([grade(body(x) if i else place(cell, foot, x, band_x(x[:, :int(x.shape[1] * 0.75)], 0.86, 1), 104))
           for i, x in enumerate(grown)], 4, SPRITES / "mutation-jk.png")


def bevel(im: Image.Image) -> Image.Image:
    px, (w, h) = im.load(), im.size
    for i in range(w):
        px[i, 1], px[i, h - 2] = (104, 114, 152), (26, 26, 48)
    for i in range(h):
        px[1, i], px[w - 2, i] = (104, 114, 152), (26, 26, 48)
    for i in range(w):
        px[i, 0] = px[i, h - 1] = (12, 12, 24)
    for i in range(h):
        px[0, i] = px[w - 1, i] = (12, 12, 24)
    return im


def build_portraits() -> None:
    src = Image.open(SRC / "portraits.webp").convert("RGB")
    tw, th = src.width // 4, src.height // 2
    # (row, talking crop, shout crop, head-up display crop), all square and relative to one tile
    looks = {
        "": (0, (22, 36, 318, 332), (62, 62, 282, 282), (62, 62, 262, 262)),
        "-beast": (1, (0, 30, 336, 366), (0, 118, 230, 348), (0, 150, 150, 300)),
    }
    for suffix, (row, talk, shout, hud) in looks.items():
        name = f"portrait-boss-jk{suffix}-anim.png"
        cut = lambda col, box, size: src.crop(
            (col * tw + box[0], row * th + box[1], col * tw + box[2], row * th + box[3])
        ).resize((size, size), Image.LANCZOS)
        f0 = cut(0, talk, 96)
        roi = qa.build_portrait_roi_mask(name)
        strip = Image.new("RGB", (384, 96))
        for i, frame in enumerate([
            f0,
            Image.composite(cut(1, talk, 96), f0, roi),
            Image.composite(cut(2, talk, 96), f0, roi),
            cut(2, shout, 96),
        ]):
            strip.paste(bevel(frame.copy()), (i * 96, 0))
        strip.save(ART / name, optimize=True)
        bevel(f0.copy()).save(ART / f"portrait-jk{suffix}.png", optimize=True)
        bevel(cut(0, hud, 36)).save(ART / f"hud-jk{suffix}.png", optimize=True)
        print(name)


if __name__ == "__main__":
    build_human()
    build_beast()
    build_portraits()
