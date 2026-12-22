#!/usr/bin/env python3
"""Build every picture of the playable Jimothy from assets-src/sprites/cast/jimothy*.webp.

    python3 tools/build_jimothy.py [--sockets]

He is a cut-out puppet: one drawing of his torso (four faces) and jointed legs, posed at four times
the game size and then reduced. So his odd build stays the same in every frame. Only the ball, the
knock-out and the sitting poses are drawn whole. Coordinates count from the point on the ground between
his feet, x to the right and y up, before SIZE shrinks the whole raccoon to his place beside the crew.

Outputs: bin-lid.png, hero-jimothy.png (100-frame layout), jimothy-armed.png (moving on three legs with a weapon
in one front paw), portraits, row 4 of race-bikes.png and vertical-bikes.png, row 4 of hand-clasps.png.
--sockets prints the paw positions for src/data/weaponSockets.ts.
"""
import math
import sys

import numpy as np
from PIL import Image

import qa_asset_harness as qa
from build_cast_sprites import SRC, clean, cut, key_out
from build_rowling_sprites import ART, SPRITES, bevel, grade, sheet

CELL, FOOT, Q = 120, 114, 4
BODY, LEG, WHOLE = 0.181, 0.128, 0.226  # scale of the torso, the legs and the whole-body drawings
CAR = 25, 53  # a car on the race sheet
SIZE = 0.7  # his back reaches the waist of the others
CALM, SHOUT, ANGRY, HURT = range(4)
REAR = (-23, 0, 0), (-11, 0, 0)
STAND = (*REAR, (13, 0, 0), (23, 0, 0))
HIP = {"hn": (-20, -9), "hf": (-12, -8), "fn": (13, -9), "ff": (20, -8)}  # from the middle of the torso



def lit(name: str) -> list:
    """Lift the dark coat a little: small and on a night street it would only be a black spot."""
    out = cut(name)
    for art in out:
        art[..., :3] = 255 * (art[..., :3] / 255) ** 0.86
    return out


parts, whole = lit("jimothy-parts"), lit("jimothy-poses")
seated = lit("jimothy")[5]


def spin(x: float, y: float, deg: float) -> tuple:
    """Turn clockwise, so a positive angle puts the nose down."""
    a = math.radians(deg)
    return x * math.cos(a) + y * math.sin(a), y * math.cos(a) - x * math.sin(a)


def over(canvas: np.ndarray, layer: np.ndarray) -> None:
    a = layer[..., 3:]
    canvas[..., :3] = layer[..., :3] + canvas[..., :3] * (1 - a)
    canvas[..., 3:] = a + canvas[..., 3:] * (1 - a)


def draw(canvas: np.ndarray, art: np.ndarray, scale: float, x: float, y: float, rot: float = 0, wide: float = 1) -> None:
    """Paste a drawing with its middle at (x, y)."""
    h, w = art.shape[:2]
    a = math.radians(-rot)
    cx, cy = (CELL / 2 + x * SIZE) * Q, (FOOT + 1 - y * SIZE) * Q
    sx, sy = scale * SIZE * Q * wide, scale * SIZE * Q
    m = (math.cos(a) / sx, -math.sin(a) / sx, 0, math.sin(a) / sy, math.cos(a) / sy, 0)
    m = (m[0], m[1], w / 2 - m[0] * cx - m[1] * cy, m[3], m[4], h / 2 - m[3] * cx - m[4] * cy)
    alpha = art[..., 3:] / 255
    pre = np.dstack([art[..., :3] * alpha, alpha * 255]).astype(np.float32)
    big = [np.asarray(Image.fromarray(pre[..., c]).transform((CELL * Q, CELL * Q), Image.AFFINE, m, Image.BICUBIC)) for c in range(4)]
    layer = np.dstack(big).clip(0, 255)
    layer[..., 3] /= 255
    over(canvas, layer)


def leg(canvas: np.ndarray, art: np.ndarray, hip: tuple, foot: tuple, far: bool) -> tuple:
    """Bend a straight leg from the hip over a joint to the foot. Returns the middle of the paw."""
    h, w = art.shape[:2]
    size = h * LEG
    upper, lower, paw = size * 0.44, size * 0.41, size * 0.15
    fx, fy, turn = foot
    t = math.radians(turn)
    down = np.array([math.sin(t), -math.cos(t)])
    hip, ankle = np.array(hip, float), np.array([fx, fy], float) - down * paw
    reach = ankle - hip
    dist = min(max(np.hypot(*reach), abs(upper - lower) + 1), upper + lower - 0.3)
    aim = math.atan2(reach[0], -reach[1])
    bend = math.acos(np.clip((upper ** 2 + dist ** 2 - lower ** 2) / (2 * upper * dist), -1, 1))
    first = aim - bend  # the joint always points backwards
    knee = hip + upper * np.array([math.sin(first), -math.cos(first)])
    ankle = hip + dist * np.array([math.sin(aim), -math.cos(aim)])
    second = math.atan2(ankle[0] - knee[0], -(ankle[1] - knee[1]))

    s = (np.arange(h) + 0.5) * LEG
    angle = np.where(s < upper, first, np.where(s < upper + lower, second, t))
    k = max(3, int(size * 0.13 / LEG)) | 1
    angle = np.convolve(np.pad(angle, k // 2, "edge"), np.ones(k) / k, "valid")
    line = np.cumsum(np.stack([np.sin(angle), -np.cos(angle)], 1) * LEG, 0) + hip
    at = int((upper + lower) / LEG)
    line += np.clip(np.arange(h) / at, 0, 1)[:, None] * (ankle - line[min(at, h - 1)])

    solid = art[..., 3] > 100
    middle = lambda a, b: np.nonzero(solid[int(h * a):int(h * b)])[1].mean()
    top, low = middle(0.05, 0.3), middle(0.72, 0.84)
    axis = np.interp(np.arange(h) / h, [0.2, 0.72], [top, low])
    ys, xs = np.nonzero(art[..., 3] > 8)
    side = (xs - axis[ys]) * LEG
    px = (CELL / 2 + SIZE * (line[ys, 0] + np.cos(angle[ys]) * side)) * Q
    py = (FOOT + 1 - SIZE * (line[ys, 1] + np.sin(angle[ys]) * side)) * Q
    alpha = art[ys, xs, 3] / 255
    sunk = (py[alpha > 0.5].max() / Q) - FOOT - 1
    if sunk > 0.3:  # a hanging paw may not dip below the ground line
        return leg(canvas, art, hip, (fx, fy + sunk / SIZE, turn), far)
    if not far:  # the shoulder fur melts into the coat
        alpha = alpha * np.clip((ys / h - 0.03) / 0.17, 0, 1)
    rgb = art[ys, xs, :3] * (0.6 if far else 1)
    acc = np.zeros((CELL * Q * CELL * Q, 5))
    x0, y0 = np.floor(px - 0.5).astype(int), np.floor(py - 0.5).astype(int)
    for dx in (0, 1):
        for dy in (0, 1):
            gx, gy = x0 + dx, y0 + dy
            wt = (1 - abs(px - 0.5 - gx)) * (1 - abs(py - 0.5 - gy))
            ok = (gx >= 0) & (gy >= 0) & (gx < CELL * Q) & (gy < CELL * Q)
            idx = gy[ok] * CELL * Q + gx[ok]
            for c in range(3):
                acc[:, c] += np.bincount(idx, (rgb[ok, c] * alpha[ok] * wt[ok]), CELL * Q * CELL * Q)
            acc[:, 3] += np.bincount(idx, alpha[ok] * wt[ok], CELL * Q * CELL * Q)
            acc[:, 4] += np.bincount(idx, wt[ok], CELL * Q * CELL * Q)
    full = 1 / (LEG * SIZE * Q) ** 2
    layer = (acc[:, :4] / np.maximum(acc[:, 4:], full * 0.6)).reshape(CELL * Q, CELL * Q, 4)
    over(canvas, layer)
    end = ankle + down * paw * 0.55
    return float(end[0]) * SIZE, float(end[1]) * SIZE


def reduce(canvas: np.ndarray) -> np.ndarray:
    small = canvas.reshape(CELL, Q, CELL, Q, 4).mean((1, 3))
    alpha = small[..., 3]
    rgb = small[..., :3] / np.maximum(alpha, 1e-3)[..., None]
    rgb = np.clip((rgb - 118) * 1.12 + 124, 0, 255)
    solid = alpha >= 0.5
    return np.where(solid[..., None], np.dstack([rgb, solid * 255.0]), 0)


def swipe(frame: np.ndarray, x: float, y: float, r: float, a0: float, a1: float) -> np.ndarray:
    """Three pale claw streaks along an arc, in degrees from straight ahead."""
    x, y, r = x * SIZE, y * SIZE, r * SIZE
    yy, xx = np.mgrid[0:CELL, 0:CELL]
    dx, dy = xx - CELL / 2 - x, FOOT - yy - y
    turn = np.degrees(np.arctan2(dy, dx))
    along = (turn - a0) / (a1 - a0)
    dist = np.hypot(dx, dy)
    for i, tone in enumerate(((236, 226, 206), (206, 192, 172), (168, 156, 146))):
        on = (abs(dist - r + i * 4) < 1.3 * np.sin(np.clip(along, 0, 1) * math.pi)) & (along > 0) & (along < 1)
        frame[on] = (*tone, 255)
    return frame


class Pose:
    def __init__(self, face=CALM, x=0.0, y=54.0, rot=0.0, puff=1.0, hn=None, hf=None, fn=None, ff=None,
                 paw=None, paw2=None, claws=None, behind=False):
        self.__dict__.update(locals())
        # Toes hang down from a turned foot, so a lifted foot needs a little more height.
        self.feet = [(x, max(up, 7 * abs(math.sin(math.radians(turn))) if turn < 0 else 0), turn)
                     for x, up, turn in (f or s for f, s in zip((hn, hf, fn, ff), STAND))]

    def render(self) -> tuple:
        canvas = np.zeros((CELL * Q, CELL * Q, 4))
        hips = {}
        for name, (hx, hy) in HIP.items():
            dx, dy = spin(hx * self.puff, hy * self.puff, self.rot)
            hips[name] = (self.x + dx, self.y + dy)
        paws = {None: parts[4], "fist": parts[6], "open": parts[7]}
        leg(canvas, parts[5], hips["hf"], self.feet[1], True)
        leg(canvas, paws[self.paw2], hips["ff"], self.feet[3], True)
        if self.behind:  # a raised paw comes up behind the head, or it would hide the face
            hand = leg(canvas, paws[self.paw], hips["fn"], self.feet[2], False)
        body = parts[self.face]
        draw(canvas, body, BODY * self.puff, self.x, self.y, self.rot)
        leg(canvas, parts[5], hips["hn"], self.feet[0], False)
        if not self.behind:
            hand = leg(canvas, paws[self.paw], hips["fn"], self.feet[2], False)
        frame = reduce(canvas)
        if self.claws:
            frame = swipe(frame, *self.claws)
        return frame, hand


def plain(art: np.ndarray, scale: float = WHOLE, rot: float = 0, x: float = 0, lift: float = 0, wide: float = 1) -> tuple:
    """A whole drawing standing on the ground."""
    canvas = np.zeros((CELL * Q, CELL * Q, 4))
    draw(canvas, art, scale, x, 55, rot, wide)
    frame = reduce(canvas)
    low = np.nonzero(frame[..., 3])[0].max()
    drop = FOOT - low - round(lift * SIZE)
    return np.roll(frame, drop, axis=0), ((x + 8) * SIZE, art.shape[0] * scale * SIZE * 0.35)


def trot(t: float, stride: float, armed: bool = False) -> Pose:
    """The odd bouncy trot: diagonal pairs, the hind foot flung far back and up after each push."""
    duty, half = 0.54, stride * 0.54 / 2
    feet = {}
    for name, offset, home in (("hn", 0, -17), ("fn", 0.5, 15), ("hf", 0.5, -13), ("ff", 0, 20)):
        u = (t + offset) % 1
        hind = name[0] == "h"
        if u < duty:
            feet[name] = (home + half - stride * u, 0, 0 if u < duty * 0.8 else -16)
        else:
            v = (u - duty) / (1 - duty)
            glide = v * v * (3 - 2 * v)
            back = math.sin(min(1, v * 1.9) * math.pi) if hind else 0
            feet[name] = (home - half + stride * duty * glide - 18 * back,
                          (6 if hind else 11) * math.sin(math.pi * v) + 20 * back,
                          -(85 if hind else 50) * math.sin(math.pi * min(1, v * 1.25)))
    bounce = abs(math.sin(2 * math.pi * (t + 0.03)))
    pose = dict(face=CALM, y=52.4 + 1.8 * bounce, rot=0.8 * math.sin(4 * math.pi * t))
    if armed:
        feet["fn"] = (41, 27 + 1.5 * bounce, 74)
        pose["paw"] = "fist"
    return Pose(**pose, **feet)


def gallop(t: float, stride: float, armed: bool = False) -> Pose:
    """Hind pair and front pair in turn, the block rocking between them."""
    feet = {}
    duty, half = 0.34, stride * 0.34 / 2
    for name, offset, home in (("hn", 0, -14), ("hf", 0.1, -10), ("fn", 0.5, 18), ("ff", 0.6, 22)):
        u = (t + offset) % 1
        if u < duty:
            feet[name] = (home + half - stride * u, 0, -14 if u > duty * 0.7 else 0)
        else:
            v = (u - duty) / (1 - duty)
            glide = v * v * (3 - 2 * v)
            back = math.sin(min(1, v * 1.7) * math.pi) if name[0] == "h" else 0
            feet[name] = (home - half + stride * duty * glide - 20 * back, 11 * math.sin(math.pi * v) + 16 * back,
                          -(85 if name[0] == "h" else 60) * math.sin(math.pi * v))
    pose = dict(face=ANGRY, x=1, y=51.5 + 2 * math.sin(2 * math.pi * (t - 0.1)), rot=3 + 2.6 * math.sin(2 * math.pi * (t + 0.15)))
    if armed:
        feet["fn"] = (43, 28, 76)
        pose["paw"] = "fist"
    return Pose(**pose, **feet)


def hero_frames() -> dict:
    ball, seat, seat_shout = whole[1], whole[4], whole[5]
    P, out = Pose, {}
    for i, slot in enumerate([0, 1, 2, 3, 4, 5, 6, 7, 29, 30]):
        out[slot] = trot(i / 10, 64)
    for i, slot in enumerate([34, 35, 66, 36, 37, 38, 67, 39]):
        out[slot] = gallop(i / 8, 92)
    for slot, y, rot in ((8, 54, 0), (9, 53.4, 0.4), (64, 52.7, 0.9), (10, 52.3, 1.2), (65, 52.8, 0.8), (31, 53.5, 0.3)):
        out[slot] = P(y=y, rot=rot, puff=1 + (54 - y) * 0.012)

    # In the air: gather, leap, hang, come down.
    out[32] = P(ANGRY, y=43, rot=3, hn=(-27, 0, 0), ff=(26, 0, 0))
    out[11] = P(ANGRY, y=57, rot=-13, hn=(-38, 8, -40), hf=(-28, 5, -45), fn=(44, 40, 70), ff=(48, 47, 70))
    out[70] = P(ANGRY, y=57, rot=-7, hn=(-44, 18, -65), hf=(-35, 14, -65), fn=(45, 32, 60), ff=(49, 38, 60))
    out[33] = P(ANGRY, y=57, rot=0, hn=(-36, 18, -70), hf=(-26, 16, -70), fn=(36, 22, 30), ff=(42, 25, 30))
    out[71] = P(ANGRY, y=57, rot=6, hn=(-39, 22, -60), hf=(-29, 19, -60), fn=(34, 13, 18), ff=(41, 15, 18))
    out[12] = P(ANGRY, y=57, rot=8, hn=(-37, 17, -30), hf=(-26, 14, -30), fn=(30, 7, 5), ff=(38, 9, 5))
    # Belly flop.
    out[72] = P(ANGRY, y=57, rot=-8, hn=(-33, 20, -60), hf=(-24, 17, -60), fn=(40, 32, 60), ff=(45, 36, 60))
    out[13] = P(SHOUT, x=-3, y=50, rot=5, hn=(-57, 38, -88), hf=(-54, 47, -88), fn=(55, 33, 80), ff=(56, 41, 80), paw="open", paw2="open")
    out[73] = P(SHOUT, x=-2, y=51, rot=8, hn=(-53, 31, -80), hf=(-49, 39, -80), fn=(50, 21, 60), ff=(53, 28, 60), paw="open", paw2="open")

    # Sniff and scoop with one paw.
    out[74] = P(y=48, rot=7, ff=(26, 0, 0))
    out[14] = P(y=42, rot=12, hn=(-26, 0, 0), fn=(45, 2, 60), ff=(25, 0, 0), paw="open")
    out[75] = P(y=48, rot=5, fn=(42, 17, 66), paw="fist")
    out[15] = P(HURT, x=-5, y=53, rot=-9, fn=(27, 7, 20), ff=(37, 11, 30))
    out[76] = P(HURT, x=-8, y=53, rot=-13, fn=(28, 15, 35), ff=(37, 19, 45), hn=(-25, 0, 0))
    out[52] = P(HURT, x=-6, y=52, rot=-7, fn=(18, 4, 10), ff=(30, 5, 12))
    out[77] = P(HURT, x=-3, y=51, rot=3)
    out[78] = P(HURT, x=-4, y=55, rot=-26, hn=(-14, 10, 20), hf=(-2, 13, 35), fn=(41, 40, 80), ff=(46, 48, 85), paw="open", paw2="open")
    out[79] = P(HURT, x=-2, y=46, rot=-12, hn=(-42, 18, -70), hf=(-36, 24, -70), fn=(47, 26, 75), ff=(51, 33, 80), paw="open", paw2="open")
    out[27] = plain(whole[0])

    # Paw, other paw, then both paws from above.
    out[16] = P(ANGRY, x=-5, y=53, rot=-3, fn=(16, 18, -20), paw="fist")
    out[48] = P(ANGRY, x=-3, y=53, rot=1, fn=(54, 39, 84), paw="open", claws=(8, 38, 49, -46, 40))
    out[17] = P(ANGRY, x=-1, y=53, rot=2, fn=(57, 37, 84), paw="open")
    out[80] = P(ANGRY, x=-1, y=53, rot=2, fn=(49, 20, 56), paw="open")
    out[49] = P(ANGRY, y=53, rot=1, fn=(30, 9, 25))
    out[50] = P(ANGRY, x=-2, y=53, rot=2, ff=(56, 43, 86), paw2="open", claws=(9, 40, 49, -22, 60))
    out[18] = P(SHOUT, x=0, y=53, rot=3, ff=(58, 41, 86), paw2="open")
    out[81] = P(ANGRY, x=0, y=53, rot=2, ff=(52, 28, 64), paw2="open")
    out[19] = P(ANGRY, x=-5, y=46, rot=-5, hn=(-27, 0, 0), fn=(17, 0, 0), ff=(27, 0, 0))
    out[44] = P(ANGRY, x=-5, y=55, rot=-13, fn=(30, 86, 160), ff=(38, 82, 155), paw="open", paw2="open", behind=True)
    out[82] = P(SHOUT, x=-3, y=56, rot=-14, fn=(40, 85, 145), ff=(47, 80, 140), paw="open", paw2="open", behind=True)
    out[20] = P(SHOUT, x=2, y=49, rot=8, fn=(53, 11, 50), ff=(56, 17, 50), paw="open", paw2="open", claws=(4, 26, 53, -24, 66))
    out[83] = P(ANGRY, x=2, y=48, rot=7, fn=(47, 1, 24), ff=(53, 1, 24), paw="open", paw2="open")
    out[45] = P(ANGRY, x=2, y=51, rot=2, fn=(37, 19, 62), ff=(28, 0, 0), paw="fist")  # also ends every weapon swing

    # Mule kick for whoever stands behind.
    out[84] = P(ANGRY, x=5, y=51, rot=8, hn=(-20, 9, -10), hf=(-11, 10, -10), fn=(18, 0, 0), ff=(27, 0, 0))
    out[51] = P(SHOUT, x=9, y=52, rot=15, hn=(-54, 50, -88), hf=(-51, 58, -92), fn=(18, 0, 0), ff=(28, 0, 0))
    out[85] = P(ANGRY, x=7, y=52, rot=11, hn=(-42, 26, -70), hf=(-37, 33, -70), fn=(17, 0, 0), ff=(26, 0, 0))

    # Bowling ball: blitz and dodge.
    roll = lambda deg, wide=1.0: plain(ball, 0.2, deg, 0, 0, wide)
    out[40] = P(ANGRY, y=41, rot=14, hn=(-25, 0, 0), fn=(25, 0, 0), ff=(32, 0, 0))
    out[68], out[41], out[69] = roll(20), roll(0), roll(150)
    out[42] = P(ANGRY, y=43, rot=-5, hn=(-25, 0, 0), ff=(27, 0, 0))
    out[43] = P(y=50)
    out[86], out[21], out[87] = roll(35, 1.04), roll(130, 1.08), roll(235, 1.04)

    # Grab with the front paws, headbutt, throw. He rears a little but the block stays a block.
    out[88] = P(ANGRY, x=-2, y=54, rot=-3, fn=(53, 38, 84), paw="open")
    out[89] = P(ANGRY, x=-2, y=54, rot=-3, fn=(50, 36, 84), ff=(54, 42, 86), paw="fist", paw2="fist")
    out[90] = P(SHOUT, x=8, y=52, rot=11, fn=(50, 29, 74), ff=(54, 34, 76), paw="fist", paw2="fist")
    out[91] = P(ANGRY, x=-3, y=55, rot=-13, fn=(33, 88, 160), ff=(41, 84, 155), paw="fist", paw2="fist", behind=True)
    out[26] = P(SHOUT, x=-6, y=56, rot=-18, fn=(12, 93, 185), ff=(21, 92, 178), paw="open", paw2="open", behind=True)
    out[54] = P(ANGRY, x=-3, y=54, rot=-7, fn=(50, 32, 74), ff=(55, 38, 76), paw="open", paw2="open")

    # Shake it off: puffed up, rocking from side to side.
    out[24] = P(SHOUT, y=54, rot=-7, puff=1.07)
    out[92] = P(SHOUT, y=55, rot=6, puff=1.12)
    out[47] = P(SHOUT, y=55, rot=-5, puff=1.13)
    out[93] = P(ANGRY, y=54, rot=4, puff=1.06)
    # Skim a bin lid.
    out[94] = P(ANGRY, x=-4, y=53, rot=-7, fn=(-8, 21, -75), paw="fist")
    out[25] = P(SHOUT, x=0, y=53, rot=3, fn=(58, 37, 84), paw="open")
    out[53] = P(SHOUT, x=0, y=53, rot=4, fn=(55, 29, 70), paw="open")
    out[95] = P(ANGRY, x=0, y=53, rot=2, fn=(42, 14, 45))

    out[28], out[55] = plain(seat), plain(seat_shout)
    out[96] = plain(seated)

    # One paw holds the weapon, three feet stay down.
    out[56] = P(y=54, rot=-1, fn=(42, 27, 74), paw="fist")
    out[57] = P(y=53, rot=0, fn=(38, 21, 60), paw="fist")
    out[58] = P(ANGRY, y=53.5, rot=0, fn=(53, 34, 84), paw="fist")
    out[59] = P(ANGRY, x=-3, y=54, rot=-4, fn=(49, 37, 88), paw="fist")
    out[97] = P(ANGRY, x=-1, y=53.5, rot=-2, fn=(51, 36, 86), paw="fist")
    out[22] = P(ANGRY, x=-4, y=55, rot=-9, fn=(24, 90, 175), paw="fist", behind=True)
    out[98] = P(ANGRY, x=-2, y=55, rot=-7, fn=(40, 82, 150), paw="fist", behind=True)
    out[46] = P(SHOUT, x=0, y=53, rot=3, fn=(57, 40, 88), paw="fist")
    out[23] = P(SHOUT, x=2, y=51, rot=7, fn=(53, 18, 60), paw="fist")
    out[60] = P(ANGRY, x=-5, y=55, rot=-10, fn=(18, 91, 180), paw="fist", behind=True)
    out[61] = P(SHOUT, x=0, y=53, rot=3, fn=(57, 38, 84), paw="open")
    out[62] = P(ANGRY, x=-5, y=48, rot=-7, fn=(38, 25, 60), paw="fist", hn=(-27, 0, 0))
    out[99] = P(ANGRY, x=1, y=50, rot=5, fn=(55, 31, 80), paw="fist", hn=(-42, 10, -50))
    out[63] = P(SHOUT, x=3, y=48, rot=8, fn=(56, 22, 70), paw="fist", hn=(-46, 7, -45))
    return {slot: pose.render() if isinstance(pose, Pose) else pose for slot, pose in out.items()}


def snap(frame: np.ndarray, hand: tuple) -> tuple:
    """The socket has to lie on a drawn pixel."""
    ys, xs = np.nonzero(frame[..., 3])
    best = np.argmin((xs - CELL / 2 - hand[0]) ** 2 + (FOOT - ys - hand[1]) ** 2)
    return int(xs[best] - CELL / 2), int(FOOT - ys[best])


def portraits() -> None:
    src = Image.open(SRC / "portraits-jimothy.webp").convert("RGB")
    tw, th = src.width / 4, src.height / 2

    def crop(col: int, x: float, y: float, z: float, size: int) -> Image.Image:
        box = (col * tw + x * tw, y * tw, col * tw + (x + z) * tw, (y + z) * tw)
        tile = src.crop(tuple(round(v) for v in box)).resize((size, size), Image.LANCZOS)
        lift = np.asarray(tile, np.float32) / 255
        return Image.fromarray((255 * lift ** 0.86).round().astype(np.uint8))

    talk = (0.015, 0.02, 0.965)
    roi = qa.build_portrait_roi_mask("portrait-jimothy-anim.png")
    base = crop(0, *talk, 96)
    strip = Image.new("RGB", (384, 96))
    for i in range(4):
        frame = crop(i, *talk, 96)
        strip.paste(bevel(Image.composite(frame, base, roi) if i < 3 else frame), (i * 96, 0))
    strip.save(ART / "portrait-jimothy-anim.png", optimize=True)
    bevel(base.copy()).save(ART / "portrait-jimothy.png", optimize=True)
    bevel(crop(0, 0.06, 0.2, 0.68, 36)).save(ART / "hud-jimothy.png", optimize=True)


def fit(name: str, width: float, trim: float = 0) -> np.ndarray:
    """One keyed picture at the wanted width, with a hard edge and the heroes' contours."""
    rgba = key_out(Image.open(SRC / f"{name}.webp"), "green")
    if trim:  # the picture of the car touches the top edge
        rgba = rgba[int(rgba.shape[0] * trim):]
    ys, xs = np.nonzero(rgba[..., 3] > 100)
    art = rgba[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    alpha = art[..., 3:] / 255
    pre = np.dstack([art[..., :3] * alpha, art[..., 3:]]).astype(np.float32)
    size = round(width), round(art.shape[0] * width / art.shape[1])
    small = np.dstack([np.asarray(Image.fromarray(pre[..., c]).resize(size, Image.LANCZOS)) for c in range(4)])
    solid = small[..., 3] >= 128
    rgb = small[..., :3] / np.maximum(small[..., 3:], 1) * 255
    return np.where(solid[..., None], np.dstack([rgb.clip(0, 255), solid * 255.0]), 0).round().astype(np.uint8)


def add_row(path, cell: int, row: list, old_rows: int) -> None:
    im = Image.open(path).convert("RGBA")
    out = Image.new("RGBA", (im.width, cell * (old_rows + 1)))
    out.paste(im.crop((0, 0, im.width, cell * old_rows)), (0, 0))
    for i, tile in enumerate(row):
        out.paste(tile, (i * cell, cell * old_rows))
    out.save(path, optimize=True)


def hard(im: Image.Image) -> Image.Image:
    px = np.asarray(im.convert("RGBA"))
    solid = px[..., 3:] >= 128
    return Image.fromarray(np.where(solid, np.dstack([px[..., :3], np.full(px.shape[:2], 255, np.uint8)]), 0).astype(np.uint8))


def on_seat(face: int, y: float, rot: float) -> Image.Image:
    """The same puppet at the scale of the race: hind paws on the seat, front paws on the handlebar."""
    global SIZE
    fighting, SIZE = SIZE, SIZE * 0.6
    frame, _ = Pose(face=face, y=y, rot=rot, hn=(-19, 0, 0), hf=(-9, 0, 0), fn=(33, 16, 0), ff=(39, 17, 0)).render()
    SIZE = fighting
    return Image.fromarray(clean(grade(frame)).round().clip(0, 255).astype(np.uint8))


def wheels(px: np.ndarray, ground: int) -> int:
    """The left edge of the back wheel."""
    return np.nonzero(px[ground - 12:ground + 1, :, 3].max(0))[0].min()


def vehicles() -> None:
    """Rows 3 (Arin) and 4 (Jimothy) of both race sheets. Glow and flames come from Brian's row."""
    path = SPRITES / "race-bikes.png"
    im = Image.open(path).convert("RGBA")
    brian = [im.crop((i * 96, 96, i * 96 + 96, 192)) for i in range(4)]
    bike = Image.fromarray(clean(fit("jimothy-bike", 70).astype(float)).astype(np.uint8))
    arin = Image.fromarray(clean(grade(fit("arin-bike", 70).astype(np.float32))).round().clip(0, 255).astype(np.uint8))
    riders = [on_seat(CALM, 46, -4), on_seat(CALM, 44.5, -4), on_seat(SHOUT, 45, -4), on_seat(ANGRY, 42, 0)]
    jimothy = []
    for rider in riders:
        out = Image.new("RGBA", (96, 96))
        out.alpha_composite(bike, (13, 95 - bike.height))
        moved = Image.new("RGBA", (96, 96))
        moved.paste(rider, (42 - 60, 95 - 25 - FOOT - 1))
        out.alpha_composite(moved)
        jimothy.append(out.crop(out.getbbox()))
    for row_index, art_row in ((2, [arin] * 4), (3, jimothy)):
        row = []
        for i, (tile, art) in enumerate(zip(brian, art_row)):
            px = np.asarray(tile).astype(int)
            yy, xx = np.mgrid[0:96, 0:96]
            solid = px[..., 3] > 0
            last = np.nonzero(solid.any(1))[0].max()
            bright = px[..., :3].max(-1) > 150
            glow = solid & {0: yy < 0, 1: yy > last - 3, 2: (yy > last - 7) & (xx < 60), 3: (xx < 20) | ((xx < 24) & bright & (yy < last - 10))}[i]
            body = np.where((solid & ~glow)[..., None], np.asarray(tile), 0)
            ground = np.nonzero(body[..., 3].any(1))[0].max()
            if i == 2:
                art = hard(art.resize((art.width * 4, art.height * 4), Image.NEAREST).rotate(17, Image.BICUBIC, expand=True).resize(
                    tuple(round(v / 4) for v in art.resize((art.width * 4, art.height * 4)).rotate(17, expand=True).size), Image.BOX))
                art = art.crop(art.getbbox())
            out = Image.fromarray(np.where(glow[..., None], np.asarray(tile), 0).astype(np.uint8))
            left = wheels(body, ground) - wheels(np.asarray(art), art.height - 1)
            out.alpha_composite(art, (max(0, left), ground + 1 - art.height))
            row.append(out)
        add_row(path, 96, row, row_index)

    path = SPRITES / "vertical-bikes.png"
    im = Image.open(path).convert("RGBA")
    brian = [im.crop((i * 64, 64, i * 64 + 64, 128)) for i in range(4)]
    # Same car, so only the seats change.
    for row_index, name in ((2, "arin-car"), (3, "jimothy-car")):
        rgba = key_out(Image.open(SRC / f"{name}.webp"), "green")
        h, w = rgba.shape[:2]
        row = []
        for i, tile in enumerate(brian):
            px = np.asarray(tile).astype(int)
            car = (px[..., 3] > 0) & ~((px[..., 2] > px[..., 0] + 30) & (np.mgrid[0:64, 0:64][0] > 45))
            ys, xs = np.nonzero(car)
            turn = {1: 22, 2: -22}.get(i, 0)
            if row_index == 2:
                gy, gx = np.nonzero(rgba[..., 3] > 100)
                top, left, tall, broad = gy.min(), gx.min(), np.ptp(gy), np.ptp(gx)
                box = (left + broad * 0.09, top + tall * 0.33, left + broad * 0.91, top + tall * 0.665)
                drop, size = 0, (round(CAR[0] * 0.82), round(CAR[1] * 0.335))
            else:
                box, drop, size = (w * 0.345, h * 0.29, w * 0.655, h * 0.655), 1, (17, 20)
            driver = Image.fromarray(rgba.clip(0, 255).astype(np.uint8)).crop(tuple(int(v) for v in box))
            art = hard(driver.resize(size, Image.LANCZOS).rotate(turn, Image.BICUBIC, expand=True))
            cx, cy = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2
            out = tile.copy()
            out.alpha_composite(art, (round(cx - art.width / 2 + 0.5), round(cy - art.height / 2 + drop)))
            row.append(out)
        add_row(path, 64, row, row_index)


def clasps() -> None:
    """His fingers over the weapon handle: Brian's glove in the colours of the paw, without the red cuff."""
    path = SPRITES / "hand-clasps.png"
    im = Image.open(path).convert("RGBA")
    px = np.asarray(im.crop((0, 16, 64, 32))).astype(np.float32)
    red = px[..., 0] > px[..., 2] + 30
    grey = px[..., :3].max(-1)
    tone = np.array([0.52, 0.47, 0.46], np.float32) * np.where(red, 70, grey)[..., None] + np.array([14, 10, 14])
    row = np.dstack([tone, px[..., 3]]).clip(0, 255).round().astype(np.uint8)
    out = im.copy()
    out.paste(Image.fromarray(row), (0, 48))
    out.save(path, optimize=True)


def bin_lid() -> None:
    """Four frames of a dented steel lid spinning flat through the air."""
    big = 6
    strip = Image.new("RGBA", (144, 24))
    for i in range(4):
        yy, xx = np.mgrid[0:24 * big, 0:36 * big] / big
        x, y = xx - 18, (yy - 13) / 0.42
        r, turn = np.hypot(x, y), np.degrees(np.arctan2(y, x)) - i * 45
        tone = 128 + 44 * np.cos(np.radians(2 * turn)) + 16 * (y < 0)
        tone = np.where((r > 9.5) & (r < 11), tone - 46, tone)
        tone = np.where(r > 13.2, tone - 26, tone)
        rgb = tone[..., None] * np.array([0.93, 0.98, 1.08])
        rgb[(r > 14.4)] = (28, 26, 38)
        solid = r <= 15.6
        a = math.radians(i * 45)
        along, across = x * math.cos(a) + y * math.sin(a), -x * math.sin(a) + y * math.cos(a)
        lift = (yy < 13) & (abs(xx - 18) < 5 * abs(math.cos(a)) + 1.5) & (yy > 8.5)
        handle = (abs(along) < 5) & (abs(across) < 2.6)
        rgb[handle] = (46, 44, 58)
        rgb[lift & (yy < 10)] = (196, 204, 220)
        rgb[lift & (yy >= 10) & (abs(abs(xx - 18) - 5 * abs(math.cos(a))) < 1)] = (46, 44, 58)
        rgba = np.dstack([rgb.clip(0, 255), (solid | (lift & (yy < 10))) * 255.0])
        small = rgba.reshape(24, big, 36, big, 4).mean((1, 3))
        small = np.where(small[..., 3:] >= 128, np.dstack([small[..., :3], np.full((24, 36), 255.0)]), 0)
        strip.paste(Image.fromarray(small.round().astype(np.uint8)), (i * 36, 0))
    strip.save(SPRITES / "bin-lid.png", optimize=True)


def main() -> None:
    bin_lid()
    portraits()
    vehicles()
    clasps()
    frames = hero_frames()
    assert sorted(frames) == list(range(100)), sorted(set(range(100)) - set(frames))
    art = [clean(grade(frames[i][0])) for i in range(100)]
    armed = [trot(i / 10, 64, True).render() for i in range(10)] + [gallop(i / 8, 92, True).render() for i in range(8)]
    armed += [armed[0], armed[10]]
    sheet(art, 10, SPRITES / "hero-jimothy.png")
    sheet([clean(grade(f)) for f, _ in armed], 10, SPRITES / "jimothy-armed.png")
    if "--sockets" in sys.argv:
        spots = {i: snap(art[i], frames[i][1]) for i in range(100)}
        spots |= {100 + i: snap(f, hand) for i, (f, hand) in enumerate(armed[:18])}
        mask = art[41][..., 3] > 0
        ys, xs = np.nonzero(mask)
        cx, cy = round(xs.mean() - CELL / 2), round(ys.mean() - FOOT)
        reach = [round(max((xs - CELL / 2 - cx) * math.sin(math.radians(a)) + (ys - FOOT - cy) * math.cos(math.radians(a)))) for a in range(-120, 121, 15)]
        print("TUCK", [cx, cy, *reach])
        for row in range(0, 118, 6):
            print("      " + " ".join(f"{i}: {{ x: {spots[i][0]}, y: {spots[i][1]} }}," for i in range(row, min(118, row + 6))))


if __name__ == "__main__":
    main()
