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
    nextScene: 'StageRouter',
    nextData: { stageId: 'w1-1' }
  },
  glasgow_subway_banter: {
    id: 'glasgow_subway_banter',
    title: 'DUKE STREET & SEAGULLS',
    panelKey: 'cutscene-intro',
    music: 'banter_groove',
    lines: [
      { speaker: 'ARIN HANSON', portraitKey: 'portrait-arin', side: 'left', accentColor: 0xf59e0b, text: 'WAIT A SECOND. WHY DOES THAT HORSE STATUE HAVE A TRAFFIC CONE ON ITS HEAD? IS THAT LORE?!' },
      { speaker: 'DANNY SEXBANG', portraitKey: 'portrait-danny', side: 'left', accentColor: 0x3fa9f5, text: 'ITS A GLASGOW TRADITION, ARIN! LIKE PUTTING A CROWN ON A LEGEND. HONESTLY I RESPECT THE VIBE.' },
      { speaker: 'ARIN HANSON', portraitKey: 'portrait-arin', side: 'left', accentColor: 0xf59e0b, text: 'COOL, WELL A SEAGULL THE SIZE OF A MICROWAVE JUST EYEBALLED MY HAGGIS. THAT BIRD WANTS BLOOD!' },
      { speaker: 'NINJA BRIAN', portraitKey: 'portrait-brian', side: 'left', accentColor: 0xe63946, text: '... (SLOWLY DRAWS TWO SHURIKENS AND NODS AT THE SKY.)' },
      { speaker: 'DANNY SEXBANG', portraitKey: 'portrait-danny', side: 'left', accentColor: 0x3fa9f5, text: 'WHOA, EASY BRIAN! SAVE THE STARS FOR THE CLOCKWORK SUBCRAWL -- NEXT STOP, WEST END!' }
    ],
    nextScene: 'StageRouter',
    nextData: { stageId: 'w1-2' }
  },
  glasgow_docks_banter: {
    id: 'glasgow_docks_banter',
    title: 'RIFT OVER THE CLYDE',
    panelKey: 'cutscene-intro',
    music: 'banter_groove',
    lines: [
      { speaker: 'DANNY SEXBANG', portraitKey: 'portrait-danny', side: 'left', accentColor: 0x3fa9f5, text: 'WE MADE IT THROUGH THE SUBWAY! LOOK AT THE RIVER -- THAT GIANT PURPLE VORTEX CANNOT BE GOOD.' },
      { speaker: 'ARIN HANSON', portraitKey: 'portrait-arin', side: 'left', accentColor: 0xf59e0b, text: 'THAT SEAGULL STOLE HALF MY LUNCH AND NOW THE SKY IS TEARING OPEN! WORST TOUR STOP EVER!' },
      { speaker: 'DANNY SEXBANG', portraitKey: 'portrait-danny', side: 'left', accentColor: 0x3fa9f5, text: 'AT LEAST THE IRN-BRU TASTED LIKE ELECTRIC BUBBLEGUM! WAIT... IS THAT A GIANT CONE ON THE PIER?!' },
      { speaker: 'NINJA BRIAN', portraitKey: 'portrait-brian', side: 'left', accentColor: 0xe63946, text: '... (CRACKS EVERY KNUCKLE IN PERFECT SYMPHONY.)' },
      { speaker: 'ARIN HANSON', portraitKey: 'portrait-arin', side: 'left', accentColor: 0xf59e0b, text: 'OH GREAT, A TRAFFIC CONE BOSS. LETS KNOCK HIS LID OFF AND JUMP THROUGH THAT BERLIN PORTAL!' }
    ],
    nextScene: 'StageRouter',
    nextData: { stageId: 'w1-3' }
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
    nextScene: 'StageRouter',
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
    nextScene: 'StageRouter',
    nextData: { stageId: 'w2-1' }
  },
  berlin_arrival_banter: {
    id: 'berlin_arrival_banter',
    title: 'WORLD 2: KREUZBERG NIGHT',
    panelKey: 'cutscene-berlin',
    music: 'banter_groove',
    lines: [
      { speaker: 'ARIN HANSON', portraitKey: 'portrait-arin', side: 'left', accentColor: 0xf59e0b, text: 'WE LANDED IN BERLIN! QUICK, WHAT IS THIS CLUB-MATE STUFF? IT TASTES LIKE LIQUID ELECTRIC ASHTRAY!' },
      { speaker: 'DANNY SEXBANG', portraitKey: 'portrait-danny', side: 'left', accentColor: 0x3fa9f5, text: 'DUDE, GIVE IT THREE SIPS -- SUDDENLY I CAN HEAR COLORS AND MY HAIR IS VIBRATING AT 140 BPM!' },
      { speaker: 'ARIN HANSON', portraitKey: 'portrait-arin', side: 'left', accentColor: 0xf59e0b, text: 'HEY, WHY IS THAT HUGE BOUNCER STARING AT YOUR SPARKLY BLUE SPANDEX? ARE WE UNDERDRESSED?!' },
      { speaker: 'SVEN GATEKEEPER', portraitKey: 'portrait-boss_sven', side: 'right', accentColor: 0x38bdf8, text: 'HEUTE LEIDER NICHT. NO CAPES. AND WATCH THE U8 TUNNEL... SOME SHREDDED KID IS HUNTING FIGHTERS.' },
      { speaker: 'NINJA BRIAN', portraitKey: 'portrait-brian', side: 'left', accentColor: 0xe63946, text: '... (SLIPS ON ALL-BLACK SHADES. PASSES THE DRESS CODE INSTANTLY.)' },
      { speaker: 'DANNY SEXBANG', portraitKey: 'portrait-danny', side: 'left', accentColor: 0x3fa9f5, text: 'AW COME ON, BRIAN GOT IN?! FINE -- GRAB A DONER AND LETS BRAWL THROUGH KOTTI!' }
    ],
    nextScene: 'StageRouter',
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
    nextScene: 'StageRouter',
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
    nextScene: 'StageRouter',
    nextData: { stageId: 'w2-3', startAtBoss: true }
  },
  berlin_hanma_exit: {
    id: 'berlin_hanma_exit',
    title: 'THE HANMA DENIAL',
    panelKey: 'cutscene-baki',
    music: 'banter_groove',
    lines: [
      { speaker: 'BAKI HANMA', portraitKey: 'portrait-boss_baki', side: 'right', accentColor: 0xef4444, text: 'WHEW! GOOD WARM-UP. OBVIOUSLY WE WERE JUST PRETENDING TO LOSE. TOTALLY TRAINING!' },
      { speaker: 'YUJIRO HANMA', portraitKey: 'portrait-boss_yujiro', side: 'right', accentColor: 0xdc2626, text: 'KUKUKU... AS IF THREE SPANDEX CLOWNS HAD A REAL CHANCE! MY DEMON BACK WAS ASLEEP!' },
      { speaker: 'NARRATOR', portraitKey: 'portrait-boss_yujiro', side: 'right', accentColor: 0xef4444, style: 'baki_narrator', text: 'YES, THE TWO STRONGEST CREATURES ON EARTH DEFINITELY MEANT TO GET LAUNCHED BY A TRAFFIC CONE.' },
      { speaker: 'DANNY SEXBANG', portraitKey: 'portrait-danny', side: 'left', accentColor: 0x3fa9f5, text: 'DID THEY JUST... BACKFLIP THROUGH THE CONCRETE CEILING?! ...ANYWAY, NEXT RIFT!' }
    ],
    nextScene: 'WorldMapScene',
    nextData: { nextCutsceneId: 'fantasy_intro', clearedWorld: 2 },
    conditionalNext: {
      flag: 'bonusRaceStage',
      whenTrue: {
        nextScene: 'CutsceneScene',
        nextData: { cutsceneId: 'rift_highway_intro' }
      }
    }
  },
  rift_highway_intro: {
    id: 'rift_highway_intro',
    title: 'W2-R: RIFT HIGHWAY!',
    panelKey: 'cutscene-berlin',
    music: 'banter_groove',
    lines: [
      { speaker: 'DANNY SEXBANG', portraitKey: 'portrait-danny', side: 'left', accentColor: 0x3fa9f5, text: 'THE HANMAS JUST BACKFLIPPED THROUGH THE ROOF AND SCOWLING PORTAL IS CLOSING FAST!' },
      { speaker: 'ARIN HANSON', portraitKey: 'portrait-arin', side: 'left', accentColor: 0xf59e0b, text: 'HOW ARE WE GONNA CATCH A DIMENSIONAL RIFT ON FOOT?! WAIT -- IS THAT A TURBO U-BAHN SIDECAR BIKE?!' },
      { speaker: 'NINJA BRIAN', portraitKey: 'portrait-brian', side: 'left', accentColor: 0xe63946, text: '... (HOTWIRES THE ENGINE WITH ONE KUNAI. HEADLIGHT GLOWS VIOLET.)' },
      { speaker: 'DANNY SEXBANG', portraitKey: 'portrait-danny', side: 'left', accentColor: 0x3fa9f5, text: 'NINJA BRIAN, DID YOU JUST STEAL A MAGIC BERLIN HOVER-CHOPPER?! YOU ARE A PH.D GENIUS!' },
      { speaker: 'ARIN HANSON', portraitKey: 'portrait-arin', side: 'left', accentColor: 0xf59e0b, text: 'HOP ON! HIT RAMPS, BLAST THOSE DRONES, AND SWAP DRIVERS! FULL THROTTLE TO FANTASY!' }
    ],
    nextScene: 'StageRouter',
    nextData: { stageId: 'w2-r' }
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
    nextScene: 'StageRouter',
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
    nextScene: 'StageRouter',
    nextData: { stageId: 'w3-1' }
  },
  fantasy_airship_banter: {
    id: 'fantasy_airship_banter',
    title: 'SKYSHIP & WATER TEMPLES',
    panelKey: 'cutscene-fantasy',
    music: 'banter_groove',
    lines: [
      { speaker: 'ARIN HANSON', portraitKey: 'portrait-arin', side: 'left', accentColor: 0xf59e0b, text: 'WE SMASHED EVERY CLAY POT IN THOSE RUINS AND NOT ONE HEART PIECE! THANK GOD THERE IS NO WATER TEMPLE!' },
      { speaker: 'DANNY SEXBANG', portraitKey: 'portrait-danny', side: 'left', accentColor: 0x3fa9f5, text: 'SHH! DONT SAY THAT OUT LOUD OR SCOWLING WILL RETCON IN IRON BOOTS! LOOK UP -- A CRYSTAL AIRSHIP!' },
      { speaker: 'ARIN HANSON', portraitKey: 'portrait-arin', side: 'left', accentColor: 0xf59e0b, text: 'OH NO, EVERY THREE STEPS ON AN AIRSHIP IS A RANDOM ENCOUNTER WITH SIX MAGES! MY BLOOD PRESSURE!' },
      { speaker: 'DANNY SEXBANG', portraitKey: 'portrait-danny', side: 'left', accentColor: 0x3fa9f5, text: 'JUST HARMONIZE WITH MY POWER CHORDS, BUDDY! OOOOOH, FIGHTING ON A BOAT IN THE CLOUDS!' },
      { speaker: 'NINJA BRIAN', portraitKey: 'portrait-brian', side: 'left', accentColor: 0xe63946, text: '... (POLISHES BUSTER BLADE WITH TERRIFYING CALM.)' }
    ],
    nextScene: 'StageRouter',
    nextData: { stageId: 'w3-2' }
  },
  spire_ascent_intro: {
    id: 'spire_ascent_intro',
    title: 'W3-R: RETCON SPIRE ASCENT!',
    panelKey: 'cutscene-fantasy',
    music: 'banter_groove',
    lines: [
      { speaker: 'DANNY SEXBANG', portraitKey: 'portrait-danny', side: 'left', accentColor: 0x3fa9f5, text: 'WE BEAT THE AIRSHIP CAPTAIN, BUT SCOWLING FLOATING SPIRE IS TEN MILES STRAIGHT UP! NO STAIRS?!' },
      { speaker: 'ARIN HANSON', portraitKey: 'portrait-arin', side: 'left', accentColor: 0xf59e0b, text: 'OH GREAT, AN OBSIDIAN TOWER WITH ZERO ELEVATORS! WAIT -- ARE THOSE ENCHANTED CRYSTAL SKIFFS?!' },
      { speaker: 'NINJA BRIAN', portraitKey: 'portrait-brian', side: 'left', accentColor: 0xe63946, text: '... (IGNITES VERTICAL THRUSTERS WITH ONE DEATH GLARE. ZERO SAFETY BELTS.)' },
      { speaker: 'DANNY SEXBANG', portraitKey: 'portrait-danny', side: 'left', accentColor: 0x3fa9f5, text: 'DUDE, WERE GOING FULL VERTICAL ARCADE SHOOTER! DODGE PILLARS, HIT WIND PADS, AND GRAB ORBS!' },
      { speaker: 'ARIN HANSON', portraitKey: 'portrait-arin', side: 'left', accentColor: 0xf59e0b, text: 'HOLD ONTO YOUR SPANDEX! NEXT STOP: TOP FLOOR OF THE RETCON SPIRE! FULL VERTICAL THROTTLE!' }
    ],
    nextScene: 'StageRouter',
    nextData: { stageId: 'w3-r' }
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
    nextScene: 'StageRouter',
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
