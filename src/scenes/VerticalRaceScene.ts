import Phaser from 'phaser';
import { fmSynth, type CombatIntensityLevel } from '../audio/fmSynth';
import type { SfxName } from '../audio/sfx';
import { TRACKS } from '../audio/tracks';
import {
  CENTER_X,
  CENTER_Y,
  FONT_MED,
  FONT_SMALL,
  GAME_HEIGHT,
  GAME_WIDTH,
  STAGE_DEPTHS
} from '../config/display';
import { pickBanterPayload } from '../data/banter';
import { FIGHTER_MAP } from '../data/characters';
import { HERO_FRAMES, ITEM_FRAMES } from '../data/spriteFrames';
import { getStageDef } from '../data/worlds';
import { playerGlyph, formatPromptGlyph, gamepadToast } from '../systems/GamepadToast';
import { InputManager } from '../systems/InputManager';
import {
  RaceContinueController,
  RaceDamageBatcher,
  RaceHudSnapshotBuilder,
  applyRacePlayerDamage,
  awardRaceScore,
  clamp,
  compactInPlace,
  getRaceComboRank,
  isNotDead,
  isNotDone,
  isSparkAlive,
  parseValidHero,
  pickLivingPlayer,
  tickBenchGrayHealthRegen,
  tryDriverSwap,
  tryIndependentCoopRejoin
} from '../systems/RaceModeHelpers';
import {
  RACE_PHYSICS_CONFIG,
  RACE_TURBO_CONFIG,
  buildRaceShotSpecs,
  getRaceWeaponPattern,
  type RaceProjectileShape
} from '../systems/RaceWeaponPatterns';
import { sessionStore } from '../systems/SessionStore';
import { applyRetroCameraFilters, playStageWipeIn } from '../systems/CameraEffects';
import { isSceneTransitioning, transitionToScene } from '../systems/SceneTransition';
import { settingsStore } from '../systems/SettingsStore';
import { visualFlags } from '../systems/VisualFlags';
import type {
  FighterId,
  HudBanterPayload,
  HudInitData,
  PauseSceneData,
  PlayerInputState,
  StageClearData,
  StageDef,
  StageInitData,
  VerticalRaceConfig
} from '../types/game';

/**
 * W3-R: RETCON SPIRE ASCENT - Top-Down Vertical Arcade Shmup / Racer (480x360).
 *
 * 55-second vertical skyway ascent supporting full 1P + 2P Co-op:
 * - 5 vertical spire lanes (LANE_XS = [96, 168, 240, 312, 384]), bounds x=76..404, y=112..330
 * - Normalized 8-way steering (vx=250, vy=210) with +-10 deg roll bank & bank_L/R sprite frames
 * - Upward auto-fire via RaceWeaponPatterns.ts (+2 angled +-22 deg wing shots & 25% faster
 *   cadence during 7.5s Spread-Shot Orb!)
 * - Jump: 360ms Arcane Barrel-Roll Vault (z=52px, 550ms CD) vaulting Arcane Lightning Walls
 * - Special / Dodge Button ONLY: Solar Updraft Turbo Ram (3.5s CD, 450ms surge, 380ms invuln)
 *   shattering Falling Obsidian Pillars & Swooping Gargoyles (SKY RAM! +400)
 * - Wind Boost Pads -> 3-5 Golden Star Gate chains, Arcane Aegis Shield Orb (70px bullet-clear),
 *   Irn-Bru Heal Orb (+45 HP), live 600ms Driver Swap + 5 HP/s bench regen & independent 2P rejoin
 * - Climactic SPIRE GATEKEEPER GOLEM mini-boss (440/540 HP, Twin Eye-Beam, Pillar Barrage,
 *   Phase 2 radial 8-way orb ring + flank Gargoyles; kill +4500 or Summit Breach at 55s +1500)
 */

const DEFAULT_LANE_XS = [96, 168, 240, 312, 384] as const;
const PLAYER_MIN_X = 76;
const PLAYER_MAX_X = 404;
const PLAYER_MIN_Y = 112;
const PLAYER_MAX_Y = 330;
const PLAYER_VX_MAX = 250;
const PLAYER_VY_MAX = 210;

const PLAYFIELD_TOP_Y = 54;
const WARNING_Y = 86;
const WARNING_DURATION_MS = 950;
const SPAWN_TOP_Y = 64;
const DESPAWN_BOTTOM_Y = 404;
const DESPAWN_TOP_Y = 40;

const VAULT_DURATION_MS = 360;
const VAULT_COOLDOWN_MS = 550;
const VAULT_PEAK_Z = 52;
const SPREAD_DURATION_MS = 7500;
const WIND_BOOST_DURATION_MS = 950;
const WIND_BOOST_SCROLL_PX = 115;
const TURBO_SCROLL_BOOST_PX = 95;
const SHIELD_CLEAR_RADIUS_PX = 70;
const MAGNET_RADIUS_PX = 52;
const GOLEM_BEAM_TELEGRAPH_MS = 1050;
const HIT_ZOOM_COOLDOWN_MS = 350;

const DEFAULT_BOSS_WARN_SEC = 34.0;
const DEFAULT_BOSS_START_SEC = 37.0;
const DEFAULT_ESCAPE_CLEAR_SEC = 55.0;

const FIGHTER_SKIFF_ROW: Readonly<Record<FighterId, number>> = {
  danny: 0,
  brian: 1,
  arin: 2
};
const HERO_CHASSIS_ACCENT: Readonly<Record<FighterId, number>> = {
  danny: 0x3fa9f5,
  brian: 0xe63946,
  arin: 0xf59e0b
};
const GOLEM_PILLAR_PATTERNS: ReadonlyArray<readonly number[]> = [
  [0, 2, 4],
  [1, 2, 4],
  [0, 2, 3],
  [0, 1, 3]
];
const WING_ANGLES_DEG: readonly number[] = [-22, 22];

const DEFAULT_VRACE_CONFIG: VerticalRaceConfig = {
  scrollDirection: 'up',
  trackLength: 24500,
  durationSec: DEFAULT_ESCAPE_CLEAR_SEC,
  baseScrollSpeed: 240,
  boostScrollSpeed: 355,
  laneXs: DEFAULT_LANE_XS,
  roadMinX: 80,
  roadMaxX: 400,
  playerMinX: PLAYER_MIN_X,
  playerMaxX: PLAYER_MAX_X,
  playerMinY: PLAYER_MIN_Y,
  playerMaxY: PLAYER_MAX_Y,
  roadKey: 'road-spire-ascent',
  wallKey: 'wall-spire-ascent',
  skyKey: 'sky-fantasy-storm',
  roadTextureKey: 'road-spire-ascent',
  sideWallTextureKey: 'wall-spire-ascent',
  farBackdropKey: 'sky-fantasy-storm',
  music: 'spire_ascent',
  bossAtDist: 15200,
  bossWarnSec: DEFAULT_BOSS_WARN_SEC,
  bossStartSec: DEFAULT_BOSS_START_SEC,
  bossHp: 440,
  bossHpHard: 540,
  bossName: 'SPIRE GATEKEEPER GOLEM',
  events: []
};

interface PlayerSkiff {
  playerIndex: 0 | 1;
  fighterId: FighterId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  bankAngle: number;
  fireCooldownMs: number;
  turboCharge: number; // 0..1
  turboActiveMs: number;
  turboInvulnMs: number;
  vaultMs: number;
  vaultCooldownMs: number;
  spreadMs: number;
  windBoostMs: number;
  hasShield: boolean;
  invulnMs: number;
  graceInvulnMs: number;
  swapCooldownMs: number;
  hurtMoodMs: number;
  animMs: number;
  downWaiting: boolean;
  shadowBaseScaleX: number;
  shadowBaseScaleY: number;
  lastFlameColor: number;
  lastSkiffFrame: number;
  lastChassisFighter: FighterId | '';
  root: Phaser.GameObjects.Container;
  skiffSprite: Phaser.GameObjects.Sprite | null;
  fallbackHero: Phaser.GameObjects.Sprite | null;
  fallbackChassis: Phaser.GameObjects.Rectangle | null;
  turboAura: Phaser.GameObjects.Container;
  shieldAura: Phaser.GameObjects.Container;
  spreadAura: Phaser.GameObjects.Container;
  thrusterFlame: Phaser.GameObjects.Triangle;
  locatorGlow: Phaser.GameObjects.Ellipse;
  shadow: Phaser.GameObjects.Image | Phaser.GameObjects.Ellipse;
  clearedWalls: Set<number>;
}

interface TopWarning {
  remainingMs: number;
  totalMs: number;
  container: Phaser.GameObjects.Container;
  onExpire: () => void;
  done: boolean;
}

interface VerticalObstacle {
  id: number;
  kind: 'obsidian_pillar' | 'lightning_wall' | 'boost_pad';
  x: number;
  y: number;
  halfW: number;
  halfH: number;
  hp: number;
  maxHp: number;
  destructible: boolean;
  scoreValue: number;
  flashMs: number;
  dead: boolean;
  visual: Phaser.GameObjects.GameObject;
  sprite: Phaser.GameObjects.Sprite | null;
  shadow: Phaser.GameObjects.GameObject | null;
  halo: Phaser.GameObjects.GameObject | null;
  hitPlayerMask: number;
}

interface StarGate {
  x: number;
  y: number;
  chainId: number;
  dead: boolean;
  animMs: number;
  visual: Phaser.GameObjects.GameObject;
  sprite: Phaser.GameObjects.Sprite | null;
}

interface VerticalPickup {
  kind: 'spread_orb' | 'shield_orb' | 'irnbru';
  x: number;
  y: number;
  bobPhase: number;
  dead: boolean;
  container: Phaser.GameObjects.Container;
}

interface VerticalEnemy {
  id: number;
  kind: 'gargoyle' | 'spell_turret' | 'page_swarm';
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseX: number;
  hoverTargetY: number;
  weavePhase: number;
  weaveAmp: number;
  weaveSpeed: number;
  hp: number;
  maxHp: number;
  scoreValue: number;
  chargeMs: number;
  hasFired: boolean;
  flashMs: number;
  animMs: number;
  state: 'enter' | 'engage' | 'retreat';
  dead: boolean;
  visual: Phaser.GameObjects.GameObject;
  sprite: Phaser.GameObjects.Sprite | null;
  shadow: Phaser.GameObjects.GameObject | null;
  halo: Phaser.GameObjects.GameObject | null;
  lockGlint: Phaser.GameObjects.Arc | null;
}

interface VerticalProjectile {
  owner: 'player' | 'enemy';
  playerIndex: 0 | 1;
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  piercing: boolean;
  radius: number;
  lifeMs: number;
  dead: boolean;
  hitIds: Set<number> | null;
  visual: Phaser.GameObjects.GameObject;
}

interface SpireGolemBoss {
  active: boolean;
  defeated: boolean;
  escaped: boolean;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  hp: number;
  maxHp: number;
  flashMs: number;
  animMs: number;
  phase2Triggered: boolean;
  attackState: 'idle' | 'beam_telegraph' | 'beam_fire' | 'pillar_barrage' | 'radial_ring';
  attackTimerMs: number;
  cycleIndex: number;
  beamLanes: number[];
  beamVisuals: Phaser.GameObjects.Container | null;
  beamTelegraphBands: Phaser.GameObjects.Rectangle[];
  beamHitMask: number;
  visual: Phaser.GameObjects.Container;
  sprite: Phaser.GameObjects.Sprite | null;
  shadow: Phaser.GameObjects.Image | Phaser.GameObjects.Ellipse;
  halo: Phaser.GameObjects.Ellipse;
}

interface SpeedStreak {
  rect: Phaser.GameObjects.Rectangle;
  speedMult: number;
  baseLen: number;
}

interface SparkParticle {
  rect: Phaser.GameObjects.Rectangle;
  vx: number;
  vy: number;
  lifeMs: number;
  maxLifeMs: number;
}

interface ScheduledBeat {
  atSec: number;
  fired: boolean;
  run: () => void;
}

export class VerticalRaceScene extends Phaser.Scene {
  private stageDef!: StageDef;
  private raceConfig: VerticalRaceConfig = DEFAULT_VRACE_CONFIG;
  private laneXs: readonly number[] = DEFAULT_LANE_XS;
  private bossWarnSec = DEFAULT_BOSS_WARN_SEC;
  private bossStartSec = DEFAULT_BOSS_START_SEC;
  private escapeClearSec = DEFAULT_ESCAPE_CLEAR_SEC;
  private inputMgr!: InputManager;

  // Asset availability flags
  private hasVerticalBikes = false;
  private hasVerticalHazards = false;
  private hasRaceHazards = false;
  private hasSoftShadow = false;
  private hasFxSheet = false;
  private hasItemsSheet = false;

  // Parallax & Corridor layers
  private skyTile: Phaser.GameObjects.TileSprite | null = null;
  private roadTile!: Phaser.GameObjects.TileSprite;
  private leftWallTile: Phaser.GameObjects.TileSprite | null = null;
  private rightWallTile: Phaser.GameObjects.TileSprite | null = null;
  private speedStreaks: SpeedStreak[] = [];
  private sparks: SparkParticle[] = [];
  private raceJuiceGfx: Phaser.GameObjects.Graphics | null = null;
  private raceGhostAccumMs = 0;

  // Entities
  private skiffs: PlayerSkiff[] = [];
  private warnings: TopWarning[] = [];
  private obstacles: VerticalObstacle[] = [];
  private starGates: StarGate[] = [];
  private pickups: VerticalPickup[] = [];
  private enemies: VerticalEnemy[] = [];
  private projectiles: VerticalProjectile[] = [];
  private boss: SpireGolemBoss | null = null;
  private schedule: ScheduledBeat[] = [];
  private readonly hitSetPool: Set<number>[] = [];
  private readonly targetCursor = { next: 0 };

  // Run state
  private nextEntityId = 1;
  private nextChainId = 1;
  private gateChainStreaks = new Map<number, number>();
  private raceTimeSec = 0;
  private scrollSpeedPx = 220;
  private displayedSpeedKmh = 193;
  private bossPhaseActive = false;
  private gatesCollected = 0;
  private startAtBoss = false;
  private sandboxHero: FighterId | null = null;

  // Juice, HUD, Banter & Audio state
  private readonly hudBuilder = new RaceHudSnapshotBuilder();
  private readonly continueCtrl = new RaceContinueController();
  private readonly damageBatcher = new RaceDamageBatcher(8, 220, 10);
  private readonly onFlushDamageNumber = (sum: number, x: number, y: number, color: number): void => {
    this.spawnPopup(String(sum), x, y, color, 420);
  };
  private hitstopMs = 0;
  private shakeTimerMs = 0;
  private shakeDurationMs = 0;
  private shakeIntensity = 0;
  private hitZoomTween: Phaser.Tweens.Tween | null = null;
  private lastHitZoomAtMs = -1000;
  private clearSlowMoMs = 0;
  private bossDefeatShudderMs = 0;
  private bossBaseDefeatX = 0;
  private bossBaseDefeatY = 0;
  private combatIntensity: CombatIntensityLevel = 0;
  private bossBanner: string | null = null;
  private bossTagline: string | undefined;
  private bossHudKey: string | undefined;
  private bossBannerMs = 0;
  private lastHudEnemyTimerMs = 0;
  private comboCount = 0;
  private comboTimerMs = 0;
  private comboLastTier = 0;
  private comboLastPlayer: 0 | 1 = 0;
  private windBanterFired = false;
  private spreadBanterCount = 0;
  private shieldBanterCount = 0;
  private swapBanterCooldownMs = 0;

  // Lifecycle & Pause
  private pauseGuardMs = 0;
  private stageClearDelayMs = -1;
  private activeTimers: Phaser.Time.TimerEvent[] = [];
  private activeTweens: Phaser.Tweens.Tween[] = [];

  constructor() {
    super({ key: 'VerticalRaceScene' });
  }

  public init(data?: StageInitData): void {
    const requestedId = data?.stageId ?? sessionStore.state.currentStageId ?? 'w3-r';
    const def = getStageDef(requestedId);
    this.stageDef = def.mode === 'vertical_race' ? def : getStageDef('w3-r');
    sessionStore.state.currentStageId = this.stageDef.id;

    this.raceConfig = {
      ...DEFAULT_VRACE_CONFIG,
      ...(this.stageDef.verticalRaceConfig ?? this.stageDef.verticalRace ?? {})
    };
    this.laneXs =
      this.raceConfig.laneXs && this.raceConfig.laneXs.length === 5
        ? this.raceConfig.laneXs
        : DEFAULT_LANE_XS;
    this.bossWarnSec = this.raceConfig.bossWarnSec ?? DEFAULT_BOSS_WARN_SEC;
    this.bossStartSec = this.raceConfig.bossStartSec ?? DEFAULT_BOSS_START_SEC;
    this.escapeClearSec = this.raceConfig.durationSec ?? DEFAULT_ESCAPE_CLEAR_SEC;

    const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const urlStage = urlParams?.get('stage') ?? null;
    const allowUrlFallback = Boolean(urlParams && urlStage === this.stageDef.id);
    this.startAtBoss = Boolean(data?.startAtBoss) || (allowUrlFallback && urlParams?.get('boss') === '1');
    this.sandboxHero =
      parseValidHero(data?.hero) ?? (allowUrlFallback ? parseValidHero(urlParams?.get('hero')) : null);

    // Reset all mutable state cleanly for restarts
    this.nextEntityId = 1;
    this.nextChainId = 1;
    this.gateChainStreaks.clear();
    this.hitSetPool.length = 0;
    this.targetCursor.next = 0;
    this.raceTimeSec = 0;
    this.scrollSpeedPx = this.getScheduledScrollSpeed(0);
    this.displayedSpeedKmh = Math.round((this.scrollSpeedPx / 240) * 210);
    this.bossPhaseActive = false;
    this.gatesCollected = 0;
    sessionStore.results.beginAttempt();
    this.hitstopMs = 0;
    this.shakeTimerMs = 0;
    this.shakeDurationMs = 0;
    this.shakeIntensity = 0;
    this.hitZoomTween = null;
    this.lastHitZoomAtMs = -1000;
    this.clearSlowMoMs = 0;
    this.bossDefeatShudderMs = 0;
    this.bossBaseDefeatX = 0;
    this.bossBaseDefeatY = 0;
    this.combatIntensity = 0;
    this.bossBanner = null;
    this.bossTagline = undefined;
    this.bossHudKey = undefined;
    this.bossBannerMs = 0;
    this.hudBuilder.clearEnemy();
    this.continueCtrl.reset();
    this.damageBatcher.reset();
    this.lastHudEnemyTimerMs = 0;
    this.comboCount = 0;
    this.comboTimerMs = 0;
    this.comboLastTier = 0;
    this.comboLastPlayer = 0;
    this.windBanterFired = false;
    this.spreadBanterCount = 0;
    this.shieldBanterCount = 0;
    this.swapBanterCooldownMs = 0;
    this.pauseGuardMs = 0;
    this.stageClearDelayMs = -1;
    this.skiffs = [];
    this.warnings = [];
    this.obstacles = [];
    this.starGates = [];
    this.pickups = [];
    this.enemies = [];
    this.projectiles = [];
    this.boss = null;
    this.schedule = [];
    this.speedStreaks = [];
    this.sparks = [];
    this.activeTimers = [];
    this.activeTweens = [];
  }

  public create(): void {
    this.inputMgr = new InputManager(this);

    this.hasVerticalBikes =
      this.textures.exists('vertical-bikes') && this.textures.get('vertical-bikes').frameTotal > 11;
    this.hasVerticalHazards =
      this.textures.exists('vertical-hazards') && this.textures.get('vertical-hazards').frameTotal > 9;
    this.hasRaceHazards =
      this.textures.exists('race-hazards') && this.textures.get('race-hazards').frameTotal > 4;
    this.hasSoftShadow = this.textures.exists('shadow-soft');
    this.hasFxSheet = this.textures.exists('fx');
    this.hasItemsSheet = this.textures.exists('items');

    const mainCam = this.cameras?.main;
    if (mainCam) {
      mainCam.setBounds(0, 0, GAME_WIDTH, GAME_HEIGHT);
      mainCam.setScroll(0, 0);
      mainCam.setZoom(1);
      applyRetroCameraFilters(this, mainCam);
      playStageWipeIn(this, mainCam, 280);
    }

    fmSynth.setCombatIntensity(0);
    this.playAscentMusic();

    window.dispatchEvent(
      new CustomEvent('sog:stage-change', {
        detail: `W3: FANTASY - ${this.stageDef.stageNumber}`
      })
    );

    const unsubSettings = settingsStore.subscribe(() => {
      const c = this.cameras?.main;
      if (c) applyRetroCameraFilters(this, c);
    });
    const unsubVisualFlags = visualFlags.subscribe(() => {
      const c = this.cameras?.main;
      if (c) applyRetroCameraFilters(this, c);
    });
    const detachToast = gamepadToast.attachToScene(this);
    const onResume = () => {
      this.pauseGuardMs = 180;
    };
    this.events.on(Phaser.Scenes.Events.RESUME, onResume);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsubSettings();
      unsubVisualFlags();
      detachToast();
      this.events.off(Phaser.Scenes.Events.RESUME, onResume);
      this.cleanupSceneResources();
    });

    this.buildSpireCorridor();
    this.raceJuiceGfx = this.add.graphics().setDepth(STAGE_DEPTHS.ROAD_FX + 2);
    this.raceGhostAccumMs = 0;
    this.rebuildSpeedStreaks();
    this.spawnPlayerSkiffs();
    this.continueCtrl.build(this);
    this.buildEncounterSchedule();

    // Support ?stage=w3-r&boss=1 deep-link jumping directly to Golem Warning!
    if (this.startAtBoss) {
      this.raceTimeSec = this.bossWarnSec - 0.15;
      this.scrollSpeedPx = 280;
      this.displayedSpeedKmh = Math.round((280 / 240) * 210);
      for (let i = 0; i < this.schedule.length; i++) {
        if (this.schedule[i].atSec < this.bossWarnSec - 0.2) {
          this.schedule[i].fired = true;
        }
      }
    }

    const hudInit: HudInitData = {
      sourceSceneKey: 'VerticalRaceScene',
      mode: 'vertical_race'
    };
    this.scene.launch('HudScene', hudInit);

    if (!this.startAtBoss) {
      this.showStageIntroCard();
      if (true) {
        this.showControlHintPill();
      }
    }

    this.emitHudSnapshot();
  }

  private acquireHitSet(): Set<number> {
    const s = this.hitSetPool.pop();
    if (s) {
      s.clear();
      return s;
    }
    return new Set<number>();
  }

  private releaseHitSet(s: Set<number> | null): void {
    if (s && this.hitSetPool.length < 48) {
      s.clear();
      this.hitSetPool.push(s);
    }
  }

  private trackTimer(delayMs: number, callback: () => void): Phaser.Time.TimerEvent {
    const ev = this.time.delayedCall(delayMs, () => {
      const idx = this.activeTimers.indexOf(ev);
      if (idx >= 0) this.activeTimers.splice(idx, 1);
      if (this.scene.isActive() && !isSceneTransitioning(this)) {
        callback();
      }
    });
    this.activeTimers.push(ev);
    return ev;
  }

  private trackTween(config: Phaser.Types.Tweens.TweenBuilderConfig): Phaser.Tweens.Tween {
    const origComplete = config.onComplete;
    const tw = this.tweens.add({
      ...config,
      onComplete: (tween, targets, ...rest: unknown[]) => {
        const idx = this.activeTweens.indexOf(tw);
        if (idx >= 0) this.activeTweens.splice(idx, 1);
        if (typeof origComplete === 'function') {
          (origComplete as (t: Phaser.Tweens.Tween, tg: unknown[], ...r: unknown[]) => void)(
            tween,
            targets,
            ...rest
          );
        }
      }
    });
    this.activeTweens.push(tw);
    return tw;
  }

  private cleanupSceneResources(): void {
    for (let i = 0; i < this.activeTimers.length; i++) {
      this.activeTimers[i].remove(false);
    }
    this.activeTimers.length = 0;

    for (let i = 0; i < this.activeTweens.length; i++) {
      this.activeTweens[i].stop();
    }
    this.activeTweens.length = 0;

    this.hitZoomTween?.stop();
    this.hitZoomTween = null;

    const cam = this.cameras?.main;
    if (cam) {
      cam.setZoom(1);
      cam.setScroll(0, 0);
    }

    this.combatIntensity = 0;
    fmSynth.setCombatIntensity(0);

    this.skiffs.length = 0;
    this.warnings.length = 0;
    this.obstacles.length = 0;
    this.starGates.length = 0;
    this.pickups.length = 0;
    this.enemies.length = 0;
    this.projectiles.length = 0;
    this.speedStreaks.length = 0;
    this.sparks.length = 0;
    this.raceJuiceGfx?.destroy();
    this.raceJuiceGfx = null;
    this.raceGhostAccumMs = 0;
    this.hitSetPool.length = 0;
    this.boss = null;
    this.schedule.length = 0;
    this.gateChainStreaks.clear();
    this.hudBuilder.clearEnemy();
    this.continueCtrl.reset();
    this.damageBatcher.reset();

    this.scene.stop('HudScene');
  }

  private playAscentMusic(): void {
    const desired = this.raceConfig.music ?? 'spire_ascent';
    if (TRACKS[desired]) {
      fmSynth.playTrack(desired);
    } else if (TRACKS['fantasy_airship']) {
      fmSynth.playTrack('fantasy_airship');
    }
  }

  private safeSfx(name: SfxName): void {
    fmSynth.sfx(name);
  }

  private emitBanter(payload: HudBanterPayload | null): void {
    if (!payload || !true) return;
    this.events.emit('hud:banter', payload);
  }

  // ==================== SPIRE CORRIDOR & PARALLAX LAYERS ====================

  private buildSpireCorridor(): void {
    const playH = GAME_HEIGHT - PLAYFIELD_TOP_Y;

    this.add
      .rectangle(CENTER_X, CENTER_Y, GAME_WIDTH, GAME_HEIGHT, 0x0a0718)
      .setDepth(STAGE_DEPTHS.SKY - 5);

    // 1. Reused storm sky backdrop visible along flanks & spire chasm (0.18x scroll)
    const skyKey = this.raceConfig.skyKey ?? this.raceConfig.farBackdropKey ?? 'sky-fantasy-storm';
    if (this.textures.exists(skyKey)) {
      this.skyTile = this.add
        .tileSprite(0, PLAYFIELD_TOP_Y, GAME_WIDTH, playH, skyKey)
        .setOrigin(0, 0)
        .setTileScale(1, 2)
        .setAlpha(0.85)
        .setDepth(STAGE_DEPTHS.SKY);
    }

    // 2. Central obsidian Spire bridge road (320x256 tiled at x=80..400, 1.0x scroll, darkened for figure-ground pop)
    const roadKey = this.raceConfig.roadKey ?? this.raceConfig.roadTextureKey ?? 'road-spire-ascent';
    if (this.textures.exists(roadKey)) {
      this.roadTile = this.add
        .tileSprite(80, PLAYFIELD_TOP_Y, 320, playH, roadKey)
        .setOrigin(0, 0)
        .setTint(0x7c82a8)
        .setDepth(STAGE_DEPTHS.ROAD);
    } else {
      this.add
        .rectangle(CENTER_X, PLAYFIELD_TOP_Y + playH * 0.5, 320, playH, 0x18132a)
        .setDepth(STAGE_DEPTHS.ROAD);
      this.roadTile = this.add
        .tileSprite(80, PLAYFIELD_TOP_Y, 320, playH, '__DEFAULT')
        .setOrigin(0, 0)
        .setAlpha(0)
        .setDepth(STAGE_DEPTHS.ROAD);
    }

    // Subtle arcane lane-edge rails flanking road x=80 & x=400
    this.add
      .rectangle(80, PLAYFIELD_TOP_Y + playH * 0.5, 2, playH, 0x38bdf8, 0.52)
      .setDepth(STAGE_DEPTHS.ROAD_FX);
    this.add
      .rectangle(400, PLAYFIELD_TOP_Y + playH * 0.5, 2, playH, 0x38bdf8, 0.52)
      .setDepth(STAGE_DEPTHS.ROAD_FX);

    // 3. Left & Right Spire Gothic Walls (96x256 RGBA: left x=0..96, right flipX x=384..480 at 0.78x scroll)
    const wallKey = this.raceConfig.wallKey ?? this.raceConfig.sideWallTextureKey ?? 'wall-spire-ascent';
    if (this.textures.exists(wallKey)) {
      this.leftWallTile = this.add
        .tileSprite(0, PLAYFIELD_TOP_Y, 96, playH, wallKey)
        .setOrigin(0, 0)
        .setDepth(STAGE_DEPTHS.ROAD_FX + 4);
      this.rightWallTile = this.add
        .tileSprite(384, PLAYFIELD_TOP_Y, 96, playH, wallKey)
        .setOrigin(0, 0)
        .setFlipX(true)
        .setDepth(STAGE_DEPTHS.ROAD_FX + 4);
    } else {
      this.add.rectangle(36, PLAYFIELD_TOP_Y + playH * 0.5, 72, playH, 0x161026).setDepth(STAGE_DEPTHS.ROAD_FX + 4);
      this.add.rectangle(444, PLAYFIELD_TOP_Y + playH * 0.5, 72, playH, 0x161026).setDepth(STAGE_DEPTHS.ROAD_FX + 4);
    }
  }

  private rebuildSpeedStreaks(): void {
    for (let i = 0; i < this.speedStreaks.length; i++) {
      this.speedStreaks[i].rect.destroy();
    }
    this.speedStreaks.length = 0;

    const piPerf = false;
    const count = piPerf ? 6 : 14;
    const palette = [0x48e0f0, 0xc084fc, 0xffcf44, 0x38bdf8];

    // Restrict storm streaks strictly to outer sky flanks (x < 78 || x > 402) with ZERO lines over the 5 bridge lanes!
    for (let i = 0; i < count; i++) {
      const leftFlank = i % 2 === 0;
      const x = leftFlank ? 12 + Math.random() * 62 : 406 + Math.random() * 62;
      const y = PLAYFIELD_TOP_Y + Math.random() * (GAME_HEIGHT - PLAYFIELD_TOP_Y);
      const len = 18 + Math.random() * 28;
      const rect = this.add
        .rectangle(x, y, 2, len, palette[i % palette.length], 0.36)
        .setDepth(STAGE_DEPTHS.ROAD_FX + 5);
      this.speedStreaks.push({
        rect,
        speedMult: 1.4 + Math.random() * 0.6,
        baseLen: len
      });
    }
  }

  // ==================== PLAYER SKIFFS (1P + 2P CO-OP) ====================

  private spawnPlayerSkiffs(): void {
    sessionStore.resetTeamHealthForStage(0);
    if (this.sandboxHero) {
      const p1State = sessionStore.state.players[0];
      const member = p1State.team.find((m) => m.id === this.sandboxHero);
      if (member) {
        member.ko = false;
        member.hp = member.maxHp;
        member.pendingRegen = 0;
        p1State.activeFighter = this.sandboxHero;
      }
    }

    const isCoop = sessionStore.state.twoPlayer && sessionStore.state.players[1].active;
    const p1X = isCoop ? this.laneXs[1] + 24 : this.laneXs[2];
    this.skiffs.push(this.createPlayerSkiff(0, sessionStore.state.players[0].activeFighter, p1X, 286));

    if (isCoop) {
      sessionStore.resetTeamHealthForStage(1);
      const p2X = this.laneXs[3] - 24;
      this.skiffs.push(this.createPlayerSkiff(1, sessionStore.state.players[1].activeFighter, p2X, 286));
    }
  }

  private createPlayerSkiff(playerIndex: 0 | 1, fighterId: FighterId, x: number, y: number): PlayerSkiff {
    const locatorColor = playerIndex === 0 ? 0xffcf44 : 0x38bdf8;

    const shadow = this.hasSoftShadow
      ? this.add.image(x, y + 14, 'shadow-soft').setDisplaySize(42, 14).setAlpha(0.62).setDepth(STAGE_DEPTHS.ROAD_FX + 6)
      : this.add.ellipse(x, y + 14, 38, 12, 0x05050a, 0.5).setDepth(STAGE_DEPTHS.ROAD_FX + 6);
    const shadowBaseScaleX = shadow.scaleX;
    const shadowBaseScaleY = shadow.scaleY;

    // Cleanly positioned beneath rear thruster (y+16) with softer alpha so it never slices across skiff wings
    const locatorGlow = this.add
      .ellipse(x, y + 16, 34, 12, locatorColor, playerIndex === 0 ? 0.14 : 0.18)
      .setStrokeStyle(1, locatorColor, 0.45)
      .setDepth(STAGE_DEPTHS.ROAD_FX + 7);

    const root = this.add.container(x, y).setDepth(STAGE_DEPTHS.ROAD_FX + 18);

    // Rear jet thruster flame pointing downward behind skiff
    const initFlameColor = playerIndex === 0 ? 0x48e0f0 : 0x38bdf8;
    const thrusterFlame = this.add
      .triangle(0, 24, -6, 0, 6, 0, 0, 18, initFlameColor, 0.92)
      .setOrigin(0.5);
    root.add(thrusterFlame);

    // Spread-Shot wing glow (visible while 7.5s Spread-Shot Orb active)
    const spreadAura = this.add.container(0, -6).setVisible(false);
    const wingL = this.add.triangle(-20, 4, 0, -10, -8, 6, 4, 6, 0x48e0f0, 0.75);
    const wingR = this.add.triangle(20, 4, 0, -10, 8, 6, -4, 6, 0x48e0f0, 0.75);
    spreadAura.add([wingL, wingR]);
    root.add(spreadAura);

    let skiffSprite: Phaser.GameObjects.Sprite | null = null;
    let fallbackHero: Phaser.GameObjects.Sprite | null = null;
    let fallbackChassis: Phaser.GameObjects.Rectangle | null = null;

    if (this.hasVerticalBikes) {
      const frame = FIGHTER_SKIFF_ROW[fighterId] * 4;
      skiffSprite = this.add
        .sprite(0, 0, 'vertical-bikes', frame)
        .setOrigin(0.5, 0.5)
        .setScale(0.96);
      if (playerIndex === 1) {
        skiffSprite.setTint(0xd8f5ff);
      }
      root.add(skiffSprite);
    } else {
      fallbackChassis = this.add
        .rectangle(0, 2, 24, 38, 0x1e2540)
        .setStrokeStyle(2, HERO_CHASSIS_ACCENT[fighterId]);
      const nose = this.add.triangle(0, -22, -10, 8, 10, 8, 0, -8, HERO_CHASSIS_ACCENT[fighterId], 0.95);
      root.add([fallbackChassis, nose]);
      const hDef = FIGHTER_MAP[fighterId];
      if (this.textures.exists(hDef.textureKey)) {
        fallbackHero = this.add
          .sprite(0, 4, hDef.textureKey, HERO_FRAMES.idle[0])
          .setOrigin(0.5, 0.7)
          .setScale(0.4);
        root.add(fallbackHero);
      }
    }

    // Arcane Aegis Shield hex halo (visible while Shield Orb active)
    const shieldAura = this.add.container(0, 0).setVisible(false);
    const shieldOuter = this.add
      .circle(0, 0, 26, 0xc084fc, 0.2)
      .setStrokeStyle(2, 0xffcf44, 0.95);
    const shieldInner = this.add
      .circle(0, 0, 21, 0xffcf44, 0.08)
      .setStrokeStyle(1, 0x48e0f0, 0.8);
    shieldAura.add([shieldOuter, shieldInner]);
    root.add(shieldAura);

    // Solar Updraft Turbo Ram prow (visible during Turbo Surge)
    const turboAura = this.add.container(0, -14).setVisible(false);
    const prowGlow = this.add
      .ellipse(0, -4, 42, 34, 0x48e0f0, 0.34)
      .setStrokeStyle(2, 0xffcf44, 0.95);
    const prowSpear = this.add
      .triangle(0, -20, -16, 12, 16, 12, 0, -14, 0xffcf44, 0.56)
      .setStrokeStyle(1, 0xffffff, 0.92);
    turboAura.add([prowGlow, prowSpear]);
    root.add(turboAura);

    return {
      playerIndex,
      fighterId,
      x,
      y,
      z: 0,
      vx: 0,
      vy: 0,
      bankAngle: 0,
      fireCooldownMs: 0,
      turboCharge: 1.0,
      turboActiveMs: 0,
      turboInvulnMs: 0,
      vaultMs: 0,
      vaultCooldownMs: 0,
      spreadMs: 0,
      windBoostMs: 0,
      hasShield: false,
      invulnMs: 0,
      graceInvulnMs: 650,
      swapCooldownMs: 0,
      hurtMoodMs: 0,
      animMs: 0,
      downWaiting: false,
      shadowBaseScaleX,
      shadowBaseScaleY,
      lastFlameColor: initFlameColor,
      lastSkiffFrame: -1,
      lastChassisFighter: fighterId,
      root,
      skiffSprite,
      fallbackHero,
      fallbackChassis,
      turboAura,
      shieldAura,
      spreadAura,
      thrusterFlame,
      locatorGlow,
      shadow,
      clearedWalls: new Set<number>()
    };
  }

  private syncSkiffFighterVisual(skiff: PlayerSkiff, moveX: number): void {
    if (skiff.skiffSprite && this.hasVerticalBikes) {
      const base = FIGHTER_SKIFF_ROW[skiff.fighterId] * 4;
      let col = 0;
      if (skiff.turboActiveMs > 0 || skiff.windBoostMs > 0) col = 3;
      else if (moveX < -0.2) col = 1;
      else if (moveX > 0.2) col = 2;
      const frame = base + col;
      if (skiff.lastSkiffFrame !== frame) {
        skiff.lastSkiffFrame = frame;
        skiff.skiffSprite.setFrame(frame);
      }
    } else {
      if (skiff.fallbackChassis && skiff.lastChassisFighter !== skiff.fighterId) {
        skiff.lastChassisFighter = skiff.fighterId;
        skiff.fallbackChassis.setStrokeStyle(2, HERO_CHASSIS_ACCENT[skiff.fighterId]);
      }
      if (skiff.fallbackHero) {
        const hDef = FIGHTER_MAP[skiff.fighterId];
        if (this.textures.exists(hDef.textureKey) && skiff.fallbackHero.texture.key !== hDef.textureKey) {
          skiff.fallbackHero.setTexture(hDef.textureKey, HERO_FRAMES.idle[0]);
        }
      }
    }
  }

  // ==================== 55-SECOND ASCENT TIMELINE ====================

  private buildEncounterSchedule(): void {
    const ln = (idx: number) => clamp(idx, 0, this.laneXs.length - 1);
    const add = (atSec: number, run: () => void) => {
      this.schedule.push({ atSec, fired: false, run });
    };

    // --- 0-5s: Launch + start_w3_r banter + Center Wind Boost Pad -> 4 Star Gates ---
    add(0.7, () => {
      this.emitBanter(pickBanterPayload('stage_start', 'w3-r'));
    });
    add(1.8, () => {
      this.warnAndSpawnWindPadAndGateChain(ln(2), 4);
    });

    // --- 5-17s: Page-Swarms, Obsidian Pillars, Gargoyles, Lightning Wall, Twin Turrets + Spread Orb ---
    add(5.2, () => {
      this.spawnPageSwarmRibbon(0, 4, 5);
    });
    add(7.2, () => {
      this.warnAndSpawnPillar(ln(1));
      this.warnAndSpawnPillar(ln(3));
      this.trackTimer(350, () => this.warnAndSpawnGargoyle(ln(2)));
    });
    add(9.8, () => {
      this.warnAndSpawnGargoyle(ln(1));
      this.warnAndSpawnPillar(ln(2));
      this.trackTimer(280, () => this.warnAndSpawnGargoyle(ln(3)));
    });
    add(11.6, () => {
      this.warnAndSpawnLightningWall(ln(1), ln(3));
    });
    add(13.6, () => {
      this.warnAndSpawnSpellTurret(ln(0));
      this.warnAndSpawnSpellTurret(ln(4));
    });
    add(14.5, () => {
      this.spawnPickup('spread_orb', this.laneXs[ln(2)], SPAWN_TOP_Y);
      this.spawnPopup('SPREAD ORB!', this.laneXs[ln(2)], 96, 0x48e0f0);
    });
    add(15.4, () => {
      // X-cross Page-Swarm ribbon!
      this.spawnPageSwarmRibbon(0, 4, 5);
      this.trackTimer(220, () => this.spawnPageSwarmRibbon(4, 0, 5));
    });

    // --- 17-21s: Storm Cloudbreak + Dual Wind Boost Pads -> 5-Gate chains ---
    add(17.1, () => {
      this.triggerStormCloudbreak();
    });
    add(17.8, () => {
      this.warnAndSpawnWindPadAndGateChain(ln(1), 5);
    });
    add(19.6, () => {
      this.warnAndSpawnWindPadAndGateChain(ln(3), 5);
    });

    // --- 21-34s: 3-Gargoyle V-Formation, Staggered Lightning Walls, Twin Turrets, Heal + Shield + Spread ---
    add(21.6, () => {
      this.warnAndSpawnGargoyle(ln(2));
      this.trackTimer(240, () => {
        this.warnAndSpawnGargoyle(ln(1));
        this.warnAndSpawnGargoyle(ln(3));
      });
    });
    add(24.0, () => {
      this.warnAndSpawnLightningWall(ln(0), ln(2));
      this.warnAndSpawnPillar(ln(4));
    });
    add(25.8, () => {
      this.warnAndSpawnLightningWall(ln(2), ln(4));
      this.warnAndSpawnPillar(ln(0));
    });
    add(27.2, () => {
      this.warnAndSpawnSpellTurret(ln(0));
      this.warnAndSpawnSpellTurret(ln(4));
    });
    add(28.0, () => {
      // Guaranteed mid-ascent Irn-Bru heal orb!
      this.spawnPickup('irnbru', this.laneXs[ln(2)], SPAWN_TOP_Y);
      this.spawnPopup('IRN-BRU AHEAD!', this.laneXs[ln(2)], 96, 0x3be07e);
    });
    add(29.6, () => {
      // Guaranteed Arcane Aegis Shield Orb!
      this.spawnPickup('shield_orb', this.laneXs[ln(3)], SPAWN_TOP_Y);
      this.warnAndSpawnPillar(ln(0));
      this.warnAndSpawnPillar(ln(2));
    });
    add(31.4, () => {
      this.spawnPageSwarmRibbon(4, 0, 5);
      this.warnAndSpawnGargoyle(ln(1));
      this.warnAndSpawnGargoyle(ln(3));
    });
    add(32.3, () => {
      // Pre-boss Spread-Shot Orb!
      this.spawnPickup('spread_orb', this.laneXs[ln(2)], SPAWN_TOP_Y);
    });

    // --- 34-37s: Boss Warning Banner (3000ms) -> boss_golem banter at 37.2s ---
    add(this.bossWarnSec, () => {
      this.triggerGolemWarning();
    });

    // --- 37-55s: SPIRE GATEKEEPER GOLEM Mini-Boss ---
    add(this.bossStartSec, () => {
      this.spawnSpireGolem();
    });

    this.schedule.sort((a, b) => a.atSec - b.atSec);
  }

  private triggerStormCloudbreak(): void {
    this.safeSfx('corvid_awaken');
    this.addShake(3.4, 260);
    const flash = this.add
      .rectangle(CENTER_X, CENTER_Y, GAME_WIDTH, GAME_HEIGHT, 0x38bdf8, 0.52)
      .setDepth(STAGE_DEPTHS.OVERLAY - 5);
    this.trackTween({
      targets: flash,
      alpha: 0,
      duration: 420,
      ease: 'Quad.easeOut',
      onComplete: () => flash.destroy()
    });
    this.spawnPopup('STORM CLOUDBREAK!', CENTER_X, 134, 0x48e0f0);
  }

  private triggerGolemWarning(): void {
    this.bossPhaseActive = true;
    this.safeSfx('boss_warning');
    this.safeSfx('golem_roar');
    this.setMusicIntensity(1);
    this.bossBanner = 'WARNING! SPIRE GATEKEEPER';
    this.bossTagline = 'OBSIDIAN COLOSSUS GOLEM';
    this.bossHudKey = this.raceConfig.bossHudKey ?? 'hud-jk';
    this.bossBannerMs = 3000;
    this.addShake(3.8, 300);
    // Fire boss_golem banter cleanly at t=37.2s (3200ms after 34.0s warning) AFTER 3000ms banner clears!
    this.trackTimer(3200, () => {
      this.emitBanter(pickBanterPayload('boss_phase', 'golem', 'arin'));
    });
  }

  // ==================== TOP-EDGE WARNINGS & SPAWNERS ====================

  private addTopWarning(
    lanes: number[],
    label: string,
    color: number,
    onExpire: () => void,
    durationMs = WARNING_DURATION_MS
  ): void {
    const container = this.add.container(0, 0).setDepth(STAGE_DEPTHS.BANNER - 10);
    const badgeW = label.length > 2 ? 48 : 22;
    const stripH = 76;
    const stripY = WARNING_Y + 8 + stripH * 0.5;
    for (let i = 0; i < lanes.length; i++) {
      const lx = this.laneXs[clamp(lanes[i], 0, this.laneXs.length - 1)];
      // 76px tall translucent pulsing lane-preview strip descending from top warning badge
      const stripBg = this.add
        .rectangle(lx, stripY, 38, stripH, color, 0.18)
        .setStrokeStyle(1, color, 0.45);
      const stripRail = this.add.rectangle(lx, stripY, 2, stripH - 6, color, 0.55);
      const badge = this.add
        .rectangle(lx, WARNING_Y, badgeW, 16, 0x16050c, 0.92)
        .setStrokeStyle(1, color);
      const txt = this.add
        .bitmapText(lx, WARNING_Y, FONT_SMALL, label, 8)
        .setOrigin(0.5)
        .setTint(color);
      container.add([stripBg, stripRail, badge, txt]);
    }
    this.warnings.push({
      remainingMs: durationMs,
      totalMs: durationMs,
      container,
      onExpire,
      done: false
    });
  }

  private warnAndSpawnWindPadAndGateChain(laneIdx: number, gateCount: number): void {
    this.addTopWarning(
      [laneIdx],
      '^^^',
      0x3be07e,
      () => {
        this.spawnWindPadAndGateChain(laneIdx, gateCount);
      },
      500
    );
  }

  private warnAndSpawnPillar(laneIdx: number): void {
    this.addTopWarning([laneIdx], '!', 0xffcf44, () => {
      this.spawnObsidianPillar(laneIdx);
    });
  }

  private spawnObsidianPillar(laneIdx: number, startY = SPAWN_TOP_Y): void {
    const x = this.laneXs[clamp(laneIdx, 0, this.laneXs.length - 1)];
    const shadow = this.hasSoftShadow
      ? this.add.image(x + 4, startY + 14, 'shadow-soft').setDisplaySize(44, 16).setAlpha(0.55).setDepth(STAGE_DEPTHS.ROAD_FX + 5)
      : this.add.ellipse(x + 4, startY + 14, 40, 14, 0x05050a, 0.48).setDepth(STAGE_DEPTHS.ROAD_FX + 5);
    const halo = this.add
      .ellipse(x, startY + 2, 44, 46, 0xff4c4c, 0.24)
      .setStrokeStyle(1.5, 0xffcf44, 0.88)
      .setDepth(STAGE_DEPTHS.ROAD_FX + 10);

    let visual: Phaser.GameObjects.GameObject;
    let sprite: Phaser.GameObjects.Sprite | null = null;
    if (this.hasVerticalHazards) {
      sprite = this.add
        .sprite(x, startY, 'vertical-hazards', 0)
        .setOrigin(0.5, 0.5)
        .setScale(0.62)
        .setDepth(STAGE_DEPTHS.ROAD_FX + 12);
      visual = sprite;
    } else {
      const cont = this.add.container(x, startY).setDepth(STAGE_DEPTHS.ROAD_FX + 12);
      const body = this.add.rectangle(0, 0, 34, 44, 0x2a1f3d).setStrokeStyle(2, 0xc084fc);
      const rune = this.add.rectangle(0, 0, 10, 26, 0xa855f7, 0.8);
      cont.add([body, rune]);
      visual = cont;
    }

    this.obstacles.push({
      id: this.nextEntityId++,
      kind: 'obsidian_pillar',
      x,
      y: startY,
      halfW: 19,
      halfH: 22,
      hp: 30,
      maxHp: 30,
      destructible: true,
      scoreValue: 150,
      flashMs: 0,
      dead: false,
      visual,
      sprite,
      shadow,
      halo,
      hitPlayerMask: 0
    });
  }

  private warnAndSpawnLightningWall(laneStart: number, laneEnd: number): void {
    const lanes: number[] = [];
    for (let l = laneStart; l <= laneEnd; l++) lanes.push(l);
    this.addTopWarning(lanes, 'VAULT!', 0x48e0f0, () => {
      this.spawnLightningWall(laneStart, laneEnd);
    });
  }

  private spawnLightningWall(laneStart: number, laneEnd: number): void {
    const leftX = this.laneXs[laneStart];
    const rightX = this.laneXs[laneEnd];
    const midX = (leftX + rightX) * 0.5;
    const spanW = rightX - leftX + 44;

    const cont = this.add.container(midX, SPAWN_TOP_Y).setDepth(STAGE_DEPTHS.ROAD_FX + 13);
    const beamOuter = this.add
      .rectangle(0, 0, spanW, 14, 0x38bdf8, 0.52)
      .setStrokeStyle(1, 0xe0f2fe, 0.92);
    const beamCore = this.add.rectangle(0, 0, spanW - 6, 5, 0xfdf4ff, 0.95);
    cont.add([beamOuter, beamCore]);

    if (this.hasVerticalHazards) {
      for (let l = laneStart; l <= laneEnd; l++) {
        const sp = this.add
          .sprite(this.laneXs[l] - midX, 0, 'vertical-hazards', 1)
          .setOrigin(0.5)
          .setScale(0.68, 0.56);
        cont.add(sp);
      }
    } else {
      const capL = this.add.rectangle(-spanW * 0.5, 0, 12, 18, 0x1e1b4b).setStrokeStyle(2, 0x48e0f0);
      const capR = this.add.rectangle(spanW * 0.5, 0, 12, 18, 0x1e1b4b).setStrokeStyle(2, 0x48e0f0);
      cont.add([capL, capR]);
    }

    this.obstacles.push({
      id: this.nextEntityId++,
      kind: 'lightning_wall',
      x: midX,
      y: SPAWN_TOP_Y,
      halfW: spanW * 0.48,
      halfH: 10,
      hp: 9999,
      maxHp: 9999,
      destructible: false,
      scoreValue: 0,
      flashMs: 0,
      dead: false,
      visual: cont,
      sprite: null,
      shadow: null,
      halo: null,
      hitPlayerMask: 0
    });
  }

  private spawnWindPadAndGateChain(laneIdx: number, gateCount: number): void {
    const x = this.laneXs[clamp(laneIdx, 0, this.laneXs.length - 1)];

    // 1. Emerald-Cyan Wind Boost Pad + friendly ground halo
    const padHalo = this.add
      .ellipse(x, SPAWN_TOP_Y, 50, 58, 0x3be07e, 0.22)
      .setStrokeStyle(2, 0x48e0f0, 0.88)
      .setDepth(STAGE_DEPTHS.ROAD_FX + 7);
    let padVisual: Phaser.GameObjects.GameObject;
    if (this.hasVerticalHazards) {
      padVisual = this.add
        .sprite(x, SPAWN_TOP_Y, 'vertical-hazards', 2)
        .setOrigin(0.5)
        .setScale(0.64)
        .setDepth(STAGE_DEPTHS.ROAD_FX + 8);
    } else {
      const cont = this.add.container(x, SPAWN_TOP_Y).setDepth(STAGE_DEPTHS.ROAD_FX + 8);
      const base = this.add.rectangle(0, 0, 44, 52, 0x064e3b, 0.9).setStrokeStyle(2, 0x3be07e);
      const chev = this.add.triangle(0, -4, -12, 8, 12, 8, 0, -10, 0x48e0f0, 0.95);
      cont.add([base, chev]);
      padVisual = cont;
    }

    this.obstacles.push({
      id: this.nextEntityId++,
      kind: 'boost_pad',
      x,
      y: SPAWN_TOP_Y,
      halfW: 24,
      halfH: 26,
      hp: 9999,
      maxHp: 9999,
      destructible: false,
      scoreValue: 0,
      flashMs: 0,
      dead: false,
      visual: padVisual,
      sprite: null,
      shadow: null,
      halo: padHalo,
      hitPlayerMask: 0
    });

    // 2. Chain of 3-5 Golden Star Gates tightly spaced (54px -> clears inside 950ms Wind Boost!)
    const chainId = this.nextChainId++;
    this.gateChainStreaks.set(chainId, 0);
    for (let i = 0; i < gateCount; i++) {
      const gy = SPAWN_TOP_Y - 62 - i * 54;
      this.spawnStarGate(x, gy, chainId);
    }
  }

  private spawnStarGate(x: number, y: number, chainId: number): void {
    let visual: Phaser.GameObjects.GameObject;
    let sprite: Phaser.GameObjects.Sprite | null = null;
    if (this.hasRaceHazards) {
      sprite = this.add
        .sprite(x, y, 'race-hazards', 3)
        .setOrigin(0.5)
        .setScale(0.52)
        .setDepth(STAGE_DEPTHS.ROAD_FX + 15);
      visual = sprite;
    } else {
      const cont = this.add.container(x, y).setDepth(STAGE_DEPTHS.ROAD_FX + 15);
      const ring = this.add.ellipse(0, 0, 26, 18, 0xffcf44, 0.25).setStrokeStyle(3, 0xffd633);
      const gem = this.add.rectangle(0, 0, 8, 8, 0xfff7c2).setAngle(45);
      cont.add([ring, gem]);
      visual = cont;
    }

    this.starGates.push({
      x,
      y,
      chainId,
      dead: false,
      animMs: Math.random() * 200,
      visual,
      sprite
    });
  }

  private spawnPickup(kind: 'spread_orb' | 'shield_orb' | 'irnbru', x: number, y: number): void {
    const container = this.add.container(x, y).setDepth(STAGE_DEPTHS.ROAD_FX + 16);
    const haloColor = kind === 'spread_orb' ? 0x48e0f0 : kind === 'shield_orb' ? 0xffcf44 : 0x3be07e;
    const halo = this.add.circle(0, 0, 17, haloColor, 0.2).setStrokeStyle(1, haloColor, 0.9);
    container.add(halo);

    if (kind === 'irnbru' && this.hasItemsSheet) {
      const icon = this.add.sprite(0, 0, 'items', ITEM_FRAMES.irnbru).setScale(0.84);
      container.add(icon);
    } else if (kind !== 'irnbru' && this.hasVerticalHazards) {
      const frame = kind === 'spread_orb' ? 3 : 4;
      const icon = this.add.sprite(0, 0, 'vertical-hazards', frame).setScale(0.44);
      container.add(icon);
    } else {
      const gem = this.add.rectangle(0, 0, 14, 14, haloColor).setAngle(45).setStrokeStyle(2, 0xffffff);
      container.add(gem);
    }

    this.pickups.push({
      kind,
      x,
      y,
      bobPhase: Math.random() * Math.PI * 2,
      dead: false,
      container
    });
  }

  private warnAndSpawnGargoyle(laneIdx: number): void {
    this.addTopWarning([laneIdx], '!', 0xf472b6, () => {
      this.spawnGargoyle(laneIdx);
    });
  }

  private spawnGargoyle(laneIdx: number): void {
    const x = this.laneXs[clamp(laneIdx, 0, this.laneXs.length - 1)];
    const shadow = this.add.ellipse(x, SPAWN_TOP_Y + 20, 28, 10, 0x05050a, 0.4).setDepth(STAGE_DEPTHS.ROAD_FX + 6);
    const halo = this.add
      .ellipse(x, SPAWN_TOP_Y + 2, 38, 30, 0xff4c4c, 0.24)
      .setStrokeStyle(1.5, 0xffcf44, 0.85)
      .setDepth(STAGE_DEPTHS.ROAD_FX + 13);
    const lockGlint = this.add
      .circle(x, SPAWN_TOP_Y + 10, 6, 0xff4c4c, 0.92)
      .setDepth(STAGE_DEPTHS.ROAD_FX + 22)
      .setVisible(false);

    let visual: Phaser.GameObjects.GameObject;
    let sprite: Phaser.GameObjects.Sprite | null = null;
    if (this.hasVerticalHazards) {
      sprite = this.add
        .sprite(x, SPAWN_TOP_Y, 'vertical-hazards', 5)
        .setOrigin(0.5)
        .setScale(0.56)
        .setDepth(STAGE_DEPTHS.ROAD_FX + 15);
      visual = sprite;
    } else {
      const cont = this.add.container(x, SPAWN_TOP_Y).setDepth(STAGE_DEPTHS.ROAD_FX + 15);
      const wing = this.add.triangle(0, 0, -20, -6, 20, -6, 0, 14, 0x4c1d95).setStrokeStyle(2, 0x38bdf8);
      const eye = this.add.circle(0, 4, 4, 0xef4444);
      cont.add([wing, eye]);
      visual = cont;
    }

    this.enemies.push({
      id: this.nextEntityId++,
      kind: 'gargoyle',
      x,
      y: SPAWN_TOP_Y,
      vx: 0,
      vy: 150,
      baseX: x,
      hoverTargetY: 132 + Math.random() * 38,
      weavePhase: Math.random() * Math.PI * 2,
      weaveAmp: 24,
      weaveSpeed: 3.2,
      hp: 22,
      maxHp: 22,
      scoreValue: 300,
      chargeMs: 850,
      hasFired: false,
      flashMs: 0,
      animMs: 0,
      state: 'enter',
      dead: false,
      visual,
      sprite,
      shadow,
      halo,
      lockGlint
    });
  }

  private warnAndSpawnSpellTurret(laneIdx: number): void {
    this.addTopWarning([laneIdx], '!', 0xc084fc, () => {
      this.spawnSpellTurret(laneIdx);
    });
  }

  private spawnSpellTurret(laneIdx: number): void {
    const x = this.laneXs[clamp(laneIdx, 0, this.laneXs.length - 1)];
    const shadow = this.add.ellipse(x, SPAWN_TOP_Y + 14, 34, 12, 0x05050a, 0.45).setDepth(STAGE_DEPTHS.ROAD_FX + 6);
    const halo = this.add
      .ellipse(x, SPAWN_TOP_Y + 2, 42, 44, 0xff4c4c, 0.24)
      .setStrokeStyle(1.5, 0xffcf44, 0.88)
      .setDepth(STAGE_DEPTHS.ROAD_FX + 12);
    const lockGlint = this.add
      .circle(x, SPAWN_TOP_Y + 12, 6, 0xffcf44, 0.92)
      .setStrokeStyle(1, 0xff4c4c)
      .setDepth(STAGE_DEPTHS.ROAD_FX + 22)
      .setVisible(false);

    let visual: Phaser.GameObjects.GameObject;
    let sprite: Phaser.GameObjects.Sprite | null = null;
    if (this.hasVerticalHazards) {
      sprite = this.add
        .sprite(x, SPAWN_TOP_Y, 'vertical-hazards', 7)
        .setOrigin(0.5)
        .setScale(0.58)
        .setDepth(STAGE_DEPTHS.ROAD_FX + 14);
      visual = sprite;
    } else {
      const cont = this.add.container(x, SPAWN_TOP_Y).setDepth(STAGE_DEPTHS.ROAD_FX + 14);
      const base = this.add.rectangle(0, 0, 30, 36, 0x312e81).setStrokeStyle(2, 0xc084fc);
      const gem = this.add.circle(0, 2, 7, 0xe879f9);
      cont.add([base, gem]);
      visual = cont;
    }

    this.enemies.push({
      id: this.nextEntityId++,
      kind: 'spell_turret',
      x,
      y: SPAWN_TOP_Y,
      vx: 0,
      vy: 105,
      baseX: x,
      hoverTargetY: 165,
      weavePhase: 0,
      weaveAmp: 0,
      weaveSpeed: 0,
      hp: 36,
      maxHp: 36,
      scoreValue: 400,
      chargeMs: 920,
      hasFired: false,
      flashMs: 0,
      animMs: 0,
      state: 'enter',
      dead: false,
      visual,
      sprite,
      shadow,
      halo,
      lockGlint
    });
  }

  private spawnPageSwarmRibbon(fromLane: number, toLane: number, count: number): void {
    const startX = this.laneXs[clamp(fromLane, 0, this.laneXs.length - 1)];
    const endX = this.laneXs[clamp(toLane, 0, this.laneXs.length - 1)];
    const vx = (endX - startX) * 0.38;

    for (let i = 0; i < count; i++) {
      this.trackTimer(i * 150, () => {
        const cont = this.add.container(startX, SPAWN_TOP_Y).setDepth(STAGE_DEPTHS.ROAD_FX + 15);
        const page = this.add.rectangle(0, 0, 14, 18, 0xfef3c7).setStrokeStyle(1, 0xa855f7);
        const sigil = this.add.rectangle(0, 0, 6, 8, 0xc084fc, 0.85);
        cont.add([page, sigil]);

        this.enemies.push({
          id: this.nextEntityId++,
          kind: 'page_swarm',
          x: startX,
          y: SPAWN_TOP_Y,
          vx,
          vy: 130,
          baseX: startX,
          hoverTargetY: 0,
          weavePhase: i * 0.8,
          weaveAmp: 16,
          weaveSpeed: 5.2,
          hp: 10,
          maxHp: 10,
          scoreValue: 120,
          chargeMs: 0,
          hasFired: true,
          flashMs: 0,
          animMs: 0,
          state: 'engage',
          dead: false,
          visual: cont,
          sprite: null,
          shadow: null,
          halo: null,
          lockGlint: null
        });
      });
    }
  }

  // ==================== SPIRE GATEKEEPER GOLEM MINI-BOSS ====================

  private spawnSpireGolem(): void {
    if (this.boss) return;
    const isHard = settingsStore.get().difficulty === 'hard';
    const isCoop = this.skiffs.length > 1;
    const baseHp = isHard ? (this.raceConfig.bossHpHard ?? 540) : (this.raceConfig.bossHp ?? 440);
    const maxHp = isCoop ? Math.round(baseHp * 1.25) : baseHp;

    const startX = CENTER_X;
    const startY = 30;
    const shadow = this.hasSoftShadow
      ? this.add.image(startX, startY + 28, 'shadow-soft').setDisplaySize(108, 28).setAlpha(0.65).setDepth(STAGE_DEPTHS.ROAD_FX + 10)
      : this.add.ellipse(startX, startY + 28, 102, 24, 0x05050a, 0.5).setDepth(STAGE_DEPTHS.ROAD_FX + 10);
    const halo = this.add
      .ellipse(startX, startY + 6, 108, 68, 0xff4c4c, 0.22)
      .setStrokeStyle(2, 0xffcf44, 0.85)
      .setDepth(STAGE_DEPTHS.ROAD_FX + 22);

    const visual = this.add.container(startX, startY).setDepth(STAGE_DEPTHS.ROAD_FX + 24);
    let sprite: Phaser.GameObjects.Sprite | null = null;
    if (this.hasVerticalHazards) {
      sprite = this.add
        .sprite(0, 0, 'vertical-hazards', 8)
        .setOrigin(0.5)
        .setScale(1.08);
      visual.add(sprite);
    } else {
      const shoulders = this.add.rectangle(0, -6, 98, 52, 0x1f1735).setStrokeStyle(3, 0xc084fc);
      const core = this.add.circle(0, 0, 14, 0xef4444).setStrokeStyle(2, 0xffcf44);
      const eyeL = this.add.rectangle(-18, -16, 10, 6, 0xffcf44);
      const eyeR = this.add.rectangle(18, -16, 10, 6, 0xffcf44);
      visual.add([shoulders, core, eyeL, eyeR]);
    }

    this.boss = {
      active: true,
      defeated: false,
      escaped: false,
      x: startX,
      y: startY,
      targetX: CENTER_X,
      targetY: 118,
      hp: maxHp,
      maxHp,
      flashMs: 0,
      animMs: 0,
      phase2Triggered: false,
      attackState: 'idle',
      attackTimerMs: 1150,
      cycleIndex: 0,
      beamLanes: [],
      beamVisuals: null,
      beamTelegraphBands: [],
      beamHitMask: 0,
      visual,
      sprite,
      shadow,
      halo
    };

    const bossHudName =
      this.raceConfig.bossName && this.raceConfig.bossName.length <= 14
        ? this.raceConfig.bossName
        : 'SPIRE GOLEM';
    this.hudBuilder.setEnemy(
      bossHudName,
      maxHp,
      maxHp,
      2,
      true,
      this.raceConfig.bossHudKey ?? 'hud-jk'
    );
    this.lastHudEnemyTimerMs = 99999;
  }

  private updateSpireGolem(dtSec: number, dtMs: number): void {
    const b = this.boss;
    if (!b || !b.active || b.defeated || b.escaped) return;

    b.animMs += dtMs;
    if (b.flashMs > 0) {
      b.flashMs = Math.max(0, b.flashMs - dtMs);
      if (b.flashMs <= 0 && b.sprite) {
        b.sprite.clearTint();
        b.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
      }
    }

    // Pace horizontally inside x=136..344 at y=118
    if (b.attackState === 'idle') {
      const target = pickLivingPlayer(this.skiffs, this.targetCursor);
      const desiredX = target ? target.x : CENTER_X + Math.sin(this.raceTimeSec * 1.4) * 90;
      b.targetX = clamp(desiredX, 136, 344);
    }

    const lerpRate = b.attackState === 'beam_fire' ? 1.4 : 3.8;
    b.x += (b.targetX - b.x) * Math.min(1, lerpRate * dtSec);
    b.y += (b.targetY - b.y) * Math.min(1, 3.6 * dtSec);

    const bobY = Math.sin(b.animMs * 0.006) * 3.5;
    b.visual.setPosition(Math.round(b.x), Math.round(b.y + bobY));
    b.shadow.setPosition(Math.round(b.x), Math.round(b.y + 30));
    b.halo.setPosition(Math.round(b.x), Math.round(b.y + 6));

    if (b.sprite && this.hasVerticalHazards) {
      const overdriveVisual = b.phase2Triggered || b.attackState === 'beam_fire' || b.attackState === 'radial_ring';
      b.sprite.setFrame(overdriveVisual ? 9 : 8);
    }

    // Phase 2 Escalation at <= 50% HP: GOLEM OVERDRIVE! + radial orb ring + 2 flank Gargoyles!
    if (!b.phase2Triggered && b.hp <= b.maxHp * 0.5) {
      b.phase2Triggered = true;
      this.setMusicIntensity(2);
      this.safeSfx('golem_roar');
      this.safeSfx('boss_transform');
      this.addShake(4.2, 320);
      this.triggerHitZoom(1.04, 150);
      this.spawnPopup('GOLEM OVERDRIVE!', b.x, b.y + 42, 0xf472b6);
      this.emitBanter(pickBanterPayload('boss_phase', 'golem_p2', 'brian'));
      this.fireGolemRadialRing(b);
      this.warnAndSpawnGargoyle(0);
      this.trackTimer(340, () => this.warnAndSpawnGargoyle(4));
    }

    // Boss Attack State Machine
    b.attackTimerMs -= dtMs;
    if (b.attackState === 'idle' && b.attackTimerMs <= 0) {
      const mod = b.phase2Triggered ? 3 : 2;
      const moveIdx = b.cycleIndex % mod;
      b.cycleIndex += 1;

      if (moveIdx === 0) {
        // 1. Twin Eye-Beam Sweep across 2 vertical lanes centered on target player!
        const target = pickLivingPlayer(this.skiffs, this.targetCursor);
        const nearest = target ? this.nearestLaneIndex(target.x) : 2;
        const l0 = clamp(nearest, 0, this.laneXs.length - 2);
        b.beamLanes.length = 2;
        b.beamLanes[0] = l0;
        b.beamLanes[1] = l0 + 1;
        b.targetX = clamp((this.laneXs[l0] + this.laneXs[l0 + 1]) * 0.5, 136, 344);
        b.attackState = 'beam_telegraph';
        b.attackTimerMs = GOLEM_BEAM_TELEGRAPH_MS;
        b.beamHitMask = 0;
        this.buildGolemBeamVisuals(b, false);
        this.safeSfx('boss_alert');
      } else if (moveIdx === 1) {
        // 2. Obsidian Fist-Barrage: drops 3 shootable Pillars (always leaves 2 safe lanes!)
        b.attackState = 'pillar_barrage';
        b.attackTimerMs = 1050;
        const chosen = GOLEM_PILLAR_PATTERNS[b.cycleIndex % GOLEM_PILLAR_PATTERNS.length];
        this.safeSfx('boss_slam');
        this.addShake(2.8, 180);
        for (let i = 0; i < chosen.length; i++) {
          const laneIdx = chosen[i];
          this.trackTimer(i * 150, () => {
            if (this.boss && !this.boss.defeated && !this.boss.escaped) {
              this.warnAndSpawnPillar(laneIdx);
            }
          });
        }
      } else {
        // 3. Phase 2 Slow 8-Way Radial Arcane Orb Ring (wide >= 42px gaps!)
        b.attackState = 'radial_ring';
        b.attackTimerMs = 950;
        this.fireGolemRadialRing(b);
      }
    } else if (b.attackState === 'beam_telegraph') {
      const windup = clamp(1 - b.attackTimerMs / GOLEM_BEAM_TELEGRAPH_MS, 0, 1);
      const scaleX = 0.45 + 0.55 * windup;
      for (let bi = 0; bi < b.beamTelegraphBands.length; bi++) {
        b.beamTelegraphBands[bi].setScale(scaleX, 1);
      }
      if (b.beamVisuals) {
        b.beamVisuals.setAlpha(Math.floor(b.animMs / 65) % 2 === 0 ? 0.92 : 0.42);
      }
      if (b.attackTimerMs <= 0) {
        b.attackState = 'beam_fire';
        b.attackTimerMs = 560;
        this.buildGolemBeamVisuals(b, true);
        this.safeSfx('rift_laser');
        this.addShake(3.2, 220);
      }
    } else if (b.attackState === 'beam_fire') {
      for (let i = 0; i < this.skiffs.length; i++) {
        const sk = this.skiffs[i];
        const pBit = 1 << sk.playerIndex;
        if (sk.downWaiting || (b.beamHitMask & pBit) !== 0) continue;
        if (sk.turboInvulnMs > 0 || sk.vaultMs > 0 || sk.invulnMs > 0 || sk.graceInvulnMs > 0) continue;
        for (let li = 0; li < b.beamLanes.length; li++) {
          const lx = this.laneXs[b.beamLanes[li]];
          if (Math.abs(sk.x - lx) <= 17 && sk.y > b.y + 18) {
            b.beamHitMask |= pBit;
            this.damagePlayerSkiff(sk, 16);
            break;
          }
        }
      }
      if (b.attackTimerMs <= 0) {
        this.clearGolemBeamVisuals(b);
        b.attackState = 'idle';
        b.attackTimerMs = b.phase2Triggered ? 950 : 1220;
      }
    } else if ((b.attackState === 'pillar_barrage' || b.attackState === 'radial_ring') && b.attackTimerMs <= 0) {
      b.attackState = 'idle';
      b.attackTimerMs = b.phase2Triggered ? 950 : 1220;
    }

    const bossHudName =
      this.raceConfig.bossName && this.raceConfig.bossName.length <= 14
        ? this.raceConfig.bossName
        : 'SPIRE GOLEM';
    this.hudBuilder.setEnemy(
      bossHudName,
      Math.max(0, b.hp),
      b.maxHp,
      2,
      true,
      this.raceConfig.bossHudKey ?? 'hud-jk'
    );
    this.lastHudEnemyTimerMs = 99999;
  }

  private fireGolemRadialRing(b: SpireGolemBoss): void {
    this.safeSfx('rift_laser');
    const count = 8;
    const speed = 115;
    const baseAngle = (b.cycleIndex % 2) * (Math.PI / 8);
    for (let i = 0; i < count; i++) {
      const ang = baseAngle + (i * Math.PI * 2) / count;
      const vx = Math.cos(ang) * speed;
      const vy = Math.sin(ang) * speed;
      this.fireEnemyOrb(b.x, b.y + 18, vx, vy, 13, 0xe879f9);
    }
  }

  private buildGolemBeamVisuals(b: SpireGolemBoss, firing: boolean): void {
    this.clearGolemBeamVisuals(b);
    const cont = this.add.container(0, 0).setDepth(STAGE_DEPTHS.POPUP - 10);
    const startY = b.y + 22;
    const spanH = GAME_HEIGHT - startY;
    const midY = startY + spanH * 0.5;

    for (let i = 0; i < b.beamLanes.length; i++) {
      const lx = this.laneXs[b.beamLanes[i]];
      if (!firing) {
        const band = this.add
          .rectangle(lx, midY, 34, spanH, 0xef4444, 0.34)
          .setStrokeStyle(1, 0xffcf44, 0.95)
          .setScale(0.45, 1);
        const rail = this.add.rectangle(lx, midY, 2, spanH, 0xffcf44, 0.85);
        const mark1 = this.add.bitmapText(lx, 174, FONT_SMALL, 'LASER!', 8).setOrigin(0.5).setTint(0xffcf44);
        const mark2 = this.add.bitmapText(lx, 268, FONT_SMALL, 'LASER!', 8).setOrigin(0.5).setTint(0xff4c4c);
        b.beamTelegraphBands.push(band);
        cont.add([band, rail, mark1, mark2]);
      } else {
        const glow = this.add.rectangle(lx, midY, 36, spanH, 0xc084fc, 0.46);
        const core = this.add.rectangle(lx, midY, 16, spanH, 0xff4c4c, 0.92);
        const hot = this.add.rectangle(lx, midY, 6, spanH, 0xffffff, 0.95);
        cont.add([glow, core, hot]);
      }
    }
    b.beamVisuals = cont;
  }

  private clearGolemBeamVisuals(b: SpireGolemBoss): void {
    b.beamTelegraphBands.length = 0;
    if (b.beamVisuals) {
      b.beamVisuals.destroy(true);
      b.beamVisuals = null;
    }
  }

  private defeatSpireGolem(killerPlayerIndex: 0 | 1): void {
    const b = this.boss;
    if (!b || b.defeated || b.escaped) return;
    b.defeated = true;
    b.hp = 0;
    this.damageBatcher.flushAll(this.onFlushDamageNumber);
    const bossHudName =
      this.raceConfig.bossName && this.raceConfig.bossName.length <= 14
        ? this.raceConfig.bossName
        : 'SPIRE GOLEM';
    this.hudBuilder.setEnemy(
      bossHudName,
      0,
      b.maxHp,
      2,
      true,
      this.raceConfig.bossHudKey ?? 'hud-jk'
    );
    this.clearGolemBeamVisuals(b);
    this.clearAllEnemyHazards();
    this.fadeOutRemainingRoadProps();

    this.awardScore(killerPlayerIndex, 4500, b.x, b.y + 18);
    if (this.skiffs.length > 1) {
      const other = killerPlayerIndex === 0 ? 1 : 0;
      sessionStore.addScore(other, 2250);
    }
    this.spawnPopup('+4500 BOSS BONUS!', CENTER_X, 146, 0xffcf44);
    this.triggerHitZoom(1.04, 170);
    this.hitstopMs = 85;
    this.addShake(5.2, 520);
    this.safeSfx('golem_roar');
    this.safeSfx('explosion');

    // Dramatic 0.45s 0.38x slow-mo shatter-shudder (+-4px shake + white flash bursts)
    this.clearSlowMoMs = 450;
    this.bossDefeatShudderMs = 850;
    this.bossBaseDefeatX = b.visual.x;
    this.bossBaseDefeatY = b.visual.y;

    const burstDelays = [120, 280, 440, 620, 740];
    for (let i = 0; i < burstDelays.length; i++) {
      this.trackTimer(burstDelays[i], () => {
        const ex = this.bossBaseDefeatX + (Math.random() - 0.5) * 76;
        const ey = this.bossBaseDefeatY + (Math.random() - 0.5) * 52;
        this.safeSfx('explosion');
        this.spawnFx('hit_heavy', ex, ey, i % 2 === 0 ? 0xffffff : 0xffcf44, 1.25);
        this.spawnSparks(ex, ey, i % 2 === 0 ? 0xffffff : 0xffcf44, 7);
        this.addShake(3.8, 160);
      });
    }

    // Huge final shock_ring explosion & collapse at t = 850ms!
    this.trackTimer(850, () => {
      this.bossDefeatShudderMs = 0;
      b.visual.setPosition(Math.round(this.bossBaseDefeatX), Math.round(this.bossBaseDefeatY));
      if (b.sprite) {
        b.sprite.clearTint();
        b.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
      }
      this.safeSfx('explosion');
      this.safeSfx('boss_transform');
      this.addShake(5.6, 360);
      this.spawnFx('shock_ring', this.bossBaseDefeatX, this.bossBaseDefeatY, 0xffcf44, 2.25);
      this.spawnFx('shock_ring', this.bossBaseDefeatX, this.bossBaseDefeatY, 0xc084fc, 1.7);
      this.spawnFx('hit_heavy', this.bossBaseDefeatX, this.bossBaseDefeatY, 0xffffff, 1.65);
      this.spawnSparks(this.bossBaseDefeatX, this.bossBaseDefeatY, 0xffcf44, 14);
      const flash = this.add
        .rectangle(CENTER_X, CENTER_Y, GAME_WIDTH, GAME_HEIGHT, 0xffffff, 0.45)
        .setDepth(STAGE_DEPTHS.OVERLAY - 4);
      this.trackTween({
        targets: flash,
        alpha: 0,
        duration: 260,
        ease: 'Quad.easeOut',
        onComplete: () => flash.destroy()
      });
      this.trackTween({
        targets: [b.visual, b.shadow, b.halo],
        alpha: 0,
        y: '-=26',
        duration: 280,
        ease: 'Quad.easeIn'
      });
    });

    this.beginStageClearSequence(true);
  }

  private triggerSummitBreach(): void {
    if (this.stageClearDelayMs > 0) return;
    const b = this.boss;
    if (b && !b.defeated && !b.escaped) {
      b.escaped = true;
      this.clearGolemBeamVisuals(b);
      this.trackTween({
        targets: [b.visual, b.shadow, b.halo],
        y: '-=90',
        alpha: 0,
        duration: 700,
        ease: 'Quad.easeIn'
      });
    }
    this.damageBatcher.flushAll(this.onFlushDamageNumber);
    this.clearAllEnemyHazards();
    this.fadeOutRemainingRoadProps();

    this.safeSfx('wind_boost');
    this.addShake(3.6, 300);
    this.awardScore(0, 1500, CENTER_X, 146);
    if (this.skiffs.length > 1) {
      sessionStore.addScore(1, 1500);
    }
    this.spawnPopup('+1500 SUMMIT BREACH!', CENTER_X, 146, 0x3be07e);
    this.beginStageClearSequence(false);
  }

  private beginStageClearSequence(killedBoss: boolean): void {
    this.stageClearDelayMs = killedBoss ? 2650 : 2400;
    this.setMusicIntensity(0);
    if (killedBoss) {
      // Delay stage_clear fanfare by 650ms so Golem shatter explosions ring out first!
      this.trackTimer(650, () => {
        fmSynth.playTrack('stage_clear');
      });
    } else {
      fmSynth.playTrack('stage_clear');
    }
    this.bossBanner = killedBoss ? 'GOLEM SHATTERED!' : 'SUMMIT BREACHED!';
    this.bossTagline = 'APPROACHING RETCON THRONE';
    this.bossHudKey = undefined;
    this.bossBannerMs = killedBoss ? 1250 : 950;
    // Emit vr_clear_danny after short clear banner dismisses so BanterOverlay displays cleanly
    this.trackTimer(killedBoss ? 1320 : 1020, () => {
      this.emitBanter(pickBanterPayload('wave_clear', 'w3-r', 'danny'));
    });
  }

  private fadeOutRemainingRoadProps(): void {
    for (let i = 0; i < this.obstacles.length; i++) {
      const ob = this.obstacles[i];
      if (ob.dead) continue;
      const targets: Phaser.GameObjects.GameObject[] = [ob.visual];
      if (ob.shadow) targets.push(ob.shadow);
      if (ob.halo) targets.push(ob.halo);
      this.trackTween({
        targets,
        alpha: 0,
        duration: 300,
        ease: 'Quad.easeOut',
        onComplete: () => this.destroyObstacle(ob)
      });
    }
    for (let i = 0; i < this.starGates.length; i++) {
      const g = this.starGates[i];
      if (g.dead) continue;
      this.trackTween({
        targets: g.visual,
        alpha: 0,
        duration: 300,
        ease: 'Quad.easeOut',
        onComplete: () => {
          if (!g.dead) {
            g.dead = true;
            g.visual.destroy();
          }
        }
      });
    }
    for (let i = 0; i < this.pickups.length; i++) {
      const pk = this.pickups[i];
      if (pk.dead) continue;
      this.trackTween({
        targets: pk.container,
        alpha: 0,
        duration: 300,
        ease: 'Quad.easeOut',
        onComplete: () => {
          if (!pk.dead) {
            pk.dead = true;
            pk.container.destroy(true);
          }
        }
      });
    }
  }

  private clearAllEnemyHazards(): void {
    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i];
      if (p.owner === 'enemy' && !p.dead) {
        this.destroyProjectile(p);
      }
    }
    for (let i = 0; i < this.enemies.length; i++) {
      const en = this.enemies[i];
      if (!en.dead) {
        this.spawnFx('smoke', en.x, en.y, 0xc084fc, 0.9);
        this.destroyEnemy(en);
      }
    }
    for (let i = 0; i < this.warnings.length; i++) {
      const w = this.warnings[i];
      if (!w.done) {
        w.done = true;
        w.container.destroy(true);
      }
    }
  }

  // ==================== MAIN GAME LOOP ====================

  public update(_time: number, delta: number): void {
    if (isSceneTransitioning(this)) return;
    const dtMs = Math.min(delta, 50);
    const dtSec = dtMs / 1000;

    if (this.pauseGuardMs > 0) this.pauseGuardMs = Math.max(0, this.pauseGuardMs - dtMs);

    // 1. Continue Overlay
    if (this.continueCtrl.active) {
      this.updateContinueOverlay(dtMs);
      return;
    }

    const isCoop = this.skiffs.length > 1;
    const inp1 = this.inputMgr.poll(0, isCoop, this.time.now);
    const inp2 = isCoop ? this.inputMgr.poll(1, true, this.time.now) : null;

    // 2. Pause Scene Trigger (honors justPause, pauses BOTH HudScene & VerticalRaceScene!)
    const p1Pause = inp1.justPause;
    const p2Pause = inp2?.justPause;
    if (
      this.pauseGuardMs <= 0 &&
      this.stageClearDelayMs < 0 &&
      (this.inputMgr.isEscJustDown() || p1Pause || p2Pause)
    ) {
      this.pauseGuardMs = 180;
      const pauseData: PauseSceneData = {
        stageId: this.stageDef.id,
        stageTitle: `${this.stageDef.stageNumber}: ${this.stageDef.title}`,
        parentSceneKey: 'VerticalRaceScene',
        sourceScene: 'VerticalRaceScene',
        hasHudScene: true
      };
      if (this.scene.isActive('HudScene')) {
        this.scene.pause('HudScene');
      }
      this.scene.pause('VerticalRaceScene');
      this.scene.launch('PauseScene', pauseData);
      return;
    }

    // 3. Hitstop micro-freeze
    if (this.hitstopMs > 0) {
      this.hitstopMs = Math.max(0, this.hitstopMs - dtMs);
      this.inputMgr.pollDuringHitstop(0, isCoop, this.time.now);
      if (isCoop) this.inputMgr.pollDuringHitstop(1, true, this.time.now);
      this.updateCameraShake(dtMs);
      return;
    }

    // 4. Stage Clear Rocket-Up Celebration (live shake decay + Golem slow-mo shatter + obstacle scroll-off!)
    if (this.stageClearDelayMs > 0) {
      this.stageClearDelayMs -= dtMs;
      this.updateCameraShake(dtMs);
      this.damageBatcher.update(dtMs, this.onFlushDamageNumber);

      let simScale = 1;
      if (this.clearSlowMoMs > 0) {
        this.clearSlowMoMs = Math.max(0, this.clearSlowMoMs - dtMs);
        simScale = 0.38;
      }
      const simDtMs = dtMs * simScale;
      const simDtSec = dtSec * simScale;

      if (this.bossBannerMs > 0) {
        this.bossBannerMs -= dtMs;
        if (this.bossBannerMs <= 0) {
          this.bossBanner = null;
          this.bossTagline = undefined;
          this.bossHudKey = undefined;
        }
      }

      // Golem shatter-shudder (+-4px rapid shake + white flash bursts) until t=850ms final blast
      if (this.boss && this.boss.defeated && this.bossDefeatShudderMs > 0) {
        this.bossDefeatShudderMs = Math.max(0, this.bossDefeatShudderMs - dtMs);
        const sx = Math.round((Math.random() * 2 - 1) * 4);
        const sy = Math.round((Math.random() * 2 - 1) * 4);
        this.boss.visual.setPosition(
          Math.round(this.bossBaseDefeatX + sx),
          Math.round(this.bossBaseDefeatY + sy)
        );
        if (this.boss.sprite) {
          const flashOn = Math.floor(this.bossDefeatShudderMs / 65) % 2 === 0;
          if (flashOn) {
            this.boss.sprite.setTint(0xffffff);
            this.boss.sprite.setTintMode(Phaser.TintModes.FILL);
          } else {
            this.boss.sprite.clearTint();
            this.boss.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
          }
        }
      }

      const clearScrollSpeed = this.scrollSpeedPx * 1.3;
      this.updateCorridorScroll(simDtSec, clearScrollSpeed);

      // Keep remaining fading bridge obstacles scrolling smoothly off-screen (zero frozen props!)
      for (let i = 0; i < this.obstacles.length; i++) {
        const ob = this.obstacles[i];
        if (ob.dead) continue;
        const speedMult = ob.kind === 'obsidian_pillar' ? 0.68 : ob.kind === 'lightning_wall' ? 0.72 : 0.76;
        ob.y += clearScrollSpeed * speedMult * simDtSec;
        if (ob.visual instanceof Phaser.GameObjects.Container || ob.visual instanceof Phaser.GameObjects.Sprite) {
          ob.visual.y = Math.round(ob.y);
        }
        if (ob.shadow && 'y' in ob.shadow) (ob.shadow as Phaser.GameObjects.Image).y = Math.round(ob.y + 14);
        if (ob.halo && 'y' in ob.halo) {
          (ob.halo as Phaser.GameObjects.Ellipse).y = Math.round(ob.y + (ob.kind === 'obsidian_pillar' ? 2 : 0));
        }
        if (ob.y > DESPAWN_BOTTOM_Y + ob.halfH) this.destroyObstacle(ob);
      }
      compactInPlace(this.obstacles, isNotDead);

      for (let i = 0; i < this.starGates.length; i++) {
        const g = this.starGates[i];
        if (g.dead) continue;
        g.y += clearScrollSpeed * 0.76 * simDtSec;
        if (g.sprite) g.sprite.y = Math.round(g.y);
        else if (g.visual instanceof Phaser.GameObjects.Container) g.visual.y = Math.round(g.y);
      }
      for (let i = 0; i < this.pickups.length; i++) {
        const pk = this.pickups[i];
        if (pk.dead) continue;
        pk.y += clearScrollSpeed * 0.5 * simDtSec;
        pk.container.y = Math.round(pk.y);
      }

      this.updateSparks(simDtSec, simDtMs);
      for (let i = 0; i < this.skiffs.length; i++) {
        const sk = this.skiffs[i];
        if (!sk.downWaiting) {
          const ascentRate = this.bossDefeatShudderMs > 0 ? 45 : 175;
          sk.y = Math.max(70, sk.y - ascentRate * simDtSec);
          sk.animMs += simDtMs;
          this.syncSkiffVisualTransform(sk, 0);
        }
      }
      this.emitHudSnapshot();
      if (this.stageClearDelayMs <= 0) {
        const clearData: StageClearData = {
          stageId: this.stageDef.id,
          timeLeft: Math.max(0, Math.round(this.escapeClearSec - this.raceTimeSec)),
          stageScore: sessionStore.results.stageScore,
          mode: 'vertical_race',
          extraBonusLabel: 'STAR GATES',
          extraBonusValue: this.gatesCollected * 250
        };
        this.scene.stop('HudScene');
        transitionToScene(this, 'StageClearScene', clearData, 200);
      }
      return;
    }

    // 5. Advance Timeline, Banners & Combo Decay
    this.raceTimeSec += dtSec;
    if (this.swapBanterCooldownMs > 0) this.swapBanterCooldownMs = Math.max(0, this.swapBanterCooldownMs - dtMs);
    if (this.bossBannerMs > 0) {
      this.bossBannerMs -= dtMs;
      if (this.bossBannerMs <= 0) {
        this.bossBanner = null;
        this.bossTagline = undefined;
        this.bossHudKey = undefined;
      }
    }
    if (this.lastHudEnemyTimerMs > 0 && !(this.boss && !this.boss.defeated && !this.boss.escaped)) {
      this.lastHudEnemyTimerMs -= dtMs;
      if (this.lastHudEnemyTimerMs <= 0) this.hudBuilder.clearEnemy();
    }

    if (this.comboTimerMs > 0) {
      this.comboTimerMs -= dtMs;
      if (this.comboTimerMs <= 0) {
        if (this.comboCount >= 3) {
          const rank = getRaceComboRank(this.comboCount);
          const bonus = this.comboCount * 40;
          const sk = this.skiffs[this.comboLastPlayer] ?? this.skiffs[0];
          this.awardScore(this.comboLastPlayer, bonus, sk ? sk.x : CENTER_X, sk ? sk.y - 36 : 200);
          this.spawnPopup(`${rank.label} +${bonus}`, sk ? sk.x : CENTER_X, sk ? sk.y - 48 : 186, 0x48e0f0);
        }
        this.comboCount = 0;
        this.comboLastTier = 0;
      }
    }

    // Scroll speed schedule + Wind Boost + Turbo Ram surge
    const baseSpeed = this.getScheduledScrollSpeed(this.raceTimeSec);
    let extraScroll = 0;
    for (let i = 0; i < this.skiffs.length; i++) {
      const sk = this.skiffs[i];
      if (sk.downWaiting) continue;
      if (sk.windBoostMs > 0) extraScroll = Math.max(extraScroll, WIND_BOOST_SCROLL_PX);
      if (sk.turboActiveMs > 0) extraScroll = Math.max(extraScroll, TURBO_SCROLL_BOOST_PX);
    }
    const targetScroll = baseSpeed + extraScroll;
    this.scrollSpeedPx += (targetScroll - this.scrollSpeedPx) * Math.min(1, 6.8 * dtSec);
    const targetKmh = (this.scrollSpeedPx / 240) * 210;
    this.displayedSpeedKmh += (targetKmh - this.displayedSpeedKmh) * Math.min(1, 5.5 * dtSec);

    // Fire scripted encounters
    for (let i = 0; i < this.schedule.length; i++) {
      const ev = this.schedule[i];
      if (!ev.fired && ev.atSec <= this.raceTimeSec) {
        ev.fired = true;
        ev.run();
      }
    }

    // Summit Breach clear guarantee at t = 55s (zero softlock!)
    if (this.raceTimeSec >= this.escapeClearSec) {
      this.triggerSummitBreach();
      return;
    }

    // 6. Update World, Players & Entities
    this.updateCorridorScroll(dtSec, this.scrollSpeedPx);
    this.updateTopWarnings(dtMs);
    this.updateRaceSpeedJuice(dtMs);

    if (this.skiffs[0]) this.updatePlayerSkiff(this.skiffs[0], inp1, dtSec, dtMs);
    if (this.skiffs[1] && inp2) this.updatePlayerSkiff(this.skiffs[1], inp2, dtSec, dtMs);

    this.updateObstacles(dtSec, dtMs);
    this.updateStarGates(dtSec, dtMs);
    this.updatePickups(dtSec, dtMs);
    this.updateEnemies(dtSec, dtMs);
    this.updateSpireGolem(dtSec, dtMs);
    this.updateProjectiles(dtSec, dtMs);
    this.updateSparks(dtSec, dtMs);
    this.damageBatcher.update(dtMs, this.onFlushDamageNumber);
    this.updateCameraShake(dtMs);
    this.syncDynamicAudioIntensity();
    this.emitHudSnapshot();
  }

  private getScheduledScrollSpeed(tSec: number): number {
    if (tSec < 5) return 220;
    if (tSec < 17) return 240;
    if (tSec < 21) return 265;
    return 280;
  }

  private updateCorridorScroll(dtSec: number, pxPerSec: number): void {
    // Player ascends UP -> textures scroll DOWNWARD (tilePositionY decreases)
    if (this.skyTile) {
      this.skyTile.tilePositionY -= pxPerSec * 0.24 * dtSec;
      this.skyTile.tilePositionX += 14 * dtSec;
    }
    this.roadTile.tilePositionY -= pxPerSec * dtSec;
    if (this.leftWallTile) {
      this.leftWallTile.tilePositionY -= pxPerSec * 0.78 * dtSec;
    }
    if (this.rightWallTile) {
      this.rightWallTile.tilePositionY -= pxPerSec * 0.78 * dtSec;
    }

    const boostScale = clamp(pxPerSec / 240, 1, 1.85);
    for (let i = 0; i < this.speedStreaks.length; i++) {
      const st = this.speedStreaks[i];
      st.rect.y += pxPerSec * st.speedMult * dtSec;
      st.rect.height = Math.round(st.baseLen * boostScale);
      if (st.rect.y > GAME_HEIGHT + st.rect.height) {
        st.rect.y = PLAYFIELD_TOP_Y - st.rect.height;
        const leftFlank = i % 2 === 0;
        st.rect.x = leftFlank ? 12 + Math.random() * 62 : 406 + Math.random() * 62;
      }
    }
  }

  private updateRaceSpeedJuice(dtMs: number): void {
    const g = this.raceJuiceGfx;
    if (!g) return;
    g.clear();
    const mode = visualFlags.get('raceSpeedJuice');
    if (mode === 'off') return;

    const lanes = this.raceConfig.laneXs ?? DEFAULT_LANE_XS;
    const pulse = 0.5 + 0.5 * Math.sin(this.raceTimeSec * 9.5);
    this.raceGhostAccumMs += dtMs;
    const spawnGhost = this.raceGhostAccumMs >= 65;
    if (spawnGhost) this.raceGhostAccumMs = 0;

    for (let i = 0; i < this.skiffs.length; i++) {
      const skiff = this.skiffs[i];
      if (skiff.downWaiting) continue;
      const accent = HERO_CHASSIS_ACCENT[skiff.fighterId] ?? 0x48e0f0;
      let laneX = lanes[0];
      let bestDist = Infinity;
      for (let li = 0; li < lanes.length; li++) {
        const d = Math.abs(lanes[li] - skiff.x);
        if (d < bestDist) {
          bestDist = d;
          laneX = lanes[li];
        }
      }

      if (mode === 'hyper_drift') {
        g.fillStyle(accent, 0.1);
        g.fillRect(laneX - 26, PLAYFIELD_TOP_Y, 52, GAME_HEIGHT - PLAYFIELD_TOP_Y);
        g.lineStyle(1, accent, 0.28 + (skiff.turboActiveMs > 0 ? 0.24 : 0));
        g.lineBetween(laneX - 26, PLAYFIELD_TOP_Y, laneX - 26, GAME_HEIGHT);
        g.lineBetween(laneX + 26, PLAYFIELD_TOP_Y, laneX + 26, GAME_HEIGHT);

        const speedNorm = clamp((this.scrollSpeedPx - 200) / 150, 0.2, 1);
        g.fillStyle(0xffffff, 0.35 + 0.28 * speedNorm);
        for (let s = 0; s < 4; s++) {
          const sx = s % 2 === 0 ? 86 + s * 2 : 392 - s * 2;
          const sy = PLAYFIELD_TOP_Y + (((this.raceTimeSec * (320 + s * 80) + s * 95) % (GAME_HEIGHT - PLAYFIELD_TOP_Y + 40)) - 20);
          g.fillRect(sx, sy, 2, Math.round(24 + 34 * speedNorm));
        }

        if (spawnGhost && (skiff.turboActiveMs > 0 || skiff.vaultMs > 0) && skiff.skiffSprite) {
          const ghost = this.add
            .sprite(Math.round(skiff.x), Math.round(skiff.y - skiff.z), 'vertical-bikes', skiff.skiffSprite.frame.name)
            .setTint(accent)
            .setAlpha(0.42)
            .setDepth(STAGE_DEPTHS.ROAD_FX + 12);
          this.trackTween({
            targets: ghost,
            y: Math.round(skiff.y + 22),
            alpha: 0,
            duration: 140,
            onComplete: () => ghost.destroy()
          });
        }
      } else {
        // synthwave_pulse variant
        const railCol = skiff.turboActiveMs > 0 || skiff.windBoostMs > 0 ? 0xffcf44 : accent;
        g.fillStyle(0xc026d3, 0.06 + 0.06 * pulse);
        g.fillRect(laneX - 27, PLAYFIELD_TOP_Y, 54, GAME_HEIGHT - PLAYFIELD_TOP_Y);
        g.lineStyle(1.5, railCol, 0.26 + 0.34 * pulse);
        g.lineBetween(laneX - 27, PLAYFIELD_TOP_Y, laneX - 27, GAME_HEIGHT);
        g.lineBetween(laneX + 27, PLAYFIELD_TOP_Y, laneX + 27, GAME_HEIGHT);

        const exX = Math.round(skiff.x);
        const exY = Math.round(skiff.y - skiff.z + 20);
        const trailLen = Math.round(38 + (skiff.turboActiveMs > 0 ? 30 : 0) + pulse * 10);
        g.fillStyle(0x22d3ee, 0.44);
        g.fillTriangle(exX - 6, exY, exX - 3, exY + trailLen, exX - 1, exY);
        g.fillStyle(0xf472b6, 0.44);
        g.fillTriangle(exX + 1, exY, exX + 3, exY + trailLen, exX + 6, exY);
      }
    }
  }

  private updateTopWarnings(dtMs: number): void {
    for (let i = 0; i < this.warnings.length; i++) {
      const w = this.warnings[i];
      if (w.done) continue;
      w.remainingMs -= dtMs;
      const elapsed = w.totalMs - w.remainingMs;
      const pulse = 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(elapsed * 0.024));
      w.container.setAlpha(pulse);
      if (w.remainingMs <= 0) {
        w.done = true;
        w.container.destroy(true);
        w.onExpire();
      }
    }
    compactInPlace(this.warnings, isNotDone);
  }

  // ==================== PLAYER SKIFF CONTROL & PHYSICS ====================

  private updatePlayerSkiff(
    skiff: PlayerSkiff,
    inp: PlayerInputState,
    dtSec: number,
    dtMs: number
  ): void {
    tickBenchGrayHealthRegen(skiff.playerIndex, skiff.fighterId, dtSec, 5);

    // 2P Co-op: downed partner can independently spend a continue via Start or Attack!
    if (skiff.downWaiting) {
      if (tryIndependentCoopRejoin(skiff, inp)) {
        skiff.z = 0;
        skiff.vaultMs = 0;
        skiff.vaultCooldownMs = 0;
        skiff.windBoostMs = 0;
        skiff.root.setVisible(true);
        skiff.shadow.setVisible(true);
        skiff.locatorGlow.setVisible(true);
        this.safeSfx('swap');
        this.spawnFx('swap_warp', skiff.x, skiff.y, FIGHTER_MAP[skiff.fighterId].accentColor, 1.0);
        this.spawnPopup('BACK IN ACTION!', skiff.x, skiff.y - 36, 0x48e0f0);
        this.syncSkiffVisualTransform(skiff, 0);
      }
      return;
    }

    skiff.animMs += dtMs;
    if (skiff.fireCooldownMs > 0) skiff.fireCooldownMs = Math.max(0, skiff.fireCooldownMs - dtMs);
    if (skiff.swapCooldownMs > 0) skiff.swapCooldownMs = Math.max(0, skiff.swapCooldownMs - dtMs);
    if (skiff.invulnMs > 0) skiff.invulnMs = Math.max(0, skiff.invulnMs - dtMs);
    if (skiff.graceInvulnMs > 0) skiff.graceInvulnMs = Math.max(0, skiff.graceInvulnMs - dtMs);
    if (skiff.hurtMoodMs > 0) skiff.hurtMoodMs = Math.max(0, skiff.hurtMoodMs - dtMs);
    if (skiff.turboInvulnMs > 0) skiff.turboInvulnMs = Math.max(0, skiff.turboInvulnMs - dtMs);
    if (skiff.vaultCooldownMs > 0) skiff.vaultCooldownMs = Math.max(0, skiff.vaultCooldownMs - dtMs);
    if (skiff.spreadMs > 0) skiff.spreadMs = Math.max(0, skiff.spreadMs - dtMs);
    if (skiff.windBoostMs > 0) skiff.windBoostMs = Math.max(0, skiff.windBoostMs - dtMs);

    if (skiff.vaultMs > 0) {
      skiff.vaultMs = Math.max(0, skiff.vaultMs - dtMs);
      const prog = 1 - skiff.vaultMs / VAULT_DURATION_MS;
      skiff.z = skiff.vaultMs > 0 ? Math.sin(prog * Math.PI) * VAULT_PEAK_Z : 0;
    } else {
      skiff.z = 0;
    }

    if (skiff.turboActiveMs > 0) {
      skiff.turboActiveMs = Math.max(0, skiff.turboActiveMs - dtMs);
    } else if (skiff.turboCharge < 1) {
      const prev = skiff.turboCharge;
      skiff.turboCharge = Math.min(1, skiff.turboCharge + dtMs / RACE_TURBO_CONFIG.rechargeMs);
      if (prev < 1 && skiff.turboCharge >= 1) {
        this.spawnSparks(skiff.x, skiff.y, 0x48e0f0, 4);
      }
    }

    // 1. Live Driver Swap (600ms cooldown)
    if (inp.justSwap && skiff.swapCooldownMs <= 0) {
      this.performDriverSwap(skiff);
    }

    // 2. Solar Updraft Turbo Ram (Special OR dedicated Dodge button ONLY - never 2x Up/Down!)
    if ((inp.justSpecial || inp.justDodgeButton) && skiff.turboCharge >= 1 && skiff.turboActiveMs <= 0) {
      this.activateTurboRam(skiff);
    }

    // 3. Arcane Barrel-Roll Vault (Jump: 360ms invuln z=52px, 550ms CD, 0 HP)
    if (inp.justJump && skiff.vaultMs <= 0 && skiff.vaultCooldownMs <= 0) {
      skiff.vaultMs = VAULT_DURATION_MS;
      skiff.vaultCooldownMs = VAULT_COOLDOWN_MS;
      this.safeSfx('dodge_roll');
      this.spawnFx('dust_puff', skiff.x, skiff.y + 12, 0x48e0f0, 0.78);
    }

    // 4. Tap OR Hold Auto-Fire Upward (+2 wing shots & 25% faster cadence with Spread-Shot Orb!)
    if ((inp.attack || inp.justAttack) && skiff.fireCooldownMs <= 0) {
      this.firePlayerWeapon(skiff);
    }

    // 5. Normalized 8-Way Steering with light accel smoothing + Solar Updraft forward surge
    let mx = inp.moveX;
    let my = inp.moveY;
    const mag = Math.hypot(mx, my);
    if (mag > 1) {
      mx /= mag;
      my /= mag;
    }
    const surgeVy = skiff.turboActiveMs > 0 ? -140 : 0;
    const targetVx = mx * PLAYER_VX_MAX;
    const targetVy = my * PLAYER_VY_MAX + surgeVy;
    const accelAlpha = Math.min(1, 20 * dtSec);
    skiff.vx += (targetVx - skiff.vx) * accelAlpha;
    skiff.vy += (targetVy - skiff.vy) * accelAlpha;

    const minX = this.raceConfig.playerMinX ?? PLAYER_MIN_X;
    const maxX = this.raceConfig.playerMaxX ?? PLAYER_MAX_X;
    const minY = this.raceConfig.playerMinY ?? PLAYER_MIN_Y;
    const maxY = this.raceConfig.playerMaxY ?? PLAYER_MAX_Y;

    skiff.x = clamp(skiff.x + skiff.vx * dtSec, minX, maxX);
    skiff.y = clamp(skiff.y + skiff.vy * dtSec, minY, maxY);

    // 6. Smooth +-10 deg roll bank on horizontal steering
    const targetBank = mx * 10;
    skiff.bankAngle += (targetBank - skiff.bankAngle) * Math.min(1, 15 * dtSec);

    this.syncSkiffVisualTransform(skiff, mx);
  }

  private syncSkiffVisualTransform(skiff: PlayerSkiff, moveX: number): void {
    const hoverBob = skiff.z === 0 ? Math.sin(skiff.animMs * 0.012) * 1.4 : 0;
    const vaultScale = 1 + (skiff.z / VAULT_PEAK_Z) * 0.24;
    const vaultSpinX =
      skiff.vaultMs > 0
        ? Math.max(0.32, Math.abs(Math.cos((1 - skiff.vaultMs / VAULT_DURATION_MS) * Math.PI * 2))) * vaultScale
        : 1;

    skiff.root.setPosition(Math.round(skiff.x), Math.round(skiff.y - skiff.z * 0.35 + hoverBob));
    skiff.root.setAngle(skiff.bankAngle);
    skiff.root.setScale(vaultSpinX, vaultScale);
    skiff.root.setDepth(STAGE_DEPTHS.ROAD_FX + (skiff.z > 8 ? 26 : 18));

    // Shadow shrinks cleanly with altitude z preserving shadowBaseScaleX/Y!
    const shScale = clamp(1 - skiff.z / 120, 0.4, 1);
    skiff.shadow.setPosition(Math.round(skiff.x), Math.round(skiff.y + 14));
    skiff.shadow.setScale(skiff.shadowBaseScaleX * shScale, skiff.shadowBaseScaleY * shScale);
    skiff.shadow.setAlpha(0.62 * shScale);

    // Positioned cleanly beneath rear thruster (y+16) so it never cuts across the skiff wings!
    skiff.locatorGlow.setPosition(Math.round(skiff.x), Math.round(skiff.y + 16));
    skiff.locatorGlow.setScale(shScale);

    // Thruster flame animation (dirty-checked setFillStyle)
    const turboOn = skiff.turboActiveMs > 0;
    const windOn = skiff.windBoostMs > 0;
    const flicker = 0.8 + Math.random() * 0.45;
    skiff.thrusterFlame.setScale(
      turboOn || windOn ? 1.35 : 0.9,
      turboOn || windOn ? 1.75 * flicker : 0.95 * flicker
    );
    const flameColor = turboOn ? 0xffcf44 : windOn ? 0x3be07e : 0x48e0f0;
    if (skiff.lastFlameColor !== flameColor) {
      skiff.lastFlameColor = flameColor;
      skiff.thrusterFlame.setFillStyle(flameColor, 0.92);
    }

    skiff.turboAura.setVisible(turboOn);
    if (turboOn) {
      skiff.turboAura.setAlpha(0.68 + 0.28 * Math.sin(skiff.animMs * 0.04));
    }

    skiff.shieldAura.setVisible(skiff.hasShield);
    if (skiff.hasShield) {
      skiff.shieldAura.setAlpha(0.75 + 0.22 * Math.sin(skiff.animMs * 0.014));
    }

    skiff.spreadAura.setVisible(skiff.spreadMs > 0);
    if (skiff.spreadMs > 0) {
      const expiringBlink = skiff.spreadMs < 1500 ? (Math.floor(skiff.animMs / 80) % 2 === 0 ? 0.95 : 0.25) : 0.85;
      skiff.spreadAura.setAlpha(expiringBlink);
    }

    // Invulnerability blink ONLY on damage/respawn invuln (never on stage-start spawn grace!)
    if (skiff.invulnMs > 0 && !turboOn && skiff.vaultMs <= 0) {
      skiff.root.setAlpha(Math.floor(skiff.invulnMs / 60) % 2 === 0 ? 0.35 : 1);
    } else {
      skiff.root.setAlpha(1);
    }

    this.syncSkiffFighterVisual(skiff, moveX);
  }

  private performDriverSwap(skiff: PlayerSkiff): void {
    const nextId = tryDriverSwap(skiff);
    if (!nextId) return;
    skiff.fireCooldownMs = 0;

    this.safeSfx('swap');
    this.spawnFx('swap_warp', skiff.x, skiff.y, FIGHTER_MAP[nextId].accentColor, 0.9);
    const pat = getRaceWeaponPattern(nextId);
    this.spawnPopup(pat.weaponName, skiff.x, skiff.y - 34, pat.primaryColor);
    this.syncSkiffFighterVisual(skiff, 0);

    if (this.swapBanterCooldownMs <= 0) {
      this.swapBanterCooldownMs = 6000;
      const swapKey = nextId === 'arin' ? 'w3-r_arin' : nextId;
      this.emitBanter(pickBanterPayload('hero_swap', swapKey, nextId));
    }
  }

  private activateTurboRam(skiff: PlayerSkiff): void {
    skiff.turboCharge = 0;
    skiff.turboActiveMs = RACE_TURBO_CONFIG.durationMs;
    skiff.turboInvulnMs = RACE_TURBO_CONFIG.invulnMs;

    this.safeSfx('bike_turbo');
    this.addShake(2.4, 160);
    this.spawnFx('shock_ring', skiff.x, skiff.y - 12, 0x48e0f0, 0.95);
    this.spawnSparks(skiff.x, skiff.y + 14, 0xffcf44, 7);
    this.spawnPopup('SOLAR RAM!', skiff.x, skiff.y - 36, 0x48e0f0);
  }

  private firePlayerWeapon(skiff: PlayerSkiff): void {
    const piPerf = false;
    if (piPerf && this.projectiles.length >= 28) return;

    const pattern = getRaceWeaponPattern(skiff.fighterId);
    const spreadActive = skiff.spreadMs > 0;
    // 25% faster cadence during Spread-Shot Orb!
    skiff.fireCooldownMs = spreadActive ? Math.round(pattern.cooldownMs * 0.75) : pattern.cooldownMs;

    const dmgMult = sessionStore.hasPhase('corvid_awakening')
      ? RACE_PHYSICS_CONFIG.corvidDamageMult
      : 1.0;
    const specs = buildRaceShotSpecs(pattern, 'up', dmgMult, 26);

    this.safeSfx(pattern.sfx);

    for (let i = 0; i < specs.length; i++) {
      const s = specs[i];
      this.spawnPlayerProjectile(
        skiff.playerIndex,
        skiff.x + s.offsetX,
        skiff.y + s.offsetY,
        s.vx,
        s.vy,
        s.angleRad,
        s.damage,
        s.piercing,
        s.radiusPx,
        s.shape,
        s.primaryColor,
        s.coreColor
      );
    }

    // Spread-Shot Orb adds +2 angled wing shots at +-22 deg!
    if (spreadActive && specs.length > 0) {
      const base = specs[0];
      for (let w = 0; w < WING_ANGLES_DEG.length; w++) {
        const deg = WING_ANGLES_DEG[w];
        const ang = -Math.PI / 2 + (deg * Math.PI) / 180;
        const sideX = deg < 0 ? -16 : 16;
        this.spawnPlayerProjectile(
          skiff.playerIndex,
          skiff.x + sideX,
          skiff.y - 20,
          Math.cos(ang) * pattern.speedPx,
          Math.sin(ang) * pattern.speedPx,
          ang,
          base.damage,
          base.piercing,
          base.radiusPx,
          base.shape,
          0x48e0f0,
          0xe0faff
        );
      }
    }
  }

  private spawnPlayerProjectile(
    playerIndex: 0 | 1,
    x: number,
    y: number,
    vx: number,
    vy: number,
    angleRad: number,
    damage: number,
    piercing: boolean,
    radius: number,
    shape: RaceProjectileShape,
    primaryColor: number,
    coreColor: number
  ): void {
    const cont = this.add.container(x, y).setDepth(STAGE_DEPTHS.ROAD_FX + 20);
    cont.setRotation(angleRad);
    if (shape === 'star') {
      const outer = this.add.rectangle(0, 0, 10, 10, primaryColor).setAngle(45);
      const trail = this.add.rectangle(-8, 0, 11, 4, primaryColor, 0.55);
      const core = this.add.rectangle(0, 0, 5, 5, coreColor);
      cont.add([trail, outer, core]);
    } else if (shape === 'kunai') {
      const streak = this.add.rectangle(-10, 0, 16, 3, primaryColor, 0.65);
      const blade = this.add.triangle(4, 0, -8, -4, 10, 0, -8, 4, coreColor).setStrokeStyle(1, primaryColor);
      cont.add([streak, blade]);
    } else {
      const aura = this.add.circle(0, 0, 7, primaryColor, 0.78);
      const tail = this.add.triangle(-8, 0, -8, 0, 4, -5, 4, 5, primaryColor, 0.55);
      const core = this.add.circle(2, 0, 4, coreColor);
      cont.add([tail, aura, core]);
    }

    this.projectiles.push({
      owner: 'player',
      playerIndex,
      x,
      y,
      vx,
      vy,
      damage,
      piercing,
      radius,
      lifeMs: 1100,
      dead: false,
      hitIds: piercing ? this.acquireHitSet() : null,
      visual: cont
    });
  }

  private fireEnemyOrb(x: number, y: number, vx: number, vy: number, damage: number, color = 0xc084fc): void {
    const cont = this.add.container(x, y).setDepth(STAGE_DEPTHS.ROAD_FX + 21);
    const rim = this.add.circle(0, 0, 7.5, 0x090514, 0.96);
    const outer = this.add.circle(0, 0, 5.5, color, 0.95).setStrokeStyle(1, 0xffcf44, 0.85);
    const core = this.add.circle(0, 0, 3.5, 0xffffff, 1);
    cont.add([rim, outer, core]);

    this.projectiles.push({
      owner: 'enemy',
      playerIndex: 0,
      x,
      y,
      vx,
      vy,
      damage,
      piercing: false,
      radius: 7,
      lifeMs: 3600,
      dead: false,
      hitIds: null,
      visual: cont
    });
  }

  // ==================== OBSTACLES, STAR GATES, PICKUPS & ENEMIES ====================

  private updateObstacles(dtSec: number, dtMs: number): void {
    for (let i = 0; i < this.obstacles.length; i++) {
      const ob = this.obstacles[i];
      if (ob.dead) continue;

      const speedMult = ob.kind === 'obsidian_pillar' ? 0.68 : ob.kind === 'lightning_wall' ? 0.72 : 0.76;
      ob.y += this.scrollSpeedPx * speedMult * dtSec;

      if (ob.flashMs > 0) {
        ob.flashMs = Math.max(0, ob.flashMs - dtMs);
        if (ob.flashMs <= 0 && ob.sprite) {
          ob.sprite.clearTint();
          ob.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
        }
      }

      if (ob.visual instanceof Phaser.GameObjects.Container || ob.visual instanceof Phaser.GameObjects.Sprite) {
        ob.visual.y = Math.round(ob.y);
      }
      if (ob.shadow && 'y' in ob.shadow) {
        (ob.shadow as Phaser.GameObjects.Image).y = Math.round(ob.y + 14);
      }
      if (ob.halo && 'y' in ob.halo) {
        (ob.halo as Phaser.GameObjects.Ellipse).y = Math.round(ob.y + (ob.kind === 'obsidian_pillar' ? 2 : 0));
      }

      if (ob.y > DESPAWN_BOTTOM_Y + ob.halfH) {
        this.destroyObstacle(ob);
        continue;
      }

      const pad = ob.kind === 'boost_pad' ? 16 : 10;
      for (let si = 0; si < this.skiffs.length; si++) {
        const sk = this.skiffs[si];
        if (sk.downWaiting) continue;
        const inX = Math.abs(sk.x - ob.x) <= ob.halfW + pad;
        const inY = Math.abs(sk.y - ob.y) <= ob.halfH + pad;
        if (!inX || !inY) continue;
        const pBit = 1 << sk.playerIndex;

        if (ob.kind === 'boost_pad') {
          if ((ob.hitPlayerMask & pBit) === 0) {
            ob.hitPlayerMask |= pBit;
            sk.windBoostMs = Math.max(sk.windBoostMs, WIND_BOOST_DURATION_MS);
            sk.graceInvulnMs = Math.max(sk.graceInvulnMs, 650);
            this.safeSfx('wind_boost');
            this.spawnFx('shock_ring', sk.x, sk.y, 0x3be07e, 1.05);
            this.spawnSparks(sk.x, sk.y + 10, 0x48e0f0, 6);
            this.spawnPopup('WIND BOOST!', sk.x, sk.y - 36, 0x3be07e);
            if (!this.windBanterFired) {
              this.windBanterFired = true;
              this.emitBanter(pickBanterPayload('high_combo', 'w3-r', 'arin'));
            }
          }
        } else if (ob.kind === 'lightning_wall') {
          if (sk.vaultMs > 0 || sk.z >= 18) {
            if (!sk.clearedWalls.has(ob.id)) {
              sk.clearedWalls.add(ob.id);
              this.awardScore(sk.playerIndex, 200, sk.x, sk.y - 36);
              this.safeSfx('combo_cheer');
              this.spawnPopup('CLEAN VAULT! +200', sk.x, sk.y - 36, 0x3be07e);
              this.registerComboHit(sk.playerIndex);
            }
          } else if (sk.turboActiveMs > 0 || sk.turboInvulnMs > 0) {
            if (!sk.clearedWalls.has(ob.id)) {
              sk.clearedWalls.add(ob.id);
              this.awardScore(sk.playerIndex, 150, sk.x, sk.y - 36);
              this.spawnPopup('ARCANE PHASE! +150', sk.x, sk.y - 36, 0x48e0f0);
              this.registerComboHit(sk.playerIndex);
            }
          } else if ((ob.hitPlayerMask & pBit) === 0) {
            ob.hitPlayerMask |= pBit;
            this.damagePlayerSkiff(sk, 16);
          }
        } else if (ob.kind === 'obsidian_pillar') {
          if (sk.turboActiveMs > 0) {
            this.safeSfx('crate_break');
            this.safeSfx('hit_heavy');
            this.spawnFx('hit_heavy', ob.x, ob.y, 0xffcf44, 1.1);
            this.spawnSparks(ob.x, ob.y, 0xffcf44, 7);
            this.awardScore(sk.playerIndex, RACE_TURBO_CONFIG.ramKillBonus, ob.x, ob.y - 28);
            this.spawnPopup('SKY RAM! +400', ob.x, ob.y - 30, 0xffcf44);
            this.registerComboHit(sk.playerIndex);
            this.addShake(2.8, 120);
            this.destroyObstacle(ob);
            break;
          } else if (sk.vaultMs <= 0 && (ob.hitPlayerMask & pBit) === 0) {
            ob.hitPlayerMask |= pBit;
            this.damagePlayerSkiff(sk, 15);
          }
        }
      }
    }

    compactInPlace(this.obstacles, isNotDead);
  }

  private destroyObstacle(ob: VerticalObstacle): void {
    if (ob.dead) return;
    ob.dead = true;
    ob.visual.destroy();
    ob.shadow?.destroy();
    ob.halo?.destroy();
  }

  private updateStarGates(dtSec: number, dtMs: number): void {
    const moveDy = this.scrollSpeedPx * 0.76 * dtSec;
    const magnetPull = Math.min(1, 8.5 * dtSec);
    for (let i = 0; i < this.starGates.length; i++) {
      const g = this.starGates[i];
      if (g.dead) continue;
      g.y += moveDy;
      g.animMs += dtMs;

      // Gentle 52px arcade magnet glide toward nearest living skiff
      let magnetSkiff: PlayerSkiff | null = null;
      let bestDist = MAGNET_RADIUS_PX;
      for (let si = 0; si < this.skiffs.length; si++) {
        const sk = this.skiffs[si];
        if (sk.downWaiting) continue;
        const d = Math.hypot(sk.x - g.x, sk.y - g.y);
        if (d <= bestDist) {
          bestDist = d;
          magnetSkiff = sk;
        }
      }
      if (magnetSkiff) {
        g.x += (magnetSkiff.x - g.x) * magnetPull;
        g.y += (magnetSkiff.y - g.y) * magnetPull;
      }

      if (g.sprite && this.hasRaceHazards) {
        g.sprite.setFrame(Math.floor(g.animMs / 120) % 2 === 0 ? 3 : 4);
        g.sprite.setPosition(Math.round(g.x), Math.round(g.y));
      } else if (g.visual instanceof Phaser.GameObjects.Container) {
        g.visual.setPosition(Math.round(g.x), Math.round(g.y));
        g.visual.setScale(0.88 + 0.12 * Math.sin(g.animMs * 0.015), 1);
      }

      if (g.y > DESPAWN_BOTTOM_Y) {
        g.dead = true;
        g.visual.destroy();
        continue;
      }

      for (let si = 0; si < this.skiffs.length; si++) {
        const sk = this.skiffs[si];
        if (sk.downWaiting) continue;
        if (Math.abs(sk.x - g.x) <= 38 && Math.abs(sk.y - g.y) <= 34) {
          g.dead = true;
          g.visual.destroy();

          this.gatesCollected += 1;
          const streak = (this.gateChainStreaks.get(g.chainId) ?? 0) + 1;
          this.gateChainStreaks.set(g.chainId, streak);
          const pts = Math.min(500, 200 + streak * 100); // +300 / +400 / +500!

          this.awardScore(sk.playerIndex, pts, g.x, g.y - 18);
          this.safeSfx(streak >= 3 ? 'combo_rank' : 'pickup_score');
          this.spawnFx('star_burst', g.x, g.y, 0xffcf44, 0.72);
          this.spawnPopup(`STAR GATE +${pts}`, g.x, g.y - 24, 0xffcf44);
          this.registerComboHit(sk.playerIndex);
          break;
        }
      }
    }

    compactInPlace(this.starGates, isNotDead);
  }

  private updatePickups(dtSec: number, dtMs: number): void {
    const moveDy = this.scrollSpeedPx * 0.50 * dtSec;
    const magnetPull = Math.min(1, 8.5 * dtSec);
    for (let i = 0; i < this.pickups.length; i++) {
      const pk = this.pickups[i];
      if (pk.dead) continue;
      pk.y += moveDy;
      pk.bobPhase += dtMs * 0.008;

      // Gentle 52px arcade magnet glide toward nearest living skiff
      let magnetSkiff: PlayerSkiff | null = null;
      let bestDist = MAGNET_RADIUS_PX;
      for (let si = 0; si < this.skiffs.length; si++) {
        const sk = this.skiffs[si];
        if (sk.downWaiting) continue;
        const d = Math.hypot(sk.x - pk.x, sk.y - pk.y);
        if (d <= bestDist) {
          bestDist = d;
          magnetSkiff = sk;
        }
      }
      if (magnetSkiff) {
        pk.x += (magnetSkiff.x - pk.x) * magnetPull;
        pk.y += (magnetSkiff.y - pk.y) * magnetPull;
      }

      pk.container.setPosition(Math.round(pk.x + Math.sin(pk.bobPhase) * 4), Math.round(pk.y));

      if (pk.y > DESPAWN_BOTTOM_Y) {
        pk.dead = true;
        pk.container.destroy(true);
        continue;
      }

      for (let si = 0; si < this.skiffs.length; si++) {
        const sk = this.skiffs[si];
        if (sk.downWaiting) continue;
        if (Math.abs(sk.x - pk.x) <= 36 && Math.abs(sk.y - pk.y) <= 34) {
          pk.dead = true;
          pk.container.destroy(true);

          if (pk.kind === 'spread_orb') {
            sk.spreadMs = SPREAD_DURATION_MS;
            this.safeSfx('pickup_weapon');
            this.spawnFx('star_burst', sk.x, sk.y, 0x48e0f0, 0.9);
            this.spawnPopup('SPREAD SHOT! 7.5S', sk.x, sk.y - 36, 0x48e0f0);
            const prefer: FighterId = this.spreadBanterCount++ % 2 === 0 ? sk.fighterId : (sk.fighterId === 'danny' ? 'arin' : 'danny');
            this.emitBanter(pickBanterPayload('weapon_pickup', 'vr_spread', prefer));
          } else if (pk.kind === 'shield_orb') {
            sk.hasShield = true;
            this.safeSfx('shield_pickup');
            this.spawnFx('shock_ring', sk.x, sk.y, 0xffcf44, 0.95);
            this.spawnPopup('ARCANE AEGIS!', sk.x, sk.y - 36, 0xffcf44);
            const prefer: FighterId = this.shieldBanterCount++ % 2 === 0 ? sk.fighterId : (sk.fighterId === 'brian' ? 'danny' : 'brian');
            this.emitBanter(pickBanterPayload('weapon_pickup', 'vr_shield', prefer));
          } else {
            const member = sessionStore.getMember(sk.playerIndex, sk.fighterId);
            const heal = 45;
            member.hp = Math.min(member.maxHp, member.hp + heal);
            member.pendingRegen = Math.max(0, member.pendingRegen - heal);
            this.safeSfx('pickup_food');
            this.spawnFx('star_burst', sk.x, sk.y, 0x3be07e, 0.85);
            this.spawnPopup(`IRN-BRU! +${heal} HP`, sk.x, sk.y - 36, 0x3be07e);
          }
          break;
        }
      }
    }

    compactInPlace(this.pickups, isNotDead);
  }

  private updateEnemies(dtSec: number, dtMs: number): void {
    for (let i = 0; i < this.enemies.length; i++) {
      const en = this.enemies[i];
      if (en.dead) continue;
      en.animMs += dtMs;

      if (en.flashMs > 0) {
        en.flashMs = Math.max(0, en.flashMs - dtMs);
        if (en.flashMs <= 0 && en.sprite) {
          en.sprite.clearTint();
          en.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
        }
      }

      if (en.kind === 'gargoyle') {
        if (en.state === 'enter') {
          en.y += en.vy * dtSec;
          if (en.y >= en.hoverTargetY) {
            en.y = en.hoverTargetY;
            en.state = 'engage';
          }
        } else if (en.state === 'engage') {
          en.weavePhase += en.weaveSpeed * dtSec;
          en.x = clamp(en.baseX + Math.sin(en.weavePhase) * en.weaveAmp, PLAYER_MIN_X + 10, PLAYER_MAX_X - 10);
          en.chargeMs -= dtMs;
          if (en.lockGlint) {
            en.lockGlint.setVisible(Math.floor(en.animMs / 65) % 2 === 0);
            en.lockGlint.setPosition(Math.round(en.x), Math.round(en.y + 14));
          }
          if (en.sprite && this.hasVerticalHazards) {
            en.sprite.setFrame(en.chargeMs < 400 ? 6 : 5);
          }
          if (en.chargeMs <= 0) {
            en.lockGlint?.setVisible(false);
            const target = pickLivingPlayer(this.skiffs, this.targetCursor);
            const dx = (target ? target.x : CENTER_X) - en.x;
            const dy = (target ? target.y : 290) - en.y;
            const dist = Math.max(1, Math.hypot(dx, dy));
            const spd = 175;
            this.safeSfx('rift_laser');
            this.fireEnemyOrb(en.x, en.y + 14, (dx / dist) * spd, (dy / dist) * spd, 12, 0xf97316);
            en.state = 'retreat';
            en.vy = 160;
          }
        } else {
          en.y += en.vy * dtSec;
        }
      } else if (en.kind === 'spell_turret') {
        en.y += en.vy * dtSec;
        en.chargeMs -= dtMs;
        if (!en.hasFired && en.lockGlint) {
          const telegraphing = en.y >= 88 && en.chargeMs > 0 && en.chargeMs <= 450;
          en.lockGlint.setVisible(telegraphing && Math.floor(en.animMs / 60) % 2 === 0);
          if (telegraphing) {
            en.lockGlint.setPosition(Math.round(en.x), Math.round(en.y + 12));
          }
        }
        if (!en.hasFired && en.y >= 115 && en.chargeMs <= 0) {
          en.hasFired = true;
          en.lockGlint?.setVisible(false);
          const target = pickLivingPlayer(this.skiffs, this.targetCursor);
          const baseAng = Math.atan2((target ? target.y : 280) - en.y, (target ? target.x : CENTER_X) - en.x);
          this.safeSfx('rift_laser');
          const spd = 160;
          this.fireEnemyOrb(en.x, en.y + 12, Math.cos(baseAng - 0.22) * spd, Math.sin(baseAng - 0.22) * spd, 12);
          this.fireEnemyOrb(en.x, en.y + 12, Math.cos(baseAng + 0.22) * spd, Math.sin(baseAng + 0.22) * spd, 12);
        }
      } else {
        // Cursed Page-Swarm fluttering diagonal ribbon
        en.weavePhase += en.weaveSpeed * dtSec;
        en.x += (en.vx + Math.cos(en.weavePhase) * en.weaveAmp * 3.2) * dtSec;
        en.y += en.vy * dtSec;
        if (en.visual instanceof Phaser.GameObjects.Container) {
          en.visual.setAngle(Math.sin(en.weavePhase) * 24);
        }
      }

      if (en.visual instanceof Phaser.GameObjects.Sprite || en.visual instanceof Phaser.GameObjects.Container) {
        en.visual.setPosition(Math.round(en.x), Math.round(en.y));
      }
      if (en.shadow && 'setPosition' in en.shadow) {
        (en.shadow as Phaser.GameObjects.Image).setPosition(Math.round(en.x), Math.round(en.y + 18));
      }
      if (en.halo && 'setPosition' in en.halo) {
        (en.halo as Phaser.GameObjects.Ellipse).setPosition(Math.round(en.x), Math.round(en.y + 2));
      }

      if (en.y > DESPAWN_BOTTOM_Y || en.x < 40 || en.x > GAME_WIDTH - 40) {
        this.destroyEnemy(en);
        continue;
      }

      // Contact collision against player skiffs (generous Solar Ram, forgiving damage hurtbox!)
      for (let si = 0; si < this.skiffs.length; si++) {
        const sk = this.skiffs[si];
        if (sk.downWaiting) continue;
        const hitR =
          sk.turboActiveMs > 0
            ? en.kind === 'page_swarm'
              ? 22
              : 26
            : en.kind === 'page_swarm'
              ? 14
              : 18;
        if (Math.abs(sk.x - en.x) <= hitR && Math.abs(sk.y - en.y) <= hitR) {
          if (sk.turboActiveMs > 0) {
            this.killEnemy(en, sk.playerIndex, true);
            break;
          } else if (sk.vaultMs <= 0) {
            this.damagePlayerSkiff(sk, en.kind === 'page_swarm' ? 10 : 14);
            if (en.kind === 'page_swarm') {
              this.destroyEnemy(en);
              break;
            }
          }
        }
      }
    }

    compactInPlace(this.enemies, isNotDead);
  }

  private damageEnemy(en: VerticalEnemy, dmg: number, playerIndex: 0 | 1): void {
    en.hp -= dmg;
    en.flashMs = 80;
    if (en.sprite) {
      en.sprite.setTint(0xffffff);
      en.sprite.setTintMode(Phaser.TintModes.FILL);
    }
    if (true) {
      this.damageBatcher.add(en.id, dmg, en.x, en.y - 22, 0xffffff, this.onFlushDamageNumber);
    }
    this.registerComboHit(playerIndex);

    if (!(this.boss && !this.boss.defeated && !this.boss.escaped)) {
      const label =
        en.kind === 'gargoyle'
          ? 'SPIRE GARGOYLE'
          : en.kind === 'spell_turret'
            ? 'SPELL TURRET'
            : 'CURSED PAGE';
      this.hudBuilder.setEnemy(label, Math.max(0, en.hp), en.maxHp, 1, false);
      this.lastHudEnemyTimerMs = 2400;
    }

    if (en.hp <= 0) {
      this.damageBatcher.flushTarget(en.id, this.onFlushDamageNumber);
      this.killEnemy(en, playerIndex, false);
    } else {
      this.safeSfx('hit_light');
      this.spawnSparks(en.x, en.y, 0xffcf44, 3);
    }
  }

  private killEnemy(en: VerticalEnemy, playerIndex: 0 | 1, viaRam: boolean): void {
    const pts = viaRam ? RACE_TURBO_CONFIG.ramKillBonus : en.scoreValue;
    this.awardScore(playerIndex, pts, en.x, en.y - 24);
    this.safeSfx(viaRam ? 'hit_heavy' : 'explosion');
    this.spawnFx('hit_heavy', en.x, en.y, viaRam ? 0x48e0f0 : 0xffcf44, en.kind === 'page_swarm' ? 0.72 : 1.0);
    this.spawnSparks(en.x, en.y, viaRam ? 0x48e0f0 : 0xffcf44, en.kind === 'page_swarm' ? 4 : 7);

    if (viaRam) {
      this.spawnPopup(`SKY RAM! +${pts}`, en.x, en.y - 28, 0xffcf44);
      this.addShake(2.6, 110);
      this.registerComboHit(playerIndex);
    } else {
      this.spawnPopup(`+${pts}`, en.x, en.y - 24, 0xffe066);
    }

    // Spell-Turrets: 20% Irn-Bru heal drop + 10% Spread/Shield orb drop!
    if (en.kind === 'spell_turret') {
      const roll = Math.random();
      if (roll < 0.2) {
        this.spawnPickup('irnbru', en.x, en.y);
      } else if (roll < 0.3) {
        this.spawnPickup(Math.random() < 0.5 ? 'spread_orb' : 'shield_orb', en.x, en.y);
      }
    }

    this.destroyEnemy(en);
  }

  private destroyEnemy(en: VerticalEnemy): void {
    if (en.dead) return;
    en.dead = true;
    en.visual.destroy();
    en.shadow?.destroy();
    en.halo?.destroy();
    en.lockGlint?.destroy();
  }

  // ==================== PROJECTILES ====================

  private destroyProjectile(pr: VerticalProjectile): void {
    if (pr.dead) return;
    pr.dead = true;
    pr.visual.destroy();
    if (pr.hitIds) {
      this.releaseHitSet(pr.hitIds);
      pr.hitIds = null;
    }
  }

  private updateProjectiles(dtSec: number, dtMs: number): void {
    for (let i = 0; i < this.projectiles.length; i++) {
      const pr = this.projectiles[i];
      if (pr.dead) continue;

      pr.lifeMs -= dtMs;
      pr.x += pr.vx * dtSec;
      pr.y += pr.vy * dtSec;

      if (pr.visual instanceof Phaser.GameObjects.Container) {
        pr.visual.setPosition(Math.round(pr.x), Math.round(pr.y));
      }

      if (
        pr.lifeMs <= 0 ||
        pr.y < DESPAWN_TOP_Y ||
        pr.y > DESPAWN_BOTTOM_Y ||
        pr.x < 56 ||
        pr.x > GAME_WIDTH - 56
      ) {
        this.destroyProjectile(pr);
        continue;
      }

      if (pr.owner === 'player') {
        this.resolvePlayerProjectileHits(pr);
      } else {
        this.resolveEnemyProjectileHits(pr);
      }
    }

    compactInPlace(this.projectiles, isNotDead);
  }

  private resolvePlayerProjectileHits(pr: VerticalProjectile): void {
    // 1. Spire Gatekeeper Golem Boss
    const b = this.boss;
    if (b && b.active && !b.defeated && !b.escaped && !(pr.hitIds && pr.hitIds.has(-999))) {
      if (Math.abs(pr.x - b.x) <= 48 && Math.abs(pr.y - b.y) <= 42) {
        pr.hitIds?.add(-999);
        b.hp = Math.max(0, b.hp - pr.damage);
        b.flashMs = 70;
        if (b.sprite) {
          b.sprite.setTint(0xffffff);
          b.sprite.setTintMode(Phaser.TintModes.FILL);
        }
        this.safeSfx('hit_light');
        this.spawnSparks(pr.x, pr.y, 0xffcf44, 3);
        if (true) {
          this.damageBatcher.add(-999, pr.damage, pr.x, pr.y - 16, 0xffe066, this.onFlushDamageNumber);
        }
        this.registerComboHit(pr.playerIndex);
        if (b.hp <= 0) {
          this.damageBatcher.flushTarget(-999, this.onFlushDamageNumber);
          this.defeatSpireGolem(pr.playerIndex);
        }
        if (!pr.piercing) {
          this.destroyProjectile(pr);
          return;
        }
      }
    }

    // 2. Gargoyles, Spell-Turrets, Page-Swarms
    for (let i = 0; i < this.enemies.length; i++) {
      const en = this.enemies[i];
      if (en.dead || (pr.hitIds && pr.hitIds.has(en.id))) continue;
      const hitR = en.kind === 'page_swarm' ? 16 : 24;
      if (Math.abs(pr.x - en.x) <= hitR + pr.radius && Math.abs(pr.y - en.y) <= hitR + pr.radius) {
        pr.hitIds?.add(en.id);
        this.damageEnemy(en, pr.damage, pr.playerIndex);
        if (!pr.piercing) {
          this.destroyProjectile(pr);
          return;
        }
      }
    }

    // 3. Shootable Falling Obsidian Pillars
    for (let i = 0; i < this.obstacles.length; i++) {
      const ob = this.obstacles[i];
      if (ob.dead || !ob.destructible || (pr.hitIds && pr.hitIds.has(ob.id))) continue;
      if (Math.abs(pr.x - ob.x) <= ob.halfW + pr.radius && Math.abs(pr.y - ob.y) <= ob.halfH + pr.radius) {
        pr.hitIds?.add(ob.id);
        ob.hp -= pr.damage;
        ob.flashMs = 70;
        if (ob.sprite) {
          ob.sprite.setTint(0xffffff);
          ob.sprite.setTintMode(Phaser.TintModes.FILL);
        }
        if (ob.hp <= 0) {
          this.safeSfx('crate_break');
          this.spawnFx('hit_light', ob.x, ob.y, 0xffcf44, 0.92);
          this.spawnSparks(ob.x, ob.y, 0xc084fc, 5);
          this.awardScore(pr.playerIndex, ob.scoreValue, ob.x, ob.y - 24);
          this.spawnPopup(`+${ob.scoreValue}`, ob.x, ob.y - 24, 0xffe066);
          this.registerComboHit(pr.playerIndex);
          this.destroyObstacle(ob);
        } else {
          this.safeSfx('hit_light');
          this.spawnSparks(pr.x, pr.y, 0xc084fc, 2);
        }
        if (!pr.piercing) {
          this.destroyProjectile(pr);
          return;
        }
      }
    }
  }

  private resolveEnemyProjectileHits(pr: VerticalProjectile): void {
    for (let i = 0; i < this.skiffs.length; i++) {
      const sk = this.skiffs[i];
      if (sk.downWaiting) continue;
      if (Math.abs(pr.x - sk.x) <= 12 && Math.abs(pr.y - sk.y) <= 12) {
        if (sk.vaultMs > 0) continue; // Barrel-Roll Vault sails right over enemy orbs!
        this.destroyProjectile(pr);
        if (sk.turboInvulnMs <= 0 && sk.invulnMs <= 0 && sk.graceInvulnMs <= 0) {
          this.damagePlayerSkiff(sk, pr.damage);
        } else {
          this.spawnSparks(pr.x, pr.y, 0x48e0f0, 4);
        }
        return;
      }
    }
  }

  // ==================== DAMAGE, SHIELD BLOCK, LIVES & CONTINUE ====================

  private damagePlayerSkiff(skiff: PlayerSkiff, dmg: number): void {
    if (
      skiff.invulnMs > 0 ||
      skiff.graceInvulnMs > 0 ||
      skiff.turboInvulnMs > 0 ||
      skiff.vaultMs > 0 ||
      skiff.downWaiting
    ) {
      return;
    }

    // Arcane Aegis Shield absorbs 1 full hit + 70px bullet-clearing shockwave!
    if (skiff.hasShield) {
      skiff.hasShield = false;
      skiff.invulnMs = 650;
      this.safeSfx('block_clang');
      this.spawnFx('shock_ring', skiff.x, skiff.y, 0xffcf44, 1.45);
      this.spawnSparks(skiff.x, skiff.y, 0xffcf44, 8);
      this.spawnPopup('SHIELD BLOCK!', skiff.x, skiff.y - 36, 0xffcf44);
      this.addShake(2.2, 120);

      const rSq = SHIELD_CLEAR_RADIUS_PX * SHIELD_CLEAR_RADIUS_PX;
      for (let i = 0; i < this.projectiles.length; i++) {
        const p = this.projectiles[i];
        if (p.dead || p.owner !== 'enemy') continue;
        const dx = p.x - skiff.x;
        const dy = p.y - skiff.y;
        if (dx * dx + dy * dy <= rSq) {
          this.spawnSparks(p.x, p.y, 0x48e0f0, 2);
          this.destroyProjectile(p);
        }
      }
      return;
    }

    this.safeSfx('hit_heavy');
    this.spawnFx('hit_heavy', skiff.x, skiff.y, 0xff4c4c, 0.9);
    this.spawnSparks(skiff.x, skiff.y, 0xff4c4c, 6);
    this.addShake(2.8, 150);

    const outcome = applyRacePlayerDamage(skiff, dmg, this.skiffs);
    if (outcome === 'auto_tag') {
      this.safeSfx('swap');
      this.spawnFx('swap_warp', skiff.x, skiff.y, FIGHTER_MAP[skiff.fighterId].accentColor, 0.95);
      this.spawnPopup('AUTO TAG IN!', skiff.x, skiff.y - 36, 0xffcf44);
      this.syncSkiffFighterVisual(skiff, 0);
    } else if (outcome === 'next_life') {
      this.safeSfx('swap');
      this.spawnFx('swap_warp', skiff.x, skiff.y, 0x3be07e, 1.05);
      this.spawnPopup('NEXT LIFE!', skiff.x, skiff.y - 38, 0x3be07e);
      this.syncSkiffFighterVisual(skiff, 0);
    } else if (outcome === 'player_down' || outcome === 'all_down') {
      skiff.root.setVisible(false);
      skiff.shadow.setVisible(false);
      skiff.locatorGlow.setVisible(false);
      this.safeSfx('ko_groan');
      if (outcome === 'all_down') {
        this.combatIntensity = 0;
        this.continueCtrl.open();
      } else {
        this.spawnPopup(`P${skiff.playerIndex + 1} ${playerGlyph('attack', skiff.playerIndex)}: REJOIN`, skiff.x, skiff.y - 36, 0xff4c4c);
      }
    }
  }

  private updateContinueOverlay(dtMs: number): void {
    const isCoop = this.skiffs.length > 1;
    const inp1 = this.inputMgr.poll(0, isCoop, this.time.now);
    const inp2 = isCoop ? this.inputMgr.poll(1, true, this.time.now) : null;

    const result = this.continueCtrl.update(dtMs, inp1, inp2, this.stageDef);
    if (result === 'continue') {
      for (let i = 0; i < this.skiffs.length; i++) {
        const sk = this.skiffs[i];
        sessionStore.continuePlayer(sk.playerIndex);
        sk.downWaiting = false;
        sk.fighterId = sessionStore.state.players[sk.playerIndex].activeFighter;
        sk.invulnMs = RACE_PHYSICS_CONFIG.respawnInvulnMs;
        sk.turboCharge = 1.0;
        sk.root.setVisible(true);
        sk.shadow.setVisible(true);
        sk.locatorGlow.setVisible(true);
        this.syncSkiffVisualTransform(sk, 0);
      }
      this.playAscentMusic();
    } else if (result === 'gameover') {
      this.scene.stop('HudScene');
      transitionToScene(this, 'TitleScene', undefined, 200);
    }
  }

  // ==================== SCORING, FX, CAMERA & HUD ====================

  private awardScore(playerIndex: 0 | 1, amount: number, popupX: number, popupY: number): void {
    if (awardRaceScore(playerIndex, amount)) {
      this.safeSfx('oneup_fanfare');
      this.spawnPopup('1UP!', popupX, popupY - 14, 0x3be07e);
    }
  }

  private registerComboHit(playerIndex: 0 | 1): void {
    this.comboCount += 1;
    sessionStore.results.noteCombo(this.comboCount);
    this.comboTimerMs = 2400;
    this.comboLastPlayer = playerIndex;
    const rank = getRaceComboRank(this.comboCount);
    if (rank.tier > this.comboLastTier && rank.tier >= 2) {
      this.comboLastTier = rank.tier;
      this.safeSfx('combo_rank');
      const sk = this.skiffs[playerIndex] ?? this.skiffs[0];
      this.awardScore(playerIndex, this.comboCount * 80, sk ? sk.x : CENTER_X, sk ? sk.y - 42 : 200);
    }
  }

  private setMusicIntensity(level: CombatIntensityLevel): void {
    if (this.combatIntensity !== level) {
      this.combatIntensity = level;
      fmSynth.setCombatIntensity(level);
    }
  }

  private syncDynamicAudioIntensity(): void {
    if (this.stageClearDelayMs > 0 || this.continueCtrl.active) {
      this.setMusicIntensity(0);
      return;
    }
    const bossAlive = Boolean(this.boss && this.boss.active && !this.boss.defeated && !this.boss.escaped);
    const bossP2 = Boolean(this.boss?.phase2Triggered);
    const desired: CombatIntensityLevel =
      bossP2 || this.comboCount >= 18 ? 2 : bossAlive || this.bossPhaseActive || this.comboCount >= 10 ? 1 : 0;
    this.setMusicIntensity(desired);
  }

  private spawnFx(
    animName: 'hit_light' | 'hit_heavy' | 'smoke' | 'star_burst' | 'swap_warp' | 'dust_puff' | 'shock_ring',
    x: number,
    y: number,
    tint?: number,
    scale = 1
  ): void {
    if (this.hasFxSheet && this.anims.exists(`fx:${animName}`)) {
      const fx = this.add.sprite(Math.round(x), Math.round(y), 'fx').setScale(scale).setDepth(STAGE_DEPTHS.POPUP - 2);
      if (tint !== undefined) fx.setTint(tint);
      fx.play(`fx:${animName}`);
      fx.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => fx.destroy());
      return;
    }

    const ring = this.add
      .circle(Math.round(x), Math.round(y), 10 * scale, tint ?? 0xffcf44, 0.7)
      .setDepth(STAGE_DEPTHS.POPUP - 2);
    this.trackTween({
      targets: ring,
      scale: 2.1,
      alpha: 0,
      duration: 180,
      ease: 'Quad.easeOut',
      onComplete: () => ring.destroy()
    });
  }

  private spawnSparks(x: number, y: number, color: number, count: number): void {
    const piPerf = false;
    const cap = piPerf ? 12 : 36;
    const toSpawn = piPerf ? Math.min(count, 3) : count;

    for (let i = 0; i < toSpawn; i++) {
      if (this.sparks.length >= cap) {
        const oldest = this.sparks.shift();
        oldest?.rect.destroy();
      }
      const ang = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 140;
      const rect = this.add
        .rectangle(Math.round(x), Math.round(y), 3, 3, color)
        .setDepth(STAGE_DEPTHS.POPUP - 1);
      this.sparks.push({
        rect,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd + 85,
        lifeMs: 180 + Math.random() * 140,
        maxLifeMs: 320
      });
    }
  }

  private updateSparks(dtSec: number, dtMs: number): void {
    for (let i = 0; i < this.sparks.length; i++) {
      const sp = this.sparks[i];
      sp.lifeMs -= dtMs;
      if (sp.lifeMs <= 0) {
        sp.rect.destroy();
        continue;
      }
      sp.rect.x += sp.vx * dtSec;
      sp.rect.y += sp.vy * dtSec;
      sp.rect.setAlpha(clamp(sp.lifeMs / sp.maxLifeMs, 0, 1));
    }
    compactInPlace(this.sparks, isSparkAlive);
  }

  private spawnPopup(text: string, x: number, y: number, color = 0xffcf44, durationMs = 680): void {
    const cx = clamp(Math.round(x), 62, GAME_WIDTH - 62);
    const cy = clamp(Math.round(y), 74, GAME_HEIGHT - 24);
    const label = this.add
      .bitmapText(cx, cy, FONT_SMALL, text, 8)
      .setOrigin(0.5)
      .setTint(color)
      .setDepth(STAGE_DEPTHS.POPUP);
    this.trackTween({
      targets: label,
      y: cy - 22,
      alpha: 0,
      duration: durationMs,
      ease: 'Quad.easeOut',
      onComplete: () => label.destroy()
    });
  }

  private addShake(intensity: number, durationMs: number): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimerMs = Math.max(this.shakeTimerMs, durationMs);
    this.shakeDurationMs = Math.max(this.shakeDurationMs, this.shakeTimerMs);
  }

  private updateCameraShake(dtMs: number): void {
    const cam = this.cameras?.main;
    if (!cam) return;
    if (this.shakeTimerMs > 0) {
      this.shakeTimerMs = Math.max(0, this.shakeTimerMs - dtMs);
      const decay = this.shakeDurationMs > 0 ? this.shakeTimerMs / this.shakeDurationMs : 0;
      const eff = this.shakeIntensity * (0.25 + 0.75 * decay);
      const ox = Math.round((Math.random() * 2 - 1) * eff);
      const oy = Math.round((Math.random() * 2 - 1) * Math.min(2.4, eff * 0.7));
      cam.setScroll(ox, oy);
      if (this.shakeTimerMs <= 0) {
        this.shakeIntensity = 0;
        this.shakeDurationMs = 0;
        cam.setScroll(0, 0);
      }
    }
  }

  private triggerHitZoom(scale: number, durationMs: number): void {
    if (!true || false) return;
    const cam = this.cameras?.main;
    if (!cam) return;
    const now = this.time.now;
    if (this.hitZoomTween || now - this.lastHitZoomAtMs < HIT_ZOOM_COOLDOWN_MS) return;
    this.lastHitZoomAtMs = now;
    this.hitZoomTween = this.tweens.add({
      targets: cam,
      zoom: scale,
      duration: Math.max(45, Math.round(durationMs * 0.45)),
      yoyo: true,
      ease: 'Quad.easeOut',
      onComplete: () => {
        this.cameras?.main?.setZoom(1);
        this.hitZoomTween = null;
      }
    });
  }

  private showStageIntroCard(): void {
    const card = this.add.container(CENTER_X, 118).setDepth(STAGE_DEPTHS.BANNER).setAlpha(0);
    const plate = this.add.rectangle(0, 0, 344, 46, 0x070914, 0.88).setStrokeStyle(1, 0xc084fc);
    const title = this.add
      .bitmapText(0, -10, FONT_MED, `${this.stageDef.stageNumber}: ${this.stageDef.title}`, 12)
      .setOrigin(0.5)
      .setTint(0xffcf44);
    const sub = this.add
      .bitmapText(0, 10, FONT_SMALL, this.stageDef.subtitle || 'SKYWAY OVERDRIVE', 8)
      .setOrigin(0.5)
      .setTint(0x48e0f0);
    card.add([plate, title, sub]);

    this.trackTween({
      targets: card,
      y: 128,
      alpha: 1,
      duration: 240,
      ease: 'Quad.easeOut',
      onComplete: () => {
        this.trackTimer(1500, () => {
          if (!card.active) return;
          this.trackTween({
            targets: card,
            y: 112,
            alpha: 0,
            duration: 240,
            ease: 'Quad.easeIn',
            onComplete: () => {
              card.destroy();
              this.showAscendCue();
            }
          });
        });
      }
    });
  }

  private showAscendCue(): void {
    // Crisp upward ASCEND ^^^ badge shown cleanly AFTER the intro card fades (replaces wrong horizontal GO >>>)
    const cue = this.add.container(CENTER_X, 110).setDepth(STAGE_DEPTHS.BANNER - 2).setAlpha(0);
    const pill = this.add
      .rectangle(0, 0, 126, 20, 0x070914, 0.86)
      .setStrokeStyle(1, 0x3be07e, 0.92);
    const txt = this.add
      .bitmapText(0, 0, FONT_SMALL, 'ASCEND ^^^', 8)
      .setOrigin(0.5)
      .setTint(0x3be07e);
    cue.add([pill, txt]);

    this.trackTween({
      targets: cue,
      y: 102,
      alpha: 1,
      duration: 200,
      ease: 'Quad.easeOut',
      onComplete: () => {
        this.trackTween({
          targets: cue,
          y: 96,
          duration: 260,
          yoyo: true,
          repeat: 2,
          ease: 'Sine.easeInOut',
          onComplete: () => {
            if (!cue.active) return;
            this.trackTween({
              targets: cue,
              y: 88,
              alpha: 0,
              duration: 220,
              ease: 'Quad.easeIn',
              onComplete: () => cue.destroy()
            });
          }
        });
      }
    });
  }

  private showControlHintPill(): void {
    const hintText = `${formatPromptGlyph('attack')}:FIRE  ${formatPromptGlyph('jump')}:VAULT  ${formatPromptGlyph('special')}:SOLAR RAM  ${formatPromptGlyph('swap')}:SWAP`;
    const pill = this.add.container(CENTER_X, 174).setDepth(STAGE_DEPTHS.BANNER - 4).setAlpha(0);
    const bg = this.add.rectangle(0, 0, 444, 18, 0x070914, 0.84).setStrokeStyle(1, 0xc084fc, 0.85);
    const txt = this.add.bitmapText(0, 0, FONT_SMALL, hintText, 8).setOrigin(0.5).setTint(0xdbe2f4);
    pill.add([bg, txt]);

    this.trackTween({
      targets: pill,
      alpha: 1,
      duration: 220,
      ease: 'Quad.easeOut',
      onComplete: () => {
        this.trackTimer(4500, () => {
          if (!pill.active) return;
          this.trackTween({
            targets: pill,
            alpha: 0,
            duration: 320,
            ease: 'Quad.easeIn',
            onComplete: () => pill.destroy()
          });
        });
      }
    });
  }

  private emitHudSnapshot(): void {
    const p1 = this.skiffs[0];
    const p2 = this.skiffs[1];
    // Dim BanterOverlay when any active skiff enters bottom-right corner (x > 260 && y > 282)
    let banterDim = false;
    for (let i = 0; i < this.skiffs.length; i++) {
      const sk = this.skiffs[i];
      if (!sk.downWaiting && sk.x > 260 && sk.y > 282) {
        banterDim = true;
        break;
      }
    }

    const snap = this.hudBuilder.build(
      this.stageDef.stageNumber,
      Math.max(0, Math.ceil(this.escapeClearSec - this.raceTimeSec)),
      false,
      this.bossBanner,
      this.bossTagline,
      this.bossHudKey,
      p1,
      p2,
      this.comboCount,
      this.comboTimerMs,
      this.raceTimeSec / this.escapeClearSec,
      this.displayedSpeedKmh,
      this.gatesCollected,
      this.bossPhaseActive,
      banterDim
    );
    this.events.emit('hud:update', snap);
  }

  private nearestLaneIndex(x: number): number {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < this.laneXs.length; i++) {
      const d = Math.abs(this.laneXs[i] - x);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }
}
