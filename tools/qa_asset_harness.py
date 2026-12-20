#!/usr/bin/env python3
"""
Streets of Grump — Permanent Automated Asset & Taste Quality-Gate Harness.

Pure Python + Pillow (NO numpy!) CI quality gate enforcing every enshrined
lesson from Waves 1-5 (see docs/QUALITY_GATES.md):
  1.  portraits  : Portrait Anti-Fidget Gate (288x96, locked f0->f1 outer ROI <= 1.5 MAD,
                   active facial ROI >= 2.0 MAD, clean 2px arcade bevel).
  2.  characters : Hero & Boss Walk Fidelity Gate (strict --require-v2-heroes 960x840 56f HD
                   by default, pinned feet <= 1px V2 / <= 2px boss, headX <= 1.5px with
                   ignore_red_cloth guard on Arin, 0.0% chroma, 0 stray islands <= 8px,
                   V2 scorecard + D1 roll volume, I0!=I3 idle, f24/f47 height lock,
                   and top-layer f48/f50 smear pixel checks).
  3A. world      : World Objects & Sprites Gate (exact dims for all 13 world/corvid/race/
                   vertical-race sheets + 0.0% chroma across all sprite families).
  3B. stages     : Seamless Multi-Layer Stage Gate (midground cutout >= 28% & seamless alpha,
                   foreground transparency >= 80%, horizontal road & sky 2x wrap continuity).
  3C. sanctuary  : Living Sanctuary Integrity Gate (bg-corvid-sanctuary 480x360 zero baked
                   sky-bird blobs, corvid-sanctuary/corvid-elder talon maxY spread <= 1px,
                   PERCH_SLOTS bounds & zero Act 4 banner overlap).
  3D. race       : Race & Multi-Mode Assets Gate (race-bikes/hazards, vertical-bikes/hazards,
                   vertical-axis wrap on road-spire-ascent & wall-spire-ascent, and future
                   2D H+V wrap on floor-*.png).
  4A. ascii      : Phaser 4 BMFont ASCII Safety Gate (scans src/{scenes,entities,systems,
                   data,config}/ excluding comments & Studio-only DOM strings).
  4B. budget     : Pi Zero 2 W VRAM & Texture Ceiling Gate (active RGBA8 VRAM <= 72 MB
                   HARD FAIL / 64 MB WARN; single-texture max dim <= 1280px).
  5.  integrity  : Audio Catalog (21 tracks / 60 SFX), Banter (<=46 chars) & Cutscene
                   ASCII/wrap safety, BootScene <-> public/assets parity, and optional
                   dist-standalone HTML ceiling check (WARN > 15 MB, FAIL > 16 MB).

Usage:
  python3 tools/qa_asset_harness.py                     # Full CI suite
  python3 tools/qa_asset_harness.py --only portraits    # Targeted fast check
  python3 tools/qa_asset_harness.py --only sanctuary,race,integrity
  python3 tools/qa_asset_harness.py --json              # Machine-readable JSON report
  python3 tools/qa_asset_harness.py --warn-only         # Non-blocking dev report
  python3 tools/qa_asset_harness.py --strict            # Treat WARNs as FAIL
"""

from __future__ import annotations

import argparse
from collections import deque
import colorsys
from dataclasses import dataclass, field
import json
import math
from pathlib import Path
import re
import sys
import time
from typing import Any, Dict, List, Optional, Sequence, Set, Tuple
import xml.etree.ElementTree as ET
from PIL import Image, ImageChops, ImageDraw, ImageStat

REPO_ROOT = Path(__file__).resolve().parent.parent
ASSETS_DIR = REPO_ROOT / "public" / "assets"
ART_DIR = ASSETS_DIR / "art"
SPRITES_DIR = ASSETS_DIR / "sprites"
FONT_DIR = ASSETS_DIR / "font"
SRC_DIR = REPO_ROOT / "src"
STANDALONE_HTML_PATH = REPO_ROOT / "dist-standalone" / "streets-of-grump.html"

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
    "portrait-brian-anim.png": (48.5, 38.5, 22.0, 5.5, 3.4, (24, 33, 72, 44)),
    "portrait-arin-anim.png": (59.0, 62.0, 12.5, 6.2, 2.4, (45, 55, 73, 69)),
    "portrait-boss-conehead-anim.png": (51.5, 58.5, 12.0, 6.5, 2.2, (39, 51, 64, 66)),
    "portrait-boss-sven-anim.png": (54.5, 50.5, 12.0, 6.0, 2.2, (42, 44, 67, 57)),
    "portrait-boss-baki-anim.png": (47.0, 58.5, 12.5, 6.5, 2.2, (34, 51, 60, 66)),
    "portrait-boss-yujiro-anim.png": (48.0, 58.0, 14.5, 6.8, 2.2, (33, 50, 63, 66)),
    "portrait-boss-jk-anim.png": (49.5, 46.5, 9.5, 5.2, 2.2, (39, 41, 60, 52)),
    "portrait-corvid-elder-anim.png": (73.5, 39.0, 20.0, 13.0, 2.4, (53, 25, 94, 53)),
}
REQUIRED_PORTRAITS: List[str] = list(PORTRAIT_ROIS.keys())

# World sprite exact dimension specs: (filename, (w, h), required)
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
    ("vertical-bikes.png", (256, 192), True),
    ("vertical-hazards.png", (480, 192), True),
]

# Vertical-scrolling roads validated along the Y-axis in Gate 3D (excluded from horizontal Gate 3B)
VERTICAL_ROAD_ASSETS = {"road-spire-ascent.png"}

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
STANDALONE_WARN_MB = 15.0
STANDALONE_FAIL_MB = 16.0

BANTER_MAX_CHARS = 46
CUTSCENE_MAX_CHARS = 104
CUTSCENE_TARGET_CHARS = 96
CUTSCENE_MAX_WRAPPED_ROWS = 4
CUTSCENE_BODY_MAX_WIDTH_PX = 322

# Studio-only DOM metadata files (never fed into Phaser BitmapText)
STUDIO_ONLY_DATA_FILES = {
    "src/data/storyArc.ts",
}

ALL_CHECKS = (
    "portraits",
    "characters",
    "world",
    "stages",
    "sanctuary",
    "race",
    "ascii",
    "budget",
    "integrity",
)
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
    "corvid": "sanctuary",
    "ritual": "sanctuary",
    "vrace": "race",
    "racing": "race",
    "multimode": "race",
    "bmfont": "ascii",
    "vram": "budget",
    "pi": "budget",
    "audio": "integrity",
    "banter": "integrity",
    "parity": "integrity",
    "catalog": "integrity",
    "standalone": "integrity",
}


# ---------------------------------------------------------------------------
# Diagnostic Collector
# ---------------------------------------------------------------------------

@dataclass
class GateResult:
    name: str
    key: str = ""
    passed: int = 0
    skipped: int = 0
    warnings: List[str] = field(default_factory=list)
    failures: List[str] = field(default_factory=list)
    infos: List[str] = field(default_factory=list)
    metrics: Dict[str, Any] = field(default_factory=dict)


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
    ignore_red_cloth: bool = True,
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
        # Dense upper-skull band [5%..24%]; ignore red cape/scarf ONLY on non-red-torso heroes
        # (never strip red/maroon clothing such as Arin's open hoodie!).
        px = sheet_rgba.load()
        y0 = min(fh - 1, min_y + int(sh * 0.05))
        y1 = min(fh, min_y + max(3, int(sh * 0.24)))
        band_h = max(1, y1 - y0)
        col_counts: List[Tuple[int, int]] = []
        for x in range(fw):
            cnt = 0
            for y in range(y0, y1):
                r, g, b, a = px[ox + x, oy + y]
                if a >= 128 and (not ignore_red_cloth or not _is_red_cloth(r, g, b)):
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


def count_changed_pixels_between_frames(
    sheet_rgba: Image.Image,
    fi_a: int,
    fi_b: int,
    cols: int,
    fw: int,
    fh: int,
) -> int:
    """Count visibly distinct RGBA pixels between two frames in the same sheet."""
    ox_a, oy_a = (fi_a % cols) * fw, (fi_a // cols) * fh
    ox_b, oy_b = (fi_b % cols) * fw, (fi_b // cols) * fh
    raw_a = sheet_rgba.crop((ox_a, oy_a, ox_a + fw, oy_a + fh)).tobytes()
    raw_b = sheet_rgba.crop((ox_b, oy_b, ox_b + fw, oy_b + fh)).tobytes()
    changed = 0
    for i in range(0, len(raw_a), 4):
        aa, ab = raw_a[i + 3], raw_b[i + 3]
        if abs(aa - ab) >= 16:
            changed += 1
        elif aa >= 128 and ab >= 128:
            if (
                abs(raw_a[i] - raw_b[i]) >= 12
                or abs(raw_a[i + 1] - raw_b[i + 1]) >= 12
                or abs(raw_a[i + 2] - raw_b[i + 2]) >= 12
            ):
                changed += 1
    return changed


def count_visible_smear_pixels(
    smear_mask: bytearray,
    base_mask: bytearray,
    fw: int,
    fh: int,
    shift_range: range = range(-4, 5),
) -> int:
    """
    Measure opaque pixels in a smear frame (`f48`/`f50`) extending OUTSIDE the aligned
    base impact silhouette (`f17`/`f18`), searching horizontal body shifts `dx in [-4..4]`
    so body translation never inflates the smear count.
    """
    best_out = fw * fh
    for dx in shift_range:
        out = 0
        for y in range(fh):
            row = y * fw
            for x in range(fw):
                if smear_mask[row + x]:
                    bx = x - dx
                    if bx < 0 or bx >= fw or not base_mask[row + bx]:
                        out += 1
        if out < best_out:
            best_out = out
    return best_out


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


def check_characters(verbose: bool = False, require_v2_heroes: bool = True) -> GateResult:
    res = GateResult("Gate 2: Hero & Boss Walk Fidelity", key="characters")
    hero_paths = sorted(SPRITES_DIR.glob("hero-*.png"))
    boss_paths = sorted(SPRITES_DIR.glob("boss-*.png"))
    hero_metrics: Dict[str, Any] = {}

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
                f"{path.name}: expected 960x840 (56f HD) or 960x480 (32f), got {w}x{h}"
            )
            continue

        if require_v2_heroes and not is_v2:
            res.failures.append(
                f"{path.name}: legacy 32f sheet ({w}x{h}) rejected under --require-v2-heroes "
                f"(must be 960x840 56f HD!)"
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

        # Walk feet + headX stability (ignore_red_cloth=False for Arin's maroon hoodie!)
        ignore_red = "arin" not in path.name.lower()
        foot_ys = [bounds[fi][1] for fi in walk_indices if fi in bounds]
        head_xs = [
            measure_head_x_frame(
                im, masks[fi], (fi % cols) * fw, (fi // cols) * fh, fw, fh,
                bounds[fi][0], bounds[fi][1], "hero_v2" if is_v2 else "hero_legacy",
                ignore_red_cloth=ignore_red,
            )
            for fi in walk_indices if fi in masks
        ]
        foot_spread = (max(foot_ys) - min(foot_ys)) if foot_ys else 0
        head_spread = (max(head_xs) - min(head_xs)) if head_xs else 0.0
        max_foot_spread = 1 if is_v2 else 2

        if foot_spread > max_foot_spread:
            ok = False
            res.failures.append(
                f"{path.name}: walk footY spread {foot_spread}px > {max_foot_spread}px (footY={foot_ys})"
            )
        if head_spread > 1.5:
            ok = False
            res.failures.append(
                f"{path.name}: walk headX wobble {head_spread:.2f}px > 1.5px"
            )

        # V2 56-Frame HD Hero Strict Scorecard (#108) + Wave 5 Anti-Regression Checks (#141)
        v2_note = "32f-legacy"
        h_stat: Dict[str, Any] = {
            "dims": f"{w}x{h}",
            "v2_hd": is_v2,
            "foot_spread": foot_spread,
            "head_x_wobble": round(head_spread, 2),
            "chroma_px": chroma_total,
            "islands": len(tiny_found),
        }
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

            # Wave 5 Anti-Regression Check 1: D1 (f41) dodge roll non-collapse (bbox_h >= 40px)
            d1_h = (bounds[41][1] - bounds[41][0] + 1) if 41 in bounds else 0
            if d1_h < 40:
                ok = False
                res.failures.append(
                    f"{path.name}: V2 D1 (f41) dodge roll collapsed (bbox_h={d1_h}px < 40px)"
                )

            # Wave 5 Anti-Regression Check 2: I0 (f8) != I3 (f31) non-duplicate idle (>= 100 changed px)
            i0_i3_changed = (
                count_changed_pixels_between_frames(im, 8, 31, cols, fw, fh)
                if (8 in masks and 31 in masks)
                else 0
            )
            if i0_i3_changed < 100:
                ok = False
                res.failures.append(
                    f"{path.name}: V2 idle I0 (f8) vs I3 (f31) near-duplicate "
                    f"(changed_px={i0_i3_changed} < 100)"
                )

            # Wave 5 Anti-Regression Check 3: f24 vs f47 special-def height lock (|h24 - h47| <= 12px)
            h24 = (bounds[24][1] - bounds[24][0] + 1) if 24 in bounds else 0
            h47 = (bounds[47][1] - bounds[47][0] + 1) if 47 in bounds else 0
            sp_dh = abs(h24 - h47)
            if sp_dh > 12:
                ok = False
                res.failures.append(
                    f"{path.name}: V2 special_def height pop f24({h24}px) vs f47({h47}px) "
                    f"(|dH|={sp_dh}px > 12px)"
                )

            # Wave 5 Anti-Regression Check 4: f48/f50 visible smear pixels outside base f17/f18 (>= 35px)
            smear48 = (
                count_visible_smear_pixels(masks[48], masks[17], fw, fh)
                if (48 in masks and 17 in masks)
                else 0
            )
            smear50 = (
                count_visible_smear_pixels(masks[50], masks[18], fw, fh)
                if (50 in masks and 18 in masks)
                else 0
            )
            if smear48 < 35 or smear50 < 35:
                ok = False
                res.failures.append(
                    f"{path.name}: V2 punch smear buried beneath body "
                    f"(f48={smear48}px, f50={smear50}px; require >= 35px outside f17/f18)"
                )

            h_stat.update({
                "half_iou_max": round(max_half, 3),
                "torso_ret": round(torso_ret, 3),
                "consec_avg": round(avg_consec, 3),
                "upper_min": round(min_upper, 3),
                "d1_height_px": d1_h,
                "idle_i0_i3_changed_px": i0_i3_changed,
                "special_def_dh_px": sp_dh,
                "smear_f48_px": smear48,
                "smear_f50_px": smear50,
            })
            v2_note = (
                f"56f-HD halfIoU<={max_half:.2f} ret={torso_ret:.2f} "
                f"consecAvg={avg_consec:.2f} upperMin={min_upper:.2f} "
                f"D1={d1_h}px I0!=I3={i0_i3_changed}px spDef_dH={sp_dh}px smear={smear48}/{smear50}px"
            )

        hero_metrics[path.name] = h_stat
        if ok:
            res.passed += 1
            if verbose:
                res.infos.append(
                    f"  [PASS] {path.name:<22} {w}x{h} ({v2_note}) "
                    f"footSpread={foot_spread}px headX={head_spread:.2f}px chroma=0 islands=0"
                )

    res.metrics["heroes"] = hero_metrics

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
    # Note: vertical-scrolling roads (e.g. road-spire-ascent.png) are validated along Y in Gate 3D.
    for path in sorted(ART_DIR.glob("road-*.png")):
        if path.name in VERTICAL_ROAD_ASSETS:
            res.skipped += 1
            if verbose:
                res.infos.append(f"  [SKIP] {path.name:<28} vertical-axis road (validated in Gate 3D: race)")
            continue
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
# Gate 3C: Living Sanctuary Integrity Gate
# ---------------------------------------------------------------------------

def _count_dark_components(
    px: Any,
    x0: int,
    x1: int,
    y0: int,
    y1: int,
    predicate: Any,
    min_size: int = 12,
) -> List[int]:
    """Return sizes of 8-connected components matching `predicate(r, g, b)` with size >= min_size."""
    bw = x1 - x0 + 1
    bh = y1 - y0 + 1
    grid = bytearray(bw * bh)
    for y in range(bh):
        row_off = y * bw
        for x in range(bw):
            r, g, b = px[x0 + x, y0 + y]
            if predicate(r, g, b):
                grid[row_off + x] = 1
    visited = bytearray(bw * bh)
    blobs: List[int] = []
    for y in range(bh):
        row_off = y * bw
        for x in range(bw):
            idx = row_off + x
            if not grid[idx] or visited[idx]:
                continue
            q = deque([idx])
            visited[idx] = 1
            sz = 0
            while q:
                cur = q.popleft()
                sz += 1
                cy, cx = divmod(cur, bw)
                for dy in (-1, 0, 1):
                    ny = cy + dy
                    if ny < 0 or ny >= bh:
                        continue
                    nrow = ny * bw
                    for dx in (-1, 0, 1):
                        nx = cx + dx
                        if nx < 0 or nx >= bw:
                            continue
                        nidx = nrow + nx
                        if grid[nidx] and not visited[nidx]:
                            visited[nidx] = 1
                            q.append(nidx)
            if sz >= min_size:
                blobs.append(sz)
    return blobs


def check_sanctuary(verbose: bool = False) -> GateResult:
    res = GateResult("Gate 3C: Living Sanctuary Integrity", key="sanctuary")

    # 1. bg-corvid-sanctuary.png (480x360 RGB; zero baked sky-bird blobs)
    bg_path = ART_DIR / "bg-corvid-sanctuary.png"
    if not bg_path.exists():
        res.failures.append("Missing required sanctuary backdrop: public/assets/art/bg-corvid-sanctuary.png")
    else:
        with Image.open(bg_path) as raw:
            orig_mode = raw.mode
            im = raw.convert("RGB")
        w, h = im.size
        ok = True
        if (w, h) != (480, 360):
            ok = False
            res.failures.append(f"bg-corvid-sanctuary.png: expected 480x360, got {w}x{h}")
        if orig_mode != "RGB":
            ok = False
            res.failures.append(f"bg-corvid-sanctuary.png: expected RGB mode, got {orig_mode}")

        if (w, h) == (480, 360):
            px = im.load()
            # Full sky box (x=280..430, y=12..72): zero pitch-black silhouette blobs (max(r,g,b) < 22)
            # AND strictly open starry sky right of oak tip (x=308..430, y=12..72): zero lum < 22 blobs >= 12px.
            black_blobs = _count_dark_components(
                px, 280, 430, 12, 72,
                lambda r, g, b: max(r, g, b) < 22,
                min_size=12,
            )
            open_sky_blobs = _count_dark_components(
                px, 308, 430, 12, 72,
                lambda r, g, b: (0.299 * r + 0.587 * g + 0.114 * b) < 22.0,
                min_size=12,
            )
            if black_blobs or open_sky_blobs:
                ok = False
                res.failures.append(
                    f"bg-corvid-sanctuary.png: baked sky-bird blob(s) detected in open sky "
                    f"(black_blobs={black_blobs}, open_sky_lum_blobs={open_sky_blobs})"
                )
        if ok:
            res.passed += 1
            if verbose:
                res.infos.append(
                    "  [PASS] bg-corvid-sanctuary.png    480x360 RGB sky_bird_blobs=0"
                )

    # 2. corvid-sanctuary.png (256x192, 4x4, perched [0..6]) & corvid-elder.png (384x160, 4x2, perched [0..5])
    corvid_specs = [
        ("corvid-sanctuary.png", (256, 192), 4, 4, list(range(7))),
        ("corvid-elder.png", (384, 160), 4, 2, list(range(6))),
    ]
    for fname, exp_size, cols, rows, perched_frames in corvid_specs:
        path = SPRITES_DIR / fname
        if not path.exists():
            res.failures.append(f"Missing required sanctuary sprite: public/assets/sprites/{fname}")
            continue
        with Image.open(path) as raw:
            im = raw.convert("RGBA")
        w, h = im.size
        ok = True
        if (w, h) != exp_size:
            ok = False
            res.failures.append(f"{fname}: expected {exp_size[0]}x{exp_size[1]}, got {w}x{h}")
            continue
        fw, fh = w // cols, h // rows
        empty_frames: List[int] = []
        perched_max_ys: List[int] = []
        chroma_total = 0
        opaque_total = 0
        for fi in range(cols * rows):
            ox, oy = (fi % cols) * fw, (fi // cols) * fh
            _, op, _, max_y, ch, _, _ = extract_frame_mask_and_stats(im, ox, oy, fw, fh)
            chroma_total += ch
            opaque_total += op
            if op == 0:
                empty_frames.append(fi)
            elif fi in perched_frames:
                perched_max_ys.append(max_y)
        if empty_frames:
            ok = False
            res.failures.append(f"{fname}: empty frame(s) {empty_frames}")
        if chroma_total > 0:
            ok = False
            pct = chroma_total / max(1, opaque_total) * 100.0
            res.failures.append(f"{fname}: chroma-key fringe {chroma_total}px ({pct:.3f}%)")
        spread = (max(perched_max_ys) - min(perched_max_ys)) if perched_max_ys else 0
        if spread > 1:
            ok = False
            res.failures.append(
                f"{fname}: perched talon maxY spread {spread}px > 1px (maxY={perched_max_ys})"
            )
        if ok:
            res.passed += 1
            if verbose:
                res.infos.append(
                    f"  [PASS] {fname:<26} {w}x{h} ({cols*rows}/{cols*rows}f) "
                    f"talonSpread={spread}px chroma=0.0%"
                )

    # 3. Parse PERCH_SLOTS from src/scenes/CorvidRitualScene.ts
    ritual_path = SRC_DIR / "scenes" / "CorvidRitualScene.ts"
    if not ritual_path.exists():
        res.failures.append("Missing src/scenes/CorvidRitualScene.ts for PERCH_SLOTS validation")
    else:
        src = ritual_path.read_text(encoding="utf-8")
        m_ps = re.search(r"const\s+PERCH_SLOTS\s*:[^=]+=\s*\[(.*?)\n\];", src, re.S)
        if not m_ps:
            res.failures.append("Could not parse PERCH_SLOTS array in src/scenes/CorvidRitualScene.ts")
        else:
            block = m_ps.group(1)
            slots: List[Tuple[str, int, int, Optional[Tuple[int, int]]]] = []
            for m in re.finditer(r"\{\s*id:\s*'([^']+)'(.*?)\n\s*\}", block, re.S):
                sid = m.group(1)
                body = m.group(2)
                act4_m = re.search(r"act4Perch:\s*\{([^}]+)\}", body)
                primary_body = body[: act4_m.start()] if act4_m else body
                xm = re.search(r"\bx:\s*(\d+)", primary_body)
                ym = re.search(r"\by:\s*(\d+)", primary_body)
                if not xm or not ym:
                    continue
                px_v, py_v = int(xm.group(1)), int(ym.group(1))
                a4: Optional[Tuple[int, int]] = None
                if act4_m:
                    ax_m = re.search(r"\bx:\s*(\d+)", act4_m.group(1))
                    ay_m = re.search(r"\by:\s*(\d+)", act4_m.group(1))
                    if ax_m and ay_m:
                        a4 = (int(ax_m.group(1)), int(ay_m.group(1)))
                slots.append((sid, px_v, py_v, a4))

            if not slots:
                res.failures.append("PERCH_SLOTS parsed 0 entries in src/scenes/CorvidRitualScene.ts")
            else:
                ok = True
                for sid, sx, sy, a4 in slots:
                    if not (8 <= sx <= 472 and 48 <= sy <= 348):
                        ok = False
                        res.failures.append(
                            f"PERCH_SLOTS.{sid}: primary ({sx},{sy}) outside safe bounds [8..472, 48..348]"
                        )
                    ax, ay = a4 if a4 is not None else (sx, sy)
                    if not (8 <= ax <= 472 and 48 <= ay <= 348):
                        ok = False
                        res.failures.append(
                            f"PERCH_SLOTS.{sid}: act4Perch ({ax},{ay}) outside safe bounds [8..472, 48..348]"
                        )
                    if 67 <= ax <= 413 and 10 <= ay <= 74:
                        ok = False
                        res.failures.append(
                            f"PERCH_SLOTS.{sid}: Act 4 perch ({ax},{ay}) collides with banner box (67..413, 10..74)"
                        )
                res.metrics["perch_slot_count"] = len(slots)
                if ok:
                    res.passed += 1
                    if verbose:
                        res.infos.append(
                            f"  [PASS] PERCH_SLOTS ({len(slots)} slots)   all in [8..472, 48..348], 0 Act 4 banner overlaps"
                        )

    return res


# ---------------------------------------------------------------------------
# Gate 3D: Race & Multi-Mode Assets Gate
# ---------------------------------------------------------------------------

def _frame_xy_bounds(
    im_rgba: Image.Image,
    ox: int,
    oy: int,
    fw: int,
    fh: int,
) -> Tuple[int, int, int, int, int]:
    """Return `(opaque_px, min_x, max_x, min_y, max_y)` for a frame cell."""
    crop = im_rgba.crop((ox, oy, ox + fw, oy + fh))
    raw = crop.tobytes()
    op = 0
    min_x, max_x = fw, -1
    min_y, max_y = fh, -1
    for y in range(fh):
        row_byte = y * fw * 4
        for x in range(fw):
            if raw[row_byte + x * 4 + 3] >= 128:
                op += 1
                if x < min_x:
                    min_x = x
                if x > max_x:
                    max_x = x
                if y < min_y:
                    min_y = y
                if y > max_y:
                    max_y = y
    return op, min_x, max_x, min_y, max_y


def check_race(verbose: bool = False) -> GateResult:
    res = GateResult("Gate 3D: Race & Multi-Mode Assets", key="race")

    # 1. race-bikes.png (384x288, 4x3 of 96x96: 12/12 non-empty, ride noseX <= 2px, wheel bottomY <= 3px)
    rb_path = SPRITES_DIR / "race-bikes.png"
    if not rb_path.exists():
        res.failures.append("Missing required race sprite: public/assets/sprites/race-bikes.png")
    else:
        with Image.open(rb_path) as raw:
            im = raw.convert("RGBA")
        w, h = im.size
        ok = True
        if (w, h) != (384, 288):
            ok = False
            res.failures.append(f"race-bikes.png: expected 384x288, got {w}x{h}")
        else:
            chroma, opaque = count_chroma_fringe(im)
            if chroma > 0:
                ok = False
                res.failures.append(f"race-bikes.png: chroma-key fringe {chroma}px ({chroma/max(1,opaque)*100:.3f}%)")
            empty: List[int] = []
            ride_nose_xs: List[int] = []
            ride_bottom_ys: List[int] = []
            for row in range(3):
                for col in range(4):
                    fi = row * 4 + col
                    op, _, max_x, _, max_y = _frame_xy_bounds(im, col * 96, row * 96, 96, 96)
                    if op == 0:
                        empty.append(fi)
                    elif col in (0, 1):
                        ride_nose_xs.append(max_x)
                        ride_bottom_ys.append(max_y)
            if empty:
                ok = False
                res.failures.append(f"race-bikes.png: empty frames {empty}")
            nose_spread = (max(ride_nose_xs) - min(ride_nose_xs)) if ride_nose_xs else 0
            wheel_spread = (max(ride_bottom_ys) - min(ride_bottom_ys)) if ride_bottom_ys else 0
            if nose_spread > 2:
                ok = False
                res.failures.append(f"race-bikes.png: ride noseX spread {nose_spread}px > 2px ({ride_nose_xs})")
            if wheel_spread > 3:
                ok = False
                res.failures.append(f"race-bikes.png: wheel bottomY spread {wheel_spread}px > 3px ({ride_bottom_ys})")
            if ok:
                res.passed += 1
                if verbose:
                    res.infos.append(
                        f"  [PASS] race-bikes.png             384x288 (12/12f) "
                        f"rideNoseX={nose_spread}px wheelY={wheel_spread}px chroma=0.0%"
                    )

    # 2. race-hazards.png (576x192, 6x2 of 96x96: 12/12 non-empty, 0.0% chroma)
    rh_path = SPRITES_DIR / "race-hazards.png"
    if not rh_path.exists():
        res.failures.append("Missing required race sprite: public/assets/sprites/race-hazards.png")
    else:
        with Image.open(rh_path) as raw:
            im = raw.convert("RGBA")
        w, h = im.size
        ok = True
        if (w, h) != (576, 192):
            ok = False
            res.failures.append(f"race-hazards.png: expected 576x192, got {w}x{h}")
        else:
            chroma, opaque = count_chroma_fringe(im)
            if chroma > 0:
                ok = False
                res.failures.append(f"race-hazards.png: chroma-key fringe {chroma}px ({chroma/max(1,opaque)*100:.3f}%)")
            empty = []
            for row in range(2):
                for col in range(6):
                    op, *_ = _frame_xy_bounds(im, col * 96, row * 96, 96, 96)
                    if op == 0:
                        empty.append(row * 6 + col)
            if empty:
                ok = False
                res.failures.append(f"race-hazards.png: empty frames {empty}")
            if ok:
                res.passed += 1
                if verbose:
                    res.infos.append("  [PASS] race-hazards.png           576x192 (12/12f) chroma=0.0%")

    # 3. vertical-bikes.png (256x192, 4x3 of 64x64: 12/12 non-empty, 0% chroma, cross-row nose minY spread <= 2px)
    vb_path = SPRITES_DIR / "vertical-bikes.png"
    if not vb_path.exists():
        res.failures.append("Missing required vertical race sprite: public/assets/sprites/vertical-bikes.png")
    else:
        with Image.open(vb_path) as raw:
            im = raw.convert("RGBA")
        w, h = im.size
        ok = True
        if (w, h) != (256, 192):
            ok = False
            res.failures.append(f"vertical-bikes.png: expected 256x192, got {w}x{h}")
        else:
            chroma, opaque = count_chroma_fringe(im)
            if chroma > 0:
                ok = False
                res.failures.append(f"vertical-bikes.png: chroma-key fringe {chroma}px ({chroma/max(1,opaque)*100:.3f}%)")
            empty = []
            max_col_min_y_spread = 0
            all_min_ys: List[int] = []
            for col in range(4):
                col_min_ys: List[int] = []
                for row in range(3):
                    fi = row * 4 + col
                    op, _, _, min_y, _ = _frame_xy_bounds(im, col * 64, row * 64, 64, 64)
                    if op == 0:
                        empty.append(fi)
                    else:
                        col_min_ys.append(min_y)
                        all_min_ys.append(min_y)
                if col_min_ys:
                    sp = max(col_min_ys) - min(col_min_ys)
                    if sp > max_col_min_y_spread:
                        max_col_min_y_spread = sp
            if empty:
                ok = False
                res.failures.append(f"vertical-bikes.png: empty frames {empty}")
            if max_col_min_y_spread > 2:
                ok = False
                res.failures.append(
                    f"vertical-bikes.png: cross-row nose minY spread {max_col_min_y_spread}px > 2px"
                )
            if ok:
                res.passed += 1
                if verbose:
                    res.infos.append(
                        f"  [PASS] vertical-bikes.png         256x192 (12/12f) "
                        f"noseMinYSpread={max_col_min_y_spread}px chroma=0.0%"
                    )

    # 4. vertical-hazards.png (480x192, 5x2 of 96x96: 10/10 non-empty, 0.0% chroma)
    vh_path = SPRITES_DIR / "vertical-hazards.png"
    if not vh_path.exists():
        res.failures.append("Missing required vertical race sprite: public/assets/sprites/vertical-hazards.png")
    else:
        with Image.open(vh_path) as raw:
            im = raw.convert("RGBA")
        w, h = im.size
        ok = True
        if (w, h) != (480, 192):
            ok = False
            res.failures.append(f"vertical-hazards.png: expected 480x192, got {w}x{h}")
        else:
            chroma, opaque = count_chroma_fringe(im)
            if chroma > 0:
                ok = False
                res.failures.append(f"vertical-hazards.png: chroma-key fringe {chroma}px ({chroma/max(1,opaque)*100:.3f}%)")
            empty = []
            for row in range(2):
                for col in range(5):
                    op, *_ = _frame_xy_bounds(im, col * 96, row * 96, 96, 96)
                    if op == 0:
                        empty.append(row * 5 + col)
            if empty:
                ok = False
                res.failures.append(f"vertical-hazards.png: empty frames {empty}")
            if ok:
                res.passed += 1
                if verbose:
                    res.infos.append("  [PASS] vertical-hazards.png       480x192 (10/10f) chroma=0.0%")

    # 5. road-spire-ascent.png (320x256 RGB, vertical-axis seamless wrap y=h-1 | y=0)
    vr_road = ART_DIR / "road-spire-ascent.png"
    if not vr_road.exists():
        res.failures.append("Missing required vertical race road: public/assets/art/road-spire-ascent.png")
    else:
        with Image.open(vr_road) as raw:
            orig_mode = raw.mode
            im = raw.convert("RGB")
        w, h = im.size
        px = im.load()
        ok = True
        if (w, h) != (320, 256):
            ok = False
            res.failures.append(f"road-spire-ascent.png: expected 320x256, got {w}x{h}")
        if orig_mode != "RGB":
            ok = False
            res.failures.append(f"road-spire-ascent.png: expected RGB mode, got {orig_mode}")
        wrap_mad_y = (
            sum(abs(px[x, 0][c] - px[x, h - 1][c]) for x in range(w) for c in range(3))
            / (w * 3)
        )
        inner_rows = [h // 4, h // 2, (3 * h) // 4]
        inner_mad_y = (
            sum(
                abs(px[x, ry][c] - px[x, ry - 1][c])
                for ry in inner_rows
                for x in range(w)
                for c in range(3)
            )
            / (len(inner_rows) * w * 3)
        )
        ratio = wrap_mad_y / max(1.0, inner_mad_y)
        if wrap_mad_y > 14.0 or (inner_mad_y >= 1.5 and ratio > 2.25):
            ok = False
            res.failures.append(
                f"road-spire-ascent.png: broken vertical wrap seam "
                f"(wrapMAD_Y={wrap_mad_y:.2f} [<=14.0], innerMAD_Y={inner_mad_y:.2f}, ratio={ratio:.2f}x [<=2.25x])"
            )
        if ok:
            res.passed += 1
            if verbose:
                res.infos.append(
                    f"  [PASS] road-spire-ascent.png      {w}x{h} RGB wrapMAD_Y={wrap_mad_y:4.2f} "
                    f"(inner={inner_mad_y:4.2f}, {ratio:.2f}x)"
                )

    # 6. wall-spire-ascent.png (96x256 RGBA, vertical-axis seamless wrap y=h-1 | y=0)
    vr_wall = ART_DIR / "wall-spire-ascent.png"
    if not vr_wall.exists():
        res.failures.append("Missing required vertical race wall: public/assets/art/wall-spire-ascent.png")
    else:
        with Image.open(vr_wall) as raw:
            im = raw.convert("RGBA")
        w, h = im.size
        px = im.load()
        ok = True
        if (w, h) != (96, 256):
            ok = False
            res.failures.append(f"wall-spire-ascent.png: expected 96x256, got {w}x{h}")
        chroma, opaque = count_chroma_fringe(im)
        if chroma > 0:
            ok = False
            res.failures.append(f"wall-spire-ascent.png: chroma-key fringe {chroma}px ({chroma/max(1,opaque)*100:.3f}%)")
        raw_a = sum(abs(px[x, 0][3] - px[x, h - 1][3]) for x in range(w)) / w
        op_xs = [x for x in range(w) if px[x, 0][3] >= 128 or px[x, h - 1][3] >= 128]
        wrap_mad_y = (
            sum(abs(px[x, 0][c] - px[x, h - 1][c]) for x in op_xs for c in range(3))
            / (max(1, len(op_xs)) * 3)
        )
        if wrap_mad_y > 16.0 or raw_a > 2.0:
            ok = False
            res.failures.append(
                f"wall-spire-ascent.png: broken vertical wrap seam "
                f"(wrapMAD_Y={wrap_mad_y:.2f} [<=16.0], rawA={raw_a:.2f} [<=2.0])"
            )
        if ok:
            res.passed += 1
            if verbose:
                res.infos.append(
                    f"  [PASS] wall-spire-ascent.png      {w}x{h} RGBA wrapMAD_Y={wrap_mad_y:4.2f} "
                    f"rawA={raw_a:.2f} chroma=0.0%"
                )

    # 7. Auto-check future 2D tileable RoamingBossScene arenas (`floor-*.png`: H + V wrap)
    for floor_path in sorted(ART_DIR.glob("floor-*.png")):
        with Image.open(floor_path) as raw:
            im = raw.convert("RGB")
        w, h = im.size
        px = im.load()
        ok = True
        if max(w, h) > MAX_TEXTURE_DIM:
            ok = False
            res.failures.append(f"{floor_path.name}: dims {w}x{h} exceed {MAX_TEXTURE_DIM}px cap")
        mad_x = sum(abs(px[0, y][c] - px[w - 1, y][c]) for y in range(h) for c in range(3)) / (h * 3)
        mad_y = sum(abs(px[x, 0][c] - px[x, h - 1][c]) for x in range(w) for c in range(3)) / (w * 3)
        in_x = sum(
            abs(px[cx, y][c] - px[cx - 1, y][c])
            for cx in (w // 4, w // 2, (3 * w) // 4)
            for y in range(h)
            for c in range(3)
        ) / (3 * h * 3)
        in_y = sum(
            abs(px[x, ry][c] - px[x, ry - 1][c])
            for ry in (h // 4, h // 2, (3 * h) // 4)
            for x in range(w)
            for c in range(3)
        ) / (3 * w * 3)
        rx = mad_x / max(1.0, in_x)
        ry = mad_y / max(1.0, in_y)
        if mad_x > 16.0 or mad_y > 16.0 or (in_x >= 1.5 and rx > 2.25) or (in_y >= 1.5 and ry > 2.25):
            ok = False
            res.failures.append(
                f"{floor_path.name}: broken 2D H+V wrap seam "
                f"(wrapX={mad_x:.2f}/{rx:.2f}x, wrapY={mad_y:.2f}/{ry:.2f}x)"
            )
        if ok:
            res.passed += 1
            if verbose:
                res.infos.append(
                    f"  [PASS] {floor_path.name:<26} {w}x{h} 2D-wrap X={mad_x:4.2f}({rx:.2f}x) Y={mad_y:4.2f}({ry:.2f}x)"
                )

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
    res = GateResult("Gate 4A: Phaser 4 BMFont ASCII Safety", key="ascii")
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

    res.metrics["files_scanned"] = files_scanned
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
    res = GateResult("Gate 4B: Pi Zero 2 W VRAM & Texture Budget", key="budget")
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

    res.metrics = {
        "active_pngs": active_count,
        "vram_mb": round(vram_mb, 2),
        "vram_warn_mb": VRAM_WARN_MB,
        "vram_fail_mb": VRAM_HARD_FAIL_MB,
        "disk_mb": round(disk_mb, 2),
        "max_dim_px": max_dim_seen,
        "max_dim_asset": max_dim_name,
    }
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
# Gate 5: Audio Catalog, Banter/Cutscene Length, ASCII & Boot/Standalone Parity
# ---------------------------------------------------------------------------

def _load_bmfont_advances(xml_path: Path) -> Dict[int, int]:
    if not xml_path.exists():
        return {}
    tree = ET.parse(xml_path)
    return {int(c.attrib["id"]): int(c.attrib["xadvance"]) for c in tree.findall(".//char")}


def _count_wrapped_bmfont_rows(text: str, adv: Dict[int, int], max_w: int) -> int:
    if not text:
        return 0
    sp_w = adv.get(32, 7)
    rows = 1
    cur_w = 0
    for word in text.split(" "):
        ww = sum(adv.get(ord(ch), 10) for ch in word)
        if cur_w == 0:
            cur_w = ww
        elif cur_w + sp_w + ww <= max_w:
            cur_w += sp_w + ww
        else:
            rows += 1
            cur_w = ww
    return rows


def _extract_const_str_array(src: str, name: str) -> List[str]:
    m = re.search(rf"const\s+{name}\s*=\s*\[(.*?)\]", src, re.S)
    return re.findall(r"'([^']+)'", m.group(1)) if m else []


def check_integrity(verbose: bool = False) -> GateResult:
    res = GateResult("Gate 5: Audio, Banter, Cutscene & Boot/Standalone Parity", key="integrity")

    # 1. MusicTrack union === RAW_TRACKS keys === MUSIC_TRACK_CATALOG IDs
    types_src = (SRC_DIR / "types" / "game.ts").read_text(encoding="utf-8")
    tracks_src = (SRC_DIR / "audio" / "tracks.ts").read_text(encoding="utf-8")
    m_mt = re.search(r"export\s+type\s+MusicTrack\s*=(.*?);", types_src, re.S)
    mt_union = set(re.findall(r"'([^']+)'", m_mt.group(1))) if m_mt else set()

    m_rt = re.search(
        r"const\s+RAW_TRACKS\s*:[^=]+=\s*\{(.*?)\n\};\s*\n\s*export\s+const\s+TRACKS",
        tracks_src,
        re.S,
    )
    raw_keys = set(re.findall(r"^\s{2}([a-z0-9_]+)\s*:\s*\{", m_rt.group(1), re.M)) if m_rt else set()

    m_cat = re.search(r"export\s+const\s+MUSIC_TRACK_CATALOG\s*:[^=]+=\s*\[(.*?)\];", tracks_src, re.S)
    cat_ids = set(re.findall(r"\bid:\s*'([^']+)'", m_cat.group(1))) if m_cat else set()

    music_ok = bool(mt_union) and (mt_union == raw_keys == cat_ids)
    if not music_ok:
        res.failures.append(
            f"MusicTrack catalog mismatch: union={len(mt_union)}, RAW_TRACKS={len(raw_keys)}, "
            f"MUSIC_TRACK_CATALOG={len(cat_ids)} "
            f"(union^raw={sorted(mt_union ^ raw_keys)}, union^cat={sorted(mt_union ^ cat_ids)})"
        )
    else:
        res.passed += 1
        if verbose:
            res.infos.append(
                f"  [PASS] MusicTrack === RAW_TRACKS === MUSIC_TRACK_CATALOG ({len(mt_union)}/{len(mt_union)})"
            )

    # 2. SfxName union === sfx.ts switch cases === SFX_CATALOG IDs
    sfx_src = (SRC_DIR / "audio" / "sfx.ts").read_text(encoding="utf-8")
    m_sn = re.search(r"export\s+type\s+SfxName\s*=(.*?);", sfx_src, re.S)
    sfx_union = set(re.findall(r"'([^']+)'", m_sn.group(1))) if m_sn else set()

    m_sc = re.search(r"export\s+const\s+SFX_CATALOG\s*:[^=]+=\s*\[(.*?)\];", sfx_src, re.S)
    sfx_cat = set(re.findall(r"\bid:\s*'([^']+)'", m_sc.group(1))) if m_sc else set()

    m_sw = re.search(r"switch\s*\(\s*name\s*\)\s*\{(.*)", sfx_src, re.S)
    sfx_cases = set(re.findall(r"case\s+'([^']+)'\s*:", m_sw.group(1))) if m_sw else set()

    sfx_ok = bool(sfx_union) and (sfx_union == sfx_cases == sfx_cat)
    if not sfx_ok:
        res.failures.append(
            f"SfxName catalog mismatch: union={len(sfx_union)}, switch={len(sfx_cases)}, "
            f"SFX_CATALOG={len(sfx_cat)} "
            f"(union^switch={sorted(sfx_union ^ sfx_cases)}, union^cat={sorted(sfx_union ^ sfx_cat)})"
        )
    else:
        res.passed += 1
        if verbose:
            res.infos.append(
                f"  [PASS] SfxName === sfx.ts switch === SFX_CATALOG ({len(sfx_union)}/{len(sfx_union)})"
            )

    # 3. Validate all static fmSynth.sfx / safeSfx / playTrack / music: string literals across runtime src/
    bad_sfx_refs: List[str] = []
    bad_music_refs: List[str] = []
    for path in sorted(SRC_DIR.rglob("*.ts")):
        if "studio" in path.parts:
            continue
        cleaned = strip_ts_comments_preserve_lines(path.read_text(encoding="utf-8"))
        rel = path.relative_to(REPO_ROOT).as_posix()
        for name in re.findall(r"(?:fmSynth\.sfx|safeSfx)\(\s*'([a-z0-9_]+)'", cleaned):
            if name not in sfx_union:
                bad_sfx_refs.append(f"{rel}:'{name}'")
        for m_trk in re.findall(
            r"(?:fmSynth\.playTrack\(\s*'([a-z0-9_]+)'|\bmusic\s*:\s*'([a-z0-9_]+)')", cleaned
        ):
            trk = m_trk[0] or m_trk[1]
            if trk not in mt_union:
                bad_music_refs.append(f"{rel}:'{trk}'")
    if bad_sfx_refs or bad_music_refs:
        if bad_sfx_refs:
            res.failures.append(f"Unknown SFX literal call(s): {', '.join(bad_sfx_refs[:8])}")
        if bad_music_refs:
            res.failures.append(f"Unknown MusicTrack literal ref(s): {', '.join(bad_music_refs[:8])}")
    else:
        res.passed += 1
        if verbose:
            res.infos.append("  [PASS] Runtime audio string literals: 0 invalid SFX/MusicTrack references")

    # 4. IN_STAGE_BANTER printable ASCII (32..126) & length <= 46 chars
    banter_path = SRC_DIR / "data" / "banter.ts"
    banter_src = strip_ts_comments_preserve_lines(banter_path.read_text(encoding="utf-8"))
    banter_texts = re.findall(r"\btext:\s*'([^']*)'", banter_src)
    banter_ok = bool(banter_texts)
    banter_max_len = 0
    for idx, line in enumerate(banter_texts, 1):
        banter_max_len = max(banter_max_len, len(line))
        if any(ord(ch) < 32 or ord(ch) > 126 for ch in line):
            banter_ok = False
            res.failures.append(f"src/data/banter.ts entry #{idx}: non-ASCII character in '{line[:40]}'")
        if len(line) > BANTER_MAX_CHARS:
            banter_ok = False
            res.failures.append(
                f"src/data/banter.ts entry #{idx}: length {len(line)} > {BANTER_MAX_CHARS} chars ('{line}')"
            )
    if banter_ok:
        res.passed += 1
        if verbose:
            res.infos.append(
                f"  [PASS] IN_STAGE_BANTER ({len(banter_texts)} lines)  "
                f"100% ASCII 32..126, maxLen={banter_max_len}/{BANTER_MAX_CHARS}"
            )

    # 5. Cutscene lines in src/data/cutscenes.ts: printable ASCII (32..126) & box-fit wrap safety
    cutscene_path = SRC_DIR / "data" / "cutscenes.ts"
    cutscene_src = strip_ts_comments_preserve_lines(cutscene_path.read_text(encoding="utf-8"))
    cutscene_texts = re.findall(r"\btext:\s*'([^']*)'", cutscene_src)
    adv12 = _load_bmfont_advances(FONT_DIR / "arcade-font-12.xml")
    cutscene_ok = bool(cutscene_texts)
    cs_max_len = 0
    cs_max_rows = 0
    over_target_96 = 0
    for idx, line in enumerate(cutscene_texts, 1):
        cs_max_len = max(cs_max_len, len(line))
        rows = _count_wrapped_bmfont_rows(line, adv12, CUTSCENE_BODY_MAX_WIDTH_PX)
        cs_max_rows = max(cs_max_rows, rows)
        if len(line) > CUTSCENE_TARGET_CHARS:
            over_target_96 += 1
        if any(ord(ch) < 32 or ord(ch) > 126 for ch in line):
            cutscene_ok = False
            res.failures.append(f"src/data/cutscenes.ts line #{idx}: non-ASCII character in '{line[:40]}'")
        if len(line) > CUTSCENE_MAX_CHARS or rows > CUTSCENE_MAX_WRAPPED_ROWS:
            cutscene_ok = False
            res.failures.append(
                f"src/data/cutscenes.ts line #{idx}: overflow risk (len={len(line)} [<=104], "
                f"rows={rows} [<={CUTSCENE_MAX_WRAPPED_ROWS}]): '{line[:56]}...'"
            )
    if cutscene_ok:
        res.passed += 1
        if verbose:
            extra_note = (
                f" ({over_target_96} legacy Wave 3/4 lines 97..{cs_max_len}ch still <=4 rows)"
                if over_target_96
                else ""
            )
            res.infos.append(
                f"  [PASS] CUTSCENES ({len(cutscene_texts)} lines)        "
                f"100% ASCII 32..126, maxLen={cs_max_len}/{CUTSCENE_MAX_CHARS}, "
                f"maxRows={cs_max_rows}/{CUTSCENE_MAX_WRAPPED_ROWS}{extra_note}"
            )

    # 6. BootScene.ts <-> public/assets active PNG parity (0 missing, 0 orphaned)
    boot_src = (SRC_DIR / "scenes" / "BootScene.ts").read_text(encoding="utf-8")
    chars_src = (SRC_DIR / "data" / "characters.ts").read_text(encoding="utf-8")
    enemies_src = (SRC_DIR / "data" / "enemies.ts").read_text(encoding="utf-8")

    boot_pngs: Set[str] = set()
    for rel in re.findall(r"resolveAsset\(\s*'([^']+\.png)'\s*\)", boot_src):
        boot_pngs.add(rel)
    for k in _extract_const_str_array(boot_src, "KEY_ART_KEYS"):
        boot_pngs.add(f"assets/art/{k}.png")
    for pid in _extract_const_str_array(boot_src, "PORTRAIT_IDS"):
        boot_pngs.add(f"assets/art/portrait-{pid}.png")
        boot_pngs.add(f"assets/art/hud-{pid}.png")
    for k in _extract_const_str_array(boot_src, "BOSS_ELDER_ANIM_PORTRAIT_KEYS"):
        boot_pngs.add(f"assets/art/{k}.png")
    for k in _extract_const_str_array(boot_src, "STAGE_PARALLAX_KEYS"):
        boot_pngs.add(f"assets/art/{k}.png")

    m_bk = re.search(r"for\s*\(\s*const\s+bk\s+of\s*\[(.*?)\]\s*\)", boot_src, re.S)
    if m_bk:
        for bk in re.findall(r"'([^']+)'", m_bk.group(1)):
            boot_pngs.add(f"assets/sprites/{bk}.png")

    for block in re.split(r"\n\s*\{", chars_src):
        if re.search(r"unlocked:\s*true\b", block):
            tk = re.search(r"textureKey:\s*'([^']+)'", block)
            pa = re.search(r"portraitAnimKey:\s*'([^']+)'", block)
            hid = re.search(r"id:\s*'([^']+)'", block)
            if tk:
                boot_pngs.add(f"assets/sprites/{tk.group(1)}.png")
            if pa:
                boot_pngs.add(f"assets/art/{pa.group(1)}.png")
            elif hid:
                boot_pngs.add(f"assets/art/portrait-{hid.group(1)}-anim.png")

    for tk in re.findall(r"textureKey:\s*'([^']+)'", enemies_src):
        boot_pngs.add(f"assets/sprites/{tk}.png")

    disk_pngs: Set[str] = set()
    for sub in ("art", "sprites", "font"):
        folder = ASSETS_DIR / sub
        if not folder.exists():
            continue
        for p in folder.rglob("*.png"):
            if is_active_runtime_png(p):
                disk_pngs.add(p.relative_to(REPO_ROOT / "public").as_posix())

    missing_on_disk = sorted(boot_pngs - disk_pngs)
    orphaned_on_disk = sorted(disk_pngs - boot_pngs)
    if missing_on_disk or orphaned_on_disk:
        if missing_on_disk:
            res.failures.append(
                f"BootScene.ts loads missing PNG(s) not on disk: {missing_on_disk[:8]}"
            )
        if orphaned_on_disk:
            res.failures.append(
                f"Orphaned active PNG(s) on disk not loaded by BootScene.ts: {orphaned_on_disk[:8]}"
            )
    else:
        res.passed += 1
        if verbose:
            res.infos.append(
                f"  [PASS] BootScene <-> public/assets parity ({len(boot_pngs)}/{len(disk_pngs)} active PNGs, 0 missing, 0 orphaned)"
            )

    # 7. Optional dist-standalone/streets-of-grump.html ceiling check (WARN > 15.0 MB, FAIL > 16.0 MB)
    standalone_mb: Optional[float] = None
    if STANDALONE_HTML_PATH.exists():
        standalone_mb = STANDALONE_HTML_PATH.stat().st_size / (1024.0 * 1024.0)
        if standalone_mb > STANDALONE_FAIL_MB:
            res.failures.append(
                f"dist-standalone/streets-of-grump.html is {standalone_mb:.2f} MB > {STANDALONE_FAIL_MB:.1f} MB FAIL ceiling"
            )
        elif standalone_mb > STANDALONE_WARN_MB:
            res.warnings.append(
                f"dist-standalone/streets-of-grump.html is {standalone_mb:.2f} MB > {STANDALONE_WARN_MB:.1f} MB WARN ceiling"
            )
        else:
            res.passed += 1
            if verbose:
                res.infos.append(
                    f"  [PASS] dist-standalone/streets-of-grump.html {standalone_mb:.2f} MB / {STANDALONE_FAIL_MB:.1f} MB ceiling"
                )
    else:
        res.skipped += 1
        if verbose:
            res.infos.append(
                "  [SKIP] dist-standalone/streets-of-grump.html not built yet (optional check)"
            )

    res.metrics = {
        "music_tracks": len(mt_union),
        "sfx_count": len(sfx_union),
        "banter_lines": len(banter_texts),
        "banter_max_len": banter_max_len,
        "cutscene_lines": len(cutscene_texts),
        "cutscene_max_len": cs_max_len,
        "cutscene_max_rows": cs_max_rows,
        "boot_png_parity_count": len(boot_pngs),
        "standalone_html_mb": round(standalone_mb, 2) if standalone_mb is not None else None,
    }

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
        help="Escalate warnings to hard failures.",
    )
    parser.add_argument(
        "--require-v2-heroes",
        action=argparse.BooleanOptionalAction,
        default=True,
        help="Require every hero-*.png to be a 960x840 56-frame HD sheet (default: enabled).",
    )
    parser.add_argument(
        "--json",
        dest="json_output",
        action="store_true",
        help="Print clean machine-readable JSON report to stdout.",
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

    def run_gate(key: str) -> GateResult:
        if key == "portraits":
            g = check_portraits(verbose=args.verbose)
        elif key == "characters":
            g = check_characters(verbose=args.verbose, require_v2_heroes=args.require_v2_heroes)
        elif key == "world":
            g = check_world(verbose=args.verbose)
        elif key == "stages":
            g = check_stages(verbose=args.verbose)
        elif key == "sanctuary":
            g = check_sanctuary(verbose=args.verbose)
        elif key == "race":
            g = check_race(verbose=args.verbose)
        elif key == "ascii":
            g = check_ascii(verbose=args.verbose)
        elif key == "budget":
            g = check_budget(verbose=args.verbose)
        elif key == "integrity":
            g = check_integrity(verbose=args.verbose)
        else:
            raise ValueError(f"Unhandled gate key: {key}")
        g.key = key
        return g

    total_pass = 0
    total_skip = 0
    total_warn = 0
    total_fail = 0
    gate_payloads: List[Dict[str, Any]] = []
    combined_metrics: Dict[str, Any] = {}

    if not args.json_output:
        print("======================================================================")
        print(" STREETS OF GRUMP — AUTOMATED ASSET & TASTE QUALITY-GATE HARNESS")
        print("======================================================================")

    for key in selected:
        g = run_gate(key)
        if args.strict and g.warnings:
            g.failures.extend(f"[STRICT] {w}" for w in g.warnings)
            g.warnings.clear()

        status = "FAIL" if g.failures else ("WARN" if g.warnings else "PASS")
        if not args.json_output:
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
        if g.metrics:
            combined_metrics[key] = g.metrics
        gate_payloads.append(
            {
                "key": g.key,
                "name": g.name,
                "status": status,
                "passed": g.passed,
                "skipped": g.skipped,
                "warnings": g.warnings,
                "failures": g.failures,
                "infos": [line.strip() for line in g.infos],
                "metrics": g.metrics,
            }
        )

    elapsed = time.monotonic() - t0
    overall = "PASS" if total_fail == 0 else ("WARN-ONLY" if args.warn_only else "FAIL")

    if args.json_output:
        report = {
            "overall": overall,
            "strict": args.strict,
            "require_v2_heroes": args.require_v2_heroes,
            "elapsed_sec": round(elapsed, 3),
            "summary": {
                "passed": total_pass,
                "warn": total_warn,
                "fail": total_fail,
                "skip": total_skip,
            },
            "metrics": combined_metrics,
            "gates": gate_payloads,
        }
        print(json.dumps(report, indent=2))
    else:
        print("\n----------------------------------------------------------------------")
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
