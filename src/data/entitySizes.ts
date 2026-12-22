import type { EntitySizeClass, EntitySizeProfile } from '../types/game';

/**
 * Unified Variable Entity Size-Class Profiles calibrated for 480x360 modern-retro canvas.
 *
 * Dropping in future heavy characters, giant bosses, or colossi only requires setting
 * `sizeClass` (and optional `sizeOverride`) in data definitions — zero engine edits.
 */
export const ENTITY_SIZE_PROFILES: Record<EntitySizeClass, EntitySizeProfile> = {
  standard: {
    sizeClass: 'standard',
    frameWidth: 120,
    frameHeight: 120,
    footAnchorY: 114,
    targetHeightPx: 88,
    displayScale: 1.0,
    hurtboxRadiusX: 22,
    hurtboxDepthY: 16,
    hurtboxHeightZ: 78,
    shadowWidth: 38,
    shadowHeight: 10,
    hitFxOffsetY: -44,
    hitFlashScale: 1.0,
    knockbackResist: 0.0,
    superArmorHits: 0,
    meleeDepthToleranceY: 20,
    popupOffsetY: 96,
    strideCyclePx: 66
  },
  heavy: {
    sizeClass: 'heavy',
    frameWidth: 144,
    frameHeight: 144,
    footAnchorY: 136,
    targetHeightPx: 102,
    displayScale: 1.0,
    hurtboxRadiusX: 30,
    hurtboxDepthY: 20,
    hurtboxHeightZ: 94,
    shadowWidth: 50,
    shadowHeight: 13,
    hitFxOffsetY: -54,
    hitFlashScale: 1.2,
    knockbackResist: 0.35,
    superArmorHits: 1,
    meleeDepthToleranceY: 24,
    popupOffsetY: 112,
    strideCyclePx: 78
  },
  large_boss: {
    sizeClass: 'large_boss',
    frameWidth: 160,
    frameHeight: 160,
    footAnchorY: 152,
    targetHeightPx: 128,
    displayScale: 1.0,
    hurtboxRadiusX: 38,
    hurtboxDepthY: 26,
    hurtboxHeightZ: 118,
    shadowWidth: 64,
    shadowHeight: 16,
    hitFxOffsetY: -68,
    hitFlashScale: 1.45,
    knockbackResist: 0.65,
    superArmorHits: 2,
    meleeDepthToleranceY: 28,
    popupOffsetY: 138,
    strideCyclePx: 92
  },
  colossus: {
    sizeClass: 'colossus',
    frameWidth: 208,
    frameHeight: 208,
    footAnchorY: 198,
    targetHeightPx: 172,
    displayScale: 1.0,
    hurtboxRadiusX: 54,
    hurtboxDepthY: 34,
    hurtboxHeightZ: 156,
    shadowWidth: 96,
    shadowHeight: 22,
    hitFxOffsetY: -90,
    hitFlashScale: 1.85,
    knockbackResist: 0.9,
    superArmorHits: 3,
    meleeDepthToleranceY: 36,
    popupOffsetY: 180,
    strideCyclePx: 124
  }
};

/** Alias matching Combat/Art spec references */
export const SIZE_PROFILES = ENTITY_SIZE_PROFILES;

export interface SizeResolvableDef {
  sizeClass?: EntitySizeClass;
  sizeOverride?: Partial<EntitySizeProfile>;
  isBoss?: boolean;
  isMidBoss?: boolean;
  frameWidth?: number;
  frameHeight?: number;
  footAnchorY?: number;
  strideCyclePx?: number;
}

/**
 * Resolves a complete EntitySizeProfile from a FighterDef or EnemyDef,
 * falling back cleanly for legacy entries that omit `sizeClass`.
 */
export function resolveEntitySize(def: SizeResolvableDef): EntitySizeProfile {
  const inferredClass: EntitySizeClass =
    def.sizeClass ?? (def.isMidBoss ? 'heavy' : def.isBoss ? 'large_boss' : 'standard');
  const base = ENTITY_SIZE_PROFILES[inferredClass];
  const merged: EntitySizeProfile = {
    ...base,
    // The sheet decides the cell. A class default here cuts the sprite into pieces.
    ...(def.frameWidth !== undefined ? { frameWidth: def.frameWidth } : {}),
    ...(def.frameHeight !== undefined ? { frameHeight: def.frameHeight } : {}),
    ...(def.footAnchorY !== undefined ? { footAnchorY: def.footAnchorY } : {}),
    ...(def.strideCyclePx !== undefined ? { strideCyclePx: def.strideCyclePx } : {}),
    ...(def.sizeOverride ?? {})
  };
  return merged;
}
