import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, STAGE_DEPTHS } from '../config/display';
import { PARALLAX_BANDS } from '../data/stageTemplates';
import type { AmbientPresetId, ParallaxLayerSpec, StageMood, StageVisualTemplate } from '../types/game';

interface WeatherParticle {
  obj: Phaser.GameObjects.Rectangle;
  vx: number;
  vy: number;
  baseAlpha: number;
  phase: number;
  swayAmp: number;
  swayFreq: number;
  minY: number;
  maxY: number;
  isPrimary: boolean; // Kept active even in piPerformanceMode
  twinkleFreq?: number;
  spinRate?: number;
}

interface WorldAccentNode {
  obj: Phaser.GameObjects.Rectangle | Phaser.GameObjects.Ellipse;
  periodX: number;
  offsetX: number;
  baseY: number;
  scrollFactorX: number;
  shakeFactorY: number;
  baseAlpha: number;
  pulseFreq: number;
  phase: number;
  flicker?: boolean;
  rippleAmp?: number;
  rippleFreq?: number;
  lightningBoost?: number;
  wrapMargin: number;
}

interface SweepBeamNode {
  obj: Phaser.GameObjects.Rectangle;
  floorPool?: Phaser.GameObjects.Ellipse;
  floorPoolBaseY: number;
  baseX: number;
  swayX: number;
  baseAngle: number;
  swayAngle: number;
  freq: number;
  phase: number;
  baseAlpha: number;
  poolBaseAlpha: number;
}

interface JourneyTintStops {
  sky: [number, number, number];
  far: [number, number, number];
  mid: [number, number, number];
}

function lerpRgb(c1: number, c2: number, t: number): number {
  const u = Math.max(0, Math.min(1, t));
  const r1 = (c1 >> 16) & 0xff;
  const g1 = (c1 >> 8) & 0xff;
  const b1 = c1 & 0xff;
  const r2 = (c2 >> 16) & 0xff;
  const g2 = (c2 >> 8) & 0xff;
  const b2 = c2 & 0xff;
  return (
    (Math.round(r1 + (r2 - r1) * u) << 16) |
    (Math.round(g1 + (g2 - g1) * u) << 8) |
    Math.round(b1 + (b2 - b1) * u)
  );
}

function sampleThreeStop(stops: [number, number, number], p: number): number {
  const u = Math.max(0, Math.min(1, p));
  if (u <= 0.5) return lerpRgb(stops[0], stops[1], u * 2);
  return lerpRgb(stops[1], stops[2], (u - 0.5) * 2);
}

/** Light drifts from cool to warm as the hero nears the end of a stage. */
const JOURNEY_WARM: JourneyTintStops = {
  sky: [0xf7fff0, 0xfff0cc, 0xffcfa8],
  far: [0xf4ffe8, 0xffe8cc, 0xffd4b8],
  mid: [0xfafff5, 0xfff2db, 0xffe2cc]
};
const JOURNEY_NEON: JourneyTintStops = {
  sky: [0xe6f0ff, 0xffe0fa, 0xffc8c2],
  far: [0xe6ecff, 0xf2d9ff, 0xffd0ca],
  mid: [0xf2f4ff, 0xf7e6ff, 0xffe2dc]
};
const JOURNEY_VIOLET: JourneyTintStops = {
  sky: [0xebe0ff, 0xf4c8ff, 0xffb8cf],
  far: [0xe8dcff, 0xeec4ff, 0xffc2d6],
  mid: [0xf5edff, 0xf8e0ff, 0xffdce8]
};

interface MoodSpec {
  journey: JourneyTintStops;
  /** Additive light pools on the floor. Empty in daylight. */
  pools: readonly number[];
  wet?: boolean;
  /** Colour of the lightning flash. */
  lightning?: number;
}

const MOODS: Record<StageMood, MoodSpec> = {
  rain: { journey: JOURNEY_NEON, pools: [0xffe8a3, 0x48e0f0, 0xffe8a3], wet: true },
  drizzle: { journey: JOURNEY_NEON, pools: [0x48e0f0, 0xf472b6, 0xffcf44], wet: true },
  club: { journey: JOURNEY_NEON, pools: [0xf472b6, 0x48e0f0, 0xf472b6], wet: true },
  subway: { journey: JOURNEY_NEON, pools: [0x48e0f0, 0xf472b6, 0x48e0f0] },
  leaves: { journey: JOURNEY_WARM, pools: [] },
  breeze: { journey: JOURNEY_WARM, pools: [] },
  embers: { journey: JOURNEY_WARM, pools: [0xff9a4a, 0xffcf44, 0xff9a4a] },
  sparkles: { journey: JOURNEY_VIOLET, pools: [0x67e8f9, 0xfef08a, 0x67e8f9] },
  storm: { journey: JOURNEY_VIOLET, pools: [0xc084fc, 0xf0a0ff, 0xc084fc], lightning: 0xc084fc },
  none: { journey: JOURNEY_NEON, pools: [] }
};

/**
 * Multi-Layer Parallax & Atmospheric Stage Renderer (v1.2, 480x360).
 *
 * Renders up to 5 true depth-separated parallax layers + grounded road-surface FX:
 *   Layer 0: Sky / Far Horizon (0.12x + continuous ambient drift)
 *   Layer 1: Mid-Far Silhouette Landmarks (0.32x, RGBA transparent upper sky + window glints / flashbulbs)
 *   Layer 1.5: Dynamic between-layer set-pieces (full-width yellow BVG U8 train, Clockwork Orange streak, cloud wisps)
 *   Layer 2: Midground Street Facades / Architecture (0.62x, RGBA with sky/arch cutouts)
 *   Layer 2.5: Animated midground neon/lamp/brazier accents (tile-period aligned, zero onscreen wrap pop)
 *   Layer 3: Playable Ground / Wide Road (1.00x, y=210..360)
 *   Layer 3.5: ROAD_FX (depth -5): Curb contact shadows, wet-street neon shimmer ripples, rift pools,
 *              spotlight floor washes, stained-glass shafts, and U8 train amber headlight sweep!
 *   Layer 4: Foreground Parallax Silhouettes (1.22x, gated by `foregroundParallax`,
 *            auto-dims smoothly during locked combat arenas to preserve 100% fight readability!)
 *
 * Lightweight WebGL/Canvas footprint: 5 TileSprite quads + <=32 pooled primitives (trimmed in Pi mode).
 */
export class StageParallaxRenderer {
  private readonly scene: Phaser.Scene;
  private readonly visuals: StageVisualTemplate;
  private readonly stageLength: number;

  private skyTile: Phaser.GameObjects.TileSprite | null = null;
  private farTile: Phaser.GameObjects.TileSprite | null = null;
  private midDynamicTrain: Phaser.GameObjects.Image | null = null;
  private midTile: Phaser.GameObjects.TileSprite | null = null;
  private roadTile: Phaser.GameObjects.TileSprite | null = null;
  private fgTile: Phaser.GameObjects.TileSprite | null = null;
  private roadLightPools: Array<{ obj: Phaser.GameObjects.Ellipse; offsetX: number; periodX: number; color: number }> = [];
  private rainRipples: Array<{ obj: Phaser.GameObjects.Ellipse; baseX: number; baseY: number; phase: number; speed: number }> = [];
  private readonly mood: MoodSpec;

  private curbShadows: Array<{ obj: Phaser.GameObjects.Rectangle; baseY: number }> = [];
  private skyFlashOverlay: Phaser.GameObjects.Rectangle | null = null;
  private weatherParticles: WeatherParticle[] = [];
  private worldAccents: WorldAccentNode[] = [];
  private sweepBeams: SweepBeamNode[] = [];
  private managedObjects: Phaser.GameObjects.GameObject[] = [];

  private elapsedSec = 0;
  private skyDriftAccum = 0;
  private farDriftAccum = 0;
  private fgCurrentAlpha: number;
  private readonly fgBaseAlpha: number;
  private readonly fgLockDimAlpha: number;

  private readonly skyBaseY: number;
  private readonly farBaseY: number;
  private readonly midBaseY: number;
  private readonly roadBaseY: number;
  private readonly fgBaseY: number;

  // Dynamic BVG U8 express train pass-by state (W2-2)
  private trainCycleTimer = 1.6;
  private trainActive = false;
  private trainX = GAME_WIDTH + 60;
  private trainWidth = 768;
  private trainHeadlight: Phaser.GameObjects.Rectangle | null = null;
  private trainFloorWash: Phaser.GameObjects.Ellipse | null = null;

  // Periodic storm lightning
  private lightningCooldownSec = 3.2;
  private lightningFlashAlpha = 0;

  // Reactive flag state + cleanup
  private fgEnabled: boolean;
  private atmoEnabled: boolean;
  private piPerfMode: boolean;

  // Productized P17 stageJourneyShift & P19 depthCameraParallax
  private readonly journeyStops: JourneyTintStops;
  private easedLaneNorm = 0;

  constructor(
    scene: Phaser.Scene,
    visuals: StageVisualTemplate,
    stageLength: number
  ) {
    this.scene = scene;
    this.visuals = visuals;
    this.stageLength = stageLength;

    this.fgBaseAlpha = visuals.foreground?.alpha ?? PARALLAX_BANDS.FOREGROUND.alpha;
    this.fgLockDimAlpha = visuals.foreground?.lockDimAlpha ?? PARALLAX_BANDS.FOREGROUND.lockDimAlpha;
    this.fgCurrentAlpha = this.fgBaseAlpha;

    this.skyBaseY = visuals.sky.y;
    this.farBaseY = visuals.farLandmark.y;
    this.midBaseY = visuals.midground.y;
    this.roadBaseY = visuals.road.y;
    this.fgBaseY = visuals.foreground?.y ?? PARALLAX_BANDS.FOREGROUND.y;

    this.fgEnabled = true;
    this.atmoEnabled = true;
    this.piPerfMode = false;
    this.mood = MOODS[visuals.mood];

    this.buildParallaxLayers();
    this.buildCurbShadow();
    this.buildAtmosphere(visuals.mood);
    this.journeyStops = this.mood.journey;
    this.applyFlagVisibility();
  }

  private createTileLayer(spec: ParallaxLayerSpec): Phaser.GameObjects.TileSprite | null {
    const key = spec.textureKey;
    if (!key || !this.scene.textures.exists(key)) return null;
    const tile = this.scene.add
      .tileSprite(0, spec.y, GAME_WIDTH, spec.height, key)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(spec.depth);
    if (spec.alpha !== undefined && spec.alpha !== 1) tile.setAlpha(spec.alpha);
    if (spec.tint !== undefined) tile.setTint(spec.tint);
    this.managedObjects.push(tile);
    return tile;
  }

  private buildParallaxLayers(): void {
    // Layer 0: Far Sky / Horizon (0.12x + drift)
    this.skyTile = this.createTileLayer(this.visuals.sky);

    // Layer 1: Mid-Far Silhouette Landmarks (0.32x, RGBA)
    this.farTile = this.createTileLayer(this.visuals.farLandmark);

    // Layer 1.5: Dynamic between-layer set-piece (full unclipped 768x120 yellow BVG U8 express train)
    if (this.visuals.midDynamicKey && this.scene.textures.exists(this.visuals.midDynamicKey)) {
      const band = PARALLAX_BANDS.MID_DYNAMIC;
      const tex = this.scene.textures.get(this.visuals.midDynamicKey);
      this.trainWidth = tex?.getSourceImage()?.width || 768;

      this.midDynamicTrain = this.scene.add
        .image(GAME_WIDTH + 60, band.y, this.visuals.midDynamicKey)
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(band.depth)
        .setVisible(false);
      this.managedObjects.push(this.midDynamicTrain);

      // Upper warm amber headlight cone ahead of the U8 nose
      this.trainHeadlight = this.scene.add
        .rectangle(GAME_WIDTH, band.y + 62, 180, 76, 0xffea94, 0.22)
        .setOrigin(0, 0.5)
        .setScrollFactor(0)
        .setDepth(STAGE_DEPTHS.MID_DYNAMIC + 1)
        .setVisible(false);
      this.managedObjects.push(this.trainHeadlight);

      // Sweeping warm headlight wash cast onto the playable platform floor (ROAD_FX)
      this.trainFloorWash = this.scene.add
        .ellipse(GAME_WIDTH, 246, 230, 56, 0xffe484, 0.14)
        .setScrollFactor(0)
        .setDepth(STAGE_DEPTHS.ROAD_FX)
        .setVisible(false);
      this.managedObjects.push(this.trainFloorWash);
    }

    // Layer 2: Midground Street Facades / Architecture (0.62x, RGBA with sky/arch cutouts)
    this.midTile = this.createTileLayer(this.visuals.midground);

    // Layer 3: Playable Ground / Wide Road (1.00x, y=210..360)
    this.roadTile = this.createTileLayer(this.visuals.road);

    // Layer 4: Sparse Foreground Parallax Framing (1.22x, RGBA, gated by FeatureFlag)
    if (this.visuals.foreground) {
      this.fgTile = this.createTileLayer(this.visuals.foreground);
      if (this.fgTile) {
        this.fgTile.setAlpha(this.fgBaseAlpha);
      }
    }
  }

  private buildCurbShadow(): void {
    const baseAlpha = this.visuals.curbShadowAlpha ?? 0.3;
    if (baseAlpha <= 0) return;

    // Grounded ON TOP of Road (ROAD_FX = -5) so contact shadow actually falls onto street edge!
    const upper = this.scene.add
      .rectangle(0, 209, GAME_WIDTH, 5, 0x05060e, baseAlpha)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(STAGE_DEPTHS.ROAD_FX);
    const lower = this.scene.add
      .rectangle(0, 214, GAME_WIDTH, 6, 0x05060e, baseAlpha * 0.45)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(STAGE_DEPTHS.ROAD_FX);

    this.curbShadows.push({ obj: upper, baseY: 209 }, { obj: lower, baseY: 214 });
    this.managedObjects.push(upper, lower);

    // Productized P37: soft_pools additive street light pools
    for (let i = 0; i < this.mood.pools.length; i++) {
      const col = this.mood.pools[i];
      const pool = this.scene.add
        .ellipse(0, 268 + (i % 2) * 28, 138, 42, col, 0.14)
        .setScrollFactor(0)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(STAGE_DEPTHS.ROAD_FX + 0.5);
      this.roadLightPools.push({ obj: pool, offsetX: 110 + i * 240, periodX: 720, color: col });
      this.managedObjects.push(pool);
    }

    // Productized P50: subtle_puddles pooled on wet/rain presets only (kept strictly on walkable floor!)
    if (this.mood.wet) {
      for (let i = 0; i < 5; i++) {
        const ripY = 252 + i * 20;
        const rip = this.scene.add
          .ellipse(0, ripY, 16, 6, 0x000000, 0)
          .setStrokeStyle(1, i % 2 === 0 ? 0x48e0f0 : 0xffffff, 0.45)
          .setScrollFactor(0)
          .setDepth(STAGE_DEPTHS.ROAD_FX + 0.4);
        this.rainRipples.push({
          obj: rip,
          baseX: 64 + i * 86,
          baseY: ripY,
          phase: i * 0.21,
          speed: 0.72 + (i % 3) * 0.16
        });
        this.managedObjects.push(rip);
      }
    }
  }

  private addWeatherRect(
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
    alpha: number,
    depth: number,
    vx: number,
    vy: number,
    index: number,
    opts?: {
      swayAmp?: number;
      swayFreq?: number;
      minY?: number;
      maxY?: number;
      twinkleFreq?: number;
      spinRate?: number;
      isPrimary?: boolean;
    }
  ): void {
    const obj = this.scene.add
      .rectangle(x, y, w, h, color, alpha)
      .setScrollFactor(0)
      .setDepth(depth);
    this.managedObjects.push(obj);
    this.weatherParticles.push({
      obj,
      vx,
      vy,
      baseAlpha: alpha,
      phase: index * 1.17 + Math.random() * Math.PI * 2,
      swayAmp: opts?.swayAmp ?? 0,
      swayFreq: opts?.swayFreq ?? 0,
      minY: opts?.minY ?? -14,
      maxY: opts?.maxY ?? GAME_HEIGHT + 12,
      isPrimary: opts?.isPrimary ?? index % 2 === 0,
      twinkleFreq: opts?.twinkleFreq,
      spinRate: opts?.spinRate
    });
  }

  private addWorldAccent(
    obj: Phaser.GameObjects.Rectangle | Phaser.GameObjects.Ellipse,
    periodX: number,
    offsetX: number,
    scrollFactorX: number,
    baseAlpha: number,
    pulseFreq: number,
    phase: number,
    opts?: {
      flicker?: boolean;
      rippleAmp?: number;
      rippleFreq?: number;
      lightningBoost?: number;
      shakeFactorY?: number;
      wrapMargin?: number;
    }
  ): void {
    const wrapMargin = opts?.wrapMargin ?? 64;
    // Guarantee periodX >= GAME_WIDTH + wrapMargin * 2 so accents wrap strictly offscreen
    const safePeriodX = Math.max(periodX, GAME_WIDTH + wrapMargin * 2);
    obj.setScrollFactor(0);
    this.managedObjects.push(obj);
    this.worldAccents.push({
      obj,
      periodX: safePeriodX,
      offsetX,
      baseY: obj.y,
      scrollFactorX,
      shakeFactorY: opts?.shakeFactorY ?? scrollFactorX,
      baseAlpha,
      pulseFreq,
      phase,
      flicker: opts?.flicker,
      rippleAmp: opts?.rippleAmp,
      rippleFreq: opts?.rippleFreq,
      lightningBoost: opts?.lightningBoost,
      wrapMargin
    });
  }

  private addSweepBeam(
    baseX: number,
    y: number,
    w: number,
    h: number,
    color: number,
    alpha: number,
    depth: number,
    swayX: number,
    baseAngle: number,
    swayAngle: number,
    freq: number,
    phase: number,
    floorPool?: { y: number; w: number; h: number; alpha: number }
  ): void {
    const obj = this.scene.add
      .rectangle(baseX, y, w, h, color, alpha)
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(depth)
      .setAngle(baseAngle);
    this.managedObjects.push(obj);

    let poolObj: Phaser.GameObjects.Ellipse | undefined;
    if (floorPool) {
      poolObj = this.scene.add
        .ellipse(baseX, floorPool.y, floorPool.w, floorPool.h, color, floorPool.alpha)
        .setScrollFactor(0)
        .setDepth(STAGE_DEPTHS.ROAD_FX);
      this.managedObjects.push(poolObj);
    }

    this.sweepBeams.push({
      obj,
      floorPool: poolObj,
      floorPoolBaseY: floorPool?.y ?? 268,
      baseX,
      swayX,
      baseAngle,
      swayAngle,
      freq,
      phase,
      baseAlpha: alpha,
      poolBaseAlpha: floorPool?.alpha ?? 0
    });
  }

  /** `count` specks of one kind, scattered over the screen. */
  private scatter(
    count: number,
    w: number,
    h: number,
    colors: readonly number[],
    alpha: number,
    vx: number,
    vy: number,
    opts?: { swayAmp?: number; swayFreq?: number; minY?: number; maxY?: number; twinkleFreq?: number; spinRate?: number; depth?: number }
  ): void {
    const minY = opts?.minY ?? 0;
    const maxY = opts?.maxY ?? GAME_HEIGHT;
    for (let i = 0; i < count; i++) {
      this.addWeatherRect(
        Math.random() * GAME_WIDTH,
        minY + Math.random() * (maxY - minY),
        w,
        h,
        colors[i % colors.length],
        alpha,
        opts?.depth ?? STAGE_DEPTHS.WEATHER,
        vx * (0.85 + (i % 4) * 0.1),
        vy * (0.85 + (i % 4) * 0.1),
        i,
        opts
      );
    }
  }

  private buildAtmosphere(mood: StageMood): void {
    if (this.mood.lightning !== undefined) {
      this.skyFlashOverlay = this.scene.add
        .rectangle(0, this.visuals.sky.y, GAME_WIDTH, this.visuals.sky.height, this.mood.lightning, 0)
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(STAGE_DEPTHS.SKY_FX);
      this.managedObjects.push(this.skyFlashOverlay);
    }

    switch (mood) {
      case 'rain':
        this.scatter(24, 1, 14, [0xa8dcff], 0.26, -56, 370);
        break;

      case 'drizzle':
        this.scatter(14, 1, 11, [0x7ae8ff], 0.22, -46, 330);
        break;

      case 'leaves':
        this.scatter(8, 4, 2, [0x9ad36a, 0xffd166], 0.66, -34, 20, { swayAmp: 22, swayFreq: 2.6, minY: 52, maxY: 326, spinRate: 115 });
        this.scatter(8, 2, 2, [0xfff3b0], 0.5, -8, -12, { swayAmp: 16, swayFreq: 1.9, minY: 60, maxY: 300, twinkleFreq: 4.2 });
        break;

      case 'breeze':
        this.scatter(6, 22, 1, [0xffffff], 0.2, -230, 5, { minY: 60, maxY: 320 });
        this.scatter(8, 2, 2, [0xffe8c4], 0.5, -70, 10, { swayAmp: 12, swayFreq: 2.2, minY: 80, maxY: 330, twinkleFreq: 5 });
        break;

      case 'embers':
        this.scatter(16, 2, 2, [0xf97316, 0xffcf44, 0xef4444], 0.6, 0, -24, { swayAmp: 14, swayFreq: 2.1, minY: 48, maxY: 290, twinkleFreq: 5 });
        break;

      case 'sparkles':
        this.scatter(14, 2, 2, [0x7dd3fc, 0xfef08a, 0xbbf7d0], 0.7, -5, -13, { swayAmp: 18, swayFreq: 1.9, minY: 54, maxY: 290, twinkleFreq: 4.6 });
        break;

      case 'storm':
        this.scatter(16, 2, 2, [0xc084fc, 0xff77dd, 0xfacc15], 0.7, 0, -26, { swayAmp: 24, swayFreq: 3, minY: 42, maxY: 314, twinkleFreq: 6 });
        this.scatter(5, 7, 5, [0xf4ead2], 0.6, -190, 14, { swayAmp: 18, swayFreq: 3.2, minY: 60, maxY: 320, spinRate: 160 });
        break;

      case 'club':
        this.addSweepBeam(118, 46, 26, 168, 0xf472b6, 0.09, STAGE_DEPTHS.MID_ACCENTS, 18, -16, 14, 0.65, 0, { y: 262, w: 84, h: 22, alpha: 0.1 });
        this.addSweepBeam(356, 46, 24, 168, 0x48e0f0, 0.08, STAGE_DEPTHS.MID_ACCENTS, 16, 14, 16, 0.55, 2.1, { y: 280, w: 84, h: 22, alpha: 0.1 });
        this.scatter(10, 1, 11, [0xf0a8ff], 0.18, -46, 330);
        break;

      case 'subway': {
        // Overhead fluorescent tunnel strip flicker (960px period)
        for (let i = 0; i < 5; i++) {
          const tube = this.scene.add
            .rectangle(0, 62 + (i % 2) * 6, 56, 3, 0xbef8ff, 0.34)
            .setDepth(STAGE_DEPTHS.MID_ACCENTS);
          this.addWorldAccent(tube, 960, 72 + i * 192, 0.62, 0.34, 7.5 + i * 1.4, i * 1.3, {
            flicker: i === 2 || i === 4,
            shakeFactorY: 1.0
          });
        }
        // Subtle cool platform fluorescent reflections on ROAD_FX
        for (let i = 0; i < 3; i++) {
          const sheen = this.scene.add
            .rectangle(0, 224 + i * 28, 74, 4, 0x8ef5ff, 0.08)
            .setDepth(STAGE_DEPTHS.ROAD_FX);
          this.addWorldAccent(sheen, 640, 96 + i * 214, 1.0, 0.08, 4.2, i * 1.7, {
            flicker: i === 1,
            shakeFactorY: 1.0
          });
        }
        // High-speed wind / fluorescent light streaks rushing across the tunnel (10 -> 5 in Pi mode)
        for (let i = 0; i < 10; i++) {
          this.addWeatherRect(
            Math.random() * GAME_WIDTH,
            66 + (i % 5) * 24,
            26 + (i % 3) * 10,
            2,
            0x8ef5ff,
            0.24,
            STAGE_DEPTHS.MID_ACCENTS,
            -(460 + (i % 3) * 80),
            0,
            i,
            { minY: 56, maxY: 206 }
          );
        }
        break;
      }

      case 'none':
        break;
    }
  }

  private applyFlagVisibility(): void {
    if (this.fgTile) {
      this.fgTile.setVisible(this.fgEnabled);
    }

    const showAtmo = this.atmoEnabled;
    const showSecondary = showAtmo && !this.piPerfMode;

    for (const p of this.weatherParticles) {
      p.obj.setVisible(showAtmo && (!this.piPerfMode || p.isPrimary));
    }
    for (const a of this.worldAccents) {
      a.obj.setVisible(showSecondary);
    }
    for (const b of this.sweepBeams) {
      b.obj.setVisible(showSecondary);
      if (b.floorPool) b.floorPool.setVisible(showSecondary);
    }
    if (this.skyFlashOverlay) {
      this.skyFlashOverlay.setVisible(showAtmo);
    }
    if (!showAtmo) {
      if (this.midDynamicTrain) this.midDynamicTrain.setVisible(false);
      if (this.trainHeadlight) this.trainHeadlight.setVisible(false);
      if (this.trainFloorWash) this.trainFloorWash.setVisible(false);
    }
  }

  public update(dtMs: number, scrollX: number, isLocked: boolean, shakeOy = 0, laneNorm = 0): void {
    const dtSec = dtMs / 1000;
    const progress = Phaser.Math.Clamp(scrollX / Math.max(1, this.stageLength - GAME_WIDTH), 0, 1);
    this.elapsedSec += dtSec;

    // Productized P19: very subtle seam-safe vertical parallax shifts (a few pixels max)
    const depthEase = 1 - Math.exp(-8 * dtSec);
    this.easedLaneNorm += (Phaser.Math.Clamp(laneNorm, -1, 1) - this.easedLaneNorm) * depthEase;
    const skyShiftY = Math.max(-1, Math.min(0, Math.round(-this.easedLaneNorm * 0.8)));
    const farShiftY = Math.max(-1, Math.min(1, Math.round(-this.easedLaneNorm * 0.9)));
    const midShiftY = Math.max(-2, Math.min(2, Math.round(-this.easedLaneNorm * 1.6)));
    const fgShiftY = Math.max(-3, Math.min(3, Math.round(this.easedLaneNorm * 2.6)));

    // 1. Update 5-Layer Parallax Tile Positions (vertical shake synced cleanly to world entities!)
    let trainRumbleOy = 0;
    if (this.trainActive && this.atmoEnabled && !this.piPerfMode) {
      if (this.trainX < GAME_WIDTH + 40 && this.trainX > -this.trainWidth + 40) {
        trainRumbleOy = Math.sin(this.elapsedSec * 52) > 0.3 ? 1 : 0;
      }
    }

    const skyDrift = this.visuals.sky.driftSpeedX ?? 0;
    if (skyDrift !== 0) {
      this.skyDriftAccum += skyDrift * dtSec;
    }
    const airshipBob =
      this.visuals.ambientPreset.startsWith('finale') && this.atmoEnabled
        ? Math.round(Math.sin(this.elapsedSec * 1.15))
        : 0;

    if (this.skyTile) {
      this.skyTile.tilePositionX = Math.round(scrollX * this.visuals.sky.scrollFactorX + this.skyDriftAccum);
      this.skyTile.y = this.skyBaseY - Math.round(shakeOy * 0.25) + airshipBob + skyShiftY;
    }

    const farDrift = this.visuals.farLandmark.driftSpeedX ?? 0;
    if (farDrift !== 0) {
      this.farDriftAccum += farDrift * dtSec;
    }
    if (this.farTile) {
      this.farTile.tilePositionX = Math.round(
        scrollX * this.visuals.farLandmark.scrollFactorX + this.farDriftAccum
      );
      this.farTile.y = this.farBaseY - Math.round(shakeOy * 0.5) + airshipBob + farShiftY;
    }

    const worldShakeY = Math.round(shakeOy) + trainRumbleOy;

    if (this.midTile) {
      this.midTile.tilePositionX = Math.round(scrollX * this.visuals.midground.scrollFactorX);
      this.midTile.y = this.midBaseY - worldShakeY + midShiftY;
    }

    // Productized P17: slight progressive 3-stop RGB tinting
    const skyBase = this.visuals.sky.tint ?? 0xffffff;
    const farBase = this.visuals.farLandmark.tint ?? 0xffffff;
    const midBase = this.visuals.midground.tint ?? 0xffffff;
    const skyTint = lerpRgb(skyBase, sampleThreeStop(this.journeyStops.sky, progress), 0.32);
    const farTint = lerpRgb(farBase, sampleThreeStop(this.journeyStops.far, progress), 0.32);
    const midTint = lerpRgb(midBase, sampleThreeStop(this.journeyStops.mid, progress), 0.26);
    this.skyTile?.setTint(skyTint);
    this.farTile?.setTint(farTint);
    this.midTile?.setTint(midTint);

    if (this.roadTile) {
      this.roadTile.tilePositionX = Math.round(scrollX * this.visuals.road.scrollFactorX);
      this.roadTile.y = this.roadBaseY - worldShakeY;
    }

    for (const shadow of this.curbShadows) {
      shadow.obj.y = shadow.baseY - worldShakeY;
    }

    // Productized P37: soft_pools additive street light pools
    for (let i = 0; i < this.roadLightPools.length; i++) {
      const p = this.roadLightPools[i];
      const wx = (((p.offsetX - scrollX) % p.periodX) + p.periodX) % p.periodX - 100;
      p.obj.x = Math.round(wx);
      p.obj.y = (i % 2 === 0 ? 268 : 296) - worldShakeY;
    }

    // Productized P50: rainFloorRipples (subtle_puddles)
    if (this.rainRipples.length > 0) {
      for (let i = 0; i < this.rainRipples.length; i++) {
        const r = this.rainRipples[i];
        const cycle = (this.elapsedSec * r.speed + r.phase) % 1;
        const wrapX = (((r.baseX - scrollX) % 520) + 520) % 520 - 20;
        r.obj.setPosition(Math.round(wrapX), r.baseY - worldShakeY);
        r.obj.setScale(0.35 + cycle * 1.15, 0.35 + cycle * 0.9);
        r.obj.setAlpha((1 - cycle) * 0.52);
      }
    }

    // Layer 4: Foreground Parallax Framing + combat-lock readability auto-dim (productized P41 silhouette_tint)
    if (this.fgTile && this.fgEnabled) {
      this.fgTile.tilePositionX = Math.round(scrollX * (this.visuals.foreground?.scrollFactorX ?? 1.22));
      this.fgTile.y = this.fgBaseY - worldShakeY + fgShiftY;
      const targetAlpha = isLocked ? this.fgLockDimAlpha : this.fgBaseAlpha;
      const ease = 1 - Math.exp(-9 * dtSec);
      this.fgCurrentAlpha += (targetAlpha - this.fgCurrentAlpha) * ease;
      this.fgTile.setAlpha(this.fgCurrentAlpha);
      this.fgTile.setTint(0x181c30);
    }

    if (!this.atmoEnabled) return;

    // 2. Dynamic Layer 1.5 Full-Width BVG U8 Express Train Pass-By (W2-2)
    if (this.midDynamicTrain) {
      if (!this.trainActive) {
        this.trainCycleTimer -= dtSec;
        if (this.trainCycleTimer <= 0) {
          this.trainActive = true;
          this.trainX = GAME_WIDTH + 90;
          this.midDynamicTrain.setVisible(true);
          if (this.trainHeadlight) this.trainHeadlight.setVisible(true);
          if (this.trainFloorWash) this.trainFloorWash.setVisible(!this.piPerfMode);
        }
      } else {
        this.trainX -= 410 * dtSec;
        this.midDynamicTrain.x = Math.round(this.trainX);
        this.midDynamicTrain.y = PARALLAX_BANDS.MID_DYNAMIC.y - Math.round(shakeOy * 0.75);
        const headlightFlicker = 0.17 + 0.08 * Math.sin(this.elapsedSec * 24);
        if (this.trainHeadlight) {
          this.trainHeadlight.x = Math.round(this.trainX - 164);
          this.trainHeadlight.y = PARALLAX_BANDS.MID_DYNAMIC.y + 62 - Math.round(shakeOy * 0.75);
          this.trainHeadlight.setAlpha(headlightFlicker);
        }
        if (this.trainFloorWash && !this.piPerfMode) {
          this.trainFloorWash.x = Math.round(this.trainX - 108);
          this.trainFloorWash.y = 246 - worldShakeY;
          this.trainFloorWash.setAlpha(headlightFlicker * 0.72);
        }
        if (this.trainX < -(this.trainWidth + 140)) {
          this.trainActive = false;
          this.trainCycleTimer = 3.8 + Math.random() * 2.4;
          this.midDynamicTrain.setVisible(false);
          if (this.trainHeadlight) this.trainHeadlight.setVisible(false);
          if (this.trainFloorWash) this.trainFloorWash.setVisible(false);
        }
      }
    }

    // 4. Periodic storm lightning
    if (this.skyFlashOverlay) {
      if (this.lightningFlashAlpha > 0) {
        this.lightningFlashAlpha = Math.max(0, this.lightningFlashAlpha - dtSec * 1.45);
        this.skyFlashOverlay.setAlpha(this.lightningFlashAlpha);
      } else {
        this.lightningCooldownSec -= dtSec;
        if (this.lightningCooldownSec <= 0) {
          this.lightningFlashAlpha = 0.28;
          this.lightningCooldownSec = 3.6 + Math.random() * 4.2;
        }
      }
    }

    // 5. World-Anchored Animated Accents, Crowd Flashbulbs & Sweeping Beams (trimmed in Pi mode)
    if (!this.piPerfMode) {
      const lightningNorm = Math.min(1, this.lightningFlashAlpha / 0.28);

      for (const a of this.worldAccents) {
        const wrappedX =
          (((a.offsetX - scrollX * a.scrollFactorX) % a.periodX) + a.periodX) % a.periodX - a.wrapMargin;
        const rippleX = a.rippleAmp ? Math.sin(this.elapsedSec * (a.rippleFreq ?? 3.0) + a.phase) * a.rippleAmp : 0;
        a.obj.x = Math.round(wrappedX + rippleX);
        a.obj.y = a.baseY - Math.round(worldShakeY * a.shakeFactorY);

        const wave = 0.65 + 0.35 * Math.sin(this.elapsedSec * a.pulseFreq + a.phase);
        const flick =
          a.flicker && Math.sin(this.elapsedSec * 29 + a.phase * 3.1) > 0.88 ? 0.25 : 1.0;
        const boost = a.lightningBoost ? lightningNorm * a.lightningBoost : 0;
        a.obj.setAlpha(Math.min(0.95, a.baseAlpha * wave * flick + boost));
      }

      // 6. Sweeping Searchlights / Floodlights / Sun Shafts + Synced Floor Pools
      for (const b of this.sweepBeams) {
        const s = Math.sin(this.elapsedSec * b.freq + b.phase);
        const bx = Math.round(b.baseX + s * b.swayX);
        const alphaScale = 0.78 + 0.22 * Math.abs(Math.cos(this.elapsedSec * b.freq + b.phase));
        b.obj.x = bx;
        b.obj.setAngle(b.baseAngle + s * b.swayAngle);
        b.obj.setAlpha(b.baseAlpha * alphaScale);
        if (b.floorPool) {
          b.floorPool.x = Math.round(bx - Math.sin(((b.baseAngle + s * b.swayAngle) * Math.PI) / 180) * 95);
          b.floorPool.y = b.floorPoolBaseY - worldShakeY;
          b.floorPool.setAlpha(b.poolBaseAlpha * alphaScale);
        }
      }
    }

    // 8. Pooled Weather / Atmospheric Particles
    for (const p of this.weatherParticles) {
      if (this.piPerfMode && !p.isPrimary) continue;
      const obj = p.obj;
      obj.x += p.vx * dtSec;
      obj.y += p.vy * dtSec;
      if (p.swayAmp !== 0) {
        obj.x += Math.sin(this.elapsedSec * p.swayFreq + p.phase) * p.swayAmp * dtSec;
      }
      if (p.twinkleFreq) {
        obj.setAlpha(p.baseAlpha * (0.55 + 0.45 * Math.sin(this.elapsedSec * p.twinkleFreq + p.phase)));
      }
      if (p.spinRate) {
        obj.angle += p.spinRate * dtSec;
      }

      // Wrap vertically & horizontally across 480x360 viewport
      if (p.vy > 0 && obj.y > p.maxY) {
        obj.y = p.minY;
        obj.x = Math.random() * (GAME_WIDTH + 60);
      } else if (p.vy < 0 && obj.y < p.minY) {
        obj.y = p.maxY;
        obj.x = Math.random() * GAME_WIDTH;
      }
      if (p.vx < 0 && obj.x < -72) {
        obj.x = GAME_WIDTH + 32 + Math.random() * 52;
      } else if (p.vx > 0 && obj.x > GAME_WIDTH + 72) {
        obj.x = -32;
      }
    }
  }

  public getStageLength(): number {
    return this.stageLength;
  }

  public getLayerDebugInfo(): {
    preset: AmbientPresetId;
    fgEnabled: boolean;
    fgAlpha: number;
    activeParticles: number;
  } {
    let activeParticles = 0;
    if (this.atmoEnabled) {
      for (const p of this.weatherParticles) {
        if (!this.piPerfMode || p.isPrimary) activeParticles += 1;
      }
    }
    return {
      preset: this.visuals.ambientPreset,
      fgEnabled: this.fgEnabled,
      fgAlpha: Number(this.fgCurrentAlpha.toFixed(2)),
      activeParticles
    };
  }

  public destroy(): void {
    for (const obj of this.managedObjects) {
      if (obj && obj.scene) obj.destroy();
    }
    this.managedObjects = [];
    this.curbShadows = [];
    this.weatherParticles = [];
    this.worldAccents = [];
    this.sweepBeams = [];
    this.roadLightPools = [];
    this.rainRipples = [];
    this.skyTile = null;
    this.farTile = null;
    this.midDynamicTrain = null;
    this.midTile = null;
    this.roadTile = null;
    this.fgTile = null;
    this.skyFlashOverlay = null;
    this.trainHeadlight = null;
    this.trainFloorWash = null;
  }
}
