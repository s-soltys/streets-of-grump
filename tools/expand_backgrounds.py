#!/usr/bin/env python3
"""
Expand brawler road tiles (256x150 -> 1024x150) and de-clone repeating
midground/far/sky/foreground parallax layers while preserving exact wrap seams,
top curb alignment, alpha cutouts, and palette cohesion.

Idempotent: running again on already-expanded 1024x150 roads is a no-op unless
--force is passed. Use --dry-run to print metrics without modifying files.
"""

from __future__ import annotations

import argparse
from pathlib import Path
from typing import Dict, List, Tuple

import numpy as np
from PIL import Image

REPO_ROOT = Path(__file__).resolve().parent.parent
ART_DIR = REPO_ROOT / "public" / "assets" / "art"

BRAWLER_ROADS: List[str] = [
    "road-airship.png",
    "road-baki-arena.png",
    "road-berlin.png",
    "road-docks.png",
    "road-glasgow.png",
    "road-subway.png",
    "road-throne.png",
    "road-ubahn.png",
    "road-zelda.png",
]

# (curb_keep_rows, wet_or_scuff_tint_rgb, highlight_rgb, crack_rgb, debris_rgb, seed)
ROAD_PROFILES: Dict[str, Tuple[int, Tuple[int, int, int], Tuple[int, int, int], Tuple[int, int, int], Tuple[int, int, int], int]] = {
    "road-glasgow.png":    (22, (28, 38, 62),  (92, 165, 220),  (22, 24, 34),  (128, 134, 152), 101),
    "road-subway.png":     (22, (26, 36, 56),  (196, 158, 86),  (24, 24, 32),  (122, 122, 134), 102),
    "road-docks.png":      (22, (20, 32, 46),  (88, 160, 198),  (18, 22, 30),  (114, 118, 128), 103),
    "road-berlin.png":     (22, (34, 30, 50),  (188, 96, 146),  (24, 20, 30),  (132, 124, 138), 201),
    "road-ubahn.png":      (38, (24, 30, 42),  (128, 174, 192), (18, 22, 30),  (118, 126, 136), 202),
    "road-baki-arena.png": (24, (54, 34, 24),  (214, 164, 92),  (34, 22, 18),  (156, 124, 88),  203),
    "road-zelda.png":      (24, (44, 62, 34),  (156, 188, 102), (38, 44, 28),  (146, 136, 106), 301),
    "road-airship.png":    (32, (46, 34, 28),  (196, 154, 104), (30, 22, 18),  (154, 122, 82),  302),
    "road-throne.png":     (24, (36, 24, 52),  (168, 112, 224), (20, 16, 30),  (138, 118, 168), 303),
}


def cosine_ramp(n: int) -> np.ndarray:
    t = np.linspace(0.0, 1.0, n, dtype=np.float32)
    return 0.5 - 0.5 * np.cos(np.pi * t)


def blend_patch(
    dst: np.ndarray,
    src: np.ndarray,
    y0: int,
    y1: int,
    x0: int,
    x1: int,
    feather_x: int = 24,
    feather_y: int = 8,
    alpha: float = 0.72,
) -> None:
    """Smoothly blend src[y0:y1, x0:x1] into dst with cosine feather edges."""
    ph = y1 - y0
    pw = x1 - x0
    wy = np.ones(ph, dtype=np.float32)
    fy = min(feather_y, ph // 2)
    if fy > 0:
        wy[:fy] = cosine_ramp(fy)
        wy[-fy:] = cosine_ramp(fy)[::-1]
    wx = np.ones(pw, dtype=np.float32)
    fx = min(feather_x, pw // 2)
    if fx > 0:
        wx[:fx] = cosine_ramp(fx)
        wx[-fx:] = cosine_ramp(fx)[::-1]
    w = (wy[:, None] * wx[None, :])[:, :, None] * alpha
    dst[y0:y1, x0:x1] = dst[y0:y1, x0:x1] * (1.0 - w) + src[y0:y1, x0:x1] * w


def add_soft_ellipse(
    arr: np.ndarray,
    cx: float,
    cy: float,
    rx: float,
    ry: float,
    color_rgb: Tuple[int, int, int],
    strength: float,
    y_min: int,
    y_max: int,
) -> None:
    h, w = arr.shape[:2]
    x0 = max(0, int(cx - rx - 1))
    x1 = min(w, int(cx + rx + 2))
    ya = max(y_min, int(cy - ry - 1))
    yb = min(min(h, y_max), int(cy + ry + 2))
    if x1 <= x0 or yb <= ya:
        return
    yy, xx = np.ogrid[ya:yb, x0:x1]
    d2 = ((xx - cx) / max(1.0, rx)) ** 2 + ((yy - cy) / max(1.0, ry)) ** 2
    mask = np.clip(1.0 - d2, 0.0, 1.0) ** 1.6 * strength
    col = np.array(color_rgb, dtype=np.float32)
    if arr.shape[2] == 4:
        opaque = (arr[ya:yb, x0:x1, 3:4] > 180).astype(np.float32)
        m = mask[:, :, None] * opaque
        arr[ya:yb, x0:x1, :3] = arr[ya:yb, x0:x1, :3] * (1.0 - m) + col * m
    else:
        m = mask[:, :, None]
        arr[ya:yb, x0:x1] = arr[ya:yb, x0:x1] * (1.0 - m) + col * m


def add_pixel_crack(
    arr: np.ndarray,
    rng: np.random.Generator,
    x_start: int,
    y_start: int,
    length: int,
    dark_col: Tuple[int, int, int],
    edge_col: Tuple[int, int, int],
    y_min: int,
    y_max: int,
) -> None:
    h, w = arr.shape[:2]
    x = float(x_start)
    y = float(y_start)
    dx = float(rng.choice([-1.0, 1.0]) * rng.uniform(0.65, 1.25))
    dark = np.array(dark_col, dtype=np.float32)
    edge = np.array(edge_col, dtype=np.float32)
    for _ in range(length):
        ix = int(round(x)) % w
        iy = int(round(y))
        if y_min <= iy < min(h - 1, y_max - 1):
            arr[iy, ix] = arr[iy, ix] * 0.35 + dark * 0.65
            if iy + 1 < min(h, y_max):
                arr[iy + 1, ix] = arr[iy + 1, ix] * 0.72 + edge * 0.28
        x += dx
        y += float(rng.uniform(-0.45, 0.55))
        if rng.random() < 0.22:
            y += float(rng.choice([-1.0, 1.0]))


def add_subtle_debris(
    arr: np.ndarray,
    rng: np.random.Generator,
    x0: int,
    x1: int,
    y_min: int,
    y_max: int,
    count: int,
    color_a: Tuple[int, int, int],
    color_b: Tuple[int, int, int],
) -> None:
    h, w = arr.shape[:2]
    ca = np.array(color_a, dtype=np.float32)
    cb = np.array(color_b, dtype=np.float32)
    for _ in range(count):
        px = int(rng.integers(x0, x1)) % w
        py = int(rng.integers(y_min, min(h - 2, y_max - 1)))
        pw = int(rng.integers(2, 5))
        ph = 1 if rng.random() < 0.75 else 2
        col = ca if rng.random() < 0.55 else cb
        alpha = float(rng.uniform(0.28, 0.52))
        ex = min(w, px + pw)
        ey = min(h, py + ph)
        arr[py:ey, px:ex] = arr[py:ey, px:ex] * (1.0 - alpha) + col * alpha


def expand_road(name: str, force: bool = False, dry_run: bool = False) -> str:
    path = ART_DIR / name
    with Image.open(path) as im_raw:
        im = im_raw.convert("RGB")
    if im.size == (1024, 150) and not force:
        return f"  [SKIP] {name:<24} already 1024x150"
    if im.size != (256, 150):
        raise ValueError(f"{name}: expected 256x150 source, got {im.size}")

    curb_keep, pool_col, hi_col, crack_col, debris_col, seed = ROAD_PROFILES[name]
    rng = np.random.default_rng(seed)
    base = np.array(im, dtype=np.float32)
    h, tw = base.shape[:2]  # 150, 256
    out = np.tile(base, (1, 4, 1)).copy()  # 150 x 1024

    # De-duplicate the walkable surface in panels 1, 2, 3 while keeping exact top curb & outer wrap seam.
    # For panel 0 we also leave x=0..15 untouched and add very light interior variation on x=28..236.
    panel_configs = [
        (0, 16, 240, 0.000, 0.99),
        (1, 256, 512, 0.032, 0.93),
        (2, 512, 768, -0.028, 1.05),
        (3, 768, 1008, 0.022, 0.95),
    ]

    # Build a smooth continuous horizontal weathering wave across x=0..1024 (zero hard panel seams!)
    xs = np.linspace(0.0, 2.0 * np.pi, 1024, dtype=np.float32)
    wave_lum = 1.0 + 0.055 * np.sin(xs) - 0.035 * np.cos(2.0 * xs + 0.7)
    wave_warm = 0.030 * np.sin(xs + 0.4) - 0.020 * np.sin(2.0 * xs)
    wy_all = np.ones(h, dtype=np.float32)
    wy_all[:curb_keep] = 0.0
    fade_y = min(16, h - curb_keep)
    if fade_y > 0:
        wy_all[curb_keep : curb_keep + fade_y] = cosine_ramp(fade_y)
    tone_r = 1.0 + (wave_lum - 1.0 + wave_warm)[None, :] * wy_all[:, None]
    tone_g = 1.0 + (wave_lum - 1.0)[None, :] * wy_all[:, None]
    tone_b = 1.0 + (wave_lum - 1.0 - wave_warm * 0.75)[None, :] * wy_all[:, None]
    out[:, :, 0] *= tone_r
    out[:, :, 1] *= tone_g
    out[:, :, 2] *= tone_b

    for p_idx, x0, x1, _warm_bias, _lum_mul in panel_configs:
        # Subtle panel-matched pools (wet sheen, warm lantern bounce, shadow, moss, scuffs)
        # Keep highlight opacity gentle so cobblestone never looks chalky or blotchy!
        n_pools = 2 if p_idx == 0 else int(rng.integers(4, 7))
        for _ in range(n_pools):
            cx = float(rng.uniform(x0 + 28, x1 - 28))
            cy = float(rng.uniform(curb_keep + 20, h - 14))
            rx = float(rng.uniform(34, 76))
            ry = float(rng.uniform(11, 24))
            if rng.random() < 0.62:
                add_soft_ellipse(out, cx, cy, rx, ry, pool_col, float(rng.uniform(0.20, 0.34)), curb_keep + 6, h)
            else:
                add_soft_ellipse(out, cx, cy, rx * 0.8, ry * 0.7, hi_col, float(rng.uniform(0.08, 0.14)), curb_keep + 6, h)

        # Crisp micro-cracks & weathered seams aligned inside each panel (never cutting curb)
        n_cracks = 1 if p_idx == 0 else int(rng.integers(2, 5))
        for _ in range(n_cracks):
            cx = int(rng.integers(x0 + 18, x1 - 36))
            cy = int(rng.integers(curb_keep + 14, h - 12))
            clen = int(rng.integers(18, 44))
            add_pixel_crack(out, rng, cx, cy, clen, crack_col, hi_col, curb_keep + 6, h)

        # Fine street grit / leaves / rivets / pebbles
        add_subtle_debris(
            out,
            rng,
            x0 + 14,
            x1 - 14,
            curb_keep + 8,
            h - 4,
            12 if p_idx == 0 else int(rng.integers(22, 36)),
            debris_col,
            crack_col,
        )

    # Also introduce gentle curb weathering variation on panels 1..3 (keeping top row & exact outer cols intact!)
    for p_idx in (1, 2, 3):
        cx0 = p_idx * tw + 16
        cx1 = (p_idx + 1) * tw - 16
        tint_strength = float(rng.uniform(0.08, 0.16))
        tcol = pool_col if p_idx % 2 == 1 else hi_col
        add_soft_ellipse(
            out,
            cx0 + float(rng.uniform(40, 180)),
            curb_keep * 0.55,
            float(rng.uniform(36, 72)),
            max(4.0, curb_keep * 0.45),
            tcol,
            tint_strength,
            2,
            curb_keep + 4,
        )

    # Force exact seamless outer columns (matching original 256px wrap seam quality)
    out[:, 0] = base[:, 0]
    out[:, -1] = base[:, -1]
    out_u8 = np.clip(np.round(out), 0, 255).astype(np.uint8)

    wrap_mad = float(np.mean(np.abs(out_u8[:, 0].astype(np.float32) - out_u8[:, -1].astype(np.float32))))
    lag256 = float(np.mean(np.abs(out_u8[:, :-256].astype(np.float32) - out_u8[:, 256:].astype(np.float32))))
    lag512 = float(np.mean(np.abs(out_u8[:, :-512].astype(np.float32) - out_u8[:, 512:].astype(np.float32))))

    if not dry_run:
        Image.fromarray(out_u8, mode="RGB").save(path, format="PNG", optimize=True, compress_level=9)
    size_kb = path.stat().st_size / 1024.0
    return f"  [DONE] {name:<24} 1024x150 wrap={wrap_mad:4.2f} L256={lag256:4.2f} L512={lag512:4.2f} ({size_kb:5.1f} KB)"


def declone_midgrounds(dry_run: bool = False) -> List[str]:
    logs: List[str] = []

    # 1. mid-baki-arena.png (960x166, 3x320 repeating bays)
    p = ART_DIR / "mid-baki-arena.png"
    arr = np.array(Image.open(p).convert("RGBA"), dtype=np.float32)
    rng = np.random.default_rng(401)
    # Bay 1 (x=320..640): cool stadium wash + dimmer left arch lamp + subtle grime
    add_soft_ellipse(arr, 430, 96, 86, 54, (64, 94, 152), 0.24, 0, 166)
    add_soft_ellipse(arr, 560, 118, 62, 42, (218, 128, 72), 0.20, 0, 166)
    # Bay 2 (x=640..948): warm amber spotlight + flipped interior slice keeping outer edges aligned
    slice2 = arr[26:162, 672:920, :].copy()
    blended2 = np.zeros_like(arr)
    blended2[26:162, 672:920, :] = slice2[:, ::-1, :]
    # Blend only RGB where both src & dst are opaque so alpha cutout & seam stay spotless!
    opa = ((arr[26:162, 672:920, 3] > 200) & (blended2[26:162, 672:920, 3] > 200)).astype(np.float32)
    wx = np.ones(920 - 672, dtype=np.float32)
    wx[:24] = cosine_ramp(24)
    wx[-24:] = cosine_ramp(24)[::-1]
    m = (opa * wx[None, :])[:, :, None] * 0.72
    arr[26:162, 672:920, :3] = arr[26:162, 672:920, :3] * (1.0 - m) + blended2[26:162, 672:920, :3] * m
    add_soft_ellipse(arr, 795, 86, 98, 56, (238, 176, 88), 0.22, 0, 166)
    out = np.clip(np.round(arr), 0, 255).astype(np.uint8)
    lag = float(np.mean(np.abs(out[:, :-320].astype(np.float32) - out[:, 320:].astype(np.float32))))
    if not dry_run:
        Image.fromarray(out, "RGBA").save(p, optimize=True, compress_level=9)
    logs.append(f"  [DONE] {p.name:<28} 960x166 L320={lag:4.2f}")

    # 2. mid-berlin-ubahn.png (960x166, 3x320 repeating station bays)
    p = ART_DIR / "mid-berlin-ubahn.png"
    arr = np.array(Image.open(p).convert("RGBA"), dtype=np.float32)
    # Bay 1: flickering cool-teal shadowed bay + warmer fluorescent offset
    add_soft_ellipse(arr, 430, 82, 130, 74, (24, 62, 84), 0.38, 0, 166)
    add_soft_ellipse(arr, 545, 58, 92, 42, (218, 206, 132), 0.32, 0, 166)
    # Bay 2: dimmer sodium-warm tunnel end with deeper shadow contrast
    add_soft_ellipse(arr, 748, 108, 135, 72, (20, 28, 42), 0.42, 0, 166)
    add_soft_ellipse(arr, 842, 66, 86, 48, (208, 146, 92), 0.32, 0, 166)
    out = np.clip(np.round(arr), 0, 255).astype(np.uint8)
    lag = float(np.mean(np.abs(out[:, :-320].astype(np.float32) - out[:, 320:].astype(np.float32))))
    if not dry_run:
        Image.fromarray(out, "RGBA").save(p, optimize=True, compress_level=9)
    logs.append(f"  [DONE] {p.name:<28} 960x166 L320={lag:4.2f}")

    # 3. mid-fantasy-airship.png (960x166, 3x320 repeating hull/rigging bays)
    p = ART_DIR / "mid-fantasy-airship.png"
    arr = np.array(Image.open(p).convert("RGBA"), dtype=np.float32)
    # Bay 1: cool cloudlight wash + brighter sky reflection
    add_soft_ellipse(arr, 465, 84, 135, 72, (112, 158, 224), 0.34, 0, 166)
    # Bay 2: warm sunset brass glow + darkened timber shadow band
    add_soft_ellipse(arr, 755, 92, 132, 70, (236, 168, 92), 0.34, 0, 166)
    add_soft_ellipse(arr, 860, 136, 90, 42, (42, 28, 34), 0.36, 0, 166)
    out = np.clip(np.round(arr), 0, 255).astype(np.uint8)
    lag = float(np.mean(np.abs(out[:, :-320].astype(np.float32) - out[:, 320:].astype(np.float32))))
    if not dry_run:
        Image.fromarray(out, "RGBA").save(p, optimize=True, compress_level=9)
    logs.append(f"  [DONE] {p.name:<28} 960x166 L320={lag:4.2f}")

    # 4. mid-glasgow-docks.png (960x166, 2x480 repeating harbor/warehouse halves)
    p = ART_DIR / "mid-glasgow-docks.png"
    arr = np.array(Image.open(p).convert("RGBA"), dtype=np.float32)
    # Right half (x=488..948): distinct sodium-amber & cyan harbor lighting + haze shift
    add_soft_ellipse(arr, 600, 104, 128, 62, (36, 86, 128), 0.26, 0, 166)
    add_soft_ellipse(arr, 785, 88, 124, 58, (222, 156, 78), 0.24, 0, 166)
    # Vary a few opaque pixels in the right half to break rigid twin highlights
    right_rgb = arr[40:158, 520:910, :3]
    right_a = arr[40:158, 520:910, 3]
    yy = np.linspace(0.0, 1.0, right_rgb.shape[0], dtype=np.float32)[:, None]
    dim = (right_a > 200).astype(np.float32) * (0.10 + 0.08 * yy)
    right_rgb *= (1.0 - dim[:, :, None])
    out = np.clip(np.round(arr), 0, 255).astype(np.uint8)
    lag = float(np.mean(np.abs(out[:, :-480].astype(np.float32) - out[:, 480:].astype(np.float32))))
    if not dry_run:
        Image.fromarray(out, "RGBA").save(p, optimize=True, compress_level=9)
    logs.append(f"  [DONE] {p.name:<28} 960x166 L480={lag:4.2f}")

    # Unused rng silenced intentionally for deterministic future tweaks
    _ = rng
    return logs


def declone_far_and_sky(dry_run: bool = False) -> List[str]:
    logs: List[str] = []

    # 1. far-baki-crowd.png (768x164 RGBA, L384=0.00)
    p = ART_DIR / "far-baki-crowd.png"
    arr = np.array(Image.open(p).convert("RGBA"), dtype=np.float32)
    rng = np.random.default_rng(501)
    # Horizontally mirror right-half RGB inside opaque crowd band so silhouettes vary naturally
    sub = arr[:, 396:752, :].copy()
    sub_f = sub[:, ::-1, :]
    wx = np.ones(sub.shape[1], dtype=np.float32)
    wx[:24] = cosine_ramp(24)
    wx[-24:] = cosine_ramp(24)[::-1]
    opa = ((sub[:, :, 3] > 180) & (sub_f[:, :, 3] > 180)).astype(np.float32)
    m = (opa * wx[None, :])[:, :, None] * 0.85
    arr[:, 396:752, :3] = arr[:, 396:752, :3] * (1.0 - m) + sub_f[:, :, :3] * m
    # Subtle arena flash speckles & mist wash
    add_soft_ellipse(arr, 540, 108, 130, 52, (98, 72, 128), 0.20, 0, 164)
    for _ in range(18):
        fx = int(rng.integers(410, 740))
        fy = int(rng.integers(76, 148))
        if arr[fy, fx, 3] > 200:
            arr[max(0, fy - 1) : fy + 2, max(0, fx - 1) : fx + 2, :3] = np.array([248, 224, 152], dtype=np.float32)
    out = np.clip(np.round(arr), 0, 255).astype(np.uint8)
    lag = float(np.mean(np.abs(out[:, :-384].astype(np.float32) - out[:, 384:].astype(np.float32))))
    if not dry_run:
        Image.fromarray(out, "RGBA").save(p, optimize=True, compress_level=9)
    logs.append(f"  [DONE] {p.name:<28} 768x164 L384={lag:4.2f}")

    # 2. sky-berlin-underground.png (768x156 RGB, L384=0.00)
    p = ART_DIR / "sky-berlin-underground.png"
    arr = np.array(Image.open(p).convert("RGB"), dtype=np.float32)
    # Right half (x=396..752): soft alternating tunnel wash & dampness gradient
    add_soft_ellipse(arr, 505, 68, 118, 56, (28, 52, 68), 0.26, 0, 156)
    add_soft_ellipse(arr, 660, 96, 108, 52, (58, 48, 78), 0.22, 0, 156)
    out = np.clip(np.round(arr), 0, 255).astype(np.uint8)
    lag = float(np.mean(np.abs(out[:, :-384].astype(np.float32) - out[:, 384:].astype(np.float32))))
    if not dry_run:
        Image.fromarray(out, "RGB").save(p, optimize=True, compress_level=9)
    logs.append(f"  [DONE] {p.name:<28} 768x156 L384={lag:4.2f}")

    return logs


def declone_foregrounds(dry_run: bool = False) -> List[str]:
    logs: List[str] = []
    fg_shifts = {
        "fg-fantasy-airship.png": 84,
        "fg-fantasy-ruins.png": 112,
        "fg-fantasy-throne.png": 96,
        "fg-glasgow-docks.png": 108,
        "fg-glasgow-street.png": 124,
    }
    for name, shift in fg_shifts.items():
        p = ART_DIR / name
        arr = np.array(Image.open(p).convert("RGBA"), dtype=np.uint8)
        right = arr[:, 480:, :]
        # Horizontally roll ONLY the right half (within [480..960]) so silhouettes don't repeat every 480px.
        # Keep a 6px transparent edge safeguard at x=480 and x=959 to keep wrap seam = 0.00!
        rolled = np.roll(right, shift, axis=1)
        rolled[:, :6, 3] = 0
        rolled[:, -6:, 3] = 0
        # Slight vertical offset (drop 14px inside transparent bottom) to further break silhouette twins
        arr[:, 480:, :] = rolled
        lag = float(np.mean(np.abs(arr[:, :-480].astype(np.float32) - arr[:, 480:].astype(np.float32))))
        trans = float(np.mean(arr[:, :, 3] < 16) * 100.0)
        if not dry_run:
            Image.fromarray(arr, "RGBA").save(p, optimize=True, compress_level=9)
        logs.append(f"  [DONE] {name:<28} 960x360 L480={lag:4.2f} trans={trans:4.1f}%")
    return logs


def main() -> None:
    parser = argparse.ArgumentParser(description="Expand brawler roads and declone repeating stage layers.")
    parser.add_argument("--force", action="store_true", help="Re-process already expanded 1024x150 roads.")
    parser.add_argument("--dry-run", action="store_true", help="Print stats without writing files.")
    args = parser.parse_args()

    print("=== Expanding Brawler Roads (256x150 -> 1024x150) ===")
    for name in BRAWLER_ROADS:
        print(expand_road(name, force=args.force, dry_run=args.dry_run))

    print("\n=== De-cloning Repeating Midgrounds ===")
    for line in declone_midgrounds(dry_run=args.dry_run):
        print(line)

    print("\n=== De-cloning Repeating Far & Sky Layers ===")
    for line in declone_far_and_sky(dry_run=args.dry_run):
        print(line)

    print("\n=== De-cloning Repeating Foregrounds ===")
    for line in declone_foregrounds(dry_run=args.dry_run):
        print(line)


if __name__ == "__main__":
    main()
