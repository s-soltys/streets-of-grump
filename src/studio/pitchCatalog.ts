/**
 * Multi-Batch Visual Pitch Registry (Studio-only, excluded from prod/standalone builds).
 *
 * Batch 01 (P01-P12) is resolved & archived in RESOLVED_PITCHES.
 * Batch 02 (P13-P24) is active behind VisualFlags: animation craft, background/stage
 * pacing, and bold almost-new visual/gameplay features aligned with user taste.
 */

import type { VisualFlagKey } from '../systems/VisualFlags';

export type PitchCategory =
  | 'animation'
  | 'backgrounds'
  | 'features'
  | 'combat'
  | 'readability'
  | 'atmosphere'
  | 'ui'
  | 'quirks';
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

export interface ResolvedPitchRecord {
  id: string;
  batchId: string;
  flagKey: string;
  title: string;
  outcome: 'productized' | 'rejected';
  variant: string;
  note: string;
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
  animation: 'Animation Craft',
  backgrounds: 'Backgrounds & Pacing',
  features: 'New Features',
  combat: 'Combat Feel',
  readability: 'Readability',
  atmosphere: 'Atmosphere',
  ui: 'UI & HUD',
  quirks: 'Quirks & Fixes'
};

export const PITCH_BATCHES: readonly PitchBatchDef[] = [
  {
    id: 'batch-02',
    number: 2,
    title: 'Batch 02: Animation Craft, Backgrounds & New Features',
    subtitle: '12 zero-bloat upgrades covering living animation, stage pacing, parallax life, reflections, debris, spotlight & tag choreography.',
    createdAt: '2026-12-20',
    status: 'active',
    pitchIds: ['P13', 'P14', 'P15', 'P16', 'P17', 'P18', 'P19', 'P20', 'P21', 'P22', 'P23', 'P24']
  },
  {
    id: 'batch-01',
    number: 1,
    title: 'Batch 01: Combat Feel, Depth & Atmosphere (Resolved)',
    subtitle: 'Archived: 8 productized (incl. P04/P05/P08/P12 refinements) · 4 rejected & stripped.',
    createdAt: '2026-12-20',
    status: 'resolved',
    pitchIds: ['P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08', 'P09', 'P10', 'P11', 'P12']
  }
];

export const RESOLVED_PITCHES: readonly ResolvedPitchRecord[] = [
  {
    id: 'P01',
    batchId: 'batch-01',
    flagKey: 'popupBackdrop',
    title: 'Crisp Combat Popups & Damage Arcs',
    outcome: 'productized',
    variant: 'shadow_pop',
    note: 'Promoted crisp 1px dark drop shadow + parabolic drift.'
  },
  {
    id: 'P02',
    batchId: 'batch-01',
    flagKey: 'hpTrailAndGray',
    title: 'HUD Trailing Damage Chip & Gray-Health Bar',
    outcome: 'productized',
    variant: 'classic_chip',
    note: 'Promoted 180ms hold, crimson/cream drain & silver bench regen.'
  },
  {
    id: 'P03',
    batchId: 'batch-01',
    flagKey: 'laneDepthGuide',
    title: '2.5D Belt-Depth Alignment Cue',
    outcome: 'rejected',
    variant: 'off',
    note: 'Stripped — no extra floor UI overload.'
  },
  {
    id: 'P04',
    batchId: 'batch-01',
    flagKey: 'hitImpactJuice',
    title: 'Heavy Hit Directional Burst & KO Drama',
    outcome: 'productized',
    variant: 'comic_burst (pixel UI aligned)',
    note: 'Refined to pixel-snapped #05060e cross-flare + sleek letterbox KO bars.'
  },
  {
    id: 'P05',
    batchId: 'batch-01',
    flagKey: 'squashStretch',
    title: 'Kinetic Squash-and-Stretch',
    outcome: 'productized',
    variant: 'subtle_arcade (very subtle)',
    note: 'Dialed down to ~4-6% max elasticity (amp 0.45).'
  },
  {
    id: 'P06',
    batchId: 'batch-01',
    flagKey: 'telegraphClarity',
    title: 'Enhanced Boss & Charge Lane Telegraphs',
    outcome: 'rejected',
    variant: 'off',
    note: 'Stripped — clean 4-point glint preserved without UI clutter.'
  },
  {
    id: 'P07',
    batchId: 'batch-01',
    flagKey: 'weaponAndPickupGlow',
    title: 'Floor Weapon Beacons & Multi-Ribbon Trails',
    outcome: 'productized',
    variant: 'beacon_ribbon',
    note: 'Promoted floor ring beacons + glowing ribbon tip sparks.'
  },
  {
    id: 'P08',
    batchId: 'batch-01',
    flagKey: 'lowHpDangerHud',
    title: 'Low-HP Danger Pulse & Fighter Alert',
    outcome: 'productized',
    variant: 'edge_pulse (more subtle)',
    note: 'Slimmer 10px/6px strips, calmer low opacity & gentle SWAP nudge.'
  },
  {
    id: 'P09',
    batchId: 'batch-01',
    flagKey: 'worldAtmosphereGrade',
    title: 'World-Tuned Cinematic Lighting & Grade',
    outcome: 'rejected',
    variant: 'off',
    note: 'Stripped — replaced by progressive stageJourneyShift pitch in Batch 02.'
  },
  {
    id: 'P10',
    batchId: 'batch-01',
    flagKey: 'heroPresenceAndShadows',
    title: 'Grounded Foot Pedestal & Swap Warp',
    outcome: 'productized',
    variant: 'minimal_rim',
    note: 'Promoted dark contrast ring, subtle toe chevron & 6-puff swap burst.'
  },
  {
    id: 'P11',
    batchId: 'batch-01',
    flagKey: 'raceSpeedJuice',
    title: 'Race Mode Lane Glow & Turbo Juice',
    outcome: 'rejected',
    variant: 'off',
    note: 'Stripped cleanly from both race scenes.'
  },
  {
    id: 'P12',
    batchId: 'batch-01',
    flagKey: 'crtDisplayFinish',
    title: 'CRT & Modern-Retro Display Presets',
    outcome: 'productized',
    variant: 'clean_bloom (enhanced)',
    note: 'Flat crisp pixels + Phaser 4 WebGL bright-pass Bloom + luminous CSS glow.'
  }
];

export const VISUAL_PITCHES: readonly VisualPitchDef[] = [
  {
    id: 'P13',
    batchId: 'batch-02',
    flagKey: 'livingIdleBreathing',
    title: 'Living Idles, Weapon Sway & Turnaround Skid',
    tagline: 'Breathes life into stationary fighters, enemies, and held weapon stances.',
    category: 'animation',
    scale: 'S',
    status: 'proposed',
    problemSolved:
      'V3 weapon idle stances (f56-f58) use single-frame holds, and idle enemies can sit rigidly between walks. Gentle breathing motion, 1-2px weapon sway, and quick turnaround dust keep sprites feeling alive with zero extra UI.',
    playtestTip: 'Stand still with a sword or gun equipped, then run left and right quickly to catch the turnaround skid dust.',
    launchQuery: 'stage=w1-1&hero=danny&weapon=hero_sword',
    altLaunch: [
      { label: 'ARIN HEAVY', query: 'stage=w1-1&hero=arin&weapon=buster_blade' },
      { label: 'BRIAN GUN', query: 'stage=w2-1&hero=brian&weapon=synth_blaster' }
    ],
    variants: [
      {
        id: 'off',
        label: 'Current (Off)',
        shortLabel: 'OFF',
        description: 'Static single-frame weapon idle stances and unscaled enemy idle frames.'
      },
      {
        id: 'subtle_breath',
        label: 'Subtle Breath',
        shortLabel: 'A: Subtle',
        description: 'Gentle 1.6% breathing lift, 1px weapon sway on f56-f58, and turnaround skid dust.',
        recommended: true
      },
      {
        id: 'combat_bounce',
        label: 'Arcade Combat Bounce',
        shortLabel: 'B: Bounce',
        description: 'Rhythmic 2.8% fighting-game stance bounce and 2px weapon sway.'
      }
    ],
    files: ['src/entities/Fighter.ts', 'src/entities/Enemy.ts'],
    applyHint: 'Keep chosen breathing amplitude/rate and turnaround skid dust unconditionally.'
  },
  {
    id: 'P14',
    batchId: 'batch-02',
    flagKey: 'knockdownTumbleArc',
    title: 'Knockdown Pitch Arc, Skid Dust & Get-Up Rise',
    tagline: 'Airborne launch pitch/tumble and crisp push-up recovery instead of flat frames.',
    category: 'animation',
    scale: 'S',
    status: 'proposed',
    problemSolved:
      'Launched fighters and enemies currently stay frozen upright/flat on a single frame across the whole parabolic arc. Subtle velocity pitch, bounce skid puffs, and a snappy push-up ease make knockdowns feel tactile.',
    playtestTip: 'Finish a 3-hit combo or throw an enemy in W1-1 and watch the airborne launch arc, bounce dust, and get-up ease.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      {
        id: 'off',
        label: 'Current (Off)',
        shortLabel: 'OFF',
        description: 'Single upright/flat knockdown frame throughout launch, bounce, and recovery.'
      },
      {
        id: 'arc_rise',
        label: 'Velocity Pitch + Get-Up',
        shortLabel: 'A: Pitch Arc',
        description: 'Smooth vz-driven tilt (-28 to +24 deg), bounce skid dust, and 160ms push-up rise.',
        recommended: true
      },
      {
        id: 'acrobatic_tumble',
        label: 'Acrobatic Tumble Spin',
        shortLabel: 'B: Tumble',
        description: 'Full mid-air rotation during high launches, settling flat on bounce with skid dust.'
      }
    ],
    files: ['src/entities/Enemy.ts', 'src/entities/Fighter.ts'],
    applyHint: 'Promote chosen pitch/tumble logic in Enemy.syncVisuals() and Fighter.updateVisuals().'
  },
  {
    id: 'P15',
    batchId: 'batch-02',
    flagKey: 'comboMomentumGhosts',
    title: 'Finisher & Blitz Momentum Afterimages',
    tagline: 'Clean hero-accent sprite ghosts during heavy swings, blitzes, and specials.',
    category: 'animation',
    scale: 'S',
    status: 'proposed',
    problemSolved:
      'Only dodge rolls currently leave motion ghosts. Adding restrained hero-colored afterimages on combo finishers, weapon blitzes, and specials makes fast animation arcs read sharply without cluttering the screen.',
    playtestTip: 'Double-tap forward to Sprint/Blitz, chain a 3-hit finisher, or swing the Buster Blade to see the trails.',
    launchQuery: 'stage=w1-1&hero=brian&weapon=buster_blade',
    altLaunch: [{ label: 'DANNY UNARMED', query: 'stage=w1-1&hero=danny' }],
    variants: [
      {
        id: 'off',
        label: 'Current (Off)',
        shortLabel: 'OFF',
        description: 'Motion ghosts appear only during dodge rolls.'
      },
      {
        id: 'finisher_echo',
        label: 'Finisher & Special Echo',
        shortLabel: 'A: Echo',
        description: 'Tinted afterimage trails on finishers, blitzes, heavy weapon swings, and specials.',
        recommended: true
      },
      {
        id: 'hyper_trail',
        label: 'Hyper Sprint Trail',
        shortLabel: 'B: Hyper',
        description: 'Adds sprint & back-attack afterimages plus crisp 14x1 wind-streak dashes.'
      }
    ],
    files: ['src/entities/Fighter.ts'],
    applyHint: 'Inline chosen momentum ghost states inside Fighter.updateVisuals().'
  },
  {
    id: 'P16',
    batchId: 'batch-02',
    flagKey: 'bossPhaseAura',
    title: 'Boss Phase-Shift Energy Aura',
    tagline: 'Subtle ground energy rings and rising embers when bosses enter Phase 2/3.',
    category: 'animation',
    scale: 'M',
    status: 'proposed',
    problemSolved:
      'Bosses escalate speed and armor as HP drops, yet look almost identical to Phase 1. A subtle tier-up shockwave ring and rising themed embers (crimson Yujiro, violet J.K., cyan Sven) telegraph escalation diegetically.',
    playtestTip: 'Drop Baki or Conehead below 66% HP to trigger the Phase 2 shockwave ring and rising embers.',
    launchQuery: 'stage=w2-3&boss=1&hero=arin&weapon=buster_blade',
    altLaunch: [
      { label: 'W1-3 CONEHEAD', query: 'stage=w1-3&boss=1&hero=danny' },
      { label: 'W3-3 J.K.', query: 'stage=w3-3&boss=1&hero=brian' }
    ],
    variants: [
      {
        id: 'off',
        label: 'Current (Off)',
        shortLabel: 'OFF',
        description: 'Bosses show identical visuals across all HP phases.'
      },
      {
        id: 'ember_aura',
        label: 'Ember Aura + Ring',
        shortLabel: 'A: Ember',
        description: 'Tier-up shockwave ring plus pulsing ground halo and rising pixel embers in Phase 2/3.',
        recommended: true
      },
      {
        id: 'wrath_overdrive',
        label: 'Wrath Overdrive',
        shortLabel: 'B: Overdrive',
        description: 'Faster ember cadence and subtle periodic silhouette pulse during enraged phases.'
      }
    ],
    files: ['src/entities/Enemy.ts'],
    applyHint: 'Keep chosen updateBossPhaseAura() branch unconditionally for bosses.'
  },
  {
    id: 'P17',
    batchId: 'batch-02',
    flagKey: 'stageJourneyShift',
    title: 'Progressive District Mood & Sky Shift',
    tagline: 'Subtle color-journey progression from opening street to boss climax.',
    category: 'backgrounds',
    scale: 'M',
    status: 'proposed',
    problemSolved:
      'Every 3820px stage currently loops the exact same sky, skyline, and facade palette from start to finish. Smoothly shifting ambient sky/midground mood across the walk makes each district feel like a real journey.',
    playtestTip: 'Walk right across W1-1 or W2-1 (or pair with P18 Compact Pacing) to watch the sky and buildings warm into climax tones.',
    launchQuery: 'stage=w1-1&hero=danny',
    altLaunch: [
      { label: 'W2-1 BERLIN', query: 'stage=w2-1&hero=brian' },
      { label: 'W3-1 FANTASY', query: 'stage=w3-1&hero=arin' }
    ],
    variants: [
      {
        id: 'off',
        label: 'Current (Off)',
        shortLabel: 'OFF',
        description: 'Static unshifted background palette from x=0 to the boss.'
      },
      {
        id: 'dusk_to_boss',
        label: 'Dusk-to-Boss Shift',
        shortLabel: 'A: Dusk',
        description: 'Gentle 3-stop realm tint shift from opening cool tone into warm boss climax.',
        recommended: true
      },
      {
        id: 'vivid_districts',
        label: 'Vivid Districts + Climax',
        shortLabel: 'B: Vivid',
        description: 'Richer district palette contrast plus faster atmosphere pulse past 72% stage length.'
      }
    ],
    files: ['src/systems/StageParallaxRenderer.ts'],
    applyHint: 'Promote chosen stageJourneyShift strength in StageParallaxRenderer.update().'
  },
  {
    id: 'P18',
    batchId: 'batch-02',
    flagKey: 'compactStagePacing',
    title: 'Snappier Stage Length & Wave Pacing',
    tagline: 'Trim repetitive 920px empty walks between fights for tighter arcade rhythm.',
    category: 'backgrounds',
    scale: 'L',
    status: 'proposed',
    problemSolved:
      'Most stages stretch 3820px with uniform 920px spacing between lock waves, repeating identical background tiles with long empty strolls. Compressing dead gaps keeps momentum brisk and backgrounds feeling fresher.',
    playtestTip: 'Clear the first wave in W1-1 and walk right — the next arena arrives much sooner! Variant changes auto-restart the scene.',
    launchQuery: 'stage=w1-1&hero=danny&weapon=cone_bat',
    altLaunch: [{ label: 'W2-1 BERLIN', query: 'stage=w2-1&hero=brian' }],
    variants: [
      {
        id: 'off',
        label: 'Current (3820px)',
        shortLabel: 'OFF',
        description: 'Original 3820px stage length with uniform 920px spacing between waves.'
      },
      {
        id: 'tight_street',
        label: 'Tight Street (~24% shorter)',
        shortLabel: 'A: Tight',
        description: 'Compresses dead walk gaps by ~60% (3820px -> ~2900px) with remapped props & pickups.',
        recommended: true
      },
      {
        id: 'arcade_brisk',
        label: 'Arcade Brisk (~36% shorter)',
        shortLabel: 'B: Brisk',
        description: 'Compresses dead gaps by ~82% (~2420px total) with 1.35x faster unlocked camera glide.'
      }
    ],
    files: ['src/scenes/StageScene.ts', 'src/systems/CameraDirector.ts'],
    applyHint: 'Bake chosen gap compression into src/data/worlds.ts (or keep resolvePacedStageLayout permanent).'
  },
  {
    id: 'P19',
    batchId: 'batch-02',
    flagKey: 'depthCameraParallax',
    title: '2.5D Vertical Lane Parallax & Look-Ahead',
    tagline: 'Subtle camera Y-depth shift and directional sightline lead as you move.',
    category: 'backgrounds',
    scale: 'M',
    status: 'proposed',
    problemSolved:
      'Background bands currently move only horizontally, locking the scene flat when you cross top-to-bottom lanes. Seam-safe vertical layer shifts and gentle facing look-ahead make streets feel genuinely dimensional.',
    playtestTip: 'Walk between the top curb and bottom sidewalk edge while turning left and right to feel the parallax depth.',
    launchQuery: 'stage=w1-1&hero=danny',
    altLaunch: [{ label: 'W3-1 FANTASY', query: 'stage=w3-1&hero=arin' }],
    variants: [
      {
        id: 'off',
        label: 'Current (Off)',
        shortLabel: 'OFF',
        description: 'Horizontal-only parallax scrolling with fixed camera lead.'
      },
      {
        id: 'subtle_25d',
        label: 'Subtle 2.5D + 16px Lead',
        shortLabel: 'A: Subtle',
        description: 'Clamped seam-safe vertical depth shifts across all bands plus +/-16px facing look-ahead.',
        recommended: true
      },
      {
        id: 'cinematic_pan',
        label: 'Cinematic Pan + 26px Lead',
        shortLabel: 'B: Cinema',
        description: '1.6x richer vertical depth separation and wider +/-26px directional look-ahead.'
      }
    ],
    files: ['src/systems/StageParallaxRenderer.ts', 'src/systems/CameraDirector.ts', 'src/scenes/StageScene.ts'],
    applyHint: 'Keep chosen vertical shift multiplier and facingLeadX magnitude permanently.'
  },
  {
    id: 'P20',
    batchId: 'batch-02',
    flagKey: 'ambientStageLife',
    title: 'Living Skyline Wildlife & Curb Steam',
    tagline: 'Distant silhouetted corvids/gulls and rising street steam vents.',
    category: 'backgrounds',
    scale: 'M',
    status: 'proposed',
    problemSolved:
      'Beyond rain rectangles, city backdrops can feel strangely uninhabited. Subtle dark skyline silhouettes gliding behind midground buildings and drifting curb steam vents bring streets alive without stealing combat focus.',
    playtestTip: 'Look near the skyline above buildings and along the top curb line on W1-1, W1-3, or W3-1.',
    launchQuery: 'stage=w1-1&hero=danny',
    altLaunch: [
      { label: 'W1-3 DOCKS', query: 'stage=w1-3&hero=danny' },
      { label: 'W3-1 FANTASY', query: 'stage=w3-1&hero=arin' }
    ],
    variants: [
      {
        id: 'off',
        label: 'Current (Off)',
        shortLabel: 'OFF',
        description: 'Background weather particles only, no skyline wildlife or curb steam.'
      },
      {
        id: 'street_life',
        label: 'Street Life (Balanced)',
        shortLabel: 'A: Balanced',
        description: '2 distant skyline birds + 3 subtle world-anchored curb steam/sparkle wisps.',
        recommended: true
      },
      {
        id: 'bustling_world',
        label: 'Bustling World',
        shortLabel: 'B: Bustling',
        description: '4 distant gliders + 6 rising curb steam/ember wisps for lively depth.'
      }
    ],
    files: ['src/systems/StageParallaxRenderer.ts'],
    applyHint: 'Promote chosen ambientStageLife visibility tier in StageParallaxRenderer.'
  },
  {
    id: 'P21',
    batchId: 'batch-02',
    flagKey: 'wetStreetReflections',
    title: 'Real-Time Wet Asphalt & Floor Reflections',
    tagline: 'Inverted realm-tinted mirror reflections under heroes and bosses.',
    category: 'features',
    scale: 'M',
    status: 'proposed',
    problemSolved:
      'Glasgow rain streets, Berlin neon asphalt, and the Fight Dome floor look matte despite soaking weather. Lightweight inverted sprite reflections anchor characters beautifully to glossy surfaces.',
    playtestTip: 'Move, jump, and fight on rainy Glasgow or Berlin streets and watch your reflection track and fade as you leap.',
    launchQuery: 'stage=w2-1&hero=brian',
    altLaunch: [
      { label: 'W1-1 GLASGOW', query: 'stage=w1-1&hero=danny' },
      { label: 'W2-3 DOME', query: 'stage=w2-3&boss=1&hero=arin' }
    ],
    variants: [
      {
        id: 'off',
        label: 'Current (Off)',
        shortLabel: 'OFF',
        description: 'Soft shadows only with no floor reflection.'
      },
      {
        id: 'subtle_mirror',
        label: 'Subtle Mirror (Heroes + Boss)',
        shortLabel: 'A: Mirror',
        description: 'Soft 14% realm-tinted reflection strictly under fighters and bosses.',
        recommended: true
      },
      {
        id: 'shimmer_puddle',
        label: 'Shimmer Puddle (+6 Enemies)',
        shortLabel: 'B: Shimmer',
        description: 'Richer 20% reflection with gentle +/-1.5px ripple shimmer across fighters and nearby foes.'
      }
    ],
    files: ['src/scenes/StageScene.ts'],
    applyHint: 'Keep chosen updateWetStreetReflections() tier in StageScene.'
  },
  {
    id: 'P22',
    batchId: 'batch-02',
    flagKey: 'streetDebrisAndSplashes',
    title: 'Puddle Ripples, Tumbling Debris & Scorch Scars',
    tagline: 'Footsteps splash on rain streets, props shatter into bouncing chunks, booms leave scars.',
    category: 'features',
    scale: 'M',
    status: 'proposed',
    problemSolved:
      'Right now broken props pop a single icon and vanish, and running through rain leaves no contact feedback. Physical bouncing chunks, puddle ripples, and scorch marks make the street remember your brawl.',
    playtestTip: 'Run and jump on W1-1 rain streets, smash the phone booth/crate, and detonate a hazard drum!',
    launchQuery: 'stage=w1-1&hero=danny&weapon=cone_bat',
    altLaunch: [{ label: 'W2-1 BERLIN', query: 'stage=w2-1&hero=brian' }],
    variants: [
      {
        id: 'off',
        label: 'Current (Off)',
        shortLabel: 'OFF',
        description: 'Standard broken prop frame and dust puffs only.'
      },
      {
        id: 'tactile_ground',
        label: 'Tactile Ground (Auto-Fade)',
        shortLabel: 'A: Tactile',
        description: 'Puddle ripples/droplets, 4 bouncing prop chunks, and scorch scars fading after ~2.4s.',
        recommended: true
      },
      {
        id: 'persistent_chaos',
        label: 'Persistent Brawl Scars',
        shortLabel: 'B: Persistent',
        description: '6 rubble chunks + blast scorch decals stay on the street (FIFO capped at 24).'
      }
    ],
    files: ['src/scenes/StageScene.ts', 'src/systems/CombatSystem.ts'],
    applyHint: 'Promote chosen debris/scorch lifetime in StageScene.'
  },
  {
    id: 'P23',
    batchId: 'batch-02',
    flagKey: 'finisherSpotlight',
    title: 'Special & Boss KO Backdrop Spotlight',
    tagline: 'Brief dramatic backdrop dim behind brightly lit heroes during supers.',
    category: 'features',
    scale: 'S',
    status: 'proposed',
    problemSolved:
      'Using a Star Meter special in a busy brawl can blur visually into the neon background. Dimming ONLY the backdrop layer for ~280ms pops the hero silhouette cleanly with zero text clutter.',
    playtestTip: 'Press your Special key (G / RB) or trigger a Corvid Surge to watch the backdrop spotlight flash.',
    launchQuery: 'stage=w1-1&hero=danny',
    altLaunch: [{ label: 'W2-3 BOSS', query: 'stage=w2-3&boss=1&hero=arin' }],
    variants: [
      {
        id: 'off',
        label: 'Current (Off)',
        shortLabel: 'OFF',
        description: 'Specials play over full-brightness parallax layers.'
      },
      {
        id: 'curtain_dim',
        label: 'Backdrop Curtain + Ring',
        shortLabel: 'A: Curtain',
        description: '260ms backdrop-only dark dim, subtle 1.032x zoom, and expanding hero-accent ring.',
        recommended: true
      },
      {
        id: 'hero_flash_cut',
        label: 'Hero Flash Cut Lines',
        shortLabel: 'B: Flash Cut',
        description: 'Adds two razor-thin 2px hero-accent horizontal flash lines sweeping behind the fighter.'
      }
    ],
    files: ['src/scenes/StageScene.ts', 'src/systems/FighterController.ts'],
    applyHint: 'Keep chosen spawnFinisherSpotlight() mode in StageScene.'
  },
  {
    id: 'P24',
    batchId: 'batch-02',
    flagKey: 'tagAssistChoreo',
    title: 'Tag-Swap Leap & Assist Entry Choreography',
    tagline: 'Outgoing hero leaps clear while incoming partner drops in with flare.',
    category: 'features',
    scale: 'M',
    status: 'proposed',
    problemSolved:
      'Your Q tag-swap and E assist strike are core team mechanics, yet the visual handoff feels instantaneous. Adding a quick leap-out silhouette, snappy drop-in, and assist dash ghosts makes tag play feel genuinely electric.',
    playtestTip: 'Press Q to swap heroes and E to summon a drive-by teammate assist back-to-back!',
    launchQuery: 'stage=w1-1&hero=danny',
    altLaunch: [{ label: 'W2-1 BERLIN', query: 'stage=w2-1&hero=brian' }],
    variants: [
      {
        id: 'off',
        label: 'Current (Off)',
        shortLabel: 'OFF',
        description: '6-puff smoke swap and static assist spawn/despawn.'
      },
      {
        id: 'leap_swap',
        label: 'Leap Swap + Assist Ghosts',
        shortLabel: 'A: Leap',
        description: 'Backward leap-out ghost, snappy 120ms visual drop-in, landing ring, and 3 assist dash ghosts.',
        recommended: true
      },
      {
        id: 'duo_handshake',
        label: 'Duo Handshake Arc',
        shortLabel: 'B: Handshake',
        description: 'Adds a crisp dual-color outgoing/incoming energy arc connecting the tag handoff.'
      }
    ],
    files: ['src/entities/Fighter.ts', 'src/systems/TeamAssistSystem.ts'],
    applyHint: 'Keep chosen tag choreography in Fighter.swapTo() and TeamAssistSystem.'
  }
];

export function getPitchesForBatch(batchId: string): VisualPitchDef[] {
  return VISUAL_PITCHES.filter((p) => p.batchId === batchId);
}

export function getResolvedForBatch(batchId: string): ResolvedPitchRecord[] {
  return RESOLVED_PITCHES.filter((r) => r.batchId === batchId);
}

export function getPitchById(id: string): VisualPitchDef | undefined {
  return VISUAL_PITCHES.find((p) => p.id === id);
}
