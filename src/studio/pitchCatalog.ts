/**
 * Multi-Batch Visual Pitch Registry (Studio-only, excluded from prod/standalone builds).
 *
 * Batch 01 (P01-P12), Batch 02 (P13-P24), Batch 03 (P25-P30), and Batch 04 (P32-P42) are resolved & archived.
 * Batch 05 (P31 + P43-P53), Batch 07 (P66), Batch 08 (P76-P88) and Batch 09 (P89) are active. Batch 06 is resolved.
 */

import type { VisualFlagKey } from '../systems/VisualFlags';

export type PitchCategory =
  | 'sound'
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
  sound: 'Combat SFX',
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
    id: 'batch-09',
    number: 9,
    title: 'Batch 09: Race map depth',
    subtitle: 'Speed framing and horizon depth for Rift Highway and Spire Ascent. All five lanes stay clear.',
    createdAt: '2026-12-21',
    status: 'active',
    pitchIds: ['P89']
  },
  {
    id: 'batch-08',
    number: 8,
    title: 'Batch 08: Motion, particles and combat sound',
    subtitle: 'Five animation studies, five particle treatments and three sound comparisons. Audio plays on request.',
    createdAt: '2026-12-21',
    status: 'active',
    pitchIds: ['P76', 'P77', 'P78', 'P79', 'P80', 'P81', 'P82', 'P83', 'P84', 'P85', 'P86', 'P87', 'P88']
  },
  {
    id: 'batch-07',
    number: 7,
    title: 'Batch 07: Combat in Motion',
    subtitle: 'Nine motions shipped. P66 is still open for comparison.',
    createdAt: '2026-12-21',
    status: 'active',
    pitchIds: ['P66']
  },
  {
    id: 'batch-06',
    number: 6,
    title: 'Batch 06: Combat Polish & Brawler Mastery',
    subtitle: 'Archived: combo steps and crowd spacing shipped. Ten experiments removed.',
    createdAt: '2026-12-21',
    status: 'resolved',
    pitchIds: ['P54', 'P55', 'P56', 'P57', 'P58', 'P59', 'P60', 'P61', 'P62', 'P63', 'P64', 'P65']
  },
  {
    id: 'batch-05',
    number: 5,
    title: 'Batch 05: Scenes, Hit Feel, Atmosphere & Combat Polish',
    subtitle: '12 subtle, UI-clean flourishes across cutscenes, clear screen, bosses, title, and brawling (includes carried-over P31).',
    createdAt: '2026-12-21',
    status: 'active',
    pitchIds: ['P31', 'P43', 'P44', 'P45', 'P46', 'P47', 'P48', 'P49', 'P50', 'P51', 'P52', 'P53']
  },
  {
    id: 'batch-04',
    number: 4,
    title: 'Batch 04: Combat Craft, World Polish & Arcade Drama (Resolved)',
    subtitle: 'Archived: 8 productized (P32-P37, P41, P42) · 3 rejected & stripped (P38-P40) · P31 carried over to Batch 05.',
    createdAt: '2026-12-21',
    status: 'resolved',
    pitchIds: ['P32', 'P33', 'P34', 'P35', 'P36', 'P37', 'P38', 'P39', 'P40', 'P41', 'P42']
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
  { id: 'P67', batchId: 'batch-07', flagKey: 'stridePhase', title: 'One stride across walk and sprint', outcome: 'productized', variant: 'distance_lock', note: '' },
  { id: 'P68', batchId: 'batch-07', flagKey: 'groundTransitions', title: 'Brake and pivot', outcome: 'productized', variant: 'quick_plant', note: '' },
  { id: 'P69', batchId: 'batch-07', flagKey: 'rollPhases', title: 'Tuck, roll and stand', outcome: 'productized', variant: 'travel_roll', note: '' },
  { id: 'P70', batchId: 'batch-07', flagKey: 'bladePath', title: 'Continuous weapon arcs', outcome: 'productized', variant: 'weight_cut', note: '' },
  { id: 'P71', batchId: 'batch-07', flagKey: 'airPoses', title: 'Takeoff to touchdown', outcome: 'productized', variant: 'arc_match', note: '' },
  { id: 'P72', batchId: 'batch-07', flagKey: 'throwDuet', title: 'Paired lift and release', outcome: 'productized', variant: 'single_turn', note: '' },
  { id: 'P73', batchId: 'batch-07', flagKey: 'fallPoses', title: 'Flight, contact and rise', outcome: 'productized', variant: 'breakfall', note: '' },
  { id: 'P74', batchId: 'batch-07', flagKey: 'enemyFootwork', title: 'Backpedals and lane changes', outcome: 'productized', variant: 'backstep', note: '' },
  { id: 'P75', batchId: 'batch-07', flagKey: 'enemyContact', title: 'Enemy strike choreography', outcome: 'productized', variant: 'strike_sync', note: '' },
  { id: 'P54', batchId: 'batch-06', flagKey: 'counterHitPunish', title: 'Counter-Hit Punish & Launcher Interrupt', outcome: 'rejected', variant: 'off', note: '' },
  { id: 'P55', batchId: 'batch-06', flagKey: 'comboStepLunge', title: 'Combo Step Forward Lunge & Lane Track', outcome: 'productized', variant: 'arcade_step', note: '' },
  { id: 'P56', batchId: 'batch-06', flagKey: 'enemyHitFlashPolish', title: 'Tiered Hit Flash, Recoil Tilt & KO Silhouette', outcome: 'rejected', variant: 'off', note: '' },
  { id: 'P57', batchId: 'batch-06', flagKey: 'dodgeCounterStrike', title: 'Just-Evade Auto-Facing Counter Strike', outcome: 'rejected', variant: 'off', note: '' },
  { id: 'P58', batchId: 'batch-06', flagKey: 'airAttackPolish', title: 'Air Strike Speedlines & Mini-Rebound Hop', outcome: 'rejected', variant: 'off', note: '' },
  { id: 'P59', batchId: 'batch-06', flagKey: 'otgGroundBounce', title: 'Single OTG Ground Pick-Up & Bounce Juggle', outcome: 'rejected', variant: 'off', note: '' },
  { id: 'P60', batchId: 'batch-06', flagKey: 'unarmedStrikeArcs', title: 'Pixel-Snapped Unarmed Strike Smear Arcs', outcome: 'rejected', variant: 'off', note: '' },
  { id: 'P61', batchId: 'batch-06', flagKey: 'enemyTelegraphPolish', title: 'Enemy Windup Coil & Crisp Eye Spark', outcome: 'rejected', variant: 'off', note: '' },
  { id: 'P62', batchId: 'batch-06', flagKey: 'crowdSeparationPolish', title: 'Smart Enemy Spacing & Anti-Stacking Ring', outcome: 'productized', variant: 'crisp_spacing', note: '' },
  { id: 'P63', batchId: 'batch-06', flagKey: 'blitzMomentumFeel', title: 'Blitz Launch Streaks, Braking Skid & Cancel', outcome: 'rejected', variant: 'off', note: '' },
  { id: 'P64', batchId: 'batch-06', flagKey: 'hurtRecoveryFeel', title: 'Quick Knockdown Tech Roll & Wake-Up Pulse', outcome: 'rejected', variant: 'off', note: '' },
  { id: 'P65', batchId: 'batch-06', flagKey: 'hitstopRhythmPolish', title: 'Hitstop Rhythm & Multi-Hit Cleave Freeze', outcome: 'rejected', variant: 'off', note: '' },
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
  },
  {
    id: 'P32',
    batchId: 'batch-04',
    flagKey: 'wallBounceImpact',
    title: 'Corner Wall-Bounce Crackle & Rebound Echo',
    outcome: 'productized',
    variant: 'edge_crackle',
    note: 'Promoted vertical #ffcf44/#05060e flash bar, 6 sparks & 55ms hitstop on wall bounce.'
  },
  {
    id: 'P33',
    batchId: 'batch-04',
    flagKey: 'propBreakSpectacle',
    title: 'Material Prop Recoil & Break Shards',
    outcome: 'productized',
    variant: 'material_burst',
    note: 'Promoted hit recoil tilt and 7 material-tuned shards (lift 22) without comic scale bounce.'
  },
  {
    id: 'P34',
    batchId: 'batch-04',
    flagKey: 'rangedProjectileTrails',
    title: 'Luminous Projectile & Thrown Trails',
    outcome: 'productized',
    variant: 'luminous_streak',
    note: 'Promoted additive motion dash trails every 26ms matched to weapon slash color.'
  },
  {
    id: 'P35',
    batchId: 'batch-04',
    flagKey: 'stageIntroReveal',
    title: 'Zero-Wait Arcade Stage Intro Framing',
    outcome: 'productized',
    variant: 'arcade_walk_in',
    note: 'Promoted non-blocking 14px #05060e/#ffcf44 opening cinema strips sliding away over 420ms.'
  },
  {
    id: 'P36',
    batchId: 'batch-04',
    flagKey: 'bossKoDrama',
    title: 'Boss KO Letterbox & Strobe Finish',
    outcome: 'productized',
    variant: 'strobe_silhouette',
    note: 'Promoted 140ms Capcom-style dark-ink/white contrast strobe behind final boss blow.'
  },
  {
    id: 'P37',
    batchId: 'batch-04',
    flagKey: 'atmosphericLightingPools',
    title: 'World-Tuned Street Light Pools',
    outcome: 'productized',
    variant: 'soft_pools',
    note: 'Promoted 3 scrolling additive road light pools matched to Glasgow, Berlin & Fantasy palettes.'
  },
  {
    id: 'P38',
    batchId: 'batch-04',
    flagKey: 'weaponDurabilityCue',
    title: 'Last-Hit Weapon Glint & Break Pop',
    outcome: 'rejected',
    variant: 'off',
    note: 'Stripped glint & extra break burst cleanly from Fighter and CombatSystem.'
  },
  {
    id: 'P39',
    batchId: 'batch-04',
    flagKey: 'comboMomentumGlow',
    title: 'High-Combo Foot Sparks & Pedestal Aura',
    outcome: 'rejected',
    variant: 'off',
    note: 'Stripped foot sparks and overdrive aura ring cleanly from Fighter and StageScene.'
  },
  {
    id: 'P40',
    batchId: 'batch-04',
    flagKey: 'bikerEntranceJuice',
    title: 'Biker Headlight Sparks & Tire Skids',
    outcome: 'rejected',
    variant: 'off',
    note: 'Stripped sparks, headlight boost & tire skids cleanly from BikerEnemy.'
  },
  {
    id: 'P41',
    batchId: 'batch-04',
    flagKey: 'foregroundDepthBlur',
    title: 'Smart Foreground Lock Fade & Tint',
    outcome: 'productized',
    variant: 'silhouette_tint',
    note: 'Promoted deep #181c30 twilight silhouette tint on foreground parallax.'
  },
  {
    id: 'P42',
    batchId: 'batch-04',
    flagKey: 'victoryStageFlourish',
    title: 'Stage Clear Spotlight & Team Salute',
    outcome: 'productized',
    variant: 'hero_spotlight',
    note: 'Promoted subtle #05060e backdrop spotlight and 14 rising gold/cyan victory sparks.'
  }
];

export const VISUAL_PITCHES: readonly VisualPitchDef[] = [
  {
    id: 'P89',
    batchId: 'batch-09',
    flagKey: 'raceSpeedFraming',
    title: 'Race edges with speed and depth',
    tagline: 'Bridge pylons and spire buttresses whip past the edges while storms light the horizon.',
    category: 'backgrounds',
    scale: 'M',
    status: 'proposed',
    problemSolved: 'Both race maps are a flat road slab with thin rails. They look sparser than the layered street stages.',
    playtestTip: 'Ride Rift Highway, then Spire Ascent. Watch the edges and the sky; the five lanes should look unchanged.',
    launchQuery: 'stage=w2-r&hero=danny',
    altLaunch: [{ label: 'Spire Ascent', query: 'stage=w3-r&hero=danny' }],
    variants: [
      { id: 'off', label: 'Current look', shortLabel: 'OFF', description: 'Use the existing game behavior.' },
      { id: 'edge_pylons', label: 'Edge pylons', shortLabel: 'PYLONS', description: 'Suspension bridge pylons on the far rail and posts on the near edge. Gothic buttresses rush past the spire flanks.' },
      { id: 'full_horizon', label: 'Full horizon depth', shortLabel: 'HORIZON', description: 'Edge pylons plus a glowing horizon, a mid skyline, storm lightning and light running along the rails.', recommended: true }
    ],
    files: ['src/systems/RaceSpeedFraming.ts', 'src/scenes/HorizontalRaceScene.ts', 'src/scenes/VerticalRaceScene.ts'],
    applyHint: 'Keep the chosen raceSpeedFraming variant as the default race framing, remove the other and retire the flag.'
  },
  {
    id: 'P76',
    batchId: 'batch-08',
    flagKey: 'rollAxis',
    title: 'Grounded shoulder roll',
    tagline: 'Follow the shoulder over the pavement into a planted exit.',
    category: 'animation',
    scale: 'L',
    status: 'proposed',
    problemSolved: 'The tucked drawing floats 15 pixels above the street on Brian and Arin. Danny jumps between silhouettes during the tuck.',
    playtestTip: 'Roll both ways, then try Brian and Arin. Watch the lowest point of the back against the road.',
    launchQuery: 'stage=w1-1&hero=danny',
    altLaunch: [{ label: 'Brian', query: 'stage=w1-1&hero=brian' }, { label: 'Arin', query: 'stage=w1-1&hero=arin' }],
    variants: [
      { id: 'off', label: 'Current look', shortLabel: 'OFF', description: 'Use the existing game behavior.' },
      { id: 'shoulder', label: 'Shoulder turn', shortLabel: 'SHOULDER', description: 'Roll over the shoulder around a measured body pivot. Follow the floor through the tuck, then bring the feet underneath.', recommended: true },
      { id: 'tight_spin', label: 'Tight spin', shortLabel: 'TIGHT', description: 'Enter earlier and rotate farther before a short crouch and stand.' }
    ],
    files: ['src/systems/CombatMotion.ts', 'src/entities/Fighter.ts'],
    applyHint: 'Keep the chosen rollAxis variant, remove its alternate and retire the flag.'
  },
  {
    id: 'P77',
    batchId: 'batch-08',
    flagKey: 'rollTrace',
    title: 'Readable dodge silhouette',
    tagline: 'Keep one body readable during a fast roll.',
    category: 'animation',
    scale: 'M',
    status: 'proposed',
    problemSolved: 'Two cyan copies linger for 180 ms each. At the end of a 260 ms dodge they still show the starting stance.',
    playtestTip: 'Repeat a roll across a bright street and compare the amount of overlap. Combine with P76.',
    launchQuery: 'stage=w1-1&hero=danny',
    altLaunch: [{ label: 'Brian', query: 'stage=w1-1&hero=brian' }, { label: 'Arin', query: 'stage=w1-1&hero=arin' }],
    variants: [
      { id: 'off', label: 'Current look', shortLabel: 'OFF', description: 'Use the existing game behavior.' },
      { id: 'clean', label: 'Clean silhouette', shortLabel: 'CLEAN', description: 'Remove both duplicate bodies and keep the dodging hero fully opaque. Dust still marks movement.', recommended: true },
      { id: 'brief', label: 'Short echo', shortLabel: 'SHORT', description: 'Leave one restrained 75 ms echo in the middle of the roll.' }
    ],
    files: ['src/systems/CombatMotion.ts', 'src/entities/Fighter.ts'],
    applyHint: 'Keep the chosen rollTrace variant, remove its alternate and retire the flag.'
  },
  {
    id: 'P78',
    batchId: 'batch-08',
    flagKey: 'airAnchor',
    title: 'Continuous jump arc',
    tagline: 'Keep the center of the body on its flight path as the kick extends.',
    category: 'animation',
    scale: 'L',
    status: 'proposed',
    problemSolved: 'Frame changes shift the torso by up to 18 pixels on the shorter sheets, especially during takeoff and kick extension.',
    playtestTip: 'Jump and attack near the apex, then repeat just before landing. Follow the hips on Brian.',
    launchQuery: 'stage=w1-1&hero=danny',
    altLaunch: [{ label: 'Brian', query: 'stage=w1-1&hero=brian' }, { label: 'Arin', query: 'stage=w1-1&hero=arin' }],
    variants: [
      { id: 'off', label: 'Current look', shortLabel: 'OFF', description: 'Use the existing game behavior.' },
      { id: 'balanced', label: 'Balanced arc', shortLabel: 'BALANCED', description: 'Correct most of the vertical jump between drawings while preserving some leg-driven movement.', recommended: true },
      { id: 'steady', label: 'Steady center', shortLabel: 'STEADY', description: 'Lock the body center more tightly to the arc and blend out the correction at the floor.' }
    ],
    files: ['src/systems/CombatMotion.ts', 'src/entities/Fighter.ts'],
    applyHint: 'Keep the chosen airAnchor variant, remove its alternate and retire the flag.'
  },
  {
    id: 'P79',
    batchId: 'batch-08',
    flagKey: 'foeFollowThrough',
    title: 'Full strikes on smaller sheets',
    tagline: 'Give older enemies a load, a contact and a return.',
    category: 'animation',
    scale: 'L',
    status: 'proposed',
    problemSolved: 'Most enemies and four bosses have one drawing per attack. They can look fully extended for the whole attack.',
    playtestTip: 'Let the first Subcrawl fighter swing or fight Conehead. Watch for extension at damage time.',
    launchQuery: 'stage=w1-1&hero=danny',
    altLaunch: [{ label: 'Boss', query: 'stage=w1-3&hero=danny&boss=1' }],
    variants: [
      { id: 'off', label: 'Current look', shortLabel: 'OFF', description: 'Use the existing game behavior.' },
      { id: 'guard_return', label: 'Guard return', shortLabel: 'GUARD', description: 'Shift back through guard, step into contact and retreat through guard again.', recommended: true },
      { id: 'step_through', label: 'Step through', shortLabel: 'STEP', description: 'Use a passing stride as the lead-in and hold a deeper lunge after contact.' }
    ],
    files: ['src/systems/CombatMotion.ts', 'src/entities/Enemy.ts'],
    applyHint: 'Keep the chosen foeFollowThrough variant, remove its alternate and retire the flag.'
  },
  {
    id: 'P80',
    batchId: 'batch-08',
    flagKey: 'specialMotion',
    title: 'Special move phrasing',
    tagline: 'Wind up, release and recover with the actual special move.',
    category: 'animation',
    scale: 'M',
    status: 'proposed',
    problemSolved: 'The special animation can run out before the action ends, leaving a static recovery.',
    playtestTip: 'Use Special with and without a direction. Watch the hands at projectile release.',
    launchQuery: 'stage=w1-1&hero=danny',
    altLaunch: [{ label: 'Brian', query: 'stage=w1-1&hero=brian' }, { label: 'Arin', query: 'stage=w1-1&hero=arin' }],
    variants: [
      { id: 'off', label: 'Current look', shortLabel: 'OFF', description: 'Use the existing game behavior.' },
      { id: 'cast_sync', label: 'Cast sync', shortLabel: 'CAST', description: 'Plant before release and let the arms fold back to neutral. Align the defensive spin to its active window.', recommended: true },
      { id: 'full_reach', label: 'Full reach', shortLabel: 'FULL', description: 'Push the body farther through release and hang on the extended pose.' }
    ],
    files: ['src/systems/CombatMotion.ts', 'src/entities/Fighter.ts'],
    applyHint: 'Keep the chosen specialMotion variant, remove its alternate and retire the flag.'
  },
  {
    id: 'P81',
    batchId: 'batch-08',
    flagKey: 'sparkTrails',
    title: 'Tapered contact sparks',
    tagline: 'Replace shrinking rectangles with bright tips and fading curved tails.',
    category: 'combat',
    scale: 'M',
    status: 'proposed',
    problemSolved: 'Tiny straight bars lose their shape as they shrink, especially on repeated light punches.',
    playtestTip: 'Jab, then finish a combo. Compare the direction and fade of the sparks.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Current look', shortLabel: 'OFF', description: 'Use the existing game behavior.' },
      { id: 'silk', label: 'Silk trails', shortLabel: 'SILK', description: 'Draw a narrow fan of curved hot trails with translucent edges and a soft fall.', recommended: true },
      { id: 'spray', label: 'Wide spray', shortLabel: 'WIDE', description: 'Spread a denser fan across a wider angle with more downward pull.' }
    ],
    files: ['src/systems/CombatParticles.ts', 'src/systems/CombatSystem.ts'],
    applyHint: 'Keep the chosen sparkTrails variant, remove its alternate and retire the flag.'
  },
  {
    id: 'P82',
    batchId: 'batch-08',
    flagKey: 'footPlumes',
    title: 'Soft street dust',
    tagline: 'Let shoes lift several layers of dust that settle at different speeds.',
    category: 'combat',
    scale: 'M',
    status: 'proposed',
    problemSolved: 'One stretched sprite repeats at every roll and sprint step.',
    playtestTip: 'Sprint, brake and roll. Watch the dust at the back foot.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Current look', shortLabel: 'OFF', description: 'Use the existing game behavior.' },
      { id: 'haze', label: 'Low haze', shortLabel: 'LOW', description: 'Leave a translucent rolling wake close to the floor.', recommended: true },
      { id: 'billow', label: 'High billow', shortLabel: 'HIGH', description: 'Lift a taller cluster of overlapping clouds behind the shoe.' }
    ],
    files: ['src/systems/CombatParticles.ts', 'src/entities/Fighter.ts'],
    applyHint: 'Keep the chosen footPlumes variant, remove its alternate and retire the flag.'
  },
  {
    id: 'P83',
    batchId: 'batch-08',
    flagKey: 'contactLight',
    title: 'Soft impact core',
    tagline: 'Let the hit flare expand and decay through several layers.',
    category: 'combat',
    scale: 'M',
    status: 'proposed',
    problemSolved: 'The heavy hit cross uses solid bars, square corners and four disconnected ticks.',
    playtestTip: 'Land a finisher or sword hit. Check the visibility of the target behind the flash.',
    launchQuery: 'stage=w1-1&hero=danny&weapon=hero_sword',
    variants: [
      { id: 'off', label: 'Current look', shortLabel: 'OFF', description: 'Use the existing game behavior.' },
      { id: 'lens', label: 'Warm lens', shortLabel: 'WARM', description: 'A small hot core blooms outward with a short lateral flare.', recommended: true },
      { id: 'star', label: 'Star flare', shortLabel: 'STAR', description: 'Four tapered rays open around the contact point with a wider halo.' }
    ],
    files: ['src/systems/CombatParticles.ts', 'src/systems/CombatSystem.ts'],
    applyHint: 'Keep the chosen contactLight variant, remove its alternate and retire the flag.'
  },
  {
    id: 'P84',
    batchId: 'batch-08',
    flagKey: 'landingCloud',
    title: 'Landing pressure wave',
    tagline: 'Split the dust to both sides of a landing.',
    category: 'combat',
    scale: 'M',
    status: 'proposed',
    problemSolved: 'The same flat puff scales up for a jump or a body hitting the floor.',
    playtestTip: 'Jump in place and then knock down an enemy. Compare footprint and duration.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Current look', shortLabel: 'OFF', description: 'Use the existing game behavior.' },
      { id: 'split', label: 'Split plume', shortLabel: 'SPLIT', description: 'Two low dust fronts roll away from the contact and leave the middle clear.', recommended: true },
      { id: 'settle', label: 'Heavy settle', shortLabel: 'HEAVY', description: 'A broader cushion lifts slowly and disperses in place.' }
    ],
    files: ['src/systems/CombatParticles.ts', 'src/scenes/StageScene.ts'],
    applyHint: 'Keep the chosen landingCloud variant, remove its alternate and retire the flag.'
  },
  {
    id: 'P85',
    batchId: 'batch-08',
    flagKey: 'fragmentFlight',
    title: 'Shattering materials',
    tagline: 'Give broken props independent fragments and gravity.',
    category: 'combat',
    scale: 'L',
    status: 'proposed',
    problemSolved: 'One debris drawing grows and slides down as a unit.',
    playtestTip: 'Break the phone booth near the start, then try a crate.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Current look', shortLabel: 'OFF', description: 'Use the existing game behavior.' },
      { id: 'shards', label: 'Long shards', shortLabel: 'LONG', description: 'Slivers turn independently on staggered arcs and fade near the ground.', recommended: true },
      { id: 'chips', label: 'Short chips', shortLabel: 'SHORT', description: 'A denser scatter of short pieces with a low secondary bounce.' }
    ],
    files: ['src/systems/CombatParticles.ts', 'src/systems/CombatSystem.ts'],
    applyHint: 'Keep the chosen fragmentFlight variant, remove its alternate and retire the flag.'
  },
  {
    id: 'P86',
    batchId: 'batch-08',
    flagKey: 'bodyFoley',
    title: 'Fists and body contact',
    tagline: 'Hear a sleeve cut through air and a separate impact on contact.',
    category: 'sound',
    scale: 'L',
    status: 'proposed',
    problemSolved: 'Pitched sweeps on a miss and a hit can make both sound equally heavy.',
    playtestTip: 'Compare the light and heavy hits with the audio buttons, then punch empty air and connect in play.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Current sound', shortLabel: 'OFF', description: 'Use the existing game behavior.' },
      { id: 'leather', label: 'Leather', shortLabel: 'LEATHER', description: 'Dry leather snap over a short chest thump. Misses get a quiet cloth swish.', recommended: true },
      { id: 'cinema', label: 'Cinema', shortLabel: 'CINEMA', description: 'A deeper body resonance with a second slap and a longer low tail.' }
    ],
    files: ['src/audio/combatFoley.ts', 'src/audio/sfx.ts', 'src/audio/fmSynth.ts'],
    applyHint: 'Keep the chosen bodyFoley variant, remove its alternate and retire the flag.'
  },
  {
    id: 'P87',
    batchId: 'batch-08',
    flagKey: 'steelFoley',
    title: 'Blade and pipe contact',
    tagline: 'Separate the sharp edge of steel from the hollow knock of a pipe.',
    category: 'sound',
    scale: 'L',
    status: 'proposed',
    problemSolved: 'Falling electronic tones make metal hits sound similar to power effects.',
    playtestTip: 'Compare sword and pipe impacts with the buttons, then try both weapons.',
    launchQuery: 'stage=w1-1&hero=danny&weapon=hero_sword',
    altLaunch: [{ label: 'Pipe', query: 'stage=w1-1&hero=danny&weapon=lead_pipe' }],
    variants: [
      { id: 'off', label: 'Current sound', shortLabel: 'OFF', description: 'Use the existing game behavior.' },
      { id: 'forged', label: 'Forged steel', shortLabel: 'FORGED', description: 'Short irregular metal resonances over a dense impact. The pipe sounds lower and hollower.', recommended: true },
      { id: 'ringing', label: 'Ringing steel', shortLabel: 'RINGING', description: 'Let the metal partials ring longer with a stronger upper edge.' }
    ],
    files: ['src/audio/combatFoley.ts', 'src/audio/sfx.ts', 'src/audio/fmSynth.ts'],
    applyHint: 'Keep the chosen steelFoley variant, remove its alternate and retire the flag.'
  },
  {
    id: 'P88',
    batchId: 'batch-08',
    flagKey: 'floorFoley',
    title: 'Cloth, boots and pavement',
    tagline: 'Hear the shoulder brush the road before the boot plants.',
    category: 'sound',
    scale: 'L',
    status: 'proposed',
    problemSolved: 'A rising tone runs through the roll and the landing lacks a clear surface texture.',
    playtestTip: 'Compare roll and landing sounds. Try a dodge followed by a jump.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Current sound', shortLabel: 'OFF', description: 'Use the existing game behavior.' },
      { id: 'canvas', label: 'Canvas', shortLabel: 'CANVAS', description: 'Dry fabric friction, a soft shoulder knock and a late shoe scuff.', recommended: true },
      { id: 'grit', label: 'Street grit', shortLabel: 'STREET', description: 'More abrasive road texture and a firmer heel impact.' }
    ],
    files: ['src/audio/combatFoley.ts', 'src/audio/sfx.ts', 'src/audio/fmSynth.ts'],
    applyHint: 'Keep the chosen floorFoley variant, remove its alternate and retire the flag.'
  },
  {
    id: 'P66',
    batchId: 'batch-07',
    flagKey: 'comboPoses',
    title: 'Three strikes, one chain',
    tagline: 'Make the first active tick look like a hit and carry a queued jab straight into the next windup.',
    category: 'combat',
    scale: 'L',
    status: 'proposed',
    problemSolved: 'At 24 fps the first jab reaches full extension after 83 ms. Its hitbox opens at 26 ms. The finisher also loses its last drawing.',
    playtestTip: 'Tap Attack once, then buffer all three hits. Compare the fist at first contact and the shoulders between jabs.',
    launchQuery: 'stage=w1-1&hero=danny',
    altLaunch: [{ label: 'Brian', query: 'stage=w1-1&hero=brian' }],
    variants: [
      { id: 'off', label: 'Current motion', shortLabel: 'OFF', description: 'Current game timing and poses.' },
      { id: 'contact_lock', label: 'Contact lock', shortLabel: 'CONTACT', description: 'Match extension to each active window. Release the shoulder through a recoil pose, skipping neutral on buffered hits.', recommended: true },
      { id: 'power_hold', label: 'Power hold', shortLabel: 'POWER', description: 'Drive farther through each contact and hold the extended limb longer before a shorter return.' }
    ],
    files: ['src/systems/CombatMotion.ts', 'src/entities/Fighter.ts'],
    applyHint: 'Keep the selected comboPoses motion and remove its alternate and flag. Preserve combat timings.'
  },
  {
    id: 'P31',
    batchId: 'batch-05',
    flagKey: 'perfectEvadeDrama',
    title: 'Perfect Dodge Time-Snap & Mirror Phantom',
    tagline: 'Carried over from Batch 04 — reward crisp Just-Evades with slowdown or a shattering echo.',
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
    id: 'P43',
    batchId: 'batch-05',
    flagKey: 'cutscenePanelMotion',
    title: 'Cutscene Panel Pan & Speaker Pulse',
    tagline: 'Give storyboard cutscenes subtle film motion and crisp speaker turn cues.',
    category: 'animation',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'Storyboard panels drift minimally and speaker transitions feel abrupt without frame polish.',
    playtestTip: 'Open the intro cutscene and click through a few lines to watch speaker switches.',
    launchQuery: 'cutscene=intro&hero=danny',
    variants: [
      { id: 'off', label: 'Standard Subtle Drift', shortLabel: 'OFF', description: 'Existing 2.5px breathing drift and static border swap.' },
      { id: 'slow_pan', label: 'Cinematic Pan + Gold Trim', shortLabel: 'PAN', description: '1.035x slow film pan with crisp 1px #ffcf44 horizontal trims.', recommended: true },
      { id: 'speaker_pulse', label: 'Speaker Switch Pulse', shortLabel: 'PULSE', description: 'Portrait & border pop (1.12 -> 1.0) with white flash on speaker change.' }
    ],
    files: ['src/scenes/CutsceneScene.ts'],
    applyHint: 'Promote chosen cutscene motion and remove cutscenePanelMotion flag.'
  },
  {
    id: 'P44',
    batchId: 'batch-05',
    flagKey: 'stageClearRankSlam',
    title: 'Stage Clear Rank Stamp Slam & Halo',
    tagline: 'Make the S/A/B/C rank reveal land like a classic arcade payoff.',
    category: 'ui',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'The grade badge scales in quietly without a punchy celebratory stamp or luminous aura.',
    playtestTip: 'Press Attack or wait for the bonus drain on StageClearScene to watch the rank reveal.',
    launchQuery: 'scene=StageClearScene&stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Standard Rank Scale', shortLabel: 'OFF', description: 'Default 2.1 -> 1.0 ease with 8 tiny sparks.' },
      { id: 'stamp_slam', label: 'Slam + Shake + 10 Sparks', shortLabel: 'SLAM', description: '2.5 -> 1.0 Back.easeOut slam, subtle shake & 10 radial sparks.', recommended: true },
      { id: 'neon_halo', label: 'Pulsing Rank Neon Halo', shortLabel: 'HALO', description: 'Grade-colored additive pulsing halo behind the rank badge.' }
    ],
    files: ['src/scenes/StageClearScene.ts'],
    applyHint: 'Promote chosen rank reveal and remove stageClearRankSlam flag.'
  },
  {
    id: 'P45',
    batchId: 'batch-05',
    flagKey: 'bossSplashDrama',
    title: 'Boss Splash Diagonal Cut & Roar Shake',
    tagline: 'Amplify the 0.9s boss challenger freeze-frame with clean graphic contrast.',
    category: 'animation',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'Boss splash portraits look clean but sit flatly over the center slash ribbon.',
    playtestTip: 'Jump directly into the W1-3 boss encounter to trigger the splash card.',
    launchQuery: 'stage=w1-3&hero=danny&boss=1',
    variants: [
      { id: 'off', label: 'Current Splash Card', shortLabel: 'OFF', description: 'Standard flat ribbon and steady boss portrait.' },
      { id: 'diagonal_cut', label: 'Diagonal Ink Cut + Stripe', shortLabel: 'CUT', description: 'Angled #05060e panel cut & accent speed stripe behind portrait.', recommended: true },
      { id: 'roar_shake', label: 'Roar Micro-Jitter + Pulse', shortLabel: 'ROAR', description: '1.5px fierce jitter & 1.04 scale pulse during the 0.9s hold.' }
    ],
    files: ['src/systems/BossEventDirector.ts'],
    applyHint: 'Promote chosen boss splash drama and remove bossSplashDrama flag.'
  },
  {
    id: 'P46',
    batchId: 'batch-05',
    flagKey: 'assistCallFlash',
    title: 'Tag Assist Arrival Beam & Twin Echo',
    tagline: 'Make drive-by partner cameos read immediately inside crowded brawls.',
    category: 'features',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'When pressing Assist amidst chaos, the arriving teammate can briefly blend into the crowd.',
    playtestTip: 'Press Assist (Q/L/R/K or tag assist key) during Wave 1 on W1-1.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Standard Dash Ghosts', shortLabel: 'OFF', description: 'Default 3 horizontal accent dash-in ghosts.' },
      { id: 'accent_beam', label: 'Vertical Arrival Beam', shortLabel: 'BEAM', description: 'Crisp additive vertical arrival beam + expanding landing ring.', recommended: true },
      { id: 'twin_echo', label: 'Rising Twin Silhouettes', shortLabel: 'ECHO', description: '2 glowing silhouette echoes rising behind the arriving teammate.' }
    ],
    files: ['src/systems/TeamAssistSystem.ts'],
    applyHint: 'Promote chosen assist entry cue and remove assistCallFlash flag.'
  },
  {
    id: 'P47',
    batchId: 'batch-05',
    flagKey: 'guardClashSparks',
    title: 'Guard Clash Cross & Armor-Break Wave',
    tagline: 'Give blocked swings and shattered super armor sharper pixel-snapped clarity.',
    category: 'combat',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'Blocks and armor breaks trigger sparks, but lack a crisp geometric clash signature.',
    playtestTip: 'Fight a blocking or armored enemy / boss on W1-3.',
    launchQuery: 'stage=w1-3&hero=danny&boss=1',
    variants: [
      { id: 'off', label: 'Standard Block Sparks', shortLabel: 'OFF', description: 'Existing hit sparks and cyan/gold popup only.' },
      { id: 'shield_clash', label: 'Deflection X + 8 Shards', shortLabel: 'CLASH', description: 'Cyan/white X clash on block & 8 angular gold shards on break.', recommended: true },
      { id: 'knock_wave', label: 'Clash + Break Shock Ring', shortLabel: 'WAVE', description: 'Adds expanding #ffcf44 shock ring when breaking super armor.' }
    ],
    files: ['src/systems/CombatSystem.ts'],
    applyHint: 'Promote chosen guard/armor clash visual and remove guardClashSparks flag.'
  },
  {
    id: 'P48',
    batchId: 'batch-05',
    flagKey: 'healPickupAura',
    title: 'Heal & 1UP Pickup Rise Aura',
    tagline: 'Reward grabbing haggis, Irn-Bru, or 1UPs with a crisp restorative lift.',
    category: 'readability',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'Healing feels instant and flat beyond the text popup and pickup frame.',
    playtestTip: 'Start W1-1 hurt (demoHp=55) and smash a crate or grab dropped food.',
    launchQuery: 'stage=w1-1&hero=danny&demoHp=55',
    variants: [
      { id: 'off', label: 'Popup Text Only', shortLabel: 'OFF', description: 'Standard collect flash and +HP popup.' },
      { id: 'emerald_rise', label: 'Rising Restorative Motes', shortLabel: 'RISE', description: '6 pixel-snapped emerald/white (gold for 1UP) sparks lifting skyward.', recommended: true },
      { id: 'soft_glow', label: 'Soft Ground Pulse Ring', shortLabel: 'GLOW', description: 'Expanding additive restorative ground ring around feet.' }
    ],
    files: ['src/systems/FighterController.ts'],
    applyHint: 'Promote chosen heal aura and remove healPickupAura flag.'
  },
  {
    id: 'P49',
    batchId: 'batch-05',
    flagKey: 'specialCastRipple',
    title: 'Special Cast Bloom Ripple & Contrast Flash',
    tagline: 'Give defensive and offensive specials an unmistakable launch beat.',
    category: 'combat',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'Specials spawn a burst FX sprite, but lack a crisp shockwave or brief dark contrast beat.',
    playtestTip: 'Trigger defensive or offensive special (Special key) on W1-1.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Standard Burst FX', shortLabel: 'OFF', description: 'Default hero burst sprite and subtle spotlight.' },
      { id: 'bloom_ripple', label: 'Concentric Bloom Ripples', shortLabel: 'RIPPLE', description: '2 concentric additive rings plus 6 radial hero-accent sparks.', recommended: true },
      { id: 'flash_frame', label: 'Brief Contrast Flash', shortLabel: 'FLASH', description: 'Subtle 75ms #05060e backdrop flash (0.24 alpha) behind hero.' }
    ],
    files: ['src/systems/FighterController.ts'],
    applyHint: 'Promote chosen special cast flourish and remove specialCastRipple flag.'
  },
  {
    id: 'P50',
    batchId: 'batch-05',
    flagKey: 'rainFloorRipples',
    title: 'Wet Pavement Ripples & Mist Sheen',
    tagline: 'Subtle grounded life on rainy Glasgow and Berlin streets without clutter.',
    category: 'backgrounds',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'Falling rain passes through the street cleanly, but the asphalt shows zero raindrop contact.',
    playtestTip: 'Walk down rainy Glasgow W1-1 or neon Kreuzberg W2-1.',
    launchQuery: 'stage=w1-1&hero=danny',
    altLaunch: [{ label: 'Berlin Rain', query: 'stage=w2-1&hero=brian' }],
    variants: [
      { id: 'off', label: 'Static Wet Road', shortLabel: 'OFF', description: 'Existing rain streaks and soft pools only.' },
      { id: 'subtle_puddles', label: 'Expanding Puddle Ripples', shortLabel: 'RIPPLES', description: '5 pooled expanding cyan/white ellipses on wet street presets.', recommended: true },
      { id: 'mist_shimmer', label: 'Drifting Neon Sheen', shortLabel: 'SHEEN', description: '5 subtle horizontal 26x1 additive pavement sheen glints.' }
    ],
    files: ['src/systems/StageParallaxRenderer.ts'],
    applyHint: 'Promote chosen wet pavement micro-FX and remove rainFloorRipples flag.'
  },
  {
    id: 'P51',
    batchId: 'batch-05',
    flagKey: 'heavyHitCameraKick',
    title: 'Directional Heavy-Hit Camera Kick',
    tagline: 'Add crisp horizontal recoil along the punch direction on finishers and armor breaks.',
    category: 'combat',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'Omnidirectional shake feels noisy; a directional 2.8px kick sells weighty momentum.',
    playtestTip: 'Land heavy unarmed finishers, step-3 weapon hits, or armor breaks in W1-1.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Omnidirectional Shake Only', shortLabel: 'OFF', description: 'Existing random camera shake without directional bias.' },
      { id: 'directional_kick', label: 'Directional 2.8px Kick', shortLabel: 'KICK', description: 'Snaps camera +/-2.8px along hit direction, decaying over 90ms.', recommended: true },
      { id: 'punch_zoom', label: 'Kick + Micro Hit Zoom', shortLabel: 'ZOOM', description: 'Pairs directional kick with crisp 1.018 zoom pulse (120ms).' }
    ],
    files: ['src/scenes/StageScene.ts', 'src/systems/CombatSystem.ts'],
    applyHint: 'Promote chosen heavy-hit camera kick and remove heavyHitCameraKick flag.'
  },
  {
    id: 'P52',
    batchId: 'batch-05',
    flagKey: 'titleBackdropAlive',
    title: 'Title Screen Glow & Sweeping Spotlights',
    tagline: 'Subtle ambient polish behind the arcade title menu and hero trio.',
    category: 'atmosphere',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'The static painted title backdrop sits calmly behind animated heroes and rain.',
    playtestTip: 'Inspect the Title Screen and move the menu cursor up and down.',
    launchQuery: 'scene=TitleScene',
    variants: [
      { id: 'off', label: 'Static Title Backdrop', shortLabel: 'OFF', description: 'Current rain streaks and bitmap menu cursor only.' },
      { id: 'neon_breathe', label: 'Horizon Glow + Menu Bar', shortLabel: 'GLOW', description: 'Breathing cyan horizon wash + gold active row highlight bar.', recommended: true },
      { id: 'spotlight_sweep', label: 'Sweeping Stage Beams', shortLabel: 'BEAMS', description: '2 low-alpha additive sweeping triangles behind the hero trio.' }
    ],
    files: ['src/scenes/TitleScene.ts'],
    applyHint: 'Promote chosen title backdrop polish and remove titleBackdropAlive flag.'
  },
  {
    id: 'P53',
    batchId: 'batch-05',
    flagKey: 'knockdownDustWave',
    title: 'Heavy Knockdown Shock Ring & Contact Flash',
    tagline: 'Ground hard slam landings with a crisp expanding ring and pebbles.',
    category: 'combat',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'Heavy knockdowns trigger dust and a small shake, which reads mildly during busy fights.',
    playtestTip: 'Finish a combo or back-throw a Corner Punk onto the asphalt in W1-1.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Dust Puff Only', shortLabel: 'OFF', description: 'Standard land thud, dust puff and light shake.' },
      { id: 'crisp_ring', label: 'Gold Ring + Hop Pebbles', shortLabel: 'RING', description: 'Expanding #ffcf44 ground ellipse plus 3 hopping 2x2 pebbles.', recommended: true },
      { id: 'impact_flash', label: 'Ring + Contact Line Flash', shortLabel: 'FLASH', description: 'Adds crisp 65ms 28x2 white/ink impact line on heavy touch.' }
    ],
    files: ['src/scenes/StageScene.ts'],
    applyHint: 'Promote chosen heavy knockdown ground FX and remove knockdownDustWave flag.'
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
