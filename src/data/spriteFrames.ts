/**
 * Shared sprite-sheet frame contracts for v1.0 high-detail AI-extracted Sega Genesis sheets.
 */

export const HERO_SHEET = {
  frameWidth: 80,
  frameHeight: 80,
  footAnchorY: 76,
  cols: 8,
  rows: 2,
  totalFrames: 16
} as const;

// 16 high-detail poses from extract_ai_sprites.py (row 0 = sheet A, row 1 = sheet B)
export const HERO_FRAMES = {
  idle: [0],
  walk: [1, 2, 3, 2],
  jump: [4],
  jump_kick: [5],
  hurt: [6],
  knockdown: [7],
  jab1: [8],
  jab2: [9],
  finisher: [10],
  blitz: [11],
  special_def: [12],
  special_off: [13],
  throw: [14],
  grapple: [14],
  pickup: [12],
  victory: [15],
  weapon_swing: [8, 9]
} as const;

// 8 high-detail poses for standard enemies (80x80) and bosses (96x96)
export const ENEMY_FRAMES = {
  idle: [0],
  walk: [1, 2, 3, 2],
  attack1: [4],
  attack2: [5],
  guard: [5],
  hurt: [6],
  knockdown: [7]
} as const;

// 4 mounted biker/scooter/boar poses (96x80)
export const BIKER_FRAMES = {
  ride: [0, 1],
  brake: [2],
  empty_skid: [3]
} as const;

export const PROP_FRAMES = {
  phone_booth: [0, 1, 2],
  trash_bin: [3, 4],
  crate: [5, 6],
  barrel: [7, 8],
  sterni_crate: [9, 10],
  hazard_drum: [11, 12],
  clay_pot: [13, 14],
  crystal_pedestal: [15, 16]
} as const;

export const ITEM_FRAMES = {
  haggis: 0,
  irnbru: 1,
  cassette: 2,
  vinyl: 3,
  oneup: 4,
  cone_bat: 5,
  lead_pipe: 6,
  kunai: 7,
  doner: 8,
  club_mate: 9,
  ubahn_baton: 10,
  hero_sword: 11,
  buster_blade: 12
} as const;

export const HELD_WEAPON_FRAMES = {
  cone_bat: 0,
  lead_pipe: 1,
  kunai: 2,
  club_mate: 3,
  ubahn_baton: 4,
  hero_sword: 5,
  buster_blade: 6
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
