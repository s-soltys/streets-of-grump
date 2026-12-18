#!/usr/bin/env python3
"""
Process AI-generated 16-bit source art into crisp, quantized Sega Genesis PNGs
with subtle 4x4 ordered Bayer dithering and seamless horizontal parallax wrapping.
"""

from pathlib import Path
import glob
import os
import sys
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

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
        raise FileNotFoundError(f"Could not find generated image with prefix '{prefix}' in {ARTIFACT_DIR}")
    return Path(matches[-1])


def apply_bayer_dither(img: Image.Image, strength: float = 10.0) -> Image.Image:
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


def quantize_genesis(img: Image.Image, colors: int = 32, dither_strength: float = 9.0) -> Image.Image:
    dithered = apply_bayer_dither(img, strength=dither_strength)
    # Use MEDIANCUT without Floyd-Steinberg smear so ordered Bayer pattern stays crisp!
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


def make_seamless_horizontal(img: Image.Image, blend_px: int = 44) -> Image.Image:
    """Wrap-blend left/right edges so TileSprite scrolling has no harsh seam."""
    rgb = img.convert("RGB")
    w, h = rgb.size
    # Shift half width, then crossfade seam centered at w//2 with original wrap
    out = rgb.copy()
    opx = out.load()
    spx = rgb.load()
    for x in range(blend_px):
        t = x / float(blend_px)
        # Smoothstep for natural transition across brick/clouds/water
        t = t * t * (3.0 - 2.0 * t)
        rx = w - blend_px + x
        for y in range(h):
            r1, g1, b1 = spx[x, y]
            r2, g2, b2 = spx[rx, y]
            # Blend left edge toward right edge smoothly
            nr = int(r2 * (1.0 - t) + r1 * t)
            ng = int(g2 * (1.0 - t) + g1 * t)
            nb = int(b2 * (1.0 - t) + b1 * t)
            opx[x, y] = (nr, ng, nb)
    return out


def make_mirrored_seamless(img: Image.Image, out_w: int, out_h: int) -> Image.Image:
    half_w = out_w // 2
    half = fit_cover(img, half_w, out_h, anchor_y=0.45)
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


def darken_upper(img: Image.Image, cutoff_frac: float = 0.50, min_factor: float = 0.42) -> Image.Image:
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


def process_title():
    src = Image.open(find_source("title_glasgow"))
    img = fit_cover(src, 320, 240, anchor_y=0.55)
    img = ImageEnhance.Contrast(img).enhance(1.12)
    img = ImageEnhance.Color(img).enhance(1.18)
    img = darken_upper(img, cutoff_frac=0.52, min_factor=0.38)
    out = quantize_genesis(img, colors=48, dither_strength=10.0)
    out.save(OUT_DIR / "title-bg.png")
    print("Wrote title-bg.png", out.size)


def process_portraits():
    names = ["danny", "brian", "arin", "jk", "boss_cone"]
    for name in names:
        src = Image.open(find_source(f"portrait_{name}"))
        # Slightly zoom in on center-upper face for iconic SoR2 portrait crop
        sw, sh = src.size
        margin_x = int(sw * 0.04)
        margin_top = int(sh * 0.02)
        margin_bot = int(sh * 0.06)
        cropped = src.crop((margin_x, margin_top, sw - margin_x, sh - margin_bot))
        cropped = ImageEnhance.Contrast(cropped).enhance(1.1)
        cropped = ImageEnhance.Color(cropped).enhance(1.12)

        p48 = cropped.resize((48, 48), Image.Resampling.LANCZOS)
        p48 = quantize_genesis(p48, colors=24, dither_strength=6.0)
        p48 = add_bevel(p48)
        p48.save(OUT_DIR / f"portrait-{name}.png")

        p24 = cropped.resize((24, 24), Image.Resampling.LANCZOS)
        p24 = ImageEnhance.Sharpness(p24).enhance(1.25)
        p24 = quantize_genesis(p24, colors=20, dither_strength=4.0)
        p24 = add_bevel(p24)
        p24.save(OUT_DIR / f"hud-{name}.png")
        print(f"Wrote portrait-{name}.png (48x48) & hud-{name}.png (24x24)")


def process_backgrounds():
    # Skyline: 512x112 seamlessly mirrored
    sky_src = Image.open(find_source("bg_glasgow_skyline"))
    sky = make_mirrored_seamless(sky_src, 512, 112)
    sky = ImageEnhance.Color(sky).enhance(1.08)
    sky = quantize_genesis(sky, colors=28, dither_strength=9.0)
    sky.save(OUT_DIR / "bg-glasgow-skyline.png")
    print("Wrote bg-glasgow-skyline.png", sky.size)

    # Street: crop out bottom road portion so our walkable 2.5D road tile meets curb cleanly
    st_src = Image.open(find_source("bg_glasgow_street"))
    sw, sh = st_src.size
    st_crop = st_src.crop((0, 0, sw, int(sh * 0.80)))
    st = fit_cover(st_crop, 640, 148, anchor_y=1.0)
    st = make_seamless_horizontal(st, blend_px=48)
    st = ImageEnhance.Contrast(st).enhance(1.08)
    st = quantize_genesis(st, colors=40, dither_strength=8.5)
    st.save(OUT_DIR / "bg-glasgow-street.png")
    print("Wrote bg-glasgow-street.png", st.size)

    # Subway + Duke Cone Statue: keep iconic orange tiles + FULL statue with orange cone!
    sub_src = Image.open(find_source("bg_glasgow_subway"))
    sw, sh = sub_src.size
    sub_crop = sub_src.crop((0, int(sh * 0.08), sw, int(sh * 0.78)))
    sub = fit_cover(sub_crop, 640, 148, anchor_y=0.32)
    sub = make_seamless_horizontal(sub, blend_px=36)
    sub = ImageEnhance.Contrast(sub).enhance(1.08)
    sub = quantize_genesis(sub, colors=40, dither_strength=8.5)
    sub.save(OUT_DIR / "bg-glasgow-subway.png")
    print("Wrote bg-glasgow-subway.png", sub.size)

    # Docks + purple fantasy rift in upper sky
    dk_src = Image.open(find_source("bg_glasgow_docks"))
    sw, sh = dk_src.size
    dk_crop = dk_src.crop((0, 0, sw, int(sh * 0.72)))
    dk = fit_cover(dk_crop, 640, 148, anchor_y=0.45)
    dk = make_seamless_horizontal(dk, blend_px=36)
    dk = ImageEnhance.Contrast(dk).enhance(1.12)
    dk = ImageEnhance.Color(dk).enhance(1.15)
    dk = quantize_genesis(dk, colors=40, dither_strength=8.5)
    dk.save(OUT_DIR / "bg-glasgow-docks.png")
    print("Wrote bg-glasgow-docks.png", dk.size)


def process_cutscene_and_map():
    # Cutscene intro panel: 320x112 blend of Glasgow docks rift + alley mood
    dk_src = Image.open(find_source("bg_glasgow_docks"))
    panel = fit_cover(dk_src, 320, 112, anchor_y=0.35)
    panel = ImageEnhance.Contrast(panel).enhance(1.16)
    panel = ImageEnhance.Color(panel).enhance(1.22)
    panel = quantize_genesis(panel, colors=36, dither_strength=8.5)
    draw = ImageDraw.Draw(panel)
    draw.rectangle([0, 0, 319, 111], outline=(245, 185, 66))
    draw.rectangle([1, 1, 318, 110], outline=(18, 14, 30))
    panel.save(OUT_DIR / "cutscene-intro.png")
    print("Wrote cutscene-intro.png", panel.size)

    # Tactical retro 3-world campaign map backdrop (320x240)
    w, h = 320, 240
    map_img = Image.new("RGB", (w, h), (16, 20, 42))
    draw = ImageDraw.Draw(map_img)
    # Subtle horizontal ocean scan bands
    for y in range(0, h, 4):
        shade = 22 if (y // 4) % 2 == 0 else 18
        draw.line([(0, y), (w, y)], fill=(14, shade, 46))
    # Subtle latitude/longitude grid
    for x in range(0, w, 32):
        draw.line([(x, 0), (x, h)], fill=(26, 36, 70))
    for y in range(0, h, 24):
        draw.line([(0, y), (w, y)], fill=(26, 36, 70))
    # Stylized UK/Scotland landmass (left - World 1 Glasgow)
    scotland = [(36, 132), (48, 92), (62, 68), (82, 74), (86, 102), (96, 126), (104, 158), (88, 174), (56, 170), (42, 150)]
    draw.polygon(scotland, fill=(38, 92, 68), outline=(120, 210, 150))
    # Continental Europe / Germany landmass (center - World 2 Berlin)
    europe = [(126, 172), (132, 118), (156, 86), (192, 78), (210, 114), (206, 154), (178, 178), (144, 180)]
    draw.polygon(europe, fill=(68, 70, 96), outline=(146, 150, 188))
    # Floating Fantasy Rift island (right - World 3 Fantasy Realm)
    fantasy = [(232, 134), (242, 90), (268, 72), (298, 86), (304, 126), (292, 158), (260, 166), (240, 150)]
    draw.polygon(fantasy, fill=(78, 36, 108), outline=(216, 118, 255))
    # Dashed arcade travel route connecting W1 -> W2 -> W3
    route = [(74, 118), (168, 122), (266, 118)]
    for i in range(len(route) - 1):
        x0, y0 = route[i]
        x1, y1 = route[i + 1]
        steps = 12
        for s in range(0, steps, 2):
            t0 = s / steps
            t1 = (s + 1) / steps
            px0 = int(x0 + (x1 - x0) * t0)
            py0 = int(y0 + (y1 - y0) * t0) - int(10 * (1 - abs(t0 * 2 - 1)))
            px1 = int(x0 + (x1 - x0) * t1)
            py1 = int(y0 + (y1 - y0) * t1) - int(10 * (1 - abs(t1 * 2 - 1)))
            draw.line([(px0, py0), (px1, py1)], fill=(245, 198, 78), width=2)
    # Vignette corners
    map_img = quantize_genesis(map_img, colors=24, dither_strength=4.0)
    map_img.save(OUT_DIR / "world-map-bg.png")
    print("Wrote world-map-bg.png", map_img.size)


def main():
    process_title()
    process_portraits()
    process_backgrounds()
    process_cutscene_and_map()
    print("All hybrid 16-bit art processed into", OUT_DIR)


if __name__ == "__main__":
    main()
