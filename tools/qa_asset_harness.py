#!/usr/bin/env python3
"""
Streets of Grump — Permanent Automated Asset & Taste Quality-Gate Harness (v3.0).

Pure Python + Pillow (NO numpy!) CI quality gate enforcing every enshrined
lesson from Waves 1-6 (see docs/QUALITY_GATES.md):
  1.  portraits  : Calm 4-Frame Portrait Gate (384x96, locked outROI_MAD == 0.00 on BOTH
                   f0->f1 and f0->f2, monotonic 0 < inROI_MAD(f0,f1) < inROI_MAD(f0,f2) <= 36.0,
                   clean 2px bevel on all 4 frames, plus CutsceneScene.ts anti-strobe static check).
  2.  characters : Hero, Boss, Enemy & Biker Fidelity Gate (strict --require-v3-heroes 960x960
                   64f by default: Walk10 adjFullIoU [0.58..0.84], halfFullMax <= 0.79, torsoRet >= 0.85,
                   Sprint6 headX <= 2.5px, Idle4 footSpan <= 3px, D1/I0!=I3/h24-h47/smear checks,
                   64/64 weaponSockets.ts alpha > 0 check; plus ALL 5 16f bosses [8..13,1,2],
                   ALL 9 16f regular enemies + miniboss-jock [8..15], and ALL 3 6f bikers 864x120).
  3A. world      : World Objects & Sprites Gate (exact dims for all 15 sheets incl. held-weapons
                   720x60 12f, items 648x36 18f, hand-clasps 64x96 4x6, fx-weapons 288x96 6x2
                   with 0 empty, 0.00% chroma, 0 stray islands).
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
  5.  integrity  : Audio Catalog (21/21 tracks + 21/21 audio/*.mp3 <-> trackManifest.ts parity,
                   65/65 SFX incl. 5 v3.0 weapon SFX), Banter (<=46 chars) & Cutscene ASCII/wrap,
                   BootScene <-> public/assets/{art,sprites,font} parity (audio/*.mp3 lazy-streamed),
                   and optional dist-standalone HTML ceiling check (WARN > 15 MiB, FAIL > 16 MiB).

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
import subprocess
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
AUDIO_DIR = ASSETS_DIR / "audio"
SRC_DIR = REPO_ROOT / "src"
STANDALONE_HTML_PATH = REPO_ROOT / "dist-standalone" / "streets-of-grump.html"

# ---------------------------------------------------------------------------
# Constants & Canonical Contracts
# ---------------------------------------------------------------------------

PORTRAIT_FRAME_SIZE = 96
PORTRAIT_NUM_FRAMES = 4
PORTRAIT_STRIP_SIZE = (PORTRAIT_FRAME_SIZE * PORTRAIT_NUM_FRAMES, PORTRAIT_FRAME_SIZE)  # 384x96
PORTRAIT_OUTSIDE_ROI_MAX_MAD = 0.0
PORTRAIT_INSIDE_ROI_MIN_MAD = 2.0
PORTRAIT_INSIDE_ROI_MAX_MAD = 36.0
PORTRAIT_F3_MIN_MAD = 3.0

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
    "portrait-boss-jk-anim.png": (46.0, 52.5, 16.0, 10.0, 2.4, (30, 42, 62, 64)),
    # Every head of the abomination talks, so its region covers the whole cluster.
    "portrait-boss-jk-beast-anim.png": (48.0, 40.0, 46.0, 38.0, 6.0, (2, 2, 94, 78)),
    "portrait-corvid-elder-anim.png": (73.5, 39.0, 20.0, 13.0, 2.4, (53, 25, 94, 53)),
}
REQUIRED_PORTRAITS: List[str] = list(PORTRAIT_ROIS.keys())

# World sprite exact dimension specs: (filename, (w, h), required, strict_cell_grid_or_None)
# When strict_cell_grid=(cols, rows) is set, Gate 3A enforces 0 empty cells, 0.00% chroma, and 0 stray islands <= 8px.
WORLD_SPRITE_SPECS: List[Tuple[str, Tuple[int, int], bool, Optional[Tuple[int, int]]]] = [
    ("props.png", (1224, 96), True, None),
    ("items.png", (648, 36), True, (18, 1)),
    ("held-weapons.png", (720, 60), True, (12, 1)),
    ("hand-clasps.png", (64, 96), True, (4, 6)),
    ("fx-weapons.png", (288, 96), True, (6, 2)),
    ("fx.png", (432, 360), True, None),
    ("seagull.png", (144, 36), True, None),
    ("corvid.png", (192, 36), True, None),
    ("go-arrow.png", (192, 48), True, None),
    ("corvid-sanctuary.png", (256, 192), True, None),
    ("corvid-elder.png", (384, 160), True, None),
    ("race-bikes.png", (384, 288), True, None),
    ("race-hazards.png", (576, 192), True, None),
    ("vertical-bikes.png", (256, 192), True, None),
    ("vertical-hazards.png", (480, 192), True, None),
]

# Vertical-scrolling roads validated along the Y-axis in Gate 3D (excluded from horizontal Gate 3B)
VERTICAL_ROAD_ASSETS = {"road-spire-ascent.png"}

# Additional runtime RGBA sprite families audited for 0.0% chroma fringe
EXTRA_CHROMA_SPRITE_GLOBS = ("biker-*.png", "enemy-*.png", "miniboss-*.png", "corvid-fx.png", "mutation-*.png")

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
STUDIO_AUDIO_MAX_MIB = 13.0  # keep in sync with tools/qa_audio_audit.py MAX_TOTAL_MIB

REQUIRED_V3_SFX = (
    "gun_laser",
    "gun_smg",
    "gun_arcane",
    "grenade_bounce",
    "gun_empty_click",
)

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
    "enemy": "characters",
    "enemies": "characters",
    "biker": "characters",
    "bikers": "characters",
    "walk": "characters",
    "walks": "characters",
    "sprite": "world",
    "sprites": "world",
    "weapons": "world",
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
# Gate 1: Calm 4-Frame Portrait Anti-Fidget & Anti-Strobe Gate (v3.0)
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
    res = GateResult("Gate 1: Calm 4-Frame Portraits & Anti-Strobe")
    found_paths = sorted(ART_DIR.glob("portrait-*-anim.png"))
    found_names = {p.name for p in found_paths}
    portrait_metrics: Dict[str, Any] = {}

    for req in REQUIRED_PORTRAITS:
        if req not in found_names:
            res.failures.append(f"Missing required animated portrait strip: public/assets/art/{req}")

    for path in found_paths:
        with Image.open(path) as im_raw:
            im = im_raw.convert("RGB")
        if im.size != PORTRAIT_STRIP_SIZE:
            res.failures.append(
                f"{path.name}: expected {PORTRAIT_STRIP_SIZE[0]}x{PORTRAIT_STRIP_SIZE[1]} (4f), "
                f"got {im.size[0]}x{im.size[1]}"
            )
            continue

        frames = [
            im.crop((i * PORTRAIT_FRAME_SIZE, 0, (i + 1) * PORTRAIT_FRAME_SIZE, PORTRAIT_FRAME_SIZE))
            for i in range(PORTRAIT_NUM_FRAMES)
        ]
        f0, f1, f2, f3 = frames

        # Bevel parity check across all 4 frames (outer 1px border must be (12,12,24))
        bevel_ok = True
        for fi, fr in enumerate(frames):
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
        out_mad_01 = sum(ImageStat.Stat(diff01, mask=outside_mask).mean) / 3.0
        in_mad_01 = sum(ImageStat.Stat(diff01, mask=roi_mask).mean) / 3.0

        diff02 = ImageChops.difference(f0, f2)
        out_mad_02 = sum(ImageStat.Stat(diff02, mask=outside_mask).mean) / 3.0
        in_mad_02 = sum(ImageStat.Stat(diff02, mask=roi_mask).mean) / 3.0

        diff03 = ImageChops.difference(f0, f3)
        f3_mad = sum(ImageStat.Stat(diff03).mean) / 3.0

        ok = True
        if out_mad_01 > PORTRAIT_OUTSIDE_ROI_MAX_MAD:
            ok = False
            res.failures.append(
                f"{path.name}: f0->f1 leaked outside facial ROI "
                f"(outROI_MAD={out_mad_01:.2f} != 0.00). Run `python3 tools/stabilize_portraits.py`."
            )
        if out_mad_02 > PORTRAIT_OUTSIDE_ROI_MAX_MAD:
            ok = False
            res.failures.append(
                f"{path.name}: f0->f2 leaked outside facial ROI "
                f"(outROI_MAD={out_mad_02:.2f} != 0.00). Run `python3 tools/stabilize_portraits.py`."
            )
        if not (0.0 < in_mad_01 < in_mad_02 <= PORTRAIT_INSIDE_ROI_MAX_MAD):
            ok = False
            res.failures.append(
                f"{path.name}: non-monotonic or excessive facial ROI progression "
                f"(inROI f1={in_mad_01:.2f}, f2={in_mad_02:.2f}; require 0 < f1 < f2 <= {PORTRAIT_INSIDE_ROI_MAX_MAD:.1f})"
            )
        elif in_mad_01 < PORTRAIT_INSIDE_ROI_MIN_MAD:
            ok = False
            res.failures.append(
                f"{path.name}: dead/static f1 inside facial ROI "
                f"(inROI_MAD={in_mad_01:.2f} < {PORTRAIT_INSIDE_ROI_MIN_MAD:.1f})."
            )
        if f3_mad < PORTRAIT_F3_MIN_MAD:
            ok = False
            res.failures.append(
                f"{path.name}: f3 battle-shout/prophecy frame nearly identical to f0 (MAD={f3_mad:.2f})."
            )

        portrait_metrics[path.name] = {
            "dims": f"{im.size[0]}x{im.size[1]}",
            "f01_out_mad": round(out_mad_01, 2),
            "f01_in_mad": round(in_mad_01, 2),
            "f02_out_mad": round(out_mad_02, 2),
            "f02_in_mad": round(in_mad_02, 2),
            "f03_full_mad": round(f3_mad, 2),
        }

        if ok:
            res.passed += 1
            if verbose:
                res.infos.append(
                    f"  [PASS] {path.name:<34} 384x96 outROI={out_mad_01:.2f}/{out_mad_02:.2f} "
                    f"inROI={in_mad_01:5.2f}->{in_mad_02:5.2f} f3_MAD={f3_mad:4.1f}"
                )

    # Static anti-strobe check on src/scenes/CutsceneScene.ts
    cutscene_scene_path = SRC_DIR / "scenes" / "CutsceneScene.ts"
    if not cutscene_scene_path.exists():
        res.failures.append("Missing src/scenes/CutsceneScene.ts for portrait anti-strobe check")
    else:
        cs_code = strip_ts_comments_preserve_lines(cutscene_scene_path.read_text(encoding="utf-8"))
        strobe_issues: List[str] = []
        if re.search(r"\bisDramaticLine\b", cs_code):
            strobe_issues.append("legacy `isDramaticLine` emotion-strobe helper found")
        if re.search(r"startLine\([^)]*,\s*3\s*\)", cs_code):
            strobe_issues.append("`portraitTalk.startLine(..., 3)` passes f3 hold in CutsceneScene")
        if re.search(r"setTexture\(\s*animKey\s*,\s*[23]\s*\)", cs_code):
            strobe_issues.append("direct `setTexture(animKey, 2|3)` bypasses calm talking envelope")
        if re.search(r"\?\s*2\s*:\s*1\b|\?\s*1\s*:\s*2\b|\?\s*3\s*:", cs_code):
            strobe_issues.append("binary f1<->f2 or f3 ternary strobing detected")
        if not re.search(r"\bportraitTalk\.update\s*\(", cs_code):
            strobe_issues.append("missing `PortraitTalkController` `.update(...)` wiring")
        if strobe_issues:
            res.failures.append(
                f"CutsceneScene.ts portrait anti-strobe violation: {'; '.join(strobe_issues)}"
            )
        else:
            res.passed += 1
            if verbose:
                res.infos.append(
                    "  [PASS] CutsceneScene.ts                  0 isDramaticLine / 0 f1<->f2 / 0 f3 speech strobing"
                )

    res.metrics["portraits"] = portrait_metrics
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

    if mode == "jk_face":
        # Boss J.K.: anchor on warm peach face pixels in upper 45%, ignoring billowing purple cloak crests
        px = sheet_rgba.load()
        min_x = fw
        max_x = -1
        for y in range(min_y, max_y + 1):
            row_off = y * fw
            for x in range(fw):
                if mask[row_off + x]:
                    if x < min_x:
                        min_x = x
                    if x > max_x:
                        max_x = x
        bw = max(1, max_x - min_x + 1) if max_x >= min_x else fw
        x0 = max(0, min_x + int(bw * 0.25))
        x1 = min(fw, min_x + int(bw * 0.92))
        y0 = max(0, min_y + int(sh * 0.02))
        y1 = min(fh, min_y + max(4, int(sh * 0.45)))
        for y in range(y0, y1):
            for x in range(x0, x1):
                r, g, b, a = px[ox + x, oy + y]
                if a >= 128 and r > 170 and g > 110 and b > 90 and (r - b) > 18 and (r - g) > 8:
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


def extract_leg_mask(mask: bytearray, fw: int, fh: int, min_y: int, max_y: int) -> Set[Tuple[int, int]]:
    """Extract lower-body/leg opaque coordinate set (bottom 35% of sprite height)."""
    sh = max(1, max_y - min_y + 1)
    leg_y0 = min(fh - 1, min_y + int(sh * 0.65))
    out: Set[Tuple[int, int]] = set()
    for y in range(leg_y0, min(fh, max_y + 1)):
        row_off = y * fw
        for x in range(fw):
            if mask[row_off + x]:
                out.add((x, y))
    return out


def set_iou(a: Set[Tuple[int, int]], b: Set[Tuple[int, int]]) -> float:
    if not a and not b:
        return 1.0
    union = len(a | b)
    return (len(a & b) / float(union)) if union else 0.0


def measure_foot_span(mask: bytearray, fw: int, fh: int, min_y: int, max_y: int) -> int:
    """Measure horizontal boot span across the bottom 16% (min 6px) of the sprite."""
    sh = max(1, max_y - min_y + 1)
    foot_y0 = max(min_y, max_y - max(6, int(sh * 0.16)))
    min_x = fw
    max_x = -1
    for y in range(foot_y0, min(fh, max_y + 1)):
        row_off = y * fw
        for x in range(fw):
            if mask[row_off + x]:
                if x < min_x:
                    min_x = x
                if x > max_x:
                    max_x = x
    return (max_x - min_x + 1) if max_x >= min_x else 0


def parse_weapon_sockets_by_frame() -> Dict[str, Dict[int, Tuple[int, int]]]:
    """Parse `WEAPON_SOCKETS.<hero>.byFrame` integer `(x, y)` sockets from src/data/weaponSockets.ts."""
    ws_path = SRC_DIR / "data" / "weaponSockets.ts"
    if not ws_path.exists():
        return {}
    src = strip_ts_comments_preserve_lines(ws_path.read_text(encoding="utf-8"))
    out: Dict[str, Dict[int, Tuple[int, int]]] = {}
    hero_pat = re.compile(
        r"\b([a-z0-9_]+)\s*:\s*\{\s*handClaspRow\s*:\s*\d+.*?byFrame\s*:\s*\{(.*?)\n\s*\}\s*,",
        re.S,
    )
    frame_pat = re.compile(r"\b(\d+)\s*:\s*\{\s*x\s*:\s*(-?\d+)\s*,\s*y\s*:\s*(-?\d+)")
    for m in hero_pat.finditer(src):
        hid = m.group(1)
        by_frame_block = m.group(2)
        frames_map: Dict[int, Tuple[int, int]] = {}
        for fm in frame_pat.finditer(by_frame_block):
            frames_map[int(fm.group(1))] = (int(fm.group(2)), int(fm.group(3)))
        out[hid] = frames_map
    return out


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


def check_characters(
    verbose: bool = False,
    require_v3_heroes: bool = True,
    require_v2_heroes: bool = True,
) -> GateResult:
    res = GateResult("Gate 2: Hero, Boss, Enemy & Biker Fidelity (v3.0)", key="characters")
    hero_paths = sorted(SPRITES_DIR.glob("hero-*.png"))
    boss_paths = sorted(SPRITES_DIR.glob("boss-*.png"))
    enemy_paths = sorted(list(SPRITES_DIR.glob("enemy-*.png")) + list(SPRITES_DIR.glob("miniboss-*.png")))
    biker_paths = sorted(SPRITES_DIR.glob("biker-*.png"))

    hero_metrics: Dict[str, Any] = {}
    boss_metrics: Dict[str, Any] = {}
    enemy_metrics: Dict[str, Any] = {}
    biker_metrics: Dict[str, Any] = {}
    parsed_sockets = parse_weapon_sockets_by_frame()

    if not hero_paths:
        res.failures.append("No hero-*.png sheets found in public/assets/sprites/")
    if not boss_paths:
        res.failures.append("No boss-*.png sheets found in public/assets/sprites/")
    if not enemy_paths:
        res.failures.append("No enemy-*.png / miniboss-*.png sheets found in public/assets/sprites/")
    if not biker_paths:
        res.failures.append("No biker-*.png sheets found in public/assets/sprites/")

    # --- Heroes (100f 1200x1200 V4 or 64f 960x960 V3 strict default) ---
    for path in hero_paths:
        with Image.open(path) as raw:
            im = raw.convert("RGBA")
        w, h = im.size
        is_v4 = False
        if (w, h) == (960, 480):
            is_v2 = False
            is_v3 = False
            cols = 8
            walk_indices = list(range(8))
            sprint_indices: List[int] = []
            idle_indices = [8, 9, 10, 31]
            required_non_empty = list(range(29))
            total_frames = 32
        elif (w, h) == (960, 840):
            is_v2 = True
            is_v3 = False
            cols = 8
            walk_indices = [0, 1, 2, 3, 4, 5, 6, 7, 29, 30]
            sprint_indices = [34, 35, 36, 37, 38, 39]
            idle_indices = [8, 9, 10, 31]
            required_non_empty = list(range(56))
            total_frames = 56
        elif (w, h) == (960, 960):
            is_v2 = True
            is_v3 = True
            cols = 8
            walk_indices = [0, 1, 2, 3, 4, 5, 6, 7, 29, 30]
            sprint_indices = [34, 35, 36, 37, 38, 39]
            idle_indices = [8, 9, 10, 31]
            required_non_empty = list(range(64))
            total_frames = 64
        elif (w, h) == (1200, 1200):
            is_v2 = True
            is_v3 = True
            is_v4 = True
            cols = 10
            walk_indices = [0, 1, 2, 3, 4, 5, 6, 7, 29, 30]
            sprint_indices = [34, 35, 66, 36, 37, 38, 67, 39]
            idle_indices = [8, 9, 64, 10, 65, 31]
            required_non_empty = list(range(100))
            total_frames = 100
        else:
            res.failures.append(
                f"{path.name}: expected 1200x1200 (100f V4), 960x960 (64f V3), 960x840 (56f V2), or 960x480 (32f), got {w}x{h}"
            )
            continue

        if require_v3_heroes and not is_v3:
            res.failures.append(
                f"{path.name}: non-V3 hero sheet ({w}x{h}, {total_frames}f) rejected under --require-v3-heroes "
                f"(must be 1200x1200 100f V4 or 960x960 64f V3!)"
            )
            continue
        if require_v2_heroes and not is_v2:
            res.failures.append(
                f"{path.name}: legacy 32f sheet ({w}x{h}) rejected under --require-v2-heroes "
                f"(must be 1200x1200 100f V4, 960x960 64f V3, or 960x840 56f HD!)"
            )
            continue

        fw = fh = 120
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
            res.failures.append(f"{path.name}: empty required frames in 0..{total_frames - 1}: {empty_req[:8]}")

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

        # V2/V3 Hero Strict Scorecard (#108, #141, #167, #168, #188)
        hero_note = "32f-legacy"
        h_stat: Dict[str, Any] = {
            "dims": f"{w}x{h}",
            "v4_100f": is_v4,
            "v3_64f": is_v3,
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
            max_consec = max(consec_ious)
            min_upper = min(upper_ious)

            if max_half > 0.79:
                ok = False
                res.failures.append(
                    f"{path.name}: Walk10 halfFullMax {max_half:.4f} > 0.79 "
                    f"(pairs={[round(v, 3) for v in half_ious]}) — duplicate single-leg hop!"
                )
            if torso_ret < 0.85:
                ok = False
                res.failures.append(
                    f"{path.name}: Walk10 3/4 torso retention {torso_ret:.3f} < 0.85 "
                    f"(walk={sum(walk_torsos)/len(walk_torsos):.1f}px vs idle={idle_torso:.1f}px)"
                )
            if is_v3 and (max_consec > 0.84 or min_consec < 0.58):
                ok = False
                res.failures.append(
                    f"{path.name}: V3 Walk10 adjFullIoU out of smooth range [0.58..0.84] "
                    f"(min={min_consec:.3f}, max={max_consec:.3f}, pairs={[round(v, 3) for v in consec_ious]})"
                )
            if avg_consec < 0.65 or min_consec < 0.48 or min_upper < 0.70:
                ok = False
                res.failures.append(
                    f"{path.name}: Walk10 consecutive IoU failed "
                    f"(avg={avg_consec:.3f} [>=0.65], min={min_consec:.3f} [>=0.48], "
                    f"upperMin={min_upper:.3f} [>=0.70])"
                )

            # Wave 6B Sprint headX lock (<= 2.5px — bans SP1 head-snap!)
            sprint_hxs = [
                measure_head_x_frame(
                    im, masks[fi], (fi % cols) * fw, (fi // cols) * fh, fw, fh,
                    bounds[fi][0], bounds[fi][1], "hero_v2",
                    ignore_red_cloth=ignore_red,
                )
                for fi in sprint_indices if fi in masks
            ]
            sprint_hx_rng = (max(sprint_hxs) - min(sprint_hxs)) if sprint_hxs else 0.0
            if sprint_hx_rng > 2.5:
                ok = False
                res.failures.append(
                    f"{path.name}: Sprint{len(sprint_indices)} headX_range {sprint_hx_rng:.2f}px > 2.5px "
                    f"(SP1 head-snap! hxs={[round(v, 1) for v in sprint_hxs]})"
                )

            # Wave 6B Idle foot-span pin (<= 3px — bans idle boot sliding!)
            idle_fspans = [
                measure_foot_span(masks[fi], fw, fh, bounds[fi][0], bounds[fi][1])
                for fi in idle_indices if fi in masks
            ]
            idle_fspan_rng = (max(idle_fspans) - min(idle_fspans)) if idle_fspans else 0
            if idle_fspan_rng > 3:
                ok = False
                res.failures.append(
                    f"{path.name}: Idle{len(idle_indices)} foot_span_range {idle_fspan_rng}px > 3px "
                    f"(boot sliding! spans={idle_fspans})"
                )

            # Wave 5 Anti-Regression Check 1: D1 (f41) dodge roll non-collapse (bbox_h >= 40px)
            d1_h = (bounds[41][1] - bounds[41][0] + 1) if 41 in bounds else 0
            if d1_h < 40:
                ok = False
                res.failures.append(
                    f"{path.name}: D1 (f41) dodge roll collapsed (bbox_h={d1_h}px < 40px)"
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
                    f"{path.name}: idle I0 (f8) vs I3 (f31) near-duplicate "
                    f"(changed_px={i0_i3_changed} < 100)"
                )

            # Wave 5 Anti-Regression Check 3: f24 vs f47 special-def height lock (|h24 - h47| <= 12px)
            h24 = (bounds[24][1] - bounds[24][0] + 1) if 24 in bounds else 0
            h47 = (bounds[47][1] - bounds[47][0] + 1) if 47 in bounds else 0
            sp_dh = abs(h24 - h47)
            if sp_dh > 12:
                ok = False
                res.failures.append(
                    f"{path.name}: special_def height pop f24({h24}px) vs f47({h47}px) "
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
                    f"{path.name}: punch smear buried beneath body "
                    f"(f48={smear48}px, f50={smear50}px; require >= 35px outside f17/f18)"
                )

            # Wave 6B Weapon Socket Alpha Sanity Check (src/data/weaponSockets.ts byFrame -> alpha > 0!)
            hero_id = path.stem.replace("hero-", "")
            hero_socks = parsed_sockets.get(hero_id, {})
            bad_sockets: List[Tuple[int, int, int, int]] = []
            missing_sockets: List[int] = []
            im_px = im.load()
            for fi in range(total_frames):
                if fi not in hero_socks:
                    missing_sockets.append(fi)
                    continue
                sx, sy = hero_socks[fi]
                px_x = 60 + sx
                px_y = 114 - sy
                ox, oy = (fi % cols) * fw, (fi // cols) * fh
                if not (0 <= px_x < fw and 0 <= px_y < fh):
                    bad_sockets.append((fi, px_x, px_y, -1))
                else:
                    alpha = im_px[ox + px_x, oy + px_y][3]
                    if alpha <= 0:
                        bad_sockets.append((fi, px_x, px_y, alpha))

            if is_v3 and missing_sockets:
                ok = False
                res.failures.append(
                    f"{path.name}: weaponSockets.ts missing byFrame entries for {hero_id}: {missing_sockets[:8]}"
                )
            if bad_sockets:
                ok = False
                sample = ", ".join(f"f{fi}@({px},{py},a={a})" for fi, px, py, a in bad_sockets[:6])
                res.failures.append(
                    f"{path.name}: weaponSockets.ts has {len(bad_sockets)} empty-air socket(s) (alpha<=0): {sample}"
                )

            h_stat.update({
                "half_iou_max": round(max_half, 4),
                "torso_ret": round(torso_ret, 3),
                "adj_min": round(min_consec, 3),
                "adj_max": round(max_consec, 3),
                "consec_avg": round(avg_consec, 3),
                "upper_min": round(min_upper, 3),
                "sprint_head_x_rng": round(sprint_hx_rng, 2),
                "idle_foot_span_rng": idle_fspan_rng,
                "d1_height_px": d1_h,
                "idle_i0_i3_changed_px": i0_i3_changed,
                "special_def_dh_px": sp_dh,
                "smear_f48_px": smear48,
                "smear_f50_px": smear50,
                "sockets_ok": len(hero_socks) - len(bad_sockets),
                "sockets_total": total_frames,
            })
            tag = "100f-V4" if is_v4 else ("64f-V3" if is_v3 else "56f-HD")
            hero_note = (
                f"{tag} adj=[{min_consec:.2f}..{max_consec:.2f}] half<={max_half:.3f} ret={torso_ret:.2f} "
                f"spHX={sprint_hx_rng:.2f} idlFS={idle_fspan_rng}px D1={d1_h} I0!=I3={i0_i3_changed} "
                f"spDH={sp_dh} smr={smear48}/{smear50} sock={len(hero_socks)-len(bad_sockets)}/{total_frames}"
            )

        hero_metrics[path.name] = h_stat
        if ok:
            res.passed += 1
            if verbose:
                res.infos.append(
                    f"  [PASS] {path.name:<22} {w}x{h} ({hero_note}) "
                    f"footSpread={foot_spread}px headX={head_spread:.2f}px chroma=0 islands=0"
                )

    res.metrics["heroes"] = hero_metrics

    # --- ALL 16f Bosses (8f walk [8..13, 1, 2]) ---
    # (cell, head_mode, max_head_x, allow_hover). allow_hover skips the opposite-leg check: both
    # Rowling forms hide the leg swap (long coat and same-colour trousers, spider limbs).
    boss_expected_specs: Dict[str, Tuple[int, str, float, bool]] = {
        "boss-baki.png": (144, "skull_top", 1.5, False),
        "boss-conehead.png": (160, "cone_orange", 2.5, False),
        "boss-sven.png": (160, "skull_top", 1.5, False),
        "boss-yujiro.png": (160, "skull_top", 1.5, False),
        "boss-jk.png": (160, "jk_face", 1.5, True),
        "boss-jk-beast.png": (208, "skull_top", 1.5, True),
    }
    for path in boss_paths:
        with Image.open(path) as raw:
            im = raw.convert("RGBA")
        w, h = im.size
        if path.name in boss_expected_specs:
            cell, head_mode, max_head_x, allow_hover = boss_expected_specs[path.name]
            expected_dims = {(cell * 4, cell * 4), (cell * 8, cell * 6)}
        else:
            head_mode, max_head_x, allow_hover = "skull_top", 1.5, False
            cell = w // 4
            expected_dims = {(c * 4, c * r) for c in (144, 160, 208) for r in (2, 4)} | {
                (c * 8, c * 6) for c in (144, 160)
            }

        if (w, h) not in expected_dims:
            res.failures.append(
                f"{path.name}: invalid boss sheet dims {w}x{h} (expected one of {sorted(expected_dims)})"
            )
            continue

        is_v4_boss = (w == cell * 8 and h == cell * 6)
        cols = 8 if is_v4_boss else 4
        rows = 6 if is_v4_boss else (h // cell)
        total_frames = cols * rows
        if is_v4_boss:
            walk_indices = [8, 9, 10, 11, 16, 12, 13, 1, 2, 17]
        elif total_frames >= 16:
            walk_indices = [8, 9, 10, 11, 12, 13, 1, 2]
        else:
            walk_indices = [1, 2, 3]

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

        if foot_spread > 1:
            ok = False
            res.failures.append(
                f"{path.name}: boss walk footY spread {foot_spread}px > 1px (footY={foot_ys})"
            )
        if head_spread > max_head_x:
            ok = False
            res.failures.append(
                f"{path.name}: boss walk headX wobble {head_spread:.2f}px > {max_head_x:.1f}px"
            )

        half_leg_avg = 0.0
        torso_ret = 1.0
        if len(walk_indices) in (8, 10) and all(fi in masks for fi in walk_indices) and 0 in masks:
            half_n = len(walk_indices) // 2
            leg_masks = {fi: extract_leg_mask(masks[fi], cell, cell, bounds[fi][0], bounds[fi][1]) for fi in walk_indices}
            half_legs = [set_iou(leg_masks[walk_indices[k]], leg_masks[walk_indices[k + half_n]]) for k in range(half_n)]
            half_leg_avg = sum(half_legs) / len(half_legs)
            idle_tw = measure_torso_width(masks[0], cell, cell, bounds[0][0], bounds[0][1])
            walk_tws = [measure_torso_width(masks[fi], cell, cell, bounds[fi][0], bounds[fi][1]) for fi in walk_indices]
            torso_ret = (sum(walk_tws) / len(walk_tws)) / max(1.0, idle_tw)

            if torso_ret < 0.84:
                ok = False
                res.failures.append(
                    f"{path.name}: boss 3/4 torso retention {torso_ret:.3f} < 0.84"
                )
            if not allow_hover and half_leg_avg > 0.68:
                ok = False
                res.failures.append(
                    f"{path.name}: boss walk halfLegIoU {half_leg_avg:.3f} > 0.68 "
                    f"(pairs={[round(v, 2) for v in half_legs]}) — single-leg hop!"
                )

        boss_metrics[path.name] = {
            "dims": f"{w}x{h}",
            "frames": total_frames,
            "foot_spread": foot_spread,
            "head_x_wobble": round(head_spread, 2),
            "half_leg_iou": round(half_leg_avg, 3),
            "torso_ret": round(torso_ret, 3),
            "hover": allow_hover,
        }
        if ok:
            res.passed += 1
            if verbose:
                leg_note = "hover" if allow_hover else f"halfLeg={half_leg_avg:.3f}"
                res.infos.append(
                    f"  [PASS] {path.name:<22} {w}x{h} ({total_frames}f 8w) "
                    f"{leg_note} ret={torso_ret:.2f} footSpread={foot_spread}px headX={head_spread:.2f}px chroma=0 islands=0"
                )

    res.metrics["bosses"] = boss_metrics

    # --- ALL 9 16f Regular Enemies + miniboss-jock (8f walk [8..15], hover glide allowed on enemy-blackmage) ---
    enemy_expected_specs: Dict[str, Tuple[int, bool]] = {
        "enemy-corner.png": (120, False),
        "enemy-subcrawl.png": (120, False),
        "enemy-spati.png": (120, False),
        "enemy-raver.png": (120, False),
        "enemy-artgoth.png": (120, False),
        "enemy-blackmage.png": (120, True),
        "enemy-docker.png": (144, False),
        "enemy-darknut.png": (144, False),
        "miniboss-jock.png": (144, False),
    }
    for path in enemy_paths:
        with Image.open(path) as raw:
            im = raw.convert("RGBA")
        w, h = im.size
        if path.name in enemy_expected_specs:
            cell, allow_hover = enemy_expected_specs[path.name]
            expected_sizes = {(cell * 4, cell * 4), (cell * 6, cell * 4), (cell * 6, cell * 5), (cell * 6, cell * 6)}
        else:
            allow_hover = False
            if w % 6 == 0 and h in ((w // 6) * 4, (w // 6) * 5, (w // 6) * 6):
                cell = w // 6
            else:
                cell = w // 4
            expected_sizes = {(cell * 4, cell * 4), (cell * 6, cell * 4), (cell * 6, cell * 5), (cell * 6, cell * 6)}

        if (w, h) not in expected_sizes:
            res.failures.append(
                f"{path.name}: expected {cell*6}x{cell*6} (36f V4 6x6), {cell*6}x{cell*5} (30f V4 6x5), {cell*6}x{cell*4} (24f V4 6x4), or {cell*4}x{cell*4} (16f 4x4), got {w}x{h}"
            )
            continue

        is_v4_enemy = (w == cell * 6 and h in (cell * 4, cell * 5, cell * 6))
        cols = 6 if is_v4_enemy else 4
        rows = h // cell
        total_frames = cols * rows
        walk_indices = list(range(8, 16))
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
                bounds[fi][0], bounds[fi][1], "skull_top"
            )
            for fi in walk_indices if fi in masks
        ]
        foot_spread = (max(foot_ys) - min(foot_ys)) if foot_ys else 0
        head_spread = (max(head_xs) - min(head_xs)) if head_xs else 0.0

        if foot_spread > 1:
            ok = False
            res.failures.append(
                f"{path.name}: enemy walk footY spread {foot_spread}px > 1px (footY={foot_ys})"
            )
        if head_spread > 1.5:
            ok = False
            res.failures.append(
                f"{path.name}: enemy walk headX wobble {head_spread:.2f}px > 1.5px"
            )

        half_leg_avg = 0.0
        torso_ret = 1.0
        if all(fi in masks for fi in walk_indices) and 0 in masks:
            leg_masks = {fi: extract_leg_mask(masks[fi], cell, cell, bounds[fi][0], bounds[fi][1]) for fi in walk_indices}
            half_legs = [set_iou(leg_masks[walk_indices[k]], leg_masks[walk_indices[k + 4]]) for k in range(4)]
            half_leg_avg = sum(half_legs) / len(half_legs)
            idle_tw = measure_torso_width(masks[0], cell, cell, bounds[0][0], bounds[0][1])
            walk_tws = [measure_torso_width(masks[fi], cell, cell, bounds[fi][0], bounds[fi][1]) for fi in walk_indices]
            torso_ret = (sum(walk_tws) / len(walk_tws)) / max(1.0, idle_tw)

            if torso_ret < 0.84:
                ok = False
                res.failures.append(
                    f"{path.name}: enemy 3/4 torso retention {torso_ret:.3f} < 0.84"
                )
            if not allow_hover and half_leg_avg > 0.68:
                ok = False
                res.failures.append(
                    f"{path.name}: enemy walk halfLegIoU {half_leg_avg:.3f} > 0.68 "
                    f"(pairs={[round(v, 2) for v in half_legs]}) — single-leg hop!"
                )

        enemy_metrics[path.name] = {
            "dims": f"{w}x{h}",
            "frames": total_frames,
            "foot_spread": foot_spread,
            "head_x_wobble": round(head_spread, 2),
            "half_leg_iou": round(half_leg_avg, 3),
            "torso_ret": round(torso_ret, 3),
            "hover": allow_hover,
        }
        if ok:
            res.passed += 1
            if verbose:
                leg_note = "hover" if allow_hover else f"halfLeg={half_leg_avg:.3f}"
                res.infos.append(
                    f"  [PASS] {path.name:<22} {w}x{h} (16f 8w) "
                    f"{leg_note} ret={torso_ret:.2f} footSpread={foot_spread}px headX={head_spread:.2f}px chroma=0 islands=0"
                )

    res.metrics["enemies"] = enemy_metrics

    # --- ALL 3 6f Bikers (864x120 = 6x1 of 144x120, ride [0..3], headX <= 1.5px, footSpread <= 1px) ---
    for path in biker_paths:
        with Image.open(path) as raw:
            im = raw.convert("RGBA")
        w, h = im.size
        if (w, h) != (864, 120):
            res.failures.append(f"{path.name}: expected 864x120 (6f 6x1), got {w}x{h}")
            continue

        fw, fh = 144, 120
        total_frames = 6
        ride_indices = [0, 1, 2, 3]
        masks = {}
        bounds = {}
        chroma_total = 0
        opaque_total = 0
        tiny_found = []
        empty_frames = []

        for fi in range(total_frames):
            ox = fi * fw
            m, op, min_y, max_y, ch, _, t_sizes = extract_frame_mask_and_stats(im, ox, 0, fw, fh)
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

        foot_ys = [bounds[fi][1] for fi in ride_indices if fi in bounds]
        top_ys = [bounds[fi][0] for fi in ride_indices if fi in bounds]
        head_xs = [
            measure_head_x_frame(
                im, masks[fi], fi * fw, 0, fw, fh, bounds[fi][0], bounds[fi][1], "skull_top"
            )
            for fi in ride_indices if fi in masks
        ]
        foot_spread = (max(foot_ys) - min(foot_ys)) if foot_ys else 0
        top_pop = (max(top_ys) - min(top_ys)) if top_ys else 0
        head_spread = (max(head_xs) - min(head_xs)) if head_xs else 0.0

        if foot_spread > 1:
            ok = False
            res.failures.append(f"{path.name}: biker ride footY spread {foot_spread}px > 1px")
        if head_spread > 1.5:
            ok = False
            res.failures.append(f"{path.name}: biker ride headX wobble {head_spread:.2f}px > 1.5px")
        max_top_pop = 2 if "fantasy" in path.name else 1
        if top_pop > max_top_pop:
            ok = False
            res.failures.append(f"{path.name}: biker ride vertical topPop {top_pop}px > {max_top_pop}px")

        biker_metrics[path.name] = {
            "dims": f"{w}x{h}",
            "frames": total_frames,
            "foot_spread": foot_spread,
            "top_pop": top_pop,
            "head_x_wobble": round(head_spread, 2),
        }
        if ok:
            res.passed += 1
            if verbose:
                res.infos.append(
                    f"  [PASS] {path.name:<22} {w}x{h} (6f 4r) "
                    f"topPop={top_pop}px footSpread={foot_spread}px headX={head_spread:.2f}px chroma=0 islands=0"
                )

    res.metrics["bikers"] = biker_metrics

    # --- Companion Super Special sheets (super-*.png: 960x120 = 8x1 of 120x120) ---
    super_metrics: Dict[str, Any] = {}
    for path in sorted(SPRITES_DIR.glob("super-*.png")):
        with Image.open(path) as raw:
            im = raw.convert("RGBA")
        w, h = im.size
        fw, fh = 120, 120
        ok = True
        if w > MAX_TEXTURE_DIM or h > MAX_TEXTURE_DIM:
            ok = False
            res.failures.append(f"{path.name}: dimension {w}x{h} exceeds MAX_TEXTURE_DIM {MAX_TEXTURE_DIM}")
        if w % fw != 0 or h % fh != 0 or (w // fw) * (h // fh) < 8:
            ok = False
            res.failures.append(f"{path.name}: expected grid of {fw}x{fh} with >=8 frames, got {w}x{h}")
            continue
        cols = w // fw
        rows = h // fh
        total_frames = cols * rows
        empty_frames = []
        tiny_found = []
        chroma_total = 0
        opaque_total = 0
        for fi in range(total_frames):
            ox, oy = (fi % cols) * fw, (fi // cols) * fh
            _, op, _, _, ch, _, t_sizes = extract_frame_mask_and_stats(im, ox, oy, fw, fh)
            chroma_total += ch
            opaque_total += op
            if op == 0:
                empty_frames.append(fi)
            for tsz in t_sizes:
                tiny_found.append((fi, tsz))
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
        super_metrics[path.name] = {"dims": f"{w}x{h}", "frames": total_frames, "chroma": chroma_total}
        if ok:
            res.passed += 1
            if verbose:
                res.infos.append(
                    f"  [PASS] {path.name:<22} {w}x{h} ({total_frames}f super) chroma=0 islands=0"
                )
    if super_metrics:
        res.metrics["supers"] = super_metrics

    return res


# ---------------------------------------------------------------------------
# Gate 3A: World Objects & Sprites Gate
# ---------------------------------------------------------------------------

def check_world(verbose: bool = False) -> GateResult:
    res = GateResult("Gate 3A: World Objects & Sprites")
    checked: Set[str] = set()

    for filename, expected_size, required, strict_grid in WORLD_SPRITE_SPECS:
        path = SPRITES_DIR / filename
        if not path.exists():
            if required:
                res.failures.append(f"Missing required sprite: public/assets/sprites/{filename}")
            else:
                res.skipped += 1
                res.warnings.append(
                    f"{filename}: optional asset not yet generated"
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

        grid_note = ""
        if strict_grid is not None and im.size == expected_size:
            cols, rows = strict_grid
            fw, fh = expected_size[0] // cols, expected_size[1] // rows
            total_cells = cols * rows
            empty_cells: List[int] = []
            tiny_cells: List[Tuple[int, int]] = []
            for fi in range(total_cells):
                ox, oy = (fi % cols) * fw, (fi // cols) * fh
                _, op, _, _, _, _, t_sizes = extract_frame_mask_and_stats(im, ox, oy, fw, fh)
                if op == 0:
                    empty_cells.append(fi)
                for tsz in t_sizes:
                    tiny_cells.append((fi, tsz))
            if empty_cells:
                ok = False
                res.failures.append(f"{filename}: empty cell(s) {empty_cells[:8]} in {cols}x{rows} grid")
            if tiny_cells:
                ok = False
                sample = ", ".join(f"f{fi}({sz}px)" for fi, sz in tiny_cells[:6])
                res.failures.append(f"{filename}: {len(tiny_cells)} stray island(s) <=8px: {sample}")
            grid_note = f" ({total_cells}/{total_cells}f, islands=0)"

        if ok:
            res.passed += 1
            if verbose:
                res.infos.append(
                    f"  [PASS] {filename:<24} {im.size[0]}x{im.size[1]}{grid_note} chroma=0.00%"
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
                        f"  [PASS] {path.name:<24} {im.size[0]}x{im.size[1]} chroma=0.00%"
                    )

    # Hand-weapon & projectile scale sanity gate (relative to ~87px-tall hero sprites)
    held_scale_limits = [
        (0,  "cone_bat",        48, 48),
        (1,  "lead_pipe",       48, 48),
        (2,  "kunai",           26, 26),
        (3,  "club_mate",       26, 26),
        (4,  "ubahn_baton",     42, 42),
        (5,  "hero_sword",      50, 50),
        (6,  "buster_blade",    56, 58),
        (7,  "synth_blaster",   38, 26),
        (8,  "berlin_smg",      38, 26),
        (9,  "arcane_repeater", 42, 26),
        (10, "kunai_pack",      30, 30),
        (11, "irnbru_bombs",    24, 28),
    ]
    hw_path = SPRITES_DIR / "held-weapons.png"
    if hw_path.exists():
        with Image.open(hw_path) as raw:
            hw_im = raw.convert("RGBA")
        if hw_im.size == (720, 60):
            hw_ok = True
            for fi, wname, max_w, max_h in held_scale_limits:
                bb = hw_im.crop((fi * 60, 0, (fi + 1) * 60, 60)).getbbox()
                if not bb:
                    continue
                bw, bh = bb[2] - bb[0], bb[3] - bb[1]
                if bw > max_w or bh > max_h:
                    hw_ok = False
                    res.failures.append(
                        f"held-weapons.png f{fi} ({wname}): {bw}x{bh} exceeds scale cap {max_w}x{max_h}"
                    )
            if hw_ok:
                res.passed += 1
                if verbose:
                    res.infos.append(
                        "  [PASS] held-weapons scale       12/12 within hero-relative size caps"
                    )

    fx_scale_limits = [
        (5,  "brass_casing",  22, 18),
        (6,  "fizz_bomb_0",   26, 26),
        (7,  "fizz_bomb_1",   26, 26),
        (11, "shuriken_spin", 24, 24),
    ]
    fx_path = SPRITES_DIR / "fx-weapons.png"
    if fx_path.exists():
        with Image.open(fx_path) as raw:
            fx_im = raw.convert("RGBA")
        if fx_im.size == (288, 96):
            fx_ok = True
            for fi, fname, max_w, max_h in fx_scale_limits:
                ox, oy = (fi % 6) * 48, (fi // 6) * 48
                bb = fx_im.crop((ox, oy, ox + 48, oy + 48)).getbbox()
                if not bb:
                    continue
                bw, bh = bb[2] - bb[0], bb[3] - bb[1]
                if bw > max_w or bh > max_h:
                    fx_ok = False
                    res.failures.append(
                        f"fx-weapons.png f{fi} ({fname}): {bw}x{bh} exceeds scale cap {max_w}x{max_h}"
                    )
            if fx_ok:
                res.passed += 1
                if verbose:
                    res.infos.append(
                        "  [PASS] fx-weapons scale         4/4 projectiles within hero-relative size caps"
                    )

    # Ground contact: props/pickups must rest on their measured footprint (no floating objects).
    contact = subprocess.run(
        [sys.executable, str(REPO_ROOT / "tools" / "measure_ground_contacts.py"), "--check"],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    if contact.returncode != 0:
        res.failures.append(
            "src/data/groundContacts.ts is stale vs props.png/items.png - run python3 tools/measure_ground_contacts.py"
        )
    else:
        res.passed += 1
        if verbose:
            res.infos.append("  [PASS] ground contacts          props + items footprints match groundContacts.ts")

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

        # Anti-repetition check: forbid exact repeating bays at lag 320 or 480
        mid_l320 = sum(
            ImageStat.Stat(ImageChops.difference(im.crop((0, 0, w - 320, h)), im.crop((320, 0, w, h)))).mean
        ) / 4.0
        mid_l480 = sum(
            ImageStat.Stat(ImageChops.difference(im.crop((0, 0, w - 480, h)), im.crop((480, 0, w, h)))).mean
        ) / 4.0
        if mid_l320 < 1.2 or mid_l480 < 1.2:
            ok = False
            res.failures.append(
                f"{path.name}: repeating midground clone detected (L320={mid_l320:.2f}, L480={mid_l480:.2f}; need >= 1.20)"
            )

        if ok:
            res.passed += 1
            if verbose:
                res.infos.append(
                    f"  [PASS] {path.name:<28} {w}x{h} aSeam={a_seam_raw:4.2f} "
                    f"(slope={a_seam_slope_pct:.2f}%) cutout={trans_pct:4.1f}% L320={mid_l320:.2f} L480={mid_l480:.2f}"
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

    # Roads (1024x150 for brawler roads, 256x158 for rift-highway RGB, seamless 2x horizontal wrap + anti-repetition)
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
        is_rift = "rift-highway" in path.name
        valid_road_sizes = {(256, 158)} if is_rift else {(1024, 150)}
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
        lag_note = ""
        if not is_rift and (w, h) == (1024, 150):
            l256 = sum(
                ImageStat.Stat(ImageChops.difference(im.crop((0, 0, w - 256, h)), im.crop((256, 0, w, h)))).mean
            ) / 3.0
            l512 = sum(
                ImageStat.Stat(ImageChops.difference(im.crop((0, 0, w - 512, h)), im.crop((512, 0, w, h)))).mean
            ) / 3.0
            if l256 < 2.5 or l512 < 2.5:
                ok = False
                res.failures.append(
                    f"{path.name}: repetitive brawler road tiles (L256={l256:.2f}, L512={l512:.2f}; need >= 2.50)"
                )
            lag_note = f" L256={l256:.2f} L512={l512:.2f}"
        if ok:
            res.passed += 1
            if verbose:
                res.infos.append(
                    f"  [PASS] {path.name:<28} {w}x{h} wrapMAD={seam_mad:4.2f} "
                    f"(inner={inner_mad:4.2f}, {ratio:.2f}x){lag_note}"
                )

    # Skies (768x156 RGB, seamless horizontal wrap + anti-repetition at lag 384)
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
        sky_l384 = sum(
            ImageStat.Stat(ImageChops.difference(im.crop((0, 0, w - 384, h)), im.crop((384, 0, w, h)))).mean
        ) / 3.0 if w > 384 else 99.0
        if sky_l384 < 1.0:
            ok = False
            res.failures.append(f"{path.name}: repeating sky clone detected (L384={sky_l384:.2f} < 1.00)")
        if ok:
            res.passed += 1
            if verbose:
                res.infos.append(f"  [PASS] {path.name:<28} {w}x{h} wrapMAD={seam_mad:4.2f} L384={sky_l384:.2f}")

    # Far landmarks (768x164 RGBA, anti-repetition at lag 384)
    for path in sorted(ART_DIR.glob("far-*.png")):
        with Image.open(path) as raw:
            im = raw.convert("RGBA")
        w, h = im.size
        if w <= 384:
            continue
        far_l384 = sum(
            ImageStat.Stat(ImageChops.difference(im.crop((0, 0, w - 384, h)), im.crop((384, 0, w, h)))).mean
        ) / 4.0
        if far_l384 < 1.0:
            res.failures.append(f"{path.name}: repeating far-landmark clone detected (L384={far_l384:.2f} < 1.00)")
        else:
            res.passed += 1
            if verbose:
                res.infos.append(f"  [PASS] {path.name:<28} {w}x{h} L384={far_l384:.2f}")

    # Grounding & screen-placement contract:
    # 1) Sprite footAnchorY drift <= 3px on grounded walk/idle frames using real sizeClass profiles
    anchor_specs = [
        ("hero-danny.png", 10, 120, 120, 114, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
        ("hero-brian.png", 8, 120, 120, 114, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
        ("hero-arin.png", 8, 120, 120, 114, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
        ("enemy-corner.png", 6, 120, 120, 114, [0, 1, 2, 3, 4, 5]),
        ("enemy-subcrawl.png", 6, 120, 120, 114, [0, 1, 2, 3, 4, 5]),
        ("enemy-artgoth.png", 6, 120, 120, 114, [0, 1, 2, 3, 4, 5]),
        ("enemy-spati.png", 6, 120, 120, 114, [0, 1, 2, 3, 4, 5]),
        ("enemy-raver.png", 6, 120, 120, 114, [0, 1, 2, 3, 4, 5]),
        ("enemy-blackmage.png", 6, 120, 120, 114, [0, 1, 2, 3, 4, 5]),
        ("enemy-docker.png", 6, 144, 144, 136, [0, 1, 2, 3, 4, 5]),
        ("enemy-darknut.png", 4, 144, 144, 136, [0, 1, 2, 3, 4, 5]),
        ("miniboss-jock.png", 4, 144, 144, 136, [0, 1, 2, 3, 4, 5]),
        ("boss-baki.png", 8, 144, 144, 136, [0, 1, 2, 3, 4, 5]),
        ("boss-conehead.png", 4, 160, 160, 152, [0, 1, 2, 3, 4, 5]),
        ("boss-sven.png", 4, 160, 160, 152, [0, 1, 2, 3, 4, 5]),
        ("boss-yujiro.png", 4, 160, 160, 152, [0, 1, 2, 3, 4, 5]),
        ("boss-jk.png", 4, 160, 160, 152, [0, 1, 2, 3, 4, 5]),
        ("boss-jk-beast.png", 4, 208, 208, 198, [0, 1, 2, 3, 4, 5]),
    ]
    anchor_drifts: List[str] = []
    for fname, cols, fw, fh, anchor_y, frames in anchor_specs:
        sp = SPRITES_DIR / fname
        if not sp.exists():
            continue
        with Image.open(sp) as raw:
            sim = raw.convert("RGBA")
        if sim.width < cols * fw:
            cols = max(1, sim.width // fw)
        for fi in frames:
            ox = (fi % cols) * fw
            oy = (fi // cols) * fh
            if ox + fw > sim.width or oy + fh > sim.height:
                continue
            bb = sim.crop((ox, oy, ox + fw, oy + fh)).getchannel("A").point(lambda v: 255 if v >= 128 else 0).getbbox()
            if not bb:
                continue
            max_y = bb[3] - 1
            if abs(max_y - anchor_y) > 3:
                anchor_drifts.append(f"{fname}:f{fi}(maxY={max_y},anchor={anchor_y})")
    if anchor_drifts:
        res.failures.append(f"Grounded footAnchorY drift > 3px: {', '.join(anchor_drifts[:8])}")
    else:
        res.passed += 1
        if verbose:
            res.infos.append(f"  [PASS] footAnchorY grounding    {len(anchor_specs)}/{len(anchor_specs)} sheets within +/-3px")

    # 2) worlds.ts per-stage walkMinY / walkMaxY calibrated floor minimums
    worlds_src = (SRC_DIR / "data" / "worlds.ts").read_text(encoding="utf-8")
    stage_mins = {
        "w1-1": 232, "w1-2": 238, "w1-3": 238,
        "w2-1": 238, "w2-2": 256, "w2-3": 238,
        "w3-1": 238, "w3-2": 254, "w3-3": 238,
    }
    bound_issues: List[str] = []
    for sid, min_req in stage_mins.items():
        m = re.search(rf"id:\s*'{sid}'.*?walkMinY:\s*(\d+).*?walkMaxY:\s*(\d+)", worlds_src, re.S)
        if not m:
            bound_issues.append(f"{sid}:missing")
            continue
        wmin, wmax = int(m.group(1)), int(m.group(2))
        if wmin < min_req or wmax > 348:
            bound_issues.append(f"{sid}({wmin}..{wmax},need>={min_req}..<=348)")
    if bound_issues:
        res.failures.append(f"src/data/worlds.ts walk bounds out of floor range: {', '.join(bound_issues)}")
    else:
        res.passed += 1
        if verbose:
            res.infos.append("  [PASS] worlds.ts walk bounds     9/9 brawler stages grounded below curbs/tracks/rails")

    # 3) TitleScene.ts hero trio grounded on lower sidewalks / cobblestones
    title_src = (SRC_DIR / "scenes" / "TitleScene.ts").read_text(encoding="utf-8")
    trio_matches = re.findall(r"key:\s*'(hero-[a-z]+)',\s*x:\s*(\d+),\s*y:\s*(\d+)", title_src)
    title_issues: List[str] = []
    if len(trio_matches) < 3:
        title_issues.append(f"parsed {len(trio_matches)}/3 heroes")
    for key, xs, ys in trio_matches:
        hx, hy = int(xs), int(ys)
        if not (68 <= hx <= 412 and 324 <= hy <= 352):
            title_issues.append(f"{key}({hx},{hy})")
    if title_issues:
        res.failures.append(f"TitleScene.ts hero trio floating/misplaced (need x in 68..412, y in 324..352): {', '.join(title_issues)}")
    else:
        res.passed += 1
        if verbose:
            res.infos.append("  [PASS] TitleScene hero grounding 3/3 heroes on lower wet street/sidewalks")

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


def _collect_asset_registry_pngs() -> Tuple[Set[str], Set[str]]:
    """Return `(core_pngs, streamable_pngs)` declared by BootScene.ts + AssetRegistry.ts."""
    boot_src = (SRC_DIR / "scenes" / "BootScene.ts").read_text(encoding="utf-8")
    reg_src = (SRC_DIR / "systems" / "AssetRegistry.ts").read_text(encoding="utf-8")
    chars_src = (SRC_DIR / "data" / "characters.ts").read_text(encoding="utf-8")
    enemies_src = (SRC_DIR / "data" / "enemies.ts").read_text(encoding="utf-8")

    core_pngs: Set[str] = set()
    stream_pngs: Set[str] = set()

    for rel in re.findall(r"resolveAsset\(\s*'([^']+\.png)'\s*\)", boot_src):
        core_pngs.add(rel)

    m_core_fn = re.search(r"function\s+buildCoreAssets\b.*?\n\}", reg_src, re.S)
    if m_core_fn:
        for rel in re.findall(r"'(assets/[^']+\.png)'", m_core_fn.group(0)):
            core_pngs.add(rel)
    for pid in _extract_const_str_array(reg_src, "HERO_CORE_PORTRAIT_IDS"):
        core_pngs.add(f"assets/art/portrait-{pid}.png")
        core_pngs.add(f"assets/art/hud-{pid}.png")
    for block in re.split(r"\n\s*\{", chars_src):
        if re.search(r"unlocked:\s*true\b", block):
            tk = re.search(r"textureKey:\s*'([^']+)'", block)
            pa = re.search(r"portraitAnimKey:\s*'([^']+)'", block)
            hid = re.search(r"id:\s*'([^']+)'", block)
            if tk:
                core_pngs.add(f"assets/sprites/{tk.group(1)}.png")
            if pa:
                core_pngs.add(f"assets/art/{pa.group(1)}.png")
            elif hid:
                core_pngs.add(f"assets/art/portrait-{hid.group(1)}-anim.png")

    m_stream_fn = re.search(r"function\s+buildStreamableAssets\b.*?\n\}", reg_src, re.S)
    if m_stream_fn:
        for rel in re.findall(r"'(assets/[^']+\.png)'", m_stream_fn.group(0)):
            stream_pngs.add(rel)
    for k in _extract_const_str_array(reg_src, "STREAMABLE_KEY_ART_KEYS"):
        stream_pngs.add(f"assets/art/{k}.png")
    for k in _extract_const_str_array(reg_src, "STREAMABLE_PARALLAX_KEYS"):
        stream_pngs.add(f"assets/art/{k}.png")
    for pid in _extract_const_str_array(reg_src, "STREAMABLE_PORTRAIT_IDS"):
        stream_pngs.add(f"assets/art/portrait-{pid}.png")
        stream_pngs.add(f"assets/art/hud-{pid}.png")
    for k in _extract_const_str_array(reg_src, "BOSS_ELDER_ANIM_PORTRAITS"):
        stream_pngs.add(f"assets/art/{k}.png")
    m_bk = re.search(r"for\s*\(\s*const\s+bk\s+of\s*\[(.*?)\]\s*\)", reg_src, re.S)
    if m_bk:
        for bk in re.findall(r"'([^']+)'", m_bk.group(1)):
            stream_pngs.add(f"assets/sprites/{bk}.png")
    for tk in re.findall(r"textureKey:\s*'([^']+)'", enemies_src):
        stream_pngs.add(f"assets/sprites/{tk}.png")

    return core_pngs, stream_pngs


def _compute_peak_streaming_vram(
    vram_by_rel: Dict[str, int], core_pngs: Set[str]
) -> Tuple[int, int, str]:
    """Return `(core_vram_bytes, peak_total_vram_bytes, peak_scene_label)`."""
    core_vram = sum(vram_by_rel.get(rel, 0) for rel in core_pngs)
    worlds_src = (SRC_DIR / "data" / "worlds.ts").read_text(encoding="utf-8")
    templates_src = (SRC_DIR / "data" / "stageTemplates.ts").read_text(encoding="utf-8")
    enemies_src = (SRC_DIR / "data" / "enemies.ts").read_text(encoding="utf-8")
    cutscenes_src = (SRC_DIR / "data" / "cutscenes.ts").read_text(encoding="utf-8")

    # Map enemy type -> texture + portrait/hud/anim pngs
    enemy_bundles: Dict[str, Set[str]] = {}
    for m in re.finditer(r"^\s{2}([a-z0-9_]+)\s*:\s*\{(.*?)\n\s{2}\}", enemies_src, re.S | re.M):
        etype, body = m.group(1), m.group(2)
        s: Set[str] = set()
        tk = re.search(r"textureKey:\s*'([^']+)'", body)
        if tk:
            s.add(f"assets/sprites/{tk.group(1)}.png")
        for pk_m in re.finditer(r"(?:portraitKey|hudKey):\s*'([^']+)'", body):
            k = pk_m.group(1)
            s.add(f"assets/art/{k}.png")
            if k.startswith("portrait-"):
                s.add(f"assets/art/hud-{k[9:]}.png")
        enemy_bundles[etype] = s

    # Map ambientPresetId -> texture pngs from stageTemplates.ts
    preset_pngs: Dict[str, Set[str]] = {}
    m_presets = re.search(r"STAGE_VISUAL_PRESETS[^=]*=\s*\{(.*?)\n\};", templates_src, re.S)
    if m_presets:
        for m in re.finditer(r"^\s{2}([a-z0-9_]+)\s*:\s*\{(.*?)\n\s{2}\}", m_presets.group(1), re.S | re.M):
            pid, body = m.group(1), m.group(2)
            s: Set[str] = set()
            for key in re.findall(r"'((?:sky|far|mid|road|fg|wall)-[^']+)'", body):
                s.add(f"assets/art/{key}.png")
            if pid == "berlin_ubahn_express":
                s.add("assets/art/far-berlin-ubahn-train.png")
            preset_pngs[pid] = s

    def pool_size(rels: Set[str]) -> int:
        return sum(vram_by_rel.get(r, 0) for r in (rels - core_pngs))

    best_label = "Core"
    best_extra = 0

    # Per-stage pools (split conservatively by stage id blocks)
    for m in re.finditer(r"id:\s*'(w\d+-\w+)'(.*?)(?=\n\s{2}\{\s*\n\s*id:\s*'w\d+-|\n\];)", worlds_src, re.S):
        sid, body = m.group(1), m.group(2)
        if sid in ("w2-r", "w3-r"):
            continue
        rels: Set[str] = set()
        ap = re.search(r"ambientPreset:\s*'([^']+)'", body)
        if ap and ap.group(1) in preset_pngs:
            rels |= preset_pngs[ap.group(1)]
        for et in re.findall(r"type:\s*'([a-z0-9_]+)'", body):
            rels |= enemy_bundles.get(et, set())
        for bk in re.findall(r"kind:\s*'(glasgow|berlin|fantasy)'", body):
            rels.add(f"assets/sprites/biker-{bk}.png")
        for dt in re.findall(r"dismountType:\s*'([a-z0-9_]+)'", body):
            rels |= enemy_bundles.get(dt, set())
        if sid in ("w2-2", "w2-3"):
            rels |= enemy_bundles.get("yujiro", set())
        # Include boss anim portraits for any boss present
        for r in list(rels):
            if r.endswith("portrait-boss_cone.png"):
                rels.add("assets/art/portrait-boss-conehead-anim.png")
            elif r.endswith("portrait-boss_sven.png"):
                rels.add("assets/art/portrait-boss-sven-anim.png")
            elif r.endswith("portrait-boss_baki.png"):
                rels.add("assets/art/portrait-boss-baki-anim.png")
            elif r.endswith("portrait-boss_yujiro.png"):
                rels.add("assets/art/portrait-boss-yujiro-anim.png")
            elif r.endswith("portrait-jk.png"):
                rels.add("assets/art/portrait-boss-jk-anim.png")
        extra = pool_size(rels)
        if extra > best_extra:
            best_extra = extra
            best_label = f"StageScene:{sid}"

    # Race, Sanctuary, Ending, Cutscenes
    special_pools = {
        "HorizontalRaceScene": {
            "assets/art/sky-rift-highway.png", "assets/art/far-berlin-skyline.png",
            "assets/art/far-fantasy-islands.png", "assets/art/mid-berlin-street.png",
            "assets/art/road-rift-highway.png", "assets/art/fg-berlin-urban.png",
            "assets/sprites/race-bikes.png", "assets/sprites/race-hazards.png",
            "assets/sprites/biker-berlin.png", "assets/art/portrait-jk.png",
            "assets/art/hud-jk.png", "assets/art/portrait-boss-jk-anim.png",
        },
        "VerticalRaceScene": {
            "assets/art/sky-fantasy-storm.png", "assets/art/road-spire-ascent.png",
            "assets/art/wall-spire-ascent.png", "assets/sprites/vertical-bikes.png",
            "assets/sprites/vertical-hazards.png", "assets/sprites/race-hazards.png",
            "assets/art/portrait-corvid_elder.png", "assets/art/hud-corvid_elder.png",
            "assets/art/portrait-corvid-elder-anim.png", "assets/art/portrait-jk.png",
            "assets/art/hud-jk.png", "assets/art/portrait-boss-jk-anim.png",
        },
        "CorvidRitualScene": {
            "assets/art/bg-corvid-sanctuary.png", "assets/sprites/corvid-sanctuary.png",
            "assets/sprites/corvid-elder.png", "assets/art/portrait-corvid_elder.png",
            "assets/art/hud-corvid_elder.png", "assets/art/portrait-corvid-elder-anim.png",
            "assets/art/portrait-jk.png", "assets/art/hud-jk.png",
            "assets/art/portrait-boss-jk-anim.png",
        },
        "EndingScene": {"assets/art/ending-birthday.png"},
    }
    for label, rels in special_pools.items():
        extra = pool_size(rels)
        if extra > best_extra:
            best_extra = extra
            best_label = label

    for pk in re.findall(r"panelKey:\s*'([^']+)'", cutscenes_src):
        extra = pool_size({f"assets/art/{pk}.png"})
        if extra > best_extra:
            best_extra = extra
            best_label = f"Cutscene:{pk}"

    return core_vram, core_vram + best_extra, best_label


def check_budget(verbose: bool = False) -> GateResult:
    res = GateResult("Gate 4B: Pi Zero 2 W VRAM & Texture Budget", key="budget")
    total_vram_bytes = 0
    total_disk_bytes = 0
    active_count = 0
    max_dim_seen = 0
    max_dim_name = ""
    by_pool: Dict[str, int] = {}
    vram_by_rel: Dict[str, int] = {}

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
            rel = path.relative_to(REPO_ROOT / "public").as_posix()
            vram_by_rel[rel] = vram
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

    core_pngs, _ = _collect_asset_registry_pngs()
    core_vram_b, peak_vram_b, peak_scene = _compute_peak_streaming_vram(vram_by_rel, core_pngs)
    core_vram_mb = core_vram_b / (1024.0 * 1024.0)
    peak_vram_mb = peak_vram_b / (1024.0 * 1024.0)
    total_vram_mb = total_vram_bytes / (1024.0 * 1024.0)
    disk_mb = total_disk_bytes / (1024.0 * 1024.0)

    if peak_vram_mb > VRAM_HARD_FAIL_MB:
        res.failures.append(
            f"Peak concurrent streaming RGBA8 VRAM {peak_vram_mb:.2f} MB ({peak_scene}) > {VRAM_HARD_FAIL_MB:.0f} MB HARD FAIL!"
        )
    elif peak_vram_mb > VRAM_WARN_MB:
        res.warnings.append(
            f"Peak concurrent streaming RGBA8 VRAM {peak_vram_mb:.2f} MB ({peak_scene}) > {VRAM_WARN_MB:.0f} MB WARN ceiling"
        )

    if not res.failures:
        res.passed += 1

    res.metrics = {
        "active_pngs": active_count,
        "core_vram_mb": round(core_vram_mb, 2),
        "peak_vram_mb": round(peak_vram_mb, 2),
        "peak_scene": peak_scene,
        "vram_mb": round(total_vram_mb, 2),
        "vram_warn_mb": VRAM_WARN_MB,
        "vram_fail_mb": VRAM_HARD_FAIL_MB,
        "disk_mb": round(disk_mb, 2),
        "max_dim_px": max_dim_seen,
        "max_dim_asset": max_dim_name,
    }
    res.infos.append(
        f"  Active PNGs: {active_count} | Peak Streaming VRAM: {peak_vram_mb:.2f} MB ({peak_scene}, "
        f"core={core_vram_mb:.2f} MB) / {VRAM_HARD_FAIL_MB:.0f} MB | Catalog total: {total_vram_mb:.2f} MB | "
        f"Disk PNG: {disk_mb:.2f} MB | Max texture: {max_dim_name}"
    )
    if verbose:
        top_pools = sorted(by_pool.items(), key=lambda kv: kv[1], reverse=True)[:8]
        summary = ", ".join(f"{k}={v/(1024*1024):.2f}MB" for k, v in top_pools)
        res.infos.append(f"  Largest catalog VRAM pools: {summary}")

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
    res = GateResult("Gate 5: Audio, Banter, Cutscene & Boot/Standalone Parity (v3.0)", key="integrity")

    # 1. MusicTrack union === RAW_TRACKS keys === MUSIC_TRACK_CATALOG IDs (21/21)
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

    music_ok = len(mt_union) >= 21 and (mt_union == raw_keys == cat_ids)
    if not music_ok:
        res.failures.append(
            f"MusicTrack catalog mismatch: union={len(mt_union)} (>=21), RAW_TRACKS={len(raw_keys)}, "
            f"MUSIC_TRACK_CATALOG={len(cat_ids)} "
            f"(union^raw={sorted(mt_union ^ raw_keys)}, union^cat={sorted(mt_union ^ cat_ids)})"
        )
    else:
        res.passed += 1
        if verbose:
            res.infos.append(
                f"  [PASS] MusicTrack === RAW_TRACKS === MUSIC_TRACK_CATALOG ({len(mt_union)}/{len(mt_union)})"
            )

    # 1B. 21/21 public/assets/audio/*.mp3 <-> src/audio/trackManifest.ts parity
    manifest_path = SRC_DIR / "audio" / "trackManifest.ts"
    manifest_entries: Dict[str, Tuple[str, int]] = {}
    audio_total_mib = 0.0
    if not manifest_path.exists():
        res.failures.append("Missing src/audio/trackManifest.ts for Studio MP3 parity check")
    else:
        manifest_src = manifest_path.read_text(encoding="utf-8")
        mpat = re.compile(
            r"^\s*([a-z0-9_]+)\s*:\s*\{\s*id:\s*'([^']+)',\s*src:\s*'([^']+)'.*?bytes:\s*(\d+)(?:,\s*source:\s*'[a-z]+')?\s*\}",
            re.M,
        )
        for m in mpat.finditer(manifest_src):
            manifest_entries[m.group(2)] = (m.group(3), int(m.group(4)))

        disk_mp3s: Dict[str, Path] = (
            {p.stem: p for p in sorted(AUDIO_DIR.glob("*.mp3"))}
            if AUDIO_DIR.exists()
            else {}
        )
        manifest_ids = set(manifest_entries.keys())
        disk_mp3_ids = set(disk_mp3s.keys())
        mp3_issues: List[str] = []

        if manifest_ids != mt_union:
            mp3_issues.append(
                f"trackManifest.ts IDs ({len(manifest_ids)}) != MusicTrack ({len(mt_union)}): "
                f"diff={sorted(manifest_ids ^ mt_union)}"
            )
        if disk_mp3_ids != manifest_ids:
            mp3_issues.append(
                f"public/assets/audio/*.mp3 ({len(disk_mp3_ids)}) != trackManifest.ts ({len(manifest_ids)}): "
                f"missing={sorted(manifest_ids - disk_mp3_ids)}, extra={sorted(disk_mp3_ids - manifest_ids)}"
            )

        byte_mismatches: List[str] = []
        total_audio_bytes = 0
        for tid, (src_rel, exp_bytes) in sorted(manifest_entries.items()):
            mp3_p = disk_mp3s.get(tid)
            if mp3_p is None:
                continue
            actual_bytes = mp3_p.stat().st_size
            total_audio_bytes += actual_bytes
            expected_src = f"./assets/audio/{tid}.mp3"
            if src_rel != expected_src:
                byte_mismatches.append(f"{tid}:src={src_rel}")
            if actual_bytes != exp_bytes:
                byte_mismatches.append(f"{tid}:{actual_bytes}B!={exp_bytes}B")
        if byte_mismatches:
            mp3_issues.append(f"manifest/disk mismatch: {', '.join(byte_mismatches[:6])}")

        audio_total_mib = total_audio_bytes / (1024.0 * 1024.0)
        if audio_total_mib > STUDIO_AUDIO_MAX_MIB:
            mp3_issues.append(
                f"total Studio MP3 bundle {audio_total_mib:.2f} MiB > {STUDIO_AUDIO_MAX_MIB:.1f} MiB budget"
            )

        if mp3_issues:
            res.failures.append("Studio MP3 parity failed: " + "; ".join(mp3_issues))
        else:
            res.passed += 1
            if verbose:
                res.infos.append(
                    f"  [PASS] public/assets/audio/*.mp3 <-> trackManifest.ts "
                    f"({len(disk_mp3_ids)}/{len(manifest_ids)} MP3s, {audio_total_mib:.2f} MiB <= {STUDIO_AUDIO_MAX_MIB:.1f} MiB)"
                )

    # 2. SfxName union === sfx.ts switch cases === SFX_CATALOG IDs (65/65 + 5 required v3.0 weapon SFX)
    sfx_src = (SRC_DIR / "audio" / "sfx.ts").read_text(encoding="utf-8")
    m_sn = re.search(r"export\s+type\s+SfxName\s*=(.*?);", sfx_src, re.S)
    sfx_union = set(re.findall(r"'([^']+)'", m_sn.group(1))) if m_sn else set()

    m_sc = re.search(r"export\s+const\s+SFX_CATALOG\s*:[^=]+=\s*\[(.*?)\];", sfx_src, re.S)
    sfx_cat = set(re.findall(r"\bid:\s*'([^']+)'", m_sc.group(1))) if m_sc else set()

    m_sw = re.search(r"switch\s*\(\s*name\s*\)\s*\{(.*)", sfx_src, re.S)
    sfx_cases = set(re.findall(r"case\s+'([^']+)'\s*:", m_sw.group(1))) if m_sw else set()

    missing_v3_sfx = [k for k in REQUIRED_V3_SFX if k not in sfx_union or k not in sfx_cases or k not in sfx_cat]
    sfx_ok = len(sfx_union) >= 65 and (sfx_union == sfx_cases == sfx_cat) and not missing_v3_sfx
    if not sfx_ok:
        res.failures.append(
            f"SfxName catalog mismatch: union={len(sfx_union)} (>=65), switch={len(sfx_cases)}, "
            f"SFX_CATALOG={len(sfx_cat)}, missing_v3={missing_v3_sfx} "
            f"(union^switch={sorted(sfx_union ^ sfx_cases)}, union^cat={sorted(sfx_union ^ sfx_cat)})"
        )
    else:
        res.passed += 1
        if verbose:
            res.infos.append(
                f"  [PASS] SfxName === sfx.ts switch === SFX_CATALOG "
                f"({len(sfx_union)}/{len(sfx_union)} incl. 5 v3.0 weapon SFX)"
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

    # 6. BootScene.ts + AssetRegistry.ts <-> public/assets/{art,sprites,font} active PNG parity (0 missing, 0 orphaned)
    #    Note: public/assets/audio/*.mp3 are intentionally lazy-streamed by fmSynth.ts and ignored here.
    core_pngs, stream_pngs = _collect_asset_registry_pngs()
    boot_pngs: Set[str] = core_pngs | stream_pngs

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
                f"BootScene/AssetRegistry loads missing PNG(s) not on disk: {missing_on_disk[:8]}"
            )
        if orphaned_on_disk:
            res.failures.append(
                f"Orphaned active PNG(s) on disk not registered in BootScene/AssetRegistry: {orphaned_on_disk[:8]}"
            )
    else:
        res.passed += 1
        if verbose:
            res.infos.append(
                f"  [PASS] BootScene+AssetRegistry <-> public/assets/{{art,sprites,font}} parity "
                f"({len(boot_pngs)}/{len(disk_pngs)} active PNGs, core={len(core_pngs)}, stream={len(stream_pngs)}, 0 missing, 0 orphaned)"
            )

    # 7. Optional dist-standalone/streets-of-grump.html ceiling check (WARN > 15.0 MiB, FAIL > 16.0 MiB)
    #    Also ensures zero assets/audio/*.mp3 Base64 leakage into __SOG_INLINE_ASSETS__.
    standalone_mb: Optional[float] = None
    if STANDALONE_HTML_PATH.exists():
        standalone_mb = STANDALONE_HTML_PATH.stat().st_size / (1024.0 * 1024.0)
        standalone_ok = True
        raw_html = STANDALONE_HTML_PATH.read_text(encoding="utf-8", errors="ignore")
        if '"assets/audio/' in raw_html or ".mp3\":" in raw_html:
            standalone_ok = False
            res.failures.append(
                "dist-standalone/streets-of-grump.html embeds assets/audio/*.mp3 (must exclude MP3s under Option C!)"
            )
        if standalone_mb > STANDALONE_FAIL_MB:
            standalone_ok = False
            res.failures.append(
                f"dist-standalone/streets-of-grump.html is {standalone_mb:.2f} MiB > {STANDALONE_FAIL_MB:.1f} MiB FAIL ceiling"
            )
        elif standalone_mb > STANDALONE_WARN_MB:
            res.warnings.append(
                f"dist-standalone/streets-of-grump.html is {standalone_mb:.2f} MiB > {STANDALONE_WARN_MB:.1f} MiB WARN ceiling"
            )
        elif standalone_ok:
            res.passed += 1
            if verbose:
                res.infos.append(
                    f"  [PASS] dist-standalone/streets-of-grump.html {standalone_mb:.2f} MiB / "
                    f"{STANDALONE_FAIL_MB:.1f} MiB ceiling (0 embedded MP3s)"
                )
    else:
        res.skipped += 1
        if verbose:
            res.infos.append(
                "  [SKIP] dist-standalone/streets-of-grump.html not built yet (optional check)"
            )

    res.metrics = {
        "music_tracks": len(mt_union),
        "studio_mp3_count": len(manifest_entries),
        "studio_mp3_mib": round(audio_total_mib, 2),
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
        description="Streets of Grump v3.0 permanent automated CI asset & taste quality-gate harness."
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
        "--require-v3-heroes",
        action=argparse.BooleanOptionalAction,
        default=True,
        help="Require every hero-*.png to be a 960x960 64-frame V3 sheet (default: enabled).",
    )
    parser.add_argument(
        "--require-v2-heroes",
        action=argparse.BooleanOptionalAction,
        default=True,
        help="Require every hero-*.png to be at least a 960x840 56-frame HD sheet (default: enabled).",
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
            g = check_characters(
                verbose=args.verbose,
                require_v3_heroes=args.require_v3_heroes,
                require_v2_heroes=args.require_v2_heroes,
            )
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
        print(" STREETS OF GRUMP v3.0 — AUTOMATED ASSET & TASTE QUALITY-GATE HARNESS")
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
            "require_v3_heroes": args.require_v3_heroes,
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

