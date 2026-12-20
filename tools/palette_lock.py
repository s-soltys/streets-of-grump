#!/usr/bin/env python3
"""
Streets of Grump v4 — Semantic Fabric Palette Lock & Lossless PNG-8 Optimizer.

Pure Python + Pillow (zero numpy dependency):
  1. Builds crisp master character reference cards (`ref_<id>_master.png`) with
     3x nearest-neighbor idle `f0` and top-bar canonical swatch chips so every
     Nano Banana image-generation call keeps identical costume & fabric hues.
  2. Harmonizes semantic fabric HSV clusters across all animation frames against
     reference `f0`, pulling hue/saturation/value drift back into tight lock while
     preserving highlight/shadow pixel-art shading.
  3. Quantizes and saves RGBA sprite sheets as lossless indexed PNG-8 (`mode='P'`
     with exact `tRNS` alpha index 0), cutting disk & standalone HTML size ~74%.
"""

from __future__ import annotations

import argparse
import colorsys
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Tuple
from PIL import Image, ImageDraw

REPO_ROOT = Path(__file__).resolve().parent.parent
SPR_DIR = REPO_ROOT / "public/assets/sprites"

# Semantic fabric clusters: name -> (hue_min_deg, hue_max_deg, sat_min, val_min, val_max, swatch_hex)
# Note: hue ranges may wrap past 360 (hue_min > hue_max, e.g. 340..20 for red).
ClusterSpec = Tuple[float, float, float, float, float, Tuple[int, int, int]]

CHAR_FABRIC_CLUSTERS: Dict[str, Dict[str, ClusterSpec]] = {
    "danny": {
        "suit_blue": (192.0, 232.0, 0.40, 0.25, 0.98, (26, 114, 214)),
        "cape_red": (342.0, 16.0, 0.48, 0.24, 0.98, (198, 36, 48)),
        "gold_trim": (34.0, 56.0, 0.48, 0.45, 1.00, (238, 178, 56)),
        "afro_brown": (14.0, 32.0, 0.36, 0.14, 0.62, (112, 60, 34)),
    },
    "brian": {
        "scarf_red": (342.0, 18.0, 0.48, 0.24, 0.98, (196, 38, 46)),
        "suit_navy": (208.0, 255.0, 0.16, 0.12, 0.56, (44, 48, 68)),
    },
    "arin": {
        "hoodie_maroon": (336.0, 12.0, 0.38, 0.18, 0.85, (148, 36, 52)),
        "jeans_blue": (196.0, 238.0, 0.28, 0.20, 0.78, (54, 88, 148)),
        "hair_blonde": (36.0, 58.0, 0.38, 0.55, 1.00, (238, 206, 102)),
    },
    "boss-baki": {
        "shorts_red": (342.0, 16.0, 0.48, 0.24, 0.98, (206, 38, 38)),
        "hair_brown": (12.0, 32.0, 0.34, 0.14, 0.60, (118, 64, 38)),
    },
    "enemy-corner": {
        "jacket_teal": (148.0, 188.0, 0.36, 0.18, 0.88, (34, 146, 126)),
        "joggers_grey": (200.0, 250.0, 0.04, 0.24, 0.72, (108, 114, 126)),
    },
}


def _hue_in_range(h_deg: float, h_min: float, h_max: float) -> bool:
    if h_min <= h_max:
        return h_min <= h_deg <= h_max
    return h_deg >= h_min or h_deg <= h_max


def _circ_hue_diff_deg(h1: float, h2: float) -> float:
    """Signed shortest angle from h2 to h1 in [-180, 180]."""
    d = (h1 - h2 + 180.0) % 360.0 - 180.0
    return d


def _median(vals: List[float]) -> float:
    if not vals:
        return 0.0
    s = sorted(vals)
    mid = len(s) // 2
    if len(s) % 2 == 1:
        return s[mid]
    return 0.5 * (s[mid - 1] + s[mid])


def _circ_mean_hue_deg(hues_deg: List[float]) -> float:
    import math
    if not hues_deg:
        return 0.0
    sx = sum(math.cos(math.radians(h)) for h in hues_deg)
    sy = sum(math.sin(math.radians(h)) for h in hues_deg)
    return (math.degrees(math.atan2(sy, sx)) + 360.0) % 360.0


def build_master_reference_card(
    char_id: str,
    base_sheet_path: Path,
    cell_w: int,
    cell_h: int,
    ref_frame_idx: int,
    cols: int,
    out_path: Path,
    scale: int = 3,
) -> Path:
    """
    Create a clean neutral reference card showing the character's canonical idle f0
    at `scale`x nearest-neighbor plus exact fabric swatch chips across the top bar.
    """
    with Image.open(base_sheet_path) as raw:
        sheet = raw.convert("RGBA")
    ox = (ref_frame_idx % cols) * cell_w
    oy = (ref_frame_idx // cols) * cell_h
    cell = sheet.crop((ox, oy, ox + cell_w, oy + cell_h))
    bbox = cell.getbbox()
    if bbox:
        cell = cell.crop(bbox)

    up = cell.resize((cell.width * scale, cell.height * scale), Image.Resampling.NEAREST)
    pad = 24
    bar_h = 54
    cw = max(up.width + pad * 2, 320)
    ch = bar_h + up.height + pad * 2
    card = Image.new("RGB", (cw, ch), (232, 236, 244))
    draw = ImageDraw.Draw(card)
    draw.rectangle([0, 0, cw, bar_h], fill=(214, 220, 234))

    clusters = CHAR_FABRIC_CLUSTERS.get(char_id, {})
    if clusters:
        chip_w = min(56, (cw - 32) // max(1, len(clusters)) - 8)
        cx = 16
        for _, spec in clusters.items():
            rgb = spec[5]
            draw.rectangle([cx, 10, cx + chip_w, bar_h - 10], fill=rgb, outline=(28, 32, 48), width=2)
            cx += chip_w + 10

    px = (cw - up.width) // 2
    py = bar_h + pad
    card.paste(up, (px, py), up)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    card.save(out_path, format="PNG")
    return out_path


def measure_frame_cluster_hsv(
    crop: Image.Image,
    clusters: Dict[str, ClusterSpec],
) -> Dict[str, Tuple[float, float, float, int]]:
    """Return {cluster_name: (mean_hue_deg, median_sat, median_val, count)}."""
    buckets: Dict[str, Tuple[List[float], List[float], List[float]]] = {
        k: ([], [], []) for k in clusters
    }
    raw = crop.convert("RGBA").tobytes()
    for i in range(0, len(raw), 4):
        if raw[i + 3] < 160:
            continue
        r, g, b = raw[i], raw[i + 1], raw[i + 2]
        h, s, v = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
        h_deg = h * 360.0
        for cname, (hmin, hmax, smin, vmin, vmax, _) in clusters.items():
            if s >= smin and vmin <= v <= vmax and _hue_in_range(h_deg, hmin, hmax):
                buckets[cname][0].append(h_deg)
                buckets[cname][1].append(s)
                buckets[cname][2].append(v)
                break
    out: Dict[str, Tuple[float, float, float, int]] = {}
    for cname, (hs, ss, vs) in buckets.items():
        if len(hs) >= 12:
            out[cname] = (_circ_mean_hue_deg(hs), _median(ss), _median(vs), len(hs))
    return out


def harmonize_sheet_fabric_colors(
    sheet_rgba: Image.Image,
    cols: int,
    rows: int,
    cell_w: int,
    cell_h: int,
    ref_frame_idx: int,
    char_id: str,
    hue_pull: float = 0.85,
    sat_tol: float = 0.06,
    val_tol: float = 0.08,
) -> Tuple[Image.Image, Dict[str, Dict[str, float]]]:
    """
    Lock every frame's semantic fabric clusters toward `ref_frame_idx`'s canonical HSV.
    Preserves internal highlight/shadow gradients while eliminating inter-frame fabric shift.
    """
    clusters = CHAR_FABRIC_CLUSTERS.get(char_id)
    if not clusters:
        return sheet_rgba.copy(), {}

    sheet = sheet_rgba.convert("RGBA").copy()
    rox = (ref_frame_idx % cols) * cell_w
    roy = (ref_frame_idx // cols) * cell_h
    ref_stats = measure_frame_cluster_hsv(sheet.crop((rox, roy, rox + cell_w, roy + cell_h)), clusters)
    if not ref_stats:
        return sheet, {}

    max_before: Dict[str, float] = {k: 0.0 for k in ref_stats}
    max_after: Dict[str, float] = {k: 0.0 for k in ref_stats}
    px = sheet.load()

    total = cols * rows
    for fi in range(total):
        ox = (fi % cols) * cell_w
        oy = (fi // cols) * cell_h
        crop = sheet.crop((ox, oy, ox + cell_w, oy + cell_h))
        if crop.getbbox() is None:
            continue
        f_stats = measure_frame_cluster_hsv(crop, clusters)
        if not f_stats:
            continue

        # Measure RGB drift vs ref before correction
        shifts: Dict[str, Tuple[float, float, float]] = {}
        for cname, (rh, rs, rv, _) in ref_stats.items():
            if cname not in f_stats:
                continue
            fh, fs, fv, _ = f_stats[cname]
            ref_rgb = colorsys.hsv_to_rgb(rh / 360.0, rs, rv)
            fr_rgb = colorsys.hsv_to_rgb(fh / 360.0, fs, fv)
            drift = max(abs(ref_rgb[c] - fr_rgb[c]) * 255.0 for c in range(3))
            if drift > max_before[cname]:
                max_before[cname] = drift

            dh = _circ_hue_diff_deg(rh, fh) * hue_pull
            ds = 0.0
            if abs(rs - fs) > sat_tol:
                ds = (rs - fs) * 0.78
            dv = 0.0
            if abs(rv - fv) > val_tol:
                dv = (rv - fv) * 0.65
            if abs(dh) > 1.2 or abs(ds) > 0.02 or abs(dv) > 0.02:
                shifts[cname] = (dh, ds, dv)

        if shifts and fi != ref_frame_idx:
            for y in range(oy, oy + cell_h):
                for x in range(ox, ox + cell_w):
                    r, g, b, a = px[x, y]
                    if a < 128:
                        continue
                    h, s, v = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
                    h_deg = h * 360.0
                    for cname, (hmin, hmax, smin, vmin, vmax, _) in clusters.items():
                        if s >= smin and vmin <= v <= vmax and _hue_in_range(h_deg, hmin, hmax):
                            if cname in shifts:
                                dh, ds, dv = shifts[cname]
                                nh = ((h_deg + dh) % 360.0) / 360.0
                                ns = max(0.0, min(1.0, s + ds))
                                nv = max(0.0, min(1.0, v + dv))
                                nr, ng, nb = colorsys.hsv_to_rgb(nh, ns, nv)
                                px[x, y] = (
                                    max(0, min(255, int(round(nr * 255.0)))),
                                    max(0, min(255, int(round(ng * 255.0)))),
                                    max(0, min(255, int(round(nb * 255.0)))),
                                    a,
                                )
                            break

        # Re-measure drift after correction
        after_stats = measure_frame_cluster_hsv(sheet.crop((ox, oy, ox + cell_w, oy + cell_h)), clusters)
        for cname, (rh, rs, rv, _) in ref_stats.items():
            if cname not in after_stats:
                continue
            ah, as_, av, _ = after_stats[cname]
            ref_rgb = colorsys.hsv_to_rgb(rh / 360.0, rs, rv)
            af_rgb = colorsys.hsv_to_rgb(ah / 360.0, as_, av)
            drift = max(abs(ref_rgb[c] - af_rgb[c]) * 255.0 for c in range(3))
            if drift > max_after[cname]:
                max_after[cname] = drift

    report = {
        cname: {
            "max_rgb_drift_before": round(max_before[cname], 1),
            "max_rgb_drift_after": round(max_after[cname], 1),
        }
        for cname in ref_stats
    }
    return sheet, report


def quantize_and_save_png8(
    sheet_rgba: Image.Image,
    out_path: Path,
    colors: int = 128,
) -> Tuple[int, int]:
    """
    Save an RGBA sprite sheet as indexed PNG-8 (`mode='P'`, transparent index 0,
    no dithering) using up to `colors` opaque colors (strictly <= 255).
    Returns `(bytes_written, unique_opaque_colors)`.
    """
    rgba = sheet_rgba.convert("RGBA")
    w, h = rgba.size
    raw = rgba.tobytes()

    # Fast exact-palette path when sheet already fits within 255 opaque colors
    opaque_rgb = set()
    for i in range(0, len(raw), 4):
        if raw[i + 3] >= 128:
            opaque_rgb.add((raw[i], raw[i + 1], raw[i + 2]))

    cap = min(255, max(1, colors))
    if len(opaque_rgb) <= cap:
        palette_list = sorted(opaque_rgb)
    else:
        # Build clean global palette from opaque pixels only via MEDIANCUT (no magenta contamination)
        opaque_strip = Image.new("RGB", (max(1, len(opaque_rgb)), 1))
        opaque_strip.putdata(list(opaque_rgb))
        q_pal = opaque_strip.quantize(
            colors=cap,
            method=Image.Quantize.MEDIANCUT,
            dither=Image.Dither.NONE,
        )
        raw_p = q_pal.getpalette() or []
        palette_list = [
            (raw_p[j * 3], raw_p[j * 3 + 1], raw_p[j * 3 + 2])
            for j in range(min(cap, len(raw_p) // 3))
        ]
        # Deduplicate while preserving order
        seen = set()
        dedup: List[Tuple[int, int, int]] = []
        for c in palette_list:
            if c not in seen:
                seen.add(c)
                dedup.append(c)
        palette_list = dedup

    exact_map: Dict[Tuple[int, int, int], int] = {rgb: idx + 1 for idx, rgb in enumerate(palette_list)}
    indices = bytearray(w * h)
    nearest_cache: Dict[Tuple[int, int, int], int] = {}

    for p_idx in range(w * h):
        bo = p_idx * 4
        if raw[bo + 3] < 128:
            indices[p_idx] = 0
            continue
        rgb = (raw[bo], raw[bo + 1], raw[bo + 2])
        ci = exact_map.get(rgb)
        if ci is None:
            ci = nearest_cache.get(rgb)
            if ci is None:
                r, g, b = rgb
                best_i = 1
                best_d = 1 << 30
                for j, (pr, pg, pb) in enumerate(palette_list):
                    dr = r - pr
                    dg = g - pg
                    db = b - pb
                    d = dr * dr + dg * dg + db * db
                    if d < best_d:
                        best_d = d
                        best_i = j + 1
                ci = best_i
                nearest_cache[rgb] = ci
        indices[p_idx] = ci

    pal_img = Image.new("P", (w, h))
    flat_pal = [0, 0, 0]
    for pr, pg, pb in palette_list:
        flat_pal.extend((pr, pg, pb))
    while len(flat_pal) < 768:
        flat_pal.extend((0, 0, 0))
    pal_img.putpalette(flat_pal)
    pal_img.putdata(list(indices))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    pal_img.save(out_path, format="PNG", transparency=0, optimize=True)
    return out_path.stat().st_size, len(palette_list)


def optimize_existing_sprites(dry_run: bool = False) -> None:
    """Losslessly convert existing RGBA character sheets (<=255 colors) to indexed PNG-8."""
    targets = sorted(
        p for p in SPR_DIR.glob("*.png")
        if p.name.startswith(("hero-", "boss-", "enemy-", "miniboss-", "biker-"))
    )
    before_total = 0
    after_total = 0
    converted = 0
    for p in targets:
        with Image.open(p) as raw:
            if raw.mode == "P":
                sz = p.stat().st_size
                before_total += sz
                after_total += sz
                continue
            rgba = raw.convert("RGBA")
        # Only convert if exact lossless fit (<=255 opaque colors & binary alpha)
        raw_bytes = rgba.tobytes()
        opaque = set()
        semi_alpha = False
        for i in range(0, len(raw_bytes), 4):
            a = raw_bytes[i + 3]
            if 0 < a < 255:
                semi_alpha = True
                break
            if a == 255:
                opaque.add((raw_bytes[i], raw_bytes[i + 1], raw_bytes[i + 2]))
        sz_before = p.stat().st_size
        before_total += sz_before
        if semi_alpha or len(opaque) > 255:
            after_total += sz_before
            print(f"[SKIP] {p.name:<24} semi_alpha={semi_alpha} colors={len(opaque)}")
            continue
        if dry_run:
            after_total += sz_before
            print(f"[DRY ] {p.name:<24} {sz_before/1024:6.1f}KB colors={len(opaque)}")
            continue
        sz_after, n_cols = quantize_and_save_png8(rgba, p, colors=255)
        # Verify exact RGBA pixel parity
        with Image.open(p) as chk:
            if chk.convert("RGBA").tobytes() != raw_bytes:
                rgba.save(p, format="PNG")
                raise RuntimeError(f"Lossless parity check failed on {p.name}; restored original!")
        after_total += sz_after
        converted += 1
        print(f"[OPT ] {p.name:<24} {sz_before/1024:6.1f}KB -> {sz_after/1024:5.1f}KB ({sz_after/sz_before*100:4.0f}%, {n_cols}c)")

    print(
        f"Summary: converted={converted}/{len(targets)} | "
        f"{before_total/1024/1024:.2f} MiB -> {after_total/1024/1024:.2f} MiB "
        f"(saved {(before_total-after_total)/1024/1024:.2f} MiB)"
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Semantic fabric palette lock & lossless PNG-8 optimizer.")
    parser.add_argument("--optimize-existing-sprites", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    if args.optimize_existing_sprites:
        optimize_existing_sprites(dry_run=args.dry_run)


if __name__ == "__main__":
    main()
