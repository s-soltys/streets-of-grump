import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, STAGE_DEPTHS } from '../config/display';
import { visualFlags, type VisualFlagVariant } from './VisualFlags';

/**
 * Race edge framing prototype (visual flag `raceSpeedFraming`).
 *
 * Adds speed framing and horizon depth to the two race maps while keeping
 * every driving lane clear:
 *  - Rift Highway (horizontal): only draws in the sky band (y < 198) and on
 *    the guardrails / bottom edge (y >= 352).
 *  - Spire Ascent (vertical): only draws on the outer flanks (x < 80 and
 *    x > 400) and on the two lane-edge rails.
 *
 * Variants:
 *  - edge_pylons: fast bridge pylons / gothic buttresses along the edges.
 *  - full_horizon: edge_pylons plus horizon glow, a mid skyline layer,
 *    storm lightning flashes and travelling rail sheen.
 *
 * Nothing is created while the flag is 'off'. Every object is owned by the
 * controller and destroyed by destroy().
 */

export type RaceSpeedFramingMode = VisualFlagVariant<'raceSpeedFraming'>;
export type RaceFramingLayout = 'horizontal' | 'vertical';

const H_PYLON_PERIOD = 168;
const H_POST_PERIOD = 56;
const H_SKYLINE_W = 480;
const H_RAIL_TOP_Y = 198;
const H_RAIL_BOTTOM_Y = 354;
const H_SKY_TOP_Y = 54;

const V_TOP_Y = 54;
const V_BUTTRESS_PERIOD = 216;
const V_LEFT_EDGE = 80;
const V_RIGHT_EDGE = 400;

interface Glint {
  core: Phaser.GameObjects.Rectangle;
  halo: Phaser.GameObjects.Rectangle;
  speedMult: number;
}

function mixColor(a: number, b: number, t: number): number {
  const k = t < 0 ? 0 : t > 1 ? 1 : t;
  const ar = (a >> 16) & 0xff;
  const ag = (a >> 8) & 0xff;
  const ab = a & 0xff;
  const r = Math.round(ar + (((b >> 16) & 0xff) - ar) * k);
  const g = Math.round(ag + (((b >> 8) & 0xff) - ag) * k);
  const bl = Math.round(ab + ((b & 0xff) - ab) * k);
  return (r << 16) | (g << 8) | bl;
}

/** Small deterministic PRNG so the generated skyline looks the same every run. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function readRaceSpeedFramingMode(): RaceSpeedFramingMode {
  return visualFlags.get('raceSpeedFraming');
}

export class RaceSpeedFraming {
  private readonly objects: Phaser.GameObjects.GameObject[] = [];
  private readonly glints: Glint[] = [];
  private scrollG: Phaser.GameObjects.Graphics | null = null;
  private nearG: Phaser.GameObjects.Graphics | null = null;
  private skylineG: Phaser.GameObjects.Graphics | null = null;
  private glowBands: Phaser.GameObjects.Rectangle[] = [];
  private flashRects: Phaser.GameObjects.Rectangle[] = [];
  private boltG: Phaser.GameObjects.Graphics | null = null;
  private lastGlowColor = -1;
  private timeSec = 0;
  private nextStrikeSec = 2.4;
  private strikeAgeMs = -1;
  private destroyed = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly layout: RaceFramingLayout,
    public readonly mode: RaceSpeedFramingMode
  ) {
    if (mode === 'off') return;
    if (layout === 'horizontal') {
      this.buildHorizontal(mode === 'full_horizon');
    } else {
      this.buildVertical(mode === 'full_horizon');
    }
  }

  private track<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.objects.push(obj);
    return obj;
  }

  // ==================== RIFT HIGHWAY (HORIZONTAL) ====================

  private buildHorizontal(full: boolean): void {
    const scene = this.scene;

    if (full) {
      // Horizon glow: stepped bands rising off the skyline (crisp, no gradient smear)
      const bandCount = 6;
      for (let i = 0; i < bandCount; i++) {
        const h = 8;
        const y = H_RAIL_TOP_Y - (bandCount - i) * h;
        const band = this.track(
          scene.add
            .rectangle(GAME_WIDTH * 0.5, y + h * 0.5, GAME_WIDTH, h, 0x48e0f0, 0.03 + i * 0.03)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(STAGE_DEPTHS.FAR_LANDMARK + 3)
        );
        this.glowBands.push(band);
      }

      // Mid-distance skyline silhouette between the far art and the bridge
      const sky = this.track(scene.add.graphics().setDepth(STAGE_DEPTHS.MID_DYNAMIC));
      this.drawHorizontalSkyline(sky);
      this.skylineG = sky;

      // Storm bolt (behind the far skyline art) and sky flash (sky band only)
      this.boltG = this.track(
        scene.add.graphics().setDepth(STAGE_DEPTHS.FAR_LANDMARK - 1).setBlendMode(Phaser.BlendModes.ADD)
      );
      const flash = this.track(
        scene.add
          .rectangle(GAME_WIDTH * 0.5, (H_SKY_TOP_Y + H_RAIL_TOP_Y) * 0.5, GAME_WIDTH, H_RAIL_TOP_Y - H_SKY_TOP_Y, 0xd8c8ff, 0)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(STAGE_DEPTHS.MIDGROUND + 1)
      );
      this.flashRects.push(flash);
    }

    // Bridge pylons + sagging suspension cables standing on the far rail
    const pylons = this.track(scene.add.graphics().setDepth(STAGE_DEPTHS.ROAD_FX + 2));
    this.drawHorizontalPylons(pylons);
    this.scrollG = pylons;

    // Near-edge posts whipping past along the bottom edge (y >= 352 only)
    const posts = this.track(scene.add.graphics().setDepth(STAGE_DEPTHS.FOREGROUND));
    for (let x = 0; x < GAME_WIDTH + H_POST_PERIOD * 2; x += H_POST_PERIOD) {
      posts.fillStyle(0x05060e, 1);
      posts.fillRect(x, 352, 6, 8);
      posts.fillStyle(0x48e0f0, 0.95);
      posts.fillRect(x, 352, 6, 1);
      posts.fillStyle(0xffcf44, 0.9);
      posts.fillRect(x + 2, 355, 2, 2);
    }
    posts.fillStyle(0x05060e, 1);
    posts.fillRect(0, 358, GAME_WIDTH + H_POST_PERIOD * 2, 2);
    this.nearG = posts;

    if (full) {
      // Light sheen travelling along both guardrails
      for (let i = 0; i < 6; i++) {
        const top = i % 2 === 0;
        const y = top ? H_RAIL_TOP_Y : H_RAIL_BOTTOM_Y;
        const x = (i * 97) % GAME_WIDTH;
        const halo = this.track(
          scene.add
            .rectangle(x, y, 30, 3, top ? 0x48e0f0 : 0xc084fc, 0.4)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(STAGE_DEPTHS.ROAD_FX + 1)
        );
        const core = this.track(
          scene.add
            .rectangle(x, y, 10, 1, 0xffffff, 0.85)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(STAGE_DEPTHS.ROAD_FX + 1)
        );
        this.glints.push({ core, halo, speedMult: 1.0 + (i % 3) * 0.12 });
      }
    }
  }

  private drawHorizontalPylons(g: Phaser.GameObjects.Graphics): void {
    const topY = 92;
    for (let x0 = 0; x0 < GAME_WIDTH + H_PYLON_PERIOD * 2; x0 += H_PYLON_PERIOD) {
      // Sagging cable to the next pylon, with vertical hangers down to the rail
      const span = H_PYLON_PERIOD;
      for (let dx = 0; dx <= span; dx += 2) {
        const t = dx / span;
        const sag = Math.round(topY + 2 + 58 * 4 * t * (1 - t));
        g.fillStyle(0x0a0c1c, 0.95);
        g.fillRect(x0 + dx, sag, 2, 2);
        g.fillStyle(0xc084fc, 0.55);
        g.fillRect(x0 + dx, sag + 2, 2, 1);
        if (dx > 8 && dx < span - 8 && dx % 18 === 0) {
          g.fillStyle(0x1c2244, 0.5);
          g.fillRect(x0 + dx, sag + 3, 1, H_RAIL_TOP_Y - sag - 3);
        }
      }
      // Pylon column
      g.fillStyle(0x0a0c1c, 1);
      g.fillRect(x0 - 5, topY, 10, H_RAIL_TOP_Y - topY);
      g.fillStyle(0x1c2244, 1);
      g.fillRect(x0 - 5, topY, 3, H_RAIL_TOP_Y - topY);
      g.fillStyle(0x48e0f0, 0.9);
      g.fillRect(x0 + 2, topY + 8, 1, H_RAIL_TOP_Y - topY - 12);
      // Cross bracing
      g.fillStyle(0x0a0c1c, 1);
      g.fillRect(x0 - 8, topY + 34, 16, 3);
      g.fillRect(x0 - 8, topY + 70, 16, 3);
      // Cap + red beacon
      g.fillRect(x0 - 8, topY - 4, 16, 5);
      g.fillStyle(0xe63946, 1);
      g.fillRect(x0 - 1, topY - 7, 2, 3);
      // Base flare where the pylon meets the rail
      g.fillStyle(0x48e0f0, 0.55);
      g.fillRect(x0 - 8, H_RAIL_TOP_Y - 3, 16, 2);
    }
  }

  private drawHorizontalSkyline(g: Phaser.GameObjects.Graphics): void {
    const rnd = seeded(0x5106);
    const towers: { x: number; w: number; h: number; win: number }[] = [];
    let x = 0;
    while (x < H_SKYLINE_W) {
      const w = 14 + Math.floor(rnd() * 22);
      const h = 10 + Math.floor(rnd() * 28);
      towers.push({ x, w, h, win: Math.floor(rnd() * 1000) });
      x += w + Math.floor(rnd() * 6);
    }
    for (let copy = 0; copy < 2; copy++) {
      const ox = copy * H_SKYLINE_W;
      for (let i = 0; i < towers.length; i++) {
        const t = towers[i];
        const top = H_RAIL_TOP_Y - t.h;
        g.fillStyle(0x0c0e22, 0.94);
        g.fillRect(ox + t.x, top, t.w, t.h);
        g.fillStyle(0x2b2160, 1);
        g.fillRect(ox + t.x, top, t.w, 1);
        if (t.h > 24 && t.w > 18) {
          g.fillStyle(0x0c0e22, 0.94);
          g.fillRect(ox + t.x + Math.floor(t.w / 2) - 1, top - 6, 2, 6);
          g.fillStyle(0xe63946, 0.9);
          g.fillRect(ox + t.x + Math.floor(t.w / 2) - 1, top - 7, 2, 1);
        }
        const wr = seeded(t.win + 17);
        for (let wy = top + 4; wy < H_RAIL_TOP_Y - 4; wy += 5) {
          for (let wx = ox + t.x + 3; wx < ox + t.x + t.w - 3; wx += 4) {
            const roll = wr();
            if (roll < 0.16) {
              g.fillStyle(roll < 0.08 ? 0xffcf44 : 0x48e0f0, 0.7);
              g.fillRect(wx, wy, 2, 1);
            }
          }
        }
      }
    }
  }

  // ==================== SPIRE ASCENT (VERTICAL) ====================

  private buildVertical(full: boolean): void {
    const scene = this.scene;

    if (full) {
      // Glow from the top of the shaft, flanks only
      const bandCount = 6;
      for (let side = 0; side < 2; side++) {
        const cx = side === 0 ? V_LEFT_EDGE * 0.5 : (V_RIGHT_EDGE + GAME_WIDTH) * 0.5;
        const w = side === 0 ? V_LEFT_EDGE : GAME_WIDTH - V_RIGHT_EDGE;
        for (let i = 0; i < bandCount; i++) {
          const h = 14;
          const y = V_TOP_Y + i * h;
          const band = this.track(
            scene.add
              .rectangle(cx, y + h * 0.5, w, h, 0xa855f7, 0.2 - i * 0.032)
              .setBlendMode(Phaser.BlendModes.ADD)
              .setDepth(STAGE_DEPTHS.ROAD_FX + 4.5)
          );
          this.glowBands.push(band);
        }
      }

      // Storm flashes light the flanks behind the passing buttresses
      for (let side = 0; side < 2; side++) {
        const cx = side === 0 ? V_LEFT_EDGE * 0.5 : (V_RIGHT_EDGE + GAME_WIDTH) * 0.5;
        const w = side === 0 ? V_LEFT_EDGE : GAME_WIDTH - V_RIGHT_EDGE;
        const flash = this.track(
          scene.add
            .rectangle(cx, (V_TOP_Y + GAME_HEIGHT) * 0.5, w, GAME_HEIGHT - V_TOP_Y, 0xd8c8ff, 0)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(STAGE_DEPTHS.ROAD_FX + 4.6)
        );
        this.flashRects.push(flash);
      }
      this.boltG = this.track(
        scene.add.graphics().setDepth(STAGE_DEPTHS.ROAD_FX + 4.7).setBlendMode(Phaser.BlendModes.ADD)
      );

      // Sheen running down both lane-edge rails
      for (let i = 0; i < 6; i++) {
        const left = i % 2 === 0;
        const x = left ? V_LEFT_EDGE : V_RIGHT_EDGE;
        const y = V_TOP_Y + ((i * 113) % (GAME_HEIGHT - V_TOP_Y));
        const halo = this.track(
          scene.add
            .rectangle(x, y, 3, 30, 0x48e0f0, 0.4)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(STAGE_DEPTHS.ROAD_FX + 1)
        );
        const core = this.track(
          scene.add
            .rectangle(x, y, 1, 10, 0xffffff, 0.85)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(STAGE_DEPTHS.ROAD_FX + 1)
        );
        this.glints.push({ core, halo, speedMult: 1.0 + (i % 3) * 0.12 });
      }
    }

    // Foreground gothic buttresses rushing past on the outer flanks
    const g = this.track(scene.add.graphics().setDepth(STAGE_DEPTHS.FOREGROUND));
    this.drawVerticalButtresses(g);
    this.scrollG = g;
  }

  private drawVerticalButtresses(g: Phaser.GameObjects.Graphics): void {
    const P = V_BUTTRESS_PERIOD;
    for (let side = 0; side < 2; side++) {
      const flip = side === 1;
      const offset = flip ? Math.round(P * 0.5) : 0;
      const X = (x: number) => (flip ? GAME_WIDTH - x : x);
      const rect = (x: number, y: number, w: number, h: number) => {
        g.fillRect(flip ? GAME_WIDTH - x - w : x, y, w, h);
      };
      for (let y0 = V_TOP_Y - P * 2 + offset; y0 < GAME_HEIGHT + P; y0 += P) {
        // Pier with pointed cap
        g.fillStyle(0x070512, 1);
        rect(0, y0, 24, 96);
        g.fillTriangle(X(0), y0, X(24), y0, X(12), y0 - 18);
        // Flying arm reaching toward the lane edge (stays at x <= 60)
        g.fillTriangle(X(24), y0 + 22, X(56), y0 + 54, X(56), y0 + 66);
        g.fillTriangle(X(24), y0 + 22, X(56), y0 + 66, X(24), y0 + 40);
        // Pinnacle at the end of the arm
        rect(50, y0 + 44, 10, 44);
        g.fillTriangle(X(50), y0 + 44, X(60), y0 + 44, X(55), y0 + 32);
        // Rim light on the inner edges
        g.fillStyle(0x48e0f0, 0.75);
        rect(23, y0 + 2, 1, 18);
        rect(23, y0 + 42, 1, 54);
        rect(59, y0 + 46, 1, 40);
        for (let s = 0; s < 32; s += 2) {
          rect(24 + s, y0 + 22 + s, 2, 1);
        }
        // Rune slits
        g.fillStyle(0xc084fc, 0.95);
        rect(10, y0 + 30, 3, 10);
        g.fillStyle(0xffcf44, 0.9);
        rect(10, y0 + 62, 3, 4);
        rect(54, y0 + 60, 2, 6);
      }
    }
  }

  // ==================== SHARED STORM ====================

  private strike(): void {
    const g = this.boltG;
    if (!g) return;
    g.clear();
    const horizontal = this.layout === 'horizontal';
    let minX: number;
    let maxX: number;
    let x: number;
    let y: number;
    let endY: number;
    if (horizontal) {
      minX = 16;
      maxX = GAME_WIDTH - 16;
      x = minX + Math.random() * (maxX - minX);
      y = 64;
      endY = 128 + Math.random() * 46;
    } else {
      const left = Math.random() < 0.5;
      minX = left ? 6 : V_RIGHT_EDGE + 6;
      maxX = left ? V_LEFT_EDGE - 6 : GAME_WIDTH - 6;
      x = minX + Math.random() * (maxX - minX);
      y = V_TOP_Y + 6;
      endY = 170 + Math.random() * 140;
    }
    const pts: { x: number; y: number }[] = [{ x, y }];
    while (y < endY) {
      y += 7 + Math.random() * 9;
      x = Math.max(minX, Math.min(maxX, x + (Math.random() - 0.5) * 16));
      pts.push({ x, y });
    }
    const drawPath = (path: { x: number; y: number }[], width: number, color: number, alpha: number) => {
      g.lineStyle(width, color, alpha);
      g.beginPath();
      g.moveTo(Math.round(path[0].x), Math.round(path[0].y));
      for (let i = 1; i < path.length; i++) {
        g.lineTo(Math.round(path[i].x), Math.round(path[i].y));
      }
      g.strokePath();
    };
    drawPath(pts, 4, 0x7c3aed, 0.45);
    drawPath(pts, 1, 0xffffff, 1);
    // One short branch
    const from = pts[Math.min(pts.length - 1, 1 + Math.floor(Math.random() * Math.max(1, pts.length - 2)))];
    const dir = Math.random() < 0.5 ? -1 : 1;
    const branch = [{ x: from.x, y: from.y }];
    let bx = from.x;
    let by = from.y;
    for (let i = 0; i < 3; i++) {
      bx = Math.max(minX, Math.min(maxX, bx + dir * (5 + Math.random() * 8)));
      by += 5 + Math.random() * 6;
      branch.push({ x: bx, y: by });
    }
    drawPath(branch, 3, 0x7c3aed, 0.35);
    drawPath(branch, 1, 0xd8c8ff, 0.9);
    this.strikeAgeMs = 0;
  }

  private updateStorm(dtMs: number): void {
    if (!this.boltG) return;
    if (this.timeSec >= this.nextStrikeSec) {
      this.strike();
      this.nextStrikeSec = this.timeSec + 1.7 + Math.random() * 1.6;
    }
    if (this.strikeAgeMs < 0) return;
    this.strikeAgeMs += dtMs;
    const a = this.strikeAgeMs;
    // Double-flicker envelope: flash, dip, flash, fade
    let level: number;
    if (a < 60) level = 1;
    else if (a < 110) level = 0.25;
    else if (a < 170) level = 0.8;
    else if (a < 460) level = 0.8 * (1 - (a - 170) / 290);
    else level = 0;
    const peak = this.layout === 'horizontal' ? 0.3 : 0.34;
    for (let i = 0; i < this.flashRects.length; i++) {
      this.flashRects[i].setFillStyle(0xd8c8ff, peak * level);
    }
    this.boltG.setAlpha(a < 60 || (a >= 110 && a < 260) ? 1 : a < 110 ? 0.35 : Math.max(0, 1 - (a - 260) / 160));
    if (level <= 0) {
      this.strikeAgeMs = -1;
      this.boltG.clear();
    }
  }

  // ==================== UPDATE / DISPOSE ====================

  /**
   * @param speedPx road scroll speed in px/s
   * @param crossfade 0..1 horizon crossfade (Rift Highway only)
   */
  public update(dtSec: number, speedPx: number, crossfade = 0): void {
    if (this.destroyed || this.mode === 'off') return;
    this.timeSec += dtSec;

    if (this.layout === 'horizontal') {
      if (this.scrollG) {
        this.scrollG.x -= speedPx * dtSec;
        if (this.scrollG.x <= -H_PYLON_PERIOD) this.scrollG.x += H_PYLON_PERIOD;
      }
      if (this.nearG) {
        this.nearG.x -= speedPx * 1.6 * dtSec;
        if (this.nearG.x <= -H_POST_PERIOD) this.nearG.x += H_POST_PERIOD;
      }
      if (this.skylineG) {
        this.skylineG.x -= speedPx * 0.58 * dtSec;
        if (this.skylineG.x <= -H_SKYLINE_W) this.skylineG.x += H_SKYLINE_W;
        this.skylineG.setAlpha(1 - crossfade * 0.45);
      }
      for (let i = 0; i < this.glints.length; i++) {
        const gl = this.glints[i];
        const nx = gl.core.x - speedPx * gl.speedMult * dtSec;
        const x = nx < -20 ? nx + GAME_WIDTH + 40 : nx;
        gl.core.x = x;
        gl.halo.x = x;
      }
      if (this.glowBands.length) {
        const cf = Math.round(Math.max(0, Math.min(1, crossfade)) * 16) / 16;
        const color = cf < 0.5 ? mixColor(0x48e0f0, 0xa855f7, cf * 2) : mixColor(0xa855f7, 0xf472b6, (cf - 0.5) * 2);
        if (color !== this.lastGlowColor) {
          this.lastGlowColor = color;
          for (let i = 0; i < this.glowBands.length; i++) {
            this.glowBands[i].setFillStyle(color, 0.03 + i * 0.03);
          }
        }
        const pulse = 0.85 + 0.15 * Math.sin(this.timeSec * 2.1);
        for (let i = 0; i < this.glowBands.length; i++) {
          this.glowBands[i].setAlpha(pulse);
        }
      }
    } else {
      if (this.scrollG) {
        this.scrollG.y += speedPx * 1.45 * dtSec;
        if (this.scrollG.y >= V_BUTTRESS_PERIOD) this.scrollG.y -= V_BUTTRESS_PERIOD;
      }
      for (let i = 0; i < this.glints.length; i++) {
        const gl = this.glints[i];
        const ny = gl.core.y + speedPx * gl.speedMult * dtSec;
        const y = ny > GAME_HEIGHT + 20 ? ny - (GAME_HEIGHT - V_TOP_Y) - 40 : ny;
        gl.core.y = y;
        gl.halo.y = y;
        const vis = y > V_TOP_Y;
        gl.core.setVisible(vis);
        gl.halo.setVisible(vis);
      }
      if (this.glowBands.length) {
        const pulse = 0.8 + 0.2 * Math.sin(this.timeSec * 1.7);
        for (let i = 0; i < this.glowBands.length; i++) {
          this.glowBands[i].setAlpha(pulse);
        }
      }
    }

    this.updateStorm(dtSec * 1000);
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (let i = 0; i < this.objects.length; i++) {
      this.objects[i].destroy();
    }
    this.objects.length = 0;
    this.glints.length = 0;
    this.glowBands = [];
    this.flashRects = [];
    this.scrollG = null;
    this.nearG = null;
    this.skylineG = null;
    this.boltG = null;
  }
}

/**
 * Keeps a scene's framing controller in sync with the live flag value so the
 * Studio sandbox can swap variants without a reload. Returns the controller
 * to keep (null while the flag is 'off').
 */
export function syncRaceSpeedFraming(
  scene: Phaser.Scene,
  layout: RaceFramingLayout,
  current: RaceSpeedFraming | null
): RaceSpeedFraming | null {
  const mode = readRaceSpeedFramingMode();
  if (current && current.mode === mode) return current;
  if (!current && mode === 'off') return null;
  current?.destroy();
  return mode === 'off' ? null : new RaceSpeedFraming(scene, layout, mode);
}
