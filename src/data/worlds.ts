import type {
  BikerKind,
  BikerSpawn,
  EnemyType,
  HorizontalRaceConfig,
  StageDef,
  VerticalRaceConfig,
  WaveDef,
  WaveEnemySpawn,
  WorldDef
} from '../types/game';
import { buildStageTemplate } from './stageTemplates';

// ------------------------------------------------------------------ helpers

type Side = 'left' | 'right';

const foe = (type: EnemyType, side: Side, groundY: number, delayMs: number): WaveEnemySpawn => ({ type, side, groundY, delayMs });
const rider = (kind: BikerKind, side: Side, groundY: number, delayMs: number, dismountType: EnemyType): BikerSpawn =>
  ({ kind, side, groundY, delayMs, dismountType });

/** Arenas along the street. A boss arena is a little wider than the others. */
const ARENA_STEP = 920;

function wave(slot: number, id: string, spawns: WaveEnemySpawn[], extra: Partial<WaveDef> = {}): WaveDef {
  const lockMinX = 340 + slot * ARENA_STEP;
  return {
    id,
    triggerX: lockMinX + 140,
    lockMinX,
    lockMaxX: lockMinX + (extra.isBossWave ? 640 : 600),
    spawns,
    ...extra
  };
}

/** Full street length for a number of waves. */
const street = (waves: number): number => 1060 + (waves - 1) * ARENA_STEP;

type BrawlerStage = Omit<StageDef, 'length' | 'walkMinY' | 'walkMaxY' | 'timeLimit' | 'playable'> & Partial<StageDef>;

function brawler(stage: BrawlerStage): StageDef {
  return { length: street(stage.waves.length), walkMinY: 238, walkMaxY: 344, timeLimit: 99, playable: true, ...stage };
}

// ======================== WORLD 1: BERLIN ========================
const W1_1 = brawler({
  id: 'w1-1',
  worldIndex: 0,
  stageNumber: 'W1-1',
  title: 'FLAT WHITE DISTRICT',
  subtitle: 'PRENZLAUER BERG',
  visuals: buildStageTemplate('berlin_prenzlberg'),
  music: 'berlin_street',
  bossMusic: 'boss',
  props: [
    { type: 'sterni_crate', x: 244, groundY: 244, drop: 'club_mate' },
    { type: 'trash_bin', x: 1080, groundY: 244, drop: 'cassette' },
    { type: 'sterni_crate', x: 1660, groundY: 244, drop: 'doner' },
    { type: 'crate', x: 2060, groundY: 244, drop: 'lead_pipe' },
    { type: 'trash_bin', x: 2940, groundY: 244, drop: 'vinyl' },
    { type: 'sterni_crate', x: 3520, groundY: 244, drop: 'club_mate' }
  ],
  pickups: [
    { type: 'cassette', x: 640, groundY: 308 },
    { type: 'club_mate', x: 1180, groundY: 292 },
    { type: 'doner', x: 2500, groundY: 300 }
  ],
  waves: [
    wave(0, 'w1-1-a', [foe('barista', 'right', 264, 200), foe('barista', 'right', 308, 700), foe('spati', 'left', 286, 1700)]),
    wave(1, 'w1-1-b', [foe('inspector', 'right', 262, 200), foe('spati', 'right', 306, 700), foe('ruhezeit', 'left', 284, 1500)]),
    wave(2, 'w1-1-c', [foe('pramdad', 'right', 286, 200), foe('barista', 'right', 256, 900), foe('spati', 'left', 312, 1500)], {
      bikers: [rider('berlin', 'left', 300, 2600, 'spati')]
    }),
    wave(3, 'w1-1-d', [
      foe('pramdad', 'right', 268, 200),
      foe('pramdad', 'left', 308, 900),
      foe('ruhezeit', 'right', 290, 1500),
      foe('inspector', 'left', 256, 2300)
    ])
  ],
  nextStageId: 'w1-2'
});

const W1_2 = brawler({
  id: 'w1-2',
  worldIndex: 0,
  stageNumber: 'W1-2',
  title: 'HEUTE LEIDER NICHT',
  subtitle: 'A QUEUE NEAR WARSCHAUER STRASSE',
  visuals: buildStageTemplate('berlin_club'),
  music: 'berlin_club',
  bossMusic: 'boss',
  preBossCutsceneId: 'berlin_sven',
  props: [
    { type: 'sterni_crate', x: 244, groundY: 244, drop: 'ubahn_baton' },
    { type: 'barrel', x: 1120, groundY: 244, drop: 'vinyl' },
    { type: 'hazard_drum', x: 1560, groundY: 286 },
    { type: 'sterni_crate', x: 2060, groundY: 244, drop: 'doner' },
    { type: 'crate', x: 2660, groundY: 244, drop: 'club_mate' }
  ],
  pickups: [{ type: 'cassette', x: 1080, groundY: 304 }],
  waves: [
    wave(0, 'w1-2-a', [foe('raver', 'right', 262, 200), foe('raver', 'right', 312, 600), foe('garderobe', 'right', 286, 1400)]),
    wave(1, 'w1-2-b', [
      foe('garderobe', 'left', 262, 200),
      foe('raver', 'right', 304, 700),
      foe('spati', 'left', 312, 1300),
      foe('garderobe', 'right', 284, 2200)
    ]),
    wave(2, 'w1-2-boss', [foe('sven', 'right', 284, 450)], {
      isBossWave: true,
      midReinforcements: [foe('garderobe', 'left', 258, 300), foe('raver', 'right', 318, 900)]
    })
  ],
  nextStageId: 'w1-3'
});

const W1_3 = brawler({
  id: 'w1-3',
  worldIndex: 0,
  stageNumber: 'W1-3',
  title: 'ZURUECKBLEIBEN, BITTE',
  subtitle: 'ON BOARD THE U8',
  walkMinY: 256,
  visuals: buildStageTemplate('berlin_ubahn'),
  music: 'glasgow_subway',
  bossMusic: 'baki_arena',
  preBossCutsceneId: 'berlin_u8_baki',
  props: [
    { type: 'trash_bin', x: 244, groundY: 262, drop: 'cassette' },
    { type: 'sterni_crate', x: 1080, groundY: 262, drop: 'ubahn_baton' },
    { type: 'crate', x: 1720, groundY: 262, drop: 'irnbru' },
    { type: 'hazard_drum', x: 2060, groundY: 296 }
  ],
  pickups: [{ type: 'ubahn_baton', x: 1180, groundY: 312 }],
  waves: [
    wave(0, 'w1-3-a', [foe('inspector', 'right', 272, 200), foe('manspreader', 'right', 304, 700), foe('inspector', 'left', 322, 1500)]),
    wave(1, 'w1-3-b', [
      foe('scooterkid', 'right', 278, 200),
      foe('scooterkid', 'left', 312, 1100),
      foe('raver', 'right', 324, 1700),
      foe('manspreader', 'left', 290, 2300)
    ]),
    wave(2, 'w1-3-ambush', [foe('baki', 'right', 296, 450)], { isBossWave: true, isScriptedDefeatWave: true })
  ],
  nextStageId: 'w1-4'
});

const W1_4 = brawler({
  id: 'w1-4',
  worldIndex: 0,
  stageNumber: 'W1-4',
  title: 'FAMILY MEETING',
  subtitle: 'KOTTBUSSER TOR',
  visuals: buildStageTemplate('berlin_kotti'),
  music: 'berlin_street',
  bossMusic: 'baki_arena',
  preBossCutsceneId: 'berlin_kotti',
  worldClearAfter: 1,
  props: [
    { type: 'sterni_crate', x: 244, groundY: 244, drop: 'berlin_smg' },
    { type: 'trash_bin', x: 1120, groundY: 244, drop: 'irnbru' },
    { type: 'hazard_drum', x: 1560, groundY: 286 },
    { type: 'sterni_crate', x: 2280, groundY: 244, drop: 'doner' },
    { type: 'barrel', x: 2660, groundY: 244, drop: 'irnbru_bombs' }
  ],
  pickups: [{ type: 'ubahn_baton', x: 2060, groundY: 316 }],
  waves: [
    wave(0, 'w1-4-a', [foe('kalle', 'right', 264, 200), foe('spati', 'right', 312, 650), foe('kalle', 'left', 286, 1500)], {
      bikers: [rider('berlin', 'right', 300, 2400, 'spati')]
    }),
    wave(1, 'w1-4-b', [
      foe('kalle', 'right', 260, 200),
      foe('scooterkid', 'left', 300, 900),
      foe('manspreader', 'right', 312, 1300),
      foe('garderobe', 'left', 264, 2000)
    ]),
    wave(2, 'w1-4-boss', [foe('baki', 'right', 284, 500)], { isBossWave: true, dadArrives: true })
  ],
  nextCutsceneId: 'berlin_spaghetti'
});

// ======================== WORLD 2: GLASGOW ========================
const W2_1 = brawler({
  id: 'w2-1',
  worldIndex: 1,
  stageNumber: 'W2-1',
  title: 'PURE DEAD BRILLIANT',
  subtitle: "HIELANMAN'S UMBRELLA",
  visuals: buildStageTemplate('glasgow_street'),
  music: 'glasgow_street',
  bossMusic: 'boss',
  hasSeagull: true,
  props: [
    { type: 'phone_booth', x: 244, groundY: 244, drop: 'irnbru' },
    { type: 'trash_bin', x: 1080, groundY: 244, drop: 'cassette' },
    { type: 'crate', x: 1660, groundY: 244, drop: 'cone_bat' },
    { type: 'crate', x: 2060, groundY: 244, drop: 'irnbru_bombs' },
    { type: 'hazard_drum', x: 2480, groundY: 288 },
    { type: 'phone_booth', x: 2940, groundY: 244, drop: 'vinyl' },
    { type: 'barrel', x: 3180, groundY: 244, drop: 'lead_pipe' },
    { type: 'crate', x: 3520, groundY: 244, drop: 'haggis' }
  ],
  pickups: [
    { type: 'haggis', x: 1180, groundY: 300 },
    { type: 'cone_bat', x: 2100, groundY: 316 }
  ],
  waves: [
    wave(0, 'w2-1-a', [foe('malky', 'right', 264, 200), foe('corner', 'right', 308, 600), foe('malky', 'left', 288, 1500)]),
    wave(1, 'w2-1-b', [
      foe('glencoma', 'right', 262, 0),
      foe('senga', 'right', 300, 300),
      foe('corner', 'left', 312, 1100),
      foe('artgoth', 'right', 266, 1800)
    ]),
    wave(2, 'w2-1-c', [
      foe('tam', 'right', 284, 200),
      foe('malky', 'left', 308, 900),
      foe('malky', 'left', 260, 1300),
      foe('subcrawl', 'right', 316, 2100)
    ], { bikers: [rider('glasgow', 'right', 288, 3000, 'corner')] }),
    wave(3, 'w2-1-jock', [foe('jock', 'right', 284, 450)], {
      isBossWave: true,
      midReinforcements: [foe('barrylands', 'left', 270, 300), foe('senga', 'right', 316, 1000)]
    })
  ],
  nextStageId: 'w2-2'
});

const W2_2 = brawler({
  id: 'w2-2',
  worldIndex: 1,
  stageNumber: 'W2-2',
  title: 'NOBODY MENTIONS IT',
  subtitle: 'ROYAL EXCHANGE SQUARE',
  visuals: buildStageTemplate('glasgow_exchange'),
  music: 'glasgow_street',
  bossMusic: 'boss',
  preBossCutsceneId: 'glasgow_duke',
  props: [
    { type: 'phone_booth', x: 244, groundY: 244, drop: 'irnbru' },
    { type: 'crate', x: 1120, groundY: 244, drop: 'cone_bat' },
    { type: 'crate', x: 1700, groundY: 244, drop: 'cone_bat' },
    { type: 'barrel', x: 2060, groundY: 244, drop: 'haggis' },
    { type: 'crate', x: 2660, groundY: 244, drop: 'cone_bat' }
  ],
  pickups: [{ type: 'cone_bat', x: 1100, groundY: 304 }],
  waves: [
    wave(0, 'w2-2-a', [foe('artgoth', 'right', 262, 200), foe('docker', 'right', 306, 700), foe('malky', 'left', 288, 1500)]),
    wave(1, 'w2-2-b', [
      foe('barrylands', 'right', 284, 200),
      foe('glencoma', 'left', 258, 0),
      foe('tam', 'left', 306, 1200),
      foe('subcrawl', 'right', 318, 1900)
    ]),
    wave(2, 'w2-2-boss', [foe('duke_horse', 'right', 284, 450)], { isBossWave: true })
  ],
  nextCutsceneId: 'brexit_tunnel'
});

const BREXIT_RACE: HorizontalRaceConfig = {
  trackLength: 28000,
  durationSec: 62,
  baseScrollSpeed: 285,
  turboScrollSpeed: 400,
  laneYs: [212, 242, 272, 302, 332],
  walkMinY: 204,
  walkMaxY: 336,
  playerMinX: 44,
  playerMaxX: 290,
  bossChaseStartDist: 20000,
  bossChaseStartSec: 40,
  bossHp: 420,
  bossHpHard: 520,
  bossName: 'THE KRAKEN',
  bossHudKey: 'hud-kraken',
  skyKey: 'sky-brexit',
  roadKey: 'road-brexit',
  music: 'rift_highway',
  events: [
    { atDist: 1400, atSec: 3, kind: 'ring_arc', lane: 2, hazardKind: 'boost_ramp', count: 3 },
    { atDist: 3200, atSec: 7, kind: 'hazard', lane: 1, hazardKind: 'roadblock' },
    { atDist: 4600, atSec: 10, kind: 'enemy', lane: 3, enemyKind: 'rival_biker', count: 2 },
    { atDist: 6400, atSec: 14, kind: 'hazard', lane: 2, hazardKind: 'rift_barrier' },
    { atDist: 8600, atSec: 18, kind: 'ring_arc', lane: 1, hazardKind: 'boost_ramp', count: 4 },
    { atDist: 10200, atSec: 21, kind: 'ring_arc', lane: 3, hazardKind: 'boost_ramp', count: 4 },
    { atDist: 12400, atSec: 25, kind: 'enemy', lane: 2, enemyKind: 'rift_drone', count: 2 },
    { atDist: 14600, atSec: 29, kind: 'hazard', lane: 2, hazardKind: 'rift_barrier' },
    { atDist: 16800, atSec: 33, kind: 'enemy', lane: 2, enemyKind: 'rival_biker', count: 3 },
    { atDist: 20000, atSec: 40, kind: 'boss_chase', lane: 2, enemyKind: 'kraken' }
  ]
};

const W2_R: StageDef = {
  id: 'w2-r',
  worldIndex: 1,
  stageNumber: 'W2-R',
  title: 'THE BREXIT',
  subtitle: 'EXIT ONLY - NO RE-ENTRY',
  mode: 'horizontal_race',
  modeBadge: 'RACE',
  length: BREXIT_RACE.trackLength,
  walkMinY: BREXIT_RACE.walkMinY,
  walkMaxY: BREXIT_RACE.walkMaxY,
  visuals: buildStageTemplate('glasgow_brexit'),
  music: 'rift_highway',
  timeLimit: 65,
  playable: true,
  props: [],
  pickups: [],
  waves: [],
  horizontalRace: BREXIT_RACE,
  nextStageId: 'w2-3'
};

const W2_3 = brawler({
  id: 'w2-3',
  worldIndex: 1,
  stageNumber: 'W2-3',
  title: 'ROUGH DRAFT',
  subtitle: 'THE EDGE OF SCOTLAND',
  visuals: buildStageTemplate('glasgow_cliff'),
  music: 'glasgow_street',
  bossMusic: 'boss',
  worldClearAfter: 2,
  props: [
    { type: 'crate', x: 244, groundY: 244, drop: 'haggis' },
    { type: 'barrel', x: 1160, groundY: 244, drop: 'irnbru' },
    { type: 'crate', x: 1800, groundY: 244, drop: 'lead_pipe' }
  ],
  pickups: [{ type: 'irnbru', x: 1100, groundY: 312 }],
  waves: [
    wave(0, 'w2-3-a', [foe('artgoth', 'right', 262, 200), foe('tam', 'right', 306, 800), foe('docker', 'left', 288, 1500)]),
    wave(1, 'w2-3-boss', [foe('jk_draft', 'right', 284, 450)], { isBossWave: true })
  ],
  nextCutsceneId: 'jk_ritual'
});

// ======================== WORLD 3: RETCON REALMS ========================
const W3_1 = brawler({
  id: 'w3-1',
  worldIndex: 2,
  stageNumber: 'W3-1',
  title: 'WORLD OF WARCRAFTS',
  subtitle: 'ORCRIMMAR FARMERS MARKET',
  visuals: buildStageTemplate('realm_orcrimmar'),
  music: 'fantasy_zelda',
  bossMusic: 'boss',
  props: [
    { type: 'clay_pot', x: 244, groundY: 244, drop: 'haggis' },
    { type: 'crate', x: 1080, groundY: 244, drop: 'vinyl' },
    { type: 'clay_pot', x: 1720, groundY: 244, drop: 'hero_sword' },
    { type: 'crate', x: 2060, groundY: 244, drop: 'irnbru' },
    { type: 'clay_pot', x: 2940, groundY: 244, drop: 'cassette' },
    { type: 'crate', x: 3500, groundY: 244, drop: 'buster_blade' }
  ],
  pickups: [{ type: 'hero_sword', x: 1180, groundY: 300 }],
  waves: [
    wave(0, 'w3-1-a', [
      foe('murloc', 'right', 258, 200),
      foe('murloc', 'right', 290, 450),
      foe('murloc', 'right', 322, 700),
      foe('murloc', 'left', 274, 1500),
      foe('murloc', 'left', 310, 1800)
    ]),
    wave(1, 'w3-1-b', [foe('grok', 'right', 284, 200), foe('gnome', 'left', 306, 900), foe('murloc', 'right', 316, 1300), foe('murloc', 'right', 256, 1600)]),
    wave(2, 'w3-1-c', [foe('sirafk', 'right', 276, 200), foe('murloc', 'left', 306, 900), foe('grok', 'left', 264, 1700)], {
      bikers: [rider('fantasy', 'right', 304, 2600, 'murloc')]
    }),
    wave(3, 'w3-1-d', [
      foe('grok', 'right', 264, 200),
      foe('grok', 'left', 310, 1200),
      foe('gnome', 'right', 288, 1700),
      foe('sirafk', 'right', 316, 2400)
    ])
  ],
  nextStageId: 'w3-2'
});

const W3_2 = brawler({
  id: 'w3-2',
  worldIndex: 2,
  stageNumber: 'W3-2',
  title: 'AT LEAST HE HAS CHICKEN',
  subtitle: 'A DUNGEON FULL OF EGGS',
  visuals: buildStageTemplate('realm_lair'),
  music: 'fantasy_airship',
  bossMusic: 'boss',
  preBossCutsceneId: 'wow_leeroy',
  props: [
    { type: 'clay_pot', x: 244, groundY: 244, drop: 'cassette' },
    { type: 'clay_pot', x: 1100, groundY: 244, drop: 'haggis' },
    { type: 'clay_pot', x: 1160, groundY: 250, drop: 'arcane_repeater' }
  ],
  pickups: [{ type: 'irnbru', x: 1220, groundY: 312 }],
  waves: [
    wave(0, 'w3-2-a', [
      foe('whelp', 'right', 260, 200),
      foe('whelp', 'right', 306, 500),
      foe('whelp', 'left', 284, 1300),
      foe('grok', 'right', 290, 2000),
      foe('whelp', 'left', 318, 2600)
    ]),
    wave(1, 'w3-2-boss', [foe('leeroy', 'right', 284, 450)], {
      isBossWave: true,
      midReinforcements: [foe('whelp', 'left', 262, 300), foe('whelp', 'right', 314, 700), foe('whelp', 'left', 300, 1500)]
    })
  ],
  nextCutsceneId: 'sonic_level'
});

const W3_3 = brawler({
  id: 'w3-3',
  worldIndex: 2,
  stageNumber: 'W3-3',
  title: 'GREEN GRILL ZONE',
  subtitle: 'ACT 1 - MEDIUM RARE',
  visuals: buildStageTemplate('realm_greengrill'),
  music: 'fantasy_zelda',
  bossMusic: 'boss',
  props: [
    { type: 'crate', x: 244, groundY: 244, drop: 'irnbru' },
    { type: 'crate', x: 1100, groundY: 244, drop: 'synth_blaster' },
    { type: 'crate', x: 1700, groundY: 244, drop: 'vinyl' },
    { type: 'hazard_drum', x: 2060, groundY: 288 },
    { type: 'crate', x: 2700, groundY: 244, drop: 'haggis' }
  ],
  pickups: [{ type: 'cassette', x: 1100, groundY: 300 }, { type: 'vinyl', x: 2060, groundY: 262 }],
  waves: [
    wave(0, 'w3-3-a', [foe('motobug', 'right', 276, 200), foe('crab', 'right', 306, 700), foe('motobug', 'left', 314, 1700)]),
    wave(1, 'w3-3-b', [
      foe('buzzkill', 'right', 262, 200),
      foe('buzzkill', 'left', 300, 800),
      foe('knuckle', 'right', 288, 1400),
      foe('crab', 'left', 316, 2100)
    ]),
    wave(2, 'w3-3-c', [
      foe('motobug', 'right', 260, 200),
      foe('motobug', 'left', 308, 700),
      foe('knuckle', 'left', 284, 1500),
      foe('buzzkill', 'right', 314, 2100)
    ])
  ],
  nextStageId: 'w3-4'
});

const W3_4 = brawler({
  id: 'w3-4',
  worldIndex: 2,
  stageNumber: 'W3-4',
  title: 'THE FIRST TRAILER',
  subtitle: 'CHECKERBOARD AT SUNSET',
  visuals: buildStageTemplate('realm_trailer'),
  music: 'fantasy_airship',
  bossMusic: 'boss',
  preBossCutsceneId: 'sonic_boss',
  props: [
    { type: 'crate', x: 244, groundY: 244, drop: 'haggis' },
    { type: 'crate', x: 1160, groundY: 244, drop: 'berlin_smg' }
  ],
  pickups: [{ type: 'irnbru', x: 1100, groundY: 312 }],
  waves: [
    wave(0, 'w3-4-a', [foe('knuckle', 'right', 266, 200), foe('crab', 'left', 300, 800), foe('buzzkill', 'right', 312, 1500), foe('motobug', 'left', 270, 2200)]),
    wave(1, 'w3-4-boss', [foe('uglysonic', 'right', 284, 450)], { isBossWave: true })
  ],
  nextCutsceneId: 'ffzelda_level'
});

const W3_5 = brawler({
  id: 'w3-5',
  worldIndex: 2,
  stageNumber: 'W3-5',
  title: 'LEGEND OF FINAL FANTASY',
  subtitle: 'HALF TEMPLE, HALF CRYSTAL',
  visuals: buildStageTemplate('realm_crystal'),
  music: 'fantasy_zelda',
  bossMusic: 'boss',
  props: [
    { type: 'clay_pot', x: 244, groundY: 244, drop: 'cassette' },
    { type: 'clay_pot', x: 1070, groundY: 244 },
    { type: 'clay_pot', x: 1110, groundY: 250, drop: 'vinyl' },
    { type: 'clay_pot', x: 1150, groundY: 244 },
    { type: 'crystal_pedestal', x: 1700, groundY: 244, drop: 'hero_sword' },
    { type: 'clay_pot', x: 2040, groundY: 244, drop: 'haggis' },
    { type: 'crystal_pedestal', x: 2640, groundY: 244, drop: 'buster_blade' },
    { type: 'clay_pot', x: 2960, groundY: 244, drop: 'irnbru' }
  ],
  pickups: [{ type: 'hero_sword', x: 1100, groundY: 314 }],
  waves: [
    wave(0, 'w3-5-a', [foe('chicken', 'right', 300, 0), foe('darknut', 'right', 266, 300), foe('cactus', 'left', 312, 1200)]),
    wave(1, 'w3-5-b', [foe('tonberry', 'right', 284, 200), foe('blackmage', 'left', 262, 900), foe('cactus', 'right', 314, 1700)], {
      bikers: [rider('fantasy', 'left', 304, 2600, 'darknut')]
    }),
    wave(2, 'w3-5-c', [
      foe('chicken', 'left', 276, 0),
      foe('darknut', 'right', 262, 200),
      foe('darknut', 'left', 312, 900),
      foe('blackmage', 'right', 288, 1600),
      foe('tonberry', 'left', 286, 2200)
    ]),
    wave(3, 'w3-5-tutorial', [foe('owl', 'right', 284, 450)], { isBossWave: true })
  ],
  nextStageId: 'w3-6'
});

const W3_6 = brawler({
  id: 'w3-6',
  worldIndex: 2,
  stageNumber: 'W3-6',
  title: 'THE MYSTIC CRYSTAL',
  subtitle: 'BURNING CRYSTAL CATHEDRAL',
  visuals: buildStageTemplate('realm_cathedral'),
  music: 'fantasy_airship',
  bossMusic: 'colossus_arena',
  preBossCutsceneId: 'ffzelda_boss',
  props: [
    { type: 'crystal_pedestal', x: 244, groundY: 244, drop: 'arcane_repeater' },
    { type: 'clay_pot', x: 1160, groundY: 244, drop: 'haggis' },
    { type: 'crystal_pedestal', x: 1860, groundY: 244, drop: 'buster_blade' }
  ],
  pickups: [{ type: 'haggis', x: 1100, groundY: 312 }],
  waves: [
    wave(0, 'w3-6-a', [foe('darknut', 'right', 264, 200), foe('blackmage', 'right', 310, 700), foe('blackmage', 'left', 268, 1500), foe('cactus', 'left', 308, 2200)]),
    wave(1, 'w3-6-boss', [foe('necromancer', 'right', 284, 450)], { isBossWave: true })
  ],
  nextCutsceneId: 'necro_rises'
});

const W3_7 = brawler({
  id: 'w3-7',
  worldIndex: 2,
  stageNumber: 'W3-7',
  title: 'GRAND THEFT AUTO-CORRECT',
  subtitle: 'VICE-ISH CITY BEACHFRONT',
  visuals: buildStageTemplate('realm_vice'),
  music: 'spire_ascent',
  bossMusic: 'boss',
  props: [
    { type: 'trash_bin', x: 244, groundY: 244, drop: 'berlin_smg' },
    { type: 'crate', x: 1100, groundY: 244, drop: 'irnbru' },
    { type: 'hazard_drum', x: 1600, groundY: 288 },
    { type: 'trash_bin', x: 2060, groundY: 244, drop: 'synth_blaster' },
    { type: 'crate', x: 2940, groundY: 244, drop: 'haggis' },
    { type: 'hazard_drum', x: 3460, groundY: 288 }
  ],
  pickups: [{ type: 'cassette', x: 1160, groundY: 306 }],
  waves: [
    wave(0, 'w3-7-a', [foe('streamer', 'right', 262, 200), foe('rolex', 'right', 308, 700), foe('floridaman', 'left', 286, 1600)]),
    wave(1, 'w3-7-b', [foe('segwey', 'right', 280, 200), foe('rolex', 'left', 308, 900), foe('streamer', 'right', 260, 1600)]),
    wave(2, 'w3-7-c', [
      foe('floridaman', 'right', 264, 200),
      foe('floridaman', 'left', 310, 1000),
      foe('segwey', 'right', 292, 1800)
    ]),
    wave(3, 'w3-7-d', [
      foe('segwey', 'right', 262, 200),
      foe('segwey', 'left', 308, 700),
      foe('streamer', 'right', 288, 1300),
      foe('rolex', 'left', 260, 2000),
      foe('segwey', 'right', 316, 2800)
    ])
  ],
  nextCutsceneId: 'gta_getaway'
});

const GETAWAY_RACE: VerticalRaceConfig = {
  scrollDirection: 'up',
  trackLength: 24500,
  durationSec: 55,
  baseScrollSpeed: 240,
  boostScrollSpeed: 355,
  laneXs: [96, 168, 240, 312, 384],
  roadMinX: 80,
  roadMaxX: 400,
  playerMinX: 76,
  playerMaxX: 404,
  playerMinY: 112,
  playerMaxY: 330,
  roadKey: 'road-vice-sky',
  wallKey: 'wall-vice-sky',
  skyKey: 'sky-vicebeach',
  music: 'spire_ascent',
  bossAtDist: 15200,
  bossWarnSec: 34,
  bossStartSec: 37,
  bossHp: 440,
  bossHpHard: 540,
  bossName: 'LASER DINOSAUR',
  bossHudKey: 'hud-laserdino',
  events: [
    { atDist: 800, atSec: 2, lane: 2, kind: 'boost_pad', xNorm: 0.5, count: 4 },
    { atDist: 2400, atSec: 6, lane: 1, kind: 'page_swarm', xNorm: 0.275, count: 5 },
    { atDist: 3800, atSec: 9, lane: 2, kind: 'obsidian_pillar', xNorm: 0.5 },
    { atDist: 4400, atSec: 10.5, lane: 3, kind: 'gargoyle', xNorm: 0.725, count: 2 },
    { atDist: 5200, atSec: 12.5, lane: 2, kind: 'lightning_wall', xNorm: 0.5, widthPx: 144 },
    { atDist: 6400, atSec: 15, lane: 0, kind: 'spell_turret', xNorm: 0.1, count: 2 },
    { atDist: 6800, atSec: 16, lane: 2, kind: 'spread_orb', xNorm: 0.5 },
    { atDist: 8200, atSec: 18.5, lane: 1, kind: 'boost_pad', xNorm: 0.275, count: 5 },
    { atDist: 9200, atSec: 20.5, lane: 3, kind: 'boost_pad', xNorm: 0.725, count: 5 },
    { atDist: 10400, atSec: 23, lane: 2, kind: 'gargoyle', xNorm: 0.5, count: 3 },
    { atDist: 11800, atSec: 26, lane: 1, kind: 'lightning_wall', xNorm: 0.275, widthPx: 160 },
    { atDist: 12600, atSec: 28, lane: 2, kind: 'heal_orb', xNorm: 0.5 },
    { atDist: 13200, atSec: 29.5, lane: 3, kind: 'shield_orb', xNorm: 0.725 },
    { atDist: 14400, atSec: 32, lane: 2, kind: 'spread_orb', xNorm: 0.5 },
    { atDist: 15200, atSec: 34, lane: 2, kind: 'boss_golem', xNorm: 0.5 }
  ]
};

const W3_R: StageDef = {
  id: 'w3-r',
  worldIndex: 2,
  stageNumber: 'W3-R',
  title: 'OFF THE MAP',
  subtitle: 'THE ONE IN THE CAPE IS DRIVING',
  mode: 'vertical_race',
  modeBadge: 'SHMUP',
  length: GETAWAY_RACE.trackLength,
  walkMinY: GETAWAY_RACE.playerMinY,
  walkMaxY: GETAWAY_RACE.playerMaxY,
  visuals: buildStageTemplate('realm_vice_sky'),
  music: 'spire_ascent',
  timeLimit: 60,
  playable: true,
  worldClearAfter: 3,
  props: [],
  pickups: [],
  waves: [],
  verticalRace: GETAWAY_RACE,
  radioPortraits: ['portrait-lucia', 'portrait-jason'],
  nextCutsceneId: 'airships'
};

// ======================== WORLD 4: THE FINAL DRAFT ========================
const W4_1 = brawler({
  id: 'w4-1',
  worldIndex: 3,
  stageNumber: 'W4-1',
  title: 'FLEET STREET',
  subtitle: 'ON DECK OF HMS EPILOGUE',
  visuals: buildStageTemplate('finale_fleet'),
  music: 'fantasy_airship',
  bossMusic: 'boss',
  props: [
    { type: 'clay_pot', x: 244, groundY: 244, drop: 'haggis' },
    { type: 'crate', x: 1100, groundY: 244, drop: 'arcane_repeater' },
    { type: 'clay_pot', x: 1700, groundY: 244, drop: 'vinyl' },
    { type: 'hazard_drum', x: 2060, groundY: 288 },
    { type: 'crate', x: 2940, groundY: 244, drop: 'doner' },
    { type: 'clay_pot', x: 3500, groundY: 244, drop: 'irnbru_bombs' }
  ],
  pickups: [{ type: 'buster_blade', x: 1160, groundY: 306 }],
  waves: [
    wave(0, 'w4-1-a', [foe('ghostwriter', 'right', 262, 200), foe('ghostwriter', 'left', 308, 900), foe('blackmage', 'right', 290, 1600)]),
    wave(1, 'w4-1-b', [
      foe('ghostwriter', 'right', 300, 200),
      foe('grok', 'left', 268, 800),
      foe('manspreader', 'right', 312, 1500),
      foe('buzzkill', 'left', 288, 2200)
    ]),
    wave(2, 'w4-1-c', [
      foe('knuckle', 'right', 266, 200),
      foe('tam', 'left', 308, 900),
      foe('ghostwriter', 'right', 286, 1500),
      foe('segwey', 'left', 262, 2300)
    ]),
    wave(3, 'w4-1-patrol', [foe('neverbone', 'right', 276, 450), foe('samuraibarry', 'right', 304, 450)], { isBossWave: true })
  ],
  nextStageId: 'w4-2'
});

const W4_2 = brawler({
  id: 'w4-2',
  worldIndex: 3,
  stageNumber: 'W4-2',
  title: 'THE FINAL DRAFT',
  subtitle: 'BRIDGE OF THE ARMADA',
  visuals: buildStageTemplate('finale_draft'),
  music: 'final_boss',
  bossMusic: 'final_boss',
  preBossCutsceneId: 'final_boss_intro',
  worldClearAfter: 4,
  props: [
    { type: 'crystal_pedestal', x: 244, groundY: 244, drop: 'hero_sword' },
    { type: 'crate', x: 1120, groundY: 244, drop: 'haggis' },
    { type: 'crystal_pedestal', x: 1460, groundY: 244, drop: 'arcane_repeater' },
    { type: 'crystal_pedestal', x: 1820, groundY: 244, drop: 'buster_blade' }
  ],
  // Hard mode turns this one into half a heal, see StageScene.
  pickups: [
    { type: 'doner', x: 1360, groundY: 314 },
    { type: 'haggis', x: 2300, groundY: 300 },
    { type: 'club_mate', x: 2760, groundY: 270 }
  ],
  waves: [
    wave(0, 'w4-2-guard', [foe('ghostwriter', 'right', 266, 250), foe('blackmage', 'right', 314, 750), foe('darknut', 'left', 288, 1500)]),
    wave(1, 'w4-2-boss', [foe('jk', 'right', 284, 450)], {
      isBossWave: true,
      midReinforcements: [foe('ghostwriter', 'left', 254, 300), foe('blackmage', 'right', 320, 950)]
    }),
    // Far enough away for the crew to believe it is over. One screen wide, so the chin reaches everywhere.
    wave(3, 'w4-2-epilogue', [foe('jk_head', 'right', 288, 100)], { isBossWave: true, lockMaxX: 3580 })
  ],
  length: 3780,
  nextCutsceneId: 'grand_ending'
});

export const WORLDS: WorldDef[] = [
  {
    id: 'berlin',
    index: 0,
    name: 'BERLIN',
    subtitle: 'WORLD 1 - LAST SEEN AT THE BAR',
    playable: true,
    mapX: 54,
    mapY: 180,
    themeColor: 0xf59e0b,
    description: 'PRENZLAUER BERG - THE CLUB - U8 - KOTTI',
    stages: [W1_1, W1_2, W1_3, W1_4]
  },
  {
    id: 'glasgow',
    index: 1,
    name: 'GLASGOW',
    subtitle: 'WORLD 2 - RAIN AND STATUES',
    playable: true,
    mapX: 178,
    mapY: 180,
    themeColor: 0x3fa9f5,
    description: 'CENTRAL STATION - EXCHANGE SQUARE - THE BREXIT',
    stages: [W2_1, W2_2, W2_R, W2_3]
  },
  {
    id: 'realms',
    index: 2,
    name: 'RETCON REALMS',
    subtitle: 'WORLD 3 - FOUR GAMES, ZERO LICENCES',
    playable: true,
    mapX: 298,
    mapY: 180,
    themeColor: 0x4ade80,
    description: 'ORCRIMMAR - GREEN GRILL - CRYSTALS - VICE-ISH CITY',
    stages: [W3_1, W3_2, W3_3, W3_4, W3_5, W3_6, W3_7, W3_R]
  },
  {
    id: 'finale',
    index: 3,
    name: 'THE FLEET',
    subtitle: 'WORLD 4 - THE FINAL DRAFT',
    playable: true,
    mapX: 424,
    mapY: 180,
    themeColor: 0xc084fc,
    description: 'FLEET STREET - THE BRIDGE',
    stages: [W4_1, W4_2]
  }
];

export const ALL_STAGES: StageDef[] = WORLDS.flatMap((w) => w.stages);

export function getStageDef(stageId: string): StageDef {
  return ALL_STAGES.find((s) => s.id === stageId) ?? W1_1;
}
