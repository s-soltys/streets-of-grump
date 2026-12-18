import type { ItemDef, ItemType } from '../types/game';
import { ITEM_FRAMES } from './spriteFrames';

export const ITEM_DEFS: Record<ItemType, ItemDef> = {
  haggis: {
    type: 'haggis',
    frame: ITEM_FRAMES.haggis,
    label: 'ROAST HAGGIS',
    kind: 'heal',
    value: 999
  },
  irnbru: {
    type: 'irnbru',
    frame: ITEM_FRAMES.irnbru,
    label: 'IRN-BRU',
    kind: 'heal',
    value: 44
  },
  cassette: {
    type: 'cassette',
    frame: ITEM_FRAMES.cassette,
    label: 'NSP TAPE',
    kind: 'score',
    value: 1000
  },
  vinyl: {
    type: 'vinyl',
    frame: ITEM_FRAMES.vinyl,
    label: 'GOLD VINYL',
    kind: 'score',
    value: 1500
  },
  oneup: {
    type: 'oneup',
    frame: ITEM_FRAMES.oneup,
    label: '1UP STAR',
    kind: 'oneup',
    value: 1
  },
  cone_bat: {
    type: 'cone_bat',
    frame: ITEM_FRAMES.cone_bat,
    label: 'CONE BAT',
    kind: 'weapon',
    value: 14,
    durability: 7,
    rangeBonus: 18
  },
  lead_pipe: {
    type: 'lead_pipe',
    frame: ITEM_FRAMES.lead_pipe,
    label: 'CLYDE PIPE',
    kind: 'weapon',
    value: 18,
    durability: 8,
    rangeBonus: 22
  },
  kunai: {
    type: 'kunai',
    frame: ITEM_FRAMES.kunai,
    label: 'KUNAI',
    kind: 'weapon',
    value: 20,
    durability: 3,
    rangeBonus: 10,
    throwable: true
  }
};
