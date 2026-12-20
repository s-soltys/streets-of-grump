#!/usr/bin/env python3
"""
Streets of Grump — Wave 4B Rift Highway (W2-R) Racing/Shooter Art Extraction Pipeline.

Pure Python + Pillow (zero numpy dependency) extractor producing the 4 canonical
W2-R: RIFT HIGHWAY assets (480x360 modern-retro 32-bit arcade standard):
  1. public/assets/sprites/race-bikes.png     (384x288 RGBA, 4x3 of 96x96)
       Row 0 (0..3): Danny Sexbang   (ride0, ride1, jump_wheelie, turbo_flame)
       Row 1 (4..7): Ninja Brian     (ride0, ride1, jump_wheelie, turbo_flame)
       Row 2 (8..11): Arin Hanson    (ride0, ride1, jump_wheelie, turbo_flame)
  2. public/assets/sprites/race-hazards.png   (576x192 RGBA, 6x2 of 96x96)
       0: concrete_roadblock         6: rival_spell_biker ride1
       1: violet_rift_barrier        7: swooping_rift_drone hover
       2: neon_boost_ramp            8: swooping_rift_drone charge
       3: golden_star_ring f0        9: rift_mine_orb
       4: golden_star_ring f1       10: retcon_pursuit_turret idle
       5: rival_spell_biker ride0   11: retcon_pursuit_turret firing
  3. public/assets/art/sky-rift-highway.png   (768x156 seamless RGB, overlap-fold)
  4. public/assets/art/road-rift-highway.png  (256x158 seamless RGB, overlap-fold)

Quality guarantees:
  - True 8-connected component (8-CC) grid segmentation (zero bleed, zero clipped limbs).
  - HSV + Euclidean #FF00FF chroma keying + 3-ring despill + post-scale fringe sweep (0.0% fringe).
  - Selective hue-tinted outer contours ("sel-out") + min_island_px=10 speckle removal.
  - Cool moonlight/cyan directional rim-light lift on Ninja Brian & dark obsidian enemies.
  - ONE uniform anatomical scale across all 12 hero bike frames with front-wheel nose lock
    so swapping drivers mid-race keeps the U-Bahn Turbo Hover-Bike rock-solid in place.
  - True periodic overlap-fold seamless horizontal wrapping (NO ImageOps.mirror!).
  - Lossless optimize=True exports + quantitative fringe & wrap-seam verification report.
"""

from __future__ import annotations

import argparse
from collections import deque
from pathlib import Path
import sys
from typing import Sequence

from PIL import Image, ImageDraw, ImageEnhance

TOOLS_DIR = Path(__file__).resolve().parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from extract_world_assets import (  # noqa: E402
    apply_dark_rim_lift,
    find_source,
    fit_opaque_sprite,
    key_chroma_sheet,
    measure_fringe_ratio,
    remove_final_magenta_fringe,
)
from process_art import (  # noqa: E402
    devignette_x,
    enhance_stage,
    overlap_fold_rgb,
    quantize_modern_rgb,
    smoothstep,
)

REPO_ROOT = Path("/home/antigravity/streets-of-grump")
ART_DIR = REPO_ROOT / "public/assets/art"
SPR_DIR = REPO_ROOT / "public/assets/sprites"
ART_DIR.mkdir(parents=True, exist_ok=True)
SPR_DIR.mkdir(parents=True, exist_ok=True)

DEFAULT_SRC_DIRS = [
    Path("/home/antigravity/.gemini/jetski/brain/d4ed42e28dc396068d72e239800fba2a"),
    Path("/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/bee46164-f0a8-4040-8767-29adda54d6a0"),
]


# ---------------------------------------------------------------------------
# True 8-Connected Component (8-CC) Grid Segmentation
# ---------------------------------------------------------------------------

def extract_8cc_grid(
    keyed_sheet: Image.Image,
    cols: int,
    rows: int,
    min_island: int = 10,
    alpha_thresh: int = 10,
) -> list[Image.Image]:
    """
    Segment a keyed sheet into 8-connected components and assign each component
    cleanly to its owning grid cell by centroid proximity. Preserves detached
    sparks, exhaust plumes, and lightning tendrils belonging to each sprite
    while completely eliminating cross-cell bleed.
    """
    w, h = keyed_sheet.size
    px = keyed_sheet.load()
    cw = w / float(cols)
    ch = h / float(rows)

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
                y_lo = cy - 1 if cy > 0 else 0
                y_hi = cy + 1 if cy + 1 < h else h - 1
                x_lo = cx - 1 if cx > 0 else 0
                x_hi = cx + 1 if cx + 1 < w else w - 1
                for ny in range(y_lo, y_hi + 1):
                    noff = ny * w
                    for nx in range(x_lo, x_hi + 1):
                        nidx = noff + nx
                        if not seen[nidx] and px[nx, ny][3] > alpha_thresh:
                            seen[nidx] = 1
                            q.append((nx, ny))

            if len(comp) < min_island:
                continue

            mx = sx / float(len(comp))
            my = sy / float(len(comp))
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


# ---------------------------------------------------------------------------
# Color Polish Helpers (Pure Python + Pillow)
# ---------------------------------------------------------------------------

def clean_warm_glow_edge(img: Image.Image) -> Image.Image:
    """
    Sweep outermost 1px boundary pixels where bright warm amber/red/gold glow
    or icy cyan plasma met #FF00FF so residual pink/magenta fringe is strictly 0.0%.
    """
    out = remove_final_magenta_fringe(img)
    w, h = out.size
    px = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            touches_bg = (
                x == 0
                or y == 0
                or x == w - 1
                or y == h - 1
                or px[x - 1, y][3] == 0
                or px[x + 1, y][3] == 0
                or px[x, y - 1][3] == 0
                or px[x, y + 1][3] == 0
            )
            if not touches_bg:
                continue
            # Detect any residual magenta/pink cast on outermost edge
            if r > g + 16 and b > g + 16:
                spill = min(r, b) - g
                if spill > 52 and (r + b) * 0.5 - g > 68:
                    # Pure JPEG pink halo speck -> erase cleanly
                    px[x, y] = (0, 0, 0, 0)
                else:
                    px[x, y] = (max(0, r - spill), g, max(0, b - spill), a)
    bbox = out.getbbox()
    return out.crop(bbox) if bbox else out


def shift_plasma_to_royal_violet(img: Image.Image, strength: float = 0.72) -> Image.Image:
    """
    Shift glowing electric-blue/cyan plasma interior pixels on the Rift Barrier &
    Rift Mine Orb toward vibrant royal indigo-violet (#8B5CF6 / #A78BFA) while
    leaving metallic steel/gold pylons and outer border clean (0.0% magenta fringe!).
    """
    w, h = img.size
    out = img.copy()
    px = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            # Never re-introduce magenta-like pixels on 1px outer transparent edge
            touches_bg = (
                x == 0
                or y == 0
                or x == w - 1
                or y == h - 1
                or px[x - 1, y][3] == 0
                or px[x + 1, y][3] == 0
                or px[x, y - 1][3] == 0
                or px[x, y + 1][3] == 0
            )
            if touches_bg:
                continue
            # Target luminous electric blue/cyan energy (high B, mid-high G, noticeably lower R)
            if b > 145 and (b - r) > 28 and g > 95:
                # Shift blue-cyan energy -> rich luminous royal violet (B stays > R so not pink!)
                nr = min(255, int(round(r + (b - r) * 0.62 * strength)))
                ng = max(48, int(round(g * (1.0 - 0.34 * strength))))
                nb = min(255, int(round(b * 1.04)))
                # Clamp so B stays meaningfully above R (royal violet, never hot magenta)
                nr = min(nr, max(r, nb - 26))
                px[x, y] = (nr, ng, nb, a)
    return out


def apply_dark_rim_lift_directional(
    img: Image.Image,
    rim_rgb: tuple[int, int, int],
    blend: float = 0.52,
    facing_right: bool = True,
) -> Image.Image:
    """
    Add a crisp 1px directional top + leading-edge rim highlight on dark silhouette
    pixels (Ninja Brian gi, dark obsidian enemy armor) for razor-sharp readability
    against dark midnight astral asphalt.
    """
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
            front_empty = (
                (x == w - 1 or spx[x + 1, y][3] == 0)
                if facing_right
                else (x == 0 or spx[x - 1, y][3] == 0)
            )
            if not (top_empty or front_empty):
                continue
            lum = 0.299 * r + 0.587 * g + 0.114 * b
            # Skip warm crimson/red accent pixels (e.g., Ninja Brian's red scarf) so cool
            # rim-light never mixes red+blue into a purple/magenta edge artifact!
            if lum < 78 and not (r > g + 20 and r > b + 12):
                opx[x, y] = (
                    min(255, int(round(r * (1.0 - blend) + rim_rgb[0] * blend))),
                    min(255, int(round(g * (1.0 - blend) + rim_rgb[1] * blend))),
                    min(255, int(round(b * (1.0 - blend) + rim_rgb[2] * blend))),
                    a,
                )
    return out


def measure_wrap_seam_l1(img: Image.Image) -> tuple[float, float, float]:
    """
    Measure horizontal tileability:
      - seam_l1: mean per-channel RGB difference between x=W-1 and x=0
      - avg_adj_l1: mean per-channel RGB difference across all interior adjacent columns
      - ratio: seam_l1 / avg_adj_l1 (<= 1.35 indicates an invisible wrap!)
    """
    rgb = img.convert("RGB")
    w, h = rgb.size
    px = rgb.load()
    seam_sum = 0.0
    for y in range(h):
        r0, g0, b0 = px[0, y]
        r1, g1, b1 = px[w - 1, y]
        seam_sum += (abs(r0 - r1) + abs(g0 - g1) + abs(b0 - b1)) / 3.0
    seam_l1 = seam_sum / float(h)

    adj_sum = 0.0
    step = max(1, w // 64)
    cols_sampled = 0
    for x in range(0, w - 1, step):
        col_d = 0.0
        for y in range(h):
            r0, g0, b0 = px[x, y]
            r1, g1, b1 = px[x + 1, y]
            col_d += (abs(r0 - r1) + abs(g0 - g1) + abs(b0 - b1)) / 3.0
        adj_sum += col_d / float(h)
        cols_sampled += 1
    avg_adj_l1 = adj_sum / float(max(1, cols_sampled))
    return seam_l1, avg_adj_l1, seam_l1 / max(0.5, avg_adj_l1)


# ---------------------------------------------------------------------------
# Asset 1: race-bikes.png (384x288 RGBA — 4x3 of 96x96)
# ---------------------------------------------------------------------------

def build_race_bikes_sheet(src_dirs: Sequence[Path]) -> tuple[Path, list[dict]]:
    hero_rows = [
        ("danny", "race_bikes_danny_src", False),
        ("brian", "race_bikes_brian_src", True),
        ("arin", "race_bikes_arin_src", False),
    ]
    cw, ch = 96, 96

    # Key & 8-CC segment all 3 hero bike sheets first so we compute ONE shared uniform scale
    extracted_rows: list[tuple[str, bool, list[Image.Image]]] = []
    max_w = 1
    max_h = 1
    for hero_id, prefix, is_dark in hero_rows:
        src = Image.open(find_source(prefix, src_dirs))
        keyed = key_chroma_sheet(src, mode="magenta", clear_holes=True)
        cells = extract_8cc_grid(keyed, cols=2, rows=2, min_island=14)
        assert len(cells) == 4, f"{hero_id}: expected 4 cells, got {len(cells)}"
        for c in cells:
            max_w = max(max_w, c.width)
            max_h = max(max_h, c.height)
        extracted_rows.append((hero_id, is_dark, cells))

    # Uniform scale across all 12 frames so the U-Bahn Hover-Bike chassis NEVER changes size
    # between ride0 / ride1 / jump_wheelie / turbo_flame OR across Danny / Brian / Arin!
    uniform_scale = min(94.0 / float(max_w), 88.0 / float(max_h))

    sheet = Image.new("RGBA", (4 * cw, 3 * ch), (0, 0, 0, 0))
    frame_meta: list[dict] = []
    pose_names = ("ride0", "ride1", "jump_wheelie", "turbo_flame")

    for row_idx, (hero_id, is_dark, cells) in enumerate(extracted_rows):
        for col_idx, crop in enumerate(cells):
            spr = fit_opaque_sprite(
                crop,
                cw - 2,
                ch - 2,
                scale_override=uniform_scale,
                alpha_cutoff=140,
                sel_out=True,
                clean_mode="magenta",
                min_island_px=10,
            )
            if is_dark:
                # Signature cool cyan-moonlight rim highlight so Ninja Brian's black gi
                # reads crisply against the midnight astral highway!
                spr = apply_dark_rim_lift_directional(
                    spr, rim_rgb=(92, 162, 226), blend=0.54, facing_right=True
                )
            spr = clean_warm_glow_edge(spr)

            # Anchor bike consistently across all 3 heroes & 4 poses:
            # - ride0 / ride1: lock front wheel right edge to x=85 so bike stays bolted
            #   on driver swap; tires at y=83 (ride1 hover-disc sits +2px below at y=85).
            # - jump_wheelie: lock front wheel right edge to x=86, downward thruster plume to y=91.
            # - turbo_flame: centered horizontally (94px spans full jet flame + headlight lance!),
            #   tires locked at y=83.
            if col_idx == 0:  # ride0
                dx = 85 - spr.width
                dy = 83 - spr.height
            elif col_idx == 1:  # ride1
                dx = 85 - spr.width
                dy = 85 - spr.height
            elif col_idx == 2:  # jump_wheelie
                dx = 86 - spr.width
                dy = 91 - spr.height
            else:  # turbo_flame
                dx = (cw - spr.width) // 2
                dy = 83 - spr.height

            dx = max(1, min(cw - spr.width - 1, dx))
            dy = max(1, min(ch - spr.height - 1, dy))

            cx0 = col_idx * cw
            cy0 = row_idx * ch
            sheet.paste(spr, (cx0 + dx, cy0 + dy), spr)

            frame_meta.append(
                {
                    "idx": row_idx * 4 + col_idx,
                    "name": f"{hero_id}:{pose_names[col_idx]}",
                    "src_wh": crop.size,
                    "out_wh": spr.size,
                    "pos": (dx, dy),
                    "right_x": dx + spr.width,
                    "bottom_y": dy + spr.height,
                }
            )

    out_path = SPR_DIR / "race-bikes.png"
    sheet.save(out_path, optimize=True)
    return out_path, frame_meta


# ---------------------------------------------------------------------------
# Asset 2: race-hazards.png (576x192 RGBA — 6x2 of 96x96)
# ---------------------------------------------------------------------------

def build_race_hazards_sheet(src_dirs: Sequence[Path]) -> tuple[Path, list[dict]]:
    props_src = Image.open(find_source("race_hazards_props_src", src_dirs))
    enemies_src = Image.open(find_source("race_hazards_enemies_src", src_dirs))

    props_keyed = key_chroma_sheet(props_src, mode="magenta", clear_holes=True)
    enemies_keyed = key_chroma_sheet(enemies_src, mode="magenta", clear_holes=True)

    props_cells = extract_8cc_grid(props_keyed, cols=3, rows=2, min_island=14)
    enemies_cells = extract_8cc_grid(enemies_keyed, cols=3, rows=2, min_island=14)
    assert len(props_cells) == 6 and len(enemies_cells) == 6

    cw, ch = 96, 96

    # Shared scales for paired animation frames so nothing pops in size during animation:
    scale_ring = min(66.0 / max(props_cells[3].width, props_cells[4].width),
                     66.0 / max(props_cells[3].height, props_cells[4].height))
    scale_biker = min(88.0 / max(enemies_cells[0].width, enemies_cells[1].width),
                      76.0 / max(enemies_cells[0].height, enemies_cells[1].height))
    scale_drone = min(88.0 / max(enemies_cells[2].width, enemies_cells[3].width),
                      72.0 / max(enemies_cells[2].height, enemies_cells[3].height))
    scale_turret = min(92.0 / max(enemies_cells[4].width, enemies_cells[5].width),
                       90.0 / max(enemies_cells[4].height, enemies_cells[5].height))

    # Final slot order (6x2 of 96x96):
    # (slot_idx, label, crop, max_w, max_h, scale_override, anchor_mode, violet_shift, dark_rim)
    specs = [
        (0,  "concrete_roadblock",          props_cells[0],   78, 74, None,         "ground_86",    False, False),
        (1,  "violet_rift_barrier",         props_cells[1],   88, 88, None,         "ground_88",    True,  False),
        (2,  "neon_boost_ramp",             props_cells[2],   88, 72, None,         "ground_86",    False, False),
        (3,  "golden_star_ring_f0",         props_cells[3],   70, 70, scale_ring,   "center",       False, False),
        (4,  "golden_star_ring_f1",         props_cells[4],   70, 70, scale_ring,   "center",       False, False),
        (5,  "rival_spell_biker_ride0",     enemies_cells[0], 90, 80, scale_biker,  "left_ground",  False, True),
        (6,  "rival_spell_biker_ride1",     enemies_cells[1], 90, 80, scale_biker,  "left_ground",  False, True),
        (7,  "swooping_rift_drone_hover",   enemies_cells[2], 90, 78, scale_drone,  "center",       False, True),
        (8,  "swooping_rift_drone_charge",  enemies_cells[3], 90, 78, scale_drone,  "right_center", False, True),
        (9,  "rift_mine_orb",               props_cells[5],   68, 68, None,         "center",       True,  True),
        (10, "retcon_pursuit_turret_idle",  enemies_cells[4], 94, 92, scale_turret, "right_turret", False, True),
        (11, "retcon_pursuit_turret_firing", enemies_cells[5], 94, 92, scale_turret, "right_turret", False, True),
    ]

    sheet = Image.new("RGBA", (6 * cw, 2 * ch), (0, 0, 0, 0))
    frame_meta: list[dict] = []

    for slot, label, crop, mw, mh, sc, anchor, do_violet, do_rim in specs:
        spr = fit_opaque_sprite(
            crop,
            mw,
            mh,
            scale_override=sc,
            alpha_cutoff=138,
            sel_out=True,
            clean_mode="magenta",
            min_island_px=10,
        )
        if do_violet:
            spr = shift_plasma_to_royal_violet(spr, strength=0.72)
        if do_rim:
            spr = apply_dark_rim_lift_directional(
                spr, rim_rgb=(100, 148, 218), blend=0.46, facing_right=False
            )
        spr = clean_warm_glow_edge(spr)

        if anchor == "ground_86":
            dx = (cw - spr.width) // 2
            dy = 86 - spr.height
        elif anchor == "ground_88":
            dx = (cw - spr.width) // 2
            dy = 88 - spr.height
        elif anchor == "left_ground":
            # Rival spell-biker faces LEFT: lock front tire at x=7 so ride0<->ride1 stays rock-solid
            dx = 7
            dy = 86 - spr.height
        elif anchor == "right_center":
            # Drone charge shoots lightning left: align body right edge cleanly with hover frame
            dx = cw - 5 - spr.width
            dy = (ch - spr.height) // 2
        elif anchor == "right_turret":
            # Pursuit Turret hull stays locked to x=93 while muzzle blast fires LEFT!
            dx = 93 - spr.width
            dy = (ch - spr.height) // 2
        else:
            dx = (cw - spr.width) // 2
            dy = (ch - spr.height) // 2

        dx = max(1, min(cw - spr.width - 1, dx))
        dy = max(1, min(ch - spr.height - 1, dy))

        col = slot % 6
        row = slot // 6
        sheet.paste(spr, (col * cw + dx, row * ch + dy), spr)

        frame_meta.append(
            {
                "idx": slot,
                "name": label,
                "src_wh": crop.size,
                "out_wh": spr.size,
                "pos": (dx, dy),
            }
        )

    out_path = SPR_DIR / "race-hazards.png"
    sheet.save(out_path, optimize=True)
    return out_path, frame_meta


# ---------------------------------------------------------------------------
# Asset 3: sky-rift-highway.png (768x156 seamless RGB — NO mirror flip!)
# ---------------------------------------------------------------------------

def build_sky_rift_highway(src_dirs: Sequence[Path]) -> tuple[Path, tuple[float, float, float]]:
    """
    Build panoramic 768x156 seamless RGB sky bridging midnight neon Berlin viaduct
    into swirling violet-gold cosmic rift & floating Fantasy clouds.

    Uses natural-aspect core + cleanly feathered Berlin midnight skyline/cloud wings
    + periodic overlap-fold (NEVER ImageOps.mirror!).
    """
    src = Image.open(find_source("sky_rift_highway_v2_src", src_dirs)).convert("RGB")
    sw, sh = src.size

    # Crop y=0.07..0.90 to keep the full swirling galaxy vortex + crystal islands +
    # Berlin Fernsehturm + glowing neon U-Bahn viaduct silhouette along the bottom!
    cropped = src.crop((0, int(sh * 0.07), sw, int(sh * 0.90)))
    cw_src, ch_src = cropped.size

    target_w, target_h = 768, 156
    blend_px = 56
    total_w = target_w + blend_px  # 824

    # Place full centerpiece panorama cleanly at 584px wide and extend left/right with
    # DISTINCT outer midnight Berlin skyline + starry cloud wings (zero building repetition!).
    core_w = 584
    core = cropped.resize((core_w, target_h), Image.Resampling.LANCZOS)

    wing_total = total_w - core_w  # 240
    # Asymmetric wing lengths & shifted source crop slices break the AI source's bilateral
    # outer-cloud symmetry across x=0|767 (zero dark-cloud Rorschach butterfly on wrap!).
    lw_len = 108
    rw_len = wing_total - lw_len   # 132
    feather = 44

    # Left wing crops inner-left midnight skyline/clouds (0.068..0.156, before Fernsehturm);
    # Right wing crops broader outer-right Berlin clouds (0.840..0.996, past Brandenburg Gate).
    left_wing = cropped.crop((int(cw_src * 0.068), 0, int(cw_src * 0.156), ch_src)).resize(
        (lw_len + feather, target_h), Image.Resampling.LANCZOS
    )
    right_wing = cropped.crop((int(cw_src * 0.840), 0, int(cw_src * 0.996), ch_src)).resize(
        (rw_len + feather, target_h), Image.Resampling.LANCZOS
    )

    canvas = Image.new("RGB", (total_w, target_h))
    canvas.paste(left_wing, (0, 0))
    cpx = canvas.load()
    core_px = core.load()
    rw_px = right_wing.load()

    # Feather left_wing -> core
    for y in range(target_h):
        for x in range(core_w):
            dx = lw_len + x
            if x < feather:
                t = smoothstep(x / float(feather))
                r0, g0, b0 = cpx[dx, y]
                r1, g1, b1 = core_px[x, y]
                cpx[dx, y] = (
                    int(r0 * (1.0 - t) + r1 * t),
                    int(g0 * (1.0 - t) + g1 * t),
                    int(b0 * (1.0 - t) + b1 * t),
                )
            else:
                cpx[dx, y] = core_px[x, y]

    # Feather core -> right_wing
    rx_start = lw_len + core_w - feather
    for y in range(target_h):
        for x in range(right_wing.width):
            dx = rx_start + x
            if dx >= total_w:
                break
            if x < feather:
                t = smoothstep(x / float(feather))
                r0, g0, b0 = cpx[dx, y]
                r1, g1, b1 = rw_px[x, y]
                cpx[dx, y] = (
                    int(r0 * (1.0 - t) + r1 * t),
                    int(g0 * (1.0 - t) + g1 * t),
                    int(b0 * (1.0 - t) + b1 * t),
                )
            else:
                cpx[dx, y] = rw_px[x, y]

    tiled = overlap_fold_rgb(canvas, target_w, blend_px=blend_px)
    tiled = enhance_stage(tiled, contrast=1.06, color=1.10)
    tiled = quantize_modern_rgb(tiled, colors=208)

    out_path = ART_DIR / "sky-rift-highway.png"
    tiled.save(out_path, optimize=True)
    return out_path, measure_wrap_seam_l1(tiled)


# ---------------------------------------------------------------------------
# Asset 4: road-rift-highway.png (256x158 seamless RGB — zero V-chevron!)
# ---------------------------------------------------------------------------

def build_road_rift_highway(src_dirs: Sequence[Path]) -> tuple[Path, tuple[float, float, float]]:
    """
    Build strictly orthographic 256x158 5-lane neon astral highway deck.

    Source periodicity analysis on road_rift_highway_src (1344x756):
      - Guardrail clamp pitch: 334px (2 clamps = 668px)
      - Outer cyan lane dash pitch: 224px (3 dashes = 672px)
      - Inner violet lane dash pitch: 163.75px (4 dashes = 655px)
      - Simultaneous all-4-divider empty asphalt gap zones at x=72..120 and x=740..788!
    Cropping [72..788] (716px) -> resizing to (256+18, 158) -> overlap_fold_rgb(blend_px=18)
    folds pure smooth dark asphalt over pure smooth dark asphalt so ZERO dashes or guardrail
    clamps ghost or break across x=255 -> x=0!
    """
    src = Image.open(find_source("road_rift_highway_src", src_dirs)).convert("RGB")
    sw, sh = src.size

    # Crop horizontally across exact shared periodic asphalt gap [72..788] (668px period + 48px overlap)
    # and vertically [12..746] keeping the full glowing cyan upper rail & steel-gold lower curb
    x0 = int(round(sw * (72.0 / 1344.0)))
    x1 = int(round(sw * (788.0 / 1344.0)))
    y0 = int(round(sh * (12.0 / 756.0)))
    y1 = int(round(sh * (746.0 / 756.0)))
    cropped = src.crop((x0, y0, x1, y1))

    target_w, target_h = 256, 158
    blend_px = 18  # maps cleanly to the ~48px dash-free asphalt gap at both edges!

    resized = cropped.resize((target_w + blend_px, target_h), Image.Resampling.LANCZOS)
    # Gentle horizontal flat-field luminance normalization kills any subtle wrap shading step
    resized = devignette_x(resized, strength=0.65, radius_frac=0.18)
    tiled = overlap_fold_rgb(resized, target_w, blend_px=blend_px)
    tiled = enhance_stage(tiled, contrast=1.06, color=1.10)
    tiled = quantize_modern_rgb(tiled, colors=192)

    out_path = ART_DIR / "road-rift-highway.png"
    tiled.save(out_path, optimize=True)
    return out_path, measure_wrap_seam_l1(tiled)


# ---------------------------------------------------------------------------
# QA Contact Sheets (/tmp/race_sprites_qa.png & /tmp/race_seams_qa.png)
# ---------------------------------------------------------------------------

def build_qa_sheets(
    bikes_path: Path,
    hazards_path: Path,
    sky_path: Path,
    road_path: Path,
    sprites_qa_path: Path,
    seams_qa_path: Path,
) -> None:
    bikes = Image.open(bikes_path).convert("RGBA")
    hazards = Image.open(hazards_path).convert("RGBA")
    sky = Image.open(sky_path).convert("RGBA")
    road = Image.open(road_path).convert("RGBA")

    def draw_checker(canvas: Image.Image, draw: ImageDraw.ImageDraw, x0: int, y0: int, w: int, h: int, sq: int = 8) -> None:
        for yy in range(0, h, sq):
            for xx in range(0, w, sq):
                c = (62, 68, 92, 255) if ((xx // sq + yy // sq) % 2 == 0) else (42, 46, 66, 255)
                draw.rectangle(
                    [x0 + xx, y0 + yy, min(x0 + w, x0 + xx + sq) - 1, min(y0 + h, y0 + yy + sq) - 1],
                    fill=c,
                )

    # --- QA 1: Sprites + Live 480x360 In-Game Mockup ---
    qa1 = Image.new("RGBA", (1200, 1080), (14, 15, 26, 255))
    d1 = ImageDraw.Draw(qa1)

    d1.text((14, 8), "1. RACE-BIKES.PNG (384x288 RGBA, 4x3 of 96x96 @ 1.5x) — Row0: Danny | Row1: Brian (rim-lift) | Row2: Arin", fill=(250, 204, 21))
    bw, bh = int(bikes.width * 1.5), int(bikes.height * 1.5)  # 576x432
    draw_checker(qa1, d1, 14, 28, bw, bh)
    qa1.alpha_composite(bikes.resize((bw, bh), Image.Resampling.NEAREST), (14, 28))
    for c in range(1, 4):
        gx = 14 + int(c * 96 * 1.5)
        d1.line([(gx, 28), (gx, 28 + bh)], fill=(192, 132, 252, 110))
    for r in range(1, 3):
        gy = 28 + int(r * 96 * 1.5)
        d1.line([(14, gy), (14 + bw, gy)], fill=(192, 132, 252, 110))
    # Red wheel anchor baseline (y=83) per row
    for r in range(3):
        ay = 28 + int((r * 96 + 83) * 1.5)
        d1.line([(14, ay), (14 + bw, ay)], fill=(239, 68, 68, 120))

    # Live 480x360 gameplay composite mockup right beside race-bikes
    d1.text((620, 8), "2. 1:1 IN-GAME MOCKUP (480x360 — Sky + 2x Road + Heroes + Hazards + 1.3x Turret)", fill=(72, 224, 240))
    mock = Image.new("RGBA", (480, 360), (12, 14, 28, 255))
    mock.alpha_composite(sky.crop((144, 0, 624, 156)), (0, 50))
    mock.alpha_composite(road, (0, 198))
    mock.alpha_composite(road, (256, 198))
    # Paste Danny ride0 (lane 1), Brian turbo (lane 2), Arin wheelie (lane 3)
    mock.alpha_composite(bikes.crop((0, 0, 96, 96)), (46, 242 - 83))
    mock.alpha_composite(bikes.crop((288, 96, 384, 192)), (120, 272 - 83))
    mock.alpha_composite(bikes.crop((192, 192, 288, 288)), (48, 302 - 88))
    # Paste Ramp + Star Ring + Rift Barrier + Roadblock + Rival Biker + Drone + 1.3x Turret
    mock.alpha_composite(hazards.crop((192, 0, 288, 96)), (185, 332 - 86))
    mock.alpha_composite(hazards.crop((288, 0, 384, 96)), (240, 222))
    mock.alpha_composite(hazards.crop((96, 0, 192, 96)), (250, 212 - 74))
    mock.alpha_composite(hazards.crop((0, 0, 96, 96)), (295, 302 - 82))
    mock.alpha_composite(hazards.crop((480, 0, 576, 96)), (310, 242 - 84))
    mock.alpha_composite(hazards.crop((96, 96, 192, 192)), (335, 168))
    turret = hazards.crop((480, 96, 576, 192)).resize((125, 125), Image.Resampling.NEAREST)
    mock.alpha_composite(turret, (354, 216))
    qa1.alpha_composite(mock, (620, 28))

    d1.text((14, 480), "3. RACE-HAZARDS.PNG (576x192 RGBA, 6x2 of 96x96 @ 2x) — 0..5 top, 6..11 bottom", fill=(250, 204, 21))
    hw, hh = hazards.width * 2, hazards.height * 2  # 1152x384
    draw_checker(qa1, d1, 14, 500, hw, hh)
    qa1.alpha_composite(hazards.resize((hw, hh), Image.Resampling.NEAREST), (14, 500))
    for c in range(1, 6):
        gx = 14 + c * 96 * 2
        d1.line([(gx, 500), (gx, 500 + hh)], fill=(192, 132, 252, 110))
    d1.line([(14, 500 + 192), (14 + hw, 500 + 192)], fill=(192, 132, 252, 110))

    labels = [
        "0:roadblock", "1:rift_barrier", "2:boost_ramp", "3:ring_f0", "4:ring_f1", "5:biker_r0",
        "6:biker_r1", "7:drone_hov", "8:drone_chg", "9:mine_orb", "10:turret_id", "11:turret_fr",
    ]
    for idx, lab in enumerate(labels):
        col = idx % 6
        row = idx // 6
        d1.text((18 + col * 192, 504 + row * 192), lab, fill=(255, 255, 180))

    # Strip of Brian frames on pure dark road swatch to double-check dark readability
    d1.text((14, 902), "4. DARK-HIGHWAY READABILITY CHECK (Ninja Brian + Obsidian Enemies directly on road-rift-highway.png)", fill=(192, 132, 252))
    strip_bg = Image.new("RGBA", (1024, 158), (18, 20, 34, 255))
    for i in range(4):
        strip_bg.alpha_composite(road, (i * 256, 0))
    for i in range(4):
        strip_bg.alpha_composite(bikes.crop((i * 96, 96, (i + 1) * 96, 192)), (14 + i * 112, 34))
    strip_bg.alpha_composite(hazards.crop((480, 0, 576, 96)), (480, 34))
    strip_bg.alpha_composite(hazards.crop((96, 96, 192, 192)), (590, 34))
    strip_bg.alpha_composite(hazards.crop((288, 96, 384, 192)), (700, 34))
    strip_bg.alpha_composite(hazards.crop((384, 96, 480, 192)), (804, 30))
    strip_bg.alpha_composite(hazards.crop((480, 96, 576, 192)), (910, 30))
    qa1.alpha_composite(strip_bg, (14, 918))

    qa1.save(sprites_qa_path, optimize=True)

    # --- QA 2: 2x Tiled Sky & 3x Tiled Road Seam Verification ---
    qa2 = Image.new("RGBA", (1568, 760), (14, 15, 26, 255))
    d2 = ImageDraw.Draw(qa2)

    d2.text((16, 10), "1. SKY-RIFT-HIGHWAY.PNG (768x156) TILED 2x (1536x156) — UNMARKED SEAM CHECK (Wrap at x=768)", fill=(72, 224, 240))
    qa2.alpha_composite(sky, (16, 30))
    qa2.alpha_composite(sky, (16 + 768, 30))

    d2.text((16, 200), "2. SKY-RIFT-HIGHWAY.PNG TILED 2x WITH SEAM TICK MARKER (x=768)", fill=(250, 204, 21))
    qa2.alpha_composite(sky, (16, 220))
    qa2.alpha_composite(sky, (16 + 768, 220))
    d2.line([(16 + 768, 214), (16 + 768, 226)], fill=(239, 68, 68, 255), width=2)
    d2.line([(16 + 768, 220 + 150), (16 + 768, 220 + 162)], fill=(239, 68, 68, 255), width=2)

    d2.text((16, 394), "3. ROAD-RIFT-HIGHWAY.PNG (256x158) TILED 6x (1536x158) — UNMARKED SEAM & V-CHEVRON CHECK", fill=(72, 224, 240))
    for i in range(6):
        qa2.alpha_composite(road, (16 + i * 256, 414))

    d2.text((16, 582), "4. ROAD-RIFT-HIGHWAY.PNG TILED 6x WITH SEAM TICK MARKERS (every 256px) + 5 LANE CENTER LINES", fill=(250, 204, 21))
    for i in range(6):
        qa2.alpha_composite(road, (16 + i * 256, 600))
    for i in range(1, 6):
        sx = 16 + i * 256
        d2.line([(sx, 594), (sx, 606)], fill=(239, 68, 68, 255), width=2)
        d2.line([(sx, 600 + 152), (sx, 600 + 164)], fill=(239, 68, 68, 255), width=2)
    # Show HorizontalRaceScene LANE_YS relative to road top (y=198 -> 14, 44, 74, 104, 134)
    for ly in (14, 44, 74, 104, 134):
        d2.line([(16, 600 + ly), (16 + 240, 600 + ly)], fill=(250, 204, 21, 140))

    qa2.save(seams_qa_path, optimize=True)


# ---------------------------------------------------------------------------
# Entry Point
# ---------------------------------------------------------------------------

def main() -> None:
    parser = argparse.ArgumentParser(description="Extract Wave 4B Rift Highway (W2-R) racing/shooter assets.")
    parser.add_argument("--src-dir", action="append", default=[], help="Additional source image directory.")
    parser.add_argument(
        "--only",
        nargs="+",
        choices=["bikes", "hazards", "sky", "road"],
        help="Optional subset of W2-R assets to rebuild (default: all 4).",
    )
    parser.add_argument("--sprites-qa", default="/tmp/race_sprites_qa.png", help="Output path for sprite QA sheet.")
    parser.add_argument("--seams-qa", default="/tmp/race_seams_qa.png", help="Output path for 2x/6x seam QA sheet.")
    parser.add_argument("--no-qa", action="store_true", help="Skip generating QA inspection images.")
    args = parser.parse_args()

    src_dirs = [Path(p) for p in args.src_dir] + DEFAULT_SRC_DIRS
    targets = set(args.only) if args.only else {"bikes", "hazards", "sky", "road"}

    bikes_path = SPR_DIR / "race-bikes.png"
    hazards_path = SPR_DIR / "race-hazards.png"
    sky_path = ART_DIR / "sky-rift-highway.png"
    road_path = ART_DIR / "road-rift-highway.png"
    bikes_meta: list[dict] = []
    hazards_meta: list[dict] = []
    sky_seam: tuple[float, float, float] | None = None
    road_seam: tuple[float, float, float] | None = None

    if "bikes" in targets:
        bikes_path, bikes_meta = build_race_bikes_sheet(src_dirs)
    if "hazards" in targets:
        hazards_path, hazards_meta = build_race_hazards_sheet(src_dirs)
    if "sky" in targets:
        sky_path, sky_seam = build_sky_rift_highway(src_dirs)
    if "road" in targets:
        road_path, road_seam = build_road_rift_highway(src_dirs)

    print("=== Wave 4B Rift Highway (W2-R) Asset Extraction Report ===")

    for key, label, path, expected, meta in (
        ("bikes", "race-bikes", bikes_path, (384, 288), bikes_meta),
        ("hazards", "race-hazards", hazards_path, (576, 192), hazards_meta),
    ):
        if key not in targets:
            continue
        im = Image.open(path)
        assert im.size == expected, f"{label}: got {im.size}, expected {expected}"
        assert im.mode == "RGBA", f"{label}: got {im.mode}, expected RGBA"
        edge_n, fringe_n, pct = measure_fringe_ratio(im, mode="magenta")
        print(
            f"{label:20s}: {im.size} {im.mode} ({path.stat().st_size:,} B) | "
            f"magenta fringe {fringe_n}/{edge_n} ({pct:.2f}%)"
        )
        assert fringe_n == 0, f"{label}: expected 0.0% magenta fringe, got {fringe_n}/{edge_n} ({pct:.2f}%)"
        for m in meta:
            extra = f" right={m['right_x']} bot={m['bottom_y']}" if "right_x" in m else ""
            print(f"  f{m['idx']:02d} {m['name']:30s} src={m['src_wh']} -> out={m['out_wh']} pos={m['pos']}{extra}")

    for key, label, path, expected, seam in (
        ("sky", "sky-rift-highway", sky_path, (768, 156), sky_seam),
        ("road", "road-rift-highway", road_path, (256, 158), road_seam),
    ):
        if key not in targets or seam is None:
            continue
        im = Image.open(path)
        assert im.size == expected, f"{label}: got {im.size}, expected {expected}"
        assert im.mode == "RGB", f"{label}: got {im.mode}, expected RGB"
        print(
            f"{label:20s}: {im.size} {im.mode} ({path.stat().st_size:,} B) | "
            f"wrap seam L1={seam[0]:.2f} vs avg_adj={seam[1]:.2f} (ratio={seam[2]:.2f}x)"
        )

    if not args.no_qa:
        build_qa_sheets(
            bikes_path,
            hazards_path,
            sky_path,
            road_path,
            Path(args.sprites_qa),
            Path(args.seams_qa),
        )
        print(f"QA sheets written to: {args.sprites_qa} & {args.seams_qa}")


if __name__ == "__main__":
    main()
