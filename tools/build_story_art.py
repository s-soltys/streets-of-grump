#!/usr/bin/env python3
"""Build the story scenes, full-screen backdrops and race art of the Birthday Heist.

    python3 tools/build_story_art.py [name ...]

  scene-<id>.png          480x360  cutscene art, shown through a slowly panning window
  scene-berlin-u8.png     480x360  the calm before Baki, set up from game sprites
  jimothy.png             4x2 of 72   Dev Studio pitch P115: trot, trot, trot, hop, stand, eat, roll, shout
  title-bg, world-map-bg, bg-alexanderplatz, ending-outline   480x360
  enemy-shots.png         4x3 of 48   everything enemies throw
  race-hazards.png        6x2 of 96   Brexit tunnel
  vertical-bikes.png      4x3 of 64   pink convertible
  vertical-hazards.png    5x2 of 96   Vice sky highway
  road-vice-sky.png, wall-vice-sky.png   vertically looping
"""
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps

from build_cast_sprites import SRC, clean, source_rgba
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
    cast = [("hero-brian", 120, 8, 28, 180, False), ("hero-arin", 120, 8, 112, 182, False),
            ("hero-danny", 120, 8, 70, 198, False), ("boss-baki", 144, 0, 262, 192, True)]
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
    """Danny wears gold cuffs and bare hands everywhere else, so repaint the red gauntlets."""
    px = np.asarray(source("ending-outline")).astype(np.float32).copy()
    h, w = px.shape[:2]

    def recolour(x0: float, y0: float, x1: float, y1: float, dark: tuple, light: tuple) -> None:
        box = px[int(y0 * h):int(y1 * h), int(x0 * w):int(x1 * w)]
        r, g, b = box[..., 0], box[..., 1], box[..., 2]
        red = (r > 60) & (r > g * 1.9) & (r > b * 1.7)
        t = np.clip((r[red] - 60) / 170, 0, 1)[:, None]
        box[red] = np.array(dark) * (1 - t) + np.array(light) * t

    gold, skin = ((120, 70, 10), (255, 214, 90)), ((130, 72, 52), (246, 190, 150))
    recolour(0.225, 0.352, 0.268, 0.452, *gold)
    recolour(0.362, 0.825, 0.402, 0.892, *gold)
    recolour(0.362, 0.892, 0.402, 0.985, *skin)
    flat(cover(Image.fromarray(px.round().astype(np.uint8))), "ending-outline.png")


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


def jimothy() -> None:
    """One scale for all poses, everybody on the same ground line (y 68) except in the hop."""
    grid("jimothy", 4, 2, 72, 68, "jimothy.png", [range(8)])
    path = ART / "../sprites/jimothy.png"
    px = np.asarray(Image.open(path).convert("RGBA")).copy()
    leak = px[..., 1] > np.maximum(px[..., 0], px[..., 2]).astype(int) + 14
    leak[72:, 72:144] = False  # the salad in the kebab may stay green
    px[leak, :3] = px[leak, :3].min(-1, keepdims=True)
    for i in range(8):
        y, x = i // 4 * 72, i % 4 * 72
        cell = px[y:y + 72, x:x + 72].copy()
        bottom = np.nonzero(cell[..., 3].any(1))[0].max()
        px[y:y + 72, x:x + 72] = np.roll(cell, (64 if i == 3 else 68) - bottom, axis=0)
    save(px, "../sprites/jimothy.png")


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
    "jimothy": jimothy,
    "title": lambda: flat(cover(source("title-berlin")), "title-bg.png"),
    "map": world_map,
    "alexanderplatz": lambda: flat(cover(source("bg-alexanderplatz")), "bg-alexanderplatz.png"),
    "ending": ending,
    "shots": lambda: grid("fx-shots", 4, 3, 48, 40, "enemy-shots.png"),
    "brexit": brexit,
    "convertible": lambda: grid("race-convertible", 4, 3, 64, 60, "vertical-bikes.png", [range(12)]),
    "vice": lambda: grid("race-vice", 5, 2, 96, 90, "vertical-hazards.png", [(5, 6), (8, 9)]),
    "road": vice_road,
}

if __name__ == "__main__":
    for name in sys.argv[1:] or JOBS:
        JOBS[name]()
