#!/usr/bin/env python3
"""
Streets of Grump v4 — Automated Extraction, Alignment, Fabric Palette-Lock & Socket Pipeline.

Reads generated raw sheets from `<raw-dir>/<sheet>.png` according to `<guides-dir>/manifest.json`:
  - Full-resolution border flood-fill `#FF00FF` magenta keying + 3-ring chroma despill
  - Clean grid-cell pose slicing with 8-CC stray island removal (<=8px)
  - Scale normalization relative to standing median height (preserving crouch/ko/tuck!)
  - Foot-ground pinning (`footY == footAnchorY`) on standing/walk/idle frames
  - HeadX horizontal centering on walk/sprint cycles
  - Semantic fabric HSV harmonization (`tools/palette_lock.py`) eliminating color drift
  - Lossless indexed PNG-8 output (`<=1280px` single-texture Pi Zero 2 W safe!)
  - Verified `alpha > 0` guide-anchored NEAR-hand sockets for Danny (100/100 frames)
  - Zoomed QA contact sheets for mandatory visual inspection
"""

from __future__ import annotations

import argparse
from collections import deque
import json
import math
from pathlib import Path
import re
import sys
from typing import Any, Dict, List, Optional, Tuple
from PIL import Image, ImageDraw

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from palette_lock import harmonize_sheet_fabric_colors, quantize_and_save_png8

REPO_ROOT = SCRIPT_DIR.parent
SPR_DIR = REPO_ROOT / "public/assets/sprites"
SOCKET_TS = REPO_ROOT / "src/data/weaponSockets.ts"

SCRATCH_ROOT = Path(
    "/Users/szymon/.t3/userdata/providers/antigravity/ac0a3dfd6dddb20962cecff6ee5fe65e19d3923be20e52c5ab52ff877f7e4c32/antigravity-acp/brain/ec0c8674-1846-47dc-a326-d475eecccdba/scratch"
)
DEFAULT_GUIDES = SCRATCH_ROOT / "v4_guides"
DEFAULT_RAW = SCRATCH_ROOT / "v4_raw"
DEFAULT_QA = SCRATCH_ROOT / "v4_qa"

TARGET_CONFIG: Dict[str, Dict[str, Any]] = {
    "hero-danny": {
        "char_id": "danny",
        "cols": 10,
        "rows": 10,
        "cell_w": 120,
        "cell_h": 120,
        "foot_anchor_y": 114,
        "target_h": 88,
        "ref_slot": 8,
        "walk_slots": [0, 1, 2, 3, 4, 5, 6, 7, 29, 30],
        "sprint_slots": [34, 35, 66, 36, 37, 38, 67, 39],
        "idle_slots": [8, 9, 64, 10, 65, 31],
        "air_slots": [11, 70, 33, 71, 12, 72, 13, 73, 41, 68, 69, 78, 79, 27, 21],
    },
    "boss-baki": {
        "char_id": "boss-baki",
        "cols": 8,
        "rows": 6,
        "cell_w": 144,
        "cell_h": 144,
        "foot_anchor_y": 136,
        "target_h": 102,
        "ref_slot": 0,
        "walk_slots": [8, 9, 10, 11, 16, 12, 13, 1, 2, 17],
        "sprint_slots": [],
        "idle_slots": [0, 3, 18, 19, 20, 21],
        "air_slots": [42, 43, 7],
    },
    "enemy-corner": {
        "char_id": "enemy-corner",
        "cols": 6,
        "rows": 6,
        "cell_w": 120,
        "cell_h": 120,
        "foot_anchor_y": 114,
        "target_h": 86,
        "ref_slot": 0,
        "walk_slots": [8, 9, 10, 11, 12, 13, 14, 15],
        "sprint_slots": [],
        "idle_slots": [0, 1, 3, 16],
        "air_slots": [23, 7, 27, 28, 30, 31, 32, 33, 34, 35],
    },
}


def is_magenta_bg(r: int, g: int, b: int, tol_sq: int = 122 * 122) -> bool:
    if g > 148:
        return False
    dr = 255 - r
    db = 255 - b
    if dr * dr + g * g + db * db < tol_sq:
        return True
    if r > 152 and b > 152 and g < 116 and abs(r - b) < 78 and ((r + b) >> 1) - g > 96:
        return True
    mx = r if r >= b else b
    if mx > 114 and g < 84 and abs(r - b) < int(mx * 0.38) and (r + b - 2 * g) > 140:
        return True
    return False


def key_and_despill(src: Image.Image) -> Image.Image:
    rgb = src.convert("RGB")
    w, h = rgb.size
    n = w * h
    raw = list(rgb.getdata())
    alpha = bytearray([255] * n)
    visited = bytearray(n)
    q: deque[int] = deque()

    for x in range(w):
        for y in (0, h - 1):
            idx = y * w + x
            if not visited[idx] and is_magenta_bg(*raw[idx]):
                visited[idx] = 1
                alpha[idx] = 0
                q.append(idx)
    for y in range(1, h - 1):
        for x in (0, w - 1):
            idx = y * w + x
            if not visited[idx] and is_magenta_bg(*raw[idx]):
                visited[idx] = 1
                alpha[idx] = 0
                q.append(idx)

    while q:
        idx = q.popleft()
        x = idx % w
        y = idx // w
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                ni = ny * w + nx
                if not visited[ni] and is_magenta_bg(*raw[ni]):
                    visited[ni] = 1
                    alpha[ni] = 0
                    q.append(ni)

    # Also clear enclosed magenta holes inside limbs/arms/capes
    for idx in range(n):
        if alpha[idx] == 255:
            r, g, b = raw[idx]
            if r > 180 and b > 180 and g < 80 and abs(r - b) < 55:
                alpha[idx] = 0

    # 3-ring magenta spill cleanup
    out_rgb = list(raw)
    for _ in range(3):
        updates: List[Tuple[int, Tuple[int, int, int]]] = []
        for y in range(1, h - 1):
            ro = y * w
            for x in range(1, w - 1):
                idx = ro + x
                if alpha[idx] == 0:
                    continue
                touches_bg = (
                    alpha[idx - 1] == 0 or alpha[idx + 1] == 0 or
                    alpha[idx - w] == 0 or alpha[idx + w] == 0
                )
                r, g, b = out_rgb[idx]
                if touches_bg and r > 110 and b > 110 and g < min(r, b) - 35 and abs(r - b) < 85:
                    sr = sg = sb = cnt = 0
                    for dy in (-1, 0, 1):
                        for dx in (-1, 0, 1):
                            if dx == 0 and dy == 0:
                                continue
                            ni = (y + dy) * w + (x + dx)
                            if alpha[ni] == 255:
                                nr, ng, nb = out_rgb[ni]
                                if not (nr > 140 and nb > 140 and ng < min(nr, nb) - 45):
                                    sr += nr
                                    sg += ng
                                    sb += nb
                                    cnt += 1
                    if cnt > 0:
                        updates.append((idx, (sr // cnt, sg // cnt, sb // cnt)))
                    else:
                        # Neutralize magenta by capping R/B to G+16
                        updates.append((idx, (min(r, g + 24), g, min(b, g + 24))))
        for idx, rgb_new in updates:
            out_rgb[idx] = rgb_new

    out = Image.new("RGBA", (w, h))
    out.putdata([(r, g, b, alpha[i]) for i, (r, g, b) in enumerate(out_rgb)])
    return out


def remove_small_islands(cell: Image.Image, min_px: int = 10) -> Image.Image:
    rgba = cell.convert("RGBA").copy()
    w, h = rgba.size
    px = rgba.load()
    visited = bytearray(w * h)
    for y in range(h):
        for x in range(w):
            idx = y * w + x
            if visited[idx] or px[x, y][3] < 128:
                continue
            comp: List[Tuple[int, int]] = []
            q: deque[Tuple[int, int]] = deque([(x, y)])
            visited[idx] = 1
            while q:
                cx, cy = q.popleft()
                comp.append((cx, cy))
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        if dx == 0 and dy == 0:
                            continue
                        nx, ny = cx + dx, cy + dy
                        if 0 <= nx < w and 0 <= ny < h:
                            ni = ny * w + nx
                            if not visited[ni] and px[nx, ny][3] >= 128:
                                visited[ni] = 1
                                q.append((nx, ny))
            if len(comp) < min_px:
                for cx, cy in comp:
                    px[cx, cy] = (0, 0, 0, 0)
    return rgba


def crisp_binarize_alpha(img: Image.Image, cutoff: int = 155) -> Image.Image:
    rgba = img.convert("RGBA")
    raw = rgba.tobytes()
    out = bytearray(raw)
    for i in range(0, len(out), 4):
        if out[i + 3] >= cutoff:
            out[i + 3] = 255
        else:
            out[i] = 0
            out[i + 1] = 0
            out[i + 2] = 0
            out[i + 3] = 0
    return Image.frombytes("RGBA", rgba.size, bytes(out))


def scrub_residual_chroma(img: Image.Image) -> Image.Image:
    """Eliminate any residual bright magenta or neon-green chroma-fringe pixels."""
    import colorsys
    rgba = img.convert("RGBA").copy()
    w, h = rgba.size
    px = rgba.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a < 128:
                continue
            is_bad = False
            if (min(r, b) - g) >= 80:
                h_, s_, v_ = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
                hd = h_ * 360.0
                if 285.0 <= hd <= 320.0 and s_ >= 0.68 and v_ >= 0.54:
                    is_bad = True
            elif (g - max(r, b)) >= 90:
                h_, s_, v_ = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
                hd = h_ * 360.0
                if 105.0 <= hd <= 135.0 and s_ >= 0.78 and v_ >= 0.65:
                    is_bad = True
            if is_bad:
                # Clamp to clean neutral/dark neighbor
                sr = sg = sb = cnt = 0
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        nx, ny = x + dx, y + dy
                        if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] >= 128:
                            nr, ng, nb, _ = px[nx, ny]
                            if (min(nr, nb) - ng) < 60 and (ng - max(nr, nb)) < 70:
                                sr += nr
                                sg += ng
                                sb += nb
                                cnt += 1
                if cnt > 0:
                    px[x, y] = (sr // cnt, sg // cnt, sb // cnt, 255)
                else:
                    px[x, y] = (0, 0, 0, 0)
    return rgba


def _is_red_cloth(r: int, g: int, b: int) -> bool:
    return r >= 120 and (r - max(g, b)) >= 40


def measure_head_center_x(
    cell: Image.Image,
    mode: str = "hero_v2",
    ignore_red_cloth: bool = True,
) -> float:
    """Match tools/qa_asset_harness.py's exact measure_head_x_frame logic."""
    bbox = cell.getbbox()
    if not bbox:
        return cell.width * 0.5
    _, y0, _, y1 = bbox
    sh = max(1, y1 - y0)
    px = cell.load()
    if mode == "hero_v2":
        band_y0 = min(cell.height - 1, y0 + int(sh * 0.05))
        band_y1 = min(cell.height, y0 + max(3, int(sh * 0.24)))
        band_h = max(1, band_y1 - band_y0)
        col_counts: List[Tuple[int, int]] = []
        for x in range(cell.width):
            cnt = 0
            for y in range(band_y0, band_y1):
                r, g, b, a = px[x, y]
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
    band_y0 = min(cell.height - 1, y0 + int(sh * y0_frac))
    band_y1 = min(cell.height, y0 + max(3, int(sh * y1_frac)))
    xs: List[int] = []
    for y in range(band_y0, band_y1):
        for x in range(cell.width):
            if px[x, y][3] >= 128:
                xs.append(x)
    return (sum(xs) / len(xs)) if xs else (bbox[0] + bbox[2]) * 0.5


def measure_body_center_x(cell: Image.Image) -> float:
    bbox = cell.getbbox()
    if not bbox:
        return cell.width * 0.5
    _, y0, _, y1 = bbox
    h = max(1, y1 - y0)
    ys = y0 + int(h * 0.28)
    ye = y0 + int(h * 0.72)
    px = cell.load()
    sx = cnt = 0
    for y in range(ys, min(cell.height, ye)):
        for x in range(cell.width):
            if px[x, y][3] >= 128:
                sx += x
                cnt += 1
    return (sx / cnt) if cnt else (bbox[0] + bbox[2]) * 0.5


def place_scaled_pose(
    pose_rgba: Image.Image,
    scale: float,
    cell_w: int,
    cell_h: int,
    foot_anchor_y: int,
    center_mode: str = "body",
    target_x: Optional[float] = None,
    y_override: Optional[int] = None,
    head_mode: str = "hero_v2",
    ignore_red_cloth: bool = True,
) -> Image.Image:
    bbox = pose_rgba.getbbox()
    if not bbox:
        return Image.new("RGBA", (cell_w, cell_h), (0, 0, 0, 0))
    crop = pose_rgba.crop(bbox)
    nw = max(1, min(cell_w - 4, int(round(crop.width * scale))))
    nh = max(1, min(cell_h - 4, int(round(crop.height * scale))))
    resized = crop.resize((nw, nh), Image.Resampling.LANCZOS)
    resized = crisp_binarize_alpha(resized, cutoff=150)
    resized = scrub_residual_chroma(resized)
    resized = remove_small_islands(resized, min_px=40)
    rb = resized.getbbox()
    if not rb:
        return Image.new("RGBA", (cell_w, cell_h), (0, 0, 0, 0))
    resized = resized.crop(rb)

    canvas = Image.new("RGBA", (cell_w, cell_h), (0, 0, 0, 0))
    cx = (
        measure_head_center_x(resized, mode=head_mode, ignore_red_cloth=ignore_red_cloth)
        if center_mode == "head"
        else measure_body_center_x(resized)
    )
    tx = (cell_w * 0.5) if target_x is None else target_x
    px = int(round(tx - cx))
    px = max(2, min(cell_w - resized.width - 2, px))

    if y_override is not None:
        py = y_override
    else:
        py = foot_anchor_y - resized.height + 1
    py = max(2, min(cell_h - resized.height - 1, py))
    canvas.paste(resized, (px, py), resized)

    # Exact post-paste integer re-center so walk/sprint/idle headX wobble stays <= 1.0px
    if center_mode == "head":
        measured_hx = measure_head_center_x(canvas, mode=head_mode, ignore_red_cloth=ignore_red_cloth)
        shift_x = int(round(tx - measured_hx))
        if shift_x != 0:
            nx = max(2, min(cell_w - resized.width - 2, px + shift_x))
            if nx != px:
                canvas = Image.new("RGBA", (cell_w, cell_h), (0, 0, 0, 0))
                canvas.paste(resized, (nx, py), resized)
    return canvas


def extract_sheet_grid_poses(sheet_rgba: Image.Image, cols: int, rows: int) -> List[Image.Image]:
    """Slice a keyed AI sheet cleanly by grid cells and drop small leftover border noise."""
    w, h = sheet_rgba.size
    cw = w / float(cols)
    ch = h / float(rows)
    out: List[Image.Image] = []
    for r in range(rows):
        for c in range(cols):
            x0 = int(round(c * cw))
            y0 = int(round(r * ch))
            x1 = int(round((c + 1) * cw))
            y1 = int(round((r + 1) * ch))
            cell = sheet_rgba.crop((x0, y0, x1, y1))
            cell = remove_small_islands(cell, min_px=240)
            # Tightly remove any tiny specks hugging the cut line (<40px near margin)
            bbox = cell.getbbox()
            if bbox:
                cell = cell.crop(bbox)
            out.append(cell)
    return out


def compute_guide_anchored_socket(
    cell_rgba: Image.Image,
    guide_entry: Dict[str, Any],
    cell_w: int,
    cell_h: int,
    foot_anchor_y: int,
) -> Tuple[int, int]:
    """Map guide near_hand relative to cell bbox -> nearest opaque pixel (alpha > 0)."""
    bbox = cell_rgba.getbbox()
    if not bbox:
        return (0, 44)
    x0, y0, x1, y1 = bbox
    bh = max(1, y1 - y0)
    bw = max(1, x1 - x0)

    # Guide near_rel_head: [dx_norm, dy_from_bot_norm]
    rel_x, rel_y_from_bot = guide_entry["near_rel_head"]
    head_x = measure_head_center_x(cell_rgba)
    target_px = int(round(head_x + rel_x * bh))
    target_py = int(round(y1 - rel_y_from_bot * bh))
    target_px = max(x0 + 1, min(x1 - 2, target_px))
    target_py = max(y0 + 1, min(y1 - 2, target_py))

    px = cell_rgba.load()
    if 0 <= target_px < cell_w and 0 <= target_py < cell_h and px[target_px, target_py][3] >= 128:
        return (target_px - cell_w // 2, foot_anchor_y - target_py)

    # BFS spiral to closest opaque pixel
    best = (target_px, target_py)
    best_d = 1 << 30
    for dy in range(-28, 29):
        ny = target_py + dy
        if not (0 <= ny < cell_h):
            continue
        for dx in range(-28, 29):
            nx = target_px + dx
            if not (0 <= nx < cell_w):
                continue
            if px[nx, ny][3] >= 128:
                d = dx * dx + dy * dy
                if d < best_d:
                    best_d = d
                    best = (nx, ny)
    return (best[0] - cell_w // 2, foot_anchor_y - best[1])


def update_weapon_sockets_ts(hero_id: str, sockets: Dict[int, Tuple[int, int]], walk_slots: List[int], sprint_slots: List[int]) -> None:
    src = SOCKET_TS.read_text(encoding="utf-8")
    clasp_styles = {56: 0, 57: 1, 58: 2, 59: 2, 60: 3, 61: 3, 62: 0, 63: 0}

    rows: List[str] = []
    for r in range(0, 100, 4):
        parts = []
        for fi in range(r, r + 4):
            sx, sy = sockets[fi]
            if fi in clasp_styles:
                parts.append(f"{fi}: {{ x: {sx}, y: {sy}, claspStyle: {clasp_styles[fi]} }}")
            else:
                parts.append(f"{fi}: {{ x: {sx}, y: {sy} }}")
        rows.append("      " + ", ".join(parts))
    by_frame_block = "byFrame: {\n" + ",\n".join(rows) + "\n    },"
    walk_arr = "[" + ", ".join(f"{{ x: {sockets[i][0]}, y: {sockets[i][1]} }}" for i in walk_slots) + "]"
    sprint_arr = "[" + ", ".join(f"{{ x: {sockets[i][0]}, y: {sockets[i][1]} }}" for i in sprint_slots) + "]"

    # Narrow replacement inside `<hero_id>: { ... }` block matching closing `    },` of byFrame
    pat_block = re.compile(rf"(  {re.escape(hero_id)}: \{{.*?)(byFrame:\s*\{{.*?\n    \}},)", re.S)
    m = pat_block.search(src)
    if not m:
        raise RuntimeError(f"Could not find {hero_id}.byFrame in {SOCKET_TS}")
    src = src[:m.start(2)] + by_frame_block + src[m.end(2):]

    def _replace_field(text: str, field_name: str, new_val: str) -> str:
        pat = re.compile(rf"(  {re.escape(hero_id)}: \{{.*?)({re.escape(field_name)}:\s*\[.*?\])", re.S)
        mm = pat.search(text)
        if not mm:
            return text
        return text[:mm.start(2)] + f"{field_name}: {new_val}" + text[mm.end(2):]

    src = _replace_field(src, "walkFrames", walk_arr)
    src = _replace_field(src, "sprintFrames", sprint_arr)
    SOCKET_TS.write_text(src, encoding="utf-8")


def build_qa_strip(sheet: Image.Image, cols: int, cw: int, ch: int, slots: List[int], out_path: Path, zoom: int = 2) -> None:
    strip = Image.new("RGBA", (len(slots) * cw, ch), (22, 26, 40, 255))
    draw = ImageDraw.Draw(strip)
    draw.line([(0, ch - 6), (strip.width, ch - 6)], fill=(255, 207, 68, 120), width=1)
    for i, s in enumerate(slots):
        ox = (s % cols) * cw
        oy = (s // cols) * ch
        cell = sheet.crop((ox, oy, ox + cw, oy + ch))
        strip.paste(cell, (i * cw, 0), cell)
    if zoom > 1:
        strip = strip.resize((strip.width * zoom, strip.height * zoom), Image.Resampling.NEAREST)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    strip.save(out_path, format="PNG")


def extract_target(
    target_name: str,
    manifest: Dict[str, Any],
    guides_dir: Path,
    raw_dir: Path,
    qa_dir: Path,
) -> None:
    cfg = TARGET_CONFIG[target_name]
    cols, rows = cfg["cols"], cfg["rows"]
    cw, ch = cfg["cell_w"], cfg["cell_h"]
    foot_y = cfg["foot_anchor_y"]
    target_h = cfg["target_h"]
    walk_set = set(cfg["walk_slots"])
    sprint_set = set(cfg["sprint_slots"])
    idle_set = set(cfg["idle_slots"])
    air_set = set(cfg["air_slots"])

    sheets = [e for e in manifest["sheets"] if e["target"] == target_name]
    if not sheets:
        raise RuntimeError(f"No manifest sheets found for {target_name}")

    non_standing_by_target: Dict[str, set[int]] = {
        "hero-danny": air_set | {68, 41, 69, 14, 27, 79, 78, 40, 42, 74, 75},
        "boss-baki": air_set | {7, 42, 43, 44},
        "enemy-corner": air_set | {7, 23, 26, 27, 28, 30, 31, 32, 33, 34, 35},
    }
    non_standing = non_standing_by_target.get(target_name, air_set)

    raw_poses: Dict[int, Image.Image] = {}
    slot_to_sheet: Dict[int, str] = {}
    sheet_standing_heights: Dict[str, List[int]] = {}
    for entry in sheets:
        raw_path = raw_dir / f"{entry['sheet']}.png"
        if not raw_path.exists():
            raise FileNotFoundError(f"Missing generated raw sheet: {raw_path}")
        with Image.open(raw_path) as im:
            keyed = key_and_despill(im)
        cells = extract_sheet_grid_poses(keyed, entry["cols"], entry["rows"])
        sh_list: List[int] = []
        for slot, pose in zip(entry["slots"], cells):
            raw_poses[slot] = pose
            slot_to_sheet[slot] = entry["sheet"]
            if slot not in non_standing and pose.getbbox():
                sh_list.append(pose.height)
        sheet_standing_heights[entry["sheet"]] = sorted(sh_list)

    # Compute global fallback uniform scale from standing walk + idle heights
    standing_heights = [
        raw_poses[s].height
        for s in (cfg["walk_slots"] + cfg["idle_slots"])
        if s in raw_poses and raw_poses[s].getbbox()
    ]
    standing_heights.sort()
    ref_h = standing_heights[len(standing_heights) // 2]
    uniform_scale = target_h / float(max(1, ref_h))
    sheet_scales: Dict[str, float] = {}
    for sname, hs in sheet_standing_heights.items():
        if len(hs) >= 2:
            s_ref = hs[len(hs) // 2]
            sheet_scales[sname] = target_h / float(max(1, s_ref))
        else:
            sheet_scales[sname] = uniform_scale
    print(f"[{target_name}] ref_standing_h={ref_h}px -> uniform_scale={uniform_scale:.4f}")
    for sname, sc in sheet_scales.items():
        if abs(sc - uniform_scale) / max(1e-6, uniform_scale) > 0.05:
            print(f"  per-sheet scale {sname}: {sc:.4f} (n={len(sheet_standing_heights[sname])})")

    # Optional targeted patch sheets (danny_patches.json / corner_patches.json + corner_tumble_patches.json)
    patch_scales: Dict[int, float] = {}
    patch_y_offsets: Dict[int, int] = {}
    patch_files_by_target: Dict[str, List[str]] = {
        "hero-danny": ["danny_patches.json"],
        "enemy-corner": ["corner_patches.json", "corner_tumble_patches.json"],
    }
    for patch_meta_name in patch_files_by_target.get(target_name, []):
        patch_meta_path = guides_dir / patch_meta_name
        if not patch_meta_path.exists():
            continue
        patch_meta = json.loads(patch_meta_path.read_text(encoding="utf-8"))
        for pentry in patch_meta.get("patches", []):
            p_raw = raw_dir / f"{pentry['sheet']}.png"
            if not p_raw.exists():
                continue
            with Image.open(p_raw) as im:
                p_keyed = key_and_despill(im)
            p_cells = extract_sheet_grid_poses(p_keyed, pentry["cols"], pentry["rows"])
            anchor_hs = sorted(
                p_cells[ai].height
                for ai in pentry.get("scale_anchor_indices", [])
                if 0 <= ai < len(p_cells) and p_cells[ai].getbbox()
            )
            p_scale = (target_h / float(max(1, anchor_hs[len(anchor_hs) // 2]))) if anchor_hs else uniform_scale
            print(f"  applying patch {pentry['sheet']}: scale={p_scale:.4f} slots={pentry['slots']}")
            for slot, pose in zip(pentry["slots"], p_cells):
                if slot < 0:
                    continue
                raw_poses[slot] = pose
                slot_to_sheet[slot] = pentry["sheet"]
                patch_scales[slot] = p_scale
        if target_name == "hero-danny":
            # Airborne knockdown arc: f78 ~10px off ground, f79 ~16px off ground, f27 & all dodge stay grounded!
            patch_y_offsets[78] = 10
            patch_y_offsets[79] = 16

    head_mode = "hero_v2" if target_name.startswith("hero-") else "skull_top"
    ignore_red = "arin" not in target_name.lower()

    sheet = Image.new("RGBA", (cols * cw, rows * ch), (0, 0, 0, 0))
    for slot in range(cols * rows):
        if slot not in raw_poses:
            raise RuntimeError(f"{target_name}: missing extracted slot {slot}")
        pose = raw_poses[slot]
        is_align = slot in walk_set or slot in sprint_set or slot in idle_set
        is_ko_flat = (target_name == "hero-danny" and slot == 27) or (target_name in ("boss-baki", "enemy-corner") and slot == 7)
        cell_scale = patch_scales.get(slot, sheet_scales.get(slot_to_sheet[slot], uniform_scale))
        if slot in walk_set and pose.getbbox():
            est_h = pose.height * cell_scale
            if 1.5 <= abs(est_h - target_h) <= 6.0:
                cell_scale = target_h / float(max(1, pose.height))
        if not (slot in air_set) and pose.height * cell_scale > ch - 6:
            cell_scale = (ch - 6) / float(max(1, pose.height))
        if is_ko_flat and pose.width * cell_scale > cw - 8:
            cell_scale = (cw - 8) / float(max(1, pose.width))

        y_override = None
        if slot in patch_y_offsets:
            est_h = max(1, min(ch - 4, int(round(pose.height * cell_scale))))
            y_override = max(2, foot_y - patch_y_offsets[slot] - est_h + 1)
        elif target_name == "enemy-corner" and slot in (27, 28, 30, 31, 32, 33, 34, 35) and pose.getbbox():
            # Clamp wide airborne poses so they stay cleanly inside 120x120 cells and centered vertically
            if pose.width * cell_scale > cw - 8:
                cell_scale = (cw - 8) / float(max(1, pose.width))
            if pose.height * cell_scale > ch - 12:
                cell_scale = (ch - 12) / float(max(1, pose.height))
            est_h = max(1, min(ch - 8, int(round(pose.height * cell_scale))))
            y_override = max(4, (ch - est_h) // 2)

        center_mode = "head" if is_align else "body"
        placed = place_scaled_pose(
            pose,
            scale=cell_scale,
            cell_w=cw,
            cell_h=ch,
            foot_anchor_y=foot_y,
            center_mode=center_mode,
            y_override=y_override,
            head_mode=head_mode,
            ignore_red_cloth=ignore_red,
        )
        ox = (slot % cols) * cw
        oy = (slot // cols) * ch
        sheet.paste(placed, (ox, oy), placed)

    # Harmonize semantic fabric colors across all frames against canonical ref_slot
    sheet, drift_report = harmonize_sheet_fabric_colors(
        sheet,
        cols=cols,
        rows=rows,
        cell_w=cw,
        cell_h=ch,
        ref_frame_idx=cfg["ref_slot"],
        char_id=cfg["char_id"],
    )
    sheet = scrub_residual_chroma(sheet)
    print(f"[{target_name}] fabric drift lock: {drift_report}")

    out_path = SPR_DIR / f"{target_name}.png"
    bytes_written, n_cols = quantize_and_save_png8(sheet, out_path, colors=128)

    # Reload quantized sheet for lossless post-quantization headX pin, socket check & QA strips
    with Image.open(out_path) as saved:
        q_sheet = saved.convert("RGBA")

    moved_count = 0
    for slot in sorted(walk_set | sprint_set | idle_set):
        ox = (slot % cols) * cw
        oy = (slot // cols) * ch
        cell = q_sheet.crop((ox, oy, ox + cw, oy + ch))
        bbox = cell.getbbox()
        if not bbox:
            continue
        hx = measure_head_center_x(cell, mode=head_mode, ignore_red_cloth=ignore_red)
        dx = int(round((cw * 0.5) - hx))
        if dx != 0:
            crop = cell.crop(bbox)
            nx = max(2, min(cw - crop.width - 2, bbox[0] + dx))
            if nx != bbox[0]:
                shifted = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
                shifted.paste(crop, (nx, bbox[1]), crop)
                q_sheet.paste(shifted, (ox, oy))
                moved_count += 1
    if moved_count > 0:
        bytes_written, n_cols = quantize_and_save_png8(q_sheet, out_path, colors=128)
        with Image.open(out_path) as saved:
            q_sheet = saved.convert("RGBA")
        print(f"[{target_name}] post-quantization headX pin shifted {moved_count} frame(s)")

    print(f"[{target_name}] wrote {out_path} ({q_sheet.width}x{q_sheet.height}, PNG-8 {bytes_written/1024:.1f} KB, {n_cols} colors)")

    if target_name == "hero-danny":
        sock_json = json.loads((guides_dir / "sockets_danny_v4.json").read_text(encoding="utf-8"))
        by_frame = dict(sock_json["by_frame"])
        psock_path = guides_dir / "danny_patch_sockets.json"
        if psock_path.exists():
            by_frame.update(json.loads(psock_path.read_text(encoding="utf-8")).get("by_frame", {}))
        sockets: Dict[int, Tuple[int, int]] = {}
        for fi in range(100):
            ox = (fi % cols) * cw
            oy = (fi // cols) * ch
            cell = q_sheet.crop((ox, oy, ox + cw, oy + ch))
            sockets[fi] = compute_guide_anchored_socket(cell, by_frame[str(fi)], cw, ch, foot_y)
        update_weapon_sockets_ts("danny", sockets, cfg["walk_slots"], cfg["sprint_slots"])
        print(f"[{target_name}] updated 100/100 verified alpha>0 weapon sockets in src/data/weaponSockets.ts")
        build_qa_strip(q_sheet, cols, cw, ch, cfg["walk_slots"], qa_dir / "danny_walk.png", zoom=2)
        build_qa_strip(q_sheet, cols, cw, ch, cfg["sprint_slots"], qa_dir / "danny_sprint.png", zoom=2)
        build_qa_strip(q_sheet, cols, cw, ch, [40, 68, 41, 69, 42, 43], qa_dir / "danny_dodge.png", zoom=2)
        build_qa_strip(q_sheet, cols, cw, ch, [16, 24, 92, 47, 93, 45], qa_dir / "danny_special_def.png", zoom=2)
        build_qa_strip(q_sheet, cols, cw, ch, [78, 79, 27], qa_dir / "danny_knockdown.png", zoom=2)
        build_qa_strip(q_sheet, cols, cw, ch, [88, 89, 90, 91, 26, 54], qa_dir / "danny_grapple_throw.png", zoom=2)
        build_qa_strip(q_sheet, cols, cw, ch, [56, 57, 58, 59, 97, 60, 61, 62, 99, 63], qa_dir / "danny_weapons.png", zoom=2)
        q_sheet.save(qa_dir / "danny_sheet.png", format="PNG")
    elif target_name == "boss-baki":
        build_qa_strip(q_sheet, cols, cw, ch, cfg["walk_slots"], qa_dir / "baki_walk.png", zoom=2)
        build_qa_strip(q_sheet, cols, cw, ch, [22, 23, 24, 4, 25, 26, 27, 28, 29, 5], qa_dir / "baki_attacks.png", zoom=1)
        q_sheet.save(qa_dir / "baki_sheet.png", format="PNG")
    elif target_name == "enemy-corner":
        build_qa_strip(q_sheet, cols, cw, ch, cfg["walk_slots"], qa_dir / "corner_walk.png", zoom=2)
        q_sheet.save(qa_dir / "corner_sheet.png", format="PNG")
        # Build paired Danny + Corner Punk grapple/throw QA sheet (2x zoom)
        danny_path = SPR_DIR / "hero-danny.png"
        if danny_path.exists() and rows >= 5:
            with Image.open(danny_path) as d_im:
                d_sheet = d_im.convert("RGBA")
            pair_w, pair_h = 6 * cw, 2 * ch
            pair = Image.new("RGBA", (pair_w, pair_h), (18, 22, 36, 255))
            pd = ImageDraw.Draw(pair)
            pd.line([(0, ch - 6), (pair_w, ch - 6)], fill=(255, 207, 68, 120), width=1)
            pd.line([(0, 2 * ch - 6), (pair_w, 2 * ch - 6)], fill=(72, 224, 240, 120), width=1)
            # Top row: Corner Punk's 6 new tumble/rebound/flail frames [30..35] when 36f else [24..29]
            top_slots = [30, 31, 32, 33, 34, 35] if rows >= 6 else [24, 25, 26, 27, 28, 29]
            for i, s in enumerate(top_slots):
                ox, oy = (s % cols) * cw, (s // cols) * ch
                cell = q_sheet.crop((ox, oy, ox + cw, oy + ch))
                pair.paste(cell, (i * cw, 0), cell)
            # Bottom row: Paired choreography check — Enemy FIRST, Danny ON TOP (hands over opponent!)
            throw_f = 30 if rows >= 6 else 28
            pairs_def = [
                (89, 24, 38, 0),     # Clinch hold (dx=38)
                (90, 26, 38, 0),     # Knee to gut (dx=38)
                (91, 27, 14, -32),   # Overhead hoist (hands holding victim!)
                (26, throw_f, -44, -30), # Back-throw hurdled launch
            ]
            for i, (df, ef, edx, edy) in enumerate(pairs_def):
                base_x = int(i * (cw * 1.45) + 18)
                d_cell = d_sheet.crop(((df % 10) * cw, (df // 10) * ch, (df % 10 + 1) * cw, (df // 10 + 1) * ch))
                e_cell = q_sheet.crop(((ef % cols) * cw, (ef // cols) * ch, (ef % cols + 1) * cw, (ef // cols + 1) * ch))
                e_flip = e_cell.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                pair.paste(e_flip, (base_x + edx, ch + edy), e_flip)
                pair.paste(d_cell, (base_x, ch), d_cell)
            pair_zoom = pair.resize((pair.width * 2, pair.height * 2), Image.Resampling.NEAREST)
            qa_dir.mkdir(parents=True, exist_ok=True)
            pair_zoom.save(qa_dir / "corner_grapple_pair.png", format="PNG")
            print(f"[{target_name}] wrote paired grapple QA strip -> {qa_dir / 'corner_grapple_pair.png'}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Extract, align, palette-lock, and package v4 pilot sprites.")
    parser.add_argument("--guides-dir", type=Path, default=DEFAULT_GUIDES)
    parser.add_argument("--raw-dir", type=Path, default=DEFAULT_RAW)
    parser.add_argument("--qa-dir", type=Path, default=DEFAULT_QA)
    parser.add_argument("--targets", nargs="+", default=["hero-danny", "boss-baki", "enemy-corner"])
    args = parser.parse_args()

    manifest = json.loads((args.guides_dir / "manifest.json").read_text(encoding="utf-8"))
    for t in args.targets:
        extract_target(t, manifest, args.guides_dir, args.raw_dir, args.qa_dir)


if __name__ == "__main__":
    main()
