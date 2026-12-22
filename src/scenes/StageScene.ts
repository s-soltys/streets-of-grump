import type { ActorReport, SceneReport } from '../feedback/gameState';
import { emitParticle } from '../systems/CombatParticles';
import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import {
  CENTER_X,
  CENTER_Y,
  FONT_MED,
  FONT_SMALL,
  GAME_HEIGHT,
  GAME_VERSION_LABEL,
  GAME_WIDTH,
  STAGE_DEPTHS
} from '../config/display';
import { pickBanterPayload, type BanterTrigger } from '../data/banter';
import { FIGHTER_MAP } from '../data/characters';
import { ENEMY_DEFS } from '../data/enemies';
import { ALL_WEAPON_IDS } from '../data/items';
import { ENEMY_SHOTS } from '../data/enemyShots';
import { getStageDef, WORLDS } from '../data/worlds';
import { ENEMY_BRAINS } from '../systems/EnemyBrains';
import { BikerEnemy } from '../entities/BikerEnemy';
import { EnemyEntity, type EnemyCallbacks } from '../entities/Enemy';
import { FighterEntity } from '../entities/Fighter';
import { PickupEntity } from '../entities/Pickup';
import { ProjectileEntity } from '../entities/Projectile';
import { PropEntity } from '../entities/Prop';
import { SeagullEntity } from '../entities/SeagullEntity';
import { BrawlerHud } from '../systems/BrawlerHud';
import { StagePopups } from '../systems/StagePopups';
import { BossEventDirector } from '../systems/BossEventDirector';
import { CameraDirector } from '../systems/CameraDirector';
import { CombatSystem } from '../systems/CombatSystem';
import { FighterController } from '../systems/FighterController';
import { playerGlyph, formatPromptGlyph, gamepadToast, onControlsChange } from '../systems/GamepadToast';
import { InputManager } from '../systems/InputManager';
import { sessionStore } from '../systems/SessionStore';
import { applyRetroCameraFilters, playStageWipeIn } from '../systems/CameraEffects';
import { isSceneTransitioning, transitionToScene } from '../systems/SceneTransition';
import { settingsStore } from '../systems/SettingsStore';
import { StageParallaxRenderer } from '../systems/StageParallaxRenderer';
import { QUICK_SPECIAL_COST, SUPER_METER_MAX, SuperMeterSystem, type SuperGainKind } from '../systems/SuperMeterSystem';
import { TeamAssistSystem } from '../systems/TeamAssistSystem';
import type {
  BikerSpawn,
  FighterId,
  HudInitData,
  ItemType,
  PauseSceneData,
  StageDef,
  StageInitData,
  StageMood,
  WaveDef,
  WaveEnemySpawn,
  WeaponType
} from '../types/game';

interface PacedStageLayout {
  length: number;
  waves: WaveDef[];
  props: StageDef['props'];
  pickups: StageDef['pickups'];
}

function resolvePacedStageLayout(stageDef: StageDef): PacedStageLayout {
  if (stageDef.waves.length === 0) {
    return {
      length: stageDef.length,
      waves: stageDef.waves,
      props: stageDef.props,
      pickups: stageDef.pickups
    };
  }
  // Productized P18: tight_street pacing
  const gapKeep = 0.4;
  const targetArenaW = 560;
  const startTriggerLead = 430;
  const endTail = 120;

  const mapAnchors: Array<{ src: number; dst: number }> = [{ src: 0, dst: 0 }];
  const waves: WaveDef[] = [];
  let cursor = startTriggerLead - 140;

  for (let i = 0; i < stageDef.waves.length; i++) {
    const w = stageDef.waves[i];
    if (i > 0) {
      const prev = stageDef.waves[i - 1];
      const rawGap = Math.max(0, w.lockMinX - prev.lockMaxX);
      cursor += Math.round(rawGap * gapKeep) + 80;
    }
    const lockMinX = Math.max(220, cursor);
    const rawW = Math.max(480, w.lockMaxX - w.lockMinX);
    const arenaW = Math.min(rawW, targetArenaW);
    const lockMaxX = lockMinX + arenaW;
    const triggerX = lockMinX + 140;
    waves.push({ ...w, triggerX, lockMinX, lockMaxX });
    mapAnchors.push({ src: w.lockMinX, dst: lockMinX });
    mapAnchors.push({ src: w.lockMaxX, dst: lockMaxX });
    cursor = lockMaxX;
  }

  const length = cursor + endTail;
  mapAnchors.push({ src: stageDef.length, dst: length });

  const remapX = (x: number): number => {
    for (let i = 0; i < mapAnchors.length - 1; i++) {
      const a = mapAnchors[i];
      const b = mapAnchors[i + 1];
      if (x <= b.src || i === mapAnchors.length - 2) {
        const span = Math.max(1, b.src - a.src);
        const t = Math.max(0, Math.min(1, (x - a.src) / span));
        return Math.round(a.dst + (b.dst - a.dst) * t);
      }
    }
    return x;
  };

  return {
    length,
    waves,
    props: stageDef.props.map((p) => ({ ...p, x: remapX(p.x) })),
    pickups: stageDef.pickups.map((pk) => ({ ...pk, x: remapX(pk.x) }))
  };
}

/** Wet floors mirror whoever stands on them. */
const REFLECTION_TINT: Partial<Record<StageMood, number>> = {
  rain: 0x7cc8ff,
  drizzle: 0x9fc4e8,
  club: 0xf0abfc,
  subway: 0xa5b4fc,
  storm: 0xc4b5fd
};

const VALID_HERO_IDS = new Set<string>(['danny', 'brian', 'arin']);
const VALID_WEAPON_TYPES = new Set<string>(ALL_WEAPON_IDS);

function parseValidHero(raw: unknown): FighterId | null {
  return typeof raw === 'string' && VALID_HERO_IDS.has(raw) ? (raw as FighterId) : null;
}

function parseValidWeapon(raw: unknown): WeaponType | null {
  return typeof raw === 'string' && VALID_WEAPON_TYPES.has(raw) ? (raw as WeaponType) : null;
}

function getComboRank(count: number): { label: string; tier: number } {
  if (count >= 20) return { label: 'SEXBANG!!', tier: 6 };
  if (count >= 16) return { label: 'GRUMP GOD!', tier: 5 };
  if (count >= 12) return { label: 'OUTRAGEOUS!', tier: 4 };
  if (count >= 8) return { label: "ROCKIN'!", tier: 3 };
  if (count >= 5) return { label: 'COOL!', tier: 2 };
  if (count >= 2) return { label: 'NICE', tier: 1 };
  return { label: '', tier: 0 };
}

function compactInPlace<T>(arr: T[], keep: (item: T) => boolean): void {
  let write = 0;
  for (let i = 0; i < arr.length; i++) {
    if (keep(arr[i])) {
      arr[write++] = arr[i];
    }
  }
  arr.length = write;
}

const keepAliveBiker = (b: BikerEnemy): boolean => !b.dead;
const keepAliveEnemy = (e: EnemyEntity): boolean => !e.dead;
const keepUncollectedPickup = (pk: PickupEntity): boolean => !pk.collected;
const keepActiveProjectile = (p: ProjectileEntity): boolean => p.active;
const compareEligible = (a: { dist: number }, b: { dist: number }): number => a.dist - b.dist;

export class StageScene extends Phaser.Scene {
  private stageDef!: StageDef;
  private inputMgr!: InputManager;
  private combat!: CombatSystem;
  private cameraDirector!: CameraDirector;
  private parallax!: StageParallaxRenderer;
  private fgTileRef: Phaser.GameObjects.TileSprite | null = null;
  private superMeter!: SuperMeterSystem;
  private teamAssist!: TeamAssistSystem;
  private bossDirector!: BossEventDirector;
  private fighterCtrl!: FighterController;

  private fighters: FighterEntity[] = [];
  private enemies: EnemyEntity[] = [];
  private bikers: BikerEnemy[] = [];
  private props: PropEntity[] = [];
  private pickups: PickupEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private readonly noSuperMeterProjectiles = new WeakSet<ProjectileEntity>();
  private readonly lightArmorProjectiles = new WeakSet<ProjectileEntity>();
  private seagull: SeagullEntity | null = null;
  private seagullTimerMs = 0;
  private seagullCooldownMs = 4500;
  private lastHitEnemy: EnemyEntity | null = null;

  private hitstopMs = 0;
  private readonly hitstopVictims: EnemyEntity[] = [];
  private shakeTimerMs = 0;
  private shakeDurationMs = 0;
  private shakeIntensity = 0;
  private hitZoomTween: Phaser.Tweens.Tween | null = null;
  private lastHitZoomAtMs = -9999;
  private timeLeft = 99;
  private timeAccum = 0;
  private startAtBoss = false;
  /** Wave a boss start jumps to. */
  private bossWaveIndex = 0;
  private sandboxHero: FighterId | null = null;
  private sandboxWeapon: WeaponType | null = null;
  private demoHpPct: number | null = null;
  private demoRegenPct: number | null = null;
  private pacedLayout!: PacedStageLayout;
  private floorReflections = new Map<object, Phaser.GameObjects.Sprite>();
  private easedFacingLeadX = 0;

  // Live Boss & Final-Enemy Defeat Sequence state machine (fixes #166 instant-freeze!)
  private defeatDramaMode: 'none' | 'normal_final' | 'boss_final' | 'victory_hold' = 'none';
  private defeatDramaElapsedMs = 0;
  private victoryHoldMs = 0;
  private evadeSlowMoMs = 0;
  private superSlowMoMs = 0;
  private superSlowMoOwner: 0 | 1 | null = null;
  private victoryFlourishTriggered = false;
  private stageTempObjs: Phaser.GameObjects.GameObject[] = [];
  private cameraKickX = 0;
  private cameraKickMs = 0;
  private waveEnemiesSpawned = 0;
  private waveBikersSpawned = 0;

  private comboCount = 0;
  private comboTimerMs = 0;
  private comboLastTier = 0;
  private comboLastPlayer: 0 | 1 = 0;
  private highComboBanterMilestone = 0;
  private needStarPulseMs: [number, number] = [0, 0];
  private coneEasterEggAwarded = false;

  private pauseGuardMs = 0;
  private continueMode = false;
  private continueSeconds = 10;
  private continueAccum = 0;
  private continueOverlay!: Phaser.GameObjects.Container;
  private continueNumText!: Phaser.GameObjects.BitmapText;
  private playerMarkers: Phaser.GameObjects.Container[] = [];
  private playerDownWaiting: [boolean, boolean] = [false, false];

  private stageStartBanterTimer: Phaser.Time.TimerEvent | null = null;
  private tipDelayTimer: Phaser.Time.TimerEvent | null = null;
  private tipContainer: Phaser.GameObjects.Container | null = null;
  private tipText: Phaser.GameObjects.BitmapText | null = null;
  private tipTimer: Phaser.Time.TimerEvent | null = null;
  private activeTipBeat: 0 | 1 | 2 = 0;
  private w1Beat2Shown = false;

  private popups!: StagePopups;

  // Reusable zero-GC hot-loop buffers, and hoisted callbacks
  private readonly eligiblePool: { e: EnemyEntity; dist: number }[] = [];
  private readonly eligibleBuf: { e: EnemyEntity; dist: number }[] = [];
  private readonly activeAttackersBuf = new Set<EnemyEntity>();
  private readonly fighterXsBuf: number[] = [];
  private readonly magnetTargetsBuf: Array<{ worldX: number; groundY: number; active: boolean }> = [
    { worldX: 0, groundY: 0, active: false },
    { worldX: 0, groundY: 0, active: false }
  ];
  private currentAiTarget: FighterEntity | null = null;
  private readonly onBikerSmoke = (dx: number, dy: number): void => {
    this.combat.spawnFx('smoke', dx, dy);
  };
  private hud!: BrawlerHud;
  private enemyAiCallbacks!: EnemyCallbacks;
  /** Battle cries already heard on this stage. */
  private readonly heardCries = new Set<string>();
  /** Per player: how much longer everything feels like wading through syrup. */
  private readonly slowedMs: [number, number] = [0, 0];

  constructor() {
    super({ key: 'StageScene' });
  }

  public init(data: StageInitData): void {
    this.stageDef = getStageDef(data?.stageId ?? sessionStore.state.currentStageId);
    this.pacedLayout = resolvePacedStageLayout(this.stageDef);
    this.easedFacingLeadX = 0;
    this.floorReflections.clear();
    this.heardCries.clear();
    this.slowedMs.fill(0);
    sessionStore.state.currentStageId = this.stageDef.id;
    this.startAtBoss = Boolean(data?.startAtBoss);
    const bossWaves = this.pacedLayout.waves.flatMap((w, i) => (w.isBossWave ? [i] : []));
    this.bossWaveIndex = bossWaves[Number(data?.startAtBoss ?? 1) - 1] ?? bossWaves[0] ?? this.pacedLayout.waves.length - 1;
    const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const urlStage = urlParams?.get('stage') ?? null;
    const allowUrlFallback = Boolean(urlParams && urlStage === this.stageDef.id);
    this.sandboxHero =
      parseValidHero(data?.hero) ?? (allowUrlFallback ? parseValidHero(urlParams?.get('hero')) : null);
    this.sandboxWeapon =
      parseValidWeapon(data?.weapon ?? data?.startWeapon) ??
      (allowUrlFallback ? parseValidWeapon(urlParams?.get('weapon')) : null);
    const rawDemoHp = data?.demoHp ?? (allowUrlFallback && urlParams?.get('demoHp') ? Number(urlParams.get('demoHp')) : NaN);
    this.demoHpPct = Number.isFinite(rawDemoHp) ? Math.max(1, Math.min(100, Math.round(rawDemoHp as number))) : null;
    const rawDemoRegen = data?.demoRegen ?? (allowUrlFallback && urlParams?.get('demoRegen') ? Number(urlParams.get('demoRegen')) : NaN);
    this.demoRegenPct = Number.isFinite(rawDemoRegen) ? Math.max(0, Math.min(30, Math.round(rawDemoRegen as number))) : null;
    this.hitstopMs = 0;
    this.hitstopVictims.length = 0;
    this.shakeTimerMs = 0;
    this.shakeDurationMs = 0;
    this.shakeIntensity = 0;
    this.hitZoomTween = null;
    this.lastHitZoomAtMs = -9999;
    this.timeLeft = this.stageDef.timeLimit;
    this.timeAccum = 0;
    this.defeatDramaMode = 'none';
    this.defeatDramaElapsedMs = 0;
    this.victoryHoldMs = 0;
    this.evadeSlowMoMs = 0;
    this.superSlowMoMs = 0;
    this.superSlowMoOwner = null;
    this.victoryFlourishTriggered = false;
    this.stageTempObjs = [];
    this.cameraKickX = 0;
    this.cameraKickMs = 0;
    this.waveEnemiesSpawned = 0;
    this.waveBikersSpawned = 0;
    this.pauseGuardMs = 0;
    this.continueMode = false;
    this.continueSeconds = 10;
    this.continueAccum = 0;
    this.playerMarkers = [];
    this.playerDownWaiting = [false, false];
    this.lastHitEnemy = null;
    this.comboCount = 0;
    this.comboTimerMs = 0;
    this.comboLastTier = 0;
    this.comboLastPlayer = 0;
    this.highComboBanterMilestone = 0;
    this.needStarPulseMs = [0, 0];
    this.coneEasterEggAwarded = false;
    this.seagull = null;
    this.seagullTimerMs = 0;
    this.seagullCooldownMs = 4500;
    this.stageStartBanterTimer = null;
    this.tipDelayTimer = null;
    this.tipContainer = null;
    this.tipText = null;
    this.tipTimer = null;
    this.activeTipBeat = 0;
    this.w1Beat2Shown = false;
    this.fgTileRef = null;
    this.popups = new StagePopups(this);
  }

  private applyHitstop(ms: number): void {
    const scaled = sessionStore.state.twoPlayer ? Math.round(ms * 0.75) : ms;
    this.hitstopMs = Math.max(this.hitstopMs, scaled);
  }

  private addSuperMeter(playerIndex: 0 | 1, amountOrKind: number | SuperGainKind): void {
    const prev = this.superMeter.getValue(playerIndex);
    const next = this.superMeter.add(playerIndex, amountOrKind);
    if (!this.superMeter.isModeEnabled()) return;
    const f = this.fighters[playerIndex];
    if (this.superMeter.didCrossReadyThreshold(prev, next)) {
      if (f && !this.playerDownWaiting[playerIndex]) {
        fmSynth.sfx('pickup_score');
        this.popups.show(`HOLD ${formatPromptGlyph('special')}: SUPER!`, f.worldX, f.groundY - 94, 0xffcf44);
      }
    } else if (this.superMeter.didCrossQuickReady(prev, next)) {
      if (f && !this.playerDownWaiting[playerIndex]) {
        fmSynth.sfx('menu_select');
      }
    }
  }

  private spawnSuperSpecialDrama(fighter: FighterEntity): void {
    const accent = fighter.def.accentColor;
    // Productized P89: slower time_eclipse slow-mo, blackout veil, zoom, letterbox & light-cut flash
    const dur = 1150;
    this.superSlowMoMs = 1750;
    this.superSlowMoOwner = fighter.playerIndex;
    this.applyHitstop(95);
    this.triggerHitZoom(1.06, 860);
    this.addShake(4.8, 380);
    fmSynth.sfx(
      fighter.fighterId === 'danny'
        ? 'super_danny'
        : fighter.fighterId === 'brian'
          ? 'super_brian'
          : fighter.fighterId === 'arin'
            ? 'super_arin'
            : 'super_burst'
    );

    const veil = this.add
      .rectangle(CENTER_X, CENTER_Y, GAME_WIDTH, GAME_HEIGHT, 0x05060e, 0.84)
      .setScrollFactor(0)
      .setDepth(STAGE_DEPTHS.ROAD_FX + 1.4);
    this.stageTempObjs.push(veil);
    this.tweens.add({
      targets: veil,
      alpha: 0,
      delay: dur,
      duration: 440,
      ease: 'Quad.easeOut',
      onComplete: () => veil.destroy()
    });

    const topBar = this.add.rectangle(CENTER_X, -8, GAME_WIDTH, 16, 0x05060e, 0.96).setScrollFactor(0).setDepth(STAGE_DEPTHS.BANNER - 2);
    const topTrim = this.add.rectangle(CENTER_X, 0, GAME_WIDTH, 1, 0xffcf44, 0.95).setScrollFactor(0).setDepth(STAGE_DEPTHS.BANNER - 1);
    const botBar = this.add.rectangle(CENTER_X, GAME_HEIGHT + 8, GAME_WIDTH, 16, 0x05060e, 0.96).setScrollFactor(0).setDepth(STAGE_DEPTHS.BANNER - 2);
    const botTrim = this.add.rectangle(CENTER_X, GAME_HEIGHT, GAME_WIDTH, 1, 0xffcf44, 0.95).setScrollFactor(0).setDepth(STAGE_DEPTHS.BANNER - 1);
    this.stageTempObjs.push(topBar, topTrim, botBar, botTrim);
    this.tweens.add({ targets: [topBar], y: 8, duration: 180, ease: 'Quad.easeOut', yoyo: true, hold: 1380, onComplete: () => topBar.destroy() });
    this.tweens.add({ targets: [topTrim], y: 16, duration: 180, ease: 'Quad.easeOut', yoyo: true, hold: 1380, onComplete: () => topTrim.destroy() });
    this.tweens.add({ targets: [botBar], y: GAME_HEIGHT - 8, duration: 180, ease: 'Quad.easeOut', yoyo: true, hold: 1380, onComplete: () => botBar.destroy() });
    this.tweens.add({ targets: [botTrim], y: GAME_HEIGHT - 16, duration: 180, ease: 'Quad.easeOut', yoyo: true, hold: 1380, onComplete: () => botTrim.destroy() });

    const sx = Math.round(fighter.worldX);
    const cutLine = this.add
      .rectangle(CENTER_X, Math.round(fighter.groundY - 44), GAME_WIDTH + 40, 5, 0xffffff, 0.94)
      .setScrollFactor(0)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(STAGE_DEPTHS.ROAD_FX + 1.8);
    this.tweens.add({ targets: cutLine, scaleY: 0.1, alpha: 0, duration: 360, onComplete: () => cutLine.destroy() });

    // 3-layer concert spotlight pillar + 3 staggered floor power rings
    const outerCol = this.add.rectangle(sx, CENTER_Y, 82, GAME_HEIGHT, accent, 0.28).setBlendMode(Phaser.BlendModes.ADD).setDepth(STAGE_DEPTHS.ROAD_FX + 1.5);
    const innerCol = this.add.rectangle(sx, CENTER_Y, 36, GAME_HEIGHT, 0xffcf44, 0.36).setBlendMode(Phaser.BlendModes.ADD).setDepth(STAGE_DEPTHS.ROAD_FX + 1.6);
    const coreCol = this.add.rectangle(sx, CENTER_Y, 12, GAME_HEIGHT, 0xffffff, 0.58).setBlendMode(Phaser.BlendModes.ADD).setDepth(STAGE_DEPTHS.ROAD_FX + 1.65);
    this.tweens.add({
      targets: [outerCol, innerCol, coreCol],
      scaleX: 0.15,
      alpha: 0,
      duration: 1250,
      ease: 'Quad.easeOut',
      onComplete: () => {
        outerCol.destroy();
        innerCol.destroy();
        coreCol.destroy();
      }
    });

    for (let r = 0; r < 3; r++) {
      const ring = this.add
        .ellipse(sx, Math.round(fighter.groundY - 4), 40 + r * 14, 14 + r * 4, 0xffcf44, 0.16)
        .setStrokeStyle(2, r === 1 ? 0x48e0f0 : 0xffcf44, 0.92)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(STAGE_DEPTHS.ROAD_FX + 1.7);
      this.tweens.add({
        targets: ring,
        scaleX: 3.4 + r * 0.55,
        scaleY: 2.8 + r * 0.45,
        alpha: 0,
        duration: 760,
        delay: r * 130,
        ease: 'Quad.easeOut',
        onComplete: () => ring.destroy()
      });
    }

    this.popups.show(`${fighter.def.superName}!`, fighter.worldX, fighter.groundY - 100, 0xffcf44);
  }

  private applySuperHit(fighter: FighterEntity, en: EnemyEntity, dmg: number, knock: boolean, armorDmg: number, sparkCol = 0x48e0f0): void {
    if (en.isUntouchable()) return;
    const dir = fighter.facing;
    const dmgScale = sessionStore.getTeamModifiers().damageMultiplier;
    const effDmg = Math.max(1, Math.round(dmg * dmgScale));
    const res = en.takeDamage(effDmg, dir, knock, true, armorDmg);
    if (!this.hitstopVictims.includes(en)) this.hitstopVictims.push(en);
    const sp = en.sizeProfile;
    const fxY = en.groundY + sp.hitFxOffsetY;
    this.combat.spawnFx('hit_heavy', en.worldX, fxY, dir === -1, 0xffcf44, en.groundY + 10, sp.hitFlashScale * 1.15);
    this.combat.spawnImpactSparks(en.worldX, fxY, dir, sparkCol, 6, true);
    this.combat.showDamageNumber(effDmg, en.worldX, fxY - 14, true);
    if (res.armorBroken) {
      fmSynth.sfx('armor_break');
      this.popups.show('ARMOR BREAK!', en.worldX, en.groundY - sp.popupOffsetY, 0xfacc15);
      this.bossDirector.onArmorBreak(en);
    }
    this.registerComboHit(fighter.playerIndex, false);
    this.lastHitEnemy = en;
    this.bossDirector.checkBossTriggers(en);
    if (res.killed && en.hp <= 0) {
      this.combat.awardScoreAndCheck1Up(fighter.playerIndex, en.def.scoreValue, en.worldX, en.groundY - 96);
      this.popups.show(`+${en.def.scoreValue}`, en.worldX, en.groundY - sp.popupOffsetY, 0xffe066);
      fmSynth.sfx('ko_groan');
      if (en.def.isFinalBoss) this.clearEnemyHazardsOnFinalClear();
      this.checkFinalDefeatDrama(en);
    }
  }

  private spawnSuperMegaBeam(fighter: FighterEntity): void {
    // Extended Prism Mega-Cannon: 460x64px multi-layer beam, 8 rings, 5 hit ticks, 860ms hold + 240ms fade
    const dir = fighter.facing;
    const beamLen = 460;
    const mx = Math.round(fighter.worldX + dir * 26);
    const my = Math.round(fighter.groundY - 40);
    const cx = Math.round(mx + dir * (beamLen * 0.5));
    const outerCol = fighter.fighterId === 'danny' ? 0x3fa9f5 : fighter.def.accentColor;
    fmSynth.sfx('super_beam');

    const outer = this.add.rectangle(cx, my, beamLen, 64, outerCol, 0.46).setBlendMode(Phaser.BlendModes.ADD).setDepth(fighter.groundY + 7);
    const mid = this.add.rectangle(cx, my, beamLen, 40, 0x48e0f0, 0.74).setBlendMode(Phaser.BlendModes.ADD).setDepth(fighter.groundY + 7.1);
    const inner = this.add.rectangle(cx, my, beamLen, 18, 0xffcf44, 0.92).setBlendMode(Phaser.BlendModes.ADD).setDepth(fighter.groundY + 7.2);
    const core = this.add.rectangle(cx, my, beamLen, 7, 0xffffff, 0.98).setBlendMode(Phaser.BlendModes.ADD).setDepth(fighter.groundY + 7.3);
    const muzzle = this.add.ellipse(mx, my, 52, 64, 0xffcf44, 0.88).setBlendMode(Phaser.BlendModes.ADD).setDepth(fighter.groundY + 7.4);

    this.tweens.add({
      targets: [outer, mid, inner, core],
      scaleY: 0.12,
      alpha: 0,
      delay: 860,
      duration: 240,
      ease: 'Quad.easeIn',
      onComplete: () => {
        outer.destroy();
        mid.destroy();
        inner.destroy();
        core.destroy();
      }
    });
    this.tweens.add({
      targets: muzzle,
      scaleX: 1.85,
      scaleY: 1.65,
      alpha: 0,
      delay: 800,
      duration: 280,
      onComplete: () => muzzle.destroy()
    });
    for (let r = 0; r < 8; r++) {
      const ring = this.add
        .ellipse(mx + dir * 22, my, 12, 60, 0x000000, 0)
        .setStrokeStyle(2.5, r % 2 === 0 ? 0xffffff : 0xffcf44, 0.92)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(fighter.groundY + 7.5);
      this.tweens.add({
        targets: ring,
        x: mx + dir * (96 + r * 54),
        scaleY: 1.4,
        alpha: 0,
        delay: r * 85,
        duration: 420,
        onComplete: () => ring.destroy()
      });
    }
    const scorch = this.add
      .rectangle(cx, Math.round(fighter.groundY + 1), beamLen, 10, 0xffcf44, 0.3)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(fighter.groundY - 0.15);
    this.tweens.add({ targets: scorch, alpha: 0, duration: 1350, onComplete: () => scorch.destroy() });

    for (let tick = 0; tick < 5; tick++) {
      this.time.delayedCall(tick * 190, () => {
        if (!this.scene.isActive()) return;
        for (let i = 0; i < this.enemies.length; i++) {
          const en = this.enemies[i];
          if (en.isUntouchable()) continue;
          const dx = (en.worldX - fighter.worldX) * dir;
          const dy = Math.abs(en.groundY - fighter.groundY);
          if (dx >= -28 && dx <= 460 && dy <= 70) {
            const rawTickDmg = tick === 0 ? 18 : 14;
            const baseTickDmg = tick === 0 ? rawTickDmg : en.def.isBoss ? Math.round(rawTickDmg * 0.78) : rawTickDmg;
            this.applySuperHit(fighter, en, baseTickDmg, tick === 4, 3);
          }
        }
        this.addShake(3.8, 130);
      });
    }
  }

  private spawnHeroCustomSuper(
    fighter: FighterEntity,
    kind: 'brian_shadow_eclipse' | 'brian_shuriken_vortex' | 'arin_rage_quake' | 'arin_grump_cyclone'
  ): void {
    const dir = fighter.facing;
    if (kind === 'brian_shadow_eclipse') {
      for (let i = 0; i < 3; i++) {
        this.time.delayedCall(i * 65, () => {
          if (!this.scene.isActive()) return;
          const alive = this.enemies
            .filter((e) => !e.dead && e.state !== 'dying')
            .sort((a, b) => Math.hypot(a.worldX - fighter.worldX, a.groundY - fighter.groundY) - Math.hypot(b.worldX - fighter.worldX, b.groundY - fighter.groundY));
          const tgt = alive[i % Math.max(1, alive.length)];
          if (!tgt) return;
          const sx = Math.round(tgt.worldX);
          const sy = Math.round(tgt.groundY - 38);
          const slash = this.add.rectangle(sx, sy, 58, 4, 0xc084fc, 0.94).setAngle(-35 + i * 35).setBlendMode(Phaser.BlendModes.ADD).setDepth(tgt.groundY + 8);
          const core = this.add.rectangle(sx, sy, 48, 2, 0xffcf44, 0.98).setAngle(-35 + i * 35).setBlendMode(Phaser.BlendModes.ADD).setDepth(tgt.groundY + 8.1);
          const clone = this.add.sprite(sx - dir * 18, Math.round(tgt.groundY), fighter.def.textureKey, 20).setOrigin(0.5, fighter.sizeProfile.footAnchorY / fighter.sizeProfile.frameHeight).setTint(0x6d28d9).setAlpha(0.7).setDepth(tgt.groundY - 0.3);
          this.tweens.add({ targets: [slash, core], scaleX: 1.4, alpha: 0, duration: 210, onComplete: () => { slash.destroy(); core.destroy(); } });
          this.tweens.add({ targets: clone, alpha: 0, duration: 240, onComplete: () => clone.destroy() });
          this.applySuperHit(fighter, tgt, 28, true, 3, 0xc084fc);
          this.addShake(2.8, 90);
        });
      }
      return;
    }

    if (kind === 'brian_shuriken_vortex') {
      // Productized & upgraded P103: 3 waves x 8 spinning 4-point pixel shurikens + 3 shadow slashes + 4 ticks + final ring
      const ox = Math.round(fighter.worldX);
      const oy = Math.round(fighter.groundY - 34);
      for (let w = 0; w < 3; w++) {
        this.time.delayedCall(w * 240, () => {
          if (!this.scene.isActive()) return;
          const waveRadius = 155 + w * 28;
          const phase = w * (Math.PI / 8);
          for (let i = 0; i < 8; i++) {
            const ang = phase + (i / 8) * Math.PI * 2;
            const col = (i + w) % 2 === 0 ? 0xc084fc : 0xffcf44;
            const armA = this.add.rectangle(0, 0, 15, 4, col, 0.96).setBlendMode(Phaser.BlendModes.ADD);
            const armB = this.add.rectangle(0, 0, 4, 15, col, 0.96).setBlendMode(Phaser.BlendModes.ADD);
            const core = this.add.rectangle(0, 0, 4, 4, 0xffffff, 0.98).setBlendMode(Phaser.BlendModes.ADD);
            const star = this.add.container(ox, oy, [armA, armB, core]).setDepth(fighter.groundY + 8);
            this.tweens.add({
              targets: star,
              x: ox + Math.cos(ang) * waveRadius,
              y: oy + Math.sin(ang) * (waveRadius * 0.54),
              angle: 540 + w * 180,
              alpha: 0,
              duration: 560,
              ease: 'Quad.easeOut',
              onComplete: () => star.destroy()
            });
          }
          // Shadow-clone dash slash per wave targeting nearest living enemy
          const alive = this.enemies
            .filter((e) => !e.dead && e.state !== 'dying')
            .sort((a, b) => Math.hypot(a.worldX - ox, a.groundY - fighter.groundY) - Math.hypot(b.worldX - ox, b.groundY - fighter.groundY));
          const tgt = alive[w % Math.max(1, alive.length)];
          if (tgt) {
            const sx = Math.round(tgt.worldX);
            const sy = Math.round(tgt.groundY - 38);
            const slash = this.add.rectangle(sx, sy, 68, 5, 0xc084fc, 0.95).setAngle(-32 + w * 32).setBlendMode(Phaser.BlendModes.ADD).setDepth(tgt.groundY + 8.1);
            const sCore = this.add.rectangle(sx, sy, 54, 2, 0xffffff, 0.98).setAngle(-32 + w * 32).setBlendMode(Phaser.BlendModes.ADD).setDepth(tgt.groundY + 8.2);
            const clone = this.add.sprite(sx - dir * 20, Math.round(tgt.groundY), fighter.def.textureKey, 20)
              .setOrigin(0.5, fighter.sizeProfile.footAnchorY / fighter.sizeProfile.frameHeight)
              .setTint(0x6d28d9)
              .setAlpha(0.75)
              .setDepth(tgt.groundY - 0.3);
            this.tweens.add({ targets: [slash, sCore], scaleX: 1.5, alpha: 0, duration: 300, onComplete: () => { slash.destroy(); sCore.destroy(); } });
            this.tweens.add({ targets: clone, alpha: 0, duration: 320, onComplete: () => clone.destroy() });
          }
        });
      }
      for (let tick = 0; tick < 4; tick++) {
        this.time.delayedCall(tick * 240, () => {
          if (!this.scene.isActive()) return;
          for (const en of this.enemies) {
            if (Math.hypot(en.worldX - ox, (en.groundY - fighter.groundY) * 1.55) <= 215) {
              this.applySuperHit(fighter, en, tick === 3 ? 20 : 14, tick === 3, 2, 0xc084fc);
            }
          }
          if (tick === 3) {
            const finalRing = this.add
              .ellipse(ox, Math.round(fighter.groundY - 6), 54, 20, 0xc084fc, 0.22)
              .setStrokeStyle(2.5, 0xffcf44, 0.95)
              .setBlendMode(Phaser.BlendModes.ADD)
              .setDepth(fighter.groundY + 7.5);
            this.tweens.add({ targets: finalRing, scaleX: 4.1, scaleY: 3.4, alpha: 0, duration: 480, onComplete: () => finalRing.destroy() });
          }
          this.addShake(tick === 3 ? 4.4 : 3.2, 130);
        });
      }
      return;
    }

    if (kind === 'arin_rage_quake') {
      // Productized & upgraded P104: 5 cascading magma fissure geysers across 440px, lava cracks, 185px 3-layer pillars & 8 rock chunks
      for (let i = 0; i < 5; i++) {
        this.time.delayedCall(i * 185, () => {
          if (!this.scene.isActive()) return;
          const qx = Math.round(fighter.worldX + dir * (48 + i * 98));
          const qy = Math.round(fighter.groundY);
          const outer = this.add.rectangle(qx, qy - 92, 46, 185, 0xe63946, 0.62).setBlendMode(Phaser.BlendModes.ADD).setDepth(qy + 6);
          const mid = this.add.rectangle(qx, qy - 92, 26, 185, 0xf97316, 0.82).setBlendMode(Phaser.BlendModes.ADD).setDepth(qy + 6.1);
          const core = this.add.rectangle(qx, qy - 92, 10, 185, 0xffcf44, 0.94).setBlendMode(Phaser.BlendModes.ADD).setDepth(qy + 6.2);
          const crack = this.add.ellipse(qx, qy + 2, 86, 26, 0xffcf44, 0.3).setStrokeStyle(2.5, 0xe63946, 0.96).setDepth(qy - 0.1);
          const seam = this.add.rectangle(qx - dir * 48, qy + 2, 98, 4, 0xf97316, 0.9).setBlendMode(Phaser.BlendModes.ADD).setDepth(qy - 0.08);
          this.tweens.add({
            targets: [outer, mid, core],
            scaleX: 0.18,
            alpha: 0,
            duration: 460,
            ease: 'Quad.easeOut',
            onComplete: () => {
              outer.destroy();
              mid.destroy();
              core.destroy();
            }
          });
          this.tweens.add({ targets: crack, scaleX: 1.55, scaleY: 1.35, alpha: 0, duration: 540, onComplete: () => crack.destroy() });
          this.tweens.add({ targets: seam, alpha: 0, duration: 720, onComplete: () => seam.destroy() });
          for (let r = 0; r < 8; r++) {
            const dx = (r - 3.5) * 14 + (r % 2 === 0 ? -4 : 4);
            const rock = this.add.rectangle(qx + dx * 0.4, qy - 4, 5, 5, r % 3 === 0 ? 0xffcf44 : r % 2 === 0 ? 0xf97316 : 0x3b1f1e, 0.96).setDepth(qy + 7);
            this.tweens.add({
              targets: rock,
              x: qx + dx * 2.1,
              y: qy - 68 - (r % 4) * 20,
              angle: (r % 2 === 0 ? 1 : -1) * 260,
              alpha: 0,
              duration: 520,
              ease: 'Quad.easeOut',
              onComplete: () => rock.destroy()
            });
          }
          for (const en of this.enemies) {
            if (Math.abs(en.worldX - qx) <= 74 && Math.abs(en.groundY - qy) <= 64) {
              this.applySuperHit(fighter, en, 19, true, 3, 0xf97316);
            }
          }
          this.addShake(4.2, 150);
        });
      }
      return;
    }

    // arin_grump_cyclone
    const cx = Math.round(fighter.worldX);
    const cy = Math.round(fighter.groundY);
    for (let r = 0; r < 3; r++) {
      const ring = this.add.ellipse(cx, cy - 16 - r * 18, 96 + r * 18, 28 + r * 4, 0xe63946, 0.18).setStrokeStyle(2, r % 2 === 0 ? 0xffcf44 : 0xe63946, 0.92).setBlendMode(Phaser.BlendModes.ADD).setDepth(cy + 6);
      this.tweens.add({ targets: ring, scaleX: 0.45, scaleY: 0.5, alpha: 0, duration: 240, delay: r * 35, onComplete: () => ring.destroy() });
    }
    for (const en of this.enemies) {
      if (en.isUntouchable()) continue;
      if (Math.hypot(en.worldX - cx, en.groundY - cy) <= 180) {
        en.worldX += (cx - en.worldX) * 0.42;
      }
    }
    this.time.delayedCall(220, () => {
      if (!this.scene.isActive()) return;
      const blast = this.add.ellipse(cx, cy - 8, 60, 26, 0xffcf44, 0.35).setStrokeStyle(3, 0xe63946, 0.95).setBlendMode(Phaser.BlendModes.ADD).setDepth(cy + 7);
      this.tweens.add({ targets: blast, scaleX: 3.1, scaleY: 2.6, alpha: 0, duration: 300, onComplete: () => blast.destroy() });
      for (const en of this.enemies) {
        if (Math.hypot(en.worldX - cx, en.groundY - cy) <= 170) {
          this.applySuperHit(fighter, en, 34, true, 4, 0xe63946);
        }
      }
      this.addShake(4.2, 160);
    });
  }

  private addShake(intensity: number, durationMs: number): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimerMs = Math.max(this.shakeTimerMs, durationMs);
    this.shakeDurationMs = Math.max(this.shakeDurationMs, this.shakeTimerMs);
  }

  private spawnFinisherSpotlight(fighter: FighterEntity): void {
    const accent = fighter.def.accentColor;
    const dur = 220;

    // Productized P23: slighter backdrop dim curtain (fighters & enemies stay brightly lit)
    const curtain = this.add
      .rectangle(CENTER_X, CENTER_Y, GAME_WIDTH, GAME_HEIGHT, 0x05060e, 0.30)
      .setScrollFactor(0)
      .setDepth(STAGE_DEPTHS.ROAD_FX + 1.5);
    this.tweens.add({
      targets: curtain,
      alpha: 0,
      duration: dur,
      ease: 'Quad.easeOut',
      onComplete: () => curtain.destroy()
    });

    const ring = this.add
      .ellipse(Math.round(fighter.worldX), Math.round(fighter.groundY - 30), 34, 34, accent, 0.10)
      .setStrokeStyle(1.5, accent, 0.65)
      .setDepth(STAGE_DEPTHS.ROAD_FX + 1.6);
    this.tweens.add({
      targets: ring,
      scaleX: 2.3,
      scaleY: 2.3,
      alpha: 0,
      duration: dur,
      ease: 'Quad.easeOut',
      onComplete: () => ring.destroy()
    });

    this.triggerHitZoom(1.022, 130);
  }

  private handleGroundImpact(x: number, groundY: number, heavy: boolean): void {
    if (!emitParticle(this, 'landingCloud', x, groundY, groundY - 0.3, 1, heavy ? 1.2 : 0.8)) {
      this.combat.spawnFx('dust_puff', x, groundY - 2, false, undefined, groundY - 0.3, heavy ? 1.05 : 0.55);
    }
    fmSynth.sfx('land_thud');
    if (heavy) {
      this.addShake(1.6, 80);
      // Productized P53: crisp_ring gold ground ellipse + 3 hopping pebbles
      const rx = Math.round(x);
      const ry = Math.round(groundY + 1);
      const ring = this.add
        .ellipse(rx, ry, 28, 9, 0x000000, 0)
        .setStrokeStyle(1.5, 0xffcf44, 0.9)
        .setDepth(groundY - 0.2);
      this.tweens.add({
        targets: ring,
        scaleX: 2.35,
        scaleY: 2.1,
        alpha: 0,
        duration: 210,
        ease: 'Quad.easeOut',
        onComplete: () => ring.destroy()
      });
      for (let p = 0; p < 3; p++) {
        const dir = p === 0 ? -1 : p === 1 ? 1 : Math.random() < 0.5 ? -1 : 1;
        const pebble = this.add
          .rectangle(rx + dir * (4 + p * 3), ry - 1, 2, 2, p === 1 ? 0xffcf44 : 0xdbe2f4, 0.92)
          .setDepth(groundY + 0.5);
        this.tweens.add({
          targets: pebble,
          x: Math.round(pebble.x + dir * (12 + p * 4)),
          y: Math.round(ry - 8 - p * 3),
          alpha: 0,
          duration: 220,
          ease: 'Quad.easeOut',
          onComplete: () => pebble.destroy()
        });
      }
    }
  }

  private handleWallBounce(x: number, groundY: number, z: number, wallSide: -1 | 1): void {
    fmSynth.sfx('wall_bounce');
    const impactY = Math.round(groundY - z - 28);
    this.combat.spawnFx('dust_puff', x, impactY, wallSide === 1, undefined, groundY + 6, 1.05);
    this.combat.spawnFx('shock_ring', x, impactY, wallSide === 1, 0xfacc15, groundY + 7, 0.95);
    this.addShake(3, 105);
    // Productized P32: edge_crackle wall-bounce impact flash & hitstop
    const barBg = this.add.rectangle(Math.round(x), impactY, 8, 46, 0x05060e, 0.9).setDepth(groundY + 7);
    const bar = this.add.rectangle(Math.round(x), impactY, 4, 40, 0xffcf44, 0.96).setDepth(groundY + 8);
    this.tweens.add({
      targets: [barBg, bar],
      scaleX: 0.2,
      alpha: 0,
      duration: 170,
      onComplete: () => {
        barBg.destroy();
        bar.destroy();
      }
    });
    this.combat.spawnImpactSparks(x, impactY, wallSide === -1 ? 1 : -1, 0xffcf44, 6, true);
    this.applyHitstop(55);
  }

  private handleJustEvade(fighter: FighterEntity): void {
    this.combat.awardScoreAndCheck1Up(fighter.playerIndex, 150, fighter.worldX, fighter.groundY - 96);
    this.addSuperMeter(fighter.playerIndex, 'specialEvent');
    fmSynth.sfx('combo_rank');
    this.combat.spawnFx('shock_ring', fighter.worldX, fighter.groundY - 28, false, 0x48e0f0, fighter.groundY + 7, 0.72);
    this.popups.show('EVADE! +150', fighter.worldX, fighter.groundY - 84, 0x48e0f0);
    // Productized P31: time_snap 135ms 0.38x slow-motion beat plus additive cyan echo
    this.evadeSlowMoMs = 135;
    const echo = this.add.sprite(
      fighter.sprite.x,
      fighter.sprite.y,
      fighter.def.textureKey,
      fighter.sprite.frame?.name ?? 8
    );
    echo.setOrigin(0.5, fighter.sizeProfile.footAnchorY / fighter.sizeProfile.frameHeight);
    echo.setFlipX(fighter.sprite.flipX);
    echo.setScale(fighter.sprite.scaleX * 1.06, fighter.sprite.scaleY * 1.06);
    echo.setTint(0x48e0f0);
    echo.setBlendMode(Phaser.BlendModes.ADD);
    echo.setAlpha(0.6);
    echo.setDepth(fighter.groundY - 0.5);
    this.tweens.add({ targets: echo, alpha: 0, duration: 220, onComplete: () => echo.destroy() });
  }

  private handleConeTossEasterEgg(x: number, y: number, playerIndex: 0 | 1): void {
    if (this.coneEasterEggAwarded || this.stageDef.worldIndex !== 1) return;
    this.coneEasterEggAwarded = true;
    this.combat.awardScoreAndCheck1Up(playerIndex, 500, x, y - 14);
    fmSynth.sfx('combo_rank');
    this.popups.show('DUKE APPROVES! +500', x, y, 0xffcf44);
  }

  private handleEnemyDefeatBurst(enemy: EnemyEntity, stage: number): void {
    const isJk = enemy.def.role === 'boss_beast';
    const ox = Math.round((Math.random() - 0.5) * 32);
    const oy = Math.round(enemy.sizeProfile.hitFxOffsetY + (Math.random() - 0.5) * 26);
    const bx = enemy.worldX + ox;
    const by = enemy.groundY - enemy.z + oy;
    const color = isJk ? (stage % 2 === 0 ? 0xd8b4fe : 0xff66dd) : stage % 2 === 0 ? 0xffcf44 : 0xef4444;
    this.combat.spawnFx(stage <= 3 ? 'hit_heavy' : 'shock_ring', bx, by, stage % 2 === 0, color, enemy.groundY + 10, stage <= 3 ? 1.15 : 1.0);
    this.combat.spawnImpactSparks(bx, by, stage % 2 === 0 ? 1 : -1, color, 7, true);
    fmSynth.sfx(stage === 3 ? 'explosion' : 'hit_heavy');
    this.addShake(stage <= 3 ? 2.8 : 2.0, 140);
  }

  private checkFinalDefeatDrama(killedEnemy: EnemyEntity): void {
    if (this.defeatDramaMode !== 'none') return;
    if (killedEnemy.hp > 0 && !killedEnemy.dead) return;
    const activeWave = this.cameraDirector.activeWave;
    if (!activeWave || activeWave.isScriptedDefeatWave) return;
    if (this.cameraDirector.currentWaveIndex !== this.pacedLayout.waves.length - 1) return;

    if (killedEnemy.def.isBoss) {
      // Ensure no other living boss remains (e.g. Baki and Yujiro)
      const otherBossAlive = this.enemies.some(
        (e) => e !== killedEnemy && !e.dead && e.state !== 'dying' && e.def.isBoss
      );
      if (otherBossAlive) return;

      // Auto-KO all remaining non-boss minions in sync & wipe enemy projectiles (#169 Sec 1B)
      this.clearEnemyHazardsOnFinalClear();
      this.bossDirector.cancelEntrance();
      for (let i = 0; i < this.enemies.length; i++) {
        const en = this.enemies[i];
        if (en !== killedEnemy && !en.dead && en.state !== 'dying') {
          en.forceAutoKO(en.worldX >= killedEnemy.worldX ? 1 : -1);
        }
      }

      this.defeatDramaMode = 'boss_final';
      this.defeatDramaElapsedMs = 0;
      this.lastHitEnemy = killedEnemy;
      this.bossDirector.combatIntensityLevel = 0;
      fmSynth.setCombatIntensity(0);
      this.applyHitstop(110);
      this.cameras?.main?.flash(220, 255, 255, 255);
      this.triggerHitZoom(1.04, 240);
      this.spawnKoDramaFrame(killedEnemy.worldX, killedEnemy.groundY - 46, true);
      if (this.fighters[0]) this.spawnFinisherSpotlight(this.fighters[0]);
      // Productized P36: strobe_silhouette boss KO flash
      const flashBg = this.add
        .rectangle(CENTER_X, CENTER_Y, GAME_WIDTH + 40, GAME_HEIGHT + 40, 0x05060e, 0.92)
        .setScrollFactor(0)
        .setDepth(Math.max(10, killedEnemy.groundY - 4));
      this.stageTempObjs.push(flashBg);
      this.time.delayedCall(70, () => {
        if (flashBg.active) flashBg.setFillStyle(0xffffff, 0.92);
      });
      this.time.delayedCall(140, () => {
        if (flashBg.active) flashBg.destroy();
      });
      fmSynth.sfx('boss_transform');
      this.addShake(4.2, 420);
      return;
    }

    // Non-boss final wave (e.g. W1-2 Wave D, W3-1 Wave D): check all wave spawns out & zero living threats left
    if (activeWave.isBossWave) return;
    const expectedSpawns = activeWave.spawns.length;
    const expectedBikers = activeWave.bikers?.length ?? 0;
    if (this.waveEnemiesSpawned < expectedSpawns || this.waveBikersSpawned < expectedBikers) return;
    const otherLiving = this.enemies.some((e) => e !== killedEnemy && !e.dead && e.state !== 'dying' && !e.isBystander());
    const bikersLiving = this.bikers.some((b) => !b.dead && (b.state === 'warn' || b.state === 'charge'));
    if (otherLiving || bikersLiving) return;

    this.clearEnemyHazardsOnFinalClear();
    this.defeatDramaMode = 'normal_final';
    this.defeatDramaElapsedMs = 0;
    this.spawnKoDramaFrame(killedEnemy.worldX, killedEnemy.groundY - 38, false);
    this.applyHitstop(85);
    this.addShake(2.6, 200);
  }

  private spawnKoDramaFrame(worldX: number, worldY: number, isBoss: boolean): void {
    const accent = isBoss ? 0xe63946 : 0xffcf44;
    const barH = isBoss ? 14 : 9;
    const dur = isBoss ? 260 : 160;

    // UI-aligned sleek letterbox bars below HUD (y=56) and at bottom edge
    const topBar = this.add
      .rectangle(CENTER_X, 56 + barH / 2, GAME_WIDTH, barH, 0x05060e, 0.94)
      .setScrollFactor(0)
      .setDepth(STAGE_DEPTHS.BANNER - 2);
    const topTrim = this.add
      .rectangle(CENTER_X, 56 + barH, GAME_WIDTH, 1, accent, 0.95)
      .setScrollFactor(0)
      .setDepth(STAGE_DEPTHS.BANNER - 1);
    const botBar = this.add
      .rectangle(CENTER_X, GAME_HEIGHT - barH / 2, GAME_WIDTH, barH, 0x05060e, 0.94)
      .setScrollFactor(0)
      .setDepth(STAGE_DEPTHS.BANNER - 2);
    const botTrim = this.add
      .rectangle(CENTER_X, GAME_HEIGHT - barH, GAME_WIDTH, 1, accent, 0.95)
      .setScrollFactor(0)
      .setDepth(STAGE_DEPTHS.BANNER - 1);

    this.tweens.add({
      targets: [topBar, topTrim],
      y: `-=${barH + 2}`,
      alpha: 0,
      duration: dur,
      delay: isBoss ? 90 : 40,
      ease: 'Quad.easeIn',
      onComplete: () => {
        topBar.destroy();
        topTrim.destroy();
      }
    });
    this.tweens.add({
      targets: [botBar, botTrim],
      y: `+=${barH + 2}`,
      alpha: 0,
      duration: dur,
      delay: isBoss ? 90 : 40,
      ease: 'Quad.easeIn',
      onComplete: () => {
        botBar.destroy();
        botTrim.destroy();
      }
    });

    // Pixel-snapped 4-way cross-flare & stepped diamond ring matching HudScene aesthetic
    const rx = Math.round(worldX);
    const ry = Math.round(worldY);
    const arm = isBoss ? 48 : 30;
    const thick = isBoss ? 6 : 4;
    const dBox = isBoss ? 18 : 11;
    const gfx = this.add.graphics().setDepth(STAGE_DEPTHS.POPUP - 2);
    gfx.setPosition(rx, ry);
    gfx.fillStyle(0x05060e, 0.92);
    gfx.fillRect(-arm - 1, -thick / 2 - 1, arm * 2 + 2, thick + 2);
    gfx.fillRect(-thick / 2 - 1, -arm - 1, thick + 2, arm * 2 + 2);
    gfx.fillRect(-dBox - 1, -dBox - 1, dBox * 2 + 2, dBox * 2 + 2);

    gfx.fillStyle(accent, 0.96);
    gfx.fillRect(-arm, -thick / 2, arm * 2, thick);
    gfx.fillRect(-thick / 2, -arm, thick, arm * 2);
    gfx.fillRect(-dBox, -dBox, dBox * 2, dBox * 2);

    gfx.fillStyle(0xffffff, 0.98);
    gfx.fillRect(-dBox + 3, -dBox + 3, (dBox - 3) * 2, (dBox - 3) * 2);
    gfx.fillRect(-arm + 6, -1, arm * 2 - 12, 2);
    gfx.fillRect(-1, -arm + 6, 2, arm * 2 - 12);

    gfx.setScale(0.75);
    this.tweens.add({
      targets: gfx,
      scaleX: isBoss ? 1.25 : 1.15,
      scaleY: isBoss ? 1.25 : 1.15,
      alpha: 0,
      duration: isBoss ? 250 : 165,
      ease: 'Quad.easeOut',
      onComplete: () => gfx.destroy()
    });
  }

  private emitBanter(trigger: BanterTrigger, key?: string, preferHeroId?: FighterId): void {
    if (!true) return;
    if (this.defeatDramaMode !== 'none' || this.continueMode || this.bossDirector?.scriptedDefeatTriggered) return;
    const leadHero = preferHeroId ?? this.fighters[0]?.fighterId;
    const payload = pickBanterPayload(trigger, key, leadHero);
    if (payload) {
      this.hideOnboardingTip();
      this.events.emit('hud:banter', payload);
    }
  }

  private registerComboHit(playerIndex: 0 | 1, grantSuperMeter = true): void {
    this.comboCount += 1;
    sessionStore.results.noteCombo(this.comboCount);
    this.comboTimerMs = 2400;
    this.comboLastPlayer = playerIndex;
    const rank = getComboRank(this.comboCount);
    if (rank.tier > this.comboLastTier && rank.tier >= 2) {
      this.comboLastTier = rank.tier;
      fmSynth.sfx('combo_rank');
      if (grantSuperMeter) {
        this.addSuperMeter(playerIndex, 'comboTier');
      }
      const hero = this.fighters[playerIndex] ?? this.fighters[0];
      this.combat.awardScoreAndCheck1Up(
        playerIndex,
        this.comboCount * 100,
        hero ? hero.worldX : CENTER_X,
        hero ? hero.groundY - 96 : 160
      );
    }
    if ((this.comboCount === 10 || this.comboCount === 16) && this.highComboBanterMilestone < this.comboCount) {
      this.highComboBanterMilestone = this.comboCount;
      const hero = this.fighters[playerIndex] ?? this.fighters[0];
      this.emitBanter('high_combo', undefined, hero?.fighterId);
    }
  }

  private clearEnemyHazardsOnFinalClear(): void {
    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i];
      if (p.owner === 'enemy' && p.active) {
        p.destroy();
      }
    }
  }

  private buildHoistedEnemyCallbacks(): void {
    this.enemyAiCallbacks = {
      onMeleeHit: (en, dmg, reachX, knock) => {
        const target = this.currentAiTarget;
        if (!target) return false;
        const inFront = (target.worldX - en.worldX) * en.facing >= -14;
        const inReach = Math.abs(target.worldX - en.worldX) <= reachX + target.sizeProfile.hurtboxRadiusX;
        const inDepth = Math.abs(target.groundY - en.groundY) <= en.sizeProfile.meleeDepthToleranceY;
        if (inFront && inReach && inDepth) {
          if (target.tryJustEvade()) {
            this.handleJustEvade(target);
            return false;
          }
          if (this.cameraDirector.activeWave?.isScriptedDefeatWave) {
            const effDmg = Math.max(dmg, 18);
            if (target.hp - effDmg <= Math.round(target.maxHp * 0.16)) {
              target.hp = 1;
              this.combat.spawnFx('hit_heavy', target.worldX, target.groundY - 40, en.facing === -1);
              this.bossDirector.triggerScriptedDefeat();
              return true;
            }
          }
          if (target.takeDamage(dmg, en.facing, knock)) {
            this.addSuperMeter(target.playerIndex, 'damageTaken');
            fmSynth.sfx(knock ? 'hit_heavy' : 'hit_light');
            this.combat.spawnFx(knock ? 'hit_heavy' : 'hit_light', target.worldX, target.groundY - 40, en.facing === -1);
            this.addShake(knock ? 2.8 : 1.4, knock ? 130 : 65);
            if (en.def.brain) ENEMY_BRAINS[en.def.brain].onHit?.(en, target, this.enemyAiCallbacks.world);
          }
          return true;
        }
        return false;
      },
      onEnemyShot: (en, kind) => {
        const shot = en.def.tuning?.shot;
        const damage = shot?.damage ?? en.def.attackDamage;
        const count = shot?.count ?? (shot?.bothWays ? 2 : 1);
        const { speed, z } = ENEMY_SHOTS[kind];
        for (let i = 0; i < count; i++) {
          // One flies ahead, two fly both ways, more go out in a ring.
          const angle = count === 1 ? 0 : (i / count) * Math.PI * 2;
          const dir = Math.cos(angle) >= -0.001 ? en.facing : en.facing === 1 ? -1 : 1;
          const proj = new ProjectileEntity(this, 'enemy', kind, 0, en.worldX + dir * 22, en.groundY, z, dir, damage);
          proj.vx = Math.cos(angle) * en.facing * speed;
          proj.vy = Math.sin(angle) * speed * 0.55;
          this.projectiles.push(proj);
        }
        fmSynth.sfx(kind === 'fireball' || kind === 'page' ? 'special' : 'whoosh');
      },
      onCastProjectile: (en, spread) => {
        const clampY = (y: number) => Math.max(this.stageDef.walkMinY, Math.min(this.stageDef.walkMaxY, y));
        this.projectiles.push(
          new ProjectileEntity(
            this,
            'enemy',
            'retcon_bolt',
            0,
            en.worldX + en.facing * 26,
            clampY(en.groundY),
            40,
            en.facing,
            en.def.attackDamage
          )
        );
        if (spread) {
          const topY = clampY(en.groundY - 30);
          const botY = clampY(en.groundY + 30);
          if (Math.abs(topY - en.groundY) >= 8) {
            this.projectiles.push(
              new ProjectileEntity(this, 'enemy', 'retcon_bolt', 0, en.worldX + en.facing * 26, topY, 40, en.facing, en.def.attackDamage)
            );
          }
          if (Math.abs(botY - en.groundY) >= 8) {
            this.projectiles.push(
              new ProjectileEntity(this, 'enemy', 'retcon_bolt', 0, en.worldX + en.facing * 26, botY, 40, en.facing, en.def.attackDamage)
            );
          }
        }
        fmSynth.sfx('special');
      },
      onBossSlam: (en, color) => {
        this.addShake(4.4, 260);
        fmSynth.sfx('boss_slam');
        this.combat.spawnFx('shock_ring', en.worldX, en.groundY - 14, false, color, en.groundY + 6, en.sizeProfile.hitFlashScale);
        this.combat.spawnFx('rage_ring', en.worldX, en.groundY - 18, false, color, en.groundY + 8);
        const { rx, ry } = en.getSlamRadius();
        for (let i = 0; i < this.fighters.length; i++) {
          const f = this.fighters[i];
          if (Math.abs(f.worldX - en.worldX) <= rx && Math.abs(f.groundY - en.groundY) <= ry && f.z < 22) {
            if (f.tryJustEvade()) {
              this.handleJustEvade(f);
            } else if (f.takeDamage(en.def.isBoss ? 20 : en.def.attackDamage, f.worldX >= en.worldX ? 1 : -1, true)) {
              this.addSuperMeter(f.playerIndex, 'damageTaken');
            }
          }
        }
      },
      onJkMeteor: (mx, my) => this.bossDirector.spawnJkMeteor(mx, my),
      onNextForm: (en) => this.bossDirector.onNextForm(en),
      onDrop: (item, x, groundY) => this.dropPickup(item, x, groundY),
      onCry: (en, text) => {
        if (this.heardCries.has(en.def.type)) return;
        this.heardCries.add(en.def.type);
        this.sayOver(en, text);
      },
      world: {
        enemies: () => this.enemies,
        fighters: () => this.fighters,
        comboCount: () => this.comboCount,
        breakCombo: () => {
          this.comboCount = 0;
          this.comboTimerMs = 0;
          this.comboLastTier = 0;
          this.highComboBanterMilestone = 0;
        },
        takeScore: (f, amount) => {
          const player = sessionStore.state.players[f.playerIndex];
          const taken = Math.min(player.score, amount);
          player.score -= taken;
          return taken;
        },
        slow: (f, ms) => {
          this.slowedMs[f.playerIndex] = Math.max(this.slowedMs[f.playerIndex], ms);
        },
        say: (en, text, color) => this.sayOver(en, text, color),
        popup: (text, x, y, color) => this.popups.show(text, x, y, color),
        banter: (key) => this.emitBanter('boss_phase', key),
        hitForSure: (f, damage, dir) => {
          if (!f.takeUnavoidable(damage, dir)) return false;
          this.addSuperMeter(f.playerIndex, 'damageTaken');
          fmSynth.sfx('hit_heavy');
          this.combat.spawnFx('hit_heavy', f.worldX, f.groundY - 40 - f.z, dir === -1);
          this.addShake(3.4, 170);
          return true;
        },
        shoot: (kind, x, groundY, dir, damage) => {
          this.projectiles.push(new ProjectileEntity(this, 'enemy', kind, 0, x, groundY, ENEMY_SHOTS[kind].z, dir, damage));
        },
        flash: (ms, color) => this.cameras?.main?.flash(ms, (color >> 16) & 255, (color >> 8) & 255, color & 255),
        view: () => ({ minX: this.cameraDirector.scrollX, maxX: this.cameraDirector.scrollX + GAME_WIDTH })
      }
    };
  }

  private dropPickup(item: ItemType, x: number, groundY: number): void {
    const cx = Math.max(this.cameraDirector.getMinPlayerX(), Math.min(this.cameraDirector.getMaxPlayerX(), x));
    const cy = Math.max(this.stageDef.walkMinY, Math.min(this.stageDef.walkMaxY, groundY));
    this.pickups.push(new PickupEntity(this, item, cx, cy, true));
  }

  /** Short line over an enemy's head, kept inside the picture. */
  private sayOver(en: EnemyEntity, text: string, color = 0xffffff): void {
    const half = Math.min(CENTER_X - 6, text.length * 4 + 6);
    const left = this.cameraDirector.scrollX;
    const x = Math.max(left + half, Math.min(left + GAME_WIDTH - half, en.worldX));
    this.popups.show(text, x, Math.max(74, en.groundY - en.z - en.sizeProfile.popupOffsetY), color, 1500);
  }

  public create(): void {
    this.inputMgr = new InputManager(this);
    this.superMeter = new SuperMeterSystem();
    this.superMeter.reset();
    this.fighters = [];
    this.enemies = [];
    this.bikers = [];
    this.props = [];
    this.pickups = [];
    this.projectiles = [];
    this.buildHoistedEnemyCallbacks();

    if (this.cameras?.main) {
      applyRetroCameraFilters(this, this.cameras.main);
      playStageWipeIn(this, this.cameras.main, 320);
    }
    fmSynth.setCombatIntensity(0);

    const unsubSettings = settingsStore.subscribe(() => {
      if (this.cameras?.main) applyRetroCameraFilters(this, this.cameras.main);
    });
    const detachToast = gamepadToast.attachToScene(this);
    const unsubPadTip = onControlsChange(() => {
      if (this.tipText?.active && this.activeTipBeat !== 0) {
        this.tipText.setText(this.getOnboardingTipLabel(this.activeTipBeat));
      }
    });
    const onResume = () => {
      this.pauseGuardMs = 180;
    };
    this.events.on(Phaser.Scenes.Events.RESUME, onResume);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.superSlowMoMs = 0;
      this.superSlowMoOwner = null;
      unsubSettings();
      unsubPadTip();
      detachToast();
      for (const r of this.floorReflections.values()) r.destroy();
      this.floorReflections.clear();
      this.events.off(Phaser.Scenes.Events.RESUME, onResume);
      this.hitZoomTween?.stop();
      this.hitZoomTween = null;
      this.cameras?.main?.setZoom(1);
      this.stageStartBanterTimer?.remove(false);
      this.stageStartBanterTimer = null;
      this.tipDelayTimer?.remove(false);
      this.tipDelayTimer = null;
      this.hideOnboardingTip();
      this.bossDirector?.destroy();
      this.teamAssist?.destroy();
      this.parallax?.destroy();
      for (const obj of this.stageTempObjs) { if (obj.active) obj.destroy(); }
      this.stageTempObjs.length = 0;
      this.fgTileRef = null;
      this.fighters.length = 0;
      this.enemies.length = 0;
      this.bikers.length = 0;
      this.props.length = 0;
      this.pickups.length = 0;
      this.projectiles.length = 0;
      this.hitstopVictims.length = 0;
      this.eligibleBuf.length = 0;
      this.eligiblePool.length = 0;
      this.activeAttackersBuf.clear();
      this.lastHitEnemy = null;
      this.seagull = null;
      this.currentAiTarget = null;
      this.scene.stop('HudScene');
    });

    this.cameras?.main?.setBounds(0, 0, this.pacedLayout.length, GAME_HEIGHT);
    window.dispatchEvent(
      new CustomEvent('sog:stage-change', {
        detail: `W${this.stageDef.worldIndex + 1}: ${WORLDS[this.stageDef.worldIndex]?.name ?? GAME_VERSION_LABEL} - ${this.stageDef.stageNumber}`
      })
    );

    // 5-Layer Multi-Level Parallax & Atmospheric Stage Renderer (+160px initial FG phase so poles never cover hero at x=96!)
    this.parallax = new StageParallaxRenderer(this, this.stageDef.visuals, this.pacedLayout.length);
    this.fgTileRef =
      this.children.list.find(
        (c): c is Phaser.GameObjects.TileSprite =>
          c instanceof Phaser.GameObjects.TileSprite && c.depth === STAGE_DEPTHS.FOREGROUND
      ) ?? null;
    if (this.fgTileRef) {
      this.fgTileRef.tilePositionX += 160;
    }

    this.bossDirector = new BossEventDirector(this, {
      getStageDef: () => this.stageDef,
      getEnemies: () => this.enemies,
      getFighters: () => this.fighters,
      getCameraDirector: () => this.cameraDirector,
      getCombat: () => this.combat,
      isStageClearOrContinue: () => this.defeatDramaMode !== 'none' || this.continueMode,
      getComboCount: () => this.comboCount,
      setLastHitEnemy: (enemy) => {
        this.lastHitEnemy = enemy;
      },
      addShake: (intensity, durationMs) => this.addShake(intensity, durationMs),
      triggerHitZoom: (scale, durationMs) => this.triggerHitZoom(scale, durationMs),
      spawnPopup: (text, x, y, color) => this.popups.show(text, x, y, color),
      onGroundImpact: (gx, gy, heavy) => this.handleGroundImpact(gx, gy, heavy),
      onWallBounce: (wx, gy, wz, wallSide) => this.handleWallBounce(wx, gy, wz, wallSide),
      onJustEvade: (fighter) => this.handleJustEvade(fighter),
      onPlayerDamaged: (pIdx) => this.addSuperMeter(pIdx, 'damageTaken'),
      onBossBanter: (bossKey) => this.emitBanter('boss_phase', bossKey),
      onDefeatBurst: (enemy, stage) => this.handleEnemyDefeatBurst(enemy, stage)
    });

    this.combat = new CombatSystem(this, {
      onHitstop: (ms) => this.applyHitstop(ms),
      onShake: (intensity, durationMs) => {
        this.addShake(intensity, durationMs);
      },
      onHitZoom: (scale, durationMs) => this.triggerHitZoom(scale, durationMs),
      onCameraKick: (dir) => {
        // Productized P51: directional_kick 2.8px recoil along hit direction
        this.cameraKickX = dir * 2.8;
        this.cameraKickMs = 90;
      },
      onHitVictim: (enemy) => {
        if (!this.hitstopVictims.includes(enemy)) {
          this.hitstopVictims.push(enemy);
        }
      },
      onArmorBreak: (enemy) => {
        this.bossDirector.onArmorBreak(enemy);
      },
      onPlayerHitEvent: (playerIndex, kind) => {
        this.addSuperMeter(playerIndex, kind);
      },
      onSuperMeterDelta: (playerIndex, delta) => {
        this.addSuperMeter(playerIndex, delta);
      },
      onConeTossHit: (x, y, playerIndex) => this.handleConeTossEasterEgg(x, y, playerIndex),
      onThrownWeaponBounce: (weaponType, x, groundY, remainingUses, bounceDir) => {
        const clampedX = Math.max(this.cameraDirector.getMinPlayerX(), Math.min(this.cameraDirector.getMaxPlayerX(), x));
        const clampedY = Math.max(this.stageDef.walkMinY, Math.min(this.stageDef.walkMaxY, groundY));
        this.pickups.push(new PickupEntity(this, weaponType, clampedX, clampedY, true, remainingUses, 260, bounceDir));
      },
      onEnemyHit: (enemy, killed) => {
        this.lastHitEnemy = enemy;
        this.bossDirector.checkBossTriggers(enemy);
        if (killed && enemy.hp <= 0) {
          this.popups.show(`+${enemy.def.scoreValue}`, enemy.worldX, enemy.groundY - enemy.sizeProfile.popupOffsetY, 0xffe066);
          if (enemy.def.isFinalBoss) {
            this.clearEnemyHazardsOnFinalClear();
          }
          this.checkFinalDefeatDrama(enemy);
        }
      },
      onDropPickup: (item, x, groundY) => this.dropPickup(item, x, groundY),
      onPopup: (text, x, y, color) => this.popups.show(text, x, y, color),
      onBikerKnockOff: (biker) => {
        const dis = new EnemyEntity(this, biker.dismountType, biker.worldX, biker.groundY, settingsStore.get().difficulty);
        dis.onGroundImpact = (gx, gy, heavy) => this.handleGroundImpact(gx, gy, heavy);
        dis.onWallBounce = (wx, gy, wz, wallSide) => this.handleWallBounce(wx, gy, wz, wallSide);
        dis.onDefeatBurst = (en, stage) => this.handleEnemyDefeatBurst(en, stage);
        dis.takeDamage(1, biker.dir === 1 ? -1 : 1, true, true);
        this.enemies.push(dis);
      },
      onComboHit: (playerIndex, grantSuperMeter = true) => this.registerComboHit(playerIndex, grantSuperMeter),
      onExplosion: (x, groundY, playerIndex) => {
        const dmgScale = sessionStore.getTeamModifiers().damageMultiplier;
        const boomDmg = Math.max(1, Math.round(42 * dmgScale));
        for (let i = 0; i < this.enemies.length; i++) {
          const en = this.enemies[i];
          if (en.isUntouchable()) continue;
          if (Math.hypot(en.worldX - x, (en.groundY - groundY) * 1.35) <= 115) {
            const res = en.takeDamage(boomDmg, en.worldX >= x ? 1 : -1, true, true, 2);
            this.lastHitEnemy = en;
            this.combat.showDamageNumber(boomDmg, en.worldX, en.groundY + en.sizeProfile.hitFxOffsetY - 12, true);
            if (res.armorBroken) {
              fmSynth.sfx('armor_break');
              if (true) {
                this.popups.show('ARMOR BREAK!', en.worldX, en.groundY - en.sizeProfile.popupOffsetY, 0xfacc15);
              }
              this.addSuperMeter(playerIndex, 'specialEvent');
            } else {
              this.addSuperMeter(playerIndex, 'heavyHit');
            }
            this.registerComboHit(playerIndex);
            this.bossDirector.checkBossTriggers(en);
            if (res.killed && en.hp <= 0) {
              this.combat.awardScoreAndCheck1Up(playerIndex, en.def.scoreValue, en.worldX, en.groundY - 96);
              this.popups.show(`+${en.def.scoreValue}`, en.worldX, en.groundY - en.sizeProfile.popupOffsetY, 0xffe066);
              fmSynth.sfx('ko_groan');
              this.checkFinalDefeatDrama(en);
            }
          }
        }
        this.popups.show('BOOM!', x, groundY - 68, 0xff8833);
      }
    });

    this.teamAssist = new TeamAssistSystem(this, this.combat, {
      getWalkBounds: () => ({
        minX: this.cameraDirector.getMinPlayerX(),
        maxX: this.cameraDirector.getMaxPlayerX(),
        minY: this.stageDef.walkMinY,
        maxY: this.stageDef.walkMaxY
      }),
      getNextLivingTeammate: (pIdx, cur) => this.fighterCtrl.getNextLivingTeammate(pIdx, cur),
      spawnProjectile: (proj, armorDamage) => {
        if (armorDamage === 1) this.lightArmorProjectiles.add(proj);
        this.projectiles.push(proj);
      },
      onEnemyHit: (enemy, killed) => {
        this.lastHitEnemy = enemy;
        this.bossDirector.checkBossTriggers(enemy);
        if (killed && enemy.hp <= 0) {
          this.popups.show(`+${enemy.def.scoreValue}`, enemy.worldX, enemy.groundY - enemy.sizeProfile.popupOffsetY, 0xffe066);
          if (enemy.def.isFinalBoss) this.clearEnemyHazardsOnFinalClear();
          this.checkFinalDefeatDrama(enemy);
        }
      },
      onArmorBreak: (enemy) => this.bossDirector.onArmorBreak(enemy),
      onComboHit: (pIdx) => this.registerComboHit(pIdx),
      onPlayerHitEvent: (pIdx, kind) => this.addSuperMeter(pIdx, kind),
      onHitstop: (ms) => this.applyHitstop(ms),
      onShake: (intensity, durationMs) => this.addShake(intensity, durationMs),
      onPopup: (text, x, y, color) => this.popups.show(text, x, y, color),
      onBanter: (assistId) => this.emitBanter('assist_call', assistId, assistId)
    });

    this.fighterCtrl = new FighterController({
      scene: this,
      inputMgr: this.inputMgr,
      combat: this.combat,
      superMeter: this.superMeter,
      teamAssist: this.teamAssist,
      getStageDef: () => this.stageDef,
      getBounds: () => this.cameraDirector,
      getEnemies: () => this.enemies,
      getPickups: () => this.pickups,
      getProjectiles: () => this.projectiles,
      markSpecialProjectile: (proj) => {
        this.noSuperMeterProjectiles.add(proj);
      },
      onNeedStar: (pIdx) => {
        this.needStarPulseMs[pIdx] = 650;
      },
      onNeedSuper: (pIdx) => {
        this.needStarPulseMs[pIdx] = 650;
      },
      onSuperSpecialStart: (f) => this.spawnSuperSpecialDrama(f),
      onSuperBeam: (f) => this.spawnSuperMegaBeam(f),
      onHeroCustomSuper: (f, kind) => this.spawnHeroCustomSuper(f, kind),
      isScriptedDefeatTriggered: () => this.bossDirector.scriptedDefeatTriggered,
      isPlayerDownWaiting: (pIdx) => this.playerDownWaiting[pIdx],
      clearPlayerDownWaiting: (pIdx) => {
        this.playerDownWaiting[pIdx] = false;
      },
      setLastHitEnemy: (enemy) => {
        this.lastHitEnemy = enemy;
        if (enemy.hp <= 0) this.checkFinalDefeatDrama(enemy);
      },
      setHitstop: (ms) => this.applyHitstop(ms),
      registerComboHit: (pIdx, grantSuperMeter = true) => this.registerComboHit(pIdx, grantSuperMeter),
      handleFighterKO: (f) => this.handleFighterKO(f),
      spawnPopup: (text, x, y, color) => this.popups.show(text, x, y, color),
      onSpecialSpotlight: (f) => this.spawnFinisherSpotlight(f),
      emitBanter: (trigger, key, preferHeroId) => this.emitBanter(trigger, key, preferHeroId)
    });

    const preBossKey = this.stageDef.preBossCutsceneId;
    this.cameraDirector = new CameraDirector(
      this.pacedLayout.length,
      this.pacedLayout.waves,
      Boolean(preBossKey && !sessionStore.state.bossIntrosSeen[preBossKey]),
      {
        onSpawnEnemy: (sp, minX, maxX) => {
          this.waveEnemiesSpawned += 1;
          this.spawnEnemy(sp, minX, maxX);
        },
        onSpawnBiker: (bk, minX, maxX) => {
          this.waveBikersSpawned += 1;
          this.spawnBiker(bk, minX, maxX);
        },
        onWaveStart: (wave) => {
          this.waveEnemiesSpawned = 0;
          this.waveBikersSpawned = 0;
          this.bossDirector.onWaveStart(wave);
        },
        onWaveCleared: (wave) => {
          for (const e of this.enemies) if (e.isBystander()) e.vanish();
          if (wave.isBossWave && this.cameraDirector.currentWaveIndex < this.pacedLayout.waves.length) {
            this.timeLeft = this.stageDef.timeLimit;
            this.bossDirector.onBossWaveCleared();
          }
          if (!wave.isBossWave && this.cameraDirector.currentWaveIndex < this.pacedLayout.waves.length) {
            fmSynth.sfx('go_chime');
            this.emitBanter('wave_clear');
            if (this.stageDef.id === 'w1-1' && !this.w1Beat2Shown) {
              this.w1Beat2Shown = true;
              this.showOnboardingTip(2, 4400);
            }
          }
        },
        onPreBossCutscene: () => {
          if (preBossKey) sessionStore.state.bossIntrosSeen[preBossKey] = true;
          const p1F = this.fighters[0];
          const p2F = this.fighters[1];
          sessionStore.savePreBossCarryover({
            stageId: this.stageDef.id,
            timeLeft: this.timeLeft,
            p1Hp: p1F ? p1F.hp : sessionStore.getMember(0, sessionStore.state.players[0].activeFighter).hp,
            p1Weapon: p1F?.equippedWeapon ?? null,
            p1WeaponUses: p1F?.weaponUses ?? 0,
            p2Hp: p2F ? p2F.hp : undefined,
            p2Weapon: p2F?.equippedWeapon ?? null,
            p2WeaponUses: p2F?.weaponUses ?? 0
          });
          this.scene.stop('HudScene');
          transitionToScene(this, 'CutsceneScene', { cutsceneId: preBossKey }, 190);
        },
        onStageClear: () => {
          // Live non-freezing victory transition (safety fallback if wave cleared without entering defeatDramaMode)
          this.clearEnemyHazardsOnFinalClear();
          if (this.defeatDramaMode === 'none') {
            this.beginVictoryHold(950, false);
          }
        }
      },
      GAME_WIDTH
    );

    const diff = settingsStore.get().difficulty;
    for (const p of this.pacedLayout.props) {
      // Nudge curb props onto the calibrated walkable road edge; PropEntity plants every prop on its footprint.
      const isCurbProp = p.groundY <= this.stageDef.walkMinY + 6;
      const basePropY = isCurbProp ? Math.max(p.groundY + 6, this.stageDef.walkMinY + 4) : p.groundY;
      const resolvedY = Math.max(this.stageDef.walkMinY, Math.min(this.stageDef.walkMaxY, basePropY));
      const prop = new PropEntity(this, p.type, p.x, resolvedY, p.drop);
      if (isCurbProp) prop.setCurbEmphasis(true);
      this.props.push(prop);
    }
    for (const pk of this.pacedLayout.pickups) {
      // Hard mode: the full heal before the last boss is only half of one.
      const resolvedType: ItemType =
        this.stageDef.id === 'w4-2' && diff === 'hard' && pk.type === 'doner' ? 'irnbru' : pk.type;
      const clampedPkY = Math.max(this.stageDef.walkMinY, Math.min(this.stageDef.walkMaxY, pk.groundY));
      this.pickups.push(new PickupEntity(this, resolvedType, pk.x, clampedPkY, false, pk.remainingUses));
    }

    const carry = this.startAtBoss ? sessionStore.consumePreBossCarryover(this.stageDef.id) : null;
    if (carry) {
      this.timeLeft = Math.max(30, carry.timeLeft);
    } else {
      sessionStore.results.beginAttempt();
    }

    const startX = this.startAtBoss ? this.pacedLayout.waves[this.bossWaveIndex].lockMinX + 80 : 96;
    if (!carry) {
      sessionStore.resetTeamHealthForStage(0);
      if (this.sandboxHero) {
        const p1State = sessionStore.state.players[0];
        const targetMember = p1State.team.find((m) => m.id === this.sandboxHero);
        if (targetMember) {
          targetMember.ko = false;
          targetMember.hp = targetMember.maxHp;
          targetMember.pendingRegen = 0;
          p1State.activeFighter = this.sandboxHero;
        }
      }
    }
    const f1StartY = Math.max(this.stageDef.walkMinY + 14, Math.min(this.stageDef.walkMaxY - 36, 286));
    const f1 = new FighterEntity(this, 0, sessionStore.state.players[0].activeFighter, startX, f1StartY);
    if (carry) {
      f1.hp = Math.max(1, carry.p1Hp);
      if (carry.p1Weapon && (carry.p1WeaponUses ?? 0) > 0) {
        f1.equipWeapon(carry.p1Weapon, carry.p1WeaponUses);
      }
    } else if (this.sandboxWeapon) {
      f1.equipWeapon(this.sandboxWeapon);
    }
    if (!carry && this.demoHpPct !== null) {
      f1.hp = Math.max(1, Math.round((f1.maxHp * this.demoHpPct) / 100));
      if (this.demoRegenPct !== null && this.demoRegenPct > 0) {
        const p1State = sessionStore.state.players[0];
        const activeMem = sessionStore.getMember(0, f1.fighterId);
        activeMem.pendingRegen = Math.min(activeMem.maxHp - activeMem.hp, Math.round((activeMem.maxHp * this.demoRegenPct) / 100));
        const bench = p1State.team.find((m) => m.id !== f1.fighterId);
        if (bench) {
          bench.hp = Math.max(1, Math.round(bench.maxHp * 0.68));
          bench.pendingRegen = Math.min(bench.maxHp - bench.hp, Math.round(bench.maxHp * 0.2));
        }
      }
    }
    f1.onDropWeapon = (wType, wx, wy, remUses, bounceDir) => {
      fmSynth.sfx('land_thud');
      const cx = Math.max(this.cameraDirector.getMinPlayerX(), Math.min(this.cameraDirector.getMaxPlayerX(), wx));
      const cy = Math.max(this.stageDef.walkMinY, Math.min(this.stageDef.walkMaxY, wy));
      this.pickups.push(new PickupEntity(this, wType, cx, cy, true, remUses, 400, bounceDir));
    };
    f1.onGroundImpact = (gx, gy, heavy) => this.handleGroundImpact(gx, gy, heavy);
    this.fighters.push(f1);

    if (sessionStore.state.players[1].active) {
      if (!carry) {
        sessionStore.resetTeamHealthForStage(1);
      }
      const f2StartY = Math.max(this.stageDef.walkMinY + 24, Math.min(this.stageDef.walkMaxY - 12, 314));
      const f2 = new FighterEntity(this, 1, sessionStore.state.players[1].activeFighter, Math.max(64, startX - 32), f2StartY);
      if (carry) {
        if (carry.p2Hp !== undefined) f2.hp = Math.max(1, carry.p2Hp);
        if (carry.p2Weapon && (carry.p2WeaponUses ?? 0) > 0) {
          f2.equipWeapon(carry.p2Weapon, carry.p2WeaponUses);
        }
      }
      f2.onDropWeapon = (wType, wx, wy, remUses, bounceDir) => {
        fmSynth.sfx('land_thud');
        const cx = Math.max(this.cameraDirector.getMinPlayerX(), Math.min(this.cameraDirector.getMaxPlayerX(), wx));
        const cy = Math.max(this.stageDef.walkMinY, Math.min(this.stageDef.walkMaxY, wy));
        this.pickups.push(new PickupEntity(this, wType, cx, cy, true, remUses, 400, bounceDir));
      };
      f2.onGroundImpact = (gx, gy, heavy) => this.handleGroundImpact(gx, gy, heavy);
      this.fighters.push(f2);
      this.playerMarkers = [0xffcf44, 0x48e0f0].map((color, i) => {
        const panel = this.add.rectangle(0, 0, 22, 12, 0x070914, 0.9).setStrokeStyle(1, color);
        const label = this.add.bitmapText(0, 0, FONT_SMALL, `${i + 1}P`, 8).setOrigin(0.5).setTint(color);
        return this.add.container(0, 0, [panel, label]).setDepth(STAGE_DEPTHS.POPUP - 3).setVisible(false);
      });
    }

    // Play stage music & pre-fetch boss MP3 tracks in background for zero-latency boss transitions (#187)
    fmSynth.playTrack(this.stageDef.music);
    if (this.stageDef.bossMusic && this.stageDef.bossMusic !== this.stageDef.music) {
      fmSynth.prefetchTrack(this.stageDef.bossMusic);
    }
    if (this.stageDef.waves.some((w) => w.dadArrives)) {
      fmSynth.prefetchTrack('yujiro_ogre');
    }

    if (this.startAtBoss) this.cameraDirector.jumpToBossWave(this.bossWaveIndex);

    this.hud = new BrawlerHud(
      this.stageDef.stageNumber, this.fighters, this.playerDownWaiting, this.cameraDirector,
      this.bossDirector, this.superMeter, this.needStarPulseMs
    );
    this.buildOverlays();
    const hudInit: HudInitData = { sourceSceneKey: 'StageScene', mode: 'brawler' };
    this.scene.launch('HudScene', hudInit);

    if (!this.startAtBoss) {
      this.showStageIntroCard();
      // Productized P35: arcade_walk_in opening cinema strips (never blocks input)
      const top = this.add.rectangle(CENTER_X, 7, GAME_WIDTH, 14, 0x05060e, 0.92).setScrollFactor(0).setDepth(STAGE_DEPTHS.BANNER - 2);
      const topEdge = this.add.rectangle(CENTER_X, 14, GAME_WIDTH, 1, 0xffcf44, 0.9).setScrollFactor(0).setDepth(STAGE_DEPTHS.BANNER - 1);
      const bot = this.add.rectangle(CENTER_X, GAME_HEIGHT - 7, GAME_WIDTH, 14, 0x05060e, 0.92).setScrollFactor(0).setDepth(STAGE_DEPTHS.BANNER - 2);
      const botEdge = this.add.rectangle(CENTER_X, GAME_HEIGHT - 14, GAME_WIDTH, 1, 0xffcf44, 0.9).setScrollFactor(0).setDepth(STAGE_DEPTHS.BANNER - 1);
      this.stageTempObjs.push(top, topEdge, bot, botEdge);
      this.tweens.add({ targets: [top, topEdge], y: '-=16', duration: 420, ease: 'Quad.easeIn', onComplete: () => { top.destroy(); topEdge.destroy(); } });
      this.tweens.add({ targets: [bot, botEdge], y: '+=16', duration: 420, ease: 'Quad.easeIn', onComplete: () => { bot.destroy(); botEdge.destroy(); } });
      if (this.stageDef.id === 'w1-1') {
        // Delay Beat 1 onboarding tip until Stage Intro Card finishes (t = 2.1s) & stagger stage-start banter cleanly!
        this.tipDelayTimer = this.time.delayedCall(2100, () => {
          this.tipDelayTimer = null;
          if (this.defeatDramaMode === 'none' && !this.continueMode) {
            this.showOnboardingTip(1, 4200);
          }
        });
        this.stageStartBanterTimer = this.time.delayedCall(6600, () => {
          this.emitBanter('stage_start', this.stageDef.id);
        });
      } else {
        this.stageStartBanterTimer = this.time.delayedCall(2100, () => {
          this.emitBanter('stage_start', this.stageDef.id);
        });
      }
    }
  }

  private getOnboardingTipLabel(beat: 1 | 2): string {
    if (beat === 1) {
      const atk = formatPromptGlyph('attack');
      const jmp = formatPromptGlyph('jump');
      const sp = formatPromptGlyph('special');
      return `${atk}: HIT   ${jmp}: JUMP   ${sp}: SP / HOLD SUPER`;
    }
    const roll = formatPromptGlyph('dodge');
    const assist = formatPromptGlyph('assist');
    const assistTip = true ? `${assist}: ASSIST   ` : '';
    return `${roll}: ROLL   ${assistTip}2xFWD: SPRINT`;
  }

  private hideOnboardingTip(): void {
    this.tipTimer?.remove(false);
    this.tipTimer = null;
    this.activeTipBeat = 0;
    if (this.tipContainer?.active) {
      this.tipContainer.destroy();
    }
    this.tipContainer = null;
    this.tipText = null;
  }

  private showOnboardingTip(beat: 1 | 2, durationMs: number): void {
    if (!true) return;
    this.hideOnboardingTip();
    this.activeTipBeat = beat;
    const label = this.getOnboardingTipLabel(beat);
    const w = Math.min(GAME_WIDTH - 24, Math.max(300, label.length * 8 + 24));
    // Clean bottom-center placement (y = 338) clear of Intro Card & action lane (#169 Sec 2A #3)
    const container = this.add.container(CENTER_X, 338).setScrollFactor(0).setDepth(STAGE_DEPTHS.BANNER - 2).setAlpha(0);
    const bg = this.add.rectangle(0, 0, w, 18, 0x070914, 0.86).setStrokeStyle(1, 0x48e0f0, 0.8);
    const txt = this.add.bitmapText(0, 0, FONT_SMALL, label, 8).setOrigin(0.5).setTint(0xe8eefc);
    container.add([bg, txt]);
    this.tipContainer = container;
    this.tipText = txt;

    this.tweens.add({ targets: container, alpha: 1, duration: 200, ease: 'Quad.easeOut' });
    this.tipTimer = this.time.delayedCall(durationMs, () => {
      if (!container.active) return;
      this.tweens.add({
        targets: container,
        alpha: 0,
        duration: 240,
        onComplete: () => {
          if (container.active) container.destroy();
          if (this.tipContainer === container) {
            this.tipContainer = null;
            this.tipText = null;
            this.activeTipBeat = 0;
          }
        }
      });
    });
  }

  private showStageIntroCard(): void {
    const card = this.add.container(CENTER_X, 132).setScrollFactor(0).setDepth(STAGE_DEPTHS.BANNER).setAlpha(0);
    const plate = this.add.rectangle(0, 0, 354, 46, 0x070914, 0.86).setStrokeStyle(1, 0xf5b942);
    const title = this.add
      .bitmapText(0, -10, FONT_MED, `${this.stageDef.stageNumber}: ${this.stageDef.title}`, 12)
      .setOrigin(0.5)
      .setTint(0xffcf44);
    const sub = this.add
      .bitmapText(0, 10, FONT_SMALL, this.stageDef.subtitle, 8)
      .setOrigin(0.5)
      .setTint(0x48e0f0);
    card.add([plate, title, sub]);
    card.x = CENTER_X - 24;
    this.tweens.add({
      targets: card,
      x: CENTER_X,
      alpha: 1,
      duration: 240,
      ease: 'Quad.easeOut',
      onComplete: () => {
        this.time.delayedCall(1500, () => {
          if (!card.active) return;
          this.tweens.add({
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

  private buildOverlays(): void {
    this.continueOverlay = this.add.container(0, 0).setScrollFactor(0).setDepth(STAGE_DEPTHS.OVERLAY).setVisible(false);
    this.continueNumText = this.add.bitmapText(CENTER_X, CENTER_Y, FONT_SMALL, '10', 24).setOrigin(0.5).setTint(0xff4c4c);
    this.continueOverlay.add([
      this.add.rectangle(CENTER_X, CENTER_Y, GAME_WIDTH, GAME_HEIGHT, 0x05060e, 0.82),
      this.add.rectangle(CENTER_X, CENTER_Y, 310, 144, 0x120e1e).setStrokeStyle(2, 0xe63946),
      this.add.bitmapText(CENTER_X, CENTER_Y - 46, FONT_SMALL, 'CONTINUE?', 16).setOrigin(0.5).setTint(0xffcf44),
      this.continueNumText,
      this.add.bitmapText(CENTER_X, CENTER_Y + 46, FONT_MED, 'HIT / ENTER TO CONTINUE', 12).setOrigin(0.5).setTint(0xdbe2f4)
    ]);
  }

  /** Smooth 350ms-cooldown hit-zoom; never hard-snaps cam.zoom mid-yoyo (#163 Sec 3A #2). */
  private triggerHitZoom(scale: number, durationMs: number): void {
    if (!true || false) return;
    const cam = this.cameras?.main;
    if (!cam) return;
    const now = this.time.now;
    if (this.hitZoomTween !== null || now - this.lastHitZoomAtMs < 350) return;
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

  private spawnEnemy(sp: WaveEnemySpawn, lockMinX: number, lockMaxX: number): void {
    const def = ENEMY_DEFS[sp.type];
    let x = sp.side === 'left' ? lockMinX - 44 : lockMaxX + 44;
    if (def.isBoss && sp.side === 'right') {
      x = Math.min(lockMaxX + 36, Math.round(this.cameraDirector.scrollX + GAME_WIDTH + 32));
    }
    const enemy = new EnemyEntity(
      this,
      sp.type,
      x,
      Math.max(this.stageDef.walkMinY, Math.min(this.stageDef.walkMaxY, sp.groundY)),
      settingsStore.get().difficulty,
      sp.nameOverride
    );
    enemy.onGroundImpact = (gx, gy, heavy) => this.handleGroundImpact(gx, gy, heavy);
    enemy.onWallBounce = (wx, gy, wz, wallSide) => this.handleWallBounce(wx, gy, wz, wallSide);
    enemy.onDefeatBurst = (en, stage) => this.handleEnemyDefeatBurst(en, stage);
    if (this.cameraDirector.activeWave?.isScriptedDefeatWave && sp.type === 'baki') {
      enemy.scriptedInvincibleFloor = 0.42;
      enemy.attackCooldownMs = 280;
    }
    // Somebody who is asleep did not just walk in.
    if (def.brain === 'sleeper' && def.bystander) {
      enemy.placeInArena(lockMinX + (lockMaxX - lockMinX) * (sp.side === 'left' ? 0.35 : 0.72));
    }
    this.enemies.push(enemy);
    if (enemy.def.isBoss) this.lastHitEnemy = enemy;
  }

  private spawnBiker(bk: BikerSpawn, lockMinX: number, lockMaxX: number): void {
    const biker = new BikerEnemy(
      this,
      bk.kind,
      bk.side,
      lockMinX,
      lockMaxX,
      Math.max(this.stageDef.walkMinY + 8, Math.min(this.stageDef.walkMaxY - 8, bk.groundY)),
      bk.dismountType
    );
    this.bikers.push(biker);
  }

  private updatePickupHints(): void {
    for (let i = 0; i < this.pickups.length; i++) {
      const pk = this.pickups[i];
      if (pk.collected) continue;
      let hint: 'PICK' | 'SWAP' | null = null;
      let slot: 0 | 1 = 0;
      for (let j = 0; j < this.fighters.length; j++) {
        const f = this.fighters[j];
        if (f.state === 'ko' || this.playerDownWaiting[f.playerIndex]) continue;
        // Unified 44x28 pickup hint & grab radius (#163 Sec 3B #1)
        if (Math.abs(pk.worldX - f.worldX) <= 44 && Math.abs(pk.groundY - f.groundY) <= 28) {
          slot = f.playerIndex;
          hint = pk.def.kind === 'weapon' && f.equippedWeapon ? 'SWAP' : 'PICK';
          break;
        }
      }
      pk.setHint(hint, slot);
    }
  }

  private handleFighterKO(fighter: FighterEntity): void {
    if (this.superSlowMoOwner === fighter.playerIndex) {
      this.superSlowMoMs = 0;
      this.superSlowMoOwner = null;
    }
    if (this.cameraDirector.activeWave?.isScriptedDefeatWave) {
      fighter.hp = 1;
      this.bossDirector.triggerScriptedDefeat();
      return;
    }
    const next = this.fighterCtrl.getNextLivingTeammate(fighter.playerIndex, fighter.fighterId);
    if (next) {
      fighter.swapTo(next);
      fighter.invulnMs = 1100;
      fighter.respawnBlinkMs = 1100;
      this.popups.show(`${FIGHTER_MAP[next].shortName}!`, fighter.worldX, fighter.groundY - 84, 0xffcf44);
      fmSynth.sfx('swap');
      this.emitBanter('hero_swap', next, next);
      return;
    }
    const pState = sessionStore.state.players[fighter.playerIndex];
    if (pState.lives > 1) {
      pState.lives -= 1;
      for (let i = 0; i < pState.team.length; i++) {
        const m = pState.team[i];
        m.hp = m.maxHp;
        m.ko = false;
        m.pendingRegen = 0;
      }
      this.superMeter.refill(fighter.playerIndex, QUICK_SPECIAL_COST);
      fighter.swapTo(pState.team[0].id);
      fighter.invulnMs = 1800;
      fighter.respawnBlinkMs = 1800;
      this.popups.show('TRY AGAIN!', fighter.worldX, fighter.groundY - 84, 0x48e0f0);
      return;
    }

    this.playerDownWaiting[fighter.playerIndex] = true;
    const allDown = this.fighters.every((f) => this.playerDownWaiting[f.playerIndex]);
    if (!allDown) {
      fighter.sprite.setVisible(false);
      fighter.shadow.setVisible(false);
      this.popups.show(`P${fighter.playerIndex + 1} ${playerGlyph('attack', fighter.playerIndex)}: REJOIN`, fighter.worldX, fighter.groundY - 84, 0xff4c4c);
      return;
    }

    this.continueMode = true;
    this.continueSeconds = 10;
    this.continueAccum = 0;
    this.continueOverlay.setVisible(true);
    this.bossDirector.combatIntensityLevel = 0;
    fmSynth.setCombatIntensity(0);
    fmSynth.playTrack('game_over');
  }

  private beginVictoryHold(holdMs: number, wasBoss: boolean): void {
    this.defeatDramaMode = 'victory_hold';
    this.victoryHoldMs = holdMs;
    this.bossDirector.combatIntensityLevel = 0;
    fmSynth.setCombatIntensity(0);
    fmSynth.playTrack('stage_clear');
    const lead = this.fighters[0];
    const px = lead ? lead.worldX : this.cameraDirector.scrollX + CENTER_X;
    const py = lead ? lead.groundY - 96 : 168;
    this.popups.show(wasBoss ? 'BOSS DEFEATED!' : 'STAGE CLEAR!', px, py, 0xffcf44);

    // Productized P42: hero_spotlight victory flourish
    if (!this.victoryFlourishTriggered && lead) {
      this.victoryFlourishTriggered = true;
      const spot = this.add.ellipse(Math.round(lead.worldX), Math.round(lead.groundY - 40), 120, 120, 0x05060e, 0.28).setDepth(lead.groundY - 2);
      this.stageTempObjs.push(spot);
      for (let i = 0; i < 14; i++) {
        const cx = Math.round(lead.worldX + (Math.random() - 0.5) * 140);
        const cy = Math.round(lead.groundY - 12 - Math.random() * 20);
        const cf = this.add.rectangle(cx, cy, 3, 3, i % 2 === 0 ? 0xffcf44 : 0x48e0f0, 0.95).setDepth(lead.groundY + 5);
        this.tweens.add({
          targets: cf,
          y: cy - 60 - Math.random() * 40,
          alpha: 0,
          duration: 680 + Math.random() * 220,
          onComplete: () => cf.destroy()
        });
      }
    }
  }

  private clearHitstopVibration(): void {
    if (this.hitstopVictims.length === 0) return;
    for (let i = 0; i < this.hitstopVictims.length; i++) {
      const v = this.hitstopVictims[i];
      if (!v.dead && v.state !== 'dying') {
        v.jitterOffsetX = 0;
        v.sprite.x = Math.round(v.worldX);
      }
    }
    this.hitstopVictims.length = 0;
  }

  private updatePlayerMarkers(): void {
    if (!this.playerMarkers.length) return;
    const [a, b] = this.fighters;
    const distance = Math.abs(a.worldX - b.worldX);
    const show = !this.playerDownWaiting[0] && !this.playerDownWaiting[1] &&
      (distance < 96 || a.fighterId === b.fighterId);
    for (let i = 0; i < 2; i++) {
      const fighter = this.fighters[i];
      const marker = this.playerMarkers[i].setVisible(show);
      if (!show) continue;
      const side = (a.worldX <= b.worldX) === (i === 0) ? -1 : 1;
      const x = fighter.worldX + side * Math.max(0, (26 - distance) / 2);
      const y = fighter.groundY - fighter.z - fighter.sizeProfile.popupOffsetY;
      marker.setPosition(Math.round(x), Math.round(Math.max(66, y)));
    }
  }

  private applyCameraAndShake(dtMs: number): void {
    this.updatePlayerMarkers();
    const sx = Math.round(this.cameraDirector.scrollX);
    let shakeOx = 0;
    let shakeOy = 0;

    if (this.shakeTimerMs > 0) {
      this.shakeTimerMs = Math.max(0, this.shakeTimerMs - dtMs);
      const decay = this.shakeDurationMs > 0 ? this.shakeTimerMs / this.shakeDurationMs : 0;
      const eff = this.shakeIntensity * (0.25 + 0.75 * decay);
      shakeOx = Math.round((Math.random() * 2 - 1) * eff);
      shakeOy = Math.round((Math.random() * 2 - 1) * Math.min(2.2, eff * 0.65));
      if (this.shakeTimerMs <= 0) {
        this.shakeIntensity = 0;
        this.shakeDurationMs = 0;
        shakeOx = 0;
        shakeOy = 0;
      }
    }

    let kickOx = 0;
    if (this.cameraKickMs > 0) {
      this.cameraKickMs = Math.max(0, this.cameraKickMs - dtMs);
      kickOx = Math.round(this.cameraKickX * (this.cameraKickMs / 90));
      if (this.cameraKickMs <= 0) this.cameraKickX = 0;
    }

    if (this.cameras?.main) {
      this.cameras.main.scrollX = sx + shakeOx + kickOx;
      this.cameras.main.scrollY = shakeOy;
    }
    const lead = this.fighters[0];
    const laneNorm = lead
      ? ((lead.groundY - this.stageDef.walkMinY) / Math.max(1, this.stageDef.walkMaxY - this.stageDef.walkMinY)) * 2 - 1
      : 0;
    this.parallax.update(dtMs, sx + shakeOx, this.cameraDirector.isLocked(), shakeOy, laneNorm);
    if (this.fgTileRef) {
      this.fgTileRef.tilePositionX += 160;
    }
    this.updateWetStreetReflections();
  }

  private updateWetStreetReflections(): void {
    const tint = REFLECTION_TINT[this.stageDef.visuals.mood];
    if (tint === undefined) {
      if (this.floorReflections.size > 0) {
        for (const r of this.floorReflections.values()) r.destroy();
        this.floorReflections.clear();
      }
      return;
    }

    // Productized P21: subtle_mirror (fighters + bosses only, zero ripple shimmer)
    const baseAlpha = 0.14;
    const seen = new Set<object>();

    const syncRef = (
      owner: object,
      src: Phaser.GameObjects.Sprite,
      groundY: number,
      z: number,
      alphaScale: number
    ) => {
      if (!src.active || !src.visible) return;
      seen.add(owner);
      let ref = this.floorReflections.get(owner);
      if (!ref || !ref.active) {
        ref = this.add.sprite(src.x, groundY + 3, src.texture.key, src.frame?.name ?? 0);
        ref.setDepth(STAGE_DEPTHS.ROAD_FX + 0.8);
        this.floorReflections.set(owner, ref);
      } else if (ref.texture.key !== src.texture.key || ref.frame.name !== src.frame?.name) {
        ref.setTexture(src.texture.key, src.frame?.name ?? 0);
      }
      const heightFade = Math.max(0.2, 1 - z / 130);
      ref.setOrigin(src.originX, src.originY);
      ref.setFlipX(src.flipX);
      ref.setScale(src.scaleX, -src.scaleY * 0.72);
      ref.setPosition(Math.round(src.x), Math.round(groundY + 3 + z * 0.65));
      ref.setTint(tint);
      ref.setAlpha(baseAlpha * heightFade * alphaScale * src.alpha);
      ref.setDepth(STAGE_DEPTHS.ROAD_FX + 0.8);
    };

    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i];
      if (f.state !== 'ko' && !this.playerDownWaiting[f.playerIndex]) {
        syncRef(f, f.sprite, f.groundY, f.z, 1);
      }
    }

    let enemyRefs = 0;
    for (let i = 0; i < this.enemies.length && enemyRefs < 2; i++) {
      const en = this.enemies[i];
      if (en.dead || en.state === 'dying' || !en.def.isBoss) continue;
      syncRef(en, en.sprite, en.groundY, en.z, 1);
      enemyRefs += 1;
    }

    for (const [owner, ref] of this.floorReflections) {
      if (!seen.has(owner)) {
        ref.destroy();
        this.floorReflections.delete(owner);
      }
    }
  }

  private resolveSpecialProjectile(proj: ProjectileEntity): void {
    const grantMeter = !this.noSuperMeterProjectiles.has(proj);
    const isComet = proj.kind === 'star_comet';
    const armorDmg = this.lightArmorProjectiles.has(proj) ? 1 : isComet ? proj.armorDamage : 2;

    // 1. Enemies
    for (let i = 0; i < this.enemies.length; i++) {
      const en = this.enemies[i];
      if (en.isUntouchable() || proj.hitIds.has(en)) continue;
      const sp = en.sizeProfile;
      if (Math.abs(en.worldX - proj.worldX) <= sp.hurtboxRadiusX + 16 && Math.abs(en.groundY - proj.groundY) <= sp.hurtboxDepthY + 12) {
        proj.hitIds.add(en);
        const effDmg = isComet
          ? Math.max(1, Math.round(proj.damage * (en.def.isBoss ? proj.bossDamageMult : 1.0)))
          : proj.damage;
        const knock = isComet ? en.hp - effDmg <= 0 || Math.abs(proj.groundY - (this.fighters[proj.playerIndex]?.groundY ?? proj.groundY)) <= 4 : true;
        const res = en.takeDamage(effDmg, proj.facing, knock, true, armorDmg);
        if (!this.hitstopVictims.includes(en)) this.hitstopVictims.push(en);
        const fxY = en.groundY + sp.hitFxOffsetY;
        const popY = en.groundY - sp.popupOffsetY;
        this.combat.spawnFx('hit_heavy', en.worldX, fxY, proj.facing === -1, undefined, en.groundY + 8, sp.hitFlashScale);
        this.combat.spawnImpactSparks(en.worldX, fxY, proj.facing, 0xffe066, 5);
        if (res.armorBroken) {
          fmSynth.sfx('armor_break');
          if (true) {
            this.popups.show('ARMOR BREAK!', en.worldX, popY, 0xfacc15);
          }
          this.bossDirector.onArmorBreak(en);
          this.triggerHitZoom(1.028, 115);
          if (grantMeter) {
            this.addSuperMeter(proj.playerIndex, 'specialEvent');
          }
        } else if (res.armored) {
          fmSynth.sfx('armor_absorb');
          if (true) {
            this.popups.show('ARMOR!', en.worldX, popY, 0xf59e0b);
          }
        } else if (res.poiseCounter) {
          fmSynth.sfx('armor_absorb');
          if (true) {
            this.popups.show('POISE!', en.worldX, popY, 0xfacc15);
          }
        } else {
          fmSynth.sfx('hit_heavy');
          if (grantMeter) {
            this.addSuperMeter(proj.playerIndex, 'heavyHit');
          }
        }
        this.applyHitstop(48);
        this.addShake(2.2, 100);
        this.combat.showDamageNumber(effDmg, en.worldX, fxY - 12, proj.kind !== 'corvid_swoop');
        this.registerComboHit(proj.playerIndex, grantMeter);
        this.lastHitEnemy = en;
        this.bossDirector.checkBossTriggers(en);
        if (res.killed && en.hp <= 0) {
          this.combat.awardScoreAndCheck1Up(proj.playerIndex, en.def.scoreValue, en.worldX, en.groundY - 96);
          this.popups.show(`+${en.def.scoreValue}`, en.worldX, popY, 0xffe066);
          fmSynth.sfx('ko_groan');
          if (en.def.isFinalBoss) this.clearEnemyHazardsOnFinalClear();
          this.checkFinalDefeatDrama(en);
        }
        if (!proj.piercing) {
          proj.destroy();
          return;
        }
      }
    }

    // 2. Bikers
    for (let i = 0; i < this.bikers.length; i++) {
      const bk = this.bikers[i];
      if (bk.dead || bk.state !== 'charge' || proj.hitIds.has(bk)) continue;
      if (Math.abs(bk.worldX - proj.worldX) <= 44 && Math.abs(bk.groundY - proj.groundY) <= 28) {
        proj.hitIds.add(bk);
        if (bk.knockedOffRider()) {
          fmSynth.sfx('hit_heavy');
          this.combat.spawnFx('hit_heavy', bk.worldX, bk.groundY - 38, proj.facing === -1);
          this.combat.awardScoreAndCheck1Up(proj.playerIndex, 600, bk.worldX, bk.groundY - 92);
          this.popups.show('DISMOUNT! +600', bk.worldX, bk.groundY - 82, 0xffcf44);
          if (grantMeter) {
            this.addSuperMeter(proj.playerIndex, 'specialEvent');
          }
          this.registerComboHit(proj.playerIndex, grantMeter);
          const dis = new EnemyEntity(this, bk.dismountType, bk.worldX, bk.groundY, settingsStore.get().difficulty);
          dis.onGroundImpact = (gx, gy, heavy) => this.handleGroundImpact(gx, gy, heavy);
          dis.onWallBounce = (wx, gy, wz, wallSide) => this.handleWallBounce(wx, gy, wz, wallSide);
          dis.onDefeatBurst = (en, stage) => this.handleEnemyDefeatBurst(en, stage);
          dis.takeDamage(1, bk.dir === 1 ? -1 : 1, true, true);
          this.enemies.push(dis);
          if (!proj.piercing) {
            proj.destroy();
            return;
          }
        }
      }
    }

    // 3. Seagull (W1-2 Easter Egg!)
    if (this.seagull && !this.seagull.dead && this.seagull.state === 'swoop' && !proj.hitIds.has(this.seagull)) {
      if (Math.abs(this.seagull.worldX - proj.worldX) <= 44 && Math.abs(this.seagull.groundY - proj.groundY) <= 34) {
        proj.hitIds.add(this.seagull);
        this.seagull.scareAway();
        this.combat.awardScoreAndCheck1Up(proj.playerIndex, 500, this.seagull.worldX, this.seagull.groundY - 82);
        this.combat.spawnFx('hit_light', this.seagull.worldX, this.seagull.groundY - this.seagull.z);
        this.popups.show('NOT MY HAGGIS! +500', this.seagull.worldX, this.seagull.groundY - 72, 0x38bdf8);
        const cx = Math.max(this.cameraDirector.getMinPlayerX(), Math.min(this.cameraDirector.getMaxPlayerX(), this.seagull.worldX));
        const cy = Math.max(this.stageDef.walkMinY, Math.min(this.stageDef.walkMaxY, this.seagull.groundY));
        this.pickups.push(new PickupEntity(this, 'cassette', cx, cy, true));
        if (!proj.piercing) {
          proj.destroy();
          return;
        }
      }
    }

    // 4. Breakable props
    for (let i = 0; i < this.props.length; i++) {
      const prop = this.props[i];
      if (prop.broken || proj.hitIds.has(prop)) continue;
      if (Math.abs(prop.worldX - proj.worldX) <= 30 && Math.abs(prop.groundY - proj.groundY) <= 24) {
        proj.hitIds.add(prop);
        this.combat.hitProp(prop, proj.damage, proj.facing, proj.playerIndex);
        if (!proj.piercing) {
          proj.destroy();
          return;
        }
      }
    }
  }

  private emitHudSnapshot(): void {
    const snapshot = this.hud.snapshot(
      this.timeLeft, this.comboCount, this.comboTimerMs, getComboRank(this.comboCount).label,
      // The name banner introduces a boss. Until then the health bar must not give it away.
      this.bossDirector.isEntranceActive() && !this.bossDirector.bossBanner ? null : this.lastHitEnemy
    );
    this.events.emit('hud:update', snapshot);
  }

  /**
   * Advances the live non-freezing Boss & Final-Enemy Defeat Drama (#166 / #169 Sec 1B):
   * rain, camera shake decay, enemy physics/collapse, boss bursts, hero landing, and HUD all stay live!
   */
  private updateDefeatDrama(dtMs: number): void {
    this.defeatDramaElapsedMs += dtMs;
    let simScale = 1.0;
    if (this.defeatDramaMode === 'boss_final') {
      if (this.defeatDramaElapsedMs < 750) {
        simScale = 0.28;
      } else if (this.defeatDramaElapsedMs < 1550) {
        simScale = Phaser.Math.Linear(0.28, 1.0, (this.defeatDramaElapsedMs - 750) / 800);
      }
    } else if (this.defeatDramaMode === 'normal_final') {
      simScale = this.defeatDramaElapsedMs < 240 ? 0.55 : 1.0;
    }

    const simDtMs = dtMs * simScale;
    const simDtSec = simDtMs / 1000;
    const minPX = this.cameraDirector.getMinPlayerX();
    const maxPX = this.cameraDirector.getMaxPlayerX();

    // Let heroes finish airborne landings smoothly; once in victory_hold & grounded, strike victory pose!
    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i];
      if (this.playerDownWaiting[f.playerIndex]) continue;
      if (this.defeatDramaMode === 'victory_hold' && f.z <= 0 && f.state !== 'victory') {
        f.vx = 0;
        f.vy = 0;
        f.setState('victory', 2000);
        f.playAnim('victory', false);
      } else if (f.state !== 'victory') {
        // Gently decay leftover walk/blitz/attack momentum during slow-mo finish
        if (f.isAttackLockedState() || f.state === 'weapon_shoot' || f.state === 'dodge') {
          f.stateTimerMs -= simDtMs;
          if (f.stateTimerMs <= 0 && f.z <= 0) {
            f.vx = 0;
            f.vy = 0;
            f.setState('idle', 0);
            f.playAnim('idle', true);
          }
        }
      }
      f.updateVisuals(simDtSec, simDtMs, this.stageDef.walkMinY, this.stageDef.walkMaxY, minPX, maxPX);
    }

    // Keep dying boss & minions animating cleanly (passing real dtMs for exact stagger/collapse schedule!)
    compactInPlace(this.enemies, keepAliveEnemy);
    for (let i = 0; i < this.enemies.length; i++) {
      const en = this.enemies[i];
      en.updateAI(
        simDtSec,
        simDtMs,
        null,
        this.cameraDirector.lockMinX,
        this.cameraDirector.lockMaxX,
        this.stageDef.walkMinY,
        this.stageDef.walkMaxY,
        false,
        this.enemyAiCallbacks,
        dtMs
      );
    }
    compactInPlace(this.enemies, keepAliveEnemy);

    // Keep bikers, props, pickups, teamAssist, projectiles & camera/weather LIVE!
    compactInPlace(this.bikers, keepAliveBiker);
    for (let i = 0; i < this.bikers.length; i++) {
      this.bikers[i].update(
        simDtSec,
        simDtMs,
        this.cameraDirector.lockMinX,
        this.cameraDirector.lockMaxX,
        this.onBikerSmoke,
        this.cameraDirector.scrollX
      );
    }
    this.teamAssist.update(simDtSec, simDtMs, this.enemies);
    for (let i = 0; i < this.props.length; i++) this.props[i].update(dtMs);
    for (let i = 0; i < this.pickups.length; i++) this.pickups[i].update(simDtSec, simDtMs, minPX, maxPX);
    compactInPlace(this.pickups, keepUncollectedPickup);
    for (let i = 0; i < this.projectiles.length; i++) {
      const proj = this.projectiles[i];
      proj.update(simDtSec, simDtMs);
    }
    compactInPlace(this.projectiles, keepActiveProjectile);

    this.bossDirector.updateBannerTimer(dtMs);
    this.applyCameraAndShake(dtMs);
    this.emitHudSnapshot();

    const anyDying = this.enemies.some((e) => !e.dead && e.state === 'dying');
    if (this.defeatDramaMode === 'boss_final') {
      if (!anyDying && this.defeatDramaElapsedMs >= 1550) {
        this.beginVictoryHold(800, true);
      }
    } else if (this.defeatDramaMode === 'normal_final') {
      if (!anyDying && this.defeatDramaElapsedMs >= 880) {
        this.beginVictoryHold(950, false);
      }
    } else if (this.defeatDramaMode === 'victory_hold') {
      this.victoryHoldMs -= dtMs;
      if (this.victoryHoldMs <= 0) {
        this.scene.stop('HudScene');
        transitionToScene(
          this,
          'StageClearScene',
          {
            stageId: this.stageDef.id,
            timeLeft: Math.floor(this.timeLeft),
            stageScore: sessionStore.results.stageScore
          },
          240
        );
      }
    }
  }

  public describeForFeedback(): SceneReport {
    const cam = this.cameraDirector;
    const at = (x: number, y: number): [number, number] => [Math.round(x - cam.scrollX), Math.round(y)];
    const actors: ActorReport[] = [
      ...this.fighters.map((f) => ({
        who: `P${f.playerIndex + 1} ${f.fighterId}`,
        state: f.state,
        hp: Math.round(f.hp),
        at: at(f.worldX, f.groundY - f.z),
        ...(f.equippedWeapon ? { weapon: f.equippedWeapon } : {})
      })),
      ...this.enemies.filter((e) => !e.dead).map((e) => ({
        who: `enemy ${e.def.type}`,
        state: e.state,
        hp: Math.round(e.hp),
        at: at(e.worldX, e.groundY - e.z)
      })),
      ...this.props
        .filter((p) => !p.broken && Math.abs(p.worldX - cam.scrollX - CENTER_X) < CENTER_X)
        .map((p) => ({ who: `prop ${p.propType}`, at: at(p.worldX, p.groundY) }))
    ];
    const wave = this.stageDef.waves[cam.currentWaveIndex];
    const waveLabel = cam.activeWave?.isBossWave ? 'BOSS' : `WAVE ${Math.min(cam.currentWaveIndex + 1, this.stageDef.waves.length)}`;
    return {
      summary: `${this.stageDef.stageNumber} ${this.stageDef.title} / ${waveLabel}`,
      replay: `?stage=${this.stageDef.id}${cam.activeWave?.isBossWave ? `&boss=${this.stageDef.waves.slice(0, cam.currentWaveIndex + 1).filter((w) => w.isBossWave).length}` : ''}`,
      wave: cam.activeWave?.id ?? wave?.id,
      cameraX: Math.round(cam.scrollX),
      timeLeft: Math.floor(this.timeLeft),
      combo: this.comboCount,
      players: sessionStore.state.players
        .filter((p) => p.active)
        .map((p) => ({ lives: p.lives, score: p.score, team: p.team.map((m) => `${m.id} ${Math.round(m.hp)}`).join(', ') })),
      ...(this.bossDirector.isEntranceActive() ? { bossEntrance: true } : {}),
      actors
    };
  }

  public update(_time: number, delta: number): void {
    if (isSceneTransitioning(this)) return;
    const rawDtMs = Math.min(delta, 50);
    let dtMs = rawDtMs;
    if (this.evadeSlowMoMs > 0) {
      this.evadeSlowMoMs = Math.max(0, this.evadeSlowMoMs - rawDtMs);
      dtMs = rawDtMs * 0.38;
    }
    const dtSec = dtMs / 1000;
    const superActive = this.superSlowMoMs > 0;
    if (superActive) {
      this.superSlowMoMs = Math.max(0, this.superSlowMoMs - rawDtMs);
      if (this.superSlowMoMs === 0) this.superSlowMoOwner = null;
    }
    const worldSlowScale = superActive ? 0.14 : 1.0;
    const worldDtMs = dtMs * worldSlowScale;
    const worldDtSec = worldDtMs / 1000;

    if (this.pauseGuardMs > 0) this.pauseGuardMs = Math.max(0, this.pauseGuardMs - dtMs);
    if (this.needStarPulseMs[0] > 0) this.needStarPulseMs[0] = Math.max(0, this.needStarPulseMs[0] - dtMs);
    if (this.needStarPulseMs[1] > 0) this.needStarPulseMs[1] = Math.max(0, this.needStarPulseMs[1] - dtMs);

    if (this.continueMode) {
      const isCoop = sessionStore.state.twoPlayer;
      const inp1 = this.inputMgr.poll(0, isCoop, this.time.now);
      const inp2 = isCoop ? this.inputMgr.poll(1, true, this.time.now) : null;
      this.continueAccum += dtMs;
      if (this.continueAccum >= 1000) {
        this.continueAccum -= 1000;
        this.continueSeconds -= 1;
        fmSynth.sfx(this.continueSeconds > 0 ? 'arcade_countdown' : 'score_tick');
      }
      this.continueNumText.setText(String(Math.max(0, this.continueSeconds)));
      const p1Pressed = inp1.justAttack || inp1.justStart;
      const p2Pressed = Boolean(inp2 && (inp2.justAttack || inp2.justStart));
      if (p1Pressed || p2Pressed) {
        for (let i = 0; i < this.fighters.length; i++) {
          const f = this.fighters[i];
          if (this.playerDownWaiting[f.playerIndex] || !isCoop) {
            sessionStore.continuePlayer(f.playerIndex);
            this.superMeter.refill(f.playerIndex, QUICK_SPECIAL_COST);
            this.playerDownWaiting[f.playerIndex] = false;
            f.sprite.setVisible(true);
            f.shadow.setVisible(true);
            f.swapTo(sessionStore.state.players[f.playerIndex].activeFighter);
            f.invulnMs = 1800;
            f.respawnBlinkMs = 1800;
          }
        }
        this.continueMode = false;
        this.continueOverlay.setVisible(false);
        this.bossDirector.restoreStageMusic();
        return;
      }
      if (this.continueSeconds <= 0) {
        sessionStore.results.finish(settingsStore.get().difficulty, this.stageDef.worldIndex + 1);
        this.scene.stop('HudScene');
        transitionToScene(this, 'TitleScene', undefined, 200);
      }
      return;
    }

    // Hitstop: keep polling inputs into latch buffer + micro-vibrate struck enemies + smoothly decay 2D shake!
    if (this.hitstopMs > 0) {
      this.hitstopMs -= dtMs;
      const isCoop = sessionStore.state.twoPlayer;
      for (let i = 0; i < this.fighters.length; i++) {
        this.inputMgr.pollDuringHitstop(this.fighters[i].playerIndex, isCoop, this.time.now);
      }
      if (this.hitstopMs > 0 && this.hitstopVictims.length > 0) {
        const jx = Math.floor(this.hitstopMs / 18) % 2 === 0 ? 2 : -2;
        for (let i = 0; i < this.hitstopVictims.length; i++) {
          const v = this.hitstopVictims[i];
          if (!v.dead) {
            v.jitterOffsetX = jx;
            v.sprite.x = Math.round(v.worldX) + jx;
          }
        }
      } else {
        this.clearHitstopVibration();
      }
      this.applyCameraAndShake(dtMs);
      return;
    }
    this.clearHitstopVibration();

    // Live Non-Freezing Boss & Final-Enemy Defeat Drama (#166 / #169 Sec 1B)
    if (this.defeatDramaMode !== 'none') {
      this.updateDefeatDrama(dtMs);
      return;
    }

    if (this.bossDirector.updateScriptedDefeat(dtSec, dtMs)) {
      return;
    }

    const isCoop = sessionStore.state.twoPlayer;
    const inp1 = this.inputMgr.poll(0, isCoop, this.time.now);
    const inp2 = isCoop && this.fighters.length > 1 ? this.inputMgr.poll(1, true, this.time.now) : null;

    // Boss entrance: combat holds while the boss walks on and says its line (skip on Attack/Start).
    if (this.bossDirector.isEntranceActive()) {
      const skip = inp1.justAttack || inp1.justStart || Boolean(inp2 && (inp2.justAttack || inp2.justStart));
      if (this.bossDirector.updateEntrance(dtSec, dtMs, skip)) {
        this.holdForEntrance(dtSec, dtMs);
        return;
      }
    }

    // Proper Phaser scene pause (ESC / Gamepad Start / P1-P2 Start; pauses BOTH HudScene & StageScene cleanly!)
    const p1Pause = inp1.justPause;
    const p2Pause = inp2?.justPause;
    if (this.pauseGuardMs <= 0 && (this.inputMgr.isEscJustDown() || p1Pause || p2Pause)) {
      this.pauseGuardMs = 180;
      const data: PauseSceneData = {
        stageId: this.stageDef.id,
        stageTitle: `${this.stageDef.stageNumber}: ${this.stageDef.title}`,
        parentSceneKey: 'StageScene',
        hasHudScene: true
      };
      if (this.scene.isActive('HudScene')) {
        this.scene.pause('HudScene');
      }
      this.scene.pause('StageScene');
      this.scene.launch('PauseScene', data);
      return;
    }

    if (this.comboTimerMs > 0) {
      this.comboTimerMs -= dtMs;
      if (this.comboTimerMs <= 0) {
        if (this.comboCount >= 3) {
          const rank = getComboRank(this.comboCount);
          const bonus = this.comboCount * 50;
          const hero = this.fighters[this.comboLastPlayer] ?? this.fighters[0];
          const px = hero ? hero.worldX : this.cameraDirector.scrollX + CENTER_X;
          const py = hero ? hero.groundY - 96 : 160;
          this.combat.awardScoreAndCheck1Up(this.comboLastPlayer, bonus, px, py - 14);
          this.popups.show(`${rank.label} +${bonus}`, px, py, 0x48e0f0);
        }
        this.comboCount = 0;
        this.comboLastTier = 0;
        this.highComboBanterMilestone = 0;
      }
    }

    // Classic SoR2 arcade-second cadence (1300ms/tick) matched to spacious stages
    if (this.timeLeft > 0 && !this.cameraDirector.allWavesCleared) {
      this.timeAccum += dtMs;
      if (this.timeAccum >= 1300) {
        this.timeAccum -= 1300;
        this.timeLeft -= 1;
        if (this.timeLeft <= 10 && this.timeLeft > 0) {
          fmSynth.sfx('arcade_countdown');
        }
      }
    }
    this.bossDirector.updateBannerTimer(dtMs);

    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i];
      const isSuperOwner = superActive && this.superSlowMoOwner === f.playerIndex;
      const pace = this.slowedMs[f.playerIndex] > 0 ? 0.55 : 1;
      this.slowedMs[f.playerIndex] = Math.max(0, this.slowedMs[f.playerIndex] - dtMs);
      const fDtMs = (isSuperOwner ? dtMs : worldDtMs) * pace;
      const fDtSec = (isSuperOwner ? dtSec : worldDtSec) * pace;
      const fInp = f.playerIndex === 0 ? inp1 : (inp2 ?? undefined);
      this.fighterCtrl.handlePlayerControl(f, fDtSec, fDtMs, fInp);
      if (!this.playerDownWaiting[f.playerIndex]) {
        const mate = this.fighters[1 - i];
        const partnerX = mate && !this.playerDownWaiting[mate.playerIndex] ? mate.worldX : undefined;
        f.hudSuperRatio = this.superMeter.getRatio(f.playerIndex);
        f.hudSuperThreshold = this.superMeter.getSuperCost() / SUPER_METER_MAX;
        f.updateVisuals(fDtSec, fDtMs, this.stageDef.walkMinY, this.stageDef.walkMaxY,
          this.cameraDirector.getMinPlayerX(partnerX), this.cameraDirector.getMaxPlayerX(partnerX));
        this.combat.resolveFighterAttack(f, this.enemies, this.bikers, this.props, this.seagull);
        if (this.fighters.length === 2) {
          const partner = this.fighters[1 - i];
          if (partner && !this.playerDownWaiting[partner.playerIndex]) {
            this.combat.resolveCoopFriendlyFire(f, partner);
          }
        }
      }
    }

    // Update active drive-by Tag Assist cameos
    this.teamAssist.update(dtSec, dtMs, this.enemies);

    // Cheeky Glasgow Stage 1-2 food-stealing seagull (locks exact PickupEntity ref!)
    if (this.stageDef.hasSeagull) {
      this.seagullCooldownMs -= dtMs;
      if (!this.seagull && this.seagullCooldownMs <= 0) {
        let food: PickupEntity | null = null;
        for (let i = 0; i < this.pickups.length; i++) {
          const pk = this.pickups[i];
          if (!pk.collected && pk.def.kind === 'heal' && Math.abs(pk.worldX - (this.cameraDirector.scrollX + CENTER_X)) < 210) {
            food = pk;
            break;
          }
        }
        if (food) {
          this.seagullTimerMs += dtMs;
          if (this.seagullTimerMs >= 3200) {
            this.seagull = new SeagullEntity(this, this.cameraDirector.scrollX - 36, food.worldX, food.groundY, food);
            this.seagullTimerMs = 0;
            this.seagullCooldownMs = 12000;
          }
        }
      }
      if (this.seagull) {
        const stole = this.seagull.update(dtSec);
        const tgt = this.seagull.targetPickup;
        if (stole && tgt && !tgt.collected) {
          this.popups.show('YOINK!', tgt.worldX, tgt.groundY - 40, 0xffaa33);
          tgt.destroy();
        }
        if (this.seagull.dead) this.seagull = null;
      }
    }

    // Bikers update + hit check against players (480x360 scaled, viewport-aware warning!)
    compactInPlace(this.bikers, keepAliveBiker);
    for (let i = 0; i < this.bikers.length; i++) {
      const bk = this.bikers[i];
      bk.update(
        worldDtSec,
        worldDtMs,
        this.cameraDirector.lockMinX,
        this.cameraDirector.lockMaxX,
        this.onBikerSmoke,
        this.cameraDirector.scrollX
      );
      if (bk.state === 'charge') {
        for (let j = 0; j < this.fighters.length; j++) {
          const f = this.fighters[j];
          if (this.playerDownWaiting[f.playerIndex] || bk.hitPlayerSet.has(f)) continue;
          if (Math.abs(f.worldX - bk.worldX) <= 42 && Math.abs(f.groundY - bk.groundY) <= 20 && f.z < 26) {
            bk.hitPlayerSet.add(f);
            if (f.tryJustEvade()) {
              this.handleJustEvade(f);
            } else if (f.takeDamage(14, bk.dir, true)) {
              this.addSuperMeter(f.playerIndex, 'damageTaken');
              fmSynth.sfx('hit_heavy');
              this.combat.spawnFx('hit_heavy', f.worldX, f.groundY - 38, bk.dir === -1);
              this.addShake(3.0, 140);
            }
          }
        }
      }
    }

    // Enemies AI: Proximity-sorted attack slots + persistent flankSign + soft crowd separation (zero GC allocs!)
    compactInPlace(this.enemies, keepAliveEnemy);
    this.bossDirector.updateHanmaDuoCoordination(dtMs);

    const diff = settingsStore.get().difficulty;
    const meleeCap = (diff === 'hard' ? 3 : 2) + (isCoop ? 1 : 0);
    const casterCap = isCoop ? 2 : 1;

    this.eligibleBuf.length = 0;
    let eligibleCount = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (
        e.def.isBoss ||
        e.state === 'dying' ||
        e.state === 'knockdown' ||
        e.state === 'thrown' ||
        e.state === 'grappled' ||
        e.state === 'hurt'
      ) {
        continue;
      }
      const t = this.pickNearestFighter(e.worldX, e.groundY);
      const dist = t ? Math.hypot(t.worldX - e.worldX, (t.groundY - e.groundY) * 1.4) : Infinity;
      let entry = this.eligiblePool[eligibleCount];
      if (!entry) {
        entry = { e, dist };
        this.eligiblePool.push(entry);
      } else {
        entry.e = e;
        entry.dist = dist;
      }
      this.eligibleBuf.push(entry);
      eligibleCount += 1;
    }
    this.eligibleBuf.sort(compareEligible);

    this.activeAttackersBuf.clear();
    let meleeSlots = 0;
    let casterSlots = 0;
    for (let i = 0; i < this.eligibleBuf.length; i++) {
      const en = this.eligibleBuf[i].e;
      if (en.def.role === 'caster') {
        if (casterSlots < casterCap) {
          casterSlots += 1;
          this.activeAttackersBuf.add(en);
        }
      } else if (meleeSlots < meleeCap) {
        meleeSlots += 1;
        this.activeAttackersBuf.add(en);
      }
    }

    // Lightweight pairwise soft separation prevents same-side spawns from stacking on 1 pixel!
    for (let i = 0; i < this.enemies.length; i++) {
      const a = this.enemies[i];
      if (a.def.isBoss || (a.state !== 'walk' && a.state !== 'idle')) continue;
      for (let j = i + 1; j < this.enemies.length; j++) {
        const b = this.enemies[j];
        if (b.def.isBoss || (b.state !== 'walk' && b.state !== 'idle')) continue;
        const dx = b.worldX - a.worldX;
        const dy = b.groundY - a.groundY;
        if (Math.abs(dx) < 34 && Math.abs(dy) < 18) {
          const pushX = (dx >= 0 ? 1 : -1) * 58 * dtSec;
          const pushY = (dy >= 0 ? 1 : -1) * 32 * dtSec;
          a.worldX -= pushX;
          b.worldX += pushX;
          a.groundY -= pushY;
          b.groundY += pushY;
        }
      }
    }

    const sharedView = this.fighters.length === 2 && !this.playerDownWaiting[0] && !this.playerDownWaiting[1]
      ? this.cameraDirector : undefined;
    for (let i = 0; i < this.enemies.length; i++) {
      const enemy = this.enemies[i];
      const target = this.pickNearestFighter(enemy.worldX, enemy.groundY);
      this.currentAiTarget = target;
      enemy.updateAI(
        worldDtSec,
        worldDtMs,
        target,
        this.cameraDirector.lockMinX,
        this.cameraDirector.lockMaxX,
        this.stageDef.walkMinY,
        this.stageDef.walkMaxY,
        this.activeAttackersBuf.has(enemy),
        this.enemyAiCallbacks,
        worldDtMs,
        sharedView
      );
    }
    this.currentAiTarget = null;

    this.combat.resolveThrownBowling(this.enemies);
    for (let i = 0; i < this.props.length; i++) this.props[i].update(dtMs);

    // Sync active fighter positions for 44px score/heal pickup magnetism
    for (let i = 0; i < 2; i++) {
      const f = this.fighters[i];
      if (f && f.state !== 'ko' && !this.playerDownWaiting[f.playerIndex]) {
        this.magnetTargetsBuf[i].worldX = f.worldX;
        this.magnetTargetsBuf[i].groundY = f.groundY;
        this.magnetTargetsBuf[i].active = true;
      } else {
        this.magnetTargetsBuf[i].active = false;
      }
    }
    const minPX = this.cameraDirector.getMinPlayerX();
    const maxPX = this.cameraDirector.getMaxPlayerX();
    for (let i = 0; i < this.pickups.length; i++) {
      this.pickups[i].update(dtSec, dtMs, minPX, maxPX, this.magnetTargetsBuf);
    }
    compactInPlace(this.pickups, keepUncollectedPickup);
    this.updatePickupHints();

    for (let i = 0; i < this.projectiles.length; i++) {
      const proj = this.projectiles[i];
      const pDtMs = proj.owner === 'player' ? dtMs : worldDtMs;
      const pDtSec = proj.owner === 'player' ? dtSec : worldDtSec;
      proj.update(pDtSec, pDtMs);
      if (!proj.active) continue;
      if (proj.owner === 'player') {
        if (proj.kind === 'thrown_weapon') {
          this.combat.resolveThrownWeaponProjectile(proj, this.enemies, this.bikers, this.seagull, this.props);
        } else if (proj.isRangedWeapon) {
          this.combat.resolveRangedProjectile(proj, this.enemies, this.bikers, this.seagull, this.props);
        } else {
          this.resolveSpecialProjectile(proj);
        }
      } else {
        for (let j = 0; j < this.fighters.length; j++) {
          const f = this.fighters[j];
          if (this.playerDownWaiting[f.playerIndex] || proj.hitIds.has(f)) continue;
          if (Math.abs(f.worldX - proj.worldX) <= 24 && Math.abs(f.groundY - proj.groundY) <= 18 && f.z < 46) {
            if (f.tryJustEvade()) {
              proj.hitIds.add(f);
              this.handleJustEvade(f);
            } else if (f.state === 'dodge' && f.invulnMs > 0) {
              proj.hitIds.add(f);
            } else if (f.takeDamage(proj.damage, proj.facing, false)) {
              this.addSuperMeter(f.playerIndex, 'damageTaken');
              fmSynth.sfx('hit_light');
              this.combat.spawnFx('hit_light', f.worldX, f.groundY - 40, proj.facing === -1);
              if (proj.shot?.stunMs && f.state === 'hurt') {
                f.stateTimerMs = proj.shot.stunMs;
                this.popups.show('LIKE AND SUBSCRIBE!', f.worldX, f.groundY - 92, 0xffffff);
              }
              if (proj.shot?.returns) proj.hitIds.add(f);
              else proj.destroy();
              break;
            }
          }
        }
      }
    }
    compactInPlace(this.projectiles, keepActiveProjectile);

    // Count dying enemies ONLY on final wave so CameraDirector never prematurely ends the stage mid-collapse (#166)!
    const isFinalWave = this.cameraDirector.currentWaveIndex === this.pacedLayout.waves.length - 1;
    let livingCount = this.defeatDramaMode !== 'none' ? 1 : 0;
    for (let i = 0; i < this.enemies.length; i++) {
      const en = this.enemies[i];
      if (en.isBystander()) continue;
      if (en.state !== 'dying' || (isFinalWave && !en.dead)) livingCount += 1;
    }
    for (let i = 0; i < this.bikers.length; i++) {
      const st = this.bikers[i].state;
      if (st === 'warn' || st === 'charge') livingCount += 1;
    }

    this.fighterXsBuf.length = 0;
    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i];
      if (!this.playerDownWaiting[f.playerIndex]) {
        this.fighterXsBuf.push(f.worldX);
      }
    }
    if (this.fighterXsBuf.length === 0 && this.fighters.length > 0) {
      this.fighterXsBuf.push(this.fighters[0].worldX);
    }

    const leadHero = this.fighters[0];
    const targetLeadX = leadHero ? leadHero.facing * 8 : 0;
    this.easedFacingLeadX += (targetLeadX - this.easedFacingLeadX) * (1 - Math.exp(-6 * dtSec));
    this.cameraDirector.update(dtMs, this.fighterXsBuf, livingCount, this.easedFacingLeadX);
    if (isSceneTransitioning(this)) return;
    this.applyCameraAndShake(worldDtMs);
    this.bossDirector.syncCombatMusicIntensity();
    this.emitHudSnapshot();
  }

  /** Heroes land and stand, the camera settles, spawns still arrive. Nobody fights. */
  private holdForEntrance(dtSec: number, dtMs: number): void {
    const cam = this.cameraDirector;
    this.fighterXsBuf.length = 0;
    for (const f of this.fighters) {
      if (this.playerDownWaiting[f.playerIndex]) continue;
      this.fighterXsBuf.push(f.worldX);
      f.vx = 0;
      f.vy = 0;
      if (f.z > 0) {
        f.z = Math.max(0, f.z - 420 * dtSec);
        f.vz = 0;
      } else if (f.state !== 'idle' && f.state !== 'ko') {
        f.setState('idle', 0);
      }
      if (f.state === 'idle') f.playAnim('idle', true);
      f.updateVisuals(dtSec, dtMs, this.stageDef.walkMinY, this.stageDef.walkMaxY, cam.getMinPlayerX(), cam.getMaxPlayerX());
    }
    if (this.fighterXsBuf.length === 0 && this.fighters.length > 0) this.fighterXsBuf.push(this.fighters[0].worldX);
    cam.update(dtMs, this.fighterXsBuf, 1, 0);
    this.applyCameraAndShake(dtMs);
    this.emitHudSnapshot();
  }

  private pickNearestFighter(x: number, y: number): FighterEntity | null {
    let best: FighterEntity | null = null;
    let bestDist = Infinity;
    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i];
      if (f.state === 'ko' || this.playerDownWaiting[f.playerIndex]) continue;
      const d = Math.hypot(f.worldX - x, (f.groundY - y) * 1.4);
      if (d < bestDist) {
        bestDist = d;
        best = f;
      }
    }
    return best;
  }
}
