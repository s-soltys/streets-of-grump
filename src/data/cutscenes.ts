import type { CutsceneDef } from '../types/game';

export const CUTSCENES: Record<string, CutsceneDef> = {
  intro: {
    id: 'intro',
    title: 'PROLOGUE: GLASGOW 199X',
    panelKey: 'cutscene-intro',
    lines: [
      { speaker: 'J.K. SCOWLING', portraitKey: 'portrait-jk', side: 'right', accentColor: 0xc084fc, text: 'GLASGOW, BOW TO MY CURSED QUILL! WITH ONE RETCON, YOUR CITY, MUSIC, AND MAGIC TURN GREY!' },
      { speaker: 'DANNY SEXBANG', portraitKey: 'portrait-danny', side: 'left', accentColor: 0x3fa9f5, text: 'WHOA! SOME WEIRD FORCE JUST BOUND US TOGETHER! WE GOTTA FIGHT OUR WAY OUT OF GLASGOW!' },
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
      { speaker: 'ARIN HANSON', portraitKey: 'portrait-arin', side: 'left', accentColor: 0xf59e0b, text: 'WE ESCAPED GLASGOW! NOW KREUZBERG... QUICK, GRAB A DONER AND A CLUB-MATE!' },
      { speaker: 'SVEN GATEKEEPER', portraitKey: 'portrait-boss_sven', side: 'right', accentColor: 0x38bdf8, text: 'HEUTE LEIDER NICHT. AND WATCH THE U8 TUNNEL... SOME SHREDDED KID IS LOOKING FOR A FIGHT.' },
      { speaker: 'NINJA BRIAN', portraitKey: 'portrait-brian', side: 'left', accentColor: 0xe63946, text: '... (PUTS ON ALL-BLACK SHADES.)' }
    ],
    nextScene: 'StageScene',
    nextData: { stageId: 'w2-1' }
  },
  berlin_baki_ambush: {
    id: 'berlin_baki_ambush',
    title: 'U8 EXPRESS: THE GRAPPLER',
    panelKey: 'cutscene-baki',
    music: 'baki_arena',
    lines: [
      { speaker: 'NARRATOR', portraitKey: 'portrait-boss_baki', side: 'right', accentColor: 0xef4444, style: 'baki_narrator', text: 'BENEATH BERLIN, A 17-YEAR-OLD WHO TRAINS AGAINST IMAGINARY 100KG MANTISES BLOCKED THE TRACKS.' },
      { speaker: 'BAKI HANMA', portraitKey: 'portrait-boss_baki', side: 'right', accentColor: 0xef4444, text: 'HEH. SCOWLING SAID YOU GUYS ARE STRONG. SHOW ME IF YOU CAN EVEN TOUCH MY SHADOW!' },
      { speaker: 'DANNY SEXBANG', portraitKey: 'portrait-danny', side: 'left', accentColor: 0x3fa9f5, text: 'UH... ARIN? WHY CAN I HEAR BOSS MUSIC COMING FROM HIS ABS?!' }
    ],
    nextScene: 'StageScene',
    nextData: { stageId: 'w2-2', startAtBoss: true }
  },
  berlin_baki_rematch: {
    id: 'berlin_baki_rematch',
    title: 'UNDERGROUND FIGHT DOME',
    panelKey: 'cutscene-baki',
    music: 'baki_arena',
    lines: [
      { speaker: 'NARRATOR', portraitKey: 'portrait-boss_baki', side: 'right', accentColor: 0xef4444, style: 'baki_narrator', text: 'WHEN THREE DORKS RETURN FROM A ROOFTOP FULL OF CROWS, EVEN THE UNDERGROUND ARENA HOLDS ITS BREATH.' },
      { speaker: 'BAKI HANMA', portraitKey: 'portrait-boss_baki', side: 'right', accentColor: 0xef4444, text: 'WAIT... THAT VIOLET FEATHER AURA! OKAY, NOW I AM ACTUALLY TRYING!' },
      { speaker: 'ARIN HANSON', portraitKey: 'portrait-arin', side: 'left', accentColor: 0xf59e0b, text: 'WE GOT BLESSED BY ACTUAL BERLIN CORVIDS! EAT CROW-POWER, ABS-BOY!' }
    ],
    nextScene: 'StageScene',
    nextData: { stageId: 'w2-3', startAtBoss: true }
  },
  berlin_hanma_exit: {
    id: 'berlin_hanma_exit',
    title: 'THE HANMA DENIAL',
    panelKey: 'cutscene-baki',
    music: 'cutscene',
    lines: [
      { speaker: 'BAKI HANMA', portraitKey: 'portrait-boss_baki', side: 'right', accentColor: 0xef4444, text: 'WHEW! GOOD WARM-UP. OBVIOUSLY WE WERE JUST PRETENDING TO LOSE. TOTALLY TRAINING!' },
      { speaker: 'YUJIRO HANMA', portraitKey: 'portrait-boss_yujiro', side: 'right', accentColor: 0xdc2626, text: 'KUKUKU... AS IF THREE SPANDEX CLOWNS HAD A REAL CHANCE! MY DEMON BACK WAS ASLEEP!' },
      { speaker: 'NARRATOR', portraitKey: 'portrait-boss_yujiro', side: 'right', accentColor: 0xef4444, style: 'baki_narrator', text: 'YES, THE TWO STRONGEST CREATURES ON EARTH DEFINITELY MEANT TO GET LAUNCHED BY A TRAFFIC CONE.' },
      { speaker: 'DANNY SEXBANG', portraitKey: 'portrait-danny', side: 'left', accentColor: 0x3fa9f5, text: 'DID THEY JUST... BACKFLIP THROUGH THE CONCRETE CEILING?! ...ANYWAY, NEXT RIFT!' }
    ],
    nextScene: 'WorldMapScene',
    nextData: { nextCutsceneId: 'fantasy_intro', clearedWorld: 2 }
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
    nextData: { stageId: 'w2-1', startAtBoss: true }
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
