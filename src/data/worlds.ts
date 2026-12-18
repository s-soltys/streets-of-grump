import type { StageDef, WorldDef } from '../types/game';

// ======================== WORLD 1: GLASGOW ========================
const W1_1: StageDef = {
  id: 'w1-1',
  worldIndex: 0,
  stageNumber: 'W1-1',
  title: 'SAUCHIEHALL & BARRAS',
  subtitle: 'FOUR CORNERS NIGHT',
  length: 1780,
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
    { type: 'phone_booth', x: 250, groundY: 152, drop: 'irnbru' },
    { type: 'trash_bin', x: 470, groundY: 156, drop: 'cassette' },
    { type: 'crate', x: 740, groundY: 162, drop: 'cone_bat' },
    { type: 'hazard_drum', x: 980, groundY: 178 },
    { type: 'phone_booth', x: 1120, groundY: 152, drop: 'vinyl' },
    { type: 'barrel', x: 1290, groundY: 166, drop: 'lead_pipe' },
    { type: 'crate', x: 1520, groundY: 156, drop: 'haggis' }
  ],
  pickups: [
    { type: 'cassette', x: 340, groundY: 204 },
    { type: 'cone_bat', x: 640, groundY: 196 }
  ],
  waves: [
    {
      id: 'w1-1-a',
      triggerX: 150,
      lockMinX: 120,
      lockMaxX: 440,
      spawns: [
        { type: 'corner', side: 'right', groundY: 176, delayMs: 200 },
        { type: 'corner', side: 'right', groundY: 206, delayMs: 650 },
        { type: 'subcrawl', side: 'left', groundY: 190, delayMs: 1600 }
      ]
    },
    {
      id: 'w1-1-b',
      triggerX: 550,
      lockMinX: 500,
      lockMaxX: 820,
      spawns: [
        { type: 'corner', side: 'right', groundY: 170, delayMs: 200 },
        { type: 'docker', side: 'right', groundY: 204, delayMs: 650 },
        { type: 'corner', side: 'left', groundY: 186, delayMs: 1400 }
      ],
      bikers: [
        { kind: 'glasgow', side: 'right', groundY: 192, delayMs: 1900, dismountType: 'corner' }
      ]
    },
    {
      id: 'w1-1-c',
      triggerX: 960,
      lockMinX: 910,
      lockMaxX: 1230,
      spawns: [
        { type: 'docker', side: 'left', groundY: 174, delayMs: 200 },
        { type: 'subcrawl', side: 'right', groundY: 210, delayMs: 550 },
        { type: 'artgoth', side: 'right', groundY: 170, delayMs: 1200 },
        { type: 'corner', side: 'left', groundY: 206, delayMs: 2200 }
      ],
      bikers: [
        { kind: 'glasgow', side: 'left', groundY: 196, delayMs: 2500, dismountType: 'subcrawl' }
      ]
    },
    {
      id: 'w1-1-boss',
      triggerX: 1420,
      lockMinX: 1420,
      lockMaxX: 1740,
      isBossWave: true,
      bossBanner: 'WARNING! AULD JOCK',
      spawns: [
        { type: 'jock', side: 'right', groundY: 188, delayMs: 400, nameOverride: 'AULD JOCK' },
        { type: 'corner', side: 'left', groundY: 170, delayMs: 1800 }
      ],
      midReinforcements: [
        { type: 'corner', side: 'right', groundY: 212, delayMs: 300 },
        { type: 'subcrawl', side: 'left', groundY: 178, delayMs: 1100 }
      ]
    }
  ],
  nextStageId: 'w1-2'
};

const W1_2: StageDef = {
  id: 'w1-2',
  worldIndex: 0,
  stageNumber: 'W1-2',
  title: 'CLOCKWORK SUBCRAWL',
  subtitle: 'DUKE & WEST END',
  length: 1780,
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
  hasSeagull: true,
  props: [
    { type: 'trash_bin', x: 240, groundY: 154, drop: 'irnbru' },
    { type: 'barrel', x: 520, groundY: 158, drop: 'kunai' },
    { type: 'hazard_drum', x: 780, groundY: 196 },
    { type: 'crate', x: 960, groundY: 156, drop: 'haggis' },
    { type: 'barrel', x: 1180, groundY: 162, drop: 'cone_bat' },
    { type: 'crate', x: 1470, groundY: 156, drop: 'haggis' },
    { type: 'trash_bin', x: 1620, groundY: 154, drop: 'oneup' }
  ],
  pickups: [
    { type: 'irnbru', x: 350, groundY: 196 },
    { type: 'lead_pipe', x: 1320, groundY: 204 }
  ],
  waves: [
    {
      id: 'w1-2-a',
      triggerX: 160,
      lockMinX: 120,
      lockMaxX: 440,
      spawns: [
        { type: 'subcrawl', side: 'right', groundY: 176, delayMs: 200 },
        { type: 'subcrawl', side: 'right', groundY: 210, delayMs: 650 },
        { type: 'artgoth', side: 'left', groundY: 190, delayMs: 1250 }
      ]
    },
    {
      id: 'w1-2-b',
      triggerX: 560,
      lockMinX: 520,
      lockMaxX: 840,
      spawns: [
        { type: 'artgoth', side: 'right', groundY: 174, delayMs: 250 },
        { type: 'corner', side: 'left', groundY: 204, delayMs: 550 },
        { type: 'docker', side: 'right', groundY: 210, delayMs: 1300 }
      ],
      bikers: [
        { kind: 'glasgow', side: 'right', groundY: 186, delayMs: 1700, dismountType: 'corner' }
      ]
    },
    {
      id: 'w1-2-c',
      triggerX: 980,
      lockMinX: 940,
      lockMaxX: 1260,
      spawns: [
        { type: 'docker', side: 'right', groundY: 182, delayMs: 200 },
        { type: 'artgoth', side: 'right', groundY: 214, delayMs: 700 },
        { type: 'subcrawl', side: 'left', groundY: 168, delayMs: 1100 },
        { type: 'artgoth', side: 'left', groundY: 206, delayMs: 2300 }
      ]
    },
    {
      id: 'w1-2-d',
      triggerX: 1400,
      lockMinX: 1400,
      lockMaxX: 1720,
      spawns: [
        { type: 'docker', side: 'right', groundY: 170, delayMs: 200 },
        { type: 'docker', side: 'left', groundY: 206, delayMs: 650 },
        { type: 'artgoth', side: 'right', groundY: 190, delayMs: 1100 },
        { type: 'subcrawl', side: 'right', groundY: 218, delayMs: 2000 }
      ],
      bikers: [
        { kind: 'glasgow', side: 'left', groundY: 194, delayMs: 1500, dismountType: 'subcrawl' }
      ]
    }
  ],
  nextStageId: 'w1-3'
};

const W1_3: StageDef = {
  id: 'w1-3',
  worldIndex: 0,
  stageNumber: 'W1-3',
  title: 'CLYDE DOCKYARD',
  subtitle: 'FINNIESTON RIFT',
  length: 1280,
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
  worldClearAfter: 1,
  props: [
    { type: 'crate', x: 250, groundY: 158, drop: 'cone_bat' },
    { type: 'hazard_drum', x: 520, groundY: 196 },
    { type: 'crate', x: 940, groundY: 156, drop: 'haggis' },
    { type: 'barrel', x: 1140, groundY: 162, drop: 'irnbru' }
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
        { type: 'corner', side: 'right', groundY: 178, delayMs: 200 },
        { type: 'subcrawl', side: 'right', groundY: 210, delayMs: 650 },
        { type: 'artgoth', side: 'left', groundY: 186, delayMs: 1200 }
      ]
    },
    {
      id: 'w1-3-b',
      triggerX: 520,
      lockMinX: 480,
      lockMaxX: 800,
      spawns: [
        { type: 'docker', side: 'right', groundY: 172, delayMs: 200 },
        { type: 'artgoth', side: 'right', groundY: 210, delayMs: 700 }
      ],
      bikers: [
        { kind: 'glasgow', side: 'right', groundY: 190, delayMs: 1200, dismountType: 'corner' }
      ]
    },
    {
      id: 'w1-3-boss',
      triggerX: 910,
      lockMinX: 910,
      lockMaxX: 1230,
      isBossWave: true,
      bossBanner: 'BOSS: LORD CONEHEAD',
      spawns: [
        { type: 'conehead', side: 'right', groundY: 190, delayMs: 500, nameOverride: 'LORD CONEHEAD' }
      ],
      midReinforcements: [
        { type: 'corner', side: 'left', groundY: 168, delayMs: 200 },
        { type: 'subcrawl', side: 'right', groundY: 214, delayMs: 900 }
      ]
    }
  ],
  nextCutsceneId: 'berlin_intro'
};

// ======================== WORLD 2: BERLIN ========================
const W2_1: StageDef = {
  id: 'w2-1',
  worldIndex: 1,
  stageNumber: 'W2-1',
  title: 'KOTTI & SPATI NIGHT',
  subtitle: 'KREUZBERG BOULEVARD',
  length: 1740,
  walkMinY: 148,
  walkMaxY: 226,
  skylineKey: 'bg-berlin-skyline',
  midBgKey: 'bg-berlin-street',
  roadKey: 'road-berlin',
  music: 'berlin_street',
  bossMusic: 'boss',
  weather: 'berlin_night',
  timeLimit: 99,
  playable: true,
  props: [
    { type: 'sterni_crate', x: 260, groundY: 156, drop: 'club_mate' },
    { type: 'trash_bin', x: 520, groundY: 156, drop: 'cassette' },
    { type: 'hazard_drum', x: 760, groundY: 196 },
    { type: 'sterni_crate', x: 1020, groundY: 156, drop: 'doner' },
    { type: 'barrel', x: 1260, groundY: 164, drop: 'ubahn_baton' },
    { type: 'sterni_crate', x: 1520, groundY: 156, drop: 'irnbru' }
  ],
  pickups: [
    { type: 'vinyl', x: 400, groundY: 208 },
    { type: 'club_mate', x: 1120, groundY: 196 }
  ],
  waves: [
    {
      id: 'w2-1-a',
      triggerX: 160,
      lockMinX: 120,
      lockMaxX: 440,
      spawns: [
        { type: 'spati', side: 'right', groundY: 176, delayMs: 200 },
        { type: 'spati', side: 'right', groundY: 208, delayMs: 650 },
        { type: 'raver', side: 'left', groundY: 190, delayMs: 1400 }
      ]
    },
    {
      id: 'w2-1-b',
      triggerX: 560,
      lockMinX: 510,
      lockMaxX: 830,
      spawns: [
        { type: 'spati', side: 'right', groundY: 172, delayMs: 200 },
        { type: 'raver', side: 'left', groundY: 204, delayMs: 600 },
        { type: 'spati', side: 'right', groundY: 214, delayMs: 1600 }
      ],
      bikers: [
        { kind: 'berlin', side: 'right', groundY: 192, delayMs: 1400, dismountType: 'spati' }
      ]
    },
    {
      id: 'w2-1-c',
      triggerX: 980,
      lockMinX: 940,
      lockMaxX: 1260,
      spawns: [
        { type: 'raver', side: 'right', groundY: 174, delayMs: 200 },
        { type: 'docker', side: 'left', groundY: 206, delayMs: 600, nameOverride: 'S-BAHN TECH' },
        { type: 'spati', side: 'right', groundY: 212, delayMs: 1300 }
      ],
      bikers: [
        { kind: 'berlin', side: 'left', groundY: 186, delayMs: 1800, dismountType: 'raver' }
      ]
    },
    {
      id: 'w2-1-d',
      triggerX: 1390,
      lockMinX: 1390,
      lockMaxX: 1710,
      spawns: [
        { type: 'raver', side: 'right', groundY: 170, delayMs: 200 },
        { type: 'raver', side: 'left', groundY: 210, delayMs: 650 },
        { type: 'spati', side: 'right', groundY: 194, delayMs: 1100 },
        { type: 'spati', side: 'left', groundY: 174, delayMs: 2100 }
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
  length: 1760,
  walkMinY: 148,
  walkMaxY: 226,
  skylineKey: 'bg-berlin-skyline',
  midBgKey: 'bg-berlin-ubahn',
  roadKey: 'road-ubahn',
  music: 'berlin_club',
  bossMusic: 'boss',
  weather: 'ubahn_express',
  timeLimit: 99,
  playable: true,
  props: [
    { type: 'sterni_crate', x: 240, groundY: 156, drop: 'ubahn_baton' },
    { type: 'hazard_drum', x: 560, groundY: 194 },
    { type: 'barrel', x: 860, groundY: 162, drop: 'doner' },
    { type: 'hazard_drum', x: 1180, groundY: 188 },
    { type: 'sterni_crate', x: 1460, groundY: 156, drop: 'oneup' }
  ],
  pickups: [
    { type: 'kunai', x: 640, groundY: 204 },
    { type: 'doner', x: 1320, groundY: 196 }
  ],
  waves: [
    {
      id: 'w2-2-a',
      triggerX: 160,
      lockMinX: 120,
      lockMaxX: 440,
      spawns: [
        { type: 'raver', side: 'right', groundY: 174, delayMs: 200 },
        { type: 'raver', side: 'left', groundY: 206, delayMs: 700 },
        { type: 'spati', side: 'right', groundY: 212, delayMs: 1300 }
      ]
    },
    {
      id: 'w2-2-b',
      triggerX: 560,
      lockMinX: 510,
      lockMaxX: 830,
      spawns: [
        { type: 'artgoth', side: 'right', groundY: 176, delayMs: 200, nameOverride: 'DJ HEX' },
        { type: 'raver', side: 'left', groundY: 202, delayMs: 600 },
        { type: 'spati', side: 'right', groundY: 214, delayMs: 1400 }
      ],
      bikers: [
        { kind: 'berlin', side: 'right', groundY: 190, delayMs: 1600, dismountType: 'raver' }
      ]
    },
    {
      id: 'w2-2-c',
      triggerX: 980,
      lockMinX: 940,
      lockMaxX: 1260,
      spawns: [
        { type: 'raver', side: 'right', groundY: 170, delayMs: 200 },
        { type: 'raver', side: 'left', groundY: 206, delayMs: 600 },
        { type: 'artgoth', side: 'right', groundY: 192, delayMs: 1000, nameOverride: 'KLUB MAGE' }
      ],
      bikers: [
        { kind: 'berlin', side: 'left', groundY: 200, delayMs: 1700, dismountType: 'spati' }
      ]
    },
    {
      id: 'w2-2-d',
      triggerX: 1400,
      lockMinX: 1400,
      lockMaxX: 1720,
      spawns: [
        { type: 'docker', side: 'right', groundY: 178, delayMs: 200, nameOverride: 'SIGNALMAN' },
        { type: 'raver', side: 'left', groundY: 208, delayMs: 600 },
        { type: 'raver', side: 'right', groundY: 214, delayMs: 1400 },
        { type: 'spati', side: 'left', groundY: 172, delayMs: 2100 }
      ]
    }
  ],
  nextStageId: 'w2-3'
};

const W2_3: StageDef = {
  id: 'w2-3',
  worldIndex: 1,
  stageNumber: 'W2-3',
  title: 'CONCRETE CLUB',
  subtitle: 'THE VELVET ROPE',
  length: 1260,
  walkMinY: 148,
  walkMaxY: 226,
  skylineKey: 'bg-berlin-skyline',
  midBgKey: 'bg-berlin-club',
  roadKey: 'road-berlin',
  music: 'berlin_club',
  bossMusic: 'boss',
  weather: 'club_lights',
  timeLimit: 99,
  playable: true,
  preBossCutsceneId: 'berlin_boss_intro',
  worldClearAfter: 2,
  props: [
    { type: 'sterni_crate', x: 250, groundY: 158, drop: 'ubahn_baton' },
    { type: 'hazard_drum', x: 520, groundY: 194 },
    { type: 'sterni_crate', x: 960, groundY: 156, drop: 'doner' },
    { type: 'barrel', x: 1120, groundY: 164, drop: 'club_mate' }
  ],
  pickups: [
    { type: 'ubahn_baton', x: 920, groundY: 210 }
  ],
  waves: [
    {
      id: 'w2-3-a',
      triggerX: 160,
      lockMinX: 120,
      lockMaxX: 440,
      spawns: [
        { type: 'spati', side: 'right', groundY: 178, delayMs: 200 },
        { type: 'raver', side: 'right', groundY: 210, delayMs: 650 },
        { type: 'raver', side: 'left', groundY: 186, delayMs: 1250 }
      ]
    },
    {
      id: 'w2-3-b',
      triggerX: 520,
      lockMinX: 480,
      lockMaxX: 800,
      spawns: [
        { type: 'raver', side: 'right', groundY: 174, delayMs: 200 },
        { type: 'docker', side: 'left', groundY: 206, delayMs: 650, nameOverride: 'BOUNCER' }
      ],
      bikers: [
        { kind: 'berlin', side: 'right', groundY: 190, delayMs: 1200, dismountType: 'raver' }
      ]
    },
    {
      id: 'w2-3-boss',
      triggerX: 900,
      lockMinX: 900,
      lockMaxX: 1220,
      isBossWave: true,
      bossBanner: 'BOSS: SVEN!',
      spawns: [
        { type: 'sven', side: 'right', groundY: 190, delayMs: 500, nameOverride: 'SVEN' }
      ],
      midReinforcements: [
        { type: 'raver', side: 'left', groundY: 170, delayMs: 250 },
        { type: 'spati', side: 'right', groundY: 214, delayMs: 950 }
      ]
    }
  ],
  nextCutsceneId: 'fantasy_intro'
};

// ======================== WORLD 3: FANTASY REALM ========================
const W3_1: StageDef = {
  id: 'w3-1',
  worldIndex: 2,
  stageNumber: 'W3-1',
  title: 'EMERALD RUINS',
  subtitle: 'HYRULE MEADOW',
  length: 1740,
  walkMinY: 148,
  walkMaxY: 226,
  skylineKey: 'bg-fantasy-zelda',
  midBgKey: 'bg-fantasy-zelda',
  roadKey: 'road-zelda',
  music: 'fantasy_zelda',
  bossMusic: 'boss',
  weather: 'zelda_meadow',
  timeLimit: 99,
  playable: true,
  props: [
    { type: 'clay_pot', x: 240, groundY: 158, drop: 'hero_sword' },
    { type: 'clay_pot', x: 460, groundY: 156, drop: 'cassette' },
    { type: 'clay_pot', x: 740, groundY: 162, drop: 'haggis' },
    { type: 'crystal_pedestal', x: 1020, groundY: 162, drop: 'kunai' },
    { type: 'clay_pot', x: 1320, groundY: 156, drop: 'hero_sword' },
    { type: 'clay_pot', x: 1520, groundY: 156, drop: 'doner' }
  ],
  pickups: [
    { type: 'hero_sword', x: 320, groundY: 198 },
    { type: 'vinyl', x: 1180, groundY: 204 }
  ],
  waves: [
    {
      id: 'w3-1-a',
      triggerX: 160,
      lockMinX: 120,
      lockMaxX: 440,
      spawns: [
        { type: 'darknut', side: 'right', groundY: 176, delayMs: 250 },
        { type: 'blackmage', side: 'right', groundY: 210, delayMs: 750 }
      ]
    },
    {
      id: 'w3-1-b',
      triggerX: 560,
      lockMinX: 510,
      lockMaxX: 830,
      spawns: [
        { type: 'darknut', side: 'left', groundY: 174, delayMs: 200 },
        { type: 'blackmage', side: 'right', groundY: 206, delayMs: 650 }
      ],
      bikers: [
        { kind: 'fantasy', side: 'right', groundY: 190, delayMs: 1400, dismountType: 'darknut' }
      ]
    },
    {
      id: 'w3-1-c',
      triggerX: 980,
      lockMinX: 940,
      lockMaxX: 1260,
      spawns: [
        { type: 'darknut', side: 'right', groundY: 184, delayMs: 200 },
        { type: 'blackmage', side: 'left', groundY: 170, delayMs: 600 },
        { type: 'blackmage', side: 'right', groundY: 212, delayMs: 1300 }
      ],
      bikers: [
        { kind: 'fantasy', side: 'left', groundY: 196, delayMs: 1800, dismountType: 'blackmage' }
      ]
    },
    {
      id: 'w3-1-d',
      triggerX: 1390,
      lockMinX: 1390,
      lockMaxX: 1710,
      spawns: [
        { type: 'darknut', side: 'right', groundY: 170, delayMs: 200 },
        { type: 'darknut', side: 'left', groundY: 208, delayMs: 650 },
        { type: 'blackmage', side: 'right', groundY: 192, delayMs: 1200 }
      ]
    }
  ],
  nextStageId: 'w3-2'
};

const W3_2: StageDef = {
  id: 'w3-2',
  worldIndex: 2,
  stageNumber: 'W3-2',
  title: 'CRYSTAL AIRSHIP',
  subtitle: 'SKY DREADNOUGHT',
  length: 1740,
  walkMinY: 148,
  walkMaxY: 226,
  skylineKey: 'bg-fantasy-airship',
  midBgKey: 'bg-fantasy-airship',
  roadKey: 'road-airship',
  music: 'fantasy_airship',
  bossMusic: 'boss',
  weather: 'airship_clouds',
  timeLimit: 99,
  playable: true,
  props: [
    { type: 'crystal_pedestal', x: 260, groundY: 158, drop: 'buster_blade' },
    { type: 'hazard_drum', x: 580, groundY: 192 },
    { type: 'crate', x: 920, groundY: 162, drop: 'haggis' },
    { type: 'crystal_pedestal', x: 1240, groundY: 160, drop: 'buster_blade' },
    { type: 'clay_pot', x: 1480, groundY: 156, drop: 'oneup' }
  ],
  pickups: [
    { type: 'buster_blade', x: 360, groundY: 196 },
    { type: 'irnbru', x: 1120, groundY: 208 }
  ],
  waves: [
    {
      id: 'w3-2-a',
      triggerX: 160,
      lockMinX: 120,
      lockMaxX: 440,
      spawns: [
        { type: 'blackmage', side: 'right', groundY: 174, delayMs: 200 },
        { type: 'darknut', side: 'right', groundY: 208, delayMs: 650 },
        { type: 'blackmage', side: 'left', groundY: 190, delayMs: 1300 }
      ]
    },
    {
      id: 'w3-2-b',
      triggerX: 560,
      lockMinX: 510,
      lockMaxX: 830,
      spawns: [
        { type: 'darknut', side: 'left', groundY: 178, delayMs: 200 },
        { type: 'blackmage', side: 'right', groundY: 208, delayMs: 600 }
      ],
      bikers: [
        { kind: 'fantasy', side: 'right', groundY: 194, delayMs: 1500, dismountType: 'darknut' }
      ]
    },
    {
      id: 'w3-2-c',
      triggerX: 980,
      lockMinX: 940,
      lockMaxX: 1260,
      spawns: [
        { type: 'darknut', side: 'right', groundY: 172, delayMs: 200 },
        { type: 'darknut', side: 'left', groundY: 210, delayMs: 650 },
        { type: 'blackmage', side: 'right', groundY: 192, delayMs: 1200 },
        { type: 'blackmage', side: 'left', groundY: 170, delayMs: 2000 }
      ]
    },
    {
      id: 'w3-2-d',
      triggerX: 1390,
      lockMinX: 1390,
      lockMaxX: 1710,
      spawns: [
        { type: 'jock', side: 'right', groundY: 188, delayMs: 300, nameOverride: 'AIR CAPTAIN' },
        { type: 'blackmage', side: 'left', groundY: 170, delayMs: 1400 }
      ]
    }
  ],
  nextStageId: 'w3-3'
};

const W3_3: StageDef = {
  id: 'w3-3',
  worldIndex: 2,
  stageNumber: 'W3-3',
  title: 'RETCON SPIRE THRONE',
  subtitle: 'FINAL SHOWDOWN',
  length: 840,
  walkMinY: 148,
  walkMaxY: 226,
  skylineKey: 'bg-fantasy-throne',
  midBgKey: 'bg-fantasy-throne',
  roadKey: 'road-throne',
  music: 'final_boss',
  bossMusic: 'final_boss',
  weather: 'throne_storm',
  timeLimit: 99,
  playable: true,
  preBossCutsceneId: 'final_boss_intro',
  worldClearAfter: 3,
  props: [
    { type: 'crystal_pedestal', x: 220, groundY: 158, drop: 'hero_sword' },
    { type: 'clay_pot', x: 480, groundY: 156, drop: 'haggis' },
    { type: 'crystal_pedestal', x: 740, groundY: 158, drop: 'buster_blade' }
  ],
  pickups: [
    { type: 'doner', x: 600, groundY: 210 }
  ],
  waves: [
    {
      id: 'w3-3-guard',
      triggerX: 140,
      lockMinX: 100,
      lockMaxX: 420,
      spawns: [
        { type: 'darknut', side: 'right', groundY: 178, delayMs: 250 },
        { type: 'blackmage', side: 'right', groundY: 210, delayMs: 750 }
      ]
    },
    {
      id: 'w3-3-boss',
      triggerX: 490,
      lockMinX: 490,
      lockMaxX: 810,
      isBossWave: true,
      bossBanner: 'FINAL: J.K. SCOWLING',
      spawns: [
        { type: 'jk', side: 'right', groundY: 190, delayMs: 450, nameOverride: 'J.K. SCOWLING' }
      ],
      midReinforcements: [
        { type: 'darknut', side: 'left', groundY: 170, delayMs: 300 },
        { type: 'blackmage', side: 'right', groundY: 214, delayMs: 950 }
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
    mapX: 74,
    mapY: 118,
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
    mapX: 168,
    mapY: 122,
    themeColor: 0xf59e0b,
    description: 'KOTTI - U8 EXPRESS - CONCRETE CLUB',
    stages: [W2_1, W2_2, W2_3]
  },
  {
    id: 'fantasy',
    index: 2,
    name: 'FANTASY REALM',
    subtitle: 'WORLD 3 - FINAL ACT',
    playable: true,
    mapX: 266,
    mapY: 118,
    themeColor: 0xc084fc,
    description: 'RUINS - AIRSHIP - RETCON SPIRE',
    stages: [W3_1, W3_2, W3_3]
  }
];

export const ALL_STAGES: StageDef[] = WORLDS.flatMap((w) => w.stages);

export function getStageDef(stageId: string): StageDef {
  return ALL_STAGES.find((s) => s.id === stageId) ?? W1_1;
}
