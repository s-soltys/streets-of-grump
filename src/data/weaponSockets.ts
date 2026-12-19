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
    idle: { x: 22, y: 60 },
    walk: { x: 16, y: 53 },
    jab: { x: 33, y: 60 },
    cross: { x: 31, y: 60 },
    blitz: { x: 31, y: 50 },
    jump: { x: 27, y: 60 },
    walkFrames: [{ x: 16, y: 53 }, { x: 19, y: 47 }, { x: 8, y: 34 }, { x: 16, y: 58 }, { x: 17, y: 54 }, { x: 20, y: 47 }, { x: 9, y: 34 }, { x: 15, y: 57 }],
    weaponWindup: { x: -8, y: 78 },
    weaponCleave: { x: 36, y: 39 }
  },
  brian: {
    idle: { x: 21, y: 60 },
    walk: { x: 11, y: 57 },
    jab: { x: 34, y: 60 },
    cross: { x: 34, y: 54 },
    blitz: { x: 31, y: 49 },
    jump: { x: 17, y: 40 },
    walkFrames: [{ x: 11, y: 57 }, { x: 14, y: 49 }, { x: 8, y: 34 }, { x: 10, y: 59 }, { x: 12, y: 56 }, { x: 14, y: 49 }, { x: 9, y: 34 }, { x: 9, y: 59 }],
    weaponWindup: { x: -15, y: 84 },
    weaponCleave: { x: 32, y: 43 }
  },
  arin: {
    idle: { x: 21, y: 60 },
    walk: { x: 12, y: 59 },
    jab: { x: 34, y: 60 },
    cross: { x: 35, y: 60 },
    blitz: { x: 33, y: 46 },
    jump: { x: 25, y: 60 },
    walkFrames: [{ x: 12, y: 59 }, { x: 16, y: 51 }, { x: 6, y: 34 }, { x: 10, y: 60 }, { x: 13, y: 58 }, { x: 16, y: 51 }, { x: 6, y: 34 }, { x: 9, y: 60 }],
    weaponWindup: { x: -17, y: 84 },
    weaponCleave: { x: 34, y: 45 }
  },
};
