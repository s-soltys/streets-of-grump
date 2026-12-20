import type { FighterDef, FighterId, RosterSlotId } from '../types/game';

/**
 * 6-Slot Streets of Rage 2-style character roster (calibrated for 480x360 modern-retro canvas).
 * Future characters #4-#6 drop right into slot4-slot6 using the same 32-frame 120x120 sheet contract.
 */
export const ROSTER_SLOTS: FighterDef[] = [
  {
    id: 'danny',
    unlocked: true,
    name: 'DANNY SEXBANG',
    shortName: 'DANNY',
    title: 'GLAM ROCK BRAWLER',
    accentColor: 0x3fa9f5,
    textureKey: 'hero-danny',
    portraitKey: 'portrait-danny',
    portraitAnimKey: 'portrait-danny-anim',
    hudKey: 'hud-danny',
    sizeClass: 'standard',
    strideCyclePx: 70,
    stats: { power: 3, speed: 4, technique: 4, jump: 4 },
    maxHp: 110,
    walkSpeedX: 142,
    walkSpeedY: 88,
    jumpVelocity: 368,
    damage: {
      jab1: 11,
      jab2: 14,
      finisher: 24,
      jumpKick: 17,
      blitz: 22,
      specialDef: 24,
      specialOff: 28,
      knee: 12,
      throwDmg: 26,
      tagBurst: 16
    },
    specialDefName: 'STARLIGHT SPIN',
    specialOffName: 'UNICORN BLAST',
    blitzName: 'SEXBANG SLIDE',
    offProjectileKind: 'star_blast',
    tagQuips: ['TIME TO ROCK!', 'FEEL THE GLAM!', 'TOTALLY RAD!'],
    victoryLine: 'ROCK N ROLL SAVES THE REALMS!'
  },
  {
    id: 'brian',
    unlocked: true,
    name: 'NINJA BRIAN',
    shortName: 'BRIAN',
    title: 'SILENT PH.D ASSASSIN',
    accentColor: 0xe63946,
    textureKey: 'hero-brian',
    portraitKey: 'portrait-brian',
    portraitAnimKey: 'portrait-brian-anim',
    hudKey: 'hud-brian',
    sizeClass: 'standard',
    strideCyclePx: 76,
    stats: { power: 3, speed: 5, technique: 5, jump: 5 },
    maxHp: 96,
    walkSpeedX: 166,
    walkSpeedY: 102,
    jumpVelocity: 402,
    damage: {
      jab1: 10,
      jab2: 13,
      finisher: 22,
      jumpKick: 16,
      blitz: 24,
      specialDef: 26,
      specialOff: 30,
      knee: 13,
      throwDmg: 24,
      tagBurst: 18
    },
    specialDefName: 'SMOKE SHURIKEN',
    specialOffName: 'DEATH GLARE',
    blitzName: 'SHADOW DASH',
    offProjectileKind: 'death_glare',
    tagQuips: ['...', '... ...', '*STARES*'],
    victoryLine: '...'
  },
  {
    id: 'arin',
    unlocked: true,
    name: 'ARIN HANSON',
    shortName: 'ARIN',
    title: 'VIDEO GAME BOY',
    accentColor: 0xf59e0b,
    textureKey: 'hero-arin',
    portraitKey: 'portrait-arin',
    portraitAnimKey: 'portrait-arin-anim',
    hudKey: 'hud-arin',
    sizeClass: 'standard',
    strideCyclePx: 70,
    stats: { power: 5, speed: 3, technique: 3, jump: 3 },
    maxHp: 128,
    walkSpeedX: 128,
    walkSpeedY: 80,
    jumpVelocity: 345,
    damage: {
      jab1: 14,
      jab2: 17,
      finisher: 30,
      jumpKick: 21,
      blitz: 28,
      specialDef: 30,
      specialOff: 34,
      knee: 15,
      throwDmg: 34,
      tagBurst: 20
    },
    specialDefName: 'MAX GRUMP RAGE',
    specialOffName: 'CHIN SHOCKWAVE',
    blitzName: 'RAGE CHARGE',
    offProjectileKind: 'chin_wave',
    tagQuips: ['IM THE ONE WHO WINS!', 'UNAVOIDABLE CHIN!', 'OH COME ON!'],
    victoryLine: 'I AM THE VIDEO GAME BOY!'
  },
  {
    id: 'slot4',
    unlocked: false,
    name: 'COMING SOON',
    shortName: '???',
    title: 'LOCKED CHALLENGER',
    accentColor: 0x56607e,
    textureKey: 'hero-danny',
    portraitKey: 'portrait-danny',
    hudKey: 'hud-danny',
    sizeClass: 'standard',
    strideCyclePx: 74,
    stats: { power: 0, speed: 0, technique: 0, jump: 0 },
    maxHp: 100,
    walkSpeedX: 136,
    walkSpeedY: 84,
    jumpVelocity: 360,
    damage: {
      jab1: 10, jab2: 12, finisher: 20, jumpKick: 15, blitz: 20,
      specialDef: 22, specialOff: 26, knee: 12, throwDmg: 24, tagBurst: 15
    },
    specialDefName: 'LOCKED',
    specialOffName: 'LOCKED',
    blitzName: 'LOCKED',
    offProjectileKind: 'star_blast',
    tagQuips: [],
    victoryLine: '',
    lockedHint: 'FUTURE BIRTHDAY PACK SLOT #4'
  },
  {
    id: 'slot5',
    unlocked: false,
    name: 'COMING SOON',
    shortName: '???',
    title: 'LOCKED CHALLENGER',
    accentColor: 0x56607e,
    textureKey: 'hero-brian',
    portraitKey: 'portrait-brian',
    hudKey: 'hud-brian',
    sizeClass: 'standard',
    strideCyclePx: 74,
    stats: { power: 0, speed: 0, technique: 0, jump: 0 },
    maxHp: 100,
    walkSpeedX: 136,
    walkSpeedY: 84,
    jumpVelocity: 360,
    damage: {
      jab1: 10, jab2: 12, finisher: 20, jumpKick: 15, blitz: 20,
      specialDef: 22, specialOff: 26, knee: 12, throwDmg: 24, tagBurst: 15
    },
    specialDefName: 'LOCKED',
    specialOffName: 'LOCKED',
    blitzName: 'LOCKED',
    offProjectileKind: 'death_glare',
    tagQuips: [],
    victoryLine: '',
    lockedHint: 'FUTURE BIRTHDAY PACK SLOT #5'
  },
  {
    id: 'slot6',
    unlocked: false,
    name: 'COMING SOON',
    shortName: '???',
    title: 'LOCKED CHALLENGER',
    accentColor: 0x56607e,
    textureKey: 'hero-arin',
    portraitKey: 'portrait-arin',
    hudKey: 'hud-arin',
    sizeClass: 'standard',
    strideCyclePx: 74,
    stats: { power: 0, speed: 0, technique: 0, jump: 0 },
    maxHp: 100,
    walkSpeedX: 136,
    walkSpeedY: 84,
    jumpVelocity: 360,
    damage: {
      jab1: 10, jab2: 12, finisher: 20, jumpKick: 15, blitz: 20,
      specialDef: 22, specialOff: 26, knee: 12, throwDmg: 24, tagBurst: 15
    },
    specialDefName: 'LOCKED',
    specialOffName: 'LOCKED',
    blitzName: 'LOCKED',
    offProjectileKind: 'chin_wave',
    tagQuips: [],
    victoryLine: '',
    lockedHint: 'FUTURE BIRTHDAY PACK SLOT #6'
  }
];

export const PLAYABLE_IDS: FighterId[] = ['danny', 'brian', 'arin'];

export const FIGHTER_MAP: Record<FighterId, FighterDef> = {
  danny: ROSTER_SLOTS[0],
  brian: ROSTER_SLOTS[1],
  arin: ROSTER_SLOTS[2]
};

export function getFighterDef(id: RosterSlotId): FighterDef {
  return ROSTER_SLOTS.find((f) => f.id === id) ?? ROSTER_SLOTS[0];
}
