import type { EnemyType } from '../types/game';

export interface BossEntranceLine {
  speaker: string;
  /** Portrait with a talking strip. Without one the speaker's sprite head is shown instead. */
  portraitKey?: string;
  accentColor: number;
  text: string;
}

export interface BossEntranceDef {
  name: string;
  epithet: string;
  /** The boss speaks, a hero answers. Two short lines at most. */
  lines: readonly [BossEntranceLine, BossEntranceLine];
}

const danny = (text: string): BossEntranceLine => ({ speaker: 'DANNY SEXBANG', portraitKey: 'portrait-danny', accentColor: 0x3fa9f5, text });
const brian = (text: string): BossEntranceLine => ({ speaker: 'NINJA BRIAN', portraitKey: 'portrait-brian', accentColor: 0xe63946, text });
const arin = (text: string): BossEntranceLine => ({ speaker: 'ARIN HANSON', portraitKey: 'portrait-arin', accentColor: 0xf59e0b, text });

const ENTRANCES: Readonly<Record<string, BossEntranceDef>> = {
  jock: {
    name: 'AULD JOCK',
    epithet: 'BARRAS BRAWLER',
    lines: [{ speaker: 'AULD JOCK', accentColor: 0xf97316, text: 'MARKET IS SHUT, PAL.' }, arin('IT IS 11 PM. WE FIGURED.')]
  },
  'jock@w3-2': {
    name: 'AIR CAPTAIN',
    epithet: 'SKY DREADNOUGHT',
    lines: [{ speaker: 'AIR CAPTAIN', accentColor: 0x48e0f0, text: 'NO REFUNDS ON THIS FLIGHT.' }, danny('WE NEVER EVEN GOT PEANUTS!')]
  },
  conehead: {
    name: 'LORD CONEHEAD',
    epithet: 'DUKE OF THE CLYDE',
    lines: [
      { speaker: 'LORD CONEHEAD', portraitKey: 'portrait-boss_cone', accentColor: 0xf97316, text: 'NOBODY LEAVES GLASGOW.' },
      danny('NICE... HELMET.')
    ]
  },
  sven: {
    name: 'SVEN',
    epithet: 'GUARDIAN OF THE DOOR',
    lines: [
      { speaker: 'SVEN', portraitKey: 'portrait-boss_sven', accentColor: 0x38bdf8, text: 'HEUTE LEIDER NICHT.' },
      arin('HE SAYS HE LOVES OUR OUTFITS!')
    ]
  },
  baki: {
    name: 'BAKI HANMA',
    epithet: 'SON OF OGRE',
    lines: [
      { speaker: 'BAKI HANMA', portraitKey: 'portrait-boss_baki', accentColor: 0xf59e0b, text: 'HOLD ON TO THE POLE.' },
      arin('WE HAVE A VALID TICKET!')
    ]
  },
  'baki@w2-3': {
    name: 'BAKI HANMA',
    epithet: 'SON OF OGRE',
    lines: [
      { speaker: 'BAKI HANMA', portraitKey: 'portrait-boss_baki', accentColor: 0xf59e0b, text: 'YOU CAME BACK. GOOD.' },
      brian('...')
    ]
  },
  yujiro: {
    name: 'YUJIRO HANMA',
    epithet: 'THE OGRE',
    lines: [
      { speaker: 'YUJIRO HANMA', portraitKey: 'portrait-boss_yujiro', accentColor: 0xef4444, text: 'SON. MOVE.' },
      danny('YOUR DAD CAME?!')
    ]
  },
  jk: {
    name: 'J.K. ROWLING',
    epithet: 'AUTHOR OF ALL THIS',
    lines: [
      { speaker: 'J.K. ROWLING', portraitKey: 'portrait-jk', accentColor: 0xc084fc, text: 'YOU SHOULD HAVE QUIT IN CHAPTER TWO.' },
      danny('WE SKIPPED TO THE END!')
    ]
  }
};

export function getBossEntrance(type: EnemyType, stageId: string): BossEntranceDef | undefined {
  return ENTRANCES[`${type}@${stageId}`] ?? ENTRANCES[type];
}
