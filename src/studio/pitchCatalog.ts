/**
 * Multi-Batch Visual Pitch Registry (Studio-only, excluded from production builds).
 *
 * Batches 01-10 are resolved & archived. Batch 11 is active: one guest character.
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
    id: 'batch-11',
    number: 11,
    title: 'Batch 11: Jimothy',
    subtitle: 'One guest character: the oddly shaped raccoon from Seattle, now in Berlin.',
    createdAt: '2026-12-22',
    status: 'active',
    pitchIds: ['P115']
  },
  {
    id: 'batch-10',
    number: 10,
    title: 'Batch 10: Hero Supers, Scenes, Co-Op & Boss Craft (Resolved)',
    subtitle: 'Archived: 3 productized (P103 upgraded shuriken_vortex, P104 upgraded rage_quake, P106 route_pulse) · 9 rejected & stripped.',
    createdAt: '2026-12-21',
    status: 'resolved',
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
  { id: 'P103', batchId: 'batch-10', flagKey: 'brianSuperStyle', title: 'Brian Unique Super Finale', outcome: 'productized', variant: 'shuriken_vortex (upgraded)', note: 'Upgraded 3-wave 24-shuriken helix vortex, shadow dash slashes, 4 hit ticks & custom super_brian SFX.' },
  { id: 'P104', batchId: 'batch-10', flagKey: 'arinSuperStyle', title: 'Arin Unique Super Finale', outcome: 'productized', variant: 'rage_quake (upgraded)', note: 'Upgraded 5 cascading magma fissure geysers, lava cracks, flying rock debris & custom super_arin SFX.' },
  { id: 'P105', batchId: 'batch-10', flagKey: 'charSelectPolish', title: 'Character Select Stage Spotlight', outcome: 'rejected', variant: 'off', note: 'Dropped per user review.' },
  { id: 'P106', batchId: 'batch-10', flagKey: 'worldMapLive', title: 'World Map Route Pulse & Clouds', outcome: 'productized', variant: 'route_pulse', note: 'Permanently promoted traveling gold route beacon dots on World Map.' },
  { id: 'P107', batchId: 'batch-10', flagKey: 'comboStyleShift', title: 'Combo Counter Compact & Rank Glow', outcome: 'rejected', variant: 'off', note: 'Dropped per user review.' },
  { id: 'P108', batchId: 'batch-10', flagKey: 'enemySpawnEntry', title: 'Enemy Spawn Entry Polish', outcome: 'rejected', variant: 'off', note: 'Dropped per user review.' },
  { id: 'P109', batchId: 'batch-10', flagKey: 'coopLinkCue', title: 'Co-Op & Tag-Swap Link Cue', outcome: 'rejected', variant: 'off', note: 'Dropped per user review.' },
  { id: 'P110', batchId: 'batch-10', flagKey: 'bossArenaMood', title: 'Boss Lock Arena Lighting Mood', outcome: 'rejected', variant: 'off', note: 'Dropped per user review.' },
  { id: 'P111', batchId: 'batch-10', flagKey: 'pickupBeaconPolish', title: 'Pickup Bob & Shine Sweep', outcome: 'rejected', variant: 'off', note: 'Dropped per user review.' },
  { id: 'P112', batchId: 'batch-10', flagKey: 'raceTurboFeel', title: 'Race Turbo Speedlines & Exhaust Trails', outcome: 'rejected', variant: 'off', note: 'Dropped per user review.' },
  { id: 'P113', batchId: 'batch-10', flagKey: 'bossDefeatFinale', title: 'Boss Defeat Finale Flourish', outcome: 'rejected', variant: 'off', note: 'Dropped per user review.' },
  { id: 'P114', batchId: 'batch-10', flagKey: 'bossVoiceAudio', title: 'Boss Warning & Armor Break Audio', outcome: 'rejected', variant: 'off', note: 'Dropped per user review.' },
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
    id: 'P115',
    batchId: 'batch-11',
    flagKey: 'jimothy',
    title: 'Jimothy the Raccoon',
    tagline: 'The famous raccoon with the very short spine is in town. Nobody stands in his way for long.',
    category: 'features',
    scale: 'M',
    status: 'proposed',
    problemSolved: 'Berlin is full of raccoons, but the game has none. Trash bins only give items, never a surprise.',
    playtestTip: 'BIN: break the trash bin right at the start of W1-3. TAG ALONG: start any stage and fight near him.',
    launchQuery: 'stage=w1-3',
    altLaunch: [
      { label: 'W1-1 Streets', query: 'stage=w1-1' },
      { label: 'W2-1 Glasgow', query: 'stage=w2-1' }
    ],
    variants: [
      { id: 'off', label: 'No Jimothy', shortLabel: 'OFF', description: 'Trash bins only contain items.' },
      { id: 'bin_cameo', label: 'Lives in the Trash Bin', shortLabel: 'BIN', description: 'Break a trash bin and he jumps out, trots off and bowls over every enemy on his way. If nobody is around, he eats first and leaves you half a kebab.', recommended: true },
      { id: 'tagalong', label: 'Tags Along', shortLabel: 'TAG ALONG', description: 'He trots behind player 1 all the time, rolls into a nearby enemy every few seconds and sits down to eat when it is quiet.' }
    ],
    files: ['src/entities/JimothyEntity.ts', 'src/scenes/StageScene.ts', 'src/systems/CombatSystem.ts', 'src/systems/AssetRegistry.ts'],
    applyHint: 'Keep the chosen JimothyEntity mode, load the jimothy sheet with every stage that needs it and retire the jimothy flag.'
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
