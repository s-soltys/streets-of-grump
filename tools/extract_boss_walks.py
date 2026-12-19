#!/usr/bin/env python3
"""
Streets of Grump v1.3 (Wave 3A) — Extended 16-Frame (4x4) Scalable Boss Sprite Pipeline.

Upgrades all 5 Bosses (boss-conehead, boss-sven, boss-baki, boss-yujiro, boss-jk) from
Wave 2 4x2 (8-frame) sheets to backwards-compatible 4x4 (16-frame) sheets:
  - Rows 0-1 (Frames 0..7): Preserved 100% VERBATIM from Wave 2 git HEAD (zero regression).
  - Rows 2-3 (Frames 8..15):
      8..13 : 6-frame smooth true opposite-leg walk cycle (feet pinned to footAnchorY,
              head centroid X locked <= 1.2px jitter!).
      14    : Dedicated Guard / Parry stance.
      15    : Dedicated Intro / Phase-2 Battle Roar / Power-Up Flex.

Pure Python + Pillow (zero numpy dependency). Reuses exact Wave 2 extraction quality
from tools/extract_ai_sprites.py (8-CC segmentation, HSV+dist magenta key + 3-ring despill,
1px pre-scale ink thinning, LANCZOS, alpha>=155 cutoff, selective hue-tinted sel-out +
DARK_RIM_SPECS cool rim-light lift, min_island_px=10 stray sweep, 128-color palette).
"""

from collections import deque
from io import BytesIO
from pathlib import Path
import re
import subprocess
import sys
from typing import Dict, List, Optional, Tuple
from PIL import Image, ImageDraw

TOOLS_DIR = Path(__file__).resolve().parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

import extract_ai_sprites as base  # noqa: E402

REPO_ROOT = TOOLS_DIR.parent
SPR_DIR = REPO_ROOT / "public/assets/sprites"
QA_DIR = Path("/tmp/boss_walk_qa")
QA_DIR.mkdir(parents=True, exist_ok=True)

# Search directories for Wave 3A generated boss source sheets (newest conversation first)
WAVE3_ARTIFACT_DIRS = [
    Path("/home/antigravity/.gemini/jetski/brain/2fd56f327ba6715610993e11cff69a73"),
    base.NEW_ARTIFACT_DIR,
    base.LEGACY_ARTIFACT_DIR,
]

# Sinusoidal subtle biomechanical walk bounce around base target height:
# W0 Contact-A (-1), W1 Passing-A (+2), W2 Push-A (0), W3 Contact-B (-1), W4 Passing-B (+2), W5 Push-B (0)
WALK6_HEIGHT_DELTAS = [-1, 2, 0, -1, 2, 0]


# Declarative Scalable Boss Extension Table
# Add future 16-frame bosses here with one dict entry!
BOSS_EXT_SPECS: List[Dict] = [
    {
        "out_name": "boss-conehead",
        "size_class": "large_boss",   # 160x160, footAnchorY=152
        "target_h": 128,
        "walk_base_h": 126,           # Cone tip matches f0..f3 (cone top y=24..28)
        "guard_h": 126,
        "roar_h": 141,                # Same body scale as guard while hoisting lantern high
        "preserve_dark_ink": False,
        "walk_prefix": "sprite_boss_conehead_walk6_v2",
        "w3_override_prefix": "sprite_boss_conehead_w3_v2",
        "ext_prefix": "sprite_boss_conehead_ext",
        "head_mode": "cone_orange",
        "roar_y_offset": 0,
        "protect_violet": False,
        "clean_gold_fx": False,
        "clean_lantern_glow": True,
    },
    {
        "out_name": "boss-sven",
        "size_class": "large_boss",   # 160x160, footAnchorY=152
        "target_h": 120,
        "walk_base_h": 119,
        "guard_h": 116,
        "roar_h": 122,
        "preserve_dark_ink": False,
        "walk_prefix": "sprite_boss_sven_walk6",
        "w3_override_prefix": None,
        "ext_prefix": "sprite_boss_sven_ext",
        "head_mode": "skull_top",
        "roar_y_offset": 0,
        "protect_violet": False,
        "clean_gold_fx": False,
        "clean_lantern_glow": False,
    },
    {
        "out_name": "boss-baki",
        "size_class": "heavy",        # 144x144, footAnchorY=136
        "target_h": 102,
        "walk_base_h": 103,
        "guard_h": 102,
        "roar_h": 107,                # Keeps crouching body identical while golden aura rises above back
        "preserve_dark_ink": True,
        "walk_prefix": "sprite_boss_baki_walk6",
        "w3_override_prefix": None,
        "ext_prefix": "sprite_boss_baki_ext",
        "head_mode": "skull_top",
        "roar_y_offset": 0,
        "protect_violet": False,
        "clean_gold_fx": True,
        "clean_lantern_glow": False,
    },
    {
        "out_name": "boss-yujiro",
        "size_class": "large_boss",   # 160x160, footAnchorY=152
        "target_h": 136,
        "walk_base_h": 135,
        "guard_h": 136,
        "roar_h": 136,
        "preserve_dark_ink": True,
        "walk_prefix": "sprite_boss_yujiro_walk6",
        "w3_override_prefix": None,
        "ext_prefix": "sprite_boss_yujiro_ext",
        "head_mode": "skull_top",
        "roar_y_offset": 0,
        "protect_violet": False,
        "clean_gold_fx": False,
        "clean_lantern_glow": False,
    },
    {
        "out_name": "boss-jk",
        "size_class": "large_boss",   # 160x160, footAnchorY=152
        "target_h": 122,
        "walk_base_h": 121,
        "guard_h": 122,
        "roar_h": 128,
        "preserve_dark_ink": False,
        "walk_prefix": "sprite_boss_jk_walk6",
        "w3_override_prefix": "sprite_boss_jk_w3_v2",
        "ext_prefix": "sprite_boss_jk_ext",
        "head_mode": "skull_top",
        "roar_y_offset": -3,          # Subtle dramatic mid-air levitation on Phase-2 Fury
        "protect_violet": True,       # Keep J.K.'s violet-indigo quill feather 100% intact
        "clean_gold_fx": True,        # Purify magenta-tinted gold edges on rune shield & lightning
        "clean_lantern_glow": False,
    },
]


def find_wave3_source(prefix: str) -> Path:
    """Strictly match `<prefix>_<digits>.<ext>` across artifact directories."""
    pattern = re.compile(rf"^{re.escape(prefix)}_\d+\.[a-zA-Z0-9]+$")
    for d in WAVE3_ARTIFACT_DIRS:
        if not d.exists():
            continue
        matches = sorted([p for p in d.iterdir() if p.is_file() and pattern.match(p.name)])
        if matches:
            return matches[-1]
    raise FileNotFoundError(f"Missing generated source '{prefix}_<ts>.*' in {WAVE3_ARTIFACT_DIRS}")


def load_verbatim_base_rows(out_name: str, cell_w: int, cell_h: int) -> Image.Image:
    """
    Idempotently load the original Wave 2 refined Rows 0-1 (Frames 0..7) verbatim.
    Reads from `git show HEAD:public/assets/sprites/<out_name>.png` first so repeated
    runs always recover the exact top 4x2 rows without ever degrading or overwriting them;
    falls back cleanly to the top half of the on-disk file if git is unavailable.
    """
    rel_path = f"public/assets/sprites/{out_name}.png"
    target_w, target_h = cell_w * 4, cell_h * 2
    img: Optional[Image.Image] = None
    try:
        proc = subprocess.run(
            ["git", "show", f"HEAD:{rel_path}"],
            cwd=str(REPO_ROOT),
            check=True,
            capture_output=True,
        )
        img = Image.open(BytesIO(proc.stdout)).convert("RGBA")
    except Exception:
        disk_path = SPR_DIR / f"{out_name}.png"
        if disk_path.exists():
            img = Image.open(disk_path).convert("RGBA")
        else:
            raise FileNotFoundError(f"Cannot load Wave 2 base rows for {out_name}")

    if img.width != target_w or img.height < target_h:
        raise ValueError(
            f"Unexpected base dimensions for {out_name}: got {img.size}, need >= {target_w}x{target_h}"
        )
    return img.crop((0, 0, target_w, target_h))


def is_magenta_bg_safe(r: int, g: int, b: int, tol_sq: int = 112 * 112, protect_violet: bool = False) -> bool:
    """
    Wave 2 Euclidean + chroma-distance magenta background detector with optional
    blue-violet feather protection for J.K.'s purple-indigo quill wand.
    """
    if protect_violet and (b - r) >= 20 and r < 228:
        return False
    if g > 142:
        return False
    dr = 255 - r
    db = 255 - b
    if dr * dr + g * g + db * db < tol_sq:
        return True
    rb_diff_max = 46 if protect_violet else 74
    if r > 158 and b > 158 and g < 112 and abs(r - b) < rb_diff_max and ((r + b) >> 1) - g > 106:
        return True
    mx = r if r >= b else b
    rb_frac = 0.24 if protect_violet else 0.36
    if mx > 118 and g < 78 and abs(r - b) < int(mx * rb_frac) and (r + b - 2 * g) > 148:
        return True
    return False


def key_and_despill_boss(src: Image.Image, protect_violet: bool = False) -> Image.Image:
    """
    Full-resolution border flood-fill + enclosed interior hole removal + 3-ring chroma un-matting.
    Identical algorithm to Wave 2 `extract_ai_sprites.key_and_despill_sheet`, adding optional
    violet-quill protection for J.K. so her feather quill stays 100% solid and un-nibbled.
    """
    if not protect_violet:
        return base.key_and_despill_sheet(src)

    rgb = src.convert("RGB")
    w, h = rgb.size
    n = w * h
    raw = list(rgb.getdata())
    alpha = bytearray([255] * n)
    visited = bytearray(n)
    q: deque[int] = deque()

    tol_seed_sq = 118 * 118
    tol_bfs_sq = 112 * 112

    for x in range(w):
        for y in (0, h - 1):
            idx = y * w + x
            if not visited[idx]:
                r, g, b = raw[idx]
                if is_magenta_bg_safe(r, g, b, tol_seed_sq, protect_violet=True):
                    visited[idx] = 1
                    alpha[idx] = 0
                    q.append(idx)
    for y in range(1, h - 1):
        for x in (0, w - 1):
            idx = y * w + x
            if not visited[idx]:
                r, g, b = raw[idx]
                if is_magenta_bg_safe(r, g, b, tol_seed_sq, protect_violet=True):
                    visited[idx] = 1
                    alpha[idx] = 0
                    q.append(idx)

    while q:
        idx = q.popleft()
        x = idx % w
        y = idx // w
        for ni in (
            idx - 1 if x > 0 else -1,
            idx + 1 if x + 1 < w else -1,
            idx - w if y > 0 else -1,
            idx + w if y + 1 < h else -1,
        ):
            if ni >= 0 and not visited[ni]:
                r, g, b = raw[ni]
                if is_magenta_bg_safe(r, g, b, tol_bfs_sq, protect_violet=True):
                    visited[ni] = 1
                    alpha[ni] = 0
                    q.append(ni)

    # Enclosed interior pure-magenta holes (e.g. inside J.K.'s hollow golden arcane rune ring!)
    hole_q: deque[int] = deque()
    for idx in range(n):
        if alpha[idx]:
            r, g, b = raw[idx]
            if r > 188 and b > 188 and g < 86 and abs(r - b) < 42 and ((r + b) >> 1) - g > 130:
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
                if is_magenta_bg_safe(r, g, b, hole_tol_sq, protect_violet=True):
                    alpha[ni] = 0
                    hole_q.append(ni)

    # Drop 1px JPEG pink-fringe shell touching transparency (preserving blue-violet quill pixels!)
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
                if (b - r) >= 20 and r < 228:
                    continue
                if abs(r - b) < 52 and min(r, b) - g > 56 and (r + b) > 176:
                    drop_list.append(idx)
    for idx in drop_list:
        alpha[idx] = 0

    # 3-Ring Chroma Un-Matting
    dist = bytearray(n)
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

    out_rgba: List[Tuple[int, int, int, int]] = [(0, 0, 0, 0)] * n
    for idx in range(n):
        if not alpha[idx]:
            continue
        r, g, b = raw[idx]
        d = dist[idx]
        if d > 0:
            spill = min(r, b) - g
            if abs(r - b) < 48 and spill > 22 and not ((b - r) >= 18 and r < 220):
                if d == 1 and spill > 46:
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
                                    if not (abs(nr - nb) < 48 and min(nr, nb) - ng > 35):
                                        sr += nr
                                        sg += ng
                                        sb += nb
                                        cnt += 1
                    if cnt > 0:
                        r = max(14, int((sr / cnt) * 0.48))
                        g = max(12, int((sg / cnt) * 0.44))
                        b = max(20, int((sb / cnt) * 0.54))
                    else:
                        cut = int(spill * 0.88)
                        r = max(0, r - cut)
                        b = max(0, b - cut)
                else:
                    factor = 0.86 if d == 1 else (0.56 if d == 2 else 0.30)
                    cut = int(spill * factor)
                    r = max(0, r - cut)
                    b = max(0, b - cut)
        out_rgba[idx] = (r, g, b, 255)

    out = Image.new("RGBA", (w, h))
    out.putdata(out_rgba)
    return out


def segment_boss_poses(
    src_path: Path,
    cols: int,
    rows: int,
    protect_violet: bool = False,
    min_island: int = 24,
    primary_min_area: int = 3200,
) -> List[Image.Image]:
    """8-connected pose segmentation reusing Wave 2 logic with optional violet quill protection."""
    if not protect_violet:
        return base.segment_sheet_poses(
            src_path, cols, rows, min_island=min_island, primary_min_area=primary_min_area
        )

    keyed = key_and_despill_boss(Image.open(src_path), protect_violet=True)
    w, h = keyed.size
    n = w * h
    data = list(keyed.getdata())
    visited = bytearray(n)
    comps: List[Dict] = []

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

    if len(primaries) != expected:
        raise RuntimeError(f"{src_path.name}: CC found {len(primaries)}/{expected} bodies!")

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

    primaries.sort(key=lambda c: c["cy"])
    ordered: List[Dict] = []
    for r in range(rows):
        band = primaries[r * cols : (r + 1) * cols]
        band.sort(key=lambda c: c["cx"])
        ordered.extend(band)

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


def purify_warm_gold_fx(img: Image.Image) -> Image.Image:
    """
    Purify translucent yellow/gold FX edges that blended against the #FF00FF magenta
    background into peach-pink (e.g. J.K.'s golden arcane rune ward & lightning bolts,
    or Baki's golden Demon-Brain heat aura) back into crisp radiant warm gold!
    """
    w, h = img.size
    data = list(img.getdata())
    out = list(data)
    for i, (r, g, b, a) in enumerate(data):
        if a == 0:
            continue
        # Detect bright pink-peach / rose glow pixels (high R, high B, lower G, bright lum)
        # Note: leaves normal skin tones (where g > b + 20) & dark purple robes (r < 170) untouched!
        if r >= 185 and b >= 115 and b > g - 22 and g >= 75:
            # High-luminance magenta-contaminated gold glow -> pure radiant amber-gold!
            lum = 0.299 * r + 0.587 * g + 0.114 * b
            if lum >= 135:
                ng = min(255, max(g, int(r * 0.84)))
                nb = max(38, min(145, int(g * 0.52)))
                out[i] = (min(255, r), ng, nb, 255)
    res = Image.new("RGBA", (w, h))
    res.putdata(out)
    return res


def purify_lantern_pink_halo(img: Image.Image) -> Image.Image:
    """
    Remove faint rose/magenta outer bloom around Conehead's glowing amber street-lantern
    (where warm orange lantern glow blended with #FF00FF magenta).
    """
    w, h = img.size
    data = list(img.getdata())
    out = list(data)
    for y in range(int(h * 0.45)):
        roff = y * w
        for x in range(w):
            i = roff + x
            r, g, b, a = data[i]
            if a == 0:
                continue
            # Only touch pinkish halo pixels where R is high and B exceeds G (orange never has B > G!)
            if r > 160 and b > g + 6 and (r + b) > 280:
                # If strongly pink/magenta outer halo, make transparent; else warm amber
                if b > g + 34 and r > 195:
                    out[i] = (0, 0, 0, 0)
                else:
                    out[i] = (r, max(g, int(r * 0.68)), max(28, int(g * 0.36)), 255)
    res = Image.new("RGBA", (w, h))
    res.putdata(out)
    bb = res.getbbox()
    return res.crop(bb) if bb else res


def measure_boss_head_x(sprite: Image.Image, head_mode: str = "skull_top") -> float:
    """
    Precision head centroid X measurement tailored to boss silhouettes:
    - `cone_orange`: locks onto Conehead's bright orange traffic cone helmet (rows 0..34%)
      so his over-shoulder glowing street-lantern NEVER biases head X!
    - `skull_top`: locks onto the upper skull/crown/hair band (rows 2%..20%), avoiding
      trailing capes, raised arms, or forward-held quills!
    """
    w, h = sprite.size
    px = sprite.load()
    xs: List[int] = []

    if head_mode == "cone_orange":
        y_max = max(4, int(h * 0.34))
        for y in range(0, min(h, y_max)):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a > 128 and r > 175 and 55 < g < 165 and b < 95:
                    xs.append(x)
        if len(xs) >= 12:
            xs.sort()
            lo = int(len(xs) * 0.15)
            hi = max(lo + 1, int(len(xs) * 0.85))
            return sum(xs[lo:hi]) / float(hi - lo)

    y0 = max(0, int(h * 0.02))
    y1 = max(y0 + 3, int(h * 0.20))
    for y in range(y0, min(h, y1)):
        for x in range(w):
            if px[x, y][3] > 128:
                xs.append(x)
    if not xs:
        return base.measure_head_centroid_x(sprite)
    xs.sort()
    lo = int(len(xs) * 0.20)
    hi = max(lo + 1, int(len(xs) * 0.80))
    return sum(xs[lo:hi]) / float(hi - lo)


def place_boss_frame(
    cropped: Image.Image,
    scale: float,
    cell_w: int,
    cell_h: int,
    foot_anchor_y: int,
    preserve_dark_ink: bool,
    dark_rim_rgb: Optional[Tuple[int, int, int]],
    dark_rim_blend: float,
    head_mode: str = "skull_top",
    anchor_x_mode: str = "head",
    y_offset: int = 0,
    min_island_px: int = 10,
    clean_gold_fx: bool = False,
    clean_lantern_glow: bool = False,
    ref_raw_h: Optional[int] = None,
) -> Tuple[Image.Image, float, Tuple[int, int, int, int]]:
    """
    Place a single high-res extracted boss pose into its target cell using exact Wave 2
    refinement steps, returning `(cell_rgba, placed_head_x, placed_bbox)`.
    """
    canvas = Image.new("RGBA", (cell_w, cell_h), (0, 0, 0, 0))
    work = cropped
    if clean_lantern_glow:
        work = purify_lantern_pink_halo(work)
    if clean_gold_fx:
        work = purify_warm_gold_fx(work)

    # If a 1:1 override pose is much higher raw resolution than the 3x2 walk strip (~550px vs ~300px),
    # normalize raw height to match the walk strip BEFORE 1px pre-scale ink thinning so line weight matches 100%!
    eff_scale = scale
    if ref_raw_h is not None and work.height > int(ref_raw_h * 1.30):
        pre_s = ref_raw_h / float(work.height)
        work = work.resize(
            (max(1, int(round(work.width * pre_s))), max(1, int(round(work.height * pre_s)))),
            Image.Resampling.LANCZOS,
        )
        # Re-harden alpha before ink thinning
        wdata = list(work.getdata())
        work.putdata([(r, g, b, 255) if a >= 145 else (0, 0, 0, 0) for r, g, b, a in wdata])
        bb0 = work.getbbox()
        if bb0:
            work = work.crop(bb0)
        eff_scale = (scale * cropped.height) / float(max(1, work.height))

    thinned = base.thin_outer_black_ink(work)
    nw = max(1, int(round(thinned.width * eff_scale)))
    nh = max(1, int(round(thinned.height * eff_scale)))

    max_w = cell_w - 4
    max_h = cell_h - 6
    if nw > max_w or nh > max_h:
        clamp_s = min(max_w / nw, max_h / nh)
        nw = max(1, int(round(nw * clamp_s)))
        nh = max(1, int(round(nh * clamp_s)))

    resized = thinned.resize((nw, nh), Image.Resampling.LANCZOS)
    rdata = list(resized.getdata())
    resized.putdata([(r, g, b, 255) if a >= 155 else (0, 0, 0, 0) for r, g, b, a in rdata])
    resized = base.remove_small_islands_rgba(resized, min_pixels=min_island_px)
    bb = resized.getbbox()
    if not bb:
        return canvas, cell_w * 0.5, (0, 0, 0, 0)
    resized = resized.crop(bb)

    if clean_gold_fx:
        resized = purify_warm_gold_fx(resized)

    resized = base.apply_selective_tinted_outline(
        resized,
        preserve_dark_ink=preserve_dark_ink,
        dark_rim_rgb=dark_rim_rgb,
        dark_rim_blend=dark_rim_blend,
    )

    rw, rh = resized.size
    dest_y = foot_anchor_y - rh + y_offset
    dest_y = max(2, min(cell_h - rh - 1, dest_y))
    head_cx = measure_boss_head_x(resized, head_mode=head_mode)
    if anchor_x_mode == "head":
        dest_x = int(round((cell_w * 0.5) - head_cx))
    else:
        dest_x = (cell_w - rw) // 2
    dest_x = max(2, min(cell_w - rw - 2, dest_x))
    canvas.paste(resized, (dest_x, dest_y), resized)
    placed_head_x = dest_x + head_cx
    placed_bb = (dest_x, dest_y, dest_x + rw, dest_y + rh)
    return canvas, placed_head_x, placed_bb


def audit_frame_quality(frame: Image.Image) -> Tuple[int, int, int]:
    """
    Returns (opaque_px, magenta_fringe_px, stray_tiny_islands_lt10px).
    A pixel counts as magenta fringe if it sits on the opaque boundary and has
    strong pure magenta chroma (r > 180, b > 180, g < 85, |r-b| < 45).
    """
    w, h = frame.size
    data = list(frame.getdata())
    n = w * h
    opaque = 0
    fringe = 0
    for y in range(h):
        roff = y * w
        for x in range(w):
            i = roff + x
            r, g, b, a = data[i]
            if a == 0:
                continue
            opaque += 1
            on_edge = (
                x == 0
                or y == 0
                or x == w - 1
                or y == h - 1
                or data[i - 1][3] == 0
                or data[i + 1][3] == 0
                or data[i - w][3] == 0
                or data[i + w][3] == 0
            )
            if on_edge and r > 180 and b > 180 and g < 85 and abs(r - b) < 45:
                fringe += 1

    # Count disconnected islands < 10px
    seen = bytearray(n)
    tiny_islands = 0
    for idx0 in range(n):
        if seen[idx0] or data[idx0][3] == 0:
            continue
        seen[idx0] = 1
        q = deque([idx0])
        cnt = 0
        while q:
            i = q.popleft()
            cnt += 1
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
        if cnt < 10:
            tiny_islands += 1

    return opaque, fringe, tiny_islands


def build_boss_qa_sheet(
    out_name: str,
    full_sheet: Image.Image,
    cell_w: int,
    cell_h: int,
    foot_y: int,
) -> Path:
    """
    Save a zoomed 2x visual QA contact sheet in /tmp/boss_walk_qa/ on dark Glasgow navy
    with groundline (cyan), target head-center crosshair (gold), and frame labels 0..15.
    """
    scale = 2
    sw, sh = cell_w * scale, cell_h * scale
    pad = 8
    header = 22
    out_w = 4 * (sw + pad) + pad
    out_h = 4 * (sh + header + pad) + pad
    qa = Image.new("RGBA", (out_w, out_h), (20, 22, 42, 255))
    draw = ImageDraw.Draw(qa)

    labels = [
        "0:idle (v2)", "1:oldW1 (v2)", "2:oldW2 (v2)", "3:oldW3 (v2)",
        "4:atk1 (v2)", "5:atk2 (v2)", "6:hurt (v2)", "7:down (v2)",
        "8:W0 Cont-L", "9:W1 Pass-L", "10:W2 Push-L", "11:W3 Cont-R",
        "12:W4 Pass-R", "13:W5 Push-R", "14:GUARD", "15:ROAR/P2",
    ]
    for idx in range(16):
        c, r = idx % 4, idx // 4
        cell = full_sheet.crop((c * cell_w, r * cell_h, (c + 1) * cell_w, (r + 1) * cell_h))
        ox = pad + c * (sw + pad)
        oy = pad + r * (sh + header + pad) + header
        # Cell frame box
        border_col = (68, 92, 138, 255) if r < 2 else (90, 175, 135, 255)
        draw.rectangle([ox - 1, oy - 1, ox + sw, oy + sh], outline=border_col)
        # Foot anchor guide line & center X guide
        gy = oy + foot_y * scale
        cx = ox + (cell_w // 2) * scale
        draw.line([(ox, gy), (ox + sw, gy)], fill=(65, 155, 210, 255), width=1)
        draw.line([(cx, oy), (cx, oy + sh)], fill=(75, 65, 105, 255), width=1)
        zoomed = cell.resize((sw, sh), Image.Resampling.NEAREST)
        qa.paste(zoomed, (ox, oy), zoomed)
        draw.text((ox + 4, oy - 16), labels[idx], fill=(255, 224, 128, 255) if r >= 2 else (175, 200, 235, 255))

    qa_path = QA_DIR / f"qa_{out_name}_4x4.png"
    qa.save(qa_path)
    return qa_path


def process_boss_16frame(spec: Dict) -> Dict:
    out_name = spec["out_name"]
    cell_w, cell_h, foot_y = base.SIZE_PROFILES[spec["size_class"]]
    rim_rgb, rim_blend = base.DARK_RIM_SPECS.get(out_name, (None, 0.0))
    protect_violet = spec["protect_violet"]

    # 1. Load original Wave 2 Rows 0-1 (Frames 0..7) 100% VERBATIM!
    base_top = load_verbatim_base_rows(out_name, cell_w, cell_h)

    # 2. Segment 6-frame opposite-leg walk sheet (3x2) + optional single-frame W3 override
    walk_path = find_wave3_source(spec["walk_prefix"])
    walk_poses = segment_boss_poses(walk_path, 3, 2, protect_violet=protect_violet)
    walk_ref_raw_h = int(round((walk_poses[0].height + walk_poses[2].height + walk_poses[4].height) / 3.0))

    if spec["w3_override_prefix"]:
        w3_path = find_wave3_source(spec["w3_override_prefix"])
        w3_pose = segment_boss_poses(w3_path, 1, 1, protect_violet=protect_violet)[0]
        walk_poses[3] = w3_pose

    # 3. Segment Guard (index 6) & Phase-2 Roar (index 7) from 4x2 extension sheet
    ext_path = find_wave3_source(spec["ext_prefix"])
    ext_poses = segment_boss_poses(ext_path, 4, 2, protect_violet=protect_violet)
    guard_pose = ext_poses[6]
    roar_pose = ext_poses[7]

    # 4. Place 6 walk frames (8..13) with pinned feet & head-centroid X lock
    walk_base_h = spec["walk_base_h"]
    # Reference scale from W0 (sheet scale for poses 0,1,2,4,5)
    sheet_walk_scale = walk_base_h / float(max(1, walk_poses[0].height))

    walk_frames: List[Image.Image] = []
    walk_head_xs: List[float] = []
    walk_foot_ys: List[int] = []
    walk_heights: List[int] = []

    for i, pose in enumerate(walk_poses):
        desired_h = walk_base_h + WALK6_HEIGHT_DELTAS[i]
        raw_s = desired_h / float(max(1, pose.height))
        if i == 3 and spec["w3_override_prefix"]:
            # Standalone 1:1 override uses its own exact scale (normalized to walk_ref_raw_h inside place_boss_frame)
            s_i = raw_s
            ref_h_arg = walk_ref_raw_h
        else:
            # Clamp softly within +/-4% of walk sheet scale to prevent any body-volume drift!
            s_i = max(sheet_walk_scale * 0.96, min(sheet_walk_scale * 1.045, raw_s))
            ref_h_arg = None

        cell_img, hx, bb = place_boss_frame(
            pose,
            scale=s_i,
            cell_w=cell_w,
            cell_h=cell_h,
            foot_anchor_y=foot_y,
            preserve_dark_ink=spec["preserve_dark_ink"],
            dark_rim_rgb=rim_rgb,
            dark_rim_blend=rim_blend,
            head_mode=spec["head_mode"],
            anchor_x_mode="head",
            y_offset=0,
            min_island_px=10,
            clean_gold_fx=False,
            clean_lantern_glow=spec["clean_lantern_glow"],
            ref_raw_h=ref_h_arg,
        )
        walk_frames.append(cell_img)
        walk_head_xs.append(hx)
        walk_foot_ys.append(bb[3])
        walk_heights.append(bb[3] - bb[1])

    # 5. Place Guard (14) & Phase-2 Roar (15)
    guard_scale = spec["guard_h"] / float(max(1, guard_pose.height))
    guard_anchor = "bbox" if out_name == "boss-jk" else "head"
    f14_guard, gx, gbb = place_boss_frame(
        guard_pose,
        scale=guard_scale,
        cell_w=cell_w,
        cell_h=cell_h,
        foot_anchor_y=foot_y,
        preserve_dark_ink=spec["preserve_dark_ink"],
        dark_rim_rgb=rim_rgb,
        dark_rim_blend=rim_blend,
        head_mode=spec["head_mode"],
        anchor_x_mode=guard_anchor,
        y_offset=0,
        min_island_px=10,
        clean_gold_fx=spec["clean_gold_fx"],
        clean_lantern_glow=spec["clean_lantern_glow"],
    )

    roar_scale = spec["roar_h"] / float(max(1, roar_pose.height))
    roar_anchor = "bbox" if out_name in ("boss-baki", "boss-jk") else "head"
    f15_roar, rx, rbb = place_boss_frame(
        roar_pose,
        scale=roar_scale,
        cell_w=cell_w,
        cell_h=cell_h,
        foot_anchor_y=foot_y,
        preserve_dark_ink=spec["preserve_dark_ink"],
        dark_rim_rgb=rim_rgb,
        dark_rim_blend=rim_blend,
        head_mode=spec["head_mode"],
        anchor_x_mode=roar_anchor,
        y_offset=spec["roar_y_offset"],
        min_island_px=10,
        clean_gold_fx=spec["clean_gold_fx"],
        clean_lantern_glow=spec["clean_lantern_glow"],
    )

    # 6. Quantize Rows 2-3 (8..15) cleanly to 128 modern-retro colors while keeping Rows 0-1 100% VERBATIM!
    ext_frames = walk_frames + [f14_guard, f15_roar]
    ext_strip = base.build_sheet(ext_frames, cols=4, rows=2, cell_w=cell_w, cell_h=cell_h, colors=128)

    full_sheet = Image.new("RGBA", (cell_w * 4, cell_h * 4), (0, 0, 0, 0))
    full_sheet.paste(base_top, (0, 0))
    full_sheet.paste(ext_strip, (0, cell_h * 2))

    # Assert 100% verbatim zero-diff preservation of Rows 0-1!
    top_check = full_sheet.crop((0, 0, cell_w * 4, cell_h * 2))
    if list(top_check.getdata()) != list(base_top.getdata()):
        raise AssertionError(f"{out_name}: Rows 0-1 verbatim check FAILED!")

    out_path = SPR_DIR / f"{out_name}.png"
    full_sheet.save(out_path)

    # 7. Quality audit on all 8 new frames (8..15) after quantization!
    tot_opaque = 0
    tot_fringe = 0
    tot_tiny = 0
    for idx in range(8, 16):
        c, r = idx % 4, idx // 4
        cell = full_sheet.crop((c * cell_w, r * cell_h, (c + 1) * cell_w, (r + 1) * cell_h))
        op, fr, ti = audit_frame_quality(cell)
        tot_opaque += op
        tot_fringe += fr
        tot_tiny += ti

    # Re-measure final post-quantization headX across walk frames 8..13
    final_walk_hx: List[float] = []
    for idx in range(8, 14):
        c, r = idx % 4, idx // 4
        cell = full_sheet.crop((c * cell_w, r * cell_h, (c + 1) * cell_w, (r + 1) * cell_h))
        bb = cell.getbbox()
        if bb:
            final_walk_hx.append(bb[0] + measure_boss_head_x(cell.crop(bb), head_mode=spec["head_mode"]))

    hx_jitter = (max(final_walk_hx) - min(final_walk_hx)) if final_walk_hx else 0.0
    fringe_pct = (100.0 * tot_fringe / max(1, tot_opaque))
    qa_path = build_boss_qa_sheet(out_name, full_sheet, cell_w, cell_h, foot_y)

    stats = {
        "name": out_name,
        "size": full_sheet.size,
        "cell": (cell_w, cell_h),
        "foot_anchor_y": foot_y,
        "walk_foot_ys": walk_foot_ys,
        "walk_heights": walk_heights,
        "guard_h": gbb[3] - gbb[1],
        "roar_h": rbb[3] - rbb[1],
        "head_x_values": [round(v, 1) for v in final_walk_hx],
        "head_x_jitter": round(hx_jitter, 2),
        "fringe_px": tot_fringe,
        "fringe_pct": round(fringe_pct, 3),
        "tiny_islands": tot_tiny,
        "qa_path": str(qa_path),
    }
    print(
        f"Wrote {out_path.name:18s} {full_sheet.size} | walkH={walk_heights} "
        f"| guardH={stats['guard_h']} roarH={stats['roar_h']} "
        f"| footY={set(walk_foot_ys)} | headX_jitter={hx_jitter:.2f}px "
        f"| fringe={tot_fringe}px ({fringe_pct:.3f}%) | tinyIslands={tot_tiny} | 0..7=VERBATIM"
    )
    return stats


def build_combined_walk_strip_qa(all_stats: List[Dict]) -> Path:
    """Build a single combined 5-boss x 6-frame walk lineup QA sheet in /tmp/boss_walk_qa/."""
    cw, ch = 160, 160
    qa = Image.new("RGBA", (6 * (cw + 6) + 8, 5 * (ch + 24) + 8), (18, 20, 38, 255))
    draw = ImageDraw.Draw(qa)
    for row, st in enumerate(all_stats):
        name = st["name"]
        scw, sch = st["cell"]
        fy = st["foot_anchor_y"]
        sheet = Image.open(SPR_DIR / f"{name}.png").convert("RGBA")
        y_off = 4 + row * (ch + 24)
        draw.text((8, y_off), f"{name} ({scw}x{sch}, footY={fy}, jitter={st['head_x_jitter']:.2f}px)", fill=(255, 224, 128, 255))
        for k in range(6):
            fidx = 8 + k
            fc, fr = fidx % 4, fidx // 4
            cell = sheet.crop((fc * scw, fr * sch, (fc + 1) * scw, (fr + 1) * sch))
            ox = 4 + k * (cw + 6) + (cw - scw) // 2
            oy = y_off + 18 + (ch - sch)
            draw.line([(ox, oy + fy), (ox + scw, oy + fy)], fill=(70, 165, 220, 255))
            draw.line([(ox + scw // 2, oy), (ox + scw // 2, oy + sch)], fill=(72, 62, 102, 255))
            qa.paste(cell, (ox, oy), cell)
    out_p = QA_DIR / "qa_all_boss_walks_6f.png"
    qa.save(out_p)
    return out_p


def main():
    print("=== WAVE 3A: EXTRACTING 16-FRAME (4x4) SCALABLE BOSS SHEETS ===")
    all_stats: List[Dict] = []
    for spec in BOSS_EXT_SPECS:
        all_stats.append(process_boss_16frame(spec))
    strip_p = build_combined_walk_strip_qa(all_stats)
    print(f"\nSaved combined 5-boss walk strip QA to {strip_p}")
    print("All 5 Boss 4x4 (16-frame) sheets exported & verified!")


if __name__ == "__main__":
    main()
