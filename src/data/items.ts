import type { ItemDef, ItemType, WeaponClass, WeaponSfxKey, WeaponType } from '../types/game';
import { FX_WEAPON_FRAMES, HELD_WEAPON_FRAMES, ITEM_FRAMES } from './spriteFrames';

export const NEW_WEAPON_IDS = [
  'synth_blaster',
  'berlin_smg',
  'arcane_repeater',
  'kunai_pack',
  'irnbru_bombs'
] as const;

export type NewWeaponId = (typeof NEW_WEAPON_IDS)[number];

/**
 * Union covering existing + Wave 6B shooting/multi-throw weapons so items.ts stays
 * 100% type-safe both before and after Wave 6B-2 expands ItemType/WeaponType in types/game.ts.
 */
export type ExtendedWeaponType = WeaponType | NewWeaponId;
export type ExtendedItemType = ItemType | NewWeaponId;

export type WeaponGripArchetype = 'melee_light' | 'melee_heavy' | 'ranged_gun' | 'thrown_pack';

export type RangedProjectileKind =
  | 'bolt_laser'
  | 'bolt_smg'
  | 'bolt_arcane'
  | 'kunai'
  | 'grenade_lob';

export type RangedWeaponSfxKey =
  | WeaponSfxKey
  | 'gun_laser'
  | 'gun_smg'
  | 'gun_arcane'
  | 'grenade_bounce'
  | 'gun_empty_click';

export interface RangedWeaponProfile {
  cadenceMs: number;
  projectileKind: RangedProjectileKind;
  projectileSpeed: number;
  burstCount?: number;
  pierceCount?: number;
  aoeRadiusX?: number;
  aoeRadiusY?: number;
  bossDamageMult: number;
  armorDamage: number;
  canBreakBlock: boolean;
  recoilPx: number;
  casingColor?: number;
  muzzleFrame?: number;
  projectileFrame?: number;
  sfxFire: RangedWeaponSfxKey;
  sfxHit: RangedWeaponSfxKey;
}

export interface ExtendedItemDef extends Omit<ItemDef, 'type'> {
  type: ExtendedItemType;
  gripArchetype?: WeaponGripArchetype;
  /** Measured handle center X inside 60x60 held-weapons.png cell (NOT sprite center). */
  gripX?: number;
  /** Measured handle center Y inside 60x60 held-weapons.png cell (NOT sprite center). */
  gripY?: number;
  /** Measured barrel muzzle / weapon tip X inside 60x60 held-weapons.png cell. */
  muzzleX?: number;
  /** Measured barrel muzzle / weapon tip Y inside 60x60 held-weapons.png cell. */
  muzzleY?: number;
  rangedProfile?: RangedWeaponProfile;
}

export type ItemDefFor<K extends ExtendedItemType> = Omit<ExtendedItemDef, 'type'> & { type: K };
export type ItemDefsMap = { [K in ExtendedItemType]: ItemDefFor<K> };

export const ALL_WEAPON_IDS: readonly ExtendedWeaponType[] = [
  'cone_bat',
  'lead_pipe',
  'kunai',
  'club_mate',
  'ubahn_baton',
  'hero_sword',
  'buster_blade',
  ...NEW_WEAPON_IDS
] as const;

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
 * Shared Weapon Combat 3.0 frame timing & velocity table (480x360).
 * Individual weapons apply subtle speedMult adjustments on top of their class.
 * Wave 6B (#163 Sec 3B #4): trimmed hitstop3Ms (heavy 104->84, medium 86->74, light 72->64)
 * for snappier heavy-weapon flow & smoother 2P Co-op rhythm.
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
    hitstop3Ms: 64,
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
    hitstop3Ms: 74,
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
    hitstop3Ms: 84,
    throwSpeedPx: 440
  }
};

export const ITEM_DEFS: ItemDefsMap = {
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
    gripArchetype: 'melee_light',
    gripX: 12,
    gripY: 48,
    muzzleX: 44,
    muzzleY: 15,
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
    gripArchetype: 'melee_heavy',
    gripX: 12,
    gripY: 48,
    muzzleX: 45,
    muzzleY: 20,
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
    gripArchetype: 'thrown_pack',
    gripX: 12,
    gripY: 48,
    muzzleX: 27,
    muzzleY: 34,
    weaponProfile: {
      weaponClass: 'light',
      speedMult: 1.25,
      throwMult: 1.6,
      ammoThrow: true,
      slashStyle: 'blade_flick',
      sfxSwing: 'whoosh',
      sfxHit: 'weapon_hit_blade'
    },
    rangedProfile: {
      cadenceMs: 185,
      projectileKind: 'kunai',
      projectileSpeed: 560,
      burstCount: 1,
      pierceCount: 1,
      bossDamageMult: 0.8,
      armorDamage: 0,
      canBreakBlock: false,
      recoilPx: 2,
      projectileFrame: FX_WEAPON_FRAMES.shuriken_spin,
      sfxFire: 'whoosh',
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
    gripArchetype: 'melee_light',
    gripX: 12,
    gripY: 48,
    muzzleX: 27,
    muzzleY: 33,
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
    gripArchetype: 'melee_light',
    gripX: 12,
    gripY: 48,
    muzzleX: 41,
    muzzleY: 19,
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
    gripArchetype: 'melee_light',
    gripX: 12,
    gripY: 48,
    muzzleX: 46,
    muzzleY: 13,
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
    gripArchetype: 'melee_heavy',
    gripX: 12,
    gripY: 48,
    muzzleX: 50,
    muzzleY: 4,
    weaponProfile: {
      weaponClass: 'heavy',
      speedMult: 0.8,
      throwMult: 1.65,
      depthBonus: 10,
      slashStyle: 'greatsword_cleave',
      sfxSwing: 'weapon_cleave',
      sfxHit: 'weapon_hit_blade'
    }
  },
  // ---- Wave 6B Shooting & Multi-Throw Weapons ----
  synth_blaster: {
    type: 'synth_blaster',
    frame: ITEM_FRAMES.synth_blaster,
    heldFrame: HELD_WEAPON_FRAMES.synth_blaster,
    label: 'SYNTH BLASTER',
    kind: 'weapon',
    value: 14,
    durability: 16,
    rangeBonus: 180,
    slashColor: 0x38bdf8,
    weaponClass: 'light',
    gripArchetype: 'ranged_gun',
    gripX: 16,
    gripY: 38,
    muzzleX: 43,
    muzzleY: 30,
    weaponProfile: {
      weaponClass: 'light',
      speedMult: 1.12,
      throwMult: 1.85,
      slashStyle: 'neon_streak',
      sfxSwing: 'whoosh',
      sfxHit: 'hit_heavy'
    },
    rangedProfile: {
      cadenceMs: 190,
      projectileKind: 'bolt_laser',
      projectileSpeed: 540,
      burstCount: 1,
      pierceCount: 1,
      bossDamageMult: 0.65,
      armorDamage: 0,
      canBreakBlock: false,
      recoilPx: 3,
      muzzleFrame: FX_WEAPON_FRAMES.muzzle_star,
      projectileFrame: FX_WEAPON_FRAMES.bolt_laser,
      sfxFire: 'gun_laser',
      sfxHit: 'hit_light'
    }
  },
  berlin_smg: {
    type: 'berlin_smg',
    frame: ITEM_FRAMES.berlin_smg,
    heldFrame: HELD_WEAPON_FRAMES.berlin_smg,
    label: 'BERLIN SMG',
    kind: 'weapon',
    value: 9,
    durability: 24,
    rangeBonus: 190,
    slashColor: 0xf43f5e,
    weaponClass: 'light',
    gripArchetype: 'ranged_gun',
    gripX: 16,
    gripY: 38,
    muzzleX: 44,
    muzzleY: 31,
    weaponProfile: {
      weaponClass: 'light',
      speedMult: 1.2,
      throwMult: 2.0,
      slashStyle: 'neon_streak',
      sfxSwing: 'whoosh',
      sfxHit: 'hit_heavy'
    },
    rangedProfile: {
      cadenceMs: 110,
      projectileKind: 'bolt_smg',
      projectileSpeed: 620,
      burstCount: 1,
      pierceCount: 1,
      bossDamageMult: 0.65,
      // Engine applies 1 armor damage on every 3rd SMG round
      armorDamage: 1,
      canBreakBlock: false,
      recoilPx: 2,
      casingColor: 0xfbbf24,
      muzzleFrame: FX_WEAPON_FRAMES.muzzle_smg,
      projectileFrame: FX_WEAPON_FRAMES.bolt_smg,
      sfxFire: 'gun_smg',
      sfxHit: 'hit_light'
    }
  },
  arcane_repeater: {
    type: 'arcane_repeater',
    frame: ITEM_FRAMES.arcane_repeater,
    heldFrame: HELD_WEAPON_FRAMES.arcane_repeater,
    label: 'ARCANE CASTER',
    kind: 'weapon',
    value: 11,
    durability: 16,
    rangeBonus: 185,
    slashColor: 0xa855f7,
    weaponClass: 'medium',
    gripArchetype: 'ranged_gun',
    gripX: 16,
    gripY: 38,
    muzzleX: 47,
    muzzleY: 33,
    weaponProfile: {
      weaponClass: 'medium',
      speedMult: 1.0,
      throwMult: 1.8,
      guardBreakBonus: 1.25,
      slashStyle: 'neon_streak',
      sfxSwing: 'whoosh',
      sfxHit: 'hit_heavy'
    },
    rangedProfile: {
      cadenceMs: 210,
      projectileKind: 'bolt_arcane',
      projectileSpeed: 520,
      burstCount: 2,
      pierceCount: 2,
      bossDamageMult: 0.65,
      armorDamage: 1,
      canBreakBlock: true,
      recoilPx: 3,
      muzzleFrame: FX_WEAPON_FRAMES.muzzle_arcane,
      projectileFrame: FX_WEAPON_FRAMES.bolt_arcane,
      sfxFire: 'gun_arcane',
      sfxHit: 'hit_heavy'
    }
  },
  kunai_pack: {
    type: 'kunai_pack',
    frame: ITEM_FRAMES.kunai_pack,
    heldFrame: HELD_WEAPON_FRAMES.kunai_pack,
    label: 'KUNAI PACK',
    kind: 'weapon',
    value: 18,
    durability: 8,
    rangeBonus: 170,
    throwable: true,
    slashColor: 0xe2e8f0,
    weaponClass: 'light',
    gripArchetype: 'thrown_pack',
    gripX: 18,
    gripY: 44,
    muzzleX: 32,
    muzzleY: 29,
    weaponProfile: {
      weaponClass: 'light',
      speedMult: 1.25,
      throwMult: 1.5,
      ammoThrow: true,
      slashStyle: 'blade_flick',
      sfxSwing: 'whoosh',
      sfxHit: 'weapon_hit_blade'
    },
    rangedProfile: {
      cadenceMs: 170,
      projectileKind: 'kunai',
      projectileSpeed: 600,
      burstCount: 1,
      pierceCount: 2,
      bossDamageMult: 0.8,
      armorDamage: 1,
      canBreakBlock: false,
      recoilPx: 2,
      projectileFrame: FX_WEAPON_FRAMES.shuriken_spin,
      sfxFire: 'whoosh',
      sfxHit: 'weapon_hit_blade'
    }
  },
  irnbru_bombs: {
    type: 'irnbru_bombs',
    frame: ITEM_FRAMES.irnbru_bombs,
    heldFrame: HELD_WEAPON_FRAMES.irnbru_bombs,
    label: 'IRN-BRU BOMBS',
    kind: 'weapon',
    value: 34,
    durability: 4,
    rangeBonus: 150,
    throwable: true,
    slashColor: 0xf97316,
    weaponClass: 'medium',
    gripArchetype: 'thrown_pack',
    gripX: 29,
    gripY: 33,
    muzzleX: 36,
    muzzleY: 20,
    weaponProfile: {
      weaponClass: 'medium',
      speedMult: 0.95,
      throwMult: 1.4,
      ammoThrow: true,
      shatterOnLastHit: true,
      guardBreakBonus: 1.5,
      slashStyle: 'blunt_snap',
      sfxSwing: 'whoosh',
      sfxHit: 'prop_glass_smash'
    },
    rangedProfile: {
      cadenceMs: 360,
      projectileKind: 'grenade_lob',
      projectileSpeed: 250,
      burstCount: 1,
      pierceCount: 1,
      aoeRadiusX: 54,
      aoeRadiusY: 32,
      bossDamageMult: 0.8,
      armorDamage: 2,
      canBreakBlock: true,
      recoilPx: 3,
      projectileFrame: FX_WEAPON_FRAMES.fizz_bomb_0,
      sfxFire: 'whoosh',
      sfxHit: 'grenade_bounce'
    }
  }
};

const WEAPON_TIMING_CACHE: Partial<Record<ExtendedWeaponType, WeaponClassFrameData>> = {};

function scaleDuration(ms: number, effMult: number): number {
  return Math.max(135, Math.round(ms / effMult / 5) * 5);
}

export function getWeaponTiming(weaponType: ExtendedWeaponType): WeaponClassFrameData {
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
