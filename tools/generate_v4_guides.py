#!/usr/bin/env python3
"""
Streets of Grump v4 — Upright Volumetric Pose-Guide Generator (Pilot: Danny 100f, Baki 48f, Corner 24f).

Fixes user feedback across all sheets:
  - Upright, natural walk posture (spine_lean 2.0-4.0 deg, NOT 9-20 deg forward hunch!)
  - Relaxed bent-elbow natural arm swing by sides (NO stiff outstretched zombie arms!)
  - Athletic upright sprint (spine_lean 10.5 deg, NOT 22 deg dive!)
  - Full expanded frame counts:
      * Danny (`hero-danny`): 11 sheets covering all 100 slots 0..99 (10x10 of 120x120 = 1200x1200)
        including real 3-frame collar-clinch grapple [88,89,90] & clean #60 throw windup
      * Baki  (`boss-baki`):  5 sheets covering all 48 slots 0..47 (8x6 of 144x144 = 1152x864)
      * Corner (`enemy-corner`): 3 sheets covering all 24 slots 0..23 (6x4 of 120x120 = 720x480)
  - Emits exact guide joint telemetry (`sockets_danny_v4.json`) and `manifest.json`
    so `tools/sprite_pipeline_v4.py` extracts deterministically.
"""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
import sys
from typing import Any, Dict, List, Tuple

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from generate_pose_guides import (
    AFRO_FILL,
    AFRO_OUTLINE,
    CLOTH_FILL,
    CLOTH_OUTLINE,
    FAR_FILL,
    FAR_OUTLINE,
    HEAD_FILL,
    NEAR_FILL,
    NEAR_OUTLINE,
    STERNUM_GOLD,
    TORSO_FILL,
    TORSO_OUTLINE,
    _record_cell_joint,
    _tri_wave,
    build_grid_canvas,
    draw_capsule,
    draw_mannequin_3q,
)
from palette_lock import build_master_reference_card

REPO_ROOT = SCRIPT_DIR.parent
SPR_DIR = REPO_ROOT / "public/assets/sprites"
DEFAULT_OUT = Path(
    "/Users/szymon/.t3/userdata/providers/antigravity/ac0a3dfd6dddb20962cecff6ee5fe65e19d3923be20e52c5ab52ff877f7e4c32/antigravity-acp/brain/ec0c8674-1846-47dc-a326-d475eecccdba/scratch/v4_guides"
)


def _render_sheet(
    cols: int,
    rows: int,
    hero_key: str,
    poses: List[Tuple[int, str, Dict[str, Any]]],
    scale: float,
    out_path: Path,
    cx_frac: float = 0.50,
    gy_frac: float = 0.89,
):
    img, draw, cw, ch = build_grid_canvas(cols, rows)
    joints: List[Dict[str, Any]] = []
    for idx, (slot, label, pose) in enumerate(poses):
        c, r = idx % cols, idx // cols
        cx = (c + cx_frac) * cw
        gy = int((r + gy_frac) * ch)
        j = draw_mannequin_3q(draw, hero_key, cx, gy, scale, pose)
        joints.append(_record_cell_joint(idx, slot, label, j, c, r, cw, ch))
    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path, format="PNG")
    return joints


def _upright_walk_poses(
    slots: List[int],
    label_prefix: str,
    spine_lean: float,
    arm_amp: float = 24.0,
    elbow_base: float = 48.0,
    stride_amp: float = 19.5,
) -> List[Tuple[int, str, Dict[str, Any]]]:
    n = len(slots)
    kf_pts = [8.0, 20.0, 12.0, 12.0, 22.0, 42.0, 52.0, 46.0, 36.0, 18.0]
    ft_pts = [-10.0, 0.0, 0.0, 8.0, 16.0, 24.0, 20.0, 12.0, 4.0, -4.0]

    def _sample(tbl: List[float], deg: float) -> float:
        pos = ((deg % 360.0) / 360.0) * len(tbl)
        i0 = int(pos) % len(tbl)
        i1 = (i0 + 1) % len(tbl)
        t = pos - math.floor(pos)
        return tbl[i0] * (1.0 - t) + tbl[i1] * t

    out: List[Tuple[int, str, Dict[str, Any]]] = []
    for i, slot in enumerate(slots):
        deg_near = (i * (360.0 / n)) % 360.0
        deg_far = (deg_near + 180.0) % 360.0
        wn = 0.72 * _tri_wave(deg_near) + 0.28 * math.cos(math.radians(deg_near))
        wf = 0.72 * _tri_wave(deg_far) + 0.28 * math.cos(math.radians(deg_far))
        nth = 2.0 + stride_amp * wn
        nsh = nth - _sample(kf_pts, deg_near)
        nft = _sample(ft_pts, deg_near)
        fth = -1.0 + stride_amp * wf
        fsh = fth - _sample(kf_pts, deg_far)
        fft = _sample(ft_pts, deg_far)

        # Relaxed natural bent-elbow counter-swing extending clearly BACK behind hip!
        w_arm = math.cos(math.radians(deg_near - 32.0))
        w_farm = math.cos(math.radians(deg_near - 42.0))
        near_u = -8.0 - 28.0 * w_arm
        near_f = 22.0 - 34.0 * w_farm
        far_u = -2.0 + 26.0 * w_arm
        far_f = 28.0 + 32.0 * w_farm

        ra = math.radians(deg_near)
        out.append((
            slot,
            f"{label_prefix}_{i}",
            dict(
                near_thigh=nth, near_shin=nsh, near_foot=nft,
                far_thigh=fth, far_shin=fsh, far_foot=fft,
                near_uarm=near_u, near_farm=near_f,
                far_uarm=far_u, far_farm=far_f,
                spine_lean=spine_lean + 0.4 * math.sin(2.0 * ra),
                chest_twist=0.45 * w_arm,
                pin_lowest_foot=True,
                cape_phase=(i / float(n)) * math.tau,
                cape_billow=0.98 + 0.05 * math.sin(ra),
                cape_lift=-1.0 + 2.0 * math.cos(ra),
            ),
        ))
    return out


def generate_danny_guides(out_dir: Path) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    hero = "danny"
    sc = 1.12
    pin_idle = ((-34.0, 0.0), (30.0, 0.0))
    pin_aim = ((-38.0, 0.0), (36.0, 0.0))

    # 8-frame upright athletic sprint (spine_lean = 10.5 deg, NOT 22 deg hunched dive!)
    sprint_slots = [34, 35, 66, 36, 37, 38, 67, 39]
    sprint_poses: List[Tuple[int, str, Dict[str, Any]]] = []
    for i, slot in enumerate(sprint_slots):
        deg = (i * 45.0) % 360.0
        rad = math.radians(deg)
        w = math.cos(rad)
        nth = 10.0 + 34.0 * w
        nsh = nth - (20.0 + 38.0 * max(0.0, -math.sin(rad - 0.3)))
        fth = 10.0 - 34.0 * w
        fsh = fth - (20.0 + 38.0 * max(0.0, math.sin(rad - 0.3)))
        air = max(0.0, abs(math.sin(rad)) - 0.55) * 9.0
        sprint_poses.append((
            slot, f"sprint_{i}",
            dict(
                near_thigh=nth, near_shin=nsh, near_foot=-4.0 + 18.0 * max(0.0, -w),
                far_thigh=fth, far_shin=fsh, far_foot=-4.0 + 18.0 * max(0.0, w),
                near_uarm=-36.0 * w, near_farm=74.0 - 40.0 * w,
                far_uarm=36.0 * w, far_farm=74.0 + 40.0 * w,
                spine_lean=10.5, chest_twist=0.45 * w, air_y_offset=air,
                cape_phase=(i / 8.0) * math.tau, cape_billow=1.32, cape_lift=-16.0,
            ),
        ))

    sheets_spec = [
        ("guide_danny_s01_walk", 5, 2, _upright_walk_poses(
            [0, 1, 2, 3, 4, 5, 6, 7, 29, 30], "walk", spine_lean=2.0
        ), sc, "10-frame UPRIGHT 3/4 walk cycle (straight spine, relaxed bent elbows swinging naturally at sides)"),
        ("guide_danny_s02_sprint", 4, 2, sprint_poses, 1.10, "8-frame athletic run cycle (slight upright 10-deg forward lean, NOT hunched over, locked head height)"),
        ("guide_danny_s03_idle_dodge", 4, 2, [
            (8, "idle_0", dict(pin_feet_ik=pin_idle, hip_dy=0.0, near_uarm=-6, near_farm=84, far_uarm=26, far_farm=108, spine_lean=2.0, chest_twist=0.30, cape_phase=0.0, cape_billow=0.92, cape_lift=0.0)),
            (9, "idle_1", dict(pin_feet_ik=pin_idle, hip_dy=-1.5, near_uarm=-8, near_farm=88, far_uarm=28, far_farm=112, spine_lean=1.5, chest_twist=0.31, cape_phase=1.0, cape_billow=0.98, cape_lift=-2.0)),
            (64, "idle_2", dict(pin_feet_ik=pin_idle, hip_dy=-3.0, near_uarm=-9, near_farm=92, far_uarm=30, far_farm=116, spine_lean=1.2, chest_twist=0.30, cape_phase=2.1, cape_billow=1.04, cape_lift=-4.0)),
            (10, "idle_3", dict(pin_feet_ik=pin_idle, hip_dy=-2.0, near_uarm=-7, near_farm=90, far_uarm=29, far_farm=114, spine_lean=1.8, chest_twist=0.29, cape_phase=3.2, cape_billow=1.02, cape_lift=-3.0)),
            (65, "idle_4", dict(pin_feet_ik=pin_idle, hip_dy=0.5, near_uarm=-5, near_farm=84, far_uarm=26, far_farm=108, spine_lean=2.2, chest_twist=0.30, cape_phase=4.4, cape_billow=0.95, cape_lift=-1.0)),
            (31, "idle_5", dict(pin_feet_ik=pin_idle, hip_dy=1.5, near_uarm=-4, near_farm=80, far_uarm=24, far_farm=104, spine_lean=2.5, chest_twist=0.31, cape_phase=5.3, cape_billow=0.93, cape_lift=0.0)),
            (40, "dodge_0", dict(near_thigh=52, near_shin=-30, far_thigh=-18, far_shin=-68, near_uarm=44, near_farm=96, far_uarm=30, far_farm=82, spine_lean=34.0, chest_twist=0.38, cape_phase=0.5, cape_billow=1.25, cape_lift=-22.0)),
            (68, "dodge_1", dict(tuck_roll=True, roll_h=94, roll_rot=15.0, cape_phase=1.3)),
        ], 1.12, "6-frame feet-pinned breathing idle + dodge launch & dive start"),
        ("guide_danny_s04_dodge_jump", 4, 2, [
            (41, "dodge_2", dict(tuck_roll=True, roll_h=92, roll_rot=110.0, cape_phase=2.1)),
            (69, "dodge_3", dict(tuck_roll=True, roll_h=92, roll_rot=225.0, cape_phase=2.9)),
            (42, "dodge_4", dict(near_thigh=68, near_shin=-10, far_thigh=-40, far_shin=-78, near_uarm=24, near_farm=58, far_uarm=-26, far_farm=12, spine_lean=26.0, chest_twist=-0.25, cape_phase=3.7, cape_billow=1.28, cape_lift=-18.0)),
            (43, "dodge_5", dict(near_thigh=34, near_shin=-8, far_thigh=-20, far_shin=-32, near_uarm=-10, near_farm=78, far_uarm=24, far_farm=96, spine_lean=10.0, chest_twist=0.22, cape_phase=4.8, cape_billow=1.10, cape_lift=-8.0)),
            (32, "jump_0", dict(near_thigh=-24, near_shin=-42, far_thigh=48, far_shin=-18, near_uarm=-32, near_farm=28, far_uarm=18, far_farm=76, spine_lean=10.0, chest_twist=0.30, cape_phase=0.4, cape_billow=1.02, cape_lift=4.0)),
            (11, "jump_1", dict(near_thigh=64, near_shin=-24, near_foot=16, far_thigh=-10, far_shin=-20, far_foot=24, near_uarm=-18, near_farm=84, far_uarm=40, far_farm=132, spine_lean=4.0, chest_twist=0.40, air_y_offset=18.0, cape_phase=1.8, cape_billow=1.10, cape_lift=22.0)),
            (70, "jump_2", dict(near_thigh=58, near_shin=-40, near_foot=20, far_thigh=18, far_shin=-46, far_foot=24, near_uarm=-24, near_farm=78, far_uarm=42, far_farm=122, spine_lean=6.0, chest_twist=0.35, air_y_offset=24.0, cape_phase=2.5, cape_billow=1.22, cape_lift=6.0)),
            (33, "jump_3", dict(near_thigh=54, near_shin=-48, near_foot=22, far_thigh=34, far_shin=-64, far_foot=26, near_uarm=-28, near_farm=72, far_uarm=38, far_farm=114, spine_lean=6.0, chest_twist=0.28, air_y_offset=28.0, cape_phase=3.2, cape_billow=1.32, cape_lift=-16.0)),
        ], 1.10, "4-frame dodge roll completion + 4-frame jump takeoff/rise/apex"),
        ("guide_danny_s05_jump_kick_pickup", 4, 2, [
            (71, "jump_4", dict(near_thigh=34, near_shin=-26, near_foot=18, far_thigh=6, far_shin=-42, far_foot=22, near_uarm=-40, near_farm=10, far_uarm=48, far_farm=98, spine_lean=4.0, chest_twist=0.24, air_y_offset=20.0, cape_phase=4.0, cape_billow=1.38, cape_lift=-36.0)),
            (12, "jump_5", dict(near_thigh=22, near_shin=-10, near_foot=14, far_thigh=-14, far_shin=-34, far_foot=22, near_uarm=-46, near_farm=-18, far_uarm=54, far_farm=90, spine_lean=2.0, chest_twist=0.20, air_y_offset=12.0, cape_phase=4.8, cape_billow=1.42, cape_lift=-50.0)),
            (72, "jkick_0", dict(near_thigh=78, near_shin=-44, near_foot=0, far_thigh=-18, far_shin=-72, near_uarm=-24, near_farm=60, far_uarm=26, far_farm=98, spine_lean=-6.0, chest_twist=0.35, air_y_offset=18.0, cape_phase=1.2, cape_billow=1.22, cape_lift=-10.0)),
            (13, "jkick_1", dict(near_thigh=84, near_shin=82, near_foot=0, far_thigh=-28, far_shin=-90, near_uarm=-30, near_farm=54, far_uarm=38, far_farm=96, spine_lean=-10.0, chest_twist=0.20, air_y_offset=18.0, cape_phase=2.4, cape_billow=1.36, cape_lift=-16.0)),
            (73, "jkick_2", dict(near_thigh=62, near_shin=-24, far_thigh=-16, far_shin=-56, near_uarm=-26, near_farm=40, far_uarm=32, far_farm=86, spine_lean=-2.0, chest_twist=0.25, air_y_offset=14.0, cape_phase=3.6, cape_billow=1.28, cape_lift=-24.0)),
            (74, "pickup_0", dict(near_thigh=38, near_shin=-28, far_thigh=-18, far_shin=-34, near_uarm=32, near_farm=68, far_uarm=24, far_farm=64, spine_lean=18.0, chest_twist=0.20, cape_phase=0.8, cape_billow=1.05, cape_lift=-4.0)),
            (14, "pickup_1", dict(near_thigh=64, near_shin=-20, far_thigh=-28, far_shin=-90, near_uarm=46, near_farm=18, far_uarm=34, far_farm=28, spine_lean=34.0, chest_twist=0.15, cape_phase=1.6, cape_billow=1.10, cape_lift=-8.0)),
            (75, "pickup_2", dict(near_thigh=34, near_shin=-14, far_thigh=-16, far_shin=-26, near_uarm=22, near_farm=78, far_uarm=18, far_farm=82, spine_lean=12.0, chest_twist=0.22, cape_phase=2.6, cape_billow=1.02, cape_lift=-2.0)),
        ], 1.12, "jump descent/fall + 3-frame flying jump kick + 3-frame kneel pickup sequence"),
        ("guide_danny_s06_hurt_ko_vic", 4, 2, [
            (15, "hurt_0", dict(near_thigh=-20, near_shin=-12, far_thigh=24, far_shin=8, near_uarm=-28, near_farm=40, far_uarm=28, far_farm=88, spine_lean=-14.0, chest_twist=0.35, head_tilt=-12.0, cape_phase=0.6, cape_billow=1.18, cape_lift=-8.0)),
            (76, "hurt_1", dict(near_thigh=-28, near_shin=-18, far_thigh=30, far_shin=10, near_uarm=-44, near_farm=22, far_uarm=42, far_farm=102, spine_lean=-22.0, chest_twist=0.45, head_tilt=-16.0, cape_phase=1.6, cape_billow=1.30, cape_lift=-14.0)),
            (52, "hurt_2", dict(near_thigh=-24, near_shin=-16, far_thigh=28, far_shin=6, near_uarm=-36, near_farm=28, far_uarm=34, far_farm=92, spine_lean=-18.0, chest_twist=0.32, head_tilt=-10.0, cape_phase=2.8, cape_billow=1.24, cape_lift=-12.0)),
            (77, "hurt_3", dict(near_thigh=-12, near_shin=-8, far_thigh=18, far_shin=6, near_uarm=-14, near_farm=66, far_uarm=22, far_farm=98, spine_lean=-4.0, chest_twist=0.25, head_tilt=-4.0, cape_phase=3.9, cape_billow=1.08, cape_lift=-4.0)),
            (78, "ko_launch", dict(near_thigh=-24, near_shin=-20, far_thigh=36, far_shin=12, near_uarm=-68, near_farm=-40, far_uarm=58, far_farm=106, spine_lean=-34.0, chest_twist=0.30, head_tilt=-18.0, air_y_offset=20.0, cape_phase=4.6, cape_billow=1.40, cape_lift=-28.0)),
            (79, "ko_fall", dict(near_thigh=-42, near_shin=-24, far_thigh=-14, far_shin=-34, near_uarm=-90, near_farm=-60, far_uarm=82, far_farm=120, spine_lean=-64.0, chest_twist=0.20, air_y_offset=14.0, cape_phase=5.2, cape_billow=1.45, cape_lift=-42.0)),
            (27, "ko_flat", dict(near_thigh=-90, near_shin=-90, far_thigh=-86, far_shin=-92, near_uarm=-88, near_farm=-90, far_uarm=86, far_farm=92, spine_lean=-88.0, chest_twist=0.10, air_y_offset=0.0, cape_phase=0.2, cape_billow=0.55, cape_lift=-112.0)),
            (28, "victory_0", dict(pin_feet_ik=((-30.0, 0.0), (26.0, 0.0)), hip_dy=0.0, near_uarm=-20, near_farm=78, far_uarm=154, far_farm=168, spine_lean=-2.0, chest_twist=0.20, cape_phase=1.0, cape_billow=1.18, cape_lift=-8.0)),
        ], 1.06, "4-frame hurt recoil + 3-frame knockdown launch/fall/flat + victory fist-raise"),
        ("guide_danny_s07_jab_fin", 5, 2, [
            (16, "jab_wind", dict(near_thigh=-24, near_shin=-18, far_thigh=26, far_shin=8, near_uarm=-28, near_farm=56, far_uarm=40, far_farm=114, spine_lean=-2.0, chest_twist=0.72, cape_phase=0.4, cape_billow=1.04, cape_lift=-2.0)),
            (48, "jab1_smear", dict(near_thigh=-22, near_shin=-14, far_thigh=30, far_shin=6, near_uarm=66, near_farm=86, far_uarm=-14, far_farm=66, spine_lean=8.0, chest_twist=-0.38, cape_phase=1.2, cape_billow=1.18, cape_lift=-8.0)),
            (17, "jab1_hit", dict(near_thigh=-24, near_shin=-14, far_thigh=34, far_shin=4, near_uarm=86, near_farm=90, far_uarm=-22, far_farm=52, spine_lean=10.0, chest_twist=-0.65, cape_phase=1.8, cape_billow=1.24, cape_lift=-10.0)),
            (80, "jab1_follow", dict(near_thigh=-20, near_shin=-12, far_thigh=30, far_shin=6, near_uarm=60, near_farm=102, far_uarm=-16, far_farm=62, spine_lean=7.0, chest_twist=-0.42, cape_phase=2.4, cape_billow=1.16, cape_lift=-8.0)),
            (49, "jab_recoil", dict(near_thigh=-18, near_shin=-12, far_thigh=26, far_shin=6, near_uarm=18, near_farm=90, far_uarm=-10, far_farm=70, spine_lean=4.0, chest_twist=-0.20, cape_phase=3.0, cape_billow=1.10, cape_lift=-4.0)),
            (50, "jab2_smear", dict(near_thigh=-26, near_shin=-16, far_thigh=34, far_shin=4, near_uarm=72, near_farm=92, far_uarm=-22, far_farm=46, spine_lean=10.0, chest_twist=-0.55, cape_phase=3.6, cape_billow=1.22, cape_lift=-12.0)),
            (18, "jab2_hit", dict(near_thigh=-28, near_shin=-18, far_thigh=38, far_shin=4, near_uarm=88, near_farm=90, far_uarm=-28, far_farm=42, spine_lean=12.0, chest_twist=-0.76, cape_phase=4.2, cape_billow=1.32, cape_lift=-14.0)),
            (81, "jab2_follow", dict(near_thigh=-22, near_shin=-14, far_thigh=30, far_shin=6, near_uarm=54, near_farm=96, far_uarm=-12, far_farm=66, spine_lean=7.0, chest_twist=-0.38, cape_phase=4.8, cape_billow=1.18, cape_lift=-8.0)),
            (19, "fin_wind", dict(near_thigh=-30, near_shin=-24, far_thigh=34, far_shin=6, near_uarm=-44, near_farm=32, far_uarm=38, far_farm=102, spine_lean=-8.0, chest_twist=0.70, cape_phase=5.4, cape_billow=1.24, cape_lift=-12.0)),
            (44, "fin_chamber", dict(near_thigh=86, near_shin=-22, near_foot=10, far_thigh=-8, far_shin=-10, near_uarm=-26, near_farm=52, far_uarm=32, far_farm=102, spine_lean=-6.0, chest_twist=0.40, cape_phase=0.2, cape_billow=1.26, cape_lift=-18.0)),
        ], 1.12, "5f jab1 combo + 3f jab2 cross combo + 2f roundhouse finisher windup/chamber"),
        ("guide_danny_s08_fin_back_blitz", 5, 2, [
            (82, "fin_drive", dict(hip_dx=10.0, near_thigh=92, near_shin=44, near_foot=0, far_thigh=-12, far_shin=-10, near_uarm=-28, near_farm=48, far_uarm=36, far_farm=98, spine_lean=-12.0, chest_twist=0.15, cape_phase=0.8, cape_billow=1.16, cape_lift=-20.0)),
            (20, "fin_peak", dict(hip_dx=12.0, near_thigh=96, near_shin=96, near_foot=0, far_thigh=-16, far_shin=-10, near_uarm=-36, near_farm=36, far_uarm=42, far_farm=94, spine_lean=-18.0, chest_twist=-0.10, cape_phase=1.6, cape_billow=1.18, cape_lift=-24.0)),
            (83, "fin_retract", dict(near_thigh=72, near_shin=-14, near_foot=10, far_thigh=-14, far_shin=-12, near_uarm=-22, near_farm=56, far_uarm=30, far_farm=90, spine_lean=-4.0, chest_twist=0.10, cape_phase=2.4, cape_billow=1.14, cape_lift=-16.0)),
            (45, "fin_plant", dict(near_thigh=34, near_shin=-8, far_thigh=-24, far_shin=-28, near_uarm=-18, near_farm=54, far_uarm=32, far_farm=88, spine_lean=6.0, chest_twist=-0.18, cape_phase=3.2, cape_billow=1.08, cape_lift=-10.0)),
            (84, "back_wind", dict(near_thigh=-20, near_shin=-12, far_thigh=26, far_shin=8, near_uarm=24, near_farm=86, far_uarm=-16, far_farm=66, spine_lean=4.0, chest_twist=-0.45, look_back=True, cape_phase=3.8, cape_billow=1.08, cape_lift=-6.0)),
            (51, "back_hit", dict(near_thigh=-24, near_shin=-12, far_thigh=32, far_shin=10, near_uarm=-84, near_farm=-48, far_uarm=26, far_farm=92, spine_lean=-10.0, chest_twist=0.80, look_back=True, cape_phase=4.4, cape_billow=1.18, cape_lift=-12.0)),
            (85, "back_rec", dict(near_thigh=-16, near_shin=-10, far_thigh=24, far_shin=8, near_uarm=-44, near_farm=28, far_uarm=22, far_farm=88, spine_lean=-2.0, chest_twist=0.45, look_back=True, cape_phase=5.0, cape_billow=1.08, cape_lift=-6.0)),
            (86, "blitz_launch", dict(near_thigh=52, near_shin=-18, far_thigh=-26, far_shin=-56, near_uarm=42, near_farm=92, far_uarm=-30, far_farm=28, spine_lean=16.0, chest_twist=-0.42, cape_phase=5.6, cape_billow=1.22, cape_lift=-22.0)),
            (21, "blitz_peak", dict(near_thigh=62, near_shin=-8, far_thigh=-34, far_shin=-64, near_uarm=78, near_farm=92, far_uarm=-44, far_farm=18, spine_lean=18.0, chest_twist=-0.70, air_y_offset=8.0, cape_phase=0.4, cape_billow=1.28, cape_lift=-26.0)),
            (87, "blitz_skid", dict(near_thigh=44, near_shin=-6, far_thigh=-28, far_shin=-34, near_uarm=46, near_farm=78, far_uarm=-24, far_farm=34, spine_lean=10.0, chest_twist=-0.38, cape_phase=1.2, cape_billow=1.18, cape_lift=-14.0)),
        ], 1.04, "4f finisher completion + 3f spinning back-attack + 3f flying blitz dash"),
        ("guide_danny_s09_grapple_throw_spec", 5, 2, [
            (88, "grap_reach", dict(pin_feet_ik=((-34.0, 0.0), (30.0, 0.0)), hip_dy=2.0, near_uarm=62, near_farm=90, far_uarm=70, far_farm=94, spine_lean=6.0, chest_twist=-0.25, cape_phase=0.3, cape_billow=1.00, cape_lift=-2.0)),
            (89, "grap_hold", dict(pin_feet_ik=((-36.0, 0.0), (34.0, 0.0)), hip_dy=4.0, near_uarm=48, near_farm=88, far_uarm=56, far_farm=92, spine_lean=8.0, chest_twist=-0.20, cape_phase=1.2, cape_billow=1.04, cape_lift=-4.0)),
            (90, "grap_knee", dict(near_thigh=86, near_shin=-12, far_thigh=-10, far_shin=-12, near_uarm=52, near_farm=84, far_uarm=60, far_farm=88, spine_lean=10.0, chest_twist=-0.25, cape_phase=2.0, cape_billow=1.18, cape_lift=-10.0)),
            (91, "throw_lift", dict(near_thigh=-24, near_shin=-24, far_thigh=32, far_shin=8, near_uarm=120, near_farm=140, far_uarm=114, far_farm=136, spine_lean=-6.0, chest_twist=0.18, cape_phase=2.8, cape_billow=1.20, cape_lift=-10.0)),
            (26, "throw_heave", dict(hip_dx=-18.0, near_thigh=-28, near_shin=-24, far_thigh=38, far_shin=6, near_uarm=76, near_farm=90, far_uarm=60, far_farm=84, spine_lean=16.0, chest_twist=-0.62, cape_phase=3.6, cape_billow=1.32, cape_lift=-16.0)),
            (54, "throw_follow", dict(near_thigh=-28, near_shin=-22, far_thigh=36, far_shin=6, near_uarm=54, near_farm=68, far_uarm=-28, far_farm=20, spine_lean=14.0, chest_twist=-0.72, cape_phase=4.4, cape_billow=1.32, cape_lift=-14.0)),
            (24, "spdef_0", dict(near_thigh=-18, near_shin=-10, far_thigh=24, far_shin=6, near_uarm=-76, near_farm=-86, far_uarm=76, far_farm=86, spine_lean=0.0, chest_twist=0.10, spin_wrap=True, cape_phase=0.6)),
            (92, "spdef_1", dict(near_thigh=14, near_shin=-10, far_thigh=-16, far_shin=-18, near_uarm=-62, near_farm=-84, far_uarm=64, far_farm=88, spine_lean=-2.0, chest_twist=-0.45, spin_wrap=True, cape_phase=2.2)),
            (47, "spdef_2", dict(near_thigh=16, near_shin=-14, far_thigh=-18, far_shin=-24, near_uarm=-72, near_farm=-86, far_uarm=74, far_farm=92, spine_lean=0.0, chest_twist=-0.85, spin_wrap=True, cape_phase=3.8)),
            (93, "spdef_3", dict(near_thigh=-12, near_shin=-10, far_thigh=18, far_shin=6, near_uarm=-44, near_farm=-26, far_uarm=52, far_farm=82, spine_lean=2.0, chest_twist=0.35, spin_wrap=True, cape_phase=5.2)),
        ], 1.12, "REAL 3-frame collar-clinch grapple (hands gripping forward at chest!) + knee + 3f throw + 4f spinning cape special"),
        ("guide_danny_s10_spec_vic_wpn1", 5, 2, [
            (94, "spoff_wind", dict(near_thigh=-24, near_shin=-18, far_thigh=28, far_shin=8, near_uarm=-28, near_farm=42, far_uarm=-22, far_farm=46, spine_lean=-6.0, chest_twist=0.45, cape_phase=0.4, cape_billow=1.18, cape_lift=-10.0)),
            (25, "spoff_cast", dict(near_thigh=-28, near_shin=-18, far_thigh=38, far_shin=6, near_uarm=82, near_farm=92, far_uarm=74, far_farm=88, spine_lean=10.0, chest_twist=-0.50, cape_phase=1.6, cape_billow=1.40, cape_lift=-18.0)),
            (53, "spoff_peak", dict(near_thigh=-30, near_shin=-20, far_thigh=40, far_shin=4, near_uarm=88, near_farm=90, far_uarm=80, far_farm=92, spine_lean=12.0, chest_twist=-0.62, cape_phase=2.8, cape_billow=1.50, cape_lift=-22.0)),
            (95, "spoff_rec", dict(near_thigh=-20, near_shin=-12, far_thigh=26, far_shin=6, near_uarm=38, near_farm=84, far_uarm=32, far_farm=88, spine_lean=4.0, chest_twist=-0.20, cape_phase=4.0, cape_billow=1.22, cape_lift=-10.0)),
            (55, "victory_1", dict(pin_feet_ik=((-30.0, 0.0), (26.0, 0.0)), hip_dy=-2.0, near_uarm=-24, near_farm=72, far_uarm=156, far_farm=170, spine_lean=-3.0, chest_twist=0.22, cape_phase=2.2, cape_billow=1.26, cape_lift=-12.0)),
            (96, "victory_2", dict(pin_feet_ik=((-30.0, 0.0), (26.0, 0.0)), hip_dy=0.0, near_uarm=148, near_farm=164, far_uarm=152, far_farm=166, spine_lean=-4.0, chest_twist=0.08, cape_phase=4.0, cape_billow=1.34, cape_lift=-14.0)),
            (22, "wpn_wind", dict(near_thigh=-26, near_shin=-18, far_thigh=30, far_shin=8, near_uarm=-112, near_farm=-138, far_uarm=38, far_farm=96, spine_lean=-4.0, chest_twist=0.65, cape_phase=0.8, cape_billow=1.18, cape_lift=-10.0)),
            (98, "wpn_pull", dict(near_thigh=-24, near_shin=-16, far_thigh=30, far_shin=8, near_uarm=-38, near_farm=18, far_uarm=28, far_farm=76, spine_lean=4.0, chest_twist=0.22, cape_phase=1.8, cape_billow=1.24, cape_lift=-12.0)),
            (46, "wpn_mid", dict(near_thigh=-24, near_shin=-16, far_thigh=34, far_shin=6, near_uarm=64, near_farm=104, far_uarm=-28, far_farm=24, spine_lean=10.0, chest_twist=-0.42, cape_phase=2.8, cape_billow=1.34, cape_lift=-16.0)),
            (23, "wpn_cleave", dict(near_thigh=-28, near_shin=-18, far_thigh=38, far_shin=4, near_uarm=84, near_farm=88, far_uarm=-38, far_farm=12, spine_lean=12.0, chest_twist=-0.70, cape_phase=3.8, cape_billow=1.40, cape_lift=-20.0)),
        ], 1.12, "4f blast special + 2f victory + 4f melee weapon swing arc (empty fists holding pose)"),
        ("guide_danny_s11_weapons_mastery", 5, 2, [
            (56, "wpn_ready", dict(pin_feet_ik=((-34.0, 0.0), (32.0, 0.0)), hip_dy=1.0, near_uarm=24, near_farm=86, far_uarm=20, far_farm=118, spine_lean=3.0, chest_twist=-0.18, cape_phase=0.5, cape_billow=0.98, cape_lift=-2.0)),
            (57, "wpn_heavy", dict(pin_feet_ik=((-38.0, 0.0), (36.0, 0.0)), hip_dy=3.0, near_uarm=26, near_farm=86, far_uarm=18, far_farm=98, spine_lean=4.0, chest_twist=-0.20, cape_phase=1.2, cape_billow=1.06, cape_lift=-4.0)),
            (58, "wpn_aim", dict(pin_feet_ik=pin_aim, hip_dy=2.5, near_uarm=56, near_farm=92, far_uarm=68, far_farm=94, spine_lean=5.0, chest_twist=-0.36, cape_phase=2.0, cape_billow=1.05, cape_lift=-4.0)),
            (59, "wpn_recoil", dict(pin_feet_ik=pin_aim, hip_dy=2.5, near_uarm=42, near_farm=106, far_uarm=58, far_farm=104, spine_lean=0.0, chest_twist=-0.22, head_tilt=-3.0, cape_phase=3.2, cape_billow=1.24, cape_lift=-14.0)),
            (97, "wpn_shoot_rec", dict(pin_feet_ik=pin_aim, hip_dy=2.5, near_uarm=50, near_farm=98, far_uarm=64, far_farm=98, spine_lean=3.0, chest_twist=-0.30, cape_phase=4.0, cape_billow=1.14, cape_lift=-8.0)),
            (60, "throw_wind_w", dict(near_thigh=-28, near_shin=-20, far_thigh=32, far_shin=8, near_uarm=-124, near_farm=-154, far_uarm=64, far_farm=92, spine_lean=-4.0, chest_twist=0.72, cape_phase=1.0, cape_billow=1.12, cape_lift=-8.0)),
            (61, "throw_rel_w", dict(near_thigh=-30, near_shin=-34, near_foot=18, far_thigh=40, far_shin=-2, near_uarm=78, near_farm=86, far_uarm=-40, far_farm=-14, spine_lean=12.0, chest_twist=-0.72, cape_phase=3.8, cape_billow=1.36, cape_lift=-20.0)),
            (62, "wspec_0", dict(near_thigh=-30, near_shin=-20, far_thigh=34, far_shin=6, near_uarm=-42, near_farm=18, far_uarm=46, far_farm=96, spine_lean=-3.0, chest_twist=0.60, cape_phase=1.8, cape_billow=1.30, cape_lift=-16.0)),
            (99, "wspec_mid", dict(near_thigh=32, near_shin=-14, far_thigh=-18, far_shin=-46, near_uarm=24, near_farm=66, far_uarm=18, far_farm=62, spine_lean=6.0, chest_twist=-0.10, cape_phase=3.2, cape_billow=1.42, cape_lift=-24.0)),
            (63, "wspec_1", dict(near_thigh=72, near_shin=-10, far_thigh=-30, far_shin=-98, near_foot=0, far_foot=34, near_uarm=72, near_farm=88, far_uarm=-38, far_farm=-10, spine_lean=8.0, chest_twist=-0.62, cape_phase=4.6, cape_billow=1.50, cape_lift=-28.0)),
        ], 1.12, "weapon stances: ready, heavy guard, aim, recoil, recover, throw windup/release, signature power-slide special (EMPTY hands — NO weapon drawn!)"),
    ]

    manifest_entries: List[Dict[str, Any]] = []
    sockets_by_frame: Dict[str, Any] = {}
    seen_slots = set()
    for name, cols, rows, poses, sc_val, desc in sheets_spec:
        guide_path = out_dir / f"{name}.png"
        joints = _render_sheet(cols, rows, hero, poses, sc_val, guide_path)
        for j in joints:
            sf = j["hero_frame"]
            if sf in seen_slots:
                raise RuntimeError(f"Duplicate Danny slot {sf} in {name}")
            seen_slots.add(sf)
            sockets_by_frame[str(sf)] = j
        manifest_entries.append({
            "sheet": name,
            "target": "hero-danny",
            "char_id": "danny",
            "kind": "hero",
            "cols": cols,
            "rows": rows,
            "slots": [p[0] for p in poses],
            "labels": [p[1] for p in poses],
            "desc": desc,
            "guide_path": str(guide_path),
            "ref_path": str(out_dir / "ref_danny_master.png"),
        })

    assert seen_slots == set(range(100)), f"Missing Danny slots: {set(range(100)) - seen_slots}"
    sock_out = out_dir / "sockets_danny_v4.json"
    sock_out.write_text(json.dumps({"hero": "danny", "by_frame": sockets_by_frame}, indent=2) + "\n", encoding="utf-8")
    return manifest_entries, sockets_by_frame


def generate_baki_guides(out_dir: Path) -> List[Dict[str, Any]]:
    pin_feet = ((-36.0, 0.0), (34.0, 0.0))
    sc = 1.15
    sheets_spec = [
        ("guide_baki_s01_walk", 5, 2, _upright_walk_poses(
            [8, 9, 10, 11, 16, 12, 13, 1, 2, 17], "walk", spine_lean=4.0, arm_amp=22.0, elbow_base=66.0, stride_amp=18.5
        ), sc, "10-frame UPRIGHT martial-arts stalking walk (coiled guard fists, barefoot, red shorts, 4-deg lean NOT hunched)"),
        ("guide_baki_s02_idle_windup", 5, 2, [
            (0, "idle_0", dict(pin_feet_ik=pin_feet, hip_dy=0.0, near_uarm=-4, near_farm=86, far_uarm=26, far_farm=110, spine_lean=3.0, chest_twist=0.35)),
            (3, "idle_1", dict(pin_feet_ik=pin_feet, hip_dy=-1.5, near_uarm=-6, near_farm=90, far_uarm=28, far_farm=114, spine_lean=2.5, chest_twist=0.36)),
            (18, "idle_2", dict(pin_feet_ik=pin_feet, hip_dy=-3.0, near_uarm=-8, near_farm=94, far_uarm=30, far_farm=118, spine_lean=2.0, chest_twist=0.35)),
            (19, "idle_3", dict(pin_feet_ik=pin_feet, hip_dy=-1.5, near_uarm=-6, near_farm=92, far_uarm=29, far_farm=115, spine_lean=2.8, chest_twist=0.34)),
            (20, "idle_4", dict(pin_feet_ik=pin_feet, hip_dy=0.5, near_uarm=-3, near_farm=84, far_uarm=25, far_farm=108, spine_lean=3.5, chest_twist=0.35)),
            (21, "idle_5", dict(pin_feet_ik=pin_feet, hip_dy=2.0, near_uarm=-2, near_farm=80, far_uarm=24, far_farm=104, spine_lean=4.0, chest_twist=0.36)),
            (45, "wind_0", dict(near_thigh=-24, near_shin=-24, far_thigh=34, far_shin=4, near_uarm=-24, near_farm=72, far_uarm=34, far_farm=108, spine_lean=8.0, chest_twist=0.55)),
            (46, "wind_1", dict(near_thigh=-32, near_shin=-34, far_thigh=44, far_shin=0, near_uarm=-36, near_farm=60, far_uarm=42, far_farm=118, spine_lean=12.0, chest_twist=0.72)),
            (47, "wind_2", dict(near_thigh=-36, near_shin=-42, far_thigh=50, far_shin=-4, near_uarm=-44, near_farm=46, far_uarm=48, far_farm=122, spine_lean=14.0, chest_twist=0.80)),
            (14, "guard_0", dict(pin_feet_ik=pin_feet, hip_dy=3.0, near_uarm=22, near_farm=126, far_uarm=32, far_farm=132, spine_lean=5.0, chest_twist=0.18)),
        ], sc, "6-frame breathing martial-arts idle (feet pinned) + 3-frame coiled attack windup + guard stance"),
        ("guide_baki_s03_atk1_guard", 5, 2, [
            (22, "atk1_0", dict(near_thigh=-24, near_shin=-18, far_thigh=30, far_shin=8, near_uarm=-30, near_farm=52, far_uarm=42, far_farm=114, spine_lean=-2.0, chest_twist=0.75)),
            (23, "atk1_1", dict(near_thigh=-26, near_shin=-16, far_thigh=34, far_shin=6, near_uarm=18, near_farm=86, far_uarm=20, far_farm=88, spine_lean=6.0, chest_twist=0.10)),
            (24, "atk1_2", dict(near_thigh=-28, near_shin=-16, far_thigh=38, far_shin=4, near_uarm=68, near_farm=88, far_uarm=-18, far_farm=54, spine_lean=10.0, chest_twist=-0.50)),
            (4, "atk1_peak", dict(near_thigh=-32, near_shin=-18, far_thigh=44, far_shin=2, near_uarm=88, near_farm=90, far_uarm=-28, far_farm=42, spine_lean=12.0, chest_twist=-0.78)),
            (25, "atk1_fol", dict(near_thigh=-26, near_shin=-14, far_thigh=36, far_shin=4, near_uarm=64, near_farm=98, far_uarm=-18, far_farm=56, spine_lean=8.0, chest_twist=-0.52)),
            (26, "atk1_rec", dict(near_thigh=-20, near_shin=-12, far_thigh=26, far_shin=6, near_uarm=22, near_farm=86, far_uarm=12, far_farm=86, spine_lean=4.0, chest_twist=0.05)),
            (32, "guard_1", dict(pin_feet_ik=pin_feet, hip_dy=4.0, near_uarm=24, near_farm=130, far_uarm=34, far_farm=134, spine_lean=6.0, chest_twist=0.15)),
            (33, "guard_2", dict(pin_feet_ik=pin_feet, hip_dy=5.5, near_uarm=26, near_farm=134, far_uarm=36, far_farm=136, spine_lean=7.0, chest_twist=0.12)),
            (34, "guard_3", dict(pin_feet_ik=pin_feet, hip_dy=3.5, near_uarm=20, near_farm=124, far_uarm=30, far_farm=130, spine_lean=4.0, chest_twist=0.20)),
            (15, "roar_peak", dict(pin_feet_ik=((-40.0, 0.0), (38.0, 0.0)), hip_dy=6.0, near_uarm=-36, near_farm=62, far_uarm=42, far_farm=96, spine_lean=-6.0, chest_twist=0.05)),
        ], sc, "6-frame fast straight punch combo (attack1) + 3-frame braced guard + roar peak"),
        ("guide_baki_s04_atk2_roar", 5, 2, [
            (27, "atk2_0", dict(near_thigh=-20, near_shin=-18, far_thigh=24, far_shin=8, near_uarm=-22, near_farm=62, far_uarm=28, far_farm=100, spine_lean=-4.0, chest_twist=0.45)),
            (28, "atk2_1", dict(near_thigh=62, near_shin=-36, far_thigh=-10, far_shin=-10, near_uarm=-28, near_farm=50, far_uarm=34, far_farm=98, spine_lean=-8.0, chest_twist=0.35)),
            (29, "atk2_2", dict(near_thigh=92, near_shin=24, far_thigh=-14, far_shin=-10, near_uarm=-32, near_farm=44, far_uarm=38, far_farm=94, spine_lean=-14.0, chest_twist=0.12)),
            (5, "atk2_peak", dict(near_thigh=98, near_shin=96, far_thigh=-18, far_shin=-10, near_uarm=-38, near_farm=36, far_uarm=44, far_farm=92, spine_lean=-18.0, chest_twist=-0.10)),
            (30, "atk2_fol", dict(near_thigh=76, near_shin=-12, far_thigh=-14, far_shin=-10, near_uarm=-24, near_farm=54, far_uarm=32, far_farm=92, spine_lean=-6.0, chest_twist=0.10)),
            (31, "atk2_rec", dict(near_thigh=30, near_shin=-10, far_thigh=-20, far_shin=-24, near_uarm=-12, near_farm=72, far_uarm=28, far_farm=98, spine_lean=4.0, chest_twist=0.22)),
            (35, "roar_0", dict(pin_feet_ik=((-38.0, 0.0), (36.0, 0.0)), hip_dy=4.0, near_uarm=-20, near_farm=68, far_uarm=30, far_farm=92, spine_lean=6.0, chest_twist=0.15)),
            (36, "roar_1", dict(pin_feet_ik=((-40.0, 0.0), (38.0, 0.0)), hip_dy=8.0, near_uarm=-32, near_farm=60, far_uarm=38, far_farm=90, spine_lean=2.0, chest_twist=0.08)),
            (37, "roar_2", dict(pin_feet_ik=((-40.0, 0.0), (38.0, 0.0)), hip_dy=5.0, near_uarm=-30, near_farm=64, far_uarm=36, far_farm=94, spine_lean=-4.0, chest_twist=0.10)),
            (38, "roar_3", dict(pin_feet_ik=((-38.0, 0.0), (36.0, 0.0)), hip_dy=2.0, near_uarm=-16, near_farm=76, far_uarm=28, far_farm=102, spine_lean=2.0, chest_twist=0.22)),
        ], sc, "6-frame high whip kick (attack2) + 4-frame roar windup and settle"),
        ("guide_baki_s05_hurt_ko", 4, 2, [
            (6, "hurt_0", dict(near_thigh=-20, near_shin=-12, far_thigh=24, far_shin=8, near_uarm=-28, near_farm=40, far_uarm=28, far_farm=88, spine_lean=-14.0, chest_twist=0.35, head_tilt=-10.0)),
            (39, "hurt_1", dict(near_thigh=-28, near_shin=-18, far_thigh=30, far_shin=10, near_uarm=-44, near_farm=20, far_uarm=42, far_farm=100, spine_lean=-22.0, chest_twist=0.45, head_tilt=-16.0)),
            (40, "hurt_2", dict(near_thigh=-24, near_shin=-14, far_thigh=28, far_shin=6, near_uarm=-34, near_farm=28, far_uarm=34, far_farm=92, spine_lean=-16.0, chest_twist=0.32, head_tilt=-8.0)),
            (41, "hurt_3", dict(near_thigh=-12, near_shin=-8, far_thigh=18, far_shin=6, near_uarm=-14, near_farm=66, far_uarm=22, far_farm=96, spine_lean=-4.0, chest_twist=0.25)),
            (42, "ko_0", dict(near_thigh=-24, near_shin=-20, far_thigh=36, far_shin=12, near_uarm=-66, near_farm=-38, far_uarm=58, far_farm=104, spine_lean=-34.0, chest_twist=0.28, air_y_offset=18.0)),
            (43, "ko_1", dict(near_thigh=-42, near_shin=-24, far_thigh=-14, far_shin=-32, near_uarm=-88, near_farm=-58, far_uarm=80, far_farm=118, spine_lean=-64.0, chest_twist=0.20, air_y_offset=12.0)),
            (7, "ko_flat", dict(near_thigh=-90, near_shin=-90, far_thigh=-86, far_shin=-92, near_uarm=-88, near_farm=-90, far_uarm=86, far_farm=92, spine_lean=-88.0, chest_twist=0.10)),
            (44, "ko_rise", dict(near_thigh=64, near_shin=-28, far_thigh=-24, far_shin=-88, near_uarm=38, near_farm=22, far_uarm=28, far_farm=30, spine_lean=36.0, chest_twist=0.18)),
        ], 1.08, "4-frame hurt stagger + 4-frame knockdown launch/fall/flat/push-up rise"),
    ]

    manifest_entries: List[Dict[str, Any]] = []
    seen_slots = set()
    for name, cols, rows, poses, sc_val, desc in sheets_spec:
        guide_path = out_dir / f"{name}.png"
        _render_sheet(cols, rows, "neutral", poses, sc_val, guide_path)
        for p in poses:
            if p[0] in seen_slots:
                raise RuntimeError(f"Duplicate Baki slot {p[0]} in {name}")
            seen_slots.add(p[0])
        manifest_entries.append({
            "sheet": name,
            "target": "boss-baki",
            "char_id": "boss-baki",
            "kind": "boss",
            "cols": cols,
            "rows": rows,
            "slots": [p[0] for p in poses],
            "labels": [p[1] for p in poses],
            "desc": desc,
            "guide_path": str(guide_path),
            "ref_path": str(out_dir / "ref_baki_master.png"),
        })
    assert seen_slots == set(range(48)), f"Missing Baki slots: {set(range(48)) - seen_slots}"
    return manifest_entries


def generate_corner_guides(out_dir: Path) -> List[Dict[str, Any]]:
    pin_feet = ((-32.0, 0.0), (28.0, 0.0))
    sc = 1.14
    sheets_spec = [
        ("guide_corner_s01_walk", 4, 2, _upright_walk_poses(
            [8, 9, 10, 11, 12, 13, 14, 15], "walk", spine_lean=2.5, arm_amp=22.0, elbow_base=52.0, stride_amp=18.5
        ), sc, "8-frame UPRIGHT street-brawler walk (teal puffer jacket, plaid bucket hat, grey joggers, straight spine, relaxed bent elbows)"),
        ("guide_corner_s02_idle_atk1", 4, 2, [
            (0, "idle_0", dict(pin_feet_ik=pin_feet, hip_dy=0.0, near_uarm=-4, near_farm=86, far_uarm=24, far_farm=108, spine_lean=2.0, chest_twist=0.30)),
            (1, "idle_1", dict(pin_feet_ik=pin_feet, hip_dy=-1.5, near_uarm=-6, near_farm=90, far_uarm=26, far_farm=112, spine_lean=1.5, chest_twist=0.31)),
            (3, "idle_2", dict(pin_feet_ik=pin_feet, hip_dy=-2.5, near_uarm=-8, near_farm=92, far_uarm=28, far_farm=114, spine_lean=1.2, chest_twist=0.30)),
            (16, "idle_3", dict(pin_feet_ik=pin_feet, hip_dy=1.0, near_uarm=-3, near_farm=82, far_uarm=22, far_farm=104, spine_lean=2.5, chest_twist=0.30)),
            (17, "atk1_wind", dict(near_thigh=-22, near_shin=-16, far_thigh=26, far_shin=8, near_uarm=-28, near_farm=56, far_uarm=36, far_farm=110, spine_lean=-2.0, chest_twist=0.68)),
            (4, "atk1_hit", dict(near_thigh=-26, near_shin=-16, far_thigh=36, far_shin=4, near_uarm=86, near_farm=90, far_uarm=-22, far_farm=52, spine_lean=10.0, chest_twist=-0.70)),
            (18, "atk1_rec", dict(near_thigh=-20, near_shin=-12, far_thigh=26, far_shin=6, near_uarm=28, near_farm=92, far_uarm=6, far_farm=80, spine_lean=5.0, chest_twist=-0.15)),
            (2, "guard_0", dict(pin_feet_ik=pin_feet, hip_dy=3.0, near_uarm=22, near_farm=126, far_uarm=32, far_farm=132, spine_lean=4.0, chest_twist=0.18)),
        ], sc, "4-frame breathing idle (feet pinned) + 3-frame street punch (attack1) + guard stance"),
        ("guide_corner_s03_atk2_hurt_ko", 4, 2, [
            (19, "atk2_wind", dict(near_thigh=64, near_shin=-34, far_thigh=-10, far_shin=-10, near_uarm=-24, near_farm=54, far_uarm=32, far_farm=96, spine_lean=-6.0, chest_twist=0.30)),
            (5, "atk2_hit", dict(near_thigh=92, near_shin=90, far_thigh=-16, far_shin=-10, near_uarm=-34, near_farm=40, far_uarm=40, far_farm=92, spine_lean=-14.0, chest_twist=-0.10)),
            (20, "atk2_rec", dict(near_thigh=34, near_shin=-12, far_thigh=-18, far_shin=-24, near_uarm=-12, near_farm=72, far_uarm=26, far_farm=96, spine_lean=4.0, chest_twist=0.22)),
            (21, "guard_1", dict(pin_feet_ik=pin_feet, hip_dy=4.5, near_uarm=26, near_farm=132, far_uarm=36, far_farm=136, spine_lean=6.0, chest_twist=0.14)),
            (6, "hurt_0", dict(near_thigh=-20, near_shin=-12, far_thigh=24, far_shin=8, near_uarm=-28, near_farm=40, far_uarm=28, far_farm=88, spine_lean=-14.0, chest_twist=0.35)),
            (22, "hurt_1", dict(near_thigh=-26, near_shin=-16, far_thigh=30, far_shin=10, near_uarm=-42, near_farm=22, far_uarm=40, far_farm=98, spine_lean=-22.0, chest_twist=0.45)),
            (23, "ko_fall", dict(near_thigh=-42, near_shin=-24, far_thigh=-14, far_shin=-32, near_uarm=-88, near_farm=-58, far_uarm=80, far_farm=118, spine_lean=-64.0, chest_twist=0.20, air_y_offset=12.0)),
            (7, "ko_flat", dict(near_thigh=-90, near_shin=-90, far_thigh=-86, far_shin=-92, near_uarm=-88, near_farm=-90, far_uarm=86, far_farm=92, spine_lean=-88.0, chest_twist=0.10)),
        ], 1.08, "3-frame kick (attack2) + guard brace + 2-frame hurt recoil + 2-frame knockdown fall/flat"),
    ]

    manifest_entries: List[Dict[str, Any]] = []
    seen_slots = set()
    for name, cols, rows, poses, sc_val, desc in sheets_spec:
        guide_path = out_dir / f"{name}.png"
        _render_sheet(cols, rows, "neutral", poses, sc_val, guide_path)
        for p in poses:
            if p[0] in seen_slots:
                raise RuntimeError(f"Duplicate Corner slot {p[0]} in {name}")
            seen_slots.add(p[0])
        manifest_entries.append({
            "sheet": name,
            "target": "enemy-corner",
            "char_id": "enemy-corner",
            "kind": "enemy",
            "cols": cols,
            "rows": rows,
            "slots": [p[0] for p in poses],
            "labels": [p[1] for p in poses],
            "desc": desc,
            "guide_path": str(guide_path),
            "ref_path": str(out_dir / "ref_corner_master.png"),
        })
    assert seen_slots == set(range(24)), f"Missing Corner slots: {set(range(24)) - seen_slots}"
    return manifest_entries


def _joint_entry(
    idx: int,
    slot: int,
    label: str,
    near_hand: Tuple[float, float],
    far_hand: Tuple[float, float],
    head_c: Tuple[float, float],
    hip: Tuple[float, float],
    ground_y: float,
    mannequin_h: float,
    col: int,
    row: int,
    cw: int,
    ch: int,
) -> Dict[str, Any]:
    j = {
        "near_hand": [round(near_hand[0], 2), round(near_hand[1], 2)],
        "far_hand": [round(far_hand[0], 2), round(far_hand[1], 2)],
        "head_c": [round(head_c[0], 2), round(head_c[1], 2)],
        "hip": [round(hip[0], 2), round(hip[1], 2)],
        "ground_y": round(ground_y, 2),
        "mannequin_h": round(mannequin_h, 2),
        "near_rel_head": [
            round((near_hand[0] - head_c[0]) / mannequin_h, 4),
            round((ground_y - near_hand[1]) / mannequin_h, 4),
        ],
        "near_rel_hip": [
            round((near_hand[0] - hip[0]) / mannequin_h, 4),
            round((ground_y - near_hand[1]) / mannequin_h, 4),
        ],
        "far_rel_head": [
            round((far_hand[0] - head_c[0]) / mannequin_h, 4),
            round((ground_y - far_hand[1]) / mannequin_h, 4),
        ],
        "far_rel_hip": [
            round((far_hand[0] - hip[0]) / mannequin_h, 4),
            round((ground_y - far_hand[1]) / mannequin_h, 4),
        ],
    }
    return _record_cell_joint(idx, slot, label, j, col, row, cw, ch)


def _draw_grounded_roll_pose(
    draw: Any,
    kind: str,
    cx: float,
    gy: float,
    s: float,
) -> Dict[str, Any]:
    """Draw full-size grounded combat shoulder-roll poses resting directly on gy."""
    mh = 226.0 * s
    if kind == "dodge_1":
        # Grounded roll entry: hands & near shoulder planted on floor, hips & legs driving up-back
        sh = (cx + 26 * s, gy - 32 * s)
        hip = (cx - 26 * s, gy - 76 * s)
        head = (cx + 38 * s, gy - 28 * s)
        near_hand = (cx + 56 * s, gy - 10 * s)
        far_hand = (cx + 42 * s, gy - 14 * s)
        knee_n = (cx - 46 * s, gy - 108 * s)
        foot_n = (cx - 82 * s, gy - 92 * s)
        knee_f = (cx - 34 * s, gy - 122 * s)
        foot_f = (cx - 66 * s, gy - 134 * s)
        # Cape hugged tight across upper back (never dangling underneath!)
        draw.polygon([
            (sh[0] - 8 * s, sh[1] - 12 * s),
            (hip[0] - 2 * s, hip[1] - 26 * s),
            (hip[0] - 48 * s, hip[1] - 32 * s),
            (sh[0] - 46 * s, sh[1] - 16 * s),
        ], fill=CLOTH_FILL, outline=CLOTH_OUTLINE)
        draw_capsule(draw, hip, knee_f, 12 * s, 9 * s, FAR_FILL, FAR_OUTLINE, 2)
        draw_capsule(draw, knee_f, foot_f, 9 * s, 7 * s, FAR_FILL, FAR_OUTLINE, 2)
        draw_capsule(draw, sh, far_hand, 9 * s, 7 * s, FAR_FILL, FAR_OUTLINE, 2)
        draw_capsule(draw, sh, hip, 22 * s, 18 * s, TORSO_FILL, TORSO_OUTLINE, 3)
        draw.ellipse([head[0] - 24 * s, head[1] - 24 * s, head[0] + 24 * s, head[1] + 24 * s], fill=AFRO_FILL, outline=AFRO_OUTLINE, width=2)
        draw.ellipse([head[0] - 14 * s, head[1] - 14 * s, head[0] + 14 * s, head[1] + 14 * s], fill=HEAD_FILL, outline=TORSO_OUTLINE, width=2)
        draw_capsule(draw, hip, knee_n, 13 * s, 10 * s, NEAR_FILL, NEAR_OUTLINE, 2)
        draw_capsule(draw, knee_n, foot_n, 10 * s, 8 * s, NEAR_FILL, NEAR_OUTLINE, 2)
        draw_capsule(draw, sh, near_hand, 10 * s, 8 * s, NEAR_FILL, NEAR_OUTLINE, 2)
        return dict(near_hand=near_hand, far_hand=far_hand, head_c=head, hip=hip, mh=mh)
    if kind == "dodge_2":
        # Grounded mid-roll: full-size rounded back/shoulders resting flush on gy, legs tucked overhead
        torso_c = (cx - 4 * s, gy - 48 * s)
        head = (cx + 42 * s, gy - 46 * s)
        hip = (cx - 40 * s, gy - 60 * s)
        knee_n = (cx - 10 * s, gy - 106 * s)
        foot_n = (cx + 28 * s, gy - 102 * s)
        knee_f = (cx - 26 * s, gy - 104 * s)
        foot_f = (cx + 10 * s, gy - 114 * s)
        near_hand = (cx + 14 * s, gy - 68 * s)
        far_hand = (cx + 24 * s, gy - 72 * s)
        # Cape wrapped tight over lower back curve on floor line (strictly above gy!)
        draw.polygon([
            (cx - 56 * s, gy - 32 * s),
            (cx - 48 * s, gy - 82 * s),
            (cx - 12 * s, gy - 90 * s),
            (cx + 24 * s, gy - 14 * s),
            (cx - 28 * s, gy - 2 * s),
        ], fill=CLOTH_FILL, outline=CLOTH_OUTLINE)
        draw_capsule(draw, hip, knee_f, 12 * s, 9 * s, FAR_FILL, FAR_OUTLINE, 2)
        draw_capsule(draw, knee_f, foot_f, 9 * s, 7 * s, FAR_FILL, FAR_OUTLINE, 2)
        draw.ellipse([torso_c[0] - 46 * s, torso_c[1] - 42 * s, torso_c[0] + 46 * s, gy - 1 * s], fill=TORSO_FILL, outline=TORSO_OUTLINE, width=3)
        draw.ellipse([head[0] - 25 * s, head[1] - 25 * s, head[0] + 25 * s, head[1] + 25 * s], fill=AFRO_FILL, outline=AFRO_OUTLINE, width=2)
        draw.ellipse([head[0] - 15 * s, head[1] - 15 * s, head[0] + 15 * s, head[1] + 15 * s], fill=HEAD_FILL, outline=TORSO_OUTLINE, width=2)
        draw_capsule(draw, hip, knee_n, 14 * s, 10 * s, NEAR_FILL, NEAR_OUTLINE, 2)
        draw_capsule(draw, knee_n, foot_n, 10 * s, 8 * s, NEAR_FILL, NEAR_OUTLINE, 2)
        draw_capsule(draw, (torso_c[0] + 10 * s, torso_c[1] - 4 * s), near_hand, 10 * s, 8 * s, NEAR_FILL, NEAR_OUTLINE, 2)
        return dict(near_hand=near_hand, far_hand=far_hand, head_c=head, hip=hip, mh=mh)
    # dodge_3: grounded roll exit — hip/back-shin touching gy, front boot planting forward to spring up
    hip = (cx - 18 * s, gy - 48 * s)
    sh = (cx + 12 * s, gy - 98 * s)
    head = (cx + 22 * s, gy - 134 * s)
    knee_f = (cx - 56 * s, gy - 16 * s)
    foot_f = (cx - 88 * s, gy - 20 * s)
    knee_n = (cx + 42 * s, gy - 54 * s)
    foot_n = (cx + 46 * s, gy - 8 * s)
    near_hand = (cx + 58 * s, gy - 52 * s)
    far_hand = (cx + 48 * s, gy - 70 * s)
    draw.polygon([
        (sh[0] - 10 * s, sh[1] - 6 * s),
        (hip[0] - 32 * s, hip[1] - 28 * s),
        (cx - 64 * s, gy - 18 * s),
        (cx - 24 * s, gy - 6 * s),
        (hip[0] - 4 * s, hip[1] + 6 * s),
    ], fill=CLOTH_FILL, outline=CLOTH_OUTLINE)
    draw_capsule(draw, hip, knee_f, 12 * s, 10 * s, FAR_FILL, FAR_OUTLINE, 2)
    draw_capsule(draw, knee_f, foot_f, 10 * s, 8 * s, FAR_FILL, FAR_OUTLINE, 2)
    draw_capsule(draw, sh, far_hand, 9 * s, 7 * s, FAR_FILL, FAR_OUTLINE, 2)
    draw_capsule(draw, hip, sh, 22 * s, 19 * s, TORSO_FILL, TORSO_OUTLINE, 3)
    draw.ellipse([head[0] - 26 * s, head[1] - 26 * s, head[0] + 26 * s, head[1] + 26 * s], fill=AFRO_FILL, outline=AFRO_OUTLINE, width=2)
    draw.ellipse([head[0] - 15 * s, head[1] - 15 * s, head[0] + 15 * s, head[1] + 15 * s], fill=HEAD_FILL, outline=TORSO_OUTLINE, width=2)
    draw_capsule(draw, hip, knee_n, 14 * s, 11 * s, NEAR_FILL, NEAR_OUTLINE, 2)
    draw_capsule(draw, knee_n, foot_n, 11 * s, 8 * s, NEAR_FILL, NEAR_OUTLINE, 2)
    draw_capsule(draw, sh, near_hand, 10 * s, 8 * s, NEAR_FILL, NEAR_OUTLINE, 2)
    return dict(near_hand=near_hand, far_hand=far_hand, head_c=head, hip=hip, mh=mh)


def _draw_knockdown_custom(
    draw: Any,
    kind: str,
    cx: float,
    gy: float,
    s: float,
) -> Dict[str, Any]:
    """Draw horizontal airborne back-first tumble (f79) and flat grounded KO (f27)."""
    mh = 226.0 * s
    if kind == "ko_fall":
        # Airborne horizontal tumble clearly ABOVE ground_y, knees bent UP toward sky!
        hip = (cx + 12 * s, gy - 76 * s)
        sh = (cx - 48 * s, gy - 90 * s)
        head = (cx - 80 * s, gy - 96 * s)
        knee_n = (cx + 42 * s, gy - 120 * s)
        foot_n = (cx + 76 * s, gy - 104 * s)
        knee_f = (cx + 30 * s, gy - 132 * s)
        foot_f = (cx + 62 * s, gy - 122 * s)
        near_hand = (cx - 26 * s, gy - 144 * s)
        far_hand = (cx - 64 * s, gy - 136 * s)
        # Billowing cape trailing UP above torso (zero ground touch!)
        draw.polygon([
            (sh[0] + 6 * s, sh[1] - 8 * s),
            (sh[0] - 28 * s, sh[1] - 64 * s),
            (hip[0] - 10 * s, hip[1] - 58 * s),
            (hip[0] - 4 * s, hip[1] - 8 * s),
        ], fill=CLOTH_FILL, outline=CLOTH_OUTLINE)
        draw_capsule(draw, hip, knee_f, 12 * s, 9 * s, FAR_FILL, FAR_OUTLINE, 2)
        draw_capsule(draw, knee_f, foot_f, 9 * s, 7 * s, FAR_FILL, FAR_OUTLINE, 2)
        draw_capsule(draw, sh, far_hand, 9 * s, 7 * s, FAR_FILL, FAR_OUTLINE, 2)
        draw_capsule(draw, hip, sh, 20 * s, 18 * s, TORSO_FILL, TORSO_OUTLINE, 3)
        draw.ellipse([head[0] - 25 * s, head[1] - 25 * s, head[0] + 25 * s, head[1] + 25 * s], fill=AFRO_FILL, outline=AFRO_OUTLINE, width=2)
        draw.ellipse([head[0] - 15 * s, head[1] - 15 * s, head[0] + 15 * s, head[1] + 15 * s], fill=HEAD_FILL, outline=TORSO_OUTLINE, width=2)
        draw_capsule(draw, hip, knee_n, 13 * s, 10 * s, NEAR_FILL, NEAR_OUTLINE, 2)
        draw_capsule(draw, knee_n, foot_n, 10 * s, 8 * s, NEAR_FILL, NEAR_OUTLINE, 2)
        draw_capsule(draw, sh, near_hand, 10 * s, 8 * s, NEAR_FILL, NEAR_OUTLINE, 2)
        return dict(near_hand=near_hand, far_hand=far_hand, head_c=head, hip=hip, mh=mh)
    # ko_flat: slammed flat on back directly on gy, cape tucked cleanly flat ABOVE gy
    hip = (cx + 8 * s, gy - 16 * s)
    sh = (cx - 48 * s, gy - 18 * s)
    head = (cx - 78 * s, gy - 24 * s)
    knee_n = (cx + 50 * s, gy - 22 * s)
    foot_n = (cx + 92 * s, gy - 10 * s)
    knee_f = (cx + 46 * s, gy - 30 * s)
    foot_f = (cx + 88 * s, gy - 14 * s)
    near_hand = (cx - 18 * s, gy - 10 * s)
    far_hand = (cx - 34 * s, gy - 12 * s)
    # Cape tucked flat directly beside/under upper back, strictly above gy!
    draw.polygon([
        (sh[0] - 6 * s, sh[1] - 12 * s),
        (cx + 38 * s, gy - 16 * s),
        (cx + 34 * s, gy - 2 * s),
        (sh[0] - 16 * s, gy - 2 * s),
    ], fill=CLOTH_FILL, outline=CLOTH_OUTLINE)
    draw_capsule(draw, hip, knee_f, 11 * s, 9 * s, FAR_FILL, FAR_OUTLINE, 2)
    draw_capsule(draw, knee_f, foot_f, 9 * s, 7 * s, FAR_FILL, FAR_OUTLINE, 2)
    draw_capsule(draw, sh, far_hand, 8 * s, 6 * s, FAR_FILL, FAR_OUTLINE, 2)
    draw_capsule(draw, hip, sh, 16 * s, 16 * s, TORSO_FILL, TORSO_OUTLINE, 3)
    draw.ellipse([head[0] - 24 * s, head[1] - 24 * s, head[0] + 24 * s, head[1] + 24 * s], fill=AFRO_FILL, outline=AFRO_OUTLINE, width=2)
    draw.ellipse([head[0] - 14 * s, head[1] - 14 * s, head[0] + 14 * s, head[1] + 14 * s], fill=HEAD_FILL, outline=TORSO_OUTLINE, width=2)
    draw_capsule(draw, hip, knee_n, 12 * s, 9 * s, NEAR_FILL, NEAR_OUTLINE, 2)
    draw_capsule(draw, knee_n, foot_n, 9 * s, 7 * s, NEAR_FILL, NEAR_OUTLINE, 2)
    draw_capsule(draw, sh, near_hand, 9 * s, 7 * s, NEAR_FILL, NEAR_OUTLINE, 2)
    return dict(near_hand=near_hand, far_hand=far_hand, head_c=head, hip=hip, mh=mh)


def generate_danny_patch_guides(out_dir: Path) -> Dict[str, Any]:
    """Generate Danny V4 review patch guides: walk arms-back + grounded dodge + dynamic spdef + airborne KO."""
    out_dir.mkdir(parents=True, exist_ok=True)
    # 1. Regenerate guide_danny_s01_walk.png with arms swinging further back behind hip
    walk_poses = _upright_walk_poses([0, 1, 2, 3, 4, 5, 6, 7, 29, 30], "walk", spine_lean=2.0)
    walk_path = out_dir / "guide_danny_s01_walk.png"
    walk_joints = _render_sheet(5, 2, "danny", walk_poses, 1.12, walk_path)

    patch_sockets: Dict[str, Any] = {str(j["hero_frame"]): j for j in walk_joints}
    patches: List[Dict[str, Any]] = []

    # 2. Grounded full-size forward combat shoulder-roll dodge (3x2)
    img_d, draw_d, cw_d, ch_d = build_grid_canvas(3, 2)
    dodge_sc = 1.05
    dodge_specs = [
        (40, "dodge_0", ("pose", dict(near_thigh=56, near_shin=-34, far_thigh=-16, far_shin=-64, near_uarm=48, near_farm=78, far_uarm=38, far_farm=66, spine_lean=36.0, chest_twist=0.30, cape_phase=0.4, cape_billow=1.08, cape_lift=-28.0))),
        (68, "dodge_1", ("roll", "dodge_1")),
        (41, "dodge_2", ("roll", "dodge_2")),
        (69, "dodge_3", ("roll", "dodge_3")),
        (42, "dodge_4", ("pose", dict(near_thigh=66, near_shin=-14, far_thigh=-36, far_shin=-72, near_uarm=26, near_farm=62, far_uarm=-20, far_farm=18, spine_lean=22.0, chest_twist=-0.22, cape_phase=3.6, cape_billow=1.18, cape_lift=-16.0))),
        (43, "dodge_5", ("pose", dict(pin_feet_ik=((-34.0, 0.0), (30.0, 0.0)), hip_dy=1.0, near_uarm=-6, near_farm=84, far_uarm=24, far_farm=106, spine_lean=4.0, chest_twist=0.28, cape_phase=4.8, cape_billow=1.02, cape_lift=-4.0))),
    ]
    for idx, (slot, label, (mode, payload)) in enumerate(dodge_specs):
        c, r = idx % 3, idx // 3
        cx = (c + 0.50) * cw_d
        gy = int((r + 0.90) * ch_d)
        if mode == "pose":
            j = draw_mannequin_3q(draw_d, "danny", cx, gy, dodge_sc, payload)
            rec = _record_cell_joint(idx, slot, label, j, c, r, cw_d, ch_d)
        else:
            rj = _draw_grounded_roll_pose(draw_d, payload, cx, gy, dodge_sc)
            rec = _joint_entry(idx, slot, label, rj["near_hand"], rj["far_hand"], rj["head_c"], rj["hip"], gy, rj["mh"], c, r, cw_d, ch_d)
        patch_sockets[str(slot)] = rec
    dodge_path = out_dir / "patch_danny_dodge.png"
    img_d.save(dodge_path, format="PNG")
    patches.append({
        "sheet": "patch_danny_dodge",
        "cols": 3,
        "rows": 2,
        "slots": [s[0] for s in dodge_specs],
        "labels": [s[1] for s in dodge_specs],
        "scale_anchor_indices": [5],
        "guide_path": str(dodge_path),
    })

    # 3. Dynamic crouched 360-degree spinning cape-whirl special_def (2x2, NO T-pose!)
    sp_poses = [
        (24, "spdef_0", dict(pin_feet_ik=((-38.0, 0.0), (36.0, 0.0)), hip_dy=6.0, near_uarm=-36, near_farm=42, far_uarm=24, far_farm=98, spine_lean=-6.0, chest_twist=0.68, cape_phase=0.5, cape_billow=1.22, cape_lift=-18.0)),
        (92, "spdef_1", dict(pin_feet_ik=((-40.0, 0.0), (38.0, 0.0)), hip_dy=6.0, near_uarm=68, near_farm=98, far_uarm=-34, far_farm=34, spine_lean=6.0, chest_twist=-0.55, cape_phase=2.0, cape_billow=1.35, cape_lift=-24.0)),
        (47, "spdef_2", dict(pin_feet_ik=((-38.0, 0.0), (36.0, 0.0)), hip_dy=7.0, near_uarm=-66, near_farm=4, far_uarm=58, far_farm=112, spine_lean=0.0, chest_twist=-0.78, spin_wrap=True, look_back=True, cape_phase=3.6, cape_billow=1.40, cape_lift=-22.0)),
        (93, "spdef_3", dict(pin_feet_ik=((-36.0, 0.0), (34.0, 0.0)), hip_dy=5.0, near_uarm=48, near_farm=78, far_uarm=-28, far_farm=42, spine_lean=4.0, chest_twist=-0.35, cape_phase=5.0, cape_billow=1.26, cape_lift=-16.0)),
    ]
    sp_path = out_dir / "patch_danny_special_def.png"
    sp_joints = _render_sheet(2, 2, "danny", sp_poses, 1.04, sp_path)
    for j in sp_joints:
        patch_sockets[str(j["hero_frame"])] = j
    patches.append({
        "sheet": "patch_danny_special_def",
        "cols": 2,
        "rows": 2,
        "slots": [s[0] for s in sp_poses],
        "labels": [s[1] for s in sp_poses],
        "scale_anchor_indices": [0, 1, 2, 3],
        "guide_path": str(sp_path),
    })

    # 4. Airborne knockdown arc + flat impact + cell 3 standing hurt_0 scale reference (2x2)
    img_k, draw_k, cw_k, ch_k = build_grid_canvas(2, 2)
    ko_sc = 1.04
    ko_specs = [
        (78, "ko_launch", ("pose", dict(near_thigh=-28, near_shin=-12, far_thigh=34, far_shin=10, near_uarm=-66, near_farm=-36, far_uarm=58, far_farm=102, spine_lean=-38.0, chest_twist=0.30, head_tilt=-16.0, air_y_offset=34.0, cape_phase=4.6, cape_billow=1.28, cape_lift=-28.0))),
        (79, "ko_fall", ("ko", "ko_fall")),
        (27, "ko_flat", ("ko", "ko_flat")),
        (-1, "scale_ref", ("pose", dict(near_thigh=-20, near_shin=-12, far_thigh=24, far_shin=8, near_uarm=-28, near_farm=40, far_uarm=28, far_farm=88, spine_lean=-14.0, chest_twist=0.35, head_tilt=-10.0, cape_phase=0.6, cape_billow=1.08, cape_lift=-8.0))),
    ]
    for idx, (slot, label, (mode, payload)) in enumerate(ko_specs):
        c, r = idx % 2, idx // 2
        cx = (c + 0.50) * cw_k
        gy = int((r + 0.90) * ch_k)
        if mode == "pose":
            j = draw_mannequin_3q(draw_k, "danny", cx, gy, ko_sc, payload)
            if slot >= 0:
                patch_sockets[str(slot)] = _record_cell_joint(idx, slot, label, j, c, r, cw_k, ch_k)
        else:
            kj = _draw_knockdown_custom(draw_k, payload, cx, gy, ko_sc)
            patch_sockets[str(slot)] = _joint_entry(idx, slot, label, kj["near_hand"], kj["far_hand"], kj["head_c"], kj["hip"], gy, kj["mh"], c, r, cw_k, ch_k)
    ko_path = out_dir / "patch_danny_knockdown.png"
    img_k.save(ko_path, format="PNG")
    patches.append({
        "sheet": "patch_danny_knockdown",
        "cols": 2,
        "rows": 2,
        "slots": [s[0] for s in ko_specs],
        "labels": [s[1] for s in ko_specs],
        "scale_anchor_indices": [3],
        "guide_path": str(ko_path),
    })

    patch_meta = {"schemaVersion": 1, "target": "hero-danny", "patches": patches}
    (out_dir / "danny_patches.json").write_text(json.dumps(patch_meta, indent=2) + "\n", encoding="utf-8")
    (out_dir / "danny_patch_sockets.json").write_text(json.dumps({"hero": "danny", "by_frame": patch_sockets}, indent=2) + "\n", encoding="utf-8")
    print(f"Generated updated walk + 3 Danny patch guides -> {out_dir / 'danny_patches.json'}")
    return patch_meta


def _draw_corner_reaction_custom(
    draw: Any,
    kind: str,
    cx: float,
    gy: float,
    s: float,
) -> Dict[str, Any]:
    """Draw crisp volumetric airborne reaction poses (thrown_lift, thrown_spin) for 30f V4 enemies."""
    mh = 216.0 * s
    if kind == "thrown_lift":
        # Hoisted overhead horizontally / arched back over hero's shoulders, knees tucked up, arms flailing
        hip = (cx + 4 * s, gy - 118 * s)
        sh = (cx - 44 * s, gy - 106 * s)
        head = (cx - 74 * s, gy - 90 * s)
        knee_n = (cx + 44 * s, gy - 134 * s)
        foot_n = (cx + 78 * s, gy - 112 * s)
        knee_f = (cx + 36 * s, gy - 150 * s)
        foot_f = (cx + 68 * s, gy - 132 * s)
        near_hand = (cx - 16 * s, gy - 152 * s)
        far_hand = (cx - 56 * s, gy - 148 * s)
        draw_capsule(draw, hip, knee_f, 12 * s, 9 * s, FAR_FILL, FAR_OUTLINE, 2)
        draw_capsule(draw, knee_f, foot_f, 9 * s, 7 * s, FAR_FILL, FAR_OUTLINE, 2)
        draw_capsule(draw, sh, far_hand, 9 * s, 7 * s, FAR_FILL, FAR_OUTLINE, 2)
        draw_capsule(draw, hip, sh, 20 * s, 18 * s, TORSO_FILL, TORSO_OUTLINE, 3)
        draw.ellipse([head[0] - 18 * s, head[1] - 18 * s, head[0] + 18 * s, head[1] + 18 * s], fill=HEAD_FILL, outline=TORSO_OUTLINE, width=2)
        draw_capsule(draw, hip, knee_n, 13 * s, 10 * s, NEAR_FILL, NEAR_OUTLINE, 2)
        draw_capsule(draw, knee_n, foot_n, 10 * s, 8 * s, NEAR_FILL, NEAR_OUTLINE, 2)
        draw_capsule(draw, sh, near_hand, 10 * s, 8 * s, NEAR_FILL, NEAR_OUTLINE, 2)
        return dict(near_hand=near_hand, far_hand=far_hand, head_c=head, hip=hip, mh=mh)
    # thrown_spin: tight horizontal tumbling bowling-ball missile flight pose centered inside cell
    hip = (cx - 10 * s, gy - 116 * s)
    sh = (cx + 30 * s, gy - 122 * s)
    head = (cx + 58 * s, gy - 114 * s)
    knee_n = (cx - 46 * s, gy - 134 * s)
    foot_n = (cx - 72 * s, gy - 110 * s)
    knee_f = (cx - 38 * s, gy - 100 * s)
    foot_f = (cx - 68 * s, gy - 92 * s)
    near_hand = (cx + 12 * s, gy - 150 * s)
    far_hand = (cx + 42 * s, gy - 152 * s)
    draw_capsule(draw, hip, knee_f, 11 * s, 9 * s, FAR_FILL, FAR_OUTLINE, 2)
    draw_capsule(draw, knee_f, foot_f, 9 * s, 7 * s, FAR_FILL, FAR_OUTLINE, 2)
    draw_capsule(draw, sh, far_hand, 9 * s, 7 * s, FAR_FILL, FAR_OUTLINE, 2)
    draw_capsule(draw, hip, sh, 19 * s, 17 * s, TORSO_FILL, TORSO_OUTLINE, 3)
    draw.ellipse([head[0] - 18 * s, head[1] - 18 * s, head[0] + 18 * s, head[1] + 18 * s], fill=HEAD_FILL, outline=TORSO_OUTLINE, width=2)
    draw_capsule(draw, hip, knee_n, 12 * s, 9 * s, NEAR_FILL, NEAR_OUTLINE, 2)
    draw_capsule(draw, knee_n, foot_n, 9 * s, 7 * s, NEAR_FILL, NEAR_OUTLINE, 2)
    draw_capsule(draw, sh, near_hand, 9 * s, 7 * s, NEAR_FILL, NEAR_OUTLINE, 2)
    return dict(near_hand=near_hand, far_hand=far_hand, head_c=head, hip=hip, mh=mh)


def generate_corner_grapple_guide(out_dir: Path) -> Dict[str, Any]:
    """Generate 4x2 patch guide for Corner Punk's 6 new grapple/throw reaction frames (slots 24..29) + 2 scale refs."""
    out_dir.mkdir(parents=True, exist_ok=True)
    img, draw, cw, ch = build_grid_canvas(4, 2)
    sc = 1.08
    pin_feet = ((-32.0, 0.0), (28.0, 0.0))
    specs = [
        (24, "grappled_hold_0", ("pose", dict(pin_feet_ik=((-30.0, 0.0), (26.0, 0.0)), hip_dy=4.0, near_uarm=48, near_farm=98, far_uarm=58, far_farm=102, spine_lean=12.0, chest_twist=0.18, head_tilt=-6.0))),
        (25, "grappled_hold_1", ("pose", dict(pin_feet_ik=((-34.0, 0.0), (24.0, 0.0)), hip_dy=2.5, near_uarm=34, near_farm=86, far_uarm=46, far_farm=92, spine_lean=-8.0, chest_twist=0.28, head_tilt=-12.0))),
        (26, "grappled_gut_hit", ("pose", dict(pin_feet_ik=((-28.0, 0.0), (22.0, 0.0)), hip_dy=10.0, near_uarm=24, near_farm=12, far_uarm=32, far_farm=18, spine_lean=38.0, chest_twist=0.15, head_tilt=22.0))),
        (27, "thrown_lift", ("custom", "thrown_lift")),
        (28, "thrown_spin", ("custom", "thrown_spin")),
        (29, "grapple_break", ("pose", dict(pin_feet_ik=((-36.0, 0.0), (32.0, 0.0)), hip_dy=3.0, near_uarm=74, near_farm=90, far_uarm=82, far_farm=92, spine_lean=10.0, chest_twist=-0.22))),
        (-1, "scale_ref_0", ("pose", dict(pin_feet_ik=pin_feet, hip_dy=0.0, near_uarm=-4, near_farm=86, far_uarm=24, far_farm=108, spine_lean=2.0, chest_twist=0.30))),
        (-2, "scale_ref_1", ("pose", dict(pin_feet_ik=pin_feet, hip_dy=-1.5, near_uarm=-6, near_farm=90, far_uarm=26, far_farm=112, spine_lean=1.5, chest_twist=0.31))),
    ]
    for idx, (slot, label, (mode, payload)) in enumerate(specs):
        c, r = idx % 4, idx // 4
        cx = (c + 0.50) * cw
        gy = int((r + 0.90) * ch)
        if mode == "pose":
            draw_mannequin_3q(draw, "neutral", cx, gy, sc, payload)
        else:
            _draw_corner_reaction_custom(draw, payload, cx, gy, sc)
    guide_path = out_dir / "patch_corner_grapple.png"
    img.save(guide_path, format="PNG")
    patch_meta = {
        "schemaVersion": 1,
        "target": "enemy-corner",
        "patches": [{
            "sheet": "patch_corner_grapple",
            "cols": 4,
            "rows": 2,
            "slots": [s[0] for s in specs],
            "labels": [s[1] for s in specs],
            "scale_anchor_indices": [6, 7],
            "guide_path": str(guide_path),
        }],
    }
    meta_path = out_dir / "corner_patches.json"
    meta_path.write_text(json.dumps(patch_meta, indent=2) + "\n", encoding="utf-8")
    print(f"Generated Corner Punk grapple/throw patch guide -> {guide_path}")
    return patch_meta


def _draw_corner_tumble_ball(
    draw: Any,
    angle_deg: float,
    cx: float,
    cy: float,
    s: float,
) -> None:
    """Draw a tightly curled / hurdled-around-self spinning cannonball mannequin rotated by angle_deg."""
    rad = math.radians(angle_deg)
    ca, sa = math.cos(rad), math.sin(rad)

    def rot(lx: float, ly: float) -> Tuple[float, float]:
        return (cx + (lx * ca - ly * sa) * s, cy + (lx * sa + ly * ca) * s)

    # Compact curled ball (~92px wide x 82px tall before scaling) around (0, 0)
    hip = rot(-24, 6)
    sh = rot(2, -22)
    head = rot(24, -18)
    knee_n = rot(16, 18)
    foot_n = rot(-8, 28)
    knee_f = rot(22, 8)
    foot_f = rot(2, 22)
    elbow_n = rot(18, -2)
    hand_n = rot(10, 14)
    elbow_f = rot(26, -6)
    hand_f = rot(18, 10)

    draw_capsule(draw, hip, knee_f, 11 * s, 9 * s, FAR_FILL, FAR_OUTLINE, 2)
    draw_capsule(draw, knee_f, foot_f, 9 * s, 7 * s, FAR_FILL, FAR_OUTLINE, 2)
    draw_capsule(draw, sh, elbow_f, 9 * s, 7 * s, FAR_FILL, FAR_OUTLINE, 2)
    draw_capsule(draw, elbow_f, hand_f, 7 * s, 6 * s, FAR_FILL, FAR_OUTLINE, 2)
    draw_capsule(draw, hip, sh, 19 * s, 17 * s, TORSO_FILL, TORSO_OUTLINE, 3)
    draw.ellipse([head[0] - 18 * s, head[1] - 18 * s, head[0] + 18 * s, head[1] + 18 * s], fill=HEAD_FILL, outline=TORSO_OUTLINE, width=2)
    draw_capsule(draw, hip, knee_n, 12 * s, 9 * s, NEAR_FILL, NEAR_OUTLINE, 2)
    draw_capsule(draw, knee_n, foot_n, 9 * s, 7 * s, NEAR_FILL, NEAR_OUTLINE, 2)
    draw_capsule(draw, sh, elbow_n, 10 * s, 8 * s, NEAR_FILL, NEAR_OUTLINE, 2)
    draw_capsule(draw, elbow_n, hand_n, 8 * s, 6 * s, NEAR_FILL, NEAR_OUTLINE, 2)


def _draw_corner_tumble_extra(
    draw: Any,
    kind: str,
    cx: float,
    cy: float,
    s: float,
) -> None:
    """Draw airborne rebound sprawl (slot 34) and second hoist panic flail (slot 35)."""
    if kind == "thrown_rebound":
        hip = (cx, cy + 4 * s)
        sh = (cx - 18 * s, cy - 22 * s)
        head = (cx - 32 * s, cy - 40 * s)
        knee_n = (cx + 28 * s, cy + 20 * s)
        foot_n = (cx + 50 * s, cy + 8 * s)
        knee_f = (cx + 34 * s, cy - 6 * s)
        foot_f = (cx + 58 * s, cy - 18 * s)
        hand_n = (cx - 56 * s, cy - 2 * s)
        hand_f = (cx + 12 * s, cy - 52 * s)
        draw_capsule(draw, hip, knee_f, 11 * s, 9 * s, FAR_FILL, FAR_OUTLINE, 2)
        draw_capsule(draw, knee_f, foot_f, 9 * s, 7 * s, FAR_FILL, FAR_OUTLINE, 2)
        draw_capsule(draw, sh, hand_f, 9 * s, 7 * s, FAR_FILL, FAR_OUTLINE, 2)
        draw_capsule(draw, hip, sh, 19 * s, 17 * s, TORSO_FILL, TORSO_OUTLINE, 3)
        draw.ellipse([head[0] - 18 * s, head[1] - 18 * s, head[0] + 18 * s, head[1] + 18 * s], fill=HEAD_FILL, outline=TORSO_OUTLINE, width=2)
        draw_capsule(draw, hip, knee_n, 12 * s, 9 * s, NEAR_FILL, NEAR_OUTLINE, 2)
        draw_capsule(draw, knee_n, foot_n, 9 * s, 7 * s, NEAR_FILL, NEAR_OUTLINE, 2)
        draw_capsule(draw, sh, hand_n, 10 * s, 8 * s, NEAR_FILL, NEAR_OUTLINE, 2)
        return
    # thrown_lift_flail: overhead horizontal panic flail with knees kicked high & arms wide
    hip = (cx + 6 * s, cy + 12 * s)
    sh = (cx - 42 * s, cy + 8 * s)
    head = (cx - 72 * s, cy - 6 * s)
    knee_n = (cx + 40 * s, cy - 18 * s)
    foot_n = (cx + 68 * s, cy - 42 * s)
    knee_f = (cx + 48 * s, cy - 4 * s)
    foot_f = (cx + 76 * s, cy - 18 * s)
    hand_n = (cx - 20 * s, cy - 46 * s)
    hand_f = (cx - 64 * s, cy - 44 * s)
    draw_capsule(draw, hip, knee_f, 11 * s, 9 * s, FAR_FILL, FAR_OUTLINE, 2)
    draw_capsule(draw, knee_f, foot_f, 9 * s, 7 * s, FAR_FILL, FAR_OUTLINE, 2)
    draw_capsule(draw, sh, hand_f, 9 * s, 7 * s, FAR_FILL, FAR_OUTLINE, 2)
    draw_capsule(draw, hip, sh, 19 * s, 17 * s, TORSO_FILL, TORSO_OUTLINE, 3)
    draw.ellipse([head[0] - 18 * s, head[1] - 18 * s, head[0] + 18 * s, head[1] + 18 * s], fill=HEAD_FILL, outline=TORSO_OUTLINE, width=2)
    draw_capsule(draw, hip, knee_n, 12 * s, 9 * s, NEAR_FILL, NEAR_OUTLINE, 2)
    draw_capsule(draw, knee_n, foot_n, 9 * s, 7 * s, NEAR_FILL, NEAR_OUTLINE, 2)
    draw_capsule(draw, sh, hand_n, 10 * s, 8 * s, NEAR_FILL, NEAR_OUTLINE, 2)


def generate_corner_tumble_guide(out_dir: Path) -> Dict[str, Any]:
    """Generate 4x2 patch guide for Corner Punk 4f hurdled somersault (30..33), rebound (34), hoist flail (35) + 2 scale refs."""
    out_dir.mkdir(parents=True, exist_ok=True)
    img, draw, cw, ch = build_grid_canvas(4, 2)
    sc = 1.08
    pin_feet = ((-32.0, 0.0), (28.0, 0.0))
    specs = [
        (30, "tumble_0", ("ball", 0.0)),
        (31, "tumble_1", ("ball", 90.0)),
        (32, "tumble_2", ("ball", 180.0)),
        (33, "tumble_3", ("ball", 270.0)),
        (34, "thrown_rebound", ("extra", "thrown_rebound")),
        (35, "thrown_lift_flail", ("extra", "thrown_lift_flail")),
        (-1, "scale_ref_0", ("pose", dict(pin_feet_ik=pin_feet, hip_dy=0.0, near_uarm=-4, near_farm=86, far_uarm=24, far_farm=108, spine_lean=2.0, chest_twist=0.30))),
        (-2, "scale_ref_1", ("pose", dict(pin_feet_ik=pin_feet, hip_dy=-1.5, near_uarm=-6, near_farm=90, far_uarm=26, far_farm=112, spine_lean=1.5, chest_twist=0.31))),
    ]
    for idx, (slot, label, (mode, payload)) in enumerate(specs):
        c, r = idx % 4, idx // 4
        cx = (c + 0.50) * cw
        cy = (r + 0.50) * ch
        gy = int((r + 0.90) * ch)
        if mode == "ball":
            _draw_corner_tumble_ball(draw, payload, cx, cy, sc * 1.15)
        elif mode == "extra":
            _draw_corner_tumble_extra(draw, payload, cx, cy, sc)
        else:
            draw_mannequin_3q(draw, "neutral", cx, gy, sc, payload)
    guide_path = out_dir / "patch_corner_tumble.png"
    img.save(guide_path, format="PNG")
    patch_meta = {
        "schemaVersion": 1,
        "target": "enemy-corner",
        "patches": [{
            "sheet": "patch_corner_tumble",
            "cols": 4,
            "rows": 2,
            "slots": [s[0] for s in specs],
            "labels": [s[1] for s in specs],
            "scale_anchor_indices": [6, 7],
            "guide_path": str(guide_path),
        }],
    }
    meta_path = out_dir / "corner_tumble_patches.json"
    meta_path.write_text(json.dumps(patch_meta, indent=2) + "\n", encoding="utf-8")
    print(f"Generated Corner Punk tumble/flail patch guide -> {guide_path}")
    return patch_meta


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate v4 upright pose guides and master reference cards.")
    parser.add_argument("--out-dir", type=Path, default=DEFAULT_OUT)
    parser.add_argument("--pilot", action="store_true", default=True)
    parser.add_argument("--danny-patches", action="store_true", help="Regenerate Danny walk + dodge/special_def/knockdown patch guides only.")
    parser.add_argument("--corner-grapple", action="store_true", help="Generate Corner Punk 6-frame grapple/throw patch guide (slots 24..29).")
    parser.add_argument("--corner-tumble", action="store_true", help="Generate Corner Punk 4f hurdled tumble + rebound + hoist flail patch guide (slots 30..35).")
    args = parser.parse_args()
    out_dir: Path = args.out_dir
    out_dir.mkdir(parents=True, exist_ok=True)

    if args.danny_patches:
        generate_danny_patch_guides(out_dir)
        return
    if args.corner_grapple:
        generate_corner_grapple_guide(out_dir)
        return
    if args.corner_tumble:
        generate_corner_tumble_guide(out_dir)
        return

    # Master reference cards anchored directly to current canonical idle frames
    build_master_reference_card("danny", SPR_DIR / "hero-danny.png", 120, 120, 8, 8, out_dir / "ref_danny_master.png")
    build_master_reference_card("boss-baki", SPR_DIR / "boss-baki.png", 144, 144, 0, 4, out_dir / "ref_baki_master.png")
    build_master_reference_card("enemy-corner", SPR_DIR / "enemy-corner.png", 120, 120, 0, 4, out_dir / "ref_corner_master.png")

    danny_entries, _ = generate_danny_guides(out_dir)
    baki_entries = generate_baki_guides(out_dir)
    corner_entries = generate_corner_guides(out_dir)

    manifest = {
        "schemaVersion": 1,
        "sheets": danny_entries + baki_entries + corner_entries,
    }
    m_path = out_dir / "manifest.json"
    m_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(
        f"Generated {len(danny_entries)} Danny guides (100f), "
        f"{len(baki_entries)} Baki guides (48f), "
        f"{len(corner_entries)} Corner guides (24f), + 3 master ref cards -> {m_path}"
    )


if __name__ == "__main__":
    main()
