/**
 * Multi-Batch Visual Pitch Registry (Studio-only, excluded from prod/standalone builds).
 *
 * Batch 01 (P01-P12), Batch 02 (P13-P24), Batch 03 (P25-P30), Batch 04 (P32-P42), Batch 06 (P54-P65) and Batch 08 (P76-P88) are resolved & archived.
 * Batch 05 (P31 + P43-P53), Batch 07 (P66) and Batch 09 (P89-P102) are active.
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
    title: 'Batch 09: Super Power Mode, Power HUD & Combat Craft',
    subtitle: 'Hold-Special Super Power-Up drama, blasts, auras, underfoot enemy & hero power HUD, throw shock, weapon bloom, and stage ambience.',
    createdAt: '2026-12-21',
    status: 'active',
    pitchIds: ['P89', 'P90', 'P91', 'P92', 'P93', 'P94', 'P95', 'P96', 'P97', 'P98', 'P99', 'P100', 'P101', 'P102']
  },
  {
    id: 'batch-08',
    number: 8,
    title: 'Batch 08: Motion, particles and combat sound (Resolved)',
    subtitle: 'Archived: 12 productized (P76-P79, P81-P88) · 1 rejected & stripped (P80 specialMotion).',
    createdAt: '2026-12-21',
    status: 'resolved',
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
  { id: 'P76', batchId: 'batch-08', flagKey: 'rollAxis', title: 'Grounded shoulder roll', outcome: 'productized', variant: 'shoulder', note: '' },
  { id: 'P77', batchId: 'batch-08', flagKey: 'rollTrace', title: 'Readable dodge silhouette', outcome: 'productized', variant: 'clean', note: '' },
  { id: 'P78', batchId: 'batch-08', flagKey: 'airAnchor', title: 'Continuous jump arc', outcome: 'productized', variant: 'balanced', note: '' },
  { id: 'P79', batchId: 'batch-08', flagKey: 'foeFollowThrough', title: 'Full strikes on smaller sheets', outcome: 'productized', variant: 'guard_return', note: '' },
  { id: 'P80', batchId: 'batch-08', flagKey: 'specialMotion', title: 'Special move phrasing', outcome: 'rejected', variant: 'off', note: '' },
  { id: 'P81', batchId: 'batch-08', flagKey: 'sparkTrails', title: 'Tapered contact sparks', outcome: 'productized', variant: 'silk', note: '' },
  { id: 'P82', batchId: 'batch-08', flagKey: 'footPlumes', title: 'Soft street dust', outcome: 'productized', variant: 'haze', note: '' },
  { id: 'P83', batchId: 'batch-08', flagKey: 'contactLight', title: 'Soft impact core', outcome: 'productized', variant: 'lens', note: '' },
  { id: 'P84', batchId: 'batch-08', flagKey: 'landingCloud', title: 'Landing pressure wave', outcome: 'productized', variant: 'split', note: '' },
  { id: 'P85', batchId: 'batch-08', flagKey: 'fragmentFlight', title: 'Shattering materials', outcome: 'productized', variant: 'shards', note: '' },
  { id: 'P86', batchId: 'batch-08', flagKey: 'bodyFoley', title: 'Fists and body contact', outcome: 'productized', variant: 'cinema', note: '' },
  { id: 'P87', batchId: 'batch-08', flagKey: 'steelFoley', title: 'Blade and pipe contact', outcome: 'productized', variant: 'ringing', note: '' },
  { id: 'P88', batchId: 'batch-08', flagKey: 'floorFoley', title: 'Cloth, boots and pavement', outcome: 'productized', variant: 'grit', note: '' },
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
    flagKey: 'superCinema',
    title: 'Super Time-Slow & Darkening Drama',
    tagline: 'Dial the slow-motion eclipse and letterbox freeze when unleashing Super Power-Up Mode.',
    category: 'features',
    scale: 'L',
    status: 'proposed',
    problemSolved: 'Activating Super needs to freeze the room and scream power before the Mega-Beam lands.',
    playtestTip: 'Hold Special (C/L/H or Pad Y) at full 3 pips — or press C+Z — during wave 1 on W1-1.',
    launchQuery: 'stage=w1-1&hero=danny',
    altLaunch: [{ label: 'Boss Room', query: 'stage=w1-3&hero=danny&boss=1' }],
    variants: [
      { id: 'off', label: 'Balanced Cinema', shortLabel: 'BASE', description: '740ms 0.20x world slow-mo, 0.74 veil darkening, and gold-trimmed letterbox bars.' },
      { id: 'time_eclipse', label: 'Time Eclipse', shortLabel: 'ECLIPSE', description: 'Deeper 860ms 0.12x slow-mo, 0.84 blackout veil, 1.08x zoom, and horizontal light-cut flash.', recommended: true },
      { id: 'neon_overdrive', label: 'Neon Overdrive', shortLabel: 'OVERDRIVE', description: 'Electric cobalt veil with flashing cyan/gold letterbox trims and speedline bands.' }
    ],
    files: ['src/scenes/StageScene.ts'],
    applyHint: 'Keep chosen superCinema timing/grade and retire the flag.'
  },
  {
    id: 'P90',
    batchId: 'batch-09',
    flagKey: 'superBlastStyle',
    title: 'Super Mega-Beam vs Global Nova',
    tagline: 'Choose between a focused screen-clearing beam or an 8-pillar arena-wide strike.',
    category: 'combat',
    scale: 'L',
    status: 'proposed',
    problemSolved: 'Compare directional laser dominance against hitting every enemy anywhere on screen.',
    playtestTip: 'Hold Special (C/L/H or Pad Y) at full 3 pips — or press C+Z — with enemies spread across W1-1.',
    launchQuery: 'stage=w1-1&hero=danny',
    altLaunch: [{ label: 'Boss Room', query: 'stage=w1-3&hero=danny&boss=1' }],
    variants: [
      { id: 'off', label: 'Starlight Mega-Beam', shortLabel: 'BEAM', description: '460x48px directional additive beam with 5 traveling power rings and 3 multi-hit ticks.' },
      { id: 'prism_cannon', label: 'Prism Cannon', shortLabel: 'PRISM', description: 'Wider 58px mega-cannon with a lingering additive golden floor scorch band.', recommended: true },
      { id: 'nova_storm', label: 'Global Nova Storm', shortLabel: 'NOVA', description: '8 vertical sky-pillars raining down on every living enemy anywhere on screen.' }
    ],
    files: ['src/scenes/StageScene.ts', 'src/systems/FighterController.ts'],
    applyHint: 'Keep chosen superBlastStyle payoff and retire the flag.'
  },
  {
    id: 'P91',
    batchId: 'batch-09',
    flagKey: 'superAuraStyle',
    title: 'Encore Power-Up Aura Signature',
    tagline: 'Keep the hero unmistakably supercharged throughout the 8s Encore Groove buff.',
    category: 'features',
    scale: 'M',
    status: 'proposed',
    problemSolved: 'After the Super blast finishes, players should instantly see they deal +25% damage and move 18% faster.',
    playtestTip: 'Hold Special (C/L/H or Pad Y) at full 3 pips — or press C+Z — then walk and combo during Encore.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Gold Halo & Echoes', shortLabel: 'BASE', description: 'Pulsing gold ground halo, gold/cyan afterimages while moving, and rising star motes.' },
      { id: 'star_sovereign', label: 'Star Sovereign', shortLabel: 'STARS', description: '4 orbiting diamond stars around the torso with bolder 0.50-alpha afterimages.', recommended: true },
      { id: 'flame_stride', label: 'Flame Stride', shortLabel: 'STRIDE', description: 'Glowing golden ground streaks kicked behind each step while sprinting or walking.' }
    ],
    files: ['src/entities/Fighter.ts'],
    applyHint: 'Keep chosen superAuraStyle visual signifier and retire the flag.'
  },
  {
    id: 'P92',
    batchId: 'batch-09',
    flagKey: 'superChargeCue',
    title: 'Hold-Special Charge Telegraph',
    tagline: 'Show energy gathering during the 220ms Hold Special window before Super detonates.',
    category: 'animation',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'Holding Special feels far more deliberate when energy visibly collapses onto the hero.',
    playtestTip: 'At full 3 pips, hold Special (C/L/H or Pad Y) and release right before or after detonation.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Contracting Gold Ring', shortLabel: 'BASE', description: 'Single tightening golden ellipse under the hero from 85ms to 220ms.' },
      { id: 'converge_ring', label: 'Converging Sparks', shortLabel: 'SPARKS', description: '6 rotating gold/cyan sparks vacuum inward toward the hero center while charging.', recommended: true },
      { id: 'pillar_build', label: 'Rising Light Column', shortLabel: 'PILLAR', description: 'Thin additive beam widens and shifts cyan to gold as charge approaches release.' }
    ],
    files: ['src/entities/Fighter.ts'],
    applyHint: 'Keep chosen superChargeCue buildup and retire the flag.'
  },
  {
    id: 'P93',
    batchId: 'batch-09',
    flagKey: 'throwImpactSpec',
    title: 'Thrown Enemy Air & Skid Craft',
    tagline: 'Give the new V4 airborne throw frames extra velocity lines and landing skid dust.',
    category: 'animation',
    scale: 'M',
    status: 'proposed',
    problemSolved: 'Thrown enemies hurtle cleanly now; wind-cuts or landing skids amplify weight and bowling hits.',
    playtestTip: 'Walk close or press Grab (V/I) on a Corner Punk on W1-1 and throw forward or back.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Clean Flight Frames', shortLabel: 'OFF', description: 'Existing V4 flight poses and baseline dust landing only.' },
      { id: 'bowling_shock', label: 'Air Wind-Cut & Ring', shortLabel: 'SHOCK', description: 'Sharp trailing speed chevron during flight plus an expanding impact ring on bowling crashes.', recommended: true },
      { id: 'skid_furrow', label: 'Touchdown Skid Wake', shortLabel: 'SKID', description: '3 staggered dust puffs sliding behind the enemy body at ground contact.' }
    ],
    files: ['src/entities/Enemy.ts'],
    applyHint: 'Keep chosen throwImpactSpec polish and retire the flag.'
  },
  {
    id: 'P94',
    batchId: 'batch-09',
    flagKey: 'heroCapeFlow',
    title: 'Sprint Ribbons & Attack Rim Glint',
    tagline: 'Add kinetic motion trails on sprints/blitzes or a clean white rim flash on finishers.',
    category: 'animation',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'Fast movement and heavy weapon cleaves gain sharper arcade readability without clutter.',
    playtestTip: 'Double-tap to sprint, blitz, or land a combo finisher on W1-1.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Baseline Sprites', shortLabel: 'OFF', description: 'Standard hero sprites with existing finisher ghosts only.' },
      { id: 'velocity_echo', label: 'Accent Speed Ribbons', shortLabel: 'RIBBON', description: 'Additive horizontal hero-colored ribbons trailing sprints, jump kicks, and blitzes.', recommended: true },
      { id: 'hero_rim', label: 'Peak Attack Rim Flash', shortLabel: 'RIM', description: 'Brief 70ms white silhouette rim glow at peak impact frames of finishers and step-3 swings.' }
    ],
    files: ['src/entities/Fighter.ts'],
    applyHint: 'Keep chosen heroCapeFlow polish and retire the flag.'
  },
  {
    id: 'P95',
    batchId: 'batch-09',
    flagKey: 'bossPhaseSurge',
    title: 'Boss Phase Enrage Surge',
    tagline: 'Make 66% and 33% boss HP phase transitions erupt with unmistakable menace.',
    category: 'combat',
    scale: 'M',
    status: 'proposed',
    problemSolved: 'Boss phase changes currently emit a single small ring that can vanish under hit sparks.',
    playtestTip: 'Fight Conehead on W1-3 and knock his HP below 66% to trigger Phase 2.',
    launchQuery: 'stage=w1-3&hero=danny&boss=1',
    variants: [
      { id: 'off', label: 'Single Phase Ring', shortLabel: 'OFF', description: 'Existing single expanding aura ring and steady ember particles.' },
      { id: 'wrath_pillar', label: 'Wrath Sky Pillar', shortLabel: 'PILLAR', description: 'Tall additive boss-colored pillar flashes upward on phase break.', recommended: true },
      { id: 'crimson_shock', label: 'Dark Shockwave & Sparks', shortLabel: 'SHOCK', description: 'High-contrast dark ground shock ring plus 8 rising vertical embers.' }
    ],
    files: ['src/entities/Enemy.ts'],
    applyHint: 'Keep chosen bossPhaseSurge burst and retire the flag.'
  },
  {
    id: 'P96',
    batchId: 'batch-09',
    flagKey: 'weaponImpactBloom',
    title: 'Weapon Contact Bloom & Steel Spray',
    tagline: 'Separate heavy blade/pipe hits from bare-handed strikes with distinct luminous bursts.',
    category: 'combat',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'Melee weapon contact deserves a crisp horizontal flare or hot flying steel specks.',
    playtestTip: 'Slash enemies on W1-1 using the starter sword.',
    launchQuery: 'stage=w1-1&hero=danny&weapon=hero_sword',
    variants: [
      { id: 'off', label: 'Standard Hit Flare', shortLabel: 'OFF', description: 'Uses existing productized contact lens flare and silk sparks.' },
      { id: 'blade_flare', label: 'Horizontal Blade Flare', shortLabel: 'FLARE', description: 'Sharp 34px horizontal additive flash streak aligned along the weapon swing.', recommended: true },
      { id: 'steel_sparks', label: 'Hot Steel Spray', shortLabel: 'STEEL', description: '6 angular white/gold metallic specks fanning off the struck target.' }
    ],
    files: ['src/systems/CombatSystem.ts'],
    applyHint: 'Keep chosen weaponImpactBloom accent and retire the flag.'
  },
  {
    id: 'P97',
    batchId: 'batch-09',
    flagKey: 'neonHorizonPulse',
    title: 'Storefront Glow & Skyline Beacons',
    tagline: 'Add subtle rhythmic lighting life to midground architecture and distant towers.',
    category: 'backgrounds',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'Midground facades stay uniformly lit; gentle storefront pulses or beacons add depth.',
    playtestTip: 'Walk across Glasgow W1-1 or neon Kreuzberg W2-1 and watch the upper facades.',
    launchQuery: 'stage=w2-1&hero=danny',
    altLaunch: [{ label: 'Glasgow', query: 'stage=w1-1&hero=danny' }],
    variants: [
      { id: 'off', label: 'Static Facades', shortLabel: 'OFF', description: 'Existing parallax bands and progressive sky tinting only.' },
      { id: 'storefront_glow', label: 'Breathing Storefronts', shortLabel: 'GLOW', description: '4 pooled additive neon washes gently pulsing along midground storefronts.', recommended: true },
      { id: 'skyline_strobe', label: 'Distant Tower Beacons', shortLabel: 'BEACONS', description: '4 crisp red/cyan blinking aircraft beacons across the far skyline.' }
    ],
    files: ['src/systems/StageParallaxRenderer.ts'],
    applyHint: 'Keep chosen neonHorizonPulse ambience and retire the flag.'
  },
  {
    id: 'P98',
    batchId: 'batch-09',
    flagKey: 'ambientStageLife',
    title: 'Drifting City Wisps & Street Embers',
    tagline: 'Light pooled atmospheric motes gliding between midground facades and the fighters.',
    category: 'atmosphere',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'Gives dry and neon streets subtle foreground-to-midground air depth without screen clutter.',
    playtestTip: 'Pause between waves on W1-1 or W2-1 and watch the mid-height air lane.',
    launchQuery: 'stage=w1-1&hero=danny',
    altLaunch: [{ label: 'Berlin', query: 'stage=w2-1&hero=danny' }],
    variants: [
      { id: 'off', label: 'Weather Only', shortLabel: 'OFF', description: 'Existing preset rain/particles only.' },
      { id: 'city_drift', label: 'Horizontal Air Wisps', shortLabel: 'WISPS', description: '3 soft pale cyan/cream wisps drifting gently across the mid-height lane.', recommended: true },
      { id: 'ember_motes', label: 'Rising Street Embers', shortLabel: 'EMBERS', description: '3 warm gold/orange glowing sparks slowly rising from the curb.' }
    ],
    files: ['src/systems/StageParallaxRenderer.ts'],
    applyHint: 'Keep chosen ambientStageLife motes and retire the flag.'
  },
  {
    id: 'P99',
    batchId: 'batch-09',
    flagKey: 'finisherZoomCut',
    title: 'KO Impact Snap Zoom & Contrast Cut',
    tagline: 'Punctuate heavy finisher and weapon step-3 KOs with a snappy arcade punctuation beat.',
    category: 'combat',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'Combo finishers and sword KOs hit hard but can share the same camera cadence as light KOs.',
    playtestTip: 'Finish enemies with a 3-hit combo ender or weapon swing 3 on W1-1.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Standard KO Beat', shortLabel: 'OFF', description: 'Existing hitstop, letterbox KO bars, and camera shake.' },
      { id: 'snap_zoom', label: '1.05x Snap Zoom', shortLabel: 'ZOOM', description: 'Quick 160ms punch-in camera zoom pulse on heavy/finisher KOs.', recommended: true },
      { id: 'ko_freeze_cut', label: 'Brief Ink Contrast Cut', shortLabel: 'CUT', description: 'Crisp 95ms dark-ink flash rectangle behind the KO blow.' }
    ],
    files: ['src/systems/CombatSystem.ts'],
    applyHint: 'Keep chosen finisherZoomCut punctuation and retire the flag.'
  },
  {
    id: 'P100',
    batchId: 'batch-09',
    flagKey: 'superAudioDrama',
    title: 'Super Power-Up Audio Drop',
    tagline: 'Compare the Super fanfare mix against a deeper bass drop or brighter synth swell.',
    category: 'sound',
    scale: 'M',
    status: 'proposed',
    problemSolved: 'Audio should match the darkened slow-mo eclipse when Super Power-Up Mode triggers.',
    playtestTip: 'Use the A/B audio audition buttons here, then hold Special at full 3 pips in sandbox.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Current Super Mix', shortLabel: 'OFF', description: 'Existing FM synth brass/star chord fanfare.' },
      { id: 'arena_drop', label: 'Arena Bass Drop', shortLabel: 'DROP', description: 'Sub-bass time-stop drop followed by the star fanfare punch.', recommended: true },
      { id: 'synth_surge', label: 'Bright Synth Surge', shortLabel: 'SURGE', description: 'Rising stereo shimmer sweep peaking straight into the Mega-Beam.' }
    ],
    files: ['src/audio/sfx.ts'],
    applyHint: 'Keep chosen superAudioDrama audio mix and retire the flag.'
  },
  {
    id: 'P101',
    batchId: 'batch-09',
    flagKey: 'enemyPowerDisplay',
    title: 'Enemy Health & Armor Underfoot / Top Bar',
    tagline: 'Replace the big bottom-left enemy slab with clean underfoot bars and a compact top bar.',
    category: 'ui',
    scale: 'L',
    status: 'proposed',
    problemSolved: 'The 268x44 bottom-left enemy box sits over gameplay and pulls eyes away from where you are fighting.',
    playtestTip: 'Hit a Corner Punk on W1-1, then try Conehead Boss on W1-3 and compare sightlines.',
    launchQuery: 'stage=w1-1&hero=danny',
    altLaunch: [{ label: 'Boss Room', query: 'stage=w1-3&hero=danny&boss=1' }],
    variants: [
      { id: 'off', label: 'Bottom-Left Panel', shortLabel: 'LEGACY', description: 'Existing 268x44 bottom-left enemy HP & armor box.' },
      { id: 'underfoot_clean', label: 'Underfoot + Boss Top', shortLabel: 'UNDERFOOT', description: 'Damaged foes show crisp multi-bar HP & armor pips underfoot; bosses dock compactly in the top header (centered slim pill in 2P).', recommended: true },
      { id: 'top_compact', label: 'Top Compact + Slivers', shortLabel: 'TOP', description: 'Last-hit foe docks in the compact top-right header (or slim 2P top pill) with minimal 2px underfoot damage slivers.' }
    ],
    files: ['src/entities/Enemy.ts', 'src/scenes/HudScene.ts'],
    applyHint: 'Keep chosen enemyPowerDisplay layout and retire the flag.'
  },
  {
    id: 'P102',
    batchId: 'batch-09',
    flagKey: 'heroPowerHud',
    title: 'Hero Power-Level & Charge Readout',
    tagline: 'Make 3-pip Special charge, Hold-for-Super readiness, and Encore Power unmistakable on the HUD.',
    category: 'ui',
    scale: 'L',
    status: 'proposed',
    problemSolved: 'The thin 4px strip barely separates 1 pip, 3 pips ready, Hold charging, and active +25% Encore Power.',
    playtestTip: 'Spend 1 pip with tap C, refill/watch pips light up, then hold C at full 3 pips for Encore.',
    launchQuery: 'stage=w1-1&hero=danny',
    altLaunch: [{ label: 'Boss Room', query: 'stage=w1-3&hero=danny&boss=1' }],
    variants: [
      { id: 'off', label: 'Classic Thin Bar', shortLabel: 'LEGACY', description: 'Existing 4px strip with SP/MAX micro-badge (now shows PWR during Encore).' },
      { id: 'power_gauge', label: '3-Cell Power Gauge', shortLabel: 'CELLS', description: '3 distinct segmented Star Power cells plus LV0/LV1/LV2/HOLD C/PWR +25% tier readout and reactive portrait border.', recommended: true },
      { id: 'compact_crest', label: 'Side Crest + Feet Pips', shortLabel: 'CREST', description: 'Compacted 38x38 portrait flanked by 3 glowing power diamonds plus a tiny 3-pip / Encore meter underfoot.' }
    ],
    files: ['src/scenes/HudScene.ts', 'src/entities/Fighter.ts', 'src/systems/BrawlerHud.ts', 'src/scenes/StageScene.ts'],
    applyHint: 'Keep chosen heroPowerHud readout and retire the flag.'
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
