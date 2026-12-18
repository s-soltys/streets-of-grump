import type { CutsceneDef } from '../types/game';

export const CUTSCENES: Record<string, CutsceneDef> = {
  intro: {
    id: 'intro',
    title: 'PROLOGUE: GLASGOW 199X',
    panelKey: 'cutscene-intro',
    lines: [
      { speaker: 'J.K. SCOWLING', portraitKey: 'portrait-jk', side: 'right', accentColor: 0xc084fc, text: 'GLASGOW, BOW TO MY CURSED QUILL! WITH ONE RETCON, YOUR CITY, MUSIC, AND MAGIC TURN GREY!' },
      { speaker: 'DANNY SEXBANG', portraitKey: 'portrait-danny', side: 'left', accentColor: 0x3fa9f5, text: 'NOT COOL, LADY! NOBODY CANCELS ROCK N ROLL OR HIJACKS THE FOUR CORNERS!' },
      { speaker: 'NINJA BRIAN', portraitKey: 'portrait-brian', side: 'left', accentColor: 0xe63946, text: '...' },
      { speaker: 'ARIN HANSON', portraitKey: 'portrait-arin', side: 'left', accentColor: 0xf59e0b, text: 'IM THE VIDEO GAME BOY, AND WERE CLEARING EVERY STOP ON THE CLOCKWORK! SWAP IN!' }
    ],
    nextScene: 'StageScene',
    nextData: { stageId: 'w1-1' }
  },
  glasgow_boss_intro: {
    id: 'glasgow_boss_intro',
    title: 'FINNIESTON DOCKS',
    panelKey: 'cutscene-intro',
    lines: [
      { speaker: 'J.K. SCOWLING', portraitKey: 'portrait-jk', side: 'right', accentColor: 0xc084fc, text: 'PAST THE SUBCRAWL? IMPRESSIVE. UNFORTUNATELY, MY BERLIN RIFT IS ALREADY OPEN!' },
      { speaker: 'LORD CONEHEAD', portraitKey: 'portrait-boss_cone', side: 'right', accentColor: 0xf97316, text: 'NAE AMERICAN ROCKSTAR PASSES THIS PIER! FOR THE GLORY OF DUKE STREET!' },
      { speaker: 'DANNY SEXBANG', portraitKey: 'portrait-danny', side: 'left', accentColor: 0x3fa9f5, text: 'HE ENCHANTED THE STATUE CONE?! BRIAN, HAND ME A TRAFFIC BAT!' }
    ],
    nextScene: 'StageScene',
    nextData: { stageId: 'w1-3', startAtBoss: true }
  },
  berlin_intro: {
    id: 'berlin_intro',
    title: 'WORLD 2: BERLIN',
    panelKey: 'cutscene-berlin',
    lines: [
      { speaker: 'ARIN HANSON', portraitKey: 'portrait-arin', side: 'left', accentColor: 0xf59e0b, text: 'WE MADE IT TO KREUZBERG! QUICK, GRAB A DONER AND A CLUB-MATE!' },
      { speaker: 'J.K. SCOWLING', portraitKey: 'portrait-jk', side: 'right', accentColor: 0xc084fc, text: 'TOO LATE! EVEN YOUR TECHNO CLUBS WORK FOR ME NOW. NOBODY GETS PAST THE DOOR!' },
      { speaker: 'NINJA BRIAN', portraitKey: 'portrait-brian', side: 'left', accentColor: 0xe63946, text: '... (PUTS ON ALL-BLACK SHADES.)' }
    ],
    nextScene: 'StageScene',
    nextData: { stageId: 'w2-1' }
  },
  berlin_boss_intro: {
    id: 'berlin_boss_intro',
    title: 'THE CONCRETE DOOR',
    panelKey: 'cutscene-berlin',
    lines: [
      { speaker: 'SVEN GATEKEEPER', portraitKey: 'portrait-boss_sven', side: 'right', accentColor: 0x38bdf8, text: 'HEUTE LEIDER NICHT. NOT TONIGHT, FRIENDS.' },
      { speaker: 'DANNY SEXBANG', portraitKey: 'portrait-danny', side: 'left', accentColor: 0x3fa9f5, text: 'DUDE, WE LITERALLY BROUGHT A NINJA AND A SPANDEX CAPE! CHECK THE GUESTLIST!' },
      { speaker: 'SVEN GATEKEEPER', portraitKey: 'portrait-boss_sven', side: 'right', accentColor: 0x38bdf8, text: '...CAPES? DEFINITELY NO. GET OUT!' }
    ],
    nextScene: 'StageScene',
    nextData: { stageId: 'w2-3', startAtBoss: true }
  },
  fantasy_intro: {
    id: 'fantasy_intro',
    title: 'WORLD 3: THE RIFT',
    panelKey: 'cutscene-fantasy',
    lines: [
      { speaker: 'J.K. SCOWLING', portraitKey: 'portrait-jk', side: 'right', accentColor: 0xc084fc, text: 'ENOUGH! WELCOME TO MY FANTASY REALM! TRAPPED IN RETRO TROPES FOREVER!' },
      { speaker: 'ARIN HANSON', portraitKey: 'portrait-arin', side: 'left', accentColor: 0xf59e0b, text: 'WHOA! CLAY POTS, RUINS, AND A SWORD?! I HAVE TRAINED MY WHOLE LIFE FOR THIS!' },
      { speaker: 'DANNY SEXBANG', portraitKey: 'portrait-danny', side: 'left', accentColor: 0x3fa9f5, text: 'OH NO, AN AIRSHIP! AND IS THAT... A GIANT BUSTER BLADE?! LETS GO!' }
    ],
    nextScene: 'StageScene',
    nextData: { stageId: 'w3-1' }
  },
  final_boss_intro: {
    id: 'final_boss_intro',
    title: 'RETCON SPIRE THRONE',
    panelKey: 'cutscene-fantasy',
    lines: [
      { speaker: 'J.K. SCOWLING', portraitKey: 'portrait-jk', side: 'right', accentColor: 0xc084fc, text: 'SO, THREE DORKS DEFEATED MY CONE, MY BOUNCER, AND MY SKYSHIP! NOW MEET MY FINAL DRAFT!' },
      { speaker: 'DANNY SEXBANG', portraitKey: 'portrait-danny', side: 'left', accentColor: 0x3fa9f5, text: 'TIME TO SHOW HER THAT FRIENDSHIP, MUSIC, AND A HAPPY BIRTHDAY BEAT ANY RETCON!' },
      { speaker: 'NINJA BRIAN', portraitKey: 'portrait-brian', side: 'left', accentColor: 0xe63946, text: '... (SHARPENS EVERY KUNAI.)' }
    ],
    nextScene: 'StageScene',
    nextData: { stageId: 'w3-3', startAtBoss: true }
  },
  grand_ending: {
    id: 'grand_ending',
    title: 'REALITY RESTORED!',
    panelKey: 'cutscene-fantasy',
    lines: [
      { speaker: 'J.K. SCOWLING', portraitKey: 'portrait-jk', side: 'right', accentColor: 0xc084fc, text: 'NOOO! MY CURSED QUILL! MY PLOT HOLES! I DEMAND AN UNNECESSARY TWEET CLARIFICATION!' },
      { speaker: 'ARIN HANSON', portraitKey: 'portrait-arin', side: 'left', accentColor: 0xf59e0b, text: 'WE DID IT! NO MORE RETCONS, AND GLASGOW AND BERLIN ARE BACK TO NORMAL!' },
      { speaker: 'DANNY SEXBANG', portraitKey: 'portrait-danny', side: 'left', accentColor: 0x3fa9f5, text: 'TIME TO CELEBRATE THE GREATEST BIRTHDAY OF ALL TIME!' }
    ],
    nextScene: 'EndingScene',
    nextData: {}
  }
};
