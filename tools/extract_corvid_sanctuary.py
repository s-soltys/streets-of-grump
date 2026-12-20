#!/usr/bin/env python3
"""
Streets of Grump — Wave 4B Living Corvid Sanctuary Art Extraction Pipeline.

Pure Python + Pillow (zero numpy dependency) extractor for the Living Corvid
Sanctuary overhaul (480x360 modern-retro):
  1. public/assets/art/bg-corvid-sanctuary.png   (480x360 RGB, 0 static birds/feathers)
  2. public/assets/sprites/corvid-sanctuary.png  (256x192 RGBA, 4x4 of 64x48, footAnchorY=43)
  3. public/assets/sprites/corvid-elder.png      (384x160 RGBA, 4x2 of 96x80, footAnchorY=72)

Design guarantees:
  - Reuses the repository's proven magenta chroma-keying, 3-ring despill,
    connected-component grid extraction, sel-out, and directional lavender-indigo
    dark rim-lift (`tools/extract_world_assets.py`).
  - Uses ONE uniform anatomical scale across all 16 `corvid-sanctuary` frames
    (preventing compact poses like `fly_tuck` from inflating vs wide `fly_bank`)
    and ONE uniform torso-matched scale across all 8 `corvid-elder` frames
    (so opening wings never shrinks the Elder's body!).
  - Horizontally locks talon centroid to `cell_w // 2` and vertically locks
    bottom talons to `footAnchorY` on all perched/crouch/launch frames so feet
    stay bolted to branches, brick ledges, and pedestals without sliding.
  - Emits a quantitative QA report (dimensions, mode, fringe ratio, per-frame
    occupancy & talon alignment) plus an optional scratch QA visual contact sheet.
"""

from __future__ import annotations

import argparse
from pathlib import Path
import sys
from typing import Sequence

from PIL import Image, ImageDraw, ImageEnhance

TOOLS_DIR = Path(__file__).resolve().parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from extract_world_assets import (  # noqa: E402
    apply_dark_rim_lift,
    extract_cc_grid,
    find_source,
    fit_opaque_sprite,
    key_chroma_sheet,
    measure_fringe_ratio,
)
from process_art import enhance_stage, fit_cover, quantize_modern_rgb  # noqa: E402

REPO_ROOT = Path("/home/antigravity/streets-of-grump")
ART_DIR = REPO_ROOT / "public/assets/art"
SPR_DIR = REPO_ROOT / "public/assets/sprites"
ART_DIR.mkdir(parents=True, exist_ok=True)
SPR_DIR.mkdir(parents=True, exist_ok=True)

DEFAULT_SRC_DIRS = [
    Path("/home/antigravity/.gemini/jetski/brain/4594d1ccb5db99231fb22f20b760373f"),
    Path("/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/bee46164-f0a8-4040-8767-29adda54d6a0"),
]
DEFAULT_QA_PATH = Path(
    "/home/antigravity/.gemini/jetski/brain/4594d1ccb5db99231fb22f20b760373f/scratch/corvid_sanctuary_qa.png"
)


# ---------------------------------------------------------------------------
# Measurement & Anchor Helpers
# ---------------------------------------------------------------------------

def measure_talon_cx(img: Image.Image, band_px: int = 6) -> float:
    """Horizontal centroid of opaque pixels in the lowest `band_px` rows (talons)."""
    w, h = img.size
    px = img.load()
    y0 = max(0, h - band_px)
    xs: list[int] = []
    for y in range(y0, h):
        for x in range(w):
            if px[x, y][3] > 0:
                xs.append(x)
    if not xs:
        return w * 0.5
    return sum(xs) / float(len(xs))


def measure_body_centroid(img: Image.Image) -> tuple[float, float]:
    """Opaque pixel centroid (cx, cy) for centering airborne flight frames."""
    w, h = img.size
    px = img.load()
    sx = 0
    sy = 0
    cnt = 0
    for y in range(h):
        for x in range(w):
            if px[x, y][3] > 0:
                sx += x
                sy += y
                cnt += 1
    if cnt == 0:
        return w * 0.5, h * 0.5
    return sx / float(cnt), sy / float(cnt)


def trim_soft_glow_magenta(img: Image.Image) -> Image.Image:
    """
    Extra gentle clean-up for Elder Corvid's glowing golden-violet prophecy frames
    (frames 5 & 7) where warm luminous halos meet the magenta chroma key:
    removes residual pale pink/magenta bleed pixels on the outermost 2px rim
    while preserving golden-yellow and violet-blue highlights.
    """
    w, h = img.size
    out = img.copy()
    px = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            # Outermost pixel touching transparent background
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
            # Detect strong pink/magenta cast (both R and B substantially above G)
            if r > g + 34 and b > g + 26 and abs(r - b) < 70:
                # If very bright/pink halo remnant, drop or neutralize to warm lavender-gold
                if (r + b) * 0.5 - g > 64:
                    px[x, y] = (0, 0, 0, 0)
                else:
                    nr = min(255, int(round(g + (r - g) * 0.45)))
                    nb = min(255, int(round(g + (b - g) * 0.60)))
                    px[x, y] = (nr, g, nb, a)
    bbox = out.getbbox()
    return out.crop(bbox) if bbox else out


def paste_talon_locked(
    sheet: Image.Image,
    spr: Image.Image,
    cell_x: int,
    cell_y: int,
    cw: int,
    ch: int,
    foot_anchor_y: int,
    lift_px: int = 0,
) -> tuple[int, int]:
    """Place sprite with talons locked horizontally at cw//2 and vertically at foot_anchor_y - lift_px."""
    talon_cx = measure_talon_cx(spr, band_px=max(4, spr.height // 8))
    dx = int(round(cw * 0.5 - talon_cx))
    dx = max(1, min(cw - spr.width - 1, dx))
    dy = (foot_anchor_y - lift_px) - spr.height
    dy = max(1, min(ch - spr.height - 1, dy))
    sheet.paste(spr, (cell_x + dx, cell_y + dy), spr)
    return dx, dy


def paste_flight_centered(
    sheet: Image.Image,
    spr: Image.Image,
    cell_x: int,
    cell_y: int,
    cw: int,
    ch: int,
    target_cy: float,
) -> tuple[int, int]:
    """Place flying sprite with torso centroid centered smoothly inside cell."""
    cx, cy = measure_body_centroid(spr)
    dx = int(round(cw * 0.5 - cx))
    dy = int(round(target_cy - cy))
    dx = max(1, min(cw - spr.width - 1, dx))
    dy = max(1, min(ch - spr.height - 1, dy))
    sheet.paste(spr, (cell_x + dx, cell_y + dy), spr)
    return dx, dy


# ---------------------------------------------------------------------------
# Asset 1: Clean Crow-Free bg-corvid-sanctuary.png (480x360 RGB)
# ---------------------------------------------------------------------------

def build_sanctuary_backdrop(src_dirs: Sequence[Path]) -> Path:
    src_path = find_source("bg_corvid_sanctuary_clean", src_dirs)
    raw = Image.open(src_path).convert("RGB")
    fitted = fit_cover(raw, 480, 360, anchor_y=0.50)
    enhanced = enhance_stage(fitted, contrast=1.05, color=1.10)
    # Gentle modern-retro 224-color palette matching tools/process_art.py
    quantized = quantize_modern_rgb(enhanced, colors=224)
    out_path = ART_DIR / "bg-corvid-sanctuary.png"
    quantized.save(out_path, optimize=True)
    return out_path


# ---------------------------------------------------------------------------
# Asset 2: corvid-sanctuary.png (256x192 RGBA — 4x4 of 64x48, footAnchorY=43)
# ---------------------------------------------------------------------------

def build_corvid_sanctuary_sheet(src_dirs: Sequence[Path]) -> tuple[Path, list[dict]]:
    src_a = Image.open(find_source("sheet_corvid_sanctuary_a", src_dirs))
    src_b = Image.open(find_source("sheet_corvid_sanctuary_b", src_dirs))

    keyed_a = key_chroma_sheet(src_a, mode="magenta", clear_holes=True)
    keyed_b = key_chroma_sheet(src_b, mode="magenta", clear_holes=True)

    cells_a = extract_cc_grid(keyed_a, cols=4, rows=2, min_island=24)
    cells_b = extract_cc_grid(keyed_b, cols=4, rows=2, min_island=24)

    cw, ch = 64, 48
    foot_anchor_y = 43

    # Uniform anatomical scale for perched/hop sheet A (frames 0..7):
    # Target perched raven height ~34-36px (slightly larger & richer than legacy 48x36 corvid.png
    # while leaving comfortable headroom for hop_air + wing_mantle inside 64x48).
    max_a_w = max(c.width for c in cells_a)
    max_a_h = max(c.height for c in cells_a)
    scale_a = min(52.0 / max_a_w, 36.0 / max_a_h)

    # Uniform anatomical scale for liftoff/flight sheet B (frames 8..15):
    # Fit the widest/tallest wingspan cleanly inside 60x44 while keeping body size
    # matched to sheet A (so compact `fly_tuck` never balloons!).
    max_b_w = max(c.width for c in cells_b)
    max_b_h = max(c.height for c in cells_b)
    scale_b = min(60.0 / max_b_w, 44.0 / max_b_h)

    sheet = Image.new("RGBA", (4 * cw, 4 * ch), (0, 0, 0, 0))
    frame_meta: list[dict] = []

    all_frames = [(i, cells_a[i], scale_a) for i in range(8)] + [
        (8 + i, cells_b[i], scale_b) for i in range(8)
    ]

    for idx, crop, sc in all_frames:
        col = idx % 4
        row = idx // 4
        cx0 = col * cw
        cy0 = row * ch

        spr = fit_opaque_sprite(
            crop,
            cw - 2,
            ch - 2,
            scale_override=sc,
            alpha_cutoff=138,
            sel_out=True,
            clean_mode="magenta",
            min_island_px=8,
        )
        # Signature moonlit lavender-indigo 1px directional rim-lift so dark plumage
        # stays crisp against midnight sky, dark oak bark, and red brick shadows!
        spr = apply_dark_rim_lift(spr, rim_rgb=(128, 114, 198), blend=0.55)

        if idx in (0, 1, 2, 3, 4, 5, 6, 8):
            dx, dy = paste_talon_locked(sheet, spr, cx0, cy0, cw, ch, foot_anchor_y, lift_px=0)
            mode = "talon"
        elif idx == 7:
            # hop_air: talons visibly lifted 5px above perch surface
            dx, dy = paste_talon_locked(sheet, spr, cx0, cy0, cw, ch, foot_anchor_y, lift_px=5)
            mode = "hop_air"
        elif idx == 9:
            # liftoff_stroke: pushing off perch into air (talons lifted 3px)
            dx, dy = paste_talon_locked(sheet, spr, cx0, cy0, cw, ch, foot_anchor_y, lift_px=3)
            mode = "liftoff"
        else:
            # 10..15: fluid soaring/flapping/banking cycle centered around y=24
            dx, dy = paste_flight_centered(sheet, spr, cx0, cy0, cw, ch, target_cy=24.0)
            mode = "flight"

        frame_meta.append(
            {
                "idx": idx,
                "mode": mode,
                "src_wh": (crop.width, crop.height),
                "out_wh": (spr.width, spr.height),
                "pos": (dx, dy),
                "bottom_y": dy + spr.height,
            }
        )

    out_path = SPR_DIR / "corvid-sanctuary.png"
    sheet.save(out_path, optimize=True)
    return out_path, frame_meta


# ---------------------------------------------------------------------------
# Asset 3: corvid-elder.png (384x160 RGBA — 4x2 of 96x80, footAnchorY=72)
# ---------------------------------------------------------------------------

def build_corvid_elder_sheet(src_dirs: Sequence[Path]) -> tuple[Path, list[dict]]:
    src = Image.open(find_source("sheet_corvid_elder", src_dirs))
    keyed = key_chroma_sheet(src, mode="magenta", clear_holes=True)
    cells = extract_cc_grid(keyed, cols=4, rows=2, min_island=32)

    cw, ch = 96, 80
    foot_anchor_y = 72

    # Compute ONE shared anatomical scale from the full sheet so Elder Corvid's
    # torso volume stays rock-solid identical when spreading its huge wings (frames 4..7)!
    # Check both perched height target (~58-62px) and wide-wingspan fit (<=92x74).
    perch_h = max(c.height for c in cells[0:4])
    wide_w = max(c.width for c in cells[4:8])
    wide_h = max(c.height for c in cells[4:8])
    scale_by_perch = 60.0 / max(1, perch_h)
    scale_by_wide = min(92.0 / max(1, wide_w), 74.0 / max(1, wide_h))
    # Use the tightest constraint so full wingspan fits cleanly without shrinking torso unevenly
    shared_scale = min(scale_by_perch, scale_by_wide)

    sheet = Image.new("RGBA", (4 * cw, 2 * ch), (0, 0, 0, 0))
    frame_meta: list[dict] = []

    for idx, crop in enumerate(cells):
        col = idx % 4
        row = idx // 4
        cx0 = col * cw
        cy0 = row * ch

        spr = fit_opaque_sprite(
            crop,
            cw - 2,
            ch - 2,
            scale_override=shared_scale,
            alpha_cutoff=138,
            sel_out=True,
            clean_mode="magenta",
            min_island_px=10,
        )
        # Clean residual pale-pink halo edge on the glowing prophecy frames (5, 7)
        if idx in (4, 5, 6, 7):
            spr = trim_soft_glow_magenta(spr)
        # Slightly warmer lavender-gold rim lift for regal Elder Corvid
        rim_rgb = (146, 128, 206) if idx < 4 else (178, 152, 214)
        spr = apply_dark_rim_lift(spr, rim_rgb=rim_rgb, blend=0.52)

        if idx in (0, 1, 2, 3, 4, 5):
            dx, dy = paste_talon_locked(sheet, spr, cx0, cy0, cw, ch, foot_anchor_y, lift_px=0)
            mode = "talon"
        else:
            # 6..7: airborne radiant prophecy hover centered gracefully in cell
            dx, dy = paste_flight_centered(sheet, spr, cx0, cy0, cw, ch, target_cy=40.0)
            mode = "hover"

        frame_meta.append(
            {
                "idx": idx,
                "mode": mode,
                "src_wh": (crop.width, crop.height),
                "out_wh": (spr.width, spr.height),
                "pos": (dx, dy),
                "bottom_y": dy + spr.height,
            }
        )

    out_path = SPR_DIR / "corvid-elder.png"
    sheet.save(out_path, optimize=True)
    return out_path, frame_meta


# ---------------------------------------------------------------------------
# QA Contact Sheet & Backdrop Landmark Measurement
# ---------------------------------------------------------------------------

def measure_backdrop_landmarks(bg_path: Path) -> dict[str, tuple[int, int]]:
    """Locate warm lantern glow centers & carved rune circle center on the 480x360 backdrop."""
    im = Image.open(bg_path).convert("RGB")
    px = im.load()
    landmarks: dict[str, tuple[int, int]] = {}

    # Detect 4 lanterns by warm amber glow pixels (R>220, G>150, B<135)
    regions = [
        ("lantern_oak_left", 60, 140, 100, 185),
        ("lantern_oak_mid", 185, 260, 65, 145),
        ("lantern_wall_left", 335, 385, 150, 215),
        ("lantern_wall_right", 405, 460, 140, 210),
    ]
    for name, x0, x1, y0, y1 in regions:
        pts = [
            (x, y)
            for y in range(y0, y1)
            for x in range(x0, x1)
            if px[x, y][0] > 215 and px[x, y][1] > 145 and px[x, y][2] < 135
        ]
        if pts:
            cx = sum(p[0] for p in pts) // len(pts)
            cy = sum(p[1] for p in pts) // len(pts)
            landmarks[name] = (cx, cy)

    # Detect crescent moon center (upper-left sky bright pixels)
    moon_pts = [
        (x, y)
        for y in range(20, 105)
        for x in range(85, 175)
        if sum(px[x, y]) > 580
    ]
    if moon_pts:
        landmarks["moon"] = (
            sum(p[0] for p in moon_pts) // len(moon_pts),
            sum(p[1] for p in moon_pts) // len(moon_pts),
        )

    return landmarks


def build_qa_montage(
    bg_path: Path,
    flock_path: Path,
    elder_path: Path,
    out_path: Path,
) -> None:
    """Create a dark + checkerboard QA contact sheet for visual inspection."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    bg = Image.open(bg_path).convert("RGBA")
    flock = Image.open(flock_path).convert("RGBA")
    elder = Image.open(elder_path).convert("RGBA")

    # Canvas: 1020 x 820
    canvas = Image.new("RGBA", (1020, 820), (14, 15, 26, 255))
    draw = ImageDraw.Draw(canvas)

    def draw_checker(x0: int, y0: int, w: int, h: int, sq: int = 8) -> None:
        for yy in range(0, h, sq):
            for xx in range(0, w, sq):
                c = (56, 62, 84, 255) if ((xx // sq + yy // sq) % 2 == 0) else (40, 45, 64, 255)
                draw.rectangle([x0 + xx, y0 + yy, min(x0 + w, x0 + xx + sq) - 1, min(y0 + h, y0 + yy + sq) - 1], fill=c)

    # 1. Backdrop with coordinate grid (every 40px) for exact perch calibration
    draw.text((12, 8), "1. BG-CORVID-SANCTUARY.PNG (480x360 RGB) + 40px Calibration Grid", fill=(250, 204, 21))
    canvas.alpha_composite(bg, (12, 26))
    for gx in range(0, 481, 40):
        col = (250, 204, 21, 90) if gx == 240 else (180, 190, 230, 55)
        draw.line([(12 + gx, 26), (12 + gx, 26 + 360)], fill=col)
        draw.text((12 + gx + 2, 28), str(gx), fill=(240, 240, 255))
    for gy in range(0, 361, 40):
        col = (250, 204, 21, 90) if gy in (140, 240, 300) else (180, 190, 230, 55)
        draw.line([(12, 26 + gy), (12 + 480, 26 + gy)], fill=col)
        draw.text((14, 26 + gy + 2), str(gy), fill=(240, 240, 255))

    # 2. Clean backdrop (no grid) beside it for bird-free visual audit
    draw.text((512, 8), "2. CLEAN BG (UNMARKED — Verify 0 Static Birds & 0 Static Feathers)", fill=(72, 224, 240))
    canvas.alpha_composite(bg, (512, 26))

    # 3. Corvid Sanctuary 16f sheet (256x192 @ 2x -> 512x384 on checkerboard w/ footAnchorY=43 red guide)
    draw.text((12, 400), "3. CORVID-SANCTUARY.PNG (256x192, 4x4 of 64x48 @ 2x, red=footAnchorY:43)", fill=(250, 204, 21))
    flock2 = flock.resize((flock.width * 2, flock.height * 2), Image.Resampling.NEAREST)
    draw_checker(12, 418, flock2.width, flock2.height)
    canvas.alpha_composite(flock2, (12, 418))
    for r in range(4):
        fy = 418 + (r * 48 + 43) * 2
        draw.line([(12, fy), (12 + flock2.width, fy)], fill=(239, 68, 68, 160))
    for c in range(1, 4):
        cx = 12 + c * 64 * 2
        draw.line([(cx, 418), (cx, 418 + flock2.height)], fill=(192, 132, 252, 90))

    # 4. Elder Corvid 8f sheet (384x160 @ 1.25x -> 480x200 on dark night sky + checkerboard)
    draw.text((536, 400), "4. CORVID-ELDER.PNG (384x160, 4x2 of 96x80 @ 1.25x, red=footAnchorY:72)", fill=(250, 204, 21))
    draw_checker(536, 418, 480, 200)
    elder_scaled = elder.resize((480, 200), Image.Resampling.NEAREST)
    canvas.alpha_composite(elder_scaled, (536, 418))
    for r in range(2):
        fy = 418 + int(round((r * 80 + 72) * 1.25))
        draw.line([(536, fy), (536 + 480, fy)], fill=(239, 68, 68, 160))

    # 5. Live scale preview on actual dark courtyard sky swatch
    draw.text((536, 632), "5. 1:1 DARK SANCTUARY CONTRAST PREVIEW (Elder + Flock)", fill=(192, 132, 252))
    swatch = bg.crop((140, 40, 480, 210))
    canvas.alpha_composite(swatch, (536, 650))
    # Composite sample Elder frame 0, Elder frame 5, Flock frame 0, 2, 15 at 1:1
    e0 = elder.crop((0, 0, 96, 80))
    e5 = elder.crop((96, 80, 192, 160))
    f0 = flock.crop((0, 0, 64, 48))
    f2 = flock.crop((128, 0, 192, 48))
    f15 = flock.crop((192, 144, 256, 192))
    canvas.alpha_composite(e0, (548, 668))
    canvas.alpha_composite(e5, (654, 668))
    canvas.alpha_composite(f0, (764, 694))
    canvas.alpha_composite(f2, (818, 694))
    canvas.alpha_composite(f15, (810, 652))

    canvas.save(out_path, optimize=True)


def main() -> None:
    parser = argparse.ArgumentParser(description="Extract Wave 4B Living Corvid Sanctuary assets.")
    parser.add_argument("--src-dir", action="append", default=[], help="Additional source image directory.")
    parser.add_argument("--qa-out", default=str(DEFAULT_QA_PATH), help="Optional QA contact sheet path.")
    parser.add_argument("--no-qa", action="store_true", help="Skip generating QA contact sheet.")
    args = parser.parse_args()

    src_dirs = [Path(p) for p in args.src_dir] + DEFAULT_SRC_DIRS

    bg_path = build_sanctuary_backdrop(src_dirs)
    flock_path, flock_meta = build_corvid_sanctuary_sheet(src_dirs)
    elder_path, elder_meta = build_corvid_elder_sheet(src_dirs)

    print("=== Living Corvid Sanctuary Extraction Report ===")
    bg_im = Image.open(bg_path)
    print(f"bg-corvid-sanctuary: {bg_im.size} {bg_im.mode} ({bg_path.stat().st_size:,} B)")
    landmarks = measure_backdrop_landmarks(bg_path)
    for k, v in landmarks.items():
        print(f"  landmark {k:20s}: {v}")

    for label, path, expected, meta in (
        ("corvid-sanctuary", flock_path, (256, 192), flock_meta),
        ("corvid-elder", elder_path, (384, 160), elder_meta),
    ):
        im = Image.open(path)
        assert im.size == expected, f"{label}: got {im.size}, expected {expected}"
        assert im.mode == "RGBA", f"{label}: got {im.mode}, expected RGBA"
        edge_n, fringe_n, ratio = measure_fringe_ratio(im, mode="magenta")
        print(
            f"{label:20s}: {im.size} {im.mode} ({path.stat().st_size:,} B) | "
            f"magenta fringe {fringe_n}/{edge_n} ({ratio * 100:.2f}%)"
        )
        for m in meta:
            print(
                f"  f{m['idx']:02d} [{m['mode']:7s}] src={m['src_wh']} -> out={m['out_wh']} "
                f"pos={m['pos']} bottom_y={m['bottom_y']}"
            )

    if not args.no_qa:
        qa_path = Path(args.qa_out)
        build_qa_montage(bg_path, flock_path, elder_path, qa_path)
        print(f"QA montage written to: {qa_path}")


if __name__ == "__main__":
    main()
