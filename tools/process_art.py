#!/usr/bin/env python3
"""
Process ALL World 1 (Glasgow), World 2 (Berlin), World 3 (Fantasy Realm),
boss portraits, cutscenes, and the Birthday Victory Ending into crisp quantized
Sega Genesis 16-bit PNGs with subtle 4x4 ordered Bayer dithering.
"""

from pathlib import Path
import glob
from PIL import Image, ImageDraw, ImageEnhance

ARTIFACT_DIR = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/bee46164-f0a8-4040-8767-29adda54d6a0"
)
OUT_DIR = Path("/home/antigravity/streets-of-grump/public/assets/art")
OUT_DIR.mkdir(parents=True, exist_ok=True)

BAYER_4X4 = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
]


def find_source(prefix: str) -> Path:
    matches = sorted(glob.glob(str(ARTIFACT_DIR / f"{prefix}_*.*")))
    if not matches:
        raise FileNotFoundError(f"Missing generated image prefix '{prefix}' in {ARTIFACT_DIR}")
    return Path(matches[-1])


def apply_bayer_dither(img: Image.Image, strength: float = 9.0) -> Image.Image:
    rgb = img.convert("RGB")
    w, h = rgb.size
    px = rgb.load()
    for y in range(h):
        row = BAYER_4X4[y & 3]
        for x in range(w):
            r, g, b = px[x, y]
            offset = (row[x & 3] / 16.0 - 0.5) * strength
            px[x, y] = (
                max(0, min(255, int(r + offset))),
                max(0, min(255, int(g + offset))),
                max(0, min(255, int(b + offset))),
            )
    return rgb


def quantize_genesis(img: Image.Image, colors: int = 36, dither_strength: float = 8.5) -> Image.Image:
    dithered = apply_bayer_dither(img, strength=dither_strength)
    pal = dithered.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    return pal.convert("RGB")


def fit_cover(img: Image.Image, target_w: int, target_h: int, anchor_y: float = 0.5) -> Image.Image:
    sw, sh = img.size
    scale = max(target_w / sw, target_h / sh)
    nw = max(target_w, int(round(sw * scale)))
    nh = max(target_h, int(round(sh * scale)))
    resized = img.resize((nw, nh), Image.Resampling.LANCZOS)
    left = (nw - target_w) // 2
    top = int(round((nh - target_h) * anchor_y))
    top = max(0, min(nh - target_h, top))
    return resized.crop((left, top, left + target_w, top + target_h))


def make_seamless_horizontal(img: Image.Image, blend_px: int = 40) -> Image.Image:
    rgb = img.convert("RGB")
    w, h = rgb.size
    out = rgb.copy()
    opx = out.load()
    spx = rgb.load()
    for x in range(blend_px):
        t = x / float(blend_px)
        t = t * t * (3.0 - 2.0 * t)
        rx = w - blend_px + x
        for y in range(h):
            r1, g1, b1 = spx[x, y]
            r2, g2, b2 = spx[rx, y]
            opx[x, y] = (
                int(r2 * (1.0 - t) + r1 * t),
                int(g2 * (1.0 - t) + g1 * t),
                int(b2 * (1.0 - t) + b1 * t),
            )
    return out


def make_mirrored_seamless(img: Image.Image, out_w: int, out_h: int) -> Image.Image:
    half_w = out_w // 2
    half = fit_cover(img, half_w, out_h, anchor_y=0.42)
    flipped = half.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    canvas = Image.new("RGB", (out_w, out_h))
    canvas.paste(half, (0, 0))
    canvas.paste(flipped, (half_w, 0))
    return canvas


def add_bevel(img: Image.Image, outer=(12, 11, 22), inner_hi=(88, 96, 132), inner_lo=(26, 24, 46)) -> Image.Image:
    out = img.copy()
    w, h = out.size
    draw = ImageDraw.Draw(out)
    draw.line([(1, 1), (w - 2, 1)], fill=inner_hi)
    draw.line([(1, 1), (1, h - 2)], fill=inner_hi)
    draw.line([(1, h - 2), (w - 2, h - 2)], fill=inner_lo)
    draw.line([(w - 2, 1), (w - 2, h - 2)], fill=inner_lo)
    draw.rectangle([0, 0, w - 1, h - 1], outline=outer)
    return out


def darken_upper(img: Image.Image, cutoff_frac: float = 0.50, min_factor: float = 0.40) -> Image.Image:
    out = img.convert("RGB")
    w, h = out.size
    px = out.load()
    cutoff = int(h * cutoff_frac)
    for y in range(cutoff):
        t = y / float(max(1, cutoff))
        factor = min_factor + (1.0 - min_factor) * (t * t)
        for x in range(w):
            r, g, b = px[x, y]
            px[x, y] = (int(r * factor), int(g * factor), int(b * factor))
    return out


def process_portrait(prefix: str, out_name: str):
    src = Image.open(find_source(prefix))
    sw, sh = src.size
    cropped = src.crop((int(sw * 0.04), int(sh * 0.02), sw - int(sw * 0.04), sh - int(sh * 0.06)))
    cropped = ImageEnhance.Color(ImageEnhance.Contrast(cropped).enhance(1.1)).enhance(1.12)
    p48 = add_bevel(quantize_genesis(cropped.resize((48, 48), Image.Resampling.LANCZOS), 28, 5.5))
    p48.save(OUT_DIR / f"portrait-{out_name}.png")
    p24 = add_bevel(quantize_genesis(ImageEnhance.Sharpness(cropped.resize((24, 24), Image.Resampling.LANCZOS)).enhance(1.2), 22, 4.0))
    p24.save(OUT_DIR / f"hud-{out_name}.png")
    print(f"Wrote portrait-{out_name}.png & hud-{out_name}.png")


def process_bg(prefix: str, out_name: str, crop_top=0.0, crop_bot=0.80, anchor_y=0.5, blend_px=40, colors=44, enhance_color=1.12):
    src = Image.open(find_source(prefix))
    sw, sh = src.size
    cropped = src.crop((0, int(sh * crop_top), sw, int(sh * crop_bot)))
    img = fit_cover(cropped, 640, 148, anchor_y=anchor_y)
    img = make_seamless_horizontal(img, blend_px=blend_px)
    img = ImageEnhance.Color(ImageEnhance.Contrast(img).enhance(1.1)).enhance(enhance_color)
    out = quantize_genesis(img, colors=colors, dither_strength=8.0)
    out.save(OUT_DIR / f"{out_name}.png")
    print(f"Wrote {out_name}.png {out.size}")


def process_cutscene(prefix: str, out_name: str, border_rgb=(245, 185, 66), anchor_y=0.42):
    src = Image.open(find_source(prefix))
    panel = fit_cover(src, 320, 112, anchor_y=anchor_y)
    panel = ImageEnhance.Color(ImageEnhance.Contrast(panel).enhance(1.14)).enhance(1.18)
    panel = quantize_genesis(panel, colors=40, dither_strength=8.0)
    draw = ImageDraw.Draw(panel)
    draw.rectangle([0, 0, 319, 111], outline=border_rgb)
    draw.rectangle([1, 1, 318, 110], outline=(16, 14, 28))
    panel.save(OUT_DIR / f"{out_name}.png")
    print(f"Wrote {out_name}.png")


def main():
    # Title
    t_img = fit_cover(Image.open(find_source("title_glasgow")), 320, 240, 0.55)
    t_img = darken_upper(ImageEnhance.Color(ImageEnhance.Contrast(t_img).enhance(1.12)).enhance(1.18), 0.52, 0.38)
    quantize_genesis(t_img, 48, 9.0).save(OUT_DIR / "title-bg.png")

    # Ending Birthday Celebration (320x240)
    e_img = fit_cover(Image.open(find_source("ending_birthday")), 320, 240, 0.45)
    e_img = ImageEnhance.Color(ImageEnhance.Contrast(e_img).enhance(1.08)).enhance(1.15)
    quantize_genesis(e_img, 56, 7.5).save(OUT_DIR / "ending-birthday.png")
    print("Wrote ending-birthday.png (320x240)")

    # Portraits (all 9!)
    for name in ["danny", "brian", "arin", "jk", "boss_cone", "boss_sven", "boss_baki", "boss_yujiro", "corvid_elder"]:
        process_portrait(f"portrait_{name}", name)

    # Skylines (512x112 seamlessly mirrored)
    for prefix, out_name in [
        ("bg_glasgow_skyline", "bg-glasgow-skyline"),
        ("bg_berlin_skyline", "bg-berlin-skyline"),
    ]:
        sky = make_mirrored_seamless(Image.open(find_source(prefix)), 512, 112)
        quantize_genesis(ImageEnhance.Color(sky).enhance(1.1), 32, 8.5).save(OUT_DIR / f"{out_name}.png")
        print(f"Wrote {out_name}.png")

    # World 1: Glasgow
    process_bg("bg_glasgow_street", "bg-glasgow-street", 0.0, 0.80, 1.0, 44, 44)
    process_bg("bg_glasgow_subway", "bg-glasgow-subway", 0.08, 0.78, 0.32, 36, 44)
    process_bg("bg_glasgow_docks", "bg-glasgow-docks", 0.0, 0.72, 0.45, 36, 44)

    # World 2: Berlin & Baki Underground Fight Dome
    process_bg("bg_berlin_street", "bg-berlin-street", 0.0, 0.82, 0.9, 44, 46)
    process_bg("bg_berlin_ubahn", "bg-berlin-ubahn", 0.05, 0.78, 0.55, 36, 44)
    process_bg("bg_berlin_club", "bg-berlin-club", 0.0, 0.82, 0.78, 36, 46)
    process_bg("bg_baki_arena", "bg-baki-arena", 0.02, 0.88, 0.82, 40, 48, 1.15)

    # Berlin Corvid Sanctuary (320x240 full scene!)
    c_img = fit_cover(Image.open(find_source("bg_corvid_sanctuary")), 320, 240, 0.52)
    c_img = ImageEnhance.Color(ImageEnhance.Contrast(c_img).enhance(1.08)).enhance(1.14)
    quantize_genesis(c_img, 48, 7.5).save(OUT_DIR / "bg-corvid-sanctuary.png")
    print("Wrote bg-corvid-sanctuary.png (320x240)")

    # World 3: Fantasy Realm
    process_bg("bg_fantasy_zelda", "bg-fantasy-zelda", 0.0, 0.86, 0.45, 36, 48, 1.18)
    process_bg("bg_fantasy_airship", "bg-fantasy-airship", 0.0, 0.78, 0.36, 36, 48, 1.16)
    process_bg("bg_fantasy_throne", "bg-fantasy-throne", 0.0, 0.80, 0.48, 36, 48, 1.18)

    # Cutscenes
    process_cutscene("bg_glasgow_docks", "cutscene-intro", (245, 185, 66), 0.35)
    process_cutscene("bg_berlin_street", "cutscene-berlin", (72, 224, 240), 0.55)
    process_cutscene("bg_corvid_sanctuary", "cutscene-corvid", (168, 85, 247), 0.52)
    process_cutscene("bg_baki_arena", "cutscene-baki", (239, 68, 68), 0.52)
    process_cutscene("bg_fantasy_zelda", "cutscene-fantasy", (192, 132, 252), 0.40)

    # World Map (keep crisp tactical retro map!)
    w, h = 320, 240
    map_img = Image.new("RGB", (w, h), (16, 20, 42))
    draw = ImageDraw.Draw(map_img)
    for y in range(0, h, 4):
        shade = 22 if (y // 4) % 2 == 0 else 18
        draw.line([(0, y), (w, y)], fill=(14, shade, 46))
    for x in range(0, w, 32):
        draw.line([(x, 0), (x, h)], fill=(26, 36, 70))
    for y in range(0, h, 24):
        draw.line([(0, y), (w, y)], fill=(26, 36, 70))
    draw.polygon([(36, 132), (48, 92), (62, 68), (82, 74), (86, 102), (96, 126), (104, 158), (88, 174), (56, 170), (42, 150)], fill=(38, 92, 68), outline=(120, 210, 150))
    draw.polygon([(126, 172), (132, 118), (156, 86), (192, 78), (210, 114), (206, 154), (178, 178), (144, 180)], fill=(54, 78, 106), outline=(112, 218, 240))
    draw.polygon([(232, 134), (242, 90), (268, 72), (298, 86), (304, 126), (292, 158), (260, 166), (240, 150)], fill=(78, 36, 108), outline=(216, 118, 255))
    route = [(74, 118), (168, 122), (266, 118)]
    for i in range(len(route) - 1):
        x0, y0 = route[i]
        x1, y1 = route[i + 1]
        for s in range(0, 12, 2):
            t0, t1 = s / 12.0, (s + 1) / 12.0
            px0 = int(x0 + (x1 - x0) * t0)
            py0 = int(y0 + (y1 - y0) * t0) - int(10 * (1 - abs(t0 * 2 - 1)))
            px1 = int(x0 + (x1 - x0) * t1)
            py1 = int(y0 + (y1 - y0) * t1) - int(10 * (1 - abs(t1 * 2 - 1)))
            draw.line([(px0, py0), (px1, py1)], fill=(245, 198, 78), width=2)
    quantize_genesis(map_img, 24, 4.0).save(OUT_DIR / "world-map-bg.png")
    print("All v1.0 hybrid 16-bit art ready in", OUT_DIR)


if __name__ == "__main__":
    main()
