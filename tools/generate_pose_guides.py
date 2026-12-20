#!/usr/bin/env python3
"""
Streets of Grump v3.0 — Programmatic 3/4 Volumetric Pose-Guide Blueprint Generator.

Pure Python + Pillow (zero numpy dependency). Generates crisp 1344x756 (16:9)
color-coded 3/4 anatomical mannequin guide sheets used as reference images for
generate_image so AI sprite sheets achieve:
  - True 3/4 oblique brawler volume (chest turned ~30 deg toward camera, NEVER 90 deg flat!)
  - Guaranteed opposite-leg / opposite-arm bipedal cycles (Cyan = far/left, Orange = near/right)
  - Natural forward momentum spine lean (8-11 deg walk, 20-24 deg sprint)
  - True knee-flex vertical hip-bob with pinned ground contact line
  - Phase-lagged secondary motion S-curve waves for Danny's cape & Brian's crimson scarf
  - ZERO text labels inside cells (eliminating stray AI text artifacts!)

Usage:
  python3 tools/generate_pose_guides.py --out-dir /tmp/hero_hd_guides --heroes danny brian
"""

from __future__ import annotations

import argparse
import math
from pathlib import Path
from typing import Dict, List, Optional, Tuple
from PIL import Image, ImageDraw

SHEET_W = 1344
SHEET_H = 756

BG_COLOR = (232, 236, 244)
GRID_COLOR = (204, 212, 228)
GROUND_COLOR = (130, 146, 176)
HEAD_GUIDE_COLOR = (196, 204, 220)

# Color-coded volumetric limb palette (Far/Left = Cyan, Near/Right = Orange, Torso = Slate, Cloth = Crimson)
FAR_FILL = (34, 152, 226)
FAR_OUTLINE = (16, 88, 148)
NEAR_FILL = (242, 142, 28)
NEAR_OUTLINE = (148, 72, 10)
TORSO_FILL = (86, 98, 126)
TORSO_OUTLINE = (38, 44, 62)
HEAD_FILL = (104, 118, 148)
STERNUM_GOLD = (242, 184, 48)
CLOTH_FILL = (218, 44, 58)
CLOTH_OUTLINE = (128, 18, 30)
AFRO_FILL = (124, 74, 44)
AFRO_OUTLINE = (72, 38, 20)
ARIN_HAIR_FILL = (102, 62, 36)
ARIN_HAIR_OUTLINE = (56, 32, 18)
BLONDE_FILL = (246, 214, 92)
BLONDE_OUTLINE = (164, 128, 32)
HOODIE_COLLAR_FILL = (164, 42, 54)
HOODIE_COLLAR_OUTLINE = (96, 20, 30)


def deg2rad(d: float) -> float:
    return d * math.pi / 180.0


def rot_pt(ox: float, oy: float, length: float, angle_deg_from_down: float) -> Tuple[float, float]:
    """
    Compute endpoint given origin (ox, oy), segment length, and angle in degrees
    measured from straight DOWN (+Y): positive angles swing RIGHT (+X, forward),
    negative angles swing LEFT (-X, backward).
    """
    rad = deg2rad(angle_deg_from_down)
    return (ox + math.sin(rad) * length, oy + math.cos(rad) * length)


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
    """Draw a smooth volumetric tapered limb capsule between p0 and p1."""
    x0, y0 = p0
    x1, y1 = p1
    dx, dy = x1 - x0, y1 - y0
    dist = math.hypot(dx, dy)
    if dist < 1e-3:
        draw.ellipse([x0 - r0, y0 - r0, x0 + r0, y0 + r0], fill=fill, outline=outline, width=outline_w)
        return
    nx, ny = -dy / dist, dx / dist
    poly = [
        (x0 + nx * r0, y0 + ny * r0),
        (x1 + nx * r1, y1 + ny * r1),
        (x1 - nx * r1, y1 - ny * r1),
        (x0 - nx * r0, y0 - ny * r0),
    ]
    # Outer stroke via dilated circles + quad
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
    # Inner fill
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
    facing: float = 1.0,
) -> None:
    """Draw a crisp boot/foot volume anchored at ankle."""
    ax, ay = ankle
    rad = deg2rad(toe_angle_deg)
    tx = ax + math.cos(rad) * 20 * scale * facing
    ty = ay + math.sin(rad) * 20 * scale
    hx = ax - math.cos(rad) * 7 * scale * facing
    hy = ay - math.sin(rad) * 7 * scale
    draw_capsule(draw, (hx, hy + 4 * scale), (tx, ty + 4 * scale), 6.5 * scale, 5.0 * scale, fill, outline, 2)


def draw_cloth_ribbon(
    draw: ImageDraw.ImageDraw,
    hero: str,
    shoulder: Tuple[float, float],
    neck: Tuple[float, float],
    scale: float,
    wave_phase: float,
    billow_x: float = 1.0,
    lift_y: float = 0.0,
    spin_wrap: bool = False,
) -> None:
    """
    Draw secondary-motion silhouette guide:
      - Danny: flowing crimson superhero cape with phase-lagged S-curve wave
      - Brian: twin trailing crimson ninja scarf ribbons with whip phase
      - Arin: subtle hoodie tail / collar drape
    """
    sx, sy = shoulder
    nx, ny = neck
    s = scale
    w1 = math.sin(wave_phase)
    w2 = math.sin(wave_phase * 2.0 + 0.6)

    if hero == "danny":
        if spin_wrap:
            # Swirling cape arc for Danny's Starlight Spin alt frame
            pts = [
                (sx - 6 * s, sy),
                (sx - 54 * s, sy + 24 * s),
                (sx - 66 * s, sy + 92 * s),
                (sx - 24 * s, sy + 114 * s),
                (sx + 48 * s, sy + 98 * s),
                (sx + 56 * s, sy + 36 * s),
                (sx + 16 * s, sy + 4 * s),
            ]
            draw.polygon(pts, fill=CLOTH_FILL, outline=CLOTH_OUTLINE)
            return
        # Flowing heroic S-curve cape behind shoulder
        b = max(0.55, billow_x)
        top_x = sx - 8 * s
        top_y = sy - 2 * s
        mid_x = top_x - (28 * b + 7 * w1) * s
        mid_y = top_y + (56 + lift_y * 0.55 + 5 * w2) * s
        hem_outer_x = top_x - (56 * b + 11 * w1) * s
        hem_outer_y = top_y + (116 + lift_y + 7 * w1) * s
        hem_mid_x = top_x - (34 * b + 6 * w2) * s
        hem_mid_y = top_y + (108 + lift_y * 0.9 - 6 * w2) * s
        hem_inner_x = top_x - (10 * b - 3 * w1) * s
        hem_inner_y = top_y + (112 + lift_y * 0.8 + 4 * w1) * s
        pts = [
            (top_x + 12 * s, top_y + 2 * s),
            (top_x - 2 * s, top_y),
            (mid_x, mid_y),
            (hem_outer_x, hem_outer_y),
            (hem_mid_x, hem_mid_y),
            (hem_inner_x, hem_inner_y),
            (sx + 4 * s, sy + 44 * s),
        ]
        draw.polygon(pts, fill=CLOTH_FILL, outline=CLOTH_OUTLINE)
        # Inner fold highlight curve
        draw.line([(top_x + 2 * s, top_y + 8 * s), (hem_mid_x, hem_mid_y)], fill=CLOTH_OUTLINE, width=2)

    elif hero == "brian":
        # Smoothly tapered flowing twin crimson ninja scarf ribbons (curved S-wave, NEVER straight sticks!)
        b = max(0.80, billow_x)
        for idx, (y_off, len_mult, phase_off) in enumerate([(0.0, 1.05, 0.0), (9.0, 0.88, 1.0)]):
            pts_top: List[Tuple[float, float]] = []
            pts_bot: List[Tuple[float, float]] = []
            ph = wave_phase + phase_off
            steps = 6
            for k in range(steps + 1):
                u = k / float(steps)
                px_x = nx - (6 + u * 44 * b * len_mult) * s
                wave_y = math.sin(ph - u * 2.6) * (5.5 * u) + idx * (3.5 + 4.5 * u)
                py_c = ny + (y_off + lift_y * 0.30 * u + wave_y) * s
                half_t = (5.0 * (1.0 - 0.68 * u)) * s  # Graceful cloth taper toward fluttering tip
                pts_top.append((px_x, py_c - half_t))
                pts_bot.append((px_x, py_c + half_t))
            poly = pts_top + list(reversed(pts_bot))
            draw.polygon(poly, fill=CLOTH_FILL, outline=CLOTH_OUTLINE)


    elif hero == "arin":
        # Bunched open-hoodie collar draped cleanly behind neck/upper shoulders (NO cape/scarf!)
        collar_pts = [
            (nx - 14 * s, ny + 2 * s),
            (nx - 24 * s, ny + 12 * s),
            (nx - 18 * s, ny + 26 * s),
            (sx - 6 * s, sy + 20 * s),
            (nx + 4 * s, ny + 10 * s),
        ]
        draw.polygon(collar_pts, fill=HOODIE_COLLAR_FILL, outline=HOODIE_COLLAR_OUTLINE)


def draw_mannequin_3q(
    draw: ImageDraw.ImageDraw,
    hero: str,
    cx: float,
    ground_y: float,
    scale: float,
    pose: Dict,
) -> None:
    """
    Render a volumetric 3/4 brawler mannequin into a cell.

    Pose dict keys (all angles in deg from straight down; + swings forward/right):
      hip_dx, hip_dy     : pelvis offset from (cx, ground_y - 134*scale)
      spine_lean         : forward tilt in deg (+ = lean forward right)
      chest_twist        : 3/4 chest turn offset (-1..+1 shifts shoulders/sternum)
      head_tilt          : head pitch/yaw offset (optional)
      near_thigh, near_shin, near_foot : angles for near/right leg (ORANGE)
      far_thigh, far_shin, far_foot    : angles for far/left leg (CYAN)
      near_uarm, near_farm             : angles for near/right arm (ORANGE)
      far_uarm, far_farm               : angles for far/left arm (CYAN)
      cape_phase, cape_billow, cape_lift, spin_wrap : cloth secondary motion
      pin_lowest_foot    : if True (default), vertically translate pose so lowest foot touches ground_y!
      air_y_offset       : vertical lift above ground_y for jumps/flight frames
      tuck_roll          : if True, draw compact curled somersault ball
      look_back          : if True, turn head/sternum looking back-left (for back_attack)
    """
    s = scale
    is_arin = hero == "arin"
    torso_w_mult = 1.08 if is_arin else 1.0

    if pose.get("tuck_roll"):
        # Full-volume curled mid-air combat roll / shoulder-tuck somersault
        rcx = cx + pose.get("hip_dx", 0) * s
        rcy = ground_y - pose.get("roll_h", 96) * s
        rot = pose.get("roll_rot", 0.0)
        roll_scale = 1.40 if is_arin else 1.16
        rs = s * roll_scale
        # Trailing cloth / hoodie collar swirl
        draw_cloth_ribbon(
            draw, hero, (rcx - 10 * rs, rcy - 10 * rs), (rcx - 4 * rs, rcy - 14 * rs),
            s, pose.get("cape_phase", 1.2), billow_x=1.25, lift_y=-24.0
        )
        # Far curled limbs
        draw.ellipse([rcx - 38 * rs, rcy - 32 * rs, rcx + 36 * rs, rcy + 36 * rs], fill=FAR_FILL, outline=FAR_OUTLINE, width=3)
        # Curled torso core (stocky full-volume shoulder tuck!)
        draw.ellipse([rcx - 33 * rs, rcy - 30 * rs, rcx + 33 * rs, rcy + 28 * rs], fill=TORSO_FILL, outline=TORSO_OUTLINE, width=3)
        # Tucked head near front/bottom of roll
        hx = rcx + math.cos(deg2rad(rot)) * 22 * rs
        hy = rcy + math.sin(deg2rad(rot)) * 20 * rs
        if hero == "danny":
            draw.ellipse([hx - 24 * rs, hy - 24 * rs, hx + 24 * rs, hy + 24 * rs], fill=AFRO_FILL, outline=AFRO_OUTLINE, width=2)
        elif is_arin:
            draw.ellipse([hx - 20 * rs, hy - 20 * rs, hx + 18 * rs, hy + 16 * rs], fill=ARIN_HAIR_FILL, outline=ARIN_HAIR_OUTLINE, width=2)
        draw.ellipse([hx - 15 * rs, hy - 15 * rs, hx + 15 * rs, hy + 15 * rs], fill=HEAD_FILL, outline=TORSO_OUTLINE, width=2)
        if is_arin:
            draw.polygon(
                [(hx - 2 * rs, hy - 18 * rs), (hx + 14 * rs, hy - 14 * rs), (hx + 10 * rs, hy - 6 * rs), (hx - 4 * rs, hy - 10 * rs)],
                fill=BLONDE_FILL, outline=BLONDE_OUTLINE,
            )
        # Near tucked knee + arm wrapping the roll
        kx = rcx - math.cos(deg2rad(rot)) * 24 * rs
        ky = rcy - math.sin(deg2rad(rot)) * 18 * rs
        draw_capsule(draw, (rcx, rcy + 6 * rs), (kx, ky), 12.5 * rs, 9.5 * rs, NEAR_FILL, NEAR_OUTLINE, 2)
        draw_capsule(draw, (kx, ky), (rcx + 12 * rs, rcy + 24 * rs), 9.5 * rs, 7.5 * rs, NEAR_FILL, NEAR_OUTLINE, 2)
        return

    thigh_len = (54 if is_arin else 56) * s
    shin_len = (52 if is_arin else 54) * s
    torso_len = (68 if is_arin else 66) * s
    uarm_len = (43 if is_arin else 42) * s
    farm_len = 38 * s

    hip_x = cx + pose.get("hip_dx", 0.0) * s
    hip_y = ground_y - 122 * s + pose.get("hip_dy", 0.0) * s
    spine_lean = pose.get("spine_lean", 8.0)
    twist = pose.get("chest_twist", 0.0)
    look_back = bool(pose.get("look_back", False))

    # Pelvis joint offsets (3/4 oblique separation between near & far hip!)
    far_hip = (hip_x + (7 + twist * 4) * s * torso_w_mult, hip_y - 2 * s)
    near_hip = (hip_x - (8 + twist * 4) * s * torso_w_mult, hip_y + 2 * s)

    # Legs kinematics
    far_knee = rot_pt(far_hip[0], far_hip[1], thigh_len, pose["far_thigh"])
    far_ankle = rot_pt(far_knee[0], far_knee[1], shin_len, pose["far_shin"])
    near_knee = rot_pt(near_hip[0], near_hip[1], thigh_len, pose["near_thigh"])
    near_ankle = rot_pt(near_knee[0], near_knee[1], shin_len, pose["near_shin"])

    # Pin lowest foot exactly to ground_y unless airborne!
    if pose.get("pin_lowest_foot", True):
        lowest_y = max(far_ankle[1], near_ankle[1]) + 10 * s
        dy_shift = (ground_y - lowest_y) - pose.get("air_y_offset", 0.0) * s
    else:
        dy_shift = -pose.get("air_y_offset", 0.0) * s

    hip_y += dy_shift
    far_hip = (far_hip[0], far_hip[1] + dy_shift)
    near_hip = (near_hip[0], near_hip[1] + dy_shift)
    far_knee = (far_knee[0], far_knee[1] + dy_shift)
    far_ankle = (far_ankle[0], far_ankle[1] + dy_shift)
    near_knee = (near_knee[0], near_knee[1] + dy_shift)
    near_ankle = (near_ankle[0], near_ankle[1] + dy_shift)

    # Spine -> shoulders & neck (note: spine goes UP, so angle = 180 - spine_lean)
    sh_center = rot_pt(hip_x, hip_y, torso_len, 180.0 - spine_lean)
    neck = rot_pt(sh_center[0], sh_center[1], 14 * s, 180.0 - spine_lean * 0.75)
    head_c = rot_pt(neck[0], neck[1], 21 * s, 180.0 - spine_lean * 0.35 + pose.get("head_tilt", 0.0))

    # 3/4 oblique shoulder separation (broad athletic brawler chest; stockier 1.08x on Arin!)
    far_sh = (sh_center[0] + (19 - twist * 5) * s * torso_w_mult, sh_center[1] - 2 * s)
    near_sh = (sh_center[0] - (18 - twist * 5) * s * torso_w_mult, sh_center[1] + 3 * s)

    # Arms kinematics
    far_elbow = rot_pt(far_sh[0], far_sh[1], uarm_len, pose["far_uarm"])
    far_hand = rot_pt(far_elbow[0], far_elbow[1], farm_len, pose["far_farm"])
    near_elbow = rot_pt(near_sh[0], near_sh[1], uarm_len, pose["near_uarm"])
    near_hand = rot_pt(near_elbow[0], near_elbow[1], farm_len, pose["near_farm"])

    # ---- PAINTER'S ORDER (Back to Front for unmistakable 3/4 depth!) ----

    # 1. Flowing cape / scarf / Arin hoodie collar behind torso
    draw_cloth_ribbon(
        draw,
        hero,
        near_sh,
        neck,
        s,
        wave_phase=pose.get("cape_phase", 0.0),
        billow_x=pose.get("cape_billow", 1.0),
        lift_y=pose.get("cape_lift", 0.0),
        spin_wrap=bool(pose.get("spin_wrap", False)),
    )

    # 2. Far Arm (CYAN)
    arm_m = 1.08 if is_arin else 1.0
    draw_capsule(draw, far_sh, far_elbow, 9.5 * s * arm_m, 7.5 * s * arm_m, FAR_FILL, FAR_OUTLINE, 2)
    draw_capsule(draw, far_elbow, far_hand, 7.5 * s * arm_m, 6.0 * s * arm_m, FAR_FILL, FAR_OUTLINE, 2)
    draw.ellipse(
        [far_hand[0] - 7 * s * arm_m, far_hand[1] - 7 * s * arm_m, far_hand[0] + 7 * s * arm_m, far_hand[1] + 7 * s * arm_m],
        fill=FAR_FILL, outline=FAR_OUTLINE, width=2,
    )

    # 3. Far Leg (CYAN)
    draw_capsule(draw, far_hip, far_knee, 12.5 * s * arm_m, 9.5 * s * arm_m, FAR_FILL, FAR_OUTLINE, 2)
    draw_capsule(draw, far_knee, far_ankle, 9.5 * s * arm_m, 6.5 * s * arm_m, FAR_FILL, FAR_OUTLINE, 2)
    draw_boot(draw, far_ankle, pose.get("far_foot", 0.0), s, FAR_FILL, FAR_OUTLINE, facing=1.0)

    # 4. Pelvis + 3/4 Volumetric Ribcage Torso (SLATE + Gold 3/4 sternum guide line!)
    pw_pad = 10 * s * torso_w_mult
    pelvis_poly = [
        (near_hip[0] - pw_pad, near_hip[1] - 12 * s),
        (far_hip[0] + pw_pad, far_hip[1] - 12 * s),
        (far_hip[0] + 8 * s * torso_w_mult, far_hip[1] + 10 * s),
        (near_hip[0] - 8 * s * torso_w_mult, near_hip[1] + 10 * s),
    ]
    draw.polygon(pelvis_poly, fill=TORSO_FILL, outline=TORSO_OUTLINE)

    cw_pad = 9 * s * torso_w_mult
    chest_poly = [
        (near_sh[0] - cw_pad, near_sh[1] - 6 * s),
        (far_sh[0] + cw_pad, far_sh[1] - 6 * s),
        (far_hip[0] + cw_pad, far_hip[1] - 4 * s),
        (near_hip[0] - cw_pad, near_hip[1] - 4 * s),
    ]
    draw.polygon(chest_poly, fill=TORSO_FILL, outline=TORSO_OUTLINE)
    if is_arin:
        # Open-hoodie hem flap accents along waist corners so hoodie silhouette stays consistent
        draw.polygon(
            [
                (near_hip[0] - cw_pad - 3 * s, near_hip[1] - 12 * s),
                (near_hip[0] - cw_pad + 6 * s, near_hip[1] - 12 * s),
                (near_hip[0] - cw_pad + 4 * s, near_hip[1] + 4 * s),
                (near_hip[0] - cw_pad - 5 * s, near_hip[1] + 2 * s),
            ],
            fill=HOODIE_COLLAR_FILL, outline=HOODIE_COLLAR_OUTLINE,
        )
        draw.polygon(
            [
                (far_hip[0] + cw_pad - 5 * s, far_hip[1] - 12 * s),
                (far_hip[0] + cw_pad + 4 * s, far_hip[1] - 12 * s),
                (far_hip[0] + cw_pad + 5 * s, far_hip[1] + 3 * s),
                (far_hip[0] + cw_pad - 4 * s, far_hip[1] + 4 * s),
            ],
            fill=HOODIE_COLLAR_FILL, outline=HOODIE_COLLAR_OUTLINE,
        )

    # Bold 3/4 sternum centerline (+25% toward camera-right, or left when looking back!)
    stern_dir = -1.0 if look_back else 1.0
    st_top = (sh_center[0] + stern_dir * (8 - twist * 3) * s, sh_center[1] + 2 * s)
    st_bot = (hip_x + stern_dir * (6 - twist * 2) * s, hip_y - 4 * s)
    draw.line([st_top, st_bot], fill=STERNUM_GOLD, width=max(2, int(3.5 * s)))
    # Chest emblem dot (star for Danny, collar-V for Brian, tee-center for Arin)
    draw.ellipse(
        [st_top[0] - 5 * s, st_top[1] + 10 * s, st_top[0] + 5 * s, st_top[1] + 20 * s],
        fill=STERNUM_GOLD, outline=TORSO_OUTLINE, width=1,
    )

    # 5. Head (Danny afro / Arin messy shoulder-length hair + front blonde fringe / Brian sleek hood)
    if hero == "danny":
        draw.ellipse(
            [head_c[0] - 32 * s, head_c[1] - 34 * s, head_c[0] + 28 * s, head_c[1] + 18 * s],
            fill=AFRO_FILL, outline=AFRO_OUTLINE, width=2,
        )
    elif is_arin:
        # Messy tousled dark-brown hair sweeping back-down toward collar
        hair_poly = [
            (head_c[0] - 25 * s * stern_dir, head_c[1] + 12 * s),
            (head_c[0] - 26 * s * stern_dir, head_c[1] - 10 * s),
            (head_c[0] - 14 * s * stern_dir, head_c[1] - 25 * s),
            (head_c[0] + 12 * s * stern_dir, head_c[1] - 24 * s),
            (head_c[0] + 22 * s * stern_dir, head_c[1] - 10 * s),
            (head_c[0] + 10 * s * stern_dir, head_c[1] + 8 * s),
        ]
        draw.polygon(hair_poly, fill=ARIN_HAIR_FILL, outline=ARIN_HAIR_OUTLINE)

    draw.ellipse(
        [head_c[0] - 18 * s, head_c[1] - 20 * s, head_c[0] + 18 * s, head_c[1] + 20 * s],
        fill=HEAD_FILL, outline=TORSO_OUTLINE, width=2,
    )
    if is_arin:
        # Iconic bright blonde front hair streak over brow!
        fringe_poly = [
            (head_c[0] - 4 * s * stern_dir, head_c[1] - 23 * s),
            (head_c[0] + 15 * s * stern_dir, head_c[1] - 21 * s),
            (head_c[0] + 20 * s * stern_dir, head_c[1] - 11 * s),
            (head_c[0] + 6 * s * stern_dir, head_c[1] - 12 * s),
            (head_c[0] - 2 * s * stern_dir, head_c[1] - 16 * s),
        ]
        draw.polygon(fringe_poly, fill=BLONDE_FILL, outline=BLONDE_OUTLINE)

    # 3/4 face direction crosshair
    face_x = head_c[0] + stern_dir * 7 * s
    draw.line([(face_x, head_c[1] - 14 * s), (face_x, head_c[1] + 14 * s)], fill=STERNUM_GOLD, width=2)
    draw.line(
        [(head_c[0] - 8 * s, head_c[1] - 4 * s), (head_c[0] + 15 * s * stern_dir, head_c[1] - 4 * s)],
        fill=STERNUM_GOLD, width=2,
    )

    # 6. Near Leg (ORANGE — drawn IN FRONT of pelvis!)
    draw_capsule(draw, near_hip, near_knee, 13.5 * s * arm_m, 10.0 * s * arm_m, NEAR_FILL, NEAR_OUTLINE, 2)
    draw_capsule(draw, near_knee, near_ankle, 10.0 * s * arm_m, 7.0 * s * arm_m, NEAR_FILL, NEAR_OUTLINE, 2)
    draw_boot(draw, near_ankle, pose.get("near_foot", 0.0), s, NEAR_FILL, NEAR_OUTLINE, facing=-1.0 if look_back else 1.0)

    # 7. Near Arm (ORANGE — drawn IN FRONT of chest!)
    draw_capsule(draw, near_sh, near_elbow, 10.0 * s * arm_m, 8.0 * s * arm_m, NEAR_FILL, NEAR_OUTLINE, 2)
    draw_capsule(draw, near_elbow, near_hand, 8.0 * s * arm_m, 6.5 * s * arm_m, NEAR_FILL, NEAR_OUTLINE, 2)
    draw.ellipse(
        [near_hand[0] - 7.5 * s * arm_m, near_hand[1] - 7.5 * s * arm_m, near_hand[0] + 7.5 * s * arm_m, near_hand[1] + 7.5 * s * arm_m],
        fill=NEAR_FILL, outline=NEAR_OUTLINE, width=2,
    )


def build_grid_canvas(cols: int, rows: int) -> Tuple[Image.Image, ImageDraw.ImageDraw, int, int]:
    img = Image.new("RGB", (SHEET_W, SHEET_H), BG_COLOR)
    draw = ImageDraw.Draw(img)
    cw = SHEET_W // cols
    ch = SHEET_H // rows
    for c in range(1, cols):
        draw.line([(c * cw, 0), (c * cw, SHEET_H)], fill=GRID_COLOR, width=2)
    for r in range(1, rows):
        draw.line([(0, r * ch), (SHEET_W, r * ch)], fill=GRID_COLOR, width=2)
    # Subtle ground baseline & nominal head-top tick inside each cell
    for r in range(rows):
        gy = int((r + 0.89) * ch)
        hy = int((r + 0.14) * ch)
        draw.line([(0, gy), (SHEET_W, gy)], fill=GROUND_COLOR, width=2)
        draw.line([(0, hy), (SHEET_W, hy)], fill=HEAD_GUIDE_COLOR, width=1)
    return img, draw, cw, ch


def build_walk10_guide(hero: str) -> Image.Image:
    """
    Sheet 1 (5x2 = 10 poses): True 3/4 Organic Bipedal Walk Cycle!
      Row 0 (W0..W4): Step A — NEAR (Orange) leg leads forward, FAR (Cyan) arm swings forward
      Row 1 (W5..W9): Step B — FAR (Cyan) leg leads forward, NEAR (Orange) arm swings boldly forward!
    """
    img, draw, cw, ch = build_grid_canvas(5, 2)
    scale = 1.12 if hero == "danny" else 1.16

    # 5 kinematic phases for one half-step (lead_leg, trail_leg, lead_arm, trail_arm)
    # Note: In Step A, lead_leg=NEAR(Orange), trail_leg=FAR(Cyan), lead_arm=FAR(Cyan), trail_arm=NEAR(Orange)!
    half_step = [
        # 0: Contact (heel strike front, toe push back, balanced athletic swing)
        dict(lead_th=24, lead_sh=18, lead_ft=-16, trl_th=-18, trl_sh=-26, trl_ft=22,
             la_u=24, la_f=72, ta_u=-26, ta_f=6, lean=8.5, twist=0.55, billow=1.02, lift=-2.0),
        # 1: Down / Load (weight absorbs into bent front knee! Lowest hip, rich arm swing)
        dict(lead_th=34, lead_sh=-6, lead_ft=0, trl_th=-14, trl_sh=-42, trl_ft=34,
             la_u=32, la_f=84, ta_u=-34, ta_f=-4, lean=10.0, twist=0.68, billow=1.08, lift=-6.0),
        # 2: Passing (planted leg upright under hip, swinging knee tucked crisp & curved guard arms!)
        dict(lead_th=5, lead_sh=-2, lead_ft=0, trl_th=26, trl_sh=-50, trl_ft=18,
             la_u=16, la_f=70, ta_u=-8, ta_f=44, lean=8.0, twist=0.15, billow=0.98, lift=-3.0),
        # 3: High-Knee / Push-Off (PEAK vertical rise! planted heel lifting, swinging knee drives forward)
        dict(lead_th=-10, lead_sh=-16, lead_ft=16, trl_th=42, trl_sh=-20, trl_ft=10,
             la_u=-10, la_f=38, ta_u=18, ta_f=72, lean=9.0, twist=-0.40, billow=1.02, lift=1.0),
        # 4: Reach / Pre-Contact (front shin unfolding to strike, rear foot lifting off)
        dict(lead_th=-16, lead_sh=-28, lead_ft=26, trl_th=30, trl_sh=12, trl_ft=-12,
             la_u=-22, la_f=14, ta_u=26, ta_f=78, lean=9.5, twist=-0.55, billow=1.06, lift=-1.0),
    ]

    for i in range(10):
        c, r = i % 5, i // 5
        cx = (c + 0.52) * cw
        gy = int((r + 0.89) * ch)
        st = half_step[i % 5]
        # Phase-lagged continuous 10-frame S-wave for cape/scarf (+2 frame overlap lag!)
        cape_phase = ((i - 2) / 10.0) * math.tau
        if r == 0:
            # Step A: NEAR (Orange) leg leads, FAR (Cyan) arm swings forward
            near_u, near_f = st["ta_u"], st["ta_f"]
            far_u, far_f = st["la_u"], st["la_f"]
            if hero == "arin" and i in (3, 4):
                # Arin has no cape/scarf: strong forward brawler fist swing + rear elbow counter-swing
                # so 3/4 heavy brawler torso silhouette holds full volume across Step A -> B!
                near_u = 48 if i == 3 else 56
                near_f = 84 if i == 3 else 88
                far_u = -48 if i == 3 else -62
                far_f = -28 if i == 3 else -46
            pose = dict(
                near_thigh=st["lead_th"], near_shin=st["lead_sh"], near_foot=st["lead_ft"],
                far_thigh=st["trl_th"], far_shin=st["trl_sh"], far_foot=st["trl_ft"],
                far_uarm=far_u, far_farm=far_f,
                near_uarm=near_u, near_farm=near_f,
                spine_lean=st["lean"], chest_twist=st["twist"],
                cape_phase=cape_phase, cape_billow=st["billow"], cape_lift=st["lift"],
            )
        else:
            # Step B: FAR (Cyan) leg leads, NEAR (Orange) arm swings BOLDLY forward!
            near_u, near_f = st["la_u"], st["la_f"]
            far_u, far_f = st["ta_u"], st["ta_f"]
            if hero == "arin" and i in (5, 6, 7):
                # Bold heavy-brawler near-fist reach & visible trailing far-arm counter-swing!
                if i == 5:
                    near_u, near_f, far_u, far_f = 58, 86, -64, -50
                elif i == 6:
                    near_u, near_f, far_u, far_f = 64, 90, -68, -54
                else:  # i == 7 passing
                    near_u, near_f, far_u, far_f = 46, 84, -46, -28
            pose = dict(
                far_thigh=st["lead_th"], far_shin=st["lead_sh"], far_foot=st["lead_ft"],
                near_thigh=st["trl_th"], near_shin=st["trl_sh"], near_foot=st["trl_ft"],
                near_uarm=near_u, near_farm=near_f,
                far_uarm=far_u, far_farm=far_f,
                spine_lean=st["lean"], chest_twist=-st["twist"],
                cape_phase=cape_phase, cape_billow=st["billow"] + 0.04, cape_lift=st["lift"],
            )
        draw_mannequin_3q(draw, hero, cx, gy, scale, pose)

    return img


def build_loco_guide(hero: str) -> Image.Image:
    """
    Sheet 2 (5x2 = 10 poses):
      Cells 0..5: 6-Frame High-Velocity Sprint (S0..S5, 22 deg lean, streaming cape/scarf!)
      Cells 6..9: 4-Frame Tactical Dodge / Combat Roll (D0 crouch dive -> D1 tuck spin -> D2 low exit -> D3 uncoil!)
    """
    img, draw, cw, ch = build_grid_canvas(5, 2)
    scale = 1.10 if hero == "danny" else 1.14

    sprint_half = [
        # Contact (deep athletic lunge absorb)
        dict(lead_th=42, lead_sh=10, lead_ft=-10, trl_th=-34, trl_sh=-74, trl_ft=40,
             la_u=46, la_f=112, ta_u=-48, ta_f=12, lean=21.0, twist=0.8, air=0.0, billow=1.42, lift=-26.0),
        # Drive / Push-off (explosive rear leg thrust)
        dict(lead_th=-14, lead_sh=-26, lead_ft=25, trl_th=58, trl_sh=-40, trl_ft=15,
             la_u=-18, la_f=42, ta_u=32, ta_f=104, lean=24.0, twist=-0.3, air=4.0, billow=1.50, lift=-32.0),
        # Flight (airborne wide scissor stride, cape horizontal!)
        dict(lead_th=-34, lead_sh=-68, lead_ft=38, trl_th=50, trl_sh=14, trl_ft=-12,
             la_u=-44, la_f=20, ta_u=52, ta_f=116, lean=22.0, twist=-0.85, air=16.0, billow=1.58, lift=-38.0),
    ]

    for i in range(6):
        c, r = i % 5, i // 5
        cx = (c + (0.49 if hero == "arin" else 0.54)) * cw
        gy = int((r + 0.89) * ch)
        st = sprint_half[i % 3]
        cape_phase = (i / 6.0) * math.tau
        if i < 3:
            pose = dict(
                near_thigh=st["lead_th"], near_shin=st["lead_sh"], near_foot=st["lead_ft"],
                far_thigh=st["trl_th"], far_shin=st["trl_sh"], far_foot=st["trl_ft"],
                far_uarm=st["la_u"], far_farm=st["la_f"],
                near_uarm=st["ta_u"], near_farm=st["ta_f"],
                spine_lean=st["lean"], chest_twist=st["twist"], air_y_offset=st["air"],
                cape_phase=cape_phase, cape_billow=st["billow"], cape_lift=st["lift"],
            )
        else:
            pose = dict(
                far_thigh=st["lead_th"], far_shin=st["lead_sh"], far_foot=st["lead_ft"],
                near_thigh=st["trl_th"], near_shin=st["trl_sh"], near_foot=st["trl_ft"],
                near_uarm=st["la_u"], near_farm=st["la_f"],
                far_uarm=st["ta_u"], far_farm=st["ta_f"],
                spine_lean=st["lean"], chest_twist=-st["twist"], air_y_offset=st["air"],
                cape_phase=cape_phase, cape_billow=st["billow"], cape_lift=st["lift"],
            )
        draw_mannequin_3q(draw, hero, cx, gy, scale, pose)

    # Cells 6..9 (Row 1, cols 1..4): 4-Frame Tactical Dodge / Roll
    dodge_poses = [
        # D0: Low coiled forward crouch-dive launch
        dict(near_thigh=58, near_shin=-34, near_foot=0, far_thigh=-18, far_shin=-72, far_foot=35,
             near_uarm=48, near_farm=102, far_uarm=34, far_farm=88,
             spine_lean=42.0, chest_twist=0.4, air_y_offset=0.0, cape_phase=0.5, cape_billow=1.30, cape_lift=-28.0),
        # D1: Full-volume tucked mid-roll somersault
        dict(tuck_roll=True, roll_h=(102 if hero == "arin" else 92), roll_rot=35.0, cape_phase=1.8),
        # D2: Low exit slide / knee-plant recovery
        dict(near_thigh=72, near_shin=-10, near_foot=0, far_thigh=-42, far_shin=-82, far_foot=32,
             near_uarm=24, near_farm=58, far_uarm=-28, far_farm=10,
             spine_lean=32.0, chest_twist=-0.3, air_y_offset=0.0, cape_phase=3.4, cape_billow=1.35, cape_lift=-22.0),
        # D3: Spring-up athletic uncoil back toward guard
        dict(near_thigh=38, near_shin=-8, near_foot=0, far_thigh=-22, far_shin=-36, far_foot=14,
             near_uarm=-12, near_farm=78, far_uarm=24, far_farm=98,
             spine_lean=14.0, chest_twist=0.25, air_y_offset=0.0, cape_phase=4.8, cape_billow=1.15, cape_lift=-10.0),
    ]
    for idx, dpose in enumerate(dodge_poses):
        c, r = (idx + 1), 1
        cx = (c + 0.50) * cw
        gy = int((r + 0.89) * ch)
        draw_mannequin_3q(draw, hero, cx, gy, scale, dpose)

    return img


def build_idle_jump_guide(hero: str) -> Image.Image:
    """
    Sheet 3 (4x2 = 8 poses):
      Row 0 (I0..I3): 4-Frame Smooth Breathing 3/4 Idle (planted feet, subtle chest breath + living cape/scarf breeze!)
      Row 1 (J0..J3): 4-Frame Complete Jump Arc (J0 crouch takeoff -> J1 rise -> J2 apex hang -> J3 fall reach!)
    """
    img, draw, cw, ch = build_grid_canvas(4, 2)
    scale = 1.14 if hero == "danny" else 1.18

    # Row 0: Rock-steady 4-frame breathing idle (feet fixed, gentle knee/shoulder breath + flowing cloth)
    idle_poses = [
        # I0: Neutral brawler guard
        dict(near_thigh=-20, near_shin=-14, near_foot=0, far_thigh=26, far_shin=8, far_foot=0,
             near_uarm=-8, near_farm=86, far_uarm=30, far_farm=112,
             spine_lean=4.0, chest_twist=0.30, cape_phase=0.0, cape_billow=0.92, cape_lift=0.0),
        # I1: Inhale (subtle shoulder/chest rise, knees slightly straighter, cape catches breeze)
        dict(near_thigh=-18, near_shin=-11, near_foot=0, far_thigh=23, far_shin=6, far_foot=0,
             near_uarm=-10, near_farm=92, far_uarm=33, far_farm=118,
             spine_lean=3.0, chest_twist=0.32, cape_phase=1.57, cape_billow=1.02, cape_lift=-4.0),
        # I2: Peak breath + breeze crest
        dict(near_thigh=-17, near_shin=-10, near_foot=0, far_thigh=22, far_shin=5, far_foot=0,
             near_uarm=-6, near_farm=94, far_uarm=35, far_farm=120,
             spine_lean=3.5, chest_twist=0.28, cape_phase=3.14, cape_billow=1.08, cape_lift=-6.0),
        # I3: Gentle exhale settle
        dict(near_thigh=-22, near_shin=-16, near_foot=0, far_thigh=28, far_shin=10, far_foot=0,
             near_uarm=-6, near_farm=82, far_uarm=28, far_farm=108,
             spine_lean=5.0, chest_twist=0.30, cape_phase=4.71, cape_billow=0.96, cape_lift=-2.0),
    ]
    for c, pose in enumerate(idle_poses):
        cx = (c + 0.50) * cw
        gy = int(0.89 * ch)
        draw_mannequin_3q(draw, hero, cx, gy, scale, pose)

    # Row 1: Complete 4-frame Jump Arc
    jump_poses = [
        # J0: Crouch Takeoff Anticipation (feet planted on ground, knees deeply coiled, arms back)
        dict(near_thigh=-26, near_shin=-44, near_foot=0, far_thigh=52, far_shin=-18, far_foot=0,
             near_uarm=-36, near_farm=28, far_uarm=18, far_farm=76,
             spine_lean=18.0, chest_twist=0.35, air_y_offset=0.0, cape_phase=0.4, cape_billow=1.05, cape_lift=4.0),
        # J1: Explosive Rise (front knee driven high, rear leg extended down, cape streaming DOWN)
        dict(near_thigh=66, near_shin=-24, near_foot=18, far_thigh=-10, far_shin=-22, far_foot=26,
             near_uarm=-20, near_farm=84, far_uarm=42, far_farm=136,
             spine_lean=8.0, chest_twist=0.45, air_y_offset=18.0, cape_phase=1.8, cape_billow=1.12, cape_lift=24.0),
        # J2: Weightless Apex Hang (compact agile mid-air tuck, cape floating horizontally)
        dict(near_thigh=56, near_shin=-48, near_foot=22, far_thigh=34, far_shin=-64, far_foot=26,
             near_uarm=-28, near_farm=72, far_uarm=38, far_farm=114,
             spine_lean=12.0, chest_twist=0.30, air_y_offset=28.0, cape_phase=3.2, cape_billow=1.35, cape_lift=-18.0),
        # J3: Descending Fall (legs reaching down for landing, arms out for balance, cape billowing UP!)
        dict(near_thigh=24, near_shin=-10, near_foot=14, far_thigh=-14, far_shin=-34, far_foot=22,
             near_uarm=-48, near_farm=-20, far_uarm=56, far_farm=92,
             spine_lean=4.0, chest_twist=0.20, air_y_offset=14.0, cape_phase=4.6, cape_billow=1.45, cape_lift=-56.0),
    ]
    for c, pose in enumerate(jump_poses):
        cx = (c + 0.50) * cw
        gy = int(1.89 * ch)
        draw_mannequin_3q(draw, hero, cx, gy, scale, pose)

    return img


def build_combat_guide(hero: str) -> Image.Image:
    """
    Sheet 4 (4x2 = 8 poses): Critical Combat Windups, Combo Bridges, Breakdowns & Back-Attack!
      Row 0: C0 Coiled Jab Windup (f16) | C1 Jab Recoil Bridge (f49) | C2 Clean Jab2 Cross (f18) | C3 Finisher Mid-Chamber (f44)
      Row 1: C4 Finisher Follow-Through (f45) | C5 Weapon Mid-Swing (f46) | C6 Unarmed Back-Attack (f51) | C7 Special Alt (f47)
    """
    img, draw, cw, ch = build_grid_canvas(4, 2)
    scale = 1.14 if hero == "danny" else 1.18

    row0 = [
        # C0 (f16): REAL Coiled Jab Anticipation (rear shoulder pulled back, weight loaded!)
        dict(near_thigh=-28, near_shin=-24, near_foot=0, far_thigh=30, far_shin=8, far_foot=0,
             near_uarm=-32, near_farm=56, far_uarm=44, far_farm=118,
             spine_lean=-2.0, chest_twist=0.85, cape_phase=0.6, cape_billow=1.08, cape_lift=-4.0),
        # C1 (f49): Jab1 Recoil / Combo Bridge (lead fist retracting halfway while rear arm loads!)
        dict(near_thigh=-22, near_shin=-16, near_foot=0, far_thigh=32, far_shin=6, far_foot=0,
             near_uarm=18, near_farm=92, far_uarm=-12, far_farm=68,
             spine_lean=8.0, chest_twist=-0.35, cape_phase=2.0, cape_billow=1.18, cape_lift=-10.0),
        # C2 (f18): Clean Jab 2 Straight Cross (full 3/4 extension WITH cape/scarf cleanly behind!)
        dict(near_thigh=-30, near_shin=-22, near_foot=8, far_thigh=38, far_shin=4, far_foot=0,
             near_uarm=86, near_farm=90, far_uarm=-26, far_farm=44,
             spine_lean=16.0, chest_twist=-0.75, cape_phase=3.2, cape_billow=1.34, cape_lift=-16.0),
        # C3 (f44): Finisher Mid-Arc Chamber (balanced pivot on rear leg, kicking knee chambered high!)
        dict(near_thigh=88, near_shin=-16, near_foot=12, far_thigh=-10, far_shin=-12, far_foot=0,
             near_uarm=-26, near_farm=52, far_uarm=32, far_farm=102,
             spine_lean=-6.0, chest_twist=0.40, cape_phase=4.4, cape_billow=1.28, cape_lift=-20.0),
    ]

    row1 = [
        # C4 (f45): Finisher Follow-Through Plant (grounded athletic landing recovery)
        dict(near_thigh=36, near_shin=-8, near_foot=0, far_thigh=-28, far_shin=-34, far_foot=12,
             near_uarm=-22, near_farm=46, far_uarm=36, far_farm=84,
             spine_lean=12.0, chest_twist=-0.25, cape_phase=5.4, cape_billow=1.24, cape_lift=-14.0),
        # C5 (f46): Weapon Mid-Swing Horizontal Streak (torso squaring forward, right fist sweeping horizontally!)
        dict(near_thigh=-26, near_shin=-18, near_foot=0, far_thigh=34, far_shin=6, far_foot=0,
             near_uarm=66, near_farm=106, far_uarm=-34, far_farm=20,
             spine_lean=12.0, chest_twist=-0.45, cape_phase=2.6, cape_billow=1.36, cape_lift=-18.0),
        # C6 (f51): Unarmed Back-Attack
        # Arin: crisp horizontal chest-height reverse back-elbow thrust to LEFT!
        (
            dict(near_thigh=-24, near_shin=-14, near_foot=0, far_thigh=34, far_shin=8, far_foot=0,
                 near_uarm=-94, near_farm=72, far_uarm=26, far_farm=98,
                 spine_lean=-10.0, chest_twist=0.85, look_back=True,
                 cape_phase=1.2, cape_billow=1.15, cape_lift=-10.0)
            if hero == "arin"
            else dict(near_thigh=-24, near_shin=-12, near_foot=0, far_thigh=32, far_shin=10, far_foot=0,
                      near_uarm=-82, near_farm=-42, far_uarm=24, far_farm=92,
                      spine_lean=-12.0, chest_twist=0.80, look_back=True,
                      cape_phase=1.2, cape_billow=1.25, cape_lift=-12.0)
        ),
        # C7 (f47): Special Alt Frame
        # Danny: mid-twirl 360 spin; Arin: grounded wide-stance Max Grump Rage surge matching f24;
        # Brian: crouched crimson-glare shuriken surge
        (
            dict(near_thigh=16, near_shin=-14, near_foot=0, far_thigh=-18, far_shin=-24, far_foot=12,
                 near_uarm=-72, near_farm=-86, far_uarm=74, far_farm=92,
                 spine_lean=0.0, chest_twist=-0.85, spin_wrap=True, cape_phase=3.8)
            if hero == "danny"
            else (
                dict(near_thigh=-34, near_shin=-14, near_foot=0, far_thigh=38, far_shin=6, far_foot=0,
                     near_uarm=-66, near_farm=-86, far_uarm=68, far_farm=90,
                     spine_lean=6.0, chest_twist=0.05, cape_phase=3.8, cape_billow=1.10, cape_lift=-10.0)
                if hero == "arin"
                else dict(near_thigh=-42, near_shin=-28, near_foot=0, far_thigh=48, far_shin=-12, far_foot=0,
                          near_uarm=-62, near_farm=-84, far_uarm=64, far_farm=96,
                          spine_lean=18.0, chest_twist=0.10, cape_phase=3.8, cape_billow=1.45, cape_lift=-32.0)
            )
        ),
    ]

    for c, pose in enumerate(row0):
        draw_mannequin_3q(draw, hero, (c + 0.48) * cw, int(0.89 * ch), scale, pose)
    for c, pose in enumerate(row1):
        draw_mannequin_3q(draw, hero, (c + 0.50) * cw, int(1.89 * ch), scale, pose)

    return img


def generate_guides_for_hero(hero: str, out_dir: Path) -> Dict[str, Path]:
    out_dir.mkdir(parents=True, exist_ok=True)
    outputs = {
        "walk10": out_dir / f"guide_{hero}_walk10.png",
        "loco": out_dir / f"guide_{hero}_loco.png",
        "idle_jump": out_dir / f"guide_{hero}_idle_jump.png",
        "combat": out_dir / f"guide_{hero}_combat.png",
    }
    build_walk10_guide(hero).save(outputs["walk10"])
    build_loco_guide(hero).save(outputs["loco"])
    build_idle_jump_guide(hero).save(outputs["idle_jump"])
    build_combat_guide(hero).save(outputs["combat"])
    for key, p in outputs.items():
        print(f"Wrote {p} ({SHEET_W}x{SHEET_H}) [{hero}:{key}]")
    return outputs


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate 3/4 volumetric pose guides for HD hero animation sheets.")
    parser.add_argument("--out-dir", type=Path, default=Path("/tmp/hero_hd_guides"))
    parser.add_argument("--heroes", nargs="+", default=["danny", "brian", "arin"])
    args = parser.parse_args()
    for hero in args.heroes:
        generate_guides_for_hero(hero, args.out_dir)


if __name__ == "__main__":
    main()
