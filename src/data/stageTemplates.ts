import { GAME_HEIGHT, STAGE_DEPTHS } from '../config/display';
import type {
  AmbientPresetId,
  ParallaxLayerSpec,
  StageMood,
  StageVisualTemplate
} from '../types/game';

/**
 * Vertical layout of the stage layers on the 480x360 canvas.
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
    alpha: 0.24,
    lockDimAlpha: 0.08
  }
} as const;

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

/** The new stage art carries its skyline inside a taller sky strip, so there is no far layer. */
const FULL_SKY = { y: 46, height: 166 } as const;

function streetTemplate(
  name: string,
  ambientPreset: AmbientPresetId,
  mood: StageMood,
  opts: { drift?: number; curb?: number; tint?: number; roadTint?: number; foreground?: string } = {}
): StageVisualTemplate {
  const tint = opts.tint === undefined ? {} : { tint: opts.tint };
  return {
    sky: skyLayer(`sky-${name}`, opts.drift ?? 5, { ...FULL_SKY, ...tint }),
    farLandmark: farLayer(''),
    midground: midLayer(`mid-${name}`, tint),
    road: roadLayer(`road-${name}`, opts.roadTint === undefined ? tint : { tint: opts.roadTint }),
    foreground: opts.foreground ? fgLayer(opts.foreground, { alpha: 0.22, lockDimAlpha: 0.08 }) : undefined,
    ambientPreset,
    mood,
    curbShadowAlpha: opts.curb ?? 0.3
  };
}

/** One look per campaign stage. */
export const STAGE_VISUAL_PRESETS: Record<AmbientPresetId, StageVisualTemplate> = {
  berlin_prenzlberg: streetTemplate('prenzlberg', 'berlin_prenzlberg', 'leaves', { curb: 0.22 }),
  berlin_club: streetTemplate('club', 'berlin_club', 'club', { curb: 0.34 }),
  berlin_ubahn: {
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
    foreground: fgLayer('fg-berlin-urban', { alpha: 0.22, lockDimAlpha: 0.08 }),
    ambientPreset: 'berlin_ubahn',
    mood: 'subway',
    curbShadowAlpha: 0.36
  },
  berlin_kotti: streetTemplate('kotti', 'berlin_kotti', 'drizzle', { curb: 0.34, foreground: 'fg-berlin-urban' }),
  glasgow_street: streetTemplate('glasgow', 'glasgow_street', 'rain', { curb: 0.34, foreground: 'fg-glasgow-street' }),
  glasgow_exchange: streetTemplate('exchange', 'glasgow_exchange', 'rain', { curb: 0.34 }),
  glasgow_brexit: streetTemplate('brexit', 'glasgow_brexit', 'none', { drift: 28 }),
  glasgow_cliff: streetTemplate('cliff', 'glasgow_cliff', 'storm', { drift: 16 }),
  realm_orcrimmar: streetTemplate('orcrimmar', 'realm_orcrimmar', 'embers', { curb: 0.24 }),
  realm_lair: streetTemplate('lair', 'realm_lair', 'embers', { drift: 0, curb: 0.34 }),
  realm_greengrill: streetTemplate('greengrill', 'realm_greengrill', 'leaves', { drift: 12, curb: 0.2, roadTint: 0xc4d0c0 }),
  realm_trailer: streetTemplate('greengrill', 'realm_trailer', 'embers', { drift: 9, curb: 0.3, tint: 0xffb48c }),
  realm_crystal: streetTemplate('crystaltemple', 'realm_crystal', 'sparkles', { drift: 0 }),
  realm_cathedral: {
    sky: skyLayer('sky-fantasy-storm', 18, { tint: 0xffb070 }),
    farLandmark: farLayer('far-fantasy-spires', { driftSpeedX: 6, tint: 0xffa060 }),
    midground: midLayer('mid-fantasy-throne', { tint: 0xffc89a }),
    road: roadLayer('road-throne', { tint: 0xffcfa4 }),
    foreground: fgLayer('fg-fantasy-throne', { alpha: 0.24, lockDimAlpha: 0.08 }),
    ambientPreset: 'realm_cathedral',
    mood: 'embers',
    curbShadowAlpha: 0.36
  },
  realm_vice: streetTemplate('vicebeach', 'realm_vice', 'breeze', { drift: 4, curb: 0.18, roadTint: 0xdccfe0 }),
  realm_vice_sky: streetTemplate('vicebeach', 'realm_vice_sky', 'none', { drift: 14 }),
  finale_fleet: streetTemplate('fleet', 'finale_fleet', 'breeze', { drift: 34 }),
  finale_draft: streetTemplate('fleet', 'finale_draft', 'storm', { drift: 60, curb: 0.36, tint: 0xd9c2ff })
};

export function buildStageTemplate(presetId: AmbientPresetId): StageVisualTemplate {
  return STAGE_VISUAL_PRESETS[presetId];
}
