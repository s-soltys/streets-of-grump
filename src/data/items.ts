import type { ItemDef, ItemType } from '../types/game';
import { HELD_WEAPON_FRAMES, ITEM_FRAMES } from './spriteFrames';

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
    rangeBonus: 20,
    slashColor: 0xf97316
  },
  lead_pipe: {
    type: 'lead_pipe',
    frame: ITEM_FRAMES.lead_pipe,
    heldFrame: HELD_WEAPON_FRAMES.lead_pipe,
    label: 'CLYDE PIPE',
    kind: 'weapon',
    value: 19,
    durability: 8,
    rangeBonus: 22,
    slashColor: 0xcbd5e1
  },
  kunai: {
    type: 'kunai',
    frame: ITEM_FRAMES.kunai,
    heldFrame: HELD_WEAPON_FRAMES.kunai,
    label: 'KUNAI',
    kind: 'weapon',
    value: 22,
    durability: 3,
    rangeBonus: 12,
    throwable: true,
    slashColor: 0xe2e8f0
  },
  club_mate: {
    type: 'club_mate',
    frame: ITEM_FRAMES.club_mate,
    heldFrame: HELD_WEAPON_FRAMES.club_mate,
    label: 'CLUB-MATE',
    kind: 'weapon',
    value: 17,
    durability: 6,
    rangeBonus: 16,
    slashColor: 0xfacc15
  },
  ubahn_baton: {
    type: 'ubahn_baton',
    frame: ITEM_FRAMES.ubahn_baton,
    heldFrame: HELD_WEAPON_FRAMES.ubahn_baton,
    label: 'STROBE BATON',
    kind: 'weapon',
    value: 22,
    durability: 8,
    rangeBonus: 24,
    slashColor: 0x38bdf8
  },
  hero_sword: {
    type: 'hero_sword',
    frame: ITEM_FRAMES.hero_sword,
    heldFrame: HELD_WEAPON_FRAMES.hero_sword,
    label: 'HERO SWORD',
    kind: 'weapon',
    value: 26,
    durability: 10,
    rangeBonus: 26,
    slashColor: 0x4ade80
  },
  buster_blade: {
    type: 'buster_blade',
    frame: ITEM_FRAMES.buster_blade,
    heldFrame: HELD_WEAPON_FRAMES.buster_blade,
    label: 'BUSTER BLADE',
    kind: 'weapon',
    value: 32,
    durability: 9,
    rangeBonus: 32,
    slashColor: 0x67e8f9
  }
};
