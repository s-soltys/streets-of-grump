import { GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import type { StageBoundsProvider } from '../types/game';

export interface Camera2DConfig {
  arenaWidth: number;
  arenaHeight: number;
  walkBounds: { minX: number; maxX: number; minY: number; maxY: number };
  /** Boss framing weight (default 0.32; drops to 0.18 when 2P split exceeds 340px). */
  bossWeight: number;
  /** Exponential damping speed (default 5.5). */
  lerpSpeed: number;
  /** Upward framing bias (default 28px) so tall colossus bosses clear the y=0..56 HUD strip. */
  hudTopReservePx: number;
  viewWidth?: number;
  viewHeight?: number;
}

export interface OffscreenCheckResult {
  off: boolean;
  dirX: -1 | 0 | 1;
  dirY: -1 | 0 | 1;
}

const TETHER_HALF_X = 208;
const TETHER_HALF_Y = 130;
const COOP_WIDE_SPLIT_PX = 340;
const COOP_WIDE_BOSS_WEIGHT = 0.18;
const MIN_DYNAMIC_ZOOM = 0.9;
const ZOOM_LERP_SPEED = 4.0;

/**
 * Free-roaming 2D arena camera director for giant boss battles (zero per-frame allocations).
 *
 * - Frames weighted blend of player centroid and boss anchor with top HUD bias.
 * - Enforces soft 2P viewport tether (+/-208px X, +/-130px Y) intersected with arena walkBounds.
 * - Optional gentle 0.90..1.0 zoom-out on wide separation (automatically disabled in Pi perf mode).
 * - Implements `StageBoundsProvider` so `FighterController` works identically across 1D and 2D stages.
 */
export class CameraDirector2D implements StageBoundsProvider {
  public readonly arenaWidth: number;
  public readonly arenaHeight: number;
  public readonly viewWidth: number;
  public readonly viewHeight: number;
  public readonly walkBounds: { minX: number; maxX: number; minY: number; maxY: number };
  public readonly bossWeight: number;
  public readonly lerpSpeed: number;
  public readonly hudTopReservePx: number;

  public scrollX = 0;
  public scrollY = 0;
  public zoom = 1;

  private introPanOffsetX = 0;
  private introPanOffsetY = 0;
  private introPanDurationMs = 0;
  private introPanElapsedMs = 0;

  private readonly offscreenScratch: OffscreenCheckResult = { off: false, dirX: 0, dirY: 0 };

  constructor(config: Camera2DConfig) {
    this.arenaWidth = Math.max(1, config.arenaWidth);
    this.arenaHeight = Math.max(1, config.arenaHeight);
    this.walkBounds = {
      minX: config.walkBounds.minX,
      maxX: config.walkBounds.maxX,
      minY: config.walkBounds.minY,
      maxY: config.walkBounds.maxY
    };
    this.bossWeight = config.bossWeight ?? 0.32;
    this.lerpSpeed = config.lerpSpeed ?? 5.5;
    this.hudTopReservePx = config.hudTopReservePx ?? 28;
    this.viewWidth = config.viewWidth ?? GAME_WIDTH;
    this.viewHeight = config.viewHeight ?? GAME_HEIGHT;
  }

  public startIntroPan(dx: number, dy: number, durationMs = 1100): void {
    this.introPanOffsetX = dx;
    this.introPanOffsetY = dy;
    this.introPanDurationMs = Math.max(200, durationMs);
    this.introPanElapsedMs = 0;
  }

  /** Immediately snaps scroll and zoom to the target framing (ideal for scene frame 0). */
  public snapTo(
    playerXs: readonly number[],
    playerYs: readonly number[],
    bossX: number,
    bossY: number,
    piPerf = false
  ): void {
    this.zoom = 1;
    this.update(10000, playerXs, playerYs, bossX, bossY, piPerf);
  }

  private sampleIntroPanWeight(dtMs: number): number {
    if (this.introPanDurationMs <= 0) return 0;
    this.introPanElapsedMs += dtMs;
    const t = this.introPanElapsedMs / this.introPanDurationMs;
    if (t >= 1) {
      this.introPanDurationMs = 0;
      this.introPanOffsetX = 0;
      this.introPanOffsetY = 0;
      return 0;
    }
    if (t < 0.3) {
      const u = t / 0.3;
      return 1 - (1 - u) * (1 - u);
    }
    if (t > 0.62) {
      const u = (t - 0.62) / 0.38;
      return 1 - u * u;
    }
    return 1;
  }

  public update(
    dtMs: number,
    playerXs: readonly number[],
    playerYs: readonly number[],
    bossX: number,
    bossY: number,
    piPerf: boolean
  ): void {
    const dtSec = Math.max(0, dtMs) / 1000;
    const pCount = Math.min(playerXs.length, playerYs.length);

    let sumX = 0;
    let sumY = 0;
    let minX = bossX;
    let maxX = bossX;
    let minY = bossY - 40;
    let maxY = bossY;

    if (pCount > 0) {
      for (let i = 0; i < pCount; i++) {
        const px = playerXs[i];
        const py = playerYs[i];
        sumX += px;
        sumY += py;
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      }
    } else {
      sumX = this.scrollX + this.viewWidth * 0.5;
      sumY = this.scrollY + this.viewHeight * 0.5;
    }

    const centroidX = pCount > 0 ? sumX / pCount : sumX;
    const centroidY = pCount > 0 ? sumY / pCount : sumY;

    let effectiveBossWeight = this.bossWeight;
    if (pCount >= 2) {
      const pSplit = Math.hypot(playerXs[1] - playerXs[0], playerYs[1] - playerYs[0]);
      if (pSplit > COOP_WIDE_SPLIT_PX) {
        effectiveBossWeight = Math.min(effectiveBossWeight, COOP_WIDE_BOSS_WEIGHT);
      }
    }

    // Optional gentle zoom-out on wide arena separation (hard-disabled in Pi performance mode)
    if (piPerf) {
      this.zoom = 1;
    } else {
      const spanX = maxX - minX;
      const spanY = maxY - minY;
      const excessX = Math.max(0, (spanX - 320) / 1400);
      const excessY = Math.max(0, (spanY - 200) / 900);
      const targetZoom = Math.max(MIN_DYNAMIC_ZOOM, Math.min(1, 1 - Math.max(excessX, excessY)));
      const zoomLerp = 1 - Math.exp(-ZOOM_LERP_SPEED * dtSec);
      this.zoom += (targetZoom - this.zoom) * zoomLerp;
    }

    const panWeight = this.sampleIntroPanWeight(dtMs);
    const focusX = centroidX + (bossX - centroidX) * effectiveBossWeight + this.introPanOffsetX * panWeight;
    const focusY = centroidY + (bossY - 40 - centroidY) * effectiveBossWeight + this.introPanOffsetY * panWeight;

    // Shift desired scrollY upward by hudTopReservePx so tall bosses clear the top 56px HUD bar
    const desiredScrollX = focusX - this.viewWidth * 0.5;
    const desiredScrollY = focusY - this.viewHeight * 0.5 - this.hudTopReservePx;

    const zoomPadX = Math.max(0, (this.viewWidth / this.zoom - this.viewWidth) * 0.5);
    const zoomPadY = Math.max(0, (this.viewHeight / this.zoom - this.viewHeight) * 0.5);
    const minSX = zoomPadX;
    const maxSX = Math.max(minSX, this.arenaWidth - this.viewWidth - zoomPadX);
    const minSY = zoomPadY;
    const maxSY = Math.max(minSY, this.arenaHeight - this.viewHeight - zoomPadY);

    const clampedX = Math.max(minSX, Math.min(maxSX, desiredScrollX));
    const clampedY = Math.max(minSY, Math.min(maxSY, desiredScrollY));

    const lerp = 1 - Math.exp(-this.lerpSpeed * dtSec);
    this.scrollX += (clampedX - this.scrollX) * lerp;
    this.scrollY += (clampedY - this.scrollY) * lerp;
  }

  public isPointOffscreen(x: number, y: number, margin = 12): OffscreenCheckResult {
    const centerX = this.scrollX + this.viewWidth * 0.5;
    const centerY = this.scrollY + this.viewHeight * 0.5;
    const halfW = (this.viewWidth * 0.5) / this.zoom;
    const halfH = (this.viewHeight * 0.5) / this.zoom;

    const left = centerX - halfW + margin;
    const right = centerX + halfW - margin;
    const top = centerY - halfH + margin;
    const bottom = centerY + halfH - margin;

    const dirX: -1 | 0 | 1 = x < left ? -1 : x > right ? 1 : 0;
    const dirY: -1 | 0 | 1 = y < top ? -1 : y > bottom ? 1 : 0;
    this.offscreenScratch.dirX = dirX;
    this.offscreenScratch.dirY = dirY;
    this.offscreenScratch.off = dirX !== 0 || dirY !== 0;
    return this.offscreenScratch;
  }

  public getMinPlayerX(): number {
    const centerX = this.scrollX + this.viewWidth * 0.5;
    return Math.min(this.walkBounds.maxX, Math.max(this.walkBounds.minX, centerX - TETHER_HALF_X));
  }

  public getMaxPlayerX(): number {
    const centerX = this.scrollX + this.viewWidth * 0.5;
    return Math.max(this.walkBounds.minX, Math.min(this.walkBounds.maxX, centerX + TETHER_HALF_X));
  }

  public getMinPlayerY(): number {
    const centerY = this.scrollY + this.viewHeight * 0.5;
    return Math.min(this.walkBounds.maxY, Math.max(this.walkBounds.minY, centerY - TETHER_HALF_Y));
  }

  public getMaxPlayerY(): number {
    const centerY = this.scrollY + this.viewHeight * 0.5;
    return Math.max(this.walkBounds.minY, Math.min(this.walkBounds.maxY, centerY + TETHER_HALF_Y));
  }
}
