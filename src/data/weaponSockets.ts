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
  /** Per-frame hand sockets across the 8-frame v1.2 walk cycle (indices 0..7). */
  walkFrames?: FistSocket[];
  /** Raised over-shoulder backswing socket for Weapon Combat 2.0 windups. */
  weaponWindup?: FistSocket;
  /** Extended forward cleave follow-through socket for Weapon Combat 2.0 slashes. */
  weaponCleave?: FistSocket;
}

/** Legacy alias kept for backwards compatibility. */
export type HeroSockets = HeroWeaponSockets;

/**
 * Auto-measured v1.2 hand/fist grip offsets in 120x120 coordinates relative to
 * (sprite.worldX, sprite.groundY - z). Keeps 60x60 held weapons (grip 12,48) locked
 * cleanly inside the fighter's fist with zero floating!
 */
export const WEAPON_SOCKETS: Record<FighterId, HeroWeaponSockets> = {
  danny: {
    idle: { x: 18, y: 60 },
    walk: { x: 11, y: 53 },
    jab: { x: 32, y: 61 },
    cross: { x: 29, y: 60 },
    blitz: { x: 31, y: 50 },
    jump: { x: 27, y: 62 },
    walkFrames: [{ x: 11, y: 53 }, { x: 10, y: 48 }, { x: 11, y: 47 }, { x: 11, y: 55 }, { x: 12, y: 53 }, { x: 11, y: 48 }, { x: 11, y: 47 }, { x: 10, y: 55 }],
    weaponWindup: { x: -6, y: 78 },
    weaponCleave: { x: 26, y: 44 }
  },
  brian: {
    idle: { x: 24, y: 62 },
    walk: { x: 15, y: 56 },
    jab: { x: 37, y: 62 },
    cross: { x: 32, y: 54 },
    blitz: { x: 31, y: 49 },
    jump: { x: 17, y: 44 },
    walkFrames: [{ x: 15, y: 56 }, { x: 14, y: 51 }, { x: 12, y: 50 }, { x: 13, y: 57 }, { x: 17, y: 56 }, { x: 14, y: 50 }, { x: 12, y: 49 }, { x: 13, y: 57 }],
    weaponWindup: { x: -6, y: 84 },
    weaponCleave: { x: 31, y: 44 }
  },
  arin: {
    idle: { x: 21, y: 62 },
    walk: { x: 16, y: 58 },
    jab: { x: 36, y: 62 },
    cross: { x: 36, y: 61 },
    blitz: { x: 33, y: 46 },
    jump: { x: 25, y: 62 },
    walkFrames: [{ x: 16, y: 58 }, { x: 15, y: 53 }, { x: 14, y: 51 }, { x: 16, y: 59 }, { x: 17, y: 58 }, { x: 15, y: 52 }, { x: 13, y: 51 }, { x: 15, y: 60 }],
    weaponWindup: { x: -11, y: 84 },
    weaponCleave: { x: 33, y: 44 }
  },
};
