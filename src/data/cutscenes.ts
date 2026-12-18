import type { CutsceneDef } from '../types/game';

export const CUTSCENES: Record<string, CutsceneDef> = {
  intro: {
    id: 'intro',
    title: 'PROLOGUE: GLASGOW 199X',
    panelKey: 'cutscene-intro',
    lines: [
      {
        speaker: 'J.K. SCOWLING',
        portraitKey: 'portrait-jk',
        side: 'right',
        accentColor: 0xc084fc,
        text: 'GLASGOW, BEHOLD MY CURSED QUILL! WITH ONE RETCON, YOUR CITY, MUSIC, AND MAGIC BELONG TO MY GREY SYNDICATE!'
      },
      {
        speaker: 'DANNY SEXBANG',
        portraitKey: 'portrait-danny',
        side: 'left',
        accentColor: 0x3fa9f5,
        text: 'WHOA, NOT COOL LADY! NOBODY CANCELS ROCK N ROLL OR TURNS OUR TOUR STOP INTO A BORING PLOT HOLE!'
      },
      {
        speaker: 'NINJA BRIAN',
        portraitKey: 'portrait-brian',
        side: 'left',
        accentColor: 0xe63946,
        text: '...'
      },
      {
        speaker: 'ARIN HANSON',
        portraitKey: 'portrait-arin',
        side: 'left',
        accentColor: 0xf59e0b,
        text: 'THATS IT! IM THE VIDEO GAME BOY, AND WERE PUNCHING OUR WAY TO THE CLYDE DOCKS! SWAP IN, BOYS!'
      }
    ],
    nextScene: 'StageScene',
    nextData: { stageId: 'w1-1' }
  },

  glasgow_boss_intro: {
    id: 'glasgow_boss_intro',
    title: 'DOCKYARD AMBUSH',
    panelKey: 'cutscene-intro',
    lines: [
      {
        speaker: 'J.K. SCOWLING',
        portraitKey: 'portrait-jk',
        side: 'right',
        accentColor: 0xc084fc,
        text: 'HMPH! YOU SURVIVED MY SUBWAY GOBLINS? TOO LATE! THE PORTAL TO BERLIN IS ALREADY CRACKING OPEN!'
      },
      {
        speaker: 'LORD CONEHEAD',
        portraitKey: 'portrait-boss_cone',
        side: 'right',
        accentColor: 0xf97316,
        text: 'OCH! BY THE SACRED TRAFFIC CONE OF DUKE STREET, NAE AMERICAN ROCKSTAR PASSES THIS PIER!'
      },
      {
        speaker: 'DANNY SEXBANG',
        portraitKey: 'portrait-danny',
        side: 'left',
        accentColor: 0x3fa9f5,
        text: 'HE... ENCHANTED THE STATUE CONE?! BRIAN, GET THE SHURIKENS!'
      },
      {
        speaker: 'NINJA BRIAN',
        portraitKey: 'portrait-brian',
        side: 'left',
        accentColor: 0xe63946,
        text: '... (ALREADY AIMING.)'
      }
    ],
    nextScene: 'StageScene',
    nextData: { stageId: 'w1-3', startAtBoss: true }
  },

  world1_clear: {
    id: 'world1_clear',
    title: 'GLASGOW LIBERATED!',
    panelKey: 'cutscene-intro',
    lines: [
      {
        speaker: 'LORD CONEHEAD',
        portraitKey: 'portrait-boss_cone',
        side: 'right',
        accentColor: 0xf97316,
        text: 'GAH! MY CONE... MY GLORIOUS CONE! ALRIGHT LADS, ILL RETURN IT TO THE DUKE... JUST TAKE ME IRN-BRU!'
      },
      {
        speaker: 'J.K. SCOWLING',
        portraitKey: 'portrait-jk',
        side: 'right',
        accentColor: 0xc084fc,
        text: 'FOOLS! ENJOY YOUR VICTORY! NEXT STOP: BERLIN — AND THEN MY ULTIMATE FANTASY REALM WILL ERASE YOU FOREVER!'
      },
      {
        speaker: 'ARIN HANSON',
        portraitKey: 'portrait-arin',
        side: 'left',
        accentColor: 0xf59e0b,
        text: 'A FANTASY REALM?! BETTER NOT HAVE ANY WATER TEMPLES OR IM GONNA LOSE IT!'
      },
      {
        speaker: 'DANNY SEXBANG',
        portraitKey: 'portrait-danny',
        side: 'left',
        accentColor: 0x3fa9f5,
        text: 'HAPPY BIRTHDAY, CHAMPION! GLASGOW IS SAFE... ONWARD TO WORLD 2: BERLIN!'
      }
    ],
    nextScene: 'WorldMapScene',
    nextData: { world1JustCleared: true }
  }
};
