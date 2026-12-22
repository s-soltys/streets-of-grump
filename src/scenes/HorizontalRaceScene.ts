import type { SceneReport } from '../feedback/gameState';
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
import { HERO_FRAMES, ITEM_FRAMES,
  KRAKEN_ARM_FRAMES,
  KRAKEN_FRAMES
} from '../data/spriteFrames';
import { getStageDef } from '../data/worlds';
import { playerGlyph, gamepadToast } from '../systems/GamepadToast';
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
import type {
  FighterId,
  HorizontalRaceConfig,
  HudBanterPayload,
  HudInitData,
  PauseSceneData,
  PlayerInputState,
  StageClearData,
  StageDef,
  StageInitData
} from '../types/game';

/**
 * W2-R: THE BREXIT - high-speed horizontal race and shooter (480x360).
 *
 * 60 seconds through the tunnel, 1P or 2P:
 * - 5 lanes (LANE_YS = [212, 242, 272, 302, 332]), steering x in [44..290]
 * - Hero-specific auto-fire weapon patterns (shared via RaceWeaponPatterns.ts)
 * - Hop over red tape gates (CLEAN JUMP! +200)
 * - Ramps launch over gaps in the road through coin arcs
 * - 0-HP turbo ram smashes barriers & rivals (RAM KILL! +400)
 * - Live 600ms driver swap with bench gray-health regen & independent 2P rejoin
 * - Toll booth chase boss (kill +4000 OR escape clear at 62s +1500)
 */

/** Rival traffic in race-hazards.png. */
const BUS_FRAME = 5;
const COURIER_FRAME = 6;

const DEFAULT_LANE_YS = [212, 242, 272, 302, 332] as const;
const PLAYER_MIN_X = 44;
const PLAYER_MAX_X = 290;
const PLAYER_MIN_Y = 204;
const PLAYER_MAX_Y = 336;
const PLAYER_VX_MAX = 210;
const PLAYER_VY_MAX = 240;

const TURBO_SCROLL_BOOST_PX = 115;
const RAMP_LAUNCH_VZ = 500;
const GRAVITY_Z = 1000;
const PICKUP_SPEED_PX = 185;
const MAGNET_RADIUS_PX = 52;
const JET_TELEGRAPH_MS = 1050;
/** From the first crack in the road to the blow. */
const ARM_SLAM_MS = 1150;
const ARM_GONE_MS = 1950;
/** The stamp lands this far left of the hole. */
const ARM_REACH = 60;
const HIT_ZOOM_COOLDOWN_MS = 350;

const WARNING_X = 450;
const WARNING_DURATION_MS = 900;
const SPAWN_X = 516;
const DESPAWN_LEFT_X = -96;
const DESPAWN_RIGHT_X = 544;

const DEFAULT_BOSS_WARN_SEC = 40.0;
/** Column of the neck inside a Kraken frame, and where the hole in the road is, seen from the boss position. */
const KRAKEN_NECK_X = 150;
const KRAKEN_HOLE_DX = 36;
const KRAKEN_HOLE_DY = 18;
const DEFAULT_ESCAPE_CLEAR_SEC = 62.0;

const FIGHTER_BIKE_ROW: Readonly<Record<FighterId, number>> = {
  danny: 0,
  brian: 1,
  arin: 2,
  jimothy: 3
};
const HERO_CHASSIS_ACCENT: Readonly<Record<FighterId, number>> = {
  danny: 0x3fa9f5,
  brian: 0xe63946,
  arin: 0xf59e0b,
  jimothy: 0x9bd36a
};

const BOSS_MINE_PATTERNS: ReadonlyArray<readonly number[]> = [
  [0, 2, 4],
  [1, 2, 4],
  [0, 2, 3],
  [0, 1, 3]
];

interface PlayerBike {
  playerIndex: 0 | 1;
  fighterId: FighterId;
  x: number;
  y: number;
  z: number;
  vz: number;
  vx: number;
  vy: number;
  bankAngle: number;
  fireCooldownMs: number;
  turboCharge: number; // 0..1
  turboActiveMs: number;
  turboInvulnMs: number;
  invulnMs: number;
  graceInvulnMs: number;
  swapCooldownMs: number;
  hurtMoodMs: number;
  rideAnimMs: number;
  rampLaunched: boolean;
  downWaiting: boolean;
  shadowBaseScaleX: number;
  shadowBaseScaleY: number;
  lastThrusterColor: number;
  lastBikeFrame: number;
  lastChassisFighter: FighterId | '';
  root: Phaser.GameObjects.Container;
  bikeSprite: Phaser.GameObjects.Sprite | null;
  fallbackHero: Phaser.GameObjects.Sprite | null;
  fallbackChassis: Phaser.GameObjects.Rectangle | null;
  turboAura: Phaser.GameObjects.Container;
  thrusterFlame: Phaser.GameObjects.Triangle;
  locatorGlow: Phaser.GameObjects.Ellipse;
  shadow: Phaser.GameObjects.Image | Phaser.GameObjects.Ellipse;
  clearedBarriers: Set<number>;
}

interface LaneWarning {
  lanes: number[];
  remainingMs: number;
  totalMs: number;
  container: Phaser.GameObjects.Container;
  onExpire: () => void;
  done: boolean;
}

interface RaceObstacle {
  id: number;
  kind: 'roadblock' | 'rift_barrier' | 'boost_ramp' | 'rift_chasm';
  x: number;
  y: number;
  laneStart: number;
  laneEnd: number;
  halfW: number;
  halfH: number;
  heightZ: number;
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

interface RaceStarRing {
  x: number;
  y: number;
  z: number;
  arcId: number;
  collected: boolean;
  dead: boolean;
  animMs: number;
  visual: Phaser.GameObjects.GameObject;
  sprite: Phaser.GameObjects.Sprite | null;
  shadow: Phaser.GameObjects.Ellipse;
}

interface RacePickup {
  kind: 'irnbru' | 'cassette';
  x: number;
  y: number;
  bobPhase: number;
  dead: boolean;
  container: Phaser.GameObjects.Container;
  shadow: Phaser.GameObjects.Ellipse;
}

interface RaceEnemy {
  id: number;
  kind: 'rival_biker' | 'rift_drone' | 'rift_mine';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  baseY: number;
  weavePhase: number;
  weaveAmp: number;
  weaveSpeed: number;
  hp: number;
  maxHp: number;
  scoreValue: number;
  fireTimerMs: number;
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

interface RaceProjectile {
  owner: 'player' | 'enemy';
  playerIndex: 0 | 1;
  x: number;
  y: number;
  z: number;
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

interface KrakenBoss {
  active: boolean;
  defeated: boolean;
  escaped: boolean;
  x: number;
  y: number;
  z: number;
  targetX: number;
  targetY: number;
  hp: number;
  maxHp: number;
  flashMs: number;
  animMs: number;
  roarMs: number;
  phase2Triggered: boolean;
  attackState: 'idle' | 'jet_telegraph' | 'jet_fire' | 'mine_volley' | 'stamp';
  attackTimerMs: number;
  cycleIndex: number;
  jetLanes: number[];
  jetVisuals: Phaser.GameObjects.Container | null;
  jetTelegraphBands: Phaser.GameObjects.Rectangle[];
  jetHitMask: number;
  visual: Phaser.GameObjects.Container;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  halo: Phaser.GameObjects.Ellipse;
}

/** One tentacle that comes up through the road and brings its stamp (or a bus) down on a marked spot. */
interface KrakenArm {
  x: number;
  y: number;
  ageMs: number;
  bus: boolean;
  slammed: boolean;
  visual: Phaser.GameObjects.Container;
  arm: Phaser.GameObjects.Sprite;
  mark: Phaser.GameObjects.Ellipse;
}

interface SpeedLine {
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

interface ScheduledEncounter {
  atSec: number;
  fired: boolean;
  run: () => void;
}

export class HorizontalRaceScene extends Phaser.Scene {
  private stageDef!: StageDef;
  private raceConfig!: HorizontalRaceConfig;
  private laneYs: readonly number[] = DEFAULT_LANE_YS;
  private bossWarnSec = DEFAULT_BOSS_WARN_SEC;
  private bossEnterSec = DEFAULT_BOSS_WARN_SEC + 3.2;
  private escapeClearSec = DEFAULT_ESCAPE_CLEAR_SEC;
  private inputMgr!: InputManager;

  // Asset availability flags (graceful fallback when race art is still building)
  private hasRaceBikes = false;
  private hasRaceHazards = false;
  private hasSoftShadow = false;
  private hasFxSheet = false;
  private hasItemsSheet = false;

  // Parallax & Highway layers
  private skyTile!: Phaser.GameObjects.TileSprite;
  private roadTile!: Phaser.GameObjects.TileSprite;
  private speedLines: SpeedLine[] = [];
  private sparks: SparkParticle[] = [];

  // Entities
  private bikes: PlayerBike[] = [];
  private warnings: LaneWarning[] = [];
  private obstacles: RaceObstacle[] = [];
  private starRings: RaceStarRing[] = [];
  private pickups: RacePickup[] = [];
  private enemies: RaceEnemy[] = [];
  private projectiles: RaceProjectile[] = [];
  private boss: KrakenBoss | null = null;
  private arms: KrakenArm[] = [];
  private schedule: ScheduledEncounter[] = [];
  private readonly hitSetPool: Set<number>[] = [];
  private readonly targetCursor = { next: 0 };

  // Run state
  private nextEntityId = 1;
  private nextArcId = 1;
  private arcRingStreaks = new Map<number, number>();
  private raceTimeSec = 0;
  private scrollSpeedPx = 265;
  private displayedSpeedKmh = 172;
  private bossPhaseActive = false;
  private ringsCollected = 0;
  private startAtBoss = false;
  private sandboxHero: FighterId | null = null;

  // Juice, HUD & Audio state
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
  private highComboBanterFired = false;
  private swapBanterCooldownMs = 0;

  // Lifecycle & Pause
  private pauseGuardMs = 0;
  private stageClearDelayMs = -1;
  private activeTimers: Phaser.Time.TimerEvent[] = [];
  private activeTweens: Phaser.Tweens.Tween[] = [];

  constructor() {
    super({ key: 'HorizontalRaceScene' });
  }

  public init(data?: StageInitData): void {
    const requestedId = data?.stageId ?? sessionStore.state.currentStageId ?? 'w2-r';
    const requested = getStageDef(requestedId);
    this.stageDef = requested.horizontalRace ? requested : getStageDef('w2-r');
    sessionStore.state.currentStageId = this.stageDef.id;

    this.raceConfig = this.stageDef.horizontalRace!;
    this.laneYs =
      this.raceConfig.laneYs && this.raceConfig.laneYs.length === 5
        ? this.raceConfig.laneYs
        : DEFAULT_LANE_YS;
    this.bossWarnSec = this.raceConfig.bossChaseStartSec || DEFAULT_BOSS_WARN_SEC;
    this.bossEnterSec = this.bossWarnSec + 3.2;
    this.escapeClearSec = this.raceConfig.durationSec || DEFAULT_ESCAPE_CLEAR_SEC;

    const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const urlStage = urlParams?.get('stage') ?? null;
    const allowUrlFallback = Boolean(urlParams && urlStage === this.stageDef.id);
    this.startAtBoss = Boolean(data?.startAtBoss) || (allowUrlFallback && urlParams?.get('boss') === '1');
    this.sandboxHero =
      parseValidHero(data?.hero) ?? (allowUrlFallback ? parseValidHero(urlParams?.get('hero')) : null);

    // Reset all mutable state cleanly for restarts
    this.nextEntityId = 1;
    this.nextArcId = 1;
    this.arcRingStreaks.clear();
    this.hitSetPool.length = 0;
    this.targetCursor.next = 0;
    this.raceTimeSec = 0;
    this.scrollSpeedPx = this.getScheduledBaseScrollSpeed(0);
    this.displayedSpeedKmh = Math.round((this.scrollSpeedPx / 285) * 185);
    this.bossPhaseActive = false;
    this.ringsCollected = 0;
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
    this.highComboBanterFired = false;
    this.swapBanterCooldownMs = 0;
    this.pauseGuardMs = 0;
    this.stageClearDelayMs = -1;
    this.bikes = [];
    this.warnings = [];
    this.obstacles = [];
    this.starRings = [];
    this.pickups = [];
    this.enemies = [];
    this.projectiles = [];
    this.boss = null;
    this.arms.length = 0;
    this.schedule = [];
    this.speedLines = [];
    this.sparks = [];
    this.activeTimers = [];
    this.activeTweens = [];
  }

  public create(): void {
    this.inputMgr = new InputManager(this);

    this.hasRaceBikes =
      this.textures.exists('race-bikes') && this.textures.get('race-bikes').frameTotal > 11;
    this.hasRaceHazards =
      this.textures.exists('race-hazards') && this.textures.get('race-hazards').frameTotal > 11;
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
    this.playRaceMusic();

    window.dispatchEvent(
      new CustomEvent('sog:stage-change', {
        detail: `W2: BERLIN - ${this.stageDef.stageNumber}`
      })
    );

    const unsubSettings = settingsStore.subscribe(() => {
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
      detachToast();
      this.events.off(Phaser.Scenes.Events.RESUME, onResume);
      this.cleanupSceneResources();
    });

    this.buildParallaxAndHighway();
    this.rebuildSpeedLines();
    this.spawnPlayerBikes();
    this.continueCtrl.build(this);
    this.buildEncounterSchedule();

    // Support ?stage=w2-r&boss=1 deep-link jumping directly to boss warning
    if (this.startAtBoss) {
      this.raceTimeSec = this.bossWarnSec - 0.15;
      this.scrollSpeedPx = 360;
      this.displayedSpeedKmh = Math.round((360 / 285) * 185);
      for (let i = 0; i < this.schedule.length; i++) {
        if (this.schedule[i].atSec < this.bossWarnSec - 0.2) {
          this.schedule[i].fired = true;
        }
      }
    }

    const hudInit: HudInitData = {
      sourceSceneKey: 'HorizontalRaceScene',
      mode: 'horizontal_race'
    };
    this.scene.launch('HudScene', hudInit);

    if (!this.startAtBoss) {
      this.showStageIntroCard();
    }

    // Emit initial HUD snapshot immediately so HudScene paints cleanly on frame 1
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

    this.bikes.length = 0;
    this.warnings.length = 0;
    this.obstacles.length = 0;
    this.starRings.length = 0;
    this.pickups.length = 0;
    this.enemies.length = 0;
    this.projectiles.length = 0;
    this.speedLines.length = 0;
    this.sparks.length = 0;
    this.hitSetPool.length = 0;
    this.boss = null;
    this.arms.length = 0;
    this.schedule.length = 0;
    this.arcRingStreaks.clear();
    this.hudBuilder.clearEnemy();
    this.continueCtrl.reset();
    this.damageBatcher.reset();

    this.scene.stop('HudScene');
  }

  private playRaceMusic(): void {
    const desired = this.raceConfig.music ?? 'rift_highway';
    if (TRACKS[desired]) {
      fmSynth.playTrack(desired);
    } else if (TRACKS['berlin_club']) {
      fmSynth.playTrack('berlin_club');
    }
  }

  private safeSfx(name: SfxName): void {
    fmSynth.sfx(name);
  }

  private emitBanter(payload: HudBanterPayload | null): void {
    if (!payload || !true) return;
    this.events.emit('hud:banter', payload);
  }

  // ==================== PARALLAX & HIGHWAY VISUALS ====================

  private buildParallaxAndHighway(): void {
    // Deep backdrop fallback underneath everything
    this.add
      .rectangle(CENTER_X, CENTER_Y, GAME_WIDTH, GAME_HEIGHT, 0x0b081b)
      .setDepth(STAGE_DEPTHS.SKY - 5);

    // Tunnel wall (y = 54..204)
    this.skyTile = this.add
      .tileSprite(0, 54, GAME_WIDTH, 150, this.raceConfig.skyKey)
      .setOrigin(0, 0)
      .setDepth(STAGE_DEPTHS.SKY);

    // Five-lane road (y = 198..360); the 150px tile is stretched to the taller deck
    this.roadTile = this.add
      .tileSprite(0, 198, GAME_WIDTH, 162, this.raceConfig.roadKey)
      .setOrigin(0, 0)
      .setTileScale(1, 162 / 150)
      .setDepth(STAGE_DEPTHS.ROAD);
  }

  private rebuildSpeedLines(): void {
    for (let i = 0; i < this.speedLines.length; i++) {
      this.speedLines[i].rect.destroy();
    }
    this.speedLines.length = 0;

    const piPerf = false;
    const count = piPerf ? 6 : 16;
    const palette = [0x48e0f0, 0xc084fc, 0xffcf44, 0xf472b6];

    // Keep speedlines strictly in sky band (y=60..190) + outer guardrails (y=196..199 / y=354..358)
    // with ZERO lines crossing the 5 playable road lanes (y=200..353)!
    const skyCount = Math.ceil(count * 0.65);
    for (let i = 0; i < count; i++) {
      const inSky = i < skyCount;
      const topRail = i % 2 === 0;
      const y = inSky
        ? 60 + Math.random() * 130
        : topRail
          ? 196 + Math.random() * 3
          : 354 + Math.random() * 4;
      const len = 22 + Math.random() * 36;
      const color = palette[i % palette.length];
      const rect = this.add
        .rectangle(Math.random() * GAME_WIDTH, y, len, inSky ? 1 : 2, color, inSky ? 0.36 : 0.44)
        .setDepth(inSky ? STAGE_DEPTHS.SKY_FX : STAGE_DEPTHS.ROAD_FX + 1);
      this.speedLines.push({
        rect,
        speedMult: 1.4 + Math.random() * 0.8,
        baseLen: len
      });
    }
  }

  // ==================== PLAYER BIKES (1P + 2P CO-OP) ====================

  private spawnPlayerBikes(): void {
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

    this.bikes.push(this.createPlayerBike(0, sessionStore.state.players[0].activeFighter, 96, this.laneYs[2]));

    if (sessionStore.state.twoPlayer && sessionStore.state.players[1].active) {
      sessionStore.resetTeamHealthForStage(1);
      this.bikes.push(this.createPlayerBike(1, sessionStore.state.players[1].activeFighter, 76, this.laneYs[3]));
    }
  }

  private createPlayerBike(playerIndex: 0 | 1, fighterId: FighterId, x: number, y: number): PlayerBike {
    const locatorColor = playerIndex === 0 ? 0xffcf44 : 0x38bdf8;

    const shadow = this.hasSoftShadow
      ? this.add.image(x, y + 6, 'shadow-soft').setDisplaySize(54, 15).setAlpha(0.75).setDepth(y - 2)
      : this.add.ellipse(x, y + 6, 50, 12, 0x05050a, 0.55).setDepth(y - 2);
    const shadowBaseScaleX = shadow.scaleX;
    const shadowBaseScaleY = shadow.scaleY;

    // Only a thin ring on the road: a filled disc made the bike look like it hovers over it.
    const locatorGlow = this.add
      .ellipse(x, y + 4, 58, 14, locatorColor, 0.06)
      .setStrokeStyle(1, locatorColor, 0.55)
      .setDepth(y - 1);

    const root = this.add.container(x, y).setDepth(y);

    // Afterburner thruster flame behind bike tail
    const initialThrusterColor = playerIndex === 0 ? 0x48e0f0 : 0x38bdf8;
    const thrusterFlame = this.add
      .triangle(-29, -8, 0, 6, 18, 0, 18, 12, initialThrusterColor, 0.9)
      .setOrigin(0.5);
    root.add(thrusterFlame);

    let bikeSprite: Phaser.GameObjects.Sprite | null = null;
    let fallbackHero: Phaser.GameObjects.Sprite | null = null;
    let fallbackChassis: Phaser.GameObjects.Rectangle | null = null;

    if (this.hasRaceBikes) {
      const frame = FIGHTER_BIKE_ROW[fighterId] * 4;
      bikeSprite = this.add
        .sprite(0, -6, 'race-bikes', frame)
        .setOrigin(0.5, 0.72)
        .setScale(0.78);
      if (playerIndex === 1) {
        bikeSprite.setTint(0xd8f5ff);
      }
      root.add(bikeSprite);
    } else {
      // Crisp layered neon Berlin U-Bahn Hover-Bike fallback + seated hero sprite!
      const rearWheel = this.add.ellipse(-18, -3, 18, 12, 0x0f172a).setStrokeStyle(2, 0x48e0f0);
      const frontWheel = this.add.ellipse(20, -3, 18, 12, 0x0f172a).setStrokeStyle(2, 0x48e0f0);
      const underGlow = this.add.rectangle(0, 0, 42, 4, locatorColor, 0.75);
      fallbackChassis = this.add
        .rectangle(0, -11, 46, 13, 0x1e2540)
        .setStrokeStyle(2, HERO_CHASSIS_ACCENT[fighterId]);
      const cowl = this.add.triangle(24, -12, 0, -7, 14, 2, 0, 6, HERO_CHASSIS_ACCENT[fighterId], 0.95);
      const headlight = this.add.rectangle(30, -12, 6, 4, 0xfff5b0, 0.95);
      root.add([rearWheel, frontWheel, underGlow, fallbackChassis, cowl, headlight]);

      const hDef = FIGHTER_MAP[fighterId];
      if (this.textures.exists(hDef.textureKey)) {
        fallbackHero = this.add
          .sprite(-3, -6, hDef.textureKey, HERO_FRAMES.blitz[1])
          .setOrigin(0.5, 0.94)
          .setScale(0.54);
        root.add(fallbackHero);
      }
    }

    // Turbo Ram Shield energy prow (visible during Turbo Surge!)
    const turboAura = this.add.container(0, -12).setVisible(false);
    const shieldArc = this.add
      .ellipse(16, 0, 32, 34, 0x48e0f0, 0.34)
      .setStrokeStyle(2, 0xffcf44, 0.95);
    const shieldCore = this.add
      .triangle(30, 0, 0, -15, 22, 0, 0, 15, 0x48e0f0, 0.52)
      .setStrokeStyle(1, 0xffffff, 0.9);
    turboAura.add([shieldArc, shieldCore]);
    root.add(turboAura);

    return {
      playerIndex,
      fighterId,
      x,
      y,
      z: 0,
      vz: 0,
      vx: 0,
      vy: 0,
      bankAngle: 0,
      fireCooldownMs: 0,
      turboCharge: 1.0,
      turboActiveMs: 0,
      turboInvulnMs: 0,
      invulnMs: 0,
      graceInvulnMs: 600,
      swapCooldownMs: 0,
      hurtMoodMs: 0,
      rideAnimMs: 0,
      rampLaunched: false,
      downWaiting: false,
      shadowBaseScaleX,
      shadowBaseScaleY,
      lastThrusterColor: initialThrusterColor,
      lastBikeFrame: -1,
      lastChassisFighter: fighterId,
      root,
      bikeSprite,
      fallbackHero,
      fallbackChassis,
      turboAura,
      thrusterFlame,
      locatorGlow,
      shadow,
      clearedBarriers: new Set<number>()
    };
  }

  private syncBikeFighterVisual(bike: PlayerBike): void {
    if (bike.bikeSprite && this.hasRaceBikes) {
      const base = FIGHTER_BIKE_ROW[bike.fighterId] * 4;
      // Frame 1 has hover jets under the wheels, so it is not used on the road.
      let offset = 0;
      if (bike.turboActiveMs > 0) offset = 3;
      else if (bike.z > 6) offset = 2;
      const frame = base + offset;
      if (bike.lastBikeFrame !== frame) {
        bike.lastBikeFrame = frame;
        bike.bikeSprite.setFrame(frame);
      }
    } else {
      if (bike.fallbackChassis && bike.lastChassisFighter !== bike.fighterId) {
        bike.lastChassisFighter = bike.fighterId;
        bike.fallbackChassis.setStrokeStyle(2, HERO_CHASSIS_ACCENT[bike.fighterId]);
      }
      if (bike.fallbackHero) {
        const hDef = FIGHTER_MAP[bike.fighterId];
        if (this.textures.exists(hDef.textureKey)) {
          const targetFrame = bike.z > 6 ? HERO_FRAMES.jump[0] : HERO_FRAMES.blitz[1];
          if (bike.fallbackHero.texture.key !== hDef.textureKey) {
            bike.fallbackHero.setTexture(hDef.textureKey, targetFrame);
          } else if (Number(bike.fallbackHero.frame.name) !== targetFrame) {
            bike.fallbackHero.setFrame(targetFrame);
          }
        }
      }
    }
  }

  // ==================== 60-SECOND ENCOUNTER SCRIPT ====================

  private buildEncounterSchedule(): void {
    const lane = (idx: number) => clamp(idx, 0, this.laneYs.length - 1);

    const add = (atSec: number, run: () => void) => {
      this.schedule.push({ atSec, fired: false, run });
    };

    // --- 0-5s: Berlin Viaduct Opening Sprint + Safe Boost Ramp + Star Rings ---
    add(0.8, () => {
      this.emitBanter(pickBanterPayload('stage_start', 'w2-r'));
    });
    add(2.0, () => {
      this.warnAndSpawnRampAndRingArc(lane(2), lane(3), 4, false);
    });

    // --- 5-18s: Act 1 - Concrete Roadblocks, Rival Spell-Bikers, First Rift Barrier ---
    add(5.1, () => {
      this.warnAndSpawnRoadblock(lane(1));
      this.warnAndSpawnRoadblock(lane(3));
    });
    add(7.2, () => {
      this.warnAndSpawnBiker(lane(2));
    });
    add(9.3, () => {
      this.warnAndSpawnRoadblock(lane(0));
      this.warnAndSpawnRoadblock(lane(4));
      this.warnAndSpawnBiker(lane(1));
    });
    add(11.6, () => {
      this.warnAndSpawnRiftBarrier(lane(1), lane(3));
    });
    add(14.0, () => {
      this.warnAndSpawnBiker(lane(0));
      this.warnAndSpawnRoadblock(lane(2));
      this.trackTimer(450, () => this.warnAndSpawnBiker(lane(3)));
    });
    add(16.2, () => {
      this.warnAndSpawnRiftBarrier(lane(0), lane(2));
      this.spawnGroundRingLine(lane(4), 3);
    });

    // --- 18-22s: Breach! Violet Rift Flash + 2 Back-to-Back Boost Ramps over Rift Chasms ---
    add(18.0, () => {
      this.triggerRiftBreachFlash();
    });
    add(18.5, () => {
      this.warnAndSpawnRampAndRingArc(lane(1), lane(2), 5, true);
    });
    add(20.7, () => {
      this.warnAndSpawnRampAndRingArc(lane(2), lane(3), 5, true);
    });

    // --- 22-40s: Act 2 Rift Tunnel - Mixed Barriers, Drones, 3-Biker V-Formation, Mid Heal ---
    add(23.0, () => {
      this.warnAndSpawnDrone(lane(1));
      this.warnAndSpawnRoadblock(lane(2));
      this.trackTimer(400, () => this.warnAndSpawnDrone(lane(3)));
    });
    add(25.6, () => {
      this.warnAndSpawnRiftBarrier(lane(1), lane(4));
      this.warnAndSpawnRoadblock(lane(0));
    });
    add(28.0, () => {
      // 3-Biker V-Formation!
      this.warnAndSpawnBiker(lane(2));
      this.trackTimer(240, () => this.warnAndSpawnBiker(lane(1)));
      this.trackTimer(480, () => this.warnAndSpawnBiker(lane(3)));
    });
    add(31.0, () => {
      this.warnAndSpawnDrone(lane(0));
      this.warnAndSpawnRiftBarrier(lane(1), lane(3));
      this.trackTimer(350, () => this.warnAndSpawnDrone(lane(4)));
    });
    add(34.0, () => {
      // Guaranteed mid-run Irn-Bru heal orb!
      this.spawnPickup('irnbru', SPAWN_X, this.laneYs[lane(2)]);
      this.warnAndSpawnRoadblock(lane(1));
      this.warnAndSpawnRoadblock(lane(3));
      this.spawnPopup('IRN-BRU AHEAD!', 390, this.laneYs[lane(2)] - 26, 0x3be07e);
    });
    add(36.0, () => {
      this.warnAndSpawnRampAndRingArc(lane(1), lane(3), 4, true);
      this.trackTimer(900, () => {
        this.warnAndSpawnBiker(lane(0));
        this.warnAndSpawnDrone(lane(4));
      });
    });
    add(38.6, () => {
      this.warnAndSpawnRiftBarrier(lane(0), lane(2));
      this.warnAndSpawnRoadblock(lane(3));
    });

    // --- 40-44s: Boss Warning! Fantasy Clouds Break Open ---
    add(this.bossWarnSec, () => {
      this.triggerBossWarning();
    });

    // --- 43.2-62s: Climactic Chase Boss - THE KRAKEN ---
    add(this.bossEnterSec, () => {
      this.spawnKrakenBoss();
    });

    this.schedule.sort((a, b) => a.atSec - b.atSec);
  }

  private triggerRiftBreachFlash(): void {
    this.safeSfx('corvid_awaken');
    this.addShake(3.6, 280);
    const flash = this.add
      .rectangle(CENTER_X, CENTER_Y, GAME_WIDTH, GAME_HEIGHT, 0xc084fc, 0.58)
      .setDepth(STAGE_DEPTHS.OVERLAY - 5);
    this.trackTween({
      targets: flash,
      alpha: 0,
      duration: 420,
      ease: 'Quad.easeOut',
      onComplete: () => flash.destroy()
    });
    this.spawnPopup('MIND THE GAP!', CENTER_X, 138, 0xe879f9);
  }

  private triggerBossWarning(): void {
    this.bossPhaseActive = true;
    this.safeSfx('boss_warning');
    this.setMusicIntensity(1);
    const bossLabel = this.raceConfig.bossName;
    this.bossBanner = `WARNING! ${bossLabel}`;
    this.bossTagline = 'NOW WORKING FOR CUSTOMS';
    this.bossHudKey = this.raceConfig.bossHudKey ?? 'hud-jk';
    this.bossBannerMs = 3100;
    this.addShake(3.2, 240);
    // Delay banter until after the 3100ms bossBanner clears so HudScene never wipes it on frame 0
    this.trackTimer(3200, () => {
      this.emitBanter(pickBanterPayload('boss_phase', 'kraken'));
    });
    this.trackTimer(6400, () => {
      this.emitBanter(pickBanterPayload('boss_phase', 'kraken_guilt'));
    });
  }

  // ==================== RIGHT-EDGE LANE WARNINGS & SPAWNERS ====================

  private addLaneWarning(
    lanes: number[],
    label: string,
    color: number,
    onExpire: () => void,
    durationMs = WARNING_DURATION_MS
  ): void {
    const container = this.add.container(0, 0).setDepth(STAGE_DEPTHS.BANNER - 10);
    const badgeW = label.length > 2 ? 42 : 20;
    const railW = 110;
    const railX = WARNING_X - badgeW * 0.5 - railW * 0.5 - 2;
    for (let i = 0; i < lanes.length; i++) {
      const ly = this.laneYs[clamp(lanes[i], 0, this.laneYs.length - 1)];
      // 110px translucent pulsing lane-preview rail extending inward from right edge
      const railBg = this.add
        .rectangle(railX, ly - 6, railW, 18, color, 0.18)
        .setStrokeStyle(1, color, 0.45);
      const railLine = this.add.rectangle(railX, ly - 6, railW - 6, 2, color, 0.55);
      const badge = this.add
        .rectangle(WARNING_X, ly - 6, badgeW, 18, 0x16050c, 0.92)
        .setStrokeStyle(1, color);
      const txt = this.add
        .bitmapText(WARNING_X, ly - 6, FONT_SMALL, label, 8)
        .setOrigin(0.5)
        .setTint(color);
      container.add([railBg, railLine, badge, txt]);
    }
    this.warnings.push({
      lanes,
      remainingMs: durationMs,
      totalMs: durationMs,
      container,
      onExpire,
      done: false
    });
  }

  private warnAndSpawnRampAndRingArc(
    laneStart: number,
    laneEnd: number,
    ringCount: number,
    withRiftChasm: boolean
  ): void {
    const lanes: number[] = [];
    for (let l = laneStart; l <= laneEnd; l++) lanes.push(l);
    this.addLaneWarning(
      lanes,
      '>>>',
      0x3be07e,
      () => {
        this.spawnRampAndRingArc(laneStart, laneEnd, ringCount, withRiftChasm);
      },
      500
    );
  }

  private warnAndSpawnRoadblock(laneIdx: number): void {
    this.addLaneWarning([laneIdx], '!', 0xffcf44, () => {
      this.spawnRoadblock(laneIdx);
    });
  }

  private spawnRoadblock(laneIdx: number): void {
    const y = this.laneYs[laneIdx];
    const shadow = this.hasSoftShadow
      ? this.add.image(SPAWN_X, y + 6, 'shadow-soft').setDisplaySize(44, 12).setAlpha(0.7).setDepth(y - 2)
      : this.add.ellipse(SPAWN_X, y + 6, 42, 10, 0x05050a, 0.5).setDepth(y - 2);
    const halo = this.add
      .ellipse(SPAWN_X, y + 4, 46, 15, 0xffcf44, 0.24)
      .setStrokeStyle(1.5, 0xffcf44, 0.85)
      .setDepth(y - 1);

    let visual: Phaser.GameObjects.GameObject;
    let sprite: Phaser.GameObjects.Sprite | null = null;
    if (this.hasRaceHazards) {
      sprite = this.add
        .sprite(SPAWN_X, y + 4, 'race-hazards', 0)
        .setOrigin(0.5, 0.8)
        .setScale(0.68)
        .setDepth(y);
      visual = sprite;
    } else {
      const cont = this.add.container(SPAWN_X, y).setDepth(y);
      const body = this.add.rectangle(0, -10, 32, 22, 0x52586c).setStrokeStyle(2, 0x1e2234);
      const stripe1 = this.add.rectangle(-8, -14, 10, 6, 0xffcf44);
      const stripe2 = this.add.rectangle(8, -14, 10, 6, 0xffcf44);
      const hazardTop = this.add.rectangle(0, -22, 28, 4, 0xef4444);
      cont.add([body, stripe1, stripe2, hazardTop]);
      visual = cont;
    }

    this.obstacles.push({
      id: this.nextEntityId++,
      kind: 'roadblock',
      x: SPAWN_X,
      y,
      laneStart: laneIdx,
      laneEnd: laneIdx,
      halfW: 20,
      halfH: 13,
      heightZ: 28,
      hp: 25,
      maxHp: 25,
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

  private warnAndSpawnRiftBarrier(laneStart: number, laneEnd: number): void {
    const lanes: number[] = [];
    for (let l = laneStart; l <= laneEnd; l++) lanes.push(l);
    this.addLaneWarning(lanes, 'JUMP!', 0xe879f9, () => {
      this.spawnRiftBarrier(laneStart, laneEnd);
    });
  }

  private spawnRiftBarrier(laneStart: number, laneEnd: number): void {
    const topY = this.laneYs[laneStart];
    const botY = this.laneYs[laneEnd];
    const midY = (topY + botY) * 0.5;
    const spanH = botY - topY + 22;

    const cont = this.add.container(SPAWN_X, midY).setDepth(botY - 1);
    const beamOuter = this.add
      .rectangle(0, -8, 14, spanH, 0xa855f7, 0.58)
      .setStrokeStyle(1, 0xf0abfc, 0.95);
    const beamCore = this.add.rectangle(0, -8, 5, spanH - 4, 0xfdf4ff, 0.9);
    cont.add([beamOuter, beamCore]);

    if (this.hasRaceHazards) {
      const topPylon = this.add
        .sprite(0, topY - midY + 4, 'race-hazards', 1)
        .setOrigin(0.5, 0.8)
        .setScale(0.55);
      const botPylon = this.add
        .sprite(0, botY - midY + 4, 'race-hazards', 1)
        .setOrigin(0.5, 0.8)
        .setScale(0.55);
      cont.add([topPylon, botPylon]);
    } else {
      const pTop = this.add.rectangle(0, topY - midY - 4, 16, 12, 0x2e1065).setStrokeStyle(2, 0xe879f9);
      const pBot = this.add.rectangle(0, botY - midY - 4, 16, 12, 0x2e1065).setStrokeStyle(2, 0xe879f9);
      cont.add([pTop, pBot]);
    }

    this.obstacles.push({
      id: this.nextEntityId++,
      kind: 'rift_barrier',
      x: SPAWN_X,
      y: midY,
      laneStart,
      laneEnd,
      halfW: 12,
      halfH: spanH * 0.5,
      heightZ: 22,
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

  private spawnRampAndRingArc(
    laneStart: number,
    laneEnd: number,
    ringCount: number,
    withRiftChasm: boolean
  ): void {
    const topY = this.laneYs[laneStart];
    const botY = this.laneYs[laneEnd];
    const midY = (topY + botY) * 0.5;
    const spanH = botY - topY + 24;
    const v = this.getScheduledBaseScrollSpeed(this.raceTimeSec);

    // 1. Boost ramp: low side first, one per lane, standing on its own shadow
    const rampCont = this.add.container(SPAWN_X, midY).setDepth(STAGE_DEPTHS.ROAD_FX + 4);
    if (this.hasRaceHazards) {
      for (let l = laneStart; l <= laneEnd; l++) {
        const y = this.laneYs[l] - midY + 6;
        const shade = this.add.ellipse(3, y - 2, 58, 11, 0x05050a, 0.5);
        rampCont.add([shade, this.add.sprite(0, y, 'race-hazards', 2).setOrigin(0.5, 0.67).setScale(0.62)]);
      }
    } else {
      const base = this.add
        .rectangle(0, 0, 44, spanH, 0x10253a, 0.92)
        .setStrokeStyle(2, 0x48e0f0);
      const chev1 = this.add.triangle(-6, 0, -6, -8, 8, 0, -6, 8, 0xffcf44, 0.95);
      const chev2 = this.add.triangle(10, 0, -6, -8, 8, 0, -6, 8, 0x48e0f0, 0.95);
      rampCont.add([base, chev1, chev2]);
    }

    this.obstacles.push({
      id: this.nextEntityId++,
      kind: 'boost_ramp',
      x: SPAWN_X,
      y: midY,
      laneStart,
      laneEnd,
      halfW: 24,
      halfH: spanH * 0.5,
      heightZ: 24,
      hp: 9999,
      maxHp: 9999,
      destructible: false,
      scoreValue: 0,
      flashMs: 0,
      dead: false,
      visual: rampCont,
      sprite: null,
      shadow: null,
      halo: null,
      hitPlayerMask: 0
    });

    // 2. Optional Rift Chasm dynamically coupled to current scroll speed v (+128..158px landing margin!)
    if (withRiftChasm) {
      const chasmW = Math.round(v * 0.36);
      const chasmX = SPAWN_X + Math.round(v * 0.34);
      const chasmCont = this.add.container(chasmX, midY).setDepth(STAGE_DEPTHS.ROAD_FX + 2);
      const voidRect = this.add
        .rectangle(0, 0, chasmW, spanH + 8, 0x070312, 0.95)
        .setStrokeStyle(2, 0x48e0f0, 0.9);
      const innerCrack = this.add.rectangle(0, 0, chasmW - 14, spanH - 6, 0x0b3a4a, 0.55);
      const shimmer = this.add.rectangle(0, 0, chasmW - 30, 4, 0x9be7f5, 0.7);
      chasmCont.add([voidRect, innerCrack, shimmer]);

      this.obstacles.push({
        id: this.nextEntityId++,
        kind: 'rift_chasm',
        x: chasmX,
        y: midY,
        laneStart,
        laneEnd,
        halfW: chasmW * 0.45,
        halfH: spanH * 0.48,
        heightZ: 14,
        hp: 9999,
        maxHp: 9999,
        destructible: false,
        scoreValue: 0,
        flashMs: 0,
        dead: false,
        visual: chasmCont,
        sprite: null,
        shadow: null,
        halo: null,
        hitPlayerMask: 0
      });
    }

    // 3. Golden Star Ring arc dynamically coupled to RAMP_LAUNCH_VZ=500, GRAVITY_Z=1000 (airTime=1.00s)!
    const arcId = this.nextArcId++;
    this.arcRingStreaks.set(arcId, 0);
    for (let i = 0; i < ringCount; i++) {
      const frac = ringCount === 1 ? 0.5 : (i + 0.5) / ringCount;
      const t = 0.18 + (0.84 - 0.18) * frac;
      const rx = SPAWN_X + Math.round(v * t);
      const rz = Math.max(36, Math.round(RAMP_LAUNCH_VZ * t - 0.5 * GRAVITY_Z * t * t));
      this.spawnStarRing(rx, midY, rz, arcId);
    }
  }

  private spawnGroundRingLine(laneIdx: number, count: number): void {
    const y = this.laneYs[laneIdx];
    const arcId = this.nextArcId++;
    this.arcRingStreaks.set(arcId, 0);
    for (let i = 0; i < count; i++) {
      this.spawnStarRing(SPAWN_X + i * 40, y, 8, arcId);
    }
  }

  private spawnStarRing(x: number, y: number, z: number, arcId: number): void {
    const shadow = this.add.ellipse(x, y + 6, 18, 6, 0xffcf44, 0.25).setDepth(y - 3);
    let visual: Phaser.GameObjects.GameObject;
    let sprite: Phaser.GameObjects.Sprite | null = null;
    if (this.hasRaceHazards) {
      sprite = this.add
        .sprite(x, y - z - 12, 'race-hazards', 3)
        .setOrigin(0.5)
        .setScale(0.26)
        .setDepth(y + 12);
      visual = sprite;
    } else {
      const cont = this.add.container(x, y - z - 12).setDepth(y + 12);
      const outer = this.add.ellipse(0, 0, 20, 24, 0xffcf44, 0.22).setStrokeStyle(3, 0xffd633);
      const star = this.add.rectangle(0, 0, 8, 8, 0xfff7c2).setAngle(45);
      cont.add([outer, star]);
      visual = cont;
    }

    this.starRings.push({
      x,
      y,
      z,
      arcId,
      collected: false,
      dead: false,
      animMs: Math.random() * 200,
      visual,
      sprite,
      shadow
    });
  }

  private spawnPickup(kind: 'irnbru' | 'cassette', x: number, y: number): void {
    const shadow = this.add.ellipse(x, y + 6, 22, 8, 0x05050a, 0.48).setDepth(y - 2);
    const container = this.add.container(x, y - 12).setDepth(y + 4);
    const haloColor = kind === 'irnbru' ? 0x3be07e : 0xffcf44;
    const halo = this.add.ellipse(0, 0, 28, 28, haloColor, 0.22).setStrokeStyle(1, haloColor, 0.9);
    container.add(halo);

    if (this.hasItemsSheet) {
      const frame = kind === 'irnbru' ? ITEM_FRAMES.irnbru : ITEM_FRAMES.cassette;
      const icon = this.add.sprite(0, 0, 'items', frame).setScale(0.86);
      container.add(icon);
    } else {
      const pill = this.add
        .rectangle(0, 0, 14, 18, kind === 'irnbru' ? 0xf97316 : 0x38bdf8)
        .setStrokeStyle(2, 0xffffff);
      container.add(pill);
    }

    this.pickups.push({
      kind,
      x,
      y,
      bobPhase: Math.random() * Math.PI * 2,
      dead: false,
      container,
      shadow
    });
  }

  private warnAndSpawnBiker(laneIdx: number): void {
    this.addLaneWarning([laneIdx], '!', 0xf472b6, () => {
      this.spawnRivalBiker(laneIdx);
    });
  }

  private spawnRivalBiker(laneIdx: number): void {
    this.safeSfx('bike_rev');
    const y = this.laneYs[laneIdx];
    const shadow = this.hasSoftShadow
      ? this.add.image(SPAWN_X, y + 6, 'shadow-soft').setDisplaySize(50, 14).setAlpha(0.72).setDepth(y - 2)
      : this.add.ellipse(SPAWN_X, y + 6, 46, 12, 0x05050a, 0.55).setDepth(y - 2);
    const halo = this.add
      .ellipse(SPAWN_X, y + 5, 54, 16, 0xff4c4c, 0.24)
      .setStrokeStyle(1.5, 0xffcf44, 0.88)
      .setDepth(y - 1);
    const lockGlint = this.add
      .circle(SPAWN_X - 20, y - 12, 6, 0xffcf44, 0.92)
      .setStrokeStyle(1, 0xff4c4c)
      .setDepth(y + 15)
      .setVisible(false);

    let visual: Phaser.GameObjects.GameObject;
    let sprite: Phaser.GameObjects.Sprite | null = null;
    if (this.hasRaceHazards) {
      sprite = this.add
        .sprite(SPAWN_X, y + 4, 'race-hazards', Math.random() < 0.5 ? BUS_FRAME : COURIER_FRAME)
        .setOrigin(0.5, 0.78)
        .setScale(0.74)
        .setDepth(y);
      visual = sprite;
    } else if (this.textures.exists('biker-berlin')) {
      sprite = this.add
        .sprite(SPAWN_X, y + 4, 'biker-berlin', 0)
        .setOrigin(0.5, 0.88)
        .setFlipX(true)
        .setScale(0.62)
        .setTint(0xe879f9)
        .setDepth(y);
      visual = sprite;
    } else {
      const cont = this.add.container(SPAWN_X, y).setDepth(y);
      const hull = this.add.rectangle(0, -12, 42, 14, 0x3b0764).setStrokeStyle(2, 0xf472b6);
      const rider = this.add.rectangle(4, -24, 16, 16, 0x581c87).setStrokeStyle(1, 0xf0abfc);
      const eye = this.add.rectangle(-16, -12, 6, 4, 0xef4444);
      cont.add([hull, rider, eye]);
      visual = cont;
    }

    this.enemies.push({
      id: this.nextEntityId++,
      kind: 'rival_biker',
      x: SPAWN_X,
      y,
      z: 0,
      vx: -135,
      vy: 0,
      baseY: clamp(y, this.laneYs[1], this.laneYs[3]),
      weavePhase: Math.random() * Math.PI * 2,
      weaveAmp: 28,
      weaveSpeed: 2.6,
      hp: 24,
      maxHp: 24,
      scoreValue: 350,
      fireTimerMs: 650,
      chargeMs: 300,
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

  private warnAndSpawnDrone(laneIdx: number): void {
    this.addLaneWarning([laneIdx], '!', 0x38bdf8, () => {
      this.spawnRiftDrone(laneIdx);
    });
  }

  private spawnRiftDrone(laneIdx: number): void {
    const y = this.laneYs[laneIdx];
    const hoverZ = 26;
    const shadow = this.add.ellipse(SPAWN_X, y + 6, 26, 8, 0x05050a, 0.42).setDepth(y - 2);
    const halo = this.add
      .ellipse(SPAWN_X, y + 5, 34, 11, 0xff4c4c, 0.24)
      .setStrokeStyle(1.5, 0xff4c4c, 0.85)
      .setDepth(y - 1);
    const lockGlint = this.add
      .circle(SPAWN_X - 12, y - hoverZ - 12, 7, 0xff4c4c, 0.9)
      .setDepth(y + 15)
      .setVisible(false);

    let visual: Phaser.GameObjects.GameObject;
    let sprite: Phaser.GameObjects.Sprite | null = null;
    if (this.hasRaceHazards) {
      sprite = this.add
        .sprite(SPAWN_X, y - hoverZ, 'race-hazards', 7)
        .setOrigin(0.5, 0.65)
        .setScale(0.64)
        .setDepth(y + 10);
      visual = sprite;
    } else {
      const cont = this.add.container(SPAWN_X, y - hoverZ - 8).setDepth(y + 10);
      const wing = this.add.ellipse(0, 0, 34, 12, 0x1e1b4b).setStrokeStyle(2, 0x38bdf8);
      const core = this.add.rectangle(0, 0, 14, 14, 0x7c3aed).setAngle(45).setStrokeStyle(1, 0xfef08a);
      const eye = this.add.circle(-6, 0, 4, 0xef4444);
      cont.add([wing, core, eye]);
      visual = cont;
    }

    this.enemies.push({
      id: this.nextEntityId++,
      kind: 'rift_drone',
      x: SPAWN_X,
      y,
      z: hoverZ,
      vx: -185,
      vy: 0,
      baseY: y,
      weavePhase: Math.random() * Math.PI * 2,
      weaveAmp: 18,
      weaveSpeed: 3.4,
      hp: 18,
      maxHp: 18,
      scoreValue: 300,
      fireTimerMs: 650,
      chargeMs: 0,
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

  private spawnRiftMine(startX: number, startY: number, targetLaneIdx: number): void {
    const ty = this.laneYs[clamp(targetLaneIdx, 0, this.laneYs.length - 1)];
    const shadow = this.add.ellipse(startX, ty + 6, 22, 8, 0x05050a, 0.45).setDepth(ty - 2);
    const halo = this.add
      .ellipse(startX, ty + 5, 30, 10, 0xff4c4c, 0.24)
      .setStrokeStyle(1.5, 0xffcf44, 0.88)
      .setDepth(ty - 1);

    let visual: Phaser.GameObjects.GameObject;
    let sprite: Phaser.GameObjects.Sprite | null = null;
    if (this.hasRaceHazards) {
      sprite = this.add
        .sprite(startX, startY, 'race-hazards', 9)
        .setOrigin(0.5)
        .setScale(0.54)
        .setDepth(ty + 4);
      visual = sprite;
    } else {
      const cont = this.add.container(startX, startY).setDepth(ty + 4);
      const spike = this.add.rectangle(0, 0, 20, 20, 0x581c87).setAngle(45).setStrokeStyle(2, 0xe879f9);
      const orb = this.add.circle(0, 0, 8, 0xef4444).setStrokeStyle(1, 0xffcf44);
      cont.add([spike, orb]);
      visual = cont;
    }

    this.enemies.push({
      id: this.nextEntityId++,
      kind: 'rift_mine',
      x: startX,
      y: startY,
      z: 36,
      vx: -175,
      vy: (ty - startY) * 2.2,
      baseY: ty,
      weavePhase: 0,
      weaveAmp: 0,
      weaveSpeed: 0,
      hp: 16,
      maxHp: 16,
      scoreValue: 100,
      fireTimerMs: 0,
      chargeMs: 0,
      hasFired: false,
      flashMs: 0,
      animMs: 0,
      state: 'enter',
      dead: false,
      visual,
      sprite,
      shadow,
      halo,
      lockGlint: null
    });
  }

  // ==================== THE KRAKEN ====================

  private spawnKrakenBoss(): void {
    if (this.boss) return;
    const isHard = settingsStore.get().difficulty === 'hard';
    const isCoop = this.bikes.length > 1;
    const baseHp = isHard
      ? (this.raceConfig.bossHpHard ?? 520)
      : (this.raceConfig.bossHp ?? 420);
    const maxHp = isCoop ? Math.round(baseHp * 1.25) : baseHp;

    const startX = 560;
    const startY = this.laneYs[2];
    const shadow = this.add.ellipse(startX, startY + 14, 96, 22, 0x05050a, 0.8).setDepth(startY - 2);
    const halo = this.add
      .ellipse(startX, startY + 14, 112, 26, 0x38bdf8, 0.22)
      .setStrokeStyle(2, 0x8be4ff, 0.85)
      .setDepth(startY - 1);

    const sprite = this.add.sprite(0, 0, 'race-kraken', KRAKEN_FRAMES.idle[0]).setOrigin(KRAKEN_NECK_X / 192, 1);
    const splash = this.add.sprite(-2, 6, 'race-kraken-arms', KRAKEN_ARM_FRAMES.splash).setOrigin(0.5, 0.92).setScale(1.25, 0.8);
    const visual = this.add.container(startX, startY, [sprite, splash]).setDepth(startY + 14);
    this.safeSfx('golem_roar');
    this.addShake(4, 420);

    this.boss = {
      active: true,
      defeated: false,
      escaped: false,
      x: startX,
      y: startY,
      z: 0,
      targetX: 412,
      targetY: startY,
      hp: maxHp,
      maxHp,
      flashMs: 0,
      animMs: 0,
      roarMs: 900,
      phase2Triggered: false,
      attackState: 'idle',
      attackTimerMs: 1100,
      cycleIndex: 0,
      jetLanes: [],
      jetVisuals: null,
      jetTelegraphBands: [],
      jetHitMask: 0,
      visual,
      sprite,
      shadow,
      halo
    };

    this.hudBuilder.setEnemy(
      this.raceConfig.bossName,
      maxHp,
      maxHp,
      2,
      true,
      this.raceConfig.bossHudKey ?? 'hud-jk'
    );
    this.lastHudEnemyTimerMs = 99999;
  }

  private krakenFrame(b: KrakenBoss): number {
    if (b.roarMs > 0 || b.attackState === 'stamp') return KRAKEN_FRAMES.roar;
    if (b.attackState === 'jet_fire') return KRAKEN_FRAMES.spit;
    if (b.attackState === 'jet_telegraph') return KRAKEN_FRAMES.breath;
    if (b.attackState === 'mine_volley') return KRAKEN_FRAMES.spit;
    return KRAKEN_FRAMES.idle[Math.floor(b.animMs / 620) % 2];
  }

  private updateKrakenBoss(dtSec: number, dtMs: number): void {
    const b = this.boss;
    if (!b || !b.active || b.defeated || b.escaped) return;

    b.animMs += dtMs;
    b.roarMs = Math.max(0, b.roarMs - dtMs);
    if (b.flashMs > 0) {
      b.flashMs = Math.max(0, b.flashMs - dtMs);
      if (b.flashMs <= 0) {
        b.sprite.clearTint();
        b.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
      }
    }

    // Smooth pacing inside x = 395..430 and y = 225..318
    const paceX = 412 + Math.sin(this.raceTimeSec * 1.4) * 16;
    b.targetX = clamp(paceX, 395, 430);
    if (b.attackState === 'idle') {
      const targetBike = pickLivingPlayer(this.bikes, this.targetCursor);
      if (targetBike) {
        b.targetY = clamp(targetBike.y, 224, 320);
      }
    }

    const lerpRate = b.attackState === 'jet_fire' ? 1.5 : 4.2;
    b.x += (b.targetX - b.x) * Math.min(1, lerpRate * dtSec);
    b.y += (b.targetY - b.y) * Math.min(1, lerpRate * dtSec);

    // The neck sways in its hole; the water at its foot hides the cut edge.
    const holeX = Math.round(b.x + KRAKEN_HOLE_DX);
    const holeY = Math.round(b.y + KRAKEN_HOLE_DY);
    b.visual.setPosition(holeX, holeY);
    b.visual.setDepth(b.y + 14);
    b.sprite.setAngle(Math.sin(b.animMs * 0.0032) * 2);
    b.shadow.setPosition(holeX, holeY).setDepth(b.y - 2);
    b.halo.setPosition(holeX, holeY).setDepth(b.y - 1);
    b.sprite.setFrame(this.krakenFrame(b));

    // 50% HP Phase Escalation: summon 2 Swooping Rift Drones + overdrive audio!
    if (!b.phase2Triggered && b.hp <= b.maxHp * 0.5) {
      b.phase2Triggered = true;
      this.setMusicIntensity(2);
      this.safeSfx('boss_transform');
      this.addShake(3.8, 260);
      this.triggerHitZoom(1.04, 150);
      b.roarMs = 900;
      this.spawnPopup('EXTRA PAPERWORK!', b.x - 44, b.y - 124, 0xf472b6);
      this.warnAndSpawnDrone(0);
      this.trackTimer(350, () => this.warnAndSpawnDrone(4));
    }

    // Attacks in turn: water jet over two lanes, three balls of red tape, stamps from below
    b.attackTimerMs -= dtMs;

    if (b.attackState === 'idle' && b.attackTimerMs <= 0) {
      const move = b.cycleIndex % 3;
      b.cycleIndex += 1;

      if (move === 0) {
        // Pick 2 adjacent lanes around target player (fairly alternating P1/P2 in co-op!)
        const targetBike = pickLivingPlayer(this.bikes, this.targetCursor);
        const nearest = targetBike ? this.nearestLaneIndex(targetBike.y) : 2;
        const l0 = clamp(nearest, 0, this.laneYs.length - 2);
        b.jetLanes.length = 2;
        b.jetLanes[0] = l0;
        b.jetLanes[1] = l0 + 1;
        b.targetY = (this.laneYs[l0] + this.laneYs[l0 + 1]) * 0.5;
        b.attackState = 'jet_telegraph';
        b.attackTimerMs = JET_TELEGRAPH_MS;
        b.jetHitMask = 0;
        this.buildJetVisuals(b, false);
        this.safeSfx('boss_alert');
      } else if (move === 1) {
        b.attackState = 'stamp';
        b.attackTimerMs = b.phase2Triggered ? 1900 : 1500;
        this.stampPlayers(b.phase2Triggered);
      } else {
        // 3-Lane arcing shootable Rift Mines (always leaves 2 safe lanes!)
        b.attackState = 'mine_volley';
        b.attackTimerMs = 1050;
        const chosen = BOSS_MINE_PATTERNS[Math.floor(b.cycleIndex / 3) % BOSS_MINE_PATTERNS.length];
        this.safeSfx('rift_laser');
        for (let i = 0; i < chosen.length; i++) {
          const ln = chosen[i];
          this.trackTimer(i * 140, () => {
            if (this.boss && !this.boss.defeated && !this.boss.escaped) {
              this.spawnRiftMine(this.boss.x - 66, this.boss.y - 44, ln);
            }
          });
        }
      }
    } else if (b.attackState === 'jet_telegraph') {
      const windupProgress = clamp(1 - b.attackTimerMs / JET_TELEGRAPH_MS, 0, 1);
      const bandScaleY = 0.45 + 0.55 * windupProgress;
      for (let bi = 0; bi < b.jetTelegraphBands.length; bi++) {
        b.jetTelegraphBands[bi].setScale(1, bandScaleY);
      }
      if (b.jetVisuals) {
        b.jetVisuals.setAlpha(Math.floor(b.animMs / 65) % 2 === 0 ? 0.92 : 0.42);
      }
      if (b.attackTimerMs <= 0) {
        b.attackState = 'jet_fire';
        b.attackTimerMs = 560;
        this.buildJetVisuals(b, true);
        this.safeSfx('rift_laser');
        this.addShake(3.0, 220);
      }
    } else if (b.attackState === 'jet_fire') {
      // Check active laser collision against living bikes (dodgeable by lane change or Turbo!)
      for (let i = 0; i < this.bikes.length; i++) {
        const bike = this.bikes[i];
        const pBit = 1 << bike.playerIndex;
        if (bike.downWaiting || (b.jetHitMask & pBit) !== 0) continue;
        if (bike.turboInvulnMs > 0 || bike.invulnMs > 0 || bike.graceInvulnMs > 0) continue;
        for (let li = 0; li < b.jetLanes.length; li++) {
          const ly = this.laneYs[b.jetLanes[li]];
          if (Math.abs(bike.y - ly) <= 13 && bike.x < b.x - 16) {
            b.jetHitMask |= pBit;
            this.damagePlayerBike(bike, 16);
            break;
          }
        }
      }
      if (b.attackTimerMs <= 0) {
        this.clearJetVisuals(b);
        b.attackState = 'idle';
        b.attackTimerMs = b.phase2Triggered ? 950 : 1250;
      }
    } else if ((b.attackState === 'mine_volley' || b.attackState === 'stamp') && b.attackTimerMs <= 0) {
      b.attackState = 'idle';
      b.attackTimerMs = b.phase2Triggered ? 950 : 1250;
    }

    // Keep HUD boss bar synced with zero allocations
    this.hudBuilder.setEnemy(
      this.raceConfig.bossName,
      Math.max(0, b.hp),
      b.maxHp,
      2,
      true,
      this.raceConfig.bossHudKey ?? 'hud-jk'
    );
    this.lastHudEnemyTimerMs = 99999;
  }

  /** Marks the spot of every living bike; in the second phase another arm waits one lane further. */
  private stampPlayers(second: boolean): void {
    for (const bike of this.bikes) {
      if (bike.downWaiting) continue;
      this.spawnKrakenArm(bike.x, bike.y, false);
      if (!second) continue;
      const lane = this.nearestLaneIndex(bike.y);
      const next = lane >= 2 ? lane - 1 : lane + 1;
      this.trackTimer(420, () => {
        if (this.boss && !this.boss.defeated && !this.boss.escaped) this.spawnKrakenArm(bike.x, this.laneYs[next], true);
      });
    }
    this.safeSfx('boss_alert');
  }

  private spawnKrakenArm(x: number, y: number, bus: boolean): void {
    const mark = this.add.ellipse(x, y + 4, 68, 24, 0xe63946, 0.3).setStrokeStyle(2, 0xffcf44, 0.95).setDepth(y - 3);
    const holeX = x + ARM_REACH;
    const hole = this.add.sprite(0, 0, 'race-kraken-arms', KRAKEN_ARM_FRAMES.hole).setOrigin(0.5, 0.98);
    // Only the part above the broken road moves.
    const arm = this.add.sprite(0, -12, 'race-kraken-arms', KRAKEN_ARM_FRAMES.rise).setOrigin(0.5, 0.87).setVisible(false);
    arm.setCrop(0, 0, 112, 98);
    const visual = this.add.container(holeX, y + 12, [hole, arm]).setDepth(y + 20);
    this.arms.push({ x, y, ageMs: 0, bus, slammed: false, visual, arm, mark });
  }

  private updateKrakenArms(dtMs: number): void {
    for (const a of this.arms) {
      a.ageMs += dtMs;
      const t = a.ageMs;
      a.mark.setAlpha(Math.floor(t / 90) % 2 === 0 ? 1 : 0.55);
      a.arm.setVisible(t > 480 && t < ARM_GONE_MS - 130);
      const held = t > 640 && t < ARM_GONE_MS - 300;
      a.arm.setFrame(held ? (a.bus ? KRAKEN_ARM_FRAMES.bus : KRAKEN_ARM_FRAMES.stamp) : KRAKEN_ARM_FRAMES.rise);
      a.arm.setCrop(0, 0, 112, 98);
      const swing = clamp((t - ARM_SLAM_MS + 90) / 90, 0, 1);
      a.arm.setAngle(held ? (t < ARM_SLAM_MS - 90 ? 8 : 8 - 66 * swing) : 0);
      if (t >= ARM_SLAM_MS && !a.slammed) {
        a.slammed = true;
        a.mark.setVisible(false);
        this.safeSfx('boss_slam');
        this.addShake(3.2, 160);
        this.spawnFx('shock_ring', a.x, a.y, 0xffcf44, 0.9);
        this.spawnPopup(a.bus ? 'BUS REPLACEMENT!' : 'DENIED!', a.x, a.y - 40, 0xff4c4c);
        for (const bike of this.bikes) {
          if (bike.downWaiting || bike.z > 26 || bike.turboInvulnMs > 0 || bike.invulnMs > 0 || bike.graceInvulnMs > 0) continue;
          if (Math.abs(bike.x - a.x) <= 34 && Math.abs(bike.y - a.y) <= 14) this.damagePlayerBike(bike, 16);
        }
      }
    }
    for (let i = this.arms.length - 1; i >= 0; i--) {
      if (this.arms[i].ageMs < ARM_GONE_MS) continue;
      this.removeKrakenArm(i);
    }
  }

  private removeKrakenArm(index: number): void {
    const [a] = this.arms.splice(index, 1);
    a.visual.destroy(true);
    a.mark.destroy();
  }

  private buildJetVisuals(b: KrakenBoss, firing: boolean): void {
    this.clearJetVisuals(b);
    const cont = this.add.container(0, 0).setDepth(STAGE_DEPTHS.POPUP - 10);
    const mouthX = b.x - (firing ? 84 : 66);
    const mouthY = b.y - 42;

    for (let i = 0; i < b.jetLanes.length; i++) {
      const ly = this.laneYs[b.jetLanes[i]] - 6;
      if (!firing) {
        const band = this.add
          .rectangle(mouthX * 0.5, ly, mouthX, 18, 0x0ea5e9, 0.36)
          .setStrokeStyle(1, 0x8be4ff, 0.95)
          .setScale(1, 0.45);
        const mark = this.add
          .bitmapText(200, ly, FONT_SMALL, '<< SPLASH >>', 8)
          .setOrigin(0.5)
          .setTint(0xffffff);
        b.jetTelegraphBands.push(band);
        cont.add([band, mark]);
        continue;
      }
      // Out of the mouth, down to the lane, then along the road.
      const bendX = mouthX - 34;
      const jet = this.add.graphics();
      for (const [width, color, alpha] of [[22, 0x1d6fa5, 0.75], [15, 0x5cc4ee, 0.95], [6, 0xe8f9ff, 0.95]] as const) {
        jet.fillStyle(color, alpha);
        jet.fillRect(0, ly - width / 2, bendX, width);
        jet.fillTriangle(bendX, ly - width / 2, bendX, ly + width / 2, mouthX, mouthY);
      }
      cont.add(jet);
      for (let n = 0; n < 5; n++) {
        const drop = this.add
          .sprite(bendX - n * 62, ly, 'race-kraken-arms', KRAKEN_ARM_FRAMES.water)
          .setOrigin(0.5, 0.82)
          .setScale(0.62);
        cont.add(drop);
        this.trackTween({ targets: drop, x: drop.x - 140, duration: 560 });
      }
    }
    b.jetVisuals = cont;
  }

  private clearJetVisuals(b: KrakenBoss): void {
    b.jetTelegraphBands.length = 0;
    if (b.jetVisuals) {
      b.jetVisuals.destroy(true);
      b.jetVisuals = null;
    }
  }

  private defeatKrakenBoss(killerPlayerIndex: 0 | 1): void {
    const b = this.boss;
    if (!b || b.defeated || b.escaped) return;
    b.defeated = true;
    b.hp = 0;
    this.damageBatcher.flushAll(this.onFlushDamageNumber);
    this.hudBuilder.setEnemy(
      this.raceConfig.bossName,
      0,
      b.maxHp,
      2,
      true,
      this.raceConfig.bossHudKey ?? 'hud-jk'
    );
    this.clearJetVisuals(b);
    this.clearAllEnemyHazards();
    this.fadeOutRemainingRoadProps();
    b.sprite.setFrame(KRAKEN_FRAMES.beaten).setAngle(0);
    this.safeSfx('golem_roar');

    this.awardScore(killerPlayerIndex, 4000, b.x - 32, b.y - 54);
    if (this.bikes.length > 1) {
      const other = killerPlayerIndex === 0 ? 1 : 0;
      sessionStore.addScore(other, 2000);
    }
    this.spawnPopup('+4000 BOSS BONUS!', CENTER_X, 146, 0xffcf44);
    this.triggerHitZoom(1.04, 170);
    this.hitstopMs = 85;
    this.addShake(5.0, 520);
    this.safeSfx('explosion');

    // Dramatic 0.45s 0.38x slow-mo shatter-shudder (+-4px shake + white flash bursts)
    this.clearSlowMoMs = 450;
    this.bossDefeatShudderMs = 850;
    this.bossBaseDefeatX = b.visual.x;
    this.bossBaseDefeatY = b.visual.y;

    const burstDelays = [120, 280, 440, 620, 740];
    for (let i = 0; i < burstDelays.length; i++) {
      this.trackTimer(burstDelays[i], () => {
        const ex = this.bossBaseDefeatX + (Math.random() - 0.5) * 64;
        const ey = this.bossBaseDefeatY + (Math.random() - 0.5) * 44;
        this.safeSfx('explosion');
        this.spawnFx('hit_heavy', ex, ey, i % 2 === 0 ? 0xffffff : 0xffcf44, 1.25);
        this.spawnSparks(ex, ey, i % 2 === 0 ? 0xffffff : 0xffcf44, 7);
        this.addShake(3.6, 160);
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
      this.addShake(5.4, 360);
      this.spawnFx('shock_ring', this.bossBaseDefeatX, this.bossBaseDefeatY, 0xffcf44, 2.2);
      this.spawnFx('shock_ring', this.bossBaseDefeatX, this.bossBaseDefeatY, 0xe879f9, 1.65);
      this.spawnFx('hit_heavy', this.bossBaseDefeatX, this.bossBaseDefeatY, 0xffffff, 1.6);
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
        y: '+=24',
        duration: 280,
        ease: 'Quad.easeIn'
      });
    });

    this.beginStageClearSequence(true);
  }

  private triggerEscapeClear(): void {
    if (this.stageClearDelayMs > 0) return;
    const b = this.boss;
    if (b && !b.defeated && !b.escaped) {
      b.escaped = true;
      this.clearJetVisuals(b);
      this.trackTween({
        targets: [b.visual, b.shadow, b.halo],
        x: '+=120',
        alpha: 0,
        duration: 700,
        ease: 'Quad.easeIn'
      });
    }
    this.damageBatcher.flushAll(this.onFlushDamageNumber);
    this.clearAllEnemyHazards();
    this.fadeOutRemainingRoadProps();

    // Fantasy Portal erupts on right edge!
    const portal = this.add
      .ellipse(446, 272, 48, 170, 0x38bdf8, 0.72)
      .setStrokeStyle(4, 0xffcf44, 0.95)
      .setDepth(STAGE_DEPTHS.BANNER - 2);
    this.trackTween({
      targets: portal,
      scaleX: 2.2,
      scaleY: 1.25,
      alpha: 0.95,
      duration: 850,
      ease: 'Sine.easeOut'
    });

    this.safeSfx('corvid_awaken');
    this.addShake(3.6, 300);
    this.awardScore(0, 1500, CENTER_X, 146);
    if (this.bikes.length > 1) {
      sessionStore.addScore(1, 1500);
    }
    this.spawnPopup('+1500 ESCAPE CLEAR!', CENTER_X, 146, 0x3be07e);
    this.beginStageClearSequence(false);
  }

  private beginStageClearSequence(killedBoss: boolean): void {
    this.stageClearDelayMs = killedBoss ? 2650 : 2400;
    this.setMusicIntensity(0);
    if (killedBoss) {
      // Delay stage_clear fanfare by 650ms so boss shatter explosions ring out first!
      this.trackTimer(650, () => {
        fmSynth.playTrack('stage_clear');
      });
    } else {
      fmSynth.playTrack('stage_clear');
    }
    this.bossBanner = killedBoss ? 'BACK IN THE SEA!' : 'YOU HAVE LEFT!';
    this.bossTagline = 'NEXT STOP: THE CLIFFS';
    this.bossHudKey = undefined;
    this.bossBannerMs = killedBoss ? 1250 : 950;
    // Delay wave_clear banter until after bossBanner clears so HudScene never wipes it
    this.trackTimer(killedBoss ? 1320 : 1020, () => {
      this.emitBanter(pickBanterPayload('wave_clear', undefined, this.bikes[0]?.fighterId ?? 'danny'));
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
    for (let i = 0; i < this.starRings.length; i++) {
      const r = this.starRings[i];
      if (r.dead) continue;
      this.trackTween({
        targets: [r.visual, r.shadow],
        alpha: 0,
        duration: 300,
        ease: 'Quad.easeOut',
        onComplete: () => {
          if (!r.dead) {
            r.dead = true;
            r.visual.destroy();
            r.shadow.destroy();
          }
        }
      });
    }
    for (let i = 0; i < this.pickups.length; i++) {
      const pk = this.pickups[i];
      if (pk.dead) continue;
      this.trackTween({
        targets: [pk.container, pk.shadow],
        alpha: 0,
        duration: 300,
        ease: 'Quad.easeOut',
        onComplete: () => {
          if (!pk.dead) {
            pk.dead = true;
            pk.container.destroy(true);
            pk.shadow.destroy();
          }
        }
      });
    }
  }

  private clearAllEnemyHazards(): void {
    for (let i = this.arms.length - 1; i >= 0; i--) this.removeKrakenArm(i);
    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i];
      if (p.owner === 'enemy' && !p.dead) {
        this.destroyProjectile(p);
      }
    }
    for (let i = 0; i < this.enemies.length; i++) {
      const en = this.enemies[i];
      if (!en.dead) {
        this.spawnFx('smoke', en.x, en.y - en.z - 12, 0xc084fc, 0.9);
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

  public describeForFeedback(): SceneReport {
    return {
      summary: `${this.stageDef.stageNumber} ${this.stageDef.title} / ${Math.floor(this.raceTimeSec)}s${this.bossPhaseActive ? ' BOSS' : ''}`,
      replay: `?stage=${this.stageDef.id}${this.bossPhaseActive ? '&boss=1' : ''}`,
      raceTimeSec: Math.round(this.raceTimeSec * 10) / 10,
      actors: this.bikes.map((b) => ({ who: `P${b.playerIndex + 1} ${b.fighterId}`, at: [Math.round(b.x), Math.round(b.y)] }))
    };
  }

  public update(_time: number, delta: number): void {
    if (isSceneTransitioning(this)) return;
    const dtMs = Math.min(delta, 50);
    const dtSec = dtMs / 1000;

    if (this.pauseGuardMs > 0) this.pauseGuardMs = Math.max(0, this.pauseGuardMs - dtMs);

    // 1. Continue Overlay (all active players out of lives)
    if (this.continueCtrl.active) {
      this.updateContinueOverlay(dtMs);
      return;
    }

    const isCoop = this.bikes.length > 1;
    const inp1 = this.inputMgr.poll(0, isCoop, this.time.now);
    const inp2 = isCoop ? this.inputMgr.poll(1, true, this.time.now) : null;

    // 2. Pause Scene Trigger (ESC / P1-P2 Start via justPause; never collides with P2 Swap or downed rejoin)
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
        parentSceneKey: 'HorizontalRaceScene',
        sourceScene: 'HorizontalRaceScene',
        hasHudScene: true
      };
      if (this.scene.isActive('HudScene')) {
        this.scene.pause('HudScene');
      }
      this.scene.pause('HorizontalRaceScene');
      this.scene.launch('PauseScene', pauseData);
      return;
    }

    // 3. Hitstop micro-freeze (preserves crisp inputs + shake decay)
    if (this.hitstopMs > 0) {
      this.hitstopMs = Math.max(0, this.hitstopMs - dtMs);
      this.inputMgr.pollDuringHitstop(0, isCoop, this.time.now);
      if (isCoop) this.inputMgr.pollDuringHitstop(1, true, this.time.now);
      this.updateCameraShake(dtMs);
      return;
    }

    // 4. Stage Clear Transition Celebration (live shake decay + boss slow-mo shatter + obstacle scroll-off!)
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

      // Boss shatter-shudder (+-4px rapid shake + white flash bursts) until t=850ms final blast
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

      const clearScrollSpeed = this.scrollSpeedPx * 1.15;
      this.updateParallaxAndSpeedlines(simDtSec, clearScrollSpeed);

      // Keep remaining fading road props scrolling cleanly off road (zero frozen obstacles!)
      const clearDx = clearScrollSpeed * simDtSec;
      for (let i = 0; i < this.obstacles.length; i++) {
        const ob = this.obstacles[i];
        if (ob.dead) continue;
        ob.x -= clearDx;
        if (ob.visual instanceof Phaser.GameObjects.Container || ob.visual instanceof Phaser.GameObjects.Sprite) {
          ob.visual.x = Math.round(ob.x);
        }
        if (ob.shadow && 'x' in ob.shadow) (ob.shadow as Phaser.GameObjects.Image).x = Math.round(ob.x);
        if (ob.halo && 'x' in ob.halo) (ob.halo as Phaser.GameObjects.Ellipse).x = Math.round(ob.x);
        if (ob.x < DESPAWN_LEFT_X - ob.halfW) this.destroyObstacle(ob);
      }
      compactInPlace(this.obstacles, isNotDead);

      for (let i = 0; i < this.starRings.length; i++) {
        const r = this.starRings[i];
        if (r.dead) continue;
        r.x -= clearDx;
        if (r.sprite) r.sprite.x = Math.round(r.x);
        else if (r.visual instanceof Phaser.GameObjects.Container) r.visual.x = Math.round(r.x);
        r.shadow.x = Math.round(r.x);
      }
      for (let i = 0; i < this.pickups.length; i++) {
        const pk = this.pickups[i];
        if (pk.dead) continue;
        pk.x -= PICKUP_SPEED_PX * simDtSec;
        pk.container.x = Math.round(pk.x);
        pk.shadow.x = Math.round(pk.x);
      }

      this.updateSparks(simDtSec, simDtMs);
      for (let i = 0; i < this.bikes.length; i++) {
        const bk = this.bikes[i];
        if (!bk.downWaiting) {
          const advanceRate = this.bossDefeatShudderMs > 0 ? 45 : 165;
          bk.x = Math.min(430, bk.x + advanceRate * simDtSec);
          bk.rideAnimMs += simDtMs;
          this.syncBikeVisualTransform(bk);
        }
      }
      this.emitHudSnapshot();
      if (this.stageClearDelayMs <= 0) {
        const clearData: StageClearData = {
          stageId: this.stageDef.id,
          timeLeft: Math.max(0, Math.round(this.escapeClearSec - this.raceTimeSec)),
          stageScore: sessionStore.results.stageScore,
          mode: 'horizontal_race',
          extraBonusLabel: 'GOLD COINS',
          extraBonusValue: this.ringsCollected * 250
        };
        this.scene.stop('HudScene');
        transitionToScene(this, 'StageClearScene', clearData, 200);
      }
      return;
    }

    // 5. Advance Timeline, Speed Curve & Berlin -> Fantasy Horizon Crossfade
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

    // Combo decay
    if (this.comboTimerMs > 0) {
      this.comboTimerMs -= dtMs;
      if (this.comboTimerMs <= 0) {
        if (this.comboCount >= 3) {
          const rank = getRaceComboRank(this.comboCount);
          const bonus = this.comboCount * 40;
          const b = this.bikes[this.comboLastPlayer] ?? this.bikes[0];
          this.awardScore(this.comboLastPlayer, bonus, b ? b.x : CENTER_X, b ? b.y - 52 : 220);
          this.spawnPopup(`${rank.label} +${bonus}`, b ? b.x : CENTER_X, b ? b.y - 64 : 206, 0x48e0f0);
        }
        this.comboCount = 0;
        this.comboLastTier = 0;
      }
    }

    // Scroll speed schedule (zero-alloc check)
    const baseSpeed = this.getScheduledBaseScrollSpeed(this.raceTimeSec);
    let anyTurbo = false;
    for (let i = 0; i < this.bikes.length; i++) {
      const b = this.bikes[i];
      if (!b.downWaiting && b.turboActiveMs > 0) {
        anyTurbo = true;
        break;
      }
    }
    const targetScroll = anyTurbo ? baseSpeed + TURBO_SCROLL_BOOST_PX : baseSpeed;
    this.scrollSpeedPx += (targetScroll - this.scrollSpeedPx) * Math.min(1, 6.5 * dtSec);
    const targetKmh = (this.scrollSpeedPx / 285) * 185;
    this.displayedSpeedKmh += (targetKmh - this.displayedSpeedKmh) * Math.min(1, 5.5 * dtSec);

    // Crossfade horizon 18s -> 41s
    if (this.raceTimeSec >= 18) {
    }

    // Trigger scripted encounters
    for (let i = 0; i < this.schedule.length; i++) {
      const ev = this.schedule[i];
      if (!ev.fired && ev.atSec <= this.raceTimeSec) {
        ev.fired = true;
        ev.run();
      }
    }

    // Escape Clear guarantee at escapeClearSec (zero softlock!)
    if (this.raceTimeSec >= this.escapeClearSec) {
      this.triggerEscapeClear();
      return;
    }

    // 6. Update World Layers & Entities
    this.updateParallaxAndSpeedlines(dtSec, this.scrollSpeedPx);
    this.updateLaneWarnings(dtMs);

    if (this.bikes[0]) this.updatePlayerBike(this.bikes[0], inp1, dtSec, dtMs);
    if (this.bikes[1] && inp2) this.updatePlayerBike(this.bikes[1], inp2, dtSec, dtMs);

    this.updateObstacles(dtSec, dtMs);
    this.updateStarRings(dtSec, dtMs);
    this.updatePickups(dtSec, dtMs);
    this.updateEnemies(dtSec, dtMs);
    this.updateKrakenBoss(dtSec, dtMs);
    this.updateKrakenArms(dtMs);
    this.updateProjectiles(dtSec, dtMs);
    this.updateSparks(dtSec, dtMs);
    this.damageBatcher.update(dtMs, this.onFlushDamageNumber);
    this.updateCameraShake(dtMs);
    this.syncDynamicAudioIntensity();
    this.emitHudSnapshot();
  }

  private getScheduledBaseScrollSpeed(tSec: number): number {
    if (tSec < 5) return 265;
    if (tSec < 18) return 285;
    if (tSec < 22) return 315;
    if (tSec < 40) return 330;
    return 360;
  }

  private updateParallaxAndSpeedlines(dtSec: number, roadPxPerSec: number): void {
    this.skyTile.tilePositionX += roadPxPerSec * 0.5 * dtSec;
    this.roadTile.tilePositionX += roadPxPerSec * dtSec;

    const boostScale = clamp(roadPxPerSec / 285, 1, 1.8);
    for (let i = 0; i < this.speedLines.length; i++) {
      const sl = this.speedLines[i];
      sl.rect.x -= roadPxPerSec * sl.speedMult * dtSec;
      sl.rect.width = Math.round(sl.baseLen * boostScale);
      if (sl.rect.x < -sl.rect.width) {
        sl.rect.x = GAME_WIDTH + Math.random() * 48;
      }
    }
  }

  private updateLaneWarnings(dtMs: number): void {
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

  // ==================== PLAYER BIKE CONTROL & PHYSICS ====================

  private updatePlayerBike(
    bike: PlayerBike,
    inp: PlayerInputState,
    dtSec: number,
    dtMs: number
  ): void {
    // Passive bench gray-health regen (~5 HP/sec) even while riding!
    tickBenchGrayHealthRegen(bike.playerIndex, bike.fighterId, dtSec, 5);

    // 2P Co-op: downed partner can independently spend a continue via Start or Attack!
    if (bike.downWaiting) {
      if (tryIndependentCoopRejoin(bike, inp)) {
        bike.z = 0;
        bike.vz = 0;
        bike.rampLaunched = false;
        bike.root.setVisible(true);
        bike.shadow.setVisible(true);
        bike.locatorGlow.setVisible(true);
        this.safeSfx('swap');
        this.spawnFx('swap_warp', bike.x, bike.y - 16, FIGHTER_MAP[bike.fighterId].accentColor, 1.0);
        this.spawnPopup('BACK IN ACTION!', bike.x, bike.y - 46, 0x48e0f0);
        this.syncBikeVisualTransform(bike);
      }
      return;
    }

    bike.rideAnimMs += dtMs;
    if (bike.fireCooldownMs > 0) bike.fireCooldownMs = Math.max(0, bike.fireCooldownMs - dtMs);
    if (bike.swapCooldownMs > 0) bike.swapCooldownMs = Math.max(0, bike.swapCooldownMs - dtMs);
    if (bike.invulnMs > 0) bike.invulnMs = Math.max(0, bike.invulnMs - dtMs);
    if (bike.graceInvulnMs > 0) bike.graceInvulnMs = Math.max(0, bike.graceInvulnMs - dtMs);
    if (bike.hurtMoodMs > 0) bike.hurtMoodMs = Math.max(0, bike.hurtMoodMs - dtMs);
    if (bike.turboInvulnMs > 0) bike.turboInvulnMs = Math.max(0, bike.turboInvulnMs - dtMs);

    if (bike.turboActiveMs > 0) {
      bike.turboActiveMs = Math.max(0, bike.turboActiveMs - dtMs);
    } else if (bike.turboCharge < 1) {
      const prev = bike.turboCharge;
      bike.turboCharge = Math.min(1, bike.turboCharge + dtMs / RACE_TURBO_CONFIG.rechargeMs);
      if (prev < 1 && bike.turboCharge >= 1) {
        this.spawnSparks(bike.x, bike.y - 12, 0x48e0f0, 4);
      }
    }

    // 1. Live Driver Swap (600ms cooldown)
    if (inp.justSwap && bike.swapCooldownMs <= 0) {
      this.performDriverSwap(bike);
    }

    // 2. Turbo Ram Shield (Special OR dedicated Dodge button ONLY - never 2x Up/Down lane taps!)
    if ((inp.justSpecial || inp.justDodgeButton) && bike.turboCharge >= 1 && bike.turboActiveMs <= 0) {
      this.activateTurboRam(bike);
    }

    // 3. Hover-Hop Jump (z === 0)
    if (inp.justJump && bike.z <= 0) {
      bike.vz = RACE_PHYSICS_CONFIG.jumpVz;
      bike.rampLaunched = false;
      this.safeSfx('jump');
      this.spawnFx('dust_puff', bike.x - 10, bike.y + 2, 0x48e0f0, 0.75);
    }

    // 4. Tap OR Hold Auto-Fire hero weapon pattern
    if ((inp.attack || inp.justAttack) && bike.fireCooldownMs <= 0) {
      this.firePlayerWeapon(bike);
    }

    // 5. Normalized 2D steering with light accel smoothing + Turbo surge velocity
    let mx = inp.moveX;
    let my = inp.moveY;
    const mag = Math.hypot(mx, my);
    if (mag > 1) {
      mx /= mag;
      my /= mag;
    }
    const surgeVx = bike.turboActiveMs > 0 ? RACE_TURBO_CONFIG.surgeVelocityPx : 0;
    const targetVx = mx * PLAYER_VX_MAX + surgeVx;
    const targetVy = my * PLAYER_VY_MAX;
    const accelAlpha = Math.min(1, 20 * dtSec);
    bike.vx += (targetVx - bike.vx) * accelAlpha;
    bike.vy += (targetVy - bike.vy) * accelAlpha;

    const minX = this.raceConfig.playerMinX ?? PLAYER_MIN_X;
    const maxX = this.raceConfig.playerMaxX ?? PLAYER_MAX_X;
    const minY = this.raceConfig.walkMinY ?? PLAYER_MIN_Y;
    const maxY = this.raceConfig.walkMaxY ?? PLAYER_MAX_Y;

    bike.x = clamp(bike.x + bike.vx * dtSec, minX, maxX);
    bike.y = clamp(bike.y + bike.vy * dtSec, minY, maxY);

    // 6. Z-axis gravity & landing (coupled with RAMP_LAUNCH_VZ=500, GRAVITY_Z=1000 -> 1.00s airTime!)
    if (bike.z > 0 || bike.vz > 0) {
      bike.z += bike.vz * dtSec;
      bike.vz -= GRAVITY_Z * dtSec;
      if (bike.z <= 0) {
        bike.z = 0;
        bike.vz = 0;
        if (bike.rampLaunched) {
          bike.rampLaunched = false;
          this.safeSfx('land_thud');
          this.spawnFx('dust_puff', bike.x, bike.y + 4, 0xffcf44, 0.95);
        } else {
          this.safeSfx('land_thud');
        }
      }
    }

    // 7. Smooth vertical banking tilt (+-7 deg) or jump wheelie (-14 deg)
    const targetBank = bike.z > 6 ? -14 : my * 7;
    bike.bankAngle += (targetBank - bike.bankAngle) * Math.min(1, 14 * dtSec);

    this.syncBikeVisualTransform(bike);
  }

  private syncBikeVisualTransform(bike: PlayerBike): void {
    // Wheels stay on the road; one pixel of rattle is enough to show speed.
    const rattle = bike.z === 0 && Math.floor(bike.rideAnimMs / 70) % 3 === 0 ? 1 : 0;
    bike.root.setPosition(Math.round(bike.x), Math.round(bike.y - bike.z - rattle));
    bike.root.setAngle(bike.bankAngle);
    bike.root.setDepth(bike.y + (bike.z > 10 ? 18 : 2));

    // Shadow shrinks cleanly with altitude z preserving shadowBaseScaleX/Y (no frame-1 bloat!)
    const shScale = clamp(1 - bike.z / 170, 0.36, 1);
    bike.shadow.setPosition(Math.round(bike.x), Math.round(bike.y + 6));
    bike.shadow.setScale(bike.shadowBaseScaleX * shScale, bike.shadowBaseScaleY * shScale);
    bike.shadow.setAlpha(0.75 * shScale);
    bike.shadow.setDepth(bike.y - 2);

    bike.locatorGlow.setPosition(Math.round(bike.x), Math.round(bike.y + 4));
    bike.locatorGlow.setScale(shScale);
    bike.locatorGlow.setDepth(bike.y - 1);

    // Thruster flame animation (dirty-checked setFillStyle to avoid per-frame Shape rebuild)
    const turboOn = bike.turboActiveMs > 0;
    const flicker = 0.8 + Math.random() * 0.45;
    bike.thrusterFlame.setScale(turboOn ? 1.85 * flicker : 0.95 * flicker, turboOn ? 1.35 : 0.85);
    const flameColor = turboOn ? 0xffcf44 : 0x48e0f0;
    if (bike.lastThrusterColor !== flameColor) {
      bike.lastThrusterColor = flameColor;
      bike.thrusterFlame.setFillStyle(flameColor, 0.92);
    }
    bike.turboAura.setVisible(turboOn);
    if (turboOn) {
      bike.turboAura.setAlpha(0.65 + 0.3 * Math.sin(bike.rideAnimMs * 0.04));
    }

    // Invulnerability blink (never invisible during Turbo Shield)
    if (bike.invulnMs > 0 && !turboOn) {
      bike.root.setAlpha(Math.floor(bike.invulnMs / 60) % 2 === 0 ? 0.35 : 1);
    } else {
      bike.root.setAlpha(1);
    }

    this.syncBikeFighterVisual(bike);
  }

  private performDriverSwap(bike: PlayerBike): void {
    const nextId = tryDriverSwap(bike);
    if (!nextId) return;
    bike.fireCooldownMs = 0;

    this.safeSfx('swap');
    this.spawnFx('swap_warp', bike.x, bike.y - bike.z - 16, FIGHTER_MAP[nextId].accentColor, 0.9);
    const pat = getRaceWeaponPattern(nextId);
    this.spawnPopup(pat.weaponName, bike.x, bike.y - bike.z - 42, pat.primaryColor);
    this.syncBikeFighterVisual(bike);

    if (this.swapBanterCooldownMs <= 0) {
      this.swapBanterCooldownMs = 6000;
      this.emitBanter(pickBanterPayload('hero_swap', nextId, nextId));
    }
  }

  private activateTurboRam(bike: PlayerBike): void {
    bike.turboCharge = 0;
    bike.turboActiveMs = RACE_TURBO_CONFIG.durationMs;
    bike.turboInvulnMs = RACE_TURBO_CONFIG.invulnMs;

    this.safeSfx('bike_turbo');
    this.addShake(2.2, 160);
    this.spawnFx('shock_ring', bike.x + 12, bike.y - bike.z - 10, 0x48e0f0, 0.9);
    this.spawnSparks(bike.x - 16, bike.y - bike.z - 10, 0xffcf44, 7);
    this.spawnPopup('TURBO RAM!', bike.x, bike.y - bike.z - 42, 0x48e0f0);
  }

  private firePlayerWeapon(bike: PlayerBike): void {
    const piPerf = false;
    if (piPerf && this.projectiles.length >= 24) return;

    const pattern = getRaceWeaponPattern(bike.fighterId);
    bike.fireCooldownMs = pattern.cooldownMs;

    const dmgMult = sessionStore.hasPhase('corvid_awakening')
      ? RACE_PHYSICS_CONFIG.corvidDamageMult
      : 1.0;
    const specs = buildRaceShotSpecs(pattern, 'right', dmgMult, 28);

    this.safeSfx(pattern.sfx);

    for (let i = 0; i < specs.length; i++) {
      const s = specs[i];
      const px = bike.x + s.offsetX;
      const py = bike.y + s.offsetY;
      const pz = bike.z;
      const visual = this.createPlayerProjectileVisual(px, py - pz - 12, s.shape, s.primaryColor, s.coreColor, s.angleRad);
      visual.setDepth(py + 14);

      this.projectiles.push({
        owner: 'player',
        playerIndex: bike.playerIndex,
        x: px,
        y: py,
        z: pz,
        vx: s.vx,
        vy: s.vy,
        damage: s.damage,
        piercing: s.piercing,
        radius: s.radiusPx,
        lifeMs: 1200,
        dead: false,
        hitIds: s.piercing ? this.acquireHitSet() : null,
        visual
      });
    }
  }

  private createPlayerProjectileVisual(
    x: number,
    screenY: number,
    shape: RaceProjectileShape,
    primaryColor: number,
    coreColor: number,
    angleRad: number
  ): Phaser.GameObjects.Container {
    const cont = this.add.container(x, screenY);
    cont.setRotation(angleRad);
    if (shape === 'star') {
      const outer = this.add.rectangle(0, 0, 11, 11, primaryColor).setAngle(45);
      const trail = this.add.rectangle(-8, 0, 12, 4, primaryColor, 0.55);
      const core = this.add.rectangle(0, 0, 5, 5, coreColor);
      cont.add([trail, outer, core]);
    } else if (shape === 'kunai') {
      const streak = this.add.rectangle(-10, 0, 18, 3, primaryColor, 0.65);
      const blade = this.add.triangle(4, 0, -8, -4, 10, 0, -8, 4, coreColor).setStrokeStyle(1, primaryColor);
      cont.add([streak, blade]);
    } else if (shape === 'lid') {
      const lid = this.add.ellipse(0, 0, 18, 9, primaryColor).setStrokeStyle(1, 0x14121a);
      const shine = this.add.ellipse(-2, -1, 9, 3, coreColor);
      cont.add([lid, shine]);
    } else {
      // Arin's Grump Fireball Spread
      const aura = this.add.circle(0, 0, 8, primaryColor, 0.78);
      const tail = this.add.triangle(-8, 0, -8, 0, 4, -5, 4, 5, primaryColor, 0.55);
      const core = this.add.circle(2, 0, 4, coreColor);
      cont.add([tail, aura, core]);
    }
    return cont;
  }

  private fireEnemyBolt(x: number, y: number, z: number, vx: number, vy: number, damage: number): void {
    const cont = this.add.container(x, y - z - 12).setDepth(y + 14);
    const rim = this.add.circle(0, 0, 7.5, 0x090514, 0.96);
    const outer = this.add.circle(0, 0, 5.5, 0xff4c4c, 0.95).setStrokeStyle(1, 0xffcf44, 0.9);
    const core = this.add.circle(0, 0, 3.5, 0xffffff, 1);
    cont.add([rim, outer, core]);

    this.projectiles.push({
      owner: 'enemy',
      playerIndex: 0,
      x,
      y,
      z,
      vx,
      vy,
      damage,
      piercing: false,
      radius: 7,
      lifeMs: 2800,
      dead: false,
      hitIds: null,
      visual: cont
    });
  }

  // ==================== OBSTACLES, RINGS, PICKUPS & ENEMIES ====================

  private updateObstacles(dtSec: number, dtMs: number): void {
    const moveDx = this.scrollSpeedPx * dtSec;

    for (let i = 0; i < this.obstacles.length; i++) {
      const ob = this.obstacles[i];
      if (ob.dead) continue;
      ob.x -= moveDx;

      if (ob.flashMs > 0) {
        ob.flashMs = Math.max(0, ob.flashMs - dtMs);
        if (ob.flashMs <= 0 && ob.sprite) {
          ob.sprite.clearTint();
          ob.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
        }
      }

      if (ob.visual instanceof Phaser.GameObjects.Container || ob.visual instanceof Phaser.GameObjects.Sprite) {
        ob.visual.x = Math.round(ob.x);
      }
      if (ob.shadow && 'x' in ob.shadow) {
        (ob.shadow as Phaser.GameObjects.Image).x = Math.round(ob.x);
      }
      if (ob.halo && 'x' in ob.halo) {
        (ob.halo as Phaser.GameObjects.Ellipse).x = Math.round(ob.x);
      }

      if (ob.x < DESPAWN_LEFT_X - ob.halfW) {
        this.destroyObstacle(ob);
        continue;
      }

      // Check interactions with living player bikes (generous ramp pad, shrunk damage hurtboxes!)
      const padX = ob.kind === 'boost_ramp' ? 18 : 12;
      const padY = ob.kind === 'boost_ramp' ? 10 : 6;
      for (let bi = 0; bi < this.bikes.length; bi++) {
        const bike = this.bikes[bi];
        if (bike.downWaiting) continue;
        const inX = Math.abs(bike.x - ob.x) <= ob.halfW + padX;
        const inY = Math.abs(bike.y - ob.y) <= ob.halfH + padY;
        if (!inX || !inY) continue;
        const pBit = 1 << bike.playerIndex;

        if (ob.kind === 'boost_ramp') {
          // Trigger Boost Ramp up to z < 48 whenever vz <= 0 (plus ground/early-hop z < 26)
          if ((bike.z < 26 || (bike.z < 48 && bike.vz <= 0)) && (ob.hitPlayerMask & pBit) === 0) {
            ob.hitPlayerMask |= pBit;
            bike.vz = RAMP_LAUNCH_VZ;
            bike.z = Math.max(bike.z, 4);
            bike.rampLaunched = true;
            bike.graceInvulnMs = Math.max(bike.graceInvulnMs, 950);
            this.safeSfx('ramp_jump');
            this.spawnFx('shock_ring', bike.x, bike.y - 6, 0xffcf44, 1.0);
            this.spawnPopup('BOOST LAUNCH!', bike.x, bike.y - 44, 0xffcf44);
          }
        } else if (ob.kind === 'rift_chasm') {
          if (
            bike.z < ob.heightZ &&
            bike.turboInvulnMs <= 0 &&
            bike.invulnMs <= 0 &&
            bike.graceInvulnMs <= 0 &&
            (ob.hitPlayerMask & pBit) === 0
          ) {
            ob.hitPlayerMask |= pBit;
            bike.vz = 260;
            this.damagePlayerBike(bike, 14);
            this.spawnPopup('RED TAPE!', bike.x, bike.y - 38, 0xe879f9);
          }
        } else if (ob.kind === 'rift_barrier') {
          if (bike.z >= ob.heightZ) {
            if (!bike.clearedBarriers.has(ob.id)) {
              bike.clearedBarriers.add(ob.id);
              this.awardScore(bike.playerIndex, 200, bike.x, bike.y - bike.z - 44);
              this.safeSfx('combo_cheer');
              this.spawnPopup('CLEAN JUMP! +200', bike.x, bike.y - bike.z - 42, 0x3be07e);
              this.registerComboHit(bike.playerIndex);
            }
          } else if (bike.turboActiveMs > 0 || bike.turboInvulnMs > 0) {
            if (!bike.clearedBarriers.has(ob.id)) {
              bike.clearedBarriers.add(ob.id);
              this.awardScore(bike.playerIndex, 150, bike.x, bike.y - 40);
              this.spawnPopup('TAPE CUT! +150', bike.x, bike.y - 40, 0x48e0f0);
              this.registerComboHit(bike.playerIndex);
            }
          } else if ((ob.hitPlayerMask & pBit) === 0) {
            ob.hitPlayerMask |= pBit;
            this.damagePlayerBike(bike, 16);
          }
        } else if (ob.kind === 'roadblock') {
          if (bike.z >= ob.heightZ) continue;
          if (bike.turboActiveMs > 0) {
            // Turbo Ram Shield smashes concrete roadblocks for RAM KILL! +400
            this.safeSfx('crate_break');
            this.safeSfx('hit_heavy');
            this.spawnFx('hit_heavy', ob.x, ob.y - 16, 0xffcf44, 1.1);
            this.spawnSparks(ob.x, ob.y - 16, 0xffcf44, 7);
            this.awardScore(bike.playerIndex, RACE_TURBO_CONFIG.ramKillBonus, ob.x, ob.y - 44);
            this.spawnPopup('RAM KILL! +400', ob.x, ob.y - 42, 0xffcf44);
            this.registerComboHit(bike.playerIndex);
            this.addShake(2.6, 110);
            this.destroyObstacle(ob);
            break;
          } else if ((ob.hitPlayerMask & pBit) === 0) {
            ob.hitPlayerMask |= pBit;
            this.damagePlayerBike(bike, 14);
          }
        }
      }
    }

    compactInPlace(this.obstacles, isNotDead);
  }

  private destroyObstacle(ob: RaceObstacle): void {
    if (ob.dead) return;
    ob.dead = true;
    ob.visual.destroy();
    ob.shadow?.destroy();
    ob.halo?.destroy();
  }

  private updateStarRings(dtSec: number, dtMs: number): void {
    const moveDx = this.scrollSpeedPx * dtSec;
    const magnetPull = Math.min(1, 8.5 * dtSec);

    for (let i = 0; i < this.starRings.length; i++) {
      const r = this.starRings[i];
      if (r.dead) continue;
      r.x -= moveDx;
      r.animMs += dtMs;

      // Gentle 52px arcade magnet glide toward nearest living player bike
      let magnetBike: PlayerBike | null = null;
      let bestDist = MAGNET_RADIUS_PX;
      for (let bi = 0; bi < this.bikes.length; bi++) {
        const bk = this.bikes[bi];
        if (bk.downWaiting) continue;
        if (Math.abs(bk.z - r.z) > 56) continue;
        const d = Math.hypot(bk.x - r.x, bk.y - r.y);
        if (d <= bestDist) {
          bestDist = d;
          magnetBike = bk;
        }
      }
      if (magnetBike) {
        r.x += (magnetBike.x - r.x) * magnetPull;
        r.y += (magnetBike.y - r.y) * magnetPull;
        r.z += (magnetBike.z - r.z) * magnetPull;
      }

      if (r.sprite && this.hasRaceHazards) {
        r.sprite.setFrame(Math.floor(r.animMs / 120) % 2 === 0 ? 3 : 4);
        r.sprite.setPosition(Math.round(r.x), Math.round(r.y - r.z - 12));
      } else if (r.visual instanceof Phaser.GameObjects.Container) {
        r.visual.setPosition(Math.round(r.x), Math.round(r.y - r.z - 12));
        r.visual.setScale(0.85 + 0.15 * Math.sin(r.animMs * 0.014), 1);
      }
      r.shadow.setPosition(Math.round(r.x), Math.round(r.y + 6));

      if (r.x < DESPAWN_LEFT_X) {
        r.dead = true;
        r.visual.destroy();
        r.shadow.destroy();
        continue;
      }

      for (let bi = 0; bi < this.bikes.length; bi++) {
        const bike = this.bikes[bi];
        if (bike.downWaiting) continue;
        const dx = Math.abs(bike.x - r.x);
        const dy = Math.abs(bike.y - r.y);
        const dz = Math.abs(bike.z - r.z);
        if (dx <= 34 && dy <= 34 && dz <= 46) {
          r.collected = true;
          r.dead = true;
          r.visual.destroy();
          r.shadow.destroy();

          this.ringsCollected += 1;
          const streak = (this.arcRingStreaks.get(r.arcId) ?? 0) + 1;
          this.arcRingStreaks.set(r.arcId, streak);
          const pts = Math.min(500, 200 + streak * 100); // +300 / +400 / +500!

          this.awardScore(bike.playerIndex, pts, r.x, r.y - r.z - 28);
          this.safeSfx(streak >= 3 ? 'combo_rank' : 'pickup_score');
          this.spawnFx('star_burst', r.x, r.y - r.z - 12, 0xffcf44, 0.72);
          this.spawnPopup(`COIN +${pts}`, r.x, r.y - r.z - 32, 0xffcf44);
          this.registerComboHit(bike.playerIndex);
          break;
        }
      }
    }

    compactInPlace(this.starRings, isNotDead);
  }

  private updatePickups(dtSec: number, dtMs: number): void {
    const moveDx = PICKUP_SPEED_PX * dtSec;
    const magnetPull = Math.min(1, 8.5 * dtSec);

    for (let i = 0; i < this.pickups.length; i++) {
      const pk = this.pickups[i];
      if (pk.dead) continue;
      pk.x -= moveDx;
      pk.bobPhase += dtMs * 0.008;

      // Gentle 52px arcade magnet glide toward nearest living player bike
      let magnetBike: PlayerBike | null = null;
      let bestDist = MAGNET_RADIUS_PX;
      for (let bi = 0; bi < this.bikes.length; bi++) {
        const bk = this.bikes[bi];
        if (bk.downWaiting || bk.z >= 56) continue;
        const d = Math.hypot(bk.x - pk.x, bk.y - pk.y);
        if (d <= bestDist) {
          bestDist = d;
          magnetBike = bk;
        }
      }
      if (magnetBike) {
        pk.x += (magnetBike.x - pk.x) * magnetPull;
        pk.y += (magnetBike.y - pk.y) * magnetPull;
      }

      pk.container.setPosition(Math.round(pk.x), Math.round(pk.y - 12 + Math.sin(pk.bobPhase) * 4));
      pk.shadow.setPosition(Math.round(pk.x), Math.round(pk.y + 6));

      if (pk.x < DESPAWN_LEFT_X) {
        pk.dead = true;
        pk.container.destroy(true);
        pk.shadow.destroy();
        continue;
      }

      for (let bi = 0; bi < this.bikes.length; bi++) {
        const bike = this.bikes[bi];
        if (bike.downWaiting) continue;
        if (Math.abs(bike.x - pk.x) <= 36 && Math.abs(bike.y - pk.y) <= 34 && bike.z < 48) {
          pk.dead = true;
          pk.container.destroy(true);
          pk.shadow.destroy();

          if (pk.kind === 'irnbru') {
            const member = sessionStore.getMember(bike.playerIndex, bike.fighterId);
            const heal = 45;
            member.hp = Math.min(member.maxHp, member.hp + heal);
            member.pendingRegen = Math.max(0, member.pendingRegen - heal);
            this.safeSfx('pickup_food');
            this.spawnFx('star_burst', bike.x, bike.y - 20, 0x3be07e, 0.85);
            this.spawnPopup(`IRN-BRU! +${heal} HP`, bike.x, bike.y - 44, 0x3be07e);
          } else {
            this.awardScore(bike.playerIndex, 500, bike.x, bike.y - 44);
            this.safeSfx('pickup_score');
            this.spawnFx('star_burst', bike.x, bike.y - 20, 0xffcf44, 0.8);
            this.spawnPopup('CASSETTE! +500', bike.x, bike.y - 44, 0xffcf44);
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
          if (!this.hasRaceHazards && en.kind === 'rival_biker') {
            en.sprite.setTint(0xe879f9);
          }
        }
      }

      if (en.kind === 'rival_biker') {
        en.x += en.vx * dtSec;
        en.weavePhase += en.weaveSpeed * dtSec;
        en.y = clamp(en.baseY + Math.sin(en.weavePhase) * en.weaveAmp, PLAYER_MIN_Y + 4, PLAYER_MAX_Y - 4);
        if (!en.hasFired && en.x <= 420) {
          if (en.fireTimerMs > 0) {
            en.fireTimerMs -= dtMs;
          } else if (en.chargeMs > 0) {
            en.chargeMs -= dtMs;
            if (en.lockGlint) {
              en.lockGlint.setVisible(Math.floor(en.animMs / 60) % 2 === 0);
              en.lockGlint.setPosition(Math.round(en.x - 20), Math.round(en.y - 12));
              en.lockGlint.setDepth(en.y + 15);
            }
          } else {
            en.hasFired = true;
            en.lockGlint?.setVisible(false);
            this.safeSfx('rift_laser');
            this.fireEnemyBolt(en.x - 20, en.y, 4, -215, 0, 12);
          }
        }
      } else if (en.kind === 'rift_drone') {
        if (en.state === 'enter') {
          en.x += en.vx * dtSec;
          if (en.x <= 405) {
            en.x = 405;
            en.state = 'engage';
            en.chargeMs = 850;
          }
        } else if (en.state === 'engage') {
          en.weavePhase += en.weaveSpeed * dtSec;
          en.y = clamp(en.baseY + Math.sin(en.weavePhase) * en.weaveAmp, PLAYER_MIN_Y, PLAYER_MAX_Y);
          en.chargeMs -= dtMs;
          if (en.lockGlint) {
            en.lockGlint.setVisible(Math.floor(en.animMs / 65) % 2 === 0);
            en.lockGlint.setPosition(Math.round(en.x - 14), Math.round(en.y - en.z - 10));
          }
          if (en.sprite && this.hasRaceHazards) {
            en.sprite.setFrame(en.chargeMs < 400 ? 8 : 7);
          }
          if (en.chargeMs <= 0) {
            en.lockGlint?.setVisible(false);
            const target = pickLivingPlayer(this.bikes, this.targetCursor);
            const dx = (target ? target.x : 110) - en.x;
            const dy = (target ? target.y : en.y) - en.y;
            const dist = Math.max(1, Math.hypot(dx, dy));
            const speed = 215;
            this.safeSfx('rift_laser');
            this.fireEnemyBolt(en.x - 16, en.y, 12, (dx / dist) * speed, (dy / dist) * speed, 13);
            en.state = 'retreat';
            en.vx = -220;
          }
        } else {
          en.x += en.vx * dtSec;
        }
      } else if (en.kind === 'rift_mine') {
        en.x += en.vx * dtSec;
        en.y += (en.baseY - en.y) * Math.min(1, 5.5 * dtSec);
        if (en.z > 0) {
          en.z = Math.max(0, en.z - 80 * dtSec);
        }
      }

      // Sync visuals
      if (en.visual instanceof Phaser.GameObjects.Sprite || en.visual instanceof Phaser.GameObjects.Container) {
        const yOff = en.kind === 'rival_biker' ? 4 : -en.z - 4;
        en.visual.setPosition(Math.round(en.x), Math.round(en.y + yOff));
        en.visual.setDepth(en.y + (en.z > 10 ? 10 : 0));
      }
      if (en.shadow && 'setPosition' in en.shadow) {
        (en.shadow as Phaser.GameObjects.Image).setPosition(Math.round(en.x), Math.round(en.y + 6));
        (en.shadow as Phaser.GameObjects.Image).setDepth(en.y - 2);
      }
      if (en.halo && 'setPosition' in en.halo) {
        (en.halo as Phaser.GameObjects.Ellipse).setPosition(Math.round(en.x), Math.round(en.y + 5));
        (en.halo as Phaser.GameObjects.Ellipse).setDepth(en.y - 1);
      }

      if (en.x < DESPAWN_LEFT_X) {
        this.destroyEnemy(en);
        continue;
      }

      // Contact collision against player bikes (generous Turbo Ram prow, forgiving damage hurtbox!)
      for (let bi = 0; bi < this.bikes.length; bi++) {
        const bike = this.bikes[bi];
        if (bike.downWaiting) continue;
        const dx = Math.abs(bike.x - en.x);
        const dy = Math.abs(bike.y - en.y);
        const dz = Math.abs(bike.z - en.z);
        const hitDx = bike.turboActiveMs > 0 ? 30 : 22;
        const hitDy = bike.turboActiveMs > 0 ? 18 : 14;
        if (dx <= hitDx && dy <= hitDy && dz <= 32) {
          if (bike.turboActiveMs > 0) {
            this.killEnemy(en, bike.playerIndex, true);
            break;
          } else {
            this.damagePlayerBike(bike, en.kind === 'rift_mine' ? 15 : 14);
            if (en.kind === 'rift_mine') {
              this.safeSfx('explosion');
              this.spawnFx('hit_heavy', en.x, en.y - 12, 0xe879f9, 0.95);
              this.destroyEnemy(en);
              break;
            }
          }
        }
      }
    }

    compactInPlace(this.enemies, isNotDead);
  }

  private damageEnemy(en: RaceEnemy, dmg: number, playerIndex: 0 | 1): void {
    en.hp -= dmg;
    en.flashMs = 80;
    if (en.sprite) {
      en.sprite.setTint(0xffffff);
      en.sprite.setTintMode(Phaser.TintModes.FILL);
    }
    if (true) {
      this.damageBatcher.add(en.id, dmg, en.x, en.y - en.z - 28, 0xffffff, this.onFlushDamageNumber);
    }
    this.registerComboHit(playerIndex);

    if (!(this.boss && !this.boss.defeated && !this.boss.escaped)) {
      const label =
        en.kind === 'rival_biker'
          ? Number(en.sprite?.frame.name) === BUS_FRAME ? 'RED BUS' : 'COURIER'
          : en.kind === 'rift_drone'
            ? 'FORM DRONE'
            : 'TAPE MINE';
      this.hudBuilder.setEnemy(label, Math.max(0, en.hp), en.maxHp, 1, false);
      this.lastHudEnemyTimerMs = 2600;
    }

    if (en.hp <= 0) {
      this.damageBatcher.flushTarget(en.id, this.onFlushDamageNumber);
      this.killEnemy(en, playerIndex, false);
    } else {
      this.safeSfx('hit_light');
      this.spawnSparks(en.x - 6, en.y - en.z - 12, 0xffcf44, 3);
    }
  }

  private killEnemy(en: RaceEnemy, playerIndex: 0 | 1, viaRam: boolean): void {
    const pts = viaRam ? RACE_TURBO_CONFIG.ramKillBonus : en.scoreValue;
    this.awardScore(playerIndex, pts, en.x, en.y - en.z - 36);
    this.safeSfx(viaRam ? 'hit_heavy' : 'explosion');
    this.spawnFx('hit_heavy', en.x, en.y - en.z - 14, viaRam ? 0x48e0f0 : 0xffcf44, 1.0);
    this.spawnSparks(en.x, en.y - en.z - 14, viaRam ? 0x48e0f0 : 0xffcf44, 7);

    if (viaRam) {
      this.spawnPopup(`RAM KILL! +${pts}`, en.x, en.y - en.z - 42, 0xffcf44);
      this.addShake(2.6, 110);
      this.registerComboHit(playerIndex);
    } else {
      this.spawnPopup(`+${pts}`, en.x, en.y - en.z - 34, 0xffe066);
    }

    // Rival Spell-Bikers have 25% chance to drop Irn-Bru or Cassette!
    if (en.kind === 'rival_biker' && Math.random() < 0.25) {
      const dropKind = Math.random() < 0.55 ? 'irnbru' : 'cassette';
      this.spawnPickup(dropKind, en.x, en.y);
    }

    this.destroyEnemy(en);
  }

  private destroyEnemy(en: RaceEnemy): void {
    if (en.dead) return;
    en.dead = true;
    en.visual.destroy();
    en.shadow?.destroy();
    en.halo?.destroy();
    en.lockGlint?.destroy();
  }

  // ==================== PROJECTILES ====================

  private destroyProjectile(pr: RaceProjectile): void {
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
        pr.visual.setPosition(Math.round(pr.x), Math.round(pr.y - pr.z - 12));
        pr.visual.setDepth(pr.y + 14);
      }

      if (
        pr.lifeMs <= 0 ||
        pr.x < DESPAWN_LEFT_X ||
        pr.x > DESPAWN_RIGHT_X ||
        pr.y < 180 ||
        pr.y > 364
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

  private resolvePlayerProjectileHits(pr: RaceProjectile): void {
    // 1. The Kraken: the head is wide and hangs to the left of the neck
    const b = this.boss;
    if (b && b.active && !b.defeated && !b.escaped && !(pr.hitIds && pr.hitIds.has(-999))) {
      if (pr.x >= b.x - 62 && pr.x <= b.x + 50 && Math.abs(pr.y - b.y) <= 38) {
        pr.hitIds?.add(-999);
        b.hp = Math.max(0, b.hp - pr.damage);
        b.flashMs = 70;
        b.sprite.setTint(0xffffff);
        b.sprite.setTintMode(Phaser.TintModes.FILL);
        this.safeSfx('hit_light');
        this.spawnSparks(pr.x, pr.y - pr.z - 12, 0xffcf44, 3);
        if (true) {
          this.damageBatcher.add(-999, pr.damage, pr.x, pr.y - 36, 0xffe066, this.onFlushDamageNumber);
        }
        this.registerComboHit(pr.playerIndex);
        if (b.hp <= 0) {
          this.damageBatcher.flushTarget(-999, this.onFlushDamageNumber);
          this.defeatKrakenBoss(pr.playerIndex);
        }
        if (!pr.piercing) {
          this.destroyProjectile(pr);
          return;
        }
      }
    }

    // 2. Rival Bikers, Rift Drones, Shootable Rift Mines
    for (let i = 0; i < this.enemies.length; i++) {
      const en = this.enemies[i];
      if (en.dead || (pr.hitIds && pr.hitIds.has(en.id))) continue;
      if (Math.abs(pr.x - en.x) <= 26 + pr.radius && Math.abs(pr.y - en.y) <= 22 + pr.radius) {
        pr.hitIds?.add(en.id);
        this.damageEnemy(en, pr.damage, pr.playerIndex);
        if (!pr.piercing) {
          this.destroyProjectile(pr);
          return;
        }
      }
    }

    // 3. Destructible Concrete Roadblocks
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
          this.spawnFx('hit_light', ob.x, ob.y - 12, 0xffcf44, 0.9);
          this.spawnSparks(ob.x, ob.y - 12, 0xdbe2f4, 5);
          this.awardScore(pr.playerIndex, ob.scoreValue, ob.x, ob.y - 34);
          this.spawnPopup(`+${ob.scoreValue}`, ob.x, ob.y - 34, 0xffe066);
          this.registerComboHit(pr.playerIndex);
          this.destroyObstacle(ob);
        } else {
          this.safeSfx('hit_light');
          this.spawnSparks(pr.x, pr.y - 12, 0xdbe2f4, 2);
        }
        if (!pr.piercing) {
          this.destroyProjectile(pr);
          return;
        }
      }
    }
  }

  private resolveEnemyProjectileHits(pr: RaceProjectile): void {
    for (let i = 0; i < this.bikes.length; i++) {
      const bike = this.bikes[i];
      if (bike.downWaiting) continue;
      if (Math.abs(pr.x - bike.x) <= 16 && Math.abs(pr.y - bike.y) <= 12 && Math.abs(pr.z - bike.z) <= 28) {
        this.destroyProjectile(pr);
        if (bike.turboInvulnMs <= 0 && bike.invulnMs <= 0 && bike.graceInvulnMs <= 0) {
          this.damagePlayerBike(bike, pr.damage);
        } else {
          this.spawnSparks(pr.x, pr.y - 12, 0x48e0f0, 4);
        }
        return;
      }
    }
  }

  // ==================== DAMAGE, LIVES, CONTINUE & GAME OVER ====================

  private damagePlayerBike(bike: PlayerBike, dmg: number): void {
    if (bike.invulnMs > 0 || bike.graceInvulnMs > 0 || bike.turboInvulnMs > 0 || bike.downWaiting) return;

    this.safeSfx('hit_heavy');
    this.spawnFx('hit_heavy', bike.x, bike.y - bike.z - 16, 0xff4c4c, 0.9);
    this.spawnSparks(bike.x, bike.y - bike.z - 16, 0xff4c4c, 6);
    this.addShake(2.8, 150);

    const outcome = applyRacePlayerDamage(bike, dmg, this.bikes);
    if (outcome === 'auto_tag') {
      this.safeSfx('swap');
      this.spawnFx('swap_warp', bike.x, bike.y - 16, FIGHTER_MAP[bike.fighterId].accentColor, 0.95);
      this.spawnPopup('AUTO TAG IN!', bike.x, bike.y - 44, 0xffcf44);
      this.syncBikeFighterVisual(bike);
    } else if (outcome === 'next_life') {
      this.safeSfx('swap');
      this.spawnFx('swap_warp', bike.x, bike.y - 16, 0x3be07e, 1.05);
      this.spawnPopup('NEXT LIFE!', bike.x, bike.y - 46, 0x3be07e);
      this.syncBikeFighterVisual(bike);
    } else if (outcome === 'player_down' || outcome === 'all_down') {
      bike.root.setVisible(false);
      bike.shadow.setVisible(false);
      bike.locatorGlow.setVisible(false);
      this.safeSfx('ko_groan');
      if (outcome === 'all_down') {
        this.combatIntensity = 0;
        this.continueCtrl.open();
      } else {
        this.spawnPopup(`P${bike.playerIndex + 1} ${playerGlyph('attack', bike.playerIndex)}: REJOIN`, bike.x, bike.y - 44, 0xff4c4c);
      }
    }
  }

  private updateContinueOverlay(dtMs: number): void {
    const isCoop = this.bikes.length > 1;
    const inp1 = this.inputMgr.poll(0, isCoop, this.time.now);
    const inp2 = isCoop ? this.inputMgr.poll(1, true, this.time.now) : null;

    const result = this.continueCtrl.update(dtMs, inp1, inp2, this.stageDef);
    if (result === 'continue') {
      for (let i = 0; i < this.bikes.length; i++) {
        const bk = this.bikes[i];
        sessionStore.continuePlayer(bk.playerIndex);
        bk.downWaiting = false;
        bk.fighterId = sessionStore.state.players[bk.playerIndex].activeFighter;
        bk.invulnMs = RACE_PHYSICS_CONFIG.respawnInvulnMs;
        bk.turboCharge = 1.0;
        bk.root.setVisible(true);
        bk.shadow.setVisible(true);
        bk.locatorGlow.setVisible(true);
        this.syncBikeVisualTransform(bk);
      }
      this.playRaceMusic();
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
      const bk = this.bikes[playerIndex] ?? this.bikes[0];
      this.awardScore(playerIndex, this.comboCount * 80, bk ? bk.x : CENTER_X, bk ? bk.y - 54 : 210);
    }
    if (!this.highComboBanterFired && (this.comboCount === 10 || this.comboCount === 16)) {
      this.highComboBanterFired = true;
      const heroId = this.bikes[playerIndex]?.fighterId ?? 'danny';
      this.emitBanter(pickBanterPayload('high_combo', undefined, heroId));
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

    // Crisp fallback burst ring if fx sheet missing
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
        .rectangle(Math.round(x), Math.round(y), 4, 2, color)
        .setDepth(STAGE_DEPTHS.POPUP - 1);
      this.sparks.push({
        rect,
        vx: Math.cos(ang) * spd - 90,
        vy: Math.sin(ang) * spd,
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
    const cx = clamp(Math.round(x), 54, GAME_WIDTH - 54);
    const cy = clamp(Math.round(y), 68, GAME_HEIGHT - 24);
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
    const card = this.add.container(CENTER_X - 24, 126).setDepth(STAGE_DEPTHS.BANNER).setAlpha(0);
    const plate = this.add.rectangle(0, 0, 354, 46, 0x070914, 0.88).setStrokeStyle(1, 0x48e0f0);
    const title = this.add
      .bitmapText(0, -10, FONT_MED, `${this.stageDef.stageNumber}: ${this.stageDef.title}`, 12)
      .setOrigin(0.5)
      .setTint(0xffcf44);
    const sub = this.add
      .bitmapText(0, 10, FONT_SMALL, this.stageDef.subtitle, 8)
      .setOrigin(0.5)
      .setTint(0x48e0f0);
    card.add([plate, title, sub]);

    this.trackTween({
      targets: card,
      x: CENTER_X,
      alpha: 1,
      duration: 240,
      ease: 'Quad.easeOut',
      onComplete: () => {
        this.trackTimer(1500, () => {
          if (!card.active) return;
          this.trackTween({
            targets: card,
            x: CENTER_X + 24,
            alpha: 0,
            duration: 240,
            ease: 'Quad.easeIn',
            onComplete: () => card.destroy()
          });
        });
      }
    });
  }

  private emitHudSnapshot(): void {
    const p1 = this.bikes[0];
    const p2 = this.bikes[1];
    let banterDim = false;
    for (let i = 0; i < this.bikes.length; i++) {
      const b = this.bikes[i];
      if (!b.downWaiting && b.x > 246 && b.y > 292) {
        banterDim = true;
        break;
      }
    }

    const snap = this.hudBuilder.build(
      this.stageDef.stageNumber,
      Math.max(0, Math.ceil(this.escapeClearSec - this.raceTimeSec)),
      this.raceTimeSec >= 2.05 && this.raceTimeSec < 3.6 && !this.startAtBoss,
      this.bossBanner,
      this.bossTagline,
      this.bossHudKey,
      p1,
      p2,
      this.comboCount,
      this.comboTimerMs,
      this.raceTimeSec / this.escapeClearSec,
      this.displayedSpeedKmh,
      this.ringsCollected,
      this.bossPhaseActive,
      banterDim
    );
    this.events.emit('hud:update', snap);
  }

  private nearestLaneIndex(y: number): number {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < this.laneYs.length; i++) {
      const d = Math.abs(this.laneYs[i] - y);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }
}
