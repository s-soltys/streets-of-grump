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
  /** Walks on next to the boss and stays quiet. */
  partner?: EnemyType;
}

const danny = (text: string): BossEntranceLine => ({ speaker: 'DANNY SEXBANG', portraitKey: 'portrait-danny', accentColor: 0x3fa9f5, text });
const brian = (text: string): BossEntranceLine => ({ speaker: 'NINJA BRIAN', portraitKey: 'portrait-brian', accentColor: 0xe63946, text });
const arin = (text: string): BossEntranceLine => ({ speaker: 'ARIN HANSON', portraitKey: 'portrait-arin', accentColor: 0xf59e0b, text });

const boss = (name: string, epithet: string, portrait: string, accentColor: number, line: string, answer: BossEntranceLine): BossEntranceDef => ({
  name,
  epithet,
  lines: [{ speaker: name, portraitKey: `portrait-${portrait}`, accentColor, text: line }, answer]
});

export const BOSS_ENTRANCES: Readonly<Record<string, BossEntranceDef>> = {
  sven: boss('SVEN', 'GUARDIAN OF THE DOOR', 'boss_sven', 0x38bdf8, 'NAECHSTER.', arin('HE SAYS WE ARE NEXT!')),
  baki: boss('BAKI HANMA', 'SON OF OGRE', 'boss_baki', 0xf59e0b, 'HOLD ON TO THE POLE.', arin('WE HAVE A VALID TICKET!')),
  'baki@w1-4': boss('BAKI HANMA', 'SON OF OGRE', 'boss_baki', 0xf59e0b, 'YOU CAME BACK. GOOD.', brian('...')),
  yujiro: boss('YUJIRO HANMA', 'THE OGRE', 'boss_yujiro', 0xef4444, 'SON. MOVE.', danny('YOUR DAD CAME?!')),
  jock: boss('AULD JOCK', 'BARRAS MARKET, STALL 9', 'jock', 0xf97316, 'YE TOUCH IT, YE BUY IT.', arin('IT IS A SOCK.')),
  duke_horse: boss('THE DUKE', 'STANDING STILL SINCE 1844', 'duke', 0x5fb39c, 'YOU HAVE MY FULL ATTENTION.', danny('NOBODY. SAY. ANYTHING.')),
  jk_draft: boss('J.K. ROWLING', 'AUTHOR OF ALL THIS', 'jk', 0xc084fc, 'NOBODY SKIPS TO THE CLIFF.', danny('WE TOOK THE TUNNEL!')),
  leeroy: boss('LEEROY JENKINS', 'DID NOT HEAR THE PLAN', 'leeroy', 0xfacc15, 'LEEEEEROOOOOY JENKINS!', danny('NOBODY SAID GO!')),
  uglysonic: boss('UGLY SONIC', 'AS SEEN IN THE FIRST TRAILER', 'uglysonic', 0x60a5fa, 'I CAN SMILE NOW. LOOK.', arin('PLEASE NO.')),
  owl: boss('THE TUTORIAL', 'PRESS ATTACK TO ATTACK', 'owl', 0xfbbf24, 'HOOT! BEFORE WE BEGIN, SOME BASICS.', arin('I DO NOT READ, DAN!')),
  necromancer: boss('THE NECROMANCER', 'KEEPER OF THE MYSTIC CRYSTAL', 'necromancer', 0x4ade80, 'WAIT FOR THE CHOIR. ...NOW.', danny('HAVE YOU EVER TRIED LOVE?')),
  neverbone: {
    name: 'SAMURAI ABSTINENCE PATROL',
    epithet: 'NO DRINKS. NO DANCING. BED BY NINE',
    lines: [
      { speaker: 'ARIN NEVERBONE', portraitKey: 'portrait-neverbone', accentColor: 0xf472b6, text: 'THE PARTY IS OVER. IT IS NEARLY NINE.' },
      arin('WHY DOES HE HAVE MY FACE?!')
    ],
    partner: 'samuraibarry'
  },
  jk: boss('J.K. ROWLING', 'AUTHOR OF ALL THIS', 'jk', 0xc084fc, 'YOU SHOULD HAVE QUIT IN CHAPTER TWO.', danny('WE SKIPPED TO THE END!')),
  jk_head: boss('THE EPILOGUE', 'NOBODY ASKED FOR ONE', 'jk-head', 0xc084fc, 'NOBODY LEAVES BEFORE THE EPILOGUE.', arin('LOOK AT THE SIZE OF THAT CHIN!'))
};

export function getBossEntrance(type: EnemyType, stageId: string): BossEntranceDef | undefined {
  return BOSS_ENTRANCES[`${type}@${stageId}`] ?? BOSS_ENTRANCES[type];
}
