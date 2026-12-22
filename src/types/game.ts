
export type FighterId = 'danny' | 'brian' | 'arin' | 'jimothy';
export type RosterSlotId = FighterId | 'slot5' | 'slot6';

export type EntitySizeClass = 'standard' | 'heavy' | 'large_boss' | 'colossus';

export interface EntitySizeProfile {
  sizeClass: EntitySizeClass;
  frameWidth: number;
  frameHeight: number;
  footAnchorY: number;
  targetHeightPx: number;
  displayScale: number;
  hurtboxRadiusX: number;
  hurtboxDepthY: number;
  hurtboxHeightZ: number;
  shadowWidth: number;
  shadowHeight: number;
  hitFxOffsetY: number;
  hitFlashScale: number;
  knockbackResist: number;
  superArmorHits: number;
  meleeDepthToleranceY: number;
  popupOffsetY: number;
  strideCyclePx: number;
}

export type FighterState =
  | 'idle'
  | 'walk'
  | 'sprint'
  | 'dodge'
  | 'back_attack'
  | 'jab1'
  | 'jab2'
  | 'finisher'
  | 'jump'
  | 'jump_kick'
  | 'blitz'
  | 'special_def'
  | 'special_off'
  | 'super_special'
  | 'grapple'
  | 'throw'
  | 'hurt'
  | 'knockdown'
  | 'pickup'
  | 'victory'
  | 'ko'
  | 'weapon_swing'
  | 'weapon_swing_1'
  | 'weapon_swing_2'
  | 'weapon_swing_3'
  | 'weapon_blitz'
  | 'weapon_jump'
  | 'weapon_throw'
  | 'weapon_shoot';

export type ProjectileOwner = 'player' | 'enemy';
export type ProjectileKind =
  | 'star_blast'
  | 'star_comet'
  | 'death_glare'
  | 'chin_wave'
  | 'bin_lid'
  | 'retcon_bolt'
  | 'kunai'
  | 'corvid_swoop'
  | 'thrown_weapon'
  | 'bolt_laser'
  | 'bolt_smg'
  | 'bolt_arcane'
  | 'grenade_lob'
  | EnemyShotKind;

/** Things enemies throw. Frames and flight live in src/data/enemyShots.ts. */
export type EnemyShotKind =
  | 'hanger'
  | 'meatball'
  | 'needle'
  | 'gator'
  | 'fireball'
  | 'page'
  | 'chicken'
  | 'flash'
  | 'steed';

export type EnemyType =
  // Glasgow regulars and the Berlin night shift
  | 'corner' | 'subcrawl' | 'artgoth' | 'docker' | 'jock' | 'spati' | 'raver'
  // Berlin
  | 'pramdad' | 'inspector' | 'ruhezeit' | 'barista' | 'garderobe' | 'scooterkid' | 'manspreader' | 'kalle'
  | 'sven' | 'baki' | 'yujiro'
  // Glasgow
  | 'malky' | 'senga' | 'tam' | 'glencoma' | 'barrylands' | 'duke_horse' | 'duke'
  // Retcon Realms
  | 'murloc' | 'grok' | 'gnome' | 'sirafk' | 'whelp' | 'leeroy'
  | 'motobug' | 'buzzkill' | 'crab' | 'knuckle' | 'uglysonic'
  | 'chicken' | 'tonberry' | 'cactus' | 'darknut' | 'blackmage' | 'owl' | 'necromancer'
  | 'floridaman' | 'streamer' | 'rolex' | 'segwey'
  // Finale
  | 'ghostwriter' | 'neverbone' | 'samuraibarry' | 'jk_draft' | 'jk' | 'jk_beast' | 'jk_head';

export type BikerKind = 'glasgow' | 'berlin' | 'fantasy';

export type ItemType =
  | 'haggis'
  | 'irnbru'
  | 'cassette'
  | 'vinyl'
  | 'oneup'
  | 'cone_bat'
  | 'lead_pipe'
  | 'kunai'
  | 'doner'
  | 'club_mate'
  | 'ubahn_baton'
  | 'hero_sword'
  | 'buster_blade'
  | 'synth_blaster'
  | 'berlin_smg'
  | 'arcane_repeater'
  | 'kunai_pack'
  | 'irnbru_bombs';

export type WeaponType =
  | 'cone_bat'
  | 'lead_pipe'
  | 'kunai'
  | 'club_mate'
  | 'ubahn_baton'
  | 'hero_sword'
  | 'buster_blade'
  | 'synth_blaster'
  | 'berlin_smg'
  | 'arcane_repeater'
  | 'kunai_pack'
  | 'irnbru_bombs';

export type WeaponClass = 'light' | 'medium' | 'heavy';

export type WeaponGripArchetype = 'melee_light' | 'melee_heavy' | 'ranged_gun' | 'thrown_pack';

export type SlashStyle =
  | 'blade_flick'
  | 'blunt_snap'
  | 'blunt_arc'
  | 'neon_streak'
  | 'blade_cleave'
  | 'heavy_arc'
  | 'greatsword_cleave';

export type WeaponSfxKey =
  | 'whoosh'
  | 'punch_light'
  | 'punch_heavy'
  | 'hit_light'
  | 'hit_heavy'
  | 'sword_slash'
  | 'weapon_swing_blunt'
  | 'weapon_cleave'
  | 'weapon_hit_metal'
  | 'weapon_hit_blade'
  | 'weapon_break'
  | 'prop_glass_smash'
  | 'gun_laser'
  | 'gun_smg'
  | 'gun_arcane'
  | 'grenade_bounce'
  | 'gun_empty_click';

export interface WeaponCombatProfile {
  weaponClass: WeaponClass;
  speedMult: number;
  throwMult: number;
  depthBonus?: number;
  ammoThrow?: boolean;
  shatterOnLastHit?: boolean;
  guardBreakBonus?: number;
  slashStyle: SlashStyle;
  sfxSwing: WeaponSfxKey;
  sfxHit: WeaponSfxKey;
}

export interface RangedWeaponProfile {
  cadenceMs: number;
  projectileKind: 'bolt_laser' | 'bolt_smg' | 'bolt_arcane' | 'kunai' | 'grenade_lob';
  projectileSpeed: number;
  burstCount?: number;
  pierceCount?: number;
  aoeRadiusX?: number;
  aoeRadiusY?: number;
  bossDamageMult: number;
  armorDamage: number;
  canBreakBlock: boolean;
  recoilPx: number;
  casingColor?: number;
  muzzleFrame?: number;
  projectileFrame?: number;
  sfxFire: WeaponSfxKey;
  sfxHit: WeaponSfxKey;
}

export type PropType =
  | 'phone_booth'
  | 'trash_bin'
  | 'crate'
  | 'barrel'
  | 'sterni_crate'
  | 'hazard_drum'
  | 'clay_pot'
  | 'crystal_pedestal';

export type Difficulty = 'normal' | 'hard';

export type MusicTrack =
  | 'title'
  | 'select'
  | 'glasgow_street'
  | 'glasgow_subway'
  | 'berlin_street'
  | 'berlin_club'
  | 'corvid_sanctuary'
  | 'baki_arena'
  | 'yujiro_ogre'
  | 'rift_highway'
  | 'banter_groove'
  | 'fantasy_zelda'
  | 'fantasy_airship'
  | 'spire_ascent'
  | 'colossus_arena'
  | 'boss'
  | 'final_boss'
  | 'cutscene'
  | 'stage_clear'
  | 'victory_ending'
  | 'game_over';

export type { SfxName } from '../audio/sfx';

export interface StageBoundsProvider {
  getMinPlayerX(): number;
  getMaxPlayerX(): number;
  getMinPlayerY?(): number;
  getMaxPlayerY?(): number;
}

export type StageMode = 'brawler' | 'horizontal_race' | 'vertical_race' | 'roaming_boss';

export type StageSceneKey =
  | 'StageScene'
  | 'HorizontalRaceScene'
  | 'VerticalRaceScene'
  | 'RoamingBossScene';

export interface FighterStats {
  power: number;
  speed: number;
  technique: number;
  jump: number;
}

export interface FighterDef {
  id: RosterSlotId;
  unlocked: boolean;
  name: string;
  shortName: string;
  title: string;
  accentColor: number;
  textureKey: string;
  /** Walk (10 frames) and sprint (8) with the weapon held up in one front paw, for a hero on four legs. */
  armedTextureKey?: string;
  portraitKey: string;
  portraitAnimKey?: string;
  hudKey: string;
  sizeClass?: EntitySizeClass;
  sizeOverride?: Partial<EntitySizeProfile>;
  strideCyclePx?: number;
  stats: FighterStats;
  maxHp: number;
  walkSpeedX: number;
  walkSpeedY: number;
  jumpVelocity: number;
  damage: {
    jab1: number;
    jab2: number;
    finisher: number;
    jumpKick: number;
    blitz: number;
    specialDef: number;
    specialOff: number;
    superSpecial: number;
    knee: number;
    throwDmg: number;
    tagBurst: number;
  };
  specialDefName: string;
  specialOffName: string;
  superName: string;
  superTextureKey?: string;
  blitzName: string;
  offProjectileKind: 'star_blast' | 'death_glare' | 'chin_wave' | 'bin_lid';
  tagQuips: string[];
  victoryLine: string;
  lockedHint?: string;
}

export type EnemyRole =
  | 'brawler'
  | 'heavy'
  | 'rusher'
  | 'caster'
  | 'slammer'
  | 'midboss'
  | 'boss_duke'
  | 'boss_leeroy'
  | 'boss_sonic'
  | 'boss_necro'
  | 'boss_sven'
  | 'boss_baki'
  | 'boss_yujiro'
  | 'boss_jk'
  | 'boss_beast';

export type EnemyBrainId =
  | 'ram' | 'fine' | 'quiet_hours' | 'sleeper' | 'thief' | 'cucco' | 'buzzkill' | 'slowmo' | 'phase'
  | 'leeroy' | 'pinball' | 'necromancer' | 'abstinence' | 'tutorial' | 'epilogue';

export interface EnemyTuning {
  windupMs?: number;
  chargeWindupMs?: number;
  chargeSpeed?: number;
  chargeMs?: number;
  chargeRange?: readonly [number, number];
  /** Plain hits knock the hero down. */
  knockdown?: boolean;
  /** Ground slams start with a jump at the hero. */
  leap?: boolean;
  /** Time before a target that walked behind it is noticed. */
  turnMs?: number;
  shot?: { kind: EnemyShotKind; count?: number; damage?: number; bothWays?: boolean };
  wakeAtHpRatio?: number;
}

export interface EnemyDef {
  type: EnemyType;
  displayName: string;
  variants: string[];
  textureKey: string;
  /** Same frame layout as textureKey, swapped in when this boss loses his temper. */
  rageTextureKey?: string;
  portraitKey?: string;
  hudKey?: string;
  sizeClass?: EntitySizeClass;
  sizeOverride?: Partial<EntitySizeProfile>;
  strideCyclePx?: number;
  frameWidth: number;
  frameHeight: number;
  footAnchorY: number;
  maxHp: number;
  bars: number;
  scoreValue: number;
  walkSpeedX: number;
  walkSpeedY: number;
  attackRangeX: number;
  attackDamage: number;
  attackCooldownMs: number;
  isBoss: boolean;
  isMidBoss?: boolean;
  isFinalBoss?: boolean;
  canBeGrappled: boolean;
  /** Losing the last hit point mutates this boss into another one instead of defeating it. */
  nextForm?: EnemyType;
  canBlock?: boolean;
  guardFrame?: number;
  tintVariants?: number[];
  /** Floats above the ground and bobs. */
  hover?: boolean;
  /** Attack feel. Everything omitted falls back to the shared defaults in Enemy.ts. */
  tuning?: EnemyTuning;
  /** Special behaviour from src/systems/EnemyBrains.ts. */
  brain?: EnemyBrainId;
  /** Never needed to clear a wave. */
  bystander?: boolean;
  /** Stuck in the floor: comes up through it, never walks and sinks back when beaten. */
  rooted?: boolean;
  /** Beaten, but gets away in a puff of smoke. */
  escapes?: boolean;
  /** Shouted once, on the first attack. */
  cry?: string;
  dropOnDefeat?: ItemType;
  role: EnemyRole;
}

export interface ItemDef {
  type: ItemType;
  frame: number;
  heldFrame?: number;
  label: string;
  kind: 'heal' | 'score' | 'oneup' | 'weapon';
  value: number;
  durability?: number;
  rangeBonus?: number;
  throwable?: boolean;
  slashColor?: number;
  weaponClass?: WeaponClass;
  weaponProfile?: WeaponCombatProfile;
  gripArchetype?: WeaponGripArchetype;
  gripX?: number;
  gripY?: number;
  muzzleX?: number;
  muzzleY?: number;
  rangedProfile?: RangedWeaponProfile;
}

export interface PropSpawn {
  type: PropType;
  x: number;
  groundY: number;
  drop?: ItemType;
}

export interface WaveEnemySpawn {
  type: EnemyType;
  side: 'left' | 'right' | 'top';
  groundY: number;
  delayMs: number;
  nameOverride?: string;
}

export interface BikerSpawn {
  kind: BikerKind;
  side: 'left' | 'right';
  groundY: number;
  delayMs: number;
  dismountType: EnemyType;
}

export interface WaveDef {
  id: string;
  triggerX: number;
  lockMinX: number;
  lockMaxX: number;
  isBossWave?: boolean;
  isScriptedDefeatWave?: boolean;
  /** Baki's father joins at 40%. */
  dadArrives?: boolean;
  spawns: WaveEnemySpawn[];
  bikers?: BikerSpawn[];
  midReinforcements?: WaveEnemySpawn[];
}

export interface StagePickupSpawn {
  type: ItemType;
  x: number;
  groundY: number;
  remainingUses?: number;
}

/** Look of a stage. One entry in STAGE_VISUAL_PRESETS each. */
export type AmbientPresetId =
  | 'berlin_prenzlberg'
  | 'berlin_club'
  | 'berlin_ubahn'
  | 'berlin_kotti'
  | 'glasgow_street'
  | 'glasgow_exchange'
  | 'glasgow_brexit'
  | 'glasgow_cliff'
  | 'realm_orcrimmar'
  | 'realm_lair'
  | 'realm_greengrill'
  | 'realm_trailer'
  | 'realm_crystal'
  | 'realm_cathedral'
  | 'realm_vice'
  | 'realm_vice_sky'
  | 'finale_fleet'
  | 'finale_draft';

/** Weather and light on top of the layers. */
export type StageMood =
  | 'rain'
  | 'drizzle'
  | 'leaves'
  | 'club'
  | 'subway'
  | 'embers'
  | 'sparkles'
  | 'breeze'
  | 'storm'
  | 'none';

export interface ParallaxLayerSpec {
  textureKey: string;
  scrollFactorX: number;
  y: number;
  height: number;
  depth: number;
  driftSpeedX?: number;
  alpha?: number;
  tint?: number;
  isForeground?: boolean;
  lockDimAlpha?: number;
}

export interface StageVisualTemplate {
  sky: ParallaxLayerSpec;
  farLandmark: ParallaxLayerSpec;
  midground: ParallaxLayerSpec;
  road: ParallaxLayerSpec;
  foreground?: ParallaxLayerSpec;
  midDynamicKey?: string;
  ambientPreset: AmbientPresetId;
  mood: StageMood;
  curbShadowAlpha?: number;
}

// ---- Multi-Mode Stage Config Contracts (v2.0) ----

export type RaceHazardKind =
  | 'roadblock'
  | 'rift_barrier'
  | 'boost_ramp'
  | 'star_ring'
  | 'rift_mine';

export type RaceEnemyKind =
  | 'rival_biker'
  | 'rift_drone'
  | 'kraken';

export interface RaceSegmentEvent {
  /** Trigger distance in px (or seconds when using time-based timeline). */
  atDist: number;
  atSec?: number;
  kind: 'hazard' | 'enemy' | 'ring_arc' | 'banter' | 'boss_chase';
  lane?: number;
  hazardKind?: RaceHazardKind;
  enemyKind?: RaceEnemyKind;
  count?: number;
  banterId?: string;
}

export interface HorizontalRaceConfig {
  trackLength: number;
  durationSec: number;
  baseScrollSpeed: number;
  turboScrollSpeed: number;
  laneYs: readonly number[];
  walkMinY: number;
  walkMaxY: number;
  playerMinX: number;
  playerMaxX: number;
  bossChaseStartDist: number;
  bossChaseStartSec: number;
  bossHp: number;
  bossHpHard?: number;
  bossName: string;
  bossHudKey?: string;
  skyKey: string;
  roadKey: string;
  music: MusicTrack;
  events: RaceSegmentEvent[];
}

export interface VerticalRaceLaneObstacle {
  atDist: number;
  atSec?: number;
  lane?: number;
  kind:
    | 'oil_slick'
    | 'barricade'
    | 'boost_pad'
    | 'sky_gate'
    | 'enemy_interceptor'
    | 'boss_gunship'
    | 'obsidian_pillar'
    | 'lightning_wall'
    | 'gargoyle'
    | 'spell_turret'
    | 'page_swarm'
    | 'spread_orb'
    | 'shield_orb'
    | 'heal_orb'
    | 'boss_golem';
  /** Normalized horizontal road coordinate in [0.1..0.9] mapped across [roadMinX..roadMaxX]. */
  xNorm: number;
  widthPx?: number;
  speedY?: number;
  count?: number;
}

export interface VerticalRaceConfig {
  scrollDirection: 'up' | 'down';
  trackLength: number;
  durationSec?: number;
  baseScrollSpeed: number;
  boostScrollSpeed: number;
  laneXs?: readonly number[];
  roadMinX: number;
  roadMaxX: number;
  playerMinX?: number;
  playerMaxX?: number;
  playerMinY: number;
  playerMaxY: number;
  roadKey: string;
  wallKey: string;
  skyKey: string;
  music: MusicTrack;
  bossAtDist?: number;
  bossWarnSec?: number;
  bossStartSec?: number;
  bossHp?: number;
  bossHpHard?: number;
  bossName?: string;
  bossHudKey?: string;
  events: VerticalRaceLaneObstacle[];
}

export type VerticalRaceStageConfig = VerticalRaceConfig;

export interface RoamingBossZone {
  id: string;
  label: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  anchorX: number;
  anchorY: number;
  hazardKind?: 'laser_sweep' | 'falling_debris' | 'shock_floor' | 'rift_geyser';
}

export interface DestructibleCoverSpawn {
  id: string;
  propType: PropType;
  x: number;
  groundY: number;
  blocksProjectiles: boolean;
  hp: number;
  respawnOnPhase?: number;
  drop?: ItemType;
}

export interface RoamingBossPhaseDef {
  phaseIndex: 1 | 2 | 3;
  hpThresholdRatio: number;
  bannerTitle: string;
  bannerSub: string;
  activeZoneIds: string[];
  bossSpeedMult: number;
  enrageMusic?: MusicTrack;
  spawnAdds?: WaveEnemySpawn[];
}

export interface RoamingBossArenaConfig {
  arenaWidth: number;
  arenaHeight: number;
  walkBounds: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
  };
  cameraBossWeight: number;
  cameraLerpSpeed: number;
  floorTextureKey: string;
  perimeterTextureKey?: string;
  bossType: EnemyType;
  bossSpawnX: number;
  bossSpawnY: number;
  weakpoints?: Array<{
    id: string;
    offsetX: number;
    offsetY: number;
    radiusX: number;
    radiusY: number;
    dmgMult: number;
  }>;
  zones: RoamingBossZone[];
  cover: DestructibleCoverSpawn[];
  phases: RoamingBossPhaseDef[];
  music: MusicTrack;
}

export interface StageDef {
  id: string;
  worldIndex: number;
  stageNumber: string;
  title: string;
  subtitle: string;
  /** Gameplay mode (defaults to 'brawler' when omitted). Routed centrally via StageRouter. */
  mode?: StageMode;
  /** Short ASCII badge shown in Stage Select & /studio/ (e.g. 'RACE', 'SHMUP', 'COLOSSUS'). */
  modeBadge?: string;
  length: number;
  walkMinY: number;
  walkMaxY: number;
  visuals: StageVisualTemplate;
  music: MusicTrack;
  bossMusic?: MusicTrack;
  timeLimit: number;
  waves: WaveDef[];
  props: PropSpawn[];
  pickups: StagePickupSpawn[];
  horizontalRace?: HorizontalRaceConfig;
  verticalRace?: VerticalRaceConfig;
  roamingBoss?: RoamingBossArenaConfig;
  nextCutsceneId?: string;
  preBossCutsceneId?: string;
  nextStageId?: string;
  playable: boolean;
  hasSeagull?: boolean;
  /** Portraits used by banter during a race. */
  radioPortraits?: string[];
  /** 1-based number of the world this stage completes. */
  worldClearAfter?: number;
}

export interface WorldDef {
  id: string;
  index: number;
  name: string;
  subtitle: string;
  playable: boolean;
  mapX: number;
  mapY: number;
  themeColor: number;
  description: string;
  stages: StageDef[];
}

export interface CutsceneLine {
  speaker: string;
  portraitKey: string;
  side: 'left' | 'right';
  text: string;
  accentColor: number;
  style?: 'normal' | 'baki_narrator' | 'corvid_mystic';
  /** The picture shakes and it sounds like a punch when this line starts. */
  impact?: boolean;
}

export type CutsceneNextScene =
  | 'StageScene'
  | 'StageRouter'
  | 'HorizontalRaceScene'
  | 'VerticalRaceScene'
  | 'RoamingBossScene'
  | 'CutsceneScene'
  | 'WorldMapScene'
  | 'EndingScene'
  | 'CorvidRitualScene';

export interface CutsceneDef {
  id: string;
  title: string;
  /** 480x360 picture, shown through a wide window. */
  panelKey: string;
  /** Top edge of the window once the pan has settled (0..152). */
  panelFocusY: number;
  music?: MusicTrack;
  lines: CutsceneLine[];
  nextScene: CutsceneNextScene;
  nextData: Record<string, unknown>;
}

export interface GameSettings {
  crt: boolean;
  vdpQuantize: boolean;
  friendlyFire: boolean;
  muted: boolean;
  musicVol: number;
  sfxVol: number;
  difficulty: Difficulty;
  /** No camera shake, zoom punch or full-screen flash, and nobody blinks. */
  calmFx: boolean;
}

export interface HudWeaponSnapshot {
  type: WeaponType;
  label: string;
  itemFrame: number;
  uses: number;
  maxUses: number;
  slashColor: number;
  gripArchetype?: WeaponGripArchetype;
  weaponAmmo?: number;
  weaponMaxAmmo?: number;
  weaponIsRanged?: boolean;
}

export interface HudEnemySnapshot {
  name: string;
  hp: number;
  maxHp: number;
  bars: number;
  isBoss: boolean;
  hudKey?: string;
  superArmor?: number;
  maxSuperArmor?: number;
  armorActive?: boolean;
}

export interface HudBanterPayload {
  id?: string;
  speaker: string;
  portraitKey: string;
  accentColor: number;
  text: string;
  mood?: 0 | 1 | 2;
  durationMs?: number;
  priority?: boolean;
}

export interface HudRaceSnapshot {
  progressRatio: number;
  speedKmh: number;
  p1TurboRatio: number;
  p2TurboRatio?: number;
  ringsCollected: number;
  bossPhase: boolean;
}

export interface HudSnapshot {
  stageNumber: string;
  timeLeft: number;
  showGo: boolean;
  bossBanner: string | null;
  /** The boss is walking on or talking: no hero comments or combo box over it. */
  bossEntrance?: boolean;
  bossTagline?: string;
  bossHudKey?: string;
  p1SwapReady: number;
  p2SwapReady: number;
  p1AssistReady?: number;
  p2AssistReady?: number;
  p1SuperMeter?: number;
  p2SuperMeter?: number;
  p1SuperChargeRatio?: number;
  p2SuperChargeRatio?: number;
  p1EncoreRatio?: number;
  p2EncoreRatio?: number;
  p1SuperActive?: boolean;
  p2SuperActive?: boolean;
  p1NeedStarPulse?: boolean;
  p2NeedStarPulse?: boolean;
  p1Weapon?: HudWeaponSnapshot | null;
  p2Weapon?: HudWeaponSnapshot | null;
  p1PortraitMood?: 0 | 1 | 2;
  p2PortraitMood?: 0 | 1 | 2;
  comboCount: number;
  comboTimerMs: number;
  comboRankLabel?: string;
  comboTimerRatio?: number;
  lastEnemy: HudEnemySnapshot | null;
  raceHud?: HudRaceSnapshot | null;
  /** True when an active player stands in the bottom-right corner so BanterOverlay dips alpha smoothly. */
  banterDimAlpha?: boolean;
}

export interface HudInitData {
  sourceSceneKey?: StageSceneKey;
  mode?: StageMode;
}

export interface PauseSceneData {
  stageId: string;
  stageTitle?: string;
  parentSceneKey?: StageSceneKey;
  /** Alias supported for compatibility */
  sourceScene?: StageSceneKey;
  hasHudScene?: boolean;
}

export interface StageClearData {
  stageId: string;
  timeLeft: number;
  stageScore: number;
  mode?: StageMode;
  extraBonusLabel?: string;
  extraBonusValue?: number;
}

export interface TeamMemberState {
  id: FighterId;
  hp: number;
  maxHp: number;
  ko: boolean;
  pendingRegen: number;
}

export interface PlayerSessionState {
  playerIndex: 0 | 1;
  active: boolean;
  activeFighter: FighterId;
  team: TeamMemberState[];
  lives: number;
  score: number;
  continuesUsed: number;
}

export interface GameSessionState {
  twoPlayer: boolean;
  currentStageId: string;
  players: [PlayerSessionState, PlayerSessionState];
  clearedStages: string[];
  clearedWorlds: number[];
  bossIntrosSeen: Record<string, boolean>;
  completedStoryNodes: string[];
  activePhases: ('bound_by_force' | 'corvid_awakening' | 'hanma_respect')[];
}

export interface PlayerInputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  attack: boolean;
  justAttack: boolean;
  jump: boolean;
  justJump: boolean;
  special: boolean;
  justSpecial: boolean;
  justSuper?: boolean;
  swap: boolean;
  justSwap: boolean;
  throwBtn?: boolean;
  justThrow?: boolean;
  dodge?: boolean;
  justDodge?: boolean;
  /** Dedicated dodge button press only (Shift/B/N/Num6/RT — excludes 2x Up/Down lane taps). */
  justDodgeButton?: boolean;
  dodgeDirX?: number;
  dodgeDirY?: number;
  sprinting?: boolean;
  sprintDir?: 1 | -1 | 0;
  assist?: boolean;
  justAssist?: boolean;
  justStart: boolean;
  /** Pause trigger (ESC / P1 Start / P2 Start — never collides with P2 Swap). */
  justPause?: boolean;
  justBlitzLeft: boolean;
  justBlitzRight: boolean;
  moveX: number;
  moveY: number;
}

export interface StageInitData {
  stageId?: string;
  /** true for the first boss of the stage, a number for a later one (2 = second). */
  startAtBoss?: boolean | number;
  hero?: FighterId;
  weapon?: WeaponType;
  startWeapon?: WeaponType | string;
  demoHp?: number;
  demoRegen?: number;
}
