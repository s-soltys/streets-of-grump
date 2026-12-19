/**
 * Shared sprite-sheet frame & cell contracts for v1.2 modern-retro sheets (480x360).
 */

export const HERO_SHEET = {
  frameWidth: 120,
  frameHeight: 120,
  footAnchorY: 114,
  cols: 8,
  rows: 4,
  totalFrames: 32
} as const;

export const BIKER_SHEET = {
  frameWidth: 144,
  frameHeight: 120,
  footAnchorY: 114,
  cols: 4,
  rows: 1,
  totalFrames: 4
} as const;

export const PROPS_SHEET = {
  frameWidth: 72,
  frameHeight: 96,
  footAnchorY: 88,
  cols: 17,
  rows: 1,
  totalFrames: 17
} as const;

export const ITEMS_SHEET = {
  frameWidth: 36,
  frameHeight: 36,
  cols: 13,
  rows: 1,
  totalFrames: 13
} as const;

export const HELD_WEAPONS_SHEET = {
  frameWidth: 60,
  frameHeight: 60,
  gripX: 12,
  gripY: 48,
  cols: 7,
  rows: 1,
  totalFrames: 7
} as const;

export const FX_SHEET = {
  frameWidth: 72,
  frameHeight: 72,
  cols: 6,
  rows: 5,
  totalFrames: 30
} as const;

export const SEAGULL_SHEET = {
  frameWidth: 48,
  frameHeight: 36,
  cols: 3,
  rows: 1,
  totalFrames: 3
} as const;

export const CORVID_SHEET = {
  frameWidth: 48,
  frameHeight: 36,
  cols: 4,
  rows: 1,
  totalFrames: 4
} as const;

export const CORVID_FX_SHEET = {
  frameWidth: 36,
  frameHeight: 36,
  cols: 4,
  rows: 1,
  totalFrames: 4
} as const;

export const GO_ARROW_SHEET = {
  frameWidth: 96,
  frameHeight: 48,
  cols: 2,
  rows: 1,
  totalFrames: 2
} as const;

export const HERO_PORTRAIT_ANIM_SHEET = {
  frameWidth: 96,
  frameHeight: 96,
  cols: 3,
  rows: 1,
  totalFrames: 3
} as const;

/**
 * 32-frame v1.2 Hero sheet layout (8x4 of 120x120):
 *  Row 0 (0..7)  : 8-frame true opposite-leg stride walk cycle
 *  Row 1 (8..15) : idle_0, idle_inhale, idle_exhale, jump_rise, jump_fall, jump_kick, pickup, hurt
 *  Row 2 (16..23): attack_windup, jab1, jab2, heavy_windup, finisher, blitz, weapon_windup, weapon_cleave
 *  Row 3 (24..31): special_def, special_off, throw, knockdown, victory, (29..31 reserved)
 */
export const HERO_FRAMES = {
  idle: [8, 9, 8, 10],
  walk: [0, 1, 2, 3, 4, 5, 6, 7],
  jump: [11, 12],
  jump_kick: [13],
  pickup: [14],
  hurt: [15],
  knockdown: [27],
  jab1: [16, 17],
  jab2: [16, 18],
  finisher: [19, 20, 20],
  blitz: [16, 21],
  weapon_swing_1: [22, 23],
  weapon_swing_2: [23, 17, 22],
  weapon_swing_3: [19, 22, 23, 23],
  weapon_blitz: [16, 21],
  weapon_jump: [11, 23],
  weapon_throw: [22, 17],
  /** Legacy alias kept for backwards compatibility */
  weapon_swing: [22, 23],
  special_def: [24],
  special_off: [25],
  grapple: [16],
  throw: [26],
  victory: [28]
} as const;

// 8 high-detail poses for standard (120x120), heavy (144x144), large_boss (160x160), and colossus (208x208)
export const ENEMY_FRAMES = {
  idle: [0],
  walk: [1, 2, 3, 2],
  attack1: [4],
  attack2: [5],
  guard: [5],
  hurt: [6],
  knockdown: [7]
} as const;

// 16-frame extended 4x4 boss sheets (0..7 preserved from ENEMY_FRAMES; 8..13 opposite-stride walk, 14 guard, 15 roar)
export const BOSS_EXTENDED_FRAMES = {
  idle: [0],
  walk: [8, 9, 10, 11, 12, 13],
  attack1: [4],
  attack2: [5],
  guard: [14],
  roar: [15],
  hurt: [6],
  knockdown: [7]
} as const;

// 4 mounted biker/scooter/boar poses (144x120)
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
  swap_warp: [21, 22, 23],
  slash_arc: [24],
  debris_wood: [25],
  debris_glass: [26],
  debris_crystal: [27],
  dust_puff: [28],
  shock_ring: [29]
} as const;
