/**
 * Multi-Batch Visual Pitch Registry (Studio-only, excluded from prod/standalone builds).
 *
 * Batch 01 (P01-P12) and Batch 02 (P13-P24) are resolved & archived in RESOLVED_PITCHES.
 * VISUAL_PITCHES stays empty until Batch 03 is generated.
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

export const VISUAL_PITCHES: readonly VisualPitchDef[] = [];

export function getPitchesForBatch(batchId: string): VisualPitchDef[] {
  return VISUAL_PITCHES.filter((p) => p.batchId === batchId);
}

export function getResolvedForBatch(batchId: string): ResolvedPitchRecord[] {
  return RESOLVED_PITCHES.filter((r) => r.batchId === batchId);
}

export function getPitchById(id: string): VisualPitchDef | undefined {
  return VISUAL_PITCHES.find((p) => p.id === id);
}
