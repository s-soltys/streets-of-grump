import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, STAGE_DEPTHS } from '../config/display';
import { PARALLAX_BANDS } from '../data/stageTemplates';
import type { AmbientPresetId, ParallaxLayerSpec, StageVisualTemplate } from '../types/game';
import { visualFlags } from './VisualFlags';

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

interface CrowdFlashbulb {
  obj: Phaser.GameObjects.Rectangle;
  cooldownSec: number;
  alpha: number;
}

interface SubwayCarPart {
  obj: Phaser.GameObjects.Rectangle;
  offsetX: number;
  baseY: number;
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

function getJourneyStops(preset: AmbientPresetId): JourneyTintStops {
  if (preset.startsWith('berlin')) {
    return {
      sky: [0xe6f0ff, 0xffe0fa, 0xffc8c2],
      far: [0xe6ecff, 0xf2d9ff, 0xffd0ca],
      mid: [0xf2f4ff, 0xf7e6ff, 0xffe2dc]
    };
  }
  if (preset === 'fantasy_emerald_meadow' || preset === 'fantasy_sky_airship') {
    return {
      sky: [0xf7fff0, 0xfff0cc, 0xffcfa8],
      far: [0xf4ffe8, 0xffe8cc, 0xffd4b8],
      mid: [0xfafff5, 0xfff2db, 0xffe2cc]
    };
  }
  if (preset.startsWith('fantasy')) {
    return {
      sky: [0xebe0ff, 0xf4c8ff, 0xffb8cf],
      far: [0xe8dcff, 0xeec4ff, 0xffc2d6],
      mid: [0xf5edff, 0xf8e0ff, 0xffdce8]
    };
  }
  // Glasgow default: cool harbor blue -> electric neon dusk -> stormy amber boss climax
  return {
    sky: [0xe0f2ff, 0xd4dcff, 0xffcfb8],
    far: [0xe4f0ff, 0xdfd8ff, 0xffd8c8],
    mid: [0xf2f7ff, 0xf0ebff, 0xffe4d8]
  };
}

export interface StageFallbackKeys {
  skylineKey?: string;
  midBgKey?: string;
  roadKey?: string;
}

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
  private mistSheens: Array<{ obj: Phaser.GameObjects.Rectangle; offsetX: number; baseY: number; periodX: number; phase: number }> = [];
  private storefrontGlows: Array<{ obj: Phaser.GameObjects.Rectangle; offsetX: number; baseY: number; periodX: number; phase: number }> = [];
  private skylineBeacons: Array<{ obj: Phaser.GameObjects.Rectangle; baseX: number; baseY: number; phase: number }> = [];
  private driftParticles: Array<{ obj: Phaser.GameObjects.Rectangle; x: number; y: number; vx: number; vy: number; phase: number; isEmber: boolean }> = [];
  private readonly isWetPreset: boolean;

  private curbShadows: Array<{ obj: Phaser.GameObjects.Rectangle; baseY: number }> = [];
  private skyFlashOverlay: Phaser.GameObjects.Rectangle | null = null;
  private subwaySweepParts: SubwayCarPart[] = [];
  private weatherParticles: WeatherParticle[] = [];
  private worldAccents: WorldAccentNode[] = [];
  private sweepBeams: SweepBeamNode[] = [];
  private crowdFlashbulbs: CrowdFlashbulb[] = [];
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

  // Periodic storm lightning / subway sweep timers
  private lightningCooldownSec = 3.2;
  private lightningFlashAlpha = 0;
  private subwaySweepTimer = 2.0;
  private subwaySweepX = -150;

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
    stageLength: number,
    fallbackKeys?: StageFallbackKeys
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
    this.isWetPreset =
      visuals.ambientPreset === 'glasgow_neon_rain' ||
      visuals.ambientPreset === 'glasgow_subway_plaza' ||
      visuals.ambientPreset === 'berlin_kotti_night' ||
      visuals.ambientPreset === 'glasgow_docks_rift';

    this.buildParallaxLayers(fallbackKeys);
    this.buildCurbShadow();
    this.buildAtmosphere(visuals.ambientPreset);
    this.journeyStops = getJourneyStops(visuals.ambientPreset);
    this.applyFlagVisibility();
  }

  private resolveTextureKey(primary: string, ...fallbacks: Array<string | undefined>): string | null {
    if (primary && this.scene.textures.exists(primary)) return primary;
    for (const fb of fallbacks) {
      if (fb && this.scene.textures.exists(fb)) return fb;
    }
    return null;
  }

  private createTileLayer(
    spec: ParallaxLayerSpec,
    ...fallbacks: Array<string | undefined>
  ): Phaser.GameObjects.TileSprite | null {
    const key = this.resolveTextureKey(spec.textureKey, ...fallbacks);
    if (!key) return null;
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

  private buildParallaxLayers(fallbackKeys?: StageFallbackKeys): void {
    // Layer 0: Far Sky / Horizon (0.12x + drift)
    this.skyTile = this.createTileLayer(this.visuals.sky, fallbackKeys?.skylineKey);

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
    this.midTile = this.createTileLayer(this.visuals.midground, fallbackKeys?.midBgKey);

    // Layer 3: Playable Ground / Wide Road (1.00x, y=210..360)
    this.roadTile = this.createTileLayer(this.visuals.road, fallbackKeys?.roadKey);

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
    const preset = this.visuals.ambientPreset;
    const poolColors = preset.startsWith('berlin')
      ? [0x48e0f0, 0xf472b6, 0x48e0f0]
      : preset.startsWith('fantasy')
        ? [0xc084fc, 0xfef08a, 0x67e8f9]
        : [0xffe8a3, 0x48e0f0, 0xffe8a3];
    for (let i = 0; i < 3; i++) {
      const col = poolColors[i];
      const pool = this.scene.add
        .ellipse(0, 268 + (i % 2) * 28, 138, 42, col, 0.14)
        .setScrollFactor(0)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(STAGE_DEPTHS.ROAD_FX + 0.5);
      this.roadLightPools.push({ obj: pool, offsetX: 110 + i * 240, periodX: 720, color: col });
      this.managedObjects.push(pool);
    }

    // Visual Pitch P50: rainFloorRipples (pooled on wet/rain presets only)
    if (this.isWetPreset) {
      for (let i = 0; i < 5; i++) {
        const rip = this.scene.add
          .ellipse(0, 238 + i * 22, 16, 6, 0x000000, 0)
          .setStrokeStyle(1, i % 2 === 0 ? 0x48e0f0 : 0xffffff, 0.45)
          .setScrollFactor(0)
          .setDepth(STAGE_DEPTHS.ROAD_FX + 0.4)
          .setVisible(false);
        this.rainRipples.push({
          obj: rip,
          baseX: 64 + i * 86,
          baseY: 238 + i * 22,
          phase: i * 0.21,
          speed: 0.72 + (i % 3) * 0.16
        });
        this.managedObjects.push(rip);

        const sheen = this.scene.add
          .rectangle(0, 246 + i * 20, 26, 1, i % 2 === 0 ? 0x48e0f0 : 0xffcf44, 0.24)
          .setScrollFactor(0)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(STAGE_DEPTHS.ROAD_FX + 0.45)
          .setVisible(false);
        this.mistSheens.push({
          obj: sheen,
          offsetX: 52 + i * 140,
          baseY: 246 + i * 20,
          periodX: 680,
          phase: i * 1.3
        });
        this.managedObjects.push(sheen);
      }
    }

    // Batch 09 P97: neonHorizonPulse pooled storefront glows & skyline beacons
    const glowColors = [0x48e0f0, 0xffcf44, 0xf472b6, 0x48e0f0];
    for (let i = 0; i < 4; i++) {
      const glow = this.scene.add
        .rectangle(0, 168 + (i % 2) * 14, 38, 24, glowColors[i], 0.16)
        .setScrollFactor(0)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(STAGE_DEPTHS.MIDGROUND + 0.5)
        .setVisible(false);
      this.storefrontGlows.push({
        obj: glow,
        offsetX: 70 + i * 170,
        baseY: 168 + (i % 2) * 14,
        periodX: 680,
        phase: i * 1.45
      });
      this.managedObjects.push(glow);

      const beacon = this.scene.add
        .rectangle(0, 96 + (i % 3) * 18, 4, 4, i % 2 === 0 ? 0xe63946 : 0x48e0f0, 0.9)
        .setScrollFactor(0)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(STAGE_DEPTHS.FAR_LANDMARK + 0.5)
        .setVisible(false);
      this.skylineBeacons.push({
        obj: beacon,
        baseX: 88 + i * 136,
        baseY: 96 + (i % 3) * 18,
        phase: i * 0.9
      });
      this.managedObjects.push(beacon);
    }

    // Batch 09 P98: ambientStageLife pooled city wisps & rising embers
    for (let i = 0; i < 3; i++) {
      const wisp = this.scene.add
        .rectangle(90 + i * 150, 148 + i * 24, 8, 2, i % 2 === 0 ? 0x9be2ff : 0xf4f1e6, 0.36)
        .setScrollFactor(0)
        .setDepth(STAGE_DEPTHS.MIDGROUND + 0.7)
        .setVisible(false);
      this.driftParticles.push({
        obj: wisp,
        x: 90 + i * 150,
        y: 148 + i * 24,
        vx: 26 + i * 9,
        vy: 0,
        phase: i * 1.7,
        isEmber: false
      });
      this.managedObjects.push(wisp);

      const ember = this.scene.add
        .rectangle(64 + i * 148, 206 - i * 16, 2, 2, i % 2 === 0 ? 0xffcf44 : 0xf97316, 0.85)
        .setScrollFactor(0)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(STAGE_DEPTHS.MIDGROUND + 0.7)
        .setVisible(false);
      this.driftParticles.push({
        obj: ember,
        x: 64 + i * 148,
        y: 206 - i * 16,
        vx: 8 + i * 4,
        vy: -(18 + i * 6),
        phase: i * 2.1,
        isEmber: true
      });
      this.managedObjects.push(ember);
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

  private addWetNeonPuddle(offsetX: number, y: number, color: number, phase: number): void {
    // 3 staggered horizontal neon shimmer strips on ROAD_FX (-5) with subtle wet-pavement ripple
    const strips: Array<[number, number, number, number]> = [
      [0, 56, 3, 0.14],
      [4, 38, 2, 0.18],
      [8, 22, 2, 0.12]
    ];
    for (let s = 0; s < strips.length; s++) {
      const [dy, w, h, alpha] = strips[s];
      const bar = this.scene.add
        .rectangle(0, y + dy, w, h, color, alpha)
        .setDepth(STAGE_DEPTHS.ROAD_FX);
      this.addWorldAccent(bar, 640, offsetX + (s - 1) * 4, 1.0, alpha, 2.2 + s * 0.7, phase + s * 1.1, {
        rippleAmp: 2.5 + s * 1.2,
        rippleFreq: 3.1 + s * 0.9,
        shakeFactorY: 1.0
      });
    }
  }

  private addCityWindowGlints(colors: number[]): void {
    // Distant twinkling skyline windows anchored to 768px farLandmark period (zero pop-in!)
    const positions: Array<[number, number]> = [
      [78, 128],
      [212, 146],
      [356, 134],
      [518, 142],
      [668, 126]
    ];
    for (let i = 0; i < positions.length; i++) {
      const [ox, gy] = positions[i];
      const glint = this.scene.add
        .rectangle(0, gy, 2, 2, colors[i % colors.length], 0.72)
        .setDepth(STAGE_DEPTHS.FAR_LANDMARK + 1);
      this.addWorldAccent(glint, 768, ox, 0.32, 0.72, 1.1 + (i % 3) * 0.45, i * 1.9, {
        flicker: i % 2 === 0,
        shakeFactorY: 0.5
      });
    }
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

  private buildSubwayStreak(y: number, height: number, color: number, depth: number, carCount: number): void {
    this.subwaySweepParts = [];
    for (let i = 0; i < carCount; i++) {
      const carW = i === 0 ? 44 : 38;
      const alpha = i === 0 ? 0.28 : 0.22;
      const rect = this.scene.add
        .rectangle(-160, y, carW, height, color, alpha)
        .setScrollFactor(0)
        .setDepth(depth)
        .setVisible(false);
      this.managedObjects.push(rect);
      this.subwaySweepParts.push({ obj: rect, offsetX: -i * 48, baseY: y });
    }
  }

  private buildAtmosphere(preset: AmbientPresetId): void {
    switch (preset) {
      case 'glasgow_neon_rain': {
        // Distant crane red beacons + twinkling city windows on 768px far skyline
        for (let i = 0; i < 2; i++) {
          const beacon = this.scene.add
            .rectangle(0, 84 + i * 12, 4, 4, 0xff3b52, 0.78)
            .setDepth(STAGE_DEPTHS.FAR_LANDMARK + 1);
          this.addWorldAccent(beacon, 768, 168 + i * 384, 0.32, 0.78, 2.2, i * 2.4, {
            flicker: true,
            shakeFactorY: 0.5
          });
        }
        this.addCityWindowGlints([0xffcf66, 0x7ae8ff, 0xffe8a3]);

        // Flickering pub/chippy neon glows on 960px midground + glistening wet-street puddles on ROAD_FX
        const neonColors = [0x48e0f0, 0xffb84d, 0xff5a99];
        for (let i = 0; i < 4; i++) {
          const col = neonColors[i % neonColors.length];
          const glow = this.scene.add
            .ellipse(0, 144 + (i % 2) * 14, 54, 22, col, 0.14)
            .setDepth(STAGE_DEPTHS.MID_ACCENTS);
          this.addWorldAccent(glow, 960, 110 + i * 240, 0.62, 0.14, 3.6 + i * 0.7, i * 1.9, {
            flicker: i === 0 || i === 2,
            shakeFactorY: 1.0
          });
        }
        for (let i = 0; i < 3; i++) {
          this.addWetNeonPuddle(96 + i * 214, 242 + i * 32, neonColors[i], i * 1.5);
        }

        // Slanted Scottish rain streaks (24 total -> 12 in Pi mode)
        for (let i = 0; i < 24; i++) {
          this.addWeatherRect(
            Math.random() * GAME_WIDTH,
            Math.random() * GAME_HEIGHT,
            1,
            10 + (i % 5) * 2,
            0xa8dcff,
            0.22 + (i % 3) * 0.04,
            STAGE_DEPTHS.WEATHER,
            -56,
            340 + (i % 4) * 24,
            i
          );
        }
        break;
      }

      case 'glasgow_subway_plaza': {
        // Warm station lamp halos (960px midground) + warm platform floor pools (ROAD_FX)
        for (let i = 0; i < 4; i++) {
          const halo = this.scene.add
            .ellipse(0, 118 + (i % 2) * 16, 52, 26, 0xffa63d, 0.14)
            .setDepth(STAGE_DEPTHS.MID_ACCENTS);
          this.addWorldAccent(halo, 960, 120 + i * 240, 0.62, 0.14, 1.9, i * 1.6, { shakeFactorY: 1.0 });
        }
        for (let i = 0; i < 3; i++) {
          const pool = this.scene.add
            .ellipse(0, 232 + (i % 2) * 26, 76, 16, 0xffa63d, 0.1)
            .setDepth(STAGE_DEPTHS.ROAD_FX);
          this.addWorldAccent(pool, 640, 108 + i * 216, 1.0, 0.1, 1.8, i * 1.4, { shakeFactorY: 1.0 });
        }

        // 3-car Clockwork Orange subway light streak rushing behind station arches
        this.buildSubwayStreak(172, 34, 0xff8c2b, STAGE_DEPTHS.MID_DYNAMIC, 3);

        // Light Scottish plaza drizzle (14 -> 7 in Pi mode)
        for (let i = 0; i < 14; i++) {
          this.addWeatherRect(
            Math.random() * GAME_WIDTH,
            Math.random() * GAME_HEIGHT,
            1,
            9 + (i % 4) * 2,
            0x9cd4ff,
            0.2,
            STAGE_DEPTHS.WEATHER,
            -42,
            290 + (i % 3) * 22,
            i
          );
        }
        break;
      }

      case 'glasgow_docks_rift': {
        // Periodic violet dimensional lightning flash over the Clyde sky
        this.skyFlashOverlay = this.scene.add
          .rectangle(0, PARALLAX_BANDS.SKY.y, GAME_WIDTH, PARALLAX_BANDS.SKY.height, 0xc084fc, 0)
          .setOrigin(0, 0)
          .setScrollFactor(0)
          .setDepth(STAGE_DEPTHS.SKY_FX);
        this.managedObjects.push(this.skyFlashOverlay);

        // Harbor crane warning strobes (960px period) + purple water rift shimmer on ROAD_FX (lightning-synced!)
        for (let i = 0; i < 3; i++) {
          const strobe = this.scene.add
            .rectangle(0, 92 + (i % 2) * 14, 4, 4, 0xff4c5b, 0.78)
            .setDepth(STAGE_DEPTHS.MID_ACCENTS);
          this.addWorldAccent(strobe, 960, 148 + i * 320, 0.62, 0.78, 3.2, i * 2.1, {
            flicker: true,
            shakeFactorY: 1.0
          });
        }
        for (let i = 0; i < 3; i++) {
          const riftPool = this.scene.add
            .ellipse(0, 254 + i * 30, 82, 13, 0xb85cff, 0.13)
            .setDepth(STAGE_DEPTHS.ROAD_FX);
          this.addWorldAccent(riftPool, 640, 118 + i * 214, 1.0, 0.13, 2.6, i * 1.5, {
            rippleAmp: 3,
            rippleFreq: 2.5,
            lightningBoost: 0.22,
            shakeFactorY: 1.0
          });
        }

        // Rising violet/magenta rift sparks (18 -> 9 in Pi mode)
        for (let i = 0; i < 18; i++) {
          this.addWeatherRect(
            Math.random() * GAME_WIDTH,
            34 + Math.random() * 210,
            2,
            2,
            i % 2 === 0 ? 0xd088ff : 0xff77dd,
            0.66,
            STAGE_DEPTHS.WEATHER,
            0,
            -(22 + (i % 4) * 6),
            i,
            { swayAmp: 16, swayFreq: 2.4, minY: 16, maxY: 244, twinkleFreq: 5.5 }
          );
        }
        break;
      }

      case 'berlin_kotti_night': {
        // Distant club sky searchlights behind Berlin Fernsehturm + twinkling city windows
        this.addSweepBeam(118, 0, 26, 196, 0x38bdf8, 0.08, STAGE_DEPTHS.SKY_FX, 18, -16, 14, 0.65, 0);
        this.addSweepBeam(356, 0, 24, 196, 0xff3b70, 0.075, STAGE_DEPTHS.SKY_FX, 16, 14, 16, 0.55, 2.1);
        this.addCityWindowGlints([0x38bdf8, 0xffcf44, 0xff5a99]);

        // Warm Spati storefront neon flicker (960px period) + wet Kreuzberg neon road shimmer (ROAD_FX)
        const kottiColors = [0xffcf44, 0x38bdf8, 0xff4c7c];
        for (let i = 0; i < 4; i++) {
          const glow = this.scene.add
            .ellipse(0, 154, 58, 20, kottiColors[i % 3], 0.15)
            .setDepth(STAGE_DEPTHS.MID_ACCENTS);
          this.addWorldAccent(glow, 960, 128 + i * 240, 0.62, 0.15, 4.1 + i * 0.6, i * 1.8, {
            flicker: i === 1,
            shakeFactorY: 1.0
          });
        }
        for (let i = 0; i < 3; i++) {
          this.addWetNeonPuddle(116 + i * 214, 248 + i * 28, kottiColors[i], i * 1.9);
        }

        // Elevated U-Bahn viaduct warm headlight glide (2-car train streak)
        this.buildSubwayStreak(80, 11, 0xffe478, STAGE_DEPTHS.MID_ACCENTS, 2);

        // Electric-cyan mist/drizzle (14 -> 7 in Pi mode)
        for (let i = 0; i < 14; i++) {
          this.addWeatherRect(
            Math.random() * GAME_WIDTH,
            Math.random() * GAME_HEIGHT,
            1,
            9 + (i % 4) * 2,
            0x7ae8ff,
            0.22,
            STAGE_DEPTHS.WEATHER,
            -46,
            310 + (i % 3) * 22,
            i
          );
        }
        break;
      }

      case 'berlin_ubahn_express': {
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

      case 'berlin_fight_dome': {
        // Dramatic overhead Fight Dome floodlight cones + synced mat spotlight pools on ROAD_FX!
        this.addSweepBeam(110, 44, 36, 198, 0xfff0c2, 0.075, STAGE_DEPTHS.MID_DYNAMIC, 14, -10, 8, 0.7, 0, {
          y: 266,
          w: 94,
          h: 26,
          alpha: 0.1
        });
        this.addSweepBeam(240, 44, 44, 206, 0xfff5d6, 0.085, STAGE_DEPTHS.MID_DYNAMIC, 12, 0, 6, 0.5, 1.5, {
          y: 274,
          w: 112,
          h: 30,
          alpha: 0.12
        });
        this.addSweepBeam(370, 44, 36, 198, 0xff5a5a, 0.07, STAGE_DEPTHS.MID_DYNAMIC, 14, 10, 8, 0.85, 3.0, {
          y: 266,
          w: 94,
          h: 26,
          alpha: 0.095
        });

        this.skyFlashOverlay = this.scene.add
          .rectangle(0, 48, GAME_WIDTH, 168, 0xef4444, 0)
          .setOrigin(0, 0)
          .setScrollFactor(0)
          .setDepth(STAGE_DEPTHS.SKY_FX);
        this.managedObjects.push(this.skyFlashOverlay);

        // Rhythmic arena crowd camera flashbulbs across far-baki-crowd stands
        for (let i = 0; i < 5; i++) {
          const bulb = this.scene.add
            .rectangle(40 + i * 96, 94 + (i % 3) * 20, 3, 3, 0xfffbeb, 0)
            .setScrollFactor(0)
            .setDepth(STAGE_DEPTHS.FAR_LANDMARK + 1);
          this.managedObjects.push(bulb);
          this.crowdFlashbulbs.push({
            obj: bulb,
            cooldownSec: 0.35 + i * 0.42,
            alpha: 0
          });
        }

        // Rising crimson & amber fight-pit dust motes (16 -> 8 in Pi mode)
        for (let i = 0; i < 16; i++) {
          this.addWeatherRect(
            Math.random() * GAME_WIDTH,
            64 + Math.random() * 200,
            2,
            2,
            i % 2 === 0 ? 0xf97316 : 0xef4444,
            0.54,
            STAGE_DEPTHS.WEATHER,
            0,
            -(18 + (i % 4) * 5),
            i,
            { swayAmp: 12, swayFreq: 2.1, minY: 48, maxY: 274 }
          );
        }
        break;
      }

      case 'fantasy_emerald_meadow': {
        // Sunlit golden god-rays slanting over distant Hyrule spire + dappled floor sun-pools
        this.addSweepBeam(150, 0, 34, 210, 0xfef3b0, 0.07, STAGE_DEPTHS.SKY_FX, 6, -18, 3, 0.35, 0, {
          y: 256,
          w: 98,
          h: 22,
          alpha: 0.085
        });
        this.addSweepBeam(340, 0, 28, 210, 0xfde68a, 0.06, STAGE_DEPTHS.SKY_FX, 6, -18, 3, 0.3, 1.8, {
          y: 278,
          w: 88,
          h: 20,
          alpha: 0.075
        });

        // Hanging warm iron lantern glows along mossy stone arches (960px period)
        for (let i = 0; i < 4; i++) {
          const lantern = this.scene.add
            .ellipse(0, 146 + (i % 2) * 16, 30, 30, 0xffcf5c, 0.16)
            .setDepth(STAGE_DEPTHS.MID_ACCENTS);
          this.addWorldAccent(lantern, 960, 114 + i * 240, 0.62, 0.16, 3.1, i * 1.6, { shakeFactorY: 1.0 });
        }

        // Floating golden fireflies (12 -> 6 in Pi mode)
        for (let i = 0; i < 12; i++) {
          this.addWeatherRect(
            Math.random() * GAME_WIDTH,
            68 + Math.random() * 210,
            2,
            2,
            i % 3 === 0 ? 0xbbf7d0 : 0xfef08a,
            0.74,
            STAGE_DEPTHS.WEATHER,
            -6,
            -(12 + (i % 3) * 4),
            i,
            { swayAmp: 18, swayFreq: 1.9, minY: 54, maxY: 288, twinkleFreq: 4.2 }
          );
        }
        // Drifting sunlit meadow leaves & golden pollen (8 -> 4 in Pi mode)
        for (let i = 0; i < 8; i++) {
          const isLeaf = i % 2 === 0;
          this.addWeatherRect(
            Math.random() * GAME_WIDTH,
            64 + Math.random() * 220,
            isLeaf ? 4 : 2,
            2,
            isLeaf ? 0x6ee7b7 : 0xfde047,
            isLeaf ? 0.68 : 0.56,
            STAGE_DEPTHS.WEATHER,
            -(26 + (i % 3) * 10),
            16 + (i % 3) * 6,
            i + 12,
            {
              swayAmp: 22,
              swayFreq: 2.6,
              minY: 52,
              maxY: 326,
              spinRate: isLeaf ? 115 : 0
            }
          );
        }
        break;
      }

      case 'fantasy_sky_airship': {
        // Fast sunlit high-altitude cloud wisps streaming behind masts (Layer 1.5)
        for (let i = 0; i < 8; i++) {
          this.addWeatherRect(
            Math.random() * GAME_WIDTH,
            52 + (i % 4) * 32,
            34 + (i % 3) * 16,
            3,
            0xfff8dc,
            0.3,
            STAGE_DEPTHS.MID_DYNAMIC,
            -(135 + (i % 3) * 35),
            0,
            i,
            { minY: 48, maxY: 196 }
          );
        }
        // Whipping sky wind streaks & azure crystal sparkles across deck (10 -> 5 in Pi mode)
        for (let i = 0; i < 10; i++) {
          const isSpark = i % 2 === 1;
          this.addWeatherRect(
            Math.random() * GAME_WIDTH,
            80 + Math.random() * 220,
            isSpark ? 2 : 18,
            isSpark ? 2 : 1,
            isSpark ? 0x7dd3fc : 0xffffff,
            isSpark ? 0.68 : 0.24,
            STAGE_DEPTHS.WEATHER,
            isSpark ? -95 : -260,
            isSpark ? -14 : 6,
            i + 8,
            { swayAmp: isSpark ? 10 : 0, swayFreq: 3.0, minY: 52, maxY: 332, twinkleFreq: isSpark ? 6.0 : 0 }
          );
        }
        // Lower sky cloud wisps skimming beneath the bottom deck railing (subtle altitude depth)
        for (let i = 0; i < 4; i++) {
          this.addWeatherRect(
            Math.random() * GAME_WIDTH,
            340 + (i % 2) * 12,
            72 + (i % 3) * 26,
            10,
            0xe0f2fe,
            0.13,
            STAGE_DEPTHS.FOREGROUND - 2,
            -(190 + i * 28),
            0,
            i + 18,
            { minY: 336, maxY: 358, isPrimary: false }
          );
        }
        break;
      }

      case 'fantasy_retcon_throne': {
        // Periodic violet arcane storm lightning behind gothic lancet windows
        this.skyFlashOverlay = this.scene.add
          .rectangle(0, PARALLAX_BANDS.SKY.y, GAME_WIDTH, PARALLAX_BANDS.SKY.height, 0xd8b4fe, 0)
          .setOrigin(0, 0)
          .setScrollFactor(0)
          .setDepth(STAGE_DEPTHS.SKY_FX);
        this.managedObjects.push(this.skyFlashOverlay);

        // Flickering purple gothic wall braziers properly anchored on 960px midground period!
        const sconceXs = [115, 288, 480, 624];
        for (let i = 0; i < sconceXs.length; i++) {
          const torch = this.scene.add
            .ellipse(0, 146, 36, 42, 0xc084fc, 0.18)
            .setDepth(STAGE_DEPTHS.MID_ACCENTS);
          this.addWorldAccent(torch, 960, sconceXs[i], 0.62, 0.18, 5.4 + i * 0.7, i * 2.1, {
            flicker: true,
            shakeFactorY: 1.0
          });
        }

        // Stained-glass violet moonlight floor shafts on ROAD_FX (flare during arcane lightning!)
        for (let i = 0; i < 3; i++) {
          const shaft = this.scene.add
            .ellipse(0, 266 + (i % 2) * 22, 86, 24, 0xc084fc, 0.11)
            .setDepth(STAGE_DEPTHS.ROAD_FX);
          this.addWorldAccent(shaft, 640, 112 + i * 214, 1.0, 0.11, 1.8, i * 1.7, {
            lightningBoost: 0.24,
            shakeFactorY: 1.0
          });
        }

        // Swirling spiral arcane embers & golden sparks (18 -> 9 in Pi mode)
        for (let i = 0; i < 18; i++) {
          this.addWeatherRect(
            Math.random() * GAME_WIDTH,
            56 + Math.random() * 230,
            2,
            i % 4 === 0 ? 3 : 2,
            i % 3 === 0 ? 0xfacc15 : i % 2 === 0 ? 0xc084fc : 0xff77dd,
            0.72,
            STAGE_DEPTHS.WEATHER,
            0,
            -(22 + (i % 4) * 6),
            i,
            { swayAmp: 26, swayFreq: 3.1, minY: 42, maxY: 314, twinkleFreq: 6.4 }
          );
        }
        break;
      }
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
    for (const bulb of this.crowdFlashbulbs) {
      bulb.obj.setVisible(showSecondary);
    }
    if (this.skyFlashOverlay) {
      this.skyFlashOverlay.setVisible(showAtmo);
    }
    if (!showAtmo) {
      for (const part of this.subwaySweepParts) part.obj.setVisible(false);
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
      this.visuals.ambientPreset === 'fantasy_sky_airship' && this.atmoEnabled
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
      let farExtraY = airshipBob;
      // Subtle rhythmic cheering crowd bob inside the Underground Fight Dome (W2-3)
      if (this.visuals.ambientPreset === 'berlin_fight_dome' && this.atmoEnabled) {
        farExtraY = Math.sin(this.elapsedSec * 5.2) > 0.35 ? -1 : 0;
      }
      this.farTile.y = this.farBaseY - Math.round(shakeOy * 0.5) + farExtraY + farShiftY;
    }

    const worldShakeY = Math.round(shakeOy) + trainRumbleOy;

    if (this.midTile) {
      this.midTile.tilePositionX = Math.round(scrollX * this.visuals.midground.scrollFactorX);
      this.midTile.y = this.midBaseY - worldShakeY + midShiftY;
    }

    // Productized P17: slight progressive 3-stop RGB tinting preserving base spec.tint
    const skyBase = this.visuals.sky.tint ?? 0xffffff;
    const farBase = this.visuals.farLandmark.tint ?? 0xffffff;
    const midBase = this.visuals.midground.tint ?? 0xffffff;
    this.skyTile?.setTint(lerpRgb(skyBase, sampleThreeStop(this.journeyStops.sky, progress), 0.32));
    this.farTile?.setTint(lerpRgb(farBase, sampleThreeStop(this.journeyStops.far, progress), 0.32));
    this.midTile?.setTint(lerpRgb(midBase, sampleThreeStop(this.journeyStops.mid, progress), 0.26));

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

    // Visual Pitch P50: rainFloorRipples
    if (this.isWetPreset && this.rainRipples.length > 0) {
      const rippleMode = visualFlags.get('rainFloorRipples');
      const showRings = rippleMode === 'subtle_puddles';
      const showSheen = rippleMode === 'mist_shimmer';
      for (let i = 0; i < this.rainRipples.length; i++) {
        const r = this.rainRipples[i];
        r.obj.setVisible(showRings);
        if (showRings) {
          const cycle = (this.elapsedSec * r.speed + r.phase) % 1;
          const wrapX = (((r.baseX - scrollX) % 520) + 520) % 520 - 20;
          r.obj.setPosition(Math.round(wrapX), r.baseY - worldShakeY);
          r.obj.setScale(0.35 + cycle * 1.15, 0.35 + cycle * 0.9);
          r.obj.setAlpha((1 - cycle) * 0.52);
        }
        const sh = this.mistSheens[i];
        sh.obj.setVisible(showSheen);
        if (showSheen) {
          const sx = (((sh.offsetX - scrollX + Math.sin(this.elapsedSec * 1.1 + sh.phase) * 14) % sh.periodX) + sh.periodX) % sh.periodX - 40;
          sh.obj.setPosition(Math.round(sx), sh.baseY - worldShakeY);
          sh.obj.setAlpha(0.12 + 0.16 * (0.5 + 0.5 * Math.sin(this.elapsedSec * 2.8 + sh.phase)));
        }
      }
    }

    // Batch 09 P97: neonHorizonPulse
    const horizonMode = visualFlags.get('neonHorizonPulse');
    const showStorefront = horizonMode === 'storefront_glow';
    const showBeacons = horizonMode === 'skyline_strobe';
    for (let i = 0; i < this.storefrontGlows.length; i++) {
      const g = this.storefrontGlows[i];
      g.obj.setVisible(showStorefront);
      if (showStorefront) {
        const gx = (((g.offsetX - scrollX * 0.62) % g.periodX) + g.periodX) % g.periodX - 40;
        g.obj.setPosition(Math.round(gx), g.baseY - worldShakeY + midShiftY);
        g.obj.setAlpha(0.1 + 0.14 * (0.5 + 0.5 * Math.sin(this.elapsedSec * 2.6 + g.phase)));
      }
    }
    for (let i = 0; i < this.skylineBeacons.length; i++) {
      const b = this.skylineBeacons[i];
      b.obj.setVisible(showBeacons);
      if (showBeacons) {
        const bx = (((b.baseX - scrollX * 0.32) % 544) + 544) % 544 - 20;
        const pulse = Math.sin(this.elapsedSec * 4.5 + b.phase);
        b.obj.setPosition(Math.round(bx), b.baseY - Math.round(shakeOy * 0.5) + farShiftY);
        b.obj.setAlpha(pulse > 0.45 ? 0.92 : 0.14);
      }
    }

    // Batch 09 P98: ambientStageLife
    const lifeMode = visualFlags.get('ambientStageLife');
    const showWisps = lifeMode === 'city_drift';
    const showEmbers = lifeMode === 'ember_motes';
    for (let i = 0; i < this.driftParticles.length; i++) {
      const dp = this.driftParticles[i];
      const vis = dp.isEmber ? showEmbers : showWisps;
      dp.obj.setVisible(vis);
      if (vis) {
        dp.x += dp.vx * dtSec;
        dp.y += dp.vy * dtSec;
        if (dp.isEmber) {
          if (dp.y < 146) {
            dp.y = 216;
            dp.x = (dp.x + 83) % (GAME_WIDTH + 20);
          }
          if (dp.x > GAME_WIDTH + 12) dp.x = -12;
          dp.obj.setPosition(Math.round(dp.x + Math.sin(this.elapsedSec * 3.1 + dp.phase) * 4), Math.round(dp.y - worldShakeY));
          dp.obj.setAlpha(0.45 + 0.45 * (0.5 + 0.5 * Math.sin(this.elapsedSec * 5.2 + dp.phase)));
        } else {
          if (dp.x > GAME_WIDTH + 16) dp.x = -16;
          dp.obj.setPosition(Math.round(dp.x), Math.round(dp.y + Math.sin(this.elapsedSec * 1.9 + dp.phase) * 5 - worldShakeY));
          dp.obj.setAlpha(0.24 + 0.18 * (0.5 + 0.5 * Math.sin(this.elapsedSec * 2.4 + dp.phase)));
        }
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

    // 3. Periodic Multi-Car Clockwork Orange / Elevated Viaduct Light Sweep (W1-2 & W2-1)
    if (this.subwaySweepParts.length > 0) {
      if (this.subwaySweepTimer > 0) {
        this.subwaySweepTimer -= dtSec;
        if (this.subwaySweepTimer <= 0) {
          this.subwaySweepX = -60;
          for (const part of this.subwaySweepParts) part.obj.setVisible(true);
        }
      } else {
        this.subwaySweepX += 310 * dtSec;
        for (const part of this.subwaySweepParts) {
          part.obj.x = Math.round(this.subwaySweepX + part.offsetX);
          part.obj.y = part.baseY - worldShakeY;
        }
        if (this.subwaySweepX > GAME_WIDTH + 220) {
          for (const part of this.subwaySweepParts) part.obj.setVisible(false);
          this.subwaySweepTimer = 4.0 + Math.random() * 2.4;
        }
      }
    }

    // 4. Periodic Storm Lightning / Subtle Fight-Dome Bass Pulse
    if (this.skyFlashOverlay) {
      if (this.visuals.ambientPreset === 'berlin_fight_dome') {
        const beat = Math.max(0, Math.sin(this.elapsedSec * 7.8));
        this.skyFlashOverlay.setAlpha(beat * beat * 0.055);
      } else {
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

      // 7. Rhythmic Arena Crowd Camera Flashbulbs (W2-3 Fight Dome)
      for (const bulb of this.crowdFlashbulbs) {
        if (bulb.alpha > 0) {
          bulb.alpha = Math.max(0, bulb.alpha - dtSec * 9.5);
          bulb.obj.setAlpha(bulb.alpha);
        } else {
          bulb.cooldownSec -= dtSec;
          if (bulb.cooldownSec <= 0) {
            bulb.alpha = 0.92;
            bulb.obj.setPosition(
              Math.round(18 + Math.random() * (GAME_WIDTH - 36)),
              Math.round(78 + Math.random() * 82)
            );
            bulb.obj.setAlpha(bulb.alpha);
            bulb.cooldownSec = 0.45 + Math.random() * 1.45;
          }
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
    this.crowdFlashbulbs = [];
    this.subwaySweepParts = [];
    this.roadLightPools = [];
    this.rainRipples = [];
    this.mistSheens = [];
    this.storefrontGlows = [];
    this.skylineBeacons = [];
    this.driftParticles = [];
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
