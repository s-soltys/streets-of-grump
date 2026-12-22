import type { EnemyDef, EnemyRole, EnemyType } from '../types/game';

/**
 * Every enemy and boss. Size-class geometry resolves via `resolveEntitySize(def)`,
 * special behaviour via `tuning` (numbers) and `brain` (src/systems/EnemyBrains.ts).
 */

interface GruntSpec {
  role: EnemyRole;
  /** Drawn height in px; hurtbox and popups follow from it. */
  h: number;
  hp: number;
  speed: number;
  reach: number;
  dmg: number;
  cooldown: number;
  score: number;
}

/** A regular enemy on one of the 4x4 sheets built by tools/build_cast_sprites.py. */
function grunt(type: EnemyType, displayName: string, spec: GruntSpec, extra: Partial<EnemyDef> = {}): EnemyDef {
  const heavy = extra.sizeClass === 'heavy';
  const { sizeOverride, ...rest } = extra;
  return {
    type,
    displayName,
    variants: [displayName],
    textureKey: `enemy-${type}`,
    sizeClass: 'standard',
    sizeOverride: {
      targetHeightPx: spec.h,
      hurtboxHeightZ: spec.h - 8,
      hitFxOffsetY: -Math.round(spec.h / 2),
      popupOffsetY: spec.h + 9,
      ...sizeOverride
    },
    frameWidth: heavy ? 144 : 120,
    frameHeight: heavy ? 144 : 120,
    footAnchorY: heavy ? 136 : 114,
    maxHp: spec.hp,
    bars: 1,
    scoreValue: spec.score,
    walkSpeedX: spec.speed,
    walkSpeedY: Math.round(spec.speed * 0.66),
    attackRangeX: spec.reach,
    attackDamage: spec.dmg,
    attackCooldownMs: spec.cooldown,
    isBoss: false,
    canBeGrappled: true,
    role: spec.role,
    ...rest
  };
}

function patrolman(type: EnemyType, displayName: string, spec: GruntSpec): EnemyDef {
  return grunt(type, displayName, spec, {
    sizeClass: 'heavy',
    portraitKey: `portrait-${type}`,
    hudKey: `hud-${type}`,
    bars: 2,
    isBoss: true,
    isMidBoss: true,
    canBeGrappled: false,
    canBlock: true,
    guardFrame: 0,
    brain: 'abstinence',
    sizeOverride: { superArmorHits: 2 },
    tuning: { chargeSpeed: 260, chargeMs: 540 }
  });
}

/** A boss on one of the 4x5 sheets (idle, wind-up, strikes, guard, roar, dizzy). */
function boss(
  type: EnemyType,
  displayName: string,
  look: { sheet: string; portrait: string; cell: 144 | 160 | 208; h: number; halfWidth: number },
  spec: Omit<GruntSpec, 'h'> & { bars: number },
  extra: Partial<EnemyDef> = {}
): EnemyDef {
  const { sizeOverride, ...rest } = extra;
  return {
    type,
    displayName,
    variants: [displayName],
    textureKey: look.sheet,
    portraitKey: `portrait-${look.portrait}`,
    hudKey: `hud-${look.portrait}`,
    sizeClass: 'large_boss',
    sizeOverride: {
      targetHeightPx: look.h,
      hurtboxHeightZ: look.h - 8,
      hurtboxRadiusX: look.halfWidth,
      hitFxOffsetY: -Math.round(look.h / 2),
      popupOffsetY: look.h + 10,
      shadowWidth: look.halfWidth * 2 - 6,
      superArmorHits: 3,
      ...sizeOverride
    },
    frameWidth: look.cell,
    frameHeight: look.cell,
    footAnchorY: look.cell === 208 ? 198 : look.cell - 8,
    maxHp: spec.hp,
    bars: spec.bars,
    scoreValue: spec.score,
    walkSpeedX: spec.speed,
    walkSpeedY: Math.round(spec.speed * 0.66),
    attackRangeX: spec.reach,
    attackDamage: spec.dmg,
    attackCooldownMs: spec.cooldown,
    isBoss: true,
    canBeGrappled: false,
    role: spec.role,
    ...rest
  };
}

const ROWLING: EnemyDef = {
  type: 'jk',
  displayName: 'J.K. ROWLING',
  variants: ['J.K. ROWLING'],
  textureKey: 'boss-jk',
  portraitKey: 'portrait-jk',
  hudKey: 'hud-jk',
  sizeClass: 'large_boss',
  // Human-sized on purpose: she only becomes big in her second form.
  sizeOverride: {
    targetHeightPx: 108,
    hurtboxRadiusX: 28,
    hurtboxHeightZ: 100,
    hitFxOffsetY: -58,
    popupOffsetY: 118,
    shadowWidth: 50,
    superArmorHits: 3
  },
  frameWidth: 160,
  frameHeight: 160,
  footAnchorY: 152,
  maxHp: 300,
  bars: 3,
  scoreValue: 5000,
  walkSpeedX: 93,
  walkSpeedY: 63,
  attackRangeX: 72,
  attackDamage: 18,
  attackCooldownMs: 1020,
  isBoss: true,
  canBeGrappled: false,
  canBlock: true,
  guardFrame: 14,
  nextForm: 'jk_beast',
  role: 'boss_jk'
};

export const ENEMY_DEFS: Record<EnemyType, EnemyDef> = {
  // ===== BERLIN =====
  spati: {
    type: 'spati',
    displayName: 'SPAETI REGULAR',
    variants: ['LUKAS', 'JAN', 'MAX', 'FELIX', 'TINO'],
    textureKey: 'enemy-spati',
    sizeClass: 'standard',
    frameWidth: 120,
    frameHeight: 120,
    footAnchorY: 114,
    maxHp: 58,
    bars: 1,
    scoreValue: 450,
    walkSpeedX: 84,
    walkSpeedY: 57,
    attackRangeX: 48,
    attackDamage: 11,
    attackCooldownMs: 1060,
    isBoss: false,
    canBeGrappled: true,
    tintVariants: [0xffffff, 0xd8ecff, 0xffe4cc],
    role: 'brawler'
  },
  raver: {
    type: 'raver',
    displayName: 'STROBE RAVER',
    variants: ['140BPM', 'TRESOR', 'KOTTI', 'SUB'],
    textureKey: 'enemy-raver',
    sizeClass: 'standard',
    frameWidth: 120,
    frameHeight: 120,
    footAnchorY: 114,
    maxHp: 64,
    bars: 1,
    scoreValue: 620,
    walkSpeedX: 111,
    walkSpeedY: 69,
    attackRangeX: 54,
    attackDamage: 13,
    attackCooldownMs: 1200,
    isBoss: false,
    canBeGrappled: true,
    tintVariants: [0xffffff, 0xc8ffff, 0xf2c8ff],
    role: 'rusher'
  },
  pramdad: grunt('pramdad', 'BUGABOO BORIS', { role: 'rusher', h: 92, hp: 66, speed: 70, reach: 58, dmg: 11, cooldown: 1700, score: 520 }, {
    frameWidth: 144, // man and pram
    frameHeight: 144,
    footAnchorY: 136,
    brain: 'ram',
    tuning: { chargeWindupMs: 620, chargeSpeed: 236, chargeMs: 1150, chargeRange: [90, 330] },
    cry: 'PRECIOUS CARGO!'
  }),
  inspector: grunt('inspector', 'KONTROLLETTI KAI', { role: 'brawler', h: 88, hp: 54, speed: 88, reach: 46, dmg: 7, cooldown: 1250, score: 460 }, {
    brain: 'fine',
    cry: 'DIE FAHRSCHEINE, BITTE!'
  }),
  ruhezeit: grunt('ruhezeit', 'FRAU RUHEZEIT', { role: 'brawler', h: 88, hp: 58, speed: 62, reach: 60, dmg: 10, cooldown: 1350, score: 480 }, {
    brain: 'quiet_hours',
    cry: 'RUHE!'
  }),
  barista: grunt('barista', 'OAT MILK OTTO', { role: 'brawler', h: 88, hp: 52, speed: 78, reach: 74, dmg: 9, cooldown: 1400, score: 440 }, {
    tuning: { windupMs: 380 },
    cry: 'WE ARE OUT OF COW!'
  }),
  garderobe: grunt('garderobe', 'GARDEROBEN-GABI', { role: 'caster', h: 88, hp: 60, speed: 66, reach: 52, dmg: 11, cooldown: 1550, score: 560 }, {
    tuning: { shot: { kind: 'hanger' } },
    cry: 'NUMMER 47!'
  }),
  scooterkid: grunt('scooterkid', 'U8 SCOOTER', { role: 'rusher', h: 92, hp: 50, speed: 104, reach: 50, dmg: 12, cooldown: 1800, score: 540 }, {
    tuning: { chargeWindupMs: 420, chargeSpeed: 330, chargeMs: 1050, chargeRange: [90, 420] },
    canBeGrappled: false
  }),
  manspreader: grunt('manspreader', 'MANSPREAD MANNI', { role: 'heavy', h: 96, hp: 104, speed: 46, reach: 56, dmg: 13, cooldown: 1500, score: 620 }, {
    sizeClass: 'heavy',
    canBlock: true,
    sizeOverride: { hurtboxRadiusX: 38, hurtboxDepthY: 26, knockbackResist: 0.6, meleeDepthToleranceY: 32 },
    cry: 'IS SOMEBODY SITTING HERE? ME.'
  }),
  kalle: grunt('kalle', 'KOTTI KALLE', { role: 'brawler', h: 88, hp: 62, speed: 92, reach: 48, dmg: 11, cooldown: 1150, score: 520 }, {
    dropOnDefeat: 'club_mate',
    cry: 'I KNOW A GUY!'
  }),
  sven: {
    type: 'sven',
    displayName: 'SVEN',
    variants: ['SVEN'],
    textureKey: 'boss-sven',
    portraitKey: 'portrait-boss_sven',
    hudKey: 'hud-boss_sven',
    sizeClass: 'large_boss',
    sizeOverride: {
      superArmorHits: 3
    },
    frameWidth: 160,
    frameHeight: 160,
    footAnchorY: 152,
    maxHp: 375,
    bars: 3,
    scoreValue: 6500,
    walkSpeedX: 78,
    walkSpeedY: 51,
    attackRangeX: 68,
    attackDamage: 20,
    attackCooldownMs: 1080,
    isBoss: true,
    canBeGrappled: false,
    canBlock: true,
    guardFrame: 14,
    role: 'boss_sven'
  },
  baki: {
    type: 'baki',
    displayName: 'BAKI HANMA',
    variants: ['BAKI HANMA'],
    textureKey: 'boss-baki',
    portraitKey: 'portrait-boss_baki',
    hudKey: 'hud-boss_baki',
    sizeClass: 'heavy',
    sizeOverride: {
      knockbackResist: 0.55,
      superArmorHits: 2,
      targetHeightPx: 102
    },
    frameWidth: 144,
    frameHeight: 144,
    footAnchorY: 136,
    maxHp: 360,
    bars: 3,
    scoreValue: 8000,
    walkSpeedX: 108,
    walkSpeedY: 69,
    attackRangeX: 68,
    attackDamage: 18,
    attackCooldownMs: 920,
    isBoss: true,
    canBeGrappled: false,
    canBlock: true,
    guardFrame: 14,
    role: 'boss_baki'
  },
  yujiro: {
    type: 'yujiro',
    displayName: 'YUJIRO HANMA',
    variants: ['YUJIRO HANMA'],
    textureKey: 'boss-yujiro',
    rageTextureKey: 'boss-yujiro-bare',
    portraitKey: 'portrait-boss_yujiro',
    hudKey: 'hud-boss_yujiro',
    sizeClass: 'large_boss',
    sizeOverride: {
      hurtboxRadiusX: 40,
      shadowWidth: 68,
      knockbackResist: 0.72,
      superArmorHits: 3,
      targetHeightPx: 136
    },
    frameWidth: 160,
    frameHeight: 160,
    footAnchorY: 152,
    maxHp: 420,
    bars: 3,
    scoreValue: 12000,
    walkSpeedX: 90,
    walkSpeedY: 60,
    attackRangeX: 80,
    attackDamage: 22,
    attackCooldownMs: 980,
    isBoss: true,
    canBeGrappled: false,
    canBlock: true,
    guardFrame: 14,
    role: 'boss_yujiro'
  },

  // ===== GLASGOW =====
  corner: {
    type: 'corner',
    displayName: 'FOUR CORNERS',
    variants: ['CALLUM', 'DEAN', 'KERR', 'FINLAY', 'TAM'],
    textureKey: 'enemy-corner',
    sizeClass: 'standard',
    frameWidth: 120,
    frameHeight: 120,
    footAnchorY: 114,
    maxHp: 48,
    bars: 1,
    scoreValue: 350,
    walkSpeedX: 81,
    walkSpeedY: 54,
    attackRangeX: 46,
    attackDamage: 9,
    attackCooldownMs: 1080,
    isBoss: false,
    canBeGrappled: true,
    tintVariants: [0xffffff, 0xd8f8ff, 0xffe4d4],
    role: 'brawler'
  },
  subcrawl: {
    type: 'subcrawl',
    displayName: 'SUBCRAWL',
    variants: ['STOP #4', 'STOP #9', 'CLOCKWORK', 'ORANGE'],
    textureKey: 'enemy-subcrawl',
    sizeClass: 'standard',
    frameWidth: 120,
    frameHeight: 120,
    footAnchorY: 114,
    maxHp: 44,
    bars: 1,
    scoreValue: 420,
    walkSpeedX: 108,
    walkSpeedY: 66,
    attackRangeX: 48,
    attackDamage: 10,
    attackCooldownMs: 1320,
    isBoss: false,
    canBeGrappled: true,
    tintVariants: [0xffffff, 0xffe8c2],
    role: 'rusher'
  },
  artgoth: {
    type: 'artgoth',
    displayName: 'WEST END GOTH',
    variants: ['MORAG', 'ZINE', 'VINYL', 'SOONER'],
    textureKey: 'enemy-artgoth',
    sizeClass: 'standard',
    frameWidth: 120,
    frameHeight: 120,
    footAnchorY: 114,
    maxHp: 56,
    bars: 1,
    scoreValue: 550,
    walkSpeedX: 72,
    walkSpeedY: 51,
    attackRangeX: 56,
    attackDamage: 12,
    attackCooldownMs: 1580,
    isBoss: false,
    canBeGrappled: true,
    tintVariants: [0xffffff, 0xf2d0ff],
    role: 'caster'
  },
  docker: {
    type: 'docker',
    displayName: 'GOVAN DOCKER',
    variants: ['HAMISH', 'FERGUS', 'DOUGIE', 'MAC'],
    textureKey: 'enemy-docker',
    sizeClass: 'heavy',
    frameWidth: 144,
    frameHeight: 144,
    footAnchorY: 136,
    maxHp: 86,
    bars: 1,
    scoreValue: 600,
    walkSpeedX: 66,
    walkSpeedY: 45,
    attackRangeX: 52,
    attackDamage: 14,
    attackCooldownMs: 1280,
    isBoss: false,
    canBeGrappled: true,
    canBlock: true,
    tintVariants: [0xffffff, 0xfff0c0],
    role: 'heavy'
  },
  jock: {
    type: 'jock',
    displayName: 'AULD JOCK',
    variants: ['AULD JOCK'],
    textureKey: 'miniboss-jock',
    portraitKey: 'portrait-jock',
    hudKey: 'hud-jock',
    sizeClass: 'heavy',
    sizeOverride: {
      superArmorHits: 2
    },
    frameWidth: 144,
    frameHeight: 144,
    footAnchorY: 136,
    maxHp: 210,
    bars: 2,
    scoreValue: 2000,
    walkSpeedX: 75,
    walkSpeedY: 51,
    attackRangeX: 60,
    attackDamage: 16,
    attackCooldownMs: 1180,
    isBoss: true,
    isMidBoss: true,
    canBeGrappled: false,
    canBlock: true,
    guardFrame: 0,
    role: 'midboss'
  },
  malky: grunt('malky', 'WEE MALKY', { role: 'rusher', h: 72, hp: 40, speed: 122, reach: 36, dmg: 9, cooldown: 1000, score: 420 }, {
    tuning: { chargeWindupMs: 260, chargeSpeed: 290, chargeMs: 280, chargeRange: [46, 130] },
    cry: 'COME DOON HERE AND SAY THAT!'
  }),
  senga: grunt('senga', 'SENGA SLAPS', { role: 'heavy', h: 98, hp: 82, speed: 56, reach: 74, dmg: 14, cooldown: 1550, score: 600 }, {
    sizeClass: 'heavy',
    tuning: { windupMs: 460, knockdown: true },
    sizeOverride: { meleeDepthToleranceY: 46 },
    cry: 'FRESH FROM THE FREEZER!'
  }),
  tam: grunt('tam', "TAM O'SLAMMER", { role: 'heavy', h: 96, hp: 88, speed: 58, reach: 92, dmg: 17, cooldown: 1900, score: 680 }, {
    sizeClass: 'heavy',
    tuning: { windupMs: 820, knockdown: true },
    cry: 'ANY REQUESTS?'
  }),
  glencoma: grunt('glencoma', 'GLEN COMA', { role: 'rusher', h: 92, hp: 78, speed: 116, reach: 50, dmg: 15, cooldown: 850, score: 700 }, {
    brain: 'sleeper',
    tuning: { wakeAtHpRatio: 0.999, chargeWindupMs: 300 },
    bystander: true
  }),
  barrylands: grunt('barrylands', 'BARRY LANDS', { role: 'slammer', h: 104, hp: 106, speed: 60, reach: 54, dmg: 15, cooldown: 1700, score: 720 }, {
    sizeClass: 'heavy',
    tuning: { leap: true },
    cry: 'BARRY LANDS!'
  }),
  duke_horse: boss(
    'duke_horse',
    'THE DUKE',
    { sheet: 'boss-duke-horse', portrait: 'duke', cell: 208, h: 150, halfWidth: 50 },
    { role: 'boss_duke', hp: 280, bars: 3, speed: 96, reach: 92, dmg: 18, cooldown: 1250, score: 3000 },
    { nextForm: 'duke', tuning: { chargeWindupMs: 520, chargeSpeed: 320, chargeMs: 900, chargeRange: [100, 460] } }
  ),
  duke: boss(
    'duke',
    'THE DUKE',
    { sheet: 'boss-duke', portrait: 'duke', cell: 144, h: 118, halfWidth: 30 },
    { role: 'boss_duke', hp: 300, bars: 3, speed: 84, reach: 78, dmg: 18, cooldown: 1000, score: 7000 },
    { canBlock: true, guardFrame: 14, tuning: { chargeSpeed: 270, chargeMs: 420 } }
  ),

  // ===== RETCON REALMS =====
  murloc: grunt('murloc', 'MRGLBERT', { role: 'brawler', h: 72, hp: 34, speed: 100, reach: 40, dmg: 7, cooldown: 1000, score: 300 }, {
    variants: ['MRGLBERT', 'MRGLNDA', 'MRGL JR.', 'MRGL'],
    tintVariants: [0xffffff, 0xffe0c0, 0xd8e8ff],
    cry: 'MRGLGLGL!'
  }),
  grok: grunt('grok', 'SHOULDERPAD GROK', { role: 'heavy', h: 108, hp: 128, speed: 52, reach: 72, dmg: 18, cooldown: 1450, score: 780 }, {
    sizeClass: 'heavy',
    canBlock: true,
    canBeGrappled: false,
    tuning: { turnMs: 900, knockdown: true, windupMs: 420 },
    sizeOverride: { hurtboxRadiusX: 36 },
    cry: 'GROK NOT FIT THROUGH DOOR!'
  }),
  gnome: grunt('gnome', 'GNOME CHOMSKY', { role: 'brawler', h: 80, hp: 44, speed: 112, reach: 40, dmg: 5, cooldown: 900, score: 1000 }, {
    brain: 'thief',
    dropOnDefeat: 'vinyl',
    bystander: true
  }),
  sirafk: grunt('sirafk', 'SIR AFK', { role: 'heavy', h: 104, hp: 116, speed: 74, reach: 64, dmg: 16, cooldown: 1100, score: 800 }, {
    sizeClass: 'heavy',
    canBlock: true,
    canBeGrappled: false,
    brain: 'sleeper',
    tuning: { wakeAtHpRatio: 0.5 }
  }),
  whelp: grunt('whelp', 'WHELP', { role: 'caster', h: 58, hp: 26, speed: 92, reach: 40, dmg: 9, cooldown: 1500, score: 280 }, {
    hover: true,
    tuning: { shot: { kind: 'fireball' } },
    sizeOverride: { shadowWidth: 28 }
  }),
  leeroy: boss(
    'leeroy',
    'LEEROY JENKINS',
    { sheet: 'boss-leeroy', portrait: 'leeroy', cell: 160, h: 116, halfWidth: 34 },
    { role: 'boss_leeroy', hp: 380, bars: 3, speed: 118, reach: 66, dmg: 16, cooldown: 700, score: 8000 },
    { brain: 'leeroy', dropOnDefeat: 'doner', tuning: { chargeWindupMs: 460, chargeSpeed: 380, chargeMs: 2400 } }
  ),
  motobug: grunt('motobug', 'MOTOBUGGED', { role: 'rusher', h: 80, hp: 56, speed: 74, reach: 52, dmg: 13, cooldown: 1500, score: 520 }, {
    canBeGrappled: false,
    tuning: { chargeWindupMs: 760, chargeSpeed: 390, chargeMs: 900, chargeRange: [80, 460] },
    cry: 'A PROBLEM HAS BEEN DETECTED'
  }),
  buzzkill: grunt('buzzkill', 'BUZZKILL', { role: 'rusher', h: 84, hp: 42, speed: 116, reach: 44, dmg: 9, cooldown: 1250, score: 560 }, {
    hover: true,
    brain: 'buzzkill',
    tuning: { chargeWindupMs: 340, chargeSpeed: 280, chargeMs: 380, chargeRange: [60, 180] }
  }),
  crab: grunt('crab', 'CRABBY PATTISON', { role: 'caster', h: 74, hp: 60, speed: 58, reach: 44, dmg: 11, cooldown: 1450, score: 580 }, {
    tuning: { shot: { kind: 'meatball', bothWays: true } },
    cry: 'ORDER UP!'
  }),
  knuckle: grunt('knuckle', 'KNUCKLE SANDWICH', { role: 'slammer', h: 102, hp: 118, speed: 62, reach: 62, dmg: 17, cooldown: 1500, score: 760 }, {
    sizeClass: 'heavy',
    canBeGrappled: false,
    cry: 'EXTRA PICKLES!'
  }),
  uglysonic: boss(
    'uglysonic',
    'UGLY SONIC',
    { sheet: 'boss-uglysonic', portrait: 'uglysonic', cell: 144, h: 104, halfWidth: 26 },
    { role: 'boss_sonic', hp: 360, bars: 3, speed: 132, reach: 58, dmg: 15, cooldown: 980, score: 9000 },
    { brain: 'pinball', tuning: { chargeWindupMs: 520, chargeSpeed: 400, chargeMs: 2600, chargeRange: [40, 520] } }
  ),
  chicken: grunt('chicken', 'CLUCKING FURY', { role: 'brawler', h: 66, hp: 20, speed: 54, reach: 30, dmg: 6, cooldown: 1500, score: 0 }, {
    brain: 'cucco',
    bystander: true,
    canBeGrappled: false
  }),
  tonberry: grunt('tonberry', 'TONBERRY SEINFELD', { role: 'brawler', h: 68, hp: 92, speed: 20, reach: 42, dmg: 34, cooldown: 1300, score: 900 }, {
    canBeGrappled: false,
    tuning: { windupMs: 760, knockdown: true },
    sizeOverride: { knockbackResist: 0.9 },
    cry: 'WHAT IS THE DEAL WITH LANTERNS?'
  }),
  cactus: grunt('cactus', 'CACTUS JACQUES', { role: 'caster', h: 82, hp: 48, speed: 108, reach: 40, dmg: 1, cooldown: 1500, score: 640 }, {
    tuning: { windupMs: 420, shot: { kind: 'needle', count: 10, damage: 1 } },
    cry: '1000 NEEDLES!'
  }),
  darknut: {
    type: 'darknut',
    displayName: 'RUPEE DARKNUT',
    variants: ['TEMPLE GUARD', 'IRON KNUCKLE', 'WARDEN'],
    textureKey: 'enemy-darknut',
    sizeClass: 'heavy',
    frameWidth: 144,
    frameHeight: 144,
    footAnchorY: 136,
    maxHp: 98,
    bars: 1,
    scoreValue: 750,
    walkSpeedX: 69,
    walkSpeedY: 48,
    attackRangeX: 58,
    attackDamage: 15,
    attackCooldownMs: 1240,
    isBoss: false,
    canBeGrappled: false,
    canBlock: true,
    tintVariants: [0xffffff, 0xd4ffe6],
    role: 'heavy'
  },
  blackmage: {
    type: 'blackmage',
    displayName: 'RETCON MAGE',
    variants: ['FIRAGA', 'ERRATA', 'FOOTNOTE', 'DRAFT'],
    textureKey: 'enemy-blackmage',
    sizeClass: 'standard',
    frameWidth: 120,
    frameHeight: 120,
    footAnchorY: 114,
    maxHp: 68,
    bars: 1,
    scoreValue: 700,
    walkSpeedX: 78,
    walkSpeedY: 54,
    attackRangeX: 56,
    attackDamage: 14,
    attackCooldownMs: 1450,
    isBoss: false,
    canBeGrappled: true,
    tintVariants: [0xffffff, 0xd4d0ff],
    hover: true,
    role: 'caster'
  },
  /** Will not fight before everybody has heard the explanation. */
  owl: grunt('owl', 'THE TUTORIAL', { role: 'midboss', h: 116, hp: 210, speed: 70, reach: 66, dmg: 15, cooldown: 1150, score: 5000 }, {
    sizeClass: 'heavy',
    portraitKey: 'portrait-owl',
    hudKey: 'hud-owl',
    bars: 2,
    isBoss: true,
    isMidBoss: true,
    canBeGrappled: false,
    brain: 'tutorial',
    sizeOverride: { superArmorHits: 2, hurtboxRadiusX: 36 },
    tuning: { windupMs: 380, chargeSpeed: 240, chargeMs: 620 }
  }),
  necromancer: boss(
    'necromancer',
    'THE NECROMANCER',
    { sheet: 'boss-necromancer', portrait: 'necromancer', cell: 160, h: 122, halfWidth: 34 },
    { role: 'boss_necro', hp: 430, bars: 4, speed: 78, reach: 112, dmg: 20, cooldown: 1200, score: 11000 },
    { brain: 'necromancer', canBlock: true, guardFrame: 14, tuning: { windupMs: 420, chargeWindupMs: 420, chargeSpeed: 260, chargeMs: 560 } }
  ),
  floridaman: grunt('floridaman', 'FLORIDA MAN', { role: 'caster', h: 102, hp: 84, speed: 72, reach: 52, dmg: 14, cooldown: 1750, score: 720 }, {
    sizeClass: 'heavy',
    tuning: { shot: { kind: 'gator' } },
    cry: 'FETCH, KEVIN!'
  }),
  streamer: grunt('streamer', 'STREAMER CHAD', { role: 'caster', h: 88, hp: 56, speed: 84, reach: 50, dmg: 6, cooldown: 1600, score: 600 }, {
    tuning: { shot: { kind: 'flash' } },
    cry: 'SMASH THAT EVERYTHING!'
  }),
  rolex: grunt('rolex', 'ROLEX REUBEN', { role: 'brawler', h: 88, hp: 60, speed: 90, reach: 48, dmg: 9, cooldown: 1200, score: 620 }, {
    brain: 'slowmo',
    cry: 'SPECIAL PRICE, MY FRIEND!'
  }),
  segwey: grunt('segwey', 'OFFICER SEGWEY', { role: 'rusher', h: 104, hp: 90, speed: 96, reach: 60, dmg: 14, cooldown: 1350, score: 740 }, {
    sizeClass: 'heavy',
    canBeGrappled: false,
    tuning: { chargeSpeed: 270, chargeMs: 700, chargeRange: [80, 330] },
    cry: 'PROTECT AND SWERVE!'
  }),

  // ===== FINALE =====
  ghostwriter: grunt('ghostwriter', 'GHOST WRITER', { role: 'caster', h: 88, hp: 66, speed: 80, reach: 50, dmg: 13, cooldown: 1400, score: 800 }, {
    hover: true,
    brain: 'phase',
    tuning: { shot: { kind: 'page' } },
    cry: 'NO CREDIT! AS USUAL!'
  }),
  /** The Samurai Abstinence Patrol: everything Ninja Sex Party is not. They only come as a pair. */
  neverbone: patrolman('neverbone', 'ARIN NEVERBONE', { role: 'midboss', h: 108, hp: 210, speed: 80, reach: 68, dmg: 17, cooldown: 1200, score: 4000 }),
  samuraibarry: patrolman('samuraibarry', 'SAMURAI BARRY', { role: 'midboss', h: 98, hp: 170, speed: 96, reach: 86, dmg: 13, cooldown: 1250, score: 4000 }),
  /** The cliff in Glasgow: one short round, then she leaves. */
  jk_draft: { ...ROWLING, type: 'jk_draft', maxHp: 190, bars: 2, scoreValue: 4000, nextForm: undefined, escapes: true },
  jk: ROWLING,
  jk_beast: {
    type: 'jk_beast',
    displayName: 'ROWLING UNCUT',
    variants: ['ROWLING UNCUT'],
    textureKey: 'boss-jk-beast',
    portraitKey: 'portrait-jk-beast',
    hudKey: 'hud-jk-beast',
    sizeClass: 'colossus',
    frameWidth: 208,
    frameHeight: 208,
    footAnchorY: 198,
    maxHp: 460,
    bars: 4,
    scoreValue: 15000,
    walkSpeedX: 74,
    walkSpeedY: 48,
    attackRangeX: 96,
    attackDamage: 22,
    attackCooldownMs: 1150,
    isBoss: true,
    isFinalBoss: true,
    canBeGrappled: false,
    role: 'boss_beast'
  },
  /** She is beaten, the crew runs for the car, and then there is an epilogue. */
  jk_head: {
    type: 'jk_head',
    displayName: 'THE EPILOGUE',
    variants: ['THE EPILOGUE'],
    textureKey: 'boss-jk-head',
    portraitKey: 'portrait-jk-head',
    hudKey: 'hud-jk-head',
    sizeClass: 'colossus',
    // The hole is as deep as the deck, so she can be reached from nearly every lane.
    sizeOverride: { hurtboxDepthY: 58, hurtboxRadiusX: 82 },
    frameWidth: 208,
    frameHeight: 208,
    footAnchorY: 198,
    maxHp: 520,
    bars: 4,
    scoreValue: 20000,
    walkSpeedX: 0,
    walkSpeedY: 0,
    attackRangeX: 0,
    attackDamage: 11,
    attackCooldownMs: 1000,
    isBoss: true,
    isFinalBoss: true,
    canBeGrappled: false,
    rooted: true,
    brain: 'epilogue',
    role: 'boss_beast'
  }
};
