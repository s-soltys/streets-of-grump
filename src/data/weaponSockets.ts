import type { FighterId } from '../types/game';

export type WeaponGripArchetype = 'melee_light' | 'melee_heavy' | 'ranged_gun' | 'thrown_pack';

/** Column index inside public/assets/sprites/hand-clasps.png (64x96, 4x6 of 16x16). */
export type HandClaspStyle = 0 | 1 | 2 | 3; // 0:melee_closed | 1:heavy_twohand | 2:gun_trigger | 3:throw_pinch

export const HAND_CLASPS_SHEET = {
  frameWidth: 16,
  frameHeight: 16,
  cols: 4,
  rows: 6,
  totalFrames: 24
} as const;

export interface FistSocket {
  x: number;
  y: number;
}

export interface HandSocketPose {
  x: number;
  y: number;
  behindBody?: boolean;
  claspStyle?: HandClaspStyle;
}

export interface HeroWeaponFlair {
  meleeIdleDeg: number;
  heavyIdleDeg: number;
  heavyBehindBody: boolean;
  lightReverseGrip?: boolean;
  specialColor: number;
}

export interface HeroWeaponRig {
  /** Row index inside public/assets/sprites/hand-clasps.png (0=danny, 1=brian, 2=arin, 3=jimothy, 4..5=future heroes). */
  handClaspRow: number;
  flair: HeroWeaponFlair;
  /** Guide-anchored dominant NEAR-hand pixel socket per 64-frame index (0..63), guaranteed alpha > 0! */
  byFrame: Partial<Record<number, HandSocketPose>>;
  // --- Legacy fields preserved 100% for backwards compatibility ---
  idle: FistSocket;
  walk: FistSocket;
  jab: FistSocket;
  cross: FistSocket;
  blitz: FistSocket;
  jump: FistSocket;
  /** Per-frame hand sockets across the 10-frame HD walk cycle (frames 0..7, 29, 30). */
  walkFrames?: FistSocket[];
  /** Per-frame hand sockets across the 6-frame HD sprint cycle (frames 34..39). */
  sprintFrames?: FistSocket[];
  /** Raised over-shoulder backswing socket for Weapon Combat 2.0 windups (f22). */
  weaponWindup?: FistSocket;
  /** Mid-swing horizontal breakdown socket (f46). */
  weaponMid?: FistSocket;
  /** Extended forward cleave follow-through socket (f23). */
  weaponCleave?: FistSocket;
}

/** Legacy aliases kept for full backwards compatibility across Fighter.ts & studio.ts. */
export type HeroWeaponSockets = HeroWeaponRig;
export type HeroSockets = HeroWeaponRig;

/**
 * Guide-Anchored dominant NEAR-hand grip offsets in 120x120 coordinates relative to
 * (sprite.worldX, sprite.groundY - z). Strictly inset on opaque hand pixels (alpha > 0)
 * across all 64 hero frames with zero hand-swapping or floating air sockets!
 */
export const WEAPON_SOCKETS: Record<FighterId, HeroWeaponRig> = {
  danny: {
    handClaspRow: 0,
    flair: { meleeIdleDeg: -16, heavyIdleDeg: -22, heavyBehindBody: false, lightReverseGrip: false, specialColor: 0xfacc15 },
    byFrame: {
      0: { x: -14, y: 36 }, 1: { x: -17, y: 37 }, 2: { x: -15, y: 37 }, 3: { x: -8, y: 35 },
      4: { x: 1, y: 36 }, 5: { x: 7, y: 38 }, 6: { x: 8, y: 41 }, 7: { x: 7, y: 40 },
      8: { x: 6, y: 46 }, 9: { x: 5, y: 47 }, 10: { x: 5, y: 47 }, 11: { x: 5, y: 48 },
      12: { x: -18, y: 39 }, 13: { x: -3, y: 21 }, 14: { x: 11, y: 24 }, 15: { x: -5, y: 38 },
      16: { x: 0, y: 41 }, 17: { x: 28, y: 60 }, 18: { x: 25, y: 59 }, 19: { x: -7, y: 38 },
      20: { x: -8, y: 39 }, 21: { x: 27, y: 49 }, 22: { x: -25, y: 77 }, 23: { x: 28, y: 58 },
      24: { x: 0, y: 39 }, 25: { x: 26, y: 59 }, 26: { x: 26, y: 56 }, 27: { x: 3, y: 1 },
      28: { x: 8, y: 48 }, 29: { x: 0, y: 37 }, 30: { x: -8, y: 35 }, 31: { x: 6, y: 44 },
      32: { x: -6, y: 33 }, 33: { x: 3, y: 34 }, 34: { x: -8, y: 35 }, 35: { x: -4, y: 38 },
      36: { x: 12, y: 51 }, 37: { x: 13, y: 52 }, 38: { x: 12, y: 50 }, 39: { x: -4, y: 37 },
      40: { x: 23, y: 35 }, 41: { x: -11, y: 12 }, 42: { x: 16, y: 30 }, 43: { x: 7, y: 46 },
      44: { x: -1, y: 41 }, 45: { x: 3, y: 38 }, 46: { x: 26, y: 58 }, 47: { x: -17, y: 41 },
      48: { x: 24, y: 55 }, 49: { x: 15, y: 48 }, 50: { x: 24, y: 57 }, 51: { x: -27, y: 51 },
      52: { x: -6, y: 36 }, 53: { x: 28, y: 59 }, 54: { x: 22, y: 46 }, 55: { x: 11, y: 48 },
      56: { x: 16, y: 48, claspStyle: 0 }, 57: { x: 17, y: 47, claspStyle: 1 }, 58: { x: 21, y: 54, claspStyle: 2 }, 59: { x: 17, y: 54, claspStyle: 2 },
      60: { x: -24, y: 82, claspStyle: 3 }, 61: { x: 25, y: 54, claspStyle: 3 }, 62: { x: -7, y: 37, claspStyle: 0 }, 63: { x: 25, y: 45, claspStyle: 0 },
      64: { x: 5, y: 48 }, 65: { x: 6, y: 45 }, 66: { x: 5, y: 46 }, 67: { x: 5, y: 46 },
      68: { x: 6, y: 7 }, 69: { x: 18, y: 12 }, 70: { x: 3, y: 42 }, 71: { x: -11, y: 34 },
      72: { x: 1, y: 29 }, 73: { x: -1, y: 30 }, 74: { x: 17, y: 40 }, 75: { x: 14, y: 43 },
      76: { x: -13, y: 35 }, 77: { x: 6, y: 43 }, 78: { x: -26, y: 41 }, 79: { x: -8, y: 40 },
      80: { x: 24, y: 57 }, 81: { x: 21, y: 54 }, 82: { x: -4, y: 40 }, 83: { x: 2, y: 41 },
      84: { x: 19, y: 48 }, 85: { x: -6, y: 40 }, 86: { x: 22, y: 44 }, 87: { x: 23, y: 45 },
      88: { x: 22, y: 55 }, 89: { x: 20, y: 50 }, 90: { x: 20, y: 51 }, 91: { x: 23, y: 78 },
      92: { x: 30, y: 57 }, 93: { x: 22, y: 48 }, 94: { x: 2, y: 38 }, 95: { x: 19, y: 49 },
      96: { x: 12, y: 91 }, 97: { x: 18, y: 54 }, 98: { x: -6, y: 37 }, 99: { x: 16, y: 41 }
    },
    idle: { x: 5, y: 50 },
    walk: { x: -4, y: 36 },
    jab: { x: 44, y: 59 },
    cross: { x: 29, y: 59 },
    blitz: { x: 37, y: 50 },
    jump: { x: 8, y: 56 },
    walkFrames: [{ x: -14, y: 36 }, { x: -17, y: 37 }, { x: -15, y: 37 }, { x: -8, y: 35 }, { x: 1, y: 36 }, { x: 7, y: 38 }, { x: 8, y: 41 }, { x: 7, y: 40 }, { x: 0, y: 37 }, { x: -8, y: 35 }],
    sprintFrames: [{ x: -8, y: 35 }, { x: -4, y: 38 }, { x: 5, y: 46 }, { x: 12, y: 51 }, { x: 13, y: 52 }, { x: 12, y: 50 }, { x: 5, y: 46 }, { x: -4, y: 37 }],
    weaponWindup: { x: -15, y: 71 },
    weaponMid: { x: 27, y: 60 },
    weaponCleave: { x: 41, y: 39 }
  },
  brian: {
    handClaspRow: 1,
    flair: { meleeIdleDeg: -20, heavyIdleDeg: -18, heavyBehindBody: false, lightReverseGrip: true, specialColor: 0xef4444 },
    byFrame: {
      0: { x: -4, y: 37 }, 1: { x: -5, y: 38 }, 2: { x: -5, y: 39 }, 3: { x: 3, y: 40 },
      4: { x: 9, y: 46 }, 5: { x: 13, y: 51 }, 6: { x: 17, y: 54 }, 7: { x: 13, y: 53 },
      8: { x: 6, y: 48 }, 9: { x: 5, y: 50 }, 10: { x: 6, y: 51 }, 11: { x: 4, y: 58 },
      12: { x: -20, y: 51 }, 13: { x: 4, y: 43 }, 14: { x: 21, y: 21 }, 15: { x: 4, y: 42 },
      16: { x: -2, y: 42 }, 17: { x: 42, y: 62 }, 18: { x: 26, y: 62 }, 19: { x: -18, y: 57 },
      20: { x: 21, y: 58 }, 21: { x: 33, y: 40 }, 22: { x: -22, y: 80 }, 23: { x: 40, y: 43 },
      24: { x: 21, y: 26 }, 25: { x: 23, y: 45 }, 26: { x: -9, y: 56 }, 27: { x: 15, y: 6 },
      28: { x: 15, y: 66 }, 29: { x: 9, y: 48 }, 30: { x: 5, y: 41 }, 31: { x: 6, y: 47 },
      32: { x: -4, y: 33 }, 33: { x: 4, y: 47 }, 34: { x: -1, y: 37 }, 35: { x: 14, y: 42 },
      36: { x: 26, y: 55 }, 37: { x: 26, y: 54 }, 38: { x: 22, y: 48 }, 39: { x: 4, y: 38 },
      40: { x: 38, y: 40 }, 41: { x: 1, y: 28 }, 42: { x: 20, y: 28 }, 43: { x: 6, y: 44 },
      44: { x: -9, y: 44 }, 45: { x: 0, y: 39 }, 46: { x: 23, y: 62 }, 47: { x: -24, y: 39 },
      48: { x: 37, y: 61 }, 49: { x: 12, y: 51 }, 50: { x: 33, y: 59 }, 51: { x: -38, y: 53 },
      52: { x: 6, y: 42 }, 53: { x: 22, y: 46 }, 54: { x: -5, y: 56 }, 55: { x: 15, y: 66 },
      56: { x: 9, y: 54, claspStyle: 0 }, 57: { x: 14, y: 48, claspStyle: 1 }, 58: { x: 18, y: 56, claspStyle: 2 }, 59: { x: 13, y: 57, claspStyle: 2 },
      60: { x: -26, y: 86, claspStyle: 3 }, 61: { x: 29, y: 56, claspStyle: 3 }, 62: { x: 0, y: 27, claspStyle: 0 }, 63: { x: 33, y: 48, claspStyle: 0 }
    },
    idle: { x: 6, y: 48 },
    walk: { x: -4, y: 37 },
    jab: { x: 42, y: 62 },
    cross: { x: 26, y: 62 },
    blitz: { x: 33, y: 40 },
    jump: { x: 4, y: 58 },
    walkFrames: [{ x: -4, y: 37 }, { x: -5, y: 38 }, { x: -5, y: 39 }, { x: 3, y: 40 }, { x: 9, y: 46 }, { x: 13, y: 51 }, { x: 17, y: 54 }, { x: 13, y: 53 }, { x: 9, y: 48 }, { x: 5, y: 41 }],
    sprintFrames: [{ x: -1, y: 37 }, { x: 14, y: 42 }, { x: 26, y: 55 }, { x: 26, y: 54 }, { x: 22, y: 48 }, { x: 4, y: 38 }],
    weaponWindup: { x: -22, y: 80 },
    weaponMid: { x: 23, y: 62 },
    weaponCleave: { x: 40, y: 43 }
  },
  arin: {
    handClaspRow: 2,
    flair: { meleeIdleDeg: -18, heavyIdleDeg: -114, heavyBehindBody: true, lightReverseGrip: false, specialColor: 0xf97316 },
    byFrame: {
      0: { x: -3, y: 38 }, 1: { x: -7, y: 39 }, 2: { x: -5, y: 40 }, 3: { x: 4, y: 41 },
      4: { x: 10, y: 46 }, 5: { x: 15, y: 52 }, 6: { x: 15, y: 56 }, 7: { x: 15, y: 54 },
      8: { x: -5, y: 62 }, 9: { x: -5, y: 61 }, 10: { x: -5, y: 60 }, 11: { x: 3, y: 57 },
      12: { x: -23, y: 47 }, 13: { x: -21, y: 44 }, 14: { x: 4, y: 8 }, 15: { x: -11, y: 48 },
      16: { x: -1, y: 61 }, 17: { x: 46, y: 65 }, 18: { x: 36, y: 64 }, 19: { x: 2, y: 24 },
      20: { x: 21, y: 98 }, 21: { x: 41, y: 46 }, 22: { x: -22, y: 82 }, 23: { x: 46, y: 44 },
      24: { x: 37, y: 53 }, 25: { x: 12, y: 18 }, 26: { x: 8, y: 96 }, 27: { x: 20, y: 7 },
      28: { x: 27, y: 83 }, 29: { x: 12, y: 49 }, 30: { x: 5, y: 43 }, 31: { x: -5, y: 61 },
      32: { x: -7, y: 32 }, 33: { x: 3, y: 47 }, 34: { x: -12, y: 40 }, 35: { x: 1, y: 45 },
      36: { x: 24, y: 59 }, 37: { x: 25, y: 57 }, 38: { x: 21, y: 53 }, 39: { x: -4, y: 43 },
      40: { x: 42, y: 43 }, 41: { x: 6, y: 31 }, 42: { x: 19, y: 39 }, 43: { x: -9, y: 60 },
      44: { x: -1, y: 49 }, 45: { x: -21, y: 42 }, 46: { x: 44, y: 64 }, 47: { x: -37, y: 58 },
      48: { x: 44, y: 65 }, 49: { x: -2, y: 57 }, 50: { x: 32, y: 65 }, 51: { x: -13, y: 62 },
      52: { x: -6, y: 48 }, 53: { x: 12, y: 18 }, 54: { x: 11, y: 96 }, 55: { x: 27, y: 84 },
      56: { x: 13, y: 52, claspStyle: 0 }, 57: { x: -3, y: 47, claspStyle: 1 }, 58: { x: 19, y: 58, claspStyle: 2 }, 59: { x: 15, y: 59, claspStyle: 2 },
      60: { x: -29, y: 89, claspStyle: 3 }, 61: { x: 39, y: 55, claspStyle: 3 }, 62: { x: -1, y: 95, claspStyle: 0 }, 63: { x: 19, y: 35, claspStyle: 0 }
    },
    idle: { x: -5, y: 62 },
    walk: { x: -3, y: 38 },
    jab: { x: 46, y: 65 },
    cross: { x: 36, y: 64 },
    blitz: { x: 41, y: 46 },
    jump: { x: 3, y: 57 },
    walkFrames: [{ x: -3, y: 38 }, { x: -7, y: 39 }, { x: -5, y: 40 }, { x: 4, y: 41 }, { x: 10, y: 46 }, { x: 15, y: 52 }, { x: 15, y: 56 }, { x: 15, y: 54 }, { x: 12, y: 49 }, { x: 5, y: 43 }],
    sprintFrames: [{ x: -12, y: 40 }, { x: 1, y: 45 }, { x: 24, y: 59 }, { x: 25, y: 57 }, { x: 21, y: 53 }, { x: -4, y: 43 }],
    weaponWindup: { x: -22, y: 82 },
    weaponMid: { x: 44, y: 64 },
    weaponCleave: { x: 46, y: 44 }
  },
  // Printed by `tools/build_jimothy.py --sockets`. 100..117 belong to jimothy-armed.png.
  jimothy: {
    handClaspRow: 3,
    flair: { meleeIdleDeg: -14, heavyIdleDeg: -26, heavyBehindBody: false, lightReverseGrip: false, specialColor: 0x9bd36a },
    byFrame: {
      0: { x: 1, y: 4 }, 1: { x: 0, y: 5 }, 2: { x: 7, y: 8 }, 3: { x: 14, y: 9 }, 4: { x: 20, y: 7 }, 5: { x: 22, y: 3 },
      6: { x: 18, y: 2 }, 7: { x: 14, y: 2 }, 8: { x: 9, y: 2 }, 9: { x: 9, y: 2 }, 10: { x: 9, y: 2 }, 11: { x: 29, y: 29 },
      12: { x: 21, y: 7 }, 13: { x: 36, y: 24 }, 14: { x: 29, y: 3 }, 15: { x: 18, y: 7 }, 16: { x: 12, y: 15 }, 17: { x: 38, y: 26 },
      18: { x: 9, y: 2 }, 19: { x: 12, y: 2 }, 20: { x: 35, y: 9 }, 21: { x: 6, y: 15 }, 22: { x: 17, y: 60 }, 23: { x: 35, y: 14 },
      24: { x: 9, y: 2 }, 25: { x: 38, y: 26 }, 26: { x: 9, y: 62 }, 27: { x: 6, y: 12 }, 28: { x: 6, y: 20 }, 29: { x: 9, y: 2 },
      30: { x: 5, y: 2 }, 31: { x: 9, y: 2 }, 32: { x: 9, y: 2 }, 33: { x: 24, y: 17 }, 34: { x: 6, y: 7 }, 35: { x: 12, y: 9 },
      36: { x: 23, y: 6 }, 37: { x: 23, y: 3 }, 38: { x: 15, y: 2 }, 39: { x: 2, y: 3 }, 40: { x: 17, y: 2 }, 41: { x: 6, y: 15 },
      42: { x: 9, y: 2 }, 43: { x: 9, y: 2 }, 44: { x: 20, y: 57 }, 45: { x: 24, y: 14 }, 46: { x: 38, y: 28 }, 47: { x: 9, y: 2 },
      48: { x: 35, y: 28 }, 49: { x: 20, y: 8 }, 50: { x: 9, y: 2 }, 51: { x: 13, y: 2 }, 52: { x: 12, y: 5 }, 53: { x: 36, y: 21 },
      54: { x: 33, y: 23 }, 55: { x: 6, y: 20 }, 56: { x: 27, y: 20 }, 57: { x: 25, y: 16 }, 58: { x: 35, y: 24 }, 59: { x: 32, y: 26 },
      60: { x: 13, y: 61 }, 61: { x: 38, y: 27 }, 62: { x: 25, y: 19 }, 63: { x: 37, y: 16 }, 64: { x: 9, y: 2 }, 65: { x: 9, y: 2 },
      66: { x: 18, y: 8 }, 67: { x: 8, y: 3 }, 68: { x: 6, y: 15 }, 69: { x: 6, y: 15 }, 70: { x: 30, y: 24 }, 71: { x: 23, y: 11 },
      72: { x: 26, y: 24 }, 73: { x: 33, y: 16 }, 74: { x: 9, y: 2 }, 75: { x: 27, y: 13 }, 76: { x: 18, y: 12 }, 77: { x: 9, y: 2 },
      78: { x: 26, y: 28 }, 79: { x: 31, y: 19 }, 80: { x: 32, y: 15 }, 81: { x: 9, y: 2 }, 82: { x: 27, y: 58 }, 83: { x: 32, y: 3 },
      84: { x: 13, y: 2 }, 85: { x: 12, y: 2 }, 86: { x: 6, y: 15 }, 87: { x: 6, y: 15 }, 88: { x: 35, y: 27 }, 89: { x: 33, y: 25 },
      90: { x: 33, y: 21 }, 91: { x: 22, y: 59 }, 92: { x: 9, y: 2 }, 93: { x: 9, y: 2 }, 94: { x: -3, y: 15 }, 95: { x: 28, y: 11 },
      96: { x: 6, y: 20 }, 97: { x: 33, y: 25 }, 98: { x: 27, y: 55 }, 99: { x: 36, y: 22 }, 100: { x: 26, y: 20 }, 101: { x: 26, y: 20 },
      102: { x: 26, y: 21 }, 103: { x: 26, y: 20 }, 104: { x: 26, y: 20 }, 105: { x: 26, y: 20 }, 106: { x: 26, y: 20 }, 107: { x: 26, y: 21 },
      108: { x: 26, y: 20 }, 109: { x: 26, y: 20 }, 110: { x: 28, y: 20 }, 111: { x: 28, y: 20 }, 112: { x: 28, y: 20 }, 113: { x: 28, y: 20 },
      114: { x: 28, y: 20 }, 115: { x: 28, y: 20 }, 116: { x: 28, y: 20 }, 117: { x: 28, y: 20 }
    },
    idle: { x: 27, y: 20 },
    walk: { x: 26, y: 20 },
    jab: { x: 38, y: 26 },
    cross: { x: 38, y: 28 },
    blitz: { x: 35, y: 14 },
    jump: { x: 29, y: 29 }
  }
};

/** Canonical alias for the unified 64-frame hero weapon rig table. */
export const HERO_WEAPON_RIGS: Record<FighterId, HeroWeaponRig> = WEAPON_SOCKETS;

export interface WeaponRigInput {
  heroId: FighterId | string;
  state: string;
  frameIdx: number;
  /** Normalized [0..1] progress within timed combat/throw/shoot states (default 0). */
  progress?: number;
  /** Elapsed time in ms for gentle idle/walk weapon sway (default 0). */
  timeMs?: number;
  /** Facing direction: +1 right, -1 left. */
  facing: 1 | -1;
  /** World anchor X (fighter render X + lunge X). */
  anchorX: number;
  /** World ground/foot baseline Y (fighter groundY - z). */
  anchorY: number;
  /** Fighter uniform sprite display scale (default 1). */
  spriteScale?: number;
  /** Weapon grip archetype (default 'melee_light'). */
  gripArchetype?: WeaponGripArchetype;
  /** Optional specific weapon id (e.g. 'kunai', 'kunai_pack', 'buster_blade') for hero flair. */
  weaponId?: string;
  /** Per-weapon handle grip X in 60x60 held-weapons.png cell pixels (default 12). */
  gripX?: number;
  /** Per-weapon handle grip Y in 60x60 held-weapons.png cell pixels (default 48). */
  gripY?: number;
  /** Per-weapon muzzle/tip X in 60x60 held-weapons.png cell pixels (optional). */
  muzzleX?: number;
  /** Per-weapon muzzle/tip Y in 60x60 held-weapons.png cell pixels (optional). */
  muzzleY?: number;
  /** Weapon sprite scale relative to spriteScale (default 1). */
  weaponScale?: number;
  /** Optional extra horizontal recoil pullback px on ranged firing. */
  recoilPx?: number;
  /** Continuous wrist track, applied before computing the weapon tip. */
  swingAngleDeg?: number;
}

export interface WeaponRigTransform {
  visible: boolean;
  x: number;
  y: number;
  /** Signed angle in degrees for facing=+1. */
  angleDeg: number;
  /** Pre-multiplied Phaser sprite angle (`facing * angleDeg`). */
  worldAngleDeg: number;
  weaponDepthOff: number;
  claspDepthOff: number;
  claspVisible: boolean;
  handClaspRow: number;
  claspStyle: HandClaspStyle;
  claspFrame: number;
  behindBody: boolean;
  muzzleX: number;
  muzzleY: number;
}

const WALK_SEQ_10 = [0, 1, 2, 3, 4, 5, 6, 7, 29, 30] as const;

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeInCubic(t: number): number {
  const c = clamp01(t);
  return c * c * c;
}

function easeOutExpo(t: number): number {
  const c = clamp01(t);
  return c >= 1 ? 1 : 1 - Math.pow(2, -10 * c);
}

function easeOutQuart(t: number): number {
  const c = clamp01(t);
  const inv = 1 - c;
  return 1 - inv * inv * inv * inv;
}

export function getHeroWeaponRig(heroId: FighterId | string): HeroWeaponRig {
  return WEAPON_SOCKETS[heroId as FighterId] ?? WEAPON_SOCKETS.danny;
}

function defaultClaspStyleForArchetype(archetype: WeaponGripArchetype): HandClaspStyle {
  if (archetype === 'melee_heavy') return 1;
  if (archetype === 'ranged_gun') return 2;
  if (archetype === 'thrown_pack') return 3;
  return 0;
}

function isWeaponHiddenFrame(state: string, frameIdx: number, p: number, archetype: WeaponGripArchetype): boolean {
  // Hide held weapon on knockdown, unarmed specials, unarmed throw, dodge roll, and KO
  if (
    state === 'ko' ||
    state === 'knockdown' ||
    state === 'dodge' ||
    state === 'special_def' ||
    state === 'special_off' ||
    state === 'throw' ||
    state === 'grapple'
  ) {
    return true;
  }
  if (
    frameIdx === 24 ||
    frameIdx === 25 ||
    frameIdx === 26 ||
    frameIdx === 27 ||
    frameIdx === 47 ||
    frameIdx === 53 ||
    frameIdx === 54 ||
    (frameIdx >= 40 && frameIdx <= 43)
  ) {
    return true;
  }
  // Hide thrown weapon right after snap-flick release (f61 at p >= 0.28)
  if ((state === 'weapon_throw' || state === 'weapon_throw_pack') && frameIdx === 61 && p >= 0.28) {
    return true;
  }
  if (archetype === 'thrown_pack' && frameIdx === 61 && p >= 0.28) {
    return true;
  }
  return false;
}

/**
 * Shared frame-locked weapon & foreground hand-clasp rig solver used by BOTH Fighter.ts
 * and studio.ts! Weapon handle ALWAYS locks 1:1 onto byFrame[frameIdx] (zero telekinetic
 * floating at any speedMult!), while wrist angle sweeps smoothly per archetype & hero flair.
 * Pass an optional reusable `out` object in hot game loops for zero per-frame allocations.
 */
export function resolveWeaponRigTransform(
  input: WeaponRigInput,
  out?: WeaponRigTransform
): WeaponRigTransform {
  const res: WeaponRigTransform = out ?? {
    visible: false,
    x: 0,
    y: 0,
    angleDeg: 0,
    worldAngleDeg: 0,
    weaponDepthOff: 0.45,
    claspDepthOff: 0.55,
    claspVisible: false,
    handClaspRow: 0,
    claspStyle: 0,
    claspFrame: 0,
    behindBody: false,
    muzzleX: 0,
    muzzleY: 0
  };

  const rig = getHeroWeaponRig(input.heroId);
  const archetype: WeaponGripArchetype = input.gripArchetype ?? 'melee_light';
  const p = clamp01(input.progress ?? 0);
  const timeMs = input.timeMs ?? 0;
  const facing = input.facing;
  const scale = input.spriteScale ?? 1;
  const weaponScale = (input.weaponScale ?? 1) * scale;
  const frameIdx = input.frameIdx;
  const state = input.state;

  const defaultStyle = defaultClaspStyleForArchetype(archetype);
  res.handClaspRow = rig.handClaspRow;

  if (isWeaponHiddenFrame(state, frameIdx, p, archetype)) {
    res.visible = false;
    res.claspVisible = false;
    res.x = Math.round(input.anchorX);
    res.y = Math.round(input.anchorY - rig.idle.y * scale);
    res.angleDeg = 0;
    res.worldAngleDeg = 0;
    res.weaponDepthOff = 0.45;
    res.claspDepthOff = 0.55;
    res.claspStyle = defaultStyle;
    res.claspFrame = rig.handClaspRow * HAND_CLASPS_SHEET.cols + defaultStyle;
    res.behindBody = false;
    res.muzzleX = res.x;
    res.muzzleY = res.y;
    return res;
  }

  // 1. Frame-locked dominant NEAR-hand socket (ZERO telekinetic position drift!)
  const pose: HandSocketPose = rig.byFrame[frameIdx] ?? rig.byFrame[8] ?? rig.idle;
  let sockX = pose.x;
  let sockY = pose.y;
  if (input.recoilPx && (frameIdx === 59 || state === 'weapon_shoot')) {
    sockX -= input.recoilPx;
  }

  // 2. Clasp style & behind-body heavy shoulder-rest detection
  let claspStyle: HandClaspStyle = defaultStyle;
  if (frameIdx === 58 || frameIdx === 59) {
    claspStyle = 2;
  } else if (frameIdx === 60 || frameIdx === 61) {
    claspStyle = 3;
  } else if (frameIdx === 57) {
    claspStyle = 1;
  } else if (pose.claspStyle !== undefined && archetype === 'melee_light') {
    claspStyle = pose.claspStyle;
  }

  const isHeavyCarry = archetype === 'melee_heavy';
  const behindBody = Boolean(
    isHeavyCarry &&
      rig.flair.heavyBehindBody &&
      (frameIdx === 57 || frameIdx === 8 || frameIdx === 9 || frameIdx === 10 || frameIdx === 31)
  );

  // 3. Archetype + State + Hero Flair wrist rotation angle
  const reverseGrip = Boolean(
    rig.flair.lightReverseGrip &&
      (archetype === 'thrown_pack' ||
        input.weaponId === 'kunai' ||
        input.weaponId === 'kunai_pack' ||
        (archetype === 'melee_light' && input.weaponId === 'club_mate'))
  );
  const baseIdleDeg =
    archetype === 'ranged_gun'
      ? 0
      : behindBody
        ? rig.flair.heavyIdleDeg
        : reverseGrip
          ? 136
          : isHeavyCarry
            ? rig.flair.heavyIdleDeg
            : rig.flair.meleeIdleDeg;

  let angleDeg = baseIdleDeg + Math.sin(timeMs * 0.004) * (archetype === 'ranged_gun' ? 1.2 : 2.2);
  let claspVisible = true;

  const walkPos = (WALK_SEQ_10 as readonly number[]).indexOf(frameIdx);
  if (frameIdx === 58 || state === 'weapon_aim') {
    angleDeg = archetype === 'ranged_gun' ? 0 : -10;
  } else if (frameIdx === 59) {
    // Snappy 1-frame firing kickback (barrel kicks up -8 deg!)
    angleDeg = archetype === 'ranged_gun' ? -8 : -20;
  } else if (frameIdx === 60) {
    angleDeg = archetype === 'ranged_gun' ? -52 : -82;
  } else if (frameIdx === 61) {
    angleDeg = archetype === 'ranged_gun' ? 14 : 34;
    claspVisible = false; // open release fingers!
  } else if (frameIdx === 57) {
    angleDeg = behindBody ? rig.flair.heavyIdleDeg : rig.flair.heavyIdleDeg + Math.sin(timeMs * 0.0035) * 1.8;
  } else if (frameIdx === 56) {
    angleDeg = baseIdleDeg + Math.sin(timeMs * 0.004) * 2.0;
  } else if (frameIdx === 62) {
    // Per-hero Signature Weapon Special Windup
    if (input.heroId === 'danny') angleDeg = archetype === 'ranged_gun' ? -24 : -118;
    else if (input.heroId === 'brian') angleDeg = archetype === 'ranged_gun' ? 12 : 118;
    else angleDeg = archetype === 'ranged_gun' ? -36 : -112;
  } else if (frameIdx === 63) {
    // Per-hero Signature Weapon Special Peak
    if (input.heroId === 'danny') angleDeg = archetype === 'ranged_gun' ? -4 : 42;
    else if (input.heroId === 'brian') angleDeg = archetype === 'ranged_gun' ? 0 : 45;
    else angleDeg = archetype === 'ranged_gun' ? 4 : 88;
  } else if (state === 'weapon_swing_1' || state === 'weapon_swing') {
    if (frameIdx === 22) {
      angleDeg = lerpNum(-42, -84, easeInCubic(p / 0.28));
    } else if (frameIdx === 46) {
      angleDeg = lerpNum(-34, 34, easeOutExpo((p - 0.22) / 0.26));
    } else if (frameIdx === 23) {
      angleDeg = lerpNum(44, 78, easeOutExpo((p - 0.44) / 0.30));
    } else {
      angleDeg = lerpNum(68, 42, (p - 0.70) / 0.30);
    }
  } else if (state === 'weapon_swing_2') {
    if (frameIdx === 23) {
      angleDeg = lerpNum(62, 86, easeInCubic(p / 0.28));
    } else if (frameIdx === 46) {
      angleDeg = lerpNum(56, -24, easeOutExpo((p - 0.24) / 0.32));
    } else if (frameIdx === 22) {
      angleDeg = lerpNum(-36, -74, easeOutExpo((p - 0.54) / 0.26));
    } else {
      angleDeg = lerpNum(-64, -26, (p - 0.78) / 0.22);
    }
  } else if (state === 'weapon_swing_3') {
    if (frameIdx === 19 || frameIdx === 22) {
      angleDeg = lerpNum(-54, -124, easeInCubic(p / 0.34));
    } else if (frameIdx === 46) {
      angleDeg = lerpNum(-56, 38, easeOutQuart((p - 0.32) / 0.20));
    } else if (frameIdx === 23) {
      angleDeg = lerpNum(48, 96, easeOutQuart((p - 0.48) / 0.30));
    } else {
      angleDeg = lerpNum(90, 62, (p - 0.76) / 0.24);
    }
  } else if (state === 'weapon_jump') {
    if (frameIdx === 33 || frameIdx === 11) angleDeg = -84;
    else if (frameIdx === 46) angleDeg = 22;
    else angleDeg = 76;
  } else if (state === 'weapon_blitz' || state === 'blitz') {
    angleDeg = archetype === 'ranged_gun' ? -2 : 42;
  } else if (state === 'weapon_throw') {
    angleDeg = frameIdx === 22 || frameIdx === 60 ? -96 : 32;
  } else if (walkPos !== -1) {
    const sway = Math.sin((walkPos / 10) * Math.PI * 2);
    angleDeg = archetype === 'ranged_gun' ? sway * 4 : baseIdleDeg + sway * 7;
  } else if (frameIdx >= 34 && frameIdx <= 39) {
    const sIdx = frameIdx - 34;
    const sway = Math.sin((sIdx / 6) * Math.PI * 2);
    angleDeg = archetype === 'ranged_gun' ? -4 + sway * 5 : (behindBody ? rig.flair.heavyIdleDeg + sway * 4 : -18 + sway * 9);
  } else if (frameIdx === 11 || frameIdx === 12 || frameIdx === 13 || frameIdx === 33) {
    angleDeg = archetype === 'ranged_gun' ? 8 : -44;
  } else if (frameIdx === 14) {
    angleDeg = 22;
  } else if (frameIdx === 15 || frameIdx === 52) {
    angleDeg = -42;
  } else if (frameIdx === 22) {
    angleDeg = -84;
  } else if (frameIdx === 46) {
    angleDeg = 24;
  } else if (frameIdx === 23) {
    angleDeg = 74;
  } else if (frameIdx === 17 || frameIdx === 18 || frameIdx === 48 || frameIdx === 50) {
    angleDeg = archetype === 'ranged_gun' ? 0 : 40;
  }

  const wx = Math.round(input.anchorX + facing * sockX * scale);
  const wy = Math.round(input.anchorY - sockY * scale);
  angleDeg = input.swingAngleDeg ?? angleDeg;
  const worldAngleDeg = facing * angleDeg;

  // 4. Exact world-space muzzle / weapon tip coordinates (rotated around weapon grip origin!)
  // Defaults match exact Wave 6B #176 measured held-weapons.png (720x60) cell coordinates!
  const gripX = input.gripX ?? (archetype === 'ranged_gun' ? 16 : archetype === 'thrown_pack' ? 18 : 12);
  const gripY = input.gripY ?? (archetype === 'ranged_gun' ? 38 : archetype === 'thrown_pack' ? 44 : 48);
  const muzzleSrcX = input.muzzleX ?? (archetype === 'ranged_gun' ? 56 : archetype === 'thrown_pack' ? 41 : 50);
  const muzzleSrcY = input.muzzleY ?? (archetype === 'ranged_gun' ? 27 : archetype === 'thrown_pack' ? 20 : 10);
  const dxLocal = facing * (muzzleSrcX - gripX) * weaponScale;
  const dyLocal = (muzzleSrcY - gripY) * weaponScale;
  const rad = (worldAngleDeg * Math.PI) / 180;
  const cosR = Math.cos(rad);
  const sinR = Math.sin(rad);
  const muzzleX = Math.round(wx + dxLocal * cosR - dyLocal * sinR);
  const muzzleY = Math.round(wy + dxLocal * sinR + dyLocal * cosR);

  res.visible = true;
  res.x = wx;
  res.y = wy;
  res.angleDeg = angleDeg;
  res.worldAngleDeg = worldAngleDeg;
  res.weaponDepthOff = behindBody ? -0.15 : 0.45;
  res.claspDepthOff = behindBody ? 0.55 : 0.55;
  res.claspVisible = claspVisible;
  res.claspStyle = claspStyle;
  res.claspFrame = rig.handClaspRow * HAND_CLASPS_SHEET.cols + claspStyle;
  res.behindBody = behindBody;
  res.muzzleX = muzzleX;
  res.muzzleY = muzzleY;
  return res;
}
