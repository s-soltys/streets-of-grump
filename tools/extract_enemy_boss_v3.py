#!/usr/bin/env python3
"""
Streets of Grump v3.0 (Wave 6B-1) — Self-Contained Enemy, Boss & Biker 3/4 Walk Overhaul Pipeline.

Pure Python + Pillow (zero numpy dependency). Fully self-contained so it has ZERO coupling
to `tools/generate_pose_guides.py` or `tools/extract_ai_sprites.py`.

Upgrades all 17 runtime sheets:
  1. ALL 5 Bosses (4x4, 16 frames, +0.00 MB VRAM!):
     - Preserves verbatim from git HEAD: 0:idle, 4:atk1, 5:atk2, 6:hurt, 7:ko, 14:guard, 15:roar
     - Populates 8-frame true 3/4 opposite-leg walk across [8, 9, 10, 11, 12, 13, 1, 2]
     - Populates subtle feet-locked breathing idle_2 in slot 3
  2. ALL 9 Regular Enemies + Miniboss (4x2 8f -> 4x4 16f, Option E-1):
     - Preserves verbatim from git HEAD: 0:idle, 4:atk1, 5:atk2, 6:hurt, 7:ko
     - Slot 1: feet-locked breathing idle_2
     - Slot 2: dedicated braced guard stance
     - Slot 3: subtle ready / pre-step alt-idle
     - Slots 8..15: brand-new 8-frame true 3/4 opposite-leg walk cycle
  3. ALL 3 Bikers (4x1 576x120 -> 6x1 864x120):
     - Slots 0..3: 4-frame smooth ride (locked head/torso <= 1px on glasgow & berlin;
       smooth 4-frame boar gallop with headX <= 1.5px on fantasy)
     - Slot 4: preserved brake/wheelie (legacy slot 2)
     - Slot 5: preserved dismount/empty_skid (legacy slot 3)

Usage:
  python3 tools/extract_enemy_boss_v3.py --make-guides
  python3 tools/extract_enemy_boss_v3.py --extract [--targets boss-sven enemy-subcrawl ...]
  python3 tools/extract_enemy_boss_v3.py --verify
"""

from __future__ import annotations

import argparse
from collections import deque
import colorsys
from io import BytesIO
import json
import math
from pathlib import Path
import re
import subprocess
import sys
from typing import Any, Dict, List, Optional, Sequence, Tuple
from PIL import Image, ImageDraw, ImageFont

REPO_ROOT = Path("/home/antigravity/streets-of-grump")
SPR_DIR = REPO_ROOT / "public/assets/sprites"
LEGACY_ARTIFACTS = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/bee46164-f0a8-4040-8767-29adda54d6a0"
)
PREDECESSOR_ARTIFACTS = Path(
    "/home/antigravity/.gemini/jetski/brain/f6a9cab93b18c017a5013ea9b2c0d999"
)
CURRENT_ARTIFACTS = Path(
    "/home/antigravity/.gemini/jetski/brain/69926647db1c618ccce1df5a7b56ba71"
)
QA_DIR = Path("/tmp/w6b_enemies")
GUIDES_DIR = QA_DIR / "guides"
REFS_DIR = QA_DIR / "refs"

SHEET_W = 1344
SHEET_H = 756

# Color-coded 3/4 mannequin palette (Far/Left = Cyan, Near/Right = Orange, Torso = Slate)
BG_COLOR = (232, 236, 244)
GRID_COLOR = (204, 212, 228)
GROUND_COLOR = (130, 146, 176)
HEAD_GUIDE_COLOR = (196, 204, 220)

FAR_FILL = (34, 152, 226)
FAR_OUTLINE = (16, 88, 148)
NEAR_FILL = (242, 142, 28)
NEAR_OUTLINE = (148, 72, 10)
TORSO_FILL = (86, 98, 126)
TORSO_OUTLINE = (38, 44, 62)
HEAD_FILL = (104, 118, 148)
STERNUM_GOLD = (242, 184, 48)
CLOTH_FILL = (148, 62, 178)
CLOTH_OUTLINE = (78, 28, 102)
PROP_FILL = (72, 168, 118)
PROP_OUTLINE = (32, 92, 62)
CONE_FILL = (240, 118, 32)
CONE_OUTLINE = (140, 56, 12)
SHIELD_FILL = (112, 156, 166)
SHIELD_OUTLINE = (44, 72, 82)
STAFF_FILL = (156, 106, 58)
STAFF_OUTLINE = (84, 52, 24)
HAIR_RED_FILL = (188, 44, 44)
HAIR_RED_OUTLINE = (104, 20, 20)

SIZE_PROFILES: Dict[str, Tuple[int, int, int]] = {
    "standard": (120, 120, 114),
    "heavy": (144, 144, 136),
    "large_boss": (160, 160, 152),
    "biker": (144, 120, 114),
}

DARK_RIM_SPECS: Dict[str, Tuple[Tuple[int, int, int], float]] = {
    "boss-sven": ((110, 142, 198), 0.54),
    "enemy-spati": ((102, 132, 184), 0.48),
    "enemy-raver": ((96, 158, 214), 0.52),
    "boss-jk": ((158, 114, 218), 0.52),
    "biker-berlin": ((108, 140, 196), 0.52),
    "boss-yujiro": ((136, 98, 128), 0.36),
}

# Boss walk maps into slots [8, 9, 10, 11, 12, 13, 1, 2]; slot 3 = idle_2
BOSS_WALK_SLOTS = [8, 9, 10, 11, 12, 13, 1, 2]
ENEMY_WALK_SLOTS = [8, 9, 10, 11, 12, 13, 14, 15]

# Symmetric 8-frame sinusoidal height bob around target_h:
# Contact(0), Down(-2), Passing(+1), Push/HighKnee(+2), ContactB(0), DownB(-2), PassingB(+1), PushB(+2)
BIPED_BOB_8 = [0, -2, 1, 2, 0, -2, 1, 2]
HEAVY_BOB_8 = [0, -2, 1, 1, 0, -2, 1, 1]
CROUCH_BOB_8 = [0, -1, 1, 2, 0, -1, 1, 2]
FLOAT_BOB_8 = [0, 0, 1, 0, 0, 0, 1, 0]

CHAR_SPECS: List[Dict[str, Any]] = [
    # ---- 5 BOSSES ----
    {
        "name": "boss-conehead",
        "kind": "boss",
        "size_class": "large_boss",
        "archetype": "boss_heavy_3q",
        "walk_prefix": "boss_conehead_walk",
        "raw_ref": "sprite_boss_cone",
        "portrait_ref": "portrait_boss_cone",
        "target_h": 127,
        "target_head_x": 64.0,
        "head_mode": "cone_orange",
        "preserve_dark_ink": False,
        "protect_violet": False,
        "clean_lantern_glow": True,
        "floating": False,
        "bob": HEAVY_BOB_8,
        "torso_w": 1.32,
        "arm_m": 1.18,
        "prop": "cone_halberd",
    },
    {
        "name": "boss-sven",
        "kind": "boss",
        "size_class": "large_boss",
        "archetype": "boss_heavy_3q",
        "walk_prefix": "boss_sven_walk",
        "raw_ref": "sprite_boss_sven",
        "portrait_ref": "portrait_boss_sven",
        "target_h": 120,
        "target_head_x": 80.0,
        "head_mode": "skull_top",
        "preserve_dark_ink": False,
        "protect_violet": False,
        "clean_lantern_glow": False,
        "floating": False,
        "bob": HEAVY_BOB_8,
        "torso_w": 1.36,
        "arm_m": 1.24,
        "prop": "sven_shades",
    },
    {
        "name": "boss-baki",
        "kind": "boss",
        "size_class": "heavy",
        "archetype": "boss_baki_crouch",
        "walk_prefix": "boss_baki_walk",
        "raw_ref": "sprite_boss_baki",
        "portrait_ref": "portrait_boss_baki",
        "target_h": 103,
        "target_head_x": 73.5,
        "head_mode": "skull_top",
        "preserve_dark_ink": True,
        "protect_violet": False,
        "clean_lantern_glow": False,
        "floating": False,
        "bob": CROUCH_BOB_8,
        "torso_w": 1.16,
        "arm_m": 1.12,
        "prop": "baki_hair",
    },
    {
        "name": "boss-yujiro",
        "kind": "boss",
        "size_class": "large_boss",
        "archetype": "boss_heavy_3q",
        "walk_prefix": "boss_yujiro_walk",
        "raw_ref": "sprite_boss_yujiro",
        "portrait_ref": "portrait_boss_yujiro",
        "target_h": 135,
        "target_head_x": 80.0,
        "head_mode": "skull_top",
        "preserve_dark_ink": True,
        "protect_violet": False,
        "clean_lantern_glow": False,
        "floating": False,
        "bob": HEAVY_BOB_8,
        "torso_w": 1.38,
        "arm_m": 1.25,
        "prop": "yujiro_mane",
    },
    {
        "name": "boss-jk",
        "kind": "boss",
        "size_class": "large_boss",
        "archetype": "floating_caster",
        "walk_prefix": "boss_jk_walk",
        "raw_ref": "sprite_boss_jk",
        "portrait_ref": "portrait_jk",
        "target_h": 122,
        "target_head_x": 86.0,
        "head_mode": "jk_face",
        "preserve_dark_ink": False,
        "protect_violet": True,
        "clean_lantern_glow": False,
        "floating": True,
        "bob": FLOAT_BOB_8,
        "torso_w": 1.06,
        "arm_m": 0.94,
        "prop": "jk_cloak_quill",
    },
    # ---- 9 REGULAR ENEMIES + MINIBOSS ----
    {
        "name": "enemy-corner",
        "kind": "enemy",
        "size_class": "standard",
        "archetype": "standard_brawler",
        "walk_prefix": "enemy_corner_walk",
        "guard_prefix": "enemy_corner_guard",
        "raw_ref": "sprite_enemy_corner",
        "target_h": 86,
        "target_head_x": 60.0,
        "head_mode": "skull_top",
        "preserve_dark_ink": False,
        "protect_violet": False,
        "clean_lantern_glow": False,
        "floating": False,
        "bob": BIPED_BOB_8,
        "torso_w": 1.14,
        "arm_m": 1.04,
        "prop": "bucket_hat",
    },
    {
        "name": "enemy-subcrawl",
        "kind": "enemy",
        "size_class": "standard",
        "archetype": "rusher",
        "walk_prefix": "enemy_subcrawl_walk",
        "guard_prefix": "enemy_subcrawl_guard",
        "raw_ref": "sprite_enemy_subcrawl",
        "target_h": 85,
        "target_head_x": 60.5,
        "head_mode": "skull_top",
        "preserve_dark_ink": False,
        "protect_violet": False,
        "clean_lantern_glow": False,
        "floating": False,
        "bob": BIPED_BOB_8,
        "torso_w": 1.12,
        "arm_m": 1.02,
        "prop": "subcrawl_clean",
    },
    {
        "name": "enemy-docker",
        "kind": "enemy",
        "size_class": "heavy",
        "archetype": "heavy_brawler_wide",
        "walk_prefix": "enemy_docker_walk",
        "guard_prefix": "enemy_docker_guard",
        "raw_ref": "sprite_enemy_docker",
        "target_h": 97,
        "target_head_x": 71.0,
        "head_mode": "skull_top",
        "preserve_dark_ink": False,
        "protect_violet": False,
        "clean_lantern_glow": False,
        "floating": False,
        "bob": HEAVY_BOB_8,
        "torso_w": 1.58,
        "arm_m": 1.34,
        "prop": "beanie_brute",
    },
    {
        "name": "enemy-spati",
        "kind": "enemy",
        "size_class": "standard",
        "archetype": "standard_brawler",
        "walk_prefix": "enemy_spati_walk",
        "guard_prefix": "enemy_spati_guard",
        "raw_ref": "sprite_enemy_spati",
        "target_h": 86,
        "target_head_x": 60.0,
        "head_mode": "skull_top",
        "preserve_dark_ink": False,
        "protect_violet": False,
        "clean_lantern_glow": False,
        "floating": False,
        "bob": BIPED_BOB_8,
        "torso_w": 1.12,
        "arm_m": 1.04,
        "prop": "beanie_std",
    },
    {
        "name": "enemy-raver",
        "kind": "enemy",
        "size_class": "standard",
        "archetype": "rusher",
        "walk_prefix": "enemy_raver_walk",
        "guard_prefix": "enemy_raver_guard",
        "raw_ref": "sprite_enemy_raver",
        "target_h": 86,
        "target_head_x": 60.5,
        "head_mode": "skull_top",
        "preserve_dark_ink": False,
        "protect_violet": False,
        "clean_lantern_glow": False,
        "floating": False,
        "bob": BIPED_BOB_8,
        "torso_w": 1.10,
        "arm_m": 1.04,
        "prop": "raver_spiky",
    },
    {
        "name": "enemy-artgoth",
        "kind": "enemy",
        "size_class": "standard",
        "archetype": "standard_brawler",
        "walk_prefix": "enemy_artgoth_walk",
        "guard_prefix": "enemy_artgoth_guard",
        "raw_ref": "sprite_enemy_artgoth",
        "target_h": 86,
        "target_head_x": 60.5,
        "head_mode": "skull_top",
        "preserve_dark_ink": False,
        "protect_violet": True,
        "clean_lantern_glow": False,
        "floating": False,
        "bob": BIPED_BOB_8,
        "torso_w": 1.10,
        "arm_m": 0.98,
        "prop": "tote_coat",
    },
    {
        "name": "enemy-darknut",
        "kind": "enemy",
        "size_class": "heavy",
        "archetype": "heavy_brute",
        "walk_prefix": "enemy_darknut_walk",
        "guard_prefix": "enemy_darknut_guard",
        "raw_ref": "sprite_enemy_darknut",
        "target_h": 100,
        "target_head_x": 72.0,
        "head_mode": "skull_top",
        "preserve_dark_ink": False,
        "protect_violet": False,
        "clean_lantern_glow": False,
        "floating": False,
        "bob": HEAVY_BOB_8,
        "torso_w": 1.32,
        "arm_m": 1.18,
        "prop": "darknut_shield_sword",
    },
    {
        "name": "enemy-blackmage",
        "kind": "enemy",
        "size_class": "standard",
        "archetype": "floating_caster",
        "walk_prefix": "enemy_blackmage_walk",
        "guard_prefix": "enemy_blackmage_guard",
        "raw_ref": "sprite_enemy_blackmage",
        "target_h": 81,
        "target_head_x": 60.0,
        "head_mode": "mage_hat",
        "preserve_dark_ink": False,
        "protect_violet": True,
        "clean_lantern_glow": True,
        "floating": True,
        "bob": FLOAT_BOB_8,
        "torso_w": 1.16,
        "arm_m": 0.96,
        "prop": "mage_hat_staff",
    },
    {
        "name": "miniboss-jock",
        "kind": "enemy",
        "size_class": "heavy",
        "archetype": "heavy_brawler_wide",
        "walk_prefix": "miniboss_jock_walk",
        "guard_prefix": "miniboss_jock_guard",
        "raw_ref": "sprite_miniboss_jock",
        "target_h": 105,
        "target_head_x": 71.5,
        "head_mode": "skull_top",
        "preserve_dark_ink": False,
        "protect_violet": False,
        "clean_lantern_glow": False,
        "floating": False,
        "bob": HEAVY_BOB_8,
        "torso_w": 1.56,
        "arm_m": 1.32,
        "prop": "jock_coat_cap",
    },
]

BIKER_NAMES = ["biker-glasgow", "biker-berlin", "biker-fantasy"]


# =========================================================================
# UTILITY HELPERS
# =========================================================================

def get_font(size: int = 12):
    try:
        return ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf", size)
    except Exception:
        return ImageFont.load_default()


def deg2rad(d: float) -> float:
    return d * math.pi / 180.0


def rot_pt(ox: float, oy: float, length: float, angle_deg_from_down: float) -> Tuple[float, float]:
    rad = deg2rad(angle_deg_from_down)
    return (ox + math.sin(rad) * length, oy + math.cos(rad) * length)


def find_artifact(prefix: str, dirs: Optional[Sequence[Path]] = None) -> Optional[Path]:
    search = list(dirs) if dirs is not None else [CURRENT_ARTIFACTS, PREDECESSOR_ARTIFACTS, LEGACY_ARTIFACTS]
    pattern = re.compile(rf"^{re.escape(prefix)}(?:_\d+)?\.(?:png|jpg|jpeg|webp)$", re.IGNORECASE)
    for d in search:
        if not d.exists():
            continue
        matches = sorted([p for p in d.iterdir() if p.is_file() and pattern.match(p.name)])
        if matches:
            return matches[-1]
    return None


def load_head_sheet(name: str) -> Image.Image:
    """Idempotently load canonical git HEAD sheet so repeated runs never degrade preserved frames."""
    rel = f"public/assets/sprites/{name}.png"
    try:
        proc = subprocess.run(
            ["git", "show", f"HEAD:{rel}"],
            cwd=str(REPO_ROOT),
            check=True,
            capture_output=True,
        )
        return Image.open(BytesIO(proc.stdout)).convert("RGBA")
    except Exception:
        return Image.open(SPR_DIR / f"{name}.png").convert("RGBA")


def slice_grid(sheet: Image.Image, fw: int, fh: int) -> List[Image.Image]:
    cols = sheet.width // fw
    rows = sheet.height // fh
    out: List[Image.Image] = []
    for r in range(rows):
        for c in range(cols):
            out.append(sheet.crop((c * fw, r * fh, (c + 1) * fw, (r + 1) * fh)))
    return out


# =========================================================================
# PART 1: 3/4 VOLUMETRIC POSE-GUIDE GENERATOR & REFERENCE CARD BUILDER
# =========================================================================

def draw_capsule(
    draw: ImageDraw.ImageDraw,
    p0: Tuple[float, float],
    p1: Tuple[float, float],
    r0: float,
    r1: float,
    fill: Tuple[int, int, int],
    outline: Tuple[int, int, int],
    outline_w: int = 2,
) -> None:
    x0, y0 = p0
    x1, y1 = p1
    dx, dy = x1 - x0, y1 - y0
    dist = math.hypot(dx, dy)
    if dist < 1e-3:
        draw.ellipse([x0 - r0, y0 - r0, x0 + r0, y0 + r0], fill=fill, outline=outline, width=outline_w)
        return
    nx, ny = -dy / dist, dx / dist
    ro0, ro1 = r0 + outline_w, r1 + outline_w
    poly_out = [
        (x0 + nx * ro0, y0 + ny * ro0),
        (x1 + nx * ro1, y1 + ny * ro1),
        (x1 - nx * ro1, y1 - ny * ro1),
        (x0 - nx * ro0, y0 - ny * ro0),
    ]
    draw.polygon(poly_out, fill=outline)
    draw.ellipse([x0 - ro0, y0 - ro0, x0 + ro0, y0 + ro0], fill=outline)
    draw.ellipse([x1 - ro1, y1 - ro1, x1 + ro1, y1 + ro1], fill=outline)
    poly = [
        (x0 + nx * r0, y0 + ny * r0),
        (x1 + nx * r1, y1 + ny * r1),
        (x1 - nx * r1, y1 - ny * r1),
        (x0 - nx * r0, y0 - ny * r0),
    ]
    draw.polygon(poly, fill=fill)
    draw.ellipse([x0 - r0, y0 - r0, x0 + r0, y0 + r0], fill=fill)
    draw.ellipse([x1 - r1, y1 - r1, x1 + r1, y1 + r1], fill=fill)


def draw_boot(
    draw: ImageDraw.ImageDraw,
    ankle: Tuple[float, float],
    toe_angle_deg: float,
    scale: float,
    fill: Tuple[int, int, int],
    outline: Tuple[int, int, int],
    foot_m: float = 1.0,
) -> None:
    ax, ay = ankle
    rad = deg2rad(toe_angle_deg)
    tx = ax + math.cos(rad) * 20 * scale * foot_m
    ty = ay + math.sin(rad) * 20 * scale * foot_m
    hx = ax - math.cos(rad) * 7 * scale * foot_m
    hy = ay - math.sin(rad) * 7 * scale * foot_m
    draw_capsule(draw, (hx, hy + 4 * scale), (tx, ty + 4 * scale), 6.5 * scale * foot_m, 5.0 * scale * foot_m, fill, outline, 2)


def build_grid_canvas(cols: int, rows: int, w: int = SHEET_W, h: int = SHEET_H) -> Tuple[Image.Image, ImageDraw.ImageDraw, int, int]:
    img = Image.new("RGB", (w, h), BG_COLOR)
    draw = ImageDraw.Draw(img)
    cw = w // cols
    ch = h // rows
    for c in range(1, cols):
        draw.line([(c * cw, 0), (c * cw, h)], fill=GRID_COLOR, width=2)
    for r in range(1, rows):
        draw.line([(0, r * ch), (w, r * ch)], fill=GRID_COLOR, width=2)
    for r in range(rows):
        gy = int((r + 0.89) * ch)
        hy = int((r + 0.14) * ch)
        draw.line([(0, gy), (w, gy)], fill=GROUND_COLOR, width=2)
        draw.line([(0, hy), (w, hy)], fill=HEAD_GUIDE_COLOR, width=1)
    return img, draw, cw, ch


def get_walk8_phases(archetype: str) -> List[Dict[str, float]]:
    """
    4 evenly spaced half-step kinematic phases (0, 45, 90, 135 deg) -> mirrored into 8-frame full cycle!
    ZERO endpoint duplication (Phase 3 High-Knee/Push unfolds cleanly into Phase 4 Contact!).
    """
    if archetype == "rusher":
        return [
            # 0 deg: Contact lunge
            dict(lead_th=34, lead_sh=18, lead_ft=-16, trl_th=-26, trl_sh=-42, trl_ft=26,
                 la_u=34, la_f=96, ta_u=-36, ta_f=8, lean=16.0, twist=0.65),
            # 45 deg: Down / Absorb
            dict(lead_th=42, lead_sh=-10, lead_ft=0, trl_th=-14, trl_sh=-64, trl_ft=36,
                 la_u=42, la_f=108, ta_u=-42, ta_f=-4, lean=18.5, twist=0.72),
            # 90 deg: Passing crossover
            dict(lead_th=6, lead_sh=-6, lead_ft=0, trl_th=32, trl_sh=-68, trl_ft=22,
                 la_u=14, la_f=74, ta_u=-12, ta_f=52, lean=15.0, twist=0.10),
            # 135 deg: High-Knee Drive / Push-Off
            dict(lead_th=-16, lead_sh=-26, lead_ft=20, trl_th=50, trl_sh=-22, trl_ft=10,
                 la_u=-18, la_f=34, ta_u=28, ta_f=92, lean=17.0, twist=-0.50),
        ]
    if archetype == "heavy_brawler_wide":
        # Wide hulking brawler fighting-march (like boss-baki's 1.178 torsoRet!):
        # Broad barrel chest + flared fists held in active brawler guard pumping forward & back
        # across BOTH Step A and Step B so torso+shoulder silhouette stays massive (torsoRet >= 0.90)!
        return [
            # 0 deg: Heavy Contact
            dict(lead_th=30, lead_sh=16, lead_ft=-14, trl_th=-24, trl_sh=-32, trl_ft=22,
                 la_u=46, la_f=108, ta_u=-34, ta_f=64, lean=7.5, twist=0.38),
            # 45 deg: Heavy Down / Stomp Absorb
            dict(lead_th=38, lead_sh=-8, lead_ft=0, trl_th=-14, trl_sh=-52, trl_ft=32,
                 la_u=54, la_f=114, ta_u=-42, ta_f=56, lean=9.0, twist=0.42),
            # 90 deg: True Heavy Passing Pose (planted vertical leg + distinct lifted knee!)
            dict(lead_th=5, lead_sh=-3, lead_ft=0, trl_th=30, trl_sh=-60, trl_ft=18,
                 la_u=34, la_f=98, ta_u=-16, ta_f=74, lean=7.0, twist=0.10),
            # 135 deg: Heavy Drive / High-Knee Reach
            dict(lead_th=-15, lead_sh=-22, lead_ft=16, trl_th=46, trl_sh=-18, trl_ft=8,
                 la_u=14, la_f=86, ta_u=32, ta_f=104, lean=8.5, twist=-0.30),
        ]
    if archetype in ("heavy_brute", "boss_heavy_3q"):
        return [
            # 0 deg: Heavy Contact
            dict(lead_th=28, lead_sh=16, lead_ft=-14, trl_th=-22, trl_sh=-30, trl_ft=22,
                 la_u=26, la_f=68, ta_u=-28, ta_f=6, lean=8.5, twist=0.62),
            # 45 deg: Heavy Down / Stomp Absorb
            dict(lead_th=36, lead_sh=-8, lead_ft=0, trl_th=-12, trl_sh=-50, trl_ft=32,
                 la_u=34, la_f=78, ta_u=-36, ta_f=-4, lean=10.5, twist=0.70),
            # 90 deg: True Heavy Passing Pose (planted vertical leg + distinct lifted knee!)
            dict(lead_th=4, lead_sh=-3, lead_ft=0, trl_th=28, trl_sh=-58, trl_ft=18,
                 la_u=12, la_f=56, ta_u=-10, ta_f=38, lean=7.5, twist=0.12),
            # 135 deg: Heavy Drive / High-Knee Reach
            dict(lead_th=-14, lead_sh=-20, lead_ft=16, trl_th=44, trl_sh=-16, trl_ft=8,
                 la_u=-14, la_f=28, ta_u=22, ta_f=66, lean=9.5, twist=-0.46),
        ]
    if archetype == "boss_baki_crouch":
        # Low crouching 3/4 MMA fighter stalk (deep knee bend, raised guard fists!)
        return [
            # 0 deg: Low Stalk Reach
            dict(lead_th=50, lead_sh=10, lead_ft=-10, trl_th=-34, trl_sh=-52, trl_ft=24,
                 la_u=34, la_f=116, ta_u=-10, ta_f=86, lean=20.0, twist=0.65),
            # 45 deg: Deep Crouched Load
            dict(lead_th=58, lead_sh=-14, lead_ft=0, trl_th=-18, trl_sh=-68, trl_ft=34,
                 la_u=42, la_f=122, ta_u=-18, ta_f=78, lean=22.0, twist=0.72),
            # 90 deg: Low Crouched Passing Crossover
            dict(lead_th=24, lead_sh=-20, lead_ft=0, trl_th=48, trl_sh=-74, trl_ft=22,
                 la_u=26, la_f=108, ta_u=4, ta_f=96, lean=18.0, twist=0.12),
            # 135 deg: Coiled Push-Off Drive
            dict(lead_th=-14, lead_sh=-36, lead_ft=18, trl_th=62, trl_sh=-24, trl_ft=10,
                 la_u=8, la_f=94, ta_u=30, ta_f=114, lean=21.0, twist=-0.48),
        ]
    # standard_brawler (default)
    return [
        # 0 deg: Contact
        dict(lead_th=28, lead_sh=18, lead_ft=-14, trl_th=-22, trl_sh=-32, trl_ft=22,
             la_u=28, la_f=82, ta_u=-30, ta_f=14, lean=9.0, twist=0.62),
        # 45 deg: Down / Load
        dict(lead_th=36, lead_sh=-8, lead_ft=0, trl_th=-14, trl_sh=-54, trl_ft=32,
             la_u=36, la_f=94, ta_u=-36, ta_f=4, lean=11.0, twist=0.70),
        # 90 deg: Passing
        dict(lead_th=5, lead_sh=-3, lead_ft=0, trl_th=28, trl_sh=-58, trl_ft=18,
             la_u=16, la_f=74, ta_u=-10, ta_f=50, lean=8.0, twist=0.14),
        # 135 deg: Push-Off / High-Knee
        dict(lead_th=-14, lead_sh=-22, lead_ft=18, trl_th=46, trl_sh=-18, trl_ft=8,
             la_u=-14, la_f=40, ta_u=24, ta_f=84, lean=10.0, twist=-0.48),
    ]


def draw_floating_caster_mannequin(
    draw: ImageDraw.ImageDraw,
    spec: Dict[str, Any],
    cx: float,
    gy: float,
    scale: float,
    frame_idx: int,
) -> None:
    """
    8-frame 3/4 Levitating Glide guide for `boss-jk` & `enemy-blackmage`:
      - Poised hovering 3/4 torso (NO awkward mid-air marching!)
      - Sweeping 8-phase sinusoidal billowing cloak / robe-hem S-wave
      - Gentle hovering weapon/staff/quill drift
    """
    s = scale
    phase = (frame_idx / 8.0) * math.tau
    w1 = math.sin(phase)
    w2 = math.sin(phase * 2.0 + 0.7)
    w3 = math.cos(phase)
    is_jk = spec["name"] == "boss-jk"
    tw = spec["torso_w"]

    # Subtle levitation poise bob (keeps lowest cloak/toe near ground line!)
    hover_dy = -4.0 * w1 * s
    hip_x = cx + 4 * s
    hip_y = gy - 116 * s + hover_dy
    spine_lean = 10.0 + 1.5 * w3
    sh_center = rot_pt(hip_x, hip_y, 64 * s, 180.0 - spine_lean)
    neck = rot_pt(sh_center[0], sh_center[1], 13 * s, 180.0 - spine_lean * 0.7)
    head_c = rot_pt(neck[0], neck[1], 20 * s, 180.0 - spine_lean * 0.3)

    far_sh = (sh_center[0] + 19 * s * tw, sh_center[1] - 2 * s)
    near_sh = (sh_center[0] - 18 * s * tw, sh_center[1] + 3 * s)

    # 1. Lush 8-phase sinusoidal S-curve billowing cloak behind character!
    cloak_len = (78 if is_jk else 64)
    # Build smooth curved outer edge of cloak using 7 parametric S-wave samples!
    outer_pts: List[Tuple[float, float]] = []
    for k in range(7):
        u = k / 6.0  # 0 at shoulder -> 1 at trailing hem
        sw = math.sin(phase - u * 3.4) * (10.0 + 10.0 * u)
        px_x = near_sh[0] - (8 + u * cloak_len + sw * 0.65) * s
        py_y = near_sh[1] + (-2 + u * (gy - near_sh[1] - 8 * s) + math.cos(phase - u * 3.0) * 6.0 * u * s)
        outer_pts.append((px_x, min(gy - 3 * s, py_y)))
    hem_mid_x = hip_x - (24 + 12 * w2) * s
    hem_mid_y = gy - (5 + 6 * w3) * s
    hem_front_x = hip_x + (24 + 8 * w1) * s
    hem_front_y = gy - (4 + 4 * w2) * s
    cloak_poly = [(far_sh[0] + 8 * s, far_sh[1] - 4 * s)] + outer_pts + [
        (hem_mid_x, hem_mid_y),
        (hem_front_x, hem_front_y),
        (hip_x + 20 * s, hip_y + 18 * s),
    ]
    draw.polygon(cloak_poly, fill=CLOTH_FILL, outline=CLOTH_OUTLINE)
    # Cloak S-wave inner fold guide line
    fold_pts = [(near_sh[0] - 4 * s, near_sh[1] + 10 * s), (outer_pts[3][0] + 18 * s, outer_pts[3][1]), (hem_mid_x, hem_mid_y)]
    draw.line(fold_pts, fill=STERNUM_GOLD, width=2)

    if is_jk:
        # Poised floating heels (subtle graceful stagger, ZERO marching!)
        far_hip = (hip_x + 7 * s, hip_y)
        near_hip = (hip_x - 7 * s, hip_y + 3 * s)
        far_knee = rot_pt(far_hip[0], far_hip[1], 52 * s, 10 + 4 * w1)
        far_ankle = rot_pt(far_knee[0], far_knee[1], 50 * s, -8 - 4 * w1)
        near_knee = rot_pt(near_hip[0], near_hip[1], 52 * s, -6 - 4 * w1)
        near_ankle = rot_pt(near_knee[0], near_knee[1], 50 * s, -18 + 3 * w3)
        draw_capsule(draw, far_hip, far_knee, 10 * s, 8 * s, FAR_FILL, FAR_OUTLINE, 2)
        draw_capsule(draw, far_knee, far_ankle, 8 * s, 5.5 * s, FAR_FILL, FAR_OUTLINE, 2)
        draw_boot(draw, far_ankle, 22, s, FAR_FILL, FAR_OUTLINE, 0.85)
        draw_capsule(draw, near_hip, near_knee, 10.5 * s, 8.5 * s, NEAR_FILL, NEAR_OUTLINE, 2)
        draw_capsule(draw, near_knee, near_ankle, 8.5 * s, 5.5 * s, NEAR_FILL, NEAR_OUTLINE, 2)
        draw_boot(draw, near_ankle, 26, s, NEAR_FILL, NEAR_OUTLINE, 0.85)
    else:
        # Black Mage: full billowing lower robe bell with traveling sinusoidal hem wave!
        hem_pts: List[Tuple[float, float]] = []
        for k in range(7):
            u = k / 6.0  # 0=front-right -> 1=back-left
            hx = hip_x + (32 - u * 68 + 6 * math.sin(phase + u * 2.5)) * s
            hy = gy - (3 + (1.0 - math.sin(phase - u * 4.2)) * 5.0) * s
            hem_pts.append((hx, min(gy - 1 * s, hy)))
        robe_poly = [(near_sh[0] - 10 * s, hip_y - 12 * s), (far_sh[0] + 10 * s, hip_y - 12 * s)] + hem_pts
        draw.polygon(robe_poly, fill=FAR_FILL, outline=FAR_OUTLINE)

    # 2. Far arm holding Quill (J.K.) or Curved Wooden Staff (Black Mage) forward!
    far_elbow = rot_pt(far_sh[0], far_sh[1], 38 * s, 32 + 5 * w3)
    far_hand = rot_pt(far_elbow[0], far_elbow[1], 36 * s, 98 + 7 * w1)
    draw_capsule(draw, far_sh, far_elbow, 8.5 * s, 7 * s, FAR_FILL, FAR_OUTLINE, 2)
    draw_capsule(draw, far_elbow, far_hand, 7 * s, 5.5 * s, FAR_FILL, FAR_OUTLINE, 2)
    if is_jk:
        q_top = (far_hand[0] + 10 * s, far_hand[1] - 34 * s + 3 * w2 * s)
        draw_capsule(draw, far_hand, q_top, 3 * s, 6 * s, PROP_FILL, PROP_OUTLINE, 2)
    else:
        st_bot = (far_hand[0] - 4 * s, gy - 14 * s + 4 * w1 * s)
        st_top = (far_hand[0] + 16 * s, head_c[1] - 12 * s + 4 * w1 * s)
        draw_capsule(draw, st_bot, st_top, 4.5 * s, 4.5 * s, STAFF_FILL, STAFF_OUTLINE, 2)
        draw.ellipse([st_top[0] - 10 * s, st_top[1] - 14 * s, st_top[0] + 16 * s, st_top[1] + 8 * s], fill=STERNUM_GOLD, outline=STAFF_OUTLINE, width=2)

    # 3. 3/4 Volumetric Torso + Gold Sternum
    chest_poly = [
        (near_sh[0] - 8 * s * tw, near_sh[1] - 6 * s),
        (far_sh[0] + 8 * s * tw, far_sh[1] - 6 * s),
        (hip_x + 16 * s * tw, hip_y + 4 * s),
        (hip_x - 16 * s * tw, hip_y + 4 * s),
    ]
    draw.polygon(chest_poly, fill=TORSO_FILL, outline=TORSO_OUTLINE)
    draw.line([(sh_center[0] + 8 * s, sh_center[1] + 2 * s), (hip_x + 6 * s, hip_y - 2 * s)], fill=STERNUM_GOLD, width=3)

    # 4. Head + Witch Hat (Black Mage) or High Collar (J.K.)
    draw.ellipse([head_c[0] - 17 * s, head_c[1] - 19 * s, head_c[0] + 17 * s, head_c[1] + 19 * s], fill=HEAD_FILL, outline=TORSO_OUTLINE, width=2)
    if not is_jk:
        brim = [(head_c[0] - 32 * s, head_c[1] - 6 * s), (head_c[0] + 34 * s, head_c[1] - 10 * s),
                (head_c[0] + 26 * s, head_c[1] - 2 * s), (head_c[0] - 28 * s, head_c[1] + 2 * s)]
        draw.polygon(brim, fill=CLOTH_FILL, outline=CLOTH_OUTLINE)
        cone = [(head_c[0] - 18 * s, head_c[1] - 8 * s), (head_c[0] + 18 * s, head_c[1] - 10 * s),
                (head_c[0] - 8 * s + 5 * w1 * s, head_c[1] - 54 * s)]
        draw.polygon(cone, fill=CLOTH_FILL, outline=CLOTH_OUTLINE)
    else:
        collar = [(neck[0] - 20 * s, neck[1] + 8 * s), (neck[0] - 26 * s, head_c[1] - 16 * s),
                  (neck[0] - 4 * s, neck[1] - 2 * s)]
        draw.polygon(collar, fill=CLOTH_FILL, outline=CLOTH_OUTLINE)
    draw.line([(head_c[0] + 7 * s, head_c[1] - 12 * s), (head_c[0] + 7 * s, head_c[1] + 12 * s)], fill=STERNUM_GOLD, width=2)

    # 5. Near arm poised gracefully
    near_elbow = rot_pt(near_sh[0], near_sh[1], 38 * s, -14 - 5 * w1)
    near_hand = rot_pt(near_elbow[0], near_elbow[1], 34 * s, 32 + 8 * w3)
    draw_capsule(draw, near_sh, near_elbow, 9 * s, 7.5 * s, NEAR_FILL, NEAR_OUTLINE, 2)
    draw_capsule(draw, near_elbow, near_hand, 7.5 * s, 6 * s, NEAR_FILL, NEAR_OUTLINE, 2)


def draw_biped_3q_mannequin(
    draw: ImageDraw.ImageDraw,
    spec: Dict[str, Any],
    cx: float,
    gy: float,
    scale: float,
    pose: Dict[str, float],
    frame_idx: int,
) -> None:
    s = scale
    tw = spec["torso_w"]
    am = spec["arm_m"]
    arch = spec["archetype"]
    prop = spec["prop"]
    is_crouch = (arch == "boss_baki_crouch")

    thigh_len = (52 if is_crouch else 55) * s
    shin_len = (50 if is_crouch else 53) * s
    torso_len = (60 if is_crouch else 66) * s
    uarm_len = 42 * s
    farm_len = 38 * s

    hip_x = cx
    hip_y = gy - (106 if is_crouch else 122) * s
    spine_lean = pose["spine_lean"]
    twist = pose["chest_twist"]

    # Strong 3/4 oblique hip separation so Step A vs Step B leg silhouettes are clearly distinct!
    far_hip = (hip_x + (10 + twist * 5) * s * tw, hip_y - 3 * s)
    near_hip = (hip_x - (10 + twist * 5) * s * tw, hip_y + 3 * s)

    far_knee = rot_pt(far_hip[0], far_hip[1], thigh_len, pose["far_thigh"])
    far_ankle = rot_pt(far_knee[0], far_knee[1], shin_len, pose["far_shin"])
    near_knee = rot_pt(near_hip[0], near_hip[1], thigh_len, pose["near_thigh"])
    near_ankle = rot_pt(near_knee[0], near_knee[1], shin_len, pose["near_shin"])

    lowest_y = max(far_ankle[1], near_ankle[1]) + 10 * s
    dy_shift = gy - lowest_y
    hip_y += dy_shift
    far_hip = (far_hip[0], far_hip[1] + dy_shift)
    near_hip = (near_hip[0], near_hip[1] + dy_shift)
    far_knee = (far_knee[0], far_knee[1] + dy_shift)
    far_ankle = (far_ankle[0], far_ankle[1] + dy_shift)
    near_knee = (near_knee[0], near_knee[1] + dy_shift)
    near_ankle = (near_ankle[0], near_ankle[1] + dy_shift)

    sh_center = rot_pt(hip_x, hip_y, torso_len, 180.0 - spine_lean)
    neck = rot_pt(sh_center[0], sh_center[1], 13 * s, 180.0 - spine_lean * 0.7)
    head_c = rot_pt(neck[0], neck[1], 20 * s, 180.0 - spine_lean * 0.35)

    # Broad 3/4 shoulder separation matching canonical 0:idle volume!
    far_sh = (sh_center[0] + (20 - twist * 5) * s * tw, sh_center[1] - 2 * s)
    near_sh = (sh_center[0] - (19 - twist * 5) * s * tw, sh_center[1] + 3 * s)

    # Arms kinematics (character-specific adjustments for weapons/props)
    fu, ff = pose["far_uarm"], pose["far_farm"]
    nu, nf = pose["near_uarm"], pose["near_farm"]
    if prop == "cone_halberd":
        # Far/left hand grips upright glowing lantern halberd in front (exact match to 0:idle!),
        # while near/right armored gauntlet swings freely in counter-phase to legs!
        phase_s = math.sin((frame_idx / 8.0) * math.tau)
        fu, ff = 32 + 6 * phase_s, 94 + 5 * phase_s
    elif prop == "darknut_shield_sword":
        # Far arm holds kite shield braced forward; near arm swings broadsword cleanly!
        phase_s = math.sin((frame_idx / 8.0) * math.tau)
        fu, ff = 38 + 5 * phase_s, 102 + 4 * phase_s
        nu, nf = -16 - 10 * phase_s, 36 + 12 * phase_s

    far_elbow = rot_pt(far_sh[0], far_sh[1], uarm_len, fu)
    far_hand = rot_pt(far_elbow[0], far_elbow[1], farm_len, ff)
    near_elbow = rot_pt(near_sh[0], near_sh[1], uarm_len, nu)
    near_hand = rot_pt(near_elbow[0], near_elbow[1], farm_len, nf)

    # 0. Optional flowing trenchcoat tail behind torso (artgoth / jock)
    if prop in ("tote_coat", "jock_coat_cap"):
        w = math.sin((frame_idx / 8.0) * math.tau)
        coat_len = 86 if prop == "tote_coat" else 56
        coat_poly = [
            (near_sh[0] - 8 * s, near_sh[1] + 6 * s),
            (near_hip[0] - (22 + 8 * w) * s, near_hip[1] + coat_len * 0.55 * s),
            (near_hip[0] - (28 + 10 * w) * s, near_hip[1] + coat_len * s),
            (hip_x + 6 * s, hip_y + coat_len * 0.75 * s),
        ]
        draw.polygon(coat_poly, fill=CLOTH_FILL, outline=CLOTH_OUTLINE)

    # 1. Far Arm (CYAN)
    draw_capsule(draw, far_sh, far_elbow, 9.5 * s * am, 7.8 * s * am, FAR_FILL, FAR_OUTLINE, 2)
    draw_capsule(draw, far_elbow, far_hand, 7.8 * s * am, 6.2 * s * am, FAR_FILL, FAR_OUTLINE, 2)
    draw.ellipse([far_hand[0] - 7 * s * am, far_hand[1] - 7 * s * am, far_hand[0] + 7 * s * am, far_hand[1] + 7 * s * am],
                 fill=FAR_FILL, outline=FAR_OUTLINE, width=2)

    # Darknut Kite Shield held on far arm!
    if prop == "darknut_shield_sword":
        sx, sy = far_hand[0] + 10 * s, far_hand[1] + 8 * s
        shield_poly = [
            (sx - 12 * s, sy - 34 * s),
            (sx + 18 * s, sy - 30 * s),
            (sx + 20 * s, sy + 14 * s),
            (sx + 2 * s, sy + 40 * s),
            (sx - 12 * s, sy + 16 * s),
        ]
        draw.polygon(shield_poly, fill=SHIELD_FILL, outline=SHIELD_OUTLINE)

    # 2. Far Leg (CYAN)
    draw_capsule(draw, far_hip, far_knee, 12.5 * s * am, 9.5 * s * am, FAR_FILL, FAR_OUTLINE, 2)
    draw_capsule(draw, far_knee, far_ankle, 9.5 * s * am, 6.5 * s * am, FAR_FILL, FAR_OUTLINE, 2)
    draw_boot(draw, far_ankle, pose["far_foot"], s, FAR_FILL, FAR_OUTLINE, foot_m=min(1.15, am))

    # 3. Pelvis + Broad 3/4 Volumetric Torso (SLATE + Gold Sternum!)
    pw_pad = 10 * s * tw
    pelvis_poly = [
        (near_hip[0] - pw_pad, near_hip[1] - 12 * s),
        (far_hip[0] + pw_pad, far_hip[1] - 12 * s),
        (far_hip[0] + 8 * s * tw, far_hip[1] + 11 * s),
        (near_hip[0] - 8 * s * tw, near_hip[1] + 11 * s),
    ]
    draw.polygon(pelvis_poly, fill=TORSO_FILL, outline=TORSO_OUTLINE)

    cw_pad = 9.5 * s * tw
    chest_poly = [
        (near_sh[0] - cw_pad, near_sh[1] - 6 * s),
        (far_sh[0] + cw_pad, far_sh[1] - 6 * s),
        (far_hip[0] + cw_pad, far_hip[1] - 4 * s),
        (near_hip[0] - cw_pad, near_hip[1] - 4 * s),
    ]
    draw.polygon(chest_poly, fill=TORSO_FILL, outline=TORSO_OUTLINE)

    st_top = (sh_center[0] + (9 - twist * 3) * s, sh_center[1] + 2 * s)
    st_bot = (hip_x + (7 - twist * 2) * s, hip_y - 4 * s)
    draw.line([st_top, st_bot], fill=STERNUM_GOLD, width=max(2, int(3.5 * s)))
    draw.ellipse([st_top[0] - 5 * s, st_top[1] + 10 * s, st_top[0] + 5 * s, st_top[1] + 20 * s],
                 fill=STERNUM_GOLD, outline=TORSO_OUTLINE, width=1)

    # 4. Head + Iconic Headgear/Hair Cues
    if prop == "yujiro_mane":
        mane = [
            (head_c[0] - 34 * s, head_c[1] + 4 * s),
            (head_c[0] - 32 * s, head_c[1] - 24 * s),
            (head_c[0] - 6 * s, head_c[1] - 34 * s),
            (head_c[0] + 16 * s, head_c[1] - 24 * s),
            (head_c[0] + 10 * s, head_c[1] + 4 * s),
        ]
        draw.polygon(mane, fill=HAIR_RED_FILL, outline=HAIR_RED_OUTLINE)

    draw.ellipse([head_c[0] - 18 * s, head_c[1] - 20 * s, head_c[0] + 18 * s, head_c[1] + 20 * s],
                 fill=HEAD_FILL, outline=TORSO_OUTLINE, width=2)

    if prop == "cone_halberd":
        # Bright orange traffic cone + Viking horns on helmet!
        cone_poly = [
            (head_c[0] - 18 * s, head_c[1] - 10 * s),
            (head_c[0] + 18 * s, head_c[1] - 10 * s),
            (head_c[0] + 5 * s, head_c[1] - 54 * s),
            (head_c[0] - 5 * s, head_c[1] - 54 * s),
        ]
        draw.polygon(cone_poly, fill=CONE_FILL, outline=CONE_OUTLINE)
        # Horns
        draw.polygon([(head_c[0] - 16 * s, head_c[1] - 12 * s), (head_c[0] - 28 * s, head_c[1] - 28 * s), (head_c[0] - 10 * s, head_c[1] - 18 * s)], fill=STERNUM_GOLD, outline=TORSO_OUTLINE)
        draw.polygon([(head_c[0] + 16 * s, head_c[1] - 12 * s), (head_c[0] + 28 * s, head_c[1] - 28 * s), (head_c[0] + 10 * s, head_c[1] - 18 * s)], fill=STERNUM_GOLD, outline=TORSO_OUTLINE)
    elif prop == "darknut_shield_sword":
        # Horned greathelm + plume
        draw.polygon([(head_c[0] - 22 * s, head_c[1] - 14 * s), (head_c[0] - 6 * s, head_c[1] - 42 * s), (head_c[0] + 14 * s, head_c[1] - 26 * s)], fill=PROP_FILL, outline=PROP_OUTLINE)
    elif prop == "bucket_hat":
        draw.rectangle([head_c[0] - 22 * s, head_c[1] - 22 * s, head_c[0] + 22 * s, head_c[1] - 10 * s], fill=STAFF_FILL, outline=STAFF_OUTLINE, width=2)
    elif prop == "jock_coat_cap":
        draw.polygon([(head_c[0] - 20 * s, head_c[1] - 12 * s), (head_c[0] + 26 * s, head_c[1] - 12 * s), (head_c[0] + 16 * s, head_c[1] - 24 * s), (head_c[0] - 18 * s, head_c[1] - 22 * s)], fill=STAFF_FILL, outline=STAFF_OUTLINE)

    # 3/4 face crosshair
    fx = head_c[0] + 7 * s
    draw.line([(fx, head_c[1] - 14 * s), (fx, head_c[1] + 14 * s)], fill=STERNUM_GOLD, width=2)
    draw.line([(head_c[0] - 8 * s, head_c[1] - 4 * s), (head_c[0] + 15 * s, head_c[1] - 4 * s)], fill=STERNUM_GOLD, width=2)

    # 5. Near Leg (ORANGE — IN FRONT of pelvis!)
    draw_capsule(draw, near_hip, near_knee, 13.5 * s * am, 10.0 * s * am, NEAR_FILL, NEAR_OUTLINE, 2)
    draw_capsule(draw, near_knee, near_ankle, 10.0 * s * am, 7.0 * s * am, NEAR_FILL, NEAR_OUTLINE, 2)
    draw_boot(draw, near_ankle, pose["near_foot"], s, NEAR_FILL, NEAR_OUTLINE, foot_m=min(1.15, am))

    # 6. Near Arm (ORANGE — IN FRONT of chest!) + Held Props (Halberd / Sword / Tote Bag!)
    draw_capsule(draw, near_sh, near_elbow, 10.0 * s * am, 8.2 * s * am, NEAR_FILL, NEAR_OUTLINE, 2)
    draw_capsule(draw, near_elbow, near_hand, 8.2 * s * am, 6.5 * s * am, NEAR_FILL, NEAR_OUTLINE, 2)
    draw.ellipse([near_hand[0] - 7.5 * s * am, near_hand[1] - 7.5 * s * am, near_hand[0] + 7.5 * s * am, near_hand[1] + 7.5 * s * am],
                 fill=NEAR_FILL, outline=NEAR_OUTLINE, width=2)

    if prop == "cone_halberd":
        # Tall glowing street-lantern halberd held upright in FAR hand (exact match to 0:idle!)
        hx = far_hand[0] + 4 * s
        hy_bot = gy - 8 * s
        hy_top = head_c[1] - 34 * s
        draw_capsule(draw, (hx - 4 * s, hy_bot), (hx + 6 * s, hy_top), 4 * s, 4 * s, STAFF_FILL, STAFF_OUTLINE, 2)
        draw.ellipse([hx - 12 * s, hy_top - 16 * s, hx + 22 * s, hy_top + 16 * s], fill=STERNUM_GOLD, outline=CONE_OUTLINE, width=2)
    elif prop == "darknut_shield_sword":
        # Steel broadsword held low-forward in near hand
        sw_tip = (near_hand[0] + 42 * s, near_hand[1] + 22 * s)
        draw_capsule(draw, near_hand, sw_tip, 5 * s, 2.5 * s, SHIELD_FILL, SHIELD_OUTLINE, 2)
    elif prop == "tote_coat":
        # Cream canvas tote bag hanging naturally from near hand!
        tx, ty = near_hand[0] - 4 * s, near_hand[1] + 26 * s
        draw.rectangle([tx - 15 * s, ty - 14 * s, tx + 15 * s, ty + 18 * s], fill=STERNUM_GOLD, outline=STAFF_OUTLINE, width=2)


def build_walk8_guide(spec: Dict[str, Any]) -> Image.Image:
    """Build a crisp 1344x756 (4x2 = 8 poses) 3/4 Volumetric Pose Guide for one character."""
    img, draw, cw, ch = build_grid_canvas(4, 2)
    scale = 1.06 if spec["prop"] in ("cone_halberd", "mage_hat_staff") else 1.14
    if spec["archetype"] == "floating_caster":
        for i in range(8):
            c, r = i % 4, i // 4
            cx = (c + 0.50) * cw
            gy = int((r + 0.89) * ch)
            draw_floating_caster_mannequin(draw, spec, cx, gy, scale, i)
        return img

    half = get_walk8_phases(spec["archetype"])
    for i in range(8):
        c, r = i % 4, i // 4
        cx = (c + (0.45 if spec["prop"] == "cone_halberd" else 0.50)) * cw
        gy = int((r + 0.89) * ch)
        st = half[i % 4]
        if r == 0:
            # Step A (0, 45, 90, 135 deg): NEAR (Orange) leg leads, FAR (Cyan) arm swings forward
            pose = dict(
                near_thigh=st["lead_th"], near_shin=st["lead_sh"], near_foot=st["lead_ft"],
                far_thigh=st["trl_th"], far_shin=st["trl_sh"], far_foot=st["trl_ft"],
                far_uarm=st["la_u"], far_farm=st["la_f"],
                near_uarm=st["ta_u"], near_farm=st["ta_f"],
                spine_lean=st["lean"], chest_twist=st["twist"],
            )
        else:
            # Step B (180, 225, 270, 315 deg): FAR (Cyan) leg leads, NEAR (Orange) arm swings forward!
            pose = dict(
                far_thigh=st["lead_th"], far_shin=st["lead_sh"], far_foot=st["lead_ft"],
                near_thigh=st["trl_th"], near_shin=st["trl_sh"], near_foot=st["trl_ft"],
                near_uarm=st["la_u"], near_farm=st["la_f"],
                far_uarm=st["ta_u"], far_farm=st["ta_f"],
                spine_lean=st["lean"], chest_twist=-st["twist"],
            )
        draw_biped_3q_mannequin(draw, spec, cx, gy, scale, pose, i)
    return img


def build_boar_gallop4_guide() -> Image.Image:
    """Build a 1024x1024 (2x2) 4-phase quadruped armored war-boar gallop + steady goblin rider guide!"""
    W, H = 1024, 1024
    img, draw, cw, ch = build_grid_canvas(2, 2, w=W, h=H)
    # 4 distinct gallop phases:
    # 0: Full Extended Reach (front legs reaching FAR forward-right, hind legs stretched FAR back-left!)
    # 1: Front Strike / Gather (front legs planted under chest, hind legs starting to swing forward!)
    # 2: Coiled Suspension / Tuck (all 4 legs tucked tightly together under belly!)
    # 3: Hind Drive / Launch (hind legs pushing hard down-back, front knees lifted high forward!)
    phases = [
        dict(fl_u=62, fl_l=40, fr_u=46, fr_l=24, hl_u=-58, hl_l=-66, hr_u=-44, hr_l=-54, body_dy=-4, tilt=-3, spear_dy=0),
        dict(fl_u=10, fl_l=-8, fr_u=-12, fr_l=-28, hl_u=6, hl_l=-44, hr_u=22, hr_l=-26, body_dy=4, tilt=2, spear_dy=2),
        dict(fl_u=-30, fl_l=-72, fr_u=-14, fr_l=-58, hl_u=48, hl_l=-14, hr_u=34, hr_l=-24, body_dy=-6, tilt=4, spear_dy=-2),
        dict(fl_u=48, fl_l=-42, fr_u=60, fr_l=-20, hl_u=-18, hl_l=-32, hr_u=-36, hr_l=-52, body_dy=0, tilt=-4, spear_dy=0),
    ]
    s = 1.08
    for i, ph in enumerate(phases):
        c, r = i % 2, i // 2
        cx = (c + 0.50) * cw
        gy = int((r + 0.89) * ch)
        by = gy - 118 * s + ph["body_dy"] * s
        # Far legs (CYAN)
        f_sh = (cx + 76 * s, by + 10 * s)
        h_hp = (cx - 66 * s, by + 8 * s)
        for hip, u, l in [(f_sh, ph["fr_u"], ph["fr_l"]), (h_hp, ph["hr_u"], ph["hr_l"])]:
            kn = rot_pt(hip[0], hip[1], 44 * s, u)
            hf = rot_pt(kn[0], kn[1], 42 * s, l)
            draw_capsule(draw, hip, kn, 12 * s, 9 * s, FAR_FILL, FAR_OUTLINE, 2)
            draw_capsule(draw, kn, hf, 9 * s, 6 * s, FAR_FILL, FAR_OUTLINE, 2)
        # Boar torso barrel + armored snout + tusks
        draw.ellipse([cx - 98 * s, by - 44 * s, cx + 96 * s, by + 48 * s], fill=TORSO_FILL, outline=TORSO_OUTLINE, width=3)
        draw.ellipse([cx + 68 * s, by - 46 * s, cx + 148 * s, by + 26 * s], fill=SHIELD_FILL, outline=SHIELD_OUTLINE, width=3)
        draw.polygon([(cx + 128 * s, by + 12 * s), (cx + 158 * s, by - 14 * s), (cx + 142 * s, by + 16 * s)], fill=STERNUM_GOLD, outline=TORSO_OUTLINE)
        # Near legs (ORANGE)
        nf_sh = (cx + 62 * s, by + 16 * s)
        nh_hp = (cx - 78 * s, by + 14 * s)
        for hip, u, l in [(nf_sh, ph["fl_u"], ph["fl_l"]), (nh_hp, ph["hl_u"], ph["hl_l"])]:
            kn = rot_pt(hip[0], hip[1], 44 * s, u)
            hf = rot_pt(kn[0], kn[1], 42 * s, l)
            draw_capsule(draw, hip, kn, 13 * s, 9.5 * s, NEAR_FILL, NEAR_OUTLINE, 2)
            draw_capsule(draw, kn, hf, 9.5 * s, 6.5 * s, NEAR_FILL, NEAR_OUTLINE, 2)
        # Steady Goblin Rider seated in saddle (locked horizontal X!)
        rx = cx - 4 * s
        ry = by - 42 * s + ph["spear_dy"] * s
        draw.ellipse([rx - 22 * s, ry - 52 * s, rx + 26 * s, ry + 8 * s], fill=PROP_FILL, outline=PROP_OUTLINE, width=2)
        draw.ellipse([rx - 18 * s, ry - 92 * s, rx + 22 * s, ry - 52 * s], fill=HEAD_FILL, outline=TORSO_OUTLINE, width=2)
        # Horned helmet cues + couched steel spear
        draw.polygon([(rx - 16 * s, ry - 86 * s), (rx - 28 * s, ry - 112 * s), (rx - 6 * s, ry - 92 * s)], fill=STERNUM_GOLD, outline=TORSO_OUTLINE)
        draw.polygon([(rx + 18 * s, ry - 86 * s), (rx + 30 * s, ry - 112 * s), (rx + 8 * s, ry - 92 * s)], fill=STERNUM_GOLD, outline=TORSO_OUTLINE)
        draw_capsule(draw, (rx - 78 * s, ry - 26 * s), (rx + 132 * s, ry - 52 * s), 4 * s, 4 * s, STAFF_FILL, STAFF_OUTLINE, 2)
        draw.polygon([(rx + 128 * s, ry - 58 * s), (rx + 168 * s, ry - 56 * s), (rx + 130 * s, ry - 44 * s)], fill=SHIELD_FILL, outline=SHIELD_OUTLINE)
    return img


def build_reference_card(spec: Dict[str, Any]) -> Path:
    """
    Build a crisp clean canonical reference card for `generate_image`:
      - Left: 4x NEAREST upscale of actual canonical `0:idle` sprite on neutral light grey
      - Right: Cropped canonical idle pose from raw `.jpg` (for crisp face/outfit detail!)
    """
    REFS_DIR.mkdir(parents=True, exist_ok=True)
    name = spec["name"]
    fw, fh, _ = SIZE_PROFILES[spec["size_class"]]
    head_sheet = load_head_sheet(name)
    f0 = head_sheet.crop((0, 0, fw, fh))
    bb = f0.getbbox()
    f0_crop = f0.crop(bb) if bb else f0

    card = Image.new("RGB", (768, 512), BG_COLOR)
    # Left half: 4x NEAREST canonical pixel-art idle
    scale_l = min(340 / max(1, f0_crop.width), 440 / max(1, f0_crop.height))
    s_int = max(2, int(scale_l))
    up = f0_crop.resize((f0_crop.width * s_int, f0_crop.height * s_int), Image.Resampling.NEAREST)
    lx = (384 - up.width) // 2
    ly = (512 - up.height) // 2
    card.paste(up, (lx, ly), up)

    # Right half: canonical idle cell (top-left quarter) from raw `.jpg` (recolored bg to BG_COLOR)
    raw_p = find_artifact(spec["raw_ref"], dirs=[LEGACY_ARTIFACTS])
    if raw_p is not None:
        raw_im = Image.open(raw_p).convert("RGB")
        # Top-left cell (cell 0 = canonical idle!)
        cell0 = raw_im.crop((0, 0, raw_im.width // 4, raw_im.height // 2))
        keyed0 = key_and_despill(cell0, protect_violet=spec.get("protect_violet", False))
        if spec.get("clean_lantern_glow"):
            keyed0 = purify_lantern_pink_halo(keyed0)
        bb0 = keyed0.getbbox()
        if bb0:
            keyed0 = keyed0.crop(bb0)
        sc_r = min(340 / max(1, keyed0.width), 440 / max(1, keyed0.height))
        r_im = keyed0.resize((max(1, int(keyed0.width * sc_r)), max(1, int(keyed0.height * sc_r))), Image.Resampling.LANCZOS)
        rx = 384 + (384 - r_im.width) // 2
        ry = (512 - r_im.height) // 2
        card.paste(r_im, (rx, ry), r_im)

    out_p = REFS_DIR / f"ref_{name}.png"
    card.save(out_p)
    return out_p


def build_biker_fantasy_ref_card() -> Path:
    REFS_DIR.mkdir(parents=True, exist_ok=True)
    head_sheet = load_head_sheet("biker-fantasy")
    f0 = head_sheet.crop((0, 0, 144, 120))
    bb = f0.getbbox()
    f0_crop = f0.crop(bb) if bb else f0
    card = Image.new("RGB", (768, 512), BG_COLOR)
    up = f0_crop.resize((f0_crop.width * 3, f0_crop.height * 3), Image.Resampling.NEAREST)
    card.paste(up, ((384 - up.width) // 2, (512 - up.height) // 2), up)
    raw_p = find_artifact("sprite_biker_fantasy", dirs=[LEGACY_ARTIFACTS])
    if raw_p is not None:
        raw_im = Image.open(raw_p).convert("RGB")
        cell0 = raw_im.crop((0, 0, raw_im.width // 2, raw_im.height // 2))
        keyed0 = key_and_despill(cell0, protect_violet=False)
        bb0 = keyed0.getbbox()
        if bb0:
            keyed0 = keyed0.crop(bb0)
        sc_r = min(350 / max(1, keyed0.width), 420 / max(1, keyed0.height))
        r_im = keyed0.resize((max(1, int(keyed0.width * sc_r)), max(1, int(keyed0.height * sc_r))), Image.Resampling.LANCZOS)
        card.paste(r_im, (384 + (384 - r_im.width) // 2, (512 - r_im.height) // 2), r_im)
    out_p = REFS_DIR / "ref_biker-fantasy.png"
    card.save(out_p)
    return out_p


# =========================================================================
# PART 2: SELF-CONTAINED KEYING, DESPILL, SEGMENTATION & REFINEMENT
# =========================================================================

def is_magenta_bg(r: int, g: int, b: int, tol_sq: int = 112 * 112, protect_violet: bool = False) -> bool:
    if protect_violet and (b - r) >= 18 and r < 226:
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


def key_and_despill(src: Image.Image, protect_violet: bool = False) -> Image.Image:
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
                if is_magenta_bg(r, g, b, tol_seed_sq, protect_violet):
                    visited[idx] = 1
                    alpha[idx] = 0
                    q.append(idx)
    for y in range(1, h - 1):
        for x in (0, w - 1):
            idx = y * w + x
            if not visited[idx]:
                r, g, b = raw[idx]
                if is_magenta_bg(r, g, b, tol_seed_sq, protect_violet):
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
                if is_magenta_bg(r, g, b, tol_bfs_sq, protect_violet):
                    visited[ni] = 1
                    alpha[ni] = 0
                    q.append(ni)

    # Interior enclosed pure-magenta holes (between legs/arms/weapons)
    hole_q: deque[int] = deque()
    for idx in range(n):
        if alpha[idx]:
            r, g, b = raw[idx]
            rb_lim = 42 if protect_violet else 56
            if r > 184 and b > 184 and g < 88 and abs(r - b) < rb_lim and ((r + b) >> 1) - g > 128:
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
                if is_magenta_bg(r, g, b, hole_tol_sq, protect_violet):
                    alpha[ni] = 0
                    hole_q.append(ni)

    # Drop 1px JPEG pink-fringe shell touching transparency
    drop_list: List[int] = []
    for y in range(h):
        roff = y * w
        for x in range(w):
            idx = roff + x
            if not alpha[idx]:
                continue
            if (
                (x > 0 and not alpha[idx - 1])
                or (x + 1 < w and not alpha[idx + 1])
                or (y > 0 and not alpha[idx - w])
                or (y + 1 < h and not alpha[idx + w])
            ):
                r, g, b = raw[idx]
                if protect_violet and (b - r) >= 20 and r < 226:
                    continue
                if abs(r - b) < (52 if protect_violet else 62) and min(r, b) - g > 54 and (r + b) > 170:
                    drop_list.append(idx)
    for idx in drop_list:
        alpha[idx] = 0

    # 3-Ring Chroma Un-Matting
    dist = bytearray(n)
    ring_q: deque[int] = deque()
    for y in range(h):
        roff = y * w
        for x in range(w):
            idx = roff + x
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
            if abs(r - b) < (48 if protect_violet else 55) and spill > 20 and not (protect_violet and (b - r) >= 18 and r < 220):
                if d == 1 and spill > 44:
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
                        r = max(14, int((sr / cnt) * 0.46))
                        g = max(12, int((sg / cnt) * 0.42))
                        b = max(20, int((sb / cnt) * 0.52))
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


def segment_poses(
    src_path: Path,
    cols: int,
    rows: int,
    protect_violet: bool = False,
    min_island: int = 24,
    primary_min_area: int = 2400,
) -> List[Image.Image]:
    """8-connected pose segmentation with automatic grid-cell fallback for overlapping limbs."""
    keyed = key_and_despill(Image.open(src_path), protect_violet=protect_violet)
    w, h = keyed.size
    n = w * h
    data = list(keyed.getdata())
    visited = bytearray(n)
    comps: List[Dict[str, Any]] = []

    for y0 in range(h):
        roff = y0 * w
        for x0 in range(w):
            idx0 = roff + x0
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
                comps.append({
                    "pixels": pixels,
                    "area": area,
                    "bbox": [minx, miny, maxx, maxy],
                    "cx": sx / area,
                    "cy": sy / area,
                })

    expected = cols * rows
    primaries = [c for c in comps if c["area"] >= primary_min_area]
    satellites = [c for c in comps if c["area"] < primary_min_area]

    def bbox_dist(b1: List[int], b2: List[int]) -> float:
        dx = max(0, b1[0] - b2[2], b2[0] - b1[2])
        dy = max(0, b1[1] - b2[3], b2[1] - b1[3])
        return math.hypot(dx, dy)

    max_mw = int((w / cols) * 1.25)
    max_mh = int((h / rows) * 1.15)
    while len(primaries) > expected:
        best_pair = None
        best_score = 1e18
        for i in range(len(primaries)):
            for j in range(i + 1, len(primaries)):
                bi, bj = primaries[i]["bbox"], primaries[j]["bbox"]
                mw = max(bi[2], bj[2]) - min(bi[0], bj[0])
                mh = max(bi[3], bj[3]) - min(bi[1], bj[1])
                if mw > max_mw or mh > max_mh:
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
        # Clean grid fallback when two poses slightly touch across cell edge
        cw = w / cols
        ch = h / rows
        out_fb: List[Image.Image] = []
        for r in range(rows):
            for c in range(cols):
                crop = keyed.crop((int(round(c * cw)), int(round(r * ch)), int(round((c + 1) * cw)), int(round((r + 1) * ch))))
                bb = crop.getbbox()
                out_fb.append(crop.crop(bb) if bb else crop)
        return out_fb

    sat_radius = (w / cols) * 0.18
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
    ordered: List[Dict[str, Any]] = []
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


def purify_lantern_pink_halo(img: Image.Image) -> Image.Image:
    w, h = img.size
    data = list(img.getdata())
    out = list(data)
    for y in range(int(h * 0.55)):
        roff = y * w
        for x in range(w):
            i = roff + x
            r, g, b, a = data[i]
            if a == 0:
                continue
            if r > 155 and b > g + 6 and (r + b) > 270:
                if b > g + 30 and r > 190:
                    out[i] = (0, 0, 0, 0)
                else:
                    out[i] = (r, max(g, int(r * 0.68)), max(28, int(g * 0.36)), 255)
    res = Image.new("RGBA", (w, h))
    res.putdata(out)
    bb = res.getbbox()
    return res.crop(bb) if bb else res


def thin_outer_black_ink(img: Image.Image) -> Image.Image:
    w, h = img.size
    data = list(img.getdata())
    out = list(data)
    for y in range(h):
        roff = y * w
        for x in range(w):
            i = roff + x
            r, g, b, a = data[i]
            if a < 128:
                continue
            lum = (r * 299 + g * 587 + b * 114) // 1000
            if lum > 42:
                continue
            touches_bg = (
                x == 0 or y == 0 or x == w - 1 or y == h - 1
                or data[i - 1][3] < 128 or data[i + 1][3] < 128
                or data[i - w][3] < 128 or data[i + w][3] < 128
            )
            if not touches_bg:
                continue
            dark_inner = 0
            for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < w and 0 <= ny < h:
                    nr, ng, nb, na = data[ny * w + nx]
                    if na >= 128 and (nr * 299 + ng * 587 + nb * 114) // 1000 <= 56:
                        dark_inner += 1
            if dark_inner >= 2:
                out[i] = (0, 0, 0, 0)
    res = Image.new("RGBA", (w, h))
    res.putdata(out)
    return res


def remove_small_islands_rgba(img: Image.Image, min_pixels: int = 10) -> Image.Image:
    w, h = img.size
    data = list(img.getdata())
    n = w * h
    seen = bytearray(n)
    out = list(data)
    for idx0 in range(n):
        if seen[idx0] or data[idx0][3] < 128:
            continue
        seen[idx0] = 1
        q = deque([idx0])
        comp: List[int] = []
        while q:
            i = q.popleft()
            comp.append(i)
            x = i % w
            y = i // w
            for ni in (
                i - 1 if x > 0 else -1,
                i + 1 if x + 1 < w else -1,
                i - w if y > 0 else -1,
                i + w if y + 1 < h else -1,
            ):
                if ni >= 0 and not seen[ni] and data[ni][3] >= 128:
                    seen[ni] = 1
                    q.append(ni)
        if len(comp) < min_pixels:
            for i in comp:
                out[i] = (0, 0, 0, 0)
    res = Image.new("RGBA", (w, h))
    res.putdata(out)
    return res


def apply_selective_tinted_outline(
    img: Image.Image,
    preserve_dark_ink: bool = False,
    dark_rim_rgb: Optional[Tuple[int, int, int]] = None,
    dark_rim_blend: float = 0.48,
) -> Image.Image:
    w, h = img.size
    data = list(img.getdata())
    out = list(data)
    is_edge = bytearray(w * h)
    for y in range(h):
        roff = y * w
        for x in range(w):
            i = roff + x
            if data[i][3] == 0:
                continue
            if (
                x == 0 or y == 0 or x == w - 1 or y == h - 1
                or data[i - 1][3] == 0 or data[i + 1][3] == 0
                or data[i - w][3] == 0 or data[i + w][3] == 0
            ):
                is_edge[i] = 1

    for y in range(h):
        roff = y * w
        for x in range(w):
            i = roff + x
            if not is_edge[i]:
                continue
            r, g, b, _ = data[i]
            lum = (r * 299 + g * 587 + b * 114) // 1000
            is_mag_rem = abs(r - b) < 42 and (min(r, b) - g) > 16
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
                                    if (nr * 299 + ng * 587 + nb * 114) // 1000 >= min_nlum:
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
                out[i] = (
                    min(255, max(46, int(r * (1.0 - rb) + dark_rim_rgb[0] * rb))),
                    min(255, max(50, int(g * (1.0 - rb) + dark_rim_rgb[1] * rb))),
                    min(255, max(72, int(b * (1.0 - rb) + dark_rim_rgb[2] * rb))),
                    255,
                )
                continue

            if lum >= 62 and not is_mag_rem:
                continue

            tr = max(22, min(78, int(ir * 0.34 + 12)))
            tg = max(20, min(72, int(ig * 0.28 + 10)))
            tb = max(32, min(94, int(ib * 0.40 + 20)))
            if ir < 65 and ig < 65 and ib < 80:
                tr = max(28, tr)
                tg = max(32, tg)
                tb = max(48, tb)
            if is_mag_rem:
                out[i] = (tr, tg, tb, 255)
            else:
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


def is_chroma_fringe_rgb(r: int, g: int, b: int) -> bool:
    """Exact match to tools/qa_asset_harness.py Gate 2 chroma fringe detector."""
    h, s, v = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
    h_deg = h * 360.0
    if 285.0 <= h_deg <= 318.0 and s >= 0.72 and v >= 0.58 and (min(r, b) - g) >= 85:
        return True
    if 105.0 <= h_deg <= 135.0 and s >= 0.78 and v >= 0.65 and (g - max(r, b)) >= 95:
        return True
    return False


def scrub_residual_chroma(img: Image.Image) -> Image.Image:
    """Final zero-tolerance safety pass eliminating any surviving chroma-key outlier pixel."""
    w, h = img.size
    data = list(img.getdata())
    out = list(data)
    changed = False
    for y in range(h):
        roff = y * w
        for x in range(w):
            i = roff + x
            r, g, b, a = data[i]
            if a < 128:
                continue
            is_bad = is_chroma_fringe_rgb(r, g, b) or (abs(r - b) < 44 and min(r, b) - g > 68 and (r + b) > 220)
            if is_bad:
                changed = True
                # If touching transparency, drop or neutralize; else blend toward violet/slate interior
                on_edge = (
                    x == 0 or y == 0 or x == w - 1 or y == h - 1
                    or data[i - 1][3] < 128 or data[i + 1][3] < 128
                    or data[i - w][3] < 128 or data[i + w][3] < 128
                )
                if on_edge:
                    # Neutralize pink fringe to dark cool contour
                    out[i] = (max(24, int(r * 0.32)), max(22, int(g * 0.6 + 18)), max(34, int(b * 0.42)), 255)
                else:
                    # Interior violet/purple highlight: gently shift hue toward indigo-violet so never #FF00FF
                    out[i] = (min(r, max(g + 45, int(b * 0.76))), max(g, int(min(r, b) * 0.36)), b, 255)
    if not changed:
        return img
    res = Image.new("RGBA", (w, h))
    res.putdata(out)
    return res


def quantize_modern_rgba(img: Image.Image, colors: int = 128) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    data = list(rgba.getdata())
    opaque_rgb = {(r, g, b) for r, g, b, a in data if a >= 128}
    if len(opaque_rgb) <= colors:
        return rgba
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


def measure_head_x_cropped(sprite: Image.Image, head_mode: str = "skull_top") -> float:
    w, h = sprite.size
    px = sprite.load()
    xs: List[int] = []
    if head_mode == "cone_orange":
        y_max = max(4, int(h * 0.34))
        for y in range(0, min(h, y_max)):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a >= 128 and r > 175 and 55 < g < 165 and b < 95:
                    xs.append(x)
        if len(xs) >= 12:
            return sum(xs) / float(len(xs))
    if head_mode == "jk_face":
        # Lock onto J.K.'s warm peach face pixels in upper 45%, ignoring billowing purple cloak crests on left!
        y0 = max(0, int(h * 0.02))
        y1 = max(y0 + 4, int(h * 0.45))
        x0 = max(0, int(w * 0.25))
        x1 = min(w, int(w * 0.92))
        for y in range(y0, min(h, y1)):
            for x in range(x0, x1):
                r, g, b, a = px[x, y]
                if a >= 128 and r > 170 and g > 110 and b > 90 and (r - b) > 18 and (r - g) > 8:
                    xs.append(x)
        if len(xs) >= 12:
            return sum(xs) / float(len(xs))
    y0 = max(0, int(h * 0.02))
    y1 = max(y0 + 3, int(h * 0.20))
    for y in range(y0, min(h, y1)):
        for x in range(w):
            if px[x, y][3] >= 128:
                xs.append(x)
    if not xs:
        return w * 0.5
    return sum(xs) / float(len(xs))


def place_sprite_frame(
    cropped: Image.Image,
    target_h: int,
    cell_w: int,
    cell_h: int,
    foot_anchor_y: int,
    target_head_x: float,
    head_mode: str = "skull_top",
    preserve_dark_ink: bool = False,
    dark_rim_rgb: Optional[Tuple[int, int, int]] = None,
    dark_rim_blend: float = 0.0,
    clean_lantern_glow: bool = False,
    anchor_x_mode: str = "head",
    max_w_pad: int = 4,
) -> Image.Image:
    canvas = Image.new("RGBA", (cell_w, cell_h), (0, 0, 0, 0))
    work = cropped
    if clean_lantern_glow:
        work = purify_lantern_pink_halo(work)
    thinned = thin_outer_black_ink(work)
    bb0 = thinned.getbbox()
    if not bb0:
        return canvas
    thinned = thinned.crop(bb0)

    scale = target_h / float(max(1, thinned.height))
    nw = max(1, int(round(thinned.width * scale)))
    nh = max(1, int(round(thinned.height * scale)))
    max_w = cell_w - max_w_pad
    max_h = cell_h - 6
    if nw > max_w or nh > max_h:
        clamp_s = min(max_w / nw, max_h / nh)
        nw = max(1, int(round(nw * clamp_s)))
        nh = max(1, int(round(nh * clamp_s)))

    resized = thinned.resize((nw, nh), Image.Resampling.LANCZOS)
    rdata = list(resized.getdata())
    resized.putdata([(r, g, b, 255) if a >= 155 else (0, 0, 0, 0) for r, g, b, a in rdata])
    resized = remove_small_islands_rgba(resized, min_pixels=10)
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
    resized = scrub_residual_chroma(resized)

    rw, rh = resized.size
    dest_y = foot_anchor_y - rh
    dest_y = max(2, min(cell_h - rh - 1, dest_y))

    if anchor_x_mode == "head":
        head_cx = measure_head_x_cropped(resized, head_mode=head_mode)
        dest_x = int(round(target_head_x - head_cx))
    else:
        dest_x = (cell_w - rw) // 2
    dest_x = max(2, min(cell_w - rw - 2, dest_x))

    canvas.paste(resized, (dest_x, dest_y), resized)
    return canvas


# =========================================================================
# FEET-LOCKED BREATHING IDLE_2 & READY/ALT SYNTHESIS (ZERO FOOT SLIDE!)
# =========================================================================

def synthesize_locked_idle2(idle_frame: Image.Image, direction: int = -1, shift_x: int = 0) -> Image.Image:
    """
    Create a crisp, 100% feet-locked breathing idle_2 (direction=-1: inhale 1px up)
    or ready/exhale alt-idle (direction=+1, shift_x=+1) directly from canonical 0:idle!
    Bottom 30% (ankles/boots/feet) is 100% PIXEL-IDENTICAL to 0:idle -> 0px foot slide!
    """
    w, h = idle_frame.size
    bb = idle_frame.getbbox()
    if not bb:
        return idle_frame.copy()
    _, min_y, _, max_y = bb
    bh = max(1, max_y - min_y)
    # Waist split at ~64% down sprite height; feet zone (bottom 32%) stays 100% frozen!
    split_y = min_y + int(bh * 0.64)
    # Secondary subtle chest/shoulder shift at ~34%
    px = idle_frame.load()
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    opx = out.load()

    # Copy lower body (split_y .. h-1) verbatim -> feet 100% locked!
    for y in range(split_y, h):
        for x in range(w):
            opx[x, y] = px[x, y]

    if direction < 0:
        # Inhale: lift upper body [0 .. split_y-1] up by 1px, fill 1px seam at split_y-1 cleanly!
        for y in range(1, split_y):
            for x in range(w):
                nx = x + shift_x
                if 0 <= nx < w:
                    opx[nx, y - 1] = px[x, y]
        # Cleanly bridge seam row (split_y - 1) from original split_y / split_y - 1 so zero 1px gap!
        for x in range(w):
            if opx[x, split_y - 1][3] < 128:
                above = opx[x, split_y - 2] if split_y >= 2 else (0, 0, 0, 0)
                below = opx[x, split_y]
                if above[3] >= 128 and below[3] >= 128:
                    opx[x, split_y - 1] = px[x, split_y - 1] if px[x, split_y - 1][3] >= 128 else below
    else:
        # Exhale / coiled ready: drop upper body [0 .. split_y-1] down by 1px (+ optional +1px forward lean!)
        for y in range(split_y - 1, -1, -1):
            for x in range(w):
                nx = x + shift_x
                ny = y + 1
                if 0 <= nx < w and 0 <= ny < h:
                    if px[x, y][3] >= 128:
                        opx[nx, ny] = px[x, y]

    out = remove_small_islands_rgba(out, min_pixels=10)
    return out


def synthesize_braced_guard_fallback(idle_frame: Image.Image) -> Image.Image:
    """Clean fallback braced guard if a character does not have a dedicated AI guard image."""
    w, h = idle_frame.size
    bb = idle_frame.getbbox()
    if not bb:
        return idle_frame.copy()
    _, min_y, _, max_y = bb
    bh = max(1, max_y - min_y)
    split_y = min_y + int(bh * 0.56)
    px = idle_frame.load()
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    opx = out.load()
    for y in range(split_y, h):
        for x in range(w):
            opx[x, y] = px[x, y]
    # Brace crouched back 2px down, 1px back!
    for y in range(split_y - 1, -1, -1):
        for x in range(w):
            if px[x, y][3] >= 128:
                nx = max(1, x - 1)
                ny = min(h - 1, y + 2)
                opx[nx, ny] = px[x, y]
    return remove_small_islands_rgba(out, min_pixels=10)


# =========================================================================
# PART 2B: PRECISION 4-FRAME BIKER ANIMATION (LOCKED HEAD/TORSO <= 1PX!)
# =========================================================================

def animate_vespa_wheel(
    img: Image.Image,
    cx: float,
    cy: float,
    angle_deg: float,
    y_min: int,
    preserve_fork_box: Optional[Tuple[int, int, int, int]] = None,
    preserve_bright_min_lum: int = 256,
) -> None:
    """
    Animate Vespa wheel rim spokes & rubber tire tread shimmer strictly below the fender line
    (`y >= y_min`), NEVER rotating or tearing the Vespa body cowling, mudguard, fork, or muffler!
    """
    px = img.load()
    w, h = img.size
    for y in range(max(0, y_min), min(h, int(cy + 14))):
        dy = y - cy
        for x in range(max(0, int(cx - 14)), min(w, int(cx + 15))):
            dx = x - cx
            dist = math.hypot(dx, dy)
            if dist > 13.0 or dist < 1.8:
                continue
            r, g, b, a = px[x, y]
            if a < 128:
                continue
            lum = (r * 299 + g * 587 + b * 114) // 1000
            if preserve_fork_box is not None:
                fx0, fy0, fx1, fy1 = preserve_fork_box
                if fx0 <= x <= fx1 and fy0 <= y <= fy1 and lum >= 105:
                    continue
            if lum >= preserve_bright_min_lum:
                continue
            ang = math.degrees(math.atan2(dy, dx))
            if 2.0 <= dist <= 7.8:
                # Crisp rotating 4-spoke alloy rim inside wheel cavity
                slot = (ang - angle_deg) % 90.0
                if slot < 18.0 or slot > 78.0:
                    # Bright alloy spoke
                    px[x, y] = (178, 186, 202, 255)
                elif slot < 32.0:
                    # Mid bevel
                    px[x, y] = (106, 114, 130, 255)
                else:
                    # Recessed dark cavity between spokes
                    px[x, y] = (40, 44, 56, 255)
            elif 8.2 <= dist <= 12.6 and lum < 80:
                # Subtle rotating dark-rubber tire tread tick
                tread = (ang - angle_deg) % 45.0
                if tread < 11.0:
                    px[x, y] = (min(255, r + 24), min(255, g + 26), min(255, b + 32), 255)


def animate_ebike_wheel(
    img: Image.Image,
    cx: float,
    cy: float,
    angle_deg: float,
) -> None:
    """
    Animate Glasgow fat-tire e-bike wheel cleanly:
      - Preserves every opaque bicycle frame stay, fork blade, and disc hub 100% untouched!
      - Draws 4 crisp rotating 1px spokes on transparent open-rim pixels connecting hub -> rim!
      - Adds subtle 4-phase rotating tread highlight ticks on dark rubber fat-tire pixels!
    """
    px = img.load()
    w, h = img.size
    spoke_angles = [deg2rad(angle_deg + i * 45.0) for i in range(4)]
    for y in range(max(0, int(cy - 19)), min(h, int(cy + 20))):
        dy = y - cy
        for x in range(max(0, int(cx - 19)), min(w, int(cx + 20))):
            dx = x - cx
            dist = math.hypot(dx, dy)
            if dist > 18.0:
                continue
            r, g, b, a = px[x, y]
            if a < 128:
                # Open rim cavity: draw crisp connected 1px spokes from hub (r=2.5) to inner rim (r=13.5)
                if 2.2 <= dist <= 13.8:
                    for rad in spoke_angles:
                        # Perpendicular distance to line through origin at angle rad
                        perp = abs(-math.sin(rad) * dx + math.cos(rad) * dy)
                        if perp <= 0.56:
                            px[x, y] = (96, 104, 118, 255)
                            break
            else:
                # Existing opaque fat tire tread ticks (only on dark rubber tire ring)
                lum = (r * 299 + g * 587 + b * 114) // 1000
                if 13.0 <= dist <= 17.6 and lum < 92:
                    ang = math.degrees(math.atan2(dy, dx))
                    tread = (ang - angle_deg) % 36.0
                    if tread < 10.0:
                        px[x, y] = (min(255, r + 26), min(255, g + 28), min(255, b + 32), 255)


def build_locked_biker_ride4(name: str, base_ride0: Image.Image) -> List[Image.Image]:
    """
    Build 4 silky, zero-bounce riding frames (0..3) directly anchored to canonical `0:rideA`:
      - Rider head & torso vertical pop <= 1px (completely fixes the 6px head bounce on Berlin & 3px hump on Glasgow!)
      - Pixel-precise 4-phase wheel spoke/rim & tire tread rotation (ZERO fender/fork tearing!)
      - Smooth 4-phase wind-wave animation on Berlin's grey scarf / Glasgow's teal jacket hem!
    """
    w, h = base_ride0.size
    frames: List[Image.Image] = []
    px0 = base_ride0.load()
    bb = base_ride0.getbbox()
    assert bb is not None

    if name == "biker-berlin":
        # Exact measured Vespa coordinates from 4x pixel grid:
        # Rear wheel center (34.5, 100.5) exposed below cowling at y >= 98 (silver exhaust crosses y=99..104)
        # Front wheel center (113.0, 101.5) exposed below mudguard at y >= 91 (fork strut x=111..116, y<=101)
        # Fluttering scarf tail: x in [46..72], y in [30..41]
        angles = [0.0, 22.5, 45.0, 67.5]
        body_bobs = [0, 0, 1, 0]  # <= 1px subtle engine hum!
        for k in range(4):
            fr = Image.new("RGBA", (w, h), (0, 0, 0, 0))
            dy_body = body_bobs[k]
            fpx = fr.load()
            for y in range(h):
                for x in range(w):
                    c = px0[x, y]
                    if c[3] < 128:
                        continue
                    # Smooth 4-phase wind wave on scarf tail behind neck (x in 45..71, y in 30..42)
                    if 45 <= x <= 71 and 30 <= y <= 42:
                        dist_left = max(0, 71 - x)
                        wy = int(round(math.sin((k / 4.0) * math.tau + dist_left * 0.28) * (1.2 if dist_left > 5 else 0.4)))
                        ny = max(2, min(h - 1, y + dy_body + wy))
                        fpx[x, ny] = c
                    elif y <= 88:
                        ny = max(2, min(h - 1, y + dy_body))
                        fpx[x, ny] = c
                    else:
                        fpx[x, y] = c
            # Clean 1px seam bridge when body drops +1px
            if dy_body != 0:
                for x in range(w):
                    if fpx[x, 89][3] < 128 and fpx[x, 88][3] >= 128 and fpx[x, 90][3] >= 128:
                        fpx[x, 89] = px0[x, 89] if px0[x, 89][3] >= 128 else px0[x, 88]
            # Animate both Vespa wheels strictly inside exposed rims/tires!
            animate_vespa_wheel(fr, 34.5, 100.5, angles[k], y_min=98, preserve_bright_min_lum=138)
            animate_vespa_wheel(fr, 113.0, 101.5, angles[k], y_min=91, preserve_fork_box=(110, 91, 117, 101))
            # Subtle warm headlight glint alternating on Vespa headlamp (x=97..101, y=47..57)
            if k in (0, 2):
                for hx in range(97, 102):
                    for hy in range(47, 57):
                        r, g, b, a = fpx[hx, hy]
                        if a >= 128 and r > 170 and g > 170:
                            fpx[hx, hy] = (252, 248, 224, 255)
            fr = remove_small_islands_rgba(fr, min_pixels=10)
            frames.append(fr)
        return frames

    if name == "biker-glasgow":
        # Exact measured Glasgow fat-tire e-bike coordinates from 4x pixel grid:
        # Rear wheel center (39.5, 94.5) r=17.5, Front wheel center (106.0, 94.5) r=17.5
        # Fluttering teal windbreaker tail: x in [38..56], y in [51..64]
        angles = [0.0, 11.25, 22.5, 33.75]
        body_bobs = [0, 0, 1, 0]  # <= 1px locked rider head/orange backpack/torso!
        for k in range(4):
            fr = Image.new("RGBA", (w, h), (0, 0, 0, 0))
            dy_body = body_bobs[k]
            fpx = fr.load()
            for y in range(h):
                for x in range(w):
                    c = px0[x, y]
                    if c[3] < 128:
                        continue
                    # Fluttering teal windbreaker tail behind hip (x in 38..56, y in 50..64)
                    if 38 <= x <= 56 and 50 <= y <= 64:
                        dist_l = max(0, 56 - x)
                        wy = int(round(math.sin((k / 4.0) * math.tau + dist_l * 0.28) * (1.2 if dist_l > 5 else 0.4)))
                        ny = max(2, min(h - 1, y + dy_body + wy))
                        fpx[x, ny] = c
                    elif y <= 75:
                        ny = max(2, min(h - 1, y + dy_body))
                        fpx[x, ny] = c
                    else:
                        fpx[x, y] = c
            # Clean 1px seam bridge
            if dy_body != 0:
                for x in range(w):
                    if fpx[x, 76][3] < 128 and fpx[x, 75][3] >= 128 and fpx[x, 77][3] >= 128:
                        fpx[x, 76] = px0[x, 76] if px0[x, 76][3] >= 128 else px0[x, 75]
            # Animate both fat-tire e-bike wheels cleanly without disturbing frame stays or fork!
            animate_ebike_wheel(fr, 39.5, 94.5, angles[k])
            animate_ebike_wheel(fr, 106.0, 94.5, angles[k])
            # Subtle front LED lamp pulse at handlebar headlamp (x=94..100, y=62..68)
            if k in (0, 2):
                for hx in range(94, 101):
                    for hy in range(62, 69):
                        r, g, b, a = fpx[hx, hy]
                        if a >= 128 and r > 110 and g > 110:
                            fpx[hx, hy] = (min(255, r + 42), min(255, g + 42), min(255, b + 24), 255)
            fr = remove_small_islands_rgba(fr, min_pixels=10)
            frames.append(fr)
        return frames

    return [base_ride0.copy() for _ in range(4)]


# =========================================================================
# PART 3: SHEET ASSEMBLY FOR BOSSES, ENEMIES & BIKERS
# =========================================================================

def extract_character(spec: Dict[str, Any]) -> bool:
    name = spec["name"]
    kind = spec["kind"]
    fw, fh, foot_y = SIZE_PROFILES[spec["size_class"]]
    rim_rgb, rim_blend = DARK_RIM_SPECS.get(name, (None, 0.0))

    walk_src = find_artifact(spec["walk_prefix"])
    if walk_src is None:
        print(f"  [SKIP] {name}: missing generated walk sheet '{spec['walk_prefix']}_*'")
        return False

    head_sheet = load_head_sheet(name)
    old_frames = slice_grid(head_sheet, fw, fh)

    # Segment 8 walk poses (4x2)
    walk_crops = segment_poses(
        walk_src,
        cols=4,
        rows=2,
        protect_violet=spec["protect_violet"],
        min_island=22,
        primary_min_area=2000,
    )
    if len(walk_crops) != 8:
        raise RuntimeError(f"{name}: expected 8 walk poses, got {len(walk_crops)}")

    # Place all 8 walk frames with symmetric bob & tight headX + footY pinning!
    walk_frames: List[Image.Image] = []
    for k, crop in enumerate(walk_crops):
        th = spec["target_h"] + spec["bob"][k]
        wf = place_sprite_frame(
            crop,
            target_h=th,
            cell_w=fw,
            cell_h=fh,
            foot_anchor_y=foot_y,
            target_head_x=spec["target_head_x"],
            head_mode=spec["head_mode"],
            preserve_dark_ink=spec["preserve_dark_ink"],
            dark_rim_rgb=rim_rgb,
            dark_rim_blend=rim_blend,
            clean_lantern_glow=spec["clean_lantern_glow"],
            anchor_x_mode="head",
        )
        walk_frames.append(wf)

    # Build 16-frame 4x4 sheet
    frames16: List[Image.Image] = [Image.new("RGBA", (fw, fh), (0, 0, 0, 0)) for _ in range(16)]
    if kind == "boss":
        # Preserved verbatim from git HEAD: 0, 4, 5, 6, 7, 14, 15
        for idx in (0, 4, 5, 6, 7, 14, 15):
            frames16[idx] = old_frames[idx].copy()
        # Slot 3: feet-locked breathing idle_2
        frames16[3] = synthesize_locked_idle2(old_frames[0], direction=-1, shift_x=0)
        # 8-frame walk mapped into [8, 9, 10, 11, 12, 13, 1, 2]
        for k, slot in enumerate(BOSS_WALK_SLOTS):
            frames16[slot] = walk_frames[k]
    else:
        # Enemy / Miniboss (4x2 8f -> 4x4 16f):
        # Preserved verbatim: 0:idle, 4:atk1, 5:atk2, 6:hurt, 7:ko
        for idx in (0, 4, 5, 6, 7):
            frames16[idx] = old_frames[idx].copy()
        # Slot 1: feet-locked breathing idle_2
        frames16[1] = synthesize_locked_idle2(old_frames[0], direction=-1, shift_x=0)
        # Slot 2: dedicated guard (AI-generated if available, else crisp braced fallback!)
        g_src = find_artifact(spec.get("guard_prefix", "")) if spec.get("guard_prefix") else None
        if g_src is not None:
            g_crops = segment_poses(g_src, cols=1, rows=1, protect_violet=spec["protect_violet"], min_island=20, primary_min_area=1500)
            frames16[2] = place_sprite_frame(
                g_crops[0],
                target_h=spec["target_h"],
                cell_w=fw,
                cell_h=fh,
                foot_anchor_y=foot_y,
                target_head_x=spec["target_head_x"],
                head_mode=spec["head_mode"],
                preserve_dark_ink=spec["preserve_dark_ink"],
                dark_rim_rgb=rim_rgb,
                dark_rim_blend=rim_blend,
                clean_lantern_glow=spec["clean_lantern_glow"],
                anchor_x_mode="head",
            )
        elif name == "enemy-docker":
            # Docker's legacy f5 is already an iconic raised-fists high guard!
            frames16[2] = old_frames[5].copy()
        else:
            frames16[2] = synthesize_braced_guard_fallback(old_frames[0])
        # Slot 3: subtle ready / exhale alt-idle (feet locked!)
        frames16[3] = synthesize_locked_idle2(old_frames[0], direction=1, shift_x=1)
        # Slots 8..15: 8-frame true 3/4 walk cycle!
        for k, slot in enumerate(ENEMY_WALK_SLOTS):
            frames16[slot] = walk_frames[k]

    # Assemble 4x4 sheet
    sheet = Image.new("RGBA", (fw * 4, fh * 4), (0, 0, 0, 0))
    for i, fr in enumerate(frames16):
        sheet.paste(fr, ((i % 4) * fw, (i // 4) * fh))

    # Quantize to 128-color modern-retro palette & scrub residual chroma
    sheet = quantize_modern_rgba(sheet, colors=128)
    sheet = scrub_residual_chroma(sheet)

    out_path = SPR_DIR / f"{name}.png"
    sheet.save(out_path, optimize=True)
    print(f"  [OK] Wrote {out_path.name:20s} {sheet.size} ({out_path.stat().st_size / 1024:.1f} KB)")
    return True


def extract_biker(name: str) -> bool:
    fw, fh, foot_y = SIZE_PROFILES["biker"]
    rim_rgb, rim_blend = DARK_RIM_SPECS.get(name, (None, 0.0))
    head_sheet = load_head_sheet(name)
    old_frames = slice_grid(head_sheet, fw, fh)  # 4 frames: 0:rideA, 1:rideB, 2:brake, 3:empty_skid

    frames6: List[Image.Image] = [Image.new("RGBA", (fw, fh), (0, 0, 0, 0)) for _ in range(6)]
    frames6[4] = old_frames[2].copy()  # preserved brake/wheelie/attack
    frames6[5] = old_frames[3].copy()  # preserved dismount/empty_skid

    if name == "biker-fantasy":
        src = find_artifact("biker_fantasy_ride")
        if src is None:
            print(f"  [SKIP] {name}: missing generated gallop sheet 'biker_fantasy_ride_*'")
            return False
        crops = segment_poses(src, cols=2, rows=2, protect_violet=False, min_island=22, primary_min_area=2000)
        # Keep boar cleanly centered inside 144px cell (zero right-wall clamping!) with <=1px head pop
        target_h = 88
        ref_hx = 71.0
        gallop_bobs = [0, 0, 1, 0]
        for k, crop in enumerate(crops):
            frames6[k] = place_sprite_frame(
                crop,
                target_h=target_h + gallop_bobs[k],
                cell_w=fw,
                cell_h=fh,
                foot_anchor_y=foot_y,
                target_head_x=ref_hx,
                head_mode="skull_top",
                preserve_dark_ink=False,
                dark_rim_rgb=rim_rgb,
                dark_rim_blend=rim_blend,
                anchor_x_mode="head",
                max_w_pad=4,
            )
    else:
        ride4 = build_locked_biker_ride4(name, old_frames[0])
        for k in range(4):
            frames6[k] = ride4[k]

    sheet = Image.new("RGBA", (fw * 6, fh), (0, 0, 0, 0))
    for i, fr in enumerate(frames6):
        sheet.paste(fr, (i * fw, 0))
    sheet = quantize_modern_rgba(sheet, colors=128)
    sheet = scrub_residual_chroma(sheet)
    out_path = SPR_DIR / f"{name}.png"
    sheet.save(out_path, optimize=True)
    print(f"  [OK] Wrote {out_path.name:20s} {sheet.size} ({out_path.stat().st_size / 1024:.1f} KB)")
    return True


# =========================================================================
# PART 4: AUTOMATED QA VERIFIER & 2X VISUAL CONTACT SHEET RENDERER
# =========================================================================

def scan_frame_qa(fr: Image.Image) -> Dict[str, Any]:
    w, h = fr.size
    data = list(fr.getdata())
    n = w * h
    mask = bytearray(n)
    xs: List[int] = []
    ys: List[int] = []
    chroma = 0
    for y in range(h):
        roff = y * w
        for x in range(w):
            i = roff + x
            r, g, b, a = data[i]
            if a >= 128:
                mask[i] = 1
                xs.append(x)
                ys.append(y)
                if (min(r, b) - g) >= 85 or (g - max(r, b)) >= 95:
                    if is_chroma_fringe_rgb(r, g, b):
                        chroma += 1
    if not xs:
        return {"empty": True, "chroma": 0, "islands": 0}
    min_x, max_x = min(xs), max(xs)
    min_y, max_y = min(ys), max(ys)
    bh = max(1, max_y - min_y + 1)

    # Count stray islands <= 8px
    seen = bytearray(n)
    tiny_islands = 0
    for idx0 in range(n):
        if seen[idx0] or not mask[idx0]:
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
                if ni >= 0 and not seen[ni] and mask[ni]:
                    seen[ni] = 1
                    q.append(ni)
        if cnt <= 8:
            tiny_islands += 1

    # Torso width [28%..56%] matching qa_asset_harness.py
    ty0 = min(h - 1, min_y + int(bh * 0.28))
    ty1 = min(h, min_y + max(4, int(bh * 0.56)))
    tx0, tx1 = w, -1
    for y in range(ty0, ty1):
        roff = y * w
        for x in range(w):
            if mask[roff + x]:
                if x < tx0:
                    tx0 = x
                if x > tx1:
                    tx1 = x
    torso_w = float(tx1 - tx0 + 1) if tx1 >= tx0 else 0.0

    # Leg mask (bottom 35% of sprite height) matching w6a build_audit.py
    leg_y0 = min_y + int(bh * 0.65)
    foot_y0 = max_y - max(6, int(bh * 0.16))
    leg_mask = set()
    full_mask = set()
    foot_xs: List[int] = []
    for x, y in zip(xs, ys):
        full_mask.add((x, y))
        if y >= leg_y0:
            leg_mask.add((x, y))
        if y >= foot_y0:
            foot_xs.append(x)
    foot_span = (max(foot_xs) - min(foot_xs) + 1) if foot_xs else 0

    return {
        "empty": False,
        "min_x": min_x,
        "max_x": max_x,
        "min_y": min_y,
        "max_y": max_y,
        "bh": bh,
        "bw": max_x - min_x + 1,
        "area": len(xs),
        "torso_w": torso_w,
        "foot_span": foot_span,
        "chroma": chroma,
        "islands": tiny_islands,
        "leg_mask": leg_mask,
        "full_mask": full_mask,
    }


def set_iou(a: set, b: set) -> float:
    if not a and not b:
        return 1.0
    u = len(a | b)
    return len(a & b) / float(u) if u else 0.0


def checkerboard(w: int, h: int, tile: int = 8) -> Image.Image:
    img = Image.new("RGB", (w, h), (34, 38, 52))
    dr = ImageDraw.Draw(img)
    for y in range(0, h, tile):
        for x in range(0, w, tile):
            if ((x // tile) + (y // tile)) % 2 == 1:
                dr.rectangle([x, y, x + tile - 1, y + tile - 1], fill=(44, 49, 66))
    return img


def draw_qa_cell(
    canvas: Image.Image,
    draw: ImageDraw.ImageDraw,
    fr: Image.Image,
    x0: int,
    y0: int,
    scale: int,
    label: str,
    foot_y: int,
    ref_top_y: int,
    font,
) -> None:
    sw, sh = fr.width * scale, fr.height * scale
    bg = checkerboard(sw, sh, tile=8)
    up = fr.resize((sw, sh), Image.Resampling.NEAREST)
    bg.paste(up, (0, 0), up)
    canvas.paste(bg, (x0, y0))
    draw.rectangle([x0, y0, x0 + sw - 1, y0 + sh - 1], outline=(75, 85, 118), width=1)
    draw.line([(x0 + sw // 2, y0), (x0 + sw // 2, y0 + sh - 1)], fill=(65, 120, 140), width=1)
    draw.line([(x0, y0 + foot_y * scale), (x0 + sw - 1, y0 + foot_y * scale)], fill=(60, 230, 120), width=1)
    draw.line([(x0, y0 + ref_top_y * scale), (x0 + sw - 1, y0 + ref_top_y * scale)], fill=(255, 210, 60), width=1)
    draw.rectangle([x0 + 2, y0 + 2, x0 + sw - 3, y0 + 18], fill=(10, 12, 22))
    draw.text((x0 + 4, y0 + 3), label, fill=(255, 225, 110), font=font)


def verify_all(render_sheets: bool = True) -> int:
    QA_DIR.mkdir(parents=True, exist_ok=True)
    font_sm = get_font(11)
    font_md = get_font(13)

    old_vram_total = 0.0
    new_vram_total = 0.0
    old_disk_total = 0
    new_disk_total = 0

    report: List[Dict[str, Any]] = []
    failures: List[str] = []

    print("\n" + "=" * 112)
    print("WAVE 6B-1 ENEMY, BOSS & BIKER SMOOTH 3/4 WALK QA VERIFICATION")
    print("=" * 112)
    print(f"{'Sprite':20s} {'Size':9s} {'Empty':5s} {'Chr':4s} {'Isl':3s} {'FootSp':6s} {'HeadX':6s} {'HalfLeg':8s} {'HalfFull':8s} {'TorsoRet':8s} {'AdjMin':6s} {'Status'}")
    print("-" * 112)

    all_char_data: Dict[str, Tuple[List[Image.Image], List[Dict[str, Any]], Dict[str, Any]]] = {}

    for spec in CHAR_SPECS:
        name = spec["name"]
        fw, fh, foot_y = SIZE_PROFILES[spec["size_class"]]
        p = SPR_DIR / f"{name}.png"
        head_im = load_head_sheet(name)
        old_vram_total += (head_im.width * head_im.height * 4) / (1024 * 1024)
        # Estimate HEAD disk size via git show
        try:
            old_bytes = subprocess.run(["git", "show", f"HEAD:public/assets/sprites/{name}.png"], cwd=str(REPO_ROOT), check=True, capture_output=True).stdout
            old_disk_total += len(old_bytes)
        except Exception:
            pass

        im = Image.open(p).convert("RGBA")
        new_vram_total += (im.width * im.height * 4) / (1024 * 1024)
        new_disk_total += p.stat().st_size

        expected_size = (fw * 4, fh * 4)
        frames = slice_grid(im, fw, fh)
        scans = [scan_frame_qa(fr) for fr in frames]
        empty_cnt = sum(1 for s in scans if s["empty"])
        chroma_cnt = sum(s["chroma"] for s in scans)
        island_cnt = sum(s["islands"] for s in scans)

        walk_slots = BOSS_WALK_SLOTS if spec["kind"] == "boss" else ENEMY_WALK_SLOTS
        w_scans = [scans[i] for i in walk_slots if i < len(scans) and not scans[i]["empty"]]

        foot_ys = [s["max_y"] for s in w_scans]
        foot_spread = (max(foot_ys) - min(foot_ys)) if foot_ys else 99
        hxs = []
        for idx in walk_slots:
            if idx < len(frames) and not scans[idx]["empty"]:
                bb = frames[idx].getbbox()
                hxs.append(bb[0] + measure_head_x_cropped(frames[idx].crop(bb), spec["head_mode"]))
        head_x_rng = (max(hxs) - min(hxs)) if hxs else 99.0

        half_leg_ious = [
            set_iou(scans[walk_slots[k]]["leg_mask"], scans[walk_slots[k + 4]]["leg_mask"])
            for k in range(4)
            if walk_slots[k + 4] < len(scans) and not scans[walk_slots[k]]["empty"] and not scans[walk_slots[k + 4]]["empty"]
        ]
        half_full_ious = [
            set_iou(scans[walk_slots[k]]["full_mask"], scans[walk_slots[k + 4]]["full_mask"])
            for k in range(4)
            if walk_slots[k + 4] < len(scans) and not scans[walk_slots[k]]["empty"] and not scans[walk_slots[k + 4]]["empty"]
        ]
        adj_full_ious = [
            set_iou(scans[walk_slots[k]]["full_mask"], scans[walk_slots[(k + 1) % 8]]["full_mask"])
            for k in range(8)
            if walk_slots[(k + 1) % 8] < len(scans) and not scans[walk_slots[k]]["empty"] and not scans[walk_slots[(k + 1) % 8]]["empty"]
        ]

        half_leg_avg = (sum(half_leg_ious) / len(half_leg_ious)) if half_leg_ious else 1.0
        half_leg_max = max(half_leg_ious) if half_leg_ious else 1.0
        half_full_max = max(half_full_ious) if half_full_ious else 1.0
        adj_min = min(adj_full_ious) if adj_full_ious else 0.0

        idle_tw = scans[0]["torso_w"] if not scans[0]["empty"] else 1.0
        walk_tw_avg = (sum(s["torso_w"] for s in w_scans) / len(w_scans)) if w_scans else 0.0
        torso_ret = walk_tw_avg / max(1.0, idle_tw)

        char_fails: List[str] = []
        if im.size != expected_size:
            char_fails.append(f"size {im.size}!={expected_size}")
        if empty_cnt > 0:
            char_fails.append(f"empty={empty_cnt}")
        if chroma_cnt > 0:
            char_fails.append(f"chroma={chroma_cnt}")
        if island_cnt > 0:
            char_fails.append(f"islands={island_cnt}")
        if foot_spread > 1:
            char_fails.append(f"footSpread={foot_spread}>1")
        min_ret = 0.85 if spec["kind"] == "boss" else 0.84
        if torso_ret < min_ret:
            char_fails.append(f"torsoRet={torso_ret:.3f}<{min_ret}")
        if not spec["floating"] and half_leg_avg > 0.65:
            char_fails.append(f"halfLegIoU={half_leg_avg:.3f}>0.65")

        status = "PASS" if not char_fails else "FAIL: " + ", ".join(char_fails)
        if char_fails:
            failures.append(f"{name}: {', '.join(char_fails)}")

        print(
            f"{name:20s} {im.width:3d}x{im.height:<4d}  {empty_cnt:3d}  {chroma_cnt:4d} {island_cnt:3d} "
            f"{foot_spread:4d}px {head_x_rng:5.2f}  {half_leg_avg:.3f}({half_leg_max:.2f}) "
            f"{half_full_max:7.3f}  {torso_ret:7.3f}  {adj_min:5.3f}  {status}"
        )
        rec = {
            "name": name,
            "size": f"{im.width}x{im.height}",
            "disk_kb": round(p.stat().st_size / 1024.0, 1),
            "empty": empty_cnt,
            "chroma": chroma_cnt,
            "islands": island_cnt,
            "foot_spread": foot_spread,
            "head_x_range": round(head_x_rng, 2),
            "half_leg_iou_avg": round(half_leg_avg, 3),
            "half_leg_iou_max": round(half_leg_max, 3),
            "half_leg_pairs": [round(v, 3) for v in half_leg_ious],
            "half_full_iou_max": round(half_full_max, 3),
            "torso_ret": round(torso_ret, 3),
            "adj_full_min": round(adj_min, 3),
            "floating": spec["floating"],
            "pass": not char_fails,
        }
        report.append(rec)
        all_char_data[name] = (frames, scans, rec)

    # Verify all 3 Bikers
    print("-" * 112)
    biker_data: Dict[str, Tuple[List[Image.Image], List[Dict[str, Any]], Dict[str, Any]]] = {}
    for bname in BIKER_NAMES:
        fw, fh, foot_y = SIZE_PROFILES["biker"]
        p = SPR_DIR / f"{bname}.png"
        head_im = load_head_sheet(bname)
        old_vram_total += (head_im.width * head_im.height * 4) / (1024 * 1024)
        try:
            old_bytes = subprocess.run(["git", "show", f"HEAD:public/assets/sprites/{bname}.png"], cwd=str(REPO_ROOT), check=True, capture_output=True).stdout
            old_disk_total += len(old_bytes)
        except Exception:
            pass

        im = Image.open(p).convert("RGBA")
        new_vram_total += (im.width * im.height * 4) / (1024 * 1024)
        new_disk_total += p.stat().st_size
        frames = slice_grid(im, fw, fh)
        scans = [scan_frame_qa(fr) for fr in frames]
        empty_cnt = sum(1 for s in scans if s["empty"])
        chroma_cnt = sum(s["chroma"] for s in scans)
        island_cnt = sum(s["islands"] for s in scans)

        ride_scans = scans[:4]
        foot_ys = [s["max_y"] for s in ride_scans if not s["empty"]]
        foot_spread = (max(foot_ys) - min(foot_ys)) if foot_ys else 99
        top_ys = [s["min_y"] for s in ride_scans if not s["empty"]]
        top_pop = (max(top_ys) - min(top_ys)) if top_ys else 99
        hxs = []
        for idx in range(4):
            if idx < len(frames) and not scans[idx]["empty"]:
                bb = frames[idx].getbbox()
                hxs.append(bb[0] + measure_head_x_cropped(frames[idx].crop(bb), "skull_top"))
        head_x_rng = (max(hxs) - min(hxs)) if hxs else 99.0

        bfails: List[str] = []
        if im.size != (864, 120):
            bfails.append(f"size {im.size}!=(864,120)")
        if empty_cnt > 0:
            bfails.append(f"empty={empty_cnt}")
        if chroma_cnt > 0:
            bfails.append(f"chroma={chroma_cnt}")
        if island_cnt > 0:
            bfails.append(f"islands={island_cnt}")
        if foot_spread > 1:
            bfails.append(f"footSpread={foot_spread}>1")
        if bname in ("biker-glasgow", "biker-berlin") and top_pop > 1:
            bfails.append(f"topPop={top_pop}>1px")
        if bname == "biker-fantasy" and head_x_rng > 1.5:
            bfails.append(f"headX={head_x_rng:.2f}>1.5px")

        status = "PASS" if not bfails else "FAIL: " + ", ".join(bfails)
        if bfails:
            failures.append(f"{bname}: {', '.join(bfails)}")
        print(
            f"{bname:20s} {im.width:3d}x{im.height:<4d}  {empty_cnt:3d}  {chroma_cnt:4d} {island_cnt:3d} "
            f"{foot_spread:4d}px {head_x_rng:5.2f}  topPop={top_pop}px                      {status}"
        )
        rec = {
            "name": bname,
            "size": f"{im.width}x{im.height}",
            "disk_kb": round(p.stat().st_size / 1024.0, 1),
            "empty": empty_cnt,
            "chroma": chroma_cnt,
            "islands": island_cnt,
            "foot_spread": foot_spread,
            "top_pop": top_pop,
            "head_x_range": round(head_x_rng, 2),
            "pass": not bfails,
        }
        report.append(rec)
        biker_data[bname] = (frames, scans, rec)

    vram_delta = new_vram_total - old_vram_total
    disk_delta_kb = (new_disk_total - old_disk_total) / 1024.0
    print("=" * 112)
    print(f"TOTAL VRAM: {old_vram_total:.3f} MB -> {new_vram_total:.3f} MB (delta = +{vram_delta:.3f} MB, budget <= +5.000 MB)")
    print(f"TOTAL DISK: {old_disk_total/1024:.1f} KB -> {new_disk_total/1024:.1f} KB (delta = +{disk_delta_kb:.1f} KB)")
    if vram_delta > 5.0:
        failures.append(f"VRAM delta +{vram_delta:.3f}MB > +5.0MB")

    (QA_DIR / "qa_metrics.json").write_text(json.dumps({
        "vram_old_mb": round(old_vram_total, 3),
        "vram_new_mb": round(new_vram_total, 3),
        "vram_delta_mb": round(vram_delta, 3),
        "disk_old_kb": round(old_disk_total / 1024.0, 1),
        "disk_new_kb": round(new_disk_total / 1024.0, 1),
        "disk_delta_kb": round(disk_delta_kb, 1),
        "items": report,
        "failures": failures,
    }, indent=2))

    # Render 2x Visual Contact Sheets!
    if render_sheets:
        # 1. Bosses contact sheets (2 groups: 3 bosses + 2 bosses, each showing Idle + Idle2 + 8-frame walk strip!)
        boss_specs = [s for s in CHAR_SPECS if s["kind"] == "boss"]
        for g_idx, subset in enumerate([boss_specs[:3], boss_specs[3:]]):
            scale = 2
            pad = 6
            hdr = 24
            cw = max(SIZE_PROFILES[s["size_class"]][0] for s in subset) * scale
            ch = max(SIZE_PROFILES[s["size_class"]][1] for s in subset) * scale
            cols = 10  # 0:idle, 3:idle2, W0..W7 ([8,9,10,11,12,13,1,2])
            canvas = Image.new("RGB", (cols * cw + (cols + 1) * pad, len(subset) * (ch + hdr + pad) + pad), (14, 15, 24))
            dr = ImageDraw.Draw(canvas)
            for r, spec in enumerate(subset):
                name = spec["name"]
                fw, fh, fy = SIZE_PROFILES[spec["size_class"]]
                frames, scans, rec = all_char_data[name]
                ref_top = scans[0]["min_y"] if not scans[0]["empty"] else 20
                y0 = pad + r * (ch + hdr + pad)
                dr.text(
                    (pad, y0 + 2),
                    f"{name.upper()} ({fw}x{fh}, 16f) | halfLegIoU={rec['half_leg_iou_avg']:.3f} (max={rec['half_leg_iou_max']:.2f}) | "
                    f"torsoRet={rec['torso_ret']:.3f} | footSp={rec['foot_spread']}px | headX={rec['head_x_range']}px | chr={rec['chroma']} isl={rec['islands']}",
                    fill=(255, 212, 92),
                    font=font_md,
                )
                order = [(0, "0:idle"), (3, "3:idle2")] + [(slot, f"W{k}(f{slot})") for k, slot in enumerate(BOSS_WALK_SLOTS)]
                for c, (fi, lbl) in enumerate(order):
                    if fi < len(frames):
                        m = scans[fi]
                        flbl = f"{lbl} h={m.get('bh',0)} fs={m.get('foot_span',0)}"
                        draw_qa_cell(canvas, dr, frames[fi], pad + c * (cw + pad), y0 + hdr, scale, flbl, fy, ref_top, font_sm)
            canvas.save(QA_DIR / f"qa_bosses_2x_p{g_idx + 1}.png")

        # 2. Enemies + Miniboss contact sheets (3 groups of 3, showing 0:idle, 1:idle2, 2:guard, 3:alt + 8 walk frames 8..15!)
        enemy_specs = [s for s in CHAR_SPECS if s["kind"] == "enemy"]
        for g_idx in range(3):
            subset = enemy_specs[g_idx * 3 : (g_idx + 1) * 3]
            scale = 2
            pad = 6
            hdr = 24
            cw = max(SIZE_PROFILES[s["size_class"]][0] for s in subset) * scale
            ch = max(SIZE_PROFILES[s["size_class"]][1] for s in subset) * scale
            cols = 12  # 0, 1, 2, 3, 8..15
            canvas = Image.new("RGB", (cols * cw + (cols + 1) * pad, len(subset) * (ch + hdr + pad) + pad), (14, 15, 24))
            dr = ImageDraw.Draw(canvas)
            for r, spec in enumerate(subset):
                name = spec["name"]
                fw, fh, fy = SIZE_PROFILES[spec["size_class"]]
                frames, scans, rec = all_char_data[name]
                ref_top = scans[0]["min_y"] if not scans[0]["empty"] else 20
                y0 = pad + r * (ch + hdr + pad)
                dr.text(
                    (pad, y0 + 2),
                    f"{name.upper()} ({fw}x{fh}, 16f) | halfLegIoU={rec['half_leg_iou_avg']:.3f} (max={rec['half_leg_iou_max']:.2f}) | "
                    f"torsoRet={rec['torso_ret']:.3f} | footSp={rec['foot_spread']}px | headX={rec['head_x_range']}px | chr={rec['chroma']} isl={rec['islands']}",
                    fill=(140, 230, 255),
                    font=font_md,
                )
                order = [(0, "0:idle"), (1, "1:idle2"), (2, "2:guard"), (3, "3:alt")] + [(8 + k, f"W{k}(f{8+k})") for k in range(8)]
                for c, (fi, lbl) in enumerate(order):
                    if fi < len(frames):
                        m = scans[fi]
                        flbl = f"{lbl} h={m.get('bh',0)} fs={m.get('foot_span',0)}"
                        draw_qa_cell(canvas, dr, frames[fi], pad + c * (cw + pad), y0 + hdr, scale, flbl, fy, ref_top, font_sm)
            canvas.save(QA_DIR / f"qa_enemies_2x_g{g_idx + 1}.png")

        # 3. Bikers contact sheet (3 rows x 6 cols at 2x zoom!)
        scale = 2
        pad = 6
        hdr = 24
        cw, ch = 144 * scale, 120 * scale
        canvas = Image.new("RGB", (6 * cw + 7 * pad, 3 * (ch + hdr + pad) + pad), (14, 15, 24))
        dr = ImageDraw.Draw(canvas)
        b_lbls = ["0:ride0", "1:ride1", "2:ride2", "3:ride3", "4:brake", "5:skid"]
        for r, bname in enumerate(BIKER_NAMES):
            frames, scans, rec = biker_data[bname]
            ref_top = scans[0]["min_y"] if not scans[0]["empty"] else 24
            y0 = pad + r * (ch + hdr + pad)
            dr.text(
                (pad, y0 + 2),
                f"{bname.upper()} (144x120, 6f) | topPop={rec['top_pop']}px | headX={rec['head_x_range']}px | footSp={rec['foot_spread']}px | chr={rec['chroma']} isl={rec['islands']}",
                fill=(180, 255, 160),
                font=font_md,
            )
            for c in range(min(6, len(frames))):
                m = scans[c]
                flbl = f"{b_lbls[c]} h={m.get('bh',0)} ty={m.get('min_y',0)}"
                draw_qa_cell(canvas, dr, frames[c], pad + c * (cw + pad), y0 + hdr, scale, flbl, 114, ref_top, font_sm)
        canvas.save(QA_DIR / "qa_bikers_2x.png")
        print(f"Wrote 2x visual QA sheets into {QA_DIR}/")

    if failures:
        print("\nFAILURES:")
        for f in failures:
            print(f"  - {f}")
        return 1
    print("\nALL 17 SPRITESHEETS PASSED EVERY HARD QA GATE!")
    return 0


def make_all_guides(targets: Optional[Sequence[str]] = None) -> None:
    GUIDES_DIR.mkdir(parents=True, exist_ok=True)
    REFS_DIR.mkdir(parents=True, exist_ok=True)
    want = set(targets) if targets else None
    for spec in CHAR_SPECS:
        name = spec["name"]
        if want and name not in want:
            continue
        guide_img = build_walk8_guide(spec)
        gp = GUIDES_DIR / f"guide_{name}_walk8.png"
        guide_img.save(gp)
        rp = build_reference_card(spec)
        print(f"Wrote {gp.name:34s} + {rp.name}")

    if not want or "biker-fantasy" in want:
        bg = build_boar_gallop4_guide()
        gp = GUIDES_DIR / "guide_biker-fantasy_gallop4.png"
        bg.save(gp)
        rp = build_biker_fantasy_ref_card()
        print(f"Wrote {gp.name:34s} + {rp.name}")


def main() -> int:
    ap = argparse.ArgumentParser(description="Wave 6B-1 Enemy, Boss & Biker Smooth 3/4 Walk Pipeline")
    ap.add_argument("--make-guides", action="store_true", help="Generate 3/4 pose guides & canonical ref cards")
    ap.add_argument("--extract", action="store_true", help="Extract & build upgraded sprite sheets")
    ap.add_argument("--verify", action="store_true", help="Verify all 17 sheets & render 2x QA contact sheets")
    ap.add_argument("--targets", nargs="*", help="Optional subset of character/biker names")
    args = ap.parse_args()

    if args.make_guides:
        make_all_guides(args.targets)

    if args.extract:
        want = set(args.targets) if args.targets else None
        for spec in CHAR_SPECS:
            if want and spec["name"] not in want:
                continue
            extract_character(spec)
        for bname in BIKER_NAMES:
            if want and bname not in want:
                continue
            extract_biker(bname)

    if args.verify:
        return verify_all(render_sheets=True)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
