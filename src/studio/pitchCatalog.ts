/**
 * Multi-Batch Visual Pitch Registry (Studio-only, excluded from prod/standalone builds).
 *
 * Batch 01 (P01-P12), Batch 02 (P13-P24), and Batch 03 (P25-P30) are resolved & archived.
 * Batch 04 (P31-P42) is active: Combat Craft, World Polish & Arcade Drama.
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
    id: 'batch-04',
    number: 4,
    title: 'Batch 04: Combat Craft, World Polish & Arcade Drama',
    subtitle: '12 subtle, UI-clean combat, lighting, prop, biker, and cinema flourishes behind VisualFlags.',
    createdAt: '2026-12-21',
    status: 'active',
    pitchIds: ['P31', 'P32', 'P33', 'P34', 'P35', 'P36', 'P37', 'P38', 'P39', 'P40', 'P41', 'P42']
  },
  {
    id: 'batch-03',
    number: 3,
    title: 'Batch 03: Grapple, Beat-in-Place & Throw System (Resolved)',
    subtitle: 'Archived: all 6 productized (snappy_auto, sor_three_piece, overhead_back_suplex, struggle_and_gut, bowling_chain, subtle_crunch).',
    createdAt: '2026-12-21',
    status: 'resolved',
    pitchIds: ['P25', 'P26', 'P27', 'P28', 'P29', 'P30']
  },
  {
    id: 'batch-02',
    number: 2,
    title: 'Batch 02: Animation Craft, Backgrounds & New Features (Resolved)',
    subtitle: 'Archived: 10 productized (incl. P13/P14/P17/P19/P23 refinements) · 2 rejected & stripped.',
    createdAt: '2026-12-20',
    status: 'resolved',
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
  },
  {
    id: 'P13',
    batchId: 'batch-02',
    flagKey: 'livingIdleBreathing',
    title: 'Living Idles, Weapon Sway & Turnaround Skid',
    outcome: 'productized',
    variant: 'subtle_breath (tweaked)',
    note: 'Very subtle breathing (0.9% Y / 0.5% X) on heroes & bosses only, 1px V3 weapon sway, turnaround dust.'
  },
  {
    id: 'P14',
    batchId: 'batch-02',
    flagKey: 'knockdownTumbleArc',
    title: 'Knockdown Pitch Arc, Skid Dust & Get-Up Rise',
    outcome: 'productized',
    variant: 'arc_rise (tweaked)',
    note: 'Weaker airborne pitch (-0.055 clamped [-14, 12]), 2 bounce skid dust puffs & get-up scale rise.'
  },
  {
    id: 'P15',
    batchId: 'batch-02',
    flagKey: 'comboMomentumGhosts',
    title: 'Combo Momentum Afterimage Ghosts',
    outcome: 'productized',
    variant: 'finisher_echo',
    note: 'Accent afterimages on finishers, blitzes, weapon_swing_3 & specials.'
  },
  {
    id: 'P16',
    batchId: 'batch-02',
    flagKey: 'bossPhaseAura',
    title: 'Boss Phase Transition Aura & Embers',
    outcome: 'productized',
    variant: 'ember_aura',
    note: 'Phase-up shockwave ring, pulsing ground halo & rising 2x2 embers on enraged bosses.'
  },
  {
    id: 'P17',
    batchId: 'batch-02',
    flagKey: 'stageJourneyShift',
    title: 'Progressive Sky-to-Boss Stage Journey Shift',
    outcome: 'productized',
    variant: 'dusk_to_boss (slight)',
    note: 'Slight 3-stop progressive tinting (0.32 sky/far, 0.26 mid) preserving base spec.tint.'
  },
  {
    id: 'P18',
    batchId: 'batch-02',
    flagKey: 'compactStagePacing',
    title: 'Compact Stage Length & Brisk Pacing',
    outcome: 'productized',
    variant: 'tight_street',
    note: 'Compacts empty scroll gaps (0.4x), targets 560px arenas & remaps props/pickups cleanly.'
  },
  {
    id: 'P19',
    batchId: 'batch-02',
    flagKey: 'depthCameraParallax',
    title: 'Subtle 2.5D Vertical Depth Parallax',
    outcome: 'productized',
    variant: 'subtle_25d (very subtle)',
    note: 'Clamped 1-3px seam-safe vertical lane parallax and gentle 8px horizontal facing lead.'
  },
  {
    id: 'P20',
    batchId: 'batch-02',
    flagKey: 'ambientStageLife',
    title: 'Ambient Stage Life (Birds & Curb Wisps)',
    outcome: 'rejected',
    variant: 'off',
    note: 'Stripped cleanly from StageParallaxRenderer.'
  },
  {
    id: 'P21',
    batchId: 'batch-02',
    flagKey: 'wetStreetReflections',
    title: 'Wet Street Floor Reflections',
    outcome: 'productized',
    variant: 'subtle_mirror',
    note: 'Crisp low-alpha (0.14) floor mirror silhouettes for active fighters & bosses on wet presets.'
  },
  {
    id: 'P22',
    batchId: 'batch-02',
    flagKey: 'streetDebrisAndSplashes',
    title: 'Tactile Ground Splashes, Debris & Scorch Marks',
    outcome: 'rejected',
    variant: 'off',
    note: 'Stripped stride splashes, prop debris chunks & scorch marks across Fighter/Combat/StageScene.'
  },
  {
    id: 'P23',
    batchId: 'batch-02',
    flagKey: 'finisherSpotlight',
    title: 'Finisher & Special Backdrop Spotlight',
    outcome: 'productized',
    variant: 'curtain_dim (slighter)',
    note: 'Slighter 0.30 dim curtain (220ms), softer accent ring (0.10/0.65) & gentle 1.022 hit zoom.'
  },
  {
    id: 'P24',
    batchId: 'batch-02',
    flagKey: 'tagAssistChoreo',
    title: 'Tag-Swap Leap & Assist Entry Choreography',
    outcome: 'productized',
    variant: 'leap_swap',
    note: 'Leap-out ghost, snappy 120ms drop-in, landing ring & assist dash-in/exit-leap ghosts.'
  },
  {
    id: 'P25',
    batchId: 'batch-03',
    flagKey: 'grappleEntryMode',
    title: 'Grapple Entry Mode (Walk vs Dedicated Grab)',
    outcome: 'productized',
    variant: 'snappy_auto',
    note: 'Promoted 34x18px walk-in magnet clinch plus unarmed V/I/T/M grab button (48x18px).'
  },
  {
    id: 'P26',
    batchId: 'batch-03',
    flagKey: 'grappleBeatStyle',
    title: 'Beat-in-Place Knee Cadence & Auto-Throw',
    outcome: 'productized',
    variant: 'sor_three_piece',
    note: 'Promoted 150ms knee cadence with 3rd-tap auto-throw (+15% finisher bonus).'
  },
  {
    id: 'P27',
    batchId: 'batch-03',
    flagKey: 'grappleThrowArc',
    title: 'Overhead Back-Throw, Power Slam & Vault',
    outcome: 'productized',
    variant: 'overhead_back_suplex',
    note: 'Promoted 145ms overhead lift arc (f91+f27) before launching (f26+f54+f28).'
  },
  {
    id: 'P28',
    batchId: 'batch-03',
    flagKey: 'grappleVictimAnim',
    title: 'Grabbed Victim Struggle & Break Tension',
    outcome: 'productized',
    variant: 'struggle_and_gut',
    note: 'Promoted 2f struggle loop with subtle +/-1px wriggle and crisp gut-hit recoil jitter.'
  },
  {
    id: 'P29',
    batchId: 'batch-03',
    flagKey: 'grappleBowlingJuice',
    title: 'Thrown Bowling Chain & Crash Skid',
    outcome: 'productized',
    variant: 'bowling_chain',
    note: 'Promoted wider bowling lane, +4 dmg/pin escalation, cyan/gold echoes & 32ms hitstop.'
  },
  {
    id: 'P30',
    batchId: 'batch-03',
    flagKey: 'grappleImpactPolish',
    title: 'UI-Aligned Knee Glint & Throw Curtain',
    outcome: 'productized',
    variant: 'subtle_crunch',
    note: 'Promoted #ffcf44/#05060e pixel cross-glint, 52ms hitstop & crisp knee/throw shake.'
  }
];

export const VISUAL_PITCHES: readonly VisualPitchDef[] = [
  {
    id: 'P31',
    batchId: 'batch-04',
    flagKey: 'perfectEvadeDrama',
    title: 'Perfect Dodge Time-Snap & Mirror Phantom',
    tagline: 'Reward crisp Just-Evades with brief slowdown or a shattering echo.',
    category: 'combat',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'Dodging through attacks gives points and a ring, but lacks an unmistakable punchy beat.',
    playtestTip: 'Roll through an incoming Corner Punk punch or projectile on W1-1.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Current Shock Ring', shortLabel: 'OFF', description: 'Standard cyan shock ring + EVADE! popup only.' },
      { id: 'time_snap', label: 'Time-Snap Slow-Mo', shortLabel: 'SNAP', description: '135ms 0.38x slow-motion beat plus additive cyan echo.', recommended: true },
      { id: 'mirror_phantom', label: 'Shattering Phantom', shortLabel: 'PHANTOM', description: 'Leaves a frozen cyan silhouette that shatters into 6 shards.' }
    ],
    files: ['src/scenes/StageScene.ts'],
    applyHint: 'Promote chosen Just-Evade feedback and remove perfectEvadeDrama flag.'
  },
  {
    id: 'P32',
    batchId: 'batch-04',
    flagKey: 'wallBounceImpact',
    title: 'Corner Wall-Bounce Crackle & Rebound Echo',
    tagline: 'Make screen-edge rebounds pop cleanly for juggle follow-ups.',
    category: 'combat',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'Enemies bouncing off screen edges blend into the arena border without clear rebound read.',
    playtestTip: 'Back-throw or finisher-kick a Corner Punk into the left or right arena edge.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Standard Dust & Ring', shortLabel: 'OFF', description: 'Default wall dust puff and small yellow ring.' },
      { id: 'edge_crackle', label: 'Edge Impact Bar + Hitstop', shortLabel: 'CRACKLE', description: 'Crisp vertical #ffcf44/#05060e flash bar, 6 sparks & 55ms hitstop.', recommended: true },
      { id: 'rebound_echo', label: 'Gold Rebound Afterimages', shortLabel: 'ECHO', description: 'Trailing #ffcf44 ghosts during the post-wall bounce arc.' }
    ],
    files: ['src/scenes/StageScene.ts', 'src/entities/Enemy.ts'],
    applyHint: 'Promote chosen wall-bounce polish and remove wallBounceImpact flag.'
  },
  {
    id: 'P33',
    batchId: 'batch-04',
    flagKey: 'propBreakSpectacle',
    title: 'Material Prop Recoil & Break Shards',
    tagline: 'Give crates, bins, booths, and pots distinct tactile destruction.',
    category: 'features',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'Props flash white and swap frame cleanly, but wood, glass, crystal & metal break similarly.',
    playtestTip: 'Smash the wooden crate or phone booth in W1-1.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Standard Prop Break', shortLabel: 'OFF', description: 'White flash, horizontal shake, and single debris frame.' },
      { id: 'material_burst', label: 'Recoil Tilt + Material Shards', shortLabel: 'SHARDS', description: 'Hit recoil tilt and color-tuned wood/glass/crystal/metal shards.', recommended: true },
      { id: 'comic_pop', label: 'Arcade Pop + High Fountain', shortLabel: 'POP', description: 'Adds elastic scale pop on hit, higher shard fountain & white ring.' }
    ],
    files: ['src/entities/Prop.ts', 'src/systems/CombatSystem.ts'],
    applyHint: 'Promote chosen prop break feedback and remove propBreakSpectacle flag.'
  },
  {
    id: 'P34',
    batchId: 'batch-04',
    flagKey: 'rangedProjectileTrails',
    title: 'Luminous Projectile & Thrown Trails',
    tagline: 'Give guns, thrown weapons, and specials crisp readable streaks.',
    category: 'readability',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'Fast laser bolts, kunai, and thrown pipes can get lost over busy neon backgrounds.',
    playtestTip: 'Test with Synth Blaster or Kunai Pack in W1-1.',
    launchQuery: 'stage=w1-1&hero=danny&weapon=synth_blaster',
    altLaunch: [{ label: 'With Kunai Pack', query: 'stage=w1-1&hero=danny&weapon=kunai_pack' }],
    variants: [
      { id: 'off', label: 'No Extra Trail', shortLabel: 'OFF', description: 'Bare projectile sprites only.' },
      { id: 'luminous_streak', label: 'Luminous Dash Streak', shortLabel: 'STREAK', description: 'Crisp additive motion dashes matched to weapon slash color.', recommended: true },
      { id: 'ember_ribbon', label: 'Rising Ember Motes', shortLabel: 'EMBERS', description: 'Trailing 2x2 glowing sparks behind bolts, grenades & throws.' }
    ],
    files: ['src/entities/Projectile.ts'],
    applyHint: 'Promote chosen projectile trail and remove rangedProjectileTrails flag.'
  },
  {
    id: 'P35',
    batchId: 'batch-04',
    flagKey: 'stageIntroReveal',
    title: 'Zero-Wait Arcade Stage Intro Framing',
    tagline: 'Non-blocking cinema strips or zoom settle on stage entry.',
    category: 'backgrounds',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'Stages currently snap straight from wipe-in to full screen without a stylish opening beat.',
    playtestTip: 'Reload the sandbox to watch the first 420ms opening frame without losing control.',
    launchQuery: 'stage=w1-1&hero=danny',
    altLaunch: [{ label: 'Berlin U-Bahn', query: 'stage=w2-2&hero=brian' }],
    variants: [
      { id: 'off', label: 'Standard Wipe Only', shortLabel: 'OFF', description: 'Existing quick camera wipe only.' },
      { id: 'arcade_walk_in', label: 'Gold-Edged Cinema Strips', shortLabel: 'STRIPS', description: 'Slim 14px #05060e/#ffcf44 letterbox bars slide away over 420ms.', recommended: true },
      { id: 'curtain_zoom', label: 'Zoom Settle + Cyan Sweep', shortLabel: 'ZOOM', description: 'Gentle 1.045 -> 1.0 camera settle with crisp #48e0f0 sweep.' }
    ],
    files: ['src/scenes/StageScene.ts'],
    applyHint: 'Promote chosen stage intro reveal and remove stageIntroReveal flag.'
  },
  {
    id: 'P36',
    batchId: 'batch-04',
    flagKey: 'bossKoDrama',
    title: 'Boss KO Letterbox & Strobe Finish',
    tagline: 'Elevate final boss KOs into classic Sega/Capcom climax frames.',
    category: 'animation',
    scale: 'M',
    status: 'proposed',
    problemSolved: 'Boss defeat slow-mo is already live; framing it with clean contrast makes the win unforgettable.',
    playtestTip: 'Jump straight into the W1-3 boss fight and land the final blow.',
    launchQuery: 'stage=w1-3&hero=danny&boss=1',
    variants: [
      { id: 'off', label: 'Current Slow-Mo Collapse', shortLabel: 'OFF', description: 'Existing 0.28x slow-mo burst collapse without bars or strobe.' },
      { id: 'arcade_slowmo', label: 'Cinema Bars + Cross Flash', shortLabel: 'BARS', description: '22px #05060e letterbox bars plus white/gold pixel burst crosses.', recommended: true },
      { id: 'strobe_silhouette', label: 'Capcom 2-Frame KO Strobe', shortLabel: 'STROBE', description: '140ms dark-ink/white contrast flash behind the final blow.' }
    ],
    files: ['src/scenes/StageScene.ts'],
    applyHint: 'Promote chosen boss KO framing and remove bossKoDrama flag.'
  },
  {
    id: 'P37',
    batchId: 'batch-04',
    flagKey: 'atmosphericLightingPools',
    title: 'World-Tuned Street Light Pools',
    tagline: 'Soft scrolling sodium, neon, and rune floor washes with optional hero rim.',
    category: 'backgrounds',
    scale: 'M',
    status: 'proposed',
    problemSolved: 'Road asphalt stays evenly lit; pools anchor characters visually into each world.',
    playtestTip: 'Walk along the street in Glasgow, Berlin, or Fantasy to pass through pools.',
    launchQuery: 'stage=w1-1&hero=danny',
    altLaunch: [{ label: 'Berlin Neon', query: 'stage=w2-1&hero=brian' }],
    variants: [
      { id: 'off', label: 'Flat Road Lighting', shortLabel: 'OFF', description: 'Uniform road illumination without pools.' },
      { id: 'soft_pools', label: 'Soft Additive Pools', shortLabel: 'POOLS', description: 'Subtle world-colored light ellipses scrolling along the street.', recommended: true },
      { id: 'hero_rim_pass', label: 'Pools + Hero Floor Sheen', shortLabel: 'RIM', description: 'Adds subtle matching floor halo under heroes standing inside a pool.' }
    ],
    files: ['src/systems/StageParallaxRenderer.ts', 'src/scenes/StageScene.ts'],
    applyHint: 'Promote chosen street light pool mode and remove atmosphericLightingPools flag.'
  },
  {
    id: 'P38',
    batchId: 'batch-04',
    flagKey: 'weaponDurabilityCue',
    title: 'Last-Hit Weapon Glint & Break Pop',
    tagline: 'Signal final melee durability right on the blade instead of HUD clutter.',
    category: 'readability',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'Players often miss when a sword/pipe is on its final swing before shattering.',
    playtestTip: 'Swing the Hero Sword until 1 durability remains to watch the tip glint & break.',
    launchQuery: 'stage=w1-1&hero=danny&weapon=hero_sword',
    variants: [
      { id: 'off', label: 'Subtle Amber Tint Only', shortLabel: 'OFF', description: 'Existing amber blink tint on low durability.' },
      { id: 'last_hit_glint', label: 'Blade Glint + Gold Shatter', shortLabel: 'GLINT', description: 'Periodic #ffcf44 cross glint at 1 use + extra gold break sparks.', recommended: true },
      { id: 'crit_final_swing', label: 'Glint + Final Swing Flash', shortLabel: 'CRIT', description: 'Adds white shock ring and 1.02 micro-zoom when the weapon shatters.' }
    ],
    files: ['src/entities/Fighter.ts', 'src/systems/CombatSystem.ts'],
    applyHint: 'Promote chosen weapon durability cue and remove weaponDurabilityCue flag.'
  },
  {
    id: 'P39',
    batchId: 'batch-04',
    flagKey: 'comboMomentumGlow',
    title: 'High-Combo Foot Sparks & Pedestal Aura',
    tagline: 'Make 8+ hit streaks glow subtly on your hero without extra HUD popups.',
    category: 'animation',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'Style ranks live in the corner HUD; your hero sprite feels identical at 1x vs 16x combo.',
    playtestTip: 'Chain grapples, knees, and throws on a Wave 1 crowd to pass 8-10 hits.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Standard Pedestal', shortLabel: 'OFF', description: 'Uniform pedestal ring regardless of combo streak.' },
      { id: 'foot_sparks', label: 'Rising Step Sparks (8+)', shortLabel: 'SPARKS', description: 'Subtle 2x2 #48e0f0/#ffcf44 sparks rising off high-combo movement.', recommended: true },
      { id: 'overdrive_aura', label: 'Tiered Pedestal Halo (10+)', shortLabel: 'HALO', description: 'Pulsing cyan/pink/gold outer ring matched to your style rank.' }
    ],
    files: ['src/entities/Fighter.ts', 'src/scenes/StageScene.ts'],
    applyHint: 'Promote chosen combo glow and remove comboMomentumGlow flag.'
  },
  {
    id: 'P40',
    batchId: 'batch-04',
    flagKey: 'bikerEntranceJuice',
    title: 'Biker Headlight Sparks & Tire Skids',
    tagline: 'Punch up speeding e-bikes and Vespas when charging and dismounting.',
    category: 'combat',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'Bikes cross fast; brighter beams, rear sparks, and skid fades sell their speed cleanly.',
    playtestTip: 'Fight into the biker wave in W1-1 or W2-1.',
    launchQuery: 'stage=w1-1&hero=danny',
    altLaunch: [{ label: 'Berlin Vespa', query: 'stage=w2-1&hero=brian' }],
    variants: [
      { id: 'off', label: 'Standard Dust Puffs', shortLabel: 'OFF', description: 'Default headlight cone and exhaust puffs.' },
      { id: 'headlight_sparks', label: 'Bright Beam + Sparks', shortLabel: 'SPARKS', description: 'Brighter headlight cone, amber tire sparks & 8-spark knockoff burst.', recommended: true },
      { id: 'tire_skid_fade', label: 'Sparks + Rubber Skid Fade', shortLabel: 'SKIDS', description: 'Also paints fading #05060e skid dashes while an empty bike slides.' }
    ],
    files: ['src/entities/BikerEnemy.ts'],
    applyHint: 'Promote chosen biker FX and remove bikerEntranceJuice flag.'
  },
  {
    id: 'P41',
    batchId: 'batch-04',
    flagKey: 'foregroundDepthBlur',
    title: 'Smart Foreground Lock Fade & Tint',
    tagline: 'Deepen foreground separation during brawls so fighters stay razor-clear.',
    category: 'backgrounds',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'Foreground poles/railings can compete visually with enemies in locked arenas.',
    playtestTip: 'Compare scrolling between waves vs standing inside a locked W1-1 arena.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Standard FG Opacity', shortLabel: 'OFF', description: 'Default subtle foreground lock alpha dimming.' },
      { id: 'cinema_fade', label: 'Deep Combat Fade (0.24)', shortLabel: 'FADE', description: 'Rich 0.85 foreground while scrolling; fades down to 0.24 during brawls.', recommended: true },
      { id: 'silhouette_tint', label: 'Twilight Silhouette Tint', shortLabel: 'TINT', description: 'Tints foreground deep #181c30 so bright heroes and bloom pop cleanly.' }
    ],
    files: ['src/systems/StageParallaxRenderer.ts'],
    applyHint: 'Promote chosen foreground treatment and remove foregroundDepthBlur flag.'
  },
  {
    id: 'P42',
    batchId: 'batch-04',
    flagKey: 'victoryStageFlourish',
    title: 'Stage Clear Spotlight & Team Salute',
    tagline: 'Turn the final victory freeze into a quick celebratory squad moment.',
    category: 'features',
    scale: 'M',
    status: 'proposed',
    problemSolved: 'Clearing a stage currently plays the pose alone over empty asphalt before the clear screen.',
    playtestTip: 'Finish the W1-3 boss fight to watch the victory hold celebration.',
    launchQuery: 'stage=w1-3&hero=danny&boss=1',
    variants: [
      { id: 'off', label: 'Current Solo Pose', shortLabel: 'OFF', description: 'Default victory pose and STAGE CLEAR! popup.' },
      { id: 'hero_spotlight', label: 'Spotlight + Pixel Confetti', shortLabel: 'SPOT', description: 'Subtle #05060e backdrop spotlight and 14 rising gold/cyan sparks.', recommended: true },
      { id: 'team_salute', label: 'Spotlight + Bench Salute', shortLabel: 'SQUAD', description: 'Benched teammates hop in beside you for the victory freeze.' }
    ],
    files: ['src/scenes/StageScene.ts'],
    applyHint: 'Promote chosen victory flourish and remove victoryStageFlourish flag.'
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
