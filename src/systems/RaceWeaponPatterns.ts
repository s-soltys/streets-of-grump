import type { SfxName } from '../audio/sfx';
import type { FighterId } from '../types/game';

/**
 * Shared Data-Driven Weapon & Turbo Configurations for Arcade Race/Shooter Modes.
 *
 * Designed to be consumed verbatim by both `HorizontalRaceScene` (W2-R: RIFT HIGHWAY)
 * and future `VerticalRaceScene` stages via `buildRaceShotSpecs()`.
 */

export type RaceProjectileShape = 'star' | 'kunai' | 'fireball' | 'lid';
export type RaceFireAxis = 'right' | 'up' | 'down';

export interface RaceWeaponPattern {
  fighterId: FighterId;
  /** Strictly printable ASCII label for HUD / callouts */
  weaponName: string;
  /** Fire cadence in milliseconds (supports tap and hold auto-fire) */
  cooldownMs: number;
  /** Base damage per projectile before Corvid Awakening (+15%) modifier */
  damage: number;
  /** Linear projectile travel speed in px/s */
  speedPx: number;
  /** Lateral spawn offsets perpendicular to fire direction (in px) */
  lateralOffsets: readonly number[];
  /** Firing spread angles in degrees relative to primary fire axis */
  anglesDeg: readonly number[];
  /** Whether each projectile pierces through multiple targets */
  piercing: boolean;
  /** Visual projectile geometry & color styling */
  shape: RaceProjectileShape;
  primaryColor: number;
  coreColor: number;
  radiusPx: number;
  /** Sound effect triggered when firing */
  sfx: SfxName;
}

export interface RaceTurboConfig {
  /** Total duration of forward surge & ramming shield in ms */
  durationMs: number;
  /** Invulnerability window during Turbo Ram Shield in ms */
  invulnMs: number;
  /** Full Turbo Gauge recharge duration in ms (0 -> 1) */
  rechargeMs: number;
  /** HP cost to activate Turbo Ram Shield (always 0 HP) */
  hpCost: number;
  /** Extra player forward steering burst velocity (px/s) during surge */
  surgeVelocityPx: number;
  /** Extra world scroll velocity boost (px/s) during surge */
  scrollBoostPx: number;
  /** Contact ram damage dealt to roadblocks, bikers, drones, and mines */
  ramDamage: number;
  /** Score bonus awarded on Turbo Ram kills */
  ramKillBonus: number;
}

export interface RacePhysicsConfig {
  /** Standard Jump hover-hop initial upward velocity (px/s) */
  jumpVz: number;
  /** Boost Ramp auto-launch upward velocity (px/s) */
  rampLaunchVz: number;
  /** Vertical Z-axis gravity acceleration (px/s^2) */
  gravityZ: number;
  /** Live driver swap cooldown in ms */
  swapCooldownMs: number;
  /** Post-hit invulnerability blink duration in ms */
  hitInvulnMs: number;
  /** Post-life-respawn invulnerability duration in ms */
  respawnInvulnMs: number;
  /** Damage multiplier bonus when Corvid Awakening story phase is active */
  corvidDamageMult: number;
}

export interface ResolvedRaceShotSpec {
  offsetX: number;
  offsetY: number;
  vx: number;
  vy: number;
  angleRad: number;
  damage: number;
  piercing: boolean;
  shape: RaceProjectileShape;
  primaryColor: number;
  coreColor: number;
  radiusPx: number;
}

export const RACE_WEAPON_PATTERNS: Readonly<Record<FighterId, RaceWeaponPattern>> = {
  danny: {
    fighterId: 'danny',
    weaponName: 'GLAM STAR WAVE',
    cooldownMs: 280,
    damage: 6,
    speedPx: 540,
    lateralOffsets: [-12, 12],
    anglesDeg: [0, 0],
    piercing: false,
    shape: 'star',
    primaryColor: 0xffd633,
    coreColor: 0xfff7c2,
    radiusPx: 7,
    sfx: 'rift_laser'
  },
  brian: {
    fighterId: 'brian',
    weaponName: 'PHANTOM KUNAI STREAM',
    cooldownMs: 200,
    damage: 6,
    speedPx: 660,
    lateralOffsets: [0],
    anglesDeg: [0],
    piercing: true,
    shape: 'kunai',
    primaryColor: 0xe63946,
    coreColor: 0xffc2c9,
    radiusPx: 6,
    sfx: 'weapon_throw'
  },
  arin: {
    fighterId: 'arin',
    weaponName: 'GRUMP FIREBALL SPREAD',
    cooldownMs: 440,
    damage: 8,
    speedPx: 480,
    lateralOffsets: [-4, 0, 4],
    anglesDeg: [-9, 0, 9],
    piercing: false,
    shape: 'fireball',
    primaryColor: 0xf59e0b,
    coreColor: 0xfff0a6,
    radiusPx: 8,
    sfx: 'rift_laser'
  },
  jimothy: {
    fighterId: 'jimothy',
    weaponName: 'BIN LID BARRAGE',
    cooldownMs: 360,
    damage: 9,
    speedPx: 520,
    lateralOffsets: [0],
    anglesDeg: [0],
    piercing: true,
    shape: 'lid',
    primaryColor: 0x9aa3b2,
    coreColor: 0xe8edf5,
    radiusPx: 9,
    sfx: 'weapon_throw'
  }
};

export const RACE_TURBO_CONFIG: Readonly<RaceTurboConfig> = {
  durationMs: 450,
  invulnMs: 380,
  rechargeMs: 3500,
  hpCost: 0,
  surgeVelocityPx: 150,
  scrollBoostPx: 180,
  ramDamage: 48,
  ramKillBonus: 400
};

export const RACE_PHYSICS_CONFIG: Readonly<RacePhysicsConfig> = {
  jumpVz: 390,
  rampLaunchVz: 510,
  gravityZ: 1080,
  swapCooldownMs: 600,
  hitInvulnMs: 950,
  respawnInvulnMs: 1800,
  corvidDamageMult: 1.15
};

/**
 * Returns the hero's race weapon pattern (falls back cleanly to Danny if unknown).
 */
export function getRaceWeaponPattern(fighterId: FighterId): RaceWeaponPattern {
  return RACE_WEAPON_PATTERNS[fighterId] ?? RACE_WEAPON_PATTERNS.danny;
}

/**
 * Expands a `RaceWeaponPattern` into concrete spawn offsets and velocity vectors
 * for either horizontal (`'right'`) or future vertical (`'up' | 'down'`) racing stages.
 */
export function buildRaceShotSpecs(
  pattern: RaceWeaponPattern,
  axis: RaceFireAxis = 'right',
  damageMultiplier = 1,
  forwardMuzzlePx = 28
): ResolvedRaceShotSpec[] {
  const count = Math.max(pattern.lateralOffsets.length, pattern.anglesDeg.length);
  const scaledDmg = Math.max(1, Math.round(pattern.damage * damageMultiplier));
  const baseRad = axis === 'right' ? 0 : axis === 'up' ? -Math.PI / 2 : Math.PI / 2;
  const specs: ResolvedRaceShotSpec[] = [];

  for (let i = 0; i < count; i++) {
    const lateral = pattern.lateralOffsets[i] ?? 0;
    const spreadDeg = pattern.anglesDeg[i] ?? 0;
    const angleRad = baseRad + (spreadDeg * Math.PI) / 180;
    const vx = Math.cos(angleRad) * pattern.speedPx;
    const vy = Math.sin(angleRad) * pattern.speedPx;

    let offsetX = 0;
    let offsetY = 0;
    if (axis === 'right') {
      offsetX = forwardMuzzlePx;
      offsetY = lateral;
    } else if (axis === 'up') {
      offsetX = lateral;
      offsetY = -forwardMuzzlePx;
    } else {
      offsetX = lateral;
      offsetY = forwardMuzzlePx;
    }

    specs.push({
      offsetX,
      offsetY,
      vx,
      vy,
      angleRad,
      damage: scaledDmg,
      piercing: pattern.piercing,
      shape: pattern.shape,
      primaryColor: pattern.primaryColor,
      coreColor: pattern.coreColor,
      radiusPx: pattern.radiusPx
    });
  }

  return specs;
}
