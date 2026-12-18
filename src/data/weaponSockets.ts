import type { FighterId } from '../types/game';

export interface FistSocket { x: number; y: number; }
export interface HeroSockets { idle: FistSocket; walk: FistSocket; jab: FistSocket; cross: FistSocket; }

/**
 * Auto-measured hand/fist grip offsets relative to (sprite.worldX, sprite.groundY - z).
 * Keeps held weapons anchored directly inside the fighter's fist with zero floating!
 */
export const WEAPON_SOCKETS: Record<FighterId, HeroSockets> = {
  danny: {
    idle: { x: 14, y: 35 },
    walk: { x: 16, y: 26 },
    jab: { x: 21, y: 35 },
    cross: { x: 19, y: 35 }
  },
  brian: {
    idle: { x: 14, y: 35 },
    walk: { x: 12, y: 35 },
    jab: { x: 22, y: 35 },
    cross: { x: 22, y: 35 }
  },
  arin: {
    idle: { x: 13, y: 35 },
    walk: { x: 14, y: 35 },
    jab: { x: 22, y: 35 },
    cross: { x: 22, y: 35 }
  },
};
