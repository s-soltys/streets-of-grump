import type { StageDef, WorldDef } from '../types/game';

const STAGE_1_1: StageDef = {
  id: 'w1-1',
  worldIndex: 0,
  stageNumber: 'W1-1',
  title: 'BUCHANAN STREET',
  subtitle: 'NEON RAIN ALLEY',
  length: 1680,
  walkMinY: 148,
  walkMaxY: 226,
  skylineKey: 'bg-glasgow-skyline',
  midBgKey: 'bg-glasgow-street',
  roadKey: 'road-glasgow',
  music: 'glasgow_street',
  bossMusic: 'boss',
  weather: 'rain',
  timeLimit: 99,
  playable: true,
  props: [
    { type: 'phone_booth', x: 260, groundY: 152, drop: 'irnbru' },
    { type: 'trash_bin', x: 470, groundY: 156, drop: 'cassette' },
    { type: 'crate', x: 760, groundY: 164, drop: 'cone_bat' },
    { type: 'phone_booth', x: 980, groundY: 152, drop: 'vinyl' },
    { type: 'barrel', x: 1180, groundY: 170, drop: 'irnbru' },
    { type: 'crate', x: 1420, groundY: 156, drop: 'haggis' }
  ],
  pickups: [
    { type: 'cassette', x: 340, groundY: 198 },
    { type: 'lead_pipe', x: 1090, groundY: 204 }
  ],
  waves: [
    {
      id: 'w1-1-a',
      triggerX: 150,
      lockMinX: 120,
      lockMaxX: 440,
      spawns: [
        { type: 'ned', side: 'right', groundY: 176, delayMs: 200 },
        { type: 'ned', side: 'right', groundY: 204, delayMs: 650 },
        { type: 'ned', side: 'left', groundY: 192, delayMs: 1600 }
      ]
    },
    {
      id: 'w1-1-b',
      triggerX: 540,
      lockMinX: 490,
      lockMaxX: 810,
      spawns: [
        { type: 'ned', side: 'right', groundY: 168, delayMs: 150 },
        { type: 'bruiser', side: 'right', groundY: 202, delayMs: 600 },
        { type: 'ned', side: 'left', groundY: 184, delayMs: 1300 },
        { type: 'ned', side: 'right', groundY: 214, delayMs: 2600 }
      ]
    },
    {
      id: 'w1-1-c',
      triggerX: 930,
      lockMinX: 880,
      lockMaxX: 1200,
      spawns: [
        { type: 'bruiser', side: 'left', groundY: 172, delayMs: 200 },
        { type: 'ned', side: 'right', groundY: 168, delayMs: 400 },
        { type: 'goblin', side: 'right', groundY: 210, delayMs: 1100 },
        { type: 'ned', side: 'left', groundY: 204, delayMs: 2100 }
      ]
    },
    {
      id: 'w1-1-boss',
      triggerX: 1320,
      lockMinX: 1320,
      lockMaxX: 1640,
      isBossWave: true,
      bossBanner: 'WARNING! BIG RAB',
      spawns: [
        { type: 'rab', side: 'right', groundY: 188, delayMs: 400, nameOverride: 'BIG RAB' },
        { type: 'ned', side: 'left', groundY: 168, delayMs: 1800 }
      ],
      midReinforcements: [
        { type: 'ned', side: 'right', groundY: 212, delayMs: 300 },
        { type: 'ned', side: 'left', groundY: 176, delayMs: 1200 }
      ]
    }
  ],
  nextStageId: 'w1-2'
};

const STAGE_1_2: StageDef = {
  id: 'w1-2',
  worldIndex: 0,
  stageNumber: 'W1-2',
  title: 'CLOCKWORK SUBWAY',
  subtitle: "DUKE'S CONE PLAZA",
  length: 1760,
  walkMinY: 148,
  walkMaxY: 226,
  skylineKey: 'bg-glasgow-skyline',
  midBgKey: 'bg-glasgow-subway',
  roadKey: 'road-subway',
  music: 'glasgow_subway',
  bossMusic: 'boss',
  weather: 'subway_plaza',
  timeLimit: 99,
  playable: true,
  props: [
    { type: 'trash_bin', x: 240, groundY: 154, drop: 'irnbru' },
    { type: 'barrel', x: 520, groundY: 158, drop: 'kunai' },
    { type: 'crate', x: 840, groundY: 156, drop: 'vinyl' },
    { type: 'barrel', x: 1120, groundY: 162, drop: 'cone_bat' },
    { type: 'crate', x: 1410, groundY: 156, drop: 'haggis' },
    { type: 'trash_bin', x: 1590, groundY: 154, drop: 'oneup' }
  ],
  pickups: [
    { type: 'cassette', x: 650, groundY: 208 },
    { type: 'lead_pipe', x: 1290, groundY: 196 }
  ],
  waves: [
    {
      id: 'w1-2-a',
      triggerX: 160,
      lockMinX: 120,
      lockMaxX: 440,
      spawns: [
        { type: 'goblin', side: 'right', groundY: 176, delayMs: 200 },
        { type: 'goblin', side: 'right', groundY: 210, delayMs: 650 },
        { type: 'ned', side: 'left', groundY: 190, delayMs: 1200 }
      ]
    },
    {
      id: 'w1-2-b',
      triggerX: 560,
      lockMinX: 520,
      lockMaxX: 840,
      spawns: [
        { type: 'witch', side: 'right', groundY: 174, delayMs: 250 },
        { type: 'ned', side: 'left', groundY: 204, delayMs: 500 },
        { type: 'goblin', side: 'right', groundY: 212, delayMs: 1300 },
        { type: 'bruiser', side: 'left', groundY: 172, delayMs: 2200 }
      ]
    },
    {
      id: 'w1-2-c',
      triggerX: 980,
      lockMinX: 940,
      lockMaxX: 1260,
      spawns: [
        { type: 'bruiser', side: 'right', groundY: 184, delayMs: 200 },
        { type: 'witch', side: 'right', groundY: 216, delayMs: 700 },
        { type: 'goblin', side: 'left', groundY: 168, delayMs: 1100 },
        { type: 'witch', side: 'left', groundY: 204, delayMs: 2400 }
      ]
    },
    {
      id: 'w1-2-d',
      triggerX: 1380,
      lockMinX: 1380,
      lockMaxX: 1700,
      spawns: [
        { type: 'bruiser', side: 'right', groundY: 170, delayMs: 200 },
        { type: 'bruiser', side: 'left', groundY: 206, delayMs: 600 },
        { type: 'witch', side: 'right', groundY: 190, delayMs: 1000 },
        { type: 'goblin', side: 'right', groundY: 218, delayMs: 2000 },
        { type: 'goblin', side: 'left', groundY: 166, delayMs: 2500 }
      ]
    }
  ],
  nextStageId: 'w1-3'
};

const STAGE_1_3: StageDef = {
  id: 'w1-3',
  worldIndex: 0,
  stageNumber: 'W1-3',
  title: 'CLYDE DOCKYARD',
  subtitle: 'RIFT SHOWDOWN',
  length: 1240,
  walkMinY: 148,
  walkMaxY: 226,
  skylineKey: 'bg-glasgow-skyline',
  midBgKey: 'bg-glasgow-docks',
  roadKey: 'road-docks',
  music: 'glasgow_street',
  bossMusic: 'boss',
  weather: 'docks_rift',
  timeLimit: 99,
  playable: true,
  preBossCutsceneId: 'glasgow_boss_intro',
  props: [
    { type: 'crate', x: 250, groundY: 158, drop: 'cone_bat' },
    { type: 'barrel', x: 510, groundY: 162, drop: 'irnbru' },
    { type: 'crate', x: 910, groundY: 156, drop: 'haggis' },
    { type: 'barrel', x: 1120, groundY: 160, drop: 'irnbru' }
  ],
  pickups: [
    { type: 'lead_pipe', x: 860, groundY: 210 },
    { type: 'kunai', x: 1020, groundY: 170 }
  ],
  waves: [
    {
      id: 'w1-3-a',
      triggerX: 160,
      lockMinX: 120,
      lockMaxX: 440,
      spawns: [
        { type: 'ned', side: 'right', groundY: 178, delayMs: 200 },
        { type: 'goblin', side: 'right', groundY: 210, delayMs: 650 },
        { type: 'witch', side: 'left', groundY: 186, delayMs: 1200 }
      ]
    },
    {
      id: 'w1-3-b',
      triggerX: 520,
      lockMinX: 480,
      lockMaxX: 800,
      spawns: [
        { type: 'bruiser', side: 'right', groundY: 172, delayMs: 200 },
        { type: 'witch', side: 'right', groundY: 210, delayMs: 700 },
        { type: 'goblin', side: 'left', groundY: 196, delayMs: 1200 }
      ]
    },
    {
      id: 'w1-3-boss',
      triggerX: 890,
      lockMinX: 890,
      lockMaxX: 1210,
      isBossWave: true,
      bossBanner: 'BOSS: LORD CONEHEAD',
      spawns: [
        { type: 'conehead', side: 'right', groundY: 190, delayMs: 500, nameOverride: 'LORD CONEHEAD' }
      ],
      midReinforcements: [
        { type: 'ned', side: 'left', groundY: 168, delayMs: 200 },
        { type: 'ned', side: 'right', groundY: 214, delayMs: 900 }
      ]
    }
  ],
  nextCutsceneId: 'world1_clear'
};

export const WORLDS: WorldDef[] = [
  {
    id: 'glasgow',
    index: 0,
    name: 'GLASGOW',
    subtitle: 'WORLD 1 - RAIN & CONES',
    playable: true,
    mapX: 74,
    mapY: 118,
    themeColor: 0x3fa9f5,
    description: 'BUCHANAN ST - SUBWAY - CLYDE DOCKS',
    stages: [STAGE_1_1, STAGE_1_2, STAGE_1_3]
  },
  {
    id: 'berlin',
    index: 1,
    name: 'BERLIN',
    subtitle: 'WORLD 2 - COMING NEXT',
    playable: false,
    mapX: 168,
    mapY: 122,
    themeColor: 0xf59e0b,
    description: 'U-BAHN - SPREE BRIDGE - TECHNO CLUB',
    stages: []
  },
  {
    id: 'fantasy',
    index: 2,
    name: 'FANTASY REALM',
    subtitle: 'WORLD 3 - FINAL ACT',
    playable: false,
    mapX: 266,
    mapY: 118,
    themeColor: 0xc084fc,
    description: 'HYRULE MEADOW - AIRSHIP - J.K. KEEP',
    stages: []
  }
];

export const ALL_STAGES: StageDef[] = WORLDS.flatMap((w) => w.stages);

export function getStageDef(stageId: string): StageDef {
  return ALL_STAGES.find((s) => s.id === stageId) ?? STAGE_1_1;
}
