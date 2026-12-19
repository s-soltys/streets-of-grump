export type FighterId = 'danny' | 'brian' | 'arin';
export type RosterSlotId = FighterId | 'slot4' | 'slot5' | 'slot6';

export type EnemyType =
  | 'corner'
  | 'subcrawl'
  | 'artgoth'
  | 'docker'
  | 'jock'
  | 'conehead'
  | 'spati'
  | 'raver'
  | 'sven'
  | 'baki'
  | 'yujiro'
  | 'darknut'
  | 'blackmage'
  | 'jk';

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
  | 'buster_blade';

export type WeaponType =
  | 'cone_bat'
  | 'lead_pipe'
  | 'kunai'
  | 'club_mate'
  | 'ubahn_baton'
  | 'hero_sword'
  | 'buster_blade';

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
  | 'fantasy_zelda'
  | 'fantasy_airship'
  | 'boss'
  | 'final_boss'
  | 'cutscene'
  | 'stage_clear'
  | 'victory_ending'
  | 'game_over';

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
  portraitKey: string;
  hudKey: string;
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
    knee: number;
    throwDmg: number;
    tagBurst: number;
  };
  specialDefName: string;
  specialOffName: string;
  blitzName: string;
  offProjectileKind: 'star_blast' | 'death_glare' | 'chin_wave';
  tagQuips: string[];
  victoryLine: string;
  lockedHint?: string;
}

export interface EnemyDef {
  type: EnemyType;
  displayName: string;
  variants: string[];
  textureKey: string;
  portraitKey?: string;
  hudKey?: string;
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
  canBlock?: boolean;
  tintVariants?: number[];
  role: 'brawler' | 'heavy' | 'rusher' | 'caster' | 'midboss' | 'boss_cone' | 'boss_sven' | 'boss_baki' | 'boss_yujiro' | 'boss_jk';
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
  scriptedDefeatNextScene?: 'CorvidRitualScene';
  bossBanner?: string;
  spawns: WaveEnemySpawn[];
  bikers?: BikerSpawn[];
  midReinforcements?: WaveEnemySpawn[];
}

export interface StagePickupSpawn {
  type: ItemType;
  x: number;
  groundY: number;
}

export type StageWeather =
  | 'rain'
  | 'subway_plaza'
  | 'docks_rift'
  | 'berlin_night'
  | 'ubahn_express'
  | 'club_lights'
  | 'baki_arena'
  | 'zelda_meadow'
  | 'airship_clouds'
  | 'throne_storm';

export interface StageDef {
  id: string;
  worldIndex: number;
  stageNumber: string;
  title: string;
  subtitle: string;
  length: number;
  walkMinY: number;
  walkMaxY: number;
  skylineKey: string;
  midBgKey: string;
  roadKey: string;
  music: MusicTrack;
  bossMusic?: MusicTrack;
  weather: StageWeather;
  timeLimit: number;
  waves: WaveDef[];
  props: PropSpawn[];
  pickups: StagePickupSpawn[];
  nextCutsceneId?: string;
  preBossCutsceneId?: string;
  nextStageId?: string;
  playable: boolean;
  hasSeagull?: boolean;
  worldClearAfter?: number; // 1, 2, or 3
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
}

export interface CutsceneDef {
  id: string;
  title: string;
  panelKey: string;
  music?: MusicTrack;
  lines: CutsceneLine[];
  nextScene: 'StageScene' | 'WorldMapScene' | 'EndingScene' | 'CorvidRitualScene';
  nextData: Record<string, unknown>;
}

export interface GameSettings {
  crt: boolean;
  vdpQuantize: boolean;
  muted: boolean;
  musicVol: number;
  sfxVol: number;
  difficulty: Difficulty;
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
  swap: boolean;
  justSwap: boolean;
  justStart: boolean;
  justBlitzLeft: boolean;
  justBlitzRight: boolean;
  moveX: number;
  moveY: number;
}
