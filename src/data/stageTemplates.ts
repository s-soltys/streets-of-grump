import { GAME_HEIGHT, STAGE_DEPTHS } from '../config/display';
import type {
  AmbientPresetId,
  ParallaxLayerSpec,
  StageDef,
  StageVisualTemplate,
  StageWeather
} from '../types/game';

/**
 * Canonical 5-layer vertical layout bands for the 480x360 Modern-Retro stage template.
 *
 * Layer 0 (Sky, 0.12x):          y=55..211  (768x156 seamless RGB + ambient drift, flush under HUD & into road top)
 * Layer 1 (Far Landmarks, 0.32x):y=48..212  (768x164 seamless RGBA, transparent upper sky)
 * Layer 2 (Midground, 0.62x):    y=48..214  (960x166 seamless RGBA, 30-45% sky/arch cutouts)
 * Layer 3 (Road/Ground, 1.00x):  y=210..360 (256x150 seamless RGB, top 0..12px curb edge)
 * Layer 4 (Foreground, 1.22x):   y=0..360   (960x360 sparse RGBA >=80% transparent, auto-dims on lock)
 */
export const PARALLAX_BANDS = {
  SKY: { y: 55, height: 156, scrollFactorX: 0.12, depth: STAGE_DEPTHS.SKY },
  FAR_LANDMARK: { y: 48, height: 164, scrollFactorX: 0.32, depth: STAGE_DEPTHS.FAR_LANDMARK },
  MID_DYNAMIC: { y: 82, height: 120, scrollFactorX: 0.38, depth: STAGE_DEPTHS.MID_DYNAMIC },
  MIDGROUND: { y: 48, height: 166, scrollFactorX: 0.62, depth: STAGE_DEPTHS.MIDGROUND },
  ROAD: { y: 210, height: 150, scrollFactorX: 1.0, depth: STAGE_DEPTHS.ROAD },
  FOREGROUND: {
    y: 0,
    height: GAME_HEIGHT,
    scrollFactorX: 1.22,
    depth: STAGE_DEPTHS.FOREGROUND,
    alpha: 0.46,
    lockDimAlpha: 0.14
  }
} as const;

export interface StageTemplateOverrides {
  sky?: Partial<ParallaxLayerSpec>;
  farLandmark?: Partial<ParallaxLayerSpec>;
  midground?: Partial<ParallaxLayerSpec>;
  road?: Partial<ParallaxLayerSpec>;
  foreground?: Partial<ParallaxLayerSpec> | null;
  midDynamicKey?: string;
  curbShadowAlpha?: number;
}

function skyLayer(textureKey: string, driftSpeedX: number, extra?: Partial<ParallaxLayerSpec>): ParallaxLayerSpec {
  return {
    textureKey,
    scrollFactorX: PARALLAX_BANDS.SKY.scrollFactorX,
    y: PARALLAX_BANDS.SKY.y,
    height: PARALLAX_BANDS.SKY.height,
    depth: PARALLAX_BANDS.SKY.depth,
    driftSpeedX,
    alpha: 1,
    ...extra
  };
}

function farLayer(textureKey: string, extra?: Partial<ParallaxLayerSpec>): ParallaxLayerSpec {
  return {
    textureKey,
    scrollFactorX: PARALLAX_BANDS.FAR_LANDMARK.scrollFactorX,
    y: PARALLAX_BANDS.FAR_LANDMARK.y,
    height: PARALLAX_BANDS.FAR_LANDMARK.height,
    depth: PARALLAX_BANDS.FAR_LANDMARK.depth,
    alpha: 1,
    ...extra
  };
}

function midLayer(textureKey: string, extra?: Partial<ParallaxLayerSpec>): ParallaxLayerSpec {
  return {
    textureKey,
    scrollFactorX: PARALLAX_BANDS.MIDGROUND.scrollFactorX,
    y: PARALLAX_BANDS.MIDGROUND.y,
    height: PARALLAX_BANDS.MIDGROUND.height,
    depth: PARALLAX_BANDS.MIDGROUND.depth,
    alpha: 1,
    ...extra
  };
}

function roadLayer(textureKey: string, extra?: Partial<ParallaxLayerSpec>): ParallaxLayerSpec {
  return {
    textureKey,
    scrollFactorX: PARALLAX_BANDS.ROAD.scrollFactorX,
    y: PARALLAX_BANDS.ROAD.y,
    height: PARALLAX_BANDS.ROAD.height,
    depth: PARALLAX_BANDS.ROAD.depth,
    alpha: 1,
    ...extra
  };
}

function fgLayer(textureKey: string, extra?: Partial<ParallaxLayerSpec>): ParallaxLayerSpec {
  return {
    textureKey,
    scrollFactorX: PARALLAX_BANDS.FOREGROUND.scrollFactorX,
    y: PARALLAX_BANDS.FOREGROUND.y,
    height: PARALLAX_BANDS.FOREGROUND.height,
    depth: PARALLAX_BANDS.FOREGROUND.depth,
    alpha: PARALLAX_BANDS.FOREGROUND.alpha,
    isForeground: true,
    lockDimAlpha: PARALLAX_BANDS.FOREGROUND.lockDimAlpha,
    ...extra
  };
}

/**
 * Reusable declarative visual templates for all 9 campaign stages.
 * Future Worlds 4+ can instantiate any preset with `buildStageTemplate(presetId, overrides)`
 * or compose new themes via `createCustomStageTemplate(...)`.
 */
export const STAGE_VISUAL_PRESETS: Record<AmbientPresetId, StageVisualTemplate> = {
  glasgow_neon_rain: {
    sky: skyLayer('sky-glasgow-night', 7),
    farLandmark: farLayer('far-glasgow-skyline'),
    midground: midLayer('mid-glasgow-street'),
    road: roadLayer('road-glasgow'),
    foreground: fgLayer('fg-glasgow-street', { alpha: 0.46, lockDimAlpha: 0.14 }),
    ambientPreset: 'glasgow_neon_rain',
    curbShadowAlpha: 0.34
  },
  glasgow_subway_plaza: {
    sky: skyLayer('sky-glasgow-night', 6),
    farLandmark: farLayer('far-glasgow-skyline'),
    midground: midLayer('mid-glasgow-subway'),
    road: roadLayer('road-subway'),
    foreground: fgLayer('fg-glasgow-street', { alpha: 0.44, lockDimAlpha: 0.14 }),
    ambientPreset: 'glasgow_subway_plaza',
    curbShadowAlpha: 0.32
  },
  glasgow_docks_rift: {
    sky: skyLayer('sky-glasgow-rift', 11),
    farLandmark: farLayer('far-glasgow-skyline', { tint: 0xdcc8ff }),
    midground: midLayer('mid-glasgow-docks'),
    road: roadLayer('road-docks'),
    foreground: fgLayer('fg-glasgow-docks', { alpha: 0.48, lockDimAlpha: 0.14 }),
    ambientPreset: 'glasgow_docks_rift',
    curbShadowAlpha: 0.34
  },
  berlin_kotti_night: {
    sky: skyLayer('sky-berlin-night', 8),
    farLandmark: farLayer('far-berlin-skyline'),
    midground: midLayer('mid-berlin-street'),
    road: roadLayer('road-berlin'),
    foreground: fgLayer('fg-berlin-urban', { alpha: 0.46, lockDimAlpha: 0.14 }),
    ambientPreset: 'berlin_kotti_night',
    curbShadowAlpha: 0.34
  },
  berlin_ubahn_express: {
    sky: skyLayer('sky-berlin-underground', 0, { scrollFactorX: 0.15 }),
    farLandmark: farLayer('sky-berlin-underground', {
      y: PARALLAX_BANDS.SKY.y,
      height: PARALLAX_BANDS.SKY.height,
      scrollFactorX: 0.3,
      alpha: 0.55,
      tint: 0x7694a8
    }),
    midDynamicKey: 'far-berlin-ubahn-train',
    midground: midLayer('mid-berlin-ubahn'),
    road: roadLayer('road-ubahn'),
    foreground: fgLayer('fg-berlin-urban', { alpha: 0.44, lockDimAlpha: 0.14 }),
    ambientPreset: 'berlin_ubahn_express',
    curbShadowAlpha: 0.36
  },
  berlin_fight_dome: {
    sky: skyLayer('sky-berlin-underground', 4, { scrollFactorX: 0.14 }),
    farLandmark: farLayer('far-baki-crowd', { scrollFactorX: 0.34 }),
    midground: midLayer('mid-baki-arena'),
    road: roadLayer('road-baki-arena'),
    foreground: fgLayer('fg-berlin-urban', {
      alpha: 0.42,
      lockDimAlpha: 0.12,
      tint: 0xffd8d8
    }),
    ambientPreset: 'berlin_fight_dome',
    curbShadowAlpha: 0.38
  },
  rift_highway: {
    sky: skyLayer('sky-rift-highway', 28, { scrollFactorX: 0.16 }),
    farLandmark: farLayer('far-berlin-skyline', { scrollFactorX: 0.36, tint: 0xd8b4fe }),
    midground: midLayer('mid-berlin-street', { scrollFactorX: 0.68, alpha: 0.72, tint: 0xc4b5fd }),
    road: roadLayer('road-rift-highway'),
    foreground: fgLayer('fg-berlin-urban', { alpha: 0.34, lockDimAlpha: 0.12, tint: 0xc084fc }),
    ambientPreset: 'rift_highway',
    curbShadowAlpha: 0.28
  },
  fantasy_emerald_meadow: {
    sky: skyLayer('sky-fantasy-meadow', 9),
    farLandmark: farLayer('far-fantasy-castle'),
    midground: midLayer('mid-fantasy-zelda'),
    road: roadLayer('road-zelda'),
    foreground: fgLayer('fg-fantasy-ruins', { alpha: 0.48, lockDimAlpha: 0.15 }),
    ambientPreset: 'fantasy_emerald_meadow',
    curbShadowAlpha: 0.24
  },
  fantasy_sky_airship: {
    sky: skyLayer('sky-fantasy-clouds', 34),
    farLandmark: farLayer('far-fantasy-islands', { driftSpeedX: 14 }),
    midground: midLayer('mid-fantasy-airship'),
    road: roadLayer('road-airship'),
    foreground: fgLayer('fg-fantasy-airship', { alpha: 0.46, lockDimAlpha: 0.14 }),
    ambientPreset: 'fantasy_sky_airship',
    curbShadowAlpha: 0.28
  },
  fantasy_retcon_throne: {
    sky: skyLayer('sky-fantasy-storm', 18),
    farLandmark: farLayer('far-fantasy-spires', { driftSpeedX: 6 }),
    midground: midLayer('mid-fantasy-throne'),
    road: roadLayer('road-throne'),
    foreground: fgLayer('fg-fantasy-throne', { alpha: 0.46, lockDimAlpha: 0.14 }),
    ambientPreset: 'fantasy_retcon_throne',
    curbShadowAlpha: 0.36
  }
};

/**
 * Clones a canonical stage visual preset and cleanly applies optional overrides.
 */
export function buildStageTemplate(
  presetId: AmbientPresetId,
  overrides?: StageTemplateOverrides
): StageVisualTemplate {
  const base = STAGE_VISUAL_PRESETS[presetId];
  const fg =
    overrides?.foreground === null
      ? undefined
      : base.foreground
        ? { ...base.foreground, ...(overrides?.foreground ?? {}) }
        : overrides?.foreground
          ? fgLayer(overrides.foreground.textureKey ?? 'fg-glasgow-street', overrides.foreground)
          : undefined;

  return {
    sky: { ...base.sky, ...(overrides?.sky ?? {}) },
    farLandmark: { ...base.farLandmark, ...(overrides?.farLandmark ?? {}) },
    midground: { ...base.midground, ...(overrides?.midground ?? {}) },
    road: { ...base.road, ...(overrides?.road ?? {}) },
    foreground: fg,
    midDynamicKey: overrides?.midDynamicKey !== undefined ? overrides.midDynamicKey : base.midDynamicKey,
    ambientPreset: base.ambientPreset,
    curbShadowAlpha: overrides?.curbShadowAlpha ?? base.curbShadowAlpha ?? 0.3
  };
}

/**
 * Declarative builder for brand-new future stages (Worlds 4+, bonus arenas, remixes).
 */
export function createCustomStageTemplate(config: {
  skyKey: string;
  farLandmarkKey: string;
  midgroundKey: string;
  roadKey: string;
  foregroundKey?: string;
  midDynamicKey?: string;
  ambientPreset: AmbientPresetId;
  skyDriftSpeedX?: number;
  farDriftSpeedX?: number;
  curbShadowAlpha?: number;
}): StageVisualTemplate {
  return {
    sky: skyLayer(config.skyKey, config.skyDriftSpeedX ?? 8),
    farLandmark: farLayer(config.farLandmarkKey, { driftSpeedX: config.farDriftSpeedX }),
    midground: midLayer(config.midgroundKey),
    road: roadLayer(config.roadKey),
    foreground: config.foregroundKey ? fgLayer(config.foregroundKey) : undefined,
    midDynamicKey: config.midDynamicKey,
    ambientPreset: config.ambientPreset,
    curbShadowAlpha: config.curbShadowAlpha ?? 0.3
  };
}

const WEATHER_TO_PRESET: Record<StageWeather, AmbientPresetId> = {
  rain: 'glasgow_neon_rain',
  subway_plaza: 'glasgow_subway_plaza',
  docks_rift: 'glasgow_docks_rift',
  berlin_night: 'berlin_kotti_night',
  ubahn_express: 'berlin_ubahn_express',
  club_lights: 'berlin_fight_dome',
  baki_arena: 'berlin_fight_dome',
  rift_highway: 'rift_highway',
  zelda_meadow: 'fantasy_emerald_meadow',
  airship_clouds: 'fantasy_sky_airship',
  throne_storm: 'fantasy_retcon_throne'
};

/**
 * Resolves a StageDef's visual template, falling back cleanly for legacy/minimal defs.
 */
export function resolveStageVisuals(stage: StageDef): StageVisualTemplate {
  if (stage.visuals) return stage.visuals;
  const preset = WEATHER_TO_PRESET[stage.weather] ?? 'glasgow_neon_rain';
  return buildStageTemplate(preset, {
    sky: { textureKey: stage.skylineKey },
    midground: { textureKey: stage.midBgKey },
    road: { textureKey: stage.roadKey }
  });
}
