#!/usr/bin/env python3
"""
Streets of Grump — Permanent Automated Asset & Taste Quality-Gate Harness.

Pure Python + Pillow (NO numpy!) CI quality gate enforcing every enshrined
lesson from Waves 1-4 (see docs/QUALITY_GATES.md):
  1. portraits  : Portrait Anti-Fidget Gate (288x96, locked f0->f1 outer ROI <= 1.5 MAD,
                  active facial ROI >= 2.0 MAD, clean 2px arcade bevel).
  2. characters : Hero & Boss Walk Fidelity Gate (exact grid dims, pinned feet <= 2px,
                  headX wobble <= 1.5px, 0.0% chroma fringe, 0 stray islands <= 8px,
                  and full Wave 4B V2 56-frame HD scorecard when height >= 840).
  3. world      : World Objects & Sprites Gate (exact dims for props, items, held-weapons,
                  fx, seagull, corvid, corvid-sanctuary, corvid-elder, race-bikes,
                  race-hazards, go-arrow; 0.0% chroma fringe).
  4. stages     : Seamless Multi-Layer Stage Gate (midground cutout >= 28% & seamless alpha,
                  foreground transparency >= 80%, road & sky 2x horizontal wrap continuity).
  5. ascii      : Phaser 4 BMFont ASCII Safety Gate (scans src/{scenes,entities,systems,
                  data,config}/ excluding comments & Studio-only DOM strings).
  6. budget     : Pi Zero 2 W VRAM & Texture Ceiling Gate (active RGBA8 VRAM <= 72 MB
                  HARD FAIL / 64 MB WARN; single-texture max dim <= 1280px).

Usage:
  python3 tools/qa_asset_harness.py                     # Full CI suite
  python3 tools/qa_asset_harness.py --only portraits    # Targeted fast check
  python3 tools/qa_asset_harness.py --only world,stages # Comma-separated checks
  python3 tools/qa_asset_harness.py --warn-only         # Non-blocking dev report
  python3 tools/qa_asset_harness.py --strict            # Treat WARNs & missing WIP as FAIL
"""

from __future__ import annotations

import argparse
from collections import deque
import colorsys
from dataclasses import dataclass, field
import math
from pathlib import Path
import re
import sys
import time
from typing import Dict, List, Optional, Sequence, Set, Tuple
from PIL import Image, ImageChops, ImageDraw, ImageStat

REPO_ROOT = Path(__file__).resolve().parent.parent
ASSETS_DIR = REPO_ROOT / "public" / "assets"
ART_DIR = ASSETS_DIR / "art"
SPRITES_DIR = ASSETS_DIR / "sprites"
FONT_DIR = ASSETS_DIR / "font"
SRC_DIR = REPO_ROOT / "src"

# ---------------------------------------------------------------------------
# Constants & Canonical Contracts
# ---------------------------------------------------------------------------

PORTRAIT_FRAME_SIZE = 96
PORTRAIT_STRIP_SIZE = (288, 96)
PORTRAIT_OUTSIDE_ROI_MAX_MAD = 1.5
PORTRAIT_INSIDE_ROI_MIN_MAD = 2.0

# Known character tight facial ROIs matching tools/stabilize_portraits.py:
# (cx, cy, rx, ry, power, clamp_box)
PORTRAIT_ROIS: Dict[str, Tuple[float, float, float, float, float, Tuple[int, int, int, int]]] = {
    "portrait-danny-anim.png": (58.5, 71.0, 15.0, 8.5, 2.2, (42, 62, 75, 81)),
    "portrait-brian-anim.png": (48.5, 38.5, 26.5, 5.5, 3.4, (20, 32, 77, 45)),
    "portrait-arin-anim.png": (59.0, 62.0, 12.5, 6.2, 2.4, (45, 55, 73, 69)),
    "portrait-boss-conehead-anim.png": (51.5, 58.5, 12.0, 6.5, 2.2, (39, 51, 64, 66)),
    "portrait-boss-sven-anim.png": (54.5, 50.5, 12.0, 6.0, 2.2, (42, 44, 67, 57)),
    "portrait-boss-baki-anim.png": (47.0, 58.5, 12.5, 6.5, 2.2, (34, 51, 60, 66)),
    "portrait-boss-yujiro-anim.png": (48.0, 58.0, 14.5, 8.0, 2.2, (33, 49, 63, 67)),
    "portrait-boss-jk-anim.png": (49.5, 46.5, 9.5, 5.2, 2.2, (39, 41, 60, 52)),
    "portrait-corvid-elder-anim.png": (73.5, 39.0, 20.0, 13.0, 2.4, (53, 25, 94, 53)),
}
REQUIRED_PORTRAITS: List[str] = list(PORTRAIT_ROIS.keys())

# World sprite exact dimension specs: (filename, (w, h), required)
# Wave 4B optional-while-in-progress sprites are validated strictly once present.
WORLD_SPRITE_SPECS: List[Tuple[str, Tuple[int, int], bool]] = [
    ("props.png", (1224, 96), True),
    ("items.png", (468, 36), True),
    ("held-weapons.png", (420, 60), True),
    ("fx.png", (432, 360), True),
    ("seagull.png", (144, 36), True),
    ("corvid.png", (192, 36), True),
    ("go-arrow.png", (192, 48), True),
    ("corvid-sanctuary.png", (256, 192), True),
    ("corvid-elder.png", (384, 160), True),
    ("race-bikes.png", (384, 288), True),
    ("race-hazards.png", (576, 192), True),
]

# Additional runtime RGBA sprite families audited for 0.0% chroma fringe
EXTRA_CHROMA_SPRITE_GLOBS = ("biker-*.png", "enemy-*.png", "miniboss-*.png", "corvid-fx.png")

# Mirror tools/build_standalone.py studio-only exclusions for active runtime VRAM accounting
STANDALONE_EXCLUDE_REL = {
    "assets/sprites/_qa_preview.png",
    "assets/art/cutscene-corvid.png",
}
ALLOWED_BG_ASSETS = {"bg-corvid-sanctuary.png"}

VRAM_WARN_MB = 64.0
VRAM_HARD_FAIL_MB = 72.0
MAX_TEXTURE_DIM = 1280

# Studio-only DOM metadata files (never fed into Phaser BitmapText)
STUDIO_ONLY_DATA_FILES = {
    "src/data/storyArc.ts",
}

ALL_CHECKS = ("portraits", "characters", "world", "stages", "ascii", "budget")
CHECK_ALIASES = {
    "portrait": "portraits",
    "hero": "characters",
    "heroes": "characters",
    "boss": "characters",
    "bosses": "characters",
    "walk": "characters",
    "walks": "characters",
    "sprite": "world",
    "sprites": "world",
    "stage": "stages",
    "parallax": "stages",
    "road": "stages",
    "roads": "stages",
    "bmfont": "ascii",
    "vram": "budget",
    "pi": "budget",
}


# ---------------------------------------------------------------------------
# Diagnostic Collector
# ---------------------------------------------------------------------------

@dataclass
class GateResult:
    name: str
    passed: int = 0
    skipped: int = 0
    warnings: List[str] = field(default_factory=list)
    failures: List[str] = field(default_factory=list)
    infos: List[str] = field(default_factory=list)


def is_chroma_fringe_rgb(r: int, g: int, b: int) -> bool:
    """
    Detect leaked #FF00FF magenta or #00FF00 neon-green chroma-key pixels while
    preserving legitimate violet magic (J.K./Corvid) and natural greens (tartan/foliage).
    """
    h, s, v = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
    h_deg = h * 360.0
    if 285.0 <= h_deg <= 318.0 and s >= 0.72 and v >= 0.58 and (min(r, b) - g) >= 85:
        return True
    if 105.0 <= h_deg <= 135.0 and s >= 0.78 and v >= 0.65 and (g - max(r, b)) >= 95:
        return True
    return False


def count_chroma_fringe(img: Image.Image) -> Tuple[int, int]:
    """Return `(chroma_pixels, opaque_pixels)` for an RGBA image."""
    rgba = img.convert("RGBA")
    raw = rgba.tobytes()
    chroma = 0
    opaque = 0
    # Fast linear scan over flat RGBA bytes
    for i in range(0, len(raw), 4):
        a = raw[i + 3]
        if a < 128:
            continue
        opaque += 1
        r, g, b = raw[i], raw[i + 1], raw[i + 2]
        # Fast RGB pre-filter before colorsys HSV (skips >99.5% of normal pixels!)
        if (min(r, b) - g) >= 85 or (g - max(r, b)) >= 95:
            if is_chroma_fringe_rgb(r, g, b):
                chroma += 1
    return chroma, opaque


# ---------------------------------------------------------------------------
# Gate 1: Portrait Anti-Fidget Gate
# ---------------------------------------------------------------------------

def build_portrait_roi_mask(filename: str) -> Image.Image:
    """Return binary L mask (255 inside facial ROI, 0 outside) for 96x96 frame."""
    mask = Image.new("L", (PORTRAIT_FRAME_SIZE, PORTRAIT_FRAME_SIZE), 0)
    if filename in PORTRAIT_ROIS:
        cx, cy, rx, ry, power, (x0, y0, x1, y1) = PORTRAIT_ROIS[filename]
        px = mask.load()
        for y in range(max(2, y0), min(PORTRAIT_FRAME_SIZE - 2, y1)):
            dy = abs((y + 0.5 - cy) / ry)
            for x in range(max(2, x0), min(PORTRAIT_FRAME_SIZE - 2, x1)):
                dx = abs((x + 0.5 - cx) / rx)
                if (dx ** power + dy ** power) ** (1.0 / power) <= 1.0:
                    px[x, y] = 255
    else:
        # Generic central facial ROI fallback for future heroes/bosses
        draw = ImageDraw.Draw(mask)
        draw.ellipse([18, 24, 92, 82], fill=255)
    return mask


def check_portraits(verbose: bool = False) -> GateResult:
    res = GateResult("Gate 1: Portrait Anti-Fidget")
    found_paths = sorted(ART_DIR.glob("portrait-*-anim.png"))
    found_names = {p.name for p in found_paths}

    for req in REQUIRED_PORTRAITS:
        if req not in found_names:
            res.failures.append(f"Missing required animated portrait strip: public/assets/art/{req}")

    for path in found_paths:
        with Image.open(path) as im_raw:
            im = im_raw.convert("RGB")
        if im.size != PORTRAIT_STRIP_SIZE:
            res.failures.append(
                f"{path.name}: expected {PORTRAIT_STRIP_SIZE[0]}x{PORTRAIT_STRIP_SIZE[1]}, "
                f"got {im.size[0]}x{im.size[1]}"
            )
            continue

        f0 = im.crop((0, 0, 96, 96))
        f1 = im.crop((96, 0, 192, 96))
        f2 = im.crop((192, 0, 288, 96))

        # Bevel parity check across all 3 frames (outer 1px border must be (12,12,24))
        bevel_ok = True
        for fi, fr in enumerate((f0, f1, f2)):
            px = fr.load()
            if px[0, 0] != (12, 12, 24) or px[95, 95] != (12, 12, 24):
                bevel_ok = False
                res.failures.append(
                    f"{path.name} f{fi}: broken 2px arcade bevel corner (got {px[0,0]} / {px[95,95]})"
                )
        if not bevel_ok:
            continue

        roi_mask = build_portrait_roi_mask(path.name)
        outside_mask = ImageChops.invert(roi_mask)

        diff01 = ImageChops.difference(f0, f1)
        out_mad = sum(ImageStat.Stat(diff01, mask=outside_mask).mean) / 3.0
        in_mad = sum(ImageStat.Stat(diff01, mask=roi_mask).mean) / 3.0

        diff02 = ImageChops.difference(f0, f2)
        f2_mad = sum(ImageStat.Stat(diff02).mean) / 3.0

        ok = True
        if out_mad > PORTRAIT_OUTSIDE_ROI_MAX_MAD:
            ok = False
            res.failures.append(
                f"{path.name}: fidgety/boiling f0->f1 outside facial ROI "
                f"(outROI_MAD={out_mad:.2f} > {PORTRAIT_OUTSIDE_ROI_MAX_MAD:.1f}). "
                f"Run `python3 tools/stabilize_portraits.py`."
            )
        if in_mad < PORTRAIT_INSIDE_ROI_MIN_MAD:
            ok = False
            res.failures.append(
                f"{path.name}: dead/static f1 inside facial ROI "
                f"(inROI_MAD={in_mad:.2f} < {PORTRAIT_INSIDE_ROI_MIN_MAD:.1f})."
            )
        if f2_mad < 3.0:
            ok = False
            res.failures.append(
                f"{path.name}: f2 shout/prophecy frame nearly identical to f0 (MAD={f2_mad:.2f})."
            )

        if ok:
            res.passed += 1
            if verbose:
                res.infos.append(
                    f"  [PASS] {path.name:<34} 288x96 outROI_MAD={out_mad:.2f} "
                    f"inROI_MAD={in_mad:.1f} f2_MAD={f2_mad:.1f}"
                )
    return res


# ---------------------------------------------------------------------------
# Gate 2: Hero & Boss Walk Fidelity Gate
# ---------------------------------------------------------------------------

def extract_frame_mask_and_stats(
    sheet_rgba: Image.Image,
    ox: int,
    oy: int,
    fw: int,
    fh: int,
) -> Tuple[bytearray, int, int, int, int, int, List[int]]:
    """
    Analyze a single sprite frame:
      returns `(opaque_mask, opaque_count, min_y, max_y, chroma_count, tiny_islands_count, tiny_sizes)`
    """
    crop = sheet_rgba.crop((ox, oy, ox + fw, oy + fh))
    raw = crop.tobytes()
    mask = bytearray(fw * fh)
    opaque = 0
    chroma = 0
    min_y = fh
    max_y = -1

    for y in range(fh):
        row_off = y * fw
        byte_off = row_off * 4
        for x in range(fw):
            bo = byte_off + x * 4
            a = raw[bo + 3]
            if a >= 128:
                mask[row_off + x] = 1
                opaque += 1
                if y < min_y:
                    min_y = y
                if y > max_y:
                    max_y = y
                r, g, b = raw[bo], raw[bo + 1], raw[bo + 2]
                if (min(r, b) - g) >= 85 or (g - max(r, b)) >= 95:
                    if is_chroma_fringe_rgb(r, g, b):
                        chroma += 1

    tiny_sizes: List[int] = []
    if opaque > 0:
        visited = bytearray(fw * fh)
        for y in range(fh):
            row_off = y * fw
            for x in range(fw):
                idx = row_off + x
                if not mask[idx] or visited[idx]:
                    continue
                q = deque([idx])
                visited[idx] = 1
                sz = 0
                while q:
                    cur = q.popleft()
                    sz += 1
                    cy, cx = divmod(cur, fw)
                    for dy in (-1, 0, 1):
                        ny = cy + dy
                        if ny < 0 or ny >= fh:
                            continue
                        nrow = ny * fw
                        for dx in (-1, 0, 1):
                            nx = cx + dx
                            if nx < 0 or nx >= fw:
                                continue
                            nidx = nrow + nx
                            if mask[nidx] and not visited[nidx]:
                                visited[nidx] = 1
                                q.append(nidx)
                if sz <= 8:
                    tiny_sizes.append(sz)

    return mask, opaque, min_y, max_y, chroma, len(tiny_sizes), tiny_sizes


def _is_red_cloth(r: int, g: int, b: int) -> bool:
    """Detect hero red cape/scarf cloth pixels so secondary motion never biases skull X."""
    return r >= 120 and (r - max(g, b)) >= 40


def measure_head_x_frame(
    sheet_rgba: Image.Image,
    mask: bytearray,
    ox: int,
    oy: int,
    fw: int,
    fh: int,
    min_y: int,
    max_y: int,
    mode: str,
) -> float:
    """Measure robust head centroid X matching extraction pipeline conventions."""
    sh = max(1, max_y - min_y + 1)
    xs: List[int] = []

    if mode == "cone_orange":
        # Boss Conehead: lock onto bright orange traffic cone helmet (rows 0..34%)
        px = sheet_rgba.load()
        y_end = min(fh, min_y + max(4, int(sh * 0.34)))
        for y in range(min_y, y_end):
            for x in range(fw):
                r, g, b, a = px[ox + x, oy + y]
                if a >= 128 and r > 175 and 55 < g < 165 and b < 95:
                    xs.append(x)
        if len(xs) >= 12:
            return sum(xs) / len(xs)

    if mode == "hero_v2":
        # Dense upper-skull band [5%..24%] ignoring red cape/scarf & thin wispy tips
        px = sheet_rgba.load()
        y0 = min(fh - 1, min_y + int(sh * 0.05))
        y1 = min(fh, min_y + max(3, int(sh * 0.24)))
        band_h = max(1, y1 - y0)
        col_counts: List[Tuple[int, int]] = []
        for x in range(fw):
            cnt = 0
            for y in range(y0, y1):
                r, g, b, a = px[ox + x, oy + y]
                if a >= 128 and not _is_red_cloth(r, g, b):
                    cnt += 1
            if cnt > 0:
                col_counts.append((x, cnt))
        if col_counts:
            max_c = max(c for _, c in col_counts)
            min_c = max(2, int(max(band_h * 0.35, max_c * 0.45)))
            dense = [x for x, c in col_counts if c >= min_c]
            use = dense if dense else [x for x, _ in col_counts]
            return sum(use) / len(use)

    y0_frac, y1_frac = (0.02, 0.20) if mode == "skull_top" else (0.04, 0.24)
    y0 = min(fh - 1, min_y + int(sh * y0_frac))
    y1 = min(fh, min_y + max(3, int(sh * y1_frac)))
    for y in range(y0, y1):
        row_off = y * fw
        for x in range(fw):
            if mask[row_off + x]:
                xs.append(x)
    return (sum(xs) / len(xs)) if xs else (fw * 0.5)


def mask_iou(a: bytearray, b: bytearray, max_idx: Optional[int] = None) -> float:
    end = len(a) if max_idx is None else min(len(a), max_idx)
    inter = 0
    union = 0
    for i in range(end):
        va = a[i]
        vb = b[i]
        if va or vb:
            union += 1
            if va and vb:
                inter += 1
    return (inter / union) if union else 1.0


def measure_torso_width(mask: bytearray, fw: int, fh: int, min_y: int, max_y: int) -> float:
    """
    Measure 3/4 oblique shoulder/torso horizontal span across [28%..56%] of sprite
    height, matching tools/extract_ai_sprites.py's canonical `_measure_torso_width`.
    """
    sh = max(1, max_y - min_y + 1)
    y0 = min(fh - 1, min_y + int(sh * 0.28))
    y1 = min(fh, min_y + max(4, int(sh * 0.56)))
    min_x = fw
    max_x = -1
    for y in range(y0, y1):
        row_off = y * fw
        for x in range(fw):
            if mask[row_off + x]:
                if x < min_x:
                    min_x = x
                if x > max_x:
                    max_x = x
    return float(max_x - min_x + 1) if max_x >= min_x else 0.0


def check_characters(verbose: bool = False) -> GateResult:
    res = GateResult("Gate 2: Hero & Boss Walk Fidelity")
    hero_paths = sorted(SPRITES_DIR.glob("hero-*.png"))
    boss_paths = sorted(SPRITES_DIR.glob("boss-*.png"))

    if not hero_paths:
        res.failures.append("No hero-*.png sheets found in public/assets/sprites/")
    if not boss_paths:
        res.failures.append("No boss-*.png sheets found in public/assets/sprites/")

    # --- Heroes ---
    for path in hero_paths:
        with Image.open(path) as raw:
            im = raw.convert("RGBA")
        w, h = im.size
        if (w, h) == (960, 480):
            is_v2 = False
            walk_indices = list(range(8))
            required_non_empty = list(range(29))
            total_frames = 32
        elif (w, h) == (960, 840):
            is_v2 = True
            walk_indices = [0, 1, 2, 3, 4, 5, 6, 7, 29, 30]
            required_non_empty = list(range(56))
            total_frames = 56
        else:
            res.failures.append(
                f"{path.name}: expected 960x480 (32f) or 960x840 (56f HD), got {w}x{h}"
            )
            continue

        fw = fh = 120
        cols = 8
        masks: Dict[int, bytearray] = {}
        bounds: Dict[int, Tuple[int, int]] = {}
        chroma_total = 0
        opaque_total = 0
        tiny_found: List[Tuple[int, int]] = []
        empty_req: List[int] = []

        for fi in range(total_frames):
            ox, oy = (fi % cols) * fw, (fi // cols) * fh
            m, op, min_y, max_y, ch, _, t_sizes = extract_frame_mask_and_stats(im, ox, oy, fw, fh)
            chroma_total += ch
            opaque_total += op
            if op == 0:
                if fi in required_non_empty:
                    empty_req.append(fi)
                continue
            masks[fi] = m
            bounds[fi] = (min_y, max_y)
            for tsz in t_sizes:
                tiny_found.append((fi, tsz))

        ok = True
        if empty_req:
            ok = False
            res.failures.append(f"{path.name}: empty required frames: {empty_req[:8]}")

        if chroma_total > 0:
            ok = False
            pct = chroma_total / max(1, opaque_total) * 100.0
            res.failures.append(
                f"{path.name}: chroma-key fringe detected ({chroma_total} px = {pct:.3f}%, must be 0.0%)"
            )

        if tiny_found:
            ok = False
            sample = ", ".join(f"f{fi}({sz}px)" for fi, sz in tiny_found[:6])
            res.failures.append(
                f"{path.name}: {len(tiny_found)} tiny floating stray island(s) <=8px: {sample}"
            )

        # Walk feet + headX stability
        foot_ys = [bounds[fi][1] for fi in walk_indices if fi in bounds]
        head_xs = [
            measure_head_x_frame(
                im, masks[fi], (fi % cols) * fw, (fi // cols) * fh, fw, fh,
                bounds[fi][0], bounds[fi][1], "hero_v2" if is_v2 else "hero_legacy"
            )
            for fi in walk_indices if fi in masks
        ]
        foot_spread = (max(foot_ys) - min(foot_ys)) if foot_ys else 0
        head_spread = (max(head_xs) - min(head_xs)) if head_xs else 0.0

        if foot_spread > 2:
            ok = False
            res.failures.append(
                f"{path.name}: walk footY spread {foot_spread}px > 2px (footY={foot_ys})"
            )
        if head_spread > 1.5:
            ok = False
            res.failures.append(
                f"{path.name}: walk headX wobble {head_spread:.2f}px > 1.5px"
            )

        # V2 56-Frame HD Hero Strict Scorecard (#108)
        v2_note = "32f-legacy"
        if is_v2 and all(fi in masks for fi in walk_indices) and 8 in masks:
            half_ious = [mask_iou(masks[walk_indices[k]], masks[walk_indices[k + 5]]) for k in range(5)]
            consec_ious = [
                mask_iou(masks[walk_indices[k]], masks[walk_indices[(k + 1) % 10]])
                for k in range(10)
            ]
            upper_ious = [
                mask_iou(masks[walk_indices[k]], masks[walk_indices[(k + 1) % 10]], max_idx=74 * fw)
                for k in range(10)
            ]
            idle_torso = measure_torso_width(masks[8], fw, fh, bounds[8][0], bounds[8][1])
            walk_torsos = [
                measure_torso_width(masks[fi], fw, fh, bounds[fi][0], bounds[fi][1])
                for fi in walk_indices
            ]
            torso_ret = (sum(walk_torsos) / len(walk_torsos)) / max(1.0, idle_torso)

            max_half = max(half_ious)
            avg_consec = sum(consec_ious) / len(consec_ious)
            min_consec = min(consec_ious)
            min_upper = min(upper_ious)
            v2_note = (
                f"56f-HD halfIoU<={max_half:.2f} ret={torso_ret:.2f} "
                f"consecAvg={avg_consec:.2f} upperMin={min_upper:.2f}"
            )

            if max_half > 0.78:
                ok = False
                res.failures.append(
                    f"{path.name}: V2 walk half-cycle IoU {max_half:.3f} > 0.78 "
                    f"(pairs={[round(v,2) for v in half_ious]}) — duplicate single-leg hop!"
                )
            if torso_ret < 0.85:
                ok = False
                res.failures.append(
                    f"{path.name}: V2 walk 3/4 torso retention {torso_ret:.3f} < 0.85 "
                    f"(walk={sum(walk_torsos)/len(walk_torsos):.1f}px vs idle={idle_torso:.1f}px)"
                )
            if avg_consec < 0.65 or min_consec < 0.48 or min_upper < 0.70:
                ok = False
                res.failures.append(
                    f"{path.name}: V2 walk consecutive IoU failed "
                    f"(avg={avg_consec:.3f} [>=0.65], min={min_consec:.3f} [>=0.48], "
                    f"upperMin={min_upper:.3f} [>=0.70])"
                )

        if ok:
            res.passed += 1
            if verbose:
                res.infos.append(
                    f"  [PASS] {path.name:<22} {w}x{h} ({v2_note}) "
                    f"footSpread={foot_spread}px headX={head_spread:.2f}px chroma=0 islands=0"
                )

    # --- Bosses ---
    boss_expected_cells = {
        "boss-baki.png": (144, "skull_top"),
        "boss-conehead.png": (160, "cone_orange"),
        "boss-sven.png": (160, "skull_top"),
        "boss-yujiro.png": (160, "skull_top"),
        "boss-jk.png": (160, "skull_top"),
    }
    for path in boss_paths:
        with Image.open(path) as raw:
            im = raw.convert("RGBA")
        w, h = im.size
        if path.name in boss_expected_cells:
            cell, head_mode = boss_expected_cells[path.name]
            expected_dims = {(cell * 4, cell * 4)}
        else:
            # Future scalable boss (heavy 144 / large_boss 160 / colossus 208)
            head_mode = "skull_top"
            cell = w // 4
            expected_dims = {(c * 4, c * r) for c in (144, 160, 208) for r in (2, 4)}

        if (w, h) not in expected_dims:
            res.failures.append(
                f"{path.name}: invalid boss sheet dims {w}x{h} (expected one of {sorted(expected_dims)})"
            )
            continue

        cols = 4
        rows = h // cell
        total_frames = cols * rows
        walk_indices = list(range(8, 14)) if total_frames >= 16 else [1, 2, 3]

        masks = {}
        bounds = {}
        chroma_total = 0
        opaque_total = 0
        tiny_found = []
        empty_frames = []

        for fi in range(total_frames):
            ox, oy = (fi % cols) * cell, (fi // cols) * cell
            m, op, min_y, max_y, ch, _, t_sizes = extract_frame_mask_and_stats(
                im, ox, oy, cell, cell
            )
            chroma_total += ch
            opaque_total += op
            if op == 0:
                empty_frames.append(fi)
                continue
            masks[fi] = m
            bounds[fi] = (min_y, max_y)
            for tsz in t_sizes:
                tiny_found.append((fi, tsz))

        ok = True
        if empty_frames:
            ok = False
            res.failures.append(f"{path.name}: empty frames {empty_frames}")
        if chroma_total > 0:
            ok = False
            pct = chroma_total / max(1, opaque_total) * 100.0
            res.failures.append(
                f"{path.name}: chroma-key fringe detected ({chroma_total} px = {pct:.3f}%, must be 0.0%)"
            )
        if tiny_found:
            ok = False
            sample = ", ".join(f"f{fi}({sz}px)" for fi, sz in tiny_found[:6])
            res.failures.append(
                f"{path.name}: {len(tiny_found)} tiny floating stray island(s) <=8px: {sample}"
            )

        foot_ys = [bounds[fi][1] for fi in walk_indices if fi in bounds]
        head_xs = [
            measure_head_x_frame(
                im, masks[fi], (fi % cols) * cell, (fi // cols) * cell, cell, cell,
                bounds[fi][0], bounds[fi][1], head_mode
            )
            for fi in walk_indices if fi in masks
        ]
        foot_spread = (max(foot_ys) - min(foot_ys)) if foot_ys else 0
        head_spread = (max(head_xs) - min(head_xs)) if head_xs else 0.0

        if foot_spread > 2:
            ok = False
            res.failures.append(
                f"{path.name}: walk footY spread {foot_spread}px > 2px (footY={foot_ys})"
            )
        if head_spread > 1.5:
            ok = False
            res.failures.append(
                f"{path.name}: walk headX wobble {head_spread:.2f}px > 1.5px"
            )

        if ok:
            res.passed += 1
            if verbose:
                res.infos.append(
                    f"  [PASS] {path.name:<22} {w}x{h} ({total_frames}f) "
                    f"footSpread={foot_spread}px headX={head_spread:.2f}px chroma=0 islands=0"
                )

    return res


# ---------------------------------------------------------------------------
# Gate 3A: World Objects & Sprites Gate
# ---------------------------------------------------------------------------

def check_world(verbose: bool = False) -> GateResult:
    res = GateResult("Gate 3A: World Objects & Sprites")
    checked: Set[str] = set()

    for filename, expected_size, required in WORLD_SPRITE_SPECS:
        path = SPRITES_DIR / filename
        if not path.exists():
            if required:
                res.failures.append(f"Missing required sprite: public/assets/sprites/{filename}")
            else:
                res.skipped += 1
                res.warnings.append(
                    f"{filename}: optional Wave 4B asset not yet generated (unlocks when worker completes)"
                )
            continue

        checked.add(filename)
        with Image.open(path) as raw:
            im = raw.convert("RGBA")
        ok = True
        if im.size != expected_size:
            ok = False
            res.failures.append(
                f"{filename}: expected {expected_size[0]}x{expected_size[1]}, "
                f"got {im.size[0]}x{im.size[1]}"
            )
        chroma, opaque = count_chroma_fringe(im)
        if chroma > 0:
            ok = False
            res.failures.append(
                f"{filename}: chroma-key fringe detected ({chroma} px = {chroma/max(1,opaque)*100:.3f}%)"
            )
        if ok:
            res.passed += 1
            if verbose:
                res.infos.append(
                    f"  [PASS] {filename:<24} {im.size[0]}x{im.size[1]} chroma=0.0%"
                )

    # Extra runtime sprite sheets: verify 0.0% chroma fringe
    for pattern in EXTRA_CHROMA_SPRITE_GLOBS:
        for path in sorted(SPRITES_DIR.glob(pattern)):
            if path.name in checked:
                continue
            checked.add(path.name)
            with Image.open(path) as raw:
                im = raw.convert("RGBA")
            chroma, opaque = count_chroma_fringe(im)
            if chroma > 0:
                res.failures.append(
                    f"{path.name}: chroma-key fringe detected ({chroma} px = {chroma/max(1,opaque)*100:.3f}%)"
                )
            else:
                res.passed += 1
                if verbose:
                    res.infos.append(
                        f"  [PASS] {path.name:<24} {im.size[0]}x{im.size[1]} chroma=0.0%"
                    )

    return res


# ---------------------------------------------------------------------------
# Gate 3B: Seamless Multi-Layer Stage Gate
# ---------------------------------------------------------------------------

def check_stages(verbose: bool = False) -> GateResult:
    res = GateResult("Gate 3B: Seamless Multi-Layer Stage Layers")

    # Midgrounds (960x166 RGBA, transparent >= 28%, seamless alpha wrap)
    for path in sorted(ART_DIR.glob("mid-*.png")):
        with Image.open(path) as raw:
            im = raw.convert("RGBA")
        w, h = im.size
        px = im.load()
        ok = True
        if (w, h) != (960, 166):
            ok = False
            res.failures.append(f"{path.name}: expected 960x166, got {w}x{h}")

        alpha_bytes = im.getchannel("A").tobytes()
        trans_pct = sum(1 for a in alpha_bytes if a < 16) / (w * h) * 100.0
        if trans_pct < 28.0:
            ok = False
            res.failures.append(
                f"{path.name}: transparent cutout {trans_pct:.1f}% < 28.0% "
                f"(L0/L1 parallax blocked!)"
            )

        # Raw alpha seam (0..255), diagonal slope-tolerant seam (%), and vertical cliff run
        raw_seam = 0.0
        slope_seam = 0.0
        max_cliff = 0
        cur_cliff = 0
        for y in range(h):
            a0 = px[0, y][3]
            aw = px[w - 1, y][3]
            raw_seam += abs(a0 - aw)
            d1 = min(abs(a0 - px[w - 1, max(0, min(h - 1, y + dy))][3]) for dy in (-2, -1, 0, 1, 2))
            d2 = min(abs(aw - px[0, max(0, min(h - 1, y + dy))][3]) for dy in (-2, -1, 0, 1, 2))
            slope_seam += max(d1, d2)
            if abs(a0 - aw) > 32:
                cur_cliff += 1
                if cur_cliff > max_cliff:
                    max_cliff = cur_cliff
            else:
                cur_cliff = 0

        a_seam_raw = raw_seam / h
        a_seam_slope_pct = (slope_seam / (h * 255.0)) * 100.0
        if a_seam_slope_pct > 2.0 or max_cliff > 8 or a_seam_raw > 16.0:
            ok = False
            res.failures.append(
                f"{path.name}: broken horizontal alpha wrap seam "
                f"(rawA={a_seam_raw:.2f}, slopePct={a_seam_slope_pct:.2f}%, cliff={max_cliff}px)"
            )
        elif a_seam_raw > 2.0:
            res.warnings.append(
                f"{path.name}: minor diagonal alpha-threshold edge step "
                f"(rawA={a_seam_raw:.2f} > 2.0, slopePct={a_seam_slope_pct:.2f}%, cliff={max_cliff}px)"
            )

        if ok:
            res.passed += 1
            if verbose:
                res.infos.append(
                    f"  [PASS] {path.name:<28} {w}x{h} aSeam={a_seam_raw:4.2f} "
                    f"(slope={a_seam_slope_pct:.2f}%) cutout={trans_pct:4.1f}%"
                )

    # Foregrounds (960x360 RGBA, transparency >= 80%)
    for path in sorted(ART_DIR.glob("fg-*.png")):
        with Image.open(path) as raw:
            im = raw.convert("RGBA")
        w, h = im.size
        ok = True
        if (w, h) != (960, 360):
            ok = False
            res.failures.append(f"{path.name}: expected 960x360, got {w}x{h}")
        alpha_bytes = im.getchannel("A").tobytes()
        trans_pct = sum(1 for a in alpha_bytes if a < 16) / (w * h) * 100.0
        if trans_pct < 80.0:
            ok = False
            res.failures.append(
                f"{path.name}: foreground transparency {trans_pct:.1f}% < 80.0% "
                f"(occludes combat arena!)"
            )
        if ok:
            res.passed += 1
            if verbose:
                res.infos.append(f"  [PASS] {path.name:<28} {w}x{h} transparent={trans_pct:4.1f}%")

    # Roads (256x150 or 256x158 for rift-highway RGB, seamless 2x horizontal wrap)
    for path in sorted(ART_DIR.glob("road-*.png")):
        with Image.open(path) as raw:
            im = raw.convert("RGB")
        w, h = im.size
        px = im.load()
        ok = True
        valid_road_sizes = {(256, 150), (256, 158)} if "rift-highway" in path.name else {(256, 150)}
        if (w, h) not in valid_road_sizes:
            ok = False
            res.failures.append(f"{path.name}: expected {sorted(valid_road_sizes)}, got {w}x{h}")

        seam_mad = (
            sum(abs(px[0, y][c] - px[w - 1, y][c]) for y in range(h) for c in range(3))
            / (h * 3)
        )
        # Baseline internal adjacent-column texture roughness across 3 interior slices
        inner_cols = [w // 4, w // 2, (3 * w) // 4]
        inner_mad = (
            sum(
                abs(px[cx, y][c] - px[cx - 1, y][c])
                for cx in inner_cols
                for y in range(h)
                for c in range(3)
            )
            / (len(inner_cols) * h * 3)
        )
        ratio = seam_mad / max(1.0, inner_mad)
        if seam_mad > 18.0 or (inner_mad >= 1.5 and ratio > 2.25):
            ok = False
            res.failures.append(
                f"{path.name}: visible 2x road wrap seam "
                f"(wrapMAD={seam_mad:.2f}, innerMAD={inner_mad:.2f}, ratio={ratio:.2f}x)"
            )
        if ok:
            res.passed += 1
            if verbose:
                res.infos.append(
                    f"  [PASS] {path.name:<28} {w}x{h} wrapMAD={seam_mad:4.2f} "
                    f"(inner={inner_mad:4.2f}, {ratio:.2f}x)"
                )

    # Skies (768x156 RGB, seamless horizontal wrap)
    for path in sorted(ART_DIR.glob("sky-*.png")):
        with Image.open(path) as raw:
            im = raw.convert("RGB")
        w, h = im.size
        px = im.load()
        ok = True
        if (w, h) != (768, 156):
            ok = False
            res.failures.append(f"{path.name}: expected 768x156, got {w}x{h}")
        seam_mad = (
            sum(abs(px[0, y][c] - px[w - 1, y][c]) for y in range(h) for c in range(3))
            / (h * 3)
        )
        if seam_mad > 12.0:
            ok = False
            res.failures.append(f"{path.name}: visible horizontal sky wrap seam (MAD={seam_mad:.2f} > 12.0)")
        if ok:
            res.passed += 1
            if verbose:
                res.infos.append(f"  [PASS] {path.name:<28} {w}x{h} wrapMAD={seam_mad:4.2f}")

    return res


# ---------------------------------------------------------------------------
# Gate 4A: Phaser 4 BMFont ASCII Safety Gate
# ---------------------------------------------------------------------------

def strip_ts_comments_preserve_lines(source: str) -> str:
    """
    Remove `//` and `/* ... */` comments while preserving exact line numbers and
    leaving string/template literal contents untouched.
    """
    out: List[str] = []
    i = 0
    n = len(source)
    in_str: Optional[str] = None

    while i < n:
        c = source[i]
        nxt = source[i + 1] if i + 1 < n else ""
        if in_str is not None:
            out.append(c)
            if c == "\\" and i + 1 < n:
                out.append(nxt)
                i += 2
                continue
            if c == in_str:
                in_str = None
            i += 1
        else:
            if c in ('"', "'", "`"):
                in_str = c
                out.append(c)
                i += 1
            elif c == "/" and nxt == "/":
                while i < n and source[i] != "\n":
                    i += 1
            elif c == "/" and nxt == "*":
                i += 2
                while i + 1 < n and not (source[i] == "*" and source[i + 1] == "/"):
                    if source[i] == "\n":
                        out.append("\n")
                    i += 1
                i += 2
            else:
                out.append(c)
                i += 1
    return "".join(out)


def check_ascii(verbose: bool = False) -> GateResult:
    res = GateResult("Gate 4A: Phaser 4 BMFont ASCII Safety")
    scan_dirs = ("scenes", "entities", "systems", "data", "config")
    files_scanned = 0

    for sub in scan_dirs:
        root = SRC_DIR / sub
        if not root.exists():
            continue
        for path in sorted(root.rglob("*.ts")):
            rel = path.relative_to(REPO_ROOT).as_posix()
            if rel in STUDIO_ONLY_DATA_FILES:
                res.skipped += 1
                continue
            files_scanned += 1
            cleaned = strip_ts_comments_preserve_lines(path.read_text(encoding="utf-8"))
            file_bad = False
            for lineno, line in enumerate(cleaned.splitlines(), 1):
                for col, ch in enumerate(line, 1):
                    code = ord(ch)
                    if code > 126 or (code < 32 and ch not in ("\t", "\r")):
                        file_bad = True
                        res.failures.append(
                            f"{rel}:{lineno}:{col}: non-ASCII char U+{code:04X} ({ch!r}) "
                            f"breaks Phaser 4 BMFont (printable ASCII 32..126 only): "
                            f"{line.strip()[:72]}"
                        )
                        break  # one diagnostic per line keeps output crisp
            if not file_bad:
                res.passed += 1

    if verbose:
        res.infos.append(f"  [PASS] Scanned {files_scanned} runtime TypeScript files (0 non-ASCII violations)")
    return res


# ---------------------------------------------------------------------------
# Gate 4B: Pi Zero 2 W VRAM & Single-Texture Ceiling Gate
# ---------------------------------------------------------------------------

def is_active_runtime_png(path: Path) -> bool:
    rel = path.relative_to(REPO_ROOT / "public").as_posix()
    name = path.name
    if rel in STANDALONE_EXCLUDE_REL or name.startswith("_"):
        return False
    if rel.startswith("assets/art/bg-") and name not in ALLOWED_BG_ASSETS:
        return False
    return True


def check_budget(verbose: bool = False) -> GateResult:
    res = GateResult("Gate 4B: Pi Zero 2 W VRAM & Texture Budget")
    total_vram_bytes = 0
    total_disk_bytes = 0
    active_count = 0
    max_dim_seen = 0
    max_dim_name = ""
    by_pool: Dict[str, int] = {}

    for sub in ("art", "sprites", "font"):
        folder = ASSETS_DIR / sub
        if not folder.exists():
            continue
        for path in sorted(folder.rglob("*.png")):
            if not is_active_runtime_png(path):
                continue
            active_count += 1
            total_disk_bytes += path.stat().st_size
            with Image.open(path) as im:
                w, h = im.size
            vram = w * h * 4
            total_vram_bytes += vram
            pool = f"{sub}/{path.name.split('-')[0]}"
            by_pool[pool] = by_pool.get(pool, 0) + vram

            dim = max(w, h)
            if dim > max_dim_seen:
                max_dim_seen = dim
                max_dim_name = f"{path.relative_to(ASSETS_DIR).as_posix()} ({w}x{h})"
            if dim > MAX_TEXTURE_DIM:
                res.failures.append(
                    f"{path.relative_to(ASSETS_DIR).as_posix()}: single-texture dimension "
                    f"{w}x{h} exceeds {MAX_TEXTURE_DIM}px Pi Zero 2 W WebGL ceiling!"
                )

    vram_mb = total_vram_bytes / (1024.0 * 1024.0)
    disk_mb = total_disk_bytes / (1024.0 * 1024.0)

    if vram_mb > VRAM_HARD_FAIL_MB:
        res.failures.append(
            f"Active runtime RGBA8 VRAM {vram_mb:.2f} MB > {VRAM_HARD_FAIL_MB:.0f} MB HARD FAIL "
            f"(activate lazy WorldLoaderScene streaming!)"
        )
    elif vram_mb > VRAM_WARN_MB:
        res.warnings.append(
            f"Active runtime RGBA8 VRAM {vram_mb:.2f} MB > {VRAM_WARN_MB:.0f} MB WARN ceiling "
            f"(approaching {VRAM_HARD_FAIL_MB:.0f} MB lazy-streaming trigger)"
        )

    if not res.failures:
        res.passed += 1

    res.infos.append(
        f"  Active PNGs: {active_count} | Uncompressed RGBA8 VRAM: {vram_mb:.2f} MB / "
        f"{VRAM_HARD_FAIL_MB:.0f} MB ceiling (WARN @ {VRAM_WARN_MB:.0f} MB) | "
        f"Disk PNG: {disk_mb:.2f} MB | Max texture: {max_dim_name}"
    )
    if verbose:
        top_pools = sorted(by_pool.items(), key=lambda kv: kv[1], reverse=True)[:8]
        summary = ", ".join(f"{k}={v/(1024*1024):.2f}MB" for k, v in top_pools)
        res.infos.append(f"  Largest VRAM pools: {summary}")

    return res


# ---------------------------------------------------------------------------
# Runner CLI
# ---------------------------------------------------------------------------

def resolve_selected_checks(only_arg: str) -> List[str]:
    if not only_arg.strip():
        return list(ALL_CHECKS)
    selected: List[str] = []
    for raw_tok in only_arg.split(","):
        tok = raw_tok.strip().lower()
        if not tok:
            continue
        canonical = CHECK_ALIASES.get(tok, tok)
        if canonical not in ALL_CHECKS:
            raise SystemExit(
                f"Unknown check '{tok}'. Valid checks: {', '.join(ALL_CHECKS)}"
            )
        if canonical not in selected:
            selected.append(canonical)
    return selected


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = argparse.ArgumentParser(
        description="Streets of Grump permanent automated CI asset & taste quality-gate harness."
    )
    parser.add_argument(
        "--only",
        type=str,
        default="",
        help=f"Comma-separated subset of checks to run ({', '.join(ALL_CHECKS)}).",
    )
    parser.add_argument(
        "--warn-only",
        action="store_true",
        help="Report all diagnostics cleanly but exit 0 even if failures are found.",
    )
    parser.add_argument(
        "--strict",
        action="store_true",
        help="Escalate warnings (and missing optional Wave 4B assets) to hard failures.",
    )
    parser.add_argument(
        "-v",
        "--verbose",
        action="store_true",
        help="Print per-asset passing metrics.",
    )
    args = parser.parse_args(argv)

    t0 = time.monotonic()
    selected = resolve_selected_checks(args.only)
    runners = {
        "portraits": check_portraits,
        "characters": check_characters,
        "world": check_world,
        "stages": check_stages,
        "ascii": check_ascii,
        "budget": check_budget,
    }

    total_pass = 0
    total_skip = 0
    total_warn = 0
    total_fail = 0

    print("======================================================================")
    print(" STREETS OF GRUMP — AUTOMATED ASSET & TASTE QUALITY-GATE HARNESS")
    print("======================================================================")

    for key in selected:
        g = runners[key](verbose=args.verbose)
        if args.strict and g.warnings:
            g.failures.extend(f"[STRICT] {w}" for w in g.warnings)
            g.warnings.clear()

        status = "FAIL" if g.failures else ("WARN" if g.warnings else "PASS")
        print(
            f"\n[{status}] {g.name} "
            f"(passed={g.passed}, warn={len(g.warnings)}, fail={len(g.failures)}, skip={g.skipped})"
        )
        for info in g.infos:
            print(info)
        for w in g.warnings:
            print(f"  [WARN] {w}")
        for f in g.failures:
            print(f"  [FAIL] {f}")

        total_pass += g.passed
        total_skip += g.skipped
        total_warn += len(g.warnings)
        total_fail += len(g.failures)

    elapsed = time.monotonic() - t0
    print("\n----------------------------------------------------------------------")
    overall = "PASS" if total_fail == 0 else ("WARN-ONLY" if args.warn_only else "FAIL")
    print(
        f"RESULT: {overall} | passed={total_pass} warn={total_warn} "
        f"fail={total_fail} skip={total_skip} | {elapsed:.2f}s"
    )
    print("----------------------------------------------------------------------")

    if total_fail > 0 and not args.warn_only:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
