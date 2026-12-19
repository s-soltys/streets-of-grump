#!/usr/bin/env python3
"""
Streets of Grump — Stage Parallax, Roads, Key Art & World Map Processor (v2.0)

Generates ALL 480x360-native modern-retro stage art assets (pure Python + Pillow,
zero numpy):
  - Full-screen key art (480x360 RGB): title-bg, ending-birthday,
    bg-corvid-sanctuary, world-map-bg
  - Cutscene panels (480x168 RGB): cutscene-{intro,berlin,corvid,baki,fantasy}
  - Layer 0 Far Skies (768x156 seamless RGB, 7 files): sky-*
  - Layer 1 Far Landmarks (768x164 seamless RGBA, 6 files + 768x120 train): far-*
  - Layer 2 Midground Architecture (960x166 seamless RGBA w/ 30-45% cutouts, 9 files): mid-*
  - Layer 3 Seamless AI-Rendered Roads (256x150 RGB, top 0..12px curb, 9 files): road-*
  - Layer 4 Sparse Foreground Parallax (960x360 seamless RGBA >=80% empty, 6 files): fg-*

NOTE:
  - Does NOT touch portrait-*.png or hud-*.png (owned by extract_ai_sprites.py).
  - Does NOT delete legacy bg-*.png files needed for backward compatibility.
  - Uses overlap-fold horizontal seamless wrapping (NEVER mirror-flipping!).
"""

from collections import deque
from pathlib import Path
import glob
import math
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

SOURCE_DIRS = [
    Path("/home/antigravity/.gemini/jetski/brain/03d0a765c5486937d2553afe65a4aedd"),
    Path(
        "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/bee46164-f0a8-4040-8767-29adda54d6a0"
    ),
]
OUT_DIR = Path("/home/antigravity/streets-of-grump/public/assets/art")
OUT_DIR.mkdir(parents=True, exist_ok=True)


def find_source(prefix: str) -> Path:
    for d in SOURCE_DIRS:
        matches = sorted(glob.glob(str(d / f"{prefix}_*.*")))
        if matches:
            return Path(matches[-1])
    raise FileNotFoundError(
        f"Missing generated source prefix '{prefix}' in {[str(d) for d in SOURCE_DIRS]}"
    )


def clamp(v: float, lo: int = 0, hi: int = 255) -> int:
    iv = int(round(v))
    if iv < lo:
        return lo
    if iv > hi:
        return hi
    return iv


def smoothstep(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return t * t * (3.0 - 2.0 * t)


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


def quantize_modern_rgb(img: Image.Image, colors: int = 192) -> Image.Image:
    """Gentle modern-retro 192-color adaptive palette (zero heavy Bayer sludge)."""
    rgb = img.convert("RGB")
    pal = rgb.quantize(colors=colors, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    return pal.convert("RGB")


def darken_upper(img: Image.Image, cutoff_frac: float = 0.46, min_factor: float = 0.50) -> Image.Image:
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


# ---------------------------------------------------------------------------
# True Seamless Horizontal Tiling (Overlap-Fold — NEVER Mirror-Flip!)
# ---------------------------------------------------------------------------

def overlap_fold_rgb(img: Image.Image, target_w: int, blend_px: int = 48) -> Image.Image:
    """
    Given img of size (target_w + blend_px, H), fold the rightmost blend_px strip
    smoothly over the leftmost blend_px strip so out[W-1] -> out[0] is mathematically
    continuous (adjacent original pixels!) with zero mirroring.
    """
    rgb = img.convert("RGB")
    sw, h = rgb.size
    if sw != target_w + blend_px:
        rgb = rgb.resize((target_w + blend_px, h), Image.Resampling.LANCZOS)
    spx = rgb.load()
    out = Image.new("RGB", (target_w, h))
    opx = out.load()
    for y in range(h):
        for x in range(blend_px, target_w):
            opx[x, y] = spx[x, y]
        for x in range(blend_px):
            t = smoothstep(x / float(blend_px))
            r1, g1, b1 = spx[x, y]
            r2, g2, b2 = spx[target_w + x, y]
            opx[x, y] = (
                int(r2 * (1.0 - t) + r1 * t),
                int(g2 * (1.0 - t) + g1 * t),
                int(b2 * (1.0 - t) + b1 * t),
            )
    return out


def overlap_fold_rgba(img: Image.Image, target_w: int, blend_px: int = 48) -> Image.Image:
    """Premultiplied-alpha overlap-fold seamless horizontal wrap for RGBA layers."""
    rgba = img.convert("RGBA")
    sw, h = rgba.size
    if sw != target_w + blend_px:
        rgba = resize_rgba_clean(rgba, target_w + blend_px, h, threshold=False)
    spx = rgba.load()
    out = Image.new("RGBA", (target_w, h), (0, 0, 0, 0))
    opx = out.load()
    for y in range(h):
        for x in range(blend_px, target_w):
            opx[x, y] = spx[x, y]
        for x in range(blend_px):
            t = smoothstep(x / float(blend_px))
            r1, g1, b1, a1 = spx[x, y]
            r2, g2, b2, a2 = spx[target_w + x, y]
            w1 = t * (a1 / 255.0)
            w2 = (1.0 - t) * (a2 / 255.0)
            wa = w1 + w2
            if wa <= 1e-4:
                opx[x, y] = (0, 0, 0, 0)
            else:
                opx[x, y] = (
                    clamp((r1 * w1 + r2 * w2) / wa),
                    clamp((g1 * w1 + g2 * w2) / wa),
                    clamp((b1 * w1 + b2 * w2) / wa),
                    clamp(wa * 255.0),
                )
    return out


# ---------------------------------------------------------------------------
# Chroma Keying, 3-Ring Despill & Fringe-Free Alpha Downscaling
# ---------------------------------------------------------------------------

def edge_pad_rgba(img: Image.Image, passes: int = 3) -> Image.Image:
    """
    Bleed opaque pixel RGB outward into adjacent transparent pixels so LANCZOS
    downsampling never blends black/magenta/green into crisp silhouette borders.
    """
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    for _ in range(passes):
        updates = []
        for y in range(h):
            for x in range(w):
                if px[x, y][3] == 0:
                    rs = gs = bs = cnt = 0
                    for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                        nx, ny = x + dx, y + dy
                        if 0 <= nx < w and 0 <= ny < h:
                            nr, ng, nb, na = px[nx, ny]
                            if na > 128:
                                rs += nr
                                gs += ng
                                bs += nb
                                cnt += 1
                    if cnt:
                        updates.append((x, y, (rs // cnt, gs // cnt, bs // cnt, 0)))
        if not updates:
            break
        # Temporarily mark padded pixels with alpha=1 during multi-pass bleed, restore at end
        for x, y, col in updates:
            px[x, y] = (col[0], col[1], col[2], 1)
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 1:
                px[x, y] = (r, g, b, 0)
    return rgba


def resize_rgba_clean(
    img: Image.Image,
    target_w: int,
    target_h: int,
    threshold: bool = True,
    alpha_cutoff: int = 135,
) -> Image.Image:
    """Fringe-free RGBA LANCZOS resize using RGB edge-padding + separate alpha channel."""
    padded = edge_pad_rgba(img, passes=3)
    rgb = padded.convert("RGB").resize((target_w, target_h), Image.Resampling.LANCZOS)
    alpha = img.convert("RGBA").getchannel("A").resize((target_w, target_h), Image.Resampling.LANCZOS)
    out = rgb.convert("RGBA")
    out.putalpha(alpha)
    if threshold:
        px = out.load()
        for y in range(target_h):
            for x in range(target_w):
                r, g, b, a = px[x, y]
                if a < alpha_cutoff:
                    px[x, y] = (0, 0, 0, 0)
                else:
                    px[x, y] = (r, g, b, 255)
    return out


def key_chroma(
    img: Image.Image,
    mode: str = "magenta",
    global_pass: bool = True,
    despill_rings: int = 3,
) -> Image.Image:
    """
    Pure-Python HSV/distance chroma-keying + 3-ring despill.
    mode='magenta' keys #FF00FF; mode='green' keys #00FF00 (protects violet crystals!).
    """
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    def is_key(r: int, g: int, b: int) -> bool:
        if mode == "magenta":
            dr, dg, db = 255 - r, g, 255 - b
            if dr * dr + dg * dg + db * db < 110 * 110:
                return True
            if r > 155 and b > 155 and g < 115 and (r - g) > 65 and (b - g) > 65:
                return True
            return False
        else:  # green (#00FF00)
            dr, dg, db = r, 255 - g, b
            if dr * dr + dg * dg + db * db < 112 * 112:
                return True
            if g > 145 and r < 120 and b < 120 and (g - r) > 58 and (g - b) > 58:
                return True
            return False

    if global_pass:
        for y in range(h):
            for x in range(w):
                r, g, b, _ = px[x, y]
                if is_key(r, g, b):
                    px[x, y] = (0, 0, 0, 0)
    else:
        # Border BFS only
        q = deque()
        visited = bytearray(w * h)
        for x in range(w):
            for y in (0, h - 1):
                r, g, b, _ = px[x, y]
                if is_key(r, g, b):
                    visited[y * w + x] = 1
                    q.append((x, y))
        for y in range(h):
            for x in (0, w - 1):
                idx = y * w + x
                if not visited[idx]:
                    r, g, b, _ = px[x, y]
                    if is_key(r, g, b):
                        visited[idx] = 1
                        q.append((x, y))
        while q:
            cx, cy = q.popleft()
            px[cx, cy] = (0, 0, 0, 0)
            for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                nx, ny = cx + dx, cy + dy
                if 0 <= nx < w and 0 <= ny < h:
                    idx = ny * w + nx
                    if not visited[idx]:
                        r, g, b, _ = px[nx, ny]
                        if is_key(r, g, b):
                            visited[idx] = 1
                            q.append((nx, ny))

    # Build distance rings (1..despill_rings) from transparent pixels
    dist = bytearray(w * h)
    q = deque()
    for y in range(h):
        for x in range(w):
            if px[x, y][3] > 0:
                for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 0:
                        dist[y * w + x] = 1
                        q.append((x, y))
                        break
    while q:
        cx, cy = q.popleft()
        d = dist[cy * w + cx]
        if d >= despill_rings:
            continue
        for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            nx, ny = cx + dx, cy + dy
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if dist[idx] == 0 and px[nx, ny][3] > 0:
                    dist[idx] = d + 1
                    q.append((nx, ny))

    # 3-ring chroma despill & outer halo cleanup
    for y in range(h):
        for x in range(w):
            d = dist[y * w + x]
            if d == 0:
                continue
            r, g, b, a = px[x, y]
            if mode == "magenta":
                spill = max(0, min(r, b) - g)
                if d == 1 and spill > 55 and g < 110:
                    # Heavy JPEG magenta crust on 1px outer border -> erode away
                    px[x, y] = (0, 0, 0, 0)
                    continue
                if spill > 14:
                    weight = 0.92 if d == 1 else (0.72 if d == 2 else 0.45)
                    r = max(g, int(r - spill * weight))
                    b = max(g, int(b - spill * weight))
                    px[x, y] = (r, g, b, a)
            else:  # green
                spill = max(0, g - max(r, b))
                if d == 1 and spill > 50 and max(r, b) < 115:
                    px[x, y] = (0, 0, 0, 0)
                    continue
                if spill > 12:
                    weight = 0.95 if d == 1 else (0.75 if d == 2 else 0.45)
                    g = max(max(r, b), int(g - spill * weight))
                    px[x, y] = (r, g, b, a)

    return rgba


def transparent_pct(img: Image.Image) -> float:
    rgba = img.convert("RGBA")
    a = rgba.getchannel("A")
    hist = a.histogram()
    total = rgba.width * rgba.height
    transparent = sum(hist[:128])
    return 100.0 * transparent / float(total)


def save_rgb(img: Image.Image, filename: str, colors: int = 192) -> tuple[tuple[int, int], float]:
    out = quantize_modern_rgb(img, colors=colors)
    out.save(OUT_DIR / filename, optimize=True)
    return out.size, 0.0


def save_rgba(img: Image.Image, filename: str) -> tuple[tuple[int, int], float]:
    out = img.convert("RGBA")
    # Clean zero RGB on transparent pixels for crisp compression
    px = out.load()
    w, h = out.size
    for y in range(h):
        for x in range(w):
            if px[x, y][3] == 0:
                px[x, y] = (0, 0, 0, 0)
    out.save(OUT_DIR / filename, optimize=True)
    return out.size, transparent_pct(out)


def enhance_stage(img: Image.Image, contrast: float = 1.06, color: float = 1.10) -> Image.Image:
    if img.mode == "RGBA":
        a = img.getchannel("A")
        rgb = ImageEnhance.Color(ImageEnhance.Contrast(img.convert("RGB")).enhance(contrast)).enhance(color)
        out = rgb.convert("RGBA")
        out.putalpha(a)
        return out
    return ImageEnhance.Color(ImageEnhance.Contrast(img.convert("RGB")).enhance(contrast)).enhance(color)


# ---------------------------------------------------------------------------
# Section 1: Key Art, World Map & Cutscenes
# ---------------------------------------------------------------------------

def build_key_art_and_cutscenes(report: list):
    # Title (480x360)
    t = fit_cover(Image.open(find_source("title_glasgow")), 480, 360, 0.52)
    t = darken_upper(enhance_stage(t, 1.07, 1.12), 0.45, 0.50)
    sz, tp = save_rgb(t, "title-bg.png", 224)
    report.append(("title-bg.png", "RGB", sz, tp))

    # Ending Birthday (480x360)
    e = fit_cover(Image.open(find_source("ending_birthday")), 480, 360, 0.46)
    e = enhance_stage(e, 1.06, 1.12)
    sz, tp = save_rgb(e, "ending-birthday.png", 224)
    report.append(("ending-birthday.png", "RGB", sz, tp))

    # Corvid Sanctuary (480x360)
    c = fit_cover(Image.open(find_source("bg_corvid_sanctuary")), 480, 360, 0.50)
    c = enhance_stage(c, 1.06, 1.12)
    sz, tp = save_rgb(c, "bg-corvid-sanctuary.png", 224)
    report.append(("bg-corvid-sanctuary.png", "RGB", sz, tp))

    # World Map (480x360) — Brand-new AI tactical map aligned to (110,176), (252,182), (398,176)
    wm = fit_cover(Image.open(find_source("world_map_bg_src")), 480, 360, 0.50)
    wm = enhance_stage(wm, 1.08, 1.12)
    sz, tp = save_rgb(wm, "world-map-bg.png", 224)
    report.append(("world-map-bg.png", "RGB", sz, tp))

    # Cutscenes (480x168 RGB with 2px crisp arcade frame)
    cutscenes = [
        ("bg_glasgow_docks", "cutscene-intro.png", (245, 185, 66), 0.36),
        ("bg_berlin_street", "cutscene-berlin.png", (72, 224, 240), 0.54),
        ("bg_corvid_sanctuary", "cutscene-corvid.png", (168, 85, 247), 0.50),
        ("bg_baki_arena", "cutscene-baki.png", (239, 68, 68), 0.50),
        ("bg_fantasy_zelda", "cutscene-fantasy.png", (192, 132, 252), 0.40),
    ]
    for prefix, fname, border_rgb, anchor_y in cutscenes:
        panel = fit_cover(Image.open(find_source(prefix)), 480, 168, anchor_y)
        panel = enhance_stage(panel, 1.08, 1.14)
        panel = quantize_modern_rgb(panel, 192)
        draw = ImageDraw.Draw(panel)
        draw.rectangle([0, 0, 479, 167], outline=border_rgb)
        draw.rectangle([1, 1, 478, 166], outline=(16, 14, 28))
        panel.save(OUT_DIR / fname, optimize=True)
        report.append((fname, "RGB", panel.size, 0.0))


# ---------------------------------------------------------------------------
# Section 2: Layer 0 — Far Skies (768x156 seamless RGB, 7 files)
# ---------------------------------------------------------------------------

def build_panoramic_sky_with_wings(
    src: Image.Image,
    crop_box: tuple[float, float, float, float],
    target_w: int = 768,
    target_h: int = 156,
    center_w: int = 490,
    blend_px: int = 56,
) -> Image.Image:
    """
    Preserves crisp focal features (e.g. rift/vortex) at natural proportions in the center,
    extending the left & right storm-cloud wings smoothly to target_w + blend_px and
    overlap-folding to target_w for zero horizontal stretch AND zero mirror seam.
    """
    sw, sh = src.size
    cropped = src.crop((
        int(sw * crop_box[0]),
        int(sh * crop_box[1]),
        int(sw * crop_box[2]),
        int(sh * crop_box[3]),
    )).convert("RGB")
    core = cropped.resize((center_w, target_h), Image.Resampling.LANCZOS)
    total_w = target_w + blend_px
    wing_w = total_w - center_w
    left_wing = cropped.crop((0, 0, int(cropped.width * 0.28), cropped.height)).resize(
        (wing_w // 2 + 48, target_h), Image.Resampling.LANCZOS
    )
    right_wing = cropped.crop((int(cropped.width * 0.72), 0, cropped.width, cropped.height)).resize(
        (wing_w - wing_w // 2 + 48, target_h), Image.Resampling.LANCZOS
    )
    canvas = Image.new("RGB", (total_w, target_h))
    # Composite: left_wing -> core (feathered 48px) -> right_wing (feathered 48px)
    lw_len = wing_w // 2
    canvas.paste(left_wing.crop((0, 0, lw_len + 48, target_h)), (0, 0))
    cpx = canvas.load()
    core_px = core.load()
    rw_px = right_wing.load()
    for y in range(target_h):
        for x in range(center_w):
            dx = lw_len + x
            if x < 48:
                t = smoothstep(x / 48.0)
                r0, g0, b0 = cpx[dx, y]
                r1, g1, b1 = core_px[x, y]
                cpx[dx, y] = (
                    int(r0 * (1.0 - t) + r1 * t),
                    int(g0 * (1.0 - t) + g1 * t),
                    int(b0 * (1.0 - t) + b1 * t),
                )
            else:
                cpx[dx, y] = core_px[x, y]
    rx_start = lw_len + center_w - 48
    rw_w = right_wing.width
    for y in range(target_h):
        for x in range(rw_w):
            dx = rx_start + x
            if dx >= total_w:
                break
            if x < 48:
                t = smoothstep(x / 48.0)
                r0, g0, b0 = cpx[dx, y]
                r1, g1, b1 = rw_px[x, y]
                cpx[dx, y] = (
                    int(r0 * (1.0 - t) + r1 * t),
                    int(g0 * (1.0 - t) + g1 * t),
                    int(b0 * (1.0 - t) + b1 * t),
                )
            else:
                cpx[dx, y] = rw_px[x, y]
    return overlap_fold_rgb(canvas, target_w, blend_px=blend_px)


def build_layer0_skies(report: list):
    # 1. sky-glasgow-night.png (pure upper clouds from bg_glasgow_skyline)
    gsky_src = Image.open(find_source("bg_glasgow_skyline")).convert("RGB")
    sw, sh = gsky_src.size
    gsky = gsky_src.crop((0, 0, sw, int(sh * 0.34)))  # pure indigo-purple rainclouds & stars
    gsky = overlap_fold_rgb(gsky.resize((768 + 64, 156), Image.Resampling.LANCZOS), 768, 64)
    sz, tp = save_rgb(enhance_stage(gsky, 1.05, 1.08), "sky-glasgow-night.png", 160)
    report.append(("sky-glasgow-night.png", "RGB", sz, tp))

    # 2. sky-glasgow-rift.png (brand-new glowing Clyde violet rift)
    grift_src = Image.open(find_source("sky_glasgow_rift_src")).convert("RGB")
    grift = build_panoramic_sky_with_wings(grift_src, (0.0, 0.04, 1.0, 0.72), 768, 156, center_w=510, blend_px=56)
    sz, tp = save_rgb(enhance_stage(grift, 1.06, 1.12), "sky-glasgow-rift.png", 192)
    report.append(("sky-glasgow-rift.png", "RGB", sz, tp))

    # 3. sky-berlin-night.png (pure upper midnight cyan/indigo sky from bg_berlin_skyline, antenna healed!)
    bsky_src = Image.open(find_source("bg_berlin_skyline")).convert("RGB")
    sw, sh = bsky_src.size
    bsky = bsky_src.crop((0, 0, sw, int(sh * 0.34)))
    # Heal narrow Fernsehturm spire tip at x ~ 0.625..0.672 cleanly from adjacent clean sky
    bpx = bsky.load()
    ax0, ax1 = int(sw * 0.622), int(sw * 0.672)
    aw = ax1 - ax0
    for y in range(bsky.height):
        for i in range(aw):
            t = smoothstep(i / float(max(1, aw - 1)))
            rL, gL, bL = bpx[ax0 - aw + i, y]
            rR, gR, bR = bpx[ax1 + i, y]
            bpx[ax0 + i, y] = (
                int(rL * (1.0 - t) + rR * t),
                int(gL * (1.0 - t) + gR * t),
                int(bL * (1.0 - t) + bR * t),
            )
    bsky = overlap_fold_rgb(bsky.resize((768 + 64, 156), Image.Resampling.LANCZOS), 768, 64)
    sz, tp = save_rgb(enhance_stage(bsky, 1.06, 1.10), "sky-berlin-night.png", 160)
    report.append(("sky-berlin-night.png", "RGB", sz, tp))

    # 4. sky-berlin-underground.png (vaulted concrete depths & dim cyan/crimson conduit haze)
    bug_src = Image.open(find_source("sky_berlin_underground_src")).convert("RGB")
    sw, sh = bug_src.size
    bug_crop = bug_src.crop((0, int(sh * 0.08), sw, int(sh * 0.78)))
    # Tile 2 non-mirrored seamless vaults across 768x156, dimmed slightly for deep Layer 0 feel
    tile_w = 416  # 416 * 2 - 64 = 768
    t1 = bug_crop.resize((tile_w, 156), Image.Resampling.LANCZOS)
    # Shift second half horizontally by 40% so vault details don't repeat identically
    t2 = Image.new("RGB", (tile_w, 156))
    shift = int(tile_w * 0.42)
    t2.paste(t1.crop((shift, 0, tile_w, 156)), (0, 0))
    t2.paste(t1.crop((0, 0, shift, 156)), (tile_w - shift, 0))
    strip = Image.new("RGB", (768 + 64, 156))
    strip.paste(t1, (0, 0))
    spx = strip.load()
    t2px = t2.load()
    join_x = tile_w - 32
    for y in range(156):
        for x in range(tile_w):
            dx = join_x + x
            if dx >= 768 + 64:
                break
            if x < 32:
                t = smoothstep(x / 32.0)
                r0, g0, b0 = spx[dx, y]
                r1, g1, b1 = t2px[x, y]
                spx[dx, y] = (
                    int(r0 * (1.0 - t) + r1 * t),
                    int(g0 * (1.0 - t) + g1 * t),
                    int(b0 * (1.0 - t) + b1 * t),
                )
            else:
                spx[dx, y] = t2px[x, y]
    bug = overlap_fold_rgb(strip, 768, 64)
    bug = ImageEnhance.Brightness(bug).enhance(0.80)
    sz, tp = save_rgb(bug, "sky-berlin-underground.png", 160)
    report.append(("sky-berlin-underground.png", "RGB", sz, tp))

    # 5. sky-fantasy-meadow.png (golden-violet sunset clouds)
    fmead_src = Image.open(find_source("sky_fantasy_meadow_src")).convert("RGB")
    sw, sh = fmead_src.size
    fmead = fmead_src.crop((0, int(sh * 0.04), sw, int(sh * 0.80)))
    fmead = overlap_fold_rgb(fmead.resize((768 + 64, 156), Image.Resampling.LANCZOS), 768, 64)
    sz, tp = save_rgb(enhance_stage(fmead, 1.05, 1.10), "sky-fantasy-meadow.png", 192)
    report.append(("sky-fantasy-meadow.png", "RGB", sz, tp))

    # 6. sky-fantasy-clouds.png (azure sky + sunlit golden cloud sea)
    fcld_src = Image.open(find_source("sky_fantasy_clouds_src")).convert("RGB")
    sw, sh = fcld_src.size
    fcld = fcld_src.crop((0, int(sh * 0.02), sw, int(sh * 0.72)))
    fcld = overlap_fold_rgb(fcld.resize((768 + 64, 156), Image.Resampling.LANCZOS), 768, 64)
    sz, tp = save_rgb(enhance_stage(fcld, 1.05, 1.08), "sky-fantasy-clouds.png", 192)
    report.append(("sky-fantasy-clouds.png", "RGB", sz, tp))

    # 7. sky-fantasy-storm.png (swirling arcane violet lightning storm)
    fstm_src = Image.open(find_source("sky_fantasy_storm_src")).convert("RGB")
    fstm = build_panoramic_sky_with_wings(fstm_src, (0.0, 0.06, 1.0, 0.78), 768, 156, center_w=510, blend_px=56)
    sz, tp = save_rgb(enhance_stage(fstm, 1.07, 1.12), "sky-fantasy-storm.png", 192)
    report.append(("sky-fantasy-storm.png", "RGB", sz, tp))


# ---------------------------------------------------------------------------
# Section 3: Layer 1 — Far Landmarks (768x164 RGBA + 768x120 train)
# ---------------------------------------------------------------------------

def extract_berlin_skyline_rgba() -> Image.Image:
    """
    Extract crisp non-mirrored Berlin skyline silhouette (SINGLE Fernsehturm,
    Brandenburg Gate, Kreuzberg roofs) from bg_berlin_skyline master with true
    transparent upper sky.
    """
    src = Image.open(find_source("bg_berlin_skyline")).convert("RGB")
    sw, sh = src.size
    # Crop y = 0.05..0.82 (full Fernsehturm tip down to rooftops)
    cy0, cy1 = int(sh * 0.05), int(sh * 0.82)
    crop = src.crop((0, cy0, sw, cy1))
    cw, ch = crop.size
    px = crop.load()

    # Top-down BFS through dark indigo/purple night sky & bright cyan horizon glow
    # while carefully protecting the Fernsehturm spire/sphere column!
    mask_sky = bytearray(cw * ch)
    q = deque()

    # Estimate Fernsehturm center X around 0.646*cw
    tx_c = int(cw * 0.646)

    def is_berlin_sky(x: int, y: int) -> bool:
        r, g, b = px[x, y]
        fy = y / float(ch)
        if fy > 0.60:
            return False
        # Protect Fernsehturm spire & observation ball (distinct neutral/warm metallic or bright red beacon)
        dx = abs(x - tx_c)
        if dx < 28 and fy > 0.02:
            # Antenna needle: very narrow (dx <= 4) with brighter/neutral shaft
            if dx <= 4 and (r > 55 or g > 75 or (r > 35 and r > b - 25)):
                return False
            # Observation sphere (fy in 0.28..0.38, dx <= 24)
            if 0.27 <= fy <= 0.39 and dx <= 24:
                # Sphere has dark metallic outline or grey/cyan/warm lit windows
                if r + g + b < 95 or (r > 45 and abs(r - g) < 55):
                    return False
                # Check distance from sphere center (tx_c, 0.335*ch)
                sdx = x - tx_c
                sdy = y - int(ch * 0.334)
                if sdx * sdx + sdy * sdy <= 21 * 21:
                    return False
            # Concrete shaft below sphere (fy >= 0.38, dx <= 10)
            if fy >= 0.37 and dx <= 10:
                if abs(r - g) < 42 and (r + g + b) > 120:
                    return False
                if r + g + b < 110:
                    return False
        # Upper purple/indigo cloud sky (fy < 0.54): sky is dark blue/purple/indigo or bright cyan
        if fy < 0.54:
            # Radio tower on right (x ~ 0.80) is dark thin lattice, keep dark pixels below fy=0.38
            if 0.785 * cw <= x <= 0.815 * cw and fy > 0.36 and (r + g + b) < 115:
                return False
            # Pure night sky & purple clouds above skyline
            if fy < 0.45:
                if b >= r and b >= g - 15:
                    return True
                if b > 55 and r < 110:
                    return True
            # Lower purple cloud bands hanging around fy=0.44..0.54 (purple has b > g + 14 and b > r + 8 and g < 92)
            if b > g + 14 and b > r + 6 and g < 95 and b > 65:
                return True
        # Bright cyan horizon band (fy 0.36..0.58): bright cyan-teal sky behind dark slate skyline!
        if g > 88 and b > 120 and (g + b) > 225 and r < 105:
            return True
        # Mid-blue horizon haze just above distant skyline
        if fy < 0.54 and b > 90 and g > 60 and r < 76 and (b - r) > 26:
            return True
        return False

    for x in range(cw):
        if is_berlin_sky(x, 0):
            mask_sky[x] = 1
            q.append((x, 0))
    while q:
        cx, cy = q.popleft()
        for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            nx, ny = cx + dx, cy + dy
            if 0 <= nx < cw and 0 <= ny < ch:
                idx = ny * cw + nx
                if not mask_sky[idx] and is_berlin_sky(nx, ny):
                    mask_sky[idx] = 1
                    q.append((nx, ny))

    # Clean up any tiny disconnected cloud slivers floating above fy=0.50 outside the Fernsehturm column
    for y in range(int(ch * 0.50)):
        for x in range(cw):
            if mask_sky[y * cw + x]:
                continue
            if abs(x - tx_c) < 30 or (0.785 * cw <= x <= 0.815 * cw and y > int(ch * 0.36)):
                continue
            r, g, b = px[x, y]
            if (b > g + 12 and b > 60) or (g > 88 and b > 120 and r < 105):
                mask_sky[y * cw + x] = 1

    # Build RGBA at full res
    rgba = crop.convert("RGBA")
    apx = rgba.load()
    for y in range(ch):
        for x in range(cw):
            if mask_sky[y * cw + x]:
                apx[x, y] = (0, 0, 0, 0)

    # Scale full panorama cleanly to ~520x164 and extend left/right low Kreuzberg roof block
    # (NO mirror flip, SINGLE Fernsehturm!) to 768+48 -> overlap-fold to 768x164!
    main_w = 560
    main_im = resize_rgba_clean(rgba, main_w, 164, threshold=True, alpha_cutoff=135)

    # Grab low Kreuzberg left/right rooftop block (x=0.0..0.34, no Fernsehturm!) to fill remaining 256px
    wing_src = rgba.crop((0, 0, int(cw * 0.38), ch))
    wing_im = resize_rgba_clean(wing_src, 256 + 48, 164, threshold=True, alpha_cutoff=135)

    strip = Image.new("RGBA", (768 + 48, 164), (0, 0, 0, 0))
    strip.paste(main_im, (0, 0))
    # Feather wing onto right side starting at x = main_w - 48
    spx = strip.load()
    wpx = wing_im.load()
    join_x = main_w - 48
    for y in range(164):
        for x in range(wing_im.width):
            dx = join_x + x
            if dx >= 768 + 48:
                break
            if x < 48:
                t = smoothstep(x / 48.0)
                r0, g0, b0, a0 = spx[dx, y]
                r1, g1, b1, a1 = wpx[x, y]
                w0 = (1.0 - t) * (a0 / 255.0)
                w1 = t * (a1 / 255.0)
                wa = w0 + w1
                if wa <= 0.45:
                    spx[dx, y] = (0, 0, 0, 0)
                else:
                    spx[dx, y] = (
                        clamp((r0 * w0 + r1 * w1) / wa),
                        clamp((g0 * w0 + g1 * w1) / wa),
                        clamp((b0 * w0 + b1 * w1) / wa),
                        255,
                    )
            else:
                spx[dx, y] = wpx[x, y]

    return overlap_fold_rgba(strip, 768, blend_px=48)


def find_components_x_ranges(rgba: Image.Image, min_col_px: int = 8) -> list[tuple[int, int]]:
    """Find horizontally separated opaque objects via vertical column projection."""
    w, h = rgba.size
    a = rgba.getchannel("A")
    apx = a.load()
    col_counts = []
    for x in range(w):
        c = 0
        for y in range(h):
            if apx[x, y] > 128:
                c += 1
        col_counts.append(c)
    ranges = []
    in_seg = False
    start = 0
    gap = 0
    for x, c in enumerate(col_counts):
        if c >= min_col_px:
            if not in_seg:
                start = x
                in_seg = True
            gap = 0
        else:
            if in_seg:
                gap += 1
                if gap > 14:
                    ranges.append((start, x - gap))
                    in_seg = False
    if in_seg:
        ranges.append((start, w - 1))
    return ranges


def crop_tight_rgba(rgba: Image.Image, pad: int = 2) -> Image.Image:
    bbox = rgba.getbbox()
    if not bbox:
        return rgba
    x0 = max(0, bbox[0] - pad)
    y0 = max(0, bbox[1] - pad)
    x1 = min(rgba.width, bbox[2] + pad)
    y1 = min(rgba.height, bbox[3] + pad)
    return rgba.crop((x0, y0, x1, y1))


def build_layer1_far_landmarks(report: list):
    # 1. far-glasgow-skyline.png (768x164 RGBA — from chroma-keyed far_glasgow_skyline_src!)
    gfar_src = key_chroma(Image.open(find_source("far_glasgow_skyline_src")), mode="magenta")
    sw, sh = gfar_src.size
    # Crane top at y~0.33, buildings bottom at y~0.77; crop y=0.20..0.78 -> ~40% sky headroom!
    gfar_crop = gfar_src.crop((0, int(sh * 0.20), sw, int(sh * 0.78)))
    # Natural aspect: 1344 x 438 = 3.07:1 -> at h=164, width = 504px.
    # Extend with low tenement rooftops (x=0.55..0.98, excluding crane/uni spire dupes -> x=0.77..1.0 + x=0.0..0.22)
    main_im = resize_rgba_clean(gfar_crop, 560, 164, threshold=True, alpha_cutoff=135)
    wing_crop = gfar_crop.crop((int(sw * 0.76), 0, sw, gfar_crop.height))
    wing_im = resize_rgba_clean(wing_crop, 256 + 48, 164, threshold=True, alpha_cutoff=135)
    strip = Image.new("RGBA", (768 + 48, 164), (0, 0, 0, 0))
    strip.paste(main_im, (0, 0))
    spx = strip.load()
    wpx = wing_im.load()
    join_x = 560 - 48
    for y in range(164):
        for x in range(wing_im.width):
            dx = join_x + x
            if dx >= 768 + 48:
                break
            if x < 48:
                t = smoothstep(x / 48.0)
                r0, g0, b0, a0 = spx[dx, y]
                r1, g1, b1, a1 = wpx[x, y]
                w0, w1 = (1.0 - t) * (a0 / 255.0), t * (a1 / 255.0)
                wa = w0 + w1
                spx[dx, y] = (
                    (0, 0, 0, 0)
                    if wa <= 0.45
                    else (
                        clamp((r0 * w0 + r1 * w1) / wa),
                        clamp((g0 * w0 + g1 * w1) / wa),
                        clamp((b0 * w0 + b1 * w1) / wa),
                        255,
                    )
                )
            else:
                spx[dx, y] = wpx[x, y]
    gfar = overlap_fold_rgba(strip, 768, 48)
    sz, tp = save_rgba(enhance_stage(gfar, 1.05, 1.08), "far-glasgow-skyline.png")
    report.append(("far-glasgow-skyline.png", "RGBA", sz, tp))

    # 2. far-berlin-skyline.png (768x164 RGBA — non-mirrored single Fernsehturm!)
    bfar = extract_berlin_skyline_rgba()
    sz, tp = save_rgba(enhance_stage(bfar, 1.06, 1.10), "far-berlin-skyline.png")
    report.append(("far-berlin-skyline.png", "RGBA", sz, tp))

    # 3. far-berlin-ubahn-train.png (768x120 RGBA — rushing bright yellow BVG U8 train!)
    train_src = key_chroma(Image.open(find_source("far_berlin_ubahn_train_src")), mode="magenta")
    train_tight = crop_tight_rgba(train_src, pad=2)
    # Fit train cleanly to width 768 (aspect ~ 5.9:1 -> h ~ 104px, centered vertically in 120px)
    th = min(110, max(92, int(round(768 * train_tight.height / float(train_tight.width)))))
    train_resized = resize_rgba_clean(train_tight, 768 + 32, th, threshold=True, alpha_cutoff=135)
    train_folded = overlap_fold_rgba(train_resized, 768, 32)
    train_canvas = Image.new("RGBA", (768, 120), (0, 0, 0, 0))
    train_canvas.paste(train_folded, (0, (120 - th) // 2), train_folded)
    sz, tp = save_rgba(enhance_stage(train_canvas, 1.06, 1.10), "far-berlin-ubahn-train.png")
    report.append(("far-berlin-ubahn-train.png", "RGBA", sz, tp))

    # 4. far-baki-crowd.png (768x164 RGBA — two cheering underground stadium tiers + chains!)
    baki_src = key_chroma(Image.open(find_source("far_baki_crowd_src")), mode="magenta")
    sw, sh = baki_src.size
    # Crop y = 0.00..0.72 (hanging chains + top cheering tier + lower cheering tier + pipe trim)
    baki_crop = baki_src.crop((0, 0, sw, int(sh * 0.72)))
    # Two seamless stadium bays across 768px (408px * 2 - 48px fold = 768px)
    bay = resize_rgba_clean(baki_crop, 408, 164, threshold=True, alpha_cutoff=130)
    # Shift bay 2 slightly by 8px horizontally for organic variety
    strip = Image.new("RGBA", (768 + 48, 164), (0, 0, 0, 0))
    strip.paste(bay, (0, 0))
    strip.paste(bay, (408, 0))
    baki_far = overlap_fold_rgba(strip, 768, 48)
    sz, tp = save_rgba(enhance_stage(baki_far, 1.06, 1.08), "far-baki-crowd.png")
    report.append(("far-baki-crowd.png", "RGBA", sz, tp))

    # 5. far-fantasy-castle.png (768x164 RGBA — misty mountains + fairy-tale spire castle!)
    fcas_src = key_chroma(Image.open(find_source("far_fantasy_castle_src")), mode="magenta")
    sw, sh = fcas_src.size
    # Castle spire at y~0.27, foothills down to y~0.76; crop y=0.14..0.72 (42% sky above hills!)
    fcas_crop = fcas_src.crop((0, int(sh * 0.14), sw, int(sh * 0.72)))
    fcas_scaled = resize_rgba_clean(fcas_crop, 768 + 48, 164, threshold=True, alpha_cutoff=135)
    fcas = overlap_fold_rgba(fcas_scaled, 768, 48)
    sz, tp = save_rgba(enhance_stage(fcas, 1.06, 1.10), "far-fantasy-castle.png")
    report.append(("far-fantasy-castle.png", "RGBA", sz, tp))

    # 6. far-fantasy-islands.png (768x164 RGBA — floating blue crystal islands + escort airships!)
    fisl_src = key_chroma(Image.open(find_source("far_fantasy_islands_src")), mode="magenta")
    sw, sh = fisl_src.size
    # Crop active band y=0.25..0.97 and compose cleanly at crisp aspect ratio across 768x164
    fisl_crop = fisl_src.crop((0, int(sh * 0.24), sw, int(sh * 0.97)))
    # Preserve natural island aspect ratio: scale height to 150 -> width ~370px, place 2 staggered sets
    # OR slice the 4 islands & 2 escort airships cleanly across 768px with generous sky!
    segs = find_components_x_ranges(fisl_crop, min_col_px=4)
    fisl_canvas = Image.new("RGBA", (768, 164), (0, 0, 0, 0))
    if len(segs) >= 4:
        # Place each distinct floating island/airship cleanly across 768x164 at crisp scale!
        target_xs = [24, 156, 250, 448, 595, 650]
        target_ys = [42, 16, 28, 36, 12, 54]
        for idx, (x0, x1) in enumerate(segs[:6]):
            part = crop_tight_rgba(fisl_crop.crop((x0, 0, x1 + 1, fisl_crop.height)), pad=2)
            # Keep natural proportions (~0.34x scale)
            pw = max(16, int(round(part.width * 0.34)))
            ph = max(16, int(round(part.height * 0.34)))
            if ph > 132:
                sc = 132.0 / ph
                pw, ph = int(round(pw * sc)), 132
            part_r = resize_rgba_clean(part, pw, ph, threshold=True, alpha_cutoff=135)
            px_pos = target_xs[idx] if idx < len(target_xs) else (idx * 120) % 680
            py_pos = target_ys[idx] if idx < len(target_ys) else 32
            py_pos = min(162 - ph, max(4, py_pos))
            px_pos = min(764 - pw, max(4, px_pos))
            fisl_canvas.alpha_composite(part_r, (px_pos, py_pos))
    else:
        part_r = resize_rgba_clean(fisl_crop, 560, 152, threshold=True, alpha_cutoff=135)
        fisl_canvas.alpha_composite(part_r, (104, 8))
    sz, tp = save_rgba(enhance_stage(fisl_canvas, 1.06, 1.12), "far-fantasy-islands.png")
    report.append(("far-fantasy-islands.png", "RGBA", sz, tp))

    # 7. far-fantasy-spires.png (768x164 RGBA — #00FF00 green chroma key protects violet crystals!)
    fsp_src = key_chroma(Image.open(find_source("far_fantasy_spires_src")), mode="green")
    sw, sh = fsp_src.size
    # Split natural left cluster (0..0.44), center floating ruin (0.40..0.60), right grand cathedral (0.58..1.0)
    # and arrange harmoniously across 768x164 at crisp ~1:1 proportions with open violet storm gaps!
    left_cl = crop_tight_rgba(fsp_src.crop((0, int(sh * 0.10), int(sw * 0.44), int(sh * 0.88))))
    mid_cl = crop_tight_rgba(fsp_src.crop((int(sw * 0.40), int(sh * 0.36), int(sw * 0.60), int(sh * 0.96))))
    right_cl = crop_tight_rgba(fsp_src.crop((int(sw * 0.56), int(sh * 0.08), sw, int(sh * 0.92))))
    fsp_canvas = Image.new("RGBA", (768, 164), (0, 0, 0, 0))
    for part, target_h, dest_x, dest_y in [
        (left_cl, 148, 22, 16),
        (mid_cl, 118, 290, 44),
        (right_cl, 154, 445, 10),
    ]:
        pw = max(20, int(round(part.width * (target_h / float(part.height)))))
        pr = resize_rgba_clean(part, pw, target_h, threshold=True, alpha_cutoff=135)
        fsp_canvas.alpha_composite(pr, (min(768 - pw, dest_x), dest_y))
    sz, tp = save_rgba(enhance_stage(fsp_canvas, 1.06, 1.12), "far-fantasy-spires.png")
    report.append(("far-fantasy-spires.png", "RGBA", sz, tp))


# ---------------------------------------------------------------------------
# Section 4: Layer 2 — Midground Architecture (960x166 seamless RGBA, 30-45% cutouts)
# ---------------------------------------------------------------------------

def stitch_blocks_seamless_rgba(
    blocks: list[Image.Image],
    target_w: int = 960,
    target_h: int = 166,
    join_blend: int = 36,
    wrap_blend: int = 48,
) -> Image.Image:
    """
    Assemble multiple non-mirrored RGBA architectural blocks into a seamless
    (target_w x target_h) panoramic TileSprite strip with smooth overlap blending.
    """
    # Compute total width needed so after wrap_blend fold we get exactly target_w
    need_w = target_w + wrap_blend
    raw_w = sum(b.width for b in blocks) - join_blend * (len(blocks) - 1)
    scale_x = need_w / float(raw_w)
    resized = []
    for b in blocks:
        bw = max(join_blend + 8, int(round(b.width * scale_x)))
        resized.append(resize_rgba_clean(b, bw, target_h, threshold=False))

    # Adjust last block width to hit exact need_w
    cur_total = sum(b.width for b in resized) - join_blend * (len(resized) - 1)
    diff = need_w - cur_total
    if diff != 0:
        last = resized[-1]
        resized[-1] = resize_rgba_clean(last, max(join_blend + 8, last.width + diff), target_h, threshold=False)

    canvas = Image.new("RGBA", (need_w, target_h), (0, 0, 0, 0))
    cpx = canvas.load()
    cur_x = 0
    for idx, blk in enumerate(resized):
        bpx = blk.load()
        bw = blk.width
        for y in range(target_h):
            for x in range(bw):
                dx = cur_x + x
                if dx >= need_w:
                    break
                if idx > 0 and x < join_blend:
                    t = smoothstep(x / float(join_blend))
                    r0, g0, b0, a0 = cpx[dx, y]
                    r1, g1, b1, a1 = bpx[x, y]
                    w0, w1 = (1.0 - t) * (a0 / 255.0), t * (a1 / 255.0)
                    wa = w0 + w1
                    if wa <= 1e-4:
                        cpx[dx, y] = (0, 0, 0, 0)
                    else:
                        cpx[dx, y] = (
                            clamp((r0 * w0 + r1 * w1) / wa),
                            clamp((g0 * w0 + g1 * w1) / wa),
                            clamp((b0 * w0 + b1 * w1) / wa),
                            clamp(wa * 255.0),
                        )
                else:
                    cpx[dx, y] = bpx[x, y]
        cur_x += bw - join_blend

    folded = overlap_fold_rgba(canvas, target_w, blend_px=wrap_blend)
    # Crisp pixel-art alpha threshold
    fpx = folded.load()
    for y in range(target_h):
        for x in range(target_w):
            r, g, b, a = fpx[x, y]
            if a < 135:
                fpx[x, y] = (0, 0, 0, 0)
            else:
                fpx[x, y] = (r, g, b, 255)
    return folded


def apply_polygon_cutouts(
    img: Image.Image,
    cut_polys: list[list[tuple[float, float]]],
    keep_polys: list[list[tuple[float, float]]] | None = None,
    feather: int = 0,
) -> Image.Image:
    """Apply clean architectural polygon cutouts (normalized 0..1 coords) to an RGBA image."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    mask = Image.new("L", (w, h), 255)
    d = ImageDraw.Draw(mask)
    for poly in cut_polys:
        pts = [(int(round(px * w)), int(round(py * h))) for px, py in poly]
        d.polygon(pts, fill=0)
    if keep_polys:
        for poly in keep_polys:
            pts = [(int(round(px * w)), int(round(py * h))) for px, py in poly]
            d.polygon(pts, fill=255)
    if feather > 0:
        mask = mask.filter(ImageFilter.GaussianBlur(feather))
    # Multiply existing alpha by mask
    a = rgba.getchannel("A")
    apx = a.load()
    mpx = mask.load()
    for y in range(h):
        for x in range(w):
            apx[x, y] = (apx[x, y] * mpx[x, y]) // 255
    rgba.putalpha(a)
    return rgba


def pad_top_sky_rgba(img: Image.Image, target_w: int, target_h: int, top_pad_px: int) -> Image.Image:
    """Scale img into (target_w, target_h - top_pad_px) and bottom-align in (target_w, target_h)."""
    inner_h = target_h - top_pad_px
    scaled = resize_rgba_clean(img, target_w, inner_h, threshold=False)
    out = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    out.paste(scaled, (0, top_pad_px))
    return out


def build_mid_glasgow_street() -> Image.Image:
    """
    W1-1 Sauchiehall & Barras: Stepped Victorian sandstone roofs, warm wooden pub,
    neon fish-and-chip shop & brick alley archways with crisp sky cutout above
    rooflines & through alley gaps (~38% transparent).
    """
    src = Image.open(find_source("bg_glasgow_street")).convert("RGBA")
    sw, sh = src.size
    # Crop from top of chimneys (y=0.01) to sidewalk curb (y=0.775)
    crop = src.crop((0, int(sh * 0.01), sw, int(sh * 0.775)))
    # Trace exact stepped foreground building roofline on grid_0 (normalized to cropped 0.01..0.775):
    def ny(orig_y: float) -> float:
        return max(0.0, min(1.0, (orig_y - 0.01) / (0.775 - 0.01)))

    # Everything ABOVE this exact stepped roofline is open Glasgow night sky!
    sky_poly = [
        (0.000, 0.000),
        (1.000, 0.000),
        (1.000, ny(0.080)),
        (0.955, ny(0.080)),
        (0.915, ny(0.080)),
        (0.900, ny(0.045)),  # right gable chimney
        (0.880, ny(0.045)),
        (0.870, ny(0.110)),
        (0.840, ny(0.190)),
        (0.840, ny(0.555)),  # drop into right alley gap!
        (0.772, ny(0.555)),
        (0.772, ny(0.320)),  # step up to Fish & Chip roof!
        (0.742, ny(0.220)),
        (0.715, ny(0.220)),  # fish&chip chimney
        (0.710, ny(0.265)),
        (0.562, ny(0.265)),
        (0.562, ny(0.175)),  # step up to central pub roof!
        (0.542, ny(0.055)),  # pub right chimney
        (0.515, ny(0.055)),
        (0.510, ny(0.125)),
        (0.495, ny(0.125)),  # dormer
        (0.480, ny(0.095)),
        (0.465, ny(0.125)),
        (0.398, ny(0.125)),  # dormer
        (0.382, ny(0.095)),
        (0.368, ny(0.125)),
        (0.315, ny(0.055)),  # pub left chimney
        (0.292, ny(0.055)),
        (0.285, ny(0.165)),
        (0.275, ny(0.555)),  # drop into left alley gap!
        (0.192, ny(0.555)),
        (0.192, ny(0.165)),  # step up to left Victorian house!
        (0.172, ny(0.045)),  # chimney
        (0.148, ny(0.045)),
        (0.140, ny(0.105)),
        (0.070, ny(0.105)),
        (0.000, ny(0.105)),
    ]
    cut = apply_polygon_cutouts(crop, [sky_poly])
    # Refine top boundary pixels right along the roofline: also key pure night sky blue-grey above y=0.35
    cw, ch = cut.size
    px = cut.load()
    for y in range(int(ch * 0.42)):
        for x in range(cw):
            r, g, b, a = px[x, y]
            if a > 0 and b > r + 10 and b > g + 4 and r < 52 and g < 65:
                # Check if touches transparent pixel above
                if y == 0 or px[x, y - 1][3] == 0:
                    px[x, y] = (0, 0, 0, 0)

    # Assemble 3 varied non-mirrored Glasgow street blocks across 960x166 with 26px top sky clearance!
    # Block A: full street (bay house + alley + pub + fish&chip) [0.00..0.85]
    blk_a = pad_top_sky_rgba(cut.crop((0, 0, int(cw * 0.85), ch)), 380, 166, top_pad_px=26)
    # Block B: right alley + corner Victorian + clean Fish & Chip shop (starting cleanly at 0.568!)
    blk_b1 = pad_top_sky_rgba(cut.crop((int(cw * 0.77), 0, cw, ch)), 135, 166, top_pad_px=34)
    blk_b2 = pad_top_sky_rgba(cut.crop((int(cw * 0.568), 0, int(cw * 0.865), ch)), 175, 166, top_pad_px=30)
    # Block C: alley + warm wooden pub + bay house joining cleanly back to Block A!
    blk_c = pad_top_sky_rgba(cut.crop((int(cw * 0.195), 0, int(cw * 0.77), ch)), 340, 166, top_pad_px=28)
    return stitch_blocks_seamless_rgba([blk_a, blk_b1, blk_b2, blk_c], 960, 166, join_blend=28, wrap_blend=44)


def build_mid_glasgow_subway() -> Image.Image:
    """
    W1-2 Clockwork Subcrawl: Orange-tiled arched station colonnade with sculpted
    Victorian pavilion roofline & open arched tunnel cutouts + Duke of Wellington
    cone statue plaza with zero pale-sky smudge behind statue!
    """
    src = Image.open(find_source("bg_glasgow_subway")).convert("RGBA")
    sw, sh = src.size
    crop = src.crop((0, int(sh * 0.04), sw, int(sh * 0.70)))
    cw, ch = crop.size

    def ny(orig_y: float) -> float:
        return max(0.0, min(1.0, (orig_y - 0.04) / (0.70 - 0.04)))

    def arch_poly(cx: float, rx: float, y_top: float, y_bot: float, steps: int = 12):
        pts = [(cx - rx, y_bot), (cx - rx, y_top + rx * 0.8)]
        for i in range(steps + 1):
            ang = math.pi - math.pi * (i / float(steps))
            pts.append((cx + math.cos(ang) * rx, y_top + rx * 0.8 - math.sin(ang) * (rx * 0.8)))
        pts.append((cx + rx, y_bot))
        return pts

    cut_polys = [
        # Sculpted pitched Victorian station gable edge + open sky right side above plaza & statue
        [
            (0.000, 0.000),
            (1.000, 0.000),
            (1.000, ny(0.115)),
            (0.960, ny(0.115)),
            (0.950, ny(0.088)),
            (0.915, ny(0.105)),
            (0.895, ny(0.245)),
            (0.825, ny(0.245)),
            (0.815, ny(0.215)),
            (0.750, ny(0.250)),
            (0.742, ny(0.170)),
            (0.680, ny(0.170)),
            (0.662, ny(0.090)),
            (0.605, ny(0.068)),
            (0.580, ny(0.078)),
            (0.048, ny(0.078)),
            (0.018, ny(0.102)),
            (0.000, ny(0.125)),
        ],
        # Upper plaza sky gap behind the Duke of Wellington & right buildings
        [
            (0.720, 0.000),
            (0.945, 0.000),
            (0.945, ny(0.350)),
            (0.720, ny(0.350)),
        ],
        # Left & center subway tunnel arches + colonnade side arch
        arch_poly(0.144, 0.048, ny(0.452), ny(0.605)),
        arch_poly(0.446, 0.048, ny(0.452), ny(0.605)),
        arch_poly(0.692, 0.025, ny(0.275), ny(0.510)),
    ]
    # Tight silhouette polygon ONLY around the statue & cone (NOT excess pale sky behind horse/rider!)
    keep_statue = [
        [
            (0.884, ny(0.195)),  # orange traffic cone tip
            (0.903, ny(0.195)),
            (0.908, ny(0.260)),
            (0.948, ny(0.278)),  # horse head
            (0.954, ny(0.455)),  # horse legs
            (0.860, ny(0.455)),
            (0.862, ny(0.315)),
            (0.880, ny(0.250)),
        ]
    ]
    cut = apply_polygon_cutouts(crop, cut_polys, keep_polys=keep_statue)

    # Clean dark Victorian cornice trim along the station parapet top
    cdraw = ImageDraw.Draw(cut)
    py_roof = int(ch * ny(0.078))
    cdraw.rectangle([int(cw * 0.025), py_roof, int(cw * 0.61), py_roof + 8], fill=(38, 34, 46, 255))
    cdraw.rectangle([int(cw * 0.018), py_roof + 8, int(cw * 0.62), py_roof + 14], fill=(64, 52, 54, 255))

    # Connected BFS from already-transparent sky pixels around Duke of Wellington statue & right roofs
    # so pale rainy sky vanishes cleanly without punching isolated speckles inside the bronze statue or stone walls!
    px = cut.load()
    stat_y_max = int(ch * ny(0.455))
    x_min_plaza = int(cw * 0.71)
    q_sub = deque()
    seen_sub = bytearray(cw * stat_y_max)

    def is_rainy_plaza_sky(x: int, y: int) -> bool:
        r, g, b, a = px[x, y]
        if a == 0:
            return False
        # Strictly protect vivid orange traffic cone
        if r > g + 22 and r > 110:
            return False
        lum = (r * 3 + g * 6 + b) / 10.0
        # Cool grey-blue rainy sky / pale mist (connected to open sky above!)
        return (b >= r + 4 and b >= g - 2 and lum > 66) or (lum > 110 and b >= r - 2 and r < g + 12)

    for y in range(stat_y_max):
        for x in range(x_min_plaza, cw):
            if px[x, y][3] == 0:
                seen_sub[y * cw + x] = 1
                q_sub.append((x, y))
    while q_sub:
        cx, cy = q_sub.popleft()
        for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            nx, ny_i = cx + dx, cy + dy
            if x_min_plaza <= nx < cw and 0 <= ny_i < stat_y_max:
                idx = ny_i * cw + nx
                if not seen_sub[idx] and is_rainy_plaza_sky(nx, ny_i):
                    seen_sub[idx] = 1
                    px[nx, ny_i] = (0, 0, 0, 0)
                    q_sub.append((nx, ny_i))

    # 1px outer pale-mist halo cleanup strictly along newly opened sky boundary
    to_clear = []
    for y in range(1, stat_y_max - 1):
        for x in range(x_min_plaza, cw - 1):
            r, g, b, a = px[x, y]
            if a == 0 or (r > g + 22 and r > 110):
                continue
            lum = (r * 3 + g * 6 + b) / 10.0
            if lum > 76 and b >= r + 2:
                if (
                    px[x - 1, y][3] == 0
                    or px[x + 1, y][3] == 0
                    or px[x, y - 1][3] == 0
                    or px[x, y + 1][3] == 0
                ):
                    to_clear.append((x, y))
    for x, y in to_clear:
        px[x, y] = (0, 0, 0, 0)

    blk_a = pad_top_sky_rgba(cut, 515, 166, top_pad_px=28)
    blk_b = pad_top_sky_rgba(cut.crop((int(cw * 0.02), 0, int(cw * 0.65), ch)), 310, 166, top_pad_px=28)
    blk_c = pad_top_sky_rgba(cut.crop((int(cw * 0.62), 0, cw, ch)), 225, 166, top_pad_px=28)
    return stitch_blocks_seamless_rgba([blk_a, blk_b, blk_c], 960, 166, join_blend=30, wrap_blend=44)


def build_mid_glasgow_docks() -> Image.Image:
    """
    W1-3 Clyde Dockyard: Brick harbor warehouse, smokestacks, razor-sharp open-lattice
    Clyde cranes, docked cargo ship & dock crates with ZERO rectangular sky blocks
    and ZERO hard vertical splice seams!
    Uses C-speed local contrast (MaxFilter - MinFilter) to separate crisp pixel-art
    crane steel beams from smooth stormy night sky clouds.
    """
    src = Image.open(find_source("bg_glasgow_docks")).convert("RGBA")
    sw, sh = src.size
    crop = src.crop((0, int(sh * 0.06), sw, int(sh * 0.73)))
    cw, ch = crop.size

    def ny(orig_y: float) -> float:
        return max(0.0, min(1.0, (orig_y - 0.06) / (0.73 - 0.06)))

    water_y = int(ch * ny(0.568))

    # 1. Exact solid-architecture protection mask (ONLY real solid brick/ship/water — NEVER sky boxes!)
    solid_mask = Image.new("L", (cw, ch), 0)
    ds = ImageDraw.Draw(solid_mask)
    # Below harbor waterline: water, dock wall, crates, drums, tugboat
    ds.rectangle([0, water_y, cw, ch], fill=255)
    # Left brick warehouse (tight exact slanted roof!)
    ds.polygon([
        (0, int(ny(0.352) * ch)),
        (int(0.050 * cw), int(ny(0.372) * ch)),
        (int(0.244 * cw), int(ny(0.440) * ch)),
        (int(0.244 * cw), water_y),
        (0, water_y),
    ], fill=255)
    # Exact thin brick smokestacks on left (zero sky padding!)
    ds.rectangle([int(0.057 * cw), int(ny(0.215) * ch), int(0.072 * cw), int(ny(0.390) * ch)], fill=255)
    ds.rectangle([int(0.098 * cw), int(ny(0.220) * ch), int(0.114 * cw), int(ny(0.405) * ch)], fill=255)
    # Brick annex behind left warehouse roof (tight!)
    ds.rectangle([int(0.120 * cw), int(ny(0.320) * ch), int(0.218 * cw), int(ny(0.440) * ch)], fill=255)
    # Mid-left harbor shed & docked cargo ship hull
    ds.polygon([
        (int(0.340 * cw), int(ny(0.455) * ch)),
        (int(0.458 * cw), int(ny(0.468) * ch)),
        (int(0.458 * cw), water_y),
        (int(0.340 * cw), water_y),
    ], fill=255)
    ds.polygon([
        (int(0.388 * cw), int(ny(0.505) * ch)),
        (int(0.598 * cw), int(ny(0.495) * ch)),
        (int(0.605 * cw), water_y),
        (int(0.388 * cw), water_y),
    ], fill=255)
    # Right tugboat cabin & low pier
    ds.rectangle([int(0.720 * cw), int(ny(0.542) * ch), int(0.955 * cw), water_y], fill=255)
    solid_px = solid_mask.load()

    # 2. Crane ROI mask + C-speed local-contrast steel-beam detector!
    crane_roi = Image.new("L", (cw, ch), 0)
    dc = ImageDraw.Draw(crane_roi)
    # Giant Finnieston-style crane (boom + tower legs)
    dc.polygon([
        (int(0.200 * cw), int(ny(0.175) * ch)),
        (int(0.502 * cw), int(ny(0.195) * ch)),
        (int(0.502 * cw), int(ny(0.275) * ch)),
        (int(0.352 * cw), int(ny(0.290) * ch)),
        (int(0.356 * cw), water_y),
        (int(0.248 * cw), water_y),
        (int(0.252 * cw), int(ny(0.275) * ch)),
        (int(0.200 * cw), int(ny(0.268) * ch)),
    ], fill=255)
    # Secondary mid-harbor jib crane
    dc.polygon([
        (int(0.468 * cw), int(ny(0.258) * ch)),
        (int(0.585 * cw), int(ny(0.258) * ch)),
        (int(0.556 * cw), water_y),
        (int(0.476 * cw), water_y),
    ], fill=255)
    roi_px = crane_roi.load()

    # Compute fast 3x3 luminance edge range in C to detect crisp pixel-art crane steel vs smooth clouds!
    gray = crop.convert("L")
    g_max = gray.filter(ImageFilter.MaxFilter(3)).load()
    g_min = gray.filter(ImageFilter.MinFilter(3)).load()
    g_px = gray.load()
    px = crop.load()

    # Build crisp crane-metal bitmap (only high-contrast steel truss struts & dark ink beams!)
    crane_metal = Image.new("L", (cw, ch), 0)
    cm_px = crane_metal.load()
    for y in range(water_y):
        for x in range(cw):
            if roi_px[x, y] == 0:
                continue
            r, g, b, _ = px[x, y]
            loc_range = g_max[x, y] - g_min[x, y]
            lum = g_px[x, y]
            # Smooth blue/purple night clouds have low local contrast (< 20) & cool blue/purple cast.
            # Pixel-art crane steel struts have sharp dark outlines (lum < 26) OR high edge contrast (>= 22)
            # AND are NOT bright violet rift glow (b > g + 35 and lum > 80)!
            is_bright_rift = (b > g + 32 and lum > 72)
            if not is_bright_rift and (lum < 28 or loc_range >= 22):
                cm_px[x, y] = 255
    # Dilate 1px (3x3 MaxFilter) so every lattice strut stays solid & bold, never speckled,
    # while leaving 0px of surrounding rectangular smooth sky!
    crane_solid = crane_metal.filter(ImageFilter.MaxFilter(3)).load()

    # Apply exact keep mask: solid_mask OR crane_solid (and completely erase all sky everywhere else!)
    for y in range(water_y):
        for x in range(cw):
            if solid_px[x, y] > 0 or crane_solid[x, y] > 0:
                continue
            px[x, y] = (0, 0, 0, 0)

    # Also remove any stray floating purple rift dots around upper crane boom (despill 1px)
    for y in range(1, water_y):
        for x in range(1, cw - 1):
            r, g, b, a = px[x, y]
            if a > 0 and solid_px[x, y] == 0:
                if b > g + 30 and r > g + 16 and g < 80:
                    # Subtle despill of purple halo on crane edges
                    spill = min(r, b) - g
                    px[x, y] = (max(g, r - int(spill * 0.65)), g, max(g, b - int(spill * 0.65)), a)

    # Compose 960x166 seamlessly from TWO full non-sliced dockyard spans (zero mid-crane cliff splice!):
    # Block A: full dockyard (warehouse + bold crane + ship + open harbor + right tugboat & crates)
    blk_a = pad_top_sky_rgba(crop, 515, 166, top_pad_px=12)
    # Block B: full dockyard (slightly narrower warehouse+crane+harbor) joining crates-to-crates seamlessly!
    blk_b = pad_top_sky_rgba(crop, 490, 166, top_pad_px=12)
    return stitch_blocks_seamless_rgba([blk_a, blk_b], 960, 166, join_blend=38, wrap_blend=44)


def build_mid_berlin_street() -> Image.Image:
    """
    W2-1 Kotti & Späti Night: Warm Kreuzberg Späti shop, graffiti brick walls,
    and iconic elevated U-Bahn steel viaduct with crisp open night sky ABOVE BOTH
    the elevated viaduct AND the slanted left brick tenement roof (zero dark-blue sky wedge!).
    """
    src = Image.open(find_source("bg_berlin_street")).convert("RGBA")
    sw, sh = src.size
    crop = src.crop((0, int(sh * 0.02), sw, int(sh * 0.77)))
    cw, ch = crop.size

    def ny(orig_y: float) -> float:
        return max(0.0, min(1.0, (orig_y - 0.02) / (0.77 - 0.02)))

    sky_above_viaduct = [
        (0.174, 0.000),
        (1.000, 0.000),
        (1.000, ny(0.070)),
        (0.840, ny(0.120)),
        (0.660, ny(0.168)),
        (0.450, ny(0.222)),
        (0.250, ny(0.270)),
        (0.174, ny(0.285)),
    ]
    # Trace exact pitched roof of the left brick Berlin tenement from x=0.000 to x=0.180!
    sky_left_roof = [
        (0.000, 0.000),
        (0.180, 0.000),
        (0.180, ny(0.098)),
        (0.060, ny(0.048)),
        (0.000, ny(0.056)),
    ]
    cut = apply_polygon_cutouts(crop, [sky_above_viaduct, sky_left_roof])

    # Top-down pixel sweep to remove any remaining dark-blue night sky sliver touching the top roof edge
    px = cut.load()
    roof_y_max = int(ch * ny(0.16))
    for x in range(int(cw * 0.19)):
        for y in range(roof_y_max):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            # Dark navy sky above the warm brown-red brick roof has b > r + 8 and b > g + 4
            if b > r + 8 and b > g + 4 and r < 72:
                px[x, y] = (0, 0, 0, 0)
            else:
                # Reached warm brick/dark cornice edge -> stop descending this column
                break

    blk_a = pad_top_sky_rgba(cut, 515, 166, top_pad_px=34)
    blk_b = pad_top_sky_rgba(cut.crop((0, 0, int(cw * 0.94), ch)), 490, 166, top_pad_px=34)
    return stitch_blocks_seamless_rgba([blk_a, blk_b], 960, 166, join_blend=24, wrap_blend=44)


def build_mid_berlin_ubahn() -> Image.Image:
    """
    W2-2 U8 Express Tunnel: Built from brand-new chroma-keyed mid_berlin_ubahn_src!
    Turquoise-tiled station piers, riveted green steel I-beam columns, overhead
    fluorescent strip lamps, and THREE WIDE OPEN TRANSPARENT TRACK BAYS (~43% alpha=0)
    so far-berlin-ubahn-train roars right behind the pillars!
    """
    keyed = key_chroma(Image.open(find_source("mid_berlin_ubahn_src")), mode="magenta")
    sw, sh = keyed.size
    # Crop slightly top/bottom dark margin (y=0.04..0.95) so fluorescent ceiling & platform curb fit crisp
    crop = keyed.crop((0, int(sh * 0.04), sw, int(sh * 0.96)))
    # Scale to clean 344x166 bay unit and tile 3 seamless continuous bays across 960px!
    bay = resize_rgba_clean(crop, 356, 166, threshold=False)
    return stitch_blocks_seamless_rgba([bay, bay, bay], 960, 166, join_blend=24, wrap_blend=44)


def build_mid_baki_arena() -> Image.Image:
    """
    W2-3 Underground Dome: Heavy concrete fight-dome pillars, tattered crimson Hanma
    banners, overhead steel ceiling girders & glowing floodlights, and bottom arena
    railing framing WIDE OPEN BALCONY BAYS (~40% alpha=0) revealing cheering far-baki-crowd!
    """
    src = Image.open(find_source("bg_baki_arena")).convert("RGBA")
    sw, sh = src.size
    crop = src.crop((0, int(sh * 0.01), sw, int(sh * 0.91)))

    def ny(orig_y: float) -> float:
        return max(0.0, min(1.0, (orig_y - 0.01) / (0.91 - 0.01)))

    # Exact column boundaries measured from grid_1 top-right!
    # Pillar 1: 0.080..0.130, Pillar 2: 0.340..0.386, Pillar 3: 0.614..0.660, Pillar 4: 0.870..0.920
    # Cut out the 5 open balcony bays (y=0.145..0.665) cleanly BETWEEN the concrete pillars & banners!
    # Also respect the angled floodlight fixtures at top of Bays 1 & 3 (x=0.20..0.30 and x=0.70..0.80)!
    bays = [
        # Far-left bay
        [(0.000, ny(0.140)), (0.078, ny(0.140)), (0.078, ny(0.675)), (0.000, ny(0.675))],
        # Left-center bay (dips neatly under floodlight fixture at x=0.20..0.30, y=0.145)
        [
            (0.132, ny(0.135)),
            (0.200, ny(0.135)),
            (0.205, ny(0.165)),
            (0.298, ny(0.165)),
            (0.305, ny(0.135)),
            (0.338, ny(0.135)),
            (0.338, ny(0.675)),
            (0.132, ny(0.675)),
        ],
        # Center bay
        [(0.388, ny(0.135)), (0.612, ny(0.135)), (0.612, ny(0.675)), (0.388, ny(0.675))],
        # Right-center bay (dips neatly under floodlight fixture at x=0.70..0.80)
        [
            (0.662, ny(0.135)),
            (0.695, ny(0.135)),
            (0.702, ny(0.165)),
            (0.795, ny(0.165)),
            (0.800, ny(0.135)),
            (0.868, ny(0.135)),
            (0.868, ny(0.675)),
            (0.662, ny(0.675)),
        ],
        # Far-right bay
        [(0.922, ny(0.140)), (1.000, ny(0.140)), (1.000, ny(0.675)), (0.922, ny(0.675))],
    ]
    cut = apply_polygon_cutouts(crop, bays)
    # 3 seamless arena dome spans across 960x166
    span = resize_rgba_clean(cut, 356, 166, threshold=False)
    return stitch_blocks_seamless_rgba([span, span, span], 960, 166, join_blend=24, wrap_blend=44)


def build_mid_fantasy_zelda() -> Image.Image:
    """
    W3-1 Emerald Ruins: Mossy stone temple arches, hanging warm lanterns & ancient
    oak foliage with WIDE OPEN sky & archway cutouts (~44% alpha=0) revealing
    sky-fantasy-meadow & far-fantasy-castle right through the mossy stone arches!
    """
    src = Image.open(find_source("bg_fantasy_zelda")).convert("RGBA")
    sw, sh = src.size
    crop = src.crop((0, int(sh * 0.04), sw, int(sh * 0.78)))
    cw, ch = crop.size

    def ny(orig_y: float) -> float:
        return max(0.0, min(1.0, (orig_y - 0.04) / (0.78 - 0.04)))

    # Cut out:
    # 1. Entire sky, purple rift, and distant castle/mountains across top & central valley opening!
    # 2. The giant open archway hole (x=0.196..0.285, y=0.26..0.55)
    # 3. The smaller lantern archway hole (x=0.370..0.415, y=0.41..0.56)
    def arch_poly(cx: float, rx: float, y_top: float, y_bot: float, steps: int = 12):
        pts = [(cx - rx, y_bot), (cx - rx, y_top + rx * 1.1)]
        for i in range(steps + 1):
            ang = math.pi - math.pi * (i / float(steps))
            pts.append((cx + math.cos(ang) * rx, y_top + rx * 1.1 - math.sin(ang) * (rx * 1.1)))
        pts.append((cx + rx, y_bot))
        return pts

    cut_polys = [
        # Upper sky + wide central meadow opening above foreground stone ruins & trees!
        [
            (0.000, 0.000),
            (1.000, 0.000),
            (1.000, ny(0.220)),
            (0.955, ny(0.230)),
            (0.915, ny(0.280)),
            (0.890, ny(0.380)),
            (0.840, ny(0.460)),
            (0.820, ny(0.550)),  # drop down into central valley vista!
            (0.760, ny(0.575)),
            (0.620, ny(0.585)),
            (0.520, ny(0.540)),
            (0.455, ny(0.510)),
            (0.440, ny(0.365)),  # step up around smaller lantern stone arch
            (0.365, ny(0.355)),
            (0.345, ny(0.215)),  # step up around giant ruined temple arch
            (0.280, ny(0.145)),
            (0.180, ny(0.135)),
            (0.130, ny(0.195)),
            (0.075, ny(0.190)),
            (0.015, ny(0.205)),
            (0.000, ny(0.250)),
        ],
        # Giant mossy stone arch opening!
        arch_poly(0.240, 0.044, ny(0.258), ny(0.545)),
        # Smaller lantern arch opening (keep tiny hanging lantern via keep_polys!)
        arch_poly(0.392, 0.022, ny(0.412), ny(0.548)),
    ]
    # Keep the glowing hanging lantern inside the small arch!
    keep_lantern = [
        [(0.385, ny(0.405)), (0.402, ny(0.405)), (0.402, ny(0.478)), (0.385, ny(0.478))]
    ]
    cut = apply_polygon_cutouts(crop, cut_polys, keep_polys=keep_lantern)

    # Pixel-level sky refinement along the mossy arch stones & oak leaves (removes lavender/peach sunset sky!)
    px = cut.load()
    for y in range(int(ch * ny(0.56))):
        for x in range(cw):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            # Sunset sky / purple rift around ruin edge has high blue/pink vs low green
            if b > g + 22 and r > 70 and b > 105:
                # Only if close to transparent boundary (within 6px)
                near_t = False
                for dy in (-4, -2, 0, 2, 4):
                    for dx in (-4, -2, 0, 2, 4):
                        nx, ny_i = x + dx, y + dy
                        if 0 <= nx < cw and 0 <= ny_i < ch and px[nx, ny_i][3] == 0:
                            near_t = True
                            break
                    if near_t:
                        break
                if near_t:
                    px[x, y] = (0, 0, 0, 0)

    # Compose 960x166 from 2 rich non-mirrored fantasy temple & garden arch sections!
    blk_a = pad_top_sky_rgba(cut, 520, 166, top_pad_px=12)
    blk_b = pad_top_sky_rgba(cut.crop((int(cw * 0.34), 0, cw, ch)), 340, 166, top_pad_px=14)
    blk_c = pad_top_sky_rgba(cut.crop((0, 0, int(cw * 0.36), ch)), 200, 166, top_pad_px=12)
    return stitch_blocks_seamless_rgba([blk_a, blk_b, blk_c], 960, 166, join_blend=30, wrap_blend=44)


def build_mid_fantasy_airship() -> Image.Image:
    """
    W3-2 Crystal Airship: Sunlit timber masts, curved billowing cream canvas sails,
    rigging ladders, bronze side propeller & ornate mahogany/brass airship hull
    covering lower y=104..166 (screen y=152..214, zero gap under Layer 0 clouds!)
    with crisp open sky cutouts (~42% alpha=0) between the sails and masts!
    """
    src = Image.open(find_source("bg_fantasy_airship")).convert("RGBA")
    sw, sh = src.size
    # Crop y = 0.00..0.83 so lower ship bulwark/brass railing fills bottom 38% (screen y=152..214)
    crop = src.crop((0, 0, sw, int(sh * 0.83)))
    cw, ch = crop.size

    def ny(orig_y: float) -> float:
        return max(0.0, min(1.0, orig_y / 0.83))

    px = crop.load()
    # Solid ship bulwark & deck rail starts around orig_y = 0.54 (which maps to ~65% down = y=108px!)
    rail_y = int(ch * ny(0.545))
    sky_mask = bytearray(cw * ch)

    # Tight curved polygon masks hugging ONLY the actual sails, wooden masts, shroud ladders & bronze propeller!
    sail_protect = Image.new("L", (cw, ch), 0)
    dp = ImageDraw.Draw(sail_protect)
    # Left triangular jib sails (x=0.01..0.28)
    dp.polygon([
        (int(0.010*cw), int(ny(0.490)*ch)),
        (int(0.145*cw), int(ny(0.240)*ch)),
        (int(0.245*cw), int(ny(0.055)*ch)),
        (int(0.285*cw), int(ny(0.075)*ch)),
        (int(0.240*cw), int(ny(0.265)*ch)),
        (int(0.230*cw), int(ny(0.475)*ch)),
        (int(0.115*cw), int(ny(0.455)*ch)),
    ], fill=255)
    # Fore mast + narrow curved staysail + wooden shroud ladder (x=0.28..0.42)
    dp.polygon([
        (int(0.320*cw), 0),
        (int(0.375*cw), 0),
        (int(0.428*cw), rail_y),
        (int(0.285*cw), rail_y),
        (int(0.280*cw), int(ny(0.320)*ch)),
    ], fill=255)
    # Main mast + big billowing cream sail + shroud ladder (x=0.51..0.67)
    dp.polygon([
        (int(0.555*cw), 0),
        (int(0.640*cw), 0),
        (int(0.675*cw), int(ny(0.195)*ch)),
        (int(0.678*cw), rail_y),
        (int(0.560*cw), rail_y),
        (int(0.515*cw), int(ny(0.350)*ch)),
        (int(0.515*cw), int(ny(0.190)*ch)),
    ], fill=255)
    # Spinning bronze propeller hub & blades (x=0.68..0.80, orig_y=0.38..0.545)
    dp.polygon([
        (int(0.690*cw), int(ny(0.385)*ch)),
        (int(0.790*cw), int(ny(0.385)*ch)),
        (int(0.805*cw), rail_y),
        (int(0.675*cw), rail_y),
    ], fill=255)
    # Aft mast, curved sail & rigging (x=0.815..1.00)
    dp.polygon([
        (int(0.840*cw), 0),
        (cw, 0),
        (cw, rail_y),
        (int(0.810*cw), rail_y),
        (int(0.815*cw), int(ny(0.180)*ch)),
    ], fill=255)
    # Solid ornate wooden hull & brass gunwale across bottom (orig_y >= 0.535)
    dp.rectangle([0, int(ch * ny(0.535)), cw, ch], fill=255)
    ppx = sail_protect.load()

    def is_sky_or_cloud(r: int, g: int, b: int) -> bool:
        # Cerulean blue sky
        if b > r + 14 and b > 118 and r < 165:
            return True
        # Golden-amber sunlit cumulus clouds (distinctly warm yellow-orange r-b > 55 and bright, NOT dark brown wood r<135, NOT cream-white sail where b > 160!)
        if r > 158 and g > 125 and b < 155 and (r - b) > 38:
            return True
        # Pale peach/golden haze
        if r > 180 and g > 150 and b < 168 and (r - b) > 32:
            return True
        return False

    for y in range(rail_y):
        for x in range(cw):
            r, g, b, _ = px[x, y]
            prot = ppx[x, y] > 0
            if not prot:
                # Open sky bay -> remove everything EXCEPT crisp dark rigging ropes / mast wood
                is_dark_rope = (r < 95 and g < 75 and b < 60 and r >= b)
                if not is_dark_rope:
                    sky_mask[y * cw + x] = 1
            else:
                # Inside curved sail/mast masks: remove blue sky & warm yellow-orange clouds peeking around edges/ladders!
                # Protect cream-white canvas sails (r > 185 and g > 175 and b > 155) and dark wood/rope (r < 145)
                is_cream_sail = (r > 175 and g > 165 and b > 142 and abs(r - g) < 28)
                if not is_cream_sail and is_sky_or_cloud(r, g, b):
                    sky_mask[y * cw + x] = 1

    # Clean 1px stray halo specks floating in open sky bays
    for y in range(rail_y):
        for x in range(cw):
            if sky_mask[y * cw + x]:
                px[x, y] = (0, 0, 0, 0)

    # Compose 960x166 from 2 rich non-mirrored ship mast & sail sections!
    blk_a = resize_rgba_clean(crop, 530, 166, threshold=False)
    blk_b = resize_rgba_clean(crop.crop((int(cw * 0.25), 0, int(cw * 0.99), ch)), 490, 166, threshold=False)
    return stitch_blocks_seamless_rgba([blk_a, blk_b], 960, 166, join_blend=32, wrap_blend=44)


def build_mid_fantasy_throne() -> Image.Image:
    """
    W3-3 Retcon Spire Throne: Gothic obsidian cathedral columns, violet crystals,
    flickering torches, floating grimoires, and obsidian crystal throne with
    SHATTERED ROOF OPENING + TRANSPARENT LANCET WINDOW CUTOUTS (~38% alpha=0)
    so sky-fantasy-storm & far-fantasy-spires visibly swirl behind the gothic tracery!
    """
    src = Image.open(find_source("bg_fantasy_throne")).convert("RGBA")
    sw, sh = src.size
    crop = src.crop((0, 0, sw, int(sh * 0.81)))
    cw, ch = crop.size

    def ny(orig_y: float) -> float:
        return max(0.0, min(1.0, orig_y / 0.81))

    # 1. Cut out the shattered cathedral ceiling sky opening across the jagged broken vaults
    roof_sky = [
        [
            (0.245, 0.000),
            (0.815, 0.000),
            (0.775, ny(0.115)),
            (0.695, ny(0.155)),
            (0.585, ny(0.220)),
            (0.465, ny(0.245)),
            (0.410, ny(0.170)),
            (0.320, ny(0.130)),
        ],
        # Also open the shattered upper left/right dark vaulted skylight gaps
        [(0.000, 0.000), (0.140, 0.000), (0.110, ny(0.085)), (0.000, ny(0.095))],
        [(0.860, 0.000), (1.000, 0.000), (1.000, ny(0.095)), (0.890, ny(0.085))],
    ]
    cut = apply_polygon_cutouts(crop, roof_sky)

    # Separate solid throne/pillar-torch protection (255) from floating book & candelabra ROIs (128)!
    # Inside 128 ROIs, we ONLY keep warm parchment/leather/dark-iron/bright-flame pixels and key ALL
    # surrounding violet stained-glass panes to alpha=0 -> ZERO rectangular purple boxes!
    prot_mask = Image.new("L", (cw, ch), 0)
    dp = ImageDraw.Draw(prot_mask)
    # Obsidian crystal throne centerpiece (solid 255)
    dp.polygon([
        (int(0.608 * cw), int(ny(0.79) * ch)),
        (int(0.612 * cw), int(ny(0.50) * ch)),
        (int(0.668 * cw), int(ny(0.44) * ch)),
        (int(0.718 * cw), int(ny(0.50) * ch)),
        (int(0.725 * cw), int(ny(0.79) * ch)),
    ], fill=255)
    # Wall torches mounted on solid gothic pillars (solid 255)
    for bx0, by0, bx1, by1 in [
        (0.130, 0.440, 0.165, 0.590),
        (0.355, 0.480, 0.382, 0.605),
        (0.840, 0.440, 0.875, 0.585),
    ]:
        dp.rectangle([int(bx0 * cw), int(ny(by0) * ch), int(bx1 * cw), int(ny(by1) * ch)], fill=255)
    # Floating open grimoires & standing iron candelabras inside window zones (color-filtered 128!)
    for bx0, by0, bx1, by1 in [
        (0.198, 0.542, 0.258, 0.632),  # book 1
        (0.258, 0.596, 0.302, 0.720),  # candelabra 1
        (0.422, 0.592, 0.482, 0.678),  # book 2
        (0.536, 0.478, 0.590, 0.562),  # book 3
        (0.734, 0.512, 0.788, 0.598),  # book 4
        (0.768, 0.596, 0.808, 0.720),  # candelabra 2
    ]:
        dp.rectangle([int(bx0 * cw), int(ny(by0) * ch), int(bx1 * cw), int(ny(by1) * ch)], fill=128)
    ppx = prot_mask.load()

    # Window bounding boxes (normalized to full image X, and orig_y) from grid_2:
    windows = [
        (0.040, 0.275, 0.098, 0.700),
        (0.218, 0.295, 0.315, 0.700),
        (0.382, 0.370, 0.464, 0.700),
        (0.572, 0.305, 0.646, 0.680),
        (0.670, 0.285, 0.755, 0.680),
        (0.774, 0.310, 0.836, 0.685),
        (0.952, 0.320, 1.000, 0.690),
    ]
    px = cut.load()
    for wx0, wy0, wx1, wy1 in windows:
        ix0, ix1 = int(wx0 * cw), int(wx1 * cw)
        iy0, iy1 = int(ny(wy0) * ch), int(ny(wy1) * ch)
        cx_w = (ix0 + ix1) * 0.5
        rx_w = max(1.0, (ix1 - ix0) * 0.5)
        arch_h = (iy1 - iy0) * 0.26
        for y in range(iy0, iy1):
            for x in range(ix0, ix1):
                pm = ppx[x, y]
                if pm == 255:
                    continue
                # Pointed gothic lancet arch clipping at top of window
                if y < iy0 + arch_h:
                    dy_norm = (iy0 + arch_h - y) / max(1.0, arch_h)
                    dx_norm = abs(x - cx_w) / rx_w
                    if dx_norm * dx_norm + dy_norm * dy_norm > 1.08:
                        continue
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                lum = (r * 3 + g * 6 + b) / 10.0
                if pm == 128:
                    # Inside floating book / candelabra ROI:
                    # Keep warm parchment/cream pages (r >= b - 4 and g >= b - 18 and r > 80),
                    # warm brown leather book cover (r > b + 4), bright candle flame core (r > 195 and g > 155),
                    # and dark iron/ink outlines (lum < 56)! Key out violet stained-glass pane behind them!
                    is_book_or_iron = (
                        lum < 56
                        or (r > b + 4 and r > 55)
                        or (r >= b - 6 and g >= b - 20 and r > 92 and g > 74)
                        or (r > 195 and g > 155)
                    )
                    if not is_book_or_iron:
                        px[x, y] = (0, 0, 0, 0)
                    continue
                # Standard lancet stained glass pane: remove glowing purple/lavender/pink glass,
                # preserving thick dark gothic stone mullions (lum <= 58 and low purple chroma)
                if lum > 58 or (b > 90 and b > g + 14):
                    px[x, y] = (0, 0, 0, 0)

    # Also open the upper-most dark vaulted roof sky pockets above the broken ribs
    for y in range(int(ch * ny(0.28))):
        for x in range(cw):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if (b > 118 and r > 92) or (y < int(ch * ny(0.18)) and b > r + 10 and b > g + 12):
                px[x, y] = (0, 0, 0, 0)

    # Clean 1px stray purple fringe around the floating books & candelabras touching transparent window glass
    to_clear = []
    for y in range(1, ch - 1):
        for x in range(1, cw - 1):
            if ppx[x, y] != 128:
                continue
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if b > g + 18 and b > r - 2 and b > 72:
                if (
                    px[x - 1, y][3] == 0
                    or px[x + 1, y][3] == 0
                    or px[x, y - 1][3] == 0
                    or px[x, y + 1][3] == 0
                ):
                    to_clear.append((x, y))
    for x, y in to_clear:
        px[x, y] = (0, 0, 0, 0)

    # Compose 960x166 with 20px shattered-roof sky opening across the top!
    blk_a = pad_top_sky_rgba(cut.crop((0, 0, int(cw * 0.58), ch)), 450, 166, top_pad_px=20)
    blk_b = pad_top_sky_rgba(cut.crop((int(cw * 0.04), 0, int(cw * 0.98), ch)), 590, 166, top_pad_px=20)
    return stitch_blocks_seamless_rgba([blk_a, blk_b], 960, 166, join_blend=36, wrap_blend=44)


def build_layer2_midgrounds(report: list):
    builders = [
        ("mid-glasgow-street.png", build_mid_glasgow_street),
        ("mid-glasgow-subway.png", build_mid_glasgow_subway),
        ("mid-glasgow-docks.png", build_mid_glasgow_docks),
        ("mid-berlin-street.png", build_mid_berlin_street),
        ("mid-berlin-ubahn.png", build_mid_berlin_ubahn),
        ("mid-baki-arena.png", build_mid_baki_arena),
        ("mid-fantasy-zelda.png", build_mid_fantasy_zelda),
        ("mid-fantasy-airship.png", build_mid_fantasy_airship),
        ("mid-fantasy-throne.png", build_mid_fantasy_throne),
    ]
    for fname, fn in builders:
        im = enhance_stage(fn(), 1.05, 1.09)
        sz, tp = save_rgba(im, fname)
        report.append((fname, "RGBA", sz, tp))
        assert sz == (960, 166), f"{fname} expected (960,166) got {sz}"
        assert tp >= 25.0, f"{fname} transparency {tp:.1f}% is below 25% minimum!"


# ---------------------------------------------------------------------------
# Section 5: Layer 3 — Cohesive Seamless AI-Rendered Roads (256x150 RGB, 9 files)
# ---------------------------------------------------------------------------

def de_perspective_road(img: Image.Image, top_inset_frac: float) -> Image.Image:
    """
    Straighten subtle 1-point perspective convergence on ground planes so vertical
    slab/plank seams become strictly parallel and tile seamlessly with zero V-chevrons.
    """
    if top_inset_frac <= 0.0:
        return img
    w, h = img.size
    ins = w * top_inset_frac
    # Map source trapezoid (narrower at top, full width at bottom) -> orthographic rectangle
    quad = (ins, 0.0, 0.0, float(h), float(w), float(h), w - ins, 0.0)
    return img.transform((w, h), Image.Transform.QUAD, quad, resample=Image.Resampling.BICUBIC)


def build_layer3_roads(report: list):
    # Each entry: (source_prefix, out_name, crop_top_frac, crop_bot_frac, blend_px, top_inset_frac)
    # Carefully tuned so top 0..12px is crisp curb/edge & bottom 12..150px is walkable plane!
    roads = [
        ("road_glasgow_src", "road-glasgow.png", 0.08, 1.00, 48, 0.045),
        ("road_subway_src", "road-subway.png", 0.07, 0.98, 48, 0.095),
        ("road_docks_src", "road-docks.png", 0.02, 1.00, 48, 0.165),
        ("road_berlin_src", "road-berlin.png", 0.06, 1.00, 48, 0.000),
        ("road_ubahn_src", "road-ubahn.png", 0.00, 1.00, 48, 0.085),
        ("road_baki_arena_src", "road-baki-arena.png", 0.04, 1.00, 48, 0.055),
        ("road_zelda_src", "road-zelda.png", 0.13, 1.00, 48, 0.000),
        ("road_airship_src", "road-airship.png", 0.08, 1.00, 48, 0.085),
        ("road_throne_src", "road-throne.png", 0.03, 1.00, 48, 0.000),
    ]
    for prefix, fname, top_f, bot_f, blend, inset_f in roads:
        src = Image.open(find_source(prefix)).convert("RGB")
        sw, sh = src.size
        cropped = src.crop((0, int(sh * top_f), sw, int(sh * bot_f)))
        ortho = de_perspective_road(cropped, inset_f)
        resized = ortho.resize((256 + blend, 150), Image.Resampling.LANCZOS)
        tiled = overlap_fold_rgb(resized, 256, blend_px=blend)
        tiled = enhance_stage(tiled, 1.05, 1.08)
        sz, tp = save_rgb(tiled, fname, 192)
        report.append((fname, "RGB", sz, tp))
        assert sz == (256, 150), f"{fname} expected (256,150) got {sz}"


# ---------------------------------------------------------------------------
# Section 6: Layer 4 — Sparse Foreground Parallax (960x360 RGBA, >=80% empty, 6 files)
# ---------------------------------------------------------------------------

def darken_foreground_silhouette(rgba: Image.Image, brightness: float = 0.80) -> Image.Image:
    """Slightly darken foreground framing pillars so bright playable fighters pop cleanly."""
    out = rgba.copy()
    px = out.load()
    w, h = out.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            # Keep glowing amber lantern / red warning light bright!
            if (r > 195 and g > 140 and b < 110) or (r > 190 and g < 90 and b < 90):
                continue
            px[x, y] = (int(r * brightness), int(g * brightness), int(b * brightness), a)
    return out


def extract_kit_slice(kit_rgba: Image.Image, fx0: float, fy0: float, fx1: float, fy1: float) -> Image.Image:
    w, h = kit_rgba.size
    part = kit_rgba.crop((int(w * fx0), int(h * fy0), int(w * fx1), int(h * fy1)))
    return crop_tight_rgba(part, pad=2)


def scale_to_height(rgba: Image.Image, target_h: int, max_w: int | None = None) -> Image.Image:
    w, h = rgba.size
    tw = max(8, int(round(w * (target_h / float(h)))))
    if max_w is not None and tw > max_w:
        tw = max_w
    return resize_rgba_clean(rgba, tw, target_h, threshold=True, alpha_cutoff=135)


def draw_low_sill_band(canvas: Image.Image, color_dark: tuple, color_hi: tuple, style: str = "rail"):
    """Draw subtle non-blocking bottom-edge sill accents strictly in y=344..360 (below fighter knees)."""
    d = ImageDraw.Draw(canvas)
    w, h = canvas.size
    if style == "foliage":
        for x in range(18, w, 34):
            bh = 8 + ((x * 7) % 7)
            d.polygon([(x - 6, h), (x, h - bh), (x + 5, h)], fill=color_dark + (255,))
            d.line([(x, h - bh), (x + 2, h - 2)], fill=color_hi + (255,))
    elif style == "gunwale":
        d.rectangle([0, 350, w - 1, 359], fill=color_dark + (255,))
        d.line([(0, 350), (w - 1, 350)], fill=color_hi + (255,))
        for x in range(24, w, 64):
            d.rectangle([x, 344, x + 8, 359], fill=color_dark + (255,))
            d.rectangle([x + 1, 345, x + 6, 347], fill=color_hi + (255,))
    elif style == "parapet":
        d.rectangle([0, 351, w - 1, 359], fill=color_dark + (255,))
        d.line([(0, 351), (w - 1, 351)], fill=color_hi + (255,))
        for x in range(16, w, 48):
            d.rectangle([x, 344, x + 16, 351], fill=color_dark + (255,))
            d.line([(x, 344), (x + 16, 344)], fill=color_hi + (255,))


def build_layer4_foregrounds(report: list):
    # Extract all 3 chroma-keyed foreground kits
    g_kit = darken_foreground_silhouette(key_chroma(Image.open(find_source("fg_glasgow_kit")), mode="magenta"), 0.82)
    b_kit = darken_foreground_silhouette(key_chroma(Image.open(find_source("fg_berlin_kit")), mode="magenta"), 0.82)
    f_kit = darken_foreground_silhouette(key_chroma(Image.open(find_source("fg_fantasy_kit")), mode="magenta"), 0.80)

    # Glasgow Kit Pieces
    g_lamp = scale_to_height(extract_kit_slice(g_kit, 0.05, 0.02, 0.28, 0.98), 348, max_w=68)
    g_crane = scale_to_height(extract_kit_slice(g_kit, 0.34, 0.00, 0.56, 0.98), 360, max_w=64)
    g_rail = scale_to_height(extract_kit_slice(g_kit, 0.57, 0.72, 0.98, 0.98), 24, max_w=132)

    # 1. fg-glasgow-street.png (W1-1, W1-2: Victorian streetlamps spaced 480px + low curb rail sills)
    fg1 = Image.new("RGBA", (960, 360), (0, 0, 0, 0))
    for lx in (96, 576):
        fg1.alpha_composite(g_lamp, (lx, 12))
    for rx in (250, 730):
        fg1.alpha_composite(g_rail, (rx, 336))
    sz, tp = save_rgba(fg1, "fg-glasgow-street.png")
    report.append(("fg-glasgow-street.png", "RGBA", sz, tp))
    assert tp >= 78.0, f"fg-glasgow-street transparency {tp:.1f}% < 78%"

    # 2. fg-glasgow-docks.png (W1-3: Rusted dock crane truss girder w/ chain spaced 480px + wharf bollards)
    fg2 = Image.new("RGBA", (960, 360), (0, 0, 0, 0))
    for cx in (88, 568):
        fg2.alpha_composite(g_crane, (cx, 0))
    for rx in (260, 740):
        fg2.alpha_composite(g_rail, (rx, 336))
    sz, tp = save_rgba(fg2, "fg-glasgow-docks.png")
    report.append(("fg-glasgow-docks.png", "RGBA", sz, tp))
    assert tp >= 78.0, f"fg-glasgow-docks transparency {tp:.1f}% < 78%"

    # Berlin Kit Pieces
    b_ibeam = scale_to_height(extract_kit_slice(b_kit, 0.00, 0.00, 0.26, 1.00), 360, max_w=60)
    b_signal = scale_to_height(extract_kit_slice(b_kit, 0.38, 0.00, 0.59, 1.00), 360, max_w=64)
    b_rail = scale_to_height(extract_kit_slice(b_kit, 0.60, 0.74, 0.99, 0.99), 24, max_w=144)

    # 3. fg-berlin-urban.png (W2-1..W2-3: Alternating riveted U-Bahn I-beam + signal truss + concrete rail)
    fg3 = Image.new("RGBA", (960, 360), (0, 0, 0, 0))
    fg3.alpha_composite(b_ibeam, (90, 0))
    fg3.alpha_composite(b_signal, (570, 0))
    for rx in (265, 745):
        fg3.alpha_composite(b_rail, (rx, 336))
    sz, tp = save_rgba(fg3, "fg-berlin-urban.png")
    report.append(("fg-berlin-urban.png", "RGBA", sz, tp))
    assert tp >= 78.0, f"fg-berlin-urban transparency {tp:.1f}% < 78%"

    # Fantasy Kit Pieces
    f_ruin = scale_to_height(extract_kit_slice(f_kit, 0.05, 0.00, 0.34, 1.00), 360, max_w=96)
    f_rig = scale_to_height(extract_kit_slice(f_kit, 0.38, 0.00, 0.62, 1.00), 360, max_w=86)
    f_goth = scale_to_height(extract_kit_slice(f_kit, 0.73, 0.00, 0.95, 1.00), 360, max_w=64)

    # 4. fg-fantasy-ruins.png (W3-1: Mossy temple pillar + oak bough spaced 480px + subtle fern sill)
    fg4 = Image.new("RGBA", (960, 360), (0, 0, 0, 0))
    for px in (72, 552):
        fg4.alpha_composite(f_ruin, (px, 0))
    draw_low_sill_band(fg4, (22, 40, 26), (44, 74, 42), style="foliage")
    sz, tp = save_rgba(fg4, "fg-fantasy-ruins.png")
    report.append(("fg-fantasy-ruins.png", "RGBA", sz, tp))
    assert tp >= 78.0, f"fg-fantasy-ruins transparency {tp:.1f}% < 78%"

    # 5. fg-fantasy-airship.png (W3-2: Airship rigging ropes & anchor chain + low wooden gunwale sill)
    fg5 = Image.new("RGBA", (960, 360), (0, 0, 0, 0))
    for px in (88, 568):
        fg5.alpha_composite(f_rig, (px, 0))
    draw_low_sill_band(fg5, (42, 28, 18), (112, 84, 44), style="gunwale")
    sz, tp = save_rgba(fg5, "fg-fantasy-airship.png")
    report.append(("fg-fantasy-airship.png", "RGBA", sz, tp))
    assert tp >= 78.0, f"fg-fantasy-airship transparency {tp:.1f}% < 78%"

    # 6. fg-fantasy-throne.png (W3-3: Gothic obsidian column w/ crystal finial + stone parapet sill)
    fg6 = Image.new("RGBA", (960, 360), (0, 0, 0, 0))
    for px in (96, 576):
        fg6.alpha_composite(f_goth, (px, 0))
    draw_low_sill_band(fg6, (24, 20, 34), (72, 58, 98), style="parapet")
    sz, tp = save_rgba(fg6, "fg-fantasy-throne.png")
    report.append(("fg-fantasy-throne.png", "RGBA", sz, tp))
    assert tp >= 78.0, f"fg-fantasy-throne transparency {tp:.1f}% < 78%"


def main():
    report: list[tuple[str, str, tuple[int, int], float]] = []
    print("Building Streets of Grump v2.0 Stage, Parallax, Road & Map Art...")
    build_key_art_and_cutscenes(report)
    build_layer0_skies(report)
    build_layer1_far_landmarks(report)
    build_layer2_midgrounds(report)
    build_layer3_roads(report)
    build_layer4_foregrounds(report)

    print("\n=== VERIFIED ART ASSET REPORT ===")
    print(f"{'Filename':34s} {'Mode':5s} {'Size':11s} {'Alpha=0 %':>10s}")
    print("-" * 64)
    for fname, mode, (w, h), tp in report:
        tp_s = f"{tp:6.1f}%" if mode == "RGBA" else "   n/a"
        print(f"{fname:34s} {mode:5s} {w:4d}x{h:<4d}  {tp_s:>10s}")
    print("-" * 64)
    print(f"Total v2.0 stage/road/map assets written: {len(report)} -> {OUT_DIR}")


if __name__ == "__main__":
    main()
