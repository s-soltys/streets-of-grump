#!/usr/bin/env python3
"""Build the Birthday Heist enemy and boss sheets and portraits from assets-src/sprites/cast.

    python3 tools/build_cast_sprites.py [enemy | boss | horse | head | portrait | name ...]

Enemy sources are 4x2 grids: idle, walk A, passing, walk B / wind-up, strike, hurt, down.
Outputs follow the 16-frame layouts in src/data/spriteFrames.ts; enemy frame 3 is the wind-up.
"""
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter, ImageOps

import qa_asset_harness as qa
from build_rowling_sprites import (
    ART, SPRITES, band_x, bevel, breathe, components, grade, place, sheet, shrink, steady_walk,
)

SRC = Path(__file__).resolve().parents[1] / "assets-src/sprites/cast"
JOBS = json.loads((SRC / "prompts.json").read_text())["jobs"]
CELLS = [(120, 114), (144, 136), (160, 152), (208, 198)]

# Height of the idle pose in game pixels, weapon included. Heroes are about 90 px tall.
HEIGHT = {
    "malky": 72, "murloc": 72, "gnome": 80, "whelp": 58, "chicken": 66, "tonberry": 68, "crab": 74,
    "motobug": 80, "buzzkill": 84, "cactus": 82, "scooterkid": 92, "kalle": 88, "glencoma": 92,
    "grok": 108, "sirafk": 104, "senga": 98, "barrylands": 104, "manspreader": 96, "knuckle": 102,
    "segwey": 104, "floridaman": 102, "pramdad": 92, "tam": 96, "owl": 116,
    "neverbone": 108, "samuraibarry": 104,
}
HEAVY = {
    "sirafk", "senga", "barrylands", "manspreader", "knuckle", "segwey", "floridaman", "pramdad",
    "tam", "grok", "owl", "neverbone", "samuraibarry",
}
BOSSES = {"yujiro": 134, "yujiro-bare": 134, "sven": 120, "duke": 118, "leeroy": 116, "uglysonic": 104, "necromancer": 122}


# name: (source, row, talking crop, head-up display crop) as x, y, size in 1/96 of a tile width
FACES = {
    "duke": ("portraits-duke-leeroy", 0, (2, 0, 94), (18, 4, 66)),
    "leeroy": ("portraits-duke-leeroy", 1, (9, 8, 82), (18, 8, 56)),
    "uglysonic": ("portraits-uglysonic", 0, (10, 4, 86), (38, 22, 56)),
    "necromancer": ("portraits-necro-owl", 0, (2, 1, 92), (14, 2, 74)),
    "owl": ("portraits-owl", 0, (1, -2, 92), (3, -3, 84)),
    "neverbone": ("portraits-samurai", 0, (0, 4, 94), (8, 4, 76)),
    "samuraibarry": ("portraits-samurai", 1, (1, -4, 94), (6, -5, 82)),
    "lucia": ("portraits-lucia-jason", 0, (9, 4, 82), (16, 12, 58)),
    "jason": ("portraits-lucia-jason", 1, (9, 8, 82), (18, 10, 58)),
    "anita": ("portraits-host-captain", 0, (6, 0, 90), (14, 14, 64)),
    "jock": ("portraits-e", 0, (6, 2, 90), (16, 12, 62)),
    "guild": ("portraits-e", 1, (8, 0, 90), (18, 6, 60)),
}


def key_out(im: Image.Image, key: str) -> np.ndarray:
    """Alpha from closeness to the key colour; spill is removed only next to the cut edge."""
    px = np.asarray(im.convert("RGB")).astype(np.float32)
    r, g, b = px[..., 0], px[..., 1], px[..., 2]
    spill = g - np.maximum(r, b) if key == "green" else np.minimum(r, b) - g
    alpha = np.clip(1.0 - (spill - 70) / 90, 0, 1)
    gone = Image.fromarray(((alpha < 0.5) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9))
    edge = (np.asarray(gone) > 0) & (spill > 0)
    if key == "green":
        px[..., 1][edge] -= spill[edge]
    else:
        px[..., 0][edge] -= spill[edge]
        px[..., 2][edge] -= spill[edge]
    return np.dstack([px, alpha * 255])


def source_rgba(name: str) -> np.ndarray:
    """Keyed source art. Pictures drawn after the hero reference come out a little yellow and dusty."""
    rgba = key_out(Image.open(SRC / f"{name}.webp"), JOBS[name]["key"])
    if JOBS[name].get("ref") != "cast:style-heroes" and name != "jk-head":
        return rgba
    px = rgba[..., :3]
    if name == "jk-head":  # hair strands keep some green screen
        px[..., 1] = np.minimum(px[..., 1], px[..., 0] * np.where(px[..., 0] < 150, 0.66, 0.86))
        return rgba
    # Clear wings and smoke let the green screen through.
    top = px.max(-1)
    pale = (top < 95) | ((top - px.min(-1)) < (1 if name == "buzzkill" else 0.4) * top)
    green = pale & (px[..., 1] > np.maximum(px[..., 0], px[..., 2]) + 4)
    if JOBS[name]["key"] == "green" and green.any():
        px[green] = px[green].mean(-1, keepdims=True) * (np.array([0.92, 1.0, 1.14]) if name == "buzzkill" else 1)
    px *= np.array([1.02, 1.0, 1.1])
    grey = px @ np.array([0.299, 0.587, 0.114], np.float32)
    rgba[..., :3] = np.clip(grey[..., None] + (px - grey[..., None]) * (1.4 if JOBS[name]["key"] == "green" else 1.12), 0, 255) * 1.08
    return rgba.clip(0, 255)


def cut(name: str) -> list:
    """Cut a 4x2 grid into 8 RGBA crops, giving loose bits to the nearest body in the row."""
    rgba = source_rgba(name)
    h, w = rgba.shape[:2]
    # Label at half size: four times faster and it also bridges one-pixel gaps.
    mask = rgba[..., 3] > 100
    h2, w2 = h // 2 * 2, w // 2 * 2
    half = mask[:h2, :w2].reshape(h2 // 2, 2, w2 // 2, 2).any(axis=(1, 3))
    label = np.zeros(half.shape, np.int32)
    parts = sorted(components(half), key=lambda c: -c[0])
    bodies, owner = {}, {}
    for i, (size, ys, xs) in enumerate(parts, 1):
        if size < 12:
            continue
        cx, cy = xs.mean() * 2, ys.mean() * 2
        cell = min(3, int(cx / (w / 4))) + 4 * min(1, int(cy / (h / 2)))
        if cell in bodies or size < 700:
            row = [c for c in bodies if c // 4 == cell // 4]
            cell = min(row or bodies, key=lambda c: max(0, bodies[c][0] - cx, cx - bodies[c][1]))
        else:
            bodies[cell] = (xs.min() * 2, xs.max() * 2)
        label[ys, xs] = cell + 1
    full = np.zeros((h, w), np.int32)
    full[:h2, :w2] = label.repeat(2, 0).repeat(2, 1)
    out = []
    for cell in range(8):
        art = np.where((full == cell + 1)[..., None], rgba, 0)
        ys, xs = np.nonzero(art[..., 3] > 100)
        out.append(art[ys.min():ys.max() + 1, xs.min():xs.max() + 1])
    return out


def clean(frame: np.ndarray) -> np.ndarray:
    """Pull colours the QA gate would read as leaked key colour towards grey; drop specks."""
    out = frame.copy()
    solid = out[..., 3] > 0
    for size, ys, xs in components(solid):
        if size <= 14:
            out[ys, xs] = 0
    for y, x in zip(*np.nonzero(out[..., 3])):
        r, g, b = (int(v) for v in out[y, x, :3])
        for _ in range(6):
            if not qa.is_chroma_fringe_rgb(r, g, b) and not qa.is_chroma_fringe_rgb(r + 5, g, b + 5):
                break
            grey = (r + g + b) / 3
            r, g, b = (int(v + (grey - v) * 0.15) for v in (r, g, b))
        out[y, x, :3] = r, g, b
    return out


def fits(poses: list, least: int = 120) -> tuple:
    for cell, foot in CELLS:
        if cell >= least and all(p.shape[1] <= cell - 2 and p.shape[0] <= foot + 1 for p in poses):
            return cell, foot
    raise SystemExit(f"no cell fits {[p.shape[:2] for p in poses]}")


def write(frames: list, path: Path) -> None:
    sheet([clean(grade(f)) for f in frames], 4, path)
    # The shared palette can bring a flagged colour back, so nudge it once more.
    im = Image.open(path)
    pal = im.getpalette()
    for i in range(1, len(pal) // 3):
        r, g, b = pal[i * 3:i * 3 + 3]
        while qa.is_chroma_fringe_rgb(r, g, b):
            grey = (r + g + b) / 3
            r, g, b = (int(v + (grey - v) * 0.12) for v in (r, g, b))
        pal[i * 3:i * 3 + 3] = r, g, b
    im.putpalette(pal)
    im.save(path, transparency=0, optimize=True)


def enemy(name: str) -> str:
    art = cut(name)
    scale = HEIGHT.get(name, 88) / art[0].shape[0]
    p = [shrink(a, scale) for a in art]
    cell, foot = fits([q if i != 7 else q[:, :1] for i, q in enumerate(p)],
                     144 if name in HEAVY else 120)
    if p[7].shape[1] > cell - 2:
        p[7] = shrink(art[7], scale * (cell - 4) / p[7].shape[1])
    mid = cell / 2
    head = lambda q: place(cell, foot, q, band_x(q, 0, 0.3), mid)
    feet = lambda q, at=mid: place(cell, foot, q, band_x(q, 0.86, 1), at)
    idle = head(p[0])
    waist = foot - round(HEIGHT.get(name, 88) * 0.4)
    a, mid_step, b = steady_walk([head(q) for q in p[1:4]], "skull_top")
    walk = [a, breathe(a, waist), mid_step, breathe(mid_step, waist)]
    walk += [b, breathe(b, waist), breathe(mid_step, waist), mid_step]
    strike = feet(p[5], mid - 6)
    out = [idle, breathe(idle, waist), feet(p[4]), feet(p[4]), strike, strike, feet(p[6], mid + 4)]
    out += [place(cell, foot, p[7], p[7].shape[1] / 2, mid)] + walk
    write(out, SPRITES / f"enemy-{name}.png")
    return f"{name}: {cell}"


def boss(name: str) -> str:
    height = BOSSES[name]
    art, steps = cut(name), cut(f"{name}-walk")
    scale = height / art[0].shape[0]
    p = [shrink(a, scale) for a in art]
    w = [shrink(a, height / steps[2].shape[0]) for a in steps]
    cell, foot = fits([q for i, q in enumerate(p) if i != 5] + w, 160 if height >= 120 else 144)
    if p[5].shape[1] > cell - 2:
        p[5] = shrink(art[5], scale * (cell - 4) / p[5].shape[1])
    return boss_sheet(f"boss-{name}", cell, foot, height, p, w)


def boss_sheet(out_name: str, cell: int, foot: int, height: int, p: list, w: list) -> str:
    mid = cell / 2
    head = lambda q: place(cell, foot, q, band_x(q, 0, 0.25), mid)
    feet = lambda q, at=mid: place(cell, foot, q, band_x(q, 0.86, 1), at)
    walk = steady_walk([head(q) for q in w], "skull_top")
    idle = head(p[0])
    waist = foot - round(height * 0.4)
    out = [None] * 20
    # Boss poses: idle, wind-up, strike, strike 2 / hurt, defeated, guard, roar.
    # Row 5: breathing idle, wind-up tremble, second roar beat, dizzy sway.
    out[0], out[3] = idle, feet(p[1])
    out[16], out[17] = breathe(idle, waist), breathe(out[3], waist)
    out[4], out[5], out[6] = feet(p[2], mid - 8), feet(p[3], mid - 4), feet(p[4], mid + 4)
    out[7] = place(cell, foot, p[5], p[5].shape[1] / 2, mid)
    out[14], out[15] = feet(p[6]), feet(p[7])
    out[18], out[19] = breathe(out[15], waist), breathe(out[6], waist)
    for slot, frame in zip([8, 9, 10, 11, 12, 13, 1, 2], walk):
        out[slot] = frame
    write(out, SPRITES / f"{out_name}.png")
    return f"{out_name}: {cell}"


def duke_horse(_: str = "") -> str:
    """The mounted duke has one pose sheet; the gallop is built from its three running poses."""
    art = cut("duke-horse")
    scale = 150 / art[0].shape[0]
    p = [shrink(a, scale) for a in art]
    if p[5].shape[1] > 206:
        p[5] = shrink(art[5], scale * 204 / p[5].shape[1])
    cell, foot = fits(p)
    lift = lambda f, n: np.vstack([f[n:], np.zeros_like(f[:n])])
    mid = cell / 2
    head = lambda q: place(cell, foot, q, band_x(q, 0, 0.2), mid)
    run, gather = head(p[2]), head(p[7])
    out = [head(p[0]), gather, lift(gather, 1), head(p[1]), head(p[2]), head(p[3]), head(p[4])]
    out += [place(cell, foot, p[5], p[5].shape[1] / 2, mid)]
    out += [run, lift(run, 1), run, gather, lift(gather, 1), run, head(p[6]), head(p[7])]
    out += [breathe(f, foot - 62) for f in (out[0], out[3], out[15], out[6])]
    write(out, SPRITES / "boss-duke-horse.png")
    return f"duke-horse: {cell}"


def steed(_: str = "") -> str:
    """The Necromancer's horse: eight gallop frames of 128x96, kept where the source grid has them."""
    rgba = key_out(Image.open(SRC / "necro-steed.webp"), "magenta")
    r, g, b = (rgba[..., i] for i in range(3))
    spill = np.maximum(np.minimum(r, b) - g, 0)  # the key colour shines through between the ribs
    r -= spill
    b -= spill
    h, w = rgba.shape[0] // 2, rgba.shape[1] // 4
    cells = [rgba[y * h:(y + 1) * h, x * w:(x + 1) * w] for y in range(2) for x in range(4)]
    boxes = [[f(np.nonzero(c[..., 3] > 100)[a]) for f in (np.min, np.max) for a in (0, 1)] for c in cells]
    frames = []
    scale = 84 / max(b[2] - b[0] for b in boxes)
    for cell, (top, left, bottom, right) in zip(cells, boxes):
        art = shrink(cell[top:bottom + 1, left:right + 1], scale)
        out = np.zeros((128, 128, 4))
        x = min(max(1, round(64 + (left - w / 2) * scale)), 127 - art.shape[1])
        # Both rows of the source share one ground line each; the lowest hoof of the row marks it.
        row = boxes[:4] if len(frames) < 4 else boxes[4:]
        foot = 94 - round((max(b[2] for b in row) - bottom) * scale)
        out[foot + 1 - art.shape[0]:foot + 1, x:x + art.shape[1]] = art
        frames.append(clean(grade(out))[:96])
    path = SPRITES / "bone-steed.png"
    square = [np.vstack([f, np.zeros((32, 128, 4))]) for f in frames]
    write(square, path)
    im = Image.open(path)
    tight = Image.new("P", (512, 192), 0)
    tight.putpalette(im.getpalette())
    for row in range(2):
        tight.paste(im.crop((0, row * 128, 512, row * 128 + 96)), (0, row * 96))
    tight.save(path, transparency=0, optimize=True)
    return "bone-steed: 128x96"


def epilogue(_: str = "") -> str:
    """The giant head, the parts of its stretching chin and the still faces for box and health bar."""
    cell, foot, height = 208, 198, 176
    art = cut("jk-head")
    p = [shrink(a, height / art[0].shape[0]) for a in art]
    # Everything hangs on the neck, which never leaves its hole in the deck.
    neck = lambda q: place(cell, foot, q, band_x(q, 0.9, 1), 96)
    idle, windup, strike, shout, hurt, beaten, dizzy, laugh = (neck(q) for q in p)
    out = [idle] * 16 + [breathe(idle, foot - 60), breathe(windup, foot - 60), breathe(laugh, foot - 60), dizzy]
    out[3], out[4], out[5], out[6], out[7], out[14], out[15] = windup, strike, shout, hurt, beaten, dizzy, laugh
    write(out, SPRITES / "boss-jk-head.png")

    # Her own chin from the strike pose: the flat front, and two pieces of skin that make it as long as needed.
    big = height / art[0].shape[0] * 1.25
    pose = shrink(art[2], big)
    left, top = 96 - band_x(p[2], 0.9, 1), foot - p[2].shape[0]

    def region(x0: int, y0: int, x1: int, y1: int) -> np.ndarray:
        return pose[round((y0 - top) * 1.25):round((y1 - top) * 1.25), round((x0 - left) * 1.25):round((x1 - left) * 1.25)].copy()

    front = region(162, 132, 199, 172)
    skin = region(168, 139, 192, 164)
    skin = np.hstack([skin, skin[:, ::-1]])[:, :44]
    rows = 46
    skin = np.vstack([skin[::-1], skin, skin[::-1]])[-rows - 20:-20]
    ramp = np.interp(np.arange(rows), [0, 1, 2, 6, 9, 30, 41, rows - 2, rows - 1], [0.3, 0.75, 1.16, 1.12, 0.93, 0.86, 0.66, 0.5, 0.25])
    plain = skin.copy()
    plain[..., :3] = np.clip(skin[..., :3] * ramp[:, None, None], 0, 255)
    plain[..., 3] = 255
    side = region(139, 138, 162, 166)
    purple = (side[..., 2] > side[..., 1] * 1.15) & (side[..., 3] > 200)
    stained = plain.copy()
    box = stained[7:7 + side.shape[0], 6:6 + side.shape[1]]
    box[purple[:box.shape[0]]] = side[:box.shape[0]][purple[:box.shape[0]]]

    rgba = key_out(Image.open(SRC / "jk-chin.webp"), "green")
    third = rgba[:, 2 * rgba.shape[1] // 3:]
    ys, xs = np.nonzero(third[..., 3] > 100)
    deck = third[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    deck = shrink(deck, 200 / deck.shape[1])
    middle = lambda one: place(208, 104 + one.shape[0] // 2, one, one.shape[1] / 2, 104)
    write([middle(one) for one in (front, plain, deck, stained)], SPRITES / "chin-parts.png")

    # Face only, on the same dark tile as the other portraits.
    face = Image.fromarray(art[0].clip(0, 255).astype(np.uint8))
    tile = Image.new("RGBA", (face.height, face.height), (12, 10, 28, 255))
    tile.alpha_composite(face, ((face.height - face.width) // 2, 0))
    h = face.height
    for file, size, box in (("portrait-jk-head", 96, (0, 0, h, h)), ("hud-jk-head", 36, (h // 4, h // 6, h, h * 11 // 12))):
        bevel(tile.convert("RGB").crop(box).resize((size, size), Image.LANCZOS)).save(ART / f"{file}.png", optimize=True)
    return "jk-head: 208"


def portrait(name: str) -> str:
    source, row, talk, hud = FACES[name]
    src = Image.open(SRC / f"{source}.webp").convert("RGB")
    tw, th = src.width / 4, src.height / 2
    unit = tw / 96

    def crop(col: int, box: tuple, size: int) -> Image.Image:
        x, y, z = box
        if y < 0:
            tile_img = src.crop((round(col * tw), round(row * th), round((col + 1) * tw), round((row + 1) * th)))
            pad = round(-y * unit)
            padded = Image.new("RGB", (tile_img.width, tile_img.height + pad), tile_img.getpixel((4, 4)))
            padded.paste(tile_img, (0, pad))
            left, span = round(x * unit), round(z * unit)
            tile = padded.crop((left, 0, left + span, span)).resize((size, size), Image.LANCZOS)
        else:
            left, top = col * tw + x * unit, row * th + y * unit
            area = (left, top, left + z * unit, top + z * unit)
            tile = src.crop(tuple(round(v) for v in area)).resize((size, size), Image.LANCZOS)
        return ImageOps.mirror(tile) if name in ("uglysonic", "owl", "neverbone", "samuraibarry") else tile  # bosses look left, at the heroes

    out = f"portrait-boss-{name}-anim.png"
    roi = qa.build_portrait_roi_mask(out)
    base = crop(0, talk, 96)
    strip = Image.new("RGB", (384, 96))
    for i in range(4):
        frame = crop(i, talk, 96)
        if i < 3:
            frame = Image.composite(frame, base, roi)
        strip.paste(bevel(frame), (i * 96, 0))
    strip.save(ART / out, optimize=True)
    bevel(base.copy()).save(ART / f"portrait-{name}.png", optimize=True)
    bevel(crop(0, hud, 36)).save(ART / f"hud-{name}.png", optimize=True)
    return out


def run(job: tuple) -> str:
    kind, name = job
    return {"enemy": enemy, "boss": boss, "horse": duke_horse, "steed": steed, "head": epilogue, "portrait": portrait}[kind](name)


if __name__ == "__main__":
    want = sys.argv[1:]
    jobs = [("enemy", n) for n, j in JOBS.items() if j["kind"] == "enemy"]
    jobs += [("boss", n) for n in BOSSES] + [("horse", "duke-horse"), ("steed", "necro-steed"), ("head", "jk-head")]
    jobs += [("portrait", n) for n in FACES]
    if want:
        jobs = [j for j in jobs if j[1] in want or j[0] in want]
    with ProcessPoolExecutor() as pool:
        for line in pool.map(run, jobs):
            print(line)
