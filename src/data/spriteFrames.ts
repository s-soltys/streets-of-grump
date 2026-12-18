/**
 * Shared sprite-sheet frame index contracts for all heroes, enemies, bosses, props, items & FX.
 * Future characters #4/#5/#6 simply follow HERO_FRAMES to work out of the box!
 */

export const HERO_SHEET = {
  frameWidth: 64,
  frameHeight: 64,
  footAnchorY: 60,
  cols: 8,
  rows: 7,
  totalFrames: 56
} as const;

export const HERO_FRAMES = {
  idle: [0, 1, 2, 3],
  walk: [4, 5, 6, 7, 8, 9],
  jab1: [10, 11, 12],
  jab2: [13, 14, 15],
  finisher: [16, 17, 18, 19],
  jump: [20, 21],
  jump_kick: [22, 23],
  blitz: [24, 25, 26, 27],
  special_def: [28, 29, 30, 31, 32],
  special_off: [33, 34, 35, 36, 37],
  grapple: [38, 39],
  throw: [40, 41, 42, 43],
  hurt: [44, 45],
  knockdown: [46, 47],
  pickup: [48, 49],
  victory: [50, 51, 52, 53],
  weapon_swing: [54, 55]
} as const;

export const ENEMY_FRAMES = {
  idle: [0, 1, 2, 3],
  walk: [4, 5, 6, 7, 8, 9],
  attack1: [10, 11, 12, 13],
  attack2: [14, 15, 16, 17],
  hurt: [18, 19],
  knockdown: [20, 21, 22, 23]
} as const;

export const BOSS_CONE_FRAMES = {
  ...ENEMY_FRAMES,
  slam: [24, 25, 26, 27]
} as const;

export const PROP_FRAMES = {
  phone_booth: [0, 1, 2],
  trash_bin: [3, 4],
  crate: [5, 6],
  barrel: [7, 8]
} as const;

export const ITEM_FRAMES = {
  haggis: 0,
  irnbru: 1,
  cassette: 2,
  vinyl: 3,
  oneup: 4,
  cone_bat: 5,
  lead_pipe: 6,
  kunai: 7
} as const;

export const FX_FRAMES = {
  hit_light: [0, 1, 2],
  hit_heavy: [3, 4, 5, 6],
  smoke: [7, 8, 9, 10],
  star_burst: [11, 12, 13, 14],
  rage_ring: [15, 16, 17, 18],
  death_glare: [19, 20],
  swap_warp: [21, 22, 23]
} as const;
