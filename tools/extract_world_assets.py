#!/usr/bin/env python3
"""
Modern-Retro 32-Bit World Assets Extraction Pipeline (v1.2 — 480x360).

Pure Python + Pillow (zero numpy dependency) extraction of all non-character
gameplay sprite sheets from AI-generated high-res master sheets:
  - public/assets/sprites/props.png        (1224x96,  17x1 of 72x96, footAnchorY=88)
  - public/assets/sprites/items.png        ( 468x36,  13x1 of 36x36)
  - public/assets/sprites/held-weapons.png ( 420x60,   7x1 of 60x60, grip=(12,48))
  - public/assets/sprites/fx.png           ( 432x360,  6x5 of 72x72, frames 0..29)
  - public/assets/sprites/seagull.png      ( 144x36,   3x1 of 48x36)
  - public/assets/sprites/corvid.png       ( 192x36,   4x1 of 48x36)
  - public/assets/sprites/corvid-fx.png    ( 144x36,   4x1 of 36x36)
  - public/assets/sprites/go-arrow.png     ( 192x48,   2x1 of 96x48)

Features:
  - Full-sheet connected-component segmentation assigned to grid cells (zero bleed!)
  - HSV + Euclidean magenta (#FF00FF) & chroma-green (#00FF00) keying with 3-ring despill
  - Un-premultiplied luminance-to-alpha matting for glowing #000000 FX sheets (zero black boxes!)
  - Selective hue-tinted outer contours ("sel-out") on opaque sprites (kills flat-black crust)
  - Strict foot-anchoring (props -> y=88) and diagonal grip-anchoring (held weapons -> (12,48))
  - Lossless rich RGBA PNG exports (zero destructive 32-color crush)
  - Optional QA preview montage generation in scratch dir for visual inspection
"""

from __future__ import annotations

import argparse
from collections import deque
import glob
import math
from pathlib import Path
from typing import Callable, Iterable, Sequence
from PIL import Image, ImageDraw

REPO_ROOT = Path("/home/antigravity/streets-of-grump")
SPR_DIR = REPO_ROOT / "public/assets/sprites"
SPR_DIR.mkdir(parents=True, exist_ok=True)

DEFAULT_SRC_DIRS = [
    Path("/home/antigravity/.gemini/jetski/brain/f185669d297092e47fdfb3d8b2c67be8"),
    Path("/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/bee46164-f0a8-4040-8767-29adda54d6a0"),
]
QA_OUT_PATH = Path("/home/antigravity/.gemini/jetski/brain/f185669d297092e47fdfb3d8b2c67be8/scratch/world_assets_qa.png")


# ---------------------------------------------------------------------------
# Source Discovery
# ---------------------------------------------------------------------------

def find_source(prefix: str, src_dirs: Sequence[Path]) -> Path:
    for d in src_dirs:
        if not d.exists():
            continue
        matches = sorted(glob.glob(str(d / f"{prefix}_*.*")))
        if matches:
            return Path(matches[-1])
        exact = sorted(glob.glob(str(d / f"{prefix}.*")))
        if exact:
            return Path(exact[-1])
    raise FileNotFoundError(f"Missing generated master '{prefix}' in {[str(d) for d in src_dirs]}")


# ---------------------------------------------------------------------------
# Fast Inline RGB -> HSV Helpers
# ---------------------------------------------------------------------------

def rgb_to_hsv_deg(r: int, g: int, b: int) -> tuple[float, float, float]:
    mx = r if r >= g and r >= b else (g if g >= b else b)
    mn = r if r <= g and r <= b else (g if g <= b else b)
    v = mx / 255.0
    diff = mx - mn
    if diff == 0:
        return 0.0, 0.0, v
    s = diff / mx
    if mx == r:
        h = (60.0 * ((g - b) / diff)) % 360.0
    elif mx == g:
        h = 60.0 * ((b - r) / diff) + 120.0
    else:
        h = 60.0 * ((r - g) / diff) + 240.0
    return h, s, v


def is_magenta_bg(r: int, g: int, b: int, tol: float = 105.0) -> bool:
    dr = r - 255
    db = b - 255
    if (dr * dr + g * g + db * db) < (tol * tol):
        return True
    if r > 168 and b > 168 and g < 118 and abs(r - b) < 76 and ((r + b) * 0.5 - g) > 112:
        return True
    if (r + b - 2 * g) > 72 and r > 90 and b > 90:
        h, s, v = rgb_to_hsv_deg(r, g, b)
        if 275.0 <= h <= 335.0 and s > 0.36 and v > 0.25:
            return True
    return False


def is_magenta_hole(r: int, g: int, b: int) -> bool:
    dr = r - 255
    db = b - 255
    if (dr * dr + g * g + db * db) < (102.0 * 102.0):
        return True
    if r > 135 and b > 135 and g < 96 and abs(r - b) < 58 and (r + b - 2 * g) > 115:
        return True
    return False


def is_green_bg(r: int, g: int, b: int, tol: float = 112.0) -> bool:
    dg = g - 255
    if (r * r + dg * dg + b * b) < (tol * tol):
        return True
    mx_rb = r if r >= b else b
    if g > 152 and (g - mx_rb) > 54:
        return True
    if g > 90 and (g - mx_rb) > 36:
        h, s, v = rgb_to_hsv_deg(r, g, b)
        if 82.0 <= h <= 162.0 and s > 0.36 and v > 0.24:
            return True
    return False


def is_green_hole(r: int, g: int, b: int) -> bool:
    dg = g - 255
    if (r * r + dg * dg + b * b) < (98.0 * 98.0):
        return True
    mx_rb = r if r >= b else b
    if g > 175 and (g - mx_rb) > 75:
        return True
    return False


# ---------------------------------------------------------------------------
# Chroma Keying + 3-Ring Despill (Full Source Resolution)
# ---------------------------------------------------------------------------

def key_chroma_sheet(
    src: Image.Image,
    mode: str = "magenta",
    soft_glow_despill: bool = False,
    clear_holes: bool = True,
) -> Image.Image:
    """Border flood + optional enclosed-hole pass + 3-ring chroma un-matting."""
    rgba = src.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    bg_fn = is_magenta_bg if mode == "magenta" else is_green_bg
    hole_fn = is_magenta_hole if mode == "magenta" else is_green_hole

    visited = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()

    def try_seed(x: int, y: int) -> None:
        idx = y * w + x
        if visited[idx]:
            return
        r, g, b, _ = px[x, y]
        if bg_fn(r, g, b):
            visited[idx] = 1
            q.append((x, y))

    for x in range(w):
        try_seed(x, 0)
        try_seed(x, h - 1)
    for y in range(h):
        try_seed(0, y)
        try_seed(w - 1, y)

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        if cx > 0:
            nidx = cy * w + (cx - 1)
            if not visited[nidx]:
                r, g, b, _ = px[cx - 1, cy]
                if bg_fn(r, g, b):
                    visited[nidx] = 1
                    q.append((cx - 1, cy))
        if cx + 1 < w:
            nidx = cy * w + (cx + 1)
            if not visited[nidx]:
                r, g, b, _ = px[cx + 1, cy]
                if bg_fn(r, g, b):
                    visited[nidx] = 1
                    q.append((cx + 1, cy))
        if cy > 0:
            nidx = (cy - 1) * w + cx
            if not visited[nidx]:
                r, g, b, _ = px[cx, cy - 1]
                if bg_fn(r, g, b):
                    visited[nidx] = 1
                    q.append((cx, cy - 1))
        if cy + 1 < h:
            nidx = (cy + 1) * w + cx
            if not visited[nidx]:
                r, g, b, _ = px[cx, cy + 1]
                if bg_fn(r, g, b):
                    visited[nidx] = 1
                    q.append((cx, cy + 1))

    # Enclosed interior holes (e.g. kunai ring, cassette spools, crate slats, smoke ring)
    if clear_holes:
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                r, g, b, a = px[x, y]
                if a > 0 and hole_fn(r, g, b):
                    px[x, y] = (0, 0, 0, 0)

    # Compute 3-ring BFS distance from alpha==0 into opaque pixels
    ring = bytearray(w * h)  # 0 = bg or deep interior; 1, 2, 3 = distance rings
    ring_q: deque[tuple[int, int, int]] = deque()
    for y in range(h):
        row_off = y * w
        for x in range(w):
            if px[x, y][3] == 0:
                continue
            touches = False
            if x == 0 or x == w - 1 or y == 0 or y == h - 1:
                touches = True
            elif (
                px[x - 1, y][3] == 0
                or px[x + 1, y][3] == 0
                or px[x, y - 1][3] == 0
                or px[x, y + 1][3] == 0
            ):
                touches = True
            if touches:
                ring[row_off + x] = 1
                ring_q.append((x, y, 1))

    while ring_q:
        cx, cy, d = ring_q.popleft()
        if d >= 3:
            continue
        nd = d + 1
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                nidx = ny * w + nx
                if ring[nidx] == 0 and px[nx, ny][3] > 0:
                    ring[nidx] = nd
                    ring_q.append((nx, ny, nd))

    # 3-ring despill pass
    weights = (0.0, 1.0, 0.78, 0.45)
    # First snapshot original colors so neighbor sampling is clean
    orig = rgba.copy()
    opx = orig.load()

    for y in range(h):
        row_off = y * w
        for x in range(w):
            d = ring[row_off + x]
            if d == 0:
                continue
            r, g, b, a = opx[x, y]
            wt = weights[d]
            if mode == "magenta":
                spill = min(r, b) - g
                if spill <= 6:
                    continue
                if d == 1 and spill > 82 and ((r + b) * 0.5 - g) > 102:
                    # Extreme JPEG pink crust -> remove
                    px[x, y] = (0, 0, 0, 0)
                    continue
                if d == 1 and spill > 52 and g < 115:
                    # Replace maroon/purple tainted outer edge with darkened clean interior average
                    sr = sg = sb = cnt = 0
                    for dy in (-2, -1, 0, 1, 2):
                        ny = y + dy
                        if not (0 <= ny < h):
                            continue
                        for dx in (-2, -1, 0, 1, 2):
                            nx = x + dx
                            if not (0 <= nx < w):
                                continue
                            nr, ng, nb, na = opx[nx, ny]
                            if na > 0 and (min(nr, nb) - ng) < 24 and ring[ny * w + nx] != 1:
                                sr += nr
                                sg += ng
                                sb += nb
                                cnt += 1
                    if cnt > 0:
                        px[x, y] = (
                            max(16, int((sr / cnt) * 0.45)),
                            max(14, int((sg / cnt) * 0.42)),
                            max(22, int((sb / cnt) * 0.52)),
                            255,
                        )
                        continue
                # Standard chroma despill (also turns pink-tinted steam wisps cleanly neutral white!)
                sub = int(spill * wt)
                px[x, y] = (max(0, r - sub), g, max(0, b - sub), a)
            else:
                # Chroma green (#00FF00) despill
                mx_rb = r if r >= b else b
                spill = g - mx_rb
                if spill <= 4:
                    continue
                if soft_glow_despill:
                    # Glowing violet/gold corvid-fx on #00FF00:
                    # Un-matte translucent green-blended aura into smooth alpha!
                    if spill > 155 and mx_rb < 60:
                        px[x, y] = (0, 0, 0, 0)
                        continue
                    # Fraction of pure green background mixed into pixel
                    bg_frac = min(0.95, spill / 245.0)
                    fg_alpha = max(0.0, 1.0 - bg_frac)
                    if fg_alpha < 0.08:
                        px[x, y] = (0, 0, 0, 0)
                        continue
                    ng = max(0, g - spill)
                    # Mild boost to un-premultiply foreground luminance
                    inv = 1.0 / max(0.32, fg_alpha)
                    ur = min(255, int(r * inv))
                    ug = min(255, int(ng * inv))
                    ub = min(255, int(b * inv))
                    out_a = min(255, int(round(fg_alpha * 255)))
                    px[x, y] = (ur, ug, ub, out_a)
                else:
                    if d == 1 and spill > 82:
                        px[x, y] = (0, 0, 0, 0)
                        continue
                    if d == 1 and spill > 42 and mx_rb < 95:
                        sr = sg = sb = cnt = 0
                        for dy in (-2, -1, 0, 1, 2):
                            ny = y + dy
                            if not (0 <= ny < h):
                                continue
                            for dx in (-2, -1, 0, 1, 2):
                                nx = x + dx
                                if not (0 <= nx < w):
                                    continue
                                nr, ng, nb, na = opx[nx, ny]
                                if na > 0 and (ng - max(nr, nb)) < 18 and ring[ny * w + nx] != 1:
                                    sr += nr
                                    sg += ng
                                    sb += nb
                                    cnt += 1
                        if cnt > 0:
                            px[x, y] = (
                                max(16, int((sr / cnt) * 0.45)),
                                max(14, int((sg / cnt) * 0.42)),
                                max(20, int((sb / cnt) * 0.48)),
                                255,
                            )
                            continue
                    sub = int(spill * wt)
                    px[x, y] = (r, max(0, g - sub), b, a)

    return rgba


# ---------------------------------------------------------------------------
# Luminance-to-Alpha Un-Matting for #000000 Glow FX Sheets
# ---------------------------------------------------------------------------

def unmatte_black_glow(img: Image.Image, gamma: float = 0.80, floor: int = 8) -> Image.Image:
    """Convert pure-black-matted luminous FX to clean un-premultiplied RGBA (zero black box!)."""
    rgb = img.convert("RGB")
    w, h = rgb.size
    spx = rgb.load()
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    opx = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b = spx[x, y]
            r = r - floor if r > floor else 0
            g = g - floor if g > floor else 0
            b = b - floor if b > floor else 0
            m = r if r >= g and r >= b else (g if g >= b else b)
            if m <= 3:
                continue
            # Smooth luminous alpha curve with vibrant arcade punch
            m_norm = min(1.0, m / (255.0 - floor))
            a_norm = m_norm ** gamma
            alpha = min(255, int(round(a_norm * 255.0)))
            if alpha <= 4:
                continue
            # Un-premultiply color so outer glow stays vivid instead of muddy dark!
            denom = max(0.22, a_norm)
            ur = min(255, int(round(r / denom)))
            ug = min(255, int(round(g / denom)))
            ub = min(255, int(round(b / denom)))
            opx[x, y] = (ur, ug, ub, alpha)
    return out


# ---------------------------------------------------------------------------
# Connected-Component Grid Segmentation (Zero Cell Bleed!)
# ---------------------------------------------------------------------------

def extract_cc_grid(
    keyed_sheet: Image.Image,
    cols: int,
    rows: int,
    min_island: int = 12,
    alpha_thresh: int = 10,
) -> list[Image.Image]:
    """
    Segment the entire keyed sheet into connected components, then assign each
    component cleanly to its owning grid cell by centroid proximity.
    Zero sliced limbs, zero neighbor bleed, and keeps floating debris/sparkles!
    """
    w, h = keyed_sheet.size
    px = keyed_sheet.load()
    cw = w / cols
    ch = h / rows

    seen = bytearray(w * h)
    cell_pixels: list[list[tuple[int, int]]] = [[] for _ in range(cols * rows)]

    for y in range(h):
        row_off = y * w
        for x in range(w):
            idx = row_off + x
            if seen[idx] or px[x, y][3] <= alpha_thresh:
                continue
            comp: list[tuple[int, int]] = []
            q: deque[tuple[int, int]] = deque([(x, y)])
            seen[idx] = 1
            sx = sy = 0
            while q:
                cx, cy = q.popleft()
                comp.append((cx, cy))
                sx += cx
                sy += cy
                if cx > 0:
                    nidx = cy * w + (cx - 1)
                    if not seen[nidx] and px[cx - 1, cy][3] > alpha_thresh:
                        seen[nidx] = 1
                        q.append((cx - 1, cy))
                if cx + 1 < w:
                    nidx = cy * w + (cx + 1)
                    if not seen[nidx] and px[cx + 1, cy][3] > alpha_thresh:
                        seen[nidx] = 1
                        q.append((cx + 1, cy))
                if cy > 0:
                    nidx = (cy - 1) * w + cx
                    if not seen[nidx] and px[cx, cy - 1][3] > alpha_thresh:
                        seen[nidx] = 1
                        q.append((cx, cy - 1))
                if cy + 1 < h:
                    nidx = (cy + 1) * w + cx
                    if not seen[nidx] and px[cx, cy + 1][3] > alpha_thresh:
                        seen[nidx] = 1
                        q.append((cx, cy + 1))

            if len(comp) < min_island:
                continue

            mx = sx / len(comp)
            my = sy / len(comp)
            col = max(0, min(cols - 1, int(mx // cw)))
            row = max(0, min(rows - 1, int(my // ch)))
            cell_pixels[row * cols + col].extend(comp)

    results: list[Image.Image] = []
    for pts in cell_pixels:
        if not pts:
            results.append(Image.new("RGBA", (1, 1), (0, 0, 0, 0)))
            continue
        xs = [p[0] for p in pts]
        ys = [p[1] for p in pts]
        x0, x1 = min(xs), max(xs)
        y0, y1 = min(ys), max(ys)
        crop = Image.new("RGBA", (x1 - x0 + 1, y1 - y0 + 1), (0, 0, 0, 0))
        cpx = crop.load()
        for px_x, px_y in pts:
            cpx[px_x - x0, px_y - y0] = px[px_x, px_y]
        results.append(crop)
    return results


def extract_fx_black_grid(src: Image.Image, cols: int, rows: int, gamma: float = 0.80, floor: int = 8) -> list[Image.Image]:
    """Extract black-matted FX cells cleanly, preserving smooth glow gradients."""
    unmatted = unmatte_black_glow(src, gamma=gamma, floor=floor)
    # Use CC grid assignment on visible glow (alpha > 8) so nothing ever bleeds across cells
    return extract_cc_grid(unmatted, cols=cols, rows=rows, min_island=6, alpha_thresh=8)


# ---------------------------------------------------------------------------
# Post-Scale Crisp Alpha + Selective Hue-Tinted Outlines ("Sel-Out")
# ---------------------------------------------------------------------------

def threshold_alpha_crisp(img: Image.Image, cutoff: int = 148) -> Image.Image:
    out = img.copy()
    w, h = out.size
    px = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a < cutoff:
                px[x, y] = (0, 0, 0, 0)
            else:
                px[x, y] = (r, g, b, 255)
    return out


def apply_sel_out(img: Image.Image) -> Image.Image:
    """
    Selective hue-tinted outlines ("sel-out") on final 4-connected boundary pixels.
    Replaces flat harsh near-black boundary pixels (lum < 44) with a rich dark
    hue-tinted contour sampled from 3x3 interior neighbors. Preserves bright edges!
    """
    w, h = img.size
    src_px = img.load()
    out = img.copy()
    opx = out.load()

    # Pre-mark border mask
    is_border = bytearray(w * h)
    for y in range(h):
        off = y * w
        for x in range(w):
            if src_px[x, y][3] == 0:
                continue
            if (
                x == 0
                or x == w - 1
                or y == 0
                or y == h - 1
                or src_px[x - 1, y][3] == 0
                or src_px[x + 1, y][3] == 0
                or src_px[x, y - 1][3] == 0
                or src_px[x, y + 1][3] == 0
            ):
                is_border[off + x] = 1

    for y in range(h):
        off = y * w
        for x in range(w):
            if not is_border[off + x]:
                continue
            r, g, b, a = src_px[x, y]
            lum = 0.299 * r + 0.587 * g + 0.114 * b
            chroma = max(r, g, b) - min(r, g, b)
            # Only tint harsh near-black or muddy low-chroma dark boundary pixels
            if lum >= 48 and not (lum < 60 and chroma < 12):
                continue
            sr = sg = sb = cnt = 0
            for dy in (-1, 0, 1):
                ny = y + dy
                if not (0 <= ny < h):
                    continue
                for dx in (-1, 0, 1):
                    nx = x + dx
                    if not (0 <= nx < w) or (dx == 0 and dy == 0):
                        continue
                    nr, ng, nb, na = src_px[nx, ny]
                    if na > 0 and not is_border[ny * w + nx]:
                        sr += nr
                        sg += ng
                        sb += nb
                        cnt += 1
            if cnt == 0:
                continue
            ir = sr / cnt
            ig = sg / cnt
            ib = sb / cnt
            tr = max(20, min(68, int(round(ir * 0.28 + 10))))
            tg = max(18, min(62, int(round(ig * 0.24 + 8))))
            tb = max(26, min(78, int(round(ib * 0.34 + 18))))
            opx[x, y] = (tr, tg, tb, a)
    return out


def resize_premultiplied_glow(img: Image.Image, nw: int, nh: int) -> Image.Image:
    """Premultiplied LANCZOS resize for smooth glowing RGBA FX (zero dark halo artifacts)."""
    w, h = img.size
    if nw <= 0 or nh <= 0:
        return Image.new("RGBA", (1, 1), (0, 0, 0, 0))
    px = img.load()
    pre = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ppx = pre.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            af = a / 255.0
            ppx[x, y] = (int(r * af), int(g * af), int(b * af), a)
    res = pre.resize((nw, nh), Image.Resampling.LANCZOS)
    rpx = res.load()
    out = Image.new("RGBA", (nw, nh), (0, 0, 0, 0))
    opx = out.load()
    for y in range(nh):
        for x in range(nw):
            r, g, b, a = rpx[x, y]
            if a <= 3:
                continue
            af = a / 255.0
            opx[x, y] = (
                min(255, int(round(r / af))),
                min(255, int(round(g / af))),
                min(255, int(round(b / af))),
                a,
            )
    return out


def remove_final_magenta_fringe(img: Image.Image) -> Image.Image:
    """Safety sweep on downscaled opaque sprites to ensure 0.0% residual magenta fringe."""
    w, h = img.size
    out = img.copy()
    px = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            # Check if boundary pixel still carries pink/magenta cast
            if (
                x == 0
                or x == w - 1
                or y == 0
                or y == h - 1
                or px[x - 1, y][3] == 0
                or px[x + 1, y][3] == 0
                or px[x, y - 1][3] == 0
                or px[x, y + 1][3] == 0
            ):
                if (r - g) > 22 and (b - g) > 22:
                    spill = min(r, b) - g
                    px[x, y] = (max(0, r - spill), g, max(0, b - spill), a)
    return out


def remove_final_green_fringe(img: Image.Image) -> Image.Image:
    """Safety sweep on downscaled green-keyed sprites to ensure 0.0% residual green fringe."""
    w, h = img.size
    out = img.copy()
    px = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            mx_rb = r if r >= b else b
            if g > mx_rb + 14:
                # For non-green targets (corvid-fx, go-arrow), neutralize any leftover green cast
                px[x, y] = (r, mx_rb, b, a)
    return out


def remove_small_islands_rgba(img: Image.Image, min_pixels: int = 8) -> Image.Image:
    """Remove tiny disconnected 8-connected alpha speckles while preserving real detail/shards."""
    if min_pixels <= 1:
        return img
    w, h = img.size
    out = img.copy()
    px = out.load()
    visited = bytearray(w * h)
    for y in range(h):
        for x in range(w):
            idx = y * w + x
            if visited[idx] or px[x, y][3] == 0:
                continue
            q: deque[tuple[int, int]] = deque([(x, y)])
            visited[idx] = 1
            comp: list[tuple[int, int]] = []
            while q:
                cx, cy = q.popleft()
                comp.append((cx, cy))
                for dy in (-1, 0, 1):
                    ny = cy + dy
                    if not (0 <= ny < h):
                        continue
                    for dx in (-1, 0, 1):
                        if dx == 0 and dy == 0:
                            continue
                        nx = cx + dx
                        if 0 <= nx < w:
                            nidx = ny * w + nx
                            if not visited[nidx] and px[nx, ny][3] > 0:
                                visited[nidx] = 1
                                q.append((nx, ny))
            if len(comp) < min_pixels:
                for cx, cy in comp:
                    px[cx, cy] = (0, 0, 0, 0)
    return out


def add_outer_tinted_contour(
    img: Image.Image,
    lum_trigger: int = 128,
    fixed_rgb: tuple[int, int, int] | None = None,
    pad_expand: bool = True,
) -> Image.Image:
    """
    Wrap bright un-outlined silhouette edges (e.g., white seagull wings, silver blades,
    gold cassette/1UP/vinyl) in a crisp 1px dark hue-tinted outer contour so sprites
    read cleanly on both dark Berlin streets and sunlit Fantasy meadows/clouds.
    """
    if pad_expand:
        padded = Image.new("RGBA", (img.width + 2, img.height + 2), (0, 0, 0, 0))
        padded.paste(img, (1, 1), img)
        src = padded
    else:
        src = img.copy()

    w, h = src.size
    spx = src.load()
    out = src.copy()
    opx = out.load()

    for y in range(h):
        for x in range(w):
            if spx[x, y][3] > 0:
                continue
            # Check 4-connected opaque neighbors; trigger if any bright un-outlined edge touches here
            sr = sg = sb = cnt = 0
            bright_touch = False
            for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < w and 0 <= ny < h:
                    nr, ng, nb, na = spx[nx, ny]
                    if na > 128:
                        nlum = 0.299 * nr + 0.587 * ng + 0.114 * nb
                        if nlum >= lum_trigger:
                            bright_touch = True
                        sr += nr
                        sg += ng
                        sb += nb
                        cnt += 1
            if bright_touch and cnt > 0:
                if fixed_rgb is not None:
                    opx[x, y] = (fixed_rgb[0], fixed_rgb[1], fixed_rgb[2], 255)
                else:
                    ir = sr / cnt
                    ig = sg / cnt
                    ib = sb / cnt
                    tr = max(24, min(74, int(round(ir * 0.28 + 12))))
                    tg = max(22, min(68, int(round(ig * 0.26 + 10))))
                    tb = max(32, min(88, int(round(ib * 0.34 + 18))))
                    opx[x, y] = (tr, tg, tb, 255)

    bbox = out.getbbox()
    return out.crop(bbox) if bbox else out


def apply_dark_rim_lift(img: Image.Image, rim_rgb: tuple[int, int, int] = (112, 98, 178), blend: float = 0.50) -> Image.Image:
    """Add subtle 1px directional top/front iridescent rim-light on dark silhouettes (e.g., corvid)."""
    w, h = img.size
    out = img.copy()
    spx = img.load()
    opx = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = spx[x, y]
            if a == 0:
                continue
            top_empty = (y == 0 or spx[x, y - 1][3] == 0)
            left_empty = (x == 0 or spx[x - 1, y][3] == 0)
            if not (top_empty or left_empty):
                continue
            lum = 0.299 * r + 0.587 * g + 0.114 * b
            if lum < 75:
                opx[x, y] = (
                    min(255, int(round(r * (1.0 - blend) + rim_rgb[0] * blend))),
                    min(255, int(round(g * (1.0 - blend) + rim_rgb[1] * blend))),
                    min(255, int(round(b * (1.0 - blend) + rim_rgb[2] * blend))),
                    a,
                )
    return out


def gold_plate_vinyl(img: Image.Image) -> Image.Image:
    """Transform dark charcoal vinyl disc grooves into rich metallic GOLD VINYL matching ITEM_DEFS label!"""
    w, h = img.size
    out = img.copy()
    px = out.load()
    cx, cy = w * 0.5, h * 0.5
    max_r = max(1.0, min(w, h) * 0.5)
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            dist = math.hypot(x - cx, y - cy) / max_r
            # Preserve the iconic red/yellow center star label (inner 34% radius)
            if dist < 0.34 and (r > g + 22 or (r > 170 and g > 130 and b < 95)):
                continue
            # Convert dark/silver vinyl grooves into gleaming metallic gold grooves
            lum = 0.299 * r + 0.587 * g + 0.114 * b
            # Specular diagonal sheen across the gold record surface
            diag = abs((x - cx) + (y - cy)) / max_r
            sheen = max(0.0, 1.0 - diag * 1.35) * 44.0
            # Keep crisp dark outer rim border at dist > 0.90
            if dist > 0.90 and lum < 55:
                px[x, y] = (62, 42, 16, a)
            else:
                gl = min(255.0, lum * 1.48 + 78.0 + sheen)
                nr = min(255, int(round(gl * 1.02)))
                ng = min(255, int(round(gl * 0.78)))
                nb = min(255, int(round(gl * 0.24 + (sheen * 0.4))))
                px[x, y] = (nr, ng, nb, a)
    return out


def trim_baton_lanyard(crop: Image.Image) -> Image.Image:
    """
    Trim the thin dangling bottom-left lanyard cord loop below ubahn_baton's ribbed handle
    so grip anchoring at (12, 48) lets the strobe baton scale to full ~52px length!
    """
    w, h = crop.size
    out = crop.copy()
    px = out.load()
    # Find handle pommel end along diagonal s = x + (h - 1 - y)
    pts = [(x + (h - 1 - y), x, y) for y in range(h) for x in range(w) if px[x, y][3] > 0]
    if not pts:
        return out
    s_min = min(p[0] for p in pts)
    s_max = max(p[0] for p in pts)
    span = max(1, s_max - s_min)
    # The thin lanyard hangs below the solid handle cap in the lowest 16% of diagonal span
    # and strictly below the baton shaft axis (y > h * 0.78 and x < w * 0.28)
    s_cut = s_min + span * 0.145
    for s, x, y in pts:
        if y > h * 0.80 and x < w * 0.34 and s < s_cut + span * 0.08:
            # Erase thin lanyard pixels (low local vertical/diagonal density or far below pommel)
            r, g, b, _ = px[x, y]
            # Keep solid bright metal pommel highlights, drop thin dark cord loop hanging underneath
            if y > h * 0.855 or (s < s_cut and (r + g + b) < 260):
                px[x, y] = (0, 0, 0, 0)
    out = remove_small_islands_rgba(out, min_pixels=40)
    bbox = out.getbbox()
    return out.crop(bbox) if bbox else out


def feather_edge_alpha(img: Image.Image, horiz_px: int = 0, vert_px: int = 0) -> Image.Image:
    """Softly fade alpha along left/right or top/bottom borders to kill rectangular box cutoffs on FX beams."""
    w, h = img.size
    out = img.copy()
    px = out.load()
    for y in range(h):
        vy = 1.0
        if vert_px > 0:
            if y < vert_px:
                t = y / float(vert_px)
                vy = t * t * (3.0 - 2.0 * t)
            elif y >= h - vert_px:
                t = (h - 1 - y) / float(vert_px)
                vy = t * t * (3.0 - 2.0 * t)
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            vx = 1.0
            if horiz_px > 0:
                if x < horiz_px:
                    t = x / float(horiz_px)
                    vx = t * t * (3.0 - 2.0 * t)
                elif x >= w - horiz_px:
                    t = (w - 1 - x) / float(horiz_px)
                    vx = t * t * (3.0 - 2.0 * t)
            na = int(round(a * vx * vy))
            px[x, y] = (r, g, b, na) if na > 2 else (0, 0, 0, 0)
    return out


def fit_opaque_sprite(
    crop: Image.Image,
    max_w: int,
    max_h: int,
    scale_override: float | None = None,
    alpha_cutoff: int = 148,
    sel_out: bool = True,
    clean_mode: str = "magenta",
    min_island_px: int = 0,
    outer_contour_lum: int | None = None,
    outer_contour_rgb: tuple[int, int, int] | None = None,
) -> Image.Image:
    if crop.width <= 1 and crop.height <= 1:
        return Image.new("RGBA", (1, 1), (0, 0, 0, 0))
    # Reserve 2px if adding a 1px outer contour ring so final size stays inside (max_w, max_h)
    pad_res = 2 if outer_contour_lum is not None else 0
    eff_w = max(4, max_w - pad_res)
    eff_h = max(4, max_h - pad_res)
    scale = scale_override if scale_override is not None else min(eff_w / crop.width, eff_h / crop.height)
    nw = max(1, int(round(crop.width * scale)))
    nh = max(1, int(round(crop.height * scale)))
    if nw > eff_w or nh > eff_h:
        s2 = min(eff_w / nw, eff_h / nh)
        nw = max(1, int(round(nw * s2)))
        nh = max(1, int(round(nh * s2)))
    resized = crop.resize((nw, nh), Image.Resampling.LANCZOS)
    crisp = threshold_alpha_crisp(resized, cutoff=alpha_cutoff)
    if min_island_px > 1:
        crisp = remove_small_islands_rgba(crisp, min_pixels=min_island_px)
    if clean_mode == "magenta":
        crisp = remove_final_magenta_fringe(crisp)
    elif clean_mode == "green":
        crisp = remove_final_green_fringe(crisp)
    if sel_out:
        crisp = apply_sel_out(crisp)
    if outer_contour_lum is not None:
        crisp = add_outer_tinted_contour(crisp, lum_trigger=outer_contour_lum, fixed_rgb=outer_contour_rgb, pad_expand=True)
    bbox = crisp.getbbox()
    return crisp.crop(bbox) if bbox else crisp


# ---------------------------------------------------------------------------
# Sheet 1: props.png (1224x96 — 17x1 of 72x96, footAnchorY=88)
# ---------------------------------------------------------------------------

def build_props(src_dirs: Sequence[Path]) -> Path:
    urban_src = Image.open(find_source("sheet_props_urban", src_dirs))
    worlds_src = Image.open(find_source("sheet_props_worlds", src_dirs))

    urban_keyed = key_chroma_sheet(urban_src, mode="magenta")
    worlds_keyed = key_chroma_sheet(worlds_src, mode="magenta")

    urban_cells = extract_cc_grid(urban_keyed, cols=3, rows=3, min_island=14)
    worlds_cells = extract_cc_grid(worlds_keyed, cols=4, rows=2, min_island=14)
    all_crops = urban_cells + worlds_cells  # 9 + 8 = 17 props

    # Per-frame proportionate max (w, h) inside 72x96 with footAnchorY = 88
    prop_specs: list[tuple[str, int, int]] = [
        ("phone_booth_0", 54, 84),
        ("phone_booth_1", 64, 82),
        ("phone_booth_2", 64, 34),
        ("trash_bin_0", 46, 60),
        ("trash_bin_1", 56, 46),
        ("crate_0", 56, 56),
        ("crate_1", 62, 34),
        ("barrel_0", 46, 60),
        ("barrel_1", 60, 36),
        ("sterni_crate_0", 56, 48),
        ("sterni_crate_1", 64, 32),
        ("hazard_drum_0", 46, 64),
        ("hazard_drum_1", 62, 38),
        ("clay_pot_0", 48, 56),
        ("clay_pot_1", 62, 32),
        ("crystal_pedestal_0", 48, 78),
        ("crystal_pedestal_1", 62, 44),
    ]

    cw, ch, foot_y = 72, 96, 88
    sheet = Image.new("RGBA", (17 * cw, ch), (0, 0, 0, 0))
    for i, ((_name, mw, mh), crop) in enumerate(zip(prop_specs, all_crops)):
        spr = fit_opaque_sprite(
            crop, mw, mh, alpha_cutoff=145, sel_out=True, clean_mode="magenta", min_island_px=9
        )
        dx = (cw - spr.width) // 2
        dy = foot_y - spr.height
        dy = max(1, min(ch - spr.height - 1, dy))
        sheet.paste(spr, (i * cw + dx, dy), spr)

    out_path = SPR_DIR / "props.png"
    sheet.save(out_path, optimize=True)
    return out_path


# ---------------------------------------------------------------------------
# Sheet 2: items.png (468x36 — 13x1 of 36x36)
# ---------------------------------------------------------------------------

def trim_faint_top_steam(crop: Image.Image) -> Image.Image:
    """For haggis platter: keep crisp steam puffs near meat while trimming extra high wispy steam."""
    w, h = crop.size
    px = crop.load()
    # Find the vertical band where the main dense platter sits (rows with > 28% opaque width)
    dense_rows = [y for y in range(h) if sum(1 for x in range(w) if px[x, y][3] > 0) > w * 0.25]
    if not dense_rows:
        return crop
    top_dense = min(dense_rows)
    # Keep at most 28% of body height above the roast for subtle steam!
    body_h = max(1, h - top_dense)
    y_cut = max(0, top_dense - int(body_h * 0.24))
    sub = crop.crop((0, y_cut, w, h))
    bbox = sub.getbbox()
    return sub.crop(bbox) if bbox else sub


def build_items(src_dirs: Sequence[Path]) -> Path:
    pickups_src = Image.open(find_source("sheet_items_pickups", src_dirs))
    weapons_src = Image.open(find_source("sheet_items_weapons", src_dirs))

    pickups_keyed = key_chroma_sheet(pickups_src, mode="magenta")
    weapons_keyed = key_chroma_sheet(weapons_src, mode="magenta")

    p_cells = extract_cc_grid(pickups_keyed, cols=4, rows=2, min_island=10)
    w_cells = extract_cc_grid(weapons_keyed, cols=4, rows=2, min_island=10)

    # Exact ITEM_FRAMES order from src/data/spriteFrames.ts:
    # 0:haggis, 1:irnbru, 2:cassette, 3:vinyl, 4:oneup,
    # 5:cone_bat, 6:lead_pipe, 7:kunai, 8:doner,
    # 9:club_mate, 10:ubahn_baton, 11:hero_sword, 12:buster_blade
    ordered_crops = [
        trim_faint_top_steam(p_cells[0]),  # 0 haggis
        p_cells[1],                        # 1 irnbru
        p_cells[2],                        # 2 cassette
        gold_plate_vinyl(p_cells[3]),      # 3 vinyl (metallic GOLD VINYL!)
        p_cells[4],                        # 4 oneup
        w_cells[0],                        # 5 cone_bat
        w_cells[1],                        # 6 lead_pipe
        w_cells[2],                        # 7 kunai
        p_cells[5],                        # 8 doner
        w_cells[3],                        # 9 club_mate
        w_cells[4],                        # 10 ubahn_baton
        w_cells[5],                        # 11 hero_sword
        w_cells[6],                        # 12 buster_blade
    ]

    cw, ch = 36, 36
    sheet = Image.new("RGBA", (13 * cw, ch), (0, 0, 0, 0))
    # Bright-edged items get a crisp 1px outer tinted contour so they pop on bright & dark roads!
    contour_cfg: dict[int, tuple[int, tuple[int, int, int] | None]] = {
        2: (140, (66, 46, 20)),   # cassette (gold shell)
        3: (110, (58, 38, 16)),   # gold vinyl
        4: (130, (66, 42, 16)),   # oneup (clean gold outline, zero stray sparkles)
        7: (135, (42, 48, 66)),   # kunai (silver blade)
        11: (135, (42, 52, 74)),  # hero_sword (silver blade)
        12: (135, (40, 46, 62)),  # buster_blade (steel blade)
    }
    for i, crop in enumerate(ordered_crops):
        if i == 10:
            crop = despill_cyan_halo(crop)
        pad = 34 if i in (0, 5, 6, 7, 10, 11, 12) else 33
        c_lum, c_rgb = contour_cfg.get(i, (None, None))
        # Use min_island_px=14 on oneup to wipe the 4 floating un-outlined sparkle specks!
        min_isl = 14 if i == 4 else 8
        spr = fit_opaque_sprite(
            crop,
            pad,
            pad,
            alpha_cutoff=135,
            sel_out=True,
            clean_mode="magenta",
            min_island_px=min_isl,
            outer_contour_lum=c_lum,
            outer_contour_rgb=c_rgb,
        )
        if i == 10:
            spr = despill_cyan_halo(spr)
        dx = (cw - spr.width) // 2
        dy = (ch - spr.height) // 2
        sheet.paste(spr, (i * cw + dx, dy), spr)

    out_path = SPR_DIR / "items.png"
    sheet.save(out_path, optimize=True)
    return out_path


# ---------------------------------------------------------------------------
# Sheet 3: held-weapons.png (420x60 — 7x1 of 60x60, grip STRICTLY at (12, 48))
# ---------------------------------------------------------------------------

def measure_diagonal_grip(img: Image.Image, t_grip: float) -> tuple[float, float]:
    """
    Find the exact (gx, gy) handle grip center along a 45-degree bottom-left -> top-right weapon.
    Projects opaque pixels onto the 45-deg axis s = x + (h - 1 - y) and takes the median
    coordinate of opaque pixels inside [t_grip - 0.04, t_grip + 0.04].
    """
    w, h = img.size
    px = img.load()
    pts: list[tuple[int, int, int]] = []
    for y in range(h):
        for x in range(w):
            if px[x, y][3] > 0:
                s = x + (h - 1 - y)
                pts.append((s, x, y))
    if not pts:
        return w * 0.2, h * 0.8
    s_min = min(p[0] for p in pts)
    s_max = max(p[0] for p in pts)
    span = max(1, s_max - s_min)
    lo = s_min + span * max(0.0, t_grip - 0.04)
    hi = s_min + span * min(1.0, t_grip + 0.04)
    band = [(x, y) for s, x, y in pts if lo <= s <= hi]
    if not band:
        target = s_min + span * t_grip
        band = sorted([(abs(s - target), x, y) for s, x, y in pts])[:12]
        xs = sorted(p[1] for p in band)
        ys = sorted(p[2] for p in band)
    else:
        xs = sorted(p[0] for p in band)
        ys = sorted(p[1] for p in band)
    return float(xs[len(xs) // 2]), float(ys[len(ys) // 2])


def despill_cyan_halo(img: Image.Image) -> Image.Image:
    """Turn lavender magenta-blended neon halo around electric-cyan ubahn_baton into pure crisp cyan."""
    out = img.copy()
    w, h = out.size
    px = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            # Bright electric blue/lavender pixel where red leaked from #FF00FF
            if b > 140 and r > 90 and b > g and r > g - 20 and b - r < 110:
                nr = max(0, int(g * 0.48))
                ng = min(255, int(g + (r - nr) * 0.55))
                px[x, y] = (nr, ng, b, a)
    return out


def build_held_weapons(src_dirs: Sequence[Path]) -> tuple[Path, list[tuple[int, int]]]:
    src = Image.open(find_source("sheet_held_weapons", src_dirs))
    keyed = key_chroma_sheet(src, mode="magenta")
    cells = extract_cc_grid(keyed, cols=4, rows=2, min_island=12)

    # (name, cell_idx, desired_box, t_grip along bottom-left->top-right shaft, contour_lum, contour_rgb)
    weapon_specs = [
        ("cone_bat",     0, 52, 0.17, 150, (68, 36, 22)),
        ("lead_pipe",    1, 54, 0.16, 145, (42, 48, 64)),
        ("kunai",        2, 42, 0.25, 138, (42, 48, 66)),  # grips crimson wrap above iron pommel ring!
        ("club_mate",    3, 46, 0.17, None, None),         # grips bottle neck cleanly above cap!
        ("ubahn_baton",  4, 56, 0.14, 165, (24, 54, 82)),  # lanyard trimmed -> full ~52px neon baton!
        ("hero_sword",   5, 54, 0.17, 136, (40, 52, 78)),  # crisp blue-steel blade contour
        ("buster_blade", 6, 60, 0.12, 138, (38, 44, 62)),  # full ~62-63px greatsword diagonal!
    ]

    cw, ch = 60, 60
    grip_x, grip_y = 12, 48
    sheet = Image.new("RGBA", (7 * cw, ch), (0, 0, 0, 0))
    verified_grips: list[tuple[int, int]] = []

    for idx, (wname, cell_i, target_box, t_grip, c_lum, c_rgb) in enumerate(weapon_specs):
        crop = cells[cell_i]
        if wname == "ubahn_baton":
            crop = trim_baton_lanyard(despill_cyan_halo(crop))
        # Measure grip ratio on full-res source first for exact scale safety calculation
        gx_src, gy_src = measure_diagonal_grip(crop, t_grip)

        # Compute max safe scale so placing (gx_src * s, gy_src * s) at (12, 48) NEVER clips!
        # Reserve 1px border if adding outer contour
        margin = 1 if c_lum is not None else 0
        base_scale = min((target_box - margin * 2) / crop.width, (target_box - margin * 2) / crop.height)
        safe_limits = [base_scale]
        if gx_src > 1:
            safe_limits.append((grip_x - margin - 0.5) / gx_src)
        if crop.width - gx_src > 1:
            safe_limits.append((cw - margin - 1 - grip_x) / (crop.width - gx_src))
        if gy_src > 1:
            safe_limits.append((grip_y - margin - 0.5) / gy_src)
        if crop.height - gy_src > 1:
            safe_limits.append((ch - margin - 1 - grip_y) / (crop.height - gy_src))
        scale = min(safe_limits)

        spr = fit_opaque_sprite(
            crop,
            cw - 1,
            ch - 1,
            scale_override=scale,
            alpha_cutoff=140,
            sel_out=True,
            clean_mode="magenta",
            min_island_px=9,
            outer_contour_lum=c_lum,
            outer_contour_rgb=c_rgb,
        )
        if wname == "ubahn_baton":
            spr = despill_cyan_halo(spr)
        # Re-measure exact grip pixel on final downscaled sprite!
        gx, gy = measure_diagonal_grip(spr, t_grip)
        dx = int(round(grip_x - gx))
        dy = int(round(grip_y - gy))
        dx = max(0, min(cw - spr.width, dx))
        dy = max(0, min(ch - spr.height, dy))

        cell = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        cell.paste(spr, (dx, dy), spr)
        sheet.paste(cell, (idx * cw, 0))
        verified_grips.append((int(round(dx + gx)), int(round(dy + gy))))

    out_path = SPR_DIR / "held-weapons.png"
    sheet.save(out_path, optimize=True)
    return out_path, verified_grips


# ---------------------------------------------------------------------------
# Sheet 4: fx.png (432x360 — 6x5 of 72x72, frames 0..29)
# ---------------------------------------------------------------------------

def place_centered_glow(crop: Image.Image, cw: int, ch: int, scale: float) -> Image.Image:
    cell = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    if crop.width <= 1 and crop.height <= 1:
        return cell
    nw = max(1, min(cw - 2, int(round(crop.width * scale))))
    nh = max(1, min(ch - 2, int(round(crop.height * scale))))
    spr = resize_premultiplied_glow(crop, nw, nh)
    cell.paste(spr, ((cw - nw) // 2, (ch - nh) // 2), spr)
    return cell


def neutralize_white_slash(img: Image.Image) -> Image.Image:
    """Keep slash_arc bright crisp white-silver so Phaser setTint(slashColor) pops vividly."""
    out = img.copy()
    w, h = out.size
    px = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            hi = max(r, g, b)
            # Lift slightly cool-blue crescent toward luminous bright silver-white
            nr = min(255, int(r * 0.45 + hi * 0.55 + 18))
            ng = min(255, int(g * 0.45 + hi * 0.55 + 18))
            nb = min(255, int(b * 0.45 + hi * 0.55 + 22))
            px[x, y] = (nr, ng, nb, a)
    return out


def build_fx(src_dirs: Sequence[Path]) -> Path:
    combat_cells = extract_fx_black_grid(Image.open(find_source("sheet_fx_combat", src_dirs)), 4, 2, gamma=0.72, floor=8)
    specials_cells = extract_fx_black_grid(Image.open(find_source("sheet_fx_specials", src_dirs)), 4, 2, gamma=0.72, floor=8)
    beams_cells = extract_fx_black_grid(Image.open(find_source("sheet_fx_beams", src_dirs)), 4, 2, gamma=0.72, floor=8)

    smoke_keyed = key_chroma_sheet(Image.open(find_source("sheet_fx_smoke_debris", src_dirs)), mode="magenta")
    smoke_cells = extract_cc_grid(smoke_keyed, cols=4, rows=2, min_island=10)

    cw, ch = 72, 72
    frames: list[Image.Image] = [Image.new("RGBA", (cw, ch), (0, 0, 0, 0)) for _ in range(30)]

    # Helper: unified scale for a group of expanding glow frames so relative growth stays smooth!
    def unified_scale(crops: Sequence[Image.Image], max_dim: int = 68) -> float:
        max_w = max(c.width for c in crops)
        max_h = max(c.height for c in crops)
        return min(max_dim / max(1, max_w), max_dim / max(1, max_h))

    # 0..2: hit_light (expanding amber-white sparks)
    s_light = unified_scale(combat_cells[0:3], 66)
    for i in range(3):
        frames[i] = place_centered_glow(combat_cells[i], cw, ch, s_light)

    # 3..6: hit_heavy (expanding crimson-gold POW starburst)
    s_heavy = unified_scale(combat_cells[4:8], 68)
    for i in range(4):
        frames[3 + i] = place_centered_glow(combat_cells[4 + i], cw, ch, s_heavy)

    # 7..10: smoke (opaque billowing ninja smoke on magenta)
    s_smoke = unified_scale(smoke_cells[0:4], 68)
    for i in range(4):
        spr = fit_opaque_sprite(
            smoke_cells[i], 68, 68, scale_override=s_smoke, alpha_cutoff=135, sel_out=True, clean_mode="magenta", min_island_px=6
        )
        cell = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        cell.paste(spr, ((cw - spr.width) // 2, (ch - spr.height) // 2), spr)
        frames[7 + i] = cell

    # 11..14: star_burst (Danny glam rockstar sparkles)
    s_star = unified_scale(specials_cells[0:4], 68)
    for i in range(4):
        frames[11 + i] = place_centered_glow(specials_cells[i], cw, ch, s_star)

    # 15..18: rage_ring (Arin Grump Rage flame ring)
    s_rage = unified_scale(specials_cells[4:8], 68)
    for i in range(4):
        frames[15 + i] = place_centered_glow(specials_cells[4 + i], cw, ch, s_rage)

    # 19..20: death_glare (horizontal crimson laser segments with soft 10px L/R edge alpha feather!)
    for idx_in_pair, src_idx in enumerate((0, 1)):
        crop = beams_cells[src_idx]
        target_h = 30 if idx_in_pair == 0 else 48
        scale_h = min(target_h / max(1, crop.height), (ch - 4) / max(1, crop.height))
        nh = max(8, int(round(crop.height * scale_h)))
        spr = resize_premultiplied_glow(crop, cw, nh)
        cell = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        cell.paste(spr, (0, (ch - nh) // 2), spr)
        frames[19 + idx_in_pair] = feather_edge_alpha(cell, horiz_px=10, vert_px=0)

    # 21..23: swap_warp (vertical electric-cyan warp columns with soft 12px T/B edge alpha feather!)
    warp_crops = [beams_cells[2], beams_cells[3], beams_cells[4]]
    s_warp_w = min(40 / max(1, warp_crops[0].width), 1.0)
    for i, crop in enumerate(warp_crops):
        nw = max(8, min(cw - 4, int(round(crop.width * s_warp_w))))
        spr = resize_premultiplied_glow(crop, nw, ch)
        cell = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        cell.paste(spr, ((cw - nw) // 2, 0), spr)
        frames[21 + i] = feather_edge_alpha(cell, horiz_px=0, vert_px=12)

    # 24: slash_arc (crisp sweeping bright white-silver crescent from sheet_fx_beams[5]!)
    slash_crop = neutralize_white_slash(beams_cells[5])
    s_slash = min(66 / max(1, slash_crop.width), 66 / max(1, slash_crop.height))
    frames[24] = place_centered_glow(slash_crop, cw, ch, s_slash)

    # 25..27: wood, glass, crystal shatter bursts (from sheet_fx_smoke_debris row 1)
    for offset, src_i in enumerate((4, 5, 6)):
        spr = fit_opaque_sprite(
            smoke_cells[src_i], 68, 68, alpha_cutoff=130, sel_out=True, clean_mode="magenta", min_island_px=6
        )
        cell = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        cell.paste(spr, ((cw - spr.width) // 2, (ch - spr.height) // 2), spr)
        frames[25 + offset] = cell

    # 28: dust_puff (ground stomp landing dust plume)
    dust_spr = fit_opaque_sprite(
        smoke_cells[7], 68, 52, alpha_cutoff=135, sel_out=True, clean_mode="magenta", min_island_px=6
    )
    dust_cell = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    dust_cell.paste(dust_spr, ((cw - dust_spr.width) // 2, min(ch - dust_spr.height - 2, 58 - dust_spr.height)), dust_spr)
    frames[28] = dust_cell

    # 29: shock_ring (expanding kinetic white-gold impact ring from sheet_fx_beams[6])
    ring_crop = beams_cells[6]
    s_ring = min(68 / max(1, ring_crop.width), 64 / max(1, ring_crop.height))
    frames[29] = place_centered_glow(ring_crop, cw, ch, s_ring)

    # Pack 6x5 = 432x360
    sheet = Image.new("RGBA", (6 * cw, 5 * ch), (0, 0, 0, 0))
    for i, fr in enumerate(frames):
        sheet.paste(fr, ((i % 6) * cw, (i // 6) * ch))

    out_path = SPR_DIR / "fx.png"
    sheet.save(out_path, optimize=True)
    return out_path


# ---------------------------------------------------------------------------
# Sheets 5 & 6: seagull.png (144x36, 3x1) & corvid.png (192x36, 4x1)
# ---------------------------------------------------------------------------

def measure_head_y(img: Image.Image) -> float:
    """Estimate vertical center of the bird's beak/head (rightmost 15% opaque pixels)."""
    w, h = img.size
    px = img.load()
    x_start = int(w * 0.82)
    ys = [y for y in range(h) for x in range(x_start, w) if px[x, y][3] > 0]
    if not ys:
        return h * 0.5
    ys.sort()
    return float(ys[len(ys) // 2])


def build_birds(src_dirs: Sequence[Path]) -> tuple[Path, Path]:
    src = Image.open(find_source("sheet_birds", src_dirs))
    keyed = key_chroma_sheet(src, mode="magenta")
    cells = extract_cc_grid(keyed, cols=4, rows=2, min_island=14)

    cw, ch = 48, 36

    # --- Seagull (3x1 = 144x36): row 0 cells 0, 1, 2 (wings up, mid, down) ---
    # Add crisp cool-slate 1px outer contour so bright white wings pop on bright skies & roads!
    gull_crops = cells[0:3]
    gull_scale = min(41 / max(c.width for c in gull_crops), 29 / max(c.height for c in gull_crops))
    gull_sheet = Image.new("RGBA", (3 * cw, ch), (0, 0, 0, 0))
    for i, crop in enumerate(gull_crops):
        spr = fit_opaque_sprite(
            crop,
            45,
            34,
            scale_override=gull_scale,
            alpha_cutoff=140,
            sel_out=True,
            clean_mode="magenta",
            min_island_px=8,
            outer_contour_lum=125,
            outer_contour_rgb=(50, 62, 86),
        )
        head_y = measure_head_y(spr)
        dx = (cw - spr.width) // 2
        dy = int(round(19.0 - head_y))
        dy = max(1, min(ch - spr.height - 1, dy))
        gull_sheet.paste(spr, (i * cw + dx, dy), spr)
    gull_path = SPR_DIR / "seagull.png"
    gull_sheet.save(gull_path, optimize=True)

    # --- Berlin Raven / Corvid (4x1 = 192x36): row 1 cells 4..7 ---
    perch_crops = cells[4:6]
    fly_crops = cells[6:8]
    perch_scale = min(42 / max(c.width for c in perch_crops), 33 / max(c.height for c in perch_crops))
    fly_scale = min(44 / max(c.width for c in fly_crops), 30 / max(c.height for c in fly_crops))

    corvid_sheet = Image.new("RGBA", (4 * cw, ch), (0, 0, 0, 0))
    for i, crop in enumerate(perch_crops):
        spr = fit_opaque_sprite(
            crop, 44, 34, scale_override=perch_scale, alpha_cutoff=140, sel_out=True, clean_mode="magenta", min_island_px=8
        )
        spr = apply_dark_rim_lift(spr, rim_rgb=(116, 102, 186), blend=0.52)
        dx = (cw - spr.width) // 2
        dy = max(1, 34 - spr.height)
        corvid_sheet.paste(spr, (i * cw + dx, dy), spr)
    for i, crop in enumerate(fly_crops):
        spr = fit_opaque_sprite(
            crop, 45, 32, scale_override=fly_scale, alpha_cutoff=140, sel_out=True, clean_mode="magenta", min_island_px=8
        )
        spr = apply_dark_rim_lift(spr, rim_rgb=(116, 102, 186), blend=0.52)
        head_y = measure_head_y(spr)
        dx = (cw - spr.width) // 2
        dy = int(round(18.0 - head_y))
        dy = max(1, min(ch - spr.height - 1, dy))
        corvid_sheet.paste(spr, ((2 + i) * cw + dx, dy), spr)

    corvid_path = SPR_DIR / "corvid.png"
    corvid_sheet.save(corvid_path, optimize=True)
    return gull_path, corvid_path


# ---------------------------------------------------------------------------
# Sheets 7 & 8: corvid-fx.png (144x36, 4x1) & go-arrow.png (192x48, 2x1)
# ---------------------------------------------------------------------------

def build_corvid_fx_and_go_arrow(src_dirs: Sequence[Path]) -> tuple[Path, Path]:
    src = Image.open(find_source("sheet_corvid_fx_go", src_dirs))
    sw, sh = src.size
    split_y = int(sh * 0.49)

    # Top half: 4 corvid-fx icons on #00FF00 using glow-preserving green un-matting!
    # min_island=42 drops distant tiny green-matted dust specks so feathers & wing bursts fill cells cleanly!
    top_band = src.crop((0, 0, sw, split_y))
    top_keyed = key_chroma_sheet(top_band, mode="green", soft_glow_despill=True, clear_holes=True)
    fx_crops = extract_cc_grid(top_keyed, cols=4, rows=1, min_island=42, alpha_thresh=24)

    cfx_cw, cfx_ch = 36, 36
    cfx_sheet = Image.new("RGBA", (4 * cfx_cw, cfx_ch), (0, 0, 0, 0))
    cfx_targets = [32, 32, 28, 34]
    for i, (crop, target) in enumerate(zip(fx_crops, cfx_targets)):
        s = min(target / max(1, crop.width), target / max(1, crop.height))
        nw = max(1, min(cfx_cw - 2, int(round(crop.width * s))))
        nh = max(1, min(cfx_ch - 2, int(round(crop.height * s))))
        spr = resize_premultiplied_glow(crop, nw, nh)
        spr = remove_final_green_fringe(spr)
        cfx_sheet.paste(spr, (i * cfx_cw + (cfx_cw - nw) // 2, (cfx_ch - nh) // 2), spr)
    corvid_fx_path = SPR_DIR / "corvid-fx.png"
    cfx_sheet.save(corvid_fx_path, optimize=True)

    # Bottom half: 2 wide metallic arcade GO >>> arrows on #00FF00 (crisp 3-ring despill + sel-out!)
    bot_band = src.crop((0, split_y, sw, sh))
    bot_keyed = key_chroma_sheet(bot_band, mode="green", soft_glow_despill=False, clear_holes=False)
    go_crops = extract_cc_grid(bot_keyed, cols=2, rows=1, min_island=40, alpha_thresh=20)

    go_cw, go_ch = 96, 48
    go_scale = min(92 / max(c.width for c in go_crops), 44 / max(c.height for c in go_crops))
    go_sheet = Image.new("RGBA", (2 * go_cw, go_ch), (0, 0, 0, 0))
    for i, crop in enumerate(go_crops):
        spr = fit_opaque_sprite(crop, 92, 44, scale_override=go_scale, alpha_cutoff=150, sel_out=True, clean_mode="green")
        dx = (go_cw - spr.width) // 2
        dy = (go_ch - spr.height) // 2
        go_sheet.paste(spr, (i * go_cw + dx, dy), spr)
    go_path = SPR_DIR / "go-arrow.png"
    go_sheet.save(go_path, optimize=True)

    return corvid_fx_path, go_path


# ---------------------------------------------------------------------------
# Quality Audit & Visual Montage Helper
# ---------------------------------------------------------------------------

def measure_fringe_ratio(img: Image.Image, mode: str = "magenta") -> tuple[int, int, float]:
    w, h = img.size
    px = img.load()
    border_n = 0
    fringe_n = 0
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a < 128:
                continue
            touches = (
                x == 0 or x == w - 1 or y == 0 or y == h - 1
                or px[x - 1, y][3] < 128
                or px[x + 1, y][3] < 128
                or px[x, y - 1][3] < 128
                or px[x, y + 1][3] < 128
            )
            if not touches:
                continue
            border_n += 1
            if mode == "magenta" and (r - g) > 25 and (b - g) > 25:
                fringe_n += 1
            elif mode == "green" and g > max(r, b) + 25:
                fringe_n += 1
    pct = (100.0 * fringe_n / border_n) if border_n else 0.0
    return border_n, fringe_n, pct


def build_qa_montage(paths: dict[str, Path], verified_grips: list[tuple[int, int]], out_path: Path) -> None:
    """Create a 2x-zoomed dark-and-checker QA preview sheet with footlines & grip crosshairs."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    # Build dark midnight-slate backdrop matching Glasgow/Berlin night stages
    W, H = 1280, 920
    canvas = Image.new("RGBA", (W, H), (22, 24, 38, 255))
    draw = ImageDraw.Draw(canvas)

    # Subtle checkerboard in lower right for alpha verification
    def draw_checker(x0: int, y0: int, w: int, h: int, tile: int = 8) -> None:
        for yy in range(y0, y0 + h, tile):
            for xx in range(x0, x0 + w, tile):
                light = ((xx // tile) + (yy // tile)) % 2 == 0
                c = (38, 42, 60, 255) if light else (26, 29, 44, 255)
                draw.rectangle([xx, yy, min(x0 + w - 1, xx + tile - 1), min(y0 + h - 1, yy + tile - 1)], fill=c)

    # 1. Props (1224x96 @ 1x) + footAnchorY=88 red guide line
    draw.text((12, 8), "PROPS (1224x96, 17x1 of 72x96, footAnchorY=88)", fill=(250, 204, 21))
    draw_checker(12, 24, 1224, 96)
    props = Image.open(paths["props"])
    canvas.alpha_composite(props, (12, 24))
    draw.line([(12, 24 + 88), (12 + 1224, 24 + 88)], fill=(255, 70, 90, 180))
    for i in range(18):
        draw.line([(12 + i * 72, 24), (12 + i * 72, 24 + 96)], fill=(90, 100, 140, 90))

    # 2. Items (468x36 @ 2x -> 936x72)
    draw.text((12, 132), "ITEMS (468x36 -> 2x preview, 13x1 of 36x36)", fill=(250, 204, 21))
    draw_checker(12, 148, 936, 72)
    items = Image.open(paths["items"])
    items2 = items.resize((items.width * 2, items.height * 2), Image.Resampling.NEAREST)
    canvas.alpha_composite(items2, (12, 148))
    for i in range(14):
        draw.line([(12 + i * 72, 148), (12 + i * 72, 148 + 72)], fill=(90, 100, 140, 90))

    # 3. Held Weapons (420x60 @ 2x -> 840x120) with cyan grip crosshair at (12, 48) -> (24, 96)!
    draw.text((12, 232), "HELD WEAPONS (420x60 -> 2x preview, 7x1 of 60x60, GREEN CROSSHAIR = (12,48) GRIP)", fill=(250, 204, 21))
    draw_checker(12, 248, 840, 120)
    hw = Image.open(paths["held_weapons"])
    hw2 = hw.resize((hw.width * 2, hw.height * 2), Image.Resampling.NEAREST)
    canvas.alpha_composite(hw2, (12, 248))
    for i in range(7):
        ox = 12 + i * 120
        draw.line([(ox, 248), (ox, 248 + 120)], fill=(90, 100, 140, 90))
        gx, gy = ox + 12 * 2, 248 + 48 * 2
        draw.line([(gx - 10, gy), (gx + 10, gy)], fill=(0, 255, 136, 255), width=2)
        draw.line([(gx, gy - 10), (gx, gy + 10)], fill=(0, 255, 136, 255), width=2)

    # 4. Seagull (144x36 @ 2x), Corvid (192x36 @ 2x), Corvid FX (144x36 @ 2x), GO Arrow (192x48 @ 2x)
    draw.text((12, 380), "SEAGULL (3x1 48x36 @2x) | CORVID (4x1 48x36 @2x) | CORVID-FX (4x1 36x36 @2x)", fill=(250, 204, 21))
    xcur = 12
    for key in ("seagull", "corvid", "corvid_fx"):
        im = Image.open(paths[key])
        im2 = im.resize((im.width * 2, im.height * 2), Image.Resampling.NEAREST)
        draw_checker(xcur, 396, im2.width, im2.height)
        canvas.alpha_composite(im2, (xcur, 396))
        xcur += im2.width + 24

    draw.text((876, 232), "GO-ARROW (192x48 -> 2x)", fill=(250, 204, 21))
    go = Image.open(paths["go_arrow"])
    go2 = go.resize((go.width * 2, go.height * 2), Image.Resampling.NEAREST)
    draw_checker(876, 256, go2.width, go2.height)
    canvas.alpha_composite(go2, (876, 256))

    # 5. FX Sheet (432x360 @ 1x on dark AND light strip comparison!)
    draw.text((12, 484), "FX.PNG (432x360, 6x5 of 72x72, frames 0..29 on dark night bg)", fill=(250, 204, 21))
    fx = Image.open(paths["fx"])
    draw_checker(12, 502, fx.width, fx.height)
    canvas.alpha_composite(fx, (12, 502))
    for c in range(7):
        draw.line([(12 + c * 72, 502), (12 + c * 72, 502 + 360)], fill=(80, 90, 120, 80))
    for r in range(6):
        draw.line([(12, 502 + r * 72), (12 + 432, 502 + r * 72)], fill=(80, 90, 120, 80))

    # Second FX view over a brighter mid-tone stage surface to prove zero black boxes!
    draw.text((470, 484), "FX.PNG OVER MID-TONE STAGE SURFACE (proves zero black-box matting!)", fill=(250, 204, 21))
    draw.rectangle([470, 502, 470 + 432, 502 + 360], fill=(104, 118, 148, 255))
    canvas.alpha_composite(fx, (470, 502))

    # Also test corvid-fx over bright sky/mid-tone surface!
    draw.text((926, 484), "CORVID-FX & BIRDS ON MID-TONE", fill=(250, 204, 21))
    draw.rectangle([926, 502, 1264, 700], fill=(116, 134, 162, 255))
    cfx = Image.open(paths["corvid_fx"])
    canvas.alpha_composite(cfx.resize((cfx.width * 2, cfx.height * 2), Image.Resampling.NEAREST), (936, 516))
    cv = Image.open(paths["corvid"])
    canvas.alpha_composite(cv.resize((int(cv.width * 1.5), int(cv.height * 1.5)), Image.Resampling.NEAREST), (936, 610))

    canvas.save(out_path, optimize=True)


def main() -> None:
    parser = argparse.ArgumentParser(description="Extract modern-retro 32-bit world sprite sheets.")
    parser.add_argument("--src-dir", type=Path, default=None, help="Optional primary directory for AI source sheets")
    parser.add_argument("--no-qa", action="store_true", help="Skip generating QA preview montage")
    args = parser.parse_args()

    src_dirs = ([args.src_dir] if args.src_dir else []) + DEFAULT_SRC_DIRS

    props_path = build_props(src_dirs)
    items_path = build_items(src_dirs)
    hw_path, grips = build_held_weapons(src_dirs)
    fx_path = build_fx(src_dirs)
    gull_path, corvid_path = build_birds(src_dirs)
    corvid_fx_path, go_path = build_corvid_fx_and_go_arrow(src_dirs)

    outputs = {
        "props": (props_path, (1224, 96), "magenta"),
        "items": (items_path, (468, 36), "magenta"),
        "held_weapons": (hw_path, (420, 60), "magenta"),
        "fx": (fx_path, (432, 360), "magenta"),
        "seagull": (gull_path, (144, 36), "magenta"),
        "corvid": (corvid_path, (192, 36), "magenta"),
        "corvid_fx": (corvid_fx_path, (144, 36), "green"),
        "go_arrow": (go_path, (192, 48), "green"),
    }

    print("=== World Assets Extraction Report ===")
    for name, (path, expected_size, fringe_mode) in outputs.items():
        im = Image.open(path)
        assert im.size == expected_size, f"{name}: got {im.size}, expected {expected_size}"
        assert im.mode == "RGBA", f"{name}: got mode {im.mode}, expected RGBA"
        if name == "fx":
            # Measure magenta-fringe ONLY on the magenta-keyed cells (7..10 smoke, 25..28 debris/dust),
            # since frames 11..14 intentionally feature Danny's glowing hot-magenta glam stars!
            b_tot = f_tot = 0
            for idx in (7, 8, 9, 10, 25, 26, 27, 28):
                cx = (idx % 6) * 72
                cy = (idx // 6) * 72
                bn, fn, _ = measure_fringe_ratio(im.crop((cx, cy, cx + 72, cy + 72)), mode="magenta")
                b_tot += bn
                f_tot += fn
            border_n, fringe_n = b_tot, f_tot
            pct = (100.0 * fringe_n / border_n) if border_n else 0.0
        else:
            border_n, fringe_n, pct = measure_fringe_ratio(im, mode=fringe_mode)
        extra = f" | grips={grips}" if name == "held_weapons" else ""
        print(
            f"  {path.name:18s} {im.size[0]:4d}x{im.size[1]:<3d} RGBA "
            f"| {path.stat().st_size:6d} B | {fringe_mode}-fringe: {fringe_n}/{border_n} ({pct:.2f}%){extra}"
        )

    if not args.no_qa:
        build_qa_montage({k: v[0] for k, v in outputs.items()}, grips, QA_OUT_PATH)
        print(f"  QA preview montage -> {QA_OUT_PATH}")


if __name__ == "__main__":
    main()
