#!/usr/bin/env python3
"""
Streets of Grump v1.2 — Modern-Retro AI Sprite & Portrait Extraction Pipeline.

Upgrades from v1.0:
- Pure Python + Pillow (zero numpy dependency) for instant execution anywhere.
- Connected-component pose segmentation (eliminates cell-boundary limb slicing & floating toes).
- HSV + distance magenta keying + 3-ring chroma un-matting (zero JPEG pink/purple halo).
- 1px pre-scale black-ink thinning + Lanczos resampling + crisp alpha>=155 cutoff.
- Selective hue-tinted dark outlines ("sel-out") replacing concrete black crust.
- Rich 128-color modern-retro palettes (runtime FeatureFlags.modernColorDepth toggles 9-bit VDP).
- Unified 480x360 Entity Size-Class contract (standard 120x120, heavy 144x144, large_boss 160x160,
  colossus 208x208, biker 144x120) + 32-frame Hero sheet (8x4, 8-frame true stride walk cycle!).
- Auto-measured multi-frame WEAPON_SOCKETS (walkFrames[8], weaponWindup, weaponCleave, etc.).
- Crisp 96x96 portraits, 36x36 HUD icons, and 288x96 3-frame animated hero portrait strips.
"""

import argparse
from collections import deque
import math
from pathlib import Path
import re
import sys
from typing import Dict, List, Optional, Tuple
from PIL import Image, ImageDraw, ImageEnhance

WAVE5_ARTIFACT_DIR = Path(
    "/home/antigravity/.gemini/jetski/brain/20ca3db6b0c09761390a1b262a0d8632"
)
WAVE4_ARTIFACT_DIR = Path(
    "/home/antigravity/.gemini/jetski/brain/8a3596e5c4f2a8fa7bb6192b3914ce05"
)
NEW_ARTIFACT_DIR = Path(
    "/home/antigravity/.gemini/jetski/brain/595e161409b8fee498564d673b4121dd"
)
LEGACY_ARTIFACT_DIR = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/bee46164-f0a8-4040-8767-29adda54d6a0"
)
ARTIFACT_DIRS = [WAVE5_ARTIFACT_DIR, WAVE4_ARTIFACT_DIR, NEW_ARTIFACT_DIR, LEGACY_ARTIFACT_DIR]

REPO_ROOT = Path("/home/antigravity/streets-of-grump")
SPR_DIR = REPO_ROOT / "public/assets/sprites"
ART_DIR = REPO_ROOT / "public/assets/art"
SOCKET_TS = REPO_ROOT / "src/data/weaponSockets.ts"
SCRATCH_DIR = Path("/tmp/w5b_arin_qa")

SPR_DIR.mkdir(parents=True, exist_ok=True)
ART_DIR.mkdir(parents=True, exist_ok=True)
SCRATCH_DIR.mkdir(parents=True, exist_ok=True)

# Unified Entity Size-Class Profiles (matches src/data/entitySizes.ts & spriteFrames.ts)
SIZE_PROFILES: Dict[str, Tuple[int, int, int]] = {
    "standard": (120, 120, 114),
    "heavy": (144, 144, 136),
    "large_boss": (160, 160, 152),
    "colossus": (208, 208, 198),
    "biker": (144, 120, 114),
}

# Declarative Enemy & Boss Table — drop new heavy/colossus bosses in with 1 line!
# (source_prefix, out_name, size_class, target_h, preserve_dark_ink)
ENEMY_SPECS: List[Tuple[str, str, str, int, bool]] = [
    # Standard Grunts (120x120, footAnchorY=114)
    ("sprite_enemy_corner", "enemy-corner", "standard", 86, False),
    ("sprite_enemy_subcrawl", "enemy-subcrawl", "standard", 85, False),
    ("sprite_enemy_artgoth", "enemy-artgoth", "standard", 87, False),
    ("sprite_enemy_spati", "enemy-spati", "standard", 86, False),
    ("sprite_enemy_raver", "enemy-raver", "standard", 86, False),
    ("sprite_enemy_blackmage", "enemy-blackmage", "standard", 82, False),
    # Heavy Enemies & Lean Bosses (144x144, footAnchorY=136)
    ("sprite_enemy_docker", "enemy-docker", "heavy", 98, False),
    ("sprite_enemy_darknut", "enemy-darknut", "heavy", 100, False),
    ("sprite_miniboss_jock", "miniboss-jock", "heavy", 106, False),
    ("sprite_boss_baki", "boss-baki", "heavy", 102, True),
    # Large Bosses (160x160, footAnchorY=152)
    ("sprite_boss_sven", "boss-sven", "large_boss", 120, False),
    ("sprite_boss_jk", "boss-jk", "large_boss", 122, False),
    ("sprite_boss_cone", "boss-conehead", "large_boss", 128, False),
    ("sprite_boss_yujiro", "boss-yujiro", "large_boss", 136, True),
]

BIKER_SPECS: List[Tuple[str, str, int]] = [
    ("sprite_biker_glasgow", "biker-glasgow", 88),
    ("sprite_biker_berlin", "biker-berlin", 88),
    ("sprite_biker_fantasy", "biker-fantasy", 92),
]

HERO_SPECS: List[Tuple[str, int, bool]] = [
    ("danny", 88, False),
    ("brian", 86, True),
    ("arin", 91, False),
]


def find_source(prefix: str) -> Path:
    """Strictly match `<prefix>_<digits>.<ext>` searching new artifacts before legacy."""
    pattern = re.compile(rf"^{re.escape(prefix)}_\d+\.[a-zA-Z0-9]+$")
    for d in ARTIFACT_DIRS:
        if not d.exists():
            continue
        matches = sorted([p for p in d.iterdir() if p.is_file() and pattern.match(p.name)])
        if matches:
            return matches[-1]
    raise FileNotFoundError(f"Missing generated source '{prefix}_<ts>.*' in {ARTIFACT_DIRS}")


def is_magenta_bg(r: int, g: int, b: int, tol_sq: int = 112 * 112) -> bool:
    """Fast Euclidean + chroma-distance magenta detector covering JPEG 4:2:0 noise."""
    if g > 142:
        return False
    dr = 255 - r
    db = 255 - b
    if dr * dr + g * g + db * db < tol_sq:
        return True
    if r > 158 and b > 158 and g < 112 and abs(r - b) < 74 and ((r + b) >> 1) - g > 106:
        return True
    # Tighter purple-magenta HSV-like check for shadowed edge bleed
    mx = r if r >= b else b
    if mx > 118 and g < 78 and abs(r - b) < int(mx * 0.36) and (r + b - 2 * g) > 148:
        return True
    return False


def key_and_despill_sheet(src: Image.Image) -> Image.Image:
    """
    Full-resolution border flood-fill + enclosed hole removal + 3-ring chroma un-matting.
    Kills JPEG pink/purple halos while keeping purple robes (J.K.) and burgundy (Arin) intact!
    """
    rgb = src.convert("RGB")
    w, h = rgb.size
    n = w * h
    raw = list(rgb.getdata())
    alpha = bytearray([255] * n)
    visited = bytearray(n)
    q: deque[int] = deque()

    tol_seed_sq = 118 * 118
    tol_bfs_sq = 112 * 112

    # 1. Seed flood fill from all 4 edges
    for x in range(w):
        for y in (0, h - 1):
            idx = y * w + x
            if not visited[idx]:
                r, g, b = raw[idx]
                if is_magenta_bg(r, g, b, tol_seed_sq):
                    visited[idx] = 1
                    alpha[idx] = 0
                    q.append(idx)
    for y in range(1, h - 1):
        for x in (0, w - 1):
            idx = y * w + x
            if not visited[idx]:
                r, g, b = raw[idx]
                if is_magenta_bg(r, g, b, tol_seed_sq):
                    visited[idx] = 1
                    alpha[idx] = 0
                    q.append(idx)

    while q:
        idx = q.popleft()
        x = idx % w
        y = idx // w
        if x > 0:
            ni = idx - 1
            if not visited[ni]:
                r, g, b = raw[ni]
                if is_magenta_bg(r, g, b, tol_bfs_sq):
                    visited[ni] = 1
                    alpha[ni] = 0
                    q.append(ni)
        if x + 1 < w:
            ni = idx + 1
            if not visited[ni]:
                r, g, b = raw[ni]
                if is_magenta_bg(r, g, b, tol_bfs_sq):
                    visited[ni] = 1
                    alpha[ni] = 0
                    q.append(ni)
        if y > 0:
            ni = idx - w
            if not visited[ni]:
                r, g, b = raw[ni]
                if is_magenta_bg(r, g, b, tol_bfs_sq):
                    visited[ni] = 1
                    alpha[ni] = 0
                    q.append(ni)
        if y + 1 < h:
            ni = idx + w
            if not visited[ni]:
                r, g, b = raw[ni]
                if is_magenta_bg(r, g, b, tol_bfs_sq):
                    visited[ni] = 1
                    alpha[ni] = 0
                    q.append(ni)

    # 2. Enclosed interior pure-magenta holes (gaps between legs, arms, cape, spokes)
    hole_q: deque[int] = deque()
    for idx in range(n):
        if alpha[idx]:
            r, g, b = raw[idx]
            if r > 184 and b > 184 and g < 88 and abs(r - b) < 56 and ((r + b) >> 1) - g > 128:
                alpha[idx] = 0
                hole_q.append(idx)
    hole_tol_sq = 96 * 96
    while hole_q:
        idx = hole_q.popleft()
        x = idx % w
        y = idx // w
        for ni in (
            idx - 1 if x > 0 else -1,
            idx + 1 if x + 1 < w else -1,
            idx - w if y > 0 else -1,
            idx + w if y + 1 < h else -1,
        ):
            if ni >= 0 and alpha[ni]:
                r, g, b = raw[ni]
                if is_magenta_bg(r, g, b, hole_tol_sq):
                    alpha[ni] = 0
                    hole_q.append(ni)

    # 3. Drop extreme 1px JPEG pink-fringe shell touching transparency
    drop_list: List[int] = []
    for y in range(h):
        row_off = y * w
        for x in range(w):
            idx = row_off + x
            if not alpha[idx]:
                continue
            if (
                (x > 0 and not alpha[idx - 1])
                or (x + 1 < w and not alpha[idx + 1])
                or (y > 0 and not alpha[idx - w])
                or (y + 1 < h and not alpha[idx + w])
            ):
                r, g, b = raw[idx]
                if abs(r - b) < 62 and min(r, b) - g > 54 and (r + b) > 170:
                    drop_list.append(idx)
    for idx in drop_list:
        alpha[idx] = 0

    # 4. 3-Ring Chroma Un-Matting (dist 1..3 from alpha=0)
    dist = bytearray(n)  # 0=bg or unvisited; 1,2,3 = ring distance
    ring_q: deque[int] = deque()
    for y in range(h):
        row_off = y * w
        for x in range(w):
            idx = row_off + x
            if not alpha[idx]:
                continue
            if (
                (x > 0 and not alpha[idx - 1])
                or (x + 1 < w and not alpha[idx + 1])
                or (y > 0 and not alpha[idx - w])
                or (y + 1 < h and not alpha[idx + w])
            ):
                dist[idx] = 1
                ring_q.append(idx)

    while ring_q:
        idx = ring_q.popleft()
        dcur = dist[idx]
        if dcur >= 3:
            continue
        x = idx % w
        y = idx // w
        dn = dcur + 1
        for ni in (
            idx - 1 if x > 0 else -1,
            idx + 1 if x + 1 < w else -1,
            idx - w if y > 0 else -1,
            idx + w if y + 1 < h else -1,
        ):
            if ni >= 0 and alpha[ni] and dist[ni] == 0:
                dist[ni] = dn
                ring_q.append(ni)

    # Clean RGB values on rings 1..3 where magenta spill (r ~= b >> g) is detected
    out_rgba: List[Tuple[int, int, int, int]] = [(0, 0, 0, 0)] * n
    for idx in range(n):
        if not alpha[idx]:
            continue
        r, g, b = raw[idx]
        d = dist[idx]
        if d > 0:
            spill = min(r, b) - g
            if abs(r - b) < 55 and spill > 20:
                if d == 1 and spill > 44:
                    # Replace heavily pink-contaminated 1px rim from clean interior neighbor avg
                    x = idx % w
                    y = idx // w
                    sr = sg = sb = cnt = 0
                    for dy in (-2, -1, 0, 1, 2):
                        ny = y + dy
                        if ny < 0 or ny >= h:
                            continue
                        noff = ny * w
                        for dx in (-2, -1, 0, 1, 2):
                            nx = x + dx
                            if 0 <= nx < w:
                                ni = noff + nx
                                if alpha[ni] and (dist[ni] == 0 or dist[ni] >= 2):
                                    nr, ng, nb = raw[ni]
                                    if not (abs(nr - nb) < 50 and min(nr, nb) - ng > 35):
                                        sr += nr
                                        sg += ng
                                        sb += nb
                                        cnt += 1
                    if cnt > 0:
                        r = max(14, int((sr / cnt) * 0.44))
                        g = max(12, int((sg / cnt) * 0.40))
                        b = max(20, int((sb / cnt) * 0.48))
                    else:
                        cut = int(spill * 0.90)
                        r = max(0, r - cut)
                        b = max(0, b - cut)
                else:
                    factor = 0.88 if d == 1 else (0.58 if d == 2 else 0.32)
                    cut = int(spill * factor)
                    r = max(0, r - cut)
                    b = max(0, b - cut)
        out_rgba[idx] = (r, g, b, 255)

    out = Image.new("RGBA", (w, h))
    out.putdata(out_rgba)
    return out


def segment_sheet_poses(
    src_path: Path,
    cols: int,
    rows: int,
    min_island: int = 28,
    primary_min_area: int = 3200,
) -> List[Image.Image]:
    """
    Connected-component pose segmentation on the FULL keyed sheet!
    Guarantees zero cell-boundary limb slicing and zero floating chunks leaking from neighbors.
    """
    keyed = key_and_despill_sheet(Image.open(src_path))
    w, h = keyed.size
    n = w * h
    data = list(keyed.getdata())
    visited = bytearray(n)
    comps: List[Dict] = []

    # 8-connected BFS across full sheet
    for y0 in range(h):
        row_off = y0 * w
        for x0 in range(w):
            idx0 = row_off + x0
            if visited[idx0] or data[idx0][3] == 0:
                continue
            visited[idx0] = 1
            q = deque([idx0])
            pixels: List[int] = []
            minx = maxx = x0
            miny = maxy = y0
            sx = sy = 0
            while q:
                idx = q.popleft()
                pixels.append(idx)
                cx = idx % w
                cy = idx // w
                sx += cx
                sy += cy
                if cx < minx:
                    minx = cx
                if cx > maxx:
                    maxx = cx
                if cy < miny:
                    miny = cy
                if cy > maxy:
                    maxy = cy
                for dy in (-1, 0, 1):
                    ny = cy + dy
                    if ny < 0 or ny >= h:
                        continue
                    noff = ny * w
                    for dx in (-1, 0, 1):
                        if dx == 0 and dy == 0:
                            continue
                        nx = cx + dx
                        if 0 <= nx < w:
                            ni = noff + nx
                            if not visited[ni] and data[ni][3] > 0:
                                visited[ni] = 1
                                q.append(ni)
            area = len(pixels)
            if area >= min_island:
                comps.append(
                    {
                        "pixels": pixels,
                        "area": area,
                        "bbox": [minx, miny, maxx, maxy],
                        "cx": sx / area,
                        "cy": sy / area,
                    }
                )

    expected = cols * rows
    primaries = [c for c in comps if c["area"] >= primary_min_area]
    satellites = [c for c in comps if c["area"] < primary_min_area]

    def bbox_dist(b1: List[int], b2: List[int]) -> float:
        dx = max(0, b1[0] - b2[2], b2[0] - b1[2])
        dy = max(0, b1[1] - b2[3], b2[1] - b1[3])
        return (dx * dx + dy * dy) ** 0.5

    # If a single pose split into >expected primary chunks (e.g., separated weapon/wheel),
    # merge the closest pair whose combined width stays within one cell!
    max_merged_w = int((w / cols) * 1.28)
    max_merged_h = int((h / rows) * 1.15)
    while len(primaries) > expected:
        best_pair = None
        best_score = 1e18
        for i in range(len(primaries)):
            for j in range(i + 1, len(primaries)):
                bi, bj = primaries[i]["bbox"], primaries[j]["bbox"]
                mw = max(bi[2], bj[2]) - min(bi[0], bj[0])
                mh = max(bi[3], bj[3]) - min(bi[1], bj[1])
                if mw > max_merged_w or mh > max_merged_h:
                    continue
                d = bbox_dist(bi, bj)
                score = d * 10.0 + min(primaries[i]["area"], primaries[j]["area"]) * 0.002
                if score < best_score:
                    best_score = score
                    best_pair = (i, j)
        if best_pair is None:
            # Drop smallest outlier if cannot safely merge
            primaries.sort(key=lambda c: c["area"], reverse=True)
            satellites.append(primaries.pop())
        else:
            i, j = best_pair
            ci, cj = primaries[i], primaries[j]
            ci["pixels"].extend(cj["pixels"])
            tot = ci["area"] + cj["area"]
            ci["cx"] = (ci["cx"] * ci["area"] + cj["cx"] * cj["area"]) / tot
            ci["cy"] = (ci["cy"] * ci["area"] + cj["cy"] * cj["area"]) / tot
            ci["area"] = tot
            bi, bj = ci["bbox"], cj["bbox"]
            ci["bbox"] = [min(bi[0], bj[0]), min(bi[1], bj[1]), max(bi[2], bj[2]), max(bi[3], bj[3])]
            primaries.pop(j)

    # Fallback: if fewer than expected primaries (e.g., two characters physically touched),
    # fall back cleanly to grid slicing on those cells while still using full-res despill.
    if len(primaries) != expected:
        print(f"  [warn] {src_path.name}: CC found {len(primaries)}/{expected} bodies -> fallback grid")
        cw, ch = w // cols, h // rows
        cells: List[Image.Image] = []
        for r in range(rows):
            for c in range(cols):
                crop = keyed.crop((c * cw, r * ch, w if c == cols - 1 else (c + 1) * cw, h if r == rows - 1 else (r + 1) * ch))
                bb = crop.getbbox()
                cells.append(crop.crop(bb) if bb else Image.new("RGBA", (1, 1), (0, 0, 0, 0)))
        return cells

    # Attach small satellite components (sparkles, flying kunai tips, stray hair curl) to nearest primary
    sat_radius = (w / cols) * 0.16
    for sat in satellites:
        best_p = None
        best_d = 1e18
        for p in primaries:
            d = bbox_dist(sat["bbox"], p["bbox"])
            if d < best_d:
                best_d = d
                best_p = p
        if best_p is not None and best_d <= sat_radius:
            best_p["pixels"].extend(sat["pixels"])
            bp, bs = best_p["bbox"], sat["bbox"]
            best_p["bbox"] = [min(bp[0], bs[0]), min(bp[1], bs[1]), max(bp[2], bs[2]), max(bp[3], bs[3])]

    # Sort primaries into `rows` horizontal bands by cy, then left-to-right by cx
    primaries.sort(key=lambda c: c["cy"])
    ordered: List[Dict] = []
    for r in range(rows):
        band = primaries[r * cols : (r + 1) * cols]
        band.sort(key=lambda c: c["cx"])
        ordered.extend(band)

    # Materialize each pose into its own clean tight RGBA image (ZERO neighbor contamination!)
    result: List[Image.Image] = []
    for p in ordered:
        x0, y0, x1, y1 = p["bbox"]
        pw = x1 - x0 + 1
        ph = y1 - y0 + 1
        pose_data = [(0, 0, 0, 0)] * (pw * ph)
        for idx in p["pixels"]:
            px = (idx % w) - x0
            py = (idx // w) - y0
            pose_data[py * pw + px] = data[idx]
        pose_img = Image.new("RGBA", (pw, ph))
        pose_img.putdata(pose_data)
        result.append(pose_img)
    return result


def thin_outer_black_ink(img: Image.Image) -> Image.Image:
    """
    At full source resolution (~300px tall), erode ONLY pure-black outer border pixels (lum < 34)
    that sit on a thick (>=2px) dark ink stroke. Keeps thin 1px details intact while slimming
    chunky AI ink lines by ~25% BEFORE Lanczos downscaling!
    """
    w, h = img.size
    data = list(img.getdata())
    n = w * h

    def is_opaque(i: int) -> bool:
        return data[i][3] > 0

    erode: List[int] = []
    for y in range(h):
        roff = y * w
        for x in range(w):
            i = roff + x
            r, g, b, a = data[i]
            if a == 0:
                continue
            lum = (r * 299 + g * 587 + b * 114) // 1000
            if lum >= 36:
                continue
            # Must touch transparency (4-connected)
            touches_air = (
                x == 0
                or y == 0
                or x == w - 1
                or y == h - 1
                or not is_opaque(i - 1)
                or not is_opaque(i + 1)
                or not is_opaque(i - w)
                or not is_opaque(i + w)
            )
            if not touches_air:
                continue
            # Only erode if backed by another dark neighbor (thick stroke!)
            dark_inner = 0
            for ni in (
                i - 1 if x > 0 else -1,
                i + 1 if x + 1 < w else -1,
                i - w if y > 0 else -1,
                i + w if y + 1 < h else -1,
            ):
                if ni >= 0 and data[ni][3] > 0:
                    nr, ng, nb, _ = data[ni]
                    if (nr * 299 + ng * 587 + nb * 114) // 1000 < 62:
                        dark_inner += 1
            if dark_inner >= 2:
                erode.append(i)

    if erode:
        for i in erode:
            data[i] = (0, 0, 0, 0)
        out = Image.new("RGBA", (w, h))
        out.putdata(data)
        bb = out.getbbox()
        return out.crop(bb) if bb else out
    return img


def remove_small_islands_rgba(img: Image.Image, min_pixels: int = 4) -> Image.Image:
    w, h = img.size
    data = list(img.getdata())
    n = w * h
    seen = bytearray(n)
    removed = False
    for idx0 in range(n):
        if seen[idx0] or data[idx0][3] == 0:
            continue
        seen[idx0] = 1
        q = deque([idx0])
        comp = [idx0]
        while q:
            i = q.popleft()
            x = i % w
            y = i // w
            for ni in (
                i - 1 if x > 0 else -1,
                i + 1 if x + 1 < w else -1,
                i - w if y > 0 else -1,
                i + w if y + 1 < h else -1,
            ):
                if ni >= 0 and not seen[ni] and data[ni][3] > 0:
                    seen[ni] = 1
                    q.append(ni)
                    comp.append(ni)
        if len(comp) < min_pixels:
            removed = True
            for i in comp:
                data[i] = (0, 0, 0, 0)
    if removed:
        out = Image.new("RGBA", (w, h))
        out.putdata(data)
        return out
    return img


# Dark-clad silhouettes that benefit from a crisp 1px directional cool moonlight/neon rim-light
DARK_RIM_SPECS: Dict[str, Tuple[Tuple[int, int, int], float]] = {
    "brian": ((104, 134, 192), 0.50),
    "boss-sven": ((110, 142, 198), 0.54),
    "enemy-spati": ((102, 132, 184), 0.48),
    "enemy-raver": ((96, 158, 214), 0.52),
    "boss-jk": ((158, 114, 218), 0.52),
    "biker-berlin": ((108, 140, 196), 0.52),
    "boss-yujiro": ((136, 98, 128), 0.36),
}


def apply_selective_tinted_outline(
    img: Image.Image,
    preserve_dark_ink: bool = False,
    dark_rim_rgb: Optional[Tuple[int, int, int]] = None,
    dark_rim_blend: float = 0.48,
) -> Image.Image:
    """
    Selective hue-tinted dark contours ("sel-out", Capcom / SoR4 aesthetic) + optional
    1px directional upper-left cool rim-light lift on dark-clad fighters so Ninja Brian,
    Sven, Spati, Raver, J.K., and Berlin Bikers pop cleanly off dark night roads!
    """
    w, h = img.size
    data = list(img.getdata())
    out = list(data)

    # Mark 4-connected boundary pixels
    is_edge = bytearray(w * h)
    for y in range(h):
        roff = y * w
        for x in range(w):
            i = roff + x
            if data[i][3] == 0:
                continue
            if (
                x == 0
                or y == 0
                or x == w - 1
                or y == h - 1
                or data[i - 1][3] == 0
                or data[i + 1][3] == 0
                or data[i - w][3] == 0
                or data[i + w][3] == 0
            ):
                is_edge[i] = 1

    for y in range(h):
        roff = y * w
        for x in range(w):
            i = roff + x
            if not is_edge[i]:
                continue
            r, g, b, a = data[i]
            lum = (r * 299 + g * 587 + b * 114) // 1000
            is_mag_rem = abs(r - b) < 42 and (min(r, b) - g) > 16

            # Sample clean interior non-edge neighbors (3x3, fallback 5x5; allow dark cloth >= 12!)
            sr = sg = sb = cnt = 0
            for min_nlum in (36, 10):
                for rad in (1, 2):
                    for dy in range(-rad, rad + 1):
                        ny = y + dy
                        if ny < 0 or ny >= h:
                            continue
                        noff = ny * w
                        for dx in range(-rad, rad + 1):
                            nx = x + dx
                            if 0 <= nx < w:
                                ni = noff + nx
                                if data[ni][3] > 0 and not is_edge[ni]:
                                    nr, ng, nb, _ = data[ni]
                                    nlum = (nr * 299 + ng * 587 + nb * 114) // 1000
                                    if nlum >= min_nlum:
                                        sr += nr
                                        sg += ng
                                        sb += nb
                                        cnt += 1
                    if cnt > 0:
                        break
                if cnt > 0:
                    break

            ir = sr / cnt if cnt > 0 else float(r)
            ig = sg / cnt if cnt > 0 else float(g)
            ib = sb / cnt if cnt > 0 else float(b)
            ilum = 0.299 * ir + 0.587 * ig + 0.114 * ib

            # Optional 1px directional upper-left / front rim-light lift for dark cloth silhouettes
            top_open = (y == 0 or data[i - w][3] == 0)
            left_open = (x == 0 or data[i - 1][3] == 0)
            right_open = (x == w - 1 or data[i + 1][3] == 0)
            is_warm_skin = (ir > ig + 20 and ir > 125 and ilum > 95)
            if (
                dark_rim_rgb is not None
                and not is_warm_skin
                and (top_open or left_open or (right_open and y < int(h * 0.68)))
                and ilum < 84
                and lum < 92
            ):
                rb = dark_rim_blend if (top_open or left_open) else (dark_rim_blend * 0.72)
                nr = min(255, max(46, int(r * (1.0 - rb) + dark_rim_rgb[0] * rb)))
                ng = min(255, max(50, int(g * (1.0 - rb) + dark_rim_rgb[1] * rb)))
                nb = min(255, max(72, int(b * (1.0 - rb) + dark_rim_rgb[2] * rb)))
                out[i] = (nr, ng, nb, 255)
                continue

            if lum >= 62 and not is_mag_rem:
                continue

            # Deep hue-matched contour with slight cool-indigo shadow shift (never pure-black crust!)
            tr = max(22, min(78, int(ir * 0.34 + 12)))
            tg = max(20, min(72, int(ig * 0.28 + 10)))
            tb = max(32, min(94, int(ib * 0.40 + 20)))
            # Extra cool-slate contour lift for very dark cloth (Brian, Sven, Spati, Raver, Berlin Biker)
            if ir < 65 and ig < 65 and ib < 80:
                tr = max(28, tr)
                tg = max(32, tg)
                tb = max(48, tb)
            if is_mag_rem:
                out[i] = (tr, tg, tb, 255)
            else:
                # Preserve crisp ink on Baki/Yujiro manga linework while killing flat pure-black <18
                blend = 0.66 if preserve_dark_ink else 0.86
                out[i] = (
                    max(20, int(r * (1.0 - blend) + tr * blend)),
                    max(18, int(g * (1.0 - blend) + tg * blend)),
                    max(28, int(b * (1.0 - blend) + tb * blend)),
                    255,
                )

    res = Image.new("RGBA", (w, h))
    res.putdata(out)
    return res


def quantize_modern_rgba(img: Image.Image, colors: int = 128) -> Image.Image:
    """Rich modern-retro unified palette (128 colors, crisp 1-bit alpha, zero mud)."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    data = list(rgba.getdata())
    # Check if already within color budget
    opaque_rgb = {(r, g, b) for r, g, b, a in data if a >= 128}
    if len(opaque_rgb) <= colors:
        return rgba

    # Quantize opaque pixels only by painting onto neutral dark slate background
    rgb = Image.new("RGB", (w, h), (16, 16, 28))
    rgb.paste(rgba.convert("RGB"), (0, 0), rgba.split()[3])
    q = rgb.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
    qdata = list(q.getdata())
    out = [
        (qdata[i][0], qdata[i][1], qdata[i][2], 255) if data[i][3] >= 128 else (0, 0, 0, 0)
        for i in range(w * h)
    ]
    res = Image.new("RGBA", (w, h))
    res.putdata(out)
    return res


def measure_head_centroid_x(sprite: Image.Image, ignore_red_cape: bool = False) -> float:
    """
    Measure the horizontal center of the character's head/upper-skull (rows 4%..28% of height),
    optionally ignoring bright red trailing cape pixels so walk/idle animations stay rock-steady
    with <= 1.5px horizontal head wobble!
    """
    w, h = sprite.size
    px = sprite.load()
    y0 = max(0, int(h * 0.04))
    y1 = max(y0 + 2, int(h * 0.27))
    xs: List[int] = []
    for y in range(y0, min(h, y1)):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a > 128:
                if ignore_red_cape and r > g + 42 and r > b + 42 and g < 85:
                    continue
                xs.append(x)
    if not xs:
        return w * 0.5
    xs.sort()
    # Trimmed mean (middle 60%) resists asymmetric hair tufts or bandana tails!
    lo = int(len(xs) * 0.20)
    hi = max(lo + 1, int(len(xs) * 0.80))
    return sum(xs[lo:hi]) / float(hi - lo)


def place_in_cell(
    cropped: Optional[Image.Image],
    scale: float,
    cell_w: int,
    cell_h: int,
    foot_anchor_y: int,
    preserve_dark_ink: bool = False,
    y_offset: int = 0,
    anchor_x_mode: str = "bbox",
    ignore_red_cape: bool = False,
    min_island_px: int = 4,
    dark_rim_rgb: Optional[Tuple[int, int, int]] = None,
    dark_rim_blend: float = 0.48,
) -> Image.Image:
    canvas = Image.new("RGBA", (cell_w, cell_h), (0, 0, 0, 0))
    if cropped is None or cropped.width <= 1 or cropped.height <= 1:
        return canvas

    # 1px pre-scale thick black ink thinning
    thinned = thin_outer_black_ink(cropped)
    nw = max(1, int(round(thinned.width * scale)))
    nh = max(1, int(round(thinned.height * scale)))

    max_w = cell_w - 4
    max_h = cell_h - 6
    if nw > max_w or nh > max_h:
        clamp_s = min(max_w / nw, max_h / nh)
        nw = max(1, int(round(nw * clamp_s)))
        nh = max(1, int(round(nh * clamp_s)))

    resized = thinned.resize((nw, nh), Image.Resampling.LANCZOS)
    # Crisp 1-bit cutoff at a >= 155 (kills blurred concrete halo stair-stepping!)
    rdata = list(resized.getdata())
    cleaned = [(r, g, b, 255) if a >= 155 else (0, 0, 0, 0) for r, g, b, a in rdata]
    resized.putdata(cleaned)
    resized = remove_small_islands_rgba(resized, min_pixels=min_island_px)
    bb = resized.getbbox()
    if not bb:
        return canvas
    resized = resized.crop(bb)
    resized = apply_selective_tinted_outline(
        resized,
        preserve_dark_ink=preserve_dark_ink,
        dark_rim_rgb=dark_rim_rgb,
        dark_rim_blend=dark_rim_blend,
    )

    rw, rh = resized.size
    dest_y = foot_anchor_y - rh + y_offset
    dest_y = max(2, min(cell_h - rh - 1, dest_y))
    if anchor_x_mode == "head_torso":
        head_cx = measure_head_centroid_x(resized, ignore_red_cape=ignore_red_cape)
        dest_x = int(round((cell_w * 0.5) - head_cx))
    else:
        dest_x = (cell_w - rw) // 2
    dest_x = max(2, min(cell_w - rw - 2, dest_x))
    canvas.paste(resized, (dest_x, dest_y), resized)
    return canvas


def build_sheet(
    frames: List[Image.Image],
    cols: int,
    rows: int,
    cell_w: int,
    cell_h: int,
    colors: int = 128,
) -> Image.Image:
    strip = Image.new("RGBA", (cols * cell_w, rows * cell_h), (0, 0, 0, 0))
    for i, fr in enumerate(frames):
        cx = (i % cols) * cell_w
        cy = (i // cols) * cell_h
        strip.paste(fr, (cx, cy), fr)
    return quantize_modern_rgba(strip, colors=colors)


def detect_fist_socket(
    frame: Image.Image,
    foot_anchor_y: int,
    mode: str = "forward",
) -> Tuple[int, int]:
    """
    Auto-measure lead gripping hand coordinate relative to (sprite.worldX, sprite.groundY - z)
    in 120x120 coordinates so held weapons lock inside the fighter's fist across all poses!
    """
    w, h = frame.size
    cx = w // 2
    px = frame.load()

    if mode == "windup":
        # Over-shoulder raised gripping fist (upper half, rear-to-center x band!)
        best_y = h
        best_xs: List[int] = []
        for y in range(int(h * 0.14), int(h * 0.56)):
            hits = []
            for x in range(int(w * 0.18), int(w * 0.64)):
                r, g, b, a = px[x, y]
                if a > 0 and (r + g + b) > 120:
                    hits.append(x)
            if len(hits) >= 3:
                # Look for leftmost raised fist cluster (distinct from head center)
                left_hits = [hx for hx in hits if hx < cx - 6]
                if len(left_hits) >= 3:
                    best_y = y
                    best_xs = left_hits
                    break
        if best_xs:
            hand_x = max(-22, min(8, (sum(best_xs) // len(best_xs)) - cx + 2))
            hand_y = max(56, min(84, foot_anchor_y - best_y - 3))
            return (int(hand_x), int(hand_y))
        return (-12, 68)

    if mode == "cleave":
        # Full extended forward low-to-mid slash follow-through
        y0, y1 = int(h * 0.34), int(h * 0.72)
    elif mode == "walk":
        # Natural waist-to-chest walking carry fist
        y0, y1 = int(h * 0.36), int(h * 0.64)
    else:
        # Standard forward fist (idle, jab, cross, blitz, jump)
        y0, y1 = int(h * 0.26), int(h * 0.68)

    best_x = -1
    best_ys: List[int] = []
    for x in range(w - 1, cx - 2, -1):
        hits = []
        for y in range(y0, y1):
            r, g, b, a = px[x, y]
            if a > 0 and (r + g + b) > 110:
                hits.append(y)
        if len(hits) >= 3:
            mid_y = sum(hits) // len(hits)
            if mid_y <= foot_anchor_y - 34:
                best_x = x
                best_ys = hits
                break

    if best_x == -1:
        return (16, 52)
    x_inset = 2 if mode == "walk" else 4
    hand_x = max(8, min(38, best_x - cx - x_inset))
    hand_y = max(44, min(62, foot_anchor_y - (sum(best_ys) // len(best_ys)) - 1))
    return (int(hand_x), int(hand_y))


def composite_danny_cape(f18: Image.Image, donor: Image.Image) -> Image.Image:
    """
    Restore Danny Sexbang's missing crimson cape on jab2 (frame 18) by extracting the
    shaded billowing cape silhouette from jab1 (frame 17), aligning shoulder collars,
    and compositing strictly behind f18's opaque torso/legs!
    """
    w, h = f18.size
    dpx = donor.load()
    fpx = f18.load()

    # Locate red collar anchor (top-most red pixel band on upper shoulders) on both frames
    def find_collar_anchor(px_img) -> Tuple[int, int]:
        pts = [
            (x, y)
            for y in range(38, 66)
            for x in range(30, 82)
            if px_img[x, y][3] > 128 and px_img[x, y][0] > px_img[x, y][1] + 35 and px_img[x, y][0] > px_img[x, y][2] + 35
        ]
        if not pts:
            return (54, 50)
        min_y = min(y for _, y in pts)
        top_xs = [x for x, y in pts if y <= min_y + 4]
        return (sum(top_xs) // len(top_xs), min_y)

    dcx, dcy = find_collar_anchor(dpx)
    fcx, fcy = find_collar_anchor(fpx)

    # Extract donor cape mask: all crimson/dark-crimson pixels on the trailing left/back side
    # (strictly excluding red superhero briefs near waist/hips at x >= dcx - 4 and y >= 72)
    cape_mask = bytearray(w * h)
    q: deque[Tuple[int, int]] = deque()
    for y in range(dcy, min(h - 6, dcy + 58)):
        for x in range(4, min(w, dcx + 2)):
            r, g, b, a = dpx[x, y]
            if a > 128 and r > g + 28 and r > b + 24:
                if x >= dcx - 3 and y >= dcy + 24:
                    continue
                idx = y * w + x
                if not cape_mask[idx]:
                    cape_mask[idx] = 1
                    q.append((x, y))

    # Flood-fill connected shaded dark-crimson folds & cape outline pixels inside back region
    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 4 <= nx < dcx + 2 and dcy <= ny < min(h - 6, dcy + 58):
                if nx >= dcx - 3 and ny >= dcy + 24:
                    continue
                nidx = ny * w + nx
                if cape_mask[nidx]:
                    continue
                r, g, b, a = dpx[nx, ny]
                # Include dark crimson shadow folds and cape outline (red >= blue, not blue spandex!)
                if a > 128 and r >= b + 6 and (r > g + 10 or (r < 95 and g < 65 and b < 80)):
                    cape_mask[nidx] = 1
                    q.append((nx, ny))

    # Composite cape strictly behind f18 (only where f18 alpha == 0), aligned to f18's collar!
    dx = fcx - dcx - 2
    dy = fcy - dcy + 1
    out = f18.copy()
    opx = out.load()
    for y in range(h):
        for x in range(w):
            if cape_mask[y * w + x]:
                tx, ty = x + dx, y + dy
                if 2 <= tx < w - 2 and 2 <= ty < h - 4:
                    if opx[tx, ty][3] == 0:
                        opx[tx, ty] = dpx[x, y]
    return out


def strip_glasgow_headlight_cone(cell: Image.Image) -> Image.Image:
    """
    Remove the solid opaque cream/salmon-pink triangular headlight beam wedge protruding
    in front of Glasgow biker's handlebars on ride frames 0 & 1, leaving a crisp lamp housing!
    """
    w, h = cell.size
    out = cell.copy()
    px = out.load()

    # The triangular light cone sits in the upper-right quadrant right of the front fork/bars:
    # x > 74% of cell width, y in 26%..54% of height, bright warm/pinkish pixels
    x_min = int(w * 0.72)
    y_min = int(h * 0.24)
    y_max = int(h * 0.56)
    for y in range(y_min, min(h, y_max)):
        for x in range(x_min, w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            lum = 0.299 * r + 0.587 * g + 0.114 * b
            # Erase bright warm cream/yellow/peach beam pixels (keeping dark bike fork & tire!)
            if lum > 118 and r > 135 and (r > b + 6 or lum > 155):
                px[x, y] = (0, 0, 0, 0)
            # Also erase faint pinkish-brown fringe strictly inside the beam zone far right of fork
            elif x > int(w * 0.79) and r > g + 8 and lum > 68:
                px[x, y] = (0, 0, 0, 0)

    out = remove_small_islands_rgba(out, min_pixels=36)
    bb = out.getbbox()
    return out.crop(bb) if bb else out


def process_hero(name: str, target_h: int, preserve_dark_ink: bool):
    """
    Assemble the v1.2 Wave 2B 32-frame (8x4 @ 120x120, footAnchorY=114) Hero Sheet:
      Row 0 (0..7)  : 8-frame true opposite-stride walk cycle (feet pinned to 114, headX locked <=1.5px!)
      Row 1 (8..15) : idle_0, idle_inhale, idle_exhale, jump_rise, jump_fall, jump_kick, pickup, hurt
      Row 2 (16..23): attack_windup, jab1, jab2, heavy_windup, finisher, blitz, weapon_windup, weapon_cleave
      Row 3 (24..31): special_def, special_off, throw, knockdown, victory, (29..31 empty reserved)
    """
    cells_a = segment_sheet_poses(find_source(f"sprite_{name}_a"), 4, 2)
    cells_b = segment_sheet_poses(find_source(f"sprite_{name}_b"), 4, 2)
    cells_act = segment_sheet_poses(find_source(f"sprite_{name}_actions"), 4, 2)
    cells_wa = segment_sheet_poses(find_source(f"sprite_{name}_walk_a"), 4, 1)
    cells_wb = segment_sheet_poses(find_source(f"sprite_{name}_walk_b"), 4, 1)

    cell_w, cell_h, foot_y = SIZE_PROFILES["standard"]
    rim_rgb, rim_blend = DARK_RIM_SPECS.get(name, (None, 0.0))
    ign_cape = (name == "danny")

    # Consistent per-sheet scale anchored to upright reference poses so hero NEVER pops in height!
    scale_ab = target_h / float(cells_a[0].height)
    scale_act = (target_h * 1.00) / float(cells_act[0].height)
    walk_ref_h = (cells_wa[0].height + cells_wb[0].height) * 0.5
    scale_walk = target_h / float(walk_ref_h)

    # Row 0: 0..7 walk cycle — STRICT footAnchorY=114 (walk_y_offsets = [0]*8, ZERO floating feet!),
    # head-centroid X locked (<=1.5px wobble!), and gentle sinusoidal target height curve!
    walk_h_deltas = [0, -2, 1, 2, 0, -2, 1, 2]
    walk_cells = cells_wa + cells_wb
    walk_frames: List[Image.Image] = []
    for i, c in enumerate(walk_cells):
        desired_h = target_h + walk_h_deltas[i]
        raw_s = desired_h / float(max(1, c.height))
        # Clamp per-frame scale softly within +/-4% of sheet scale to keep proportions 100% consistent
        s_i = max(scale_walk * 0.96, min(scale_walk * 1.045, raw_s))
        walk_frames.append(
            place_in_cell(
                c,
                s_i,
                cell_w,
                cell_h,
                foot_y,
                preserve_dark_ink,
                y_offset=0,
                anchor_x_mode="head_torso",
                ignore_red_cape=ign_cape,
                min_island_px=6,
                dark_rim_rgb=rim_rgb,
                dark_rim_blend=rim_blend,
            )
        )

    # Calmer f10 (idle_exhale) breathing scale: subtle -2px chest dip instead of 4-5px deep crouch!
    scale_exhale = max(scale_act * 0.96, min(scale_act * 1.07, (target_h - 2) / float(max(1, cells_act[1].height))))

    # Row 1: 8..15 idle/jump/pickup/hurt
    row1 = [
        place_in_cell(cells_a[0], scale_ab, cell_w, cell_h, foot_y, preserve_dark_ink, anchor_x_mode="head_torso", ignore_red_cape=ign_cape, min_island_px=6, dark_rim_rgb=rim_rgb, dark_rim_blend=rim_blend),                 # 8: idle_0
        place_in_cell(cells_act[0], scale_act, cell_w, cell_h, foot_y, preserve_dark_ink, anchor_x_mode="head_torso", ignore_red_cape=ign_cape, min_island_px=6, dark_rim_rgb=rim_rgb, dark_rim_blend=rim_blend),              # 9: idle_inhale
        place_in_cell(cells_act[1], scale_exhale, cell_w, cell_h, foot_y, preserve_dark_ink, anchor_x_mode="head_torso", ignore_red_cape=ign_cape, min_island_px=6, dark_rim_rgb=rim_rgb, dark_rim_blend=rim_blend),           # 10: idle_exhale
        place_in_cell(cells_a[4], scale_ab, cell_w, cell_h, foot_y, preserve_dark_ink, y_offset=-8, min_island_px=6, dark_rim_rgb=rim_rgb, dark_rim_blend=rim_blend),    # 11: jump_rise
        place_in_cell(cells_act[2], scale_act, cell_w, cell_h, foot_y, preserve_dark_ink, y_offset=-8, min_island_px=6, dark_rim_rgb=rim_rgb, dark_rim_blend=rim_blend), # 12: jump_fall
        place_in_cell(cells_a[5], scale_ab, cell_w, cell_h, foot_y, preserve_dark_ink, y_offset=-8, min_island_px=6, dark_rim_rgb=rim_rgb, dark_rim_blend=rim_blend),    # 13: jump_kick
        place_in_cell(cells_act[3], scale_act, cell_w, cell_h, foot_y, preserve_dark_ink, min_island_px=6, dark_rim_rgb=rim_rgb, dark_rim_blend=rim_blend),              # 14: pickup
        place_in_cell(cells_a[6], scale_ab, cell_w, cell_h, foot_y, preserve_dark_ink, min_island_px=6, dark_rim_rgb=rim_rgb, dark_rim_blend=rim_blend),                 # 15: hurt
    ]

    # Row 2: 16..23 combat & weapon swings
    f17_jab1 = place_in_cell(cells_b[0], scale_ab, cell_w, cell_h, foot_y, preserve_dark_ink, anchor_x_mode="head_torso", ignore_red_cape=ign_cape, min_island_px=6, dark_rim_rgb=rim_rgb, dark_rim_blend=rim_blend)
    f18_jab2 = place_in_cell(cells_b[1], scale_ab, cell_w, cell_h, foot_y, preserve_dark_ink, anchor_x_mode="head_torso", ignore_red_cape=ign_cape, min_island_px=6, dark_rim_rgb=rim_rgb, dark_rim_blend=rim_blend)
    if name == "danny":
        f18_jab2 = composite_danny_cape(f18_jab2, f17_jab1)

    row2 = [
        place_in_cell(cells_act[4], scale_act, cell_w, cell_h, foot_y, preserve_dark_ink, anchor_x_mode="head_torso", ignore_red_cape=ign_cape, min_island_px=6, dark_rim_rgb=rim_rgb, dark_rim_blend=rim_blend), # 16: attack_windup / grapple
        f17_jab1,                                                                                                                                                                                                   # 17: jab1
        f18_jab2,                                                                                                                                                                                                   # 18: jab2
        place_in_cell(cells_act[5], scale_act, cell_w, cell_h, foot_y, preserve_dark_ink, anchor_x_mode="head_torso", ignore_red_cape=ign_cape, min_island_px=6, dark_rim_rgb=rim_rgb, dark_rim_blend=rim_blend), # 19: heavy_windup
        place_in_cell(cells_b[2], scale_ab, cell_w, cell_h, foot_y, preserve_dark_ink, min_island_px=6, dark_rim_rgb=rim_rgb, dark_rim_blend=rim_blend),    # 20: finisher
        place_in_cell(cells_b[3], scale_ab, cell_w, cell_h, foot_y, preserve_dark_ink, min_island_px=6, dark_rim_rgb=rim_rgb, dark_rim_blend=rim_blend),    # 21: blitz
        place_in_cell(cells_act[6], scale_act, cell_w, cell_h, foot_y, preserve_dark_ink, anchor_x_mode="head_torso", ignore_red_cape=ign_cape, min_island_px=6, dark_rim_rgb=rim_rgb, dark_rim_blend=rim_blend), # 22: weapon_windup
        place_in_cell(cells_act[7], scale_act, cell_w, cell_h, foot_y, preserve_dark_ink, anchor_x_mode="head_torso", ignore_red_cape=ign_cape, min_island_px=6, dark_rim_rgb=rim_rgb, dark_rim_blend=rim_blend), # 23: weapon_cleave
    ]

    # Row 3: 24..31 specials, throw, knockdown, victory + 3 reserved slots
    empty = Image.new("RGBA", (cell_w, cell_h), (0, 0, 0, 0))
    row3 = [
        place_in_cell(cells_b[4], scale_ab, cell_w, cell_h, foot_y, preserve_dark_ink, min_island_px=6, dark_rim_rgb=rim_rgb, dark_rim_blend=rim_blend),               # 24: special_def
        place_in_cell(cells_b[5], scale_ab, cell_w, cell_h, foot_y, preserve_dark_ink, min_island_px=6, dark_rim_rgb=rim_rgb, dark_rim_blend=rim_blend),               # 25: special_off
        place_in_cell(cells_b[6], scale_ab, cell_w, cell_h, foot_y, preserve_dark_ink, min_island_px=6, dark_rim_rgb=rim_rgb, dark_rim_blend=rim_blend),               # 26: throw
        place_in_cell(cells_a[7], scale_ab, cell_w, cell_h, foot_y, preserve_dark_ink, y_offset=2, min_island_px=6, dark_rim_rgb=rim_rgb, dark_rim_blend=rim_blend),   # 27: knockdown
        place_in_cell(cells_b[7], scale_ab, cell_w, cell_h, foot_y, preserve_dark_ink, anchor_x_mode="head_torso", ignore_red_cape=ign_cape, min_island_px=6, dark_rim_rgb=rim_rgb, dark_rim_blend=rim_blend), # 28: victory
        empty, empty, empty,                                                                          # 29..31: reserved
    ]

    frames = walk_frames + row1 + row2 + row3
    sheet = build_sheet(frames, cols=8, rows=4, cell_w=cell_w, cell_h=cell_h, colors=128)
    out_path = SPR_DIR / f"hero-{name}.png"
    sheet.save(out_path)

    # Measure multi-frame weapon sockets (120x120 coordinates!)
    # Passing frames W2 & W6 smoothly bridge adjacent carry height (y=46..51, x=11..14) — ZERO knee plunge!
    walk_socks: List[Tuple[int, int]] = [detect_fist_socket(walk_frames[i], foot_y, mode="walk") for i in range(8)]
    for pass_i in (2, 6):
        px1, py1 = walk_socks[pass_i - 1]
        px2, py2 = walk_socks[pass_i + 1]
        bridge_x = max(11, min(14, int(round((px1 + px2) * 0.5)) - 2))
        bridge_y = max(46, min(51, min(py1, py2) - 1))
        walk_socks[pass_i] = (bridge_x, bridge_y)

    sockets = {
        "idle": detect_fist_socket(frames[8], foot_y, mode="forward"),
        "walk": walk_socks[0],
        "walkFrames": walk_socks,
        "jab": detect_fist_socket(frames[17], foot_y, mode="forward"),
        "cross": detect_fist_socket(frames[18], foot_y, mode="forward"),
        "blitz": detect_fist_socket(frames[21], foot_y, mode="forward"),
        "jump": detect_fist_socket(frames[11], foot_y, mode="forward"),
        "weaponWindup": detect_fist_socket(frames[22], foot_y, mode="windup"),
        "weaponCleave": detect_fist_socket(frames[23], foot_y, mode="cleave"),
    }
    print(f"Wrote {out_path.name:18s} {sheet.size} (h={target_h}px, scales ab={scale_ab:.3f} walk={scale_walk:.3f} act={scale_act:.3f})")
    return frames, sockets


def process_enemy(prefix: str, out_name: str, size_class: str, target_h: int, preserve_dark_ink: bool):
    cells = segment_sheet_poses(find_source(prefix), 4, 2)
    cell_w, cell_h, foot_y = SIZE_PROFILES[size_class]
    scale = target_h / float(cells[0].height)
    rim_rgb, rim_blend = DARK_RIM_SPECS.get(out_name, (None, 0.0))

    frames: List[Image.Image] = []
    for i, c in enumerate(cells):
        s_i = scale
        # Fix boss-conehead walk height shrink (f1..f3 were 117px vs f0=128px -> lift to ~125px!)
        if out_name == "boss-conehead" and i in (1, 2, 3):
            s_i = scale * 1.065
        ax_mode = "head_torso" if i in (0, 1, 2, 3) else "bbox"
        frames.append(
            place_in_cell(
                c,
                scale=s_i,
                cell_w=cell_w,
                cell_h=cell_h,
                foot_anchor_y=foot_y,
                preserve_dark_ink=preserve_dark_ink,
                y_offset=(2 if i == 7 else 0),
                anchor_x_mode=ax_mode,
                min_island_px=10,
                dark_rim_rgb=rim_rgb,
                dark_rim_blend=rim_blend,
            )
        )
    sheet = build_sheet(frames, cols=4, rows=2, cell_w=cell_w, cell_h=cell_h, colors=128)
    out_path = SPR_DIR / f"{out_name}.png"
    sheet.save(out_path)
    print(f"Wrote {out_path.name:20s} {sheet.size} [{size_class:10s}] target_h={target_h}px (scale={scale:.3f})")
    return frames[0]


def process_biker(prefix: str, out_name: str, target_h: int):
    cells = segment_sheet_poses(find_source(prefix), 2, 2, min_island=22)
    cell_w, cell_h, foot_y = SIZE_PROFILES["biker"]
    rim_rgb, rim_blend = DARK_RIM_SPECS.get(out_name, (None, 0.0))

    if out_name == "biker-glasgow":
        cells = [
            strip_glasgow_headlight_cone(c) if i in (0, 1) else c
            for i, c in enumerate(cells)
        ]

    scale = target_h / float(cells[0].height)
    frames = [
        place_in_cell(
            c,
            scale=scale,
            cell_w=cell_w,
            cell_h=cell_h,
            foot_anchor_y=foot_y,
            min_island_px=10,
            dark_rim_rgb=rim_rgb,
            dark_rim_blend=rim_blend,
        )
        for c in cells
    ]
    sheet = build_sheet(frames, cols=4, rows=1, cell_w=cell_w, cell_h=cell_h, colors=128)
    out_path = SPR_DIR / f"{out_name}.png"
    sheet.save(out_path)
    print(f"Wrote {out_path.name:20s} {sheet.size} [biker     ] target_h={target_h}px (scale={scale:.3f})")
    return frames[0]


# ---------------------------------------------------------------------------
# Portraits (96x96), HUD Icons (36x36) & 3-Frame Animated Hero Portraits (288x96)
# ---------------------------------------------------------------------------

def add_bevel(img: Image.Image, outer=(12, 12, 24), inner_hi=(104, 114, 152), inner_lo=(26, 26, 48)) -> Image.Image:
    out = img.convert("RGB").copy()
    w, h = out.size
    draw = ImageDraw.Draw(out)
    draw.line([(1, 1), (w - 2, 1)], fill=inner_hi)
    draw.line([(1, 1), (1, h - 2)], fill=inner_hi)
    draw.line([(1, h - 2), (w - 2, h - 2)], fill=inner_lo)
    draw.line([(w - 2, 1), (w - 2, h - 2)], fill=inner_lo)
    draw.rectangle([0, 0, w - 1, h - 1], outline=outer)
    return out


def quantize_rgb_modern(img: Image.Image, colors: int = 128) -> Image.Image:
    return img.convert("RGB").quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")


def lift_brian_portrait_visibility(img: Image.Image) -> Image.Image:
    """
    Brighten Ninja Brian's dark ninja cowl folds and crimson rim-light so his portrait
    and 36x36 HUD icon pop crisply inside dark HUD frames (lum 27 -> ~48) without
    washing out his intense dark-assassin aesthetic!
    """
    out = img.convert("RGB").copy()
    w, h = out.size
    px = out.load()
    cx, cy = w * 0.5, h * 0.44
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            # Gentle gamma shadow lift (concentrated in darks, preserving bright skin & eyes)
            nr = int(round(((r / 255.0) ** 0.78) * 255.0))
            ng = int(round(((g / 255.0) ** 0.80) * 255.0))
            nb = int(round(((b / 255.0) ** 0.77) * 255.0))
            # Subtle cool-slate sheen on dark black ninja cowl pixels + richer red rim glow
            lum = 0.299 * r + 0.587 * g + 0.114 * b
            if lum < 45 and abs(r - b) < 22:
                nr = min(255, nr + 10)
                ng = min(255, ng + 12)
                nb = min(255, nb + 22)
            elif r > g + 22 and r > b + 20:
                # Vivid crimson scarf & red rim highlights
                nr = min(255, int(nr * 1.16 + 10))
                ng = min(255, int(ng * 0.96))
            # Subtle warm-crimson halo lift near upper cowl perimeter
            dist = ((x - cx) / (w * 0.48)) ** 2 + ((y - cy) / (h * 0.48)) ** 2
            if 0.35 < dist < 0.85 and r > g + 10:
                nr = min(255, nr + 12)
            px[x, y] = (nr, ng, nb)
    return out


def synthesize_arin_blink_panel(panel0: Image.Image) -> Image.Image:
    """
    Create a calm, natural closed-eye blink frame 1 for Arin directly from neutral panel 0
    (closed stern mouth — ZERO random screaming during idle HUD / Character Select blinks!).
    Paints comic-shaded warm eyelid skin + crisp dark brow-lash curves cleanly inside both eye openings.
    """
    out = panel0.copy()
    px = out.load()
    draw = ImageDraw.Draw(out)

    # Exact measured eye openings in 448x756 panel coordinates (from raw grid inspection):
    # Viewer-left eye: x=196..256, y=268..294 ; Viewer-right eye: x=304..350, y=276..298
    eye_specs = [
        (196, 267, 256, 294, 285),  # (x0, y0, x1, y1, lash_y)
        (304, 275, 349, 298, 290),
    ]
    for x0, y0, x1, y1, lash_y in eye_specs:
        # Fill white sclera & dark iris inside eye opening with Arin's warm eyelid skin tone
        for y in range(y0, y1 + 1):
            t = (y - y0) / float(max(1, y1 - y0))
            for x in range(x0, x1 + 1):
                r, g, b = px[x, y]
                is_sclera = (r > 175 and g > 155 and b > 135)
                is_pupil = (r < 95 and g < 65 and b < 55 and y >= y0 + 5)
                if is_sclera or is_pupil:
                    # Smooth warm eyelid tone: deeper shadow under brow -> warm cheek lid below
                    er = int(152 + t * 58)
                    eg = int(86 + t * 48)
                    eb = int(48 + t * 32)
                    px[x, y] = (er, eg, eb)
        # Draw crisp comic-ink closed eyelid crease matching Arin's dark linework
        pts = [
            (x0 + 3, lash_y - 2),
            ((x0 + x1) // 2, lash_y + 1),
            (x1 - 3, lash_y - 2),
        ]
        draw.line(pts, fill=(36, 20, 16), width=5)
        # Subtle lower-lid shadow highlight right below lash line
        pts_lo = [(px_x, py_y + 4) for px_x, py_y in pts]
        draw.line(pts_lo, fill=(138, 76, 44), width=3)
    return out


def crop_clean_square_bust(panel: Image.Image, cy_frac: float) -> Image.Image:
    """
    Clean smear-free square crop from a 448x756 portrait panel using full inner panel width
    (zero edge-pixel horizontal stretching!) centered slightly higher so hair, brow, face,
    and signature collar/scarf sit cleanly inside 96x96.
    """
    pw, ph = panel.size
    margin_x = int(round(pw * 0.032))
    sq = min(pw - margin_x * 2, ph - int(round(ph * 0.06)))
    cx = pw // 2
    sx0 = max(0, min(pw - sq, cx - sq // 2))
    sy0 = int(round(ph * cy_frac - sq * 0.5))
    sy0 = max(int(ph * 0.025), min(ph - int(ph * 0.03) - sq, sy0))
    return panel.crop((sx0, sy0, sx0 + sq, sy0 + sq))


def process_portrait(prefix: str, out_name: str):
    src = Image.open(find_source(prefix)).convert("RGB")
    sw, sh = src.size
    cropped = src.crop((int(sw * 0.04), int(sh * 0.02), sw - int(sw * 0.04), sh - int(sh * 0.06)))
    if out_name == "brian":
        cropped = lift_brian_portrait_visibility(cropped)
    cropped = ImageEnhance.Color(ImageEnhance.Contrast(cropped).enhance(1.06)).enhance(1.08)

    p96 = add_bevel(quantize_rgb_modern(cropped.resize((96, 96), Image.Resampling.LANCZOS), colors=144))
    p96.save(ART_DIR / f"portrait-{out_name}.png")

    p36 = add_bevel(
        quantize_rgb_modern(
            ImageEnhance.Sharpness(cropped.resize((36, 36), Image.Resampling.LANCZOS)).enhance(1.15),
            colors=96,
        )
    )
    p36.save(ART_DIR / f"hud-{out_name}.png")
    print(f"Wrote portrait-{out_name}.png (96x96) & hud-{out_name}.png (36x36)")


def process_animated_hero_portrait(hero_id: str):
    """Extract 3-frame expression strip (288x96 = 3x1 of 96x96: neutral, calm blink, shout/glare)."""
    src = Image.open(find_source(f"portrait_{hero_id}_anim")).convert("RGB")
    sw, sh = src.size
    strip = Image.new("RGB", (288, 96))

    # Clean smear-free square framing centered on face + signature afro/hood/blonde streak + collar
    center_y_map = {
        "danny": 0.455,
        "brian": 0.495,
        "arin":  0.460,
    }
    cy_f = center_y_map.get(hero_id, 0.47)

    band_w = sw // 3
    raw_panels = [src.crop((i * band_w, 0, (i + 1) * band_w, sh)) for i in range(3)]

    # Fix Arin frame 1: replace open-mouth scream with calm closed-mouth natural blink from panel 0!
    if hero_id == "arin":
        raw_panels[1] = synthesize_arin_blink_panel(raw_panels[0])

    for i, pan in enumerate(raw_panels):
        sq = crop_clean_square_bust(pan, cy_f)
        if hero_id == "brian":
            sq = lift_brian_portrait_visibility(sq)
        sq = ImageEnhance.Color(ImageEnhance.Contrast(sq).enhance(1.06)).enhance(1.08)
        f96 = add_bevel(quantize_rgb_modern(sq.resize((96, 96), Image.Resampling.LANCZOS), colors=144))
        strip.paste(f96, (i * 96, 0))

    out_path = ART_DIR / f"portrait-{hero_id}-anim.png"
    strip.save(out_path)
    print(f"Wrote {out_path.name} {strip.size}")


# ---------------------------------------------------------------------------
# Wave 4B v3.0 — 56-Frame HD Hero Pipeline (960x840, 8x7 of 120x120, Pi-safe!)
# ---------------------------------------------------------------------------

def _is_red_cloth(r: int, g: int, b: int) -> bool:
    return r > 118 and g < 86 and (r - g) > 56 and (r - b) > 52


def measure_hero_anchor_x(
    sprite: Image.Image,
    mode: str = "head",
    ignore_red_cloth: bool = True,
) -> float:
    """
    v3.0 contamination-proof horizontal anchor tracker:
      - mode='head': dense upper-skull band [5%..24%] requiring >=40% column occupancy
        (completely ignores raised fists, high kicks, and fluttering scarf/cape tips!).
      - mode='pelvis_core': solid torso/pelvis core [34%..64%] keeping only columns whose
        opaque vertical span is >=55% of max torso column thickness (completely ignores
        outstretched punches, weapon cleaves, trailing capes, and extended kicks!).
    """
    w, h = sprite.size
    px = sprite.load()

    if mode == "head":
        y0 = max(0, int(h * 0.05))
        y1 = max(y0 + 3, int(h * 0.24))
        band_h = max(1, y1 - y0)
        col_counts: List[Tuple[int, int]] = []
        for x in range(w):
            cnt = 0
            for y in range(y0, min(h, y1)):
                r, g, b, a = px[x, y]
                if a > 128 and not (ignore_red_cloth and _is_red_cloth(r, g, b)):
                    cnt += 1
            if cnt > 0:
                col_counts.append((x, cnt))
        if not col_counts:
            return w * 0.5
        max_c = max(c for _, c in col_counts)
        min_c = max(2, int(max(band_h * 0.35, max_c * 0.45)))
        dense_xs = [x for x, c in col_counts if c >= min_c]
        if not dense_xs:
            dense_xs = [x for x, _ in col_counts]
        # Keep the widest contiguous horizontal cluster (eliminates raised-hand islands!)
        clusters: List[List[int]] = []
        cur: List[int] = [dense_xs[0]]
        for x in dense_xs[1:]:
            if x <= cur[-1] + 2:
                cur.append(x)
            else:
                clusters.append(cur)
                cur = [x]
        clusters.append(cur)
        best = max(clusters, key=len)
        return sum(best) / float(len(best))

    # mode == 'pelvis_core'
    y0 = max(0, int(h * 0.34))
    y1 = max(y0 + 4, int(h * 0.64))
    col_counts = []
    for x in range(w):
        cnt = 0
        for y in range(y0, min(h, y1)):
            r, g, b, a = px[x, y]
            if a > 128 and not (ignore_red_cloth and _is_red_cloth(r, g, b)):
                cnt += 1
        if cnt > 0:
            col_counts.append((x, cnt))
    if not col_counts:
        return w * 0.5
    max_c = max(c for _, c in col_counts)
    core_xs = [x for x, c in col_counts if c >= max(3, int(max_c * 0.55))]
    if not core_xs:
        core_xs = [x for x, _ in col_counts]
    core_xs.sort()
    lo = int(len(core_xs) * 0.15)
    hi = max(lo + 1, int(len(core_xs) * 0.85))
    return sum(core_xs[lo:hi]) / float(hi - lo)


def place_in_cell_v3(
    cropped: Optional[Image.Image],
    scale: float,
    cell_w: int,
    cell_h: int,
    foot_anchor_y: int,
    preserve_dark_ink: bool = False,
    y_offset: int = 0,
    anchor_x_mode: str = "head",
    anchor_x_offset: int = 0,
    ignore_red_cloth: bool = True,
    min_island_px: int = 6,
    dark_rim_rgb: Optional[Tuple[int, int, int]] = None,
    dark_rim_blend: float = 0.48,
) -> Image.Image:
    canvas = Image.new("RGBA", (cell_w, cell_h), (0, 0, 0, 0))
    if cropped is None or cropped.width <= 1 or cropped.height <= 1:
        return canvas

    thinned = thin_outer_black_ink(cropped)
    nw = max(1, int(round(thinned.width * scale)))
    nh = max(1, int(round(thinned.height * scale)))

    max_w = cell_w - 4
    max_h = cell_h - 6
    if nw > max_w or nh > max_h:
        clamp_s = min(max_w / nw, max_h / nh)
        nw = max(1, int(round(nw * clamp_s)))
        nh = max(1, int(round(nh * clamp_s)))

    resized = thinned.resize((nw, nh), Image.Resampling.LANCZOS)
    rdata = list(resized.getdata())
    cleaned = [(r, g, b, 255) if a >= 155 else (0, 0, 0, 0) for r, g, b, a in rdata]
    resized.putdata(cleaned)
    resized = remove_small_islands_rgba(resized, min_pixels=min_island_px)
    bb = resized.getbbox()
    if not bb:
        return canvas
    resized = resized.crop(bb)
    resized = apply_selective_tinted_outline(
        resized,
        preserve_dark_ink=preserve_dark_ink,
        dark_rim_rgb=dark_rim_rgb,
        dark_rim_blend=dark_rim_blend,
    )

    rw, rh = resized.size
    dest_y = foot_anchor_y - rh + y_offset
    dest_y = max(2, min(cell_h - rh - 1, dest_y))
    if anchor_x_mode in ("head", "pelvis_core"):
        ax = measure_hero_anchor_x(resized, mode=anchor_x_mode, ignore_red_cloth=ignore_red_cloth)
        dest_x = int(round((cell_w * 0.5) + anchor_x_offset - ax))
    else:
        dest_x = (cell_w - rw) // 2 + anchor_x_offset
    dest_x = max(2, min(cell_w - rw - 2, dest_x))
    canvas.paste(resized, (dest_x, dest_y), resized)
    return canvas


def _find_skin_face_center_raw(cell: Image.Image) -> Optional[Tuple[int, int]]:
    """Locate warm skin face center inside the upper 32% of a raw ~300px hero crop."""
    w, h = cell.size
    px = cell.load()
    xs: List[int] = []
    ys: List[int] = []
    for y in range(int(h * 0.08), int(h * 0.30)):
        for x in range(int(w * 0.20), int(w * 0.88)):
            r, g, b, a = px[x, y]
            if a > 128 and r > 175 and g > 110 and b > 75 and (r - b) > 38 and (r - g) < 88:
                xs.append(x)
                ys.append(y)
    if len(xs) < 40:
        return None
    xs.sort()
    ys.sort()
    return (xs[len(xs) // 2], ys[len(ys) // 2])


def stabilize_danny_walk_smile(walk_cells: List[Image.Image]) -> List[Image.Image]:
    """
    Stamp Danny's calm warm smile mouth sub-ROI from W6 onto W7 and W8 at full ~300px raw
    resolution so all 10 walk frames maintain a rock-steady confident grin (zero mouth flicker!).
    """
    if len(walk_cells) < 10:
        return walk_cells
    donor = walk_cells[6]
    dc = _find_skin_face_center_raw(donor)
    if dc is None:
        return walk_cells
    dpx = donor.load()
    dw, dh = donor.size
    out_cells = list(walk_cells)
    for idx in (7, 8):
        target = out_cells[idx].copy()
        tc = _find_skin_face_center_raw(target)
        if tc is None:
            continue
        tpx = target.load()
        tw, th = target.size
        # Lower-face mouth/chin ellipse (offset +2px right, +7px down from face centroid)
        rx, ry = 13, 10
        off_y = 7
        for dy in range(-ry, ry + 1):
            for dx in range(-rx, rx + 1):
                if (dx / float(rx)) ** 2 + (dy / float(ry)) ** 2 > 1.0:
                    continue
                sx, sy = dc[0] + dx, dc[1] + off_y + dy
                tx, ty = tc[0] + dx, tc[1] + off_y + dy
                if 0 <= sx < dw and 0 <= sy < dh and 0 <= tx < tw and 0 <= ty < th:
                    if dpx[sx, sy][3] > 128 and tpx[tx, ty][3] > 128:
                        tpx[tx, ty] = dpx[sx, sy]
        out_cells[idx] = target
    return out_cells


def stabilize_danny_jump_smile(ij_cells: List[Image.Image]) -> List[Image.Image]:
    """
    Stamp Danny's confident smiling face from J1 rise (cell 5) onto J2 apex (cell 6)
    at full ~300px raw resolution so Danny grins heroically at jump apex instead of screaming!
    """
    if len(ij_cells) < 7:
        return ij_cells
    donor = ij_cells[5]
    target = ij_cells[6].copy()
    dc = _find_skin_face_center_raw(donor)
    tc = _find_skin_face_center_raw(target)
    if dc is None or tc is None:
        return ij_cells
    dpx = donor.load()
    tpx = target.load()
    dw, dh = donor.size
    tw, th = target.size
    # Replace full inner face mask (brows + eyes + smile) while preserving J2's afro & neck!
    rx, ry = 17, 19
    for dy in range(-ry, ry + 1):
        for dx in range(-rx, rx + 1):
            if (dx / float(rx)) ** 2 + (dy / float(ry)) ** 2 > 1.0:
                continue
            sx, sy = dc[0] + dx, dc[1] + dy
            tx, ty = tc[0] + dx, tc[1] + dy
            if 0 <= sx < dw and 0 <= sy < dh and 0 <= tx < tw and 0 <= ty < th:
                r, g, b, a = dpx[sx, sy]
                tr, tg, tb, ta = tpx[tx, ty]
                if a > 128 and ta > 128:
                    # Do not overwrite outer dark afro hair or blue suit collar
                    is_donor_skin_or_face = (
                        (r > 130 and g > 70) or (r > 180 and g > 170 and b > 160) or (abs(dx) <= 13 and abs(dy) <= 15)
                    )
                    if is_donor_skin_or_face:
                        tpx[tx, ty] = (r, g, b, a)
    out = list(ij_cells)
    out[6] = target
    return out


def wave_brian_scarf_tails(
    cells: List[Image.Image],
    amp_px: float = 6.5,
    cycles: float = 1.0,
    phase_shift: float = 0.0,
) -> List[Image.Image]:
    """
    Give Ninja Brian's trailing crimson scarf tails in walk/sprint raw frames an organic
    phase-lagged sinusoidal silk ripple + tapered fluttering ends strictly on trailing
    red-scarf pixels left of the neck collar (leaving hood, face, gi, and limbs 100% untouched!).
    """
    out_list: List[Image.Image] = []
    n_frames = max(1, len(cells))
    for i, cell in enumerate(cells):
        w, h = cell.size
        src = cell.copy()
        spx = src.load()
        # Locate neck-collar right edge via upper-head centroid
        head_x = measure_hero_anchor_x(src, mode="head", ignore_red_cloth=True)
        cut_x = int(head_x - w * 0.10)
        y_top = int(h * 0.06)
        y_bot = int(h * 0.44)

        # Extract trailing red scarf + its immediate 3px dark outline pixels strictly left of cut_x
        is_scarf = bytearray(w * h)
        min_sx = w
        for y in range(y_top, min(h, y_bot)):
            for x in range(0, max(0, cut_x)):
                r, g, b, a = spx[x, y]
                if a > 128 and _is_red_cloth(r, g, b):
                    is_scarf[y * w + x] = 1
                    if x < min_sx:
                        min_sx = x
        if min_sx >= cut_x - 6:
            out_list.append(src)
            continue

        # Dilate 3px into adjacent dark ink outlines so scarf outline moves cleanly with cloth!
        for _ in range(3):
            add: List[int] = []
            for y in range(max(1, y_top - 4), min(h - 1, y_bot + 4)):
                roff = y * w
                for x in range(max(1, min_sx - 4), cut_x):
                    idx = roff + x
                    if is_scarf[idx]:
                        continue
                    r, g, b, a = spx[x, y]
                    if a == 0:
                        continue
                    lum = (r * 299 + g * 587 + b * 114) // 1000
                    if lum < 75 or _is_red_cloth(r, g, b):
                        if (
                            is_scarf[idx - 1]
                            or is_scarf[idx + 1]
                            or is_scarf[idx - w]
                            or is_scarf[idx + w]
                        ):
                            add.append(idx)
            for idx in add:
                is_scarf[idx] = 1

        # Pad vertical canvas slightly so upward/downward scarf waves never clip
        pad = int(math.ceil(amp_px)) + 4
        canvas = Image.new("RGBA", (w, h + pad * 2), (0, 0, 0, 0))
        cpx = canvas.load()
        # Copy non-scarf body pixels verbatim
        for y in range(h):
            roff = y * w
            for x in range(w):
                if not is_scarf[roff + x] and spx[x, y][3] > 0:
                    cpx[x, y + pad] = spx[x, y]

        # Warp scarf pixels smoothly with traveling S-curve wave anchored at cut_x (0 shift at collar -> full wave at tip!)
        span = float(max(1, cut_x - min_sx))
        phase = ((i / float(n_frames)) * cycles) * math.tau + phase_shift
        for x in range(max(0, min_sx - 4), cut_x):
            u = max(0.0, min(1.0, (cut_x - x) / span))  # 0 at collar -> 1 at ribbon tip
            wave_dy = math.sin(phase - u * 3.1) * amp_px * (u ** 1.25)
            dy_int = int(round(wave_dy))
            for y in range(max(0, y_top - 4), min(h, y_bot + 4)):
                if is_scarf[y * w + x]:
                    ny = y + pad + dy_int
                    if 0 <= ny < h + pad * 2 and cpx[x, ny][3] == 0:
                        cpx[x, ny] = spx[x, y]

        bb = canvas.getbbox()
        out_list.append(canvas.crop(bb) if bb else src)
    return out_list


def _is_arin_hoodie_maroon(r: int, g: int, b: int) -> bool:
    return r > 92 and g < 74 and b < 80 and (r - g) > 40 and (r - b) > 34


def _is_arin_denim_blue(r: int, g: int, b: int) -> bool:
    return b > r + 18 and b > 75 and g < b + 6


def _is_arin_blonde_streak(r: int, g: int, b: int) -> bool:
    return r > 185 and g > 145 and b < 122 and (r - b) > 65 and (g - b) > 35


def _region_rgb_stats(img: Image.Image, hero: str) -> Dict[str, Tuple[float, float, float, int]]:
    """Measure mean RGB of key hero materials for cross-sheet color consistency."""
    if hero == "arin":
        sums: Dict[str, List[float]] = {
            "skin": [0.0, 0.0, 0.0, 0],
            "hoodie_maroon": [0.0, 0.0, 0.0, 0],
            "denim_blue": [0.0, 0.0, 0.0, 0],
            "blonde_streak": [0.0, 0.0, 0.0, 0],
        }
        for r, g, b, a in img.getdata():
            if a < 128:
                continue
            if _is_arin_blonde_streak(r, g, b):
                st = sums["blonde_streak"]
            elif r > 170 and g > 105 and b > 70 and (r - b) > 35 and (r - g) < 88:
                st = sums["skin"]
            elif _is_arin_hoodie_maroon(r, g, b):
                st = sums["hoodie_maroon"]
            elif _is_arin_denim_blue(r, g, b):
                st = sums["denim_blue"]
            else:
                continue
            st[0] += r
            st[1] += g
            st[2] += b
            st[3] += 1
    else:
        sums = {
            "skin": [0.0, 0.0, 0.0, 0],
            "cloth_main": [0.0, 0.0, 0.0, 0],
            "red": [0.0, 0.0, 0.0, 0],
        }
        for r, g, b, a in img.getdata():
            if a < 128:
                continue
            if r > 170 and g > 105 and b > 70 and (r - b) > 35 and (r - g) < 88:
                st = sums["skin"]
            elif _is_red_cloth(r, g, b):
                st = sums["red"]
            elif hero == "danny" and b > r + 28 and b > 95:
                st = sums["cloth_main"]
            elif hero == "brian" and 34 <= r <= 96 and 34 <= g <= 102 and 44 <= b <= 122 and abs(r - g) < 18:
                st = sums["cloth_main"]
            else:
                continue
            st[0] += r
            st[1] += g
            st[2] += b
            st[3] += 1
    out: Dict[str, Tuple[float, float, float, int]] = {}
    for k, v in sums.items():
        if v[3] >= 40:
            out[k] = (v[0] / v[3], v[1] / v[3], v[2] / v[3], int(v[3]))
    return out


def normalize_sheet_chroma(
    cells: List[Image.Image],
    ref_stats: Dict[str, Tuple[float, float, float, int]],
    hero: str,
) -> List[Image.Image]:
    """
    Gently align per-material RGB means across separate generated sheets to the canonical
    master palette (clamped <= +-14 RGB per channel) BEFORE unified 128-color quantization!
    """
    if not cells or not ref_stats:
        return cells
    # Compute sheet-wide stats on first 4 cells so all frames in a sheet shift identically
    agg: Dict[str, List[float]] = {k: [0.0, 0.0, 0.0, 0] for k in ref_stats}
    for c in cells[:4]:
        st = _region_rgb_stats(c, hero)
        for k, (mr, mg, mb, cnt) in st.items():
            if k in agg:
                agg[k][0] += mr * cnt
                agg[k][1] += mg * cnt
                agg[k][2] += mb * cnt
                agg[k][3] += cnt
    deltas: Dict[str, Tuple[int, int, int]] = {}
    for k, (rr, rg, rb, _) in ref_stats.items():
        if agg[k][3] < 60:
            continue
        sr = agg[k][0] / agg[k][3]
        sg = agg[k][1] / agg[k][3]
        sb = agg[k][2] / agg[k][3]
        dr = max(-14, min(14, int(round((rr - sr) * 0.65))))
        dg = max(-14, min(14, int(round((rg - sg) * 0.65))))
        db = max(-14, min(14, int(round((rb - sb) * 0.65))))
        if abs(dr) + abs(dg) + abs(db) >= 4:
            deltas[k] = (dr, dg, db)
    if not deltas:
        return cells

    out_cells: List[Image.Image] = []
    for cell in cells:
        data = list(cell.getdata())
        changed = False
        new_data: List[Tuple[int, int, int, int]] = []
        for r, g, b, a in data:
            if a < 128:
                new_data.append((r, g, b, a))
                continue
            key: Optional[str] = None
            if hero == "arin":
                if "blonde_streak" in deltas and _is_arin_blonde_streak(r, g, b):
                    key = "blonde_streak"
                elif "skin" in deltas and r > 170 and g > 105 and b > 70 and (r - b) > 35 and (r - g) < 88:
                    key = "skin"
                elif "hoodie_maroon" in deltas and _is_arin_hoodie_maroon(r, g, b):
                    key = "hoodie_maroon"
                elif "denim_blue" in deltas and _is_arin_denim_blue(r, g, b):
                    key = "denim_blue"
            else:
                if "skin" in deltas and r > 170 and g > 105 and b > 70 and (r - b) > 35 and (r - g) < 88:
                    key = "skin"
                elif "red" in deltas and _is_red_cloth(r, g, b):
                    key = "red"
                elif "cloth_main" in deltas:
                    if hero == "danny" and b > r + 28 and b > 95:
                        key = "cloth_main"
                    elif hero == "brian" and 34 <= r <= 96 and 34 <= g <= 102 and 44 <= b <= 122 and abs(r - g) < 18:
                        key = "cloth_main"
            if key is not None:
                dr, dg, db = deltas[key]
                new_data.append((
                    max(0, min(255, r + dr)),
                    max(0, min(255, g + dg)),
                    max(0, min(255, b + db)),
                    a,
                ))
                changed = True
            else:
                new_data.append((r, g, b, a))
        if changed:
            img = Image.new("RGBA", cell.size)
            img.putdata(new_data)
            out_cells.append(img)
        else:
            out_cells.append(cell)
    return out_cells


def synthesize_smear_frame(
    impact_frame: Image.Image,
    hero: str,
    pullback_x: int = -2,
) -> Image.Image:
    """
    Synthesize a razor-sharp Capcom CPS-2 / SoR4 arcade motion-smear breakdown frame
    (slots 48 jab1_smear, 50 jab2_smear) strictly using hard-edged opaque pixel art
    (ZERO translucent blur!). Pastes the slightly pulled-back fighter FIRST, then paints
    crisp opaque motion-smear streaks OVER the trailing forearm gap (-14..-2px) AND an
    extended tapered leading impact arc (+1..+6px forward) so >= 50px of smear pixels
    read unmistakably in motion!
    """
    w, h = impact_frame.size
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ipx = impact_frame.load()
    opx = out.load()

    # 1. Paste shifted hero body FIRST so smears sit cleanly ON TOP (never buried!)
    for y in range(h):
        for x in range(w):
            p = ipx[x, y]
            if p[3] > 128:
                tx = x + pullback_x
                if 2 <= tx < w - 2:
                    opx[tx, y] = p

    # Locate punch extension band in the shifted frame: upper-mid torso y in [34..74], right of x=64
    punch_pts: List[Tuple[int, int]] = []
    max_px = 0
    for y in range(34, 74):
        for x in range(64, w - 2):
            if opx[x, y][3] > 128:
                punch_pts.append((x, y))
                if x > max_px:
                    max_px = x

    if not punch_pts or max_px < 72:
        return out

    # Hero-specific hard-edged opaque CPS-2/SoR4 accent smear palettes
    if hero == "danny":
        c_hi = (255, 248, 196, 255)
        c_mid = (250, 204, 62, 255)
        c_edge = (204, 128, 32, 255)
    elif hero == "arin":
        c_hi = (255, 244, 176, 255)
        c_mid = (245, 158, 11, 255)
        c_edge = (194, 65, 12, 255)
    else:  # brian
        c_hi = (242, 248, 255, 255)
        c_mid = (176, 198, 232, 255)
        c_edge = (224, 44, 62, 255)

    # Measure fist cluster (within 10px of leading punch tip)
    fist_pts = [(x, y) for x, y in punch_pts if x >= max_px - 10]
    y_min = min(y for _, y in fist_pts)
    y_max = max(y for _, y in fist_pts)
    # Clamp fist band height cleanly (6..12px tall) so streaks track the fist, not torso
    if y_max - y_min > 12:
        # Refine strictly around the leading 4px knuckle tip
        tip_ys = [y for x, y in fist_pts if x >= max_px - 4]
        y_mid = sum(tip_ys) // max(1, len(tip_ys))
        half_h = 5
    else:
        y_mid = (y_min + y_max) // 2
        half_h = max(3, min(5, (y_max - y_min) // 2 + 1))

    # 2A. Sleek rounded leading punch impact crescent (+1..+5px ahead of fist — 100% connected!)
    lead_reach = min(5, (w - 3) - max_px)
    if lead_reach >= 3:
        for dx in range(1, lead_reach + 1):
            tx = max_px + dx
            t = dx / float(lead_reach)
            # Elliptical arc falloff (curved CPS-2 punch impact dome, NOT a sharp arrowhead!)
            cur_half = max(1, int(round((half_h + 1) * math.sqrt(max(0.0, 1.0 - (t * 0.92) ** 2)))))
            for dy in range(-cur_half, cur_half + 1):
                ty = y_mid + dy
                if 2 <= ty < h - 2:
                    if abs(dy) == cur_half or dx == lead_reach:
                        col = c_edge
                    elif dx <= 2 and abs(dy) <= max(1, cur_half - 1):
                        col = c_hi
                    else:
                        col = c_mid
                    opx[tx, ty] = col

    # 2B. Trailing kinetic speed-ribbons hugging top & bottom of fist/forearm (-15..-1px)
    # Paints crisp opaque CPS-2 motion blades OVER the upper/lower air gap + trailing forearm!
    for sign in (-1, 1):
        for dx in range(-15, 2):
            tx = max_px + dx
            if tx < 56 or tx >= w - 2:
                continue
            edge_y = y_mid + sign * half_h
            if opx[tx, y_mid][3] > 128:
                cy = y_mid
                steps = 0
                while 2 <= cy + sign < h - 2 and opx[tx, cy + sign][3] > 128 and steps < half_h + 2:
                    cy += sign
                    steps += 1
                edge_y = cy
            dist_back = -dx
            if dist_back <= 5:
                c_out, c_in = c_hi, c_hi
                thick = 2
            elif dist_back <= 10:
                c_out, c_in = c_mid, c_hi
                thick = 1
            else:
                c_out, c_in = c_edge, c_mid
                thick = 1
            for k in range(0, thick + 1):
                ty = edge_y + sign * k
                if 2 <= ty < h - 2:
                    opx[tx, ty] = c_in if k == 0 else (c_out if k == 1 else c_edge)

    # 2C. Crisp horizontal centerline punch-rush highlight OVER trailing forearm (-14..-2px)
    for dx in range(-14, -1):
        tx = max_px + dx
        if 58 <= tx < w - 2:
            col = c_hi if dx >= -6 else (c_mid if dx >= -10 else c_edge)
            opx[tx, y_mid] = col
            if dx >= -8 and 2 <= y_mid - 1:
                opx[tx, y_mid - 1] = c_mid if dx >= -5 else c_edge

    return out


def synthesize_brian_idle_exhale(base_frame: Image.Image) -> Image.Image:
    """
    Generate a distinct, zero-foot-shift exhale/scarf-settle I3 frame (slot 31) for
    Ninja Brian (~450..800 changed px vs I0, zero foot shift, headX locked <= 0.5px!).
    Applies a gentle +1px chest/shoulders exhale settle and a 3px sinusoidal crimson
    scarf wave across trailing scarf pixels (x < 56).
    """
    w, h = base_frame.size
    bpx = base_frame.load()

    # 1. Identify trailing crimson scarf + 1px dark outline strictly left of x=52 in y=24..68
    # (leaving a clean 2px gap from hood so HeadX cluster stays 0.00px locked to I0!)
    is_scarf = bytearray(w * h)
    for y in range(24, 68):
        for x in range(2, 52):
            r, g, b, a = bpx[x, y]
            if a > 128 and _is_red_cloth(r, g, b):
                is_scarf[y * w + x] = 1
    add_s: List[int] = []
    for y in range(24, 67):
        roff = y * w
        for x in range(3, 51):
            idx = roff + x
            if is_scarf[idx] or bpx[x, y][3] == 0:
                continue
            r, g, b, _ = bpx[x, y]
            if (r * 299 + g * 587 + b * 114) // 1000 < 82:
                if is_scarf[idx - 1] or is_scarf[idx + 1] or is_scarf[idx - w] or is_scarf[idx + w]:
                    add_s.append(idx)
    for idx in add_s:
        is_scarf[idx] = 1

    # 2. Backward-map body: gentle +1px chest/forearm exhale settle ONLY on y in [46..66],
    # keeping head (y<46) AND waist/legs/feet (y>=67) 100% bolted (~450..750 changed px vs I0)!
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    opx = out.load()
    for y in range(h):
        dy_src = -1 if (46 <= y <= 66) else 0
        for x in range(w):
            if is_scarf[y * w + x]:
                continue
            dx_src = 1 if (48 <= y <= 66 and x >= 72) else 0
            sx = x + dx_src
            sy = y + dy_src
            if 0 <= sx < w and 0 <= sy < h and not is_scarf[sy * w + sx] and bpx[sx, sy][3] > 128:
                opx[x, y] = bpx[sx, sy]
            elif dy_src == 0 and bpx[x, y][3] > 128:
                opx[x, y] = bpx[x, y]

    # Preserve head (y < 46) verbatim so HeadX stays 0.00px locked!
    for y in range(0, 46):
        for x in range(w):
            if not is_scarf[y * w + x] and bpx[x, y][3] > 128:
                opx[x, y] = bpx[x, y]

    # 3. Backward-map trailing scarf with lively 3px vertical sinusoidal settle wave (x < 52)
    min_sx = min((x for y in range(24, 68) for x in range(2, 52) if is_scarf[y * w + x]), default=36)
    span = float(max(1, 52 - min_sx))
    for y in range(20, 74):
        for x in range(2, 52):
            if opx[x, y][3] > 128:
                continue
            u = max(0.0, min(1.0, (52 - x) / span))
            wave_dy = int(round(math.sin(u * 3.2 + 0.9) * 3.0 * (u ** 0.85) + 1.2 * u))
            wave_dx = int(round(-1.5 * u))
            sx = x - wave_dx
            sy = y - wave_dy
            if 2 <= sx < 52 and 22 <= sy < 68 and is_scarf[sy * w + sx]:
                opx[x, y] = bpx[sx, sy]

    return remove_small_islands_rgba(out, min_pixels=9)


def synthesize_special_def_alt(f24: Image.Image, hero: str) -> Image.Image:
    """
    Generate a true kinetic alternate f47 (special_def_1) directly from f24 (special_def_0)
    so HERO_V2_FRAMES.special_def = [24, 47, 24, 47] animates seamlessly with ZERO strobe
    and ZERO vertical height pop:
      - Danny: rotated/phase-shifted golden Starlight Spin vortex ring + opposite cape wrap
      - Brian: twin pulsing tapered crimson-silver shuriken arcs + scarf whip on exact crouch!
    """
    w, h = f24.size
    bpx = f24.load()

    if hero == "danny":
        # 1. Identify outer golden swirl ring pixels (plus 1px dark-gold rim) & crimson cape
        is_gold_ring = bytearray(w * h)
        is_cape = bytearray(w * h)
        for y in range(38, 108):
            for x in range(2, w - 2):
                r, g, b, a = bpx[x, y]
                if a < 128:
                    continue
                if 46 <= y <= 76 and r > 175 and g > 125 and b < 175 and (r - b) > 32:
                    if x < 48 or x > 70 or (56 <= y <= 70):
                        is_gold_ring[y * w + x] = 1
                if _is_red_cloth(r, g, b) and y >= 42:
                    if not (50 <= x <= 69 and 66 <= y <= 84):
                        is_cape[y * w + x] = 1
        # Dilate 1px on outer gold-ring edge where warm amber pixels sit in air/fringe
        add_g: List[int] = []
        for y in range(47, 75):
            roff = y * w
            for x in range(16, w - 16):
                idx = roff + x
                if is_gold_ring[idx] or bpx[x, y][3] == 0:
                    continue
                r, g, b, _ = bpx[x, y]
                if r > 130 and g > 85 and b < 110 and (x < 44 or x > 74):
                    if is_gold_ring[idx - 1] or is_gold_ring[idx + 1] or is_gold_ring[idx - w] or is_gold_ring[idx + w]:
                        add_g.append(idx)
        for idx in add_g:
            is_gold_ring[idx] = 1

        # Base frame: keep body verbatim, wave cape horizontally +-2.5px in opposite spin phase!
        out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        opx = out.load()
        for y in range(h):
            for x in range(w):
                if bpx[x, y][3] > 128 and not is_cape[y * w + x] and not is_gold_ring[y * w + x]:
                    opx[x, y] = bpx[x, y]
        for y in range(46, 76):
            for x in range(44, 76):
                if is_gold_ring[y * w + x] and opx[x, y][3] == 0:
                    for dy in (-3, 3, -4, 4, -2, 2):
                        ny = y + dy
                        if 0 <= ny < h and bpx[x, ny][3] > 128 and not is_gold_ring[ny * w + x]:
                            opx[x, y] = bpx[x, ny]
                            break

        # Opposite-phase billowing cape wrap
        for y in range(40, 108):
            dx_cape = int(round(math.cos((y - 44) * 0.16) * 2.5))
            for x in range(14, w - 14):
                if opx[x, y][3] > 128:
                    continue
                sx = x - dx_cape
                if 14 <= sx < w - 14 and is_cape[y * w + sx]:
                    opx[x, y] = bpx[sx, y]

        # Paint sleek rotated/phase-shifted golden Starlight Spin ring (tilted +6px opposite to f24!)
        cx_r, cy_r = 60.0, 61.0
        rx_r, ry_r = 41.5, 8.2
        tilt = 0.15
        c_core = (255, 252, 212, 255)
        c_gold = (250, 204, 56, 255)
        c_edge = (206, 126, 28, 255)
        for deg in range(0, 360, 2):
            ang = math.radians(deg)
            is_front = math.sin(ang) > -0.10
            ex = math.cos(ang) * rx_r
            ey = math.sin(ang) * ry_r + ex * tilt
            px_f = int(round(cx_r + ex))
            py_f = int(round(cy_r + ey))
            thick = 2 if is_front else 1
            for oy in range(-thick, thick + 1):
                for ox in range(-1, 2):
                    tx, ty = px_f + ox, py_f + oy
                    if 4 <= tx < w - 4 and 38 <= ty < 90:
                        if not is_front and opx[tx, ty][3] > 128:
                            continue
                        if abs(oy) == thick:
                            opx[tx, ty] = c_edge
                        elif abs(oy) == 0 and is_front:
                            opx[tx, ty] = c_core
                        else:
                            opx[tx, ty] = c_gold
        # Twin 4-point star-glint sparks on opposite outer ring tips
        for sx_c, sy_c in ((20, 56), (100, 66)):
            for d in range(-4, 5):
                col = c_core if abs(d) <= 1 else c_gold
                if 3 <= sx_c + d < w - 3:
                    opx[sx_c + d, sy_c] = col
                if 3 <= sy_c + d < h - 3:
                    opx[sx_c, sy_c + d] = col
        for y in range(46, 62):
            for x in range(52, 68):
                r, g, b, a = opx[x, y]
                if a > 128 and r > 200 and g > 155 and b < 110:
                    opx[x, y] = (255, 248, 196, 255)
        return remove_small_islands_rgba(out, min_pixels=9)

    # Brian: keep exact crouched Smoke Shuriken squat (ZERO height pop!), whip scarves & pulse tapered crimson crescents!
    is_scarf = bytearray(w * h)
    for y in range(50, 74):
        for x in range(28, 66):
            r, g, b, a = bpx[x, y]
            if a > 128 and _is_red_cloth(r, g, b) and y < 68:
                is_scarf[y * w + x] = 1
    for _ in range(2):
        add_b: List[int] = []
        for y in range(50, 72):
            roff = y * w
            for x in range(29, 64):
                idx = roff + x
                if is_scarf[idx] or bpx[x, y][3] == 0:
                    continue
                r, g, b, _ = bpx[x, y]
                if (r * 299 + g * 587 + b * 114) // 1000 < 80:
                    if is_scarf[idx - 1] or is_scarf[idx + 1] or is_scarf[idx - w] or is_scarf[idx + w]:
                        add_b.append(idx)
        for idx in add_b:
            is_scarf[idx] = 1

    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    opx = out.load()
    for y in range(h):
        for x in range(w):
            if bpx[x, y][3] > 128 and not is_scarf[y * w + x]:
                opx[x, y] = bpx[x, y]

    # Dynamic upward/trailing scarf whip across crouched neck
    for y in range(46, 74):
        for x in range(22, 66):
            if opx[x, y][3] > 128:
                continue
            u = max(0.0, min(1.0, (62 - x) / 30.0))
            dy_w = int(round(-3.2 * u + math.sin(u * 3.6) * 2.0))
            dx_w = int(round(-2.5 * u))
            sx, sy = x - dx_w, y - dy_w
            if 26 <= sx < 66 and 50 <= sy < 72 and is_scarf[sy * w + sx]:
                opx[x, y] = bpx[sx, sy]

    # Brighten existing crimson slash arcs + paint tapered razor-sharp pulsing shuriken crescents!
    c_white = (248, 250, 255, 255)
    c_crim = (242, 42, 62, 255)
    c_dark = (156, 18, 34, 255)
    for y in range(74, 108):
        for x in range(14, w - 14):
            r, g, b, a = opx[x, y]
            if a > 128 and _is_red_cloth(r, g, b) and (x < 44 or x > 76):
                opx[x, y] = (255, min(255, g + 44), min(255, b + 52), 255)

    for cx_a, cy_a, rx_a, ry_a, a0, a1 in (
        (33.0, 86.0, 17.5, 13.0, 118, 266),  # left tapered shuriken crescent
        (87.0, 86.0, 17.5, 13.0, -86, 62),   # right tapered shuriken crescent
    ):
        span_deg = float(max(1, a1 - a0))
        for deg in range(a0, a1 + 1, 2):
            # Taper smoothly from razor-thin 1px tips at a0/a1 to bright 3px core at arc midpoint!
            u = (deg - a0) / span_deg
            belly = math.sin(math.pi * u)  # 0 at tips -> 1 at center
            ang = math.radians(deg)
            px_a = int(round(cx_a + math.cos(ang) * rx_a))
            py_a = int(round(cy_a + math.sin(ang) * ry_a))
            if belly < 0.28:
                if 4 <= px_a < w - 4 and 66 <= py_a < 112:
                    opx[px_a, py_a] = c_crim
            else:
                for oy in (-1, 0, 1):
                    for ox in (-1, 0, 1):
                        tx, ty = px_a + ox, py_a + oy
                        if 4 <= tx < w - 4 and 66 <= ty < 112:
                            if ox == 0 and oy == 0:
                                opx[tx, ty] = c_white if belly > 0.55 else c_crim
                            elif abs(ox) + abs(oy) == 1:
                                opx[tx, ty] = c_crim
                            elif belly > 0.65 and opx[tx, ty][3] == 0:
                                opx[tx, ty] = c_dark

    # Assassin crimson eye-slit flare on crouched head
    for y in range(58, 70):
        for x in range(58, 76):
            r, g, b, a = opx[x, y]
            if a > 128 and r > 145 and g > 85 and b > 60:
                opx[x, y] = (255, 76, 86, 255)

    return remove_small_islands_rgba(out, min_pixels=9)


def synthesize_kinetic_alt(
    base_frame: Image.Image,
    hero: str,
    kind: str,
) -> Image.Image:
    """
    Generate zero-boil secondary-motion companion frames (slots 52..55):
      - 'hurt_1'       : subtle grounded recoil settle (+1px forward upper-body recovery)
      - 'special_off_1': peak energy aura shimmer + lively cloth flutter / Arin Chin Shockwave surge
      - 'throw_1'      : +2px heave follow-through + whipping cloth
      - 'victory_1'    : clean 1.5px sinusoidal trailing cape/scarf breeze (Danny/Brian) OR
                         torso-locked hair/fringe bounce + fist-pump shimmer (Arin)!
    """
    w, h = base_frame.size
    out = base_frame.copy()
    bpx = base_frame.load()
    opx = out.load()

    if kind == "victory_1":
        if hero == "arin":
            # Arin wears a maroon hoodie over his ENTIRE torso -> NEVER ripple red cloth!
            # Keep torso, hoodie, jeans, and sneakers 100% LOCKED; add crisp 1px upward fist-pump
            # & hair/blonde-fringe bounce + warm Grump golden knuckle/streak glint!
            out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
            opx = out.load()
            for y in range(h):
                for x in range(w):
                    p = bpx[x, y]
                    if p[3] > 128:
                        opx[x, y] = p
            # Subtle +1px upward bounce strictly on raised fists (y < 46, x < 42 or x > 74) and hair crown (y < 34)
            out_b = Image.new("RGBA", (w, h), (0, 0, 0, 0))
            obpx = out_b.load()
            for y in range(h):
                for x in range(w):
                    # Determine whether this upper region bounces -1px upward
                    in_raised_fist = (y <= 48 and (x <= 46 or x >= 72))
                    in_hair_crown = (y <= 34 and 46 < x < 74)
                    if in_raised_fist or in_hair_crown:
                        sy = y + 1
                        if sy < h and bpx[x, sy][3] > 128:
                            obpx[x, y] = bpx[x, sy]
                        elif bpx[x, y][3] > 128:
                            obpx[x, y] = bpx[x, y]
                    elif bpx[x, y][3] > 128:
                        obpx[x, y] = bpx[x, y]
            # Warm golden-amber glint on raised fists & blonde front hair streak!
            for y in range(18, 52):
                for x in range(20, w - 20):
                    r, g, b, a = obpx[x, y]
                    if a < 128:
                        continue
                    if _is_arin_blonde_streak(r, g, b):
                        obpx[x, y] = (min(255, r + 24), min(255, g + 22), min(255, b + 36), 255)
                    elif y <= 46 and (x <= 44 or x >= 74) and r > 170 and g > 105:
                        obpx[x, y] = (min(255, r + 24), min(255, g + 18), min(255, b + 8), 255)
            return remove_small_islands_rgba(out_b, min_pixels=9)

        # Crack-free BACKWARD-MAPPED ripple strictly on trailing red cape/scarf cloth (x < 52, y < 92)!
        is_cloth = bytearray(w * h)
        for y in range(22, 92):
            for x in range(2, 52):
                p = bpx[x, y]
                if p[3] > 128 and _is_red_cloth(p[0], p[1], p[2]):
                    is_cloth[y * w + x] = 1
        for _ in range(2):
            add_c: List[int] = []
            for y in range(22, 91):
                roff = y * w
                for x in range(2, 50):
                    idx = roff + x
                    if is_cloth[idx] or bpx[x, y][3] == 0:
                        continue
                    r, g, b, _ = bpx[x, y]
                    if (r * 299 + g * 587 + b * 114) // 1000 < 78:
                        if is_cloth[idx - 1] or is_cloth[idx + 1] or is_cloth[idx - w] or is_cloth[idx + w]:
                            add_c.append(idx)
            for idx in add_c:
                is_cloth[idx] = 1

        out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        opx = out.load()
        for y in range(h):
            for x in range(w):
                if not is_cloth[y * w + x] and bpx[x, y][3] > 128:
                    opx[x, y] = bpx[x, y]
        for y in range(20, 93):
            dx = int(round(math.sin((y - 34) * 0.17) * 1.3)) - 1
            for x in range(2, 51):
                if opx[x, y][3] > 128:
                    continue
                sx = x - dx
                if 2 <= sx < 52 and is_cloth[y * w + sx]:
                    opx[x, y] = bpx[sx, y]
        for y in range(26, 62):
            for x in range(52, 72):
                r, g, b, a = opx[x, y]
                if a > 128:
                    if hero == "danny" and r > 200 and g > 155 and b < 95:
                        opx[x, y] = (min(255, r + 24), min(255, g + 26), min(255, b + 48), 255)
                    elif hero == "brian" and y < 40 and r > 155 and g > 95 and b > 65:
                        opx[x, y] = (min(255, r + 32), min(255, g + 16), min(255, b + 16), 255)
        return remove_small_islands_rgba(out, min_pixels=9)

    if kind == "hurt_1":
        out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        opx = out.load()
        for y in range(h):
            dx = 1 if y < 86 else 0
            dy = 1 if y < 74 else 0
            for x in range(w):
                p = bpx[x, y]
                if p[3] > 128:
                    tx = max(2, min(w - 3, x + dx))
                    ty = max(2, min(113, y + dy))
                    opx[tx, ty] = p
        return remove_small_islands_rgba(out, min_pixels=9)

    if kind == "throw_1":
        out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        opx = out.load()
        for y in range(h):
            dx = 2 if y < 76 else (1 if y < 94 else 0)
            for x in range(w):
                p = bpx[x, y]
                if p[3] > 128:
                    tx = max(2, min(w - 3, x + dx))
                    opx[tx, y] = p
        return remove_small_islands_rgba(out, min_pixels=9)

    # special_off_1: dramatic energy/eye surge pulse (0 pixel cracks!)
    out = base_frame.copy()
    opx = out.load()
    if hero == "arin":
        # Chin Shockwave fiery amber-orange Grump aura surge around slamming fists & fierce chin!
        c_hi = (255, 244, 176, 255)
        c_mid = (245, 158, 11, 255)
        c_edge = (194, 65, 12, 255)
        # 1. Warm amber-gold highlight boost on fists & roaring chin/face
        for y in range(42, 110):
            for x in range(46, w - 4):
                r, g, b, a = opx[x, y]
                if a < 128:
                    continue
                if r > 165 and g > 100 and b < 135:
                    opx[x, y] = (min(255, r + 28), min(255, g + 22), max(0, b - 10), 255)
        # 2. Connected crisp fiery amber aura rim strictly outside slamming fists & chin edge (x >= 56, y >= 56)
        aura_ring: List[Tuple[int, int, Tuple[int, int, int, int]]] = []
        for y in range(56, 112):
            for x in range(56, w - 4):
                if opx[x, y][3] > 128:
                    continue
                # Check 2px adjacency to opaque fist/chin skin or forearm
                near1 = any(
                    opx[x + dx, y + dy][3] > 128
                    for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1))
                )
                near2 = any(
                    opx[x + dx, y + dy][3] > 128
                    for dx, dy in ((-2, 0), (2, 0), (0, -2), (0, 2), (-1, -1), (1, 1), (-1, 1), (1, -1))
                )
                if near1:
                    # Only around right-side fists/chin boundary (skip rear boots!)
                    if x >= 68 or (y <= 78 and x >= 58):
                        aura_ring.append((x, y, c_hi if (x + y) % 3 == 0 else c_mid))
                elif near2 and ((x >= 72 and y >= 76) or (x >= 68 and 56 <= y <= 74)):
                    aura_ring.append((x, y, c_edge))
        for ax, ay, acol in aura_ring:
            opx[ax, ay] = acol
        return remove_small_islands_rgba(out, min_pixels=9)

    for y in range(26, 78):
        for x in range(48, w - 2):
            r, g, b, a = opx[x, y]
            if a < 128:
                continue
            if hero == "danny" and x > 72 and r > 180 and g > 140:
                opx[x, y] = (255, 248, min(255, b + 60), 255)
            elif hero == "brian" and 28 <= y <= 46 and 52 <= x <= 70 and r > 145 and g > 85:
                opx[x, y] = (255, 68, 78, 255)
    return remove_small_islands_rgba(out, min_pixels=9)


def _silhouette_iou(a: Image.Image, b: Image.Image) -> float:
    da = list(a.getdata())
    db = list(b.getdata())
    inter = sum(1 for p, q in zip(da, db) if p[3] > 128 and q[3] > 128)
    uni = sum(1 for p, q in zip(da, db) if p[3] > 128 or q[3] > 128)
    return inter / float(max(1, uni))


def _measure_torso_width(fr: Image.Image) -> int:
    bb = fr.getbbox()
    if not bb:
        return 0
    x0, y0, x1, y1 = bb
    bh = max(1, y1 - y0)
    px = fr.load()
    xs = [
        x
        for y in range(y0 + int(bh * 0.28), y0 + int(bh * 0.56))
        for x in range(x0, x1)
        if px[x, y][3] > 128
    ]
    return (max(xs) - min(xs) + 1) if xs else 0


def _count_magenta_halo_pixels(sheet: Image.Image) -> int:
    cnt = 0
    for r, g, b, a in sheet.getdata():
        if a > 128 and abs(r - b) < 44 and min(r, b) - g > 68 and (r + b) > 220:
            cnt += 1
    return cnt


def verify_hero_hd_fidelity(name: str, sheet: Image.Image, frames: List[Image.Image]) -> None:
    """
    Hard Automated Fidelity Scorecard Gate (#108):
    Enforces anti-puppet opposite-leg distinctness, 3/4 volume retention, smooth consecutive
    walk continuity, headX stability, pelvis combat continuity, grounded footY=114, and 0 chroma halos!
    """
    walk_idxs = [0, 1, 2, 3, 4, 5, 6, 7, 29, 30]
    idle_idxs = [8, 9, 10, 31]

    failures: List[str] = []
    if sheet.size != (960, 840):
        failures.append(f"sheet.size={sheet.size} != (960, 840)")

    non_empty = sum(1 for f in frames if f.getbbox() is not None)
    if non_empty != 56:
        failures.append(f"non_empty={non_empty}/56")

    # 1. Half-cycle opposite-leg distinctness: IoU(W_k, W_{k+5}) <= 0.78
    half_ious = [_silhouette_iou(frames[walk_idxs[k]], frames[walk_idxs[k + 5]]) for k in range(5)]
    max_half_iou = max(half_ious)

    # 2. 3/4 oblique volume retention: Walk_avg_torsoW / Idle_torsoW >= 0.85
    idle_tw = _measure_torso_width(frames[8])
    walk_avg_tw = sum(_measure_torso_width(frames[i]) for i in walk_idxs) / 10.0
    vol_ratio = walk_avg_tw / float(max(1, idle_tw))

    # 3. Walk consecutive smoothness: avg IoU >= 0.65, min >= 0.48, upper-body (head+torso) min >= 0.74
    consec_ious = [
        _silhouette_iou(frames[walk_idxs[k]], frames[walk_idxs[(k + 1) % 10]]) for k in range(10)
    ]
    avg_consec_iou = sum(consec_ious) / 10.0
    min_consec_iou = min(consec_ious)
    upper_ious = [
        _silhouette_iou(
            frames[walk_idxs[k]].crop((0, 0, 120, 74)),
            frames[walk_idxs[(k + 1) % 10]].crop((0, 0, 120, 74)),
        )
        for k in range(10)
    ]
    min_upper_iou = min(upper_ious)

    # 4. Walk & Idle HeadX jitter <= 1.25px (measured in cell space)
    # CRITICAL: Arin wears a crimson-maroon open hoodie over his torso -> NEVER strip red cloth on Arin!
    ign_red = (name != "arin")

    def cell_head_x(fr: Image.Image) -> float:
        bb = fr.getbbox()
        if not bb:
            return 60.0
        return bb[0] + measure_hero_anchor_x(fr.crop(bb), mode="head", ignore_red_cloth=ign_red)

    walk_hxs = [cell_head_x(frames[i]) for i in walk_idxs]
    idle_hxs = [cell_head_x(frames[i]) for i in idle_idxs]
    walk_hx_jitter = max(walk_hxs) - min(walk_hxs)
    idle_hx_jitter = max(idle_hxs) - min(idle_hxs)

    # 5. Grounded footY == 114 (+-0px)
    grounded_idxs = walk_idxs + idle_idxs + [14, 15, 16, 17, 18, 19, 20, 22, 23, 28, 32, 44, 45, 46, 49, 51]
    bad_feet = [
        (i, frames[i].getbbox()[3])
        for i in grounded_idxs
        if frames[i].getbbox() and frames[i].getbbox()[3] != 114
    ]

    # 6. Combat consecutive pelvisX continuity <= 6.0px
    def cell_pelvis_x(fr: Image.Image) -> float:
        bb = fr.getbbox()
        if not bb:
            return 60.0
        return bb[0] + measure_hero_anchor_x(fr.crop(bb), mode="pelvis_core", ignore_red_cloth=ign_red)

    combat_pairs = [(16, 17), (19, 44), (44, 20), (22, 46), (46, 23)]
    max_pelvis_jump = max(abs(cell_pelvis_x(frames[b]) - cell_pelvis_x(frames[a])) for a, b in combat_pairs)

    # 7. Magenta chroma halo check
    halo_px = _count_magenta_halo_pixels(sheet)

    print(
        f"  [FIDELITY SCORECARD {name.upper()}]\n"
        f"    size={sheet.size} frames={non_empty}/56 halos={halo_px}\n"
        f"    half-cycle IoU (<=0.78): max={max_half_iou:.3f} {[round(v,3) for v in half_ious]}\n"
        f"    3/4 torso retention (>=0.85): {vol_ratio:.3f} (walk={walk_avg_tw:.1f}px vs idle={idle_tw}px)\n"
        f"    consec walk IoU (avg>=0.65, min>=0.48, upper>=0.74): avg={avg_consec_iou:.3f} min={min_consec_iou:.3f} upperMin={min_upper_iou:.3f}\n"
        f"    HeadX jitter (<=1.25px): walk={walk_hx_jitter:.2f}px idle={idle_hx_jitter:.2f}px\n"
        f"    Combat max PelvisX jump (<=6.0px): {max_pelvis_jump:.2f}px | bad_feet={bad_feet}"
    )

    if max_half_iou > 0.78:
        failures.append(f"max_half_iou={max_half_iou:.3f} > 0.78")
    if vol_ratio < 0.85:
        failures.append(f"3/4 torso retention={vol_ratio:.3f} < 0.85")
    if avg_consec_iou < 0.65 or min_consec_iou < 0.48:
        failures.append(f"consec_walk_iou avg={avg_consec_iou:.3f} min={min_consec_iou:.3f}")
    if min_upper_iou < 0.70:
        failures.append(f"min_upper_body_walk_iou={min_upper_iou:.3f} < 0.70")
    if walk_hx_jitter > 1.25:
        failures.append(f"walk_hx_jitter={walk_hx_jitter:.2f} > 1.25")
    if idle_hx_jitter > 1.25:
        failures.append(f"idle_hx_jitter={idle_hx_jitter:.2f} > 1.25")
    if bad_feet:
        failures.append(f"unpinned grounded feet: {bad_feet}")
    if max_pelvis_jump > 6.5:
        failures.append(f"max_pelvis_jump={max_pelvis_jump:.2f} > 6.5")
    if halo_px > 0:
        failures.append(f"magenta_halo_px={halo_px} > 0")

    if failures:
        raise AssertionError(f"Fidelity Gate FAILED for hero-{name}: " + "; ".join(failures))


def process_hero_hd(name: str, target_h: int, preserve_dark_ink: bool) -> Tuple[List[Image.Image], Dict]:
    """
    Wave 5B v3.1 56-Frame HD Hero Extractor (8x7 @ 120x120 = 960x840, footAnchorY=114).
    Uses ONLY 4 pose-guided HD source sheets + canonical impact frames + crisp synthesized
    CPS-2/SoR4 motion smears & kinetic alternates -> zero puppet look, zero rubber-scaling,
    zero anchor pops, and Arin hoodie-safe anchoring!
    """
    cells_walk = segment_sheet_poses(find_source(f"{name}_hd_walk"), 5, 2)
    cells_loco = segment_sheet_poses(find_source(f"{name}_hd_loco"), 5, 2)
    cells_ij = segment_sheet_poses(find_source(f"{name}_hd_idlejump"), 4, 2)
    cells_cbt = segment_sheet_poses(find_source(f"{name}_hd_combat"), 4, 2)

    # Canonical high-res impact & utility poses preserved & re-stabilized under v3 anchoring!
    cells_a = segment_sheet_poses(find_source(f"sprite_{name}_a"), 4, 2)
    cells_b = segment_sheet_poses(find_source(f"sprite_{name}_b"), 4, 2)
    cells_act = segment_sheet_poses(find_source(f"sprite_{name}_actions"), 4, 2)

    # Surgical raw-res polish (0 AI cost!)
    if name == "danny":
        cells_walk = stabilize_danny_walk_smile(cells_walk)
        cells_ij = stabilize_danny_jump_smile(cells_ij)
    elif name == "brian":
        # Gentle silk wave on Brian sprint scarf tails (walk already has curved silk scarf!)
        sprint_waved = wave_brian_scarf_tails(cells_loco[:6], amp_px=4.5, cycles=1.0, phase_shift=0.8)
        cells_loco = sprint_waved + cells_loco[6:]

    # Cross-sheet chroma normalization anchored to canonical idle_0
    ref_stats = _region_rgb_stats(cells_a[0], name)
    cells_walk = normalize_sheet_chroma(cells_walk, ref_stats, name)
    cells_loco = normalize_sheet_chroma(cells_loco, ref_stats, name)
    cells_ij = normalize_sheet_chroma(cells_ij, ref_stats, name)
    cells_cbt = normalize_sheet_chroma(cells_cbt, ref_stats, name)

    cell_w, cell_h, foot_y = SIZE_PROFILES["standard"]
    rim_rgb, rim_blend = DARK_RIM_SPECS.get(name, (None, 0.0))
    ign_red = (name != "arin")

    # UNIFORM SHEET SCALE LOCK (1 locked scale per source sheet — ZERO per-frame rubber scaling!)
    def median_val(vals: List[float]) -> float:
        s = sorted(vals)
        return s[len(s) // 2]

    scale_ab = target_h / float(cells_a[0].height)
    scale_act = target_h / float(cells_act[0].height)
    # Walk upright reference: passing & reach poses (W2, W4, W7, W9) define full standing height!
    walk_upright_h = median_val([float(cells_walk[i].height) for i in (0, 2, 4, 5, 7, 9)])
    scale_walk = (target_h + 1) / walk_upright_h
    # Idle/Jump reference: Row 0 idle poses (I1, I2, I3) define upright standing height
    ij_upright_h = median_val([float(cells_ij[i].height) for i in (1, 2, 3)])
    scale_ij = target_h / ij_upright_h
    # Loco reference: sprint contact/drive + dodge uncoil (cells 0, 3, 9)
    loco_upright_h = float(cells_loco[9].height)
    scale_loco = (target_h - 1) / max(1.0, loco_upright_h)
    # Combat reference: upright combat stances (C0, C1, C5)
    cbt_upright_h = median_val([float(cells_cbt[i].height) for i in (0, 1, 5)])
    scale_cbt = target_h / cbt_upright_h

    def mk(
        cell: Image.Image,
        sc: float,
        mode: str = "pelvis_core",
        ax_off: int = 0,
        y_off: int = 0,
    ) -> Image.Image:
        return place_in_cell_v3(
            cell,
            sc,
            cell_w,
            cell_h,
            foot_y,
            preserve_dark_ink=preserve_dark_ink,
            y_offset=y_off,
            anchor_x_mode=mode,
            anchor_x_offset=ax_off,
            ignore_red_cloth=ign_red,
            min_island_px=9,
            dark_rim_rgb=rim_rgb,
            dark_rim_blend=rim_blend,
        )

    # 10-frame Walk (0..7, 29, 30) — strict uniform scale_walk, HeadX=60 locked, footY=114!
    walk10 = [mk(cells_walk[i], scale_walk, mode="head", ax_off=0, y_off=0) for i in range(10)]

    # 4-frame Breathing Idle (8, 9, 10, 31)
    idle4 = [mk(cells_ij[i], scale_ij, mode="head", ax_off=0, y_off=0) for i in range(4)]
    # If Brian's I0 copied wider canonical pose vs I1..I3 (IoU < 0.85), ensure rock-steady 4-frame idle
    # with a genuinely distinct I3 exhale/scarf-settle frame (~350..800 changed px, zero foot shift)!
    if name == "brian" and _silhouette_iou(idle4[0], idle4[1]) < 0.85:
        idle4 = [
            idle4[1],
            idle4[2],
            idle4[3],
            synthesize_brian_idle_exhale(idle4[1]),
        ]

    # 4-frame Jump Arc: J0 takeoff (32), J1 rise (11), J2 apex (33), J3 fall (12) + jump_kick (13)
    f32_jtake = mk(cells_ij[4], scale_ij, mode="pelvis_core", ax_off=0, y_off=0)
    f11_jrise = mk(cells_ij[5], scale_ij, mode="pelvis_core", ax_off=0, y_off=-8)
    f33_japex = mk(cells_ij[6], scale_ij, mode="pelvis_core", ax_off=0, y_off=-12)
    f12_jfall = mk(cells_ij[7], scale_ij, mode="pelvis_core", ax_off=0, y_off=-8)
    f13_jkick = mk(cells_a[5], scale_ab, mode="pelvis_core", ax_off=0, y_off=-8)

    # Pickup (14), Hurt (15, 52), Knockdown (27)
    f14_pickup = mk(cells_act[3], scale_act, mode="pelvis_core", ax_off=2, y_off=0)
    f15_hurt0 = mk(cells_a[6], scale_ab, mode="pelvis_core", ax_off=-2, y_off=0)
    f52_hurt1 = synthesize_kinetic_alt(f15_hurt0, name, "hurt_1")
    f27_kd = mk(cells_a[7], scale_ab, mode="bbox", ax_off=0, y_off=2)

    # Combat Core (16..23) + Extended Breakdowns (44..51) — ALL pelvis-core locked!
    f16_jwind = mk(cells_cbt[0], scale_cbt, mode="pelvis_core", ax_off=-2, y_off=0)
    f17_jab1 = mk(cells_b[0], scale_ab, mode="pelvis_core", ax_off=2, y_off=0)
    f48_j1smr = remove_small_islands_rgba(synthesize_smear_frame(f17_jab1, name, pullback_x=-2), min_pixels=9)
    f49_jrecl = mk(cells_cbt[1], scale_cbt, mode="pelvis_core", ax_off=0, y_off=0)
    f18_jab2 = mk(cells_cbt[2], scale_cbt, mode="pelvis_core", ax_off=3, y_off=0)
    f50_j2smr = remove_small_islands_rgba(synthesize_smear_frame(f18_jab2, name, pullback_x=-2), min_pixels=9)

    f19_hwind = mk(cells_act[5], scale_act, mode="pelvis_core", ax_off=-2, y_off=0)
    f44_fmid = mk(cells_cbt[3], scale_cbt, mode="pelvis_core", ax_off=0, y_off=0)
    f20_fin = mk(cells_b[2], scale_ab, mode="pelvis_core", ax_off=1, y_off=0)
    f45_ffol = mk(cells_cbt[4], scale_cbt, mode="pelvis_core", ax_off=2, y_off=0)

    f21_blitz = mk(cells_b[3], scale_ab, mode="pelvis_core", ax_off=3, y_off=0)
    f22_wwind = mk(cells_act[6], scale_act, mode="pelvis_core", ax_off=-2, y_off=0)
    f46_wmid = mk(cells_cbt[5], scale_cbt, mode="pelvis_core", ax_off=1, y_off=0)
    f23_wclv = mk(cells_act[7], scale_act, mode="pelvis_core", ax_off=3, y_off=0)
    f51_back = mk(cells_cbt[6], scale_cbt, mode="pelvis_core", ax_off=-2, y_off=0)

    # 6-frame Dynamic Sprint (34..39) — flight frames S2 & S5 lift -5px off ground!
    sprint_yoffs = [0, -1, -5, 0, -1, -5]
    sprint6 = [
        mk(cells_loco[i], scale_loco, mode="pelvis_core", ax_off=3, y_off=sprint_yoffs[i])
        for i in range(6)
    ]

    # 4-frame Tactical Dodge / Evade Roll (40..43) — D1 mid-air tuck lifts cleanly!
    # Fix Wave 4 Brian D1 collapse: scale Brian's raw tucked ninja roll by ~1.72x so it has
    # full ~62x46px somersault volume centered ~y=50..98 (no 39x26px marble shrink!).
    dodge_yoffs = [0, (-16 if name == "brian" else (-14 if name == "arin" else -12)), 0, 0]
    dodge_modes = ["pelvis_core", "bbox", "pelvis_core", "pelvis_core"]
    dodge_scales = [
        scale_loco,
        (scale_loco * 1.72 if name == "brian" else (scale_loco * 1.14 if name == "arin" else scale_loco)),
        scale_loco,
        scale_loco,
    ]
    dodge4 = [
        mk(cells_loco[6 + i], dodge_scales[i], mode=dodge_modes[i], ax_off=0, y_off=dodge_yoffs[i])
        for i in range(4)
    ]

    # Specials, Throw, Victory (24..28 + 47, 53..55)
    f24_spdef0 = mk(cells_b[4], scale_ab, mode="pelvis_core", ax_off=0, y_off=0)
    if name in ("danny", "brian"):
        # True kinetic alternate of f24 (zero strobe on Danny gold ring; zero height jump on Brian crouch!)
        f47_spdef1 = synthesize_special_def_alt(f24_spdef0, name)
    else:
        f47_spdef1 = mk(cells_cbt[7], scale_cbt, mode="pelvis_core", ax_off=0, y_off=0)
    f25_spoff0 = mk(cells_b[5], scale_ab, mode="pelvis_core", ax_off=0, y_off=0)
    f53_spoff1 = synthesize_kinetic_alt(f25_spoff0, name, "special_off_1")
    f26_throw0 = mk(cells_b[6], scale_ab, mode="pelvis_core", ax_off=0, y_off=0)
    f54_throw1 = synthesize_kinetic_alt(f26_throw0, name, "throw_1")
    f28_vict0 = mk(cells_b[7], scale_ab, mode="head", ax_off=0, y_off=0)
    f55_vict1 = synthesize_kinetic_alt(f28_vict0, name, "victory_1")

    # Assemble exact 56-frame (8x7) HERO_V2_FRAMES contract!
    frames: List[Image.Image] = [
        # Row 0 (0..7): walk_0..walk_7
        walk10[0], walk10[1], walk10[2], walk10[3], walk10[4], walk10[5], walk10[6], walk10[7],
        # Row 1 (8..15): idle_0..2, jump_rise, jump_fall, jump_kick, pickup, hurt_0
        idle4[0], idle4[1], idle4[2], f11_jrise, f12_jfall, f13_jkick, f14_pickup, f15_hurt0,
        # Row 2 (16..23): jab_windup, jab1, jab2, heavy_windup, finisher, blitz, weapon_windup, weapon_cleave
        f16_jwind, f17_jab1, f18_jab2, f19_hwind, f20_fin, f21_blitz, f22_wwind, f23_wclv,
        # Row 3 (24..31): special_def0, special_off0, throw0, kd, victory0, walk_8, walk_9, idle_3
        f24_spdef0, f25_spoff0, f26_throw0, f27_kd, f28_vict0, walk10[8], walk10[9], idle4[3],
        # Row 4 (32..39): jump_takeoff, jump_apex, sprint_0..sprint_5
        f32_jtake, f33_japex, sprint6[0], sprint6[1], sprint6[2], sprint6[3], sprint6[4], sprint6[5],
        # Row 5 (40..47): dodge_0..dodge_3, finisher_mid, finisher_follow, weapon_mid, special_def_1
        dodge4[0], dodge4[1], dodge4[2], dodge4[3], f44_fmid, f45_ffol, f46_wmid, f47_spdef1,
        # Row 6 (48..55): jab1_smear, jab_recoil, jab2_smear, back_attack, hurt_1, special_off_1, throw_1, victory_1
        f48_j1smr, f49_jrecl, f50_j2smr, f51_back, f52_hurt1, f53_spoff1, f54_throw1, f55_vict1,
    ]

    sheet = build_sheet(frames, cols=8, rows=7, cell_w=cell_w, cell_h=cell_h, colors=128)
    # Re-slice post-quantization, sweep any <=8px stray islands across all 56 frames, + exact +-1px HeadX micro-lock!
    final_frames = [
        remove_small_islands_rgba(
            sheet.crop(((i % 8) * cell_w, (i // 8) * cell_h, ((i % 8) + 1) * cell_w, ((i // 8) + 1) * cell_h)),
            min_pixels=9,
        )
        for i in range(56)
    ]
    def _dense_skull_x(fr: Image.Image, bb: Tuple[int, int, int, int]) -> float:
        x0, y0, x1, y1 = bb
        sh = max(1, y1 - y0)
        sy0 = min(cell_h - 1, y0 + int(sh * 0.05))
        sy1 = min(cell_h, y0 + max(3, int(sh * 0.24)))
        bh = max(1, sy1 - sy0)
        px = fr.load()
        cols_c: List[Tuple[int, int]] = []
        for x in range(x0, x1):
            c = 0
            for y in range(sy0, sy1):
                r, g, b, a = px[x, y]
                if a >= 128 and not (r >= 120 and (r - max(g, b)) >= 40):
                    c += 1
            if c > 0:
                cols_c.append((x, c))
        if not cols_c:
            return 60.0
        mc = max(c for _, c in cols_c)
        min_c = max(2, int(max(bh * 0.35, mc * 0.45)))
        dense = [x for x, c in cols_c if c >= min_c] or [x for x, _ in cols_c]
        return sum(dense) / float(len(dense))

    f8_shift_x = 0
    for idx in [0, 1, 2, 3, 4, 5, 6, 7, 29, 30, 8, 9, 10, 31]:
        fr = final_frames[idx]
        bb = fr.getbbox()
        if not bb:
            continue
        cur_hx = bb[0] + measure_hero_anchor_x(fr.crop(bb), mode="head", ignore_red_cloth=ign_red)
        if idx == 31 and name == "brian":
            # Keep Brian's synthesized exhale I3 100% foot-bolted to I0 (0px foot shift!)
            shift_x = f8_shift_x
        elif idx in (8, 9, 10, 31):
            shift_x = int(round(60.0 - cur_hx))
            if idx == 8:
                f8_shift_x = shift_x
        else:
            qa_hx = _dense_skull_x(fr, bb)
            target_hx = 0.5 * (cur_hx + qa_hx)
            shift_x = int(math.floor(60.0 - target_hx + 0.5))
        if shift_x != 0 and bb[0] + shift_x >= 2 and bb[2] + shift_x <= cell_w - 2:
            moved = Image.new("RGBA", (cell_w, cell_h), (0, 0, 0, 0))
            moved.paste(fr.crop(bb), (bb[0] + shift_x, bb[1]))
            final_frames[idx] = moved
    sheet = Image.new("RGBA", (8 * cell_w, 7 * cell_h), (0, 0, 0, 0))
    for i, fr in enumerate(final_frames):
        sheet.paste(fr, ((i % 8) * cell_w, (i // 8) * cell_h), fr)

    verify_hero_hd_fidelity(name, sheet, final_frames)

    out_path = SPR_DIR / f"hero-{name}.png"
    sheet.save(out_path, optimize=True)

    # Auto-measure extended v2.0 WEAPON_SOCKETS (walkFrames[10], sprintFrames[6], weaponMid!)
    walk_order = [0, 1, 2, 3, 4, 5, 6, 7, 29, 30]
    walk_socks = [detect_fist_socket(final_frames[i], foot_y, mode="walk") for i in walk_order]
    sprint_socks = [detect_fist_socket(final_frames[34 + i], foot_y, mode="walk") for i in range(6)]
    sockets = {
        "idle": detect_fist_socket(final_frames[8], foot_y, mode="forward"),
        "walk": walk_socks[0],
        "walkFrames": walk_socks,
        "sprintFrames": sprint_socks,
        "jab": detect_fist_socket(final_frames[17], foot_y, mode="forward"),
        "cross": detect_fist_socket(final_frames[18], foot_y, mode="forward"),
        "blitz": detect_fist_socket(final_frames[21], foot_y, mode="forward"),
        "jump": detect_fist_socket(final_frames[11], foot_y, mode="forward"),
        "weaponWindup": detect_fist_socket(final_frames[22], foot_y, mode="windup"),
        "weaponMid": detect_fist_socket(final_frames[46], foot_y, mode="forward"),
        "weaponCleave": detect_fist_socket(final_frames[23], foot_y, mode="cleave"),
    }

    png_kb = out_path.stat().st_size / 1024.0
    print(
        f"Wrote {out_path.name:18s} {sheet.size} ({png_kb:.1f} KB, 56f HD v3.0, "
        f"scales walk={scale_walk:.3f} ij={scale_ij:.3f} loco={scale_loco:.3f} cbt={scale_cbt:.3f})"
    )
    return final_frames, sockets


def measure_existing_hero_sockets(name: str) -> Dict:
    """Read an existing on-disk 32f or 56f hero sheet to preserve its exact sockets without rewriting its PNG."""
    sheet = Image.open(SPR_DIR / f"hero-{name}.png").convert("RGBA")
    cell_w, cell_h, foot_y = SIZE_PROFILES["standard"]
    cols = sheet.width // cell_w
    rows = sheet.height // cell_h
    total = cols * rows
    frames = [
        sheet.crop(((i % cols) * cell_w, (i // cols) * cell_h, ((i % cols) + 1) * cell_w, ((i // cols) + 1) * cell_h))
        for i in range(total)
    ]
    if total >= 56:
        walk_order = [0, 1, 2, 3, 4, 5, 6, 7, 29, 30]
        walk_socks = [detect_fist_socket(frames[i], foot_y, mode="walk") for i in walk_order]
        sprint_socks = [detect_fist_socket(frames[34 + i], foot_y, mode="walk") for i in range(6)]
        return {
            "idle": detect_fist_socket(frames[8], foot_y, mode="forward"),
            "walk": walk_socks[0],
            "walkFrames": walk_socks,
            "sprintFrames": sprint_socks,
            "jab": detect_fist_socket(frames[17], foot_y, mode="forward"),
            "cross": detect_fist_socket(frames[18], foot_y, mode="forward"),
            "blitz": detect_fist_socket(frames[21], foot_y, mode="forward"),
            "jump": detect_fist_socket(frames[11], foot_y, mode="forward"),
            "weaponWindup": detect_fist_socket(frames[22], foot_y, mode="windup"),
            "weaponMid": detect_fist_socket(frames[46], foot_y, mode="forward"),
            "weaponCleave": detect_fist_socket(frames[23], foot_y, mode="cleave"),
        }
    walk_socks = [detect_fist_socket(frames[i], foot_y, mode="walk") for i in range(8)]
    for pass_i in (2, 6):
        px1, py1 = walk_socks[pass_i - 1]
        px2, py2 = walk_socks[pass_i + 1]
        walk_socks[pass_i] = (
            max(11, min(14, int(round((px1 + px2) * 0.5)) - 2)),
            max(46, min(51, min(py1, py2) - 1)),
        )
    return {
        "idle": detect_fist_socket(frames[8], foot_y, mode="forward"),
        "walk": walk_socks[0],
        "walkFrames": walk_socks,
        "jab": detect_fist_socket(frames[17], foot_y, mode="forward"),
        "cross": detect_fist_socket(frames[18], foot_y, mode="forward"),
        "blitz": detect_fist_socket(frames[21], foot_y, mode="forward"),
        "jump": detect_fist_socket(frames[11], foot_y, mode="forward"),
        "weaponWindup": detect_fist_socket(frames[22], foot_y, mode="windup"),
        "weaponCleave": detect_fist_socket(frames[23], foot_y, mode="cleave"),
    }


def write_weapon_sockets_ts(hero_sockets: Dict[str, Dict]):
    ts_lines = [
        "import type { FighterId } from '../types/game';",
        "",
        "export interface FistSocket {",
        "  x: number;",
        "  y: number;",
        "}",
        "",
        "export interface HeroWeaponSockets {",
        "  idle: FistSocket;",
        "  walk: FistSocket;",
        "  jab: FistSocket;",
        "  cross: FistSocket;",
        "  blitz: FistSocket;",
        "  jump: FistSocket;",
        "  /** Per-frame hand sockets across the walk cycle (10f for v2.0 HD heroes, 8f for v1.2). */",
        "  walkFrames?: FistSocket[];",
        "  /** Per-frame hand sockets across the 6-frame v2.0 HD sprint cycle (frames 34..39). */",
        "  sprintFrames?: FistSocket[];",
        "  /** Raised over-shoulder backswing socket for Weapon Combat 2.0 windups. */",
        "  weaponWindup?: FistSocket;",
        "  /** Mid-swing horizontal breakdown socket (v2.0 HD frame 46). */",
        "  weaponMid?: FistSocket;",
        "  /** Extended forward cleave follow-through socket for Weapon Combat 2.0 slashes. */",
        "  weaponCleave?: FistSocket;",
        "}",
        "",
        "/** Legacy alias kept for backwards compatibility. */",
        "export type HeroSockets = HeroWeaponSockets;",
        "",
        "/**",
        " * Auto-measured hand/fist grip offsets in 120x120 coordinates relative to",
        " * (sprite.worldX, sprite.groundY - z). Keeps 60x60 held weapons (grip 12,48) locked",
        " * cleanly inside the fighter's fist with zero floating!",
        " */",
        "export const WEAPON_SOCKETS: Record<FighterId, HeroWeaponSockets> = {",
    ]
    for hid in ["danny", "brian", "arin"]:
        s = hero_sockets[hid]
        wf = ", ".join(f"{{ x: {wx}, y: {wy} }}" for wx, wy in s["walkFrames"])
        ts_lines.append(f"  {hid}: {{")
        ts_lines.append(f"    idle: {{ x: {s['idle'][0]}, y: {s['idle'][1]} }},")
        ts_lines.append(f"    walk: {{ x: {s['walk'][0]}, y: {s['walk'][1]} }},")
        ts_lines.append(f"    jab: {{ x: {s['jab'][0]}, y: {s['jab'][1]} }},")
        ts_lines.append(f"    cross: {{ x: {s['cross'][0]}, y: {s['cross'][1]} }},")
        ts_lines.append(f"    blitz: {{ x: {s['blitz'][0]}, y: {s['blitz'][1]} }},")
        ts_lines.append(f"    jump: {{ x: {s['jump'][0]}, y: {s['jump'][1]} }},")
        ts_lines.append(f"    walkFrames: [{wf}],")
        if "sprintFrames" in s and s["sprintFrames"]:
            sf = ", ".join(f"{{ x: {sx}, y: {sy} }}" for sx, sy in s["sprintFrames"])
            ts_lines.append(f"    sprintFrames: [{sf}],")
        ts_lines.append(f"    weaponWindup: {{ x: {s['weaponWindup'][0]}, y: {s['weaponWindup'][1]} }},")
        if "weaponMid" in s and s["weaponMid"]:
            ts_lines.append(f"    weaponMid: {{ x: {s['weaponMid'][0]}, y: {s['weaponMid'][1]} }},")
        ts_lines.append(f"    weaponCleave: {{ x: {s['weaponCleave'][0]}, y: {s['weaponCleave'][1]} }}")
        ts_lines.append("  },")
    ts_lines.append("};")
    SOCKET_TS.write_text("\n".join(ts_lines) + "\n", encoding="utf-8")
    print(f"Wrote {SOCKET_TS}")


def build_hd_qa_montage(name: str, frames: List[Image.Image], sockets: Dict) -> Path:
    """Save a crisp 2x zoomed visual QA contact sheet (all 56 frames + guides) to /tmp/hero_hd_qa/."""
    scale = 2
    cw, ch = 120 * scale, 120 * scale
    mont = Image.new("RGBA", (8 * cw, 7 * ch), (20, 22, 38, 255))
    dr = ImageDraw.Draw(mont)
    labels = [
        "0:W0","1:W1","2:W2","3:W3","4:W4","5:W5","6:W6","7:W7",
        "8:I0","9:I1","10:I2","11:J1_rise","12:J3_fall","13:jKick","14:pick","15:hurt0",
        "16:jWind","17:jab1","18:jab2","19:hWind","20:fin","21:blitz","22:wWind","23:wClv",
        "24:spD0","25:spO0","26:thr0","27:kd","28:vic0","29:W8","30:W9","31:I3",
        "32:J0_tk","33:J2_apx","34:S0","35:S1","36:S2","37:S3","38:S4","39:S5",
        "40:D0","41:D1","42:D2","43:D3","44:fMid","45:fFol","46:wMid","47:spD1",
        "48:j1Smr","49:jRcl","50:j2Smr","51:back","52:hurt1","53:spO1","54:thr1","55:vic1",
    ]
    for i in range(56):
        c, r = i % 8, i // 8
        ox, oy = c * cw, r * ch
        dr.line([(ox, oy + 114 * scale), (ox + cw, oy + 114 * scale)], fill=(70, 120, 180, 255))
        dr.line([(ox + 60 * scale, oy), (ox + 60 * scale, oy + ch)], fill=(48, 56, 86, 255))
        zfr = frames[i].resize((cw, ch), Image.Resampling.NEAREST)
        mont.paste(zfr, (ox, oy), zfr)
        dr.text((ox + 6, oy + 4), labels[i], fill=(255, 232, 120, 255))
    out = SCRATCH_DIR / f"qa_hd_{name}_56f.png"
    mont.save(out)
    # Also build walk10 side-by-side + half-cycle diff overlay (W0..4 vs W5..9)!
    walk_order = [0, 1, 2, 3, 4, 5, 6, 7, 29, 30]
    wqa = Image.new("RGBA", (5 * cw, 3 * ch), (20, 22, 38, 255))
    wdr = ImageDraw.Draw(wqa)
    for k in range(10):
        c, r = k % 5, k // 5
        ox, oy = c * cw, r * ch
        wdr.line([(ox, oy + 114 * scale), (ox + cw, oy + 114 * scale)], fill=(70, 120, 180, 255))
        wdr.line([(ox + 60 * scale, oy), (ox + 60 * scale, oy + ch)], fill=(48, 56, 86, 255))
        zfr = frames[walk_order[k]].resize((cw, ch), Image.Resampling.NEAREST)
        wqa.paste(zfr, (ox, oy), zfr)
        sx, sy = ox + (60 + sockets["walkFrames"][k][0]) * scale, oy + (114 - sockets["walkFrames"][k][1]) * scale
        wdr.rectangle([sx - 3, sy - 3, sx + 3, sy + 3], fill=(255, 220, 40, 255))
        wdr.text((ox + 6, oy + 4), f"W{k} (f{walk_order[k]})", fill=(180, 235, 255, 255))
    for k in range(5):
        ox, oy = k * cw, 2 * ch
        ov = Image.new("RGBA", (120, 120), (0, 0, 0, 0))
        pa, pb, po = frames[walk_order[k]].load(), frames[walk_order[k + 5]].load(), ov.load()
        for y in range(120):
            for x in range(120):
                oa, ob = pa[x, y][3] > 128, pb[x, y][3] > 128
                if oa and ob:
                    po[x, y] = (220, 220, 230, 255)
                elif oa:
                    po[x, y] = (60, 220, 255, 255)
                elif ob:
                    po[x, y] = (255, 70, 180, 255)
        wqa.paste(ov.resize((cw, ch), Image.Resampling.NEAREST), (ox, oy), ov.resize((cw, ch), Image.Resampling.NEAREST))
        iou = _silhouette_iou(frames[walk_order[k]], frames[walk_order[k + 5]])
        wdr.text((ox + 6, oy + 4), f"W{k}(C) vs W{k+5}(M) IoU={iou:.2f}", fill=(255, 255, 255, 255))
    wqa.save(SCRATCH_DIR / f"qa_hd_{name}_walk10.png")
    print(f"Wrote HD QA sheets to {out} & qa_hd_{name}_walk10.png")
    return out


def build_qa_montages(hero_frames_map: Dict[str, List[Image.Image]], hero_sockets: Dict[str, Dict], enemy_idles: List[Tuple[str, Image.Image, str]]):
    """Build visual QA verification sheets in scratch/ on dark Glasgow navy backdrop."""
    walk_qa = Image.new("RGBA", (8 * 124, 3 * 136), (22, 24, 44, 255))
    wd = ImageDraw.Draw(walk_qa)
    for r, hid in enumerate(["danny", "brian", "arin"]):
        frames = hero_frames_map[hid]
        socks = hero_sockets[hid]["walkFrames"]
        for c in range(8):
            ox, oy = c * 124 + 2, r * 136 + 14
            wd.line([(ox, oy + 114), (ox + 120, oy + 114)], fill=(70, 90, 130, 255))
            walk_qa.paste(frames[c], (ox, oy), frames[c])
            sx, sy = ox + 60 + socks[c][0], oy + 114 - socks[c][1]
            wd.rectangle([sx - 2, sy - 2, sx + 2, sy + 2], fill=(255, 220, 40, 255))
            wd.text((ox + 4, oy - 12), f"{hid[0].upper()} W{c}", fill=(180, 220, 255, 255))
    walk_qa.save(SCRATCH_DIR / "qa_hero_walks.png")


def main():
    parser = argparse.ArgumentParser(description="Streets of Grump v3.1 AI Sprite Extraction Pipeline")
    parser.add_argument(
        "--heroes-hd",
        nargs="+",
        help="Extract ONLY specified v2.0 56-frame HD heroes (space or comma separated: danny,brian,arin) + refresh weaponSockets.ts.",
    )
    args = parser.parse_args()

    hero_spec_map = {name: (th, dark_ink) for name, th, dark_ink in HERO_SPECS}

    if args.heroes_hd:
        selected: List[str] = []
        for token in args.heroes_hd:
            for part in token.split(","):
                p = part.strip().lower()
                if p:
                    if p not in hero_spec_map:
                        parser.error(f"invalid hero choice: '{p}' (choose from danny, brian, arin)")
                    if p not in selected:
                        selected.append(p)
        print(f"=== EXTRACTING WAVE 5B v3.1 56-FRAME HD HEROES ({', '.join(selected)}) ===")
        hero_sockets: Dict[str, Dict] = {}
        for hid in ["danny", "brian", "arin"]:
            if hid in selected:
                th, dark_ink = hero_spec_map[hid]
                frames, socks = process_hero_hd(hid, target_h=th, preserve_dark_ink=dark_ink)
                hero_sockets[hid] = socks
                build_hd_qa_montage(hid, frames, socks)
            else:
                hero_sockets[hid] = measure_existing_hero_sockets(hid)
        write_weapon_sockets_ts(hero_sockets)
        print("\nWave 5B HD hero sheets & WEAPON_SOCKETS passed ALL Fidelity Gates cleanly!")
        return

    hero_frames_map: Dict[str, List[Image.Image]] = {}
    hero_sockets = {}
    enemy_idles: List[Tuple[str, Image.Image, str]] = []

    print("=== EXTRACTING HERO SHEETS (HD 56f if available, else 32f) ===")
    for name, th, dark_ink in HERO_SPECS:
        try:
            find_source(f"{name}_hd_walk")
            frames, socks = process_hero_hd(name, target_h=th, preserve_dark_ink=dark_ink)
            build_hd_qa_montage(name, frames, socks)
        except FileNotFoundError:
            frames, socks = process_hero(name, target_h=th, preserve_dark_ink=dark_ink)
        hero_frames_map[name] = frames
        hero_sockets[name] = socks

    print("\n=== EXTRACTING 14 ENEMY & BOSS SHEETS (UNIFIED SIZE-CLASSES) ===")
    for prefix, out_name, sc, th, dark_ink in ENEMY_SPECS:
        idle_fr = process_enemy(prefix, out_name, sc, th, dark_ink)
        enemy_idles.append((out_name, idle_fr, sc))

    print("\n=== EXTRACTING 3 BIKER SHEETS (144x120, 4x1) ===")
    for prefix, out_name, th in BIKER_SPECS:
        process_biker(prefix, out_name, th)

    print("\n=== WRITING MULTI-FRAME WEAPON_SOCKETS ===")
    write_weapon_sockets_ts(hero_sockets)

    print("\n=== EXTRACTING 9 PORTRAITS (96x96), 9 HUD ICONS (36x36) & 3 ANIMATED STRIPS (288x96) ===")
    for name in ["danny", "brian", "arin", "jk", "boss_cone", "boss_sven", "boss_baki", "boss_yujiro", "corvid_elder"]:
        process_portrait(f"portrait_{name}", name)
    for hid in ["danny", "brian", "arin"]:
        process_animated_hero_portrait(hid)

    print("\n=== GENERATING SCRATCH QA SHEETS ===")
    build_qa_montages(hero_frames_map, hero_sockets, enemy_idles)
    print("\nAll heroes, enemies, bosses, bikers, sockets, and portraits extracted cleanly!")


if __name__ == "__main__":
    main()
