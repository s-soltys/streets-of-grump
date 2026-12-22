#!/usr/bin/env python3
"""Build the story scenes, full-screen backdrops and race art of the Birthday Heist.

    python3 tools/build_story_art.py [name ...]

  scene-<id>.png          480x360  cutscene art, shown through a slowly panning window
  scene-berlin-u8.png     480x360  the calm before Baki, set up from game sprites
  title-bg, world-map-bg, bg-alexanderplatz, ending-outline   480x360
  enemy-shots.png         4x3 of 48   everything enemies throw
  race-hazards.png        6x2 of 96   Brexit tunnel
  vertical-bikes.png      4x3 of 64   pink convertible (run build_jimothy.py afterwards, it adds row 4)
  vertical-hazards.png    5x2 of 96   Vice sky highway
  road-vice-sky.png, wall-vice-sky.png   vertically looping
  race-kraken.png 3x2 of 192x144, race-kraken-arms.png 4x2 of 112x112, hud-kraken.png      boss of the Brexit
  race-laserdino.png 3x2 of 160x160, race-lasershark.png 4x1 of 64x88, hud-laserdino.png   boss of the sky highway
"""
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps

from build_cast_sprites import SRC, bevel, clean, source_rgba
from build_rowling_sprites import ART, ROOT, components, grade, shrink
from build_stage_layers import loop, resize, save

SCENES = ROOT / "assets-src/story-pitch/art"
SCREEN = (480, 360)


def flat(im: Image.Image, name: str) -> None:
    im.convert("RGB").quantize(256, Image.MEDIANCUT, kmeans=2, dither=Image.NONE).save(ART / name, optimize=True)
    print(f"{name}: {im.width}x{im.height}, {(ART / name).stat().st_size // 1024} KB")


def cover(im: Image.Image, shift: float = 0.0) -> Image.Image:
    """Fill the 4:3 screen; `shift` moves the crop window as a share of the image width."""
    h = im.height
    w = min(im.width, round(h * 4 / 3))
    x = round((im.width - w) / 2 + shift * im.width)
    return im.crop((x, 0, x + w, h)).resize(SCREEN, Image.LANCZOS)


def source(name: str) -> Image.Image:
    return Image.open(SRC / f"{name}.webp").convert("RGB")


def scenes() -> None:
    for path in sorted(SCENES.glob("*.webp")):
        if path.stem.startswith("lineup-") or path.stem in ("jk-designs", "act4-open", "berlin-u8-baki"):
            continue
        flat(cover(Image.open(path).convert("RGB")), f"scene-{path.stem}.png")


def u8_standoff() -> None:
    """The moment before the Baki fight, set up from the stage's own layers and the idle sprites."""
    layer = lambda name: Image.open(ART / f"{name}.png").convert("RGBA")
    pic = Image.new("RGBA", (320, 240), (14, 18, 22, 255))
    pic.alpha_composite(layer("sky-berlin-underground").crop((60, 0, 380, 156)))
    pic.alpha_composite(layer("far-berlin-ubahn-train").crop((236, 0, 556, 120)), (0, 42))
    pic.alpha_composite(layer("mid-berlin-ubahn").crop((60, 26, 380, 166)), (0, 12))
    pic.alpha_composite(layer("road-ubahn").crop((190, 0, 510, 90)), (0, 150))
    dark = Image.new("RGBA", pic.size, (6, 8, 20, 70))
    pic.alpha_composite(dark)
    cast = [("hero-brian", 120, 8, 28, 180, False), ("hero-arin", 120, 8, 112, 180, False),
            ("hero-danny", 120, 8, 66, 196, False), ("hero-jimothy", 120, 8, 140, 204, False), ("boss-baki", 144, 0, 262, 192, True)]
    for name, cell, frame, x, y, flip in cast:
        sheet = Image.open(ART.parent / f"sprites/{name}.png").convert("RGBA")
        row, col = divmod(frame, sheet.width // cell)
        one = sheet.crop((col * cell, row * cell, (col + 1) * cell, (row + 1) * cell))
        one = ImageOps.mirror(one) if flip else one
        bottom = one.getbbox()[3]
        shadow = Image.new("RGBA", pic.size)
        ImageDraw.Draw(shadow).ellipse((x - 26, y - 5, x + 26, y + 5), fill=(0, 0, 0, 150))
        pic.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(2)))
        body = Image.new("RGBA", pic.size)
        body.paste(one, (x - cell // 2, y - bottom))
        pic.alpha_composite(body)
    flat(pic.resize(SCREEN, Image.LANCZOS), "scene-berlin-u8.png")


def world_map() -> None:
    im = source("world-map")
    small = np.asarray(im.resize((480, round(480 * im.height / im.width)), Image.LANCZOS)).astype(np.float32)
    top = (360 - small.shape[0]) // 2
    out = np.zeros((360, 480, 3), np.float32)
    out[:] = np.median(small[2:6].reshape(-1, 3), axis=0)
    out[top:top + small.shape[0]] = small
    # Soften the two joins into the flat sea.
    for i in range(12):
        t = i / 12
        for y in (top + i, top + small.shape[0] - 1 - i):
            out[y] = out[0] * (1 - t) + out[y] * t
    flat(Image.fromarray(out.round().astype(np.uint8)), "world-map-bg.png")


def ending() -> None:
    flat(cover(source("ending-outline")), "ending-outline.png")


def grid(name: str, cols: int, rows: int, cell: int, fit: int, out: str, groups: list = ()) -> None:
    """Scale every object of a prop grid to `fit` px. Cells listed in one group share a scale."""
    rgba = source_rgba(name)
    h, w = rgba.shape[:2]
    sheet = np.zeros((rows * cell, cols * cell, 4), np.float32)
    # Objects may reach over their cell, so sort whole objects into cells instead of cutting along the grid.
    parts = sorted(components(rgba[..., 3] > 100), key=lambda part: -part[0])
    bodies, loose = {}, []
    for part in parts:
        _, ys, xs = part
        i = min(rows - 1, int(ys.mean() * rows / h)) * cols + min(cols - 1, int(xs.mean() * cols / w))
        if i in bodies:
            loose.append(part)
        else:
            bodies[i] = [part]
    boxes = {i: (p[0][2].min(), p[0][2].max(), p[0][1].min(), p[0][1].max()) for i, p in bodies.items()}
    for part in loose:
        if part[0] < 30:
            continue
        cx, cy = part[2].mean(), part[1].mean()
        gap = lambda i: max(0, boxes[i][0] - cx, cx - boxes[i][1]) + max(0, boxes[i][2] - cy, cy - boxes[i][3])
        bodies[min(boxes, key=gap)].append(part)
    crops = []
    for i in range(rows * cols):
        ys = np.concatenate([part[1] for part in bodies[i]])
        xs = np.concatenate([part[2] for part in bodies[i]])
        art = np.zeros((ys.max() - ys.min() + 1, xs.max() - xs.min() + 1, 4), np.float32)
        art[ys - ys.min(), xs - xs.min()] = rgba[ys, xs]
        crops.append(art)
    scale = [fit / max(a.shape[:2]) for a in crops]
    for group in groups:
        for i in group:
            scale[i] = min(scale[j] for j in group)
    for i, art in enumerate(crops):
        small = shrink(art, scale[i])
        y = i // cols * cell + (cell - small.shape[0]) // 2
        x = i % cols * cell + (cell - small.shape[1]) // 2
        sheet[y:y + small.shape[0], x:x + small.shape[1]] = small
    save(clean(grade(sheet)), f"../sprites/{out}")


def brexit() -> None:
    grid("race-brexit", 6, 2, 96, 88, "race-hazards.png", [(7, 8), (10, 11)])
    path = ART / "../sprites/race-hazards.png"
    px = np.asarray(Image.open(path).convert("RGBA")).copy()
    # The ramp was drawn for riders going left: mirror it and turn its two arrows around, so they point uphill.
    ramp = px[:96, 192:288][:, ::-1].copy()
    r, g, b = (ramp[..., i].astype(int) for i in range(3))
    ramp[g > np.maximum(r, b) + 14, :3] = (24, 20, 18)
    yellow = (ramp[..., 3] > 0) & (r > 150) & (g > 105) & (b < 90)
    deck = np.median(ramp[(ramp[..., 3] > 0) & (abs(r - g) < 14) & (r > 60) & (r < 120)][:, :3], axis=0)
    arrows = [c for c in components(yellow) if c[0] > 60 and np.ptp(c[2]) < 30]  # the rails are longer
    before = ramp.copy()
    for _, ys, xs in arrows:
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                near = ramp[ys + dy, xs + dx]
                gold = near[:, 0].astype(int) - near[:, 2] > 45
                ramp[(ys + dy)[gold], (xs + dx)[gold], :3] = deck
    for _, ys, xs in arrows:
        ramp[ys.min() + ys.max() - ys, xs.min() + xs.max() - xs] = before[ys, xs]
    px[:96, 192:288] = ramp
    save(px, "../sprites/race-hazards.png")


def cells(name: str, cols: int, rows: int, scale: float) -> list:
    """Every grid cell of a source sheet, scaled as a whole so that all poses stay registered."""
    rgba = source_rgba(name)
    h, w = rgba.shape[0] // rows, rgba.shape[1] // cols
    out = []
    for i in range(rows * cols):
        y, x = i // cols * h, i % cols * w
        cell = np.zeros((h, w, 4), np.float32)
        cell[:] = rgba[y:y + h, x:x + w]
        ys, xs = np.nonzero(cell[..., 3] > 100)
        small = shrink(cell[ys.min():ys.max() + 1, xs.min():xs.max() + 1], scale)
        out.append((small, round(xs.min() * scale), round(ys.min() * scale)))
    return out


def stack(frames: list, cols: int, w: int, h: int, out: str) -> None:
    """Frames as (art, x, y) inside a w x h cell."""
    sheet = np.zeros((-(-len(frames) // cols) * h, cols * w, 4), np.float32)
    for i, (art, x, y) in enumerate(frames):
        cell = np.zeros((h, w, 4), np.float32)
        x0, y0 = max(0, x), max(0, y)
        part = art[y0 - y:h - y, x0 - x:w - x]
        cell[y0:y0 + part.shape[0], x0:x0 + part.shape[1]] = part
        sheet[i // cols * h:(i // cols + 1) * h, i % cols * w:(i % cols + 1) * w] = cell
    save(clean(grade(sheet)), f"../sprites/{out}")


def face(sheet: str, box: tuple, out: str, back: tuple = (12, 10, 28)) -> None:
    """The 36 px face for the health bar, cut from the source art."""
    rgba = source_rgba(sheet)
    x, y, size = box
    im = Image.fromarray(np.clip(rgba[y:y + size, x:x + size], 0, 255).astype(np.uint8), "RGBA")
    tile = Image.new("RGBA", im.size, (*back, 255))
    tile.alpha_composite(im)
    bevel(tile.convert("RGB").resize((36, 36), Image.LANCZOS)).save(ART / out, optimize=True)


def kraken() -> None:
    # The neck stands in a hole in the road: cut it short and line all poses up on it.
    frames = []
    for art, _, _ in cells("kraken", 3, 2, 0.36):
        art = art[:round(art.shape[0] * 0.8)]
        neck = np.nonzero(art[-1, :, 3])[0].mean()
        frames.append((art, round(150 - neck), 144 - art.shape[0]))
    stack(frames, 3, 192, 144, "race-kraken.png")
    arms = []
    for i, (art, x, y) in enumerate(cells("kraken-arms", 4, 2, 0.26)):
        base = np.nonzero(art[-8:, :, 3])[1].mean() if i < 6 else art.shape[1] / 2
        arms.append((art, round(56 - base), 110 - art.shape[0]))
    stack(arms, 4, 112, 112, "race-kraken-arms.png")
    face("kraken", (40, 40, 330), "hud-kraken.png")


def laserdino() -> None:
    stack(cells("laserdino", 3, 2, 0.3125), 3, 160, 160, "race-laserdino.png")
    stack([(art, 32 - art.shape[1] // 2, 87 - art.shape[0]) for art, _, _ in cells("lasershark", 4, 1, 0.122)], 4, 64, 88, "race-lasershark.png")
    face("laserdino", (166, 128, 180), "hud-laserdino.png")


def vice_road() -> None:
    im = np.asarray(source("race-vice-road")).astype(np.float32)
    h, w = im.shape[:2]
    left, right = 0.243, 0.757

    def strip(x0: float, x1: float, width: int, out: str, tint: tuple = (1, 1, 1)) -> None:
        px = im[:, int(x0 * w):int(x1 * w)]
        px = resize(px, width, round(h * width / px.shape[1]))
        px = px[:min(px.shape[0], 552)]
        px = loop(px.transpose(1, 0, 2), range(24, 41)).transpose(1, 0, 2)
        save(np.clip(px * np.array(tint), 0, 255), out)

    # A darker violet deck, so the pink car and the pickups stand out.
    strip(left, right, 320, "road-vice-sky.png", (0.52, 0.5, 0.74))
    strip(0, left, 96, "wall-vice-sky.png")


JOBS = {
    "scenes": scenes,
    "u8": u8_standoff,
    "title": lambda: flat(cover(source("title-berlin")), "title-bg.png"),
    "map": world_map,
    "alexanderplatz": lambda: flat(cover(source("bg-alexanderplatz")), "bg-alexanderplatz.png"),
    "ending": ending,
    "shots": lambda: grid("fx-shots", 4, 3, 48, 40, "enemy-shots.png"),
    "brexit": brexit,
    "convertible": lambda: grid("race-convertible", 4, 3, 64, 60, "vertical-bikes.png", [range(12)]),
    "vice": lambda: grid("race-vice", 5, 2, 96, 90, "vertical-hazards.png", [(5, 6), (8, 9)]),
    "road": vice_road,
    "kraken": kraken,
    "laserdino": laserdino,
}

if __name__ == "__main__":
    for name in sys.argv[1:] or JOBS:
        JOBS[name]()
