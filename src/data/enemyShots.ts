import type { EnemyShotKind } from '../types/game';

/** One cell of assets/sprites/enemy-shots.png per kind (or of its own sheet), drawn facing right. */
export interface EnemyShotDef {
  frames: readonly number[];
  /** Sheet of its own, for anything bigger than 48 px. */
  sheet?: string;
  /** Stays on the floor and runs through everybody instead of stopping at the first hit. */
  tramples?: boolean;
  speed: number;
  lifeMs: number;
  /** Height it flies at. Low shots can be jumped. */
  z: number;
  trail: number;
  spinDeg?: number;
  /** Turns around halfway and comes back. */
  returns?: boolean;
  /** Anyone it hits just stands there for this long. */
  stunMs?: number;
}

export const ENEMY_SHOTS: Readonly<Record<EnemyShotKind, EnemyShotDef>> = {
  hanger: { frames: [0], speed: 270, lifeMs: 1900, z: 42, trail: 0xe8eefc, spinDeg: 720, returns: true },
  meatball: { frames: [1], speed: 215, lifeMs: 1700, z: 34, trail: 0xb45309, spinDeg: 380 },
  needle: { frames: [2], speed: 260, lifeMs: 900, z: 38, trail: 0xbef264 },
  gator: { frames: [3], speed: 205, lifeMs: 2300, z: 10, trail: 0x65a30d },
  fireball: { frames: [4], speed: 225, lifeMs: 1500, z: 36, trail: 0xf97316 },
  page: { frames: [5], speed: 235, lifeMs: 1500, z: 42, trail: 0xe8eefc, spinDeg: 300 },
  chicken: { frames: [6, 7], speed: 330, lifeMs: 2300, z: 34, trail: 0xffffff },
  flash: { frames: [10], speed: 290, lifeMs: 1200, z: 46, trail: 0xffffff, stunMs: 700 },
  steed: { frames: [0, 1, 2, 3, 4, 5, 6, 7], sheet: 'bone-steed', tramples: true, speed: 310, lifeMs: 2600, z: 0, trail: 0x7ddc6a }
};

export function isEnemyShot(kind: string): kind is EnemyShotKind {
  return kind in ENEMY_SHOTS;
}
