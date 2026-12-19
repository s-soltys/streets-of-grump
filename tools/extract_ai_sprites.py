#!/usr/bin/env python3
"""
Extract high-detail AI-generated 16-bit sprite sheets from flat #FF00FF magenta
backgrounds into crisp, consistently scaled, dark-outlined Sega Genesis PNG sheets
AND auto-detect hero fist socket coordinates for zero-float weapon gripping!
"""

from collections import deque
from pathlib import Path
import glob
import json
from PIL import Image, ImageDraw

ARTIFACT_DIR = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/bee46164-f0a8-4040-8767-29adda54d6a0"
)
OUT_DIR = Path("/home/antigravity/streets-of-grump/public/assets/sprites")
OUT_DIR.mkdir(parents=True, exist_ok=True)
SOCKET_TS = Path("/home/antigravity/streets-of-grump/src/data/weaponSockets.ts")


def find_source(prefix: str) -> Path:
    matches = sorted(glob.glob(str(ARTIFACT_DIR / f"{prefix}_*.*")))
    if not matches:
        raise FileNotFoundError(f"Missing generated image prefix '{prefix}' in {ARTIFACT_DIR}")
    return Path(matches[-1])


def is_magenta_bg(r: int, g: int, b: int, tol: float = 95.0) -> bool:
    # Strong magenta detection covering JPEG compression noise around #FF00FF
    dr = r - 255
    dg = g - 0
    db = b - 255
    dist = (dr * dr + dg * dg + db * db) ** 0.5
    if dist < tol:
        return True
    # Also catch slightly darker/pinkish compressed magenta
    if r > 175 and b > 175 and g < 110 and abs(r - b) < 70 and (r + b) * 0.5 - g > 125:
        return True
    return False


def remove_magenta_flood(cell: Image.Image) -> Image.Image:
    rgba = cell.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    visited = [[False] * w for _ in range(h)]
    q = deque()

    # Seed flood fill from all 4 border edges
    for x in range(w):
        for y in (0, h - 1):
            r, g, b, _ = px[x, y]
            if is_magenta_bg(r, g, b, tol=115.0):
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y][x]:
                r, g, b, _ = px[x, y]
                if is_magenta_bg(r, g, b, tol=115.0):
                    visited[y][x] = True
                    q.append((x, y))

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                r, g, b, _ = px[nx, ny]
                if is_magenta_bg(r, g, b, tol=108.0):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    # Interior hole pass: remove enclosed pure magenta gaps (e.g., between arms/legs/wheel spokes!)
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a > 0 and r > 188 and b > 188 and g < 85 and abs(r - b) < 55:
                px[x, y] = (0, 0, 0, 0)

    # Despill pass on opaque edge pixels touching transparency
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            touches_bg = False
            for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if not (0 <= nx < w and 0 <= ny < h) or px[nx, ny][3] == 0:
                    touches_bg = True
                    break
            if touches_bg:
                # Kill pink/magenta JPEG halo pixels
                if r > 140 and b > 140 and g < r - 45 and g < b - 45:
                    # Drop extreme fringe or darken neutral outline
                    if (r + b) * 0.5 - g > 95:
                        px[x, y] = (0, 0, 0, 0)
                    else:
                        nr = min(r, max(g + 12, int(r * 0.38)))
                        nb = min(b, max(g + 12, int(b * 0.38)))
                        px[x, y] = (nr, g, nb, 255)
    return rgba


def remove_small_islands(img: Image.Image, min_pixels: int = 24) -> Image.Image:
    w, h = img.size
    px = img.load()
    seen = [[False] * w for _ in range(h)]
    for y in range(h):
        for x in range(w):
            if seen[y][x] or px[x, y][3] == 0:
                continue
            comp = []
            q = deque([(x, y)])
            seen[y][x] = True
            while q:
                cx, cy = q.popleft()
                comp.append((cx, cy))
                for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                    if 0 <= nx < w and 0 <= ny < h and not seen[ny][nx] and px[nx, ny][3] > 0:
                        seen[ny][nx] = True
                        q.append((nx, ny))
            if len(comp) < min_pixels:
                for cx, cy in comp:
                    px[cx, cy] = (0, 0, 0, 0)
    return img


def tighten_crop(img: Image.Image):
    bbox = img.getbbox()
    if not bbox:
        return None
    return img.crop(bbox)


def extract_grid_cells(src_path: Path, cols: int, rows: int, min_island: int = 35):
    src = Image.open(src_path).convert("RGBA")
    sw, sh = src.size
    cw = sw // cols
    ch = sh // rows
    cells = []
    for r in range(rows):
        for c in range(cols):
            x0 = c * cw
            y0 = r * ch
            x1 = sw if c == cols - 1 else (c + 1) * cw
            y1 = sh if r == rows - 1 else (r + 1) * ch
            raw = src.crop((x0, y0, x1, y1))
            clean = remove_magenta_flood(raw)
            clean = remove_small_islands(clean, min_pixels=min_island)
            cropped = tighten_crop(clean)
            cells.append(cropped)
    return cells


def quantize_sprite_rgba(img: Image.Image, colors: int = 28) -> Image.Image:
    """Quantize RGB while keeping crisp 1-bit alpha transparency."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    alpha_mask = [[px[x, y][3] >= 128 for x in range(w)] for y in range(h)]
    rgb = Image.new("RGB", (w, h), (0, 0, 0))
    rgb.paste(rgba.convert("RGB"), (0, 0), rgba.split()[3])
    q = rgb.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
    qpx = q.load()
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    opx = out.load()
    for y in range(h):
        for x in range(w):
            if alpha_mask[y][x]:
                r, g, b = qpx[x, y]
                opx[x, y] = (r, g, b, 255)
    return out


def crisp_outline_cleanup(img: Image.Image) -> Image.Image:
    """Add subtle deep-indigo outline pixels only where bright interior color touches air."""
    w, h = img.size
    px = img.load()
    out = img.copy()
    opx = out.load()
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            if px[x, y][3] == 0:
                neighbors = [px[x - 1, y], px[x + 1, y], px[x, y - 1], px[x, y + 1]]
                if any(n[3] > 0 and (n[0] + n[1] + n[2]) > 95 for n in neighbors):
                    # Check if already surrounded by dark outline
                    if not any(n[3] > 0 and (n[0] + n[1] + n[2]) <= 95 for n in neighbors):
                        opx[x, y] = (18, 16, 30, 255)
    return out


def place_in_cell(
    cropped: Image.Image,
    scale: float,
    cell_w: int,
    cell_h: int,
    foot_anchor_y: int,
    is_knockdown: bool = False,
    is_jump: bool = False,
    align_mode: str = "center",
) -> Image.Image:
    canvas = Image.new("RGBA", (cell_w, cell_h), (0, 0, 0, 0))
    if cropped is None:
        return canvas
    nw = max(1, int(round(cropped.width * scale)))
    nh = max(1, int(round(cropped.height * scale)))
    # Clamp ONLY if massively overflowing cell width/height (keep proportions safe!)
    max_w = cell_w - 2
    max_h = cell_h - 4
    if nw > max_w or nh > max_h:
        clamp_s = min(max_w / nw, max_h / nh)
        nw = max(1, int(round(nw * clamp_s)))
        nh = max(1, int(round(nh * clamp_s)))

    resized = cropped.resize((nw, nh), Image.Resampling.BILINEAR)
    # Threshold alpha to crisp 1-bit pixel edges before quantizing
    rpx = resized.load()
    for y in range(nh):
        for x in range(nw):
            r, g, b, a = rpx[x, y]
            if a < 115:
                rpx[x, y] = (0, 0, 0, 0)
            else:
                rpx[x, y] = (r, g, b, 255)

    # Slight extra bottom breathing room for knockdown lying poses
    dest_y = foot_anchor_y - nh
    if is_jump:
        dest_y = max(4, foot_anchor_y - nh - 6)
    elif is_knockdown:
        dest_y = foot_anchor_y - nh + 1
    dest_y = max(1, min(cell_h - nh - 1, dest_y))

    if align_mode == "center":
        dest_x = (cell_w - nw) // 2
    else:
        dest_x = (cell_w - nw) // 2
    dest_x = max(1, min(cell_w - nw - 1, dest_x))

    canvas.paste(resized, (dest_x, dest_y), resized)
    return canvas


def build_sheet(frames: list[Image.Image], cols: int, rows: int, cell_w: int, cell_h: int, colors: int = 30) -> Image.Image:
    # Build shared unified palette across entire character sheet so colors NEVER shift between frames!
    strip = Image.new("RGBA", (cols * cell_w, rows * cell_h), (0, 0, 0, 0))
    for i, fr in enumerate(frames):
        cx = (i % cols) * cell_w
        cy = (i // cols) * cell_h
        strip.paste(fr, (cx, cy), fr)
    strip = quantize_sprite_rgba(strip, colors=colors)
    return strip


def detect_fist_socket(frame: Image.Image, foot_anchor_y: int) -> tuple[int, int]:
    """
    Find the approximate lead (rightmost forward) hand coordinate relative to
    sprite center X and footAnchorY, so held weapons lock inside the fighter's fist!
    """
    w, h = frame.size
    cx = w // 2
    px = frame.load()
    # Scan upper-torso height band (30%..72% from feet to top) for rightmost skin/glove cluster
    best_x = -1
    best_ys = []
    for x in range(w - 1, cx - 2, -1):
        hits = []
        for y in range(int(h * 0.25), int(h * 0.72)):
            r, g, b, a = px[x, y]
            if a > 0 and (r + g + b) > 105:
                hits.append(y)
        if len(hits) >= 2:
            # Skip extended kicks or capes by checking brightness/y closer to torso shoulder-waist
            mid_y = sum(hits) // len(hits)
            if mid_y <= foot_anchor_y - 16:
                best_x = x
                best_ys = hits
                break
    if best_x == -1:
        return (12, 30)
    hand_x = max(6, min(24, best_x - cx - 3))
    hand_y = max(22, min(35, foot_anchor_y - (sum(best_ys) // len(best_ys)) - 2))
    return (int(hand_x), int(hand_y))


def process_hero(name: str, target_h: int = 58):
    cells_a = extract_grid_cells(find_source(f"sprite_{name}_a"), 4, 2)
    cells_b = extract_grid_cells(find_source(f"sprite_{name}_b"), 4, 2)
    all_cells = cells_a + cells_b  # 16 poses total!
    # Index contract (8x2 = 16 frames @ 80x80, feet at y=76):
    # 0:idle, 1:walk1, 2:walk2, 3:walk3, 4:jump, 5:jump_kick, 6:hurt, 7:knockdown
    # 8:jab, 9:cross, 10:finisher, 11:blitz, 12:special_def, 13:special_off, 14:throw, 15:victory

    # Compute ONE consistent scale from idle pose height (cell 0)
    idle = all_cells[0]
    scale = target_h / float(idle.height) if idle else 0.25

    cell_w, cell_h, foot_y = 80, 80, 76
    frames = []
    for i, c in enumerate(all_cells):
        fr = place_in_cell(
            c,
            scale=scale,
            cell_w=cell_w,
            cell_h=cell_h,
            foot_anchor_y=foot_y,
            is_knockdown=(i == 7),
            is_jump=(i == 4 or i == 5),
        )
        frames.append(fr)

    sheet = build_sheet(frames, cols=8, rows=2, cell_w=cell_w, cell_h=cell_h, colors=32)
    out_path = OUT_DIR / f"hero-{name}.png"
    sheet.save(out_path)
    print(f"Wrote {out_path.name} {sheet.size} (scale={scale:.3f}, target_h={target_h})")

    # Detect fist sockets across key holding frames (idle, walk1..3, jab, cross)
    sockets = {
        "idle": detect_fist_socket(frames[0], foot_y),
        "walk": detect_fist_socket(frames[1], foot_y),
        "jab": detect_fist_socket(frames[8], foot_y),
        "cross": detect_fist_socket(frames[9], foot_y),
    }
    return sheet, frames[0], sockets


def process_enemy(prefix: str, out_name: str, target_h: int, cell_w: int, cell_h: int, foot_y: int, colors: int = 28):
    cells = extract_grid_cells(find_source(prefix), 4, 2)
    idle = cells[0]
    scale = target_h / float(idle.height) if idle else 0.25
    frames = []
    for i, c in enumerate(cells):
        fr = place_in_cell(
            c,
            scale=scale,
            cell_w=cell_w,
            cell_h=cell_h,
            foot_anchor_y=foot_y,
            is_knockdown=(i == 7),
        )
        frames.append(fr)
    sheet = build_sheet(frames, cols=4, rows=2, cell_w=cell_w, cell_h=cell_h, colors=colors)
    out_path = OUT_DIR / f"{out_name}.png"
    sheet.save(out_path)
    print(f"Wrote {out_path.name} {sheet.size} (scale={scale:.3f}, target_h={target_h})")
    return frames[0]


def process_biker(prefix: str, out_name: str, target_h: int = 58):
    cells = extract_grid_cells(find_source(prefix), 2, 2, min_island=20)
    ride0 = cells[0]
    scale = target_h / float(ride0.height) if ride0 else 0.2
    cell_w, cell_h, foot_y = 96, 80, 76
    frames = []
    for i, c in enumerate(cells):
        fr = place_in_cell(c, scale=scale, cell_w=cell_w, cell_h=cell_h, foot_anchor_y=foot_y)
        frames.append(fr)
    sheet = build_sheet(frames, cols=4, rows=1, cell_w=cell_w, cell_h=cell_h, colors=30)
    out_path = OUT_DIR / f"{out_name}.png"
    sheet.save(out_path)
    print(f"Wrote {out_path.name} {sheet.size} (scale={scale:.3f})")
    return frames[0]


def main():
    hero_sockets = {}
    previews = []

    for name, th in [("danny", 58), ("brian", 57), ("arin", 60)]:
        _, idle_fr, socks = process_hero(name, target_h=th)
        hero_sockets[name] = socks
        previews.append((name, idle_fr))

    # Standard 80x80 enemies (4x2 = 8 poses)
    enemy_specs = [
        ("sprite_enemy_corner", "enemy-corner", 57, 80, 80, 76),
        ("sprite_enemy_subcrawl", "enemy-subcrawl", 56, 80, 80, 76),
        ("sprite_enemy_artgoth", "enemy-artgoth", 58, 80, 80, 76),
        ("sprite_enemy_docker", "enemy-docker", 62, 80, 80, 76),
        ("sprite_enemy_spati", "enemy-spati", 57, 80, 80, 76),
        ("sprite_enemy_raver", "enemy-raver", 57, 80, 80, 76),
        ("sprite_enemy_darknut", "enemy-darknut", 62, 80, 80, 76),
        ("sprite_enemy_blackmage", "enemy-blackmage", 54, 80, 80, 76),
    ]
    for prefix, out_name, th, cw, ch, fy in enemy_specs:
        fr = process_enemy(prefix, out_name, th, cw, ch, fy, colors=28)
        previews.append((out_name, fr))

    # Bosses 96x96 (4x2 = 8 poses)
    boss_specs = [
        ("sprite_miniboss_jock", "miniboss-jock", 68, 96, 96, 92),
        ("sprite_boss_cone", "boss-conehead", 78, 96, 96, 92),
        ("sprite_boss_sven", "boss-sven", 74, 96, 96, 92),
        ("sprite_boss_jk", "boss-jk", 74, 96, 96, 92),
        ("sprite_boss_baki", "boss-baki", 74, 96, 96, 92),
        ("sprite_boss_yujiro", "boss-yujiro", 82, 96, 96, 92),
    ]
    for prefix, out_name, th, cw, ch, fy in boss_specs:
        fr = process_enemy(prefix, out_name, th, cw, ch, fy, colors=32)
        previews.append((out_name, fr))

    # Bikers 96x80 (4x1 = 4 poses)
    for prefix, out_name, th in [
        ("sprite_biker_glasgow", "biker-glasgow", 58),
        ("sprite_biker_berlin", "biker-berlin", 58),
        ("sprite_biker_fantasy", "biker-fantasy", 60),
    ]:
        fr = process_biker(prefix, out_name, th)
        previews.append((out_name, fr))

    # Write weaponSockets.ts
    ts_lines = [
        "import type { FighterId } from '../types/game';",
        "",
        "export interface FistSocket { x: number; y: number; }",
        "export interface HeroSockets { idle: FistSocket; walk: FistSocket; jab: FistSocket; cross: FistSocket; }",
        "",
        "/**",
        " * Auto-measured hand/fist grip offsets relative to (sprite.worldX, sprite.groundY - z).",
        " * Keeps held weapons anchored directly inside the fighter's fist with zero floating!",
        " */",
        "export const WEAPON_SOCKETS: Record<FighterId, HeroSockets> = {",
    ]
    for hid in ["danny", "brian", "arin"]:
        s = hero_sockets[hid]
        ts_lines.append(f"  {hid}: {{")
        ts_lines.append(f"    idle: {{ x: {s['idle'][0]}, y: {s['idle'][1]} }},")
        ts_lines.append(f"    walk: {{ x: {s['walk'][0]}, y: {s['walk'][1]} }},")
        ts_lines.append(f"    jab: {{ x: {s['jab'][0]}, y: {s['jab'][1]} }},")
        ts_lines.append(f"    cross: {{ x: {s['cross'][0]}, y: {s['cross'][1]} }}")
        ts_lines.append("  },")
    ts_lines.append("};")
    SOCKET_TS.write_text("\n".join(ts_lines) + "\n", encoding="utf-8")
    print(f"Wrote {SOCKET_TS}")

    # Generate QA contact sheet composited on dark Glasgow navy so ANY magenta halo or clipping is obvious!
    qa = Image.new("RGBA", (6 * 102, 4 * 104), (24, 22, 42, 255))
    draw = ImageDraw.Draw(qa)
    for i, (label, fr) in enumerate(previews[:24]):
        gx = (i % 6) * 102
        gy = (i // 6) * 104
        # Ground reference line at bottom of each preview box
        draw.line([(gx + 4, gy + 94), (gx + 98, gy + 94)], fill=(70, 86, 120, 255))
        qa.paste(fr, (gx + (102 - fr.width) // 2, gy + 94 - (fr.height - 4)), fr)
        draw.text((gx + 4, gy + 2), label[:12], fill=(255, 220, 120, 255))
    qa_path = OUT_DIR / "_qa_preview.png"
    qa.save(qa_path)
    print(f"Wrote QA contact sheet {qa_path}")


if __name__ == "__main__":
    main()
