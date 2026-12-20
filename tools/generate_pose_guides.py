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
import json
import math
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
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


def solve_leg_ik(
    hip: Tuple[float, float],
    ankle: Tuple[float, float],
    thigh_len: float,
    shin_len: float,
    knee_forward_sign: float = 1.0,
) -> Tuple[Tuple[float, float], Tuple[float, float]]:
    """
    Analytical 2-bone leg IK so grounded idle/aim/recoil frames keep BOTH boots
    100.0% bolted to the exact same floor pixel while hips/chest breathe or recoil!
    """
    hx, hy = hip
    ax, ay = ankle
    dx, dy = ax - hx, ay - hy
    raw_d = math.hypot(dx, dy)
    min_d = abs(thigh_len - shin_len) + 2.0
    max_d = thigh_len + shin_len - 1.5
    d = max(min_d, min(max_d, raw_d))
    base_ang = math.atan2(dx, dy)  # angle from straight down (+Y), + = right (+X)
    cos_a = max(-1.0, min(1.0, (thigh_len * thigh_len + d * d - shin_len * shin_len) / (2.0 * thigh_len * d)))
    alpha = math.acos(cos_a)
    thigh_ang = base_ang + knee_forward_sign * alpha
    knee = (hx + math.sin(thigh_ang) * thigh_len, hy + math.cos(thigh_ang) * thigh_len)
    if raw_d > max_d:
        final_ankle = (hx + (dx / raw_d) * d, hy + (dy / raw_d) * d)
    else:
        final_ankle = (ax, ay)
    return knee, final_ankle


def draw_mannequin_3q(
    draw: ImageDraw.ImageDraw,
    hero: str,
    cx: float,
    ground_y: float,
    scale: float,
    pose: Dict,
) -> Dict[str, Any]:
    """
    Render a volumetric 3/4 brawler mannequin into a cell and return exact joint coordinates
    (near_hand, far_hand, head_c, hip, ground_y, nominal_h) for Guide-Anchored socket extraction!

    Pose dict keys (all angles in deg from straight down; + swings forward/right):
      hip_dx, hip_dy     : pelvis offset from (cx, ground_y - 122*scale)
      spine_lean         : forward tilt in deg (+ = lean forward right)
      chest_twist        : 3/4 chest turn offset (-1..+1 shifts shoulders/sternum)
      head_tilt          : head pitch/yaw offset (optional)
      near_thigh, near_shin, near_foot : angles for near/right leg (ORANGE)
      far_thigh, far_shin, far_foot    : angles for far/left leg (CYAN)
      pin_feet_ik        : optional ((near_ankle_dx, near_ankle_dy), (far_ankle_dx, far_ankle_dy))
                           in unscaled offsets from (cx, ground_y) — solves 2-bone knee IK!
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
        mh = round(226 * s, 2)
        nh = [round(rcx + 12 * rs, 2), round(rcy + 18 * rs, 2)]
        fh = [round(rcx - 10 * rs, 2), round(rcy + 12 * rs, 2)]
        return {
            "tuck_roll": True,
            "near_hand": nh,
            "far_hand": fh,
            "head_c": [round(hx, 2), round(hy, 2)],
            "hip": [round(rcx, 2), round(rcy, 2)],
            "ground_y": round(ground_y, 2),
            "mannequin_h": mh,
            "near_rel_head": [round((nh[0] - hx) / mh, 4), round((ground_y - nh[1]) / mh, 4)],
            "near_rel_hip": [round((nh[0] - rcx) / mh, 4), round((ground_y - nh[1]) / mh, 4)],
            "far_rel_head": [round((fh[0] - hx) / mh, 4), round((ground_y - fh[1]) / mh, 4)],
            "far_rel_hip": [round((fh[0] - rcx) / mh, 4), round((ground_y - fh[1]) / mh, 4)],
        }

    thigh_len = (54 if is_arin else 56) * s
    shin_len = (52 if is_arin else 54) * s
    torso_len = (68 if is_arin else 66) * s
    uarm_len = (43 if is_arin else 42) * s
    farm_len = 38 * s

    hip_x = cx + pose.get("hip_dx", 0.0) * s
    hip_y = ground_y - 116 * s + pose.get("hip_dy", 0.0) * s
    spine_lean = pose.get("spine_lean", 8.0)
    twist = pose.get("chest_twist", 0.0)
    look_back = bool(pose.get("look_back", False))

    # Pelvis joint offsets (3/4 oblique horizontal separation, near-level vertical +-0.6*s
    # so Step A [near stance] and Step B [far stance] NEVER produce an asymmetric vertical limp!)
    far_hip = (hip_x + (7 + twist * 4) * s * torso_w_mult, hip_y - 0.6 * s)
    near_hip = (hip_x - (8 + twist * 4) * s * torso_w_mult, hip_y + 0.6 * s)

    # Legs kinematics: either analytical 2-bone IK (for 0px foot-slide Idle/Aim/Recoil!) or FK
    pin_feet_ik = pose.get("pin_feet_ik")
    if pin_feet_ik is not None:
        (na_dx, na_dy), (fa_dx, fa_dy) = pin_feet_ik
        target_near_ankle = (cx + na_dx * s, ground_y - 10 * s + na_dy * s)
        target_far_ankle = (cx + fa_dx * s, ground_y - 10 * s + fa_dy * s)
        near_knee, near_ankle = solve_leg_ik(near_hip, target_near_ankle, thigh_len, shin_len, knee_forward_sign=1.0)
        far_knee, far_ankle = solve_leg_ik(far_hip, target_far_ankle, thigh_len, shin_len, knee_forward_sign=1.0)
        dy_shift = 0.0
    else:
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

    # Compute top of skull/hair for exact mannequin height normalization -> Guide-Anchored socket extraction!
    crown_r = (34.0 if hero == "danny" else (25.0 if is_arin else 20.0)) * s
    top_y = head_c[1] - crown_r
    bot_y = max(near_ankle[1], far_ankle[1]) + 10.0 * s
    mannequin_h = max(60.0, bot_y - top_y)
    return {
        "near_hand": [round(near_hand[0], 2), round(near_hand[1], 2)],
        "far_hand": [round(far_hand[0], 2), round(far_hand[1], 2)],
        "head_c": [round(head_c[0], 2), round(head_c[1], 2)],
        "hip": [round(hip_x, 2), round(hip_y, 2)],
        "near_ankle": [round(near_ankle[0], 2), round(near_ankle[1], 2)],
        "far_ankle": [round(far_ankle[0], 2), round(far_ankle[1], 2)],
        "ground_y": round(ground_y, 2),
        "top_y": round(top_y, 2),
        "bot_y": round(bot_y, 2),
        "mannequin_h": round(mannequin_h, 2),
        "near_rel_head": [
            round((near_hand[0] - head_c[0]) / mannequin_h, 4),
            round((bot_y - near_hand[1]) / mannequin_h, 4),
        ],
        "near_rel_hip": [
            round((near_hand[0] - hip_x) / mannequin_h, 4),
            round((bot_y - near_hand[1]) / mannequin_h, 4),
        ],
        "far_rel_head": [
            round((far_hand[0] - head_c[0]) / mannequin_h, 4),
            round((bot_y - far_hand[1]) / mannequin_h, 4),
        ],
        "far_rel_hip": [
            round((far_hand[0] - hip_x) / mannequin_h, 4),
            round((bot_y - far_hand[1]) / mannequin_h, 4),
        ],
    }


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


def _record_cell_joint(
    cell_idx: int,
    hero_frame: Optional[int],
    label: str,
    joints: Dict[str, Any],
    c: int,
    r: int,
    cw: int,
    ch: int,
) -> Dict[str, Any]:
    ox, oy = c * cw, r * ch
    nh = joints["near_hand"]
    fh = joints["far_hand"]
    return {
        "cell": cell_idx,
        "hero_frame": hero_frame,
        "label": label,
        "near_hand_cell": [round(nh[0] - ox, 2), round(nh[1] - oy, 2)],
        "far_hand_cell": [round(fh[0] - ox, 2), round(fh[1] - oy, 2)],
        "near_rel_head": joints["near_rel_head"],
        "near_rel_hip": joints["near_rel_hip"],
        "far_rel_head": joints["far_rel_head"],
        "far_rel_hip": joints["far_rel_hip"],
        "mannequin_h": joints["mannequin_h"],
    }


def _tri_wave(deg: float) -> float:
    """Piecewise-linear triangle wave in [-1, +1] peaking at 0 deg (+1) and 180 deg (-1)."""
    d = deg % 360.0
    return (1.0 - d / 90.0) if d <= 180.0 else (-1.0 + (d - 180.0) / 90.0)


def build_walk10_guide(hero: str) -> Tuple[Image.Image, List[Dict[str, Any]]]:
    """
    Sheet 1 (5x2 = 10 poses): Wave 6B Fixed True 3/4 Organic Bipedal Walk Cycle!
      - Continuous C1 full-360-deg gait (36 deg per frame across W0..W9) with blended
        triangle/cosine thigh sweep + quadrature knee-flex -> uniform frame-to-frame
        motion delta across ALL 10 transitions (ZERO W4~=W5 / W8~=W9 / W9~=W0 double-clutch
        stalls and ZERO leg snaps!).
      - Subtle 3/4 pelvis perspective bias (+3.5 deg near, -2.5 deg far) compensates for
        the oblique near/far hip horizontal offset so Step A and Step B have balanced
        stride openings.
      - Natural -36 deg phase-lagged heroic 3/4 arm counter-swing keeps broad 3/4 chest
        volume (torsoRet >= 0.90 on ALL 3 heroes!) and cleanly separates passing frames W3 vs W8!
    """
    img, draw, cw, ch = build_grid_canvas(5, 2)
    scale = 1.12 if hero == "danny" else 1.16
    walk_hero_frames = [0, 1, 2, 3, 4, 5, 6, 7, 29, 30]

    # Quadrature knee-flex & boot-angle tables indexed by 36-deg step (0..9 across full 360-deg cycle)
    kf_table = [8.0, 20.0, 12.0, 12.0, 22.0, 44.0, 56.0, 50.0, 40.0, 20.0]
    ft_table = [-12.0, 0.0, 0.0, 10.0, 20.0, 30.0, 24.0, 16.0, 6.0, -6.0]

    def _leg_angles(deg: float, persp_bias: float) -> Tuple[float, float, float]:
        d = deg % 360.0
        idx = int(round(d / 36.0)) % 10
        w = 0.72 * _tri_wave(d) + 0.28 * math.cos(math.radians(d))
        th = 4.0 + persp_bias + 20.2 * w
        kf = kf_table[idx]
        return th, th - kf, ft_table[idx]

    joints_list: List[Dict[str, Any]] = []
    for i in range(10):
        c, r = i % 5, i // 5
        cx = (c + 0.52) * cw
        gy = int((r + 0.89) * ch)

        deg_near = (i * 36.0) % 360.0
        deg_far = (deg_near + 180.0) % 360.0
        nth, nsh, nft = _leg_angles(deg_near, persp_bias=3.5)
        fth, fsh, fft = _leg_angles(deg_far, persp_bias=-2.5)

        # Natural -36 deg phase-lagged heroic brawler arm counter-swing (broad 3/4 chest across ALL 10f!)
        w_arm = math.cos(math.radians(deg_near - 36.0))
        w_farm = math.cos(math.radians(deg_near - 46.0))
        near_u = 6.0 - 32.0 * w_arm
        near_f = 60.0 - 36.0 * w_farm
        far_u = 18.0 + 30.0 * w_arm
        far_f = 78.0 + 34.0 * w_farm

        ra = math.radians(deg_near)
        twist = 0.56 * w_arm
        # Continuous 10-frame phase-lagged S-wave with subtle stride-coupled billow (zero seam at r==1!)
        cape_phase = ((i - 2) / 10.0) * math.tau
        cape_billow = 1.04 + 0.06 * math.sin(ra) + 0.02 * math.sin(2.0 * ra)
        cape_lift = -2.0 + 2.5 * math.cos(ra) + 1.2 * math.cos(2.0 * ra)

        pose = dict(
            near_thigh=nth, near_shin=nsh, near_foot=nft,
            far_thigh=fth, far_shin=fsh, far_foot=fft,
            near_uarm=near_u, near_farm=near_f,
            far_uarm=far_u, far_farm=far_f,
            spine_lean=9.0 + 0.6 * math.sin(2.0 * ra),
            chest_twist=twist,
            pin_lowest_foot=True,
            cape_phase=cape_phase,
            cape_billow=cape_billow,
            cape_lift=cape_lift,
        )
        j = draw_mannequin_3q(draw, hero, cx, gy, scale, pose)
        joints_list.append(_record_cell_joint(i, walk_hero_frames[i], f"walk_{i}", j, c, r, cw, ch))

    return img, joints_list


def build_loco_guide(hero: str) -> Tuple[Image.Image, List[Dict[str, Any]]]:
    """
    Sheet 2 (5x2 = 10 poses):
      Cells 0..5: Wave 6B Fixed 6-Frame High-Velocity Sprint (S0..S5, evenly spaced 0/60/120 deg,
                  locked 22-deg forward head/torso lean, deep crouched Drive knee so SP1
                  NEVER pops backward or upright!).
      Cells 6..9: 4-Frame Tactical Dodge / Combat Roll (D0 crouch dive -> D1 tuck spin -> D2 exit -> D3 uncoil!).
    """
    img, draw, cw, ch = build_grid_canvas(5, 2)
    scale = 1.10 if hero == "danny" else 1.14

    # Evenly spaced 60-deg phases (0, 60, 120, 180, 240, 300 deg) with consistent crouched hip height!
    # Notice: Contact (0) -> Crouched Drive (60, deep load-knee!) -> Airborne Flight (120) -> symmetric Step B!
    sprint_half = [
        # 0 (0 deg): Contact-Load (front knee bent absorbing impact, rear heel tucked back)
        dict(lead_th=42.0, lead_sh=6.0, lead_ft=-8.0, trl_th=-28.0, trl_sh=-74.0, trl_ft=34.0,
             la_u=44.0, la_f=108.0, ta_u=-42.0, ta_f=18.0, lean=22.0, twist=0.62, air=0.0, billow=1.46, lift=-26.0),
        # 1 (60 deg): Low Crouched Drive / Push-Off (load knee deeply bent -> head stays LOW & FORWARD!)
        dict(lead_th=12.0, lead_sh=-32.0, lead_ft=8.0, trl_th=24.0, trl_sh=-54.0, trl_ft=24.0,
             la_u=14.0, la_f=86.0, ta_u=-10.0, ta_f=58.0, lean=22.0, twist=0.05, air=1.0, billow=1.52, lift=-30.0),
        # 2 (120 deg): Explosive Mid-Air Flight / Push-Drive (rear leg pushing back, front knee driving high!)
        dict(lead_th=-26.0, lead_sh=-48.0, lead_ft=28.0, trl_th=52.0, trl_sh=-12.0, trl_ft=6.0,
             la_u=-36.0, la_f=28.0, ta_u=40.0, ta_f=104.0, lean=22.0, twist=-0.56, air=6.0, billow=1.58, lift=-34.0),
    ]

    joints_list: List[Dict[str, Any]] = []
    for i in range(6):
        c, r = i % 5, i // 5
        cx = (c + (0.50 if hero == "arin" else 0.53)) * cw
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
        j = draw_mannequin_3q(draw, hero, cx, gy, scale, pose)
        joints_list.append(_record_cell_joint(i, 34 + i, f"sprint_{i}", j, c, r, cw, ch))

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
        j = draw_mannequin_3q(draw, hero, cx, gy, scale, dpose)
        joints_list.append(_record_cell_joint(6 + idx, 40 + idx, f"dodge_{idx}", j, c, r, cw, ch))

    return img, joints_list


def build_idle_jump_guide(hero: str) -> Tuple[Image.Image, List[Dict[str, Any]]]:
    """
    Sheet 3 (4x2 = 8 poses):
      Row 0 (I0..I3): Wave 6B Fixed 4-Frame Smooth Breathing 3/4 Idle — BOTH FEET 100% IK-PINNED
                      to identical floor coords (0.0px boot sliding!), breathing gently through
                      chest, shoulders, fists, and flowing cape/scarf only!
      Row 1 (J0..J3): 4-Frame Complete Jump Arc (J0 crouch takeoff -> J1 rise -> J2 apex -> J3 fall!)
    """
    img, draw, cw, ch = build_grid_canvas(4, 2)
    scale = 1.14 if hero == "danny" else 1.18
    idle_hero_frames = [8, 9, 10, 31]
    jump_hero_frames = [32, 11, 33, 12]

    # Exact IK-pinned ankle targets relative to (cx, ground_y) — IDENTICAL across ALL 4 idle frames!
    pinned_idle_feet = ((-34.0, 0.0), (30.0, 0.0))

    # Row 0: Rock-steady 4-frame breathing idle (boots bolted to floor via IK, gentle breath!)
    idle_poses = [
        # I0: Neutral brawler guard
        dict(pin_feet_ik=pinned_idle_feet, hip_dy=0.0, near_foot=0, far_foot=0,
             near_uarm=-8, near_farm=86, far_uarm=30, far_farm=112,
             spine_lean=4.0, chest_twist=0.30, cape_phase=0.0, cape_billow=0.92, cape_lift=0.0),
        # I1: Inhale (subtle -2.5px pelvis/chest rise, arms breathe up +4 deg, cape catches breeze)
        dict(pin_feet_ik=pinned_idle_feet, hip_dy=-2.5, near_foot=0, far_foot=0,
             near_uarm=-10, near_farm=92, far_uarm=33, far_farm=118,
             spine_lean=3.2, chest_twist=0.31, cape_phase=1.57, cape_billow=1.02, cape_lift=-4.0),
        # I2: Peak breath + breeze crest (-4.0px rise, widest chest breath)
        dict(pin_feet_ik=pinned_idle_feet, hip_dy=-4.0, near_foot=0, far_foot=0,
             near_uarm=-7, near_farm=94, far_uarm=35, far_farm=120,
             spine_lean=3.0, chest_twist=0.29, cape_phase=3.14, cape_billow=1.08, cape_lift=-6.0),
        # I3: Gentle exhale settle (+1.5px lower settle, shoulders relaxed)
        dict(pin_feet_ik=pinned_idle_feet, hip_dy=1.5, near_foot=0, far_foot=0,
             near_uarm=-6, near_farm=82, far_uarm=28, far_farm=108,
             spine_lean=4.6, chest_twist=0.30, cape_phase=4.71, cape_billow=0.96, cape_lift=-2.0),
    ]
    joints_list: List[Dict[str, Any]] = []
    for c, pose in enumerate(idle_poses):
        cx = (c + 0.50) * cw
        gy = int(0.89 * ch)
        j = draw_mannequin_3q(draw, hero, cx, gy, scale, pose)
        joints_list.append(_record_cell_joint(c, idle_hero_frames[c], f"idle_{c}", j, c, 0, cw, ch))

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
        j = draw_mannequin_3q(draw, hero, cx, gy, scale, pose)
        joints_list.append(_record_cell_joint(4 + c, jump_hero_frames[c], f"jump_{c}", j, c, 1, cw, ch))

    return img, joints_list


def build_combat_guide(hero: str) -> Tuple[Image.Image, List[Dict[str, Any]]]:
    """
    Sheet 4 (4x2 = 8 poses): Critical Combat Windups, Combo Bridges, Breakdowns & Back-Attack!
      Row 0: C0 Coiled Jab Windup (f16) | C1 Jab Recoil Bridge (f49) | C2 Clean Jab2 Cross (f18) | C3 Finisher Mid-Chamber (f44)
      Row 1: C4 Finisher Follow-Through (f45) | C5 Weapon Mid-Swing (f46) | C6 Unarmed Back-Attack (f51) | C7 Special Alt (f47)
    """
    img, draw, cw, ch = build_grid_canvas(4, 2)
    scale = 1.14 if hero == "danny" else 1.18
    row0_frames = [(16, "jab_windup"), (49, "jab_recoil"), (18, "jab2"), (44, "finisher_mid")]
    row1_frames = [(45, "finisher_follow"), (46, "weapon_mid"), (51, "back_attack"), (47, "special_def_1")]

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

    joints_list: List[Dict[str, Any]] = []
    for c, pose in enumerate(row0):
        j = draw_mannequin_3q(draw, hero, (c + 0.48) * cw, int(0.89 * ch), scale, pose)
        fidx, flbl = row0_frames[c]
        joints_list.append(_record_cell_joint(c, fidx, flbl, j, c, 0, cw, ch))
    for c, pose in enumerate(row1):
        j = draw_mannequin_3q(draw, hero, (c + 0.50) * cw, int(1.89 * ch), scale, pose)
        fidx, flbl = row1_frames[c]
        joints_list.append(_record_cell_joint(4 + c, fidx, flbl, j, c, 1, cw, ch))

    return img, joints_list


def build_weapons_guide(hero: str) -> Tuple[Image.Image, List[Dict[str, Any]]]:
    """
    Sheet 5 (4x2 = 8 poses): Wave 6B Row 7 Dedicated Weapon Mastery Frames (f56..f63)!
      Row 0:
        0 (f56): weapon_idle_ready   — 3/4 armed ready stance, dominant NEAR hand poised clearly for grip!
        1 (f57): weapon_heavy_rest   — Arin over-shoulder rest | Danny two-hand low guard | Brian low kendo guard!
        2 (f58): weapon_aim          — Braced 3/4 horizontal shooting stance (lead NEAR arm level at chest)!
        3 (f59): weapon_fire_recoil  — Snappy 1-frame kickback (same pinned feet, torso -6 deg, wrist up+back)!
      Row 1:
        4 (f60): weapon_throw_windup — Poised rear-cocked throwing windup!
        5 (f61): weapon_throw_release— Crisp forward release snap-flick (open releasing hand)!
        6 (f62): weapon_special_0    — Per-hero Signature Weapon Special Windup!
        7 (f63): weapon_special_1    — Per-hero Signature Weapon Special Peak!
    """
    img, draw, cw, ch = build_grid_canvas(4, 2)
    scale = 1.14 if hero == "danny" else 1.18
    wpn_meta = [
        (56, "weapon_idle_ready"),
        (57, "weapon_heavy_rest"),
        (58, "weapon_aim"),
        (59, "weapon_fire_recoil"),
        (60, "weapon_throw_windup"),
        (61, "weapon_throw_release"),
        (62, "weapon_special_0"),
        (63, "weapon_special_1"),
    ]

    # Exact IK-pinned wide shooting stance so f58 <-> f59 recoil alternates with 0px boot jitter!
    aim_feet_ik = ((-38.0, 0.0), (36.0, 0.0))

    # Cell 0 (f56): weapon_idle_ready — dominant NEAR (Orange) hand poised clearly forward, FAR off-hand poised back-guard
    p_ready = dict(
        pin_feet_ik=((-34.0, 0.0), (32.0, 0.0)), hip_dy=1.0, near_foot=0, far_foot=0,
        near_uarm=26, near_farm=86, far_uarm=20, far_farm=122,
        spine_lean=6.0, chest_twist=-0.18, cape_phase=0.5, cape_billow=0.98, cape_lift=-2.0,
    )

    # Cell 1 (f57): weapon_heavy_rest — hero-signature weighty carry!
    if hero == "arin":
        # Arin: cocky over-shoulder rest (NEAR hand raised right beside shoulder/collar for behind-body blade!)
        p_heavy = dict(
            pin_feet_ik=((-36.0, 0.0), (34.0, 0.0)), hip_dy=2.0, near_foot=0, far_foot=0,
            near_uarm=-28, near_farm=154, far_uarm=24, far_farm=48,
            spine_lean=-2.0, chest_twist=0.35, cape_phase=1.0, cape_billow=1.0, cape_lift=0.0,
        )
    elif hero == "danny":
        # Danny: glam-rock two-hand low ready guard (NEAR + FAR hands framing hilt cleanly!)
        p_heavy = dict(
            pin_feet_ik=((-38.0, 0.0), (36.0, 0.0)), hip_dy=3.5, near_foot=0, far_foot=0,
            near_uarm=28, near_farm=86, far_uarm=20, far_farm=98,
            spine_lean=7.0, chest_twist=-0.20, cape_phase=1.2, cape_billow=1.06, cape_lift=-4.0,
        )
    else:  # brian
        # Brian: low-ready shinobi kendo guard (poised athletic crouch, both hands near central hilt)
        p_heavy = dict(
            pin_feet_ik=((-40.0, 0.0), (38.0, 0.0)), hip_dy=8.0, near_foot=0, far_foot=0,
            near_uarm=28, near_farm=86, far_uarm=14, far_farm=98,
            spine_lean=12.0, chest_twist=-0.15, cape_phase=1.4, cape_billow=1.10, cape_lift=-8.0,
        )

    # Cell 2 (f58): weapon_aim — braced 3/4 horizontal shooting stance (lead NEAR arm level at chest!)
    p_aim = dict(
        pin_feet_ik=aim_feet_ik, hip_dy=3.0, near_foot=0, far_foot=0,
        near_uarm=56, near_farm=92, far_uarm=70, far_farm=94,
        spine_lean=9.0, chest_twist=-0.38, cape_phase=2.0, cape_billow=1.05, cape_lift=-4.0,
    )

    # Cell 3 (f59): weapon_fire_recoil — snappy 1-frame kickback (SAME pinned feet, torso -6 deg, wrist up+back!)
    p_recoil = dict(
        pin_feet_ik=aim_feet_ik, hip_dy=3.0, near_foot=0, far_foot=0,
        near_uarm=42, near_farm=106, far_uarm=60, far_farm=104,
        spine_lean=3.0, chest_twist=-0.22, head_tilt=-4.0,
        cape_phase=3.2, cape_billow=1.28, cape_lift=-16.0,
    )

    # Cell 4 (f60): weapon_throw_windup — rear-cocked poised throw windup, FAR arm sighting target!
    p_thw_wind = dict(
        near_thigh=-32, near_shin=-24, near_foot=0, far_thigh=34, far_shin=8, far_foot=0,
        near_uarm=-126, near_farm=-158, far_uarm=68, far_farm=92,
        spine_lean=-5.0, chest_twist=0.78, cape_phase=1.0, cape_billow=1.12, cape_lift=-8.0,
    )

    # Cell 5 (f61): weapon_throw_release — crisp forward release snap-flick!
    p_thw_rel = dict(
        near_thigh=-34, near_shin=-42, near_foot=22, far_thigh=44, far_shin=-4, far_foot=0,
        near_uarm=80, near_farm=86, far_uarm=-44, far_farm=-18,
        spine_lean=18.0, chest_twist=-0.76, cape_phase=3.8, cape_billow=1.40, cape_lift=-22.0,
    )

    # Cells 6 & 7 (f62, f63): Per-Hero Signature Weapon Special!
    if hero == "danny":
        # Danny: Guitar-sling windup -> Iconic kneeling Starlight Power-Slide!
        p_sp0 = dict(
            near_thigh=-34, near_shin=-22, near_foot=0, far_thigh=38, far_shin=4, far_foot=0,
            near_uarm=-44, near_farm=16, far_uarm=48, far_farm=98,
            spine_lean=-4.0, chest_twist=0.65, cape_phase=1.8, cape_billow=1.34, cape_lift=-18.0,
        )
        p_sp1 = dict(
            near_thigh=76, near_shin=-10, near_foot=0, far_thigh=-32, far_shin=-104, far_foot=38,
            near_uarm=74, near_farm=88, far_uarm=-40, far_farm=-12,
            spine_lean=10.0, chest_twist=-0.65, cape_phase=4.6, cape_billow=1.55, cape_lift=-30.0,
        )
    elif hero == "brian":
        # Brian: Deep crouched Shadow Iaido sheath -> Blinding horizontal Shadow-Dash Slash!
        p_sp0 = dict(
            near_thigh=-48, near_shin=-68, near_foot=14, far_thigh=66, far_shin=-16, far_foot=0,
            near_uarm=-38, near_farm=28, far_uarm=-6, far_farm=66,
            spine_lean=22.0, chest_twist=0.55, cape_phase=2.2, cape_billow=1.38, cape_lift=-24.0,
        )
        p_sp1 = dict(
            near_thigh=-50, near_shin=-70, near_foot=28, far_thigh=68, far_shin=-4, far_foot=0,
            near_uarm=84, near_farm=90, far_uarm=-56, far_farm=-34,
            spine_lean=26.0, chest_twist=-0.82, cape_phase=5.0, cape_billow=1.62, cape_lift=-36.0,
        )
    else:  # arin
        # Arin: Roaring overhead two-handed heave -> Seismic Chinbreaker Slam!
        p_sp0 = dict(
            near_thigh=-34, near_shin=-18, near_foot=0, far_thigh=38, far_shin=4, far_foot=0,
            near_uarm=154, near_farm=168, far_uarm=148, far_farm=172,
            spine_lean=-6.0, chest_twist=0.25, cape_phase=1.6, cape_billow=1.15, cape_lift=-10.0,
        )
        p_sp1 = dict(
            near_thigh=-38, near_shin=-62, near_foot=18, far_thigh=58, far_shin=-12, far_foot=0,
            near_uarm=54, near_farm=36, far_uarm=48, far_farm=32,
            spine_lean=26.0, chest_twist=-0.50, cape_phase=4.4, cape_billow=1.25, cape_lift=-16.0,
        )

    row0 = [p_ready, p_heavy, p_aim, p_recoil]
    row1 = [p_thw_wind, p_thw_rel, p_sp0, p_sp1]

    joints_list: List[Dict[str, Any]] = []
    for c, pose in enumerate(row0):
        j = draw_mannequin_3q(draw, hero, (c + 0.50) * cw, int(0.89 * ch), scale, pose)
        fidx, flbl = wpn_meta[c]
        joints_list.append(_record_cell_joint(c, fidx, flbl, j, c, 0, cw, ch))
    for c, pose in enumerate(row1):
        j = draw_mannequin_3q(draw, hero, (c + 0.50) * cw, int(1.89 * ch), scale, pose)
        fidx, flbl = wpn_meta[4 + c]
        joints_list.append(_record_cell_joint(4 + c, fidx, flbl, j, c, 1, cw, ch))

    return img, joints_list


def compute_hero_guide_sockets(hero: str) -> Dict[str, Any]:
    """
    Compute exact mannequin (near_hand, far_hand) guide sockets across all 5 pose-guide sheets
    for a hero without requiring disk I/O (used directly by extract_ai_sprites.py as well!).
    """
    _, j_walk = build_walk10_guide(hero)
    _, j_loco = build_loco_guide(hero)
    _, j_ij = build_idle_jump_guide(hero)
    _, j_cbt = build_combat_guide(hero)
    _, j_wpn = build_weapons_guide(hero)

    by_frame: Dict[str, Dict[str, Any]] = {}
    for entry in (j_walk + j_loco + j_ij + j_cbt + j_wpn):
        if entry["hero_frame"] is not None:
            by_frame[str(entry["hero_frame"])] = entry

    return {
        "hero": hero,
        "sheets": {
            "walk10": j_walk,
            "loco": j_loco,
            "idle_jump": j_ij,
            "combat": j_cbt,
            "weapons": j_wpn,
        },
        "by_frame": by_frame,
    }


def generate_guides_for_hero(hero: str, out_dir: Path) -> Dict[str, Path]:
    out_dir.mkdir(parents=True, exist_ok=True)
    outputs = {
        "walk10": out_dir / f"guide_{hero}_walk10.png",
        "loco": out_dir / f"guide_{hero}_loco.png",
        "idle_jump": out_dir / f"guide_{hero}_idle_jump.png",
        "combat": out_dir / f"guide_{hero}_combat.png",
        "weapons": out_dir / f"guide_{hero}_weapons.png",
        "sockets": out_dir / f"guide_{hero}_sockets.json",
    }
    im_walk, j_walk = build_walk10_guide(hero)
    im_loco, j_loco = build_loco_guide(hero)
    im_ij, j_ij = build_idle_jump_guide(hero)
    im_cbt, j_cbt = build_combat_guide(hero)
    im_wpn, j_wpn = build_weapons_guide(hero)

    im_walk.save(outputs["walk10"])
    im_loco.save(outputs["loco"])
    im_ij.save(outputs["idle_jump"])
    im_cbt.save(outputs["combat"])
    im_wpn.save(outputs["weapons"])

    by_frame: Dict[str, Dict[str, Any]] = {}
    for entry in (j_walk + j_loco + j_ij + j_cbt + j_wpn):
        if entry["hero_frame"] is not None:
            by_frame[str(entry["hero_frame"])] = entry

    payload = {
        "hero": hero,
        "sheets": {
            "walk10": j_walk,
            "loco": j_loco,
            "idle_jump": j_ij,
            "combat": j_cbt,
            "weapons": j_wpn,
        },
        "by_frame": by_frame,
    }
    outputs["sockets"].write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")

    for key, p in outputs.items():
        if p.suffix == ".png":
            print(f"Wrote {p} ({SHEET_W}x{SHEET_H}) [{hero}:{key}]")
        else:
            print(f"Wrote {p} ({len(by_frame)} guided hero frames) [{hero}:{key}]")
    return outputs


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate 3/4 volumetric pose guides + socket telemetry for 64f HD hero sheets.")
    parser.add_argument("--out-dir", type=Path, default=Path("/tmp/w6b_heroes/guides"))
    parser.add_argument("--heroes", nargs="+", default=["danny", "brian", "arin"])
    args = parser.parse_args()
    for hero in args.heroes:
        generate_guides_for_hero(hero, args.out_dir)


if __name__ == "__main__":
    main()
