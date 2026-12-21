/**
 * Multi-Batch Visual Pitch Registry (Studio-only, excluded from prod/standalone builds).
 *
 * Batches 01-09 are resolved & archived. Batch 10 (P103-P114) is active.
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
    id: 'batch-10',
    number: 10,
    title: 'Batch 10: Hero Supers, Scenes, Co-Op & Boss Craft',
    subtitle: 'Unique Brian & Arin supers, Character Select & World Map life, compact combo HUD, enemy spawns, co-op link cues, boss mood/finale/audio, pickups & race turbo feel.',
    createdAt: '2026-12-21',
    status: 'active',
    pitchIds: ['P103', 'P104', 'P105', 'P106', 'P107', 'P108', 'P109', 'P110', 'P111', 'P112', 'P113', 'P114']
  },
  {
    id: 'batch-09',
    number: 9,
    title: 'Batch 09: Super Power Mode, Power HUD & Combat Craft (Resolved)',
    subtitle: 'Archived: 9 productized (incl. P99 slight zoom & P101 smaller top/2P HUD) · 5 rejected & stripped.',
    createdAt: '2026-12-21',
    status: 'resolved',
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
    title: 'Batch 07: Combat in Motion (Resolved)',
    subtitle: 'Archived: all 10 motions productized (incl. P66 comboPoses contact_lock).',
    createdAt: '2026-12-21',
    status: 'resolved',
    pitchIds: ['P66', 'P67', 'P68', 'P69', 'P70', 'P71', 'P72', 'P73', 'P74', 'P75']
  },
  {
    id: 'batch-06',
    number: 6,
    title: 'Batch 06: Combat Polish & Brawler Mastery (Resolved)',
    subtitle: 'Archived: combo steps and crowd spacing shipped. Ten experiments removed.',
    createdAt: '2026-12-21',
    status: 'resolved',
    pitchIds: ['P54', 'P55', 'P56', 'P57', 'P58', 'P59', 'P60', 'P61', 'P62', 'P63', 'P64', 'P65']
  },
  {
    id: 'batch-05',
    number: 5,
    title: 'Batch 05: Scenes, Hit Feel, Atmosphere & Combat Polish (Resolved)',
    subtitle: 'Archived: all 12 subtle scene, combat & atmosphere flourishes productized (P31, P43-P53).',
    createdAt: '2026-12-21',
    status: 'resolved',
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
  { id: 'P89', batchId: 'batch-09', flagKey: 'superCinema', title: 'Super Time-Slow & Darkening Drama', outcome: 'productized', variant: 'time_eclipse', note: '860ms 0.12x slow-mo, 0.84 veil darkening, 1.08x zoom, light-cut flash.' },
  { id: 'P90', batchId: 'batch-09', flagKey: 'superBlastStyle', title: 'Super Mega-Beam vs Global Nova', outcome: 'productized', variant: 'prism_cannon', note: 'Closed with recommended 58px Prism Cannon and golden ground scorch.' },
  { id: 'P91', batchId: 'batch-09', flagKey: 'superAuraStyle', title: 'Encore Power-Up Aura Signature', outcome: 'productized', variant: 'star_sovereign', note: '4 orbiting diamond stars and bolder 0.50-alpha Encore afterimages.' },
  { id: 'P92', batchId: 'batch-09', flagKey: 'superChargeCue', title: 'Hold-Special Charge Telegraph', outcome: 'productized', variant: 'converge_ring', note: '6 converging gold/cyan sparks during the 220ms Hold Special window.' },
  { id: 'P93', batchId: 'batch-09', flagKey: 'throwImpactSpec', title: 'Thrown Enemy Air & Skid Craft', outcome: 'rejected', variant: 'off', note: 'Stripped wind-cut chevrons and landing skid furrow.' },
  { id: 'P94', batchId: 'batch-09', flagKey: 'heroCapeFlow', title: 'Sprint Ribbons & Attack Rim Glint', outcome: 'rejected', variant: 'off', note: 'Stripped velocity ribbons and rim flash.' },
  { id: 'P95', batchId: 'batch-09', flagKey: 'bossPhaseSurge', title: 'Boss Phase Enrage Surge', outcome: 'rejected', variant: 'off', note: 'Stripped wrath pillar and dark shock ring.' },
  { id: 'P96', batchId: 'batch-09', flagKey: 'weaponImpactBloom', title: 'Weapon Contact Bloom & Steel Spray', outcome: 'rejected', variant: 'off', note: 'Stripped horizontal blade flare and steel spray.' },
  { id: 'P97', batchId: 'batch-09', flagKey: 'neonHorizonPulse', title: 'Storefront Glow & Skyline Beacons', outcome: 'productized', variant: 'storefront_glow', note: '4 pooled additive breathing storefront washes.' },
  { id: 'P98', batchId: 'batch-09', flagKey: 'ambientStageLife', title: 'Drifting City Wisps & Street Embers', outcome: 'rejected', variant: 'off', note: 'Stripped drifting city wisps and street embers.' },
  { id: 'P99', batchId: 'batch-09', flagKey: 'finisherZoomCut', title: 'KO Impact Snap Zoom & Contrast Cut', outcome: 'productized', variant: 'snap_zoom (slight)', note: 'Tweaked to a subtle 1.018x 95ms snap zoom and light 0.10 veil fade.' },
  { id: 'P100', batchId: 'batch-09', flagKey: 'superAudioDrama', title: 'Super Power-Up Audio Drop', outcome: 'productized', variant: 'synth_surge', note: 'Closed with selected bright rising synth surge mix.' },
  { id: 'P101', batchId: 'batch-09', flagKey: 'enemyPowerDisplay', title: 'Enemy Health & Armor Underfoot / Top Bar', outcome: 'productized', variant: 'top_compact (smaller + 2P)', note: 'Smaller 148x26/30 top-right header in 1P, ultra-compact 136x15 top pill in 2P, slim 2px underfoot damage sliver.' },
  { id: 'P102', batchId: 'batch-09', flagKey: 'heroPowerHud', title: 'Hero Power-Level & Charge Readout', outcome: 'productized', variant: 'compact_crest', note: '38x38 portrait with 3 side power gems plus compact underfoot 3-pip/Encore bar.' },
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
  { id: 'P66', batchId: 'batch-07', flagKey: 'comboPoses', title: 'Three strikes, one chain', outcome: 'productized', variant: 'contact_lock', note: 'Closed off with recommended contact_lock frame alignment.' },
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
  { id: 'P31', batchId: 'batch-05', flagKey: 'perfectEvadeDrama', title: 'Perfect Dodge Time-Snap & Mirror Phantom', outcome: 'productized', variant: 'time_snap', note: 'Closed off with 135ms 0.38x slow-mo beat and cyan echo.' },
  { id: 'P43', batchId: 'batch-05', flagKey: 'cutscenePanelMotion', title: 'Cutscene Panel Pan & Speaker Pulse', outcome: 'productized', variant: 'slow_pan', note: 'Closed off with 1.035x slow pan and gold trims.' },
  { id: 'P44', batchId: 'batch-05', flagKey: 'stageClearRankSlam', title: 'Stage Clear Rank Stamp Slam & Halo', outcome: 'productized', variant: 'stamp_slam', note: 'Closed off with 2.5 -> 1.0 slam, shake, and 10 sparks.' },
  { id: 'P45', batchId: 'batch-05', flagKey: 'bossSplashDrama', title: 'Boss Splash Diagonal Cut & Roar Shake', outcome: 'productized', variant: 'diagonal_cut', note: 'Closed off with diagonal ink panel cut and accent stripe.' },
  { id: 'P46', batchId: 'batch-05', flagKey: 'assistCallFlash', title: 'Tag Assist Arrival Beam & Twin Echo', outcome: 'productized', variant: 'accent_beam', note: 'Closed off with vertical arrival beam and landing ring.' },
  { id: 'P47', batchId: 'batch-05', flagKey: 'guardClashSparks', title: 'Guard Clash Cross & Armor-Break Wave', outcome: 'productized', variant: 'shield_clash', note: 'Closed off with cyan/white X clash and 8 break shards.' },
  { id: 'P48', batchId: 'batch-05', flagKey: 'healPickupAura', title: 'Heal & 1UP Pickup Rise Aura', outcome: 'productized', variant: 'emerald_rise', note: 'Closed off with 6 rising restorative sparks.' },
  { id: 'P49', batchId: 'batch-05', flagKey: 'specialCastRipple', title: 'Special Cast Bloom Ripple & Contrast Flash', outcome: 'productized', variant: 'bloom_ripple', note: 'Closed off with concentric additive rings and radial sparks.' },
  { id: 'P50', batchId: 'batch-05', flagKey: 'rainFloorRipples', title: 'Wet Pavement Ripples & Mist Sheen', outcome: 'productized', variant: 'subtle_puddles', note: 'Closed off with 5 pooled expanding wet pavement ellipses.' },
  { id: 'P51', batchId: 'batch-05', flagKey: 'heavyHitCameraKick', title: 'Directional Heavy-Hit Camera Kick', outcome: 'productized', variant: 'directional_kick', note: 'Closed off with 2.8px directional recoil kick.' },
  { id: 'P52', batchId: 'batch-05', flagKey: 'titleBackdropAlive', title: 'Title Screen Glow & Sweeping Spotlights', outcome: 'productized', variant: 'neon_breathe', note: 'Closed off with breathing horizon wash and gold active menu bar.' },
  { id: 'P53', batchId: 'batch-05', flagKey: 'knockdownDustWave', title: 'Heavy Knockdown Shock Ring & Contact Flash', outcome: 'productized', variant: 'crisp_ring', note: 'Closed off with expanding gold ellipse and 3 hopping pebbles.' },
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
    id: 'P103',
    batchId: 'batch-10',
    flagKey: 'brianSuperStyle',
    title: 'Brian Unique Super Finale',
    tagline: 'Give Ninja Brian his own unmistakable Shadow Eclipse or Shuriken Vortex super.',
    category: 'features',
    scale: 'L',
    status: 'proposed',
    problemSolved: 'All three heroes currently share Danny Starlight Prism Cannon when holding Special at 3 pips.',
    playtestTip: 'Start W1-1 as Brian and hold Special (C/L/H or Pad Y) at full 3 pips.',
    launchQuery: 'stage=w1-1&hero=brian',
    altLaunch: [{ label: 'Boss Room', query: 'stage=w1-3&hero=brian&boss=1' }],
    variants: [
      { id: 'off', label: 'Shared Prism Cannon', shortLabel: 'SHARED', description: 'Uses the shared productized Prism Cannon beam.' },
      { id: 'shadow_eclipse', label: 'Shadow Eclipse', shortLabel: 'ECLIPSE', description: 'Deep indigo ink veil with crisp white/cyan horizontal iaijutsu slash arcs tearing across the wave.', recommended: true },
      { id: 'shuriken_vortex', label: 'Shuriken Vortex', shortLabel: 'VORTEX', description: 'Orbiting cyan/violet shuriken ring spinning out from Brian and shredding nearby foes.' }
    ],
    files: ['src/systems/FighterController.ts', 'src/scenes/StageScene.ts'],
    applyHint: 'Keep chosen Brian super choreography and retire brianSuperStyle.'
  },
  {
    id: 'P104',
    batchId: 'batch-10',
    flagKey: 'arinSuperStyle',
    title: 'Arin Unique Super Finale',
    tagline: 'Give Arin an explosive Rage Quake or spinning Grump Cyclone super.',
    category: 'features',
    scale: 'L',
    status: 'proposed',
    problemSolved: 'Arin deserves a brawling, hot-headed signature payoff distinct from Danny and Brian.',
    playtestTip: 'Start W1-1 as Arin and hold Special (C/L/H or Pad Y) at full 3 pips.',
    launchQuery: 'stage=w1-1&hero=arin',
    altLaunch: [{ label: 'Boss Room', query: 'stage=w1-3&hero=arin&boss=1' }],
    variants: [
      { id: 'off', label: 'Shared Prism Cannon', shortLabel: 'SHARED', description: 'Uses the shared productized Prism Cannon beam.' },
      { id: 'rage_quake', label: 'Rage Quake', shortLabel: 'QUAKE', description: 'Ground-splitting crimson/gold shockwaves slamming outward with rising stone shards.', recommended: true },
      { id: 'grump_cyclone', label: 'Grump Cyclone', shortLabel: 'CYCLONE', description: 'Towering swirling crimson/gold vortex column pulling debris up around Arin.' }
    ],
    files: ['src/systems/FighterController.ts', 'src/scenes/StageScene.ts'],
    applyHint: 'Keep chosen Arin super choreography and retire arinSuperStyle.'
  },
  {
    id: 'P105',
    batchId: 'batch-10',
    flagKey: 'charSelectPolish',
    title: 'Character Select Stage Spotlight',
    tagline: 'Elevate the arcade hero select screen with subtle spotlight framing or roster motion.',
    category: 'ui',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'Hero selection cards sit evenly lit with minimal contrast between focused and idle fighters.',
    playtestTip: 'Open CharacterSelectScene and cycle between Danny, Brian, and Arin.',
    launchQuery: 'scene=CharacterSelectScene',
    variants: [
      { id: 'off', label: 'Current Grid', shortLabel: 'OFF', description: 'Existing static character select backdrop and cards.' },
      { id: 'stage_spotlight', label: 'Stage Spotlight', shortLabel: 'SPOT', description: 'Soft gold/cyan vertical spotlight cone behind the focused hero card.', recommended: true },
      { id: 'roster_preview', label: 'Roster Pulse Trim', shortLabel: 'PULSE', description: 'Crisp animated gold corner framing and subtle hover bounce on selection.' }
    ],
    files: ['src/scenes/CharacterSelectScene.ts'],
    applyHint: 'Keep chosen select-screen framing and retire charSelectPolish.'
  },
  {
    id: 'P106',
    batchId: 'batch-10',
    flagKey: 'worldMapLive',
    title: 'World Map Route Pulse & Clouds',
    tagline: 'Give the Glasgow-to-Spire campaign map living travel cues without UI noise.',
    category: 'backgrounds',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'The overworld map image and route nodes sit completely still between stages.',
    playtestTip: 'Open WorldMapScene and inspect the route line and upper sky band.',
    launchQuery: 'scene=WorldMapScene',
    variants: [
      { id: 'off', label: 'Static Map', shortLabel: 'OFF', description: 'Existing static map nodes and background.' },
      { id: 'route_pulse', label: 'Route Beacon Pulse', shortLabel: 'PULSE', description: 'Soft traveling gold beacon dots along the active campaign route.', recommended: true },
      { id: 'sky_clouds', label: 'Drifting Cloud Wisps', shortLabel: 'CLOUDS', description: 'Low-alpha drifting sky wisps gliding across the top map horizon.' }
    ],
    files: ['src/scenes/WorldMapScene.ts'],
    applyHint: 'Keep chosen world map ambience and retire worldMapLive.'
  },
  {
    id: 'P107',
    batchId: 'batch-10',
    flagKey: 'comboStyleShift',
    title: 'Combo Counter Compact & Rank Glow',
    tagline: 'Refine the active hit-combo badge to feel sleeker and match the retro palette.',
    category: 'ui',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'High combos can read louder and cleaner with tighter framing or rank-tinted glow.',
    playtestTip: 'Chain 5-15 hits on W1-1 and watch the top combo badge update.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Standard Badge', shortLabel: 'OFF', description: 'Existing combo counter plate and decay bar.' },
      { id: 'compact_ticker', label: 'Compact Ticker', shortLabel: 'SLIM', description: 'Tighter #05060e ticker strip with a thin high-contrast cyan/gold decay line.', recommended: true },
      { id: 'rank_glow', label: 'Rank-Tinted Glow', shortLabel: 'GLOW', description: 'Border and bar escalate cyan -> gold -> crimson as the hit count climbs.' }
    ],
    files: ['src/scenes/HudScene.ts'],
    applyHint: 'Keep chosen combo badge style and retire comboStyleShift.'
  },
  {
    id: 'P108',
    batchId: 'batch-10',
    flagKey: 'enemySpawnEntry',
    title: 'Enemy Spawn Entry Polish',
    tagline: 'Replace stiff walk-ins with snappy edge dashes or shadowy street drops.',
    category: 'animation',
    scale: 'M',
    status: 'proposed',
    problemSolved: 'Wave reinforcements walk onto screen slowly before engaging the brawl.',
    playtestTip: 'Clear enemies on W1-1 and watch the next reinforcement wave enter the lane.',
    launchQuery: 'stage=w1-1&hero=danny',
    variants: [
      { id: 'off', label: 'Standard Walk-In', shortLabel: 'OFF', description: 'Existing constant-speed horizontal edge entry.' },
      { id: 'edge_dash', label: 'Edge Dash Skid', shortLabel: 'DASH', description: 'Brisk horizontal dash entry with a subtle cyan/dust arrival cue.', recommended: true },
      { id: 'shadow_drop', label: 'Sky Drop Entry', shortLabel: 'DROP', description: 'Vertical drop-in onto the shadow with a crisp touchdown dust puff.' }
    ],
    files: ['src/entities/Enemy.ts'],
    applyHint: 'Keep chosen enemy entry choreography and retire enemySpawnEntry.'
  },
  {
    id: 'P109',
    batchId: 'batch-10',
    flagKey: 'coopLinkCue',
    title: 'Co-Op & Tag-Swap Link Cue',
    tagline: 'Spotlight mid-combo tag swaps and simultaneous 2P double-team hits.',
    category: 'features',
    scale: 'M',
    status: 'proposed',
    problemSolved: 'Tagging mid-combo or landing a 2P pincer attack feels just like a normal single hit.',
    playtestTip: 'Hit a foe then press Swap (E/U), or play 2P Co-Op and hit the same enemy within 400ms.',
    launchQuery: 'stage=w1-1&hero=danny',
    altLaunch: [{ label: 'Boss Room', query: 'stage=w1-3&hero=danny&boss=1' }],
    variants: [
      { id: 'off', label: 'No Link Cue', shortLabel: 'OFF', description: 'Standard swap and independent 2P hit sparks.' },
      { id: 'swap_tether', label: 'Swap Chain Tether', shortLabel: 'TETHER', description: 'Brief additive gold/cyan tether arc linking the outgoing and incoming hero on mid-combo swap.', recommended: true },
      { id: 'assist_synergy', label: 'Cross-Hit Synergy Flash', shortLabel: 'SYNERGY', description: 'Crisp pixel burst and LINK +250 pop when both partners strike the same foe within 400ms.' }
    ],
    files: ['src/systems/FighterController.ts', 'src/scenes/StageScene.ts'],
    applyHint: 'Keep chosen co-op/tag link cue and retire coopLinkCue.'
  },
  {
    id: 'P110',
    batchId: 'batch-10',
    flagKey: 'bossArenaMood',
    title: 'Boss Lock Arena Lighting Mood',
    tagline: 'Shift the street lighting when a boss locks the screen so fights feel climactic.',
    category: 'atmosphere',
    scale: 'M',
    status: 'proposed',
    problemSolved: 'Boss rooms share the same ambient wash as regular street encounters.',
    playtestTip: 'Load the Conehead boss fight on W1-3 and watch the backdrop and outer edges.',
    launchQuery: 'stage=w1-3&hero=danny&boss=1',
    variants: [
      { id: 'off', label: 'Standard Lighting', shortLabel: 'OFF', description: 'Regular stage tinting and light pools during boss fights.' },
      { id: 'eclipse_tint', label: 'Eclipse Backdrop Tint', shortLabel: 'ECLIPSE', description: 'Slightly deepens sky/midground contrast so fighter silhouettes and gold hits pop.', recommended: true },
      { id: 'spotlight_lock', label: 'Edge Frame Beams', shortLabel: 'BEAMS', description: 'Subtle pooled vertical edge accent beams framing the locked arena sides.' }
    ],
    files: ['src/systems/StageParallaxRenderer.ts', 'src/scenes/StageScene.ts'],
    applyHint: 'Keep chosen boss arena mood and retire bossArenaMood.'
  },
  {
    id: 'P111',
    batchId: 'batch-10',
    flagKey: 'pickupBeaconPolish',
    title: 'Pickup Bob & Shine Sweep',
    tagline: 'Make dropped food and 1UP pickups gently catch the eye without floor clutter.',
    category: 'readability',
    scale: 'S',
    status: 'proposed',
    problemSolved: 'Idle food drops sit completely motionless on dark asphalt during hectic brawls.',
    playtestTip: 'Break a crate on W1-1 and watch the dropped food pickup before grabbing it.',
    launchQuery: 'stage=w1-1&hero=danny&demoHp=55',
    variants: [
      { id: 'off', label: 'Static Pickup', shortLabel: 'OFF', description: 'Existing beacon ring and stationary pickup sprite.' },
      { id: 'gentle_bob', label: 'Gentle Float Bob', shortLabel: 'BOB', description: 'Subtle 2.2px sinusoidal hover keeping the item grounded above its shadow.', recommended: true },
      { id: 'shine_sweep', label: 'Diagonal Glint Sweep', shortLabel: 'SHINE', description: 'Periodic crisp white glint bar sweeping across the pickup sprite.' }
    ],
    files: ['src/entities/Pickup.ts'],
    applyHint: 'Keep chosen pickup polish and retire pickupBeaconPolish.'
  },
  {
    id: 'P112',
    batchId: 'batch-10',
    flagKey: 'raceTurboFeel',
    title: 'Race Turbo Speedlines & Exhaust Trails',
    tagline: 'Amplify the rush of hitting Turbo in both highway and vertical spire races.',
    category: 'combat',
    scale: 'M',
    status: 'proposed',
    problemSolved: 'Boosting speeds up scrolling, but the outer frame and exhaust could sell the surge harder.',
    playtestTip: 'Launch W2-R, collect charge/rings, and tap Special (C) or Dodge to fire Turbo.',
    launchQuery: 'stage=w2-r&hero=danny',
    altLaunch: [{ label: 'Vertical Spire', query: 'stage=w3-r&hero=danny' }],
    variants: [
      { id: 'off', label: 'Baseline Turbo', shortLabel: 'OFF', description: 'Existing bike/skiff boost and baseline sky speedlines.' },
      { id: 'speed_vignette', label: 'Edge Speed Vignette', shortLabel: 'VIGNETTE', description: '6 pooled cyan/gold edge speed streaks zipping along the outer rails during boost.', recommended: true },
      { id: 'boost_trails', label: 'Exhaust Ribbon Trails', shortLabel: 'TRAILS', description: 'Additive cyan/gold exhaust ribbons streaming behind boosting bikes and skiffs.' }
    ],
    files: ['src/scenes/HorizontalRaceScene.ts', 'src/scenes/VerticalRaceScene.ts'],
    applyHint: 'Keep chosen turbo feedback and retire raceTurboFeel.'
  },
  {
    id: 'P113',
    batchId: 'batch-10',
    flagKey: 'bossDefeatFinale',
    title: 'Boss Defeat Finale Flourish',
    tagline: 'Give clearing a boss stage an unmistakable arcade curtain call.',
    category: 'combat',
    scale: 'M',
    status: 'proposed',
    problemSolved: 'Once the boss KO explosion ends, victory hold settles calmly before StageClear.',
    playtestTip: 'Defeat Conehead on W1-3 and watch the victory hold transition.',
    launchQuery: 'stage=w1-3&hero=danny&boss=1',
    variants: [
      { id: 'off', label: 'Standard Victory Hold', shortLabel: 'OFF', description: 'Existing spotlight and victory spark rise.' },
      { id: 'dramatic_fade', label: 'Dramatic Edge Fade', shortLabel: 'FADE', description: 'Clean dark-ink contrast curtain framing the victorious hero as embers fade.', recommended: true },
      { id: 'gold_burst', label: 'Golden Starburst Wave', shortLabel: 'BURST', description: 'Radial golden confetti/star sparks and crisp dual expanding victory rings.' }
    ],
    files: ['src/scenes/StageScene.ts'],
    applyHint: 'Keep chosen boss defeat flourish and retire bossDefeatFinale.'
  },
  {
    id: 'P114',
    batchId: 'batch-10',
    flagKey: 'bossVoiceAudio',
    title: 'Boss Warning & Armor Break Audio',
    tagline: 'Compare heavier sub-bass boss roars against crisp arcade sting accents.',
    category: 'sound',
    scale: 'M',
    status: 'proposed',
    problemSolved: 'Boss warning sirens and armor shatter beats can punch harder in the modern FM mix.',
    playtestTip: 'Use the A/B audio buttons below, then jump into W1-3 to trigger boss warning/break.',
    launchQuery: 'stage=w1-3&hero=danny&boss=1',
    variants: [
      { id: 'off', label: 'Current Boss Mix', shortLabel: 'OFF', description: 'Existing warning siren and armor break noise crunch.' },
      { id: 'sub_roar', label: 'Sub-Bass Roar Drop', shortLabel: 'ROAR', description: 'Adds a deep sub-bass drop beneath boss warnings and armor shatter hits.', recommended: true },
      { id: 'arcade_sting', label: 'Sharp Arcade Sting', shortLabel: 'STING', description: 'Brighter brassy dual-pitch sting slicing cleanly over boss music.' }
    ],
    files: ['src/audio/sfx.ts'],
    applyHint: 'Keep chosen boss audio layer and retire bossVoiceAudio.'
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
