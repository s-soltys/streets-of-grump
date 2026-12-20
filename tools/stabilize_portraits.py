#!/usr/bin/env python3
"""
Streets of Grump — Wave 6B-1 Calm 4-Frame Portrait Pipeline (`384x96`).

Pure Python + Pillow (NO numpy!) idempotent portrait pipeline that upgrades all
9 animated portrait strips from 3-frame (`288x96`) to 4-frame (`384x96` = 4x1 of
96x96) with ZERO emotion-jumping and ZERO outer-ROI boiling:

  - Frame 0 (`f0` neutral): Canonical neutral closed portrait, preserved verbatim
    with locked 2px arcade bevel.
  - Frame 1 (`f1` half-open talk / half-lidded blink / 2px lower-beak hinge):
    Pixel-crafted DIRECTLY from `f0`'s exact lip/eyelid/beak contour and face
    palette. Eyes, brows, cheeks, hair, lighting, mouth corners, and emotion stay
    100% locked (`outROI_MAD == 0.00`).
  - Frame 2 (`f2` natural open talk / full calm blink / 5px lower-beak hinge):
    Pixel-crafted conversational open mouth (~4px gentle parting) in the EXACT
    SAME emotion as `f0` (`outROI_MAD == 0.00`), yielding smooth monotonic
    progression `0 < inROI_MAD(f0, f1) < inROI_MAD(f0, f2) <= 36.0`.
  - Frame 3 (`f3` battle shout / glowing eyes / Death Glare / prophecy):
    Existing dramatic frame phase-aligned to `f0` via 2D cross-correlation shift
    (±6px integer search maximizing outer border / hair / shoulder overlap) with
    edge-clean fill and locked 2px arcade bevel. NEVER mixed into talking loops!

Idempotency:
  Reads source `f0` and dramatic `f3` (from `f2` on legacy 288x96 strips or `f3`
  on 384x96 strips) from `git show HEAD:<relpath>` by default (or `--from-disk`).
  `f1` and `f2` are deterministically synthesized from `f0`, so re-running this
  script always produces bit-for-bit identical output.
"""

from __future__ import annotations

import argparse
from dataclasses import dataclass
from io import BytesIO
import math
from pathlib import Path
import subprocess
from typing import Dict, List, Optional, Sequence, Tuple
from PIL import Image, ImageChops, ImageDraw, ImageStat

REPO_ROOT = Path(__file__).resolve().parent.parent
ART_DIR = REPO_ROOT / "public" / "assets" / "art"

FRAME_SIZE = 96
NUM_FRAMES = 4
STRIP_SIZE = (FRAME_SIZE * NUM_FRAMES, FRAME_SIZE)
LEGACY_STRIP_SIZE = (FRAME_SIZE * 3, FRAME_SIZE)

# Canonical 2px arcade bevel shared across all 9 portrait strips
BEVEL_OUTER: Tuple[int, int, int] = (12, 12, 24)
BEVEL_HI: Tuple[int, int, int] = (104, 114, 152)
BEVEL_LO: Tuple[int, int, int] = (26, 26, 48)


@dataclass(frozen=True)
class MouthProfile:
    """Anatomical pixel-art mouth contour & interior palette derived from `f0`."""

    # Ordered (x, y) control points tracing the upper inner edge of the mouth opening
    upper_curve: Tuple[Tuple[float, float], ...]
    # Optional vertical offset from upper_curve to where `f0`'s lower lip starts
    # (0.0 for closed-mouth f0; positive for open-smile teeth blocks like Danny/Yujiro)
    lower_src_offset: Tuple[Tuple[float, float], ...]
    # Maximum vertical opening in pixels for f1 (half-open) and f2 (open talk)
    open_f1: float
    open_f2: float
    # Vertical anchor inside ROI where lower-lip displacement smoothly tapers to 0px
    y_anchor: float
    # Width exponent shaping the horizontal aperture taper (higher = fuller middle, 0 at corners)
    shape_exp: float = 0.72
    # Mouth cavity shading palette tuned to character lighting
    cavity_dark: Tuple[int, int, int] = (46, 18, 18)
    cavity_mid: Tuple[int, int, int] = (76, 28, 26)
    tongue_col: Tuple[int, int, int] = (138, 54, 48)
    # Subtle muted upper teeth row inside f2 (None when f0 already exposes upper teeth above upper_curve)
    teeth_col: Optional[Tuple[int, int, int]] = None
    teeth_height_f1: float = 0.0
    teeth_height_f2: float = 0.95
    # Subtle dark lip crease painted right below upper_curve & along corners
    inner_rim_col: Tuple[int, int, int] = (34, 14, 14)
    # Fraction of opening below which tongue begins showing in f2
    tongue_start: float = 0.56
    # Optional lower-lip rim darkening to keep lip separation crisp at 1x-4x
    lower_rim_blend: float = 0.24


@dataclass(frozen=True)
class PortraitStabilizeSpec:
    id: str
    filename: str
    roi_kind: str  # 'mouth' | 'eyes' | 'beak'
    # Tight superellipse facial ROI matching `tools/qa_asset_harness.py` PORTRAIT_ROIS 1:1
    cx: float
    cy: float
    rx: float
    ry: float
    power: float = 2.2
    clamp_box: Tuple[int, int, int, int] = (2, 2, FRAME_SIZE - 2, FRAME_SIZE - 2)
    mouth: Optional[MouthProfile] = None


PORTRAIT_SPECS: List[PortraitStabilizeSpec] = [
    PortraitStabilizeSpec(
        id="danny",
        filename="portrait-danny-anim.png",
        roi_kind="mouth",
        cx=58.5,
        cy=71.0,
        rx=15.0,
        ry=8.5,
        power=2.2,
        clamp_box=(42, 62, 75, 81),
        mouth=MouthProfile(
            # Upper lip & cheerful bright upper teeth stay locked above y_top;
            # parting opens cleanly below his upper teeth inside the exact smile corners!
            upper_curve=(
                (49.5, 68.8),
                (52.5, 70.0),
                (56.0, 70.7),
                (60.5, 70.8),
                (64.5, 70.3),
                (67.2, 69.2),
            ),
            # In f0, teeth extend down to ~y=73.5 before the dark lower rim at y=74.0.
            # Keep f1's lower lip gently tucked right at y=73.5..74 (clean ~2px parting),
            # while f2 drops the lower lip ~2px cleanly into a lively open smile!
            lower_src_offset=(
                (49.5, 0.4),
                (52.5, 1.8),
                (56.0, 2.7),
                (60.5, 2.8),
                (64.5, 2.2),
                (67.2, 0.5),
            ),
            open_f1=2.1,
            open_f2=4.7,
            y_anchor=79.0,
            shape_exp=0.72,
            cavity_dark=(56, 18, 18),
            cavity_mid=(92, 32, 28),
            tongue_col=(164, 68, 60),
            teeth_col=None,  # Keeps real f0 bright upper teeth untouched above upper_curve
            inner_rim_col=(44, 15, 16),
            tongue_start=0.52,
            lower_rim_blend=0.22,
        ),
    ),
    PortraitStabilizeSpec(
        id="brian",
        filename="portrait-brian-anim.png",
        roi_kind="eyes",
        cx=48.5,
        cy=38.5,
        rx=22.0,
        ry=5.5,
        power=3.4,
        clamp_box=(24, 33, 72, 44),
    ),
    PortraitStabilizeSpec(
        id="arin",
        filename="portrait-arin-anim.png",
        roi_kind="mouth",
        cx=59.0,
        cy=62.0,
        rx=12.5,
        ry=6.2,
        power=2.4,
        clamp_box=(45, 55, 73, 69),
        mouth=MouthProfile(
            # Calm natural speaking mouth tucked cleanly beneath f0's mustache (y<=58)
            # while preserving Arin's iconic chin soul-patch beard below!
            upper_curve=(
                (51.0, 59.5),
                (54.5, 59.0),
                (59.0, 58.9),
                (63.5, 59.0),
                (67.0, 59.5),
            ),
            lower_src_offset=(
                (51.0, 0.4),
                (59.0, 0.8),
                (67.0, 0.4),
            ),
            open_f1=1.8,
            open_f2=3.7,
            y_anchor=67.6,
            shape_exp=0.75,
            cavity_dark=(48, 20, 18),
            cavity_mid=(78, 30, 26),
            tongue_col=(138, 56, 48),
            teeth_col=(218, 198, 174),
            teeth_height_f1=0.0,
            teeth_height_f2=0.85,
            inner_rim_col=(36, 14, 14),
            tongue_start=0.55,
            lower_rim_blend=0.26,
        ),
    ),
    PortraitStabilizeSpec(
        id="conehead",
        filename="portrait-boss-conehead-anim.png",
        roi_kind="mouth",
        cx=51.5,
        cy=58.5,
        rx=12.0,
        ry=6.5,
        power=2.2,
        clamp_box=(39, 51, 64, 66),
        mouth=MouthProfile(
            # Stern downturned scowl nestled strictly under f0's fiery red mustache arch
            upper_curve=(
                (46.2, 60.0),
                (48.8, 58.8),
                (52.2, 58.3),
                (55.8, 58.7),
                (58.5, 59.8),
            ),
            lower_src_offset=(
                (46.2, 0.3),
                (52.2, 0.7),
                (58.5, 0.3),
            ),
            open_f1=1.9,
            open_f2=3.8,
            y_anchor=64.6,
            shape_exp=0.72,
            cavity_dark=(44, 14, 14),
            cavity_mid=(74, 24, 20),
            tongue_col=(132, 48, 40),
            teeth_col=(212, 188, 160),
            teeth_height_f1=0.0,
            teeth_height_f2=0.85,
            inner_rim_col=(34, 10, 10),
            tongue_start=0.56,
            lower_rim_blend=0.25,
        ),
    ),
    PortraitStabilizeSpec(
        id="sven",
        filename="portrait-boss-sven-anim.png",
        roi_kind="mouth",
        cx=54.5,
        cy=50.5,
        rx=12.0,
        ry=6.0,
        power=2.2,
        clamp_box=(42, 44, 67, 57),
        mouth=MouthProfile(
            # Stoic downturned frown matching Sven's cool/moody Berghain lighting
            upper_curve=(
                (48.0, 50.8),
                (50.8, 49.6),
                (54.2, 49.1),
                (57.4, 49.5),
                (60.0, 50.8),
            ),
            lower_src_offset=(
                (48.0, 0.3),
                (54.2, 0.7),
                (60.0, 0.3),
            ),
            open_f1=1.8,
            open_f2=3.6,
            y_anchor=55.8,
            shape_exp=0.74,
            cavity_dark=(36, 16, 18),
            cavity_mid=(64, 26, 26),
            tongue_col=(118, 48, 48),
            teeth_col=(196, 182, 172),
            teeth_height_f1=0.0,
            teeth_height_f2=0.80,
            inner_rim_col=(26, 12, 14),
            tongue_start=0.56,
            lower_rim_blend=0.26,
        ),
    ),
    PortraitStabilizeSpec(
        id="baki",
        filename="portrait-boss-baki-anim.png",
        roi_kind="mouth",
        cx=47.0,
        cy=58.5,
        rx=12.5,
        ry=6.5,
        power=2.2,
        clamp_box=(34, 51, 60, 66),
        mouth=MouthProfile(
            # Calm deadpan horizontal speaking lip (ZERO upturned cocky smirk!)
            upper_curve=(
                (40.8, 58.3),
                (43.5, 58.2),
                (46.0, 58.2),
                (48.5, 58.2),
                (50.8, 58.3),
            ),
            lower_src_offset=(
                (40.8, 0.3),
                (46.0, 0.7),
                (50.8, 0.3),
            ),
            open_f1=1.6,
            open_f2=4.1,
            y_anchor=64.6,
            shape_exp=0.72,
            cavity_dark=(46, 16, 14),
            cavity_mid=(78, 28, 22),
            tongue_col=(148, 60, 48),
            teeth_col=(228, 206, 178),
            teeth_height_f1=0.0,
            teeth_height_f2=0.78,
            inner_rim_col=(32, 12, 10),
            tongue_start=0.54,
            lower_rim_blend=0.24,
        ),
    ),
    PortraitStabilizeSpec(
        id="yujiro",
        filename="portrait-boss-yujiro-anim.png",
        roi_kind="mouth",
        cx=48.0,
        cy=58.0,
        rx=14.5,
        ry=6.8,
        power=2.2,
        clamp_box=(33, 50, 63, 66),
        mouth=MouthProfile(
            # Asymmetric predatory smirk gently parted along its exact upward-right slant
            # (ZERO sideways symmetric jaw snap!)
            upper_curve=(
                (39.0, 55.8),
                (43.0, 56.1),
                (47.2, 56.1),
                (51.2, 55.4),
                (54.5, 54.3),
                (57.0, 53.0),
            ),
            lower_src_offset=(
                (39.0, 0.3),
                (44.0, 1.1),
                (49.0, 1.2),
                (53.5, 0.9),
                (57.0, 0.3),
            ),
            open_f1=2.0,
            open_f2=4.0,
            y_anchor=64.0,
            shape_exp=0.72,
            cavity_dark=(42, 14, 14),
            cavity_mid=(74, 24, 22),
            tongue_col=(138, 48, 44),
            teeth_col=None,  # Keeps f0's predatory upper-teeth glint untouched above upper_curve
            inner_rim_col=(30, 10, 12),
            tongue_start=0.55,
            lower_rim_blend=0.26,
        ),
    ),
    PortraitStabilizeSpec(
        id="jk",
        filename="portrait-boss-jk-anim.png",
        roi_kind="mouth",
        cx=49.5,
        cy=46.5,
        rx=9.5,
        ry=5.2,
        power=2.2,
        clamp_box=(39, 41, 60, 52),
        mouth=MouthProfile(
            # Narrow stern pursed purple lipstick lips (ZERO wide laughing smile!)
            upper_curve=(
                (44.2, 46.2),
                (46.5, 45.9),
                (48.5, 46.0),
                (50.5, 45.9),
                (52.4, 46.2),
            ),
            lower_src_offset=(
                (44.2, 0.2),
                (48.5, 0.6),
                (52.4, 0.2),
            ),
            open_f1=1.45,
            open_f2=3.4,
            y_anchor=51.1,
            shape_exp=0.75,
            cavity_dark=(40, 10, 30),
            cavity_mid=(68, 18, 48),
            tongue_col=(128, 44, 78),
            teeth_col=(222, 204, 214),
            teeth_height_f1=0.0,
            teeth_height_f2=0.75,
            inner_rim_col=(32, 8, 24),
            tongue_start=0.58,
            lower_rim_blend=0.22,
        ),
    ),
    PortraitStabilizeSpec(
        id="corvid-elder",
        filename="portrait-corvid-elder-anim.png",
        roi_kind="beak",
        cx=73.5,
        cy=39.0,
        rx=20.0,
        ry=13.0,
        power=2.4,
        clamp_box=(53, 25, 94, 53),
    ),
]


def load_source_strip(rel_path: str, from_disk: bool = False, git_ref: str = "HEAD") -> Image.Image:
    """Load source portrait strip idempotently from git_ref (default HEAD, or disk if requested)."""
    disk_path = REPO_ROOT / rel_path
    if not from_disk:
        proc = subprocess.run(
            ["git", "show", f"{git_ref}:{rel_path}"],
            cwd=REPO_ROOT,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            check=False,
        )
        if proc.returncode == 0 and proc.stdout:
            return Image.open(BytesIO(proc.stdout)).convert("RGB")
    if not disk_path.exists():
        raise FileNotFoundError(f"Portrait source not found in git {git_ref} or disk: {rel_path}")
    return Image.open(disk_path).convert("RGB")


def apply_arcade_bevel(img: Image.Image) -> Image.Image:
    """Lock the canonical 2px arcade portrait frame border cleanly."""
    out = img.convert("RGB").copy()
    w, h = out.size
    draw = ImageDraw.Draw(out)
    draw.line([(1, 1), (w - 2, 1)], fill=BEVEL_HI)
    draw.line([(1, 1), (1, h - 2)], fill=BEVEL_HI)
    draw.line([(1, h - 2), (w - 2, h - 2)], fill=BEVEL_LO)
    draw.line([(w - 2, 1), (w - 2, h - 2)], fill=BEVEL_LO)
    draw.rectangle([0, 0, w - 1, h - 1], outline=BEVEL_OUTER)
    return out


def build_hard_roi_mask(spec: PortraitStabilizeSpec) -> List[List[bool]]:
    """
    Exact boolean superellipse ROI mask matching `tools/qa_asset_harness.py`
    `build_portrait_roi_mask()` 1:1. Every pixel outside this mask is locked
    bit-for-bit to `f0` on both `f1` and `f2` (`outROI_MAD == 0.00`).
    """
    grid: List[List[bool]] = [[False] * FRAME_SIZE for _ in range(FRAME_SIZE)]
    x0, y0, x1, y1 = spec.clamp_box
    x_min = max(2, x0)
    y_min = max(2, y0)
    x_max = min(FRAME_SIZE - 2, x1)
    y_max = min(FRAME_SIZE - 2, y1)
    p = spec.power
    for y in range(y_min, y_max):
        dy = abs((y + 0.5 - spec.cy) / spec.ry)
        for x in range(x_min, x_max):
            dx = abs((x + 0.5 - spec.cx) / spec.rx)
            if (dx ** p + dy ** p) ** (1.0 / p) <= 1.0:
                grid[y][x] = True
    return grid


def build_outer_alignment_mask(spec: PortraitStabilizeSpec) -> Image.Image:
    """
    Build a binary mask covering outer hair, background, shoulders, and head contour
    while excluding the 2px bevel and the active facial ROI so 2D cross-correlation
    locks onto structural anatomy rather than mouth/eye expression changes.
    """
    mask = Image.new("L", (FRAME_SIZE, FRAME_SIZE), 0)
    draw = ImageDraw.Draw(mask)
    draw.rectangle([3, 3, FRAME_SIZE - 4, FRAME_SIZE - 4], fill=255)
    draw.rectangle([24, 28, 72, 74], fill=0)
    x0 = max(2, int(math.floor(spec.cx - spec.rx - 4)))
    y0 = max(2, int(math.floor(spec.cy - spec.ry - 4)))
    x1 = min(FRAME_SIZE - 3, int(math.ceil(spec.cx + spec.rx + 4)))
    y1 = min(FRAME_SIZE - 3, int(math.ceil(spec.cy + spec.ry + 4)))
    draw.rectangle([x0, y0, x1, y1], fill=0)
    return mask


def find_best_shift(
    f0: Image.Image, fx: Image.Image, outer_mask: Image.Image, search_radius: int = 6
) -> Tuple[int, int, float, float]:
    """2D integer cross-correlation search minimizing RGB MAD over outer anatomy."""
    base_diff = ImageChops.difference(f0, fx)
    base_mad = sum(ImageStat.Stat(base_diff, mask=outer_mask).mean) / 3.0
    best_mad = base_mad
    best_sx = 0
    best_sy = 0

    for sy in range(-search_radius, search_radius + 1):
        for sx in range(-search_radius, search_radius + 1):
            if sx == 0 and sy == 0:
                continue
            shifted = ImageChops.offset(fx, sx, sy)
            valid = outer_mask.copy()
            vd = ImageDraw.Draw(valid)
            if sx > 0:
                vd.rectangle([0, 0, sx + 1, FRAME_SIZE - 1], fill=0)
            elif sx < 0:
                vd.rectangle([FRAME_SIZE + sx - 2, 0, FRAME_SIZE - 1, FRAME_SIZE - 1], fill=0)
            if sy > 0:
                vd.rectangle([0, 0, FRAME_SIZE - 1, sy + 1], fill=0)
            elif sy < 0:
                vd.rectangle([0, FRAME_SIZE + sy - 2, FRAME_SIZE - 1, FRAME_SIZE - 1], fill=0)

            diff = ImageChops.difference(f0, shifted)
            st = ImageStat.Stat(diff, mask=valid)
            if not st.count or st.count[0] == 0:
                continue
            mad = sum(st.mean) / 3.0
            if mad + 0.15 < best_mad:
                best_mad = mad
                best_sx = sx
                best_sy = sy

    return best_sx, best_sy, base_mad, best_mad


def shift_frame_clean(
    fx: Image.Image, f0_fallback: Image.Image, sx: int, sy: int
) -> Image.Image:
    """Shift `fx` by `(sx, sy)` without wrap-around artifacts, filling exposed edges from `f0`."""
    if sx == 0 and sy == 0:
        return fx.copy()

    out = f0_fallback.copy()
    p_src = fx.load()
    p_f0 = f0_fallback.load()
    p_out = out.load()

    for y in range(2, FRAME_SIZE - 2):
        for x in range(2, FRAME_SIZE - 2):
            src_x = x - sx
            src_y = y - sy
            if 2 <= src_x < FRAME_SIZE - 2 and 2 <= src_y < FRAME_SIZE - 2:
                dist_edge = min(
                    src_x - 2,
                    (FRAME_SIZE - 3) - src_x,
                    src_y - 2,
                    (FRAME_SIZE - 3) - src_y,
                )
                r1, g1, b1 = p_src[src_x, src_y]
                if dist_edge == 0 and (
                    (sx > 0 and x == 2 + sx)
                    or (sx < 0 and x == FRAME_SIZE - 3 + sx)
                    or (sy > 0 and y == 2 + sy)
                    or (sy < 0 and y == FRAME_SIZE - 3 + sy)
                ):
                    r0, g0, b0 = p_f0[x, y]
                    p_out[x, y] = ((r0 + r1) // 2, (g0 + g1) // 2, (b0 + b1) // 2)
                else:
                    p_out[x, y] = (r1, g1, b1)
    return out


# ---------------------------------------------------------------------------
# Color & Interpolation Helpers
# ---------------------------------------------------------------------------

def lerp_rgb(
    a: Tuple[float, float, float], b: Tuple[float, float, float], t: float
) -> Tuple[float, float, float]:
    t = max(0.0, min(1.0, t))
    return (
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
    )


def clamp_rgb(c: Tuple[float, float, float]) -> Tuple[int, int, int]:
    return (
        max(0, min(255, int(round(c[0])))),
        max(0, min(255, int(round(c[1])))),
        max(0, min(255, int(round(c[2])))),
    )


def eval_polyline(pts: Sequence[Tuple[float, float]], x: float) -> float:
    """Piecewise-linear interpolation of y(x) across ordered (x, y) control points."""
    if x <= pts[0][0]:
        return pts[0][1]
    if x >= pts[-1][0]:
        return pts[-1][1]
    for i in range(len(pts) - 1):
        x0, y0 = pts[i]
        x1, y1 = pts[i + 1]
        if x0 <= x <= x1:
            t = (x - x0) / max(1e-6, x1 - x0)
            return y0 + (y1 - y0) * t
    return pts[-1][1]


def sample_bilinear(px, x: float, y: float) -> Tuple[float, float, float]:
    """Bilinear RGB sample from a 96x96 frame pixel accessor."""
    cx = max(2.0, min(FRAME_SIZE - 3.001, x))
    cy = max(2.0, min(FRAME_SIZE - 3.001, y))
    x0 = int(math.floor(cx))
    y0 = int(math.floor(cy))
    x1 = min(FRAME_SIZE - 3, x0 + 1)
    y1 = min(FRAME_SIZE - 3, y0 + 1)
    fx = cx - x0
    fy = cy - y0
    c00 = px[x0, y0]
    c10 = px[x1, y0]
    c01 = px[x0, y1]
    c11 = px[x1, y1]
    top = lerp_rgb(c00, c10, fx)
    bot = lerp_rgb(c01, c11, fx)
    return lerp_rgb(top, bot, fy)


# ---------------------------------------------------------------------------
# 1. Anatomical Mouth Sculptor (7 Humanoid Characters — ZERO Emotion Jump!)
# ---------------------------------------------------------------------------

def sculpt_mouth_frame(
    f0: Image.Image,
    roi_mask: List[List[bool]],
    profile: MouthProfile,
    open_px: float,
    is_wide: bool,
) -> Image.Image:
    """
    Synthesize a natural speaking mouth directly from `f0`'s exact lip contour,
    lower-lip shading, and chin/beard texture:
      1. Every pixel above `upper_curve(x)` stays 100% locked to `f0` (eyes,
         nose, mustache, upper lip, smile corners NEVER shift).
      2. Inside `[y_top(x) .. y_bot(x)]`, render crisp pixel-art mouth cavity
         with character-matched dark upper shadow, optional subtle upper-teeth
         edge, and warm muted tongue in `f2`.
      3. Below `y_bot(x)` down to `y_anchor`, smoothly compress/shift `f0`'s own
         lower-lip & chin/beard band downward so skin tone, lipstick, and beard
         hairs move organically with ZERO oval patch halo!
    """
    out = f0.copy()
    p0 = f0.load()
    po = out.load()

    x_left = profile.upper_curve[0][0]
    x_right = profile.upper_curve[-1][0]
    x_mid = 0.5 * (x_left + x_right)
    half_w = max(1.0, 0.5 * (x_right - x_left))

    x_start = max(2, int(math.floor(x_left)) - 1)
    x_end = min(FRAME_SIZE - 2, int(math.ceil(x_right)) + 2)

    teeth_h = profile.teeth_height_f2 if is_wide else profile.teeth_height_f1

    for x in range(x_start, x_end):
        xc = x + 0.5
        if xc <= x_left or xc >= x_right:
            continue

        # Smooth aperture envelope: 0 at exact mouth corners, 1 at mouth center
        u = (xc - x_mid) / half_w  # in (-1, +1)
        s_raw = max(0.0, 1.0 - u * u)
        aperture = s_raw ** profile.shape_exp

        y_top = eval_polyline(profile.upper_curve, xc)
        src_off = eval_polyline(profile.lower_src_offset, xc)
        y_src_low = y_top + src_off

        gap = open_px * aperture
        if gap < 0.28:
            continue

        y_bot = y_top + gap
        # Keep lower lip compression cleanly bounded inside ROI
        y_anc = max(y_bot + 1.8, profile.y_anchor)
        # Taper lateral displacement smoothly to zero right at the corners
        lat_env = min(1.0, aperture * 1.45)

        y_scan_start = max(2, int(math.floor(y_top - 0.6)))
        y_scan_end = min(FRAME_SIZE - 2, int(math.ceil(y_anc + 0.5)))

        for y in range(y_scan_start, y_scan_end):
            if not roi_mask[y][x]:
                continue
            yc = y + 0.5
            if yc < y_top - 0.45:
                continue

            base_col = p0[x, y]

            if yc <= y_bot + 0.35:
                # --- Inside parted mouth cavity ---
                rel = (yc - y_top) / max(0.5, gap)  # ~0 at top, ~1 at bottom

                # Base interior color: dark under upper lip, gently warmer lower-center
                if rel < 0.35:
                    cav = lerp_rgb(profile.inner_rim_col, profile.cavity_dark, rel / 0.35)
                else:
                    cav = lerp_rgb(profile.cavity_dark, profile.cavity_mid, (rel - 0.35) / 0.65)

                # Optional subtle muted upper-teeth edge (when f0 mouth is closed)
                if profile.teeth_col is not None and teeth_h > 0.05 and abs(u) < 0.72:
                    dist_from_top = yc - y_top
                    if 0.0 <= dist_from_top <= teeth_h + 0.35:
                        # Slightly shaded near mouth corners so teeth feel rounded, not flat white
                        t_shade = 1.0 - 0.24 * (abs(u) / 0.72) ** 2
                        t_col = (
                            profile.teeth_col[0] * t_shade,
                            profile.teeth_col[1] * t_shade,
                            profile.teeth_col[2] * t_shade,
                        )
                        t_cov = 1.0 if dist_from_top <= teeth_h - 0.15 else max(
                            0.0, (teeth_h + 0.35 - dist_from_top) / 0.5
                        )
                        # Blend slightly dark right under top lip line
                        if dist_from_top < 0.25:
                            t_cov *= 0.65
                        cav = lerp_rgb(cav, t_col, t_cov * 0.90)

                # Subtle muted tongue warmth near bottom-center in open talk frame (`f2`)
                if is_wide and gap >= 2.3 and rel >= profile.tongue_start and abs(u) < 0.68:
                    t_lat = max(0.0, 1.0 - (abs(u) / 0.68) ** 2)
                    t_vert = min(1.0, (rel - profile.tongue_start) / max(0.15, 1.0 - profile.tongue_start))
                    # Soft dome highlight peaking slightly above the bottom rim
                    dome = math.sin(min(1.0, t_vert) * math.pi * 0.85)
                    cav = lerp_rgb(cav, profile.tongue_col, 0.76 * t_lat * dome)

                # Soft anti-aliased top & bottom aperture rims so pixel transitions feel handcrafted
                if yc < y_top + 0.35:
                    alpha = max(0.0, min(1.0, (yc - (y_top - 0.45)) / 0.80))
                    # Subtle dark crease along upper lip edge
                    rim_c = lerp_rgb(base_col, profile.inner_rim_col, 0.45)
                    col = lerp_rgb(rim_c, cav, alpha)
                elif yc > y_bot - 0.35:
                    alpha = max(0.0, min(1.0, (y_bot + 0.35 - yc) / 0.70))
                    # Sample displaced lower lip directly beneath aperture bottom
                    low_col = sample_bilinear(p0, x, y_src_low + 0.4)
                    low_rim = lerp_rgb(low_col, profile.inner_rim_col, profile.lower_rim_blend)
                    col = lerp_rgb(low_rim, cav, alpha)
                else:
                    col = cav

                # Smooth corner taper so corners merge organically into f0
                corner_w = min(1.0, gap / 0.85)
                po[x, y] = clamp_rgb(lerp_rgb(base_col, col, corner_w))
            else:
                # --- Below aperture: shift & gently compress f0's own lower lip/chin/beard ---
                if y_anc <= y_bot + 0.5:
                    continue
                t_low = (yc - y_bot) / (y_anc - y_bot)  # 0 at lower lip edge -> 1 at y_anchor
                if t_low >= 1.0:
                    continue
                # Map destination [y_bot .. y_anc] back to source [y_src_low .. y_anc]
                # so lower lip moves cleanly and chin/beard stay anchored (allowing Danny's
                # wide clenched smile teeth band y=71..73 to pull his real lower lip from y=74!)
                src_y = y_src_low + (y_anc - y_src_low) * t_low
                if src_y > yc and src_off < 1.5:
                    continue
                sampled = sample_bilinear(p0, x, src_y)
                # Subtle rim shadow right at the upper edge of the lowered lower lip
                if yc - y_bot < 0.95:
                    rim_t = (1.0 - (yc - y_bot) / 0.95) * profile.lower_rim_blend * lat_env
                    sampled = lerp_rgb(sampled, profile.inner_rim_col, rim_t)
                # Smooth fade into locked f0 near y_anchor and laterally at corners
                fade_y = min(1.0, (1.0 - t_low) * 3.0)
                w = fade_y * lat_env
                po[x, y] = clamp_rgb(lerp_rgb(base_col, sampled, w))

    return apply_arcade_bevel(out)


# ---------------------------------------------------------------------------
# 2. Ninja Brian Calm Upper-Eyelid Blink Sculptor
# ---------------------------------------------------------------------------

def sculpt_brian_blink(
    f0: Image.Image,
    roi_mask: List[List[bool]],
    stage: str,  # 'half' | 'closed'
) -> Image.Image:
    """
    Craft a 100% calm upper-eyelid blink on Ninja Brian with ZERO brow shift,
    ZERO nose-bridge jitter, and ZERO cheek movement:
      - `half` (`f1`): Smooth upper eyelid lowers ~2px over the top half of each
        eye socket, with a crisp curved dark lash line at `y=38` while leaving
        the calm gaze visible beneath at `y=39`.
      - `closed` (`f2`): Smooth warm terracotta-peach upper eyelid (recessed
        naturally beneath the heavy brow ridge!) covers both eye openings with
        a crisp, solid dark closed lash curve at `y=39` (`y=38` at corners).
    """
    out = f0.copy()
    p0 = f0.load()
    po = out.load()

    # Exact eye opening intervals measured on 12x grid of portrait-brian-anim.png f0:
    # Left eye:  x=27..39 (center 33.0, width 13px), open rows y=36..39
    # Right eye: x=58..69 (center 63.5, width 12px), open rows y=36..39
    eyes = [
        (27, 39, 33.0, 6.2),
        (58, 69, 63.5, 5.8),
    ]

    # Sample Brian's natural warm skin tone from mid-cheek (y=42) and warm/shade it
    # to match the recessed upper-eyelid socket right beneath his dark brow ridge!
    def lid_skin(x: int, row_shade: float) -> Tuple[float, float, float]:
        c1 = p0[x, 41]
        c2 = p0[x, 42]
        base = (
            (c1[0] * 0.45 + c2[0] * 0.55),
            (c1[1] * 0.45 + c2[1] * 0.55),
            (c1[2] * 0.45 + c2[2] * 0.55),
        )
        # Keep rich warm peach-terracotta tone (never pale/chalky white!)
        warm = (
            min(220.0, base[0] * 0.96),
            min(138.0, base[1] * 0.84),
            min(104.0, base[2] * 0.78),
        )
        lum = (warm[0] * 299 + warm[1] * 587 + warm[2] * 114) / 1000.0
        if lum < 95.0:
            warm = (184.0, 100.0, 74.0)
        return (
            warm[0] * row_shade,
            warm[1] * row_shade,
            warm[2] * row_shade,
        )

    lash_dark = (26.0, 14.0, 18.0)
    crease_dark = (96.0, 44.0, 36.0)

    for x0, x1, cx, rx in eyes:
        for x in range(x0, x1 + 1):
            u = (x + 0.5 - cx) / rx  # [-1..+1]
            arch = 1.0 - min(1.0, u * u)  # 1 at center, 0 at corners
            if arch <= 0.02:
                continue

            # Gentle 3D cylindrical dome highlight across center of each lid
            center_lift = 0.86 + 0.14 * arch

            if stage == "half":
                # Upper lid descends cleanly to y=38.0 (center) / y=37.3 (corners)
                lash_y = 37.3 + 0.85 * arch
                for y in range(36, 40):
                    if not roi_mask[y][x]:
                        continue
                    yc = y + 0.5
                    base_px = p0[x, y]
                    if yc < lash_y - 0.55:
                        if y == 36:
                            c = lerp_rgb(crease_dark, lid_skin(x, 0.78 * center_lift), 0.50)
                        else:
                            c = lid_skin(x, 0.92 * center_lift)
                        po[x, y] = clamp_rgb(lerp_rgb(base_px, c, min(1.0, 0.76 + 0.24 * arch)))
                    elif abs(yc - lash_y) <= 0.60:
                        w = max(0.0, 1.0 - abs(yc - lash_y) / 0.65)
                        c = lerp_rgb(lid_skin(x, 0.75 * center_lift), lash_dark, 0.90)
                        po[x, y] = clamp_rgb(lerp_rgb(base_px, c, min(1.0, w * (0.82 + 0.18 * arch))))
            else:
                # Full calm closed blink: warm recessed eyelid skin y=36..38 + solid curved dark lash at y=39!
                lash_y = 38.45 + 0.95 * arch  # ~39.40 center, ~38.45 corners
                for y in range(36, 41):
                    if not roi_mask[y][x]:
                        continue
                    yc = y + 0.5
                    base_px = p0[x, y]
                    if yc < lash_y - 0.62:
                        if y == 36:
                            # Natural dark lid crease nestled directly beneath locked brow
                            c = lerp_rgb(crease_dark, lid_skin(x, 0.72 * center_lift), 0.45)
                        elif y == 37:
                            # Warm recessed upper eyelid dome
                            c = lid_skin(x, 0.92 * center_lift)
                        else:
                            # Slightly shaded lower lid edge right above the closed lashes
                            c = lid_skin(x, 0.82 * center_lift)
                        po[x, y] = clamp_rgb(lerp_rgb(base_px, c, min(1.0, 0.86 + 0.14 * arch)))
                    elif abs(yc - lash_y) <= 0.68:
                        # Crisp, unmistakable serene closed dark lash line!
                        dist = abs(yc - lash_y)
                        core = 1.0 if dist <= 0.42 else max(0.0, (0.68 - dist) / 0.26)
                        c = lerp_rgb(lid_skin(x, 0.72 * center_lift), lash_dark, 0.95)
                        po[x, y] = clamp_rgb(lerp_rgb(base_px, c, min(1.0, core * (0.90 + 0.10 * arch))))
                    elif y == 40 and yc > lash_y + 0.55 and arch > 0.25:
                        # Subtle soft warm under-eye fold beneath the closed lash curve
                        c = lerp_rgb(base_px, lid_skin(x, 0.80), 0.42 * arch)
                        po[x, y] = clamp_rgb(c)

    return apply_arcade_bevel(out)


# ---------------------------------------------------------------------------
# 3. Elder Corvid Locked-Upper-Beak Lower-Mandible Hinge Sculptor
# ---------------------------------------------------------------------------

def is_corvid_sky_pixel(rgb: Tuple[int, int, int]) -> bool:
    """Detect Elder Corvid's lavender-indigo twilight sky behind the beak."""
    r, g, b = rgb
    return b >= 92 and (b - g) >= 22 and (b - r) >= 8 and r >= 52


def sculpt_corvid_beak_hinge(
    f0: Image.Image,
    roi_mask: List[List[bool]],
    angle_deg: float,
) -> Image.Image:
    """
    100% LOCK the upper beak (and eye, head feathers, starry twilight sky above
    the split line!) and hinge ONLY the lower mandible smoothly downward around
    the raven's jaw pivot `(61.2, 38.2)` by `angle_deg` (`~7.5 deg` = ~2.5px for
    `f1`; `~16.0 deg` = ~5.0px for `f2`).
    """
    out = f0.copy()
    p0 = f0.load()
    po = out.load()

    # Exact upper-beak underside seam measured on 12x grid of portrait-corvid-elder-anim.png f0:
    # Everything with yc <= y_split(xc) is 100% LOCKED to f0!
    split_pts: Tuple[Tuple[float, float], ...] = (
        (60.0, 38.0),
        (65.0, 38.2),
        (70.0, 38.6),
        (75.0, 39.3),
        (79.5, 40.3),
        (83.0, 41.6),
        (85.8, 43.2),
    )

    # Continuous lower edge of f0's closed lower mandible (measured on 12x grid):
    # Gives a razor-clean tapered lower beak silhouette all the way to its pointed tip!
    lower_bot_pts: Tuple[Tuple[float, float], ...] = (
        (60.0, 42.6),
        (65.0, 42.5),
        (70.0, 42.4),
        (75.0, 42.4),
        (79.5, 42.5),
        (82.5, 42.7),
        (84.4, 43.1),
    )

    pivot_x = 61.2
    pivot_y = 38.2
    theta = math.radians(angle_deg)
    cos_t = math.cos(theta)
    sin_t = math.sin(theta)

    # Identify pixels in f0 that belong to the closed lower mandible (strictly below split_pts)
    orig_lower_mask: List[List[bool]] = [[False] * FRAME_SIZE for _ in range(FRAME_SIZE)]
    for x in range(61, 86):
        ys = eval_polyline(split_pts, x + 0.5)
        yb = eval_polyline(lower_bot_pts, x + 0.5)
        for y in range(int(math.floor(ys)), min(46, int(math.ceil(yb)) + 1)):
            yc = y + 0.5
            if yc > ys and not is_corvid_sky_pixel(p0[x, y]):
                if x <= 66 and y >= 43:
                    continue
                orig_lower_mask[y][x] = True

    # Local twilight sky lookup by y-row (sampled cleanly from clear sky at x=87..91)
    sky_by_y: Dict[int, Tuple[float, float, float]] = {}
    for y in range(36, 54):
        rs = gs = bs = 0.0
        cnt = 0
        for sx in range(87, 92):
            col = p0[sx, y]
            if is_corvid_sky_pixel(col):
                rs += col[0]
                gs += col[1]
                bs += col[2]
                cnt += 1
        sky_by_y[y] = (rs / cnt, gs / cnt, bs / cnt) if cnt else (106.0, 96.0, 152.0)

    def rotated_top_y(xc: float) -> float:
        dx = max(0.0, xc - pivot_x)
        src_x = min(84.4, max(61.0, pivot_x + dx / max(0.5, cos_t)))
        ys0 = eval_polyline(split_pts, src_x)
        return (src_x - pivot_x) * sin_t + (ys0 - pivot_y) * cos_t + pivot_y

    # Palette matched to Elder Corvid's charcoal-slate beak & dark plum inner mouth
    mouth_dark = (26.0, 16.0, 32.0)
    mouth_mid = (46.0, 26.0, 52.0)
    tongue_dark = (86.0, 44.0, 70.0)
    tongue_hi = (122.0, 66.0, 94.0)
    beak_outline = (22.0, 20.0, 32.0)
    beak_mid = (66.0, 64.0, 78.0)
    beak_hi = (98.0, 98.0, 112.0)

    tip_src_x = 84.4
    tip_src_y = 42.6
    rot_tip_x = pivot_x + (tip_src_x - pivot_x) * cos_t - (tip_src_y - pivot_y) * sin_t

    for y in range(38, 53):
        for x in range(61, 90):
            if not roi_mask[y][x]:
                continue
            xc = x + 0.5
            yc = y + 0.5

            # RULE #1: NEVER touch anything on or above the locked upper-beak seam!
            y_split = eval_polyline(split_pts, xc)
            if yc <= y_split:
                continue

            # Inverse-rotate (xc, yc) by -theta around jaw pivot into f0 lower-mandible coordinates
            dx = xc - pivot_x
            dy = yc - pivot_y
            src_x = pivot_x + dx * cos_t + dy * sin_t
            src_y = pivot_y - dx * sin_t + dy * cos_t

            ys_src = eval_polyline(split_pts, src_x)
            yb_src = eval_polyline(lower_bot_pts, src_x)
            thick_src = max(0.8, yb_src - ys_src)

            # Continuous signed check inside the smooth tapered lower mandible (clean pointed tip!)
            in_mandible = (
                60.8 <= src_x <= tip_src_x
                and ys_src - 0.15 <= src_y <= yb_src + 0.15
            )
            near_mandible_edge = (
                60.8 <= src_x <= tip_src_x + 0.65
                and ys_src - 0.65 <= src_y <= yb_src + 0.70
            )

            y_rot_top = rotated_top_y(xc)
            # Smooth diagonal front limit of the inner throat/mouth cavity (leaves clean twilight sky
            # between the front 35% of the open upper & lower beak tips!)
            throat_x_limit = 75.0 - 0.35 * max(0.0, yc - y_split)

            if in_mandible:
                # Blend real f0 lower-mandible shading with crisp raven-beak silhouette shading
                # so the hinged mandible stays solid, crisp, and sharp all the way to its pointed tip!
                rel_m = max(0.0, min(1.0, (src_y - ys_src) / thick_src))
                raw_col = sample_bilinear(p0, min(83.0, src_x), min(yb_src - 0.3, max(ys_src + 0.2, src_y)))
                if is_corvid_sky_pixel(clamp_rgb(raw_col)):
                    raw_col = beak_mid
                # Natural vertical beak shading: dark top ridge -> subtle grey highlight -> dark underside
                if rel_m < 0.28:
                    ideal = lerp_rgb(beak_outline, beak_hi, rel_m / 0.28)
                elif rel_m < 0.68:
                    ideal = lerp_rgb(beak_hi, beak_mid, (rel_m - 0.28) / 0.40)
                else:
                    ideal = lerp_rgb(beak_mid, beak_outline, (rel_m - 0.68) / 0.32)
                # Slightly darker near the very pointed tip
                tip_darken = 1.0 - 0.22 * max(0.0, (src_x - 77.0) / 7.5)
                ideal = (ideal[0] * tip_darken, ideal[1] * tip_darken, ideal[2] * tip_darken)
                col = lerp_rgb(raw_col, ideal, 0.58)
                po[x, y] = clamp_rgb(col)
            elif near_mandible_edge and src_y > yb_src and is_corvid_sky_pixel(p0[x, y]):
                # 1px crisp anti-aliased dark underside rim cleanly meeting twilight sky
                po[x, y] = clamp_rgb(lerp_rgb(p0[x, y], beak_outline, 0.48))
            elif xc <= throat_x_limit + 1.5 and y_split < yc < y_rot_top + 0.5:
                # --- Open mouth cavity strictly between locked upper beak & hinged lower mandible ---
                span = max(0.6, y_rot_top - y_split)
                rel_y = max(0.0, min(1.0, (yc - y_split) / span))
                cav = lerp_rgb(mouth_dark, mouth_mid, rel_y * 0.85)
                if 62.0 <= xc <= 74.0 and rel_y >= 0.45 and span >= 1.6:
                    t_len = max(0.0, 1.0 - abs((xc - 67.5) / 6.8) ** 2)
                    t_v = max(0.0, min(1.0, (rel_y - 0.45) / 0.55))
                    t_col = lerp_rgb(tongue_dark, tongue_hi, math.sin(t_v * math.pi * 0.85))
                    cav = lerp_rgb(cav, t_col, 0.84 * t_len * min(1.0, t_v * 1.4))
                # Soft smooth blend into twilight sky right at the curved mouth-opening boundary
                if xc > throat_x_limit - 1.2:
                    edge_t = max(0.0, min(1.0, (throat_x_limit + 1.2 - xc) / 2.4))
                    cav = lerp_rgb(sky_by_y[y], cav, edge_t)
                po[x, y] = clamp_rgb(cav)
            elif orig_lower_mask[y][x]:
                # Vacated pixel formerly covered by closed lower mandible -> clean matching twilight sky!
                po[x, y] = clamp_rgb(sky_by_y[y])

    return apply_arcade_bevel(out)


# ---------------------------------------------------------------------------
# Metrics & Pipeline Runner
# ---------------------------------------------------------------------------

def measure_roi_stats(
    f0: Image.Image, fx: Image.Image, roi_mask: List[List[bool]]
) -> Tuple[float, float, int]:
    """Compute `(outside_roi_mad, inside_roi_mad, changed_px)` between `f0` and `fx`."""
    p0 = f0.load()
    p1 = fx.load()
    out_sum = out_cnt = 0
    in_sum = in_cnt = 0
    changed = 0

    for y in range(FRAME_SIZE):
        row = roi_mask[y]
        for x in range(FRAME_SIZE):
            r0, g0, b0 = p0[x, y]
            r1, g1, b1 = p1[x, y]
            d = abs(r0 - r1) + abs(g0 - g1) + abs(b0 - b1)
            if d > 0:
                changed += 1
            if row[x]:
                in_sum += d
                in_cnt += 3
            else:
                out_sum += d
                out_cnt += 3
    return (
        out_sum / out_cnt if out_cnt else 0.0,
        in_sum / in_cnt if in_cnt else 0.0,
        changed,
    )


def stabilize_portrait(
    spec: PortraitStabilizeSpec,
    from_disk: bool = False,
    dry_run: bool = False,
    git_ref: str = "HEAD",
) -> Dict:
    rel_path = f"public/assets/art/{spec.filename}"
    src_strip = load_source_strip(rel_path, from_disk=from_disk, git_ref=git_ref)
    if src_strip.size == LEGACY_STRIP_SIZE:
        src_f0 = src_strip.crop((0, 0, FRAME_SIZE, FRAME_SIZE))
        src_f3 = src_strip.crop((FRAME_SIZE * 2, 0, FRAME_SIZE * 3, FRAME_SIZE))
    elif src_strip.size == STRIP_SIZE:
        src_f0 = src_strip.crop((0, 0, FRAME_SIZE, FRAME_SIZE))
        src_f3 = src_strip.crop((FRAME_SIZE * 3, 0, FRAME_SIZE * 4, FRAME_SIZE))
    else:
        raise ValueError(
            f"{spec.filename}: expected {LEGACY_STRIP_SIZE} or {STRIP_SIZE}, got {src_strip.size}"
        )

    outer_mask = build_outer_alignment_mask(spec)
    roi_mask = build_hard_roi_mask(spec)

    # 1. Canonical f0 (locked verbatim + crisp 2px arcade bevel)
    out_f0 = apply_arcade_bevel(src_f0)

    # 2. Synthesize f1 (half-open / half-blink / 2px mandible) & f2 (open / full-blink / 5px mandible)
    if spec.roi_kind == "eyes":
        out_f1 = sculpt_brian_blink(out_f0, roi_mask, stage="half")
        out_f2 = sculpt_brian_blink(out_f0, roi_mask, stage="closed")
    elif spec.roi_kind == "beak":
        out_f1 = sculpt_corvid_beak_hinge(out_f0, roi_mask, angle_deg=7.5)
        out_f2 = sculpt_corvid_beak_hinge(out_f0, roi_mask, angle_deg=16.5)
    else:
        assert spec.mouth is not None, f"Missing MouthProfile for {spec.id}"
        out_f1 = sculpt_mouth_frame(out_f0, roi_mask, spec.mouth, spec.mouth.open_f1, is_wide=False)
        out_f2 = sculpt_mouth_frame(out_f0, roi_mask, spec.mouth, spec.mouth.open_f2, is_wide=True)

    # 3. Align dramatic battle-shout / glare / prophecy frame (f3) to f0
    f3_sx, f3_sy, f3_mad_before, f3_mad_after = find_best_shift(out_f0, src_f3, outer_mask, 6)
    out_f3 = apply_arcade_bevel(shift_frame_clean(src_f3, out_f0, f3_sx, f3_sy))

    # Quantitative verification
    f1_out_mad, f1_in_mad, f1_px = measure_roi_stats(out_f0, out_f1, roi_mask)
    f2_out_mad, f2_in_mad, f2_px = measure_roi_stats(out_f0, out_f2, roi_mask)
    f3_full_mad = sum(ImageStat.Stat(ImageChops.difference(out_f0, out_f3)).mean) / 3.0

    # Hard quantitative invariants
    assert f1_out_mad == 0.0, f"{spec.id}: f1 leaked outside ROI ({f1_out_mad:.4f})"
    assert f2_out_mad == 0.0, f"{spec.id}: f2 leaked outside ROI ({f2_out_mad:.4f})"
    assert 0.0 < f1_in_mad < f2_in_mad <= 36.0, (
        f"{spec.id}: monotonic progression violated: "
        f"f1_in={f1_in_mad:.2f}, f2_in={f2_in_mad:.2f}"
    )

    # Assemble final 384x96 4-frame RGB strip
    out_strip = Image.new("RGB", STRIP_SIZE)
    out_strip.paste(out_f0, (0, 0))
    out_strip.paste(out_f1, (FRAME_SIZE, 0))
    out_strip.paste(out_f2, (FRAME_SIZE * 2, 0))
    out_strip.paste(out_f3, (FRAME_SIZE * 3, 0))

    if not dry_run:
        out_path = ART_DIR / spec.filename
        out_strip.save(out_path, format="PNG", optimize=True)

    return {
        "spec": spec,
        "out_f0": out_f0,
        "out_f1": out_f1,
        "out_f2": out_f2,
        "out_f3": out_f3,
        "out_strip": out_strip,
        "f1_out_mad": f1_out_mad,
        "f1_in_mad": f1_in_mad,
        "f1_px": f1_px,
        "f2_out_mad": f2_out_mad,
        "f2_in_mad": f2_in_mad,
        "f2_px": f2_px,
        "f3_shift": (f3_sx, f3_sy),
        "f3_mad_before": f3_mad_before,
        "f3_mad_after": f3_mad_after,
        "f3_full_mad": f3_full_mad,
    }


def make_diff_heatmap(a: Image.Image, b: Image.Image) -> Image.Image:
    """Amplified RGB diff heatmap (black=0.0, blue=low, yellow/red=active motion)."""
    d = Image.new("RGB", a.size)
    pa, pb, pd = a.load(), b.load(), d.load()
    w, h = a.size
    for y in range(h):
        for x in range(w):
            ra, ga, ba = pa[x, y]
            rb, gb, bb = pb[x, y]
            m = (abs(ra - rb) + abs(ga - gb) + abs(ba - bb)) / 3.0
            if m == 0:
                pd[x, y] = (0, 0, 0)
            elif m < 2.0:
                pd[x, y] = (0, 20, int(60 + m * 60))
            else:
                v = min(255, int(m * 6))
                if v < 128:
                    pd[x, y] = (v * 2, v, 255 - v * 2)
                else:
                    pd[x, y] = (255, max(0, 255 - (v - 128) * 2), 0)
    return d


def write_qa_sheets(results: List[Dict], qa_dir: Path) -> List[Path]:
    """
    Write 4x zoomed side-by-side contact sheets (`f0 | f1 | f2 | f3`), 6x ROI
    macro sheets, and diff heatmaps for thorough visual QA.
    """
    qa_dir.mkdir(parents=True, exist_ok=True)
    written: List[Path] = []

    # 1. 4x Zoomed Side-by-Side Contact Sheets (3 portraits per sheet, 4 frames each)
    scale = 4
    cell = FRAME_SIZE * scale  # 384x384
    pad = 8
    header_h = 22
    groups = [
        ("group1_heroes", results[0:3]),
        ("group2_bosses1", results[3:6]),
        ("group3_bosses2", results[6:9]),
    ]
    if len(results) <= 3:
        groups = [("selected", results)]

    for tag, subset in groups:
        if not subset:
            continue
        w = 4 * cell + 5 * pad
        h = len(subset) * (cell + header_h + pad) + pad + 18
        sheet = Image.new("RGB", (w, h), (12, 12, 20))
        draw = ImageDraw.Draw(sheet)
        col_labels = ["f0 (NEUTRAL)", "f1 (HALF TALK/BLINK)", "f2 (OPEN TALK/BLINK)", "f3 (SHOUT/GLARE)"]
        for c, lbl in enumerate(col_labels):
            draw.text((pad + c * (cell + pad) + 4, 3), lbl, fill=(255, 224, 120))
        for r, res in enumerate(subset):
            spec: PortraitStabilizeSpec = res["spec"]
            y_hdr = 18 + pad + r * (cell + header_h + pad)
            y0 = y_hdr + header_h
            info = (
                f"{spec.id.upper()} ({spec.roi_kind}) | "
                f"f1: out={res['f1_out_mad']:.2f} in={res['f1_in_mad']:.1f} ({res['f1_px']}px) | "
                f"f2: out={res['f2_out_mad']:.2f} in={res['f2_in_mad']:.1f} ({res['f2_px']}px) | "
                f"f3_MAD={res['f3_full_mad']:.1f}"
            )
            draw.text((pad, y_hdr + 4), info, fill=(130, 230, 255))
            for c, fr in enumerate([res["out_f0"], res["out_f1"], res["out_f2"], res["out_f3"]]):
                x0 = pad + c * (cell + pad)
                sheet.paste(fr.resize((cell, cell), Image.Resampling.NEAREST), (x0, y0))
        p_out = qa_dir / f"portraits_4x_{tag}.png"
        sheet.save(p_out, format="PNG")
        written.append(p_out)

    # 2. 6x Tight Facial ROI Macro Comparison (f0 | f1 | f2 | diff01 | diff02)
    mscale = 6
    macro_groups = [("part1", results[:5]), ("part2", results[5:])] if len(results) > 5 else [("selected", results)]
    for tag, subset in macro_groups:
        if not subset:
            continue
        crop_sz = 48
        mcell = crop_sz * mscale  # 288
        mpad = 6
        mh = 20
        sheet = Image.new(
            "RGB",
            (5 * mcell + 6 * mpad, len(subset) * (mcell + mh + mpad) + mpad),
            (12, 12, 20),
        )
        draw = ImageDraw.Draw(sheet)
        for r, res in enumerate(subset):
            spec = res["spec"]
            cx0 = max(0, min(FRAME_SIZE - crop_sz, int(round(spec.cx - crop_sz / 2))))
            cy0 = max(0, min(FRAME_SIZE - crop_sz, int(round(spec.cy - crop_sz / 2))))
            box = (cx0, cy0, cx0 + crop_sz, cy0 + crop_sz)
            y_hdr = mpad + r * (mcell + mh + mpad)
            y0 = y_hdr + mh
            draw.text(
                (mpad, y_hdr + 3),
                f"{spec.id.upper()} 6x MACRO {box}: f0 | f1 | f2 | diff(f0,f1) | diff(f0,f2)",
                fill=(255, 224, 120),
            )
            c0 = res["out_f0"].crop(box)
            c1 = res["out_f1"].crop(box)
            c2 = res["out_f2"].crop(box)
            panels = [c0, c1, c2, make_diff_heatmap(c0, c1), make_diff_heatmap(c0, c2)]
            for c, pm in enumerate(panels):
                x0 = mpad + c * (mcell + mpad)
                sheet.paste(pm.resize((mcell, mcell), Image.Resampling.NEAREST), (x0, y0))
        pm_out = qa_dir / f"portraits_6x_macro_{tag}.png"
        sheet.save(pm_out, format="PNG")
        written.append(pm_out)

    return written


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Upgrade & stabilize Streets of Grump animated portrait strips to 4-frame 384x96."
    )
    parser.add_argument(
        "--only",
        nargs="+",
        help="Optional subset of portrait IDs to process (e.g. brian yujiro corvid-elder).",
    )
    parser.add_argument(
        "--git-ref",
        default="HEAD",
        help="Git ref to read source strips from (default: HEAD).",
    )
    parser.add_argument(
        "--from-disk",
        action="store_true",
        help="Read source strips from working tree instead of git ref.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Compute metrics and QA sheets without overwriting repo PNGs.",
    )
    parser.add_argument(
        "--qa-dir",
        type=Path,
        default=Path("/tmp/w6b_portraits"),
        help="Directory for 4x contact sheets and 6x macro ROI verification PNGs.",
    )
    parser.add_argument(
        "--no-qa",
        action="store_true",
        help="Skip writing QA visualization sheets.",
    )
    args = parser.parse_args()

    only_set = set(args.only) if args.only else None
    specs = [s for s in PORTRAIT_SPECS if only_set is None or s.id in only_set]

    results: List[Dict] = []
    for spec in specs:
        res = stabilize_portrait(
            spec,
            from_disk=args.from_disk,
            dry_run=args.dry_run,
            git_ref=args.git_ref,
        )
        results.append(res)
        print(
            f"[OK] {spec.filename:<34} ({spec.roi_kind:<5}) 384x96 | "
            f"f1: out={res['f1_out_mad']:4.2f} in={res['f1_in_mad']:5.2f} ({res['f1_px']:3d}px) | "
            f"f2: out={res['f2_out_mad']:4.2f} in={res['f2_in_mad']:5.2f} ({res['f2_px']:3d}px) | "
            f"f3: shift={res['f3_shift']} fullMAD={res['f3_full_mad']:4.1f}"
        )

    if not args.no_qa:
        paths = write_qa_sheets(results, args.qa_dir)
        for p in paths:
            print(f"[QA] Saved {p}")


if __name__ == "__main__":
    main()
