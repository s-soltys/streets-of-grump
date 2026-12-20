/**
 * Multi-Batch Visual Pitch Registry (Studio-only, excluded from prod/standalone builds).
 *
 * Designed so future agents can easily resolve Batch 01 from a GitHub issue,
 * mark pitches as `productized`, and append `batch-02` (next 10-15 pitches)
 * without re-architecting Dev Studio.
 */

import type { VisualFlagKey } from '../systems/VisualFlags';

export type PitchCategory = 'combat' | 'readability' | 'atmosphere' | 'ui' | 'quirks';
export type PitchScale = 'S' | 'M' | 'L';
export type PitchStatus = 'proposed' | 'accepted' | 'rejected' | 'productized';
export type PitchDecision = 'undecided' | 'accept' | 'tweak' | 'reject';

export interface PitchVariantDef {
  id: string;
  label: string;
  shortLabel: string;
  description: string;
  recommended?: boolean;
}

export interface PitchAltLaunch {
  label: string;
  query: string;
}

export interface VisualPitchDef {
  id: string;
  batchId: string;
  flagKey: VisualFlagKey;
  title: string;
  tagline: string;
  category: PitchCategory;
  scale: PitchScale;
  status: PitchStatus;
  problemSolved: string;
  playtestTip: string;
  launchQuery: string;
  altLaunch?: PitchAltLaunch[];
  variants: readonly PitchVariantDef[];
  files: readonly string[];
  applyHint: string;
}

export interface PitchBatchDef {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  createdAt: string;
  status: 'active' | 'resolved';
  pitchIds: readonly string[];
}

export const PITCH_CATEGORY_LABELS: Readonly<Record<PitchCategory, string>> = {
  combat: 'Combat Feel',
  readability: 'Readability',
  atmosphere: 'Atmosphere',
  ui: 'UI & HUD',
  quirks: 'Quirks & Fixes'
};

export const PITCH_BATCHES: readonly PitchBatchDef[] = [
  {
    id: 'batch-01',
    number: 1,
    title: 'Batch 01: Combat Feel, Depth & Atmosphere',
    subtitle: '12 feature-flagged upgrades covering readability, juice, quirks, racing, and CRT finish.',
    createdAt: '2026-12-20',
    status: 'active',
    pitchIds: ['P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08', 'P09', 'P10', 'P11', 'P12']
  }
];

export const VISUAL_PITCHES: readonly VisualPitchDef[] = [
  {
    id: 'P01',
    batchId: 'batch-01',
    flagKey: 'popupBackdrop',
    title: 'Crisp Combat Popups & Damage Arcs',
    tagline: 'Readable score callouts and punchy crit arcs over busy neon streets.',
    category: 'readability',
    scale: 'S',
    status: 'proposed',
    problemSolved:
      'Flat single-pixel damage numbers and callouts can blend into wet cobbles, sparks, and streetlights. Adding drop shadows or compact dark pills with snappy pop-scale arcs makes every combo hit effortless to read.',
    playtestTip: 'Swing the Cone Bat into the opening enemies and watch damage numbers, +scores, and crit callouts pop.',
    launchQuery: 'stage=w1-1&hero=danny&weapon=cone_bat',
    variants: [
      {
        id: 'off',
        label: 'Current (Off)',
        shortLabel: 'OFF',
        description: 'Plain bitmap text drifting straight up with no backdrop or pop scale.'
      },
      {
        id: 'shadow_pop',
        label: 'Shadow Pop Arc',
        shortLabel: 'A: Shadow',
        description: 'Crisp 1px dark drop shadow, Back.easeOut pop scale, and gentle parabolic drift.',
        recommended: true
      },
      {
        id: 'arcade_pill',
        label: 'Arcade Pill Tag',
        shortLabel: 'B: Pill',
        description: 'Dark bordered pill backing with left accent stripe behind popups and crit numbers.'
      }
    ],
    files: ['src/systems/StagePopups.ts', 'src/systems/CombatSystem.ts'],
    applyHint: 'Promote chosen popupBackdrop branch directly in StagePopups.show() and CombatSystem.showDamageNumber().'
  },
  {
    id: 'P02',
    batchId: 'batch-01',
    flagKey: 'hpTrailAndGray',
    title: 'HUD Trailing Damage Chip & Gray-Health Bar',
    tagline: 'Fighting-game chip drain plus visible recoverable bench HP.',
    category: 'ui',
    scale: 'M',
    status: 'proposed',
    problemSolved:
      'HP bars currently snap instantly on damage and hide the recoverable gray-health pool that regenerates on the bench. Delayed drain trails and a clear regen slice reward smart tag-swapping.',
    playtestTip: 'Starts at 68% HP with 22% recoverable regen (active + bench). Hit the boss or take a hit to see trailing drain.',
    launchQuery: 'stage=w2-3&boss=1&hero=danny&demoHp=68&demoRegen=22',
    altLaunch: [{ label: 'W1-1 STREET', query: 'stage=w1-1&hero=danny&demoHp=70&demoRegen=24' }],
    variants: [
      {
        id: 'off',
        label: 'Current (Off)',
        shortLabel: 'OFF',
        description: 'Instant HP snap with no delayed drain bar and no recoverable regen indicator.'
      },
      {
        id: 'classic_chip',
        label: 'Classic Chip & Silver',
        shortLabel: 'A: Classic',
        description: 'Crimson/cream trailing drain after 180ms hold plus clean silver recoverable health slice.',
        recommended: true
      },
      {
        id: 'pulse_glow',
        label: 'Pulse Glow & Ticks',
        shortLabel: 'B: Glow',
        description: 'Hot-white fast drain trail, 25% bar divider notches, and pulsing cyan/green regen bar.'
      }
    ],
    files: ['src/scenes/HudScene.ts'],
    applyHint: 'Keep chosen trail hold/drain colors and gray-health rendering unconditionally in HudScene.'
  },
  {
    id: 'P03',
    batchId: 'batch-01',
    flagKey: 'laneDepthGuide',
    title: '2.5D Belt-Depth Alignment Cue',
    tagline: 'Instant visual confirmation when your fists line up with an enemy lane.',
    category: 'readability',
    scale: 'M',
    status: 'proposed',
    problemSolved:
      'A classic beat-em-up frustration is whiffing a punch 4 pixels off-axis on the Z/Y floor plane. A subtle shadow lock or tactical depth tick cue shows alignment without changing hitboxes.',
    playtestTip: 'Walk up and down across enemies in W1-1 and watch the floor markers lock on when you are in strike depth.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      {
        id: 'off',
        label: 'Current (Off)',
        shortLabel: 'OFF',
        description: 'Unmarked floor plane; players judge depth strictly by shadow overlap.'
      },
      {
        id: 'shadow_lock',
        label: 'Shadow Lock Ring',
        shortLabel: 'A: Lock',
        description: 'Pulsing hero-colored alignment ellipse and side ticks around aligned enemy shadows.',
        recommended: true
      },
      {
        id: 'tactical_ticks',
        label: 'Tactical Lane Ticks',
        shortLabel: 'B: Ticks',
        description: 'Subtle horizontal depth dashes from your hero plus angled corner brackets on aligned foes.'
      }
    ],
    files: ['src/scenes/StageScene.ts'],
    applyHint: 'Promote chosen updateLaneDepthGuide() branch in StageScene without altering combat hitboxes.'
  },
  {
    id: 'P04',
    batchId: 'batch-01',
    flagKey: 'hitImpactJuice',
    title: 'Heavy Hit Directional Burst & KO Drama',
    tagline: 'Manga sunbursts, double shockwaves, and kinetic speedlines on finishers.',
    category: 'combat',
    scale: 'M',
    status: 'proposed',
    problemSolved:
      'Heavy Buster Blade cleaves, armor breaks, and final KOs deserve an unmistakable visual exclamation mark. Directional comic bursts or anime border speedlines sell weight immediately.',
    playtestTip: 'Swing Arin\'s Buster Blade through the first wave and finish an enemy to inspect heavy hits and KO framing.',
    launchQuery: 'stage=w1-1&hero=arin&weapon=buster_blade',
    altLaunch: [{ label: 'W2-3 BOSS', query: 'stage=w2-3&boss=1&hero=arin&weapon=buster_blade' }],
    variants: [
      {
        id: 'off',
        label: 'Current (Off)',
        shortLabel: 'OFF',
        description: 'Standard hit sprite animation and small spark lines.'
      },
      {
        id: 'comic_burst',
        label: 'Comic Starburst + KO Plate',
        shortLabel: 'A: Burst',
        description: 'Biased radial manga spike burst on heavy hits plus dramatic flash plate and rays on final KO.',
        recommended: true
      },
      {
        id: 'speedlines_flash',
        label: 'Kinetic Speedlines',
        shortLabel: 'B: Speedlines',
        description: 'Double concentric shockwave ring plus rushing white/gold screen-edge speedlines on finishers.'
      }
    ],
    files: ['src/systems/CombatSystem.ts', 'src/scenes/StageScene.ts'],
    applyHint: 'Keep chosen spawnImpactBurst() and spawnKoDramaFrame() variant permanently.'
  },
  {
    id: 'P05',
    batchId: 'batch-01',
    flagKey: 'squashStretch',
    title: 'Kinetic Squash-and-Stretch',
    tagline: 'Snappy elastic bounce on jumps, landings, finishers, and hit recoil.',
    category: 'combat',
    scale: 'S',
    status: 'proposed',
    problemSolved:
      'Pixel sprites can feel rigid during takeoff, landing, and heavy knockback. Lightweight 100ms scale elasticity breathes classic 16-bit/modern indie spring into both heroes and enemies.',
    playtestTip: 'Jump repeatedly, throw a 3-hit combo finisher, and knock enemies down to feel the bounce.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      {
        id: 'off',
        label: 'Current (Off)',
        shortLabel: 'OFF',
        description: 'Rigid 1:1 sprite scale across jump, landing, and impact frames.'
      },
      {
        id: 'subtle_arcade',
        label: 'Subtle Arcade (1.0x)',
        shortLabel: 'A: Subtle',
        description: 'Tight 8-15% elastic squash/stretch that preserves crisp pixel proportions.',
        recommended: true
      },
      {
        id: 'expressive_cartoon',
        label: 'Expressive Cartoon (1.6x)',
        shortLabel: 'B: Bouncy',
        description: 'Exaggerated elastic exaggeration on leaps, slams, and comic hit recoil.'
      }
    ],
    files: ['src/entities/Fighter.ts', 'src/entities/Enemy.ts'],
    applyHint: 'Inline chosen amp multiplier inside Fighter.triggerSquash() and Enemy.triggerSquash().'
  },
  {
    id: 'P06',
    batchId: 'batch-01',
    flagKey: 'telegraphClarity',
    title: 'Enhanced Boss & Charge Lane Telegraphs',
    tagline: 'Marching chevron charge lanes, filling slam rings, and radial windup arcs.',
    category: 'readability',
    scale: 'M',
    status: 'proposed',
    problemSolved:
      'Fast boss dashes and slams give short reaction windows. Showing the exact charge corridor with marching chevrons or a circular windup countdown arc makes dodging feel fair and heroic.',
    playtestTip: 'Bait Baki and Yujiro in the Fight Dome and wait for their dash/slam windups to see the telegraphs.',
    launchQuery: 'stage=w2-3&boss=1&hero=brian',
    altLaunch: [{ label: 'W1-3 CONEHEAD', query: 'stage=w1-3&boss=1&hero=danny' }],
    variants: [
      {
        id: 'off',
        label: 'Current (Off)',
        shortLabel: 'OFF',
        description: 'Small 4-point star glint and static-size slam ellipse.'
      },
      {
        id: 'chevron_lane',
        label: 'Chevron Charge Lane',
        shortLabel: 'A: Chevrons',
        description: 'Dark-rimmed flash glint, animated marching chevron rush corridor, and filling slam ellipse.',
        recommended: true
      },
      {
        id: 'rim_beacon',
        label: 'Radial Timer + Brackets',
        shortLabel: 'B: Beacon',
        description: 'Circular countdown arc around the telegraph star plus corner ground danger brackets.'
      }
    ],
    files: ['src/entities/Enemy.ts'],
    applyHint: 'Promote chosen updateTelegraphGlint() mode in Enemy.ts and remove the unused branch.'
  },
  {
    id: 'P07',
    batchId: 'batch-01',
    flagKey: 'weaponAndPickupGlow',
    title: 'Floor Weapon Beacons & Multi-Ribbon Trails',
    tagline: 'Easy-to-spot dropped gear plus richer crescent slash ribbons.',
    category: 'quirks',
    scale: 'M',
    status: 'proposed',
    problemSolved:
      'Small weapons and pickups can vanish visually behind dark cobbles and shadows, and quick sword swings leave only a single thin crescent. Floor beacons and layered trails solve both quirks cleanly.',
    playtestTip: 'Swing the Hero Sword, press throw/drop or break a prop, and compare pickup visibility on the street.',
    launchQuery: 'stage=w1-1&hero=danny&weapon=hero_sword',
    variants: [
      {
        id: 'off',
        label: 'Current (Off)',
        shortLabel: 'OFF',
        description: 'Periodic 1-frame white glint on pickups and single-ribbon swing arc.'
      },
      {
        id: 'beacon_ribbon',
        label: 'Floor Beacon + Spark Ribbon',
        shortLabel: 'A: Beacon',
        description: 'Double concentric floor ring, floating marker triangle, and glowing dual-ribbon slashes with tip sparks.',
        recommended: true
      },
      {
        id: 'pillar_flare',
        label: 'Loot Light Pillar + 3-Echo Fan',
        shortLabel: 'B: Pillar',
        description: 'RPG-style vertical light shaft behind floor weapons/1UPs plus thicker white rim and 3rd weapon echo.'
      }
    ],
    files: ['src/entities/Pickup.ts', 'src/entities/Fighter.ts'],
    applyHint: 'Keep chosen pickup glow in Pickup.update() and slash/echo boost in Fighter.ts.'
  },
  {
    id: 'P08',
    batchId: 'batch-01',
    flagKey: 'lowHpDangerHud',
    title: 'Low-HP Danger Pulse & Fighter Alert',
    tagline: 'Peripheral warning before you get knocked out, nudging timely tag-swaps.',
    category: 'ui',
    scale: 'S',
    status: 'proposed',
    problemSolved:
      'During intense crowds it is easy to miss your HP dipping below 30% until a KO forces a swap. A gentle heartbeat edge vignette or portrait danger rim with sweat droplets alerts players immediately.',
    playtestTip: 'Starts at 24% HP so the danger alert is active immediately. Press Q to swap to a healthy teammate.',
    launchQuery: 'stage=w1-1&hero=danny&demoHp=24',
    variants: [
      {
        id: 'off',
        label: 'Current (Off)',
        shortLabel: 'OFF',
        description: 'Only the top HP bar turns red below 30%.'
      },
      {
        id: 'edge_pulse',
        label: 'Edge Heartbeat + Swap Nudge',
        shortLabel: 'A: Edge Pulse',
        description: 'Soft pulsing crimson periphery vignette plus flashing gold SWAP label nudge.',
        recommended: true
      },
      {
        id: 'fighter_alert',
        label: 'Portrait Rim + Sweat Drops',
        shortLabel: 'B: Fighter Alert',
        description: 'Pulsing red HUD portrait frame, player-side corner glow (2P friendly), and animated brow sweat drops.'
      }
    ],
    files: ['src/scenes/HudScene.ts', 'src/scenes/StageScene.ts'],
    applyHint: 'Promote chosen lowHpDangerHud mode in HudScene.applySnapshot() (and sweat droplets if fighter_alert).'
  },
  {
    id: 'P09',
    batchId: 'batch-01',
    flagKey: 'worldAtmosphereGrade',
    title: 'World-Tuned Cinematic Lighting & Grade',
    tagline: 'Distinct horizon mist, color wash, and neon road bounce per realm.',
    category: 'atmosphere',
    scale: 'L',
    status: 'proposed',
    problemSolved:
      'Glasgow, Berlin, and the Fantasy Realm share sharp neutral sprite-on-road contrast. A lightweight translucent horizon mist, upper tint wash, and bottom rim bounce unify midground facades with the street.',
    playtestTip: 'Try Berlin night street first, then click the Glasgow and Fantasy buttons to see each realm\'s custom grade.',
    launchQuery: 'stage=w2-1&hero=brian',
    altLaunch: [
      { label: 'W1-1 GLASGOW', query: 'stage=w1-1&hero=danny' },
      { label: 'W3-1 FANTASY', query: 'stage=w3-1&hero=danny' }
    ],
    variants: [
      {
        id: 'off',
        label: 'Current (Off)',
        shortLabel: 'OFF',
        description: 'Raw ungraded parallax layers with standard weather particles only.'
      },
      {
        id: 'cinematic_wash',
        label: 'Cinematic Wash',
        shortLabel: 'A: Wash',
        description: 'Subtle world-matched sky wash, horizon separation mist, and soft animated road bounce glow.',
        recommended: true
      },
      {
        id: 'arcade_noir',
        label: 'Arcade Noir Vignette',
        shortLabel: 'B: Noir',
        description: 'Deep periphery shadow frame with punchier atmospheric tint and vivid road reflection rim.'
      }
    ],
    files: ['src/systems/StageParallaxRenderer.ts'],
    applyHint: 'Bake chosen grade alphas into StageParallaxRenderer.buildGradeOverlays() and remove the flag subscription.'
  },
  {
    id: 'P10',
    batchId: 'batch-01',
    flagKey: 'heroPresenceAndShadows',
    title: 'Grounded Foot Pedestal & Swap Warp',
    tagline: 'Better Ninja Brian legibility on dark streets plus stylized Q-swap exits.',
    category: 'quirks',
    scale: 'M',
    status: 'proposed',
    problemSolved:
      'Dark-clad Ninja Brian can blend into wet Berlin asphalt, and pressing Q for tag-swap swaps textures abruptly. A dual-tone pedestal with a facing chevron and warp beam/smoke makes both crisp.',
    playtestTip: 'Walk around on dark Berlin asphalt with Brian, then press Q (or LB) repeatedly to test the tag-swap transition.',
    launchQuery: 'stage=w2-1&hero=brian',
    variants: [
      {
        id: 'off',
        label: 'Current (Off)',
        shortLabel: 'OFF',
        description: 'Thin 1px locator oval and instant sprite swap on Q.'
      },
      {
        id: 'arcade_halo',
        label: 'Arcade Halo + Warp Beam',
        shortLabel: 'A: Halo',
        description: 'Two-tone glowing P1/P2 pedestal, front facing chevron, tinted outgoing ghost, and vertical swap light beam.',
        recommended: true
      },
      {
        id: 'minimal_rim',
        label: 'Minimal Rim + Puff Ring',
        shortLabel: 'B: Minimal',
        description: 'Dark shadow contrast ring, crisp subtle toe chevron, and 6-particle accent smoke puff on swap.'
      }
    ],
    files: ['src/entities/Fighter.ts'],
    applyHint: 'Promote chosen pedestal & swapTo FX variant in Fighter.ts and drop the unused locator branch.'
  },
  {
    id: 'P11',
    batchId: 'batch-01',
    flagKey: 'raceSpeedJuice',
    title: 'Race Mode Lane Glow & Turbo Juice',
    tagline: 'Instant lane readability and blazing speed FX for W2-R and W3-R.',
    category: 'atmosphere',
    scale: 'L',
    status: 'proposed',
    problemSolved:
      'At high speed on Rift Highway and Spire Ascent, spotting exact lane alignment with gates and obstacles matters. Adding a translucent active-lane rail plus Turbo ghosts or plasma exhaust makes racing feel electric.',
    playtestTip: 'Weave across lanes and trigger Turbo/Vault on W2-R, then click W3-R SPIRE to test vertical ascent too.',
    launchQuery: 'stage=w2-r&hero=danny',
    altLaunch: [{ label: 'W3-R SPIRE', query: 'stage=w3-r&hero=danny' }],
    variants: [
      {
        id: 'off',
        label: 'Current (Off)',
        shortLabel: 'OFF',
        description: 'Standard road scrolling and edge speedlines without lane highlight.'
      },
      {
        id: 'hyper_drift',
        label: 'Hyper Drift Lanes + Ghosts',
        shortLabel: 'A: Drift',
        description: 'Hero-tinted active lane highlight, velocity streaks scaling with speed, and Turbo afterimage ghosts.',
        recommended: true
      },
      {
        id: 'synthwave_pulse',
        label: 'Synthwave Pulse + Plasma',
        shortLabel: 'B: Synth',
        description: 'Beat-synced pulsing neon lane rails and twin cyan/magenta tapered exhaust ribbons.'
      }
    ],
    files: ['src/scenes/HorizontalRaceScene.ts', 'src/scenes/VerticalRaceScene.ts'],
    applyHint: 'Keep chosen updateRaceSpeedJuice() variant in both HorizontalRaceScene and VerticalRaceScene.'
  },
  {
    id: 'P12',
    batchId: 'batch-01',
    flagKey: 'crtDisplayFinish',
    title: 'CRT & Modern-Retro Display Presets',
    tagline: 'Three curated tube finishes: PVM Aperture, Clean Bloom, and 90s Cabinet.',
    category: 'atmosphere',
    scale: 'S',
    status: 'proposed',
    problemSolved:
      'A single generic scanline overlay either looks too dark or too plain depending on taste. Let players enjoy crisp Sony PVM lines, vibrant scanline-free bloom, or authentic warm 90s arcade glass.',
    playtestTip: 'Switch freely between all 4 options while standing in Glasgow or Berlin to compare sharpness and warmth.',
    launchQuery: 'stage=w1-1&hero=danny',
    altLaunch: [
      { label: 'W2-1 BERLIN', query: 'stage=w2-1&hero=brian' },
      { label: 'TITLE SCREEN', query: 'scene=TitleScene' }
    ],
    variants: [
      {
        id: 'off',
        label: 'Current (Off)',
        shortLabel: 'OFF',
        description: 'Default 4px scanline overlay and 1.008 WebGL barrel curvature.'
      },
      {
        id: 'pvm_aperture',
        label: 'PVM Aperture Grille',
        shortLabel: 'A: PVM',
        description: 'Ultra-fine 2px RGB aperture lines, gentle brightness, and 1.012 subtle curvature.',
        recommended: true
      },
      {
        id: 'clean_bloom',
        label: 'Clean Modern Bloom',
        shortLabel: 'B: Bloom',
        description: 'Scanline-free flat crisp pixels with gentle center lift, +4% contrast, and +8% saturation.'
      },
      {
        id: 'arcade_cabinet_90s',
        label: '90s Arcade Cabinet',
        shortLabel: 'C: 90s CRT',
        description: 'Deep 3px shadow-mask scanlines, curved 1.022 glass feel, and warm corner sheen.'
      }
    ],
    files: ['src/styles/main.css', 'src/systems/CabinetControls.ts', 'src/systems/CameraEffects.ts'],
    applyHint: 'Set chosen preset as default in main.css & CameraEffects.ts (or promote to SettingsStore selector).'
  }
];

export function getPitchesForBatch(batchId: string): VisualPitchDef[] {
  return VISUAL_PITCHES.filter((p) => p.batchId === batchId);
}

export function getPitchById(id: string): VisualPitchDef | undefined {
  return VISUAL_PITCHES.find((p) => p.id === id);
}
