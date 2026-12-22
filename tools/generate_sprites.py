#!/usr/bin/env python3
"""16-bit Sega Genesis (Streets of Rage 2 style) sprite, road, and bitmap-font generator
for Streets of Grump: The Birthday Heist.

Outputs:
  public/assets/sprites/hero-danny.png     (512x448, 8x7 of 64x64, 56f)
  public/assets/sprites/hero-brian.png     (512x448, 8x7 of 64x64, 56f)
  public/assets/sprites/hero-arin.png      (512x448, 8x7 of 64x64, 56f)
  public/assets/sprites/enemy-ned.png      (512x192, 8x3 of 64x64, 24f)
  public/assets/sprites/enemy-bruiser.png  (512x192, 8x3 of 64x64, 24f)
  public/assets/sprites/enemy-goblin.png   (512x192, 8x3 of 64x64, 24f)
  public/assets/sprites/enemy-witch.png    (512x192, 8x3 of 64x64, 24f)
  public/assets/sprites/enemy-rab.png      (576x216, 8x3 of 72x72, 24f)
  public/assets/sprites/boss-conehead.png  (588x336, 7x4 of 84x84, 28f)
  public/assets/sprites/props.png          (432x64,  9x1 of 48x64,  9f)
  public/assets/sprites/items.png          (192x24,  8x1 of 24x24,  8f)
  public/assets/sprites/fx.png             (288x192, 6x4 of 48x48, 24f)
  public/assets/sprites/go-arrow.png       (128x32,  2x1 of 64x32,  2f)
  public/assets/art/road-glasgow.png       (128x96, opaque seamless)
  public/assets/art/road-subway.png        (128x96, opaque seamless)
  public/assets/art/road-docks.png         (128x96, opaque seamless)
  public/assets/font/arcade-font.png       (160x40, AngelCode BMFont atlas)
  public/assets/font/arcade-font.xml       (AngelCode BMFont XML)
"""

from __future__ import annotations

import math
import os
import random
from dataclasses import dataclass
from typing import Callable, Dict, List, Optional, Sequence, Tuple
from xml.sax.saxutils import quoteattr

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SPRITE_DIR = os.path.join(ROOT, "public", "assets", "sprites")
ART_DIR = os.path.join(ROOT, "public", "assets", "art")
FONT_DIR = os.path.join(ROOT, "public", "assets", "font")

RGBA = Tuple[int, int, int, int]
RGB = Tuple[int, int, int]
Pt = Tuple[float, float]

# 4x4 Bayer matrix normalized to [-0.5, 0.5]
BAYER4 = [
    [-0.46875, 0.03125, -0.34375, 0.15625],
    [0.28125, -0.21875, 0.40625, -0.09375],
    [-0.28125, 0.21875, -0.40625, 0.09375],
    [0.46875, -0.03125, 0.34375, -0.15625],
]

# Standard directional light (top-left forward, classic Sega Genesis sprite shading)
LIGHT_X, LIGHT_Y, LIGHT_Z = -0.50, -0.70, 0.51


def hx(s: str, a: int = 255) -> RGBA:
    s = s.lstrip("#")
    return (int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16), a)


def mix(c1: RGBA, c2: RGBA, t: float) -> RGBA:
    t = max(0.0, min(1.0, t))
    return (
        int(round(c1[0] + (c2[0] - c1[0]) * t)),
        int(round(c1[1] + (c2[1] - c1[1]) * t)),
        int(round(c1[2] + (c2[2] - c1[2]) * t)),
        int(round(c1[3] + (c2[3] - c1[3]) * t)),
    )


def scale_rgb(c: RGBA, f: float) -> RGBA:
    return (
        max(0, min(255, int(round(c[0] * f)))),
        max(0, min(255, int(round(c[1] * f)))),
        max(0, min(255, int(round(c[2] * f)))),
        c[3],
    )


@dataclass(frozen=True)
class Ramp:
    """5-step Genesis color ramp: spec (optional rim), hi, mid, shd, deep."""
    hi: RGBA
    mid: RGBA
    shd: RGBA
    deep: RGBA
    spec: Optional[RGBA] = None

    def pick(self, shade: float, x: int, y: int, bias: float = 0.0, dither: float = 0.16) -> RGBA:
        s = shade + bias + BAYER4[y & 3][x & 3] * dither
        if self.spec is not None and s > 0.90:
            return self.spec
        if s > 0.62:
            return self.hi
        if s > 0.34:
            return self.mid
        if s > 0.12:
            return self.shd
        return self.deep

    def darkened(self, steps: int = 1) -> "Ramp":
        if steps <= 0:
            return self
        if steps == 1:
            return Ramp(hi=self.mid, mid=self.shd, shd=self.deep, deep=scale_rgb(self.deep, 0.72), spec=None)
        return Ramp(
            hi=self.shd,
            mid=self.deep,
            shd=scale_rgb(self.deep, 0.75),
            deep=scale_rgb(self.deep, 0.55),
            spec=None,
        )


def ramp_hex(hi: str, mid: str, shd: str, deep: str, spec: Optional[str] = None) -> Ramp:
    return Ramp(hx(hi), hx(mid), hx(shd), hx(deep), hx(spec) if spec else None)


# Shared tinted outlines (never pure sterile #000000)
OUTLINE_DARK = hx("#110f1d")
OUTLINE_NAVY = hx("#0a0c18")
OUTLINE_WARM = hx("#1a0e18")
OUTLINE_IRON = hx("#12131f")
WHITE = hx("#ffffff")
CREAM = hx("#fff4d6")
BLACK_PUPIL = hx("#0d0b14")

# Palettes
SKIN_LIGHT = ramp_hex("#ffd4b3", "#f0ab83", "#c97a58", "#8f4938", "#ffe8d6")
SKIN_DANNY = ramp_hex("#ffd6b6", "#f0ae86", "#cb7d5a", "#914d3b", "#ffebd9")
SKIN_ARIN = ramp_hex("#ffc9a6", "#e89f78", "#bd6d4f", "#844332", "#ffe0ca")
SKIN_TAN = ramp_hex("#f2b98e", "#d69267", "#ab6643", "#743f2a", "#ffd6b5")
SKIN_RUDDY = ramp_hex("#f8be9e", "#e08d72", "#b45e4d", "#7d3832", "#ffd6c2")
SKIN_GOBLIN = ramp_hex("#87e88d", "#4bbd65", "#29854a", "#174d33", "#c6ffc4")
SKIN_PALE = ramp_hex("#e8d8ee", "#c8b2d4", "#987fa8", "#654f78", "#f7ecfc")

DANNY_BLUE = ramp_hex("#45a9ff", "#1c6ee8", "#1041a8", "#0c2164", "#96d7ff")
DANNY_GOLD = ramp_hex("#ffe96b", "#f5b822", "#be7b0f", "#7a4408", "#fffac0")
DANNY_RED = ramp_hex("#ff5c6b", "#d91e3a", "#94102b", "#54081c", "#ffa6ad")
DANNY_HAIR = ramp_hex("#7f5236", "#57321d", "#3a1e12", "#23110a", "#b07c55")

# Ninja Brian: rich midnight-indigo 4-shade ramp so details pop against dark Glasgow backgrounds
BRIAN_GI = ramp_hex("#546299", "#303861", "#1e2340", "#111428", "#889bd4")
BRIAN_WRAP = ramp_hex("#7482b5", "#4a5582", "#2f3659", "#1a1e36", "#aab8e6")
BRIAN_SCARF = ramp_hex("#ff6370", "#db2138", "#961128", "#540819", "#ffb3ba")
STEEL_BRIGHT = ramp_hex("#dae6f7", "#99aec9", "#5c708f", "#334059", "#ffffff")

ARIN_HOODIE = ramp_hex("#c9425a", "#94223a", "#661428", "#3b0a17", "#ed788d")
ARIN_TEE = ramp_hex("#454157", "#2c2838", "#1c1926", "#100e17", "#6b6582")
ARIN_HAIR = ramp_hex("#69442e", "#45291a", "#2b1810", "#180d09", "#946447")
ARIN_BLONDE = ramp_hex("#fff07d", "#e8be2c", "#b08211", "#6e4906", "#ffffc7")
ARIN_JEANS = ramp_hex("#4f73ad", "#2e4b7d", "#1c3157", "#111d38", "#7da2db")
ARIN_SHOE = ramp_hex("#ff5757", "#cf232e", "#8f1322", "#520a14", "#ffa3a3")
SOLE_WHITE = ramp_hex("#f2f4ff", "#c4cadb", "#8a91a8", "#555a70", "#ffffff")

# Enemy palettes
NED_TEAL = ramp_hex("#42e3d8", "#19a8a4", "#0e6d73", "#0a3f4a", "#a3fff7")
NED_HAIR = ramp_hex("#e0b143", "#b07c20", "#734b11", "#422808", "#ffe085")
LEATHER_BLK = ramp_hex("#575c73", "#36394a", "#212230", "#12121c", "#828aa6")
BRUISER_HAIR = ramp_hex("#e87533", "#b8451a", "#7d270c", "#471406", "#ffad6e")
TARTAN_RED = ramp_hex("#eb444e", "#b51f31", "#781122", "#470916", "#ff8c93")
TARTAN_GRN = ramp_hex("#38b865", "#1c8044", "#10522e", "#082e1b", "#7be098")
GOBLIN_CYAN = ramp_hex("#5cf2ff", "#17b8d9", "#0c7499", "#083e5c", "#bfffff")
WITCH_PURPLE = ramp_hex("#a855f7", "#7329bf", "#4b1685", "#290b4d", "#d9a8ff")
WITCH_GOLD = ramp_hex("#ffcf5e", "#cf9121", "#8c560d", "#522d06", "#fff1b0")
RAB_SHIRT = ramp_hex("#edf2ff", "#bcc6e0", "#828eab", "#4f5973", "#ffffff")
RAB_BOW = ramp_hex("#ff5768", "#cc1b33", "#850e21", "#4a0613", "#ffa8b0")

CONE_ORANGE = ramp_hex("#ff8c2b", "#eb5813", "#a83308", "#611904", "#ffd185")
ARMOR_STEEL = ramp_hex("#b8c8e0", "#778ba8", "#475773", "#273147", "#eef5ff")
LAMP_IRON = ramp_hex("#69758c", "#414a5c", "#282e3b", "#151924", "#9ca8bf")
LANTERN_GLOW = ramp_hex("#ffffa8", "#ffc938", "#e87815", "#943508", "#ffffff")

WOOD_BROWN = ramp_hex("#bd8650", "#8f5b31", "#61391c", "#3b2110", "#e3b37d")
PHONE_RED = ramp_hex("#ff5252", "#cf1f28", "#8f111c", "#4f0810", "#ff9e9e")
BIN_STEEL = ramp_hex("#9aa8bf", "#64738c", "#3d485c", "#232a38", "#d4e0f2")


class PixelCanvas:
    """RGBA pixel grid supporting pseudo-3D Genesis ramp shading and selective outlining."""

    def __init__(self, w: int, h: int) -> None:
        self.w = w
        self.h = h
        self.buf: List[List[Optional[RGBA]]] = [[None] * w for _ in range(h)]

    def clear(self) -> None:
        for y in range(self.h):
            row = self.buf[y]
            for x in range(self.w):
                row[x] = None

    def copy(self) -> "PixelCanvas":
        c = PixelCanvas(self.w, self.h)
        for y in range(self.h):
            c.buf[y] = self.buf[y][:]
        return c

    def set(self, x: int, y: int, col: RGBA) -> None:
        if 0 <= x < self.w and 0 <= y < self.h:
            if col[3] >= 255:
                self.buf[y][x] = col
            elif col[3] > 0:
                dst = self.buf[y][x]
                if dst is None:
                    self.buf[y][x] = col
                else:
                    a = col[3] / 255.0
                    self.buf[y][x] = (
                        int(col[0] * a + dst[0] * (1 - a)),
                        int(col[1] * a + dst[1] * (1 - a)),
                        int(col[2] * a + dst[2] * (1 - a)),
                        min(255, int(dst[3] + col[3] * (1 - dst[3] / 255.0))),
                    )

    def get(self, x: int, y: int) -> Optional[RGBA]:
        if 0 <= x < self.w and 0 <= y < self.h:
            return self.buf[y][x]
        return None

    def blend_add(self, x: int, y: int, col: RGBA) -> None:
        if 0 <= x < self.w and 0 <= y < self.h and col[3] > 0:
            dst = self.buf[y][x]
            a = col[3] / 255.0
            if dst is None:
                self.buf[y][x] = col
            else:
                self.buf[y][x] = (
                    min(255, int(dst[0] + col[0] * a)),
                    min(255, int(dst[1] + col[1] * a)),
                    min(255, int(dst[2] + col[2] * a)),
                    min(255, max(dst[3], col[3])),
                )

    def rect(self, x0: int, y0: int, x1: int, y1: int, col: RGBA) -> None:
        for y in range(max(0, y0), min(self.h, y1 + 1)):
            row = self.buf[y]
            for x in range(max(0, x0), min(self.w, x1 + 1)):
                row[x] = col

    def line(self, x0: float, y0: float, x1: float, y1: float, col: RGBA) -> None:
        dx = x1 - x0
        dy = y1 - y0
        steps = max(1, int(max(abs(dx), abs(dy)) * 1.5))
        for i in range(steps + 1):
            t = i / steps
            self.set(int(round(x0 + dx * t)), int(round(y0 + dy * t)), col)

    def ellipse(
        self,
        cx: float,
        cy: float,
        rx: float,
        ry: float,
        ramp: Ramp,
        angle: float = 0.0,
        bias: float = 0.0,
        dither: float = 0.16,
        shader: Optional[Callable[[int, int, float, float, float], Optional[RGBA]]] = None,
    ) -> None:
        if rx <= 0.1 or ry <= 0.1:
            return
        ca, sa = math.cos(-angle), math.sin(-angle)
        rad = max(rx, ry) + 2
        x0, x1 = max(0, int(cx - rad)), min(self.w - 1, int(cx + rad))
        y0, y1 = max(0, int(cy - rad)), min(self.h - 1, int(cy + rad))
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                dx = (x + 0.5) - cx
                dy = (y + 0.5) - cy
                lx = dx * ca - dy * sa
                ly = dx * sa + dy * ca
                nx = lx / rx
                ny = ly / ry
                d2 = nx * nx + ny * ny
                if d2 <= 1.0:
                    nz = math.sqrt(max(0.0, 1.0 - d2))
                    # Rotate normal back to screen space
                    wnx = nx * math.cos(angle) - ny * math.sin(angle)
                    wny = nx * math.sin(angle) + ny * math.cos(angle)
                    ndotl = max(0.0, wnx * LIGHT_X + wny * LIGHT_Y + nz * LIGHT_Z)
                    # Subtle top-left rim boost for crisp 16-bit volume
                    shade = ndotl * 0.88 + nz * 0.16
                    if shader is not None:
                        custom = shader(x, y, nx, ny, shade + bias)
                        if custom is not None:
                            self.set(x, y, custom)
                            continue
                    self.set(x, y, ramp.pick(shade, x, y, bias=bias, dither=dither))

    def capsule(
        self,
        x0: float,
        y0: float,
        r0: float,
        x1: float,
        y1: float,
        r1: float,
        ramp: Ramp,
        bias: float = 0.0,
        dither: float = 0.16,
        bulge: float = 0.0,
        shader: Optional[Callable[[int, int, float, float, float], Optional[RGBA]]] = None,
    ) -> None:
        vx, vy = x1 - x0, y1 - y0
        l2 = vx * vx + vy * vy
        rmax = max(r0, r1) + max(0.0, bulge) + 2
        bx0 = max(0, int(min(x0, x1) - rmax))
        bx1 = min(self.w - 1, int(max(x0, x1) + rmax))
        by0 = max(0, int(min(y0, y1) - rmax))
        by1 = min(self.h - 1, int(max(y0, y1) + rmax))
        for y in range(by0, by1 + 1):
            py = y + 0.5
            for x in range(bx0, bx1 + 1):
                px = x + 0.5
                if l2 < 1e-4:
                    t = 0.0
                    cx, cy = x0, y0
                else:
                    t = max(0.0, min(1.0, ((px - x0) * vx + (py - y0) * vy) / l2))
                    cx, cy = x0 + vx * t, y0 + vy * t
                r = r0 + (r1 - r0) * t + bulge * math.sin(t * math.pi)
                if r <= 0.15:
                    continue
                dx, dy = px - cx, py - cy
                d2 = dx * dx + dy * dy
                if d2 <= r * r:
                    nx = dx / r
                    ny = dy / r
                    nz = math.sqrt(max(0.0, 1.0 - d2 / (r * r)))
                    ndotl = max(0.0, nx * LIGHT_X + ny * LIGHT_Y + nz * LIGHT_Z)
                    shade = ndotl * 0.85 + nz * 0.18
                    if shader is not None:
                        custom = shader(x, y, t, (dx * (-vy) + dy * vx) / (max(0.1, math.sqrt(l2)) * r), shade + bias)
                        if custom is not None:
                            self.set(x, y, custom)
                            continue
                    self.set(x, y, ramp.pick(shade, x, y, bias=bias, dither=dither))

    def poly(
        self,
        pts: Sequence[Pt],
        ramp: Ramp,
        bias: float = 0.0,
        dither: float = 0.14,
        grad_dir: Pt = (-0.4, -0.9),
        shader: Optional[Callable[[int, int, float, float, float], Optional[RGBA]]] = None,
    ) -> None:
        if len(pts) < 3:
            return
        xs = [p[0] for p in pts]
        ys = [p[1] for p in pts]
        bx0, bx1 = max(0, int(min(xs)) - 1), min(self.w - 1, int(max(xs)) + 1)
        by0, by1 = max(0, int(min(ys)) - 1), min(self.h - 1, int(max(ys)) + 1)
        min_x, max_x = min(xs), max(xs)
        min_y, max_y = min(ys), max(ys)
        w = max(1.0, max_x - min_x)
        h = max(1.0, max_y - min_y)
        n = len(pts)
        # Precompute edge lengths for bevel shade
        for y in range(by0, by1 + 1):
            py = y + 0.5
            for x in range(bx0, bx1 + 1):
                px = x + 0.5
                inside = False
                j = n - 1
                min_d = 999.0
                for i in range(n):
                    xi, yi = pts[i]
                    xj, yj = pts[j]
                    if ((yi > py) != (yj > py)) and (px < (xj - xi) * (py - yi) / ((yj - yi) or 1e-6) + xi):
                        inside = not inside
                    # distance to segment
                    ex, ey = xj - xi, yj - yi
                    el2 = ex * ex + ey * ey
                    t = 0.0 if el2 < 1e-5 else max(0.0, min(1.0, ((px - xi) * ex + (py - yi) * ey) / el2))
                    dd = math.hypot(px - (xi + ex * t), py - (yi + ey * t))
                    if dd < min_d:
                        min_d = dd
                    j = i
                if inside:
                    u = (px - min_x) / w
                    v = (py - min_y) / h
                    g = ((u - 0.5) * grad_dir[0] + (v - 0.5) * grad_dir[1]) + 0.5
                    bevel = min(1.0, min_d / 2.2)
                    shade = g * 0.72 + bevel * 0.34
                    if shader is not None:
                        custom = shader(x, y, u, v, shade + bias)
                        if custom is not None:
                            self.set(x, y, custom)
                            continue
                    self.set(x, y, ramp.pick(shade, x, y, bias=bias, dither=dither))

    def ribbon(self, pts: Sequence[Pt], widths: Sequence[float], ramp: Ramp, bias: float = 0.0, wave_folds: int = 0) -> None:
        if len(pts) < 2:
            return
        for i in range(len(pts) - 1):
            x0, y0 = pts[i]
            x1, y1 = pts[i + 1]
            r0 = widths[i] * 0.5
            r1 = widths[i + 1] * 0.5
            b = bias + (0.14 * math.sin(i * 2.1) if wave_folds else 0.0)
            self.capsule(x0, y0, r0, x1, y1, r1, ramp, bias=b, dither=0.14)

    def composite(self, other: "PixelCanvas", dx: int = 0, dy: int = 0, inner_line: Optional[RGBA] = None) -> None:
        """Composites other onto self. If inner_line is given, paints subtle 1px crevice on overlapping edges."""
        if inner_line is not None:
            for y in range(other.h):
                for x in range(other.w):
                    if other.buf[y][x] is not None:
                        continue
                    tx, ty = x + dx, y + dy
                    if 0 <= tx < self.w and 0 <= ty < self.h and self.buf[ty][tx] is not None:
                        # Adjacent to other?
                        adj = False
                        for ox, oy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                            nx, ny = x + ox, y + oy
                            if 0 <= nx < other.w and 0 <= ny < other.h and other.buf[ny][nx] is not None:
                                adj = True
                                break
                        if adj:
                            self.buf[ty][tx] = inner_line
        for y in range(other.h):
            ty = y + dy
            if not (0 <= ty < self.h):
                continue
            src_row = other.buf[y]
            dst_row = self.buf[ty]
            for x in range(other.w):
                col = src_row[x]
                if col is not None:
                    tx = x + dx
                    if 0 <= tx < self.w:
                        if col[3] >= 255:
                            dst_row[tx] = col
                        else:
                            self.set(tx, ty, col)

    def apply_outline(self, color: RGBA, selective: bool = False) -> None:
        """4-neighbor cardinal 1px outline pass (authentic SoR2 sharpness)."""
        snap = [row[:] for row in self.buf]
        for y in range(self.h):
            for x in range(self.w):
                if snap[y][x] is not None:
                    continue
                for ox, oy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = x + ox, y + oy
                    if 0 <= nx < self.w and 0 <= ny < self.h:
                        nb = snap[ny][nx]
                        if nb is not None and nb[3] > 180:
                            if selective:
                                # Darken neighbor subtly on top-left, crisp deep outline on bottom-right
                                if oy == 1 or ox == 1:
                                    self.buf[y][x] = mix(color, nb, 0.25)
                                else:
                                    self.buf[y][x] = color
                            else:
                                self.buf[y][x] = color
                            break

    def shift_to_ground(self, target_y: int) -> None:
        """Shifts sprite vertically so lowest opaque pixel lands strictly on target_y."""
        bottom = -1
        for y in range(self.h - 1, -1, -1):
            if any(c is not None and c[3] > 128 for c in self.buf[y]):
                bottom = y
                break
        if bottom < 0:
            return
        dy = target_y - bottom
        if dy == 0:
            return
        new_buf: List[List[Optional[RGBA]]] = [[None] * self.w for _ in range(self.h)]
        for y in range(self.h):
            ny = y + dy
            if 0 <= ny < self.h:
                new_buf[ny] = self.buf[y][:]
        self.buf = new_buf

    def bbox(self) -> Optional[Tuple[int, int, int, int]]:
        x0, y0, x1, y1 = self.w, self.h, -1, -1
        for y in range(self.h):
            for x in range(self.w):
                c = self.buf[y][x]
                if c is not None and c[3] > 16:
                    if x < x0: x0 = x
                    if x > x1: x1 = x
                    if y < y0: y0 = y
                    if y > y1: y1 = y
        return None if x1 < 0 else (x0, y0, x1, y1)

    def to_image(self) -> Image.Image:
        img = Image.new("RGBA", (self.w, self.h), (0, 0, 0, 0))
        px = img.load()
        for y in range(self.h):
            row = self.buf[y]
            for x in range(self.w):
                c = row[x]
                if c is not None:
                    px[x, y] = c
        return img


def make_smear_arc(
    pc: PixelCanvas,
    cx: float,
    cy: float,
    r_inner: float,
    r_outer: float,
    ang_start: float,
    ang_end: float,
    col_core: RGBA,
    col_mid: RGBA,
    col_edge: RGBA,
) -> None:
    """Draws a crescent 16-bit motion smear arc (no outline, glowing energy)."""
    x0 = max(0, int(cx - r_outer - 2))
    x1 = min(pc.w - 1, int(cx + r_outer + 2))
    y0 = max(0, int(cy - r_outer - 2))
    y1 = min(pc.h - 1, int(cy + r_outer + 2))
    span = ang_end - ang_start
    if abs(span) < 0.01:
        return
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            dx, dy = (x + 0.5) - cx, (y + 0.5) - cy
            r = math.hypot(dx, dy)
            if r < r_inner or r > r_outer:
                continue
            a = math.atan2(dy, dx)
            # unwrap relative to ang_start
            rel = (a - ang_start) % (2 * math.pi)
            if span > 0:
                if rel > span:
                    continue
                t = rel / span
            else:
                rel2 = (ang_start - a) % (2 * math.pi)
                if rel2 > -span:
                    continue
                t = rel2 / (-span)
            # Taper width at tail (t=0) and tip (t=1)
            thick = math.sin(t ** 0.7 * math.pi)
            rn = (r - r_inner) / max(0.5, r_outer - r_inner)
            band_min = 0.55 - 0.55 * thick
            band_max = 0.55 + 0.45 * thick
            if rn < band_min or rn > band_max:
                continue
            if rn > 0.72 and t > 0.35:
                pc.set(x, y, col_core)
            elif rn > 0.35 and t > 0.15:
                pc.set(x, y, col_mid)
            else:
                if (x + y) % 2 == 0 or t > 0.25:
                    pc.set(x, y, col_edge)


def draw_star(pc: PixelCanvas, cx: float, cy: float, r_out: float, r_in: float, col: RGBA, core: Optional[RGBA] = None, points: int = 6, rot: float = 0.0) -> None:
    pts: List[Pt] = []
    for i in range(points * 2):
        a = rot + i * math.pi / points - math.pi / 2
        r = r_out if i % 2 == 0 else r_in
        pts.append((cx + math.cos(a) * r, cy + math.sin(a) * r))
    min_x, max_x = max(0, int(cx - r_out - 1)), min(pc.w - 1, int(cx + r_out + 1))
    min_y, max_y = max(0, int(cy - r_out - 1)), min(pc.h - 1, int(cy + r_out + 1))
    n = len(pts)
    for y in range(min_y, max_y + 1):
        py = y + 0.5
        for x in range(min_x, max_x + 1):
            px = x + 0.5
            inside = False
            j = n - 1
            for i in range(n):
                xi, yi = pts[i]
                xj, yj = pts[j]
                if ((yi > py) != (yj > py)) and (px < (xj - xi) * (py - yi) / ((yj - yi) or 1e-6) + xi):
                    inside = not inside
                j = i
            if inside:
                d = math.hypot(px - cx, py - cy)
                if core is not None and d < r_in * 0.85:
                    pc.set(x, y, core)
                else:
                    pc.set(x, y, col)


def tartan_shader(red: Ramp, grn: Ramp, dark: RGBA, yellow: RGBA) -> Callable[[int, int, float, float, float], Optional[RGBA]]:
    def fn(x: int, y: int, u: float, v: float, shade: float) -> Optional[RGBA]:
        gx = x % 8
        gy = y % 8
        is_x_line = gx in (0, 1)
        is_y_line = gy in (0, 1)
        if gx == 4 or gy == 4:
            return yellow if shade > 0.42 else mix(yellow, dark, 0.5)
        if is_x_line and is_y_line:
            return dark
        if is_x_line or is_y_line:
            return grn.pick(shade, x, y, dither=0.1)
        return red.pick(shade, x, y, dither=0.12)
    return fn


def draw_kunai(pc: PixelCanvas, hx_: float, hy_: float, ang: float, length: float = 11.0, glowing: bool = False) -> None:
    ca, sa = math.cos(ang), math.sin(ang)
    nx, ny = -sa, ca
    # Ring pommel
    rx, ry = hx_ - ca * 2.5, hy_ - sa * 2.5
    pc.ellipse(rx, ry, 1.5, 1.5, BRIAN_WRAP)
    # Handle
    pc.capsule(hx_ - ca * 1.5, hy_ - sa * 1.5, 1.0, hx_ + ca * 2.0, hy_ + sa * 2.0, 1.0, LEATHER_BLK)
    # Guard
    pc.capsule(hx_ + ca * 2.0 - nx * 1.8, hy_ + sa * 2.0 - ny * 1.8, 0.8, hx_ + ca * 2.0 + nx * 1.8, hy_ + sa * 2.0 + ny * 1.8, 0.8, STEEL_BRIGHT)
    # Diamond blade
    tip = (hx_ + ca * length, hy_ + sa * length)
    base_l = (hx_ + ca * 2.8 + nx * 2.1, hy_ + sa * 2.8 + ny * 2.1)
    base_r = (hx_ + ca * 2.8 - nx * 2.1, hy_ + sa * 2.8 - ny * 2.1)
    mid = (hx_ + ca * (2.8 + (length - 2.8) * 0.32), hy_ + sa * (2.8 + (length - 2.8) * 0.32))
    blade_ramp = Ramp(WHITE, hx("#b8e7ff"), hx("#67b8e8"), hx("#28679c"), WHITE) if glowing else STEEL_BRIGHT
    pc.poly([base_l, tip, base_r, (hx_ + ca * 2.2, hy_ + sa * 2.2)], blade_ramp, grad_dir=(-ny, -nx))
    pc.line(mid[0], mid[1], tip[0], tip[1], WHITE)


def draw_shuriken(pc: PixelCanvas, cx: float, cy: float, r: float, rot: float) -> None:
    for i in range(4):
        a = rot + i * math.pi / 2
        tip = (cx + math.cos(a) * r, cy + math.sin(a) * r)
        l = (cx + math.cos(a + 0.55) * r * 0.42, cy + math.sin(a + 0.55) * r * 0.42)
        rr = (cx + math.cos(a - 0.55) * r * 0.42, cy + math.sin(a - 0.55) * r * 0.42)
        pc.poly([l, tip, rr, (cx, cy)], STEEL_BRIGHT, dither=0.05)
    pc.set(int(cx), int(cy), OUTLINE_DARK)


def draw_curly_afro(pc: PixelCanvas, cx: float, cy: float, rx: float, ry: float, ramp: Ramp, seed: int = 7) -> None:
    """Sculpted 16-bit voluminous curly afro silhouette with sunlit curl clusters."""
    rng = random.Random(seed)
    # Main lush dome
    pc.ellipse(cx, cy, rx, ry, ramp, bias=-0.04, dither=0.22)
    # Organic overlapping curl puffs around perimeter
    count = 13
    for i in range(count):
        a = math.pi * 0.85 + (i / (count - 1)) * math.pi * 1.45
        pr = 2.6 + (0.6 if i % 2 == 0 else 0.0)
        px = cx + math.cos(a) * (rx - 1.1)
        py = cy + math.sin(a) * (ry - 1.1)
        pc.ellipse(px, py, pr, pr * 0.95, ramp, bias=0.08 if a > math.pi * 1.1 and a < math.pi * 1.7 else -0.08, dither=0.18)
    # Specular curl crescent highlights across crown
    for i in range(9):
        hx_ = cx + rng.uniform(-rx * 0.62, rx * 0.55)
        hy_ = cy + rng.uniform(-ry * 0.72, -ry * 0.05)
        pc.set(int(hx_), int(hy_), ramp.spec or ramp.hi)
        pc.set(int(hx_ + 1), int(hy_), ramp.hi)
        pc.set(int(hx_), int(hy_ + 1), ramp.deep)
    # Lower sideburn tufts
    pc.ellipse(cx - rx * 0.68, cy + ry * 0.55, 2.3, 2.8, ramp, bias=-0.12)
    pc.ellipse(cx + rx * 0.25, cy + ry * 0.72, 1.8, 1.5, ramp, bias=-0.2)


# ---------------------------------------------------------------------------
# Articulated Hero Skeleton (56 shared frames per hero!)
# ---------------------------------------------------------------------------

def solve_pose(
    hip: Pt = (32, 39),
    torso_dx: float = 1.0,
    torso_dy: float = -13.5,
    head_dx: float = 1.0,
    head_dy: float = -6.8,
    b_arm: Tuple[Pt, Pt] = ((36, 33), (42, 30)),  # elbow, hand (back arm = character left / forward-side)
    f_arm: Tuple[Pt, Pt] = ((26, 34), (31, 30)),  # elbow, hand (front arm = character right / nearer camera)
    b_leg: Tuple[Pt, Pt] = ((37, 49), (39, 58)),  # knee, foot
    f_leg: Tuple[Pt, Pt] = ((27, 49), (26, 58)),  # knee, foot
    expr: str = "ready",
    airborne: bool = False,
    cape_phase: float = 0.0,
    cape_flare: float = 1.0,
    lying: bool = False,
    tumble: bool = False,
    fx: str = "",
    fx_phase: float = 0.0,
    tilt_deg: float = 0.0,
    weapon_ang: Optional[float] = None,
    weapon_hand: str = "f",
    show_kunai: bool = False,
) -> Dict:
    return dict(
        hip=hip,
        torso_dx=torso_dx,
        torso_dy=torso_dy,
        head_dx=head_dx,
        head_dy=head_dy,
        b_arm=b_arm,
        f_arm=f_arm,
        b_leg=b_leg,
        f_leg=f_leg,
        expr=expr,
        airborne=airborne,
        cape_phase=cape_phase,
        cape_flare=cape_flare,
        lying=lying,
        tumble=tumble,
        fx=fx,
        fx_phase=fx_phase,
        tilt_deg=tilt_deg,
        weapon_ang=weapon_ang,
        weapon_hand=weapon_hand,
        show_kunai=show_kunai,
    )


def build_hero_poses(hero_id: str) -> List[Dict]:
    """Builds the exact 56-frame shared arcade layout for Danny, Brian, or Arin."""
    poses: List[Dict] = []

    # 0..3: idle (4f breathing bounce, subtle guard bob)
    for i in range(4):
        bob = [0.0, 1.0, 1.5, 0.5][i]
        sway = [0.0, 0.5, 0.0, -0.5][i]
        if hero_id == "brian":
            # Sleek crouched shinobi stance
            poses.append(solve_pose(
                hip=(31, 41 + bob * 0.8), torso_dx=2.0, torso_dy=-12.5, head_dx=1.5, head_dy=-6.5,
                b_arm=((37, 33 + bob), (42, 29 + bob * 0.5)),
                f_arm=((25, 34 + bob), (33, 33 + bob * 0.7)),
                b_leg=((38, 50 + bob * 0.3), (40, 58)),
                f_leg=((26, 49 + bob * 0.3), (23, 58)),
                expr="deadpan", cape_phase=i * 1.4, cape_flare=1.05, show_kunai=True,
            ))
        elif hero_id == "arin":
            # Wide aggressive brawler guard
            poses.append(solve_pose(
                hip=(31, 40 + bob * 0.9), torso_dx=1.5, torso_dy=-13.0, head_dx=1.5, head_dy=-6.8,
                b_arm=((38, 32 + bob), (43, 27 + bob * 0.5)),
                f_arm=((24, 34 + bob), (32, 31 + bob * 0.8)),
                b_leg=((38, 49 + bob * 0.3), (40, 58)),
                f_leg=((26, 49 + bob * 0.3), (23, 58)),
                expr="grump", cape_phase=i * 1.2, cape_flare=0.9,
            ))
        else:
            # Heroic buoyant Danny stance
            poses.append(solve_pose(
                hip=(31, 39 + bob * 0.8), torso_dx=1.0 + sway * 0.3, torso_dy=-13.5, head_dx=1.0, head_dy=-6.8,
                b_arm=((38, 32 + bob), (43, 28 + bob * 0.6)),
                f_arm=((24, 33 + bob), (30, 29 + bob * 0.6)),
                b_leg=((37, 48 + bob * 0.2), (39, 58)),
                f_leg=((27, 49 + bob * 0.2), (24, 58)),
                expr="smile", cape_phase=i * 1.5, cape_flare=1.1,
            ))

    # 4..9: walk (6f full arcade stride with opposing arm/leg swing & vertical bob)
    walk_b_feet = [(39, 58), (34, 57), (26, 55), (22, 58), (28, 57), (35, 55)]
    walk_f_feet = [(23, 58), (29, 55), (36, 57), (40, 58), (34, 55), (26, 57)]
    walk_b_knee = [(37, 49), (33, 49), (29, 48), (26, 49), (31, 48), (37, 47)]
    walk_f_knee = [(27, 49), (32, 47), (36, 48), (37, 49), (33, 48), (27, 48)]
    walk_bob = [0.0, -1.2, -0.4, 0.0, -1.2, -0.4]
    walk_arm_b = [((27, 34), (32, 33)), ((31, 34), (36, 31)), ((38, 33), (42, 28)),
                  ((40, 32), (44, 29)), ((36, 33), (40, 32)), ((29, 34), (34, 34))]
    walk_arm_f = [((38, 33), (42, 29)), ((34, 34), (39, 32)), ((27, 35), (31, 35)),
                  ((23, 34), (27, 31)), ((27, 34), (32, 31)), ((34, 34), (39, 29))]
    for i in range(6):
        b = walk_bob[i]
        lean = 2.6 if hero_id == "brian" else (2.0 if hero_id == "arin" else 1.6)
        poses.append(solve_pose(
            hip=(31, 39.5 + b), torso_dx=lean, torso_dy=-13.0, head_dx=1.5, head_dy=-6.6,
            b_arm=((walk_arm_b[i][0][0], walk_arm_b[i][0][1] + b), (walk_arm_b[i][1][0], walk_arm_b[i][1][1] + b)),
            f_arm=((walk_arm_f[i][0][0], walk_arm_f[i][0][1] + b), (walk_arm_f[i][1][0], walk_arm_f[i][1][1] + b)),
            b_leg=(walk_b_knee[i], walk_b_feet[i]),
            f_leg=(walk_f_knee[i], walk_f_feet[i]),
            expr="deadpan" if hero_id == "brian" else ("grump" if hero_id == "arin" else "smile"),
            cape_phase=i * 1.1, cape_flare=1.25, show_kunai=(hero_id == "brian"),
        ))

    # 10..12: jab1 (3f windup, fast extended lead punch + smear, retract)
    poses.append(solve_pose(
        hip=(30, 40), torso_dx=-1.0, torso_dy=-13.2, head_dx=1.0, head_dy=-6.8,
        b_arm=((32, 32), (35, 29)), f_arm=((21, 33), (25, 30)),
        b_leg=((36, 49), (39, 58)), f_leg=((26, 49), (22, 58)),
        expr="shout" if hero_id == "arin" else ("deadpan" if hero_id == "brian" else "grin"),
        cape_phase=0.5, cape_flare=1.0, show_kunai=(hero_id == "brian"),
    ))
    poses.append(solve_pose(
        hip=(31, 40), torso_dx=4.5, torso_dy=-12.5, head_dx=2.0, head_dy=-6.5,
        b_arm=((43, 28), (54, 27)), f_arm=((24, 34), (28, 32)),
        b_leg=((38, 49), (42, 58)), f_leg=((25, 49), (20, 58)),
        expr="shout" if hero_id != "brian" else "deadpan",
        cape_phase=2.1, cape_flare=1.45, fx="jab_smear", show_kunai=(hero_id == "brian"),
    ))
    poses.append(solve_pose(
        hip=(31, 40), torso_dx=2.5, torso_dy=-13.0, head_dx=1.5, head_dy=-6.6,
        b_arm=((38, 30), (45, 29)), f_arm=((25, 34), (30, 31)),
        b_leg=((37, 49), (40, 58)), f_leg=((26, 49), (22, 58)),
        expr="ready" if hero_id == "danny" else ("deadpan" if hero_id == "brian" else "grump"),
        cape_phase=3.0, cape_flare=1.15, show_kunai=(hero_id == "brian"),
    ))

    # 13..15: jab2 (3f unique cross / kunai slash / knee/heavy hook)
    if hero_id == "brian":
        poses.append(solve_pose(
            hip=(29, 41), torso_dx=-2.0, torso_dy=-12.5, head_dx=1.5, head_dy=-6.5,
            b_arm=((35, 31), (40, 27)), f_arm=((18, 28), (22, 22)),
            b_leg=((36, 50), (39, 58)), f_leg=((25, 50), (21, 58)),
            expr="deadpan", cape_phase=1.2, cape_flare=1.2, show_kunai=True,
        ))
        poses.append(solve_pose(
            hip=(32, 41), torso_dx=5.5, torso_dy=-11.8, head_dx=2.0, head_dy=-6.2,
            b_arm=((41, 31), (48, 33)), f_arm=((42, 29), (53, 29)),
            b_leg=((39, 50), (43, 58)), f_leg=((25, 50), (19, 58)),
            expr="deadpan", cape_phase=2.5, cape_flare=1.6, fx="kunai_slash", show_kunai=True,
        ))
        poses.append(solve_pose(
            hip=(31, 41), torso_dx=3.0, torso_dy=-12.4, head_dx=1.5, head_dy=-6.4,
            b_arm=((38, 33), (42, 32)), f_arm=((36, 33), (44, 34)),
            b_leg=((37, 50), (41, 58)), f_leg=((25, 50), (21, 58)),
            expr="deadpan", cape_phase=3.4, cape_flare=1.2, show_kunai=True,
        ))
    else:
        poses.append(solve_pose(
            hip=(29, 40), torso_dx=-2.5, torso_dy=-13.0, head_dx=1.0, head_dy=-6.8,
            b_arm=((38, 30), (42, 25)), f_arm=((19, 32), (17, 29)),
            b_leg=((36, 49), (39, 58)), f_leg=((25, 49), (21, 58)),
            expr="grump" if hero_id == "arin" else "grin", cape_phase=1.0, cape_flare=1.1,
        ))
        poses.append(solve_pose(
            hip=(32, 39.5), torso_dx=5.0, torso_dy=-12.5, head_dx=2.0, head_dy=-6.4,
            b_arm=((36, 34), (40, 32)), f_arm=((43, 28), (54, 25)),
            b_leg=((39, 49), (43, 58)), f_leg=((25, 49), (19, 58)),
            expr="shout", cape_phase=2.4, cape_flare=1.5, fx="cross_smear",
        ))
        poses.append(solve_pose(
            hip=(31, 40), torso_dx=2.8, torso_dy=-13.0, head_dx=1.5, head_dy=-6.6,
            b_arm=((34, 33), (38, 30)), f_arm=((37, 31), (45, 29)),
            b_leg=((37, 49), (41, 58)), f_leg=((25, 49), (21, 58)),
            expr="ready", cape_phase=3.2, cape_flare=1.2,
        ))

    # 16..19: finisher (4f signature dramatic combo ender!)
    if hero_id == "danny":
        # Spinning Star Kick!
        poses.append(solve_pose(
            hip=(28, 41), torso_dx=-2.0, torso_dy=-13.0, head_dx=0.5, head_dy=-6.8,
            b_arm=((36, 30), (41, 24)), f_arm=((20, 34), (24, 38)),
            b_leg=((35, 47), (31, 53)), f_leg=((26, 50), (24, 58)),
            expr="grin", cape_phase=0.5, cape_flare=1.35,
        ))
        poses.append(solve_pose(
            hip=(29, 34), torso_dx=-4.0, torso_dy=-12.0, head_dx=1.0, head_dy=-6.6,
            b_arm=((22, 24), (16, 22)), f_arm=((36, 29), (42, 27)),
            b_leg=((38, 34), (47, 29)), f_leg=((26, 44), (25, 53)),
            expr="shout", airborne=True, cape_phase=1.8, cape_flare=1.7, fx="star_kick", fx_phase=0.4,
        ))
        poses.append(solve_pose(
            hip=(30, 33), torso_dx=-5.5, torso_dy=-11.5, head_dx=1.5, head_dy=-6.4,
            b_arm=((21, 24), (14, 24)), f_arm=((24, 34), (18, 37)),
            b_leg=((42, 28), (56, 22)), f_leg=((28, 44), (26, 54)),
            expr="shout", airborne=True, cape_phase=2.9, cape_flare=1.9, fx="star_kick", fx_phase=1.0,
        ))
        poses.append(solve_pose(
            hip=(32, 40), torso_dx=2.0, torso_dy=-13.0, head_dx=1.0, head_dy=-6.6,
            b_arm=((39, 31), (44, 27)), f_arm=((24, 33), (28, 28)),
            b_leg=((39, 49), (42, 58)), f_leg=((26, 49), (22, 58)),
            expr="smile", cape_phase=3.9, cape_flare=1.3, fx="star_fade",
        ))
    elif hero_id == "brian":
        # Massive Twin-Kunai Crescent Slash Arc!
        poses.append(solve_pose(
            hip=(28, 42), torso_dx=-3.0, torso_dy=-12.0, head_dx=1.0, head_dy=-6.4,
            b_arm=((20, 26), (17, 19)), f_arm=((22, 30), (16, 26)),
            b_leg=((36, 50), (39, 58)), f_leg=((24, 50), (20, 58)),
            expr="deadpan", cape_phase=0.5, cape_flare=1.4, show_kunai=True,
        ))
        poses.append(solve_pose(
            hip=(31, 39), torso_dx=3.5, torso_dy=-12.0, head_dx=2.0, head_dy=-6.2,
            b_arm=((41, 22), (48, 17)), f_arm=((40, 27), (50, 23)),
            b_leg=((38, 49), (42, 58)), f_leg=((25, 49), (20, 58)),
            expr="glare", cape_phase=2.0, cape_flare=1.8, fx="crescent_slash", fx_phase=0.4, show_kunai=True,
        ))
        poses.append(solve_pose(
            hip=(33, 40), torso_dx=6.0, torso_dy=-11.5, head_dx=2.2, head_dy=-6.0,
            b_arm=((43, 33), (52, 38)), f_arm=((44, 30), (56, 33)),
            b_leg=((40, 50), (44, 58)), f_leg=((26, 49), (19, 58)),
            expr="glare", cape_phase=3.2, cape_flare=2.0, fx="crescent_slash", fx_phase=1.0, show_kunai=True,
        ))
        poses.append(solve_pose(
            hip=(31, 41), torso_dx=2.5, torso_dy=-12.2, head_dx=1.5, head_dy=-6.4,
            b_arm=((39, 34), (44, 36)), f_arm=((35, 34), (42, 36)),
            b_leg=((38, 50), (41, 58)), f_leg=((25, 50), (21, 58)),
            expr="deadpan", cape_phase=4.2, cape_flare=1.3, show_kunai=True,
        ))
    else:
        # Arin's Monster Rising Chin Uppercut!
        poses.append(solve_pose(
            hip=(30, 44), torso_dx=3.0, torso_dy=-11.5, head_dx=1.5, head_dy=-6.5,
            b_arm=((34, 38), (38, 41)), f_arm=((23, 41), (27, 46)),
            b_leg=((38, 51), (41, 58)), f_leg=((25, 51), (22, 58)),
            expr="grump", cape_phase=0.5, cape_flare=1.0,
        ))
        poses.append(solve_pose(
            hip=(32, 34), torso_dx=2.5, torso_dy=-13.8, head_dx=1.5, head_dy=-6.8,
            b_arm=((25, 31), (23, 36)), f_arm=((41, 23), (44, 10)),
            b_leg=((39, 43), (42, 51)), f_leg=((25, 45), (27, 55)),
            expr="shout", airborne=True, cape_phase=1.8, cape_flare=1.5, fx="uppercut_arc", fx_phase=0.5,
        ))
        poses.append(solve_pose(
            hip=(33, 30), torso_dx=1.5, torso_dy=-14.0, head_dx=1.0, head_dy=-6.8,
            b_arm=((25, 29), (22, 34)), f_arm=((40, 18), (42, 5)),
            b_leg=((40, 39), (41, 47)), f_leg=((26, 42), (28, 52)),
            expr="shout", airborne=True, cape_phase=2.9, cape_flare=1.7, fx="uppercut_arc", fx_phase=1.0,
        ))
        poses.append(solve_pose(
            hip=(31, 40), torso_dx=1.5, torso_dy=-13.0, head_dx=1.0, head_dy=-6.6,
            b_arm=((37, 31), (42, 27)), f_arm=((27, 33), (33, 29)),
            b_leg=((38, 49), (40, 58)), f_leg=((25, 49), (22, 58)),
            expr="grump", cape_phase=3.9, cape_flare=1.2,
        ))

    # 20..21: jump (2f tucked rise / descend)
    poses.append(solve_pose(
        hip=(31, 35), torso_dx=2.0, torso_dy=-12.8, head_dx=1.5, head_dy=-6.5,
        b_arm=((38, 25), (42, 18)), f_arm=((24, 29), (28, 24)),
        b_leg=((39, 39), (34, 48)), f_leg=((29, 41), (22, 47)),
        expr="shout" if hero_id == "arin" else ("deadpan" if hero_id == "brian" else "grin"),
        airborne=True, cape_phase=1.2, cape_flare=1.45, show_kunai=(hero_id == "brian"),
    ))
    poses.append(solve_pose(
        hip=(31, 36), torso_dx=1.0, torso_dy=-13.0, head_dx=1.0, head_dy=-6.5,
        b_arm=((40, 26), (44, 20)), f_arm=((22, 27), (17, 22)),
        b_leg=((38, 44), (41, 52)), f_leg=((25, 43), (20, 50)),
        expr="ready" if hero_id == "danny" else ("deadpan" if hero_id == "brian" else "grump"),
        airborne=True, cape_phase=2.5, cape_flare=1.65, show_kunai=(hero_id == "brian"),
    ))

    # 22..23: jump_kick (2f iconic flying arcade dropkick)
    poses.append(solve_pose(
        hip=(29, 37), torso_dx=-4.5, torso_dy=-11.5, head_dx=1.8, head_dy=-6.4,
        b_arm=((20, 28), (15, 25)), f_arm=((25, 34), (20, 38)),
        b_leg=((41, 36), (52, 34)), f_leg=((27, 43), (21, 47)),
        expr="shout" if hero_id != "brian" else "deadpan",
        airborne=True, cape_phase=1.8, cape_flare=1.75, fx="speed_lines", show_kunai=(hero_id == "brian"),
    ))
    poses.append(solve_pose(
        hip=(28, 37), torso_dx=-5.5, torso_dy=-11.0, head_dx=2.0, head_dy=-6.3,
        b_arm=((18, 29), (12, 27)), f_arm=((24, 34), (19, 39)),
        b_leg=((43, 36), (57, 35)), f_leg=((25, 44), (19, 49)),
        expr="shout" if hero_id != "brian" else "glare",
        airborne=True, cape_phase=3.2, cape_flare=1.95, fx="dropkick_fx", show_kunai=(hero_id == "brian"),
    ))

    # 24..27: blitz (4f forward dashing rush attack with speed lines!)
    for i in range(4):
        lunge = [0.0, 2.5, 4.0, 1.5][i]
        ext = [40, 50, 57, 46][i]
        fx_name = "" if i == 0 else ("blitz_trail" if i < 3 else "speed_lines")
        poses.append(solve_pose(
            hip=(28 + lunge, 40.5), torso_dx=5.5 + lunge * 0.4, torso_dy=-11.8, head_dx=2.2, head_dy=-6.0,
            b_arm=((41 + lunge * 0.5, 29), (ext, 26 + (i % 2) * 2)),
            f_arm=((22 + lunge * 0.3, 34), (17 + lunge * 0.3, 37)),
            b_leg=((40 + lunge * 0.5, 49), (44 + lunge * 0.3, 58)),
            f_leg=((23, 50), (16, 58)),
            expr="shout" if hero_id != "brian" else "glare",
            cape_phase=i * 1.9, cape_flare=2.0, fx=fx_name, fx_phase=i / 3.0,
            show_kunai=(hero_id == "brian"),
        ))

    # 28..32: special_def (5f 360° invincible spin burst!)
    spin_fx = "def_stars" if hero_id == "danny" else ("def_smoke" if hero_id == "brian" else "def_fire")
    for i in range(5):
        ang = i * 1.25
        sx = math.cos(ang) * 14
        lift = -3.0 if i in (1, 2, 3) else 0.0
        poses.append(solve_pose(
            hip=(32, 39 + lift), torso_dx=math.sin(ang) * 3.0, torso_dy=-13.0, head_dx=0.5, head_dy=-6.6,
            b_arm=((32 + sx * 0.7, 29 + lift), (32 + sx * 1.25, 27 + lift)),
            f_arm=((32 - sx * 0.7, 30 + lift), (32 - sx * 1.25, 28 + lift)),
            b_leg=((36 + sx * 0.3, 47 + lift), (39 + sx * 0.5, 57 + lift * 0.5)),
            f_leg=((27 - sx * 0.3, 48 + lift), (24 - sx * 0.5, 57 + lift * 0.5)),
            expr="shout" if hero_id != "brian" else "glare",
            airborne=(i in (1, 2, 3)), cape_phase=i * 2.2, cape_flare=2.0,
            fx=spin_fx, fx_phase=i / 4.0, show_kunai=(hero_id == "brian"),
        ))

    # 33..37: special_off (5f signature forward attack pose!)
    if hero_id == "danny":
        # Two-hand Unicorn Star Blast!
        for i in range(5):
            push = [0, 3, 7, 8, 4][i]
            poses.append(solve_pose(
                hip=(28 + push * 0.3, 40), torso_dx=2.0 + push * 0.35, torso_dy=-13.2, head_dx=1.5, head_dy=-6.6,
                b_arm=((35 + push * 0.6, 29), (41 + push * 1.4, 27)),
                f_arm=((31 + push * 0.6, 32), (38 + push * 1.4, 30)),
                b_leg=((37, 49), (41, 58)), f_leg=((25, 49), (20, 58)),
                expr="shout" if i >= 1 else "grin", cape_phase=i * 1.7, cape_flare=1.8,
                fx="off_stars" if i >= 1 else "", fx_phase=i / 4.0,
            ))
    elif hero_id == "brian":
        # Leaning deadpan DEATH GLARE eyes glowing crimson!
        for i in range(5):
            lean = [2.0, 5.0, 6.5, 6.5, 4.0][i]
            poses.append(solve_pose(
                hip=(30, 41), torso_dx=lean, torso_dy=-12.0, head_dx=2.5 + (1.0 if i in (2, 3) else 0.0), head_dy=-5.8,
                b_arm=((23, 34), (20, 40)), f_arm=((21, 36), (17, 42)),
                b_leg=((37, 50), (40, 58)), f_leg=((25, 50), (21, 58)),
                expr="glare_max" if i >= 1 else "glare", cape_phase=i * 2.1, cape_flare=1.9,
                fx="off_glare" if i >= 1 else "", fx_phase=i / 4.0,
            ))
    else:
        # Arin double-fist Chin Slam shockwave!
        for i in range(5):
            if i == 0:
                poses.append(solve_pose(
                    hip=(30, 39), torso_dx=-2.0, torso_dy=-13.8, head_dx=0.0, head_dy=-6.8,
                    b_arm=((34, 20), (35, 11)), f_arm=((26, 20), (29, 10)),
                    b_leg=((37, 49), (40, 58)), f_leg=((25, 49), (21, 58)),
                    expr="shout", cape_phase=0.5, cape_flare=1.2,
                ))
            else:
                slam = [0, 3, 5, 4, 2][i]
                poses.append(solve_pose(
                    hip=(32, 41 + slam * 0.5), torso_dx=5.5, torso_dy=-11.5, head_dx=2.0, head_dy=-6.0,
                    b_arm=((41, 33 + slam), (49, 36 + slam * 1.3)),
                    f_arm=((39, 35 + slam), (47, 39 + slam * 1.3)),
                    b_leg=((39, 50), (42, 58)), f_leg=((24, 50), (19, 58)),
                    expr="shout", cape_phase=i * 1.7, cape_flare=1.6,
                    fx="off_slam" if i >= 1 else "", fx_phase=i / 4.0,
                ))

    # 38..39: grapple (2f clinch hold + knee strike)
    poses.append(solve_pose(
        hip=(31, 40), torso_dx=3.0, torso_dy=-12.8, head_dx=1.5, head_dy=-6.4,
        b_arm=((40, 29), (48, 28)), f_arm=((39, 32), (47, 32)),
        b_leg=((38, 49), (40, 58)), f_leg=((25, 49), (22, 58)),
        expr="grump" if hero_id == "arin" else ("deadpan" if hero_id == "brian" else "ready"),
        cape_phase=0.6, cape_flare=1.0,
    ))
    poses.append(solve_pose(
        hip=(31, 39), torso_dx=1.5, torso_dy=-12.5, head_dx=1.5, head_dy=-6.4,
        b_arm=((40, 29), (47, 29)), f_arm=((38, 32), (46, 33)),
        b_leg=((42, 40), (36, 48)), f_leg=((26, 49), (24, 58)),
        expr="shout" if hero_id != "brian" else "deadpan",
        cape_phase=1.8, cape_flare=1.25, fx="knee_pop",
    ))

    # 40..43: throw (4f lift overhead, pivot back, slam/toss, followthrough)
    poses.append(solve_pose(
        hip=(31, 42), torso_dx=2.0, torso_dy=-12.5, head_dx=1.0, head_dy=-6.5,
        b_arm=((38, 25), (41, 17)), f_arm=((35, 27), (38, 19)),
        b_leg=((38, 50), (40, 58)), f_leg=((25, 50), (22, 58)),
        expr="shout" if hero_id != "brian" else "deadpan", cape_phase=0.8, cape_flare=1.2,
    ))
    poses.append(solve_pose(
        hip=(32, 39), torso_dx=-4.0, torso_dy=-12.5, head_dx=-0.5, head_dy=-6.5,
        b_arm=((29, 20), (26, 12)), f_arm=((26, 22), (22, 14)),
        b_leg=((38, 49), (41, 58)), f_leg=((25, 49), (21, 58)),
        expr="shout" if hero_id != "brian" else "deadpan", cape_phase=2.0, cape_flare=1.5,
    ))
    poses.append(solve_pose(
        hip=(30, 40), torso_dx=-6.0, torso_dy=-11.5, head_dx=-1.5, head_dy=-6.0,
        b_arm=((18, 29), (12, 33)), f_arm=((21, 32), (14, 38)),
        b_leg=((37, 49), (41, 58)), f_leg=((24, 50), (18, 58)),
        expr="shout" if hero_id != "brian" else "glare", cape_phase=3.2, cape_flare=1.7, fx="throw_whoosh",
    ))
    poses.append(solve_pose(
        hip=(31, 41), torso_dx=-2.0, torso_dy=-12.5, head_dx=0.0, head_dy=-6.5,
        b_arm=((23, 33), (17, 36)), f_arm=((25, 34), (19, 39)),
        b_leg=((37, 49), (40, 58)), f_leg=((25, 49), (22, 58)),
        expr="ready" if hero_id == "danny" else ("deadpan" if hero_id == "brian" else "grump"),
        cape_phase=4.0, cape_flare=1.2,
    ))

    # 44..45: hurt (2f recoil head snap back)
    poses.append(solve_pose(
        hip=(30, 40), torso_dx=-3.0, torso_dy=-12.8, head_dx=-2.0, head_dy=-6.2,
        b_arm=((37, 34), (42, 37)), f_arm=((21, 31), (18, 26)),
        b_leg=((37, 49), (40, 58)), f_leg=((25, 49), (22, 58)),
        expr="hurt", cape_phase=1.0, cape_flare=1.2,
    ))
    poses.append(solve_pose(
        hip=(28, 41), torso_dx=-5.5, torso_dy=-11.8, head_dx=-3.2, head_dy=-5.8,
        b_arm=((38, 36), (44, 41)), f_arm=((18, 29), (13, 24)),
        b_leg=((36, 49), (40, 58)), f_leg=((23, 50), (19, 58)),
        expr="hurt", cape_phase=2.4, cape_flare=1.45,
    ))

    # 46..47: knockdown (2f tumbling airborne + lying flat on ground!)
    poses.append(solve_pose(
        hip=(33, 38), torso_dx=-11.0, torso_dy=-6.0, head_dx=-5.5, head_dy=-2.5,
        b_arm=((20, 26), (14, 21)), f_arm=((24, 38), (18, 44)),
        b_leg=((42, 36), (50, 32)), f_leg=((38, 44), (46, 47)),
        expr="hurt", airborne=True, tumble=True, cape_phase=2.0, cape_flare=1.5,
    ))
    poses.append(solve_pose(
        hip=(33, 55), torso_dx=-13.0, torso_dy=0.0, head_dx=-6.5, head_dy=-1.0,
        b_arm=((21, 51), (14, 53)), f_arm=((25, 57), (19, 59)),
        b_leg=((43, 54), (53, 56)), f_leg=((42, 57), (52, 59)),
        expr="hurt", lying=True, cape_phase=0.5, cape_flare=0.9,
    ))

    # 48..49: pickup (2f deep crouch grab + rising)
    poses.append(solve_pose(
        hip=(29, 48), torso_dx=6.5, torso_dy=-9.5, head_dx=2.5, head_dy=-5.2,
        b_arm=((39, 46), (43, 56)), f_arm=((24, 44), (27, 48)),
        b_leg=((39, 51), (36, 58)), f_leg=((24, 51), (22, 58)),
        expr="ready" if hero_id == "danny" else ("deadpan" if hero_id == "brian" else "grump"),
        cape_phase=0.6, cape_flare=1.0,
    ))
    poses.append(solve_pose(
        hip=(31, 43), torso_dx=3.0, torso_dy=-12.2, head_dx=1.5, head_dy=-6.4,
        b_arm=((39, 36), (44, 33)), f_arm=((25, 36), (29, 33)),
        b_leg=((38, 50), (40, 58)), f_leg=((25, 50), (22, 58)),
        expr="smile" if hero_id == "danny" else ("deadpan" if hero_id == "brian" else "grump"),
        cape_phase=1.6, cape_flare=1.05,
    ))

    # 50..53: victory (4f heroic triumph pose!)
    for i in range(4):
        b = [0.0, -1.0, -1.5, -0.5][i]
        if hero_id == "danny":
            # Rock-on horns raised high + star glint!
            poses.append(solve_pose(
                hip=(31, 39 + b * 0.6), torso_dx=0.5, torso_dy=-13.8, head_dx=0.5, head_dy=-6.8,
                b_arm=((41, 22 + b), (44, 12 + b)), f_arm=((22, 24 + b), (19, 14 + b)),
                b_leg=((37, 49), (40, 58)), f_leg=((26, 49), (23, 58)),
                expr="grin", cape_phase=i * 1.4, cape_flare=1.45,
                fx="vic_stars" if i in (1, 2) else "", fx_phase=i / 3.0,
            ))
        elif hero_id == "brian":
            # Silent arms-crossed deadpan with scarf fluttering!
            poses.append(solve_pose(
                hip=(31, 39.5), torso_dx=0.0, torso_dy=-13.5, head_dx=0.5, head_dy=-6.8,
                b_arm=((38, 32), (28, 31)), f_arm=((24, 32), (35, 31)),
                b_leg=((36, 49), (38, 58)), f_leg=((26, 49), (24, 58)),
                expr="deadpan", cape_phase=i * 1.8, cape_flare=1.7,
                fx="vic_glint" if i == 2 else "",
            ))
        else:
            # Double fist pump roaring triumph!
            poses.append(solve_pose(
                hip=(31, 39 + b * 0.8), torso_dx=0.5, torso_dy=-13.6, head_dx=0.5, head_dy=-6.8,
                b_arm=((42, 21 + b), (45, 11 + b)), f_arm=((20, 22 + b), (18, 12 + b)),
                b_leg=((38, 49), (41, 58)), f_leg=((25, 49), (21, 58)),
                expr="shout", cape_phase=i * 1.4, cape_flare=1.1,
                fx="vic_fire" if i in (1, 2) else "", fx_phase=i / 3.0,
            ))

    # 54..55: weapon_swing (2f overhead windup + wide horizontal forward swing)
    poses.append(solve_pose(
        hip=(30, 40), torso_dx=-2.0, torso_dy=-13.2, head_dx=1.0, head_dy=-6.6,
        b_arm=((35, 22), (32, 12)), f_arm=((24, 24), (27, 13)),
        b_leg=((37, 49), (40, 58)), f_leg=((25, 49), (21, 58)),
        expr="shout" if hero_id == "arin" else ("deadpan" if hero_id == "brian" else "grin"),
        cape_phase=0.8, cape_flare=1.25, weapon_ang=-2.1,
    ))
    poses.append(solve_pose(
        hip=(32, 40), torso_dx=5.0, torso_dy=-12.2, head_dx=2.0, head_dy=-6.3,
        b_arm=((41, 30), (50, 30)), f_arm=((42, 32), (52, 31)),
        b_leg=((39, 49), (43, 58)), f_leg=((25, 49), (19, 58)),
        expr="shout" if hero_id != "brian" else "deadpan",
        cape_phase=2.5, cape_flare=1.7, fx="weapon_smear", weapon_ang=0.08,
    ))

    assert len(poses) == 56, f"Expected 56 poses, got {len(poses)}"
    return poses


def draw_face(
    pc: PixelCanvas,
    hx_: float,
    hy_: float,
    hero_id: str,
    expr: str,
) -> None:
    """Expressive 16-bit faces positioned on a ~11x11 head centered at (hx_, hy_)."""
    ix, iy = int(round(hx_)), int(round(hy_))
    if hero_id == "brian":
        # Dark mask slit with piercing deadpan eyes!
        pc.rect(ix + 0, iy - 2, ix + 5, iy + 0, hx("#181526"))
        # Slightly glowing eye-whites on glare
        if expr in ("glare", "glare_max"):
            glow = hx("#ff4a62") if expr == "glare" else hx("#ff1f3b")
            pc.set(ix + 1, iy - 1, WHITE)
            pc.set(ix + 2, iy - 1, glow)
            pc.set(ix + 4, iy - 1, glow)
            pc.set(ix + 5, iy - 1, WHITE)
            if expr == "glare_max":
                pc.set(ix + 2, iy - 2, hx("#ff99aa"))
                pc.set(ix + 4, iy - 2, hx("#ff99aa"))
                pc.set(ix + 2, iy, glow)
                pc.set(ix + 4, iy, glow)
        elif expr == "hurt":
            pc.set(ix + 1, iy - 1, WHITE)
            pc.set(ix + 2, iy - 1, BLACK_PUPIL)
            pc.set(ix + 4, iy - 1, WHITE)
            pc.set(ix + 5, iy - 1, BLACK_PUPIL)
        else:
            # Iconic intensely staring deadpan eyes
            pc.set(ix + 1, iy - 1, WHITE)
            pc.set(ix + 2, iy - 1, BLACK_PUPIL)
            pc.set(ix + 4, iy - 1, WHITE)
            pc.set(ix + 5, iy - 1, BLACK_PUPIL)
        # Subtle skin peek inside slit edge
        pc.set(ix + 3, iy - 1, hx("#e0aa8d"))
        return

    # Danny & Arin facial features facing right
    # Eyebrows
    brow_col = DANNY_HAIR.deep if hero_id == "danny" else ARIN_HAIR.deep
    if expr in ("shout", "grump"):
        pc.set(ix + 0, iy - 3, brow_col)
        pc.set(ix + 1, iy - 3, brow_col)
        pc.set(ix + 2, iy - 2, brow_col)
        pc.set(ix + 4, iy - 2, brow_col)
        pc.set(ix + 5, iy - 3, brow_col)
    elif expr == "hurt":
        pc.set(ix + 0, iy - 2, brow_col)
        pc.set(ix + 1, iy - 3, brow_col)
        pc.set(ix + 4, iy - 3, brow_col)
        pc.set(ix + 5, iy - 2, brow_col)
    else:
        pc.set(ix + 1, iy - 3, brow_col)
        pc.set(ix + 2, iy - 3, brow_col)
        pc.set(ix + 4, iy - 3, brow_col)
        pc.set(ix + 5, iy - 3, brow_col)

    # Eyes
    if expr == "hurt":
        pc.set(ix + 1, iy - 1, BLACK_PUPIL)
        pc.set(ix + 2, iy - 2, BLACK_PUPIL)
        pc.set(ix + 4, iy - 1, BLACK_PUPIL)
    else:
        pc.set(ix + 1, iy - 1, WHITE)
        pc.set(ix + 2, iy - 1, BLACK_PUPIL)
        pc.set(ix + 4, iy - 1, WHITE)
        pc.set(ix + 5, iy - 1, BLACK_PUPIL)

    # Nose
    pc.set(ix + 5, iy + 1, SKIN_DANNY.shd if hero_id == "danny" else SKIN_ARIN.shd)

    # Arin beard / goatee wrapping jaw
    if hero_id == "arin":
        b_col = ARIN_HAIR.shd
        b_hi = ARIN_HAIR.mid
        for bx in range(ix - 2, ix + 5):
            pc.set(bx, iy + 4, b_col)
        pc.set(ix - 2, iy + 2, b_col)
        pc.set(ix - 2, iy + 3, b_hi)
        pc.set(ix - 1, iy + 3, b_col)
        pc.set(ix + 0, iy + 3, b_col)
        pc.set(ix + 1, iy + 2, b_col)
        pc.set(ix + 2, iy + 2, b_col)
        pc.set(ix + 3, iy + 2, b_col)
        pc.set(ix + 4, iy + 3, b_col)
        pc.set(ix + 3, iy + 5, b_col)
        pc.set(ix + 2, iy + 5, b_col)

    # Mouth
    if expr == "shout":
        pc.rect(ix + 1, iy + 2, ix + 4, iy + 3, hx("#540c1a"))
        pc.set(ix + 2, iy + 2, WHITE)
        pc.set(ix + 3, iy + 2, WHITE)
    elif expr in ("smile", "grin"):
        pc.set(ix + 1, iy + 2, hx("#78282c"))
        pc.set(ix + 2, iy + 2, WHITE)
        pc.set(ix + 3, iy + 2, WHITE)
        pc.set(ix + 4, iy + 2, WHITE if expr == "grin" else hx("#78282c"))
    elif expr == "hurt":
        pc.rect(ix + 1, iy + 2, ix + 3, iy + 3, hx("#540c1a"))
    elif expr == "grump":
        pc.set(ix + 1, iy + 3, hx("#540c1a"))
        pc.set(ix + 2, iy + 2, hx("#540c1a"))
        pc.set(ix + 3, iy + 2, hx("#540c1a"))
    else:
        pc.set(ix + 2, iy + 2, hx("#78282c"))
        pc.set(ix + 3, iy + 2, hx("#78282c"))


def draw_hero_frame(hero_id: str, pose: Dict) -> PixelCanvas:
    W, H = 64, 64
    base = PixelCanvas(W, H)

    # Build character proportions & palettes
    if hero_id == "danny":
        torso_w, waist_w, thigh_r, calf_r, arm_r = 7.4, 5.2, 3.6, 2.8, 2.7
        outline_col = OUTLINE_DARK
        crevice = hx("#0e1f4f")
        skin = SKIN_DANNY
        torso_ramp = DANNY_BLUE
        pants_ramp = DANNY_BLUE
        boot_ramp = DANNY_GOLD
        glove_ramp = DANNY_GOLD
    elif hero_id == "brian":
        torso_w, waist_w, thigh_r, calf_r, arm_r = 7.0, 5.0, 3.5, 2.8, 2.6
        outline_col = OUTLINE_NAVY
        crevice = hx("#0b0d1f")
        skin = SKIN_LIGHT
        torso_ramp = BRIAN_GI
        pants_ramp = BRIAN_GI
        boot_ramp = BRIAN_WRAP
        glove_ramp = BRIAN_WRAP
    else:
        # Burly muscular Arin!
        torso_w, waist_w, thigh_r, calf_r, arm_r = 8.4, 6.2, 4.1, 3.2, 3.4
        outline_col = OUTLINE_WARM
        crevice = hx("#360b16")
        skin = SKIN_ARIN
        torso_ramp = ARIN_HOODIE
        pants_ramp = ARIN_JEANS
        boot_ramp = ARIN_SHOE
        glove_ramp = SKIN_ARIN

    hip_x, hip_y = pose["hip"]
    sh_x = hip_x + pose["torso_dx"]
    sh_y = hip_y + pose["torso_dy"]
    hd_x = sh_x + pose["head_dx"]
    hd_y = sh_y + pose["head_dy"]

    # Shoulders positioned along perpendicular to torso vector
    tdx, tdy = sh_x - hip_x, sh_y - hip_y
    tlen = max(1.0, math.hypot(tdx, tdy))
    nx, ny = -tdy / tlen, tdx / tlen
    # Facing right: back shoulder shifts right/forward slightly, front shoulder nearer left/back
    if pose["lying"]:
        b_sh = (sh_x + 1.0, sh_y - 3.5)
        f_sh = (sh_x + 0.5, sh_y + 3.0)
        b_hip = (hip_x + 1.0, hip_y - 2.0)
        f_hip = (hip_x + 0.5, hip_y + 2.5)
    elif pose["tumble"]:
        b_sh = (sh_x + 2.0, sh_y - 3.5)
        f_sh = (sh_x - 1.5, sh_y + 3.0)
        b_hip = (hip_x + 2.5, hip_y - 2.0)
        f_hip = (hip_x - 1.5, hip_y + 2.0)
    else:
        b_sh = (sh_x + torso_w * 0.62, sh_y + 1.8)
        f_sh = (sh_x - torso_w * 0.58, sh_y + 1.2)
        b_hip = (hip_x + waist_w * 0.55, hip_y + 1.0)
        f_hip = (hip_x - waist_w * 0.52, hip_y + 1.0)

    b_el, b_hd = pose["b_arm"]
    f_el, f_hd = pose["f_arm"]
    b_kn, b_ft = pose["b_leg"]
    f_kn, f_ft = pose["f_leg"]

    # ---- 0. Background flowing cape / scarf ----
    cp = pose["cape_phase"]
    cf = pose["cape_flare"]
    if hero_id == "danny":
        cape = PixelCanvas(W, H)
        s0 = (sh_x - 3.5, sh_y + 1.0)
        w1 = math.sin(cp) * 2.5 * cf
        w2 = math.sin(cp + 1.4) * 3.5 * cf
        pts = [
            s0,
            (sh_x + 2.0, sh_y + 2.0),
            (sh_x - 6.0 - 5.0 * cf, sh_y + 15.0 + w1),
            (sh_x - 12.0 - 7.0 * cf, sh_y + 23.0 + w2),
            (sh_x - 18.0 - 6.0 * cf, sh_y + 17.0 + w2 * 0.8),
            (sh_x - 14.0 - 3.0 * cf, sh_y + 8.0 + w1 * 0.6),
        ]
        if pose["lying"]:
            pts = [(sh_x, sh_y + 2), (sh_x + 8, sh_y + 4), (sh_x - 8, sh_y + 5), (sh_x - 12, sh_y + 2)]
        cape.poly(pts, DANNY_RED, grad_dir=(-0.5, -0.7), dither=0.18)
        # Cape fabric folds
        if not pose["lying"]:
            cape.line(sh_x - 4, sh_y + 4, sh_x - 13 - 3 * cf, sh_y + 19 + w2 * 0.7, DANNY_RED.deep)
            cape.line(sh_x - 1, sh_y + 5, sh_x - 8 - 3 * cf, sh_y + 20 + w2 * 0.5, DANNY_RED.hi)
        base.composite(cape)
    elif hero_id == "brian":
        scarf = PixelCanvas(W, H)
        p0 = (sh_x - 2.5, sh_y - 1.5)
        w1 = math.sin(cp) * 2.8 * cf
        w2 = math.cos(cp + 0.8) * 3.8 * cf
        tail1 = [p0, (p0[0] - 8.5 * cf, p0[1] + 2.5 + w1 * 0.5), (p0[0] - 16.5 * cf, p0[1] + 5.0 + w2)]
        tail2 = [(p0[0] - 1.0, p0[1] + 1.0), (p0[0] - 6.5 * cf, p0[1] + 6.0 + w1 * 0.6), (p0[0] - 12.5 * cf, p0[1] + 11.5 + w2 * 0.9)]
        scarf.ribbon(tail1, [3.6, 3.2, 1.8], BRIAN_SCARF, wave_folds=1)
        scarf.ribbon(tail2, [3.0, 2.5, 1.4], BRIAN_SCARF.darkened(1), wave_folds=1)
        base.composite(scarf)

    # ---- 1. Background arm (darkened -1 shade) ----
    ba = PixelCanvas(W, H)
    b_arm_ramp = (SKIN_ARIN if hero_id == "arin" else torso_ramp).darkened(1)
    b_sleeve_ramp = torso_ramp.darkened(1)
    ba.capsule(b_sh[0], b_sh[1], arm_r * 0.95, b_el[0], b_el[1], arm_r * 0.85, b_sleeve_ramp, bulge=0.5)
    ba.capsule(b_el[0], b_el[1], arm_r * 0.82, b_hd[0], b_hd[1], arm_r * 0.72, b_arm_ramp if hero_id != "arin" else ARIN_HOODIE.darkened(1), bulge=0.3)
    ba.ellipse(b_hd[0], b_hd[1], 2.7, 2.5, glove_ramp.darkened(1) if hero_id != "danny" else DANNY_GOLD.darkened(1))
    if hero_id == "danny":
        ba.capsule(b_hd[0] - (b_hd[0] - b_el[0]) * 0.25, b_hd[1] - (b_hd[1] - b_el[1]) * 0.25, 2.4, b_hd[0], b_hd[1], 2.5, DANNY_GOLD.darkened(1))
        ba.ellipse(b_hd[0], b_hd[1], 2.4, 2.2, SKIN_DANNY.darkened(1))
    if hero_id == "brian" and pose["show_kunai"]:
        draw_kunai(ba, b_hd[0] + 1.0, b_hd[1], 0.15 if pose["fx"] else -0.35, 10.5)
    base.composite(ba)

    # ---- 2. Background leg (darkened -1 shade) ----
    bl = PixelCanvas(W, H)
    bl.capsule(b_hip[0], b_hip[1], thigh_r, b_kn[0], b_kn[1], calf_r * 1.08, pants_ramp.darkened(1), bulge=0.6)
    bl.capsule(b_kn[0], b_kn[1], calf_r * 1.02, b_ft[0], b_ft[1] - 1.5, calf_r * 0.8, pants_ramp.darkened(1), bulge=0.45)
    # Boot / sneaker
    if hero_id == "arin":
        bl.ellipse(b_ft[0] + 1.8, b_ft[1] - 0.5, 4.1, 2.4, ARIN_SHOE.darkened(1))
        bl.rect(int(b_ft[0] - 2), int(b_ft[1] + 1), int(b_ft[0] + 5), int(b_ft[1] + 2), SOLE_WHITE.shd)
    elif hero_id == "danny":
        bl.capsule(b_kn[0] * 0.3 + b_ft[0] * 0.7, b_kn[1] * 0.3 + b_ft[1] * 0.7, 2.8, b_ft[0], b_ft[1] - 1.0, 2.5, DANNY_GOLD.darkened(1))
        bl.ellipse(b_ft[0] + 1.6, b_ft[1] - 0.3, 3.8, 2.1, DANNY_GOLD.darkened(1))
    else:
        bl.capsule(b_kn[0] * 0.35 + b_ft[0] * 0.65, b_kn[1] * 0.35 + b_ft[1] * 0.65, 2.8, b_ft[0], b_ft[1] - 0.8, 2.5, BRIAN_WRAP.darkened(1))
        bl.ellipse(b_ft[0] + 1.4, b_ft[1] - 0.2, 3.6, 2.0, LEATHER_BLK)
    base.composite(bl)

    # ---- 3. Torso, pelvis, emblem / hoodie / belt ----
    tr = PixelCanvas(W, H)
    # Pelvis
    tr.ellipse(hip_x, hip_y, waist_w * 0.96, 4.5, pants_ramp)
    # Muscular V-taper torso polygon
    t_pts = [
        (sh_x - torso_w * 0.95, sh_y - 0.5),
        (sh_x + torso_w * 0.95, sh_y + 0.3),
        (hip_x + waist_w * 0.86, hip_y + 0.5),
        (hip_x - waist_w * 0.88, hip_y + 0.5),
    ]
    tr.poly(t_pts, torso_ramp, grad_dir=(-0.55, -0.75), dither=0.16)
    # Broad chest / shoulder roundness
    tr.ellipse(sh_x, sh_y + 2.8, torso_w * 0.92, 5.2, torso_ramp, bias=0.06)
    if hero_id == "danny":
        # Gold 6-pointed star emblem centered on chest!
        cx_, cy_ = sh_x + 1.8, sh_y + 4.4
        draw_star(tr, cx_, cy_, 4.2, 1.9, DANNY_GOLD.mid, core=DANNY_GOLD.spec)
        # Briefs/belt trim highlight
        tr.line(hip_x - waist_w * 0.7, hip_y + 1.5, hip_x + waist_w * 0.7, hip_y + 1.5, DANNY_GOLD.mid)
        # Gold collar cape clasp
        tr.set(int(sh_x - 2), int(sh_y - 1), DANNY_GOLD.hi)
        tr.set(int(sh_x + 4), int(sh_y), DANNY_GOLD.hi)
    elif hero_id == "brian":
        # Diagonal shinobi gi wrap fold + dark sash belt!
        tr.line(sh_x - 3, sh_y - 1, sh_x + 3, sh_y + 7, BRIAN_GI.spec or BRIAN_GI.hi)
        tr.line(sh_x + 4, sh_y - 1, sh_x - 1, sh_y + 7, BRIAN_GI.deep)
        # Belt & knot
        tr.capsule(hip_x - waist_w * 0.85, hip_y - 1.2, 1.8, hip_x + waist_w * 0.85, hip_y - 0.8, 1.8, BRIAN_WRAP)
        tr.ellipse(hip_x + 2.0, hip_y - 0.5, 2.0, 2.0, BRIAN_WRAP, bias=0.1)
        # Neck scarf wrap collar
        tr.capsule(sh_x - 4.5, sh_y - 1.4, 2.2, sh_x + 4.8, sh_y - 1.0, 2.1, BRIAN_SCARF)
    else:
        # Arin: Burgundy zip hoodie open over black tee + zipper + white drawstrings + hood collar!
        tr.poly([
            (sh_x + 0.5, sh_y - 1.5),
            (sh_x + 4.5, sh_y - 1.0),
            (hip_x + 2.5, hip_y - 0.5),
            (hip_x - 0.5, hip_y - 0.5),
        ], ARIN_TEE, dither=0.08)
        # Crisp metallic zipper tracks
        tr.line(sh_x + 0.0, sh_y + 0.5, hip_x - 0.8, hip_y - 0.5, STEEL_BRIGHT.hi)
        tr.line(sh_x + 4.5, sh_y + 0.8, hip_x + 2.6, hip_y - 0.5, STEEL_BRIGHT.mid)
        # White drawstrings
        tr.line(sh_x + 0.2, sh_y + 0.0, sh_x + 0.8, sh_y + 5.0, WHITE)
        tr.line(sh_x + 3.8, sh_y + 0.2, sh_x + 3.6, sh_y + 5.2, WHITE)
        # Rolled hood rim around back of neck
        tr.capsule(sh_x - 6.0, sh_y - 1.8, 2.6, sh_x + 1.0, sh_y - 2.0, 2.1, ARIN_HOODIE, bias=0.1)
        # Dark belt
        tr.capsule(hip_x - waist_w * 0.85, hip_y + 0.0, 1.4, hip_x + waist_w * 0.85, hip_y + 0.2, 1.4, LEATHER_BLK)
    base.composite(tr, inner_line=crevice)

    # ---- 4. Head, hair / afro / hood, face ----
    hd = PixelCanvas(W, H)
    if hero_id == "danny":
        # Back afro volume behind head
        draw_curly_afro(hd, hd_x - 1.8, hd_y - 2.8, 8.8, 7.6, DANNY_HAIR, seed=11)
        # Head skin
        hd.ellipse(hd_x + 1.0, hd_y + 0.6, 5.1, 5.4, skin)
        # Top curl fringe overlapping forehead
        draw_curly_afro(hd, hd_x - 1.2, hd_y - 4.4, 7.2, 4.4, DANNY_HAIR, seed=17)
        draw_face(hd, hd_x + 0.3, hd_y + 1.2, hero_id, pose["expr"])
    elif hero_id == "brian":
        # Sleek matte-indigo shinobi hood
        hd.ellipse(hd_x, hd_y, 5.8, 6.2, BRIAN_GI)
        # Subtle forehead wrap highlight band
        hd.capsule(hd_x - 4.8, hd_y - 2.5, 1.2, hd_x + 4.8, hd_y - 2.2, 1.2, BRIAN_WRAP, bias=0.12)
        draw_face(hd, hd_x + 0.2, hd_y + 0.4, hero_id, pose["expr"])
        # Chin scarf wrap (slimmed slightly so piercing deadpan eyes stay dominant)
        hd.capsule(hd_x - 3.8, hd_y + 3.8, 1.5, hd_x + 4.4, hd_y + 3.5, 1.4, BRIAN_SCARF)
    else:
        # Neck + sturdy head
        hd.ellipse(hd_x + 0.6, hd_y + 0.4, 5.5, 5.8, skin)
        # Messy thick dark brown hair
        hd.ellipse(hd_x - 1.5, hd_y - 3.6, 6.8, 4.4, ARIN_HAIR)
        hd.capsule(hd_x - 5.5, hd_y - 2.5, 2.8, hd_x - 4.8, hd_y + 2.5, 2.2, ARIN_HAIR)
        # Spiky silhouette tufts
        hd.poly([(hd_x - 5, hd_y - 6), (hd_x - 2, hd_y - 10), (hd_x + 1, hd_y - 6)], ARIN_HAIR)
        hd.poly([(hd_x - 1, hd_y - 6.5), (hd_x + 3.5, hd_y - 10), (hd_x + 5.5, hd_y - 5.5)], ARIN_HAIR)
        # ICONIC bold golden-blonde front streak!!
        hd.poly([(hd_x + 1.5, hd_y - 6.5), (hd_x + 6.8, hd_y - 4.5), (hd_x + 5.2, hd_y - 1.2), (hd_x + 1.8, hd_y - 3.2)], ARIN_BLONDE, dither=0.06)
        hd.line(hd_x + 2.5, hd_y - 5.8, hd_x + 5.8, hd_y - 3.4, ARIN_BLONDE.spec or WHITE)
        draw_face(hd, hd_x + 0.2, hd_y + 0.8, hero_id, pose["expr"])
    base.composite(hd, inner_line=crevice)

    # ---- 5. Foreground leg & boot ----
    fl = PixelCanvas(W, H)
    fl.capsule(f_hip[0], f_hip[1], thigh_r * 1.05, f_kn[0], f_kn[1], calf_r * 1.12, pants_ramp, bulge=0.75)
    fl.capsule(f_kn[0], f_kn[1], calf_r * 1.05, f_ft[0], f_ft[1] - 1.5, calf_r * 0.85, pants_ramp, bulge=0.55)
    if hero_id == "arin":
        # Chunky red/white retro sneakers!
        fl.ellipse(f_ft[0] + 1.8, f_ft[1] - 0.6, 4.4, 2.6, ARIN_SHOE, bias=0.1)
        fl.line(f_ft[0] + 0.5, f_ft[1] - 1.8, f_ft[0] + 3.5, f_ft[1] - 1.2, WHITE)
        fl.rect(int(f_ft[0] - 2), int(f_ft[1] + 1), int(f_ft[0] + 6), int(f_ft[1] + 2), SOLE_WHITE.hi)
    elif hero_id == "danny":
        fl.capsule(f_kn[0] * 0.25 + f_ft[0] * 0.75, f_kn[1] * 0.25 + f_ft[1] * 0.75, 3.0, f_ft[0], f_ft[1] - 1.0, 2.6, DANNY_GOLD, bias=0.1)
        fl.ellipse(f_ft[0] + 1.8, f_ft[1] - 0.3, 4.0, 2.2, DANNY_GOLD, bias=0.1)
        fl.rect(int(f_ft[0] - 1), int(f_ft[1] + 1), int(f_ft[0] + 5), int(f_ft[1] + 2), DANNY_GOLD.deep)
    else:
        fl.capsule(f_kn[0] * 0.3 + f_ft[0] * 0.7, f_kn[1] * 0.3 + f_ft[1] * 0.7, 3.0, f_ft[0], f_ft[1] - 0.8, 2.6, BRIAN_WRAP, bias=0.08)
        # Shinobi criss-cross wrap lines
        fl.line(f_ft[0] - 2, f_ft[1] - 5, f_ft[0] + 2, f_ft[1] - 3, BRIAN_WRAP.deep)
        fl.line(f_ft[0] - 2, f_ft[1] - 2, f_ft[0] + 2, f_ft[1] - 4, BRIAN_WRAP.deep)
        fl.ellipse(f_ft[0] + 1.6, f_ft[1] - 0.2, 3.8, 2.1, LEATHER_BLK, bias=0.12)
    base.composite(fl, inner_line=crevice)

    # ---- 6. Foreground arm, fist, wristbands, weapon ----
    fa = PixelCanvas(W, H)
    # Muscular upper arm + forearm
    fa.capsule(f_sh[0], f_sh[1], arm_r * 1.05, f_el[0], f_el[1], arm_r * 0.90, torso_ramp, bulge=0.65, bias=0.08)
    fa.capsule(f_el[0], f_el[1], arm_r * 0.88, f_hd[0], f_hd[1], arm_r * 0.78, torso_ramp, bulge=0.45, bias=0.08)
    if hero_id == "danny":
        # Gold wristband + heroic clenched fist
        fa.capsule(f_hd[0] - (f_hd[0] - f_el[0]) * 0.32, f_hd[1] - (f_hd[1] - f_el[1]) * 0.32, 2.6, f_hd[0], f_hd[1], 2.6, DANNY_GOLD, bias=0.15)
        fa.ellipse(f_hd[0], f_hd[1], 2.8, 2.6, SKIN_DANNY, bias=0.12)
    elif hero_id == "brian":
        fa.capsule(f_hd[0] - (f_hd[0] - f_el[0]) * 0.35, f_hd[1] - (f_hd[1] - f_el[1]) * 0.35, 2.5, f_hd[0], f_hd[1], 2.5, BRIAN_WRAP, bias=0.12)
        fa.ellipse(f_hd[0], f_hd[1], 2.7, 2.5, BRIAN_GI, bias=0.12)
        if pose["show_kunai"]:
            ang = 0.05 if pose["fx"] in ("jab_smear", "kunai_slash", "crescent_slash") else 0.45
            draw_kunai(fa, f_hd[0] + 1.5, f_hd[1], ang, 11.5, glowing=(pose["fx"] in ("kunai_slash", "crescent_slash")))
    else:
        # Hoodie cuff + oversized chunky bare brawler fist!
        fa.ellipse(f_hd[0], f_hd[1], 3.3, 3.0, SKIN_ARIN, bias=0.12)
        fa.set(int(f_hd[0] + 1), int(f_hd[1] - 1), SKIN_ARIN.spec or WHITE)

    if pose["weapon_ang"] is not None:
        # Draw generic silver pipe/bat grip indicator during weapon_swing
        wa = pose["weapon_ang"]
        ca, sa = math.cos(wa), math.sin(wa)
        wx0, wy0 = f_hd[0] - ca * 2, f_hd[1] - sa * 2
        wx1, wy1 = f_hd[0] + ca * 14, f_hd[1] + sa * 14
        fa.capsule(wx0, wy0, 1.5, wx1, wy1, 2.0, STEEL_BRIGHT, bias=0.2)
    base.composite(fa, inner_line=crevice)

    # Apply crisp 1px dark-tinted Genesis silhouette outline BEFORE bright energy FX!
    base.apply_outline(outline_col)

    # ---- 7. Dynamic attack smears & glowing signature FX (un-outlined!) ----
    fx = pose["fx"]
    fp = pose["fx_phase"]
    if fx == "jab_smear":
        make_smear_arc(base, sh_x + 12, sh_y + 1, 8, 16, -0.5, 0.5, WHITE, hx("#ffef80"), hx("#ff9d2e"))
    elif fx == "cross_smear":
        make_smear_arc(base, sh_x + 13, sh_y + 0, 10, 20, -0.65, 0.55, WHITE, hx("#ffdf40"), hx("#ff4a2e"))
    elif fx == "kunai_slash":
        make_smear_arc(base, sh_x + 8, sh_y + 1, 10, 21, -1.1, 0.85, WHITE, hx("#7ce8ff"), hx("#3070ff"))
    elif fx == "star_kick":
        make_smear_arc(base, 31, 32, 13, 27, -1.0, 0.55, WHITE, DANNY_GOLD.hi, hx("#ff5cd9"))
        draw_star(base, 54, 21, 7.5 if fp > 0.7 else 5.0, 2.8, DANNY_GOLD.hi, core=WHITE, rot=fp * 1.4)
        draw_star(base, 46, 13, 4.2, 1.6, hx("#73f5ff"), core=WHITE, rot=-fp)
    elif fx == "star_fade":
        draw_star(base, 49, 25, 4.0, 1.6, DANNY_GOLD.hi, core=WHITE)
    elif fx == "crescent_slash":
        make_smear_arc(base, 32, 29, 13, 29, -1.45, 0.95, WHITE, hx("#6eeeff"), hx("#ff3366"))
    elif fx == "uppercut_arc":
        make_smear_arc(base, 36, 27, 10, 24, -1.75, 0.35, WHITE, hx("#ffcf40"), hx("#ff3b1f"))
        if fp > 0.6:
            draw_star(base, 46, 8, 5.5, 2.0, WHITE, core=hx("#fff59e"), points=4)
    elif fx == "dropkick_fx":
        base.line(5, 32, 20, 32, hx("#b8ecff"))
        base.line(2, 37, 17, 37, WHITE)
        base.line(8, 42, 22, 42, hx("#7dcfff"))
        draw_star(base, 57, 35, 5.5, 2.0, WHITE, core=hx("#ffe666"), points=4)
    elif fx == "speed_lines":
        base.line(4, 29, 18, 29, hx("#a8e2ff"))
        base.line(2, 36, 16, 36, WHITE)
        base.line(7, 43, 19, 43, hx("#78bfff"))
    elif fx == "blitz_trail":
        col_a = DANNY_GOLD.hi if hero_id == "danny" else (hx("#61eaff") if hero_id == "brian" else hx("#ff6a33"))
        for ly in (20, 27, 35, 43):
            base.line(2, ly, 20, ly, col_a)
            base.line(8, ly + 2, 24, ly + 2, WHITE)
        make_smear_arc(base, 35, 27, 11, 22, -0.75, 0.75, WHITE, col_a, mix(col_a, hx("#ff2a6d"), 0.5))
    elif fx == "def_stars":
        # 360° golden star whirl!
        for k in range(5):
            a = fp * math.pi * 2 + k * (2 * math.pi / 5)
            sx_, sy_ = 32 + math.cos(a) * 23, 33 + math.sin(a) * 16
            draw_star(base, sx_, sy_, 6.0, 2.4, DANNY_GOLD.hi if k % 2 == 0 else hx("#73f5ff"), core=WHITE, rot=a)
        make_smear_arc(base, 32, 33, 19, 25, fp * 4, fp * 4 + 2.8, WHITE, DANNY_GOLD.mid, hx("#ff5cd9"))
    elif fx == "def_smoke":
        # Cohesive billowing indigo ninja smoke ring + spinning silver shurikens!
        sm_r = Ramp(hx("#a0abcf"), hx("#6c76a1"), hx("#41476b"), hx("#242840"))
        for k in range(10):
            a = fp * 3.8 + k * (2 * math.pi / 10)
            rad = 15.0 + 3.0 * math.sin(k * 2.1 + fp * 4)
            rx_ = 6.2 if k % 2 == 0 else 4.8
            base.ellipse(32 + math.cos(a) * rad, 36 + math.sin(a) * (rad * 0.65), rx_, rx_ * 0.85, sm_r, bias=0.1 - fp * 0.15)
        for k in range(2):
            a = fp * 6.5 + k * math.pi
            draw_shuriken(base, 32 + math.cos(a) * 22, 31 + math.sin(a) * 13, 6.8, fp * 12)
    elif fx == "def_fire":
        # Fiery crimson/amber jagged licking flame tongues shockwave!
        fl_r = Ramp(hx("#fff7a8"), hx("#ff9e2b"), hx("#e82c2c"), hx("#7d0d1d"))
        for k in range(10):
            a = fp * 4.2 + k * (2 * math.pi / 10)
            fx_ = 32 + math.cos(a) * (15 + fp * 7)
            fy_ = 37 + math.sin(a) * (10 + fp * 5)
            h_f = 9.0 + 4.0 * ((k + int(fp * 4)) % 2)
            base.poly([
                (fx_ - 4.0, fy_ + 3.0),
                (fx_ - 2.0, fy_ - h_f * 0.4),
                (fx_ + math.sin(fp * 6 + k) * 2.5, fy_ - h_f),
                (fx_ + 2.5, fy_ - h_f * 0.3),
                (fx_ + 4.0, fy_ + 3.0),
            ], fl_r, grad_dir=(0.0, 0.9), dither=0.14)
        make_smear_arc(base, 32, 36, 15 + fp * 3, 21 + fp * 4, 0, 5.8, hx("#fff7a8"), hx("#ff8c1a"), hx("#cc1824"))
    elif fx == "off_stars":
        draw_star(base, 52, 27, 8.0 * (0.6 + 0.5 * fp), 3.2, DANNY_GOLD.hi, core=WHITE, rot=fp * 2.0)
        draw_star(base, 58, 19, 4.0, 1.5, hx("#78f7ff"), core=WHITE)
        draw_star(base, 57, 36, 4.5, 1.8, hx("#ff66c4"), core=WHITE)
    elif fx == "off_glare":
        # Blazing crimson Death Glare beam spark straight from Brian's eyes!
        ey = int(hd_y - 0.5)
        ex = int(hd_x + 4)
        length = int(12 + 18 * fp)
        for x in range(ex, min(W, ex + length)):
            t = (x - ex) / max(1, length)
            base.set(x, ey, WHITE if t < 0.72 else hx("#ff99aa"))
            base.set(x, ey - 1, hx("#ff526b") if t < 0.6 else hx("#ff1f3b"))
            base.set(x, ey + 1, hx("#ff526b") if t < 0.6 else hx("#ff1f3b"))
            if fp > 0.35 and (x + ey) % 2 == 0:
                base.set(x, ey - 2, hx("#d41535"))
                base.set(x, ey + 2, hx("#d41535"))
    elif fx == "off_slam":
        for k in range(3):
            sx_ = 45 + k * 5
            base.poly([(sx_ - 3, 58), (sx_, 48 - (k == 1) * 3), (sx_ + 3, 58)], Ramp(hx("#ffffb0"), hx("#ff9d2b"), hx("#d92424"), hx("#6e0b19")))
        make_smear_arc(base, 47, 43, 8, 15, -1.6, 0.3, WHITE, hx("#ffaa2b"), hx("#d92424"))
    elif fx == "knee_pop":
        draw_star(base, 46, 41, 4.5, 1.8, WHITE, core=hx("#ffe666"), points=4)
    elif fx == "throw_whoosh":
        make_smear_arc(base, 31, 30, 15, 23, 2.2, 4.8, WHITE, hx("#c8e8ff"), hx("#5ca8ff"))
    elif fx == "weapon_smear":
        make_smear_arc(base, 31, 31, 13, 24, -1.1, 0.65, WHITE, hx("#ffe975"), hx("#ff7a33"))
    elif fx == "vic_stars":
        draw_star(base, 19, 10, 4.5, 1.8, DANNY_GOLD.hi, core=WHITE, rot=fp)
        draw_star(base, 46, 8, 5.5, 2.2, hx("#73f5ff"), core=WHITE, rot=-fp)
    elif fx == "vic_glint":
        draw_star(base, 36, 17, 5.0, 1.2, WHITE, core=hx("#ff4a62"), points=4)
    elif fx == "vic_fire":
        draw_star(base, 18, 9, 5.0, 2.0, hx("#ff9f2b"), core=WHITE, points=5)
        draw_star(base, 47, 8, 5.0, 2.0, hx("#ff4033"), core=hx("#fff59e"), points=5)

    # Strictly align grounded frames so feet sit cleanly on y = 60 (cellH - 4)!
    if not pose["airborne"] and not pose["lying"]:
        base.shift_to_ground(60)
    elif pose["lying"]:
        base.shift_to_ground(60)

    return base


# ---------------------------------------------------------------------------
# Enemy & Boss Renderers (shared 24f + boss 28f!)
# ---------------------------------------------------------------------------

def build_enemy_poses(archetype: str) -> List[Dict]:
    """24 poses: 0..3 idle, 4..9 walk, 10..13 atk1, 14..17 atk2/spec, 18..19 hurt, 20..23 knockdown.
    Boss adds 24..27 slam/charge!
    """
    poses: List[Dict] = []
    # Scale factors relative to 64x64 frame centered at (32, 40)
    # Rab (72x72) & Conehead (84x84) remap coordinates cleanly!
    for i in range(4):
        b = [0.0, 1.0, 1.5, 0.5][i]
        poses.append(solve_pose(
            hip=(31, 40 + b * 0.7), torso_dx=1.5, torso_dy=-13.0, head_dx=1.5, head_dy=-6.6,
            b_arm=((38, 32 + b), (43, 28 + b * 0.5)),
            f_arm=((24, 34 + b), (30, 31 + b * 0.7)),
            b_leg=((37, 49), (39, 58)), f_leg=((26, 49), (23, 58)),
            cape_phase=i * 1.3, cape_flare=1.0,
        ))
    # 4..9 walk
    bf = [(39, 58), (34, 57), (26, 55), (22, 58), (28, 57), (35, 55)]
    ff = [(23, 58), (29, 55), (36, 57), (40, 58), (34, 55), (26, 57)]
    bk = [(37, 49), (33, 49), (29, 48), (26, 49), (31, 48), (37, 47)]
    fk = [(27, 49), (32, 47), (36, 48), (37, 49), (33, 48), (27, 48)]
    vb = [0.0, -1.0, -0.3, 0.0, -1.0, -0.3]
    for i in range(6):
        b = vb[i]
        s = 1 if i in (1, 2, 3) else -1
        poses.append(solve_pose(
            hip=(31, 40 + b), torso_dx=2.0, torso_dy=-12.8, head_dx=1.5, head_dy=-6.5,
            b_arm=((34 + 3 * s, 33 + b), (38 + 4 * s, 30 + b)),
            f_arm=((29 - 3 * s, 34 + b), (34 - 4 * s, 31 + b)),
            b_leg=(bk[i], bf[i]), f_leg=(fk[i], ff[i]),
            cape_phase=i * 1.1, cape_flare=1.25,
        ))
    # 10..13 attack1
    poses.append(solve_pose(hip=(29, 41), torso_dx=-2.0, torso_dy=-13.0, head_dx=1.0, head_dy=-6.6,
                            b_arm=((35, 31), (40, 27)), f_arm=((21, 31), (18, 25)),
                            b_leg=((36, 49), (39, 58)), f_leg=((25, 49), (21, 58)), expr="shout"))
    poses.append(solve_pose(hip=(28, 41), torso_dx=-3.5, torso_dy=-12.6, head_dx=1.0, head_dy=-6.5,
                            b_arm=((32, 31), (36, 26)), f_arm=((18, 29), (14, 23)),
                            b_leg=((36, 49), (39, 58)), f_leg=((24, 50), (20, 58)), expr="shout"))
    poses.append(solve_pose(hip=(32, 40), torso_dx=5.0, torso_dy=-12.2, head_dx=2.0, head_dy=-6.2,
                            b_arm=((26, 35), (22, 33)), f_arm=((42, 29), (53, 27)),
                            b_leg=((39, 49), (43, 58)), f_leg=((25, 49), (19, 58)), expr="shout", fx="atk1"))
    poses.append(solve_pose(hip=(31, 40), torso_dx=2.5, torso_dy=-12.8, head_dx=1.5, head_dy=-6.4,
                            b_arm=((36, 33), (41, 31)), f_arm=((36, 32), (43, 30)),
                            b_leg=((37, 49), (40, 58)), f_leg=((25, 49), (21, 58))))
    # 14..17 attack2 / special (for boss: glowing cone charge telegraph!)
    for i in range(4):
        if archetype == "goblin":
            # Sliding tackle pose!
            poses.append(solve_pose(
                hip=(28 + i * 1.5, 48), torso_dx=-8.0, torso_dy=-8.0, head_dx=-2.0, head_dy=-5.0,
                b_arm=((20, 42), (14, 41)), f_arm=((25, 47), (19, 50)),
                b_leg=((40, 51), (51, 55)), f_leg=((39, 55), (50, 58)),
                expr="shout", fx="atk2" if i >= 1 else "", fx_phase=i / 3.0,
            ))
        elif archetype == "conehead":
            # Glowing orange charge telegraph lowering cone helmet!
            lean = [2.5, 5.5, 7.5, 8.5][i]
            poses.append(solve_pose(
                hip=(29 + i, 42), torso_dx=lean, torso_dy=-11.2, head_dx=3.5, head_dy=-5.0,
                b_arm=((35, 34), (42, 32)), f_arm=((23, 35), (18, 37)),
                b_leg=((38, 50), (42, 58)), f_leg=((23, 50), (17, 58)),
                expr="shout", cape_phase=i * 2.0, cape_flare=1.8, fx="charge_glow", fx_phase=i / 3.0,
            ))
        else:
            ext = [38, 42, 54, 44][i]
            poses.append(solve_pose(
                hip=(30 + (2 if i == 2 else 0), 40), torso_dx=[-2, -3, 5, 2][i], torso_dy=-12.5, head_dx=1.5, head_dy=-6.4,
                b_arm=((34, 33), (38, 30)), f_arm=((26 + (16 if i == 2 else 0), 30), (ext, 26 + (3 if i == 2 else -2))),
                b_leg=((38, 49), (41, 58)), f_leg=((24, 49), (19, 58)),
                expr="shout", fx="atk2" if i == 2 else "", fx_phase=i / 3.0,
            ))
    # 18..19 hurt
    poses.append(solve_pose(hip=(29, 40), torso_dx=-3.0, torso_dy=-12.8, head_dx=-2.0, head_dy=-6.2,
                            b_arm=((37, 34), (42, 37)), f_arm=((21, 31), (18, 26)),
                            b_leg=((37, 49), (40, 58)), f_leg=((25, 49), (22, 58)), expr="hurt"))
    poses.append(solve_pose(hip=(28, 41), torso_dx=-5.5, torso_dy=-11.8, head_dx=-3.2, head_dy=-5.8,
                            b_arm=((38, 36), (44, 41)), f_arm=((18, 29), (13, 24)),
                            b_leg=((36, 49), (40, 58)), f_leg=((23, 50), (19, 58)), expr="hurt"))
    # 20..23 knockdown (4f: stagger, airborne tumble, bounce, flat on ground!)
    poses.append(solve_pose(hip=(29, 41), torso_dx=-7.0, torso_dy=-10.0, head_dx=-4.0, head_dy=-5.0,
                            b_arm=((35, 32), (41, 30)), f_arm=((18, 29), (13, 25)),
                            b_leg=((38, 49), (42, 58)), f_leg=((24, 49), (20, 58)), expr="hurt"))
    poses.append(solve_pose(hip=(33, 37), torso_dx=-11.0, torso_dy=-6.0, head_dx=-5.5, head_dy=-2.5,
                            b_arm=((20, 26), (14, 21)), f_arm=((24, 38), (18, 44)),
                            b_leg=((42, 36), (50, 32)), f_leg=((38, 44), (46, 47)),
                            expr="hurt", airborne=True, tumble=True))
    poses.append(solve_pose(hip=(32, 50), torso_dx=-12.5, torso_dy=-1.5, head_dx=-6.0, head_dy=-1.5,
                            b_arm=((20, 46), (14, 42)), f_arm=((25, 52), (19, 56)),
                            b_leg=((42, 48), (50, 46)), f_leg=((41, 53), (50, 56)),
                            expr="hurt", airborne=True, tumble=True))
    poses.append(solve_pose(hip=(33, 55), torso_dx=-13.0, torso_dy=0.0, head_dx=-6.5, head_dy=-1.0,
                            b_arm=((21, 51), (14, 53)), f_arm=((25, 57), (19, 59)),
                            b_leg=((43, 54), (53, 56)), f_leg=((42, 57), (52, 59)),
                            expr="hurt", lying=True))

    if archetype == "conehead":
        # 24..27 roaring streetlamp halberd slam + ramming lunge!
        poses.append(solve_pose(hip=(30, 40), torso_dx=-2.0, torso_dy=-13.5, head_dx=0.5, head_dy=-6.8,
                                b_arm=((36, 20), (35, 11)), f_arm=((23, 21), (26, 12)),
                                b_leg=((37, 49), (41, 58)), f_leg=((25, 49), (20, 58)),
                                expr="shout", fx="slam_raise", fx_phase=0.2, cape_flare=1.5))
        poses.append(solve_pose(hip=(32, 41), torso_dx=4.5, torso_dy=-12.0, head_dx=2.0, head_dy=-6.0,
                                b_arm=((43, 27), (51, 31)), f_arm=((39, 30), (47, 36)),
                                b_leg=((39, 49), (43, 58)), f_leg=((24, 49), (18, 58)),
                                expr="shout", fx="slam_hit", fx_phase=0.6, cape_flare=1.9))
        poses.append(solve_pose(hip=(32, 42), torso_dx=6.0, torso_dy=-11.2, head_dx=2.5, head_dy=-5.8,
                                b_arm=((43, 35), (51, 44)), f_arm=((40, 38), (47, 47)),
                                b_leg=((40, 50), (43, 58)), f_leg=((23, 50), (17, 58)),
                                expr="shout", fx="slam_wave", fx_phase=1.0, cape_flare=2.0))
        poses.append(solve_pose(hip=(33, 41), torso_dx=7.5, torso_dy=-11.5, head_dx=3.5, head_dy=-5.5,
                                b_arm=((45, 32), (55, 33)), f_arm=((24, 34), (17, 37)),
                                b_leg=((41, 50), (45, 58)), f_leg=((22, 50), (15, 58)),
                                expr="shout", fx="ram_lunge", fx_phase=1.0, cape_flare=2.0))
    return poses


def draw_enemy_frame(archetype: str, pose: Dict) -> PixelCanvas:
    if archetype == "conehead":
        W, H, sc, oy, ox, ground_y = 84, 84, 1.32, 2.0, 0.0, 80
    elif archetype == "rab":
        W, H, sc, oy, ox, ground_y = 72, 72, 1.15, 1.0, 0.0, 68
    else:
        W, H, sc, oy, ox, ground_y = 64, 64, 1.0, 0.0, 0.0, 60

    def tx(p: Pt) -> Pt:
        return ((p[0] - 32.0) * sc + W * 0.5 + ox, (p[1] - 60.0) * sc + ground_y + oy)

    base = PixelCanvas(W, H)

    # Archetype configs
    if archetype == "ned":
        torso_w, waist_w, thigh_r, calf_r, arm_r = 7.0, 5.2, 3.4, 2.7, 2.6
        torso_r, pants_r, boot_r, skin_r = NED_TEAL, NED_TEAL, SOLE_WHITE, SKIN_TAN
        outline_col, crevice = OUTLINE_DARK, hx("#0a3b45")
    elif archetype == "bruiser":
        torso_w, waist_w, thigh_r, calf_r, arm_r = 8.4, 6.4, 4.0, 3.1, 3.4
        torso_r, pants_r, boot_r, skin_r = LEATHER_BLK, TARTAN_RED, LEATHER_BLK, SKIN_RUDDY
        outline_col, crevice = OUTLINE_WARM, hx("#161524")
    elif archetype == "goblin":
        torso_w, waist_w, thigh_r, calf_r, arm_r = 6.6, 5.0, 3.2, 2.6, 2.5
        torso_r, pants_r, boot_r, skin_r = GOBLIN_CYAN, LEATHER_BLK, GOBLIN_CYAN, SKIN_GOBLIN
        outline_col, crevice = OUTLINE_NAVY, hx("#06334a")
    elif archetype == "witch":
        torso_w, waist_w, thigh_r, calf_r, arm_r = 6.4, 4.8, 3.2, 2.5, 2.3
        torso_r, pants_r, boot_r, skin_r = WITCH_PURPLE, WITCH_PURPLE, LEATHER_BLK, SKIN_PALE
        outline_col, crevice = OUTLINE_DARK, hx("#1f083d")
    elif archetype == "rab":
        torso_w, waist_w, thigh_r, calf_r, arm_r = 10.6, 8.2, 4.8, 3.8, 4.4
        torso_r, pants_r, boot_r, skin_r = LEATHER_BLK, TARTAN_RED, LEATHER_BLK, SKIN_RUDDY
        outline_col, crevice = OUTLINE_WARM, hx("#11101d")
    else:  # conehead
        torso_w, waist_w, thigh_r, calf_r, arm_r = 12.6, 9.0, 5.5, 4.4, 4.8
        torso_r, pants_r, boot_r, skin_r = ARMOR_STEEL, ARMOR_STEEL, LAMP_IRON, SKIN_RUDDY
        outline_col, crevice = OUTLINE_IRON, hx("#1c2436")

    hip = tx(pose["hip"])
    sh = tx((pose["hip"][0] + pose["torso_dx"], pose["hip"][1] + pose["torso_dy"]))
    if archetype == "goblin":
        # Hunched menacing troll posture!
        sh = (sh[0] + 2.5, sh[1] + 2.0)
    hd = tx((pose["hip"][0] + pose["torso_dx"] + pose["head_dx"], pose["hip"][1] + pose["torso_dy"] + pose["head_dy"]))
    if archetype == "goblin":
        hd = (hd[0] + 3.0, hd[1] + 2.8)

    b_el, b_hd = tx(pose["b_arm"][0]), tx(pose["b_arm"][1])
    f_el, f_hd = tx(pose["f_arm"][0]), tx(pose["f_arm"][1])
    b_kn, b_ft = tx(pose["b_leg"][0]), tx(pose["b_leg"][1])
    f_kn, f_ft = tx(pose["f_leg"][0]), tx(pose["f_leg"][1])

    if pose["lying"]:
        b_sh, f_sh = (sh[0] + 1, sh[1] - 4 * sc), (sh[0] + 1, sh[1] + 3.5 * sc)
        b_hip, f_hip = (hip[0] + 1, hip[1] - 2.5 * sc), (hip[0] + 1, hip[1] + 2.8 * sc)
    elif pose["tumble"]:
        b_sh, f_sh = (sh[0] + 2, sh[1] - 4 * sc), (sh[0] - 2, sh[1] + 3.5 * sc)
        b_hip, f_hip = (hip[0] + 2, hip[1] - 2.5 * sc), (hip[0] - 2, hip[1] + 2.5 * sc)
    else:
        b_sh = (sh[0] + torso_w * 0.62, sh[1] + 1.8 * sc)
        f_sh = (sh[0] - torso_w * 0.58, sh[1] + 1.2 * sc)
        b_hip = (hip[0] + waist_w * 0.52, hip[1] + 1.0 * sc)
        f_hip = (hip[0] - waist_w * 0.50, hip[1] + 1.0 * sc)

    # Conehead billowing tartan plaid cape behind body!
    if archetype == "conehead":
        cape = PixelCanvas(W, H)
        cf = pose["cape_flare"]
        w = math.sin(pose["cape_phase"]) * 3.0 * cf
        pts = [
            (sh[0] - 6, sh[1] + 1),
            (sh[0] + 4, sh[1] + 2),
            (sh[0] - 9 - 5 * cf, sh[1] + 26 + w),
            (sh[0] - 18 - 6 * cf, sh[1] + 30 + w),
            (sh[0] - 22 - 5 * cf, sh[1] + 18 + w * 0.7),
        ]
        if pose["lying"]:
            pts = [(sh[0], sh[1] + 3), (sh[0] + 10, sh[1] + 5), (sh[0] - 10, sh[1] + 6), (sh[0] - 16, sh[1] + 3)]
        cape.poly(pts, TARTAN_RED, shader=tartan_shader(TARTAN_RED, TARTAN_GRN, hx("#1f0d1c"), DANNY_GOLD.hi))
        base.composite(cape)

    # Background arm
    ba = PixelCanvas(W, H)
    if archetype in ("bruiser", "rab"):
        # Muscular bare skin forearms / sleeves!
        sleeve_r = RAB_SHIRT.darkened(1) if archetype == "rab" else skin_r.darkened(1)
        ba.capsule(b_sh[0], b_sh[1], arm_r * 0.9, b_el[0], b_el[1], arm_r * 0.85, sleeve_r, bulge=0.6)
        ba.capsule(b_el[0], b_el[1], arm_r * 0.82, b_hd[0], b_hd[1], arm_r * 0.72, skin_r.darkened(1), bulge=0.4)
    else:
        ba.capsule(b_sh[0], b_sh[1], arm_r * 0.9, b_el[0], b_el[1], arm_r * 0.82, torso_r.darkened(1), bulge=0.5)
        ba.capsule(b_el[0], b_el[1], arm_r * 0.8, b_hd[0], b_hd[1], arm_r * 0.7, torso_r.darkened(1), bulge=0.3)
    ba.ellipse(b_hd[0], b_hd[1], 2.8 * sc, 2.5 * sc, skin_r.darkened(1) if archetype != "conehead" else ARMOR_STEEL.darkened(1))
    base.composite(ba)

    # Background leg
    bl = PixelCanvas(W, H)
    if archetype == "witch":
        # Skirt drawn with torso; boots peek out
        bl.ellipse(b_ft[0] + 1.5, b_ft[1] - 0.5, 3.8, 2.2, LEATHER_BLK)
    elif archetype in ("bruiser", "rab"):
        bl.capsule(b_hip[0], b_hip[1], thigh_r, b_kn[0], b_kn[1], calf_r, skin_r.darkened(1), bulge=0.5)
        bl.capsule(b_kn[0], b_kn[1], calf_r * 1.0, b_ft[0], b_ft[1] - 1.5, calf_r * 0.85, boot_r.darkened(1), bulge=0.4)
        bl.ellipse(b_ft[0] + 1.8 * sc, b_ft[1] - 0.4, 4.0 * sc, 2.2 * sc, boot_r.darkened(1))
    else:
        bl.capsule(b_hip[0], b_hip[1], thigh_r, b_kn[0], b_kn[1], calf_r, pants_r.darkened(1), bulge=0.5)
        bl.capsule(b_kn[0], b_kn[1], calf_r * 0.98, b_ft[0], b_ft[1] - 1.5, calf_r * 0.82, pants_r.darkened(1), bulge=0.4)
        bl.ellipse(b_ft[0] + 1.8 * sc, b_ft[1] - 0.4, 3.9 * sc, 2.1 * sc, boot_r.darkened(1))
    base.composite(bl)

    # Torso & signature costume patterns
    tr = PixelCanvas(W, H)
    if archetype == "witch":
        if pose["lying"]:
            tr.poly([
                (sh[0], sh[1] - 3.0),
                (sh[0], sh[1] + 4.5),
                (f_ft[0] - 2.0, f_ft[1] + 1.5),
                (b_ft[0] - 2.0, b_ft[1] - 2.5),
            ], WITCH_PURPLE, grad_dir=(-0.3, -0.8), dither=0.16)
            tr.capsule(hip[0], hip[1] - 3.2, 1.3, hip[0], hip[1] + 3.8, 1.3, WITCH_GOLD)
        elif pose["tumble"]:
            tr.poly([
                (sh[0] + 2.0, sh[1] - 4.0),
                (sh[0] - 3.0, sh[1] + 4.0),
                (f_ft[0] - 3.0, f_ft[1] + 1.0),
                (b_ft[0] - 1.0, b_ft[1] - 2.0),
            ], WITCH_PURPLE, grad_dir=(-0.4, -0.8), dither=0.16)
            tr.capsule(hip[0] + 1.0, hip[1] - 3.0, 1.3, hip[0] - 2.0, hip[1] + 3.5, 1.3, WITCH_GOLD)
        else:
            # Sweeping purple gothic cloak dress!
            tr.poly([
                (sh[0] - torso_w * 0.9, sh[1]),
                (sh[0] + torso_w * 0.85, sh[1]),
                (hip[0] + 10.5, f_ft[1] - 2.0),
                (hip[0] - 11.5, f_ft[1] - 2.0),
            ], WITCH_PURPLE, grad_dir=(-0.55, -0.7), dither=0.18)
            tr.line(sh[0] - 1, sh[1] + 5, hip[0] - 3, f_ft[1] - 3, WITCH_PURPLE.deep)
            tr.line(sh[0] + 3, sh[1] + 6, hip[0] + 5, f_ft[1] - 3, WITCH_PURPLE.hi)
            # Gold trim belt + pointy gothic collar
            tr.capsule(hip[0] - 5.5, hip[1], 1.5, hip[0] + 5.5, hip[1], 1.5, WITCH_GOLD)
            tr.poly([(sh[0] - 7, sh[1] - 2), (sh[0] - 9, sh[1] - 8), (sh[0] - 2, sh[1] - 1)], WITCH_PURPLE)
    else:
        tr.ellipse(hip[0], hip[1], waist_w * 0.96, 4.5 * sc, pants_r)
        tr.poly([
            (sh[0] - torso_w * 0.95, sh[1] - 0.5),
            (sh[0] + torso_w * 0.95, sh[1] + 0.3),
            (hip[0] + waist_w * 0.86, hip[1] + 0.5),
            (hip[0] - waist_w * 0.88, hip[1] + 0.5),
        ], torso_r, grad_dir=(-0.55, -0.75))
        tr.ellipse(sh[0], sh[1] + 2.8 * sc, torso_w * 0.92, 5.2 * sc, torso_r, bias=0.06)

    if archetype == "ned":
        # Retro 90s white tracksuit racing stripes!
        tr.line(sh[0] - 2, sh[1] + 1, hip[0] - 2, hip[1] + 1, WHITE)
        tr.line(sh[0] + 4, sh[1] + 1, hip[0] + 3, hip[1] + 1, WHITE)
        tr.line(sh[0] + 1, sh[1] + 0, hip[0] + 0, hip[1] + 1, NED_TEAL.deep)
    elif archetype == "bruiser":
        # Open studded leather vest + Scottish tartan kilt!
        tr.ellipse(sh[0] + 2.0, sh[1] + 4.5, 3.2, 4.8, skin_r, bias=-0.05)
        for sy in range(int(sh[1] + 1), int(sh[1] + 9), 3):
            tr.set(int(sh[0] - 3), sy, STEEL_BRIGHT.hi)
            tr.set(int(sh[0] + 5), sy, STEEL_BRIGHT.hi)
        # Tartan kilt!
        k_pts = [
            (hip[0] - waist_w * 0.9, hip[1] - 1.5),
            (hip[0] + waist_w * 0.9, hip[1] - 1.0),
            (hip[0] + waist_w * 1.15, hip[1] + 8.5),
            (hip[0] - waist_w * 1.15, hip[1] + 8.5),
        ]
        tr.poly(k_pts, TARTAN_RED, shader=tartan_shader(TARTAN_RED, TARTAN_GRN, hx("#1c0e1c"), DANNY_GOLD.hi))
        tr.capsule(hip[0] - waist_w * 0.9, hip[1] - 1.5, 1.4, hip[0] + waist_w * 0.9, hip[1] - 1.2, 1.4, LEATHER_BLK)
        tr.rect(int(hip[0] + 1), int(hip[1] - 2), int(hip[0] + 3), int(hip[1] + 0), STEEL_BRIGHT.hi)
    elif archetype == "goblin":
        # Glowing cyan bird emblem on chest!
        bx, by = int(sh[0] + 1.5), int(sh[1] + 4.5)
        tr.set(bx, by, WHITE)
        tr.set(bx - 1, by - 1, hx("#b8ffff"))
        tr.set(bx + 2, by - 1, hx("#b8ffff"))
        tr.set(bx + 1, by, hx("#b8ffff"))
        tr.set(bx + 1, by + 1, hx("#b8ffff"))
        tr.set(bx - 2, by - 2, hx("#78f7ff"))
        # Pointy hood collar
        tr.capsule(sh[0] - 4, sh[1] - 1.5, 2.2, sh[0] + 3, sh[1] - 1.5, 2.0, GOBLIN_CYAN, bias=0.1)
    elif archetype == "rab":
        # Tight black bouncer vest over crisp white dress shirt + RED BOWTIE + tartan kilt!
        tr.poly([(sh[0] - 1.5, sh[1] - 0.5), (sh[0] + 6.0, sh[1] - 0.5), (hip[0] + 4.0, hip[1] - 1), (hip[0] - 0.5, hip[1] - 1)], RAB_SHIRT)
        # Red bowtie visible right below beard!
        bx, by = int(sh[0] + 2.5), int(sh[1] + 3.0)
        tr.rect(bx - 3, by - 1, bx + 3, by + 1, RAB_BOW.mid)
        tr.set(bx - 2, by - 1, RAB_BOW.hi)
        tr.set(bx + 2, by - 1, RAB_BOW.hi)
        tr.set(bx, by, RAB_BOW.spec or WHITE)
        # Gold bouncer buttons
        tr.set(int(sh[0] - 3), int(sh[1] + 7), DANNY_GOLD.hi)
        tr.set(int(sh[0] + 6), int(sh[1] + 7), DANNY_GOLD.hi)
        # Wide tartan kilt
        k_pts = [
            (hip[0] - waist_w * 0.95, hip[1] - 1.5),
            (hip[0] + waist_w * 0.95, hip[1] - 1.0),
            (hip[0] + waist_w * 1.25, hip[1] + 10.5),
            (hip[0] - waist_w * 1.25, hip[1] + 10.5),
        ]
        tr.poly(k_pts, TARTAN_RED, shader=tartan_shader(TARTAN_RED, TARTAN_GRN, hx("#1c0e1c"), DANNY_GOLD.hi))
        tr.capsule(hip[0] - waist_w * 0.95, hip[1] - 1.5, 1.8, hip[0] + waist_w * 0.95, hip[1] - 1.0, 1.8, LEATHER_BLK)
    elif archetype == "conehead":
        # Massive steel knight breastplate with Scottish cross crest & waist faulds!
        tr.ellipse(sh[0] + 1.5, sh[1] + 6.0, torso_w * 0.72, 6.2, ARMOR_STEEL, bias=0.14)
        tr.line(sh[0] + 2, sh[1] + 1, sh[0] + 2, sh[1] + 12, DANNY_GOLD.hi)
        tr.line(sh[0] - 3, sh[1] + 6, sh[0] + 7, sh[1] + 6, DANNY_GOLD.hi)
        # Layered tartan armored tasset skirt
        k_pts = [
            (hip[0] - waist_w * 0.95, hip[1] - 1.5),
            (hip[0] + waist_w * 0.95, hip[1] - 1.0),
            (hip[0] + waist_w * 1.15, hip[1] + 10.5),
            (hip[0] - waist_w * 1.15, hip[1] + 10.5),
        ]
        tr.poly(k_pts, TARTAN_RED, shader=tartan_shader(TARTAN_RED, TARTAN_GRN, hx("#181020"), DANNY_GOLD.hi))
        tr.capsule(hip[0] - waist_w * 0.98, hip[1] - 1.0, 2.2, hip[0] + waist_w * 0.98, hip[1] - 0.5, 2.2, LAMP_IRON)
        tr.rect(int(hip[0] + 0), int(hip[1] - 3), int(hip[0] + 5), int(hip[1] + 1), DANNY_GOLD.mid)
        # Riveted steel pauldrons!
        tr.ellipse(b_sh[0] + 2.0, b_sh[1] - 1.5, 6.2, 5.2, ARMOR_STEEL, bias=0.12)
        tr.ellipse(f_sh[0] - 1.5, f_sh[1] - 1.5, 6.8, 5.6, ARMOR_STEEL, bias=0.16)
    base.composite(tr, inner_line=crevice)

    # Head & distinctive headgear / hair / beard!
    hd_c = PixelCanvas(W, H)
    ix, iy = int(round(hd[0])), int(round(hd[1]))
    if archetype == "ned":
        hd_c.ellipse(hd[0] + 0.5, hd[1] + 0.5, 5.2, 5.4, skin_r)
        # Spiky blonde/ginger punk hair
        for dx_, dy_ in ((-4, -5), (-1, -7), (2, -7), (5, -5)):
            hd_c.poly([(hd[0] + dx_ - 2, hd[1] - 3), (hd[0] + dx_, hd[1] + dy_ - 2), (hd[0] + dx_ + 2, hd[1] - 3)], NED_HAIR)
        hd_c.set(ix + 1, iy - 1, WHITE); hd_c.set(ix + 2, iy - 1, BLACK_PUPIL)
        hd_c.set(ix + 4, iy - 1, WHITE); hd_c.set(ix + 5, iy - 1, BLACK_PUPIL)
        hd_c.line(ix + 1, iy + 2, ix + 4, iy + 2, hx("#691d24"))
    elif archetype == "bruiser":
        hd_c.ellipse(hd[0] + 0.5, hd[1] + 0.5, 5.5, 5.7, skin_r)
        hd_c.ellipse(hd[0] - 0.5, hd[1] - 3.3, 5.6, 2.7, BRUISER_HAIR)
        # Bushy ginger Scottish beard sitting cleanly below eyes!
        hd_c.ellipse(hd[0] + 1.0, hd[1] + 4.0, 5.3, 3.6, BRUISER_HAIR)
        hd_c.set(ix + 1, iy - 1, WHITE); hd_c.set(ix + 2, iy - 1, BLACK_PUPIL)
        hd_c.set(ix + 4, iy - 1, WHITE); hd_c.set(ix + 5, iy - 1, BLACK_PUPIL)
        hd_c.line(ix + 0, iy - 3, ix + 3, iy - 2, BRUISER_HAIR.deep)
        hd_c.line(ix + 4, iy - 2, ix + 6, iy - 3, BRUISER_HAIR.deep)
    elif archetype == "goblin":
        hd_c.ellipse(hd[0], hd[1] - 0.5, 6.4, 6.0, GOBLIN_CYAN)
        hd_c.ellipse(hd[0] + 1.0, hd[1] + 0.8, 4.6, 4.4, SKIN_GOBLIN)
        # Glowing mischief grin & eyes
        hd_c.set(ix + 1, iy - 1, hx("#ffff8f")); hd_c.set(ix + 4, iy - 1, hx("#ffff8f"))
        hd_c.line(ix + 0, iy + 2, ix + 4, iy + 2, WHITE)
        hd_c.set(ix + 1, iy + 3, hx("#17331a"))
        # Pointy goblin ear poking out!
        hd_c.poly([(hd[0] - 4, hd[1]), (hd[0] - 9, hd[1] - 3), (hd[0] - 4, hd[1] + 3)], SKIN_GOBLIN)
    elif archetype == "witch":
        hd_c.ellipse(hd[0] + 0.5, hd[1] + 0.6, 5.0, 5.3, SKIN_PALE)
        # Purple pointy witch hat with gold band!
        hd_c.ellipse(hd[0], hd[1] - 3.5, 8.8, 2.2, WITCH_PURPLE)
        hd_c.poly([(hd[0] - 5.5, hd[1] - 3.5), (hd[0] - 1.5, hd[1] - 14.5), (hd[0] + 5.0, hd[1] - 3.5)], WITCH_PURPLE, grad_dir=(-0.5, -0.7))
        hd_c.line(hd[0] - 4, hd[1] - 4, hd[0] + 4, hd[1] - 4, WITCH_GOLD.hi)
        # Sharp glowing glasses!
        hd_c.rect(ix + 0, iy - 1, ix + 2, iy + 0, hx("#e0a8ff"))
        hd_c.rect(ix + 4, iy - 1, ix + 6, iy + 0, hx("#e0a8ff"))
        hd_c.set(ix + 3, iy - 1, WITCH_GOLD.hi)
        hd_c.set(ix + 2, iy + 2, hx("#541942"))
    elif archetype == "rab":
        # Bald gleaming dome + thick dark beard + aviator sunglasses!
        hd_c.ellipse(hd[0] + 0.5, hd[1] + 0.5, 6.4, 6.8, skin_r, bias=0.1)
        hd_c.ellipse(hd[0] - 1.5, hd[1] - 4.0, 2.6, 1.5, SOLE_WHITE, bias=0.25)
        # Dark beard wrapping chin
        hd_c.ellipse(hd[0] + 0.8, hd[1] + 4.4, 6.2, 4.0, LEATHER_BLK)
        # Dark sunglasses with white slash glint!
        hd_c.rect(ix - 1, iy - 2, ix + 6, iy + 0, hx("#141421"))
        hd_c.set(ix + 0, iy - 2, hx("#7d9cff"))
        hd_c.set(ix + 4, iy - 2, hx("#7d9cff"))
        hd_c.set(ix + 1, iy - 1, WHITE)
    else:  # conehead!
        # Armored knight helm jaw & fierce red eyes
        hd_c.ellipse(hd[0] + 0.5, hd[1] + 1.0, 6.8, 6.6, ARMOR_STEEL)
        hd_c.rect(ix - 1, iy - 1, ix + 7, iy + 1, hx("#100e18"))
        eye_col = hx("#ff8c1a") if pose["fx"] == "charge_glow" else hx("#ff3b3b")
        hd_c.set(ix + 1, iy, eye_col); hd_c.set(ix + 2, iy, WHITE if pose["fx"] == "charge_glow" else eye_col)
        hd_c.set(ix + 5, iy, eye_col); hd_c.set(ix + 6, iy, WHITE if pose["fx"] == "charge_glow" else eye_col)
        # ICONIC glowing orange-and-white striped TRAFFIC CONE HELMET!
        glow = pose["fx"] == "charge_glow"
        cone_r = Ramp(hx("#fff0b8"), hx("#ff9922"), hx("#eb4a0c"), hx("#852204"), WHITE) if glow else CONE_ORANGE
        cone_base_y = hd[1] - 2.0
        # Cone brim flange
        hd_c.rect(int(hd[0] - 9), int(cone_base_y - 1), int(hd[0] + 9), int(cone_base_y + 1), cone_r.mid)
        # Tall conical body (clamped so tip always stays >= 2px inside top border!)
        tip_y = max(3.0, cone_base_y - 18.0)
        def cone_stripe(x: int, y: int, u: float, v: float, shade: float) -> Optional[RGBA]:
            if 0.28 < v < 0.44 or 0.62 < v < 0.78:
                return SOLE_WHITE.pick(shade + (0.25 if glow else 0.05), x, y, dither=0.06)
            return cone_r.pick(shade + (0.18 if glow else 0.0), x, y, dither=0.12)
        hd_c.poly([
            (hd[0] - 6.8, cone_base_y - 1),
            (hd[0] - 1.6, tip_y),
            (hd[0] + 1.8, tip_y),
            (hd[0] + 6.8, cone_base_y - 1),
        ], cone_r, shader=cone_stripe)
    base.composite(hd_c, inner_line=crevice)

    # Foreground leg (skip for Witch dress!)
    fl = PixelCanvas(W, H)
    if archetype == "witch":
        fl.ellipse(f_ft[0] + 1.5, f_ft[1] - 0.5, 4.0, 2.3, LEATHER_BLK)
    elif archetype in ("bruiser", "rab"):
        fl.capsule(f_hip[0], f_hip[1], thigh_r, f_kn[0], f_kn[1], calf_r, skin_r, bulge=0.6)
        fl.capsule(f_kn[0], f_kn[1], calf_r * 1.05, f_ft[0], f_ft[1] - 1.5, calf_r * 0.85, boot_r, bulge=0.5)
        fl.ellipse(f_ft[0] + 1.8 * sc, f_ft[1] - 0.4, 4.2 * sc, 2.3 * sc, boot_r, bias=0.1)
    else:
        fl.capsule(f_hip[0], f_hip[1], thigh_r, f_kn[0], f_kn[1], calf_r, pants_r, bulge=0.6)
        fl.capsule(f_kn[0], f_kn[1], calf_r * 1.02, f_ft[0], f_ft[1] - 1.5, calf_r * 0.85, pants_r, bulge=0.5)
        fl.ellipse(f_ft[0] + 1.8 * sc, f_ft[1] - 0.4, 4.1 * sc, 2.2 * sc, boot_r, bias=0.12)
        if archetype == "ned":
            fl.line(f_kn[0] + 1, f_kn[1], f_ft[0] + 1, f_ft[1] - 2, WHITE)
    base.composite(fl, inner_line=crevice)

    # Foreground arm + signature weapon!
    fa = PixelCanvas(W, H)
    if archetype in ("bruiser", "rab"):
        sleeve_r = RAB_SHIRT if archetype == "rab" else skin_r
        fa.capsule(f_sh[0], f_sh[1], arm_r * 1.0, f_el[0], f_el[1], arm_r * 0.9, sleeve_r, bulge=0.7)
        fa.capsule(f_el[0], f_el[1], arm_r * 0.88, f_hd[0], f_hd[1], arm_r * 0.78, skin_r, bulge=0.55)
        fa.ellipse(f_hd[0], f_hd[1], 3.3 * sc, 3.0 * sc, skin_r, bias=0.12)
    else:
        fa.capsule(f_sh[0], f_sh[1], arm_r * 1.0, f_el[0], f_el[1], arm_r * 0.88, torso_r, bulge=0.6)
        fa.capsule(f_el[0], f_el[1], arm_r * 0.85, f_hd[0], f_hd[1], arm_r * 0.76, torso_r, bulge=0.45)
        if archetype == "ned":
            fa.line(f_sh[0], f_sh[1] - 1, f_el[0], f_el[1] - 1, WHITE)
        fa.ellipse(f_hd[0], f_hd[1], 3.0 * sc, 2.7 * sc, skin_r if archetype != "conehead" else ARMOR_STEEL, bias=0.12)

    # Witch glowing cursed purple quill whip!
    if archetype == "witch":
        w_len = 22.0 if pose["fx"] in ("atk1", "atk2") else 13.0
        tip_x = min(W - 3, f_hd[0] + w_len)
        tip_y = f_hd[1] - (4.0 if pose["fx"] == "" else 1.0)
        fa.ribbon([f_hd, (f_hd[0] + w_len * 0.45, f_hd[1] - 3), (tip_x, tip_y)], [2.6, 2.0, 1.0],
                  Ramp(WHITE, hx("#e599ff"), hx("#a124ff"), hx("#4f088c")))
        fa.poly([(tip_x - 3, tip_y - 3), (tip_x + 2, tip_y), (tip_x - 3, tip_y + 2)], SOLE_WHITE, bias=0.35)

    # Lord Conehead GIANT Glasgow cast-iron streetlamp halberd with amber lantern tip!
    if archetype == "conehead":
        if pose["lying"]:
            p0, p1 = (f_hd[0] - 8, ground_y - 5), (min(W - 8, f_hd[0] + 34), ground_y - 7)
        elif pose["tumble"]:
            p0, p1 = (f_hd[0] - 8, f_hd[1] + 6), (f_hd[0] + 24, f_hd[1] - 14)
        elif pose["fx"] == "slam_raise":
            p0, p1 = (f_hd[0] - 4, f_hd[1] + 10), (f_hd[0] + 4, 11)
        elif pose["fx"] == "slam_hit":
            p0, p1 = (f_hd[0] - 10, f_hd[1] - 4), (W - 9, ground_y - 22)
        elif pose["fx"] == "slam_wave":
            p0, p1 = (f_hd[0] - 10, f_hd[1] - 8), (W - 8, ground_y - 7)
        elif pose["fx"] in ("atk1", "ram_lunge"):
            p0, p1 = (max(6, f_hd[0] - 28), f_hd[1] + 3), (W - 6, f_hd[1] - 3)
        elif pose["fx"] == "charge_glow":
            p0, p1 = (f_hd[0] - 12, f_hd[1] + 6), (max(10, f_hd[0] - 4), 17)
        else:
            # Held proudly at outer right flank so crest & cone helmet shine clearly!
            p0, p1 = (min(W - 22, sh[0] + 14), ground_y - 3), (min(W - 10, sh[0] + 24), 18)
        fa.capsule(p0[0], p0[1], 1.8, p1[0], p1[1], 1.5, LAMP_IRON, bias=0.1)
        # Iron halberd blade collar + glowing amber Glasgow lantern!
        fa.poly([(p1[0] - 2, p1[1] - 4), (min(W - 2, p1[0] + 6), p1[1] - 1), (p1[0] + 2, p1[1] + 5)], ARMOR_STEEL)
        fa.rect(int(p1[0] - 3), int(p1[1] - 5), int(p1[0] + 3), int(p1[1] + 2), LANTERN_GLOW.mid)
        fa.rect(int(p1[0] - 1), int(p1[1] - 3), int(p1[0] + 1), int(p1[1] + 0), WHITE)
    base.composite(fa, inner_line=crevice)

    base.apply_outline(outline_col)

    # Energy smears / boss shockwave FX!
    fx = pose["fx"]
    if fx in ("atk1", "atk2"):
        c_mid = hx("#ff5cd9") if archetype == "witch" else (hx("#5cf2ff") if archetype == "goblin" else hx("#ffcf40"))
        if archetype == "goblin" and fx == "atk2":
            # Cyan streak off goblin's leading sliding feet!
            base.line(18, 55, 42, 55, hx("#5cf2ff"))
            base.line(22, 57, 46, 57, WHITE)
            make_smear_arc(base, 46, 55, 4, 11, -0.65, 0.55, WHITE, c_mid, hx("#3070ff"))
        else:
            make_smear_arc(base, sh[0] + 14 * sc, sh[1], 7 * sc, 15 * sc, -0.7, 0.65, WHITE, c_mid, mix(c_mid, hx("#ff2a2a"), 0.5))
    elif fx == "charge_glow":
        draw_star(base, hd[0], hd[1] - 16, 6.5, 2.5, hx("#ffa31a"), core=WHITE, points=4, rot=pose["fx_phase"] * 2.0)
        for ry_ in (30, 42, 54):
            base.line(4, ry_, 18, ry_, hx("#ff9922"))
    elif fx == "slam_wave":
        for k in range(3):
            sx_ = W - 18 + k * 5
            base.ellipse(sx_, ground_y - 3, 5.5, 4.0, Ramp(WHITE, hx("#ffcf40"), hx("#ff551a"), hx("#851208")))
        make_smear_arc(base, W - 26, ground_y - 16, 12, 24, -1.6, 0.35, WHITE, hx("#ffcf40"), hx("#ff551a"))
    elif fx == "ram_lunge":
        for ly_ in (28, 38, 50, 62):
            base.line(2, ly_, 22, ly_, hx("#ffaa33"))
            base.line(6, ly_ + 2, 20, ly_ + 2, WHITE)

    if not pose["airborne"]:
        base.shift_to_ground(ground_y)
    return base


# ---------------------------------------------------------------------------
# Props (48x64 x 9), Items (24x24 x 8), FX (48x48 x 24), GO Arrow (64x32 x 2)
# ---------------------------------------------------------------------------

def generate_props() -> Image.Image:
    W, H = 48, 64
    sheet = Image.new("RGBA", (W * 9, H), (0, 0, 0, 0))

    def place(idx: int, pc: PixelCanvas) -> None:
        sheet.paste(pc.to_image(), (idx * W, 0))

    # 0..2: Red British phone booth (intact, cracked/leaning, wrecked base)
    for state in range(3):
        pc = PixelCanvas(W, H)
        if state < 2:
            lean = 0 if state == 0 else 4
            # Main pillar body
            pc.poly([(11 + lean, 12), (37 + lean, 12), (37, 60), (11, 60)], PHONE_RED, grad_dir=(-0.6, -0.5))
            # Domed top + finial
            pc.ellipse(24 + lean, 12, 14.5, 5.5, PHONE_RED, bias=0.14)
            pc.rect(20 + lean, 5, 28 + lean, 8, PHONE_RED.hi)
            # Cream crown plaque
            pc.rect(14 + lean, 12, 34 + lean, 16, CREAM)
            pc.rect(19 + lean, 13, 29 + lean, 15, PHONE_RED.deep)
            # Glass panes grid
            glass = Ramp(hx("#b8f0ff"), hx("#5ca0d6"), hx("#2b4f7d"), hx("#162542"))
            for row in range(3):
                for col in range(3):
                    gx = 15 + col * 6 + int(lean * (2 - row) / 2)
                    gy = 19 + row * 9
                    if state == 1 and row == 0 and col == 1:
                        # Cracked shattered glass!
                        pc.rect(gx, gy, gx + 4, gy + 7, hx("#141224"))
                        pc.line(gx, gy, gx + 4, gy + 5, WHITE)
                    else:
                        pc.rect(gx, gy, gx + 4, gy + 7, glass.hi if (row + col) % 2 == 0 else glass.mid)
                        pc.set(gx, gy, WHITE)
            # Base plinth
            pc.rect(10, 56, 38, 60, PHONE_RED.deep)
            pc.apply_outline(OUTLINE_WARM)
        else:
            # Wrecked rubble base!
            pc.rect(9, 53, 39, 60, PHONE_RED.deep)
            pc.poly([(11, 53), (22, 46), (29, 50), (38, 48), (37, 55), (11, 55)], PHONE_RED)
            pc.rect(16, 48, 22, 51, hx("#9ec9e6"))
            pc.rect(28, 55, 34, 58, CREAM)
            pc.apply_outline(OUTLINE_WARM)
        pc.shift_to_ground(60)
        place(state, pc)

    # 3..4: Glasgow steel trash bin (intact, dented/smashed)
    for state in range(2):
        pc = PixelCanvas(W, H)
        if state == 0:
            pc.poly([(14, 24), (34, 24), (32, 60), (16, 60)], BIN_STEEL, grad_dir=(-0.7, -0.3))
            # Vertical ribs
            for rx in (18, 24, 30):
                pc.line(rx, 26, rx + (0 if rx == 24 else (1 if rx < 24 else -1)), 59, BIN_STEEL.deep)
                pc.line(rx + 1, 26, rx + 1, 59, BIN_STEEL.hi)
            # Domed lid + handle
            pc.ellipse(24, 23, 12.0, 4.0, BIN_STEEL, bias=0.16)
            pc.rect(20, 18, 28, 21, BIN_STEEL.hi)
        else:
            pc.poly([(12, 34), (36, 38), (33, 60), (15, 60)], BIN_STEEL, grad_dir=(-0.6, -0.4))
            pc.ellipse(28, 54, 11.0, 4.0, BIN_STEEL.darkened(1))
            pc.line(15, 42, 31, 48, BIN_STEEL.deep)
        pc.apply_outline(OUTLINE_IRON)
        pc.shift_to_ground(60)
        place(3 + state, pc)

    # 5..6: Wooden shipyard crate (intact diagonal slats, splintered rubble)
    for state in range(2):
        pc = PixelCanvas(W, H)
        if state == 0:
            pc.poly([(9, 25), (39, 25), (39, 60), (9, 60)], WOOD_BROWN, grad_dir=(-0.6, -0.6))
            # Inner recessed frame
            pc.rect(13, 29, 35, 56, WOOD_BROWN.shd)
            # Plank seams
            for py in (36, 43, 50):
                pc.line(13, py, 35, py, WOOD_BROWN.deep)
            # Diagonal crossbrace
            pc.capsule(13, 56, 2.2, 35, 29, 2.2, WOOD_BROWN, bias=0.12)
            # Corner nails
            for nx, ny in ((11, 27), (37, 27), (11, 58), (37, 58)):
                pc.set(nx, ny, STEEL_BRIGHT.hi)
        else:
            pc.poly([(8, 52), (24, 47), (39, 53), (38, 60), (10, 60)], WOOD_BROWN)
            pc.capsule(12, 57, 2.0, 28, 48, 1.8, WOOD_BROWN, bias=0.15)
            pc.capsule(24, 58, 1.8, 39, 51, 1.5, WOOD_BROWN.darkened(1))
        pc.apply_outline(OUTLINE_WARM)
        pc.shift_to_ground(60)
        place(5 + state, pc)

    # 7..8: Traffic-cone hazard barrel (intact, toppled smashed)
    for state in range(2):
        pc = PixelCanvas(W, H)
        def barrel_shader(x: int, y: int, u: float, v: float, shade: float) -> Optional[RGBA]:
            if 0.22 < v < 0.38 or 0.56 < v < 0.72:
                return SOLE_WHITE.pick(shade + 0.08, x, y, dither=0.05)
            return CONE_ORANGE.pick(shade, x, y, dither=0.12)
        if state == 0:
            pc.poly([(13, 23), (35, 23), (36, 58), (12, 58)], CONE_ORANGE, shader=barrel_shader)
            pc.ellipse(24, 23, 11.0, 3.2, CONE_ORANGE, bias=0.14)
            pc.rect(10, 56, 38, 60, LEATHER_BLK.mid)
        else:
            pc.poly([(10, 44), (36, 38), (40, 56), (14, 60)], CONE_ORANGE, shader=barrel_shader)
            pc.rect(6, 52, 14, 60, LEATHER_BLK.mid)
        pc.apply_outline(OUTLINE_WARM)
        pc.shift_to_ground(60)
        place(7 + state, pc)

    return sheet


def generate_items() -> Image.Image:
    W, H = 24, 24
    sheet = Image.new("RGBA", (W * 8, H), (0, 0, 0, 0))

    def place(idx: int, pc: PixelCanvas) -> None:
        pc.apply_outline(OUTLINE_DARK)
        sheet.paste(pc.to_image(), (idx * W, 0))

    # 0: Roast Haggis / Chicken platter
    pc = PixelCanvas(W, H)
    pc.ellipse(12, 16, 9.5, 4.0, STEEL_BRIGHT, bias=0.15)
    pc.ellipse(11, 13, 7.0, 4.5, hx("#c96b28") if False else Ramp(hx("#f0a254"), hx("#c46927"), hx("#8c3f14"), hx("#4f1f08")))
    pc.capsule(16, 13, 1.5, 20, 10, 1.2, SOLE_WHITE)
    pc.ellipse(20, 9.5, 1.8, 1.5, SOLE_WHITE)
    place(0, pc)

    # 1: Irn-Bru orange/blue soda can!
    pc = PixelCanvas(W, H)
    pc.rect(7, 5, 17, 19, CONE_ORANGE.mid)
    pc.rect(7, 5, 9, 19, CONE_ORANGE.hi)
    pc.rect(15, 5, 17, 19, CONE_ORANGE.shd)
    # Blue diagonal slash
    pc.poly([(7, 9), (17, 7), (17, 14), (7, 16)], DANNY_BLUE)
    pc.rect(7, 4, 17, 6, STEEL_BRIGHT.hi)
    pc.rect(7, 18, 17, 20, STEEL_BRIGHT.mid)
    pc.line(9, 12, 15, 10, WHITE)
    place(1, pc)

    # 2: Gold NSP Cassette tape
    pc = PixelCanvas(W, H)
    pc.rect(4, 7, 20, 17, DANNY_GOLD.mid)
    pc.rect(5, 8, 19, 11, DANNY_BLUE.mid)
    pc.rect(7, 12, 17, 15, DANNY_GOLD.deep)
    pc.ellipse(9, 13, 1.5, 1.5, SOLE_WHITE, bias=0.4)
    pc.ellipse(15, 13, 1.5, 1.5, SOLE_WHITE, bias=0.4)
    pc.rect(4, 7, 20, 8, DANNY_GOLD.spec or WHITE)
    place(2, pc)

    # 3: Glossy Vinyl Record with star label
    pc = PixelCanvas(W, H)
    pc.ellipse(12, 12, 8.8, 8.8, LEATHER_BLK, bias=-0.05)
    pc.line(6, 8, 10, 11, hx("#6978a8"))
    pc.line(14, 13, 18, 16, hx("#6978a8"))
    pc.ellipse(12, 12, 3.6, 3.6, DANNY_RED)
    draw_star(pc, 12, 12, 2.3, 0.9, DANNY_GOLD.hi, core=WHITE)
    place(3, pc)

    # 4: 1UP Golden Star Heart
    pc = PixelCanvas(W, H)
    pc.ellipse(8.5, 9.5, 4.5, 4.5, DANNY_GOLD, bias=0.14)
    pc.ellipse(15.5, 9.5, 4.5, 4.5, DANNY_GOLD, bias=0.1)
    pc.poly([(4.5, 11), (19.5, 11), (12, 20)], DANNY_GOLD, bias=0.05)
    draw_star(pc, 12, 12, 3.2, 1.2, WHITE, points=4)
    place(4, pc)

    # 5: Traffic Cone Bat (weapon)
    pc = PixelCanvas(W, H)
    pc.capsule(5, 19, 1.6, 11, 13, 2.0, WOOD_BROWN)
    pc.poly([(9, 14), (18, 4), (20, 6), (13, 17)], CONE_ORANGE)
    pc.line(12, 11, 15, 14, WHITE)
    pc.line(15, 8, 18, 10, WHITE)
    place(5, pc)

    # 6: Lead Pipe (weapon)
    pc = PixelCanvas(W, H)
    pc.capsule(4, 19, 2.1, 19, 5, 2.1, STEEL_BRIGHT, bias=0.16)
    pc.ellipse(19, 5, 2.4, 2.4, LEATHER_BLK, bias=-0.4)
    pc.line(5, 17, 17, 5, WHITE)
    place(6, pc)

    # 7: Silver Kunai Knife (weapon)
    pc = PixelCanvas(W, H)
    draw_kunai(pc, 8, 16, -0.78, 14.0, glowing=False)
    place(7, pc)

    return sheet


def generate_fx() -> Image.Image:
    W, H = 48, 48
    sheet = Image.new("RGBA", (W * 6, H * 4), (0, 0, 0, 0))

    def place(idx: int, pc: PixelCanvas) -> None:
        sheet.paste(pc.to_image(), ((idx % 6) * W, (idx // 6) * H))

    # 0..2: Light hit spark
    for i in range(3):
        pc = PixelCanvas(W, H)
        r = 7 + i * 5
        draw_star(pc, 24, 24, r, r * 0.35, hx("#ffcf40") if i < 2 else hx("#ff9922"), core=WHITE, points=6, rot=i * 0.4)
        place(i, pc)

    # 3..6: Heavy POW impact spark
    for i in range(4):
        pc = PixelCanvas(W, H)
        r = 10 + i * 4
        draw_star(pc, 24, 24, r, r * 0.38, hx("#ff331f") if i >= 2 else hx("#ff991a"), core=hx("#ffef70"), points=8, rot=i * 0.25)
        draw_star(pc, 24, 24, r * 0.65, r * 0.25, hx("#fff59e"), core=WHITE, points=8, rot=i * 0.25 + 0.2)
        place(3 + i, pc)

    # 7..10: Ninja smoke puff (cohesive billowing cloud lobes!)
    smoke_r = Ramp(hx("#b5bfe6"), hx("#7780ad"), hx("#474d73"), hx("#262942"))
    for i in range(4):
        pc = PixelCanvas(W, H)
        spread = [2.5, 5.5, 8.5, 11.5][i]
        rad = [8.5, 8.0, 6.8, 4.8][i]
        for k in range(7):
            a = k * (2 * math.pi / 7) + i * 0.45
            pc.ellipse(24 + math.cos(a) * spread, 24 + math.sin(a) * spread * 0.85, rad, rad * 0.88, smoke_r, bias=0.14 - i * 0.14)
        if i < 2:
            pc.ellipse(24, 24, rad * 1.15, rad * 1.0, smoke_r, bias=0.18 - i * 0.12)
        place(7 + i, pc)

    # 11..14: Glam star burst
    for i in range(4):
        pc = PixelCanvas(W, H)
        rad = 8 + i * 4.5
        for k in range(6):
            a = k * (math.pi / 3) + i * 0.35
            sx_, sy_ = 24 + math.cos(a) * rad, 24 + math.sin(a) * rad
            draw_star(pc, sx_, sy_, 6.0 - i * 0.5, 2.5, DANNY_GOLD.hi if k % 2 == 0 else hx("#73f5ff"), core=WHITE, rot=a)
        draw_star(pc, 24, 24, 8 - i, 3.4, hx("#ff66c4"), core=WHITE, points=6, rot=i * 0.4)
        place(11 + i, pc)

    # 15..18: Grump rage fire ring (jagged licking flame tongues!)
    fire_r = Ramp(hx("#fff7a8"), hx("#ff9e2b"), hx("#e82c2c"), hx("#7d0d1d"))
    for i in range(4):
        pc = PixelCanvas(W, H)
        rad = 7.5 + i * 4.2
        for k in range(12):
            a = k * (2 * math.pi / 12) + i * 0.25
            fx_ = 24 + math.cos(a) * rad
            fy_ = 26 + math.sin(a) * rad * 0.68
            fh = (10.0 - i * 1.4) + (3.0 if k % 2 == 0 else 0.0)
            pc.poly([
                (fx_ - 3.8, fy_ + 3.0),
                (fx_ - 1.8, fy_ - fh * 0.45),
                (fx_ + math.sin(k * 1.7 + i) * 2.0, fy_ - fh),
                (fx_ + 2.0, fy_ - fh * 0.35),
                (fx_ + 3.8, fy_ + 3.0),
            ], fire_r, grad_dir=(0.0, 0.9), dither=0.14)
        place(15 + i, pc)

    # 19..20: Death Glare crimson laser beam segment
    for i in range(2):
        pc = PixelCanvas(W, H)
        h_half = 5 if i == 0 else 7
        for y in range(24 - h_half, 25 + h_half):
            d = abs(y - 24)
            if d <= 1:
                col = WHITE
            elif d <= 3:
                col = hx("#ff8095")
            elif d <= 5:
                col = hx("#ff1f3b")
            else:
                col = hx("#8f0d24")
            for x in range(0, W):
                if d == h_half and (x + i * 3) % 2 == 0:
                    continue
                pc.set(x, y, col)
        place(19 + i, pc)

    # 21..23: Tag-Swap warp column
    for i in range(3):
        pc = PixelCanvas(W, H)
        hw = [14, 9, 4][i]
        for y in range(0, H):
            for x in range(24 - hw, 25 + hw):
                d = abs(x - 24)
                if d < max(2, hw * 0.35):
                    pc.set(x, y, WHITE)
                elif d < hw * 0.72:
                    pc.set(x, y, hx("#63f2ff"))
                elif (x + y + i) % 2 == 0:
                    pc.set(x, y, hx("#2e7cff"))
        place(21 + i, pc)

    return sheet


def generate_go_arrow() -> Image.Image:
    W, H = 64, 32
    sheet = Image.new("RGBA", (W * 2, H), (0, 0, 0, 0))
    for i in range(2):
        pc = PixelCanvas(W, H)
        # Frame 0: blazing golden arrow w/ dark GO >>> | Frame 1: fiery crimson arrow w/ gold-white GO >>>
        ramp = DANNY_GOLD if i == 0 else Ramp(hx("#ff7852"), hx("#e8242e"), hx("#a61125"), hx("#5c0816"), hx("#ffd6a3"))
        pc.poly([(4, 9), (38, 9), (38, 3), (60, 16), (38, 29), (38, 23), (4, 23)], ramp, grad_dir=(-0.2, -0.9), dither=0.05)
        go_g = [
            " ###   ###  ",
            "#   # #   # ",
            "#     #   # ",
            "# ### #   # ",
            "#   # #   # ",
            "#   # #   # ",
            " ###   ###  ",
        ]
        txt_col = WHITE if i == 0 else hx("#fff7a8")
        for ry, row in enumerate(go_g):
            for rx, ch in enumerate(row):
                if ch == "#":
                    pc.set(11 + rx + 1, 13 + ry + 1, OUTLINE_DARK)
                    pc.set(11 + rx, 13 + ry, txt_col)
        chev_col = OUTLINE_DARK if i == 0 else hx("#fff7a8")
        for cx_ in (30, 38, 46):
            for k in range(5):
                pc.set(cx_ + k, 12 + k, chev_col)
                pc.set(cx_ + k, 20 - k, chev_col)
                pc.set(cx_ + k + 1, 12 + k, chev_col)
                pc.set(cx_ + k + 1, 20 - k, chev_col)
        pc.apply_outline(OUTLINE_DARK)
        sheet.paste(pc.to_image(), (i * W, 0))
    return sheet


# ---------------------------------------------------------------------------
# Tileable 2.5D Walkable Road Surfaces (128x96 opaque, seamless horizontally!)
# ---------------------------------------------------------------------------

def generate_roads() -> None:
    W, H = 128, 96

    def noise_val(x: int, y: int, seed: int) -> float:
        h = (x * 374761393 + y * 668265263 + seed * 1442695041) & 0xFFFFFFFF
        h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
        return ((h ^ (h >> 16)) & 0xFFFF) / 65535.0

    # 1. Glasgow wet glossy purple/blue cobblestones + organic puddles + sidewalk curb
    img = Image.new("RGBA", (W, H))
    px = img.load()
    curb_hi, curb_mid, curb_shd = hx("#948fc2"), hx("#615d82"), hx("#36324d")
    cob_pal = [hx("#2d2747"), hx("#362f57"), hx("#403766"), hx("#26203d"), hx("#4a4073")]
    mortar = hx("#171329")
    # Two soft organic wet puddles wrapping mod 128
    puddles = [(34.0, 40.0, 18.0, 9.0), (104.0, 74.0, 22.0, 10.5)]
    for y in range(H):
        for x in range(W):
            n = noise_val(x, y, 1)
            if y < 13:
                slab = x // 32
                base = mix(curb_mid, curb_hi, 0.14 if slab % 2 else 0.04)
                if n > 0.86:
                    base = mix(base, curb_hi, 0.25)
                elif n < 0.12:
                    base = mix(base, curb_shd, 0.35)
                if y == 0 or (x % 32) == 0:
                    base = curb_shd
                elif (x % 32) == 1:
                    base = mix(base, curb_hi, 0.3)
                px[x, y] = base
            elif y < 18:
                if y == 13:
                    px[x, y] = curb_hi
                elif (x % 16) in range(10) and y in (14, 15):
                    px[x, y] = hx("#cfab3a") if n > 0.25 else hx("#9e7a24")
                elif y == 17:
                    px[x, y] = mortar
                else:
                    px[x, y] = curb_shd
            else:
                row_h = 6 if y < 50 else (7 if y < 74 else 8)
                ry = (y - 18) // row_h
                in_y = (y - 18) % row_h
                bw = 16
                ox = (ry % 2) * (bw // 2)
                bx = ((x + ox) % W) // bw
                in_x = ((x + ox) % W) % bw
                if in_y == 0 or in_x == 0:
                    col = mortar
                else:
                    hval = (ry * 31 + bx * 17) % len(cob_pal)
                    col = cob_pal[hval]
                    if in_y == 1:
                        col = mix(col, hx("#897ec2"), 0.32)
                    elif in_y == row_h - 1:
                        col = mix(col, mortar, 0.45)
                    if n > 0.88:
                        col = mix(col, hx("#7b72b0"), 0.22)
                    elif n < 0.10:
                        col = mix(col, mortar, 0.25)
                # Multi-lobed puddle specular sheen (seamless mod 128!)
                for pcx, pcy, prx, pry in puddles:
                    dx = min(abs(x - pcx), W - abs(x - pcx))
                    dy = y - pcy
                    wobble = 0.14 * math.sin(dy * 0.4 + pcx) + 0.10 * math.cos(dx * 0.35)
                    d = math.hypot(dx / prx, dy / pry) + wobble
                    if d < 0.92:
                        if in_y == 0 or in_x == 0:
                            col = mix(col, hx("#36457a"), 0.45)
                        elif d < 0.55 and (y + x // 2) % 3 == 0:
                            col = mix(col, hx("#7ce2ff"), 0.48)
                        else:
                            col = mix(col, hx("#b86cff"), 0.28 + BAYER4[y & 3][x & 3] * 0.14)
                px[x, y] = col
    # Manhole cover at x=68, y=58
    for y in range(52, 65):
        for x in range(54, 82):
            d = math.hypot((x - 68) / 12.0, (y - 58) / 5.5)
            if 0.88 <= d <= 1.0:
                px[x % W, y] = hx("#181529")
            elif d < 0.88:
                px[x % W, y] = hx("#4e4e70") if ((x + y) % 3 == 0) else hx("#32324c")
    img.save(os.path.join(ART_DIR, "road-glasgow.png"))

    # 2. Subway platform: retro orange wall strip + safety yellow tactile bumps + warm organic stone tiles
    img2 = Image.new("RGBA", (W, H))
    px2 = img2.load()
    for y in range(H):
        for x in range(W):
            n = noise_val(x, y, 2)
            if y < 6:
                px2[x, y] = hx("#e0622b") if y in (1, 2, 3) else hx("#732c14")
            elif y < 12:
                px2[x, y] = hx("#473d3d") if x % 32 != 0 else hx("#2b2323")
            elif y < 20:
                bump = ((x % 4) in (1, 2)) and ((y - 12) % 4 in (1, 2))
                px2[x, y] = hx("#ffe166") if bump else hx("#c79b22")
                if y == 19:
                    px2[x, y] = hx("#403421")
            else:
                tx = x % 32
                ty = (y - 20) % 16
                tile_id = ((x // 32) + ((y - 20) // 16) * 3) % 3
                base = [hx("#665d5a"), hx("#5c5452"), hx("#706662")][tile_id]
                if tx == 0 or ty == 0:
                    base = hx("#362f2e")
                elif ty == 1:
                    base = mix(base, hx("#a39791"), 0.25)
                elif n > 0.86:
                    base = mix(base, hx("#8a7e78"), 0.22)
                elif n < 0.14:
                    base = mix(base, hx("#3d3635"), 0.32)
                # Smooth Bayer-dithered overhead warm light pools
                pool = math.cos((x / W) * 2 * math.pi * 2) * 0.5 + 0.5
                vy = 1.0 - abs((y - 54) / 36.0)
                lit = pool * max(0.0, vy) + BAYER4[y & 3][x & 3] * 0.12
                if lit > 0.55 and tx != 0 and ty != 0:
                    base = mix(base, hx("#ffc891"), 0.16)
                px2[x, y] = base
    img2.save(os.path.join(ART_DIR, "road-subway.png"))

    # 3. Docks: steel girder hazard curb + organic concrete slabs + timber planks w/ wood grain + rift pool
    img3 = Image.new("RGBA", (W, H))
    px3 = img3.load()
    for y in range(H):
        for x in range(W):
            n = noise_val(x, y, 3)
            if y < 6:
                px3[x, y] = hx("#566580") if y < 3 else hx("#2f384a")
                if (x % 16) == 8 and y in (2, 3):
                    px3[x, y] = hx("#9eb0cf")
            elif y < 14:
                stripe = ((x + y) // 8) % 2 == 0
                px3[x, y] = hx("#ebd036") if stripe else hx("#1d1e2b")
            elif y < 16:
                px3[x, y] = hx("#131521")
            elif y < 56:
                joint = (x % 32 == 0) or (y == 36)
                if joint:
                    base = hx("#1b2130")
                else:
                    base = hx("#39445c")
                    if y == 17 or y == 37:
                        base = mix(base, hx("#697894"), 0.25)
                    elif n > 0.85:
                        base = mix(base, hx("#536280"), 0.28)
                    elif n < 0.12:
                        base = mix(base, hx("#222838"), 0.35)
                if (x % 32 in (4, 28)) and (y in (20, 52)):
                    base = hx("#8698b8")
                # Organic glowing purple rift sheen pool (wrapping mod 128!)
                dx = min(abs(x - 64.0), W - abs(x - 64.0))
                dy = y - 40.0
                d = math.hypot(dx / 28.0, dy / 11.0) + 0.12 * math.sin(x * 0.22)
                if d < 0.90 and not joint:
                    if d + BAYER4[y & 3][x & 3] * 0.16 < 0.55:
                        base = mix(base, hx("#c270ff"), 0.36)
                    else:
                        base = mix(base, hx("#863bcc"), 0.24)
                px3[x, y] = base
            else:
                py_ = (y - 56) % 10
                plank = (y - 56) // 10
                ox = (plank % 2) * 32
                px_ = (x + ox) % 64
                if py_ == 0 or px_ == 0:
                    px3[x, y] = hx("#141521")
                else:
                    col = [hx("#473b44"), hx("#3d333b"), hx("#4f424c")][(plank + ((x + ox) // 64)) % 3]
                    if py_ == 1:
                        col = mix(col, hx("#7d6b78"), 0.28)
                    elif py_ in (3, 6) and n > 0.32:
                        # Horizontal wood grain streak
                        col = mix(col, hx("#292129"), 0.25)
                    elif n < 0.08:
                        col = mix(col, hx("#292129"), 0.3)
                    if px_ in (3, 60) and py_ in (3, 7):
                        col = hx("#8393b0")
                    px3[x, y] = col
    img3.save(os.path.join(ART_DIR, "road-docks.png"))


# ---------------------------------------------------------------------------
# Crisp 8x8 Arcade BitmapFont (AngelCode BMFont XML)
# ---------------------------------------------------------------------------

GLYPHS_7X7: Dict[int, List[str]] = {
    32: ["       "] * 7,  # space
    33: ["  ##   ", "  ##   ", "  ##   ", "  ##   ", "       ", "  ##   ", "  ##   "],  # !
    34: [" ## ## ", " ## ## ", "  #  # ", "       ", "       ", "       ", "       "],  # "
    35: [" ## ## ", "#######", " ## ## ", " ## ## ", "#######", " ## ## ", "       "],  # #
    36: ["  ###  ", " ######", "## #   ", " ##### ", "   # ##", "###### ", "  ###  "],  # $
    37: ["##   ##", "##  ## ", "   ##  ", "  ##   ", " ##    ", "##  ## ", "##   ##"],  # %
    38: [" ####  ", "##  ## ", " ####  ", "### ## ", "##  ## ", "##  ## ", " ### ##"],  # &
    39: ["  ##   ", "  ##   ", " ##    ", "       ", "       ", "       ", "       "],  # '
    40: ["   ##  ", "  ##   ", " ##    ", " ##    ", " ##    ", "  ##   ", "   ##  "],  # (
    41: ["  ##   ", "   ##  ", "    ## ", "    ## ", "    ## ", "   ##  ", "  ##   "],  # )
    42: ["       ", "## # ##", " ##### ", "  ###  ", " ##### ", "## # ##", "       "],  # *
    43: ["       ", "  ##   ", "  ##   ", "###### ", "  ##   ", "  ##   ", "       "],  # +
    44: ["       ", "       ", "       ", "       ", "  ##   ", "  ##   ", " ##    "],  # ,
    45: ["       ", "       ", "       ", "###### ", "       ", "       ", "       "],  # -
    46: ["       ", "       ", "       ", "       ", "       ", "  ##   ", "  ##   "],  # .
    47: ["     ##", "    ## ", "   ##  ", "  ##   ", " ##    ", "##     ", "       "],  # /
    48: [" ##### ", "##   ##", "##  ###", "## ####", "###  ##", "##   ##", " ##### "],  # 0
    49: ["  ###  ", " ####  ", "  ###  ", "  ###  ", "  ###  ", "  ###  ", "#######"],  # 1
    50: [" ##### ", "##   ##", "    ## ", "  ###  ", " ##    ", "##   ##", "#######"],  # 2
    51: ["###### ", "    ## ", "  ###  ", "    ## ", "     ##", "##   ##", " ##### "],  # 3
    52: ["   ### ", "  #### ", " ## ## ", "##  ## ", "#######", "    ## ", "    ## "],  # 4
    53: ["#######", "##     ", "###### ", "     ##", "     ##", "##   ##", " ##### "],  # 5
    54: [" ##### ", "##     ", "###### ", "##   ##", "##   ##", "##   ##", " ##### "],  # 6
    55: ["#######", "##   ##", "    ## ", "   ##  ", "  ##   ", "  ##   ", "  ##   "],  # 7
    56: [" ##### ", "##   ##", "##   ##", " ##### ", "##   ##", "##   ##", " ##### "],  # 8
    57: [" ##### ", "##   ##", "##   ##", " ######", "     ##", "##   ##", " ##### "],  # 9
    58: ["       ", "  ##   ", "  ##   ", "       ", "  ##   ", "  ##   ", "       "],  # :
    59: ["       ", "  ##   ", "  ##   ", "       ", "  ##   ", "  ##   ", " ##    "],  # ;
    60: ["    ## ", "  ###  ", " ##    ", "##     ", " ##    ", "  ###  ", "    ## "],  # <
    61: ["       ", "       ", "###### ", "       ", "###### ", "       ", "       "],  # =
    62: [" ##    ", "  ###  ", "    ## ", "     ##", "    ## ", "  ###  ", " ##    "],  # >
    63: [" ##### ", "##   ##", "    ## ", "  ###  ", "  ##   ", "       ", "  ##   "],  # ?
    64: [" ##### ", "##   ##", "## ####", "## # ##", "## ####", "##     ", " ##### "],  # @
    65: [" ##### ", "##   ##", "##   ##", "#######", "##   ##", "##   ##", "##   ##"],  # A
    66: ["###### ", "##   ##", "##   ##", "###### ", "##   ##", "##   ##", "###### "],  # B
    67: [" ##### ", "##   ##", "##     ", "##     ", "##     ", "##   ##", " ##### "],  # C
    68: ["###### ", "##   ##", "##   ##", "##   ##", "##   ##", "##   ##", "###### "],  # D
    69: ["#######", "##     ", "##     ", "###### ", "##     ", "##     ", "#######"],  # E
    70: ["#######", "##     ", "##     ", "###### ", "##     ", "##     ", "##     "],  # F
    71: [" ##### ", "##   ##", "##     ", "##  ###", "##   ##", "##   ##", " ##### "],  # G
    72: ["##   ##", "##   ##", "##   ##", "#######", "##   ##", "##   ##", "##   ##"],  # H
    73: ["###### ", "  ##   ", "  ##   ", "  ##   ", "  ##   ", "  ##   ", "###### "],  # I
    74: ["    ###", "     ##", "     ##", "     ##", "##   ##", "##   ##", " ##### "],  # J
    75: ["##   ##", "##  ## ", "## ##  ", "####   ", "## ##  ", "##  ## ", "##   ##"],  # K
    76: ["##     ", "##     ", "##     ", "##     ", "##     ", "##     ", "#######"],  # L
    77: ["##   ##", "### ###", "#######", "### ###", "##   ##", "##   ##", "##   ##"],  # M
    78: ["##   ##", "###  ##", "#### ##", "## ####", "##  ###", "##   ##", "##   ##"],  # N
    79: [" ##### ", "##   ##", "##   ##", "##   ##", "##   ##", "##   ##", " ##### "],  # O
    80: ["###### ", "##   ##", "##   ##", "###### ", "##     ", "##     ", "##     "],  # P
    81: [" ##### ", "##   ##", "##   ##", "##   ##", "## ####", "##  ## ", " ### ##"],  # Q
    82: ["###### ", "##   ##", "##   ##", "###### ", "##  ## ", "##   ##", "##   ##"],  # R
    83: [" ######", "##     ", "##     ", " ##### ", "     ##", "     ##", "###### "],  # S
    84: ["#######", "  ##   ", "  ##   ", "  ##   ", "  ##   ", "  ##   ", "  ##   "],  # T
    85: ["##   ##", "##   ##", "##   ##", "##   ##", "##   ##", "##   ##", " ##### "],  # U
    86: ["##   ##", "##   ##", "##   ##", "##   ##", " ## ## ", "  ###  ", "   #   "],  # V
    87: ["##   ##", "##   ##", "##   ##", "### ###", "#######", "### ###", "##   ##"],  # W
    88: ["##   ##", "##   ##", " ## ## ", "  ###  ", " ## ## ", "##   ##", "##   ##"],  # X
    89: ["##   ##", "##   ##", " ## ## ", "  ###  ", "   ##  ", "   ##  ", "   ##  "],  # Y
    90: ["#######", "     ##", "    ## ", "   ##  ", "  ##   ", " ##    ", "#######"],  # Z
    91: [" ##### ", " ##    ", " ##    ", " ##    ", " ##    ", " ##    ", " ##### "],  # [
    92: ["##     ", " ##    ", "  ##   ", "   ##  ", "    ## ", "     ##", "       "],  # \
    93: [" ##### ", "    ## ", "    ## ", "    ## ", "    ## ", "    ## ", " ##### "],  # ]
    94: ["  ##   ", " ####  ", "##  ## ", "       ", "       ", "       ", "       "],  # ^
    95: ["       ", "       ", "       ", "       ", "       ", "       ", "#######"],  # _
}


def generate_font() -> None:
    CELL = 10
    COLS, ROWS = 16, 4  # 64 slots covers ASCII 32..95
    atlas = Image.new("RGBA", (COLS * CELL, ROWS * CELL), (0, 0, 0, 0))
    px = atlas.load()
    shadow = hx("#0c0b16")
    fg = WHITE

    char_meta: Dict[int, Tuple[int, int, int, int, int]] = {}
    for code in range(32, 96):
        idx = code - 32
        gx = (idx % COLS) * CELL
        gy = (idx // COLS) * CELL
        grid = GLYPHS_7X7[code]
        # Draw baked 1px dark drop shadow at (+1, +1) first, then crisp pure white foreground!
        for ry, row in enumerate(grid):
            for rx, ch in enumerate(row):
                if ch == "#":
                    px[gx + rx + 1, gy + ry + 1] = shadow
        for ry, row in enumerate(grid):
            for rx, ch in enumerate(row):
                if ch == "#":
                    px[gx + rx, gy + ry] = fg
        if code == 32:
            xadv = 6
        elif code in (33, 39, 44, 46, 58, 59):
            xadv = 6
        elif code in (73, 40, 41, 91, 93):
            xadv = 7
        else:
            xadv = 8
        char_meta[code] = (gx, gy, 9, 9, xadv)

    atlas.save(os.path.join(FONT_DIR, "arcade-font.png"))

    lines = [
        '<?xml version="1.0"?>',
        "<font>",
        '  <info face="ArcadeGenesis" size="8" bold="1" italic="0" charset="" unicode="1" stretchH="100" smooth="0" aa="1" padding="0,0,0,0" spacing="0,0" outline="0"/>',
        f'  <common lineHeight="10" base="8" scaleW="{COLS * CELL}" scaleH="{ROWS * CELL}" pages="1" packed="0" alphaChnl="0" redChnl="4" greenChnl="4" blueChnl="4"/>',
        "  <pages>",
        '    <page id="0" file="arcade-font.png" />',
        "  </pages>",
    ]
    all_codes = list(range(32, 96)) + list(range(97, 123))
    lines.append(f'  <chars count="{len(all_codes)}">')
    for code in all_codes:
        src = code - 32 if 97 <= code <= 122 else code
        x, y, w, h, xadv = char_meta[src]
        lines.append(
            f'    <char id="{code}" x="{x}" y="{y}" width="{w}" height="{h}" xoffset="0" yoffset="1" xadvance="{xadv}" page="0" chnl="15" />'
        )
    lines.append("  </chars>")
    lines.append("</font>")

    with open(os.path.join(FONT_DIR, "arcade-font.xml"), "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")


# ---------------------------------------------------------------------------
# Sheet Export
# ---------------------------------------------------------------------------

def save_hero_sheet(hero_id: str, out_name: str) -> None:
    poses = build_hero_poses(hero_id)
    cols, rows, cw, ch = 8, 7, 64, 64
    sheet = Image.new("RGBA", (cols * cw, rows * ch), (0, 0, 0, 0))
    for i, p in enumerate(poses):
        pc = draw_hero_frame(hero_id, p)
        sheet.paste(pc.to_image(), ((i % cols) * cw, (i // cols) * ch))
    path = os.path.join(SPRITE_DIR, out_name)
    sheet.save(path)


def save_enemy_sheet(archetype: str, out_name: str, cols: int, rows: int, cw: int, ch: int) -> None:
    poses = build_enemy_poses(archetype)
    sheet = Image.new("RGBA", (cols * cw, rows * ch), (0, 0, 0, 0))
    for i, p in enumerate(poses):
        pc = draw_enemy_frame(archetype, p)
        sheet.paste(pc.to_image(), ((i % cols) * cw, (i // cols) * ch))
    path = os.path.join(SPRITE_DIR, out_name)
    sheet.save(path)


def main() -> None:
    os.makedirs(SPRITE_DIR, exist_ok=True)
    os.makedirs(ART_DIR, exist_ok=True)
    os.makedirs(FONT_DIR, exist_ok=True)

    print("Generating hero sprite sheets...")
    save_hero_sheet("danny", "hero-danny.png")
    save_hero_sheet("brian", "hero-brian.png")
    save_hero_sheet("arin", "hero-arin.png")

    print("Generating Glasgow enemy & boss sprite sheets...")
    save_enemy_sheet("ned", "enemy-ned.png", 8, 3, 64, 64)
    save_enemy_sheet("bruiser", "enemy-bruiser.png", 8, 3, 64, 64)
    save_enemy_sheet("goblin", "enemy-goblin.png", 8, 3, 64, 64)
    save_enemy_sheet("witch", "enemy-witch.png", 8, 3, 64, 64)
    save_enemy_sheet("rab", "enemy-rab.png", 8, 3, 72, 72)
    save_enemy_sheet("conehead", "boss-conehead.png", 7, 4, 84, 84)

    print("Generating props, items, fx, and GO arrow...")
    generate_props().save(os.path.join(SPRITE_DIR, "props.png"))
    generate_items().save(os.path.join(SPRITE_DIR, "items.png"))
    generate_fx().save(os.path.join(SPRITE_DIR, "fx.png"))
    generate_go_arrow().save(os.path.join(SPRITE_DIR, "go-arrow.png"))

    print("Generating seamless 2.5D road tiles...")
    generate_roads()

    print("Generating arcade BMFont...")
    generate_font()

    print("Done! Verifying generated assets...")
    for d in (SPRITE_DIR, ART_DIR, FONT_DIR):
        for fn in sorted(os.listdir(d)):
            fp = os.path.join(d, fn)
            if fn.endswith(".png"):
                im = Image.open(fp)
                print(f"  {os.path.relpath(fp, ROOT):42s} {im.size[0]}x{im.size[1]} {im.mode}")
            else:
                print(f"  {os.path.relpath(fp, ROOT):42s} ({os.path.getsize(fp)} bytes)")


if __name__ == "__main__":
    main()
