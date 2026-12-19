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

from collections import deque
from pathlib import Path
import re
from typing import Dict, List, Optional, Tuple
from PIL import Image, ImageDraw, ImageEnhance

NEW_ARTIFACT_DIR = Path(
    "/home/antigravity/.gemini/jetski/brain/595e161409b8fee498564d673b4121dd"
)
LEGACY_ARTIFACT_DIR = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/bee46164-f0a8-4040-8767-29adda54d6a0"
)
ARTIFACT_DIRS = [NEW_ARTIFACT_DIR, LEGACY_ARTIFACT_DIR]

REPO_ROOT = Path("/home/antigravity/streets-of-grump")
SPR_DIR = REPO_ROOT / "public/assets/sprites"
ART_DIR = REPO_ROOT / "public/assets/art"
SOCKET_TS = REPO_ROOT / "src/data/weaponSockets.ts"
SCRATCH_DIR = NEW_ARTIFACT_DIR / "scratch"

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
        "  /** Per-frame hand sockets across the 8-frame v1.2 walk cycle (indices 0..7). */",
        "  walkFrames?: FistSocket[];",
        "  /** Raised over-shoulder backswing socket for Weapon Combat 2.0 windups. */",
        "  weaponWindup?: FistSocket;",
        "  /** Extended forward cleave follow-through socket for Weapon Combat 2.0 slashes. */",
        "  weaponCleave?: FistSocket;",
        "}",
        "",
        "/** Legacy alias kept for backwards compatibility. */",
        "export type HeroSockets = HeroWeaponSockets;",
        "",
        "/**",
        " * Auto-measured v1.2 hand/fist grip offsets in 120x120 coordinates relative to",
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
        ts_lines.append(f"    weaponWindup: {{ x: {s['weaponWindup'][0]}, y: {s['weaponWindup'][1]} }},")
        ts_lines.append(f"    weaponCleave: {{ x: {s['weaponCleave'][0]}, y: {s['weaponCleave'][1]} }}")
        ts_lines.append("  },")
    ts_lines.append("};")
    SOCKET_TS.write_text("\n".join(ts_lines) + "\n", encoding="utf-8")
    print(f"Wrote {SOCKET_TS}")


def build_qa_montages(hero_frames_map: Dict[str, List[Image.Image]], hero_sockets: Dict[str, Dict], enemy_idles: List[Tuple[str, Image.Image, str]]):
    """Build visual QA verification sheets in scratch/ on dark Glasgow navy backdrop."""
    # 1. Hero 8-frame walk strip + weapon sockets QA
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

    # 2. Size-Class Scale Comparison Lineup (Danny vs Brian vs Arin vs Docker vs Baki vs Sven vs Conehead vs Yujiro!)
    lineup_items = [
        ("danny 88", hero_frames_map["danny"][8], 114),
        ("brian 86", hero_frames_map["brian"][8], 114),
        ("arin 91", hero_frames_map["arin"][8], 114),
    ]
    lookup = {name: (fr, SIZE_PROFILES[sc][2]) for name, fr, sc in enemy_idles}
    for key, label in [
        ("enemy-corner", "corner 86"),
        ("enemy-docker", "docker 98"),
        ("miniboss-jock", "jock 106"),
        ("boss-baki", "baki 102"),
        ("boss-sven", "sven 120"),
        ("boss-jk", "jk 122"),
        ("boss-conehead", "cone 128"),
        ("boss-yujiro", "yujiro 136"),
    ]:
        fr, fy = lookup[key]
        lineup_items.append((label, fr, fy))

    lw = sum(fr.width + 8 for _, fr, _ in lineup_items) + 16
    lh = 190
    lineup = Image.new("RGBA", (lw, lh), (22, 24, 44, 255))
    ld = ImageDraw.Draw(lineup)
    ground_y = 172
    ld.line([(0, ground_y), (lw, ground_y)], fill=(96, 128, 178, 255))
    ld.line([(0, ground_y - 88), (lw, ground_y - 88)], fill=(60, 72, 110, 255))
    ld.line([(0, ground_y - 136), (lw, ground_y - 136)], fill=(120, 56, 66, 255))
    cur_x = 8
    for label, fr, fy in lineup_items:
        lineup.paste(fr, (cur_x, ground_y - fy), fr)
        ld.text((cur_x + 8, 6), label, fill=(255, 224, 120, 255))
        cur_x += fr.width + 8
    lineup.save(SCRATCH_DIR / "qa_size_lineup.png")

    # 3. Portraits & Animated Portraits QA
    port_qa = Image.new("RGB", (9 * 100 + 8, 250), (18, 20, 36))
    names = ["danny", "brian", "arin", "jk", "boss_cone", "boss_sven", "boss_baki", "boss_yujiro", "corvid_elder"]
    for i, nm in enumerate(names):
        p96 = Image.open(ART_DIR / f"portrait-{nm}.png")
        p36 = Image.open(ART_DIR / f"hud-{nm}.png")
        port_qa.paste(p96, (4 + i * 100, 4))
        port_qa.paste(p36, (4 + i * 100, 104))
    for i, hid in enumerate(["danny", "brian", "arin"]):
        anim = Image.open(ART_DIR / f"portrait-{hid}-anim.png")
        port_qa.paste(anim, (4 + i * 296, 148))
    port_qa.save(SCRATCH_DIR / "qa_portraits.png")
    print(f"Wrote QA sheets to {SCRATCH_DIR}")


def main():
    hero_frames_map: Dict[str, List[Image.Image]] = {}
    hero_sockets: Dict[str, Dict] = {}
    enemy_idles: List[Tuple[str, Image.Image, str]] = []

    print("=== EXTRACTING 32-FRAME HERO SHEETS (120x120, 8x4) ===")
    for name, th, dark_ink in HERO_SPECS:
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
    print("\nAll v1.2 heroes, enemies, bosses, bikers, sockets, and portraits extracted cleanly!")


if __name__ == "__main__":
    main()
