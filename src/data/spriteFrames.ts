/**
 * Shared sprite-sheet frame & cell contracts for v3.0 modern-retro sheets (480x360).
 */

export const HERO_SHEET = {
  frameWidth: 120,
  frameHeight: 120,
  footAnchorY: 114,
  cols: 8,
  rows: 4,
  totalFrames: 32
} as const;

/**
 * 56-frame v2.0 High-Fidelity Hero Sheet (8x7 of 120x120 = 960x840, <1024px Pi Zero 2 W safe!).
 * Preserves canonical v1.2 anchor slots (0, 8, 11..28) while adding 10f 3/4 walk, 6f sprint,
 * 4f dodge roll, 4f breathing idle, 4f physics jump arc, smeared 4f combos, and back-attack.
 */
export const HERO_HD_SHEET = {
  frameWidth: 120,
  frameHeight: 120,
  footAnchorY: 114,
  cols: 8,
  rows: 7,
  totalFrames: 56
} as const;

/**
 * 64-frame v3.0 Hero Sheet (8x8 of 120x120 = 960x960, <1024px Pi Zero 2 W safe!).
 * Preserves f0..f55 verbatim and adds Row 7 (f56..f63) dedicated weapon stances,
 * aiming/recoil, throwing, and per-hero signature weapon specials.
 */
export const HERO_V3_SHEET = {
  frameWidth: 120,
  frameHeight: 120,
  footAnchorY: 114,
  cols: 8,
  rows: 8,
  totalFrames: 64
} as const;

/**
 * Foreground hand/glove clasp overlay sheet (64x96 = 4x6 of 16x16):
 *   cols: 0:melee_closed, 1:heavy_twohand, 2:gun_trigger, 3:throw_pinch
 *   rows: 0:danny, 1:brian, 2:arin, 3:jimothy, 4..5:future hero slots
 */
export const HAND_CLASPS_SHEET = {
  frameWidth: 16,
  frameHeight: 16,
  cols: 4,
  rows: 6,
  totalFrames: 24
} as const;

export const BIKER_SHEET = {
  frameWidth: 144,
  frameHeight: 120,
  footAnchorY: 114,
  cols: 6,
  rows: 1,
  totalFrames: 6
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
  cols: 18,
  rows: 1,
  totalFrames: 18
} as const;

export const HELD_WEAPONS_SHEET = {
  frameWidth: 60,
  frameHeight: 60,
  gripX: 12,
  gripY: 48,
  cols: 12,
  rows: 1,
  totalFrames: 12
} as const;

export const FX_WEAPONS_SHEET = {
  frameWidth: 48,
  frameHeight: 48,
  cols: 6,
  rows: 2,
  totalFrames: 12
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

export const CORVID_SANCTUARY_SHEET = {
  frameWidth: 64,
  frameHeight: 48,
  footAnchorY: 43,
  cols: 4,
  rows: 4,
  totalFrames: 16
} as const;

export const CORVID_ELDER_SHEET = {
  frameWidth: 96,
  frameHeight: 80,
  footAnchorY: 72,
  cols: 4,
  rows: 2,
  totalFrames: 8
} as const;

export const CORVID_FX_SHEET = {
  frameWidth: 36,
  frameHeight: 36,
  cols: 4,
  rows: 1,
  totalFrames: 4
} as const;

export const RACE_BIKES_SHEET = {
  frameWidth: 96,
  frameHeight: 96,
  cols: 4,
  rows: 4,
  totalFrames: 16
} as const;

export const RACE_HAZARDS_SHEET = {
  frameWidth: 96,
  frameHeight: 96,
  cols: 6,
  rows: 2,
  totalFrames: 12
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
  cols: 4,
  rows: 1,
  totalFrames: 4
} as const;

/**
 * 32-frame v1.2 Hero sheet layout (8x4 of 120x120):
 *  Row 0 (0..7)  : 8-frame walk cycle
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

/**
 * 56-frame v2.0 HD Hero sheet layout (8x7 of 120x120 = 960x840, auto-detected via frameTotal - 1 >= 56):
 *  Row 0 (0..7)  : walk_0..walk_7 (first 8 of 10-frame 3/4 organic stride)
 *  Row 1 (8..15) : idle_0, idle_1, idle_2, jump_rise, jump_fall, jump_kick, pickup, hurt_0
 *  Row 2 (16..23): jab_windup, jab1_impact, jab2_impact, heavy_windup, finisher_impact, blitz_peak, weapon_windup, weapon_cleave
 *  Row 3 (24..31): special_def_0, special_off_0, throw_0, knockdown, victory_0, walk_8, walk_9, idle_3
 *  Row 4 (32..39): jump_takeoff, jump_apex, sprint_0..sprint_5
 *  Row 5 (40..47): dodge_0..dodge_3, finisher_mid, finisher_follow, weapon_mid, special_def_1
 *  Row 6 (48..55): jab1_smear, jab_recoil, jab2_smear, back_attack_impact, hurt_1, special_off_1, throw_1, victory_1
 */
export const HERO_V2_FRAMES = {
  idle: [8, 9, 10, 31],
  walk: [0, 1, 2, 3, 4, 5, 6, 7, 29, 30],
  sprint: [34, 35, 36, 37, 38, 39],
  dodge: [40, 41, 42, 43],
  jump: [32, 11, 33, 12],
  jump_takeoff: [32],
  jump_rise: [11],
  jump_apex: [33],
  jump_fall: [12],
  jump_kick: [33, 13],
  pickup: [14],
  hurt: [15, 52],
  knockdown: [27],
  jab1: [16, 48, 17, 49],
  jab2: [49, 50, 18, 49],
  finisher: [19, 44, 20, 20, 45],
  back_attack: [49, 51, 51, 16],
  blitz: [34, 35, 21, 37, 21],
  weapon_swing_1: [22, 46, 23, 49],
  weapon_swing_2: [23, 46, 22, 49],
  weapon_swing_3: [19, 22, 46, 23, 23, 45],
  weapon_blitz: [34, 21, 37, 21],
  weapon_jump: [33, 46, 23],
  weapon_throw: [22, 46, 17],
  weapon_swing: [22, 46, 23, 49],
  special_def: [24, 47, 24, 47],
  special_off: [19, 25, 53, 25],
  grapple: [16],
  throw: [16, 26, 54],
  victory: [28, 55]
} as const;

/**
 * 64-frame v3.0 Hero sheet layout (8x8 of 120x120 = 960x960, auto-detected via frameTotal - 1 >= 64):
 *  Rows 0..6 (0..55): identical to HERO_V2_FRAMES
 *  Row 7 (56..63)   : weapon_idle_ready, weapon_heavy_rest, weapon_aim, weapon_fire_recoil,
 *                     weapon_throw_windup, weapon_throw_release, weapon_special_0, weapon_special_1
 */
export const HERO_V3_FRAMES = {
  ...HERO_V2_FRAMES,
  weapon_idle_ready: [56],
  weapon_heavy_rest: [57],
  weapon_aim: [58],
  weapon_fire_recoil: [59],
  weapon_shoot: [59, 58],
  weapon_throw_windup: [60],
  weapon_throw_release: [61],
  weapon_throw: [60, 61],
  weapon_special_0: [62],
  weapon_special_1: [63],
  weapon_special: [62, 63]
} as const;

/**
 * 100-frame v4.0 Hero sheet layout (10x10 of 120x120 = 1200x1200, <=1280px Pi Zero 2 W safe!).
 * Preserves canonical slots 0..63 and expands every move to 4-10 smooth frames across 64..99.
 */
export const HERO_V4_SHEET = {
  frameWidth: 120,
  frameHeight: 120,
  footAnchorY: 114,
  cols: 10,
  rows: 10,
  totalFrames: 100
} as const;

export const HERO_SUPER_SHEET = {
  frameWidth: 120,
  frameHeight: 120,
  footAnchorY: 114,
  cols: 8,
  rows: 1,
  totalFrames: 8
} as const;

export const HERO_SUPER_FRAMES = {
  danny: [0, 1, 2, 3, 4, 5, 6, 7]
} as const;

export const HERO_V4_FRAMES = {
  walk: [0, 1, 2, 3, 4, 5, 6, 7, 29, 30],
  idle: [8, 9, 64, 10, 65, 31],
  sprint: [34, 35, 66, 36, 37, 38, 67, 39],
  dodge: [40, 68, 41, 69, 42, 43],
  jump: [32, 11, 70, 33, 71, 12],
  jump_takeoff: [32],
  jump_rise: [11],
  jump_apex: [33],
  jump_fall: [12],
  jump_kick: [33, 72, 13, 73],
  pickup: [74, 14, 75, 32],
  hurt: [15, 76, 52, 77],
  knockdown: [78, 79, 27],
  jab1: [16, 48, 17, 80, 49, 8],
  jab2: [49, 50, 18, 81, 49, 8],
  finisher: [19, 44, 82, 20, 83, 45, 8],
  back_attack: [16, 84, 51, 85, 49, 8],
  blitz: [34, 86, 21, 87, 45, 8],
  grapple: [88, 89],
  grapple_knee: [90, 89],
  throw: [89, 91, 26, 54, 45],
  special_def: [16, 24, 92, 47, 93, 45],
  special_off: [19, 94, 25, 53, 95, 45],
  victory: [28, 55, 96, 55],
  weapon_idle_ready: [56],
  weapon_heavy_rest: [57],
  weapon_aim: [58],
  weapon_fire_recoil: [59],
  weapon_shoot: [58, 59, 97, 58],
  weapon_throw_windup: [60],
  weapon_throw_release: [61],
  weapon_throw: [60, 98, 61, 45],
  weapon_special_0: [62],
  weapon_special_1: [63],
  weapon_special: [62, 99, 63, 99, 45],
  weapon_swing_1: [22, 98, 46, 23, 80, 56],
  weapon_swing_2: [23, 81, 46, 22, 98, 56],
  weapon_swing_3: [19, 22, 98, 46, 23, 83, 45],
  weapon_blitz: [62, 86, 99, 63, 45],
  weapon_jump: [33, 22, 46, 23, 12],
  weapon_swing: [22, 98, 46, 23, 80, 56]
} as const;

// Legacy 8-frame poses for standard (120x120), heavy (144x144), large_boss (160x160), and colossus (208x208)
export const ENEMY_FRAMES = {
  idle: [0],
  walk: [1, 2, 3, 2],
  attack1: [4],
  attack2: [5],
  guard: [5],
  hurt: [6],
  knockdown: [7]
} as const;

// 16-frame extended 4x4 regular enemy & miniboss sheets (0:idle, 1:idle_2, 2:guard, 4..7 combat, 8..15 8f 3/4 walk)
export const ENEMY_EXTENDED_FRAMES = {
  idle: [0, 1],
  walk: [8, 9, 10, 11, 12, 13, 14, 15],
  attack1: [4],
  attack2: [5],
  guard: [2],
  hurt: [6],
  knockdown: [7]
} as const;

// 24-frame v4 6x4 regular enemy & miniboss sheets (preserves legacy 0..15 + expands combat & idle)
export const ENEMY_V4_FRAMES = {
  walk: [8, 9, 10, 11, 12, 13, 14, 15],
  idle: [0, 1, 3, 16],
  attack1: [17, 4, 18, 0],
  attack2: [19, 5, 20, 0],
  guard: [2, 21],
  hurt: [6, 22],
  knockdown: [23, 7]
} as const;

// 30-frame v4 6x5 regular enemy sheets (preserves 0..23 + adds Row 4 grapple/throw reaction slots 24..29)
export const ENEMY_V4_30_FRAMES = {
  ...ENEMY_V4_FRAMES,
  grappled: [24, 25],
  grappled_hit: [26, 24],
  thrown_lift: [27],
  thrown_spin: [28],
  grapple_break: [29]
} as const;

// 36-frame v4 6x6 regular enemy sheets (preserves 0..29 + Row 5 4f hurdled somersault, rebound & hoist flail)
export const ENEMY_V4_36_FRAMES = {
  ...ENEMY_V4_30_FRAMES,
  thrown_lift: [27, 35],
  thrown_spin: [30, 31, 32, 33],
  thrown_rebound: [34]
} as const;

// 16-frame extended 4x4 boss sheets (0:idle, 3:idle_2, 8..13+1..2 8f 3/4 walk, 4..7 combat, 14:guard, 15:roar)
export const BOSS_EXTENDED_FRAMES = {
  idle: [0, 3],
  walk: [8, 9, 10, 11, 12, 13, 1, 2],
  attack1: [4],
  attack2: [5],
  guard: [14],
  roar: [15],
  hurt: [6],
  knockdown: [7]
} as const;

// 48-frame v4 8x6 boss sheets (preserves legacy 0..15 + expands every state to 3-10 frames)
export const BOSS_V4_FRAMES = {
  walk: [8, 9, 10, 11, 16, 12, 13, 1, 2, 17],
  idle: [0, 3, 18, 19, 20, 21],
  attack1: [22, 23, 24, 4, 25, 26],
  attack2: [27, 28, 29, 5, 30, 31],
  guard: [14, 32, 33, 34],
  roar: [35, 36, 15, 37, 38],
  hurt: [6, 39, 40, 41],
  knockdown: [42, 43, 7, 44],
  windup: [45, 46, 47]
} as const;

// 6 mounted biker/scooter/boar poses (6x1 of 144x120 = 864x120)
export const BIKER_FRAMES = {
  ride: [0, 1, 2, 3],
  attack: [4],
  hurt: [5],
  /** Legacy aliases kept for backwards compatibility with BikerEnemy.ts */
  brake: [4],
  empty_skid: [5]
} as const;

// 16-frame multi-state Sanctuary Raven animations (64x48)
export const CORVID_SANCTUARY_FRAMES = {
  idle: [0, 0, 0, 1, 0, 0],
  tilt: [0, 2, 2, 0, 3, 3, 0],
  ruffle: [0, 4, 4, 0],
  caw: [4, 5, 5, 4, 0],
  hop: [6, 7, 7, 6, 0],
  liftoff: [8, 9, 10],
  land: [14, 9, 8, 4, 0],
  fly: [10, 11, 12, 13, 14, 15],
  soar: [12, 12, 15, 12, 14, 10]
} as const;

// 8-frame full-body Elder Corvid animations (96x80)
export const CORVID_ELDER_FRAMES = {
  idle: [0, 0, 0, 1, 0, 0],
  nod: [0, 2, 2, 0],
  speak: [0, 3, 2, 3, 0],
  summon: [4, 5, 5, 4],
  hover: [6, 7]
} as const;

// 16-frame turbo bike sheet (4x4 of 96x96)
export const RACE_BIKE_FRAMES = {
  danny: { ride: [0, 1], wheelie: 2, turbo: 3 },
  brian: { ride: [4, 5], wheelie: 6, turbo: 7 },
  arin: { ride: [8, 9], wheelie: 10, turbo: 11 },
  jimothy: { ride: [12, 13], wheelie: 14, turbo: 15 }
} as const;

// 12-frame Rift Highway Hazards & Pursuit Boss frames (6x2 of 96x96)
export const RACE_HAZARD_FRAMES = {
  roadblock: 0,
  rift_barrier: 1,
  boost_ramp: 2,
  star_ring: [3, 4],
  rival_biker: [5, 6],
  rift_drone: [7, 8],
  rift_mine: 9,
  pursuit_turret: [10, 11]
} as const;

/** race-kraken.png, 3x2 of 192x144. The neck stands at x 150 and is cut off at the lower edge. */
export const KRAKEN_FRAMES = { idle: [0, 1], breath: 2, spit: 3, roar: 4, beaten: 5 } as const;
/** race-kraken-arms.png, 4x2 of 112x112, standing at x 56. */
export const KRAKEN_ARM_FRAMES = { hole: 0, rise: 1, curl: [2, 3], stamp: 4, bus: 5, splash: 6, water: 7 } as const;
/** race-laserdino.png, 3x2 of 160x160. The two cannons sit 34 px left and right of the middle. */
export const LASER_DINO_FRAMES = { idle: 0, smirk: 1, charge: 2, fire: 3, battered: 4, beaten: 5 } as const;
/** race-lasershark.png, 4x1 of 64x88, nose down. */
export const LASER_SHARK_FRAMES = { swim: [0, 1], bite: 2, broken: 3 } as const;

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
  buster_blade: 12,
  synth_blaster: 13,
  berlin_smg: 14,
  arcane_repeater: 15,
  kunai_pack: 16,
  irnbru_bombs: 17
} as const;

export const HELD_WEAPON_FRAMES = {
  cone_bat: 0,
  lead_pipe: 1,
  kunai: 2,
  club_mate: 3,
  ubahn_baton: 4,
  hero_sword: 5,
  buster_blade: 6,
  synth_blaster: 7,
  berlin_smg: 8,
  arcane_repeater: 9,
  kunai_pack: 10,
  irnbru_bombs: 11
} as const;

export const FX_WEAPON_FRAMES = {
  muzzle_star: 0,
  muzzle_smg: 1,
  bolt_laser: 2,
  bolt_smg: 3,
  bolt_arcane: 4,
  brass_casing: 5,
  fizz_bomb_0: 6,
  fizz_bomb_1: 7,
  fizz_splash_0: 8,
  fizz_splash_1: 9,
  muzzle_arcane: 10,
  shuriken_spin: 11
} as const;

export const FX_WEAPON_ANIMS = {
  fizz_bomb: [6, 7],
  fizz_splash: [8, 9]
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
