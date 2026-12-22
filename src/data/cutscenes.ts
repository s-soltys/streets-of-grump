import type { CutsceneDef, CutsceneLine } from '../types/game';

/**
 * Lines stay under 105 characters so the dialogue box never needs more than four rows.
 * `panelFocusY` is where the slow pan over the 480x360 picture comes to rest.
 */

type Style = CutsceneLine['style'];

const voice = (speaker: string, portraitKey: string, side: 'left' | 'right', accentColor: number) =>
  (text: string, style?: Style): CutsceneLine => ({ speaker, portraitKey, side, accentColor, text, ...(style ? { style } : {}) });

const danny = voice('DANNY SEXBANG', 'portrait-danny', 'left', 0x3fa9f5);
const brian = voice('NINJA BRIAN', 'portrait-brian', 'left', 0xe63946);
const arin = voice('ARIN HANSON', 'portrait-arin', 'left', 0xf59e0b);
const jimothy = voice('JIMOTHY', 'portrait-jimothy', 'left', 0x9bd36a);
const jk = voice('J.K. ROWLING', 'portrait-jk', 'right', 0xc084fc);
const anita = voice('ANITA PILSNER', 'portrait-anita', 'right', 0xf472b6);
const sven = voice('SVEN', 'portrait-boss_sven', 'right', 0x38bdf8);
const baki = voice('BAKI HANMA', 'portrait-boss_baki', 'right', 0xef4444);
const yujiro = voice('YUJIRO HANMA', 'portrait-boss_yujiro', 'right', 0xdc2626);
const crow = voice('ELDER CORVID', 'portrait-corvid_elder', 'right', 0xa855f7);
const duke = voice('THE DUKE', 'portrait-duke', 'right', 0x5fb39c);
const guild = voice('GUILD LEADER', 'portrait-guild', 'right', 0x94a3b8);
const leeroy = voice('LEEROY JENKINS', 'portrait-leeroy', 'right', 0xfacc15);
const sonic = voice('UGLY SONIC', 'portrait-uglysonic', 'right', 0x60a5fa);
const necro = voice('THE NECROMANCER', 'portrait-necromancer', 'right', 0x4ade80);
const lucia = voice('LUCIA', 'portrait-lucia', 'right', 0xfb7185);
const jason = voice('JASON', 'portrait-jason', 'right', 0x2dd4bf);

type SceneSpec = Omit<CutsceneDef, 'id' | 'nextScene' | 'nextData' | 'panelKey'>;

const toStage = (stageId: string, startAtBoss = false) => ({
  nextScene: 'StageRouter' as const,
  nextData: startAtBoss ? { stageId, startAtBoss: true } : { stageId }
});
const toCutscene = (cutsceneId: string) => ({ nextScene: 'CutsceneScene' as const, nextData: { cutsceneId } });
const toMap = (nextCutsceneId: string, clearedWorld: number) => ({
  nextScene: 'WorldMapScene' as const,
  nextData: { nextCutsceneId, clearedWorld }
});

const SCENES = {
  // ---------------------------------------------------------------- PROLOGUE
  prologue_party: {
    title: 'LAST ORDERS AT TIPSY BEAR',
    art: 'prologue-party',
    panelFocusY: 92,
    music: 'banter_groove',
    lines: [
      anita('GIVE IT UP FOR THE BIRTHDAY GIRL! ...WHERE IS THE BIRTHDAY GIRL?'),
      danny('SHE WENT FOR DRINKS! ONE ROUND! THIRTY MINUTES AGO!'),
      arin('SO SHE GOT SERVED FASTER THAN ANYONE IN BERLIN HISTORY.'),
      brian('... (HAS ALREADY EATEN THE CORNER PIECE.)'),
      jimothy('*HAS ALREADY EATEN THE BUFFET.*')
    ],
    ...toCutscene('prologue_blackout')
  },
  prologue_blackout: {
    title: 'THE PLOT THICKENS (WITH SMOKE)',
    art: 'prologue-blackout',
    panelFocusY: 104,
    lines: [
      jk('LOOKING FOR SOMEONE? I HAVE WRITTEN HER OUT OF THIS CHAPTER.'),
      danny('GIVE HER BACK! IT IS HER BIRTHDAY!'),
      jk('HA! YOU WILL NEVER WORK OUT MY PLAN. IT HAS A PROLOGUE, SEVEN PARTS AND AN APP.'),
      arin('SHE KIDNAPPED HER AND SHE IS MONOLOGUING? DOUBLE CRIME!'),
      anita('SHE ALSO DID NOT TIP. GO GET HER, BOYS. AND TAKE THE RACCOON.')
    ],
    ...toCutscene('berlin_prenzlberg')
  },

  // ---------------------------------------------------------------- BERLIN
  berlin_prenzlberg: {
    title: 'WORLD 1: BERLIN',
    art: 'berlin-prenzlberg',
    panelFocusY: 110,
    music: 'banter_groove',
    lines: [
      danny('CHECK EVERY CLUB! SHE COULD BE ANYWHERE WITH A COAT CHECK!'),
      arin('WHY DOES EVERY PRAM HERE HAVE SUSPENSION?'),
      brian('... (IS OVERTAKEN BY A PRAM.)')
    ],
    ...toStage('w1-1')
  },
  berlin_sven: {
    title: 'HEUTE LEIDER NICHT',
    art: 'berlin-sven',
    panelFocusY: 76,
    lines: [
      sven('HEUTE LEIDER NICHT.'),
      arin('HE SAYS WELCOME, AND HE LOVES OUR OUTFITS!'),
      sven('DU VIELLEICHT. DU NICHT. UND DER UMHANG? UM GOTTES WILLEN.'),
      arin('HE SAYS THE CAPE IS A GIFT FROM GOD.'),
      brian('... (IS WAVED THROUGH. COMES BACK OUT OF LOYALTY.)')
    ],
    ...toStage('w1-2', true)
  },
  berlin_u8_baki: {
    title: 'ZURUECKBLEIBEN, BITTE',
    art: 'berlin-u8',
    panelFocusY: 82,
    music: 'baki_arena',
    lines: [
      baki('THE AUTHOR SAID STRONG PEOPLE WOULD BE ON THIS TRAIN. I DO NOT SEE ANY YET.'),
      arin('WE HAVE A VALID TICKET AND WE ARE NOT AFRAID TO USE IT!'),
      baki('GOOD. HOLD ON TO THE POLE.')
    ],
    ...toStage('w1-3', true)
  },
  berlin_alex_crows: {
    title: 'THE CROW-NFERENCE',
    art: 'berlin-alex-crows',
    panelFocusY: 84,
    music: 'corvid_sanctuary',
    lines: [
      danny('I FEEL INCREDIBLE! AND I REALLY WANT TO EAT SOMETHING OFF THE PAVEMENT!'),
      crow('THAT PASSES. MOSTLY.', 'corvid_mystic'),
      arin('THE ANGRY ONE JUST STOLE MY FRIES. IS THAT PART OF THE BLESSING?'),
      crow('THAT IS THE PRICE. THE BOY WENT TO KOTTI. HIS FATHER IS IN TOWN. GOOD LUCK.', 'corvid_mystic')
    ],
    ...toStage('w1-4')
  },
  berlin_kotti: {
    title: 'FAMILY MEETING AT KOTTI',
    art: 'berlin-kotti-hanmas',
    panelFocusY: 78,
    music: 'baki_arena',
    lines: [
      baki('YOU CAME BACK. MOST PEOPLE TAKE THE NEXT TRAIN.'),
      danny('THAT IS CALLED CHARACTER DEVELOPMENT!'),
      baki('MY FATHER IS WATCHING FROM THE KEBAB SHOP. DO NOT EMBARRASS ME.')
    ],
    ...toStage('w1-4', true)
  },
  berlin_spaghetti: {
    title: 'SPAGHETTI EPILOGUE',
    art: 'berlin-spaghetti',
    panelFocusY: 100,
    music: 'banter_groove',
    lines: [
      yujiro('ELBOWS. OFF. THE TABLE.'),
      baki('MY IMAGINARY PASTA IS TOO SALTY.'),
      arin('GUYS, MY SPAGHETTI IS SHOWING ME SCOTLAND.'),
      danny('THEN WE FOLLOW THE NOODLE.'),
      brian('... (ASKS FOR THE BILL. PAYS IN SHURIKENS.)')
    ],
    ...toMap('glasgow_street', 1)
  },

  // ---------------------------------------------------------------- GLASGOW
  glasgow_street: {
    title: 'WORLD 2: GLASGOW',
    art: 'glasgow-street',
    panelFocusY: 90,
    music: 'banter_groove',
    lines: [
      arin('IS IT RAINING SIDEWAYS?'),
      danny('NO, THAT IS JUST HOW THEY SAY HELLO!'),
      brian('... (OPENS AN UMBRELLA. THE UMBRELLA LEAVES.)')
    ],
    ...toStage('w2-1')
  },
  glasgow_duke: {
    title: 'NOBODY MENTIONS IT',
    art: 'glasgow-duke',
    panelFocusY: 84,
    lines: [
      jk('THEY HAVE COME TO PUT YOU IN A MUSEUM, YOUR GRACE.'),
      duke('I HAVE STOOD STILL SINCE 1844. YOU HAVE MY FULL ATTENTION.'),
      danny('SIR, YOU HAVE A... DOES HE KNOW?'),
      brian('... (SHAKES HIS HEAD. SLOWLY.)')
    ],
    ...toStage('w2-2', true)
  },
  brexit_tunnel: {
    title: 'THE SECRET WAY OUT',
    art: 'brexit-tunnel',
    panelFocusY: 76,
    music: 'banter_groove',
    lines: [
      duke('THE AUTHOR LIED TO ME. TAKE THE EMERGENCY EXIT. IT IS THE ONLY WAY OUT OF GLASGOW.'),
      danny('THE SIGN SAYS BREXIT. HOW LONG IS THIS TUNNEL?'),
      arin('IT SAID TWO YEARS. THEN SOMEONE CROSSED IT OUT. FOUR TIMES.'),
      duke('GODSPEED. AND WHY DOES EVERYONE KEEP LOOKING ABOVE MY EYES?')
    ],
    ...toStage('w2-r')
  },
  jk_ritual: {
    title: 'CHANGE OF GENRE',
    art: 'jk-ritual',
    panelFocusY: 132,
    lines: [
      jk('YOU WERE MEANT TO GIVE UP IN CHAPTER TWO.'),
      danny('WE DO NOT READ AHEAD!'),
      jk('THEN I SHALL CHANGE THE GENRE. FALL INTO SOMEBODY ELSE\'S BOOKS.'),
      arin('THOSE ARE NOT BOOKS. THOSE ARE VIDEO GAMES. THIS IS THE BEST PUNISHMENT EVER!')
    ],
    ...toMap('wow_level', 2)
  },

  // ---------------------------------------------------------------- RETCON REALMS
  wow_level: {
    title: 'WORLD 3: RETCON REALMS',
    art: 'wow-level',
    panelFocusY: 110,
    music: 'banter_groove',
    lines: [
      arin('BRING ME TEN BOAR LIVERS? IT HAS ONE LIVER! THE BOAR HAS ONE LIVER!'),
      brian('... (COMES BACK WITH TEN LIVERS.)'),
      danny('NOBODY ASK HIM ANYTHING.')
    ],
    ...toStage('w3-1')
  },
  wow_leeroy: {
    title: 'AT LEAST HE HAS CHICKEN',
    art: 'wow-leeroy',
    panelFocusY: 80,
    lines: [
      guild('WE HAVE A 32.33, REPEATING OF COURSE, PERCENT CHANCE OF SURVIVAL. ANY QUESTIONS?'),
      leeroy('ALL RIGHT, TIME\'S UP! LET\'S DO THIS!'),
      danny('WAIT, WHO IS THAT AND WHY IS HE ALREADY RUNNING?')
    ],
    ...toStage('w3-2', true)
  },
  sonic_level: {
    title: 'GREEN GRILL ZONE',
    art: 'sonic-level',
    panelFocusY: 100,
    music: 'banter_groove',
    lines: [
      arin('GOTTA GO FAST! ...GOTTA SIT DOWN.'),
      danny('WHO BUILDS A ROAD UPSIDE DOWN?!'),
      brian('... (SENDS A FAX.)')
    ],
    ...toStage('w3-3')
  },
  sonic_boss: {
    title: 'THE FIRST TRAILER',
    art: 'sonic-boss',
    panelFocusY: 100,
    lines: [
      sonic('THEY REDREW ME. OVER TEETH.'),
      arin('WE ARE ALL VERY SORRY AND PLEASE DO NOT SMILE.'),
      sonic('(SMILES.)'),
      brian('... (LOOKS AWAY FOR THE FIRST TIME IN HIS LIFE.)')
    ],
    ...toStage('w3-4', true)
  },
  ffzelda_level: {
    title: 'THE LEGEND OF FINAL FANTASY',
    art: 'ffzelda-level',
    panelFocusY: 110,
    music: 'banter_groove',
    lines: [
      arin('YOU GOT A SMALL KEY! IT OPENS A SMALL DISAPPOINTMENT!'),
      danny('WHY ARE THEY ALL WAITING IN A LINE?'),
      arin('IT IS THEIR TURN, DANNY. HAVE SOME RESPECT. AND DO NOT TOUCH THE CHICKEN.')
    ],
    ...toStage('w3-5')
  },
  ffzelda_boss: {
    title: 'THE MYSTIC CRYSTAL',
    art: 'ffzelda-boss',
    panelFocusY: 84,
    lines: [
      danny('A GIRL IN A CRYSTAL! WE FOUND HER! PARTY IS BACK ON!'),
      necro('NO. THAT IS A DIFFERENT KIDNAPPING. YOURS IS ONE WORLD FURTHER.'),
      danny('...AWKWARD. BUT NOW WE HAVE SEEN IT, WE HAVE TO DO SOMETHING.')
    ],
    ...toStage('w3-6', true)
  },
  // Plays after every fight against him, whoever won it.
  necro_rises: {
    title: 'A NECROMANCER ALWAYS GETS UP',
    art: 'necro-rises',
    panelFocusY: 120,
    lines: [
      necro('HA! YOU CANNOT BEAT ME! GETTING UP AGAIN IS MY ENTIRE JOB!'),
      danny('THEN I SHALL DEFEAT YOU WITH THE POWER OF LOVE!'),
      brian('... (HAS A BETTER IDEA. TAKES DANNY BY THE ANKLES.)'),
      danny('BRIAN? WHY IS EVERYTHING UPSIDE DOWN? BRIAN?!')
    ],
    ...toCutscene('necro_finish')
  },
  necro_finish: {
    title: 'THE POWER OF DANNY',
    art: 'necro-finish',
    panelFocusY: 120,
    lines: [
      { ...danny('OW! BRIAN! THAT IS! MY! FACE!'), impact: true },
      { ...necro('STOP HITTING ME WITH YOUR FRIEND!'), impact: true },
      { ...brian('... (ONE MORE. FOR THE CHOIR.)'), impact: true },
      arin('THE PRINCESS IS FREE! SHE SAYS THANK YOU, AND PLEASE PUT HIM DOWN.')
    ],
    ...toStage('w3-7')
  },
  gta_getaway: {
    title: 'THE GETAWAY',
    art: 'gta-level',
    panelFocusY: 90,
    music: 'banter_groove',
    lines: [
      lucia('WHO ARE THESE CLOWNS?'),
      jason('NO IDEA. BUT THE COPS HATE THEM MORE THAN US. KEEP THEM.'),
      arin('WE WAITED THIRTEEN YEARS TO MEET YOU!'),
      lucia('HER SHIPS ARE UP THERE. TAKE THE CAR. MIND THE RAMP.'),
      jason('LUCIA, THE ONE IN THE CAPE IS DRIVING.')
    ],
    ...toStage('w3-r')
  },

  // ---------------------------------------------------------------- FINALE
  airships: {
    title: 'WORLD 4: FLEET STREET',
    art: 'airships',
    panelFocusY: 104,
    lines: [
      jk('FOUR WORLDS! AND YOU STILL HAVE NOT READ THE TERMS!'),
      danny('WE JUST WANT TO FINISH THE CAKE!'),
      jk('CREW! CUT THE GANGPLANKS. AND SOMEBODY PARK THAT CAR.')
    ],
    ...toStage('w4-1')
  },
  final_boss_intro: {
    title: 'THE FINAL DRAFT',
    art: 'airships',
    panelFocusY: 100,
    lines: [
      jk('YOU PUNCHED MY BOUNCER, MY DUKE AND MY HEDGEHOG. I WAS NOT FINISHED WITH THEM.'),
      danny('THIS IS ABOUT ONE THING, LADY. IT IS HER BIRTHDAY, AND THE CANDLES ARE GOING OUT.'),
      brian('... (SHARPENS EVERY KUNAI.)')
    ],
    ...toStage('w4-2', true)
  },
  grand_ending: {
    title: 'CANCELLED AFTER ONE SEASON',
    art: 'prologue-party',
    panelFocusY: 92,
    music: 'banter_groove',
    lines: [
      arin('ROWLING SAYS SHE WILL EXPLAIN EVERYTHING IN A VERY LONG POST. NOBODY READ IT.'),
      anita('LIGHTS! MUSIC! WE PICK UP EXACTLY WHERE WE STOPPED!'),
      brian('... (HAS SAVED HER THE LAST SLICE OF CAKE.)'),
      jimothy('*HAS NOT SAVED ANYTHING.*'),
      danny('WAIT. THE DOOR...')
    ],
    nextScene: 'EndingScene',
    nextData: {}
  }
} satisfies Record<string, SceneSpec & { art: string } & Pick<CutsceneDef, 'nextScene' | 'nextData'>>;

export type CutsceneId = keyof typeof SCENES;

export const FIRST_CUTSCENE: CutsceneId = 'prologue_party';

export const CUTSCENES: Record<string, CutsceneDef> = Object.fromEntries(
  Object.entries(SCENES).map(([id, { art, ...scene }]) => [id, { id, panelKey: `scene-${art}`, ...scene } as CutsceneDef])
);
