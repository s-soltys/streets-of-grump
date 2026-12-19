#!/usr/bin/env python3
"""
Streets of Grump — Wave 3A Boss & Elder Corvid Animated Portrait Extractor.

Pure Python + Pillow (NO numpy!) extraction pipeline producing 288x96 (3x1 of 96x96)
expressive animated portrait strips for all 5 Bosses + Elder Corvid:
  - Frame 0: neutral / calm / signature glare (matches static portrait framing)
  - Frame 1: speaking / smug smirk / dialogue expression
  - Frame 2: battle-roar / arcane fury / glowing power-up surge

Outputs (exclusively owned):
  - public/assets/art/portrait-boss-conehead-anim.png
  - public/assets/art/portrait-boss-sven-anim.png
  - public/assets/art/portrait-boss-baki-anim.png
  - public/assets/art/portrait-boss-yujiro-anim.png
  - public/assets/art/portrait-boss-jk-anim.png
  - public/assets/art/portrait-corvid-elder-anim.png
"""

from __future__ import annotations

import argparse
from dataclasses import dataclass
from pathlib import Path
import re
from typing import List, Optional, Tuple
from PIL import Image, ImageDraw, ImageEnhance

REPO_ROOT = Path(__file__).resolve().parent.parent
ART_DIR = REPO_ROOT / "public" / "assets" / "art"

DEFAULT_ARTIFACT_DIRS = [
    Path("/home/antigravity/.gemini/jetski/brain/9aa3ce94811e3db305ce2b3826f943a6"),
    Path(
        "/home/antigravity/.gemini/jetski/brain/v1/default/"
        "jetski_remote_agents_3p_devbox/bee46164-f0a8-4040-8767-29adda54d6a0"
    ),
]

SCRATCH_DIR = DEFAULT_ARTIFACT_DIRS[0] / "scratch"

FRAME_SIZE = 96
NUM_FRAMES = 3
STRIP_SIZE = (FRAME_SIZE * NUM_FRAMES, FRAME_SIZE)
PALETTE_COLORS = 144


@dataclass(frozen=True)
class PortraitSpec:
    id: str
    source_prefix: str
    out_filename: str
    static_filename: str
    # Extra inner trim (fraction of tile width/height) to match static portrait crop
    # cleanly while eliminating any JPEG edge feathering from the dark matte gutter.
    edge_inset_frac: float = 0.018
    # Slight vertical center bias (0.50 = exact geometric center)
    cy_bias: float = 0.50


PORTRAIT_SPECS: List[PortraitSpec] = [
    PortraitSpec(
        id="conehead",
        source_prefix="portrait_boss_conehead_anim_sq",
        out_filename="portrait-boss-conehead-anim.png",
        static_filename="portrait-boss_cone.png",
        edge_inset_frac=0.018,
        cy_bias=0.50,
    ),
    PortraitSpec(
        id="sven",
        source_prefix="portrait_boss_sven_anim_sq",
        out_filename="portrait-boss-sven-anim.png",
        static_filename="portrait-boss_sven.png",
        edge_inset_frac=0.018,
        cy_bias=0.50,
    ),
    PortraitSpec(
        id="baki",
        source_prefix="portrait_boss_baki_anim_sq",
        out_filename="portrait-boss-baki-anim.png",
        static_filename="portrait-boss_baki.png",
        edge_inset_frac=0.018,
        cy_bias=0.50,
    ),
    PortraitSpec(
        id="yujiro",
        source_prefix="portrait_boss_yujiro_anim_sq",
        out_filename="portrait-boss-yujiro-anim.png",
        static_filename="portrait-boss_yujiro.png",
        edge_inset_frac=0.018,
        cy_bias=0.50,
    ),
    PortraitSpec(
        id="jk",
        source_prefix="portrait_boss_jk_anim_sq",
        out_filename="portrait-boss-jk-anim.png",
        static_filename="portrait-jk.png",
        edge_inset_frac=0.018,
        cy_bias=0.50,
    ),
    PortraitSpec(
        id="corvid-elder",
        source_prefix="portrait_corvid_elder_anim_sq",
        out_filename="portrait-corvid-elder-anim.png",
        static_filename="portrait-corvid_elder.png",
        edge_inset_frac=0.018,
        cy_bias=0.50,
    ),
]


def find_source(prefix: str, search_dirs: List[Path]) -> Path:
    """Locate latest `<prefix>_<digits>.<ext>` generated sheet across search_dirs."""
    pattern = re.compile(rf"^{re.escape(prefix)}_\d+\.[a-zA-Z0-9]+$")
    for directory in search_dirs:
        if not directory.exists():
            continue
        matches = sorted(
            p for p in directory.iterdir() if p.is_file() and pattern.match(p.name)
        )
        if matches:
            return matches[-1]
    raise FileNotFoundError(
        f"Missing generated source matching '{prefix}_<ts>.*' in {search_dirs}"
    )


def add_bevel(
    img: Image.Image,
    outer: Tuple[int, int, int] = (12, 12, 24),
    inner_hi: Tuple[int, int, int] = (104, 114, 152),
    inner_lo: Tuple[int, int, int] = (26, 26, 48),
) -> Image.Image:
    """Apply the exact 2px arcade portrait bevel matching hero & boss portraits."""
    out = img.convert("RGB").copy()
    w, h = out.size
    draw = ImageDraw.Draw(out)
    draw.line([(1, 1), (w - 2, 1)], fill=inner_hi)
    draw.line([(1, 1), (1, h - 2)], fill=inner_hi)
    draw.line([(1, h - 2), (w - 2, h - 2)], fill=inner_lo)
    draw.line([(w - 2, 1), (w - 2, h - 2)], fill=inner_lo)
    draw.rectangle([0, 0, w - 1, h - 1], outline=outer)
    return out


def quantize_rgb_modern(img: Image.Image, colors: int = PALETTE_COLORS) -> Image.Image:
    """
    Gentle 144-color modern-retro palette quantization using MAXCOVERAGE.
    Preserves tiny high-contrast luminous accents (e.g., Elder Corvid's golden-amber
    eye, Conehead's molten orange visor glow, JK's violet lightning) that MEDIANCUT
    can desaturate in dark-backdrop portraits.
    """
    return (
        img.convert("RGB")
        .quantize(
            colors=colors,
            method=Image.Quantize.MAXCOVERAGE,
            dither=Image.Dither.NONE,
        )
        .convert("RGB")
    )


def sample_corner_bg(src: Image.Image) -> Tuple[int, int, int]:
    """Average the four 8x8 outer corners to determine the matte letterbox RGB."""
    w, h = src.size
    px = src.load()
    corners = [(0, 0), (w - 8, 0), (0, h - 8), (w - 8, h - 8)]
    rs = gs = bs = count = 0
    for cx, cy in corners:
        for dy in range(8):
            for dx in range(8):
                r, g, b = px[cx + dx, cy + dy]
                rs += r
                gs += g
                bs += b
                count += 1
    return (rs // count, gs // count, bs // count)


def detect_square_tiles(src: Image.Image) -> List[Tuple[int, int, int, int]]:
    """
    Detect the 3 horizontal square portrait tile bounding boxes inside a 16:9
    letterboxed 3x1 sheet. Falls back to clean equal 3-column slicing if no dark
    letterbox band is present.
    Returns list of 3 `(x0, y0, x1, y1)` exclusive-end bounding boxes.
    """
    w, h = src.size
    px = src.load()
    bg = sample_corner_bg(src)

    def is_bg(rgb: Tuple[int, int, int]) -> bool:
        return (
            abs(rgb[0] - bg[0]) <= 14
            and abs(rgb[1] - bg[1]) <= 14
            and abs(rgb[2] - bg[2]) <= 14
        )

    # 1. Detect vertical non-background band (rows with >= 15% non-matte pixels)
    row_active: List[bool] = []
    for y in range(h):
        non_bg = 0
        samples = 0
        for x in range(0, w, 2):
            samples += 1
            if not is_bg(px[x, y]):
                non_bg += 1
        row_active.append(non_bg > samples * 0.15)

    active_ys = [y for y, active in enumerate(row_active) if active]
    if not active_ys:
        raise ValueError("Could not locate portrait content band in source image.")
    y0, y1 = active_ys[0], active_ys[-1] + 1
    band_h = y1 - y0

    # 2. Inside the vertical band, detect horizontal contiguous tile runs
    probe_y0 = y0 + max(8, band_h // 20)
    probe_y1 = y1 - max(8, band_h // 20)
    col_active: List[bool] = []
    for x in range(w):
        non_bg = 0
        samples = 0
        for y in range(probe_y0, probe_y1, 2):
            samples += 1
            if not is_bg(px[x, y]):
                non_bg += 1
        col_active.append(non_bg > samples * 0.15)

    runs: List[Tuple[int, int]] = []
    start: Optional[int] = None
    for x, active in enumerate(col_active):
        if active and start is None:
            start = x
        elif not active and start is not None:
            if x - start >= w // 6:
                runs.append((start, x))
            start = None
    if start is not None and w - start >= w // 6:
        runs.append((start, w))

    if len(runs) == NUM_FRAMES:
        return [(rx0, y0, rx1, y1) for rx0, rx1 in runs]

    # Fallback for full-bleed edge-to-edge 3-column strips
    col_w = w // NUM_FRAMES
    return [(i * col_w, 0, (i + 1) * col_w, h) for i in range(NUM_FRAMES)]


def crop_center_square(
    tile: Image.Image, edge_inset_frac: float = 0.018, cy_bias: float = 0.50
) -> Image.Image:
    """
    Take a clean, zero-bleed center-square crop from a single portrait tile.
    Trims a tiny safe perimeter to eliminate JPEG ringing against the matte gutter,
    then extracts an exact 1:1 square centered at `(0.5, cy_bias)`.
    """
    tw, th = tile.size
    inset_x = max(4, int(round(tw * edge_inset_frac)))
    inset_y = max(4, int(round(th * edge_inset_frac)))
    inner_w = tw - inset_x * 2
    inner_h = th - inset_y * 2
    sq = min(inner_w, inner_h)

    cx = tw * 0.5
    cy = th * cy_bias
    sx0 = int(round(cx - sq * 0.5))
    sy0 = int(round(cy - sq * 0.5))
    sx0 = max(inset_x, min(tw - inset_x - sq, sx0))
    sy0 = max(inset_y, min(th - inset_y - sq, sy0))
    return tile.crop((sx0, sy0, sx0 + sq, sy0 + sq))


def measure_frame_similarity(frame0: Image.Image, static_path: Path) -> Optional[float]:
    """
    Compute coarse structural mean absolute RGB difference (0..255) on 24x24 downscaled
    thumbnails between Frame 0 and the canonical static portrait to verify framing parity.
    """
    if not static_path.exists():
        return None
    a = frame0.convert("RGB").resize((24, 24), Image.Resampling.BILINEAR)
    b = Image.open(static_path).convert("RGB").resize((24, 24), Image.Resampling.BILINEAR)
    pa, pb = a.load(), b.load()
    total = 0
    for y in range(24):
        for x in range(24):
            ra, ga, ba = pa[x, y]
            rb, gb, bb = pb[x, y]
            total += abs(ra - rb) + abs(ga - gb) + abs(ba - bb)
    return total / (24 * 24 * 3)


def check_no_gutter_bleed(frame: Image.Image, matte_bg: Tuple[int, int, int]) -> float:
    """
    Verify the inner perimeter just inside the 2px bevel (x=2, x=93, y=2, y=93) is
    real portrait artwork rather than leaked matte letterbox gutter.
    Returns fraction (0.0..1.0) of inner-perimeter pixels close to matte_bg.
    """
    px = frame.load()
    w, h = frame.size
    coords = (
        [(x, 2) for x in range(2, w - 2)]
        + [(x, h - 3) for x in range(2, w - 2)]
        + [(2, y) for y in range(3, h - 3)]
        + [(w - 3, y) for y in range(3, h - 3)]
    )
    bg_like = 0
    for x, y in coords:
        r, g, b = px[x, y]
        if (
            abs(r - matte_bg[0]) <= 8
            and abs(g - matte_bg[1]) <= 8
            and abs(b - matte_bg[2]) <= 8
        ):
            bg_like += 1
    return bg_like / len(coords)


def process_boss_portrait(
    spec: PortraitSpec, search_dirs: List[Path]
) -> Tuple[Image.Image, dict]:
    src_path = find_source(spec.source_prefix, search_dirs)
    src = Image.open(src_path).convert("RGB")
    matte_bg = sample_corner_bg(src)
    boxes = detect_square_tiles(src)

    strip = Image.new("RGB", STRIP_SIZE)
    tile_sizes: List[Tuple[int, int]] = []
    crop_sizes: List[int] = []
    bleed_ratios: List[float] = []
    frame0_img: Optional[Image.Image] = None

    for idx, box in enumerate(boxes):
        tile = src.crop(box)
        tile_sizes.append(tile.size)
        sq = crop_center_square(
            tile, edge_inset_frac=spec.edge_inset_frac, cy_bias=spec.cy_bias
        )
        crop_sizes.append(sq.size[0])
        sq = ImageEnhance.Contrast(sq).enhance(1.06)
        sq = ImageEnhance.Color(sq).enhance(1.08)
        f96 = add_bevel(
            quantize_rgb_modern(
                sq.resize((FRAME_SIZE, FRAME_SIZE), Image.Resampling.LANCZOS),
                colors=PALETTE_COLORS,
            )
        )
        if idx == 0:
            frame0_img = f96
        bleed_ratios.append(check_no_gutter_bleed(f96, matte_bg))
        strip.paste(f96, (idx * FRAME_SIZE, 0))

    out_path = ART_DIR / spec.out_filename
    out_path.parent.mkdir(parents=True, exist_ok=True)
    strip.save(out_path, format="PNG", optimize=True)

    static_path = ART_DIR / spec.static_filename
    sim_mad = measure_frame_similarity(frame0_img, static_path) if frame0_img else None

    info = {
        "id": spec.id,
        "source": src_path.name,
        "out": out_path,
        "size": strip.size,
        "mode": strip.mode,
        "tile_sizes": tile_sizes,
        "crop_sq": crop_sizes,
        "max_bleed_ratio": max(bleed_ratios),
        "frame0_vs_static_mad": sim_mad,
    }
    return strip, info


def save_qa_contact_sheet(
    results: List[Tuple[PortraitSpec, Image.Image]], qa_path: Path
) -> None:
    """Generate a 2x nearest-neighbor QA sheet pairing each static 96x96 next to its 288x96 strip."""
    row_w = FRAME_SIZE + 12 + STRIP_SIZE[0]
    row_h = FRAME_SIZE + 8
    qa = Image.new("RGB", (row_w * 2, len(results) * row_h * 2), (16, 16, 26))

    for row_idx, (spec, strip) in enumerate(results):
        row = Image.new("RGB", (row_w, FRAME_SIZE), (16, 16, 26))
        static_path = ART_DIR / spec.static_filename
        if static_path.exists():
            st = Image.open(static_path).convert("RGB").resize((FRAME_SIZE, FRAME_SIZE))
            row.paste(st, (0, 0))
        row.paste(strip, (FRAME_SIZE + 12, 0))
        scaled = row.resize((row_w * 2, FRAME_SIZE * 2), Image.Resampling.NEAREST)
        qa.paste(scaled, (0, row_idx * row_h * 2 + 8))

    qa_path.parent.mkdir(parents=True, exist_ok=True)
    qa.save(qa_path, format="PNG")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Extract 288x96 (3x1 of 96x96) animated Boss & Elder Corvid portrait strips."
    )
    parser.add_argument(
        "--src-dir",
        type=Path,
        default=None,
        help="Optional primary directory containing generated portrait_*_anim_sq_*.jpg sheets.",
    )
    parser.add_argument(
        "--no-qa",
        action="store_true",
        help="Skip writing the scratch QA side-by-side comparison sheet.",
    )
    args = parser.parse_args()

    search_dirs = list(DEFAULT_ARTIFACT_DIRS)
    if args.src_dir is not None:
        search_dirs.insert(0, args.src_dir)

    results: List[Tuple[PortraitSpec, Image.Image]] = []
    for spec in PORTRAIT_SPECS:
        strip, info = process_boss_portrait(spec, search_dirs)
        results.append((spec, strip))
        mad_str = (
            f"{info['frame0_vs_static_mad']:.1f}"
            if info["frame0_vs_static_mad"] is not None
            else "n/a"
        )
        print(
            f"[OK] {info['out'].name:<34} {info['size'][0]}x{info['size'][1]} {info['mode']} | "
            f"tiles={info['tile_sizes']} sq={info['crop_sq']} | "
            f"gutter_bleed={info['max_bleed_ratio']*100:.1f}% | "
            f"frame0_vs_static_MAD={mad_str}"
        )

    if not args.no_qa:
        qa_path = SCRATCH_DIR / "qa_boss_portraits.png"
        save_qa_contact_sheet(results, qa_path)
        print(f"[QA] Saved side-by-side contact sheet -> {qa_path}")


if __name__ == "__main__":
    main()
