import type { FighterId } from '../types/game';

export interface FistSocket {
  x: number;
  y: number;
}

export interface HeroWeaponSockets {
  idle: FistSocket;
  walk: FistSocket;
  jab: FistSocket;
  cross: FistSocket;
  blitz: FistSocket;
  jump: FistSocket;
  /** Per-frame hand sockets across the walk cycle (10f for v2.0 HD heroes, 8f for v1.2). */
  walkFrames?: FistSocket[];
  /** Per-frame hand sockets across the 6-frame v2.0 HD sprint cycle (frames 34..39). */
  sprintFrames?: FistSocket[];
  /** Raised over-shoulder backswing socket for Weapon Combat 2.0 windups. */
  weaponWindup?: FistSocket;
  /** Mid-swing horizontal breakdown socket (v2.0 HD frame 46). */
  weaponMid?: FistSocket;
  /** Extended forward cleave follow-through socket for Weapon Combat 2.0 slashes. */
  weaponCleave?: FistSocket;
}

/** Legacy alias kept for backwards compatibility. */
export type HeroSockets = HeroWeaponSockets;

/**
 * Auto-measured hand/fist grip offsets in 120x120 coordinates relative to
 * (sprite.worldX, sprite.groundY - z). Keeps 60x60 held weapons (grip 12,48) locked
 * cleanly inside the fighter's fist with zero floating!
 */
export const WEAPON_SOCKETS: Record<FighterId, HeroWeaponSockets> = {
  danny: {
    idle: { x: 18, y: 59 },
    walk: { x: 25, y: 48 },
    jab: { x: 38, y: 61 },
    cross: { x: 28, y: 60 },
    blitz: { x: 34, y: 50 },
    jump: { x: 24, y: 62 },
    walkFrames: [{ x: 25, y: 48 }, { x: 27, y: 50 }, { x: 20, y: 46 }, { x: 11, y: 46 }, { x: 13, y: 48 }, { x: 13, y: 47 }, { x: 15, y: 49 }, { x: 8, y: 44 }, { x: 21, y: 47 }, { x: 25, y: 49 }],
    sprintFrames: [{ x: 38, y: 56 }, { x: 23, y: 55 }, { x: 27, y: 57 }, { x: 27, y: 52 }, { x: 38, y: 55 }, { x: 38, y: 61 }],
    weaponWindup: { x: -12, y: 78 },
    weaponMid: { x: 26, y: 60 },
    weaponCleave: { x: 38, y: 44 }
  },
  brian: {
    idle: { x: 25, y: 60 },
    walk: { x: 27, y: 48 },
    jab: { x: 38, y: 62 },
    cross: { x: 28, y: 62 },
    blitz: { x: 36, y: 49 },
    jump: { x: 27, y: 62 },
    walkFrames: [{ x: 27, y: 48 }, { x: 30, y: 51 }, { x: 26, y: 50 }, { x: 15, y: 44 }, { x: 14, y: 49 }, { x: 14, y: 48 }, { x: 17, y: 50 }, { x: 16, y: 44 }, { x: 26, y: 49 }, { x: 28, y: 49 }],
    sprintFrames: [{ x: 38, y: 57 }, { x: 22, y: 57 }, { x: 26, y: 59 }, { x: 27, y: 54 }, { x: 38, y: 57 }, { x: 38, y: 62 }],
    weaponWindup: { x: -14, y: 84 },
    weaponMid: { x: 25, y: 62 },
    weaponCleave: { x: 38, y: 44 }
  },
  arin: {
    idle: { x: 26, y: 60 },
    walk: { x: 27, y: 48 },
    jab: { x: 38, y: 62 },
    cross: { x: 34, y: 62 },
    blitz: { x: 37, y: 46 },
    jump: { x: 28, y: 62 },
    walkFrames: [{ x: 27, y: 48 }, { x: 30, y: 51 }, { x: 26, y: 49 }, { x: 21, y: 56 }, { x: 22, y: 58 }, { x: 22, y: 58 }, { x: 24, y: 59 }, { x: 20, y: 53 }, { x: 25, y: 48 }, { x: 28, y: 50 }],
    sprintFrames: [{ x: 38, y: 60 }, { x: 22, y: 58 }, { x: 31, y: 61 }, { x: 29, y: 56 }, { x: 38, y: 58 }, { x: 38, y: 62 }],
    weaponWindup: { x: -18, y: 84 },
    weaponMid: { x: 25, y: 62 },
    weaponCleave: { x: 38, y: 44 }
  },
};
