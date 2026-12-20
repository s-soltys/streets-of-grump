#!/usr/bin/env python3
"""
Streets of Grump — Wave 4B Portrait Anti-Fidget Stabilizer.

Pure Python + Pillow (NO numpy!) idempotent portrait pipeline that eliminates
whole-face / background / hair / shoulder "boiling" across all 9 animated
288x96 (3x1 of 96x96) portrait strips:
  - Frame 0 (f0 neutral): Canonical neutral portrait, preserved verbatim with
    locked 2px arcade bevel.
  - Frame 1 (f1 calm talk / gentle blink): Starts from a 100% pixel-exact copy
    of f0 (0.00 MAD outside the facial ROI!), then aligns, locally tone-matches,
    and softly feather-composites ONLY the tight anatomical mouth/jaw/beak (or
    masked eyelid blink on Ninja Brian) into f0.
  - Frame 2 (f2 battle shout / glare / prophecy): Phase-aligned to f0 via 2D
    cross-correlation shift (±6px integer search maximizing outer border / hair
    / shoulder overlap) with edge-clean fill and locked 2px arcade bevel.

Idempotency:
  By default reads original source strips from `git show HEAD:<relpath>` so
  re-running this script never compounds resampling or tone adjustments.
  Pass `--from-disk` only when stabilizing brand-new untracked portraits.
"""

from __future__ import annotations

import argparse
from dataclasses import dataclass
from io import BytesIO
import math
from pathlib import Path
import subprocess
from typing import Dict, List, Optional, Tuple
from PIL import Image, ImageChops, ImageDraw, ImageStat

REPO_ROOT = Path(__file__).resolve().parent.parent
ART_DIR = REPO_ROOT / "public" / "assets" / "art"

FRAME_SIZE = 96
NUM_FRAMES = 3
STRIP_SIZE = (FRAME_SIZE * NUM_FRAMES, FRAME_SIZE)

# Canonical 2px arcade bevel shared across all 9 portrait strips
BEVEL_OUTER: Tuple[int, int, int] = (12, 12, 24)
BEVEL_HI: Tuple[int, int, int] = (104, 114, 152)
BEVEL_LO: Tuple[int, int, int] = (26, 26, 48)


@dataclass(frozen=True)
class PortraitStabilizeSpec:
    id: str
    filename: str
    roi_kind: str  # 'mouth' | 'eyes' | 'beak'
    # Tight superellipse facial ROI in 96x96 frame coordinates
    cx: float
    cy: float
    rx: float
    ry: float
    feather: float = 2.0
    power: float = 2.2  # 2.0 = ellipse, >2.0 = rounded rectangle
    # Optional hard pixel clamp (x0, y0, x1, y1) inside [2..94] to protect adjacent eyes/bevel
    clamp_box: Optional[Tuple[int, int, int, int]] = None
    # Optional calm-talk synthesis from f2 mouth when source f1 is eye-blink-only (Arin)
    synth_talk_from_f2: Optional[Tuple[Tuple[int, int, int, int], Tuple[int, int, int, int]]] = None
    # Max per-channel perimeter tone-match shift (±RGB)
    max_tone_shift: int = 16
    # Optional manual override for f1 alignment (dx, dy) if auto-search needs fine-tuning
    f1_shift_override: Optional[Tuple[int, int]] = None


PORTRAIT_SPECS: List[PortraitStabilizeSpec] = [
    PortraitStabilizeSpec(
        id="danny",
        filename="portrait-danny-anim.png",
        roi_kind="mouth",
        cx=58.5,
        cy=71.0,
        rx=15.0,
        ry=8.5,
        feather=2.2,
        power=2.2,
        clamp_box=(42, 62, 75, 81),
        max_tone_shift=14,
    ),
    PortraitStabilizeSpec(
        id="brian",
        filename="portrait-brian-anim.png",
        roi_kind="eyes",
        cx=48.5,
        cy=38.5,
        rx=22.0,
        ry=5.5,
        feather=1.8,
        power=3.4,
        clamp_box=(24, 33, 72, 44),
        max_tone_shift=12,
    ),
    PortraitStabilizeSpec(
        id="arin",
        filename="portrait-arin-anim.png",
        roi_kind="mouth",
        cx=59.0,
        cy=62.0,
        rx=12.5,
        ry=6.2,
        feather=1.8,
        power=2.4,
        clamp_box=(45, 55, 73, 69),
        # Source f1 had eyes shut & mouth frozen closed; extract f2's crisp pixel-art
        # open mouth and gently compress vertically into a calm conversational mouth
        # nestled cleanly inside f0's locked mustache & chin beard.
        synth_talk_from_f2=((46, 54, 72, 74), (46, 55, 72, 68)),
        max_tone_shift=14,
    ),
    PortraitStabilizeSpec(
        id="conehead",
        filename="portrait-boss-conehead-anim.png",
        roi_kind="mouth",
        cx=51.5,
        cy=58.5,
        rx=12.0,
        ry=6.5,
        feather=2.0,
        power=2.2,
        clamp_box=(39, 51, 64, 66),
        max_tone_shift=14,
    ),
    PortraitStabilizeSpec(
        id="sven",
        filename="portrait-boss-sven-anim.png",
        roi_kind="mouth",
        cx=54.5,
        cy=50.5,
        rx=12.0,
        ry=6.0,
        feather=2.0,
        power=2.2,
        clamp_box=(42, 44, 67, 57),
        max_tone_shift=14,
    ),
    PortraitStabilizeSpec(
        id="baki",
        filename="portrait-boss-baki-anim.png",
        roi_kind="mouth",
        cx=47.0,
        cy=58.5,
        rx=12.5,
        ry=6.5,
        feather=2.2,
        power=2.2,
        clamp_box=(34, 51, 60, 66),
        max_tone_shift=14,
    ),
    PortraitStabilizeSpec(
        id="yujiro",
        filename="portrait-boss-yujiro-anim.png",
        roi_kind="mouth",
        cx=48.0,
        cy=58.0,
        rx=14.5,
        ry=6.8,
        feather=1.6,
        power=2.2,
        clamp_box=(33, 50, 63, 66),
        max_tone_shift=18,
    ),
    PortraitStabilizeSpec(
        id="jk",
        filename="portrait-boss-jk-anim.png",
        roi_kind="mouth",
        cx=49.5,
        cy=46.5,
        rx=9.5,
        ry=5.2,
        feather=1.8,
        power=2.2,
        clamp_box=(39, 41, 60, 52),
        max_tone_shift=14,
    ),
    PortraitStabilizeSpec(
        id="corvid-elder",
        filename="portrait-corvid-elder-anim.png",
        roi_kind="beak",
        cx=73.5,
        cy=39.0,
        rx=20.0,
        ry=13.0,
        feather=2.0,
        power=2.4,
        clamp_box=(53, 25, 94, 53),
        max_tone_shift=12,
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


def build_outer_alignment_mask(spec: PortraitStabilizeSpec) -> Image.Image:
    """
    Build a binary mask covering outer hair, background, shoulders, and head contour
    while excluding the 2px bevel and the active facial ROI so 2D cross-correlation
    locks onto structural anatomy rather than mouth/eye expression changes.
    """
    mask = Image.new("L", (FRAME_SIZE, FRAME_SIZE), 0)
    draw = ImageDraw.Draw(mask)
    draw.rectangle([3, 3, FRAME_SIZE - 4, FRAME_SIZE - 4], fill=255)
    # Exclude central face expression box
    draw.rectangle([24, 28, 72, 74], fill=0)
    # Also exclude character-specific ROI with 4px padding
    x0 = max(2, int(math.floor(spec.cx - spec.rx - 4)))
    y0 = max(2, int(math.floor(spec.cy - spec.ry - 4)))
    x1 = min(FRAME_SIZE - 3, int(math.ceil(spec.cx + spec.rx + 4)))
    y1 = min(FRAME_SIZE - 3, int(math.ceil(spec.cy + spec.ry + 4)))
    draw.rectangle([x0, y0, x1, y1], fill=0)
    return mask


def find_best_shift(
    f0: Image.Image, fx: Image.Image, outer_mask: Image.Image, search_radius: int = 6
) -> Tuple[int, int, float, float]:
    """
    2D integer cross-correlation search over [-search_radius, +search_radius]^2
    maximizing outer-border/shoulder overlap (minimizing RGB MAD).
    Returns `(shift_x, shift_y, mad_at_zero, mad_at_best)` where shifting `fx`
    by `(+shift_x, +shift_y)` aligns it onto `f0`.
    """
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
            # Exclude wrap-around margins from comparison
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
            # Require a tiny margin (0.15 MAD) to move away from (0, 0) so we never jitter on noise
            if mad + 0.15 < best_mad:
                best_mad = mad
                best_sx = sx
                best_sy = sy

    return best_sx, best_sy, base_mad, best_mad


def shift_frame_clean(
    fx: Image.Image, f0_fallback: Image.Image, sx: int, sy: int
) -> Image.Image:
    """
    Shift `fx` by `(sx, sy)` pixels WITHOUT wrap-around glitches.
    Any thin 1-6px strip exposed along the outer edge is filled cleanly from
    `f0_fallback` (blended smoothly on the seam pixel) so the head/background
    stays continuous right up to the 2px arcade bevel.
    """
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
                # Gently blend 1px right at the exposed edge boundary to avoid a hard line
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


def build_roi_alpha_grid(spec: PortraitStabilizeSpec) -> List[List[float]]:
    """
    Compute a smooth superellipse feather mask `alpha[y][x] in [0.0, 1.0]`
    tightly covering only the character's anatomical facial ROI.
    """
    grid: List[List[float]] = [[0.0] * FRAME_SIZE for _ in range(FRAME_SIZE)]
    cx, cy = spec.cx, spec.cy
    rx, ry = spec.rx, spec.ry
    p = spec.power
    feather = max(0.5, spec.feather)
    avg_r = (rx + ry) * 0.5
    feather_norm = feather / max(1.0, avg_r)

    x_min, y_min, x_max, y_max = (
        spec.clamp_box if spec.clamp_box is not None else (2, 2, FRAME_SIZE - 2, FRAME_SIZE - 2)
    )
    x_min = max(2, x_min)
    y_min = max(2, y_min)
    x_max = min(FRAME_SIZE - 2, x_max)
    y_max = min(FRAME_SIZE - 2, y_max)

    for y in range(y_min, y_max):
        dy = abs((y + 0.5 - cy) / ry)
        for x in range(x_min, x_max):
            dx = abs((x + 0.5 - cx) / rx)
            dist = (dx ** p + dy ** p) ** (1.0 / p)
            if dist <= 1.0 - feather_norm:
                a = 1.0
            elif dist >= 1.0:
                a = 0.0
            else:
                t = (1.0 - dist) / feather_norm
                # Smooth cosine S-curve feather
                a = 0.5 - 0.5 * math.cos(math.pi * t)

            # Respect clamp_box edges cleanly with 1px inner feather if clipped
            if a > 0.0 and spec.clamp_box is not None:
                if x == x_min or x == x_max - 1 or y == y_min or y == y_max - 1:
                    a *= 0.45
            grid[y][x] = a
    return grid


def is_corvid_sky_pixel(rgb: Tuple[int, int, int]) -> bool:
    """Detect Elder Corvid's lavender-indigo twilight sky behind the beak."""
    r, g, b = rgb
    # Twilight sky is cool violet-blue (b clearly dominates g and r, medium brightness)
    return b >= 92 and (b - g) >= 24 and (b - r) >= 10 and r >= 52


def refine_corvid_beak_mask(
    f0: Image.Image, f1_aligned: Image.Image, base_grid: List[List[float]]
) -> List[List[float]]:
    """
    Keep Elder Corvid's starry twilight sky 100% pixel-locked outside the actual
    closed+open beak silhouette so stars never twinkle or shift around the beak.
    """
    p0 = f0.load()
    p1 = f1_aligned.load()

    # Mark pixels that belong to beak/head/throat in either f0 or f1
    beak_hit = [[False] * FRAME_SIZE for _ in range(FRAME_SIZE)]
    for y in range(24, 55):
        for x in range(52, 94):
            if base_grid[y][x] <= 0.0:
                continue
            if not is_corvid_sky_pixel(p0[x, y]) or not is_corvid_sky_pixel(p1[x, y]):
                beak_hit[y][x] = True

    # Dilate by 2px so beak outer outline & AA halo transition smoothly into f0 sky
    refined = [[0.0] * FRAME_SIZE for _ in range(FRAME_SIZE)]
    for y in range(24, 55):
        for x in range(52, 94):
            if base_grid[y][x] <= 0.0:
                continue
            min_d2 = 999
            for dy in range(-2, 3):
                ny = y + dy
                if ny < 24 or ny >= 55:
                    continue
                for dx in range(-2, 3):
                    nx = x + dx
                    if nx < 52 or nx >= 94:
                        continue
                    if beak_hit[ny][nx]:
                        d2 = dx * dx + dy * dy
                        if d2 < min_d2:
                            min_d2 = d2
            if min_d2 == 0:
                w = 1.0
            elif min_d2 <= 1:
                w = 0.78
            elif min_d2 <= 2:
                w = 0.45
            elif min_d2 <= 4:
                w = 0.18
            else:
                w = 0.0
            refined[y][x] = base_grid[y][x] * w
    return refined


def estimate_perimeter_tone_shift(
    f0: Image.Image,
    src: Image.Image,
    alpha_grid: List[List[float]],
    max_shift: int,
) -> Tuple[float, float, float]:
    """
    Sample pixels along the feathered perimeter ring (0.08 <= alpha <= 0.65)
    to compute a subtle RGB tone-matching offset so skin/beard/beak shading
    transitions seamlessly into f0 with zero patch seam.
    """
    p0 = f0.load()
    ps = src.load()
    dr_sum = dg_sum = db_sum = 0.0
    w_sum = 0.0
    for y in range(2, FRAME_SIZE - 2):
        row = alpha_grid[y]
        for x in range(2, FRAME_SIZE - 2):
            a = row[x]
            if 0.08 <= a <= 0.68:
                r0, g0, b0 = p0[x, y]
                r1, g1, b1 = ps[x, y]
                # Skip extreme highlight/shadow outliers (e.g. teeth edge)
                if abs(r0 - r1) + abs(g0 - g1) + abs(b0 - b1) > 135:
                    continue
                w = 1.0 - abs(a - 0.38)
                dr_sum += (r0 - r1) * w
                dg_sum += (g0 - g1) * w
                db_sum += (b0 - b1) * w
                w_sum += w
    if w_sum < 4.0:
        return (0.0, 0.0, 0.0)
    lim = float(max_shift)
    dr = max(-lim, min(lim, dr_sum / w_sum))
    dg = max(-lim, min(lim, dg_sum / w_sum))
    db = max(-lim, min(lim, db_sum / w_sum))
    return (dr, dg, db)


def build_arin_calm_talk_source(
    f0: Image.Image,
    f2_aligned: Image.Image,
    src_box: Tuple[int, int, int, int],
    dst_box: Tuple[int, int, int, int],
) -> Image.Image:
    """
    Derive Arin's calm conversational speaking mouth from f2's crisp pixel-art
    mouth interior, gently scaled vertically so it sits naturally beneath f0's
    mustache and above his chin beard without shouting or jaw-hopping.
    """
    sx0, sy0, sx1, sy1 = src_box
    dx0, dy0, dx1, dy1 = dst_box
    mouth_patch = f2_aligned.crop((sx0, sy0, sx1, sy1)).resize(
        (dx1 - dx0, dy1 - dy0), Image.Resampling.LANCZOS
    )
    canvas = f0.copy()
    canvas.paste(mouth_patch, (dx0, dy0))
    return canvas


def composite_locked_f1(
    f0: Image.Image,
    src_f1: Image.Image,
    alpha_grid: List[List[float]],
    tone_shift: Tuple[float, float, float],
) -> Image.Image:
    """
    Composite aligned & tone-matched facial ROI from `src_f1` onto a 100%
    pixel-exact copy of `f0`. Every pixel with `alpha == 0.0` is untouched f0.
    """
    out = f0.copy()
    p0 = f0.load()
    ps = src_f1.load()
    po = out.load()
    dr, dg, db = tone_shift

    for y in range(2, FRAME_SIZE - 2):
        row = alpha_grid[y]
        for x in range(2, FRAME_SIZE - 2):
            a = row[x]
            if a <= 0.0:
                continue
            r0, g0, b0 = p0[x, y]
            r1, g1, b1 = ps[x, y]
            # Apply gentle tone-shift weighted softly away from pure white/black extremes
            lum = (r1 * 299 + g1 * 587 + b1 * 114) / 1000.0
            tone_w = 1.0 if 35.0 <= lum <= 215.0 else 0.35
            tr = max(0.0, min(255.0, r1 + dr * tone_w))
            tg = max(0.0, min(255.0, g1 + dg * tone_w))
            tb = max(0.0, min(255.0, b1 + db * tone_w))
            nr = int(round(r0 * (1.0 - a) + tr * a))
            ng = int(round(g0 * (1.0 - a) + tg * a))
            nb = int(round(b0 * (1.0 - a) + tb * a))
            po[x, y] = (nr, ng, nb)

    return apply_arcade_bevel(out)


def measure_roi_stats(
    f0: Image.Image, f1: Image.Image, alpha_grid: List[List[float]]
) -> Tuple[float, float]:
    """Compute `(outside_roi_mad, inside_roi_mad)` between `f0` and `f1`."""
    p0 = f0.load()
    p1 = f1.load()
    out_sum = out_cnt = 0
    in_sum = in_cnt = 0

    for y in range(FRAME_SIZE):
        row = alpha_grid[y]
        for x in range(FRAME_SIZE):
            r0, g0, b0 = p0[x, y]
            r1, g1, b1 = p1[x, y]
            d = abs(r0 - r1) + abs(g0 - g1) + abs(b0 - b1)
            if row[x] > 0.0:
                in_sum += d
                in_cnt += 3
            else:
                out_sum += d
                out_cnt += 3
    return (
        out_sum / out_cnt if out_cnt else 0.0,
        in_sum / in_cnt if in_cnt else 0.0,
    )


def stabilize_portrait(
    spec: PortraitStabilizeSpec,
    from_disk: bool = False,
    dry_run: bool = False,
    git_ref: str = "HEAD",
    swap_f0_f1: bool = False,
) -> Dict:
    rel_path = f"public/assets/art/{spec.filename}"
    src_strip = load_source_strip(rel_path, from_disk=from_disk, git_ref=git_ref)
    if src_strip.size != STRIP_SIZE:
        raise ValueError(f"{spec.filename}: expected {STRIP_SIZE}, got {src_strip.size}")

    src_f0 = src_strip.crop((0, 0, FRAME_SIZE, FRAME_SIZE))
    src_f1 = src_strip.crop((FRAME_SIZE, 0, FRAME_SIZE * 2, FRAME_SIZE))
    src_f2 = src_strip.crop((FRAME_SIZE * 2, 0, FRAME_SIZE * 3, FRAME_SIZE))
    if swap_f0_f1:
        src_f0, src_f1 = src_f1, src_f0

    outer_mask = build_outer_alignment_mask(spec)

    # Measure baseline f0 vs f1 before stabilization
    base_alpha = build_roi_alpha_grid(spec)
    before_out_mad, before_in_mad = measure_roi_stats(src_f0, src_f1, base_alpha)

    # 1. Canonical f0 (locked verbatim + crisp 2px arcade bevel)
    out_f0 = apply_arcade_bevel(src_f0)

    # 2. Align f2 to f0 via 2D cross-correlation shift (±6px)
    f2_sx, f2_sy, f2_mad_before, f2_mad_after = find_best_shift(out_f0, src_f2, outer_mask, 6)
    out_f2 = apply_arcade_bevel(shift_frame_clean(src_f2, out_f0, f2_sx, f2_sy))

    # 3. Align & composite f1 strictly inside tight facial ROI onto pixel-locked f0
    if spec.synth_talk_from_f2 is not None:
        f1_sx, f1_sy = f2_sx, f2_sy
        f1_source = build_arin_calm_talk_source(
            out_f0, out_f2, spec.synth_talk_from_f2[0], spec.synth_talk_from_f2[1]
        )
    else:
        if spec.f1_shift_override is not None:
            f1_sx, f1_sy = spec.f1_shift_override
        else:
            f1_sx, f1_sy, _, _ = find_best_shift(out_f0, src_f1, outer_mask, 6)
        f1_source = shift_frame_clean(src_f1, out_f0, f1_sx, f1_sy)

    alpha_grid = base_alpha
    if spec.id == "corvid-elder":
        alpha_grid = refine_corvid_beak_mask(out_f0, f1_source, base_alpha)

    tone_shift = estimate_perimeter_tone_shift(
        out_f0, f1_source, alpha_grid, spec.max_tone_shift
    )
    out_f1 = composite_locked_f1(out_f0, f1_source, alpha_grid, tone_shift)

    # Measure after stabilization using BOTH base ROI (general harness view) & exact alpha
    after_out_mad, after_in_mad = measure_roi_stats(out_f0, out_f1, base_alpha)

    # Assemble final 288x96 RGB strip
    out_strip = Image.new("RGB", STRIP_SIZE)
    out_strip.paste(out_f0, (0, 0))
    out_strip.paste(out_f1, (FRAME_SIZE, 0))
    out_strip.paste(out_f2, (FRAME_SIZE * 2, 0))

    if not dry_run:
        out_path = ART_DIR / spec.filename
        out_strip.save(out_path, format="PNG", optimize=True)

    return {
        "spec": spec,
        "src_f0": src_f0,
        "src_f1": src_f1,
        "src_f2": src_f2,
        "out_f0": out_f0,
        "out_f1": out_f1,
        "out_f2": out_f2,
        "out_strip": out_strip,
        "before_out_mad": before_out_mad,
        "before_in_mad": before_in_mad,
        "after_out_mad": after_out_mad,
        "after_in_mad": after_in_mad,
        "f1_shift": (f1_sx, f1_sy),
        "f2_shift": (f2_sx, f2_sy),
        "f2_mad_before": f2_mad_before,
        "f2_mad_after": f2_mad_after,
        "tone_shift": tone_shift,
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
    Write 2x zoomed QA visual verification sheets in `/tmp/`:
      1. `portraits_stabilized_strips.png`: All 9 strips [f0 | f1 | f2 | diff_before | diff_after]
      2. `portraits_stabilized_zoom.png`: 3x close-up of [f0 | f1 | f2] split in 2 crisp sheets
    """
    qa_dir.mkdir(parents=True, exist_ok=True)
    written: List[Path] = []

    # Sheet 1: Full comparison + before/after f0-vs-f1 diff heatmaps (2x)
    scale = 2
    cell = FRAME_SIZE * scale
    pad = 4
    cols = 5
    sheet = Image.new(
        "RGB",
        (cols * cell + (cols + 1) * pad, len(results) * (cell + pad) + pad),
        (16, 16, 26),
    )
    for r, res in enumerate(results):
        y0 = pad + r * (cell + pad)
        panels = [
            res["out_f0"],
            res["out_f1"],
            res["out_f2"],
            make_diff_heatmap(res["src_f0"], res["src_f1"]),
            make_diff_heatmap(res["out_f0"], res["out_f1"]),
        ]
        for c, im in enumerate(panels):
            x0 = pad + c * (cell + pad)
            sheet.paste(im.resize((cell, cell), Image.Resampling.NEAREST), (x0, y0))
    p1 = qa_dir / "portraits_stabilized_heatmap.png"
    sheet.save(p1, format="PNG")
    written.append(p1)

    # Sheet 2: 3x zoomed facial closeups (top 5 & bottom 4) so every pixel seam can be audited
    zscale = 3
    zcell = FRAME_SIZE * zscale
    zpad = 6
    subsets = [("top5", results[:5]), ("bot4", results[5:])] if len(results) > 5 else [("selected", results)]
    for tag, subset in subsets:
        if not subset:
            continue
        zimg = Image.new(
            "RGB",
            (3 * zcell + 4 * zpad, len(subset) * (zcell + zpad) + zpad),
            (14, 14, 22),
        )
        for r, res in enumerate(subset):
            y0 = zpad + r * (zcell + zpad)
            for c, fr in enumerate([res["out_f0"], res["out_f1"], res["out_f2"]]):
                x0 = zpad + c * (zcell + zpad)
                zimg.paste(fr.resize((zcell, zcell), Image.Resampling.NEAREST), (x0, y0))
        pz = qa_dir / f"portraits_stabilized_3x_{tag}.png"
        zimg.save(pz, format="PNG")
        written.append(pz)

    return written


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Stabilize Streets of Grump animated 288x96 portrait strips."
    )
    parser.add_argument(
        "--only",
        nargs="+",
        help="Optional subset of portrait IDs to process (e.g. brian yujiro).",
    )
    parser.add_argument(
        "--git-ref",
        default="HEAD",
        help="Git ref to read raw source strips from (default: HEAD).",
    )
    parser.add_argument(
        "--swap-f0-f1",
        nargs="+",
        default=[],
        help="Portrait IDs whose source f0 and f1 frames should be swapped before stabilizing.",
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
        default=Path("/tmp/portrait_stabilize_qa"),
        help="Directory for QA strips and f0-vs-f1 diff heatmaps.",
    )
    parser.add_argument(
        "--no-qa",
        action="store_true",
        help="Skip writing QA visualization sheets to /tmp/.",
    )
    args = parser.parse_args()

    only_set = set(args.only) if args.only else None
    swap_set = set(args.swap_f0_f1)
    specs = [s for s in PORTRAIT_SPECS if only_set is None or s.id in only_set]

    results: List[Dict] = []
    for spec in specs:
        res = stabilize_portrait(
            spec,
            from_disk=args.from_disk,
            dry_run=args.dry_run,
            git_ref=args.git_ref,
            swap_f0_f1=(spec.id in swap_set),
        )
        results.append(res)
        dr, dg, db = res["tone_shift"]
        print(
            f"[OK] {spec.filename:<34} ({spec.roi_kind:<5}) | "
            f"outROI_MAD: {res['before_out_mad']:5.2f} -> {res['after_out_mad']:4.2f} | "
            f"inROI_MAD: {res['after_in_mad']:5.2f} | "
            f"f1_shift={res['f1_shift']} f2_shift={res['f2_shift']} "
            f"(f2_outer: {res['f2_mad_before']:.1f}->{res['f2_mad_after']:.1f}) | "
            f"tone=({dr:+.1f},{dg:+.1f},{db:+.1f})"
        )

    if not args.no_qa:
        paths = write_qa_sheets(results, args.qa_dir)
        for p in paths:
            print(f"[QA] Saved {p}")


if __name__ == "__main__":
    main()
