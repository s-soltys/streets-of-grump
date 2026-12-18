export type FighterId = 'danny' | 'brian' | 'arin';
export type RosterSlotId = FighterId | 'slot4' | 'slot5' | 'slot6';
export type EnemyType = 'ned' | 'bruiser' | 'goblin' | 'witch' | 'rab' | 'conehead';
export type ItemType = 'haggis' | 'irnbru' | 'cassette' | 'vinyl' | 'oneup' | 'cone_bat' | 'lead_pipe' | 'kunai';
export type PropType = 'phone_booth' | 'trash_bin' | 'crate' | 'barrel';
export type WeaponType = 'cone_bat' | 'lead_pipe' | 'kunai';
export type Difficulty = 'normal' | 'hard';
export type MusicTrack = 'title' | 'glasgow_street' | 'glasgow_subway' | 'boss' | 'cutscene' | 'stage_clear' | 'game_over';

export interface FighterStats {
  power: number;     // 1-5 stars
  speed: number;     // 1-5 stars
  technique: number; // 1-5 stars
  jump: number;      // 1-5 stars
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
  bars: number; // 1 for grunts, 2 for mid-boss, 3 for world boss
  scoreValue: number;
  walkSpeedX: number;
  walkSpeedY: number;
  attackRangeX: number;
  attackDamage: number;
  attackCooldownMs: number;
  isBoss: boolean;
  isMidBoss?: boolean;
  canBeGrappled: boolean;
  tintVariants?: number[];
  role: 'brawler' | 'heavy' | 'rusher' | 'caster' | 'midboss' | 'boss_cone';
}

export interface ItemDef {
  type: ItemType;
  frame: number;
  label: string;
  kind: 'heal' | 'score' | 'oneup' | 'weapon';
  value: number; // HP heal, score points, or weapon bonus dmg
  durability?: number;
  rangeBonus?: number;
  throwable?: boolean;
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

export interface WaveDef {
  id: string;
  triggerX: number;
  lockMinX: number;
  lockMaxX: number;
  isBossWave?: boolean;
  bossBanner?: string;
  spawns: WaveEnemySpawn[];
  midReinforcements?: WaveEnemySpawn[];
}

export interface StagePickupSpawn {
  type: ItemType;
  x: number;
  groundY: number;
}

export interface StageDef {
  id: string;
  worldIndex: number;
  stageNumber: string; // "W1-1"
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
  weather: 'rain' | 'subway_plaza' | 'docks_rift';
  timeLimit: number;
  waves: WaveDef[];
  props: PropSpawn[];
  pickups: StagePickupSpawn[];
  nextCutsceneId?: string;
  preBossCutsceneId?: string;
  nextStageId?: string;
  playable: boolean;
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
  sfx?: string;
}

export interface CutsceneDef {
  id: string;
  title: string;
  panelKey: string;
  lines: CutsceneLine[];
  nextScene: 'StageScene' | 'WorldMapScene';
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
  pendingRegen: number; // recoverable HP cap per bench stint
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
  world1Cleared: boolean;
  bossIntroSeen: boolean;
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
