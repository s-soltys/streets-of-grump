import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, STAGE_DEPTHS } from '../config/display';
import { PARALLAX_BANDS } from '../data/stageTemplates';
import { featureFlags } from './FeatureFlags';
import type { AmbientPresetId, ParallaxLayerSpec, StageVisualTemplate } from '../types/game';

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
}

interface WorldAccentNode {
  obj: Phaser.GameObjects.Rectangle | Phaser.GameObjects.Ellipse;
  periodX: number;
  offsetX: number;
  scrollFactorX: number;
  baseAlpha: number;
  pulseFreq: number;
  phase: number;
  flicker?: boolean;
}

interface SweepBeamNode {
  obj: Phaser.GameObjects.Rectangle;
  baseX: number;
  swayX: number;
  baseAngle: number;
  swayAngle: number;
  freq: number;
  phase: number;
  baseAlpha: number;
}

export interface StageFallbackKeys {
  skylineKey?: string;
  midBgKey?: string;
  roadKey?: string;
}

/**
 * Multi-Layer Parallax & Atmospheric Stage Renderer (v1.2, 480x360).
 *
 * Renders up to 5 true depth-separated parallax layers:
 *   Layer 0: Sky / Far Horizon (0.12x + continuous ambient drift)
 *   Layer 1: Mid-Far Silhouette Landmarks (0.32x, RGBA transparent upper sky)
 *   Layer 1.5: Dynamic between-layer set-pieces (passing yellow BVG U8 train, cloud streaks)
 *   Layer 2: Midground Street Facades / Architecture (0.62x, RGBA with sky/arch cutouts)
 *   Layer 2.5: Curb contact shadow & animated neon/torch/subway accents
 *   Layer 3: Playable Ground / Wide Road (1.00x, y=210..360)
 *   Layer 4: Foreground Parallax Silhouettes (1.22x, gated by `foregroundParallax`,
 *            auto-dims smoothly during locked combat arenas to preserve 100% fight readability!)
 *
 * Lightweight WebGL footprint: 5 TileSprite quads + <=24 pooled ambient rectangles (<=10 in Pi mode).
 */
export class StageParallaxRenderer {
  private readonly scene: Phaser.Scene;
  private readonly visuals: StageVisualTemplate;
  private readonly stageLength: number;

  private skyTile: Phaser.GameObjects.TileSprite | null = null;
  private farTile: Phaser.GameObjects.TileSprite | null = null;
  private midDynamicTile: Phaser.GameObjects.TileSprite | null = null;
  private midTile: Phaser.GameObjects.TileSprite | null = null;
  private roadTile: Phaser.GameObjects.TileSprite | null = null;
  private fgTile: Phaser.GameObjects.TileSprite | null = null;

  private curbShadows: Phaser.GameObjects.Rectangle[] = [];
  private skyFlashOverlay: Phaser.GameObjects.Rectangle | null = null;
  private subwaySweepBar: Phaser.GameObjects.Rectangle | null = null;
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
  private farBaseY: number;

  // Dynamic BVG U8 express train pass-by state (W2-2)
  private trainCycleTimer = 1.6;
  private trainActive = false;
  private trainX = GAME_WIDTH + 40;
  private trainHeadlight: Phaser.GameObjects.Rectangle | null = null;

  // Periodic storm lightning / subway sweep timers
  private lightningCooldownSec = 3.2;
  private lightningFlashAlpha = 0;
  private subwaySweepTimer = 2.0;
  private subwaySweepX = -120;

  // Reactive flag state + cleanup
  private fgEnabled: boolean;
  private atmoEnabled: boolean;
  private piPerfMode: boolean;
  private unsubscribers: Array<() => void> = [];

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
    this.farBaseY = visuals.farLandmark.y;

    this.fgEnabled = featureFlags.isEnabled('foregroundParallax');
    this.atmoEnabled = featureFlags.isEnabled('enhancedAtmosphere');
    this.piPerfMode = featureFlags.isEnabled('piPerformanceMode');

    this.buildParallaxLayers(fallbackKeys);
    this.buildCurbShadow();
    this.buildAtmosphere(visuals.ambientPreset);
    this.applyFlagVisibility();

    this.unsubscribers.push(
      featureFlags.subscribeKey('foregroundParallax', (enabled) => {
        this.fgEnabled = enabled;
        this.applyFlagVisibility();
      }),
      featureFlags.subscribeKey('enhancedAtmosphere', (enabled) => {
        this.atmoEnabled = enabled;
        this.applyFlagVisibility();
      }),
      featureFlags.subscribeKey('piPerformanceMode', (enabled) => {
        this.piPerfMode = enabled;
        this.applyFlagVisibility();
      })
    );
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

    // Layer 1.5: Dynamic between-layer set-piece (e.g. yellow BVG U8 express train)
    if (this.visuals.midDynamicKey && this.scene.textures.exists(this.visuals.midDynamicKey)) {
      const band = PARALLAX_BANDS.MID_DYNAMIC;
      this.midDynamicTile = this.scene.add
        .tileSprite(0, band.y, GAME_WIDTH, band.height, this.visuals.midDynamicKey)
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(band.depth)
        .setVisible(false);
      this.managedObjects.push(this.midDynamicTile);

      this.trainHeadlight = this.scene.add
        .rectangle(GAME_WIDTH, band.y + 62, 160, 74, 0xfff0a8, 0.24)
        .setOrigin(0, 0.5)
        .setScrollFactor(0)
        .setDepth(STAGE_DEPTHS.MID_DYNAMIC + 1)
        .setVisible(false);
      this.managedObjects.push(this.trainHeadlight);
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

    const upper = this.scene.add
      .rectangle(0, 208, GAME_WIDTH, 6, 0x05060e, baseAlpha)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(STAGE_DEPTHS.MID_ACCENTS);
    const lower = this.scene.add
      .rectangle(0, 214, GAME_WIDTH, 5, 0x05060e, baseAlpha * 0.45)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(STAGE_DEPTHS.MID_ACCENTS);

    this.curbShadows.push(upper, lower);
    this.managedObjects.push(upper, lower);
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
    opts?: { swayAmp?: number; swayFreq?: number; minY?: number; maxY?: number }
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
      isPrimary: index % 2 === 0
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
    flicker = false
  ): void {
    obj.setScrollFactor(0);
    this.managedObjects.push(obj);
    this.worldAccents.push({
      obj,
      periodX,
      offsetX,
      scrollFactorX,
      baseAlpha,
      pulseFreq,
      phase,
      flicker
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
    phase: number
  ): void {
    const obj = this.scene.add
      .rectangle(baseX, y, w, h, color, alpha)
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(depth)
      .setAngle(baseAngle);
    this.managedObjects.push(obj);
    this.sweepBeams.push({
      obj,
      baseX,
      swayX,
      baseAngle,
      swayAngle,
      freq,
      phase,
      baseAlpha: alpha
    });
  }

  private buildAtmosphere(preset: AmbientPresetId): void {
    switch (preset) {
      case 'glasgow_neon_rain': {
        // Distant crane red beacons on skyline
        for (let i = 0; i < 2; i++) {
          const beacon = this.scene.add
            .rectangle(0, 78 + i * 12, 4, 4, 0xff3b52, 0.72)
            .setDepth(STAGE_DEPTHS.SKY_FX);
          this.addWorldAccent(beacon, 384, 92 + i * 188, 0.32, 0.72, 2.2, i * 2.4, true);
        }
        // Flickering pub/chippy neon glows + wet street neon reflections
        const neonColors = [0x48e0f0, 0xffb84d, 0xff5a99];
        for (let i = 0; i < 3; i++) {
          const glow = this.scene.add
            .ellipse(0, 142 + (i % 2) * 14, 54, 22, neonColors[i], 0.14)
            .setDepth(STAGE_DEPTHS.MID_ACCENTS);
          this.addWorldAccent(glow, 480, 74 + i * 162, 0.62, 0.14, 3.6 + i * 0.9, i * 1.9, i === 0);

          const puddle = this.scene.add
            .ellipse(0, 246 + i * 32, 64, 10, neonColors[i], 0.11)
            .setDepth(STAGE_DEPTHS.MID_ACCENTS + 1);
          this.addWorldAccent(puddle, 512, 110 + i * 168, 1.0, 0.11, 2.4, i * 1.4, false);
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
        // Warm station lamp halos + Clockwork Orange passing train light sweep
        for (let i = 0; i < 3; i++) {
          const halo = this.scene.add
            .ellipse(0, 118 + (i % 2) * 18, 52, 26, 0xffa63d, 0.14)
            .setDepth(STAGE_DEPTHS.MID_ACCENTS);
          this.addWorldAccent(halo, 480, 84 + i * 160, 0.62, 0.14, 1.9, i * 1.7, false);
        }
        this.subwaySweepBar = this.scene.add
          .rectangle(-120, 168, 110, 44, 0xff8c2b, 0.22)
          .setScrollFactor(0)
          .setDepth(STAGE_DEPTHS.MID_DYNAMIC)
          .setVisible(false);
        this.managedObjects.push(this.subwaySweepBar);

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

        // Harbor crane warning strobes + purple water shimmer
        for (let i = 0; i < 2; i++) {
          const strobe = this.scene.add
            .rectangle(0, 92 + i * 16, 4, 4, 0xff4c5b, 0.78)
            .setDepth(STAGE_DEPTHS.MID_ACCENTS);
          this.addWorldAccent(strobe, 480, 128 + i * 240, 0.62, 0.78, 3.2, i * 2.1, true);
        }
        for (let i = 0; i < 2; i++) {
          const riftPool = this.scene.add
            .ellipse(0, 264 + i * 38, 76, 12, 0xb85cff, 0.11)
            .setDepth(STAGE_DEPTHS.MID_ACCENTS);
          this.addWorldAccent(riftPool, 512, 160 + i * 244, 1.0, 0.11, 2.8, i * 1.5, false);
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
            { swayAmp: 16, swayFreq: 2.4, minY: 16, maxY: 244 }
          );
        }
        break;
      }

      case 'berlin_kotti_night': {
        // Distant club sky searchlights behind Berlin Fernsehturm
        this.addSweepBeam(118, 0, 26, 190, 0x38bdf8, 0.08, STAGE_DEPTHS.SKY_FX, 18, -16, 14, 0.65, 0);
        this.addSweepBeam(356, 0, 24, 190, 0xff3b70, 0.075, STAGE_DEPTHS.SKY_FX, 16, 14, 16, 0.55, 2.1);

        // Warm Spati storefront neon flicker + elevated U-Bahn viaduct headlight glide
        const kottiColors = [0xffcf44, 0x38bdf8, 0xff4c7c];
        for (let i = 0; i < 3; i++) {
          const glow = this.scene.add
            .ellipse(0, 154, 58, 20, kottiColors[i], 0.15)
            .setDepth(STAGE_DEPTHS.MID_ACCENTS);
          this.addWorldAccent(glow, 480, 96 + i * 164, 0.62, 0.15, 4.1 + i, i * 1.8, i === 1);
        }
        this.subwaySweepBar = this.scene.add
          .rectangle(-120, 74, 92, 12, 0xffe478, 0.28)
          .setScrollFactor(0)
          .setDepth(STAGE_DEPTHS.MID_ACCENTS)
          .setVisible(false);
        this.managedObjects.push(this.subwaySweepBar);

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
        // Overhead fluorescent tunnel strip flicker
        for (let i = 0; i < 4; i++) {
          const tube = this.scene.add
            .rectangle(0, 62 + (i % 2) * 8, 56, 3, 0xbef8ff, 0.34)
            .setDepth(STAGE_DEPTHS.MID_ACCENTS);
          this.addWorldAccent(tube, 480, 48 + i * 120, 0.62, 0.34, 7.5 + i * 1.7, i * 1.3, i === 2);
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
        // Dramatic overhead Fight Dome floodlight cones + subtle crimson bass glow
        this.addSweepBeam(110, 40, 36, 198, 0xfff0c2, 0.075, STAGE_DEPTHS.MID_DYNAMIC, 10, -10, 8, 0.7, 0);
        this.addSweepBeam(240, 40, 44, 206, 0xfff5d6, 0.085, STAGE_DEPTHS.MID_DYNAMIC, 8, 0, 6, 0.5, 1.5);
        this.addSweepBeam(370, 40, 36, 198, 0xff5a5a, 0.07, STAGE_DEPTHS.MID_DYNAMIC, 10, 10, 8, 0.85, 3.0);

        this.skyFlashOverlay = this.scene.add
          .rectangle(0, 48, GAME_WIDTH, 168, 0xef4444, 0)
          .setOrigin(0, 0)
          .setScrollFactor(0)
          .setDepth(STAGE_DEPTHS.SKY_FX);
        this.managedObjects.push(this.skyFlashOverlay);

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
        // Sunlit golden god-rays slanting over distant Hyrule spire
        this.addSweepBeam(150, 0, 34, 210, 0xfef3b0, 0.07, STAGE_DEPTHS.SKY_FX, 6, -18, 3, 0.35, 0);
        this.addSweepBeam(340, 0, 28, 210, 0xfde68a, 0.06, STAGE_DEPTHS.SKY_FX, 6, -18, 3, 0.3, 1.8);

        // Hanging warm iron lantern glows along mossy stone arches
        for (let i = 0; i < 3; i++) {
          const lantern = this.scene.add
            .ellipse(0, 146 + (i % 2) * 16, 30, 30, 0xffcf5c, 0.16)
            .setDepth(STAGE_DEPTHS.MID_ACCENTS);
          this.addWorldAccent(lantern, 480, 114 + i * 162, 0.62, 0.16, 3.1, i * 1.6, false);
        }
        // Floating golden fireflies & emerald meadow motes (18 -> 9 in Pi mode)
        for (let i = 0; i < 18; i++) {
          this.addWeatherRect(
            Math.random() * GAME_WIDTH,
            68 + Math.random() * 210,
            2,
            2,
            i % 3 === 0 ? 0xbbf7d0 : 0xfef08a,
            0.72,
            STAGE_DEPTHS.WEATHER,
            -6,
            -(12 + (i % 3) * 4),
            i,
            { swayAmp: 18, swayFreq: 1.9, minY: 54, maxY: 288 }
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
            { swayAmp: isSpark ? 10 : 0, swayFreq: 3.0, minY: 52, maxY: 332 }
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

        // Flickering purple gothic wall braziers
        for (let i = 0; i < 3; i++) {
          const torch = this.scene.add
            .ellipse(0, 148, 34, 40, 0xc084fc, 0.18)
            .setDepth(STAGE_DEPTHS.MID_ACCENTS);
          this.addWorldAccent(torch, 320, 64 + i * 108, 0.62, 0.18, 5.4 + i * 0.8, i * 2.1, true);
        }
        // Rising arcane violet embers & golden sparks (18 -> 9 in Pi mode)
        for (let i = 0; i < 18; i++) {
          this.addWeatherRect(
            Math.random() * GAME_WIDTH,
            56 + Math.random() * 230,
            2,
            2,
            i % 3 === 0 ? 0xfacc15 : i % 2 === 0 ? 0xc084fc : 0xff77dd,
            0.68,
            STAGE_DEPTHS.WEATHER,
            0,
            -(20 + (i % 4) * 5),
            i,
            { swayAmp: 15, swayFreq: 2.3, minY: 42, maxY: 310 }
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
    }
    if (this.skyFlashOverlay) {
      this.skyFlashOverlay.setVisible(showAtmo);
    }
    if (this.subwaySweepBar && !showAtmo) {
      this.subwaySweepBar.setVisible(false);
    }
    if (!showAtmo) {
      if (this.midDynamicTile) this.midDynamicTile.setVisible(false);
      if (this.trainHeadlight) this.trainHeadlight.setVisible(false);
    }
  }

  public update(dtMs: number, scrollX: number, isLocked: boolean): void {
    const dtSec = dtMs / 1000;
    this.elapsedSec += dtSec;

    // 1. Update 5-Layer Parallax Tile Positions
    const skyDrift = this.visuals.sky.driftSpeedX ?? 0;
    if (skyDrift !== 0) {
      this.skyDriftAccum += skyDrift * dtSec;
    }
    if (this.skyTile) {
      this.skyTile.tilePositionX = Math.round(scrollX * this.visuals.sky.scrollFactorX + this.skyDriftAccum);
    }

    const farDrift = this.visuals.farLandmark.driftSpeedX ?? 0;
    if (farDrift !== 0) {
      this.farDriftAccum += farDrift * dtSec;
    }
    if (this.farTile) {
      this.farTile.tilePositionX = Math.round(
        scrollX * this.visuals.farLandmark.scrollFactorX + this.farDriftAccum
      );
      // Subtle rhythmic cheering crowd bob inside the Underground Fight Dome (W2-3)
      if (this.visuals.ambientPreset === 'berlin_fight_dome' && this.atmoEnabled) {
        const bob = Math.sin(this.elapsedSec * 5.2) > 0.35 ? -1 : 0;
        this.farTile.y = this.farBaseY + bob;
      }
    }

    if (this.midTile) {
      this.midTile.tilePositionX = Math.round(scrollX * this.visuals.midground.scrollFactorX);
    }

    if (this.roadTile) {
      this.roadTile.tilePositionX = Math.round(scrollX * this.visuals.road.scrollFactorX);
    }

    // Layer 4: Foreground Parallax Framing + smooth combat-lock readability auto-dim
    if (this.fgTile && this.fgEnabled) {
      this.fgTile.tilePositionX = Math.round(scrollX * (this.visuals.foreground?.scrollFactorX ?? 1.22));
      const targetAlpha = isLocked ? this.fgLockDimAlpha : this.fgBaseAlpha;
      const ease = 1 - Math.exp(-9 * dtSec);
      this.fgCurrentAlpha += (targetAlpha - this.fgCurrentAlpha) * ease;
      this.fgTile.setAlpha(this.fgCurrentAlpha);
    }

    if (!this.atmoEnabled) return;

    // 2. Dynamic Layer 1.5 BVG U8 Express Train Pass-By (W2-2)
    if (this.midDynamicTile) {
      if (!this.trainActive) {
        this.trainCycleTimer -= dtSec;
        if (this.trainCycleTimer <= 0) {
          this.trainActive = true;
          this.trainX = GAME_WIDTH + 60;
          this.midDynamicTile.setVisible(true);
          if (this.trainHeadlight) this.trainHeadlight.setVisible(true);
        }
      } else {
        this.trainX -= 380 * dtSec;
        this.midDynamicTile.x = Math.round(this.trainX);
        this.midDynamicTile.tilePositionX = Math.round(scrollX * 0.38);
        if (this.trainHeadlight) {
          this.trainHeadlight.x = Math.round(this.trainX - 150);
          this.trainHeadlight.setAlpha(0.18 + 0.1 * Math.sin(this.elapsedSec * 22));
        }
        if (this.trainX < -GAME_WIDTH - 240) {
          this.trainActive = false;
          this.trainCycleTimer = 3.8 + Math.random() * 2.4;
          this.midDynamicTile.setVisible(false);
          if (this.trainHeadlight) this.trainHeadlight.setVisible(false);
        }
      }
    }

    // 3. Periodic Subway / Elevated Viaduct Light Sweep (W1-2 & W2-1)
    if (this.subwaySweepBar) {
      if (this.subwaySweepTimer > 0) {
        this.subwaySweepTimer -= dtSec;
        if (this.subwaySweepTimer <= 0) {
          this.subwaySweepX = -120;
          this.subwaySweepBar.setVisible(true);
        }
      } else {
        this.subwaySweepX += 290 * dtSec;
        this.subwaySweepBar.x = Math.round(this.subwaySweepX);
        if (this.subwaySweepX > GAME_WIDTH + 140) {
          this.subwaySweepBar.setVisible(false);
          this.subwaySweepTimer = 4.2 + Math.random() * 2.5;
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

    // 5. World-Anchored Animated Midground Accents (neon flicker, beacons, torches, puddles)
    if (!this.piPerfMode) {
      for (const a of this.worldAccents) {
        const wrappedX =
          (((a.offsetX - scrollX * a.scrollFactorX) % a.periodX) + a.periodX) % a.periodX - 40;
        a.obj.x = Math.round(wrappedX);
        const wave = 0.65 + 0.35 * Math.sin(this.elapsedSec * a.pulseFreq + a.phase);
        const flick =
          a.flicker && Math.sin(this.elapsedSec * 29 + a.phase * 3.1) > 0.88 ? 0.25 : 1.0;
        a.obj.setAlpha(a.baseAlpha * wave * flick);
      }

      // 6. Sweeping Searchlights / Floodlights / Sun Shafts
      for (const b of this.sweepBeams) {
        const s = Math.sin(this.elapsedSec * b.freq + b.phase);
        b.obj.x = Math.round(b.baseX + s * b.swayX);
        b.obj.setAngle(b.baseAngle + s * b.swayAngle);
        b.obj.setAlpha(b.baseAlpha * (0.78 + 0.22 * Math.abs(Math.cos(this.elapsedSec * b.freq + b.phase))));
      }
    }

    // 7. Pooled Weather / Atmospheric Particles
    for (const p of this.weatherParticles) {
      if (this.piPerfMode && !p.isPrimary) continue;
      const obj = p.obj;
      obj.x += p.vx * dtSec;
      obj.y += p.vy * dtSec;
      if (p.swayAmp !== 0) {
        obj.x += Math.sin(this.elapsedSec * p.swayFreq + p.phase) * p.swayAmp * dtSec;
      }

      // Wrap vertically & horizontally across 480x360 viewport
      if (p.vy > 0 && obj.y > p.maxY) {
        obj.y = p.minY;
        obj.x = Math.random() * (GAME_WIDTH + 60);
      } else if (p.vy < 0 && obj.y < p.minY) {
        obj.y = p.maxY;
        obj.x = Math.random() * GAME_WIDTH;
      }
      if (p.vx < 0 && obj.x < -48) {
        obj.x = GAME_WIDTH + 24 + Math.random() * 40;
      } else if (p.vx > 0 && obj.x > GAME_WIDTH + 48) {
        obj.x = -24;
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
    for (const unsub of this.unsubscribers) unsub();
    this.unsubscribers = [];
    for (const obj of this.managedObjects) {
      if (obj && obj.scene) obj.destroy();
    }
    this.managedObjects = [];
    this.curbShadows = [];
    this.weatherParticles = [];
    this.worldAccents = [];
    this.sweepBeams = [];
    this.skyTile = null;
    this.farTile = null;
    this.midDynamicTile = null;
    this.midTile = null;
    this.roadTile = null;
    this.fgTile = null;
    this.skyFlashOverlay = null;
    this.subwaySweepBar = null;
    this.trainHeadlight = null;
  }
}
