import {
  ARENA_WALK_MAX_Y,
  ARENA_WALK_MIN_Y,
  WALK_MAX_Y,
  WALK_MIN_Y
} from '../config/display';
import type { StageDef, WorldDef } from '../types/game';
import { buildStageTemplate } from './stageTemplates';

// ======================== WORLD 1: GLASGOW ========================
const W1_1: StageDef = {
  id: 'w1-1',
  worldIndex: 0,
  stageNumber: 'W1-1',
  title: 'SAUCHIEHALL & BARRAS',
  subtitle: 'FOUR CORNERS NIGHT',
  length: 3820,
  walkMinY: WALK_MIN_Y,
  walkMaxY: WALK_MAX_Y,
  skylineKey: 'sky-glasgow-night',
  midBgKey: 'mid-glasgow-street',
  roadKey: 'road-glasgow',
  visuals: buildStageTemplate('glasgow_neon_rain'),
  music: 'glasgow_street',
  bossMusic: 'boss',
  weather: 'rain',
  timeLimit: 99,
  playable: true,
  props: [
    { type: 'phone_booth', x: 244, groundY: 226, drop: 'irnbru' },
    { type: 'trash_bin', x: 1080, groundY: 228, drop: 'cassette' },
    { type: 'crate', x: 1660, groundY: 232, drop: 'cone_bat' },
    { type: 'crate', x: 2060, groundY: 230, drop: 'irnbru_bombs' },
    { type: 'hazard_drum', x: 2480, groundY: 282 },
    { type: 'phone_booth', x: 2940, groundY: 226, drop: 'vinyl' },
    { type: 'barrel', x: 3180, groundY: 234, drop: 'lead_pipe' },
    { type: 'crate', x: 3520, groundY: 228, drop: 'haggis' }
  ],
  pickups: [
    { type: 'cassette', x: 640, groundY: 308 },
    { type: 'cone_bat', x: 1180, groundY: 292 }
  ],
  waves: [
    {
      id: 'w1-1-a',
      triggerX: 480,
      lockMinX: 340,
      lockMaxX: 940,
      spawns: [
        { type: 'corner', side: 'right', groundY: 264, delayMs: 200 },
        { type: 'corner', side: 'right', groundY: 308, delayMs: 650 },
        { type: 'subcrawl', side: 'left', groundY: 284, delayMs: 1600 }
      ]
    },
    {
      id: 'w1-1-b',
      triggerX: 1400,
      lockMinX: 1260,
      lockMaxX: 1860,
      spawns: [
        { type: 'corner', side: 'right', groundY: 254, delayMs: 200 },
        { type: 'docker', side: 'right', groundY: 306, delayMs: 650 },
        { type: 'corner', side: 'left', groundY: 278, delayMs: 1400 }
      ],
      bikers: [
        { kind: 'glasgow', side: 'right', groundY: 288, delayMs: 1900, dismountType: 'corner' }
      ]
    },
    {
      id: 'w1-1-c',
      triggerX: 2320,
      lockMinX: 2180,
      lockMaxX: 2780,
      spawns: [
        { type: 'docker', side: 'left', groundY: 260, delayMs: 200 },
        { type: 'subcrawl', side: 'right', groundY: 314, delayMs: 550 },
        { type: 'artgoth', side: 'right', groundY: 254, delayMs: 1200 },
        { type: 'corner', side: 'left', groundY: 308, delayMs: 2200 }
      ],
      bikers: [
        { kind: 'glasgow', side: 'left', groundY: 294, delayMs: 2500, dismountType: 'subcrawl' }
      ]
    },
    {
      id: 'w1-1-boss',
      triggerX: 3240,
      lockMinX: 3100,
      lockMaxX: 3740,
      isBossWave: true,
      bossBanner: 'WARNING! AULD JOCK',
      spawns: [
        { type: 'jock', side: 'right', groundY: 282, delayMs: 400, nameOverride: 'AULD JOCK' },
        { type: 'corner', side: 'left', groundY: 254, delayMs: 1800 }
      ],
      midReinforcements: [
        { type: 'corner', side: 'right', groundY: 318, delayMs: 300 },
        { type: 'subcrawl', side: 'left', groundY: 266, delayMs: 1100 }
      ]
    }
  ],
  nextCutsceneId: 'glasgow_subway_banter',
  nextStageId: 'w1-2'
};

const W1_2: StageDef = {
  id: 'w1-2',
  worldIndex: 0,
  stageNumber: 'W1-2',
  title: 'CLOCKWORK SUBCRAWL',
  subtitle: 'DUKE & WEST END',
  length: 3820,
  walkMinY: WALK_MIN_Y,
  walkMaxY: WALK_MAX_Y,
  skylineKey: 'sky-glasgow-night',
  midBgKey: 'mid-glasgow-subway',
  roadKey: 'road-subway',
  visuals: buildStageTemplate('glasgow_subway_plaza'),
  music: 'glasgow_subway',
  bossMusic: 'boss',
  weather: 'subway_plaza',
  timeLimit: 99,
  playable: true,
  hasSeagull: true,
  props: [
    { type: 'trash_bin', x: 244, groundY: 228, drop: 'irnbru' },
    { type: 'barrel', x: 1120, groundY: 230, drop: 'kunai_pack' },
    { type: 'hazard_drum', x: 1620, groundY: 290 },
    { type: 'crate', x: 2040, groundY: 228, drop: 'haggis' },
    { type: 'barrel', x: 2660, groundY: 234, drop: 'cone_bat' },
    { type: 'crate', x: 3240, groundY: 228, drop: 'haggis' },
    { type: 'trash_bin', x: 3600, groundY: 228, drop: 'oneup' }
  ],
  pickups: [
    { type: 'irnbru', x: 680, groundY: 294 },
    { type: 'lead_pipe', x: 2960, groundY: 308 }
  ],
  waves: [
    {
      id: 'w1-2-a',
      triggerX: 480,
      lockMinX: 340,
      lockMaxX: 940,
      spawns: [
        { type: 'subcrawl', side: 'right', groundY: 264, delayMs: 200 },
        { type: 'subcrawl', side: 'right', groundY: 314, delayMs: 650 },
        { type: 'artgoth', side: 'left', groundY: 284, delayMs: 1250 }
      ]
    },
    {
      id: 'w1-2-b',
      triggerX: 1400,
      lockMinX: 1260,
      lockMaxX: 1860,
      spawns: [
        { type: 'artgoth', side: 'right', groundY: 260, delayMs: 250 },
        { type: 'corner', side: 'left', groundY: 306, delayMs: 550 },
        { type: 'docker', side: 'right', groundY: 314, delayMs: 1300 }
      ],
      bikers: [
        { kind: 'glasgow', side: 'right', groundY: 278, delayMs: 1700, dismountType: 'corner' }
      ]
    },
    {
      id: 'w1-2-c',
      triggerX: 2320,
      lockMinX: 2180,
      lockMaxX: 2780,
      spawns: [
        { type: 'docker', side: 'right', groundY: 272, delayMs: 200 },
        { type: 'artgoth', side: 'right', groundY: 320, delayMs: 700 },
        { type: 'subcrawl', side: 'left', groundY: 252, delayMs: 1100 },
        { type: 'artgoth', side: 'left', groundY: 308, delayMs: 2300 }
      ]
    },
    {
      id: 'w1-2-d',
      triggerX: 3240,
      lockMinX: 3100,
      lockMaxX: 3740,
      spawns: [
        { type: 'docker', side: 'right', groundY: 254, delayMs: 200 },
        { type: 'docker', side: 'left', groundY: 308, delayMs: 650 },
        { type: 'artgoth', side: 'right', groundY: 284, delayMs: 1100 },
        { type: 'subcrawl', side: 'right', groundY: 326, delayMs: 2000 }
      ],
      bikers: [
        { kind: 'glasgow', side: 'left', groundY: 290, delayMs: 1500, dismountType: 'subcrawl' }
      ]
    }
  ],
  nextCutsceneId: 'glasgow_docks_banter',
  nextStageId: 'w1-3'
};

const W1_3: StageDef = {
  id: 'w1-3',
  worldIndex: 0,
  stageNumber: 'W1-3',
  title: 'CLYDE DOCKYARD',
  subtitle: 'FINNIESTON RIFT',
  length: 2900,
  walkMinY: WALK_MIN_Y,
  walkMaxY: WALK_MAX_Y,
  skylineKey: 'sky-glasgow-rift',
  midBgKey: 'mid-glasgow-docks',
  roadKey: 'road-docks',
  visuals: buildStageTemplate('glasgow_docks_rift'),
  music: 'glasgow_street',
  bossMusic: 'boss',
  weather: 'docks_rift',
  timeLimit: 99,
  playable: true,
  preBossCutsceneId: 'glasgow_boss_intro',
  worldClearAfter: 1,
  props: [
    { type: 'crate', x: 244, groundY: 230, drop: 'cone_bat' },
    { type: 'crate', x: 1180, groundY: 230, drop: 'synth_blaster' },
    { type: 'hazard_drum', x: 1580, groundY: 288 },
    { type: 'crate', x: 2280, groundY: 228, drop: 'haggis' },
    { type: 'barrel', x: 2680, groundY: 232, drop: 'irnbru' }
  ],
  pickups: [
    { type: 'irnbru_bombs', x: 1080, groundY: 294 },
    { type: 'lead_pipe', x: 2040, groundY: 312 },
    { type: 'kunai', x: 2480, groundY: 256 }
  ],
  waves: [
    {
      id: 'w1-3-a',
      triggerX: 480,
      lockMinX: 340,
      lockMaxX: 940,
      spawns: [
        { type: 'corner', side: 'right', groundY: 266, delayMs: 200 },
        { type: 'subcrawl', side: 'right', groundY: 314, delayMs: 650 },
        { type: 'artgoth', side: 'left', groundY: 278, delayMs: 1200 }
      ]
    },
    {
      id: 'w1-3-b',
      triggerX: 1400,
      lockMinX: 1260,
      lockMaxX: 1860,
      spawns: [
        { type: 'docker', side: 'right', groundY: 258, delayMs: 200 },
        { type: 'artgoth', side: 'right', groundY: 314, delayMs: 700 }
      ],
      bikers: [
        { kind: 'glasgow', side: 'right', groundY: 284, delayMs: 1200, dismountType: 'corner' }
      ]
    },
    {
      id: 'w1-3-boss',
      triggerX: 2320,
      lockMinX: 2180,
      lockMaxX: 2820,
      isBossWave: true,
      bossBanner: 'BOSS: LORD CONEHEAD',
      spawns: [
        { type: 'conehead', side: 'right', groundY: 284, delayMs: 500, nameOverride: 'LORD CONEHEAD' }
      ],
      midReinforcements: [
        { type: 'corner', side: 'left', groundY: 252, delayMs: 200 },
        { type: 'subcrawl', side: 'right', groundY: 320, delayMs: 900 }
      ]
    }
  ],
  nextCutsceneId: 'berlin_arrival_banter'
};

// ======================== WORLD 2: BERLIN ========================
const W2_1: StageDef = {
  id: 'w2-1',
  worldIndex: 1,
  stageNumber: 'W2-1',
  title: 'KOTTI & SPATI NIGHT',
  subtitle: 'KREUZBERG BOULEVARD',
  length: 3820,
  walkMinY: WALK_MIN_Y,
  walkMaxY: WALK_MAX_Y,
  skylineKey: 'sky-berlin-night',
  midBgKey: 'mid-berlin-street',
  roadKey: 'road-berlin',
  visuals: buildStageTemplate('berlin_kotti_night'),
  music: 'berlin_street',
  bossMusic: 'boss',
  weather: 'berlin_night',
  timeLimit: 99,
  playable: true,
  preBossCutsceneId: 'berlin_boss_intro',
  props: [
    { type: 'sterni_crate', x: 244, groundY: 228, drop: 'club_mate' },
    { type: 'trash_bin', x: 1120, groundY: 228, drop: 'cassette' },
    { type: 'hazard_drum', x: 1600, groundY: 288 },
    { type: 'sterni_crate', x: 2240, groundY: 228, drop: 'doner' },
    { type: 'barrel', x: 2940, groundY: 234, drop: 'berlin_smg' },
    { type: 'sterni_crate', x: 3520, groundY: 228, drop: 'irnbru' }
  ],
  pickups: [
    { type: 'vinyl', x: 760, groundY: 312 },
    { type: 'synth_blaster', x: 1160, groundY: 296 },
    { type: 'club_mate', x: 2440, groundY: 292 }
  ],
  waves: [
    {
      id: 'w2-1-a',
      triggerX: 480,
      lockMinX: 340,
      lockMaxX: 940,
      spawns: [
        { type: 'spati', side: 'right', groundY: 264, delayMs: 200 },
        { type: 'spati', side: 'right', groundY: 312, delayMs: 650 },
        { type: 'raver', side: 'left', groundY: 284, delayMs: 1400 }
      ]
    },
    {
      id: 'w2-1-b',
      triggerX: 1400,
      lockMinX: 1260,
      lockMaxX: 1860,
      spawns: [
        { type: 'spati', side: 'right', groundY: 258, delayMs: 200 },
        { type: 'raver', side: 'left', groundY: 306, delayMs: 600 },
        { type: 'spati', side: 'right', groundY: 320, delayMs: 1600 }
      ],
      bikers: [
        { kind: 'berlin', side: 'right', groundY: 288, delayMs: 1400, dismountType: 'spati' }
      ]
    },
    {
      id: 'w2-1-c',
      triggerX: 2320,
      lockMinX: 2180,
      lockMaxX: 2780,
      spawns: [
        { type: 'raver', side: 'right', groundY: 260, delayMs: 200 },
        { type: 'docker', side: 'left', groundY: 308, delayMs: 600, nameOverride: 'S-BAHN TECH' },
        { type: 'spati', side: 'right', groundY: 318, delayMs: 1300 }
      ],
      bikers: [
        { kind: 'berlin', side: 'left', groundY: 278, delayMs: 1800, dismountType: 'raver' }
      ]
    },
    {
      id: 'w2-1-d',
      triggerX: 3240,
      lockMinX: 3100,
      lockMaxX: 3740,
      isBossWave: true,
      bossBanner: 'WARNING! SVEN',
      spawns: [
        { type: 'sven', side: 'right', groundY: 284, delayMs: 450, nameOverride: 'SVEN GATEKEEPER' },
        { type: 'spati', side: 'left', groundY: 260, delayMs: 1800 }
      ],
      midReinforcements: [
        { type: 'raver', side: 'right', groundY: 318, delayMs: 400 }
      ]
    }
  ],
  nextStageId: 'w2-2'
};

const W2_2: StageDef = {
  id: 'w2-2',
  worldIndex: 1,
  stageNumber: 'W2-2',
  title: 'U8 EXPRESS TUNNEL',
  subtitle: 'MIDNIGHT BVG LINE',
  length: 3820,
  walkMinY: WALK_MIN_Y,
  walkMaxY: WALK_MAX_Y,
  skylineKey: 'sky-berlin-underground',
  midBgKey: 'mid-berlin-ubahn',
  roadKey: 'road-ubahn',
  visuals: buildStageTemplate('berlin_ubahn_express'),
  music: 'berlin_club',
  bossMusic: 'baki_arena',
  weather: 'ubahn_express',
  timeLimit: 99,
  playable: true,
  preBossCutsceneId: 'berlin_baki_ambush',
  props: [
    { type: 'sterni_crate', x: 244, groundY: 228, drop: 'ubahn_baton' },
    { type: 'hazard_drum', x: 1560, groundY: 286 },
    { type: 'barrel', x: 2040, groundY: 232, drop: 'doner' },
    { type: 'hazard_drum', x: 2520, groundY: 282 },
    { type: 'sterni_crate', x: 3220, groundY: 228, drop: 'oneup' }
  ],
  pickups: [
    { type: 'kunai_pack', x: 1180, groundY: 308 },
    { type: 'berlin_smg', x: 2140, groundY: 298 },
    { type: 'doner', x: 2960, groundY: 292 }
  ],
  waves: [
    {
      id: 'w2-2-a',
      triggerX: 480,
      lockMinX: 340,
      lockMaxX: 940,
      spawns: [
        { type: 'raver', side: 'right', groundY: 260, delayMs: 200 },
        { type: 'raver', side: 'left', groundY: 308, delayMs: 700 },
        { type: 'spati', side: 'right', groundY: 318, delayMs: 1300 }
      ]
    },
    {
      id: 'w2-2-b',
      triggerX: 1400,
      lockMinX: 1260,
      lockMaxX: 1860,
      spawns: [
        { type: 'artgoth', side: 'right', groundY: 264, delayMs: 200, nameOverride: 'DJ HEX' },
        { type: 'raver', side: 'left', groundY: 302, delayMs: 600 },
        { type: 'spati', side: 'right', groundY: 320, delayMs: 1400 }
      ],
      bikers: [
        { kind: 'berlin', side: 'right', groundY: 284, delayMs: 1600, dismountType: 'raver' }
      ]
    },
    {
      id: 'w2-2-c',
      triggerX: 2320,
      lockMinX: 2180,
      lockMaxX: 2780,
      spawns: [
        { type: 'raver', side: 'right', groundY: 254, delayMs: 200 },
        { type: 'raver', side: 'left', groundY: 308, delayMs: 600 },
        { type: 'artgoth', side: 'right', groundY: 288, delayMs: 1000, nameOverride: 'KLUB MAGE' }
      ],
      bikers: [
        { kind: 'berlin', side: 'left', groundY: 300, delayMs: 1700, dismountType: 'spati' }
      ]
    },
    {
      id: 'w2-2-ambush',
      triggerX: 3240,
      lockMinX: 3100,
      lockMaxX: 3740,
      isBossWave: true,
      isScriptedDefeatWave: true,
      scriptedDefeatNextScene: 'CorvidRitualScene',
      bossBanner: 'BAKI HANMA APPEARS!',
      spawns: [
        { type: 'baki', side: 'right', groundY: 284, delayMs: 450, nameOverride: 'BAKI HANMA' }
      ]
    }
  ],
  nextStageId: 'w2-3'
};

const W2_3: StageDef = {
  id: 'w2-3',
  worldIndex: 1,
  stageNumber: 'W2-3',
  title: 'UNDERGROUND DOME',
  subtitle: 'HANMA BLOODLINE',
  length: 2900,
  walkMinY: ARENA_WALK_MIN_Y,
  walkMaxY: ARENA_WALK_MAX_Y,
  skylineKey: 'sky-berlin-underground',
  midBgKey: 'mid-baki-arena',
  roadKey: 'road-baki-arena',
  visuals: buildStageTemplate('berlin_fight_dome'),
  music: 'baki_arena',
  bossMusic: 'baki_arena',
  weather: 'baki_arena',
  timeLimit: 99,
  playable: true,
  preBossCutsceneId: 'berlin_baki_rematch',
  worldClearAfter: 2,
  props: [
    { type: 'sterni_crate', x: 244, groundY: 226, drop: 'ubahn_baton' },
    { type: 'sterni_crate', x: 1120, groundY: 226, drop: 'berlin_smg' },
    { type: 'hazard_drum', x: 1560, groundY: 286 },
    { type: 'sterni_crate', x: 2280, groundY: 226, drop: 'doner' },
    { type: 'barrel', x: 2660, groundY: 232, drop: 'irnbru_bombs' }
  ],
  pickups: [
    { type: 'ubahn_baton', x: 2060, groundY: 316 }
  ],
  waves: [
    {
      id: 'w2-3-a',
      triggerX: 480,
      lockMinX: 340,
      lockMaxX: 940,
      spawns: [
        { type: 'spati', side: 'right', groundY: 266, delayMs: 200 },
        { type: 'raver', side: 'right', groundY: 314, delayMs: 650 },
        { type: 'raver', side: 'left', groundY: 278, delayMs: 1250 }
      ]
    },
    {
      id: 'w2-3-b',
      triggerX: 1400,
      lockMinX: 1260,
      lockMaxX: 1860,
      spawns: [
        { type: 'raver', side: 'right', groundY: 260, delayMs: 200 },
        { type: 'docker', side: 'left', groundY: 308, delayMs: 650, nameOverride: 'DOJO SEC' }
      ],
      bikers: [
        { kind: 'berlin', side: 'right', groundY: 284, delayMs: 1200, dismountType: 'raver' }
      ]
    },
    {
      id: 'w2-3-boss',
      triggerX: 2320,
      lockMinX: 2180,
      lockMaxX: 2820,
      isBossWave: true,
      bossBanner: 'BOSS: BAKI HANMA!',
      spawns: [
        { type: 'baki', side: 'right', groundY: 284, delayMs: 500, nameOverride: 'BAKI HANMA' }
      ]
    }
  ],
  nextCutsceneId: 'berlin_hanma_exit'
};

const W2_R: StageDef = {
  id: 'w2-r',
  worldIndex: 1,
  stageNumber: 'W2-R',
  title: 'RIFT HIGHWAY',
  subtitle: 'BERLIN TO FANTASY',
  mode: 'horizontal_race',
  modeBadge: 'RACE',
  campaignFeatureFlag: 'bonusRaceStage',
  skipToCutsceneId: 'fantasy_intro',
  length: 28000,
  walkMinY: 204,
  walkMaxY: 336,
  skylineKey: 'sky-rift-highway',
  midBgKey: 'mid-berlin-street',
  roadKey: 'road-rift-highway',
  visuals: buildStageTemplate('rift_highway'),
  music: 'rift_highway',
  bossMusic: 'rift_highway',
  weather: 'rift_highway',
  timeLimit: 65,
  playable: true,
  worldClearAfter: 2,
  props: [],
  pickups: [],
  waves: [],
  horizontalRace: {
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
    bossName: 'RETCON TURRET',
    bossHudKey: 'hud-jk',
    skyKey: 'sky-rift-highway',
    farKey: 'far-berlin-skyline',
    farKeyPhase2: 'far-fantasy-islands',
    roadKey: 'road-rift-highway',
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
      { atDist: 20000, atSec: 40, kind: 'boss_chase', lane: 2, enemyKind: 'pursuit_turret' }
    ]
  },
  nextCutsceneId: 'fantasy_intro'
};

// ======================== WORLD 3: FANTASY REALM ========================
const W3_1: StageDef = {
  id: 'w3-1',
  worldIndex: 2,
  stageNumber: 'W3-1',
  title: 'EMERALD RUINS',
  subtitle: 'HYRULE MEADOW',
  length: 3820,
  walkMinY: WALK_MIN_Y,
  walkMaxY: WALK_MAX_Y,
  skylineKey: 'sky-fantasy-meadow',
  midBgKey: 'mid-fantasy-zelda',
  roadKey: 'road-zelda',
  visuals: buildStageTemplate('fantasy_emerald_meadow'),
  music: 'fantasy_zelda',
  bossMusic: 'boss',
  weather: 'zelda_meadow',
  timeLimit: 99,
  playable: true,
  props: [
    { type: 'clay_pot', x: 244, groundY: 230, drop: 'hero_sword' },
    { type: 'clay_pot', x: 1080, groundY: 228, drop: 'cassette' },
    { type: 'crystal_pedestal', x: 1180, groundY: 232, drop: 'arcane_repeater' },
    { type: 'clay_pot', x: 1660, groundY: 232, drop: 'haggis' },
    { type: 'crystal_pedestal', x: 2260, groundY: 232, drop: 'kunai_pack' },
    { type: 'clay_pot', x: 2980, groundY: 228, drop: 'hero_sword' },
    { type: 'clay_pot', x: 3520, groundY: 228, drop: 'doner' }
  ],
  pickups: [
    { type: 'hero_sword', x: 600, groundY: 296 },
    { type: 'vinyl', x: 2620, groundY: 308 }
  ],
  waves: [
    {
      id: 'w3-1-a',
      triggerX: 480,
      lockMinX: 340,
      lockMaxX: 940,
      spawns: [
        { type: 'darknut', side: 'right', groundY: 264, delayMs: 250 },
        { type: 'blackmage', side: 'right', groundY: 314, delayMs: 750 }
      ]
    },
    {
      id: 'w3-1-b',
      triggerX: 1400,
      lockMinX: 1260,
      lockMaxX: 1860,
      spawns: [
        { type: 'darknut', side: 'left', groundY: 260, delayMs: 200 },
        { type: 'blackmage', side: 'right', groundY: 308, delayMs: 650 }
      ],
      bikers: [
        { kind: 'fantasy', side: 'right', groundY: 284, delayMs: 1400, dismountType: 'darknut' }
      ]
    },
    {
      id: 'w3-1-c',
      triggerX: 2320,
      lockMinX: 2180,
      lockMaxX: 2780,
      spawns: [
        { type: 'darknut', side: 'right', groundY: 276, delayMs: 200 },
        { type: 'blackmage', side: 'left', groundY: 254, delayMs: 600 },
        { type: 'blackmage', side: 'right', groundY: 318, delayMs: 1300 }
      ],
      bikers: [
        { kind: 'fantasy', side: 'left', groundY: 294, delayMs: 1800, dismountType: 'blackmage' }
      ]
    },
    {
      id: 'w3-1-d',
      triggerX: 3240,
      lockMinX: 3100,
      lockMaxX: 3740,
      spawns: [
        { type: 'darknut', side: 'right', groundY: 254, delayMs: 200 },
        { type: 'darknut', side: 'left', groundY: 312, delayMs: 650 },
        { type: 'blackmage', side: 'right', groundY: 288, delayMs: 1200 }
      ]
    }
  ],
  nextCutsceneId: 'fantasy_airship_banter',
  nextStageId: 'w3-2'
};

const W3_2: StageDef = {
  id: 'w3-2',
  worldIndex: 2,
  stageNumber: 'W3-2',
  title: 'CRYSTAL AIRSHIP',
  subtitle: 'SKY DREADNOUGHT',
  length: 3820,
  walkMinY: WALK_MIN_Y,
  walkMaxY: WALK_MAX_Y,
  skylineKey: 'sky-fantasy-clouds',
  midBgKey: 'mid-fantasy-airship',
  roadKey: 'road-airship',
  visuals: buildStageTemplate('fantasy_sky_airship'),
  music: 'fantasy_airship',
  bossMusic: 'boss',
  weather: 'airship_clouds',
  timeLimit: 99,
  playable: true,
  props: [
    { type: 'crystal_pedestal', x: 244, groundY: 230, drop: 'buster_blade' },
    { type: 'hazard_drum', x: 1580, groundY: 284 },
    { type: 'crate', x: 2080, groundY: 232, drop: 'haggis' },
    { type: 'crystal_pedestal', x: 2920, groundY: 230, drop: 'synth_blaster' },
    { type: 'clay_pot', x: 3460, groundY: 228, drop: 'oneup' }
  ],
  pickups: [
    { type: 'buster_blade', x: 660, groundY: 294 },
    { type: 'arcane_repeater', x: 1960, groundY: 294 },
    { type: 'irnbru', x: 2480, groundY: 312 }
  ],
  waves: [
    {
      id: 'w3-2-a',
      triggerX: 480,
      lockMinX: 340,
      lockMaxX: 940,
      spawns: [
        { type: 'blackmage', side: 'right', groundY: 260, delayMs: 200 },
        { type: 'darknut', side: 'right', groundY: 312, delayMs: 650 },
        { type: 'blackmage', side: 'left', groundY: 284, delayMs: 1300 }
      ]
    },
    {
      id: 'w3-2-b',
      triggerX: 1400,
      lockMinX: 1260,
      lockMaxX: 1860,
      spawns: [
        { type: 'darknut', side: 'left', groundY: 266, delayMs: 200 },
        { type: 'blackmage', side: 'right', groundY: 312, delayMs: 600 }
      ],
      bikers: [
        { kind: 'fantasy', side: 'right', groundY: 290, delayMs: 1500, dismountType: 'darknut' }
      ]
    },
    {
      id: 'w3-2-c',
      triggerX: 2320,
      lockMinX: 2180,
      lockMaxX: 2780,
      spawns: [
        { type: 'darknut', side: 'right', groundY: 258, delayMs: 200 },
        { type: 'darknut', side: 'left', groundY: 314, delayMs: 650 },
        { type: 'blackmage', side: 'right', groundY: 288, delayMs: 1200 },
        { type: 'blackmage', side: 'left', groundY: 254, delayMs: 2000 }
      ]
    },
    {
      id: 'w3-2-d',
      triggerX: 3240,
      lockMinX: 3100,
      lockMaxX: 3740,
      isBossWave: true,
      bossBanner: 'WARNING! AIR CAPTAIN',
      spawns: [
        { type: 'jock', side: 'right', groundY: 282, delayMs: 300, nameOverride: 'AIR CAPTAIN' },
        { type: 'blackmage', side: 'left', groundY: 254, delayMs: 1400 }
      ]
    }
  ],
  nextStageId: 'w3-3'
};

const W3_R_VERTICAL_CONFIG = {
  scrollDirection: 'up' as const,
  trackLength: 24500,
  durationSec: 55,
  baseScrollSpeed: 240,
  boostScrollSpeed: 355,
  laneXs: [96, 168, 240, 312, 384] as const,
  roadMinX: 80,
  roadMaxX: 400,
  playerMinX: 76,
  playerMaxX: 404,
  playerMinY: 112,
  playerMaxY: 330,
  roadKey: 'road-spire-ascent',
  wallKey: 'wall-spire-ascent',
  skyKey: 'sky-fantasy-storm',
  roadTextureKey: 'road-spire-ascent',
  sideWallTextureKey: 'wall-spire-ascent',
  farBackdropKey: 'sky-fantasy-storm',
  music: 'spire_ascent' as const,
  bossAtDist: 15200,
  bossWarnSec: 34,
  bossStartSec: 37,
  bossHp: 440,
  bossHpHard: 540,
  bossName: 'SPIRE GATEKEEPER GOLEM',
  events: [
    { atDist: 800, atSec: 2, lane: 2, kind: 'boost_pad' as const, xNorm: 0.5, count: 4 },
    { atDist: 2400, atSec: 6, lane: 1, kind: 'page_swarm' as const, xNorm: 0.275, count: 5 },
    { atDist: 3800, atSec: 9, lane: 2, kind: 'obsidian_pillar' as const, xNorm: 0.5 },
    { atDist: 4400, atSec: 10.5, lane: 3, kind: 'gargoyle' as const, xNorm: 0.725, count: 2 },
    { atDist: 5200, atSec: 12.5, lane: 2, kind: 'lightning_wall' as const, xNorm: 0.5, widthPx: 144 },
    { atDist: 6400, atSec: 15, lane: 0, kind: 'spell_turret' as const, xNorm: 0.1, count: 2 },
    { atDist: 6800, atSec: 16, lane: 2, kind: 'spread_orb' as const, xNorm: 0.5 },
    { atDist: 8200, atSec: 18.5, lane: 1, kind: 'boost_pad' as const, xNorm: 0.275, count: 5 },
    { atDist: 9200, atSec: 20.5, lane: 3, kind: 'boost_pad' as const, xNorm: 0.725, count: 5 },
    { atDist: 10400, atSec: 23, lane: 2, kind: 'gargoyle' as const, xNorm: 0.5, count: 3 },
    { atDist: 11800, atSec: 26, lane: 1, kind: 'lightning_wall' as const, xNorm: 0.275, widthPx: 160 },
    { atDist: 12600, atSec: 28, lane: 2, kind: 'heal_orb' as const, xNorm: 0.5 },
    { atDist: 13200, atSec: 29.5, lane: 3, kind: 'shield_orb' as const, xNorm: 0.725 },
    { atDist: 14400, atSec: 32, lane: 2, kind: 'spread_orb' as const, xNorm: 0.5 },
    { atDist: 15200, atSec: 34, lane: 2, kind: 'boss_golem' as const, xNorm: 0.5 }
  ]
};

const W3_R: StageDef = {
  id: 'w3-r',
  worldIndex: 2,
  stageNumber: 'W3-R',
  title: 'RETCON SPIRE ASCENT',
  subtitle: 'SKYWAY OVERDRIVE',
  mode: 'vertical_race',
  modeBadge: 'SHMUP',
  campaignFeatureFlag: 'bonusVerticalStage',
  skipToStageId: 'w3-3',
  length: 24500,
  walkMinY: 112,
  walkMaxY: 330,
  skylineKey: 'sky-fantasy-storm',
  midBgKey: 'wall-spire-ascent',
  roadKey: 'road-spire-ascent',
  visuals: buildStageTemplate('fantasy_retcon_throne'),
  music: 'spire_ascent',
  bossMusic: 'spire_ascent',
  weather: 'throne_storm',
  timeLimit: 60,
  playable: true,
  props: [],
  pickups: [],
  waves: [],
  verticalRace: W3_R_VERTICAL_CONFIG,
  verticalRaceConfig: W3_R_VERTICAL_CONFIG,
  nextStageId: 'w3-3'
};

const W3_3: StageDef = {
  id: 'w3-3',
  worldIndex: 2,
  stageNumber: 'W3-3',
  title: 'RETCON SPIRE THRONE',
  subtitle: 'FINAL SHOWDOWN',
  length: 2060,
  walkMinY: ARENA_WALK_MIN_Y,
  walkMaxY: ARENA_WALK_MAX_Y,
  skylineKey: 'sky-fantasy-storm',
  midBgKey: 'mid-fantasy-throne',
  roadKey: 'road-throne',
  visuals: buildStageTemplate('fantasy_retcon_throne'),
  music: 'final_boss',
  bossMusic: 'final_boss',
  weather: 'throne_storm',
  timeLimit: 99,
  playable: true,
  preBossCutsceneId: 'final_boss_intro',
  worldClearAfter: 3,
  props: [
    { type: 'crystal_pedestal', x: 244, groundY: 228, drop: 'hero_sword' },
    { type: 'clay_pot', x: 1120, groundY: 226, drop: 'haggis' },
    { type: 'crystal_pedestal', x: 1460, groundY: 228, drop: 'arcane_repeater' },
    { type: 'crystal_pedestal', x: 1820, groundY: 228, drop: 'buster_blade' }
  ],
  pickups: [
    // On Hard difficulty, StageScene swaps this floor heal to 'irnbru' per Combat Spec #9
    { type: 'doner', x: 1360, groundY: 314 }
  ],
  waves: [
    {
      id: 'w3-3-guard',
      triggerX: 480,
      lockMinX: 340,
      lockMaxX: 940,
      spawns: [
        { type: 'darknut', side: 'right', groundY: 266, delayMs: 250 },
        { type: 'blackmage', side: 'right', groundY: 314, delayMs: 750 }
      ]
    },
    {
      id: 'w3-3-boss',
      triggerX: 1440,
      lockMinX: 1300,
      lockMaxX: 1980,
      isBossWave: true,
      bossBanner: 'FINAL: J.K. SCOWLING',
      spawns: [
        { type: 'jk', side: 'right', groundY: 284, delayMs: 450, nameOverride: 'J.K. SCOWLING' }
      ],
      midReinforcements: [
        { type: 'darknut', side: 'left', groundY: 254, delayMs: 300 },
        { type: 'blackmage', side: 'right', groundY: 320, delayMs: 950 }
      ]
    }
  ],
  nextCutsceneId: 'grand_ending'
};

export const WORLDS: WorldDef[] = [
  {
    id: 'glasgow',
    index: 0,
    name: 'GLASGOW',
    subtitle: 'WORLD 1 - RAIN & CONES',
    playable: true,
    mapX: 106,
    mapY: 180,
    themeColor: 0x3fa9f5,
    description: 'SAUCHIEHALL - SUBCRAWL - DOCKS',
    stages: [W1_1, W1_2, W1_3]
  },
  {
    id: 'berlin',
    index: 1,
    name: 'BERLIN',
    subtitle: 'WORLD 2 - NEON & BASS',
    playable: true,
    mapX: 240,
    mapY: 180,
    themeColor: 0xf59e0b,
    description: 'KOTTI - U8 - DOME - RIFT HIGHWAY',
    stages: [W2_1, W2_2, W2_3, W2_R]
  },
  {
    id: 'fantasy',
    index: 2,
    name: 'FANTASY REALM',
    subtitle: 'WORLD 3 - FINAL ACT',
    playable: true,
    mapX: 386,
    mapY: 178,
    themeColor: 0xc084fc,
    description: 'RUINS - AIRSHIP - SPIRE - THRONE',
    stages: [W3_1, W3_2, W3_R, W3_3]
  }
];

export const ALL_STAGES: StageDef[] = WORLDS.flatMap((w) => w.stages);

export function getStageDef(stageId: string): StageDef {
  return ALL_STAGES.find((s) => s.id === stageId) ?? W1_1;
}
