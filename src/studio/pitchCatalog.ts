/**
 * Multi-Batch Visual Pitch Registry (Studio-only, excluded from prod/standalone builds).
 *
 * Batch 01 (P01-P12) and Batch 02 (P13-P24) are resolved & archived in RESOLVED_PITCHES.
 * Batch 03 (P25-P30) is active: Grapple, Beat-in-Place & Throw System.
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
    id: 'batch-03',
    number: 3,
    title: 'Batch 03: Grapple, Beat-in-Place & Throw System',
    subtitle: 'Active pilot on Danny (100f) + Corner Punk (30f V4) — pick how grabbing, knees, throws, reactions & bowling feel.',
    createdAt: '2026-12-21',
    status: 'active',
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
  }
];

export const VISUAL_PITCHES: readonly VisualPitchDef[] = [
  {
    id: 'P25',
    batchId: 'batch-03',
    flagKey: 'grappleEntryMode',
    title: 'Grapple Entry Mode (Walk vs Dedicated Grab)',
    tagline: 'Choose between walk-in auto-clinch, manual grab button, or both.',
    category: 'features',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'Unarmed throw/grab button previously did nothing when no pickup was nearby, while walk-in auto-grapple could feel accidental.',
    playtestTip: 'In W1-1, walk close to a Corner Punk or press V / I / T / M unarmed near him.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Current Walk-In Only', shortLabel: 'OFF', description: 'Tight 26x15px walk-in auto-grapple only.' },
      { id: 'button_plus_walk', label: 'Button + Walk-In', shortLabel: 'BTN+WALK', description: 'Walk-in clinch plus unarmed Grab button (48x18px).', recommended: true },
      { id: 'manual_grab_only', label: 'Manual Grab Only', shortLabel: 'MANUAL', description: 'Disables accidental walk-ins; unarmed Grab button reaches 52x20px.' },
      { id: 'snappy_auto', label: 'Snappy Auto-Magnet', shortLabel: 'AUTO+', description: 'Wider 34x18px walk-in magnet clinch plus button grab.' }
    ],
    files: ['src/systems/FighterController.ts', 'src/entities/Fighter.ts'],
    applyHint: 'Promote chosen grapple entry rules and remove grappleEntryMode flag.'
  },
  {
    id: 'P26',
    batchId: 'batch-03',
    flagKey: 'grappleBeatStyle',
    title: 'Beat-in-Place Knee Cadence & Auto-Throw',
    tagline: 'Control how many clinch knees you land before throwing.',
    category: 'combat',
    scale: 'M',
    status: 'proposed',
    problemSolved: 'Clinch knee strikes previously had zero animation and forced a rigid 2-knee auto-throw.',
    playtestTip: 'Grab a Corner Punk and tap Attack repeatedly while neutral, then compare with holding Back/Forward.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Classic 2 Knees + Throw', shortLabel: 'OFF', description: '2 knees then 3rd tap throws automatically.' },
      { id: 'sor_three_piece', label: 'SoR Three-Piece (+15%)', shortLabel: '3-PIECE', description: 'Crisp 150ms knee cadence; 3rd tap launches with +15% throw bonus.', recommended: true },
      { id: 'rapid_pummel', label: 'Rapid 4-Knee Pummel', shortLabel: 'PUMMEL', description: 'Fast 115ms knees (up to 4) extending clinch timeout by +280ms/hit.' },
      { id: 'hold_for_throw', label: 'Hold For Manual Throw', shortLabel: 'MANUAL', description: 'Neutral Attack never auto-throws; throw with Back/Forward+Attack or V.' }
    ],
    files: ['src/systems/FighterController.ts'],
    applyHint: 'Promote chosen clinch beat cadence and remove grappleBeatStyle flag.'
  },
  {
    id: 'P27',
    batchId: 'batch-03',
    flagKey: 'grappleThrowArc',
    title: 'Overhead Back-Throw, Power Slam & Vault',
    tagline: 'Upgrade instant throws into 2-stage overhead arc choreography.',
    category: 'animation',
    scale: 'L',
    status: 'proposed',
    problemSolved: 'Throws previously teleported victims straight into flight on frame 0 without lifting overhead.',
    playtestTip: 'Grab a Corner Punk and press Back+Attack, Forward+Attack, Down+Attack (Slam), or Jump (Vault).',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Instant Throw (Legacy Timing)', shortLabel: 'OFF', description: 'Immediate throw without overhead hoist pause.' },
      { id: 'overhead_back_suplex', label: 'Overhead Back-Throw', shortLabel: 'OVERHEAD', description: '145ms overhead lift arc (f91+f27) before launching (f26+f28).', recommended: true },
      { id: 'power_slam_choice', label: 'Overhead + Down Power Slam', shortLabel: 'SLAM', description: 'Adds Down+Attack overhead slam with radial ground shockwave.' },
      { id: 'vault_behind_sor', label: 'Jump Vault Behind + Suplex', shortLabel: 'VAULT', description: 'Jump in clinch vaults over enemy for +20% back-suplex throw.' }
    ],
    files: ['src/systems/FighterController.ts', 'src/entities/Enemy.ts', 'src/scenes/StageScene.ts'],
    applyHint: 'Promote chosen throw choreography and remove grappleThrowArc flag.'
  },
  {
    id: 'P28',
    batchId: 'batch-03',
    flagKey: 'grappleVictimAnim',
    title: 'Grabbed Victim Struggle & Break Tension',
    tagline: 'Show struggle wriggle and subtle timeout strain on held enemies.',
    category: 'animation',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'Held enemies previously froze silently on hurt frame with no feedback before breaking free.',
    playtestTip: 'Grab a Corner Punk and wait ~2s without attacking to see the struggle & break cue.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Base 2f Struggle Loop', shortLabel: 'OFF', description: 'Clean f24/f25 sprite struggle loop without shake.' },
      { id: 'struggle_and_gut', label: 'Wriggle + Gut Recoil', shortLabel: 'WRIGGLE', description: 'Subtle +/-1px wriggle and crisp gut recoil shake on knees.', recommended: true },
      { id: 'tension_shiver', label: 'Shiver + Break Ticks', shortLabel: 'SHIVER', description: 'Adds shiver and tiny pixel-snapped #ffcf44 collar ticks in final 0.7s.' }
    ],
    files: ['src/entities/Enemy.ts', 'src/systems/FighterController.ts'],
    applyHint: 'Promote chosen victim reaction polish and remove grappleVictimAnim flag.'
  },
  {
    id: 'P29',
    batchId: 'batch-03',
    flagKey: 'grappleBowlingJuice',
    title: 'Thrown Bowling Chain & Crash Skid',
    tagline: 'Make thrown enemies plow cleanly through crowds behind you.',
    category: 'combat',
    scale: 'M',
    status: 'proposed',
    problemSolved: 'Thrown enemies feel flat when flying through groups and landing on asphalt.',
    playtestTip: 'Lure 2-3 Corner Punks close together and back-throw one straight through the pack.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Standard Bowling Hit', shortLabel: 'OFF', description: 'Normal knockback path and 22 base bowling damage.' },
      { id: 'bowling_chain', label: 'Chain Echoes & Escalation', shortLabel: 'CHAIN', description: 'Wider lane, +4 dmg/pin, cyan/gold echoes & 32ms hitstop.', recommended: true },
      { id: 'heavy_skid_crash', label: 'Heavy Asphalt Skid Crash', shortLabel: 'SKID', description: 'Longer ground slide, 4-puff gold/dust crash burst & heavy shake.' }
    ],
    files: ['src/systems/CombatSystem.ts', 'src/entities/Enemy.ts'],
    applyHint: 'Promote chosen bowling juice and remove grappleBowlingJuice flag.'
  },
  {
    id: 'P30',
    batchId: 'batch-03',
    flagKey: 'grappleImpactPolish',
    title: 'UI-Aligned Knee Glint & Throw Curtain',
    tagline: 'Subtle pixel-snapped impact feedback matched to the retro UI palette.',
    category: 'readability',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'Clinch hits and overhead throws share the same generic spark as normal jabs.',
    playtestTip: 'Land 2 knees and a throw on a Corner Punk — zero HUD bloat, pure pixel impact.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Standard Sparks', shortLabel: 'OFF', description: 'Default hit_light / hit_heavy sprites only.' },
      { id: 'subtle_crunch', label: 'Crisp Knee Glint + Shake', shortLabel: 'CRUNCH', description: '#ffcf44/#05060e pixel cross-glint, 52ms hitstop & crisp shake.', recommended: true },
      { id: 'cinematic_throw', label: 'Throw Curtain + Release Streak', shortLabel: 'CINEMA', description: 'Adds brief 0.22 dim curtain during hoist & #48e0f0 throw streak.' }
    ],
    files: ['src/systems/FighterController.ts'],
    applyHint: 'Promote chosen grapple impact polish and remove grappleImpactPolish flag.'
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
