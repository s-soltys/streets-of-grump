#!/usr/bin/env python3
"""
Generate v1.0 extra pixel-art assets:
- Seamless 2.5D road tiles for Berlin, U-Bahn, Zelda, Airship, Throne (128x96)
- Expanded breakable props sheet (props.png: 17x1 of 48x64, keeping original 0..8!)
- Expanded items sheet (items.png: 12x1 of 24x24, keeping original 0..7!)
- NEW dedicated fist-grip held-weapons.png (7x1 of 40x40, grip handle ALWAYS at (8, 32)!)
- Cheeky Glasgow food-stealing seagull.png (3x1 of 32x24)
"""

from pathlib import Path
import random
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent / "public" / "assets"
ART = ROOT / "art"
SPR = ROOT / "sprites"


def h_noise(x: int, y: int, seed: int = 1) -> int:
    n = (x * 374761393 + y * 668265263 + seed * 2147483647) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return (n ^ (n >> 16)) & 0xFF


def make_road_berlin():
    w, h = 128, 96
    img = Image.new("RGB", (w, h), (34, 34, 46))
    d = ImageDraw.Draw(img)
    # Sidewalk curb (y=0..16)
    d.rectangle([0, 0, w, 12], fill=(92, 92, 108))
    for x in range(0, w, 32):
        d.line([(x, 0), (x, 12)], fill=(58, 58, 72))
    d.rectangle([0, 13, w, 16], fill=(56, 56, 70))
    d.line([(0, 13), (w, 13)], fill=(128, 128, 144))
    # Wet Kreuzberg asphalt + red bike-lane stripe!
    d.rectangle([0, 24, w, 34], fill=(108, 44, 52))
    d.line([(0, 24), (w, 24)], fill=(215, 215, 224))
    d.line([(0, 34), (w, 34)], fill=(215, 215, 224))
    # Dashed white center road line
    for x in range(8, w, 32):
        d.rectangle([x, 66, x + 16, 68], fill=(176, 178, 190))
    # Subtle rain grain + glowing cyan puddle reflections
    px = img.load()
    for y in range(17, h):
        for x in range(w):
            r, g, b = px[x, y]
            j = (h_noise(x, y, 7) % 9) - 4
            px[x, y] = (max(0, min(255, r + j)), max(0, min(255, g + j)), max(0, min(255, b + j)))
    # Puddle highlight
    d.ellipse([20, 48, 56, 56], fill=(42, 74, 96))
    d.ellipse([86, 74, 118, 82], fill=(64, 44, 72))
    img.save(ART / "road-berlin.png")


def make_road_ubahn():
    w, h = 128, 96
    img = Image.new("RGB", (w, h), (62, 66, 78))
    d = ImageDraw.Draw(img)
    # Yellow BVG platform strip
    d.rectangle([0, 0, w, 10], fill=(78, 84, 96))
    d.rectangle([0, 10, w, 18], fill=(238, 192, 42))
    for x in range(2, w, 6):
        d.rectangle([x, 12, x + 2, 16], fill=(198, 152, 22))
    # Scuffed tiled platform slabs
    for ry in range(19, h, 20):
        d.line([(0, ry), (w, ry)], fill=(42, 46, 58))
        off = 16 if ((ry // 20) % 2 == 1) else 0
        for x in range(off, w, 32):
            d.line([(x, ry), (x, min(h - 1, ry + 20))], fill=(42, 46, 58))
    px = img.load()
    for y in range(19, h):
        for x in range(w):
            r, g, b = px[x, y]
            j = (h_noise(x, y, 13) % 9) - 4
            px[x, y] = (max(0, min(255, r + j)), max(0, min(255, g + j)), max(0, min(255, b + j)))
    # Subtle fluorescent light strip reflections
    d.rectangle([16, 42, 52, 48], fill=(92, 118, 124))
    d.rectangle([80, 70, 116, 76], fill=(86, 112, 118))
    img.save(ART / "road-ubahn.png")


def make_road_zelda():
    w, h = 128, 96
    img = Image.new("RGB", (w, h), (96, 104, 96))
    d = ImageDraw.Draw(img)
    # Lush emerald grass border at curb (y=0..16)
    d.rectangle([0, 0, w, 15], fill=(48, 134, 64))
    for x in range(0, w, 8):
        hh = 11 + (h_noise(x, 3, 21) % 5)
        d.rectangle([x, hh, x + 5, 16], fill=(34, 102, 46))
        d.point((x + 2, 4 + (h_noise(x, 1, 22) % 6)), fill=(104, 206, 92))
    # Tiny wildflower pixels
    for fx in (14, 48, 76, 110):
        d.rectangle([fx, 5, fx + 1, 6], fill=(255, 228, 104))
    # Mossy ancient temple flagstones
    for row_idx, y0 in enumerate(range(17, h, 16)):
        off = 16 if row_idx % 2 == 1 else 0
        for x0 in range(-16, w + 16, 32):
            rx0 = max(0, x0 + off)
            rx1 = min(w - 1, x0 + off + 30)
            if rx1 <= rx0:
                continue
            tone = 112 + (h_noise(x0 + 32, y0, 31) % 20)
            d.rectangle([rx0, y0, rx1, min(h - 1, y0 + 14)], fill=(tone, tone + 4, tone - 8), outline=(58, 66, 56))
            d.line([(rx0 + 1, y0 + 1), (rx1 - 1, y0 + 1)], fill=(min(255, tone + 22), min(255, tone + 24), min(255, tone + 14)))
    # Subtle grass tuft along bottom edge
    for x in range(0, w, 16):
        d.rectangle([x + 2, 91, x + 7, 95], fill=(42, 118, 56))
    img.save(ART / "road-zelda.png")


def make_road_airship():
    w, h = 128, 96
    img = Image.new("RGB", (w, h), (118, 74, 40))
    d = ImageDraw.Draw(img)
    # Brass railing beam along top curb (y=0..14)
    d.rectangle([0, 0, w, 12], fill=(176, 134, 48))
    d.line([(0, 2), (w, 2)], fill=(238, 206, 104))
    d.line([(0, 10), (w, 10)], fill=(96, 66, 22))
    d.rectangle([0, 12, w, 15], fill=(64, 42, 22))
    for x in range(6, w, 16):
        d.rectangle([x, 5, x + 3, 8], fill=(242, 224, 132))
    # Ship deck timber planks with brass rivets
    for row_idx, y0 in enumerate(range(16, h, 10)):
        shade = (row_idx % 2) * 10
        d.rectangle([0, y0, w, y0 + 8], fill=(122 - shade, 76 - shade // 2, 42))
        d.line([(0, y0 + 1), (w, y0 + 1)], fill=(154 - shade, 98 - shade // 2, 54))
        d.line([(0, y0 + 9), (w, y0 + 9)], fill=(68, 40, 20))
        seam = (row_idx * 41) % w
        d.line([(seam, y0), (seam, y0 + 8)], fill=(68, 40, 20))
        d.point((max(0, seam - 2), y0 + 4), fill=(214, 178, 78))
        d.point((min(w - 1, seam + 2), y0 + 4), fill=(214, 178, 78))
    img.save(ART / "road-airship.png")


def make_road_throne():
    w, h = 128, 96
    img = Image.new("RGB", (w, h), (52, 46, 70))
    d = ImageDraw.Draw(img)
    # Marble checker tiles
    for ry in range(0, h, 16):
        for rx in range(0, w, 16):
            light = ((rx // 16) + (ry // 16)) % 2 == 0
            c = (72, 64, 96) if light else (44, 38, 62)
            d.rectangle([rx, ry, rx + 15, ry + 15], fill=c, outline=(28, 24, 42))
    # Royal crimson-purple carpet runner with gold trim along center lane
    d.rectangle([0, 32, w, 78], fill=(98, 24, 62))
    d.line([(0, 33), (w, 33)], fill=(238, 192, 68))
    d.line([(0, 35), (w, 35)], fill=(168, 52, 92))
    d.line([(0, 75), (w, 75)], fill=(168, 52, 92))
    d.line([(0, 77), (w, 77)], fill=(238, 192, 68))
    # Subtle woven diamond motif
    for x in range(16, w, 32):
        d.polygon([(x, 48), (x + 8, 55), (x, 62), (x - 8, 55)], fill=(122, 34, 78), outline=(218, 168, 58))
    img.save(ART / "road-throne.png")


def expand_props():
    old = Image.open(SPR / "props.png").convert("RGBA")
    # Original has 9 frames (432x64). Append 8 new frames -> 17 frames (816x64):
    # 9: sterni_crate intact, 10: broken
    # 11: hazard_drum intact, 12: exploded
    # 13: clay_pot intact, 14: broken
    # 15: crystal_pedestal intact, 16: shattered
    w, h = 48, 64
    out = Image.new("RGBA", (17 * w, h), (0, 0, 0, 0))
    out.paste(old.crop((0, 0, 9 * w, h)), (0, 0))

    def cell(idx: int):
        c = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        return c, ImageDraw.Draw(c), idx

    def put(c, idx):
        out.paste(c, (idx * w, 0))

    # 9: Sterni red beer crate
    c, d, i = cell(9)
    d.rectangle([10, 30, 38, 58], fill=(176, 36, 44), outline=(22, 14, 24))
    d.rectangle([13, 33, 35, 39], fill=(214, 58, 64))
    for bx in (15, 22, 29):
        d.rectangle([bx, 25, bx + 4, 32], fill=(64, 120, 56), outline=(18, 16, 22))
        d.point((bx + 2, 24), fill=(224, 198, 92))
    d.rectangle([14, 42, 34, 52], fill=(116, 22, 28), outline=(226, 212, 178))
    put(c, i)

    # 10: Broken crate
    c, d, i = cell(10)
    d.polygon([(8, 52), (24, 48), (40, 56), (20, 59)], fill=(142, 28, 36), outline=(22, 14, 24))
    d.rectangle([14, 50, 22, 54], fill=(64, 120, 56), outline=(18, 16, 22))
    d.rectangle([28, 49, 34, 53], fill=(218, 192, 92), outline=(18, 16, 22))
    put(c, i)

    # 11: Explosive red hazard drum
    c, d, i = cell(11)
    d.rectangle([11, 20, 37, 58], fill=(198, 38, 38), outline=(20, 12, 20))
    d.ellipse([11, 16, 37, 24], fill=(232, 72, 62), outline=(20, 12, 20))
    d.rectangle([11, 33, 37, 45], fill=(244, 196, 48), outline=(20, 12, 20))
    d.polygon([(24, 35), (29, 43), (19, 43)], fill=(20, 14, 22))
    d.line([(12, 26), (36, 26)], fill=(140, 20, 20))
    d.line([(12, 51), (36, 51)], fill=(140, 20, 20))
    put(c, i)

    # 12: Scorched exploded drum
    c, d, i = cell(12)
    d.ellipse([8, 48, 40, 60], fill=(38, 34, 44), outline=(16, 12, 20))
    d.polygon([(14, 54), (18, 44), (24, 50), (30, 42), (35, 55)], fill=(96, 36, 32), outline=(20, 12, 20))
    put(c, i)

    # 13: Zelda Clay Pot
    c, d, i = cell(13)
    d.ellipse([10, 30, 38, 59], fill=(168, 92, 54), outline=(28, 16, 16))
    d.ellipse([14, 24, 34, 32], fill=(192, 114, 68), outline=(28, 16, 16))
    d.ellipse([17, 25, 31, 29], fill=(74, 38, 22))
    d.rectangle([12, 41, 36, 45], fill=(224, 182, 74))
    put(c, i)

    # 14: Shattered pot shards
    c, d, i = cell(14)
    d.polygon([(10, 56), (18, 50), (22, 58)], fill=(168, 92, 54), outline=(28, 16, 16))
    d.polygon([(24, 58), (30, 48), (39, 55)], fill=(192, 114, 68), outline=(28, 16, 16))
    d.rectangle([20, 52, 25, 56], fill=(56, 232, 134))  # green rupee glint!
    put(c, i)

    # 15: Glowing Crystal Pedestal
    c, d, i = cell(15)
    d.rectangle([12, 42, 36, 59], fill=(82, 76, 108), outline=(20, 18, 34))
    d.polygon([(24, 16), (33, 30), (24, 44), (15, 30)], fill=(134, 224, 255), outline=(28, 42, 92))
    d.polygon([(24, 20), (29, 30), (24, 39)], fill=(214, 248, 255))
    put(c, i)

    # 16: Shattered pedestal
    c, d, i = cell(16)
    d.rectangle([12, 49, 36, 59], fill=(64, 58, 86), outline=(20, 18, 34))
    d.polygon([(16, 50), (22, 43), (26, 50)], fill=(116, 208, 248))
    d.polygon([(27, 51), (32, 45), (36, 51)], fill=(168, 232, 255))
    put(c, i)

    out.save(SPR / "props.png")
    print("Expanded props.png ->", out.size)


def expand_items_and_held_weapons():
    old = Image.open(SPR / "items.png").convert("RGBA")
    # 0..7 kept intact! Add 8: doner, 9: club_mate, 10: ubahn_baton, 11: hero_sword, 12: buster_blade
    out = Image.new("RGBA", (13 * 24, 24), (0, 0, 0, 0))
    out.paste(old.crop((0, 0, 8 * 24, 24)), (0, 0))

    # 8: Berlin Döner Kebab wrap
    c = Image.new("RGBA", (24, 24), (0, 0, 0, 0))
    d = ImageDraw.Draw(c)
    d.polygon([(4, 18), (12, 5), (20, 11), (13, 21)], fill=(238, 198, 134), outline=(36, 20, 14))
    d.polygon([(8, 10), (14, 6), (18, 10)], fill=(138, 76, 46))
    d.rectangle([10, 8, 14, 11], fill=(74, 204, 88))
    d.rectangle([14, 9, 16, 11], fill=(234, 66, 62))
    out.paste(c, (8 * 24, 0))

    # 9: Club-Mate amber glass bottle
    c = Image.new("RGBA", (24, 24), (0, 0, 0, 0))
    d = ImageDraw.Draw(c)
    d.rectangle([9, 3, 14, 8], fill=(224, 178, 56), outline=(22, 16, 20))
    d.rectangle([7, 8, 16, 21], fill=(198, 142, 42), outline=(22, 16, 20))
    d.rectangle([8, 12, 15, 17], fill=(244, 224, 64))
    d.line([(9, 9), (9, 19)], fill=(248, 226, 142))
    out.paste(c, (9 * 24, 0))

    # 10: Neon U-Bahn Strobe Baton
    c = Image.new("RGBA", (24, 24), (0, 0, 0, 0))
    d = ImageDraw.Draw(c)
    d.line([(4, 20), (19, 5)], fill=(22, 18, 34), width=5)
    d.line([(4, 20), (9, 15)], fill=(74, 78, 96), width=3)
    d.line([(10, 14), (19, 5)], fill=(72, 238, 255), width=3)
    out.paste(c, (10 * 24, 0))

    # 11: Emerald Hero's Sword (Zelda nod)
    c = Image.new("RGBA", (24, 24), (0, 0, 0, 0))
    d = ImageDraw.Draw(c)
    d.line([(10, 14), (20, 4)], fill=(214, 240, 255), width=3)
    d.line([(7, 11), (13, 17)], fill=(244, 198, 56), width=3)
    d.line([(5, 19), (9, 15)], fill=(48, 138, 216), width=3)
    out.paste(c, (11 * 24, 0))

    # 12: Buster Greatsword (FF nod)
    c = Image.new("RGBA", (24, 24), (0, 0, 0, 0))
    d = ImageDraw.Draw(c)
    d.polygon([(8, 14), (18, 2), (22, 6), (13, 17)], fill=(182, 194, 214), outline=(22, 20, 34))
    d.line([(9, 13), (18, 4)], fill=(238, 246, 255))
    d.rectangle([10, 12, 11, 13], fill=(56, 232, 196))  # materia glow
    d.line([(4, 20), (9, 15)], fill=(138, 42, 48), width=3)
    out.paste(c, (12 * 24, 0))

    out.save(SPR / "items.png")
    print("Expanded items.png ->", out.size)

    # ---- DEDICATED FIST-GRIP HELD WEAPONS (40x40 cells, handle grip strictly at (8, 32)!) ----
    # Order: 0: cone_bat, 1: lead_pipe, 2: kunai, 3: club_mate, 4: ubahn_baton, 5: hero_sword, 6: buster_blade
    hw = Image.new("RGBA", (7 * 40, 40), (0, 0, 0, 0))

    def grip_cell():
        img = Image.new("RGBA", (40, 40), (0, 0, 0, 0))
        return img, ImageDraw.Draw(img)

    # 0: Traffic Cone Bat (angled up-right from grip (8,32))
    img, d = grip_cell()
    d.polygon([(6, 30), (10, 34), (32, 12), (24, 4)], fill=(248, 122, 32), outline=(24, 14, 20))
    d.polygon([(14, 22), (18, 26), (25, 19), (21, 15)], fill=(246, 246, 250))
    d.line([(6, 30), (11, 35)], fill=(38, 32, 42), width=4)
    hw.paste(img, (0, 0))

    # 1: Clyde Steel Pipe
    img, d = grip_cell()
    d.line([(6, 34), (34, 6)], fill=(22, 18, 32), width=7)
    d.line([(6, 34), (34, 6)], fill=(144, 156, 178), width=4)
    d.line([(8, 31), (32, 7)], fill=(228, 236, 248), width=1)
    hw.paste(img, (40, 0))

    # 2: Silver Kunai
    img, d = grip_cell()
    d.ellipse([3, 31, 9, 37], outline=(24, 20, 34), width=2)
    d.line([(7, 32), (13, 27)], fill=(182, 42, 54), width=3)
    d.polygon([(12, 26), (27, 13), (17, 29)], fill=(224, 236, 250), outline=(20, 22, 36))
    hw.paste(img, (80, 0))

    # 3: Club-Mate Bottle
    img, d = grip_cell()
    d.polygon([(5, 31), (10, 36), (24, 22), (19, 17)], fill=(198, 142, 42), outline=(24, 14, 20))
    d.polygon([(15, 22), (19, 26), (21, 24), (17, 20)], fill=(246, 224, 58))
    d.line([(19, 18), (27, 10)], fill=(228, 178, 56), width=4)
    hw.paste(img, (120, 0))

    # 4: Neon U-Bahn Strobe Baton
    img, d = grip_cell()
    d.line([(6, 34), (14, 26)], fill=(48, 54, 72), width=5)
    d.line([(13, 27), (34, 6)], fill=(22, 68, 92), width=7)
    d.line([(13, 27), (34, 6)], fill=(72, 238, 255), width=4)
    d.line([(14, 25), (33, 6)], fill=(228, 255, 255), width=1)
    hw.paste(img, (160, 0))

    # 5: Emerald Hero's Sword
    img, d = grip_cell()
    d.line([(5, 35), (12, 28)], fill=(42, 118, 206), width=4)
    d.polygon([(11, 29), (36, 4), (38, 6), (14, 31)], fill=(214, 238, 255), outline=(24, 28, 52))
    d.line([(12, 28), (36, 4)], fill=(255, 255, 255))
    d.line([(8, 23), (18, 33)], fill=(244, 198, 56), width=4)
    hw.paste(img, (200, 0))

    # 6: Giant Buster Greatsword
    img, d = grip_cell()
    d.line([(5, 35), (12, 28)], fill=(142, 42, 48), width=4)
    d.polygon([(9, 25), (31, 3), (38, 10), (16, 32)], fill=(142, 152, 174), outline=(18, 16, 30))
    d.polygon([(12, 24), (32, 4), (34, 6), (14, 26)], fill=(228, 238, 252))
    d.rectangle([13, 25, 16, 28], fill=(64, 238, 192))
    d.line([(8, 22), (19, 33)], fill=(96, 82, 64), width=3)
    hw.paste(img, (240, 0))

    hw.save(SPR / "held-weapons.png")
    print("Wrote held-weapons.png ->", hw.size)


def make_seagull():
    sg = Image.new("RGBA", (96, 24), (0, 0, 0, 0))
    wing_ys = [4, 12, 20]
    for i, wy in enumerate(wing_ys):
        d = ImageDraw.Draw(sg)
        ox = i * 32
        # Body
        d.ellipse([ox + 8, 9, ox + 24, 16], fill=(244, 244, 248), outline=(22, 20, 34))
        # Beak (bright Glasgow seagull orange!)
        d.polygon([(ox + 23, 11), (ox + 30, 13), (ox + 23, 14)], fill=(244, 168, 36))
        d.point((ox + 21, 11), fill=(18, 18, 26))
        # Wing flap
        d.polygon([(ox + 12, 11), (ox + 18, 11), (ox + 9, wy), (ox + 2, wy + (2 if wy < 12 else -2))], fill=(182, 196, 214), outline=(22, 20, 34))
    sg.save(SPR / "seagull.png")
    print("Wrote seagull.png ->", sg.size)


def make_corvid():
    """128x24 (4 frames of 32x24): 0 perched idle, 1 perched caw/tilt, 2 wings-up swoop, 3 wings-down glide."""
    cv = Image.new("RGBA", (128, 24), (0, 0, 0, 0))
    d = ImageDraw.Draw(cv)
    outline = (10, 10, 20)
    body = (24, 24, 42)
    sheen = (68, 54, 134)
    violet_hi = (146, 98, 232)
    beak = (76, 82, 102)
    eye = (250, 204, 21)

    # Frame 0: Perched idle
    ox = 0
    d.polygon([(ox + 8, 17), (ox + 4, 21), (ox + 10, 21), (ox + 14, 18)], fill=body, outline=outline)  # tail
    d.ellipse([ox + 10, 10, ox + 22, 19], fill=body, outline=outline)
    d.ellipse([ox + 16, 4, ox + 24, 12], fill=body, outline=outline)
    d.polygon([(ox + 23, 6), (ox + 29, 8), (ox + 23, 10)], fill=beak, outline=outline)
    d.point((ox + 21, 7), fill=eye)
    d.polygon([(ox + 11, 12), (ox + 19, 12), (ox + 16, 17), (ox + 9, 17)], fill=sheen, outline=outline)
    d.line([(ox + 12, 13), (ox + 17, 13)], fill=violet_hi)
    d.line([(ox + 14, 19), (ox + 13, 22)], fill=(96, 102, 122))
    d.line([(ox + 18, 19), (ox + 19, 22)], fill=(96, 102, 122))

    # Frame 1: Perched head-tilt / caw
    ox = 32
    d.polygon([(ox + 7, 17), (ox + 3, 20), (ox + 10, 21), (ox + 14, 18)], fill=body, outline=outline)
    d.ellipse([ox + 10, 10, ox + 22, 19], fill=body, outline=outline)
    d.ellipse([ox + 17, 3, ox + 25, 11], fill=body, outline=outline)
    d.polygon([(ox + 24, 4), (ox + 30, 5), (ox + 24, 7)], fill=beak, outline=outline)
    d.polygon([(ox + 24, 7), (ox + 29, 10), (ox + 24, 9)], fill=beak, outline=outline)
    d.point((ox + 22, 6), fill=eye)
    d.polygon([(ox + 11, 12), (ox + 19, 11), (ox + 17, 17), (ox + 8, 16)], fill=sheen, outline=outline)
    d.line([(ox + 12, 13), (ox + 18, 12)], fill=violet_hi)
    d.line([(ox + 14, 19), (ox + 13, 22)], fill=(96, 102, 122))
    d.line([(ox + 18, 19), (ox + 19, 22)], fill=(96, 102, 122))

    # Frame 2: Wings-up swoop
    ox = 64
    d.polygon([(ox + 2, 12), (ox + 10, 11), (ox + 10, 15), (ox + 3, 16)], fill=body, outline=outline)
    d.ellipse([ox + 9, 10, ox + 24, 17], fill=body, outline=outline)
    d.polygon([(ox + 10, 11), (ox + 19, 10), (ox + 13, 2), (ox + 4, 4)], fill=sheen, outline=outline)
    d.line([(ox + 7, 5), (ox + 13, 3)], fill=violet_hi)
    d.polygon([(ox + 22, 11), (ox + 30, 13), (ox + 23, 15)], fill=beak, outline=outline)
    d.point((ox + 21, 12), fill=eye)

    # Frame 3: Wings-down glide
    ox = 96
    d.polygon([(ox + 2, 11), (ox + 10, 10), (ox + 10, 14), (ox + 3, 15)], fill=body, outline=outline)
    d.ellipse([ox + 9, 9, ox + 24, 16], fill=body, outline=outline)
    d.polygon([(ox + 10, 13), (ox + 20, 13), (ox + 14, 22), (ox + 4, 20)], fill=sheen, outline=outline)
    d.line([(ox + 6, 19), (ox + 14, 20)], fill=violet_hi)
    d.polygon([(ox + 22, 10), (ox + 30, 12), (ox + 23, 14)], fill=beak, outline=outline)
    d.point((ox + 21, 11), fill=eye)

    cv.save(SPR / "corvid.png")
    print("Wrote corvid.png ->", cv.size)


def make_corvid_fx():
    """96x24 (4 frames of 24x24): 0 violet-black feather, 1 gold-tipped feather, 2-3 wing burst."""
    fx = Image.new("RGBA", (96, 24), (0, 0, 0, 0))
    d = ImageDraw.Draw(fx)

    # Frame 0: Glowing violet-black feather
    d.polygon([(4, 19), (10, 12), (19, 4), (16, 14), (9, 19)], fill=(48, 32, 86), outline=(14, 10, 26))
    d.line([(4, 20), (18, 5)], fill=(192, 132, 252))
    d.point((15, 7), fill=(238, 210, 255))

    # Frame 1: Gold-tipped sacred feather
    ox = 24
    d.polygon([(ox + 4, 19), (ox + 10, 11), (ox + 20, 4), (ox + 16, 15), (ox + 9, 19)], fill=(76, 36, 124), outline=(22, 14, 34))
    d.polygon([(ox + 14, 7), (ox + 20, 4), (ox + 18, 10)], fill=(250, 204, 21))
    d.line([(ox + 4, 20), (ox + 18, 5)], fill=(254, 240, 138))

    # Frame 2: Spectral raven-wing burst 1
    ox = 48
    d.polygon([(ox + 2, 14), (ox + 9, 5), (ox + 12, 11), (ox + 16, 5), (ox + 22, 14), (ox + 16, 18), (ox + 12, 14), (ox + 8, 18)], fill=(138, 72, 248), outline=(36, 18, 72))
    d.line([(ox + 6, 11), (ox + 12, 14), (ox + 18, 11)], fill=(250, 204, 21))

    # Frame 3: Spectral raven-wing burst 2 (wider bloom)
    ox = 72
    d.polygon([(ox + 1, 12), (ox + 7, 2), (ox + 12, 9), (ox + 17, 2), (ox + 23, 12), (ox + 18, 20), (ox + 12, 14), (ox + 6, 20)], fill=(192, 132, 252), outline=(68, 28, 132))
    d.polygon([(ox + 8, 10), (ox + 12, 13), (ox + 16, 10), (ox + 12, 17)], fill=(254, 240, 138))

    fx.save(SPR / "corvid-fx.png")
    print("Wrote corvid-fx.png ->", fx.size)


def main():
    make_road_berlin()
    make_road_ubahn()
    make_road_zelda()
    make_road_airship()
    make_road_throne()
    expand_props()
    expand_items_and_held_weapons()
    make_seagull()
    make_corvid()
    make_corvid_fx()
    print("All v1.1 extra sprites, roads, held-weapons, seagull, and corvids ready!")


if __name__ == "__main__":
    main()
