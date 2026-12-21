/**
 * Multi-Batch Visual Pitch Registry (Studio-only, excluded from prod/standalone builds).
 *
 * Batch 01 (P01-P12), Batch 02 (P13-P24), Batch 03 (P25-P30), and Batch 04 (P32-P42) are resolved & archived.
 * Batch 05 (P31 + P43-P53) and Batch 07 (P66-P75) are active. Batch 06 is resolved.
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
    id: 'batch-07',
    number: 7,
    title: 'Batch 07: Combat in Motion',
    subtitle: '10 animation studies across the entire fight. Slow the loop or step one frame at a time to compare contact and recovery.',
    createdAt: '2026-12-21',
    status: 'active',
    pitchIds: ['P66', 'P67', 'P68', 'P69', 'P70', 'P71', 'P72', 'P73', 'P74', 'P75']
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
    id: 'P67',
    batchId: 'batch-07',
    flagKey: 'stridePhase',
    title: 'One stride across walk and sprint',
    tagline: 'Keep the same foot forward as speed changes or a wall stops travel.',
    category: 'animation',
    scale: 'M',
    status: 'proposed',
    problemSolved: 'Minimum animation speed makes feet cycle at a wall. Switching gait also restarts the lead foot.',
    playtestTip: 'Walk into the screen edge, then double-tap and hold a direction. Watch the feet when sprint ends.',
    launchQuery: 'stage=w1-1&hero=danny',
    altLaunch: [{ label: 'Brian', query: 'stage=w1-1&hero=brian' }],
    variants: [
      { id: 'off', label: 'Current motion', shortLabel: 'OFF', description: 'Current game timing and poses.' },
      { id: 'distance_lock', label: 'Distance lock', shortLabel: 'DISTANCE', description: 'Advance the cycle by distance actually travelled. Preserve phase between the ten walk drawings and the sprint cycle.', recommended: true },
      { id: 'plant_hold', label: 'Plant holds', shortLabel: 'PLANT', description: 'Spend longer on each planted foot and move through the passing poses faster at the same speed.' }
    ],
    files: ['src/systems/CombatMotion.ts', 'src/entities/Fighter.ts'],
    applyHint: 'Keep the selected stridePhase motion and remove its alternate and flag. Preserve combat timings.'
  },
  {
    id: 'P68',
    batchId: 'batch-07',
    flagKey: 'groundTransitions',
    title: 'Brake and pivot',
    tagline: 'Put weight on the trailing foot before returning to guard or pushing the other way.',
    category: 'animation',
    scale: 'M',
    status: 'proposed',
    problemSolved: 'Releasing direction immediately replaces the stride with idle. A reversal mirrors an extended leg in one tick.',
    playtestTip: 'Sprint, release, then reverse while walking. Press Attack during the brake to check that it interrupts immediately.',
    launchQuery: 'stage=w1-1&hero=danny',
    altLaunch: [{ label: 'Brian', query: 'stage=w1-1&hero=brian' }],
    variants: [
      { id: 'off', label: 'Current motion', shortLabel: 'OFF', description: 'Current game timing and poses.' },
      { id: 'quick_plant', label: 'Quick plant', shortLabel: 'QUICK', description: 'Bridge through a short planted stance with a two-pixel weight transfer.', recommended: true },
      { id: 'deep_pivot', label: 'Deep pivot', shortLabel: 'DEEP', description: 'Use a deeper knee bend, a longer transfer and a distinct push-off before resuming the stride.' }
    ],
    files: ['src/systems/CombatMotion.ts', 'src/entities/Fighter.ts'],
    applyHint: 'Keep the selected groundTransitions motion and remove its alternate and flag. Preserve combat timings.'
  },
  {
    id: 'P69',
    batchId: 'batch-07',
    flagKey: 'rollPhases',
    title: 'Tuck, roll and stand',
    tagline: 'Give the tucked body room to rotate and finish with both feet underneath.',
    category: 'animation',
    scale: 'M',
    status: 'proposed',
    problemSolved: 'Six drawings at 20 fps need 300 ms. The roll ends at 260 ms, so the final plant barely registers.',
    playtestTip: 'Roll repeatedly in both directions. Compare the last third of each roll and the return to idle.',
    launchQuery: 'stage=w1-1&hero=danny',
    altLaunch: [{ label: 'Brian', query: 'stage=w1-1&hero=brian' }],
    variants: [
      { id: 'off', label: 'Current motion', shortLabel: 'OFF', description: 'Current game timing and poses.' },
      { id: 'travel_roll', label: 'Travel roll', shortLabel: 'TRAVEL', description: 'Sample the roll by distance along its fast and braking phases, reserving the last stretch for the plant.', recommended: true },
      { id: 'low_roll', label: 'Low roll', shortLabel: 'LOW', description: 'Compress entry, stay tucked through the midpoint and spring from a lower exit.' }
    ],
    files: ['src/systems/CombatMotion.ts', 'src/entities/Fighter.ts'],
    applyHint: 'Keep the selected rollPhases motion and remove its alternate and flag. Preserve combat timings.'
  },
  {
    id: 'P70',
    batchId: 'batch-07',
    flagKey: 'bladePath',
    title: 'Continuous weapon arcs',
    tagline: 'Coordinate the wrist, grip, hips and feet across a three-swing sequence.',
    category: 'combat',
    scale: 'L',
    status: 'proposed',
    problemSolved: 'The current angle changes formula at frame boundaries. The blade can jump backwards while the body continues forward.',
    playtestTip: 'Swing the sword three times, then try the slower pipe. Follow the tip through the return stroke.',
    launchQuery: 'stage=w1-1&hero=danny&weapon=hero_sword',
    altLaunch: [{ label: 'Heavy pipe', query: 'stage=w1-1&hero=danny&weapon=lead_pipe' }],
    variants: [
      { id: 'off', label: 'Current motion', shortLabel: 'OFF', description: 'Current game timing and poses.' },
      { id: 'flow_cut', label: 'Flow cut', shortLabel: 'FLOW', description: 'Sweep continuously through the active window with a controlled return to the ready angle.', recommended: true },
      { id: 'weight_cut', label: 'Weighted cut', shortLabel: 'WEIGHTED', description: 'Delay the wrist behind the hips, then carry a wider overshoot and a heavier return.' }
    ],
    files: ['src/systems/CombatMotion.ts', 'src/entities/Fighter.ts', 'src/data/weaponSockets.ts'],
    applyHint: 'Keep the selected bladePath motion and remove its alternate and flag. Preserve combat timings.'
  },
  {
    id: 'P71',
    batchId: 'batch-07',
    flagKey: 'airPoses',
    title: 'Takeoff to touchdown',
    tagline: 'Use the remaining flight to stage a kick, retraction and landing.',
    category: 'animation',
    scale: 'M',
    status: 'proposed',
    problemSolved: 'The kick animation can finish high in the air or stay extended into landing. Its first contact is earlier than the extended boot.',
    playtestTip: 'Attack immediately after jumping, then repeat late on the way down. Also try a jump with a sword.',
    launchQuery: 'stage=w1-1&hero=danny',
    altLaunch: [{ label: 'Sword', query: 'stage=w1-1&hero=danny&weapon=hero_sword' }],
    variants: [
      { id: 'off', label: 'Current motion', shortLabel: 'OFF', description: 'Current game timing and poses.' },
      { id: 'arc_match', label: 'Arc match', shortLabel: 'ARC', description: 'Extend on the active tick, tuck after recovery and reach for the ground on descent.', recommended: true },
      { id: 'late_tuck', label: 'Late tuck', shortLabel: 'LATE', description: 'Keep the attack stretched through more of the window and delay preparation for touchdown.' }
    ],
    files: ['src/systems/CombatMotion.ts', 'src/entities/Fighter.ts'],
    applyHint: 'Keep the selected airPoses motion and remove its alternate and flag. Preserve combat timings.'
  },
  {
    id: 'P72',
    batchId: 'batch-07',
    flagKey: 'throwDuet',
    title: 'Paired lift and release',
    tagline: 'Coordinate both bodies from the clinch through release and the last turn before landing.',
    category: 'combat',
    scale: 'L',
    status: 'proposed',
    problemSolved: 'The lift jumps to raised hands immediately. A free-running spin can reach the ground head first.',
    playtestTip: 'Grab a Corner Punk with Throw, then hold a direction and attack. Compare forward and back throws in open space.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Current motion', shortLabel: 'OFF', description: 'Current game timing and poses.' },
      { id: 'single_turn', label: 'Single turn', shortLabel: 'SINGLE', description: 'Load the legs before lifting. Turn the victim once over the flight and open into the landing pose.', recommended: true },
      { id: 'double_turn', label: 'Double turn', shortLabel: 'DOUBLE', description: 'Snap into the lift earlier, spin twice and open later for a faster finish.' }
    ],
    files: ['src/systems/CombatMotion.ts', 'src/entities/Fighter.ts', 'src/entities/Enemy.ts'],
    applyHint: 'Keep the selected throwDuet motion and remove its alternate and flag. Preserve combat timings.'
  },
  {
    id: 'P73',
    batchId: 'batch-07',
    flagKey: 'fallPoses',
    title: 'Flight, contact and rise',
    tagline: 'Let gravity direct the knockdown on both sides of the fight.',
    category: 'animation',
    scale: 'L',
    status: 'proposed',
    problemSolved: 'A fixed-rate fall can display a flat body well before contact. The jump from prone to upright skips the weight transfer.',
    playtestTip: 'Land a finisher on a Corner Punk and take a knockdown as Danny. Watch the first floor contact and last frames before standing.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Current motion', shortLabel: 'OFF', description: 'Current game timing and poses.' },
      { id: 'breakfall', label: 'Breakfall', shortLabel: 'BREAKFALL', description: 'Match rotation to vertical speed, settle on impact, then use a low brace before returning to guard.', recommended: true },
      { id: 'long_fall', label: 'Long fall', shortLabel: 'LONG', description: 'Hold the airborne silhouette deeper into descent and keep the grounded pause longer before a quick rise.' }
    ],
    files: ['src/systems/CombatMotion.ts', 'src/entities/Fighter.ts', 'src/entities/Enemy.ts'],
    applyHint: 'Keep the selected fallPoses motion and remove its alternate and flag. Preserve combat timings.'
  },
  {
    id: 'P74',
    batchId: 'batch-07',
    flagKey: 'enemyFootwork',
    title: 'Backpedals and lane changes',
    tagline: 'Make retreat, approach and crowd movement read as distinct footwork.',
    category: 'animation',
    scale: 'M',
    status: 'proposed',
    problemSolved: 'Waiting enemies face their target even when moving away, so their feet play forward during a retreat.',
    playtestTip: 'Walk toward a waiting pair, then back away. Watch their feet while they adjust lanes and turn at the edge.',
    launchQuery: 'stage=w1-1&hero=danny',
    altLaunch: [{ label: 'Boss', query: 'stage=w1-3&hero=danny&boss=1' }],
    variants: [
      { id: 'off', label: 'Current motion', shortLabel: 'OFF', description: 'Current game timing and poses.' },
      { id: 'backstep', label: 'Backstep', shortLabel: 'BACKSTEP', description: 'Reverse the walk cycle on retreats and advance it only with actual movement.', recommended: true },
      { id: 'shuffle', label: 'Guard shuffle', shortLabel: 'GUARD', description: 'Use short alternating steps when retreating or crossing lanes, with a full stride on approach.' }
    ],
    files: ['src/systems/CombatMotion.ts', 'src/entities/Enemy.ts'],
    applyHint: 'Keep the selected enemyFootwork motion and remove its alternate and flag. Preserve combat timings.'
  },
  {
    id: 'P75',
    batchId: 'batch-07',
    flagKey: 'enemyContact',
    title: 'Enemy strike choreography',
    tagline: 'Align enemy hands and feet with the instant damage or a projectile is released.',
    category: 'combat',
    scale: 'L',
    status: 'proposed',
    problemSolved: 'A Corner Punk extends a fist after 83 ms, but the melee callback fires around 160 ms. Bosses use a different number of drawings.',
    playtestTip: 'Stand in reach of a Corner Punk, then try the boss. Watch the attacking limb when damage is dealt.',
    launchQuery: 'stage=w1-1&hero=danny',
    altLaunch: [{ label: 'Boss', query: 'stage=w1-3&hero=danny&boss=1' }],
    variants: [
      { id: 'off', label: 'Current motion', shortLabel: 'OFF', description: 'Current game timing and poses.' },
      { id: 'strike_sync', label: 'Strike sync', shortLabel: 'STRIKE', description: 'Build to the actual melee or cast event, extend on that tick and ease back through the recovery drawings.', recommended: true },
      { id: 'commit', label: 'Committed strike', shortLabel: 'COMMITTED', description: 'Shift more weight into the hit and hold the extension before returning to guard.' }
    ],
    files: ['src/systems/CombatMotion.ts', 'src/entities/Enemy.ts'],
    applyHint: 'Keep the selected enemyContact motion and remove its alternate and flag. Preserve combat timings.'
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
