import type { ItemDef, ItemType, WeaponClass, WeaponType } from '../types/game';
import { HELD_WEAPON_FRAMES, ITEM_FRAMES } from './spriteFrames';

export interface WeaponClassFrameData {
  swing1Ms: number;
  swing2Ms: number;
  swing3Ms: number;
  blitzMs: number;
  jumpMs: number;
  throwMs: number;
  hitstop1Ms: number;
  hitstop2Ms: number;
  hitstop3Ms: number;
  throwSpeedPx: number;
}

/**
 * Shared Weapon Combat 2.0 frame timing & velocity table (480x360).
 * Individual weapons apply subtle speedMult adjustments on top of their class.
 */
export const WEAPON_CLASS_TIMING: Record<WeaponClass, WeaponClassFrameData> = {
  light: {
    swing1Ms: 180,
    swing2Ms: 190,
    swing3Ms: 250,
    blitzMs: 280,
    jumpMs: 280,
    throwMs: 210,
    hitstop1Ms: 42,
    hitstop2Ms: 48,
    hitstop3Ms: 72,
    throwSpeedPx: 520
  },
  medium: {
    swing1Ms: 215,
    swing2Ms: 230,
    swing3Ms: 310,
    blitzMs: 320,
    jumpMs: 320,
    throwMs: 230,
    hitstop1Ms: 50,
    hitstop2Ms: 58,
    hitstop3Ms: 86,
    throwSpeedPx: 470
  },
  heavy: {
    swing1Ms: 260,
    swing2Ms: 280,
    swing3Ms: 380,
    blitzMs: 360,
    jumpMs: 350,
    throwMs: 260,
    hitstop1Ms: 62,
    hitstop2Ms: 70,
    hitstop3Ms: 104,
    throwSpeedPx: 440
  }
};

export const ITEM_DEFS: Record<ItemType, ItemDef> = {
  haggis: { type: 'haggis', frame: ITEM_FRAMES.haggis, label: 'ROAST HAGGIS', kind: 'heal', value: 999 },
  irnbru: { type: 'irnbru', frame: ITEM_FRAMES.irnbru, label: 'IRN-BRU', kind: 'heal', value: 46 },
  doner: { type: 'doner', frame: ITEM_FRAMES.doner, label: 'BERLIN DONER', kind: 'heal', value: 999 },
  cassette: { type: 'cassette', frame: ITEM_FRAMES.cassette, label: 'NSP TAPE', kind: 'score', value: 1000 },
  vinyl: { type: 'vinyl', frame: ITEM_FRAMES.vinyl, label: 'GOLD VINYL', kind: 'score', value: 1500 },
  oneup: { type: 'oneup', frame: ITEM_FRAMES.oneup, label: '1UP STAR', kind: 'oneup', value: 1 },
  cone_bat: {
    type: 'cone_bat',
    frame: ITEM_FRAMES.cone_bat,
    heldFrame: HELD_WEAPON_FRAMES.cone_bat,
    label: 'CONE BAT',
    kind: 'weapon',
    value: 16,
    durability: 7,
    rangeBonus: 34,
    slashColor: 0xf97316,
    weaponClass: 'medium',
    weaponProfile: {
      weaponClass: 'medium',
      speedMult: 1.0,
      throwMult: 1.35,
      slashStyle: 'blunt_arc',
      sfxSwing: 'weapon_swing_blunt',
      sfxHit: 'weapon_hit_metal'
    }
  },
  lead_pipe: {
    type: 'lead_pipe',
    frame: ITEM_FRAMES.lead_pipe,
    heldFrame: HELD_WEAPON_FRAMES.lead_pipe,
    label: 'CLYDE PIPE',
    kind: 'weapon',
    value: 22,
    durability: 8,
    rangeBonus: 36,
    slashColor: 0xcbd5e1,
    weaponClass: 'heavy',
    weaponProfile: {
      weaponClass: 'heavy',
      speedMult: 0.92,
      throwMult: 1.45,
      depthBonus: 6,
      slashStyle: 'heavy_arc',
      sfxSwing: 'weapon_swing_blunt',
      sfxHit: 'weapon_hit_metal'
    }
  },
  kunai: {
    type: 'kunai',
    frame: ITEM_FRAMES.kunai,
    heldFrame: HELD_WEAPON_FRAMES.kunai,
    label: 'KUNAI',
    kind: 'weapon',
    value: 14,
    durability: 5,
    rangeBonus: 18,
    throwable: true,
    slashColor: 0xe2e8f0,
    weaponClass: 'light',
    weaponProfile: {
      weaponClass: 'light',
      speedMult: 1.25,
      throwMult: 1.6,
      ammoThrow: true,
      slashStyle: 'blade_flick',
      sfxSwing: 'whoosh',
      sfxHit: 'weapon_hit_blade'
    }
  },
  club_mate: {
    type: 'club_mate',
    frame: ITEM_FRAMES.club_mate,
    heldFrame: HELD_WEAPON_FRAMES.club_mate,
    label: 'CLUB-MATE',
    kind: 'weapon',
    value: 15,
    durability: 6,
    rangeBonus: 28,
    slashColor: 0xfacc15,
    weaponClass: 'light',
    weaponProfile: {
      weaponClass: 'light',
      speedMult: 1.15,
      throwMult: 1.45,
      shatterOnLastHit: true,
      slashStyle: 'blunt_snap',
      sfxSwing: 'weapon_swing_blunt',
      sfxHit: 'weapon_hit_metal'
    }
  },
  ubahn_baton: {
    type: 'ubahn_baton',
    frame: ITEM_FRAMES.ubahn_baton,
    heldFrame: HELD_WEAPON_FRAMES.ubahn_baton,
    label: 'STROBE BATON',
    kind: 'weapon',
    value: 20,
    durability: 8,
    rangeBonus: 32,
    slashColor: 0x38bdf8,
    weaponClass: 'medium',
    weaponProfile: {
      weaponClass: 'medium',
      speedMult: 1.08,
      throwMult: 1.35,
      slashStyle: 'neon_streak',
      sfxSwing: 'weapon_swing_blunt',
      sfxHit: 'weapon_hit_metal'
    }
  },
  hero_sword: {
    type: 'hero_sword',
    frame: ITEM_FRAMES.hero_sword,
    heldFrame: HELD_WEAPON_FRAMES.hero_sword,
    label: 'HERO SWORD',
    kind: 'weapon',
    value: 24,
    durability: 10,
    rangeBonus: 44,
    slashColor: 0x4ade80,
    weaponClass: 'medium',
    weaponProfile: {
      weaponClass: 'medium',
      speedMult: 1.05,
      throwMult: 1.5,
      guardBreakBonus: 1.15,
      slashStyle: 'blade_cleave',
      sfxSwing: 'sword_slash',
      sfxHit: 'weapon_hit_blade'
    }
  },
  buster_blade: {
    type: 'buster_blade',
    frame: ITEM_FRAMES.buster_blade,
    heldFrame: HELD_WEAPON_FRAMES.buster_blade,
    label: 'BUSTER BLADE',
    kind: 'weapon',
    value: 32,
    durability: 9,
    rangeBonus: 52,
    slashColor: 0x67e8f9,
    weaponClass: 'heavy',
    weaponProfile: {
      weaponClass: 'heavy',
      speedMult: 0.8,
      throwMult: 1.65,
      depthBonus: 10,
      slashStyle: 'greatsword_cleave',
      sfxSwing: 'weapon_cleave',
      sfxHit: 'weapon_hit_blade'
    }
  }
};

const WEAPON_TIMING_CACHE: Partial<Record<WeaponType, WeaponClassFrameData>> = {};

function scaleDuration(ms: number, effMult: number): number {
  return Math.max(135, Math.round(ms / effMult / 5) * 5);
}

export function getWeaponTiming(weaponType: WeaponType): WeaponClassFrameData {
  const cached = WEAPON_TIMING_CACHE[weaponType];
  if (cached) return cached;

  const def = ITEM_DEFS[weaponType];
  const cls: WeaponClass = def.weaponProfile?.weaponClass ?? def.weaponClass ?? 'medium';
  const base = WEAPON_CLASS_TIMING[cls];
  const rawMult = def.weaponProfile?.speedMult ?? 1.0;
  // Gentle 65% speed curve keeps kunai razor-fast and buster_blade weighty without sluggishness
  const effMult = Math.max(0.84, Math.min(1.22, 1 + (rawMult - 1) * 0.65));
  const hitstopScale = 1 / Math.sqrt(effMult);

  const computed: WeaponClassFrameData = {
    swing1Ms: scaleDuration(base.swing1Ms, effMult),
    swing2Ms: scaleDuration(base.swing2Ms, effMult),
    swing3Ms: scaleDuration(base.swing3Ms, effMult),
    blitzMs: scaleDuration(base.blitzMs, effMult),
    jumpMs: scaleDuration(base.jumpMs, effMult),
    throwMs: scaleDuration(base.throwMs, effMult),
    hitstop1Ms: Math.round(base.hitstop1Ms * hitstopScale),
    hitstop2Ms: Math.round(base.hitstop2Ms * hitstopScale),
    hitstop3Ms: Math.round(base.hitstop3Ms * hitstopScale),
    throwSpeedPx: Math.round(base.throwSpeedPx * (0.85 + 0.15 * effMult))
  };
  WEAPON_TIMING_CACHE[weaponType] = computed;
  return computed;
}
