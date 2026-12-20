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
import { resolveStageVisuals } from '../data/stageTemplates';
import { getStageDef } from '../data/worlds';
import { BikerEnemy } from '../entities/BikerEnemy';
import { EnemyEntity } from '../entities/Enemy';
import { FighterEntity } from '../entities/Fighter';
import { PickupEntity } from '../entities/Pickup';
import { ProjectileEntity } from '../entities/Projectile';
import { PropEntity } from '../entities/Prop';
import { SeagullEntity } from '../entities/SeagullEntity';
import { BossEventDirector } from '../systems/BossEventDirector';
import { CameraDirector } from '../systems/CameraDirector';
import { CombatSystem } from '../systems/CombatSystem';
import { featureFlags } from '../systems/FeatureFlags';
import { FighterController } from '../systems/FighterController';
import { formatPromptGlyph, gamepadToast } from '../systems/GamepadToast';
import { InputManager } from '../systems/InputManager';
import { progressStore, type ArcadeGrade } from '../systems/ProgressStore';
import { sessionStore } from '../systems/SessionStore';
import {
  applyRetroCameraFilters,
  isSceneTransitioning,
  playStageWipeIn,
  settingsStore,
  transitionToScene
} from '../systems/SettingsStore';
import { StageParallaxRenderer } from '../systems/StageParallaxRenderer';
import { SuperMeterSystem, type SuperGainKind } from '../systems/SuperMeterSystem';
import { ASSIST_COOLDOWN_MS, TeamAssistSystem } from '../systems/TeamAssistSystem';
import type {
  BikerSpawn,
  FighterId,
  HudEnemySnapshot,
  HudInitData,
  HudSnapshot,
  ItemType,
  PauseSceneData,
  StageDef,
  StageInitData,
  WaveEnemySpawn,
  WeaponType
} from '../types/game';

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

interface CurbPropGroundShadow {
  prop: PropEntity;
  shadow: Phaser.GameObjects.Ellipse;
  dimmed: boolean;
}

interface CorvidIdleCameo {
  sprite: Phaser.GameObjects.Sprite;
  fighter: FighterEntity;
  state: 'swoop_in' | 'orbit' | 'fly_out';
  elapsedMs: number;
  x: number;
  y: number;
  sparkAccumMs: number;
}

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
  private curbShadows: CurbPropGroundShadow[] = [];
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
  private sandboxHero: FighterId | null = null;
  private sandboxWeapon: WeaponType | null = null;
  private runScoreRecorded = false;

  // Live Boss & Final-Enemy Defeat Sequence state machine (fixes #166 instant-freeze!)
  private defeatDramaMode: 'none' | 'normal_final' | 'boss_final' | 'victory_hold' = 'none';
  private defeatDramaElapsedMs = 0;
  private victoryHoldMs = 0;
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
  private playerDownWaiting: [boolean, boolean] = [false, false];
  private p1ScoreAtStart = 0;
  private p2ScoreAtStart = 0;

  private stageStartBanterTimer: Phaser.Time.TimerEvent | null = null;
  private tipDelayTimer: Phaser.Time.TimerEvent | null = null;
  private tipContainer: Phaser.GameObjects.Container | null = null;
  private tipText: Phaser.GameObjects.BitmapText | null = null;
  private tipTimer: Phaser.Time.TimerEvent | null = null;
  private activeTipBeat: 0 | 1 | 2 = 0;
  private w1Beat2Shown = false;

  private corvidCameo: CorvidIdleCameo | null = null;
  private corvidCameoCooldownMs = 0;
  private readonly recentPopups: Array<{ x: number; y: number; atMs: number }> = [];

  // Reusable zero-GC hot-loop buffers, hoisted callbacks & HUD scratch objects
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
  private readonly hudEnemyScratch: HudEnemySnapshot = {
    name: '',
    hp: 0,
    maxHp: 1,
    bars: 1,
    isBoss: false,
    hudKey: undefined,
    superArmor: 0,
    maxSuperArmor: 0,
    armorActive: false
  };
  private readonly hudSnapScratch: HudSnapshot = {
    stageNumber: 'W1-1',
    timeLeft: 99,
    showGo: false,
    bossBanner: null,
    bossTagline: undefined,
    bossHudKey: undefined,
    p1SwapReady: 1,
    p2SwapReady: 1,
    p1AssistReady: 1,
    p2AssistReady: 1,
    p1SuperMeter: 1,
    p2SuperMeter: 1,
    p1NeedStarPulse: false,
    p2NeedStarPulse: false,
    p1Weapon: null,
    p2Weapon: null,
    p1PortraitMood: 0,
    p2PortraitMood: 0,
    comboCount: 0,
    comboTimerMs: 0,
    comboRankLabel: undefined,
    comboTimerRatio: 0,
    banterDimAlpha: false,
    lastEnemy: null
  };
  private enemyAiCallbacks!: {
    onMeleeHit: (enemy: EnemyEntity, dmg: number, reachX: number, knock: boolean) => void;
    onCastProjectile: (enemy: EnemyEntity, spread?: boolean) => void;
    onBossSlam: (enemy: EnemyEntity, color: number) => void;
    onJkMeteor: (x: number, groundY: number) => void;
    onJkPhase2: (enemy: EnemyEntity) => void;
  };

  constructor() {
    super({ key: 'StageScene' });
  }

  public init(data: StageInitData): void {
    this.stageDef = getStageDef(data?.stageId ?? sessionStore.state.currentStageId);
    sessionStore.state.currentStageId = this.stageDef.id;
    this.startAtBoss = Boolean(data?.startAtBoss);
    const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const urlStage = urlParams?.get('stage') ?? null;
    const allowUrlFallback = Boolean(urlParams && urlStage === this.stageDef.id);
    this.sandboxHero =
      parseValidHero(data?.hero) ?? (allowUrlFallback ? parseValidHero(urlParams?.get('hero')) : null);
    this.sandboxWeapon =
      parseValidWeapon(data?.weapon ?? data?.startWeapon) ??
      (allowUrlFallback ? parseValidWeapon(urlParams?.get('weapon')) : null);
    this.runScoreRecorded = false;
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
    this.waveEnemiesSpawned = 0;
    this.waveBikersSpawned = 0;
    this.pauseGuardMs = 0;
    this.continueMode = false;
    this.continueSeconds = 10;
    this.continueAccum = 0;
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
    this.p1ScoreAtStart = sessionStore.state.players[0].score;
    this.p2ScoreAtStart = sessionStore.state.players[1].score;
    this.stageStartBanterTimer = null;
    this.tipDelayTimer = null;
    this.tipContainer = null;
    this.tipText = null;
    this.tipTimer = null;
    this.activeTipBeat = 0;
    this.w1Beat2Shown = false;
    this.fgTileRef = null;
    this.curbShadows = [];
    this.corvidCameo = null;
    this.corvidCameoCooldownMs = 0;
    this.recentPopups.length = 0;
  }

  private applyHitstop(ms: number): void {
    const scaled = sessionStore.state.twoPlayer ? Math.round(ms * 0.75) : ms;
    this.hitstopMs = Math.max(this.hitstopMs, scaled);
  }

  private addSuperMeter(playerIndex: 0 | 1, amountOrKind: number | SuperGainKind): void {
    const prev = this.superMeter.getValue(playerIndex);
    const next = this.superMeter.add(playerIndex, amountOrKind);
    if (this.superMeter.isModeEnabled() && this.superMeter.didCrossReadyThreshold(prev, next)) {
      const f = this.fighters[playerIndex];
      if (f && !this.playerDownWaiting[playerIndex]) {
        fmSynth.sfx('pickup_score');
        this.spawnPopup('STAR READY!', f.worldX, f.groundY - 94, 0xffcf44);
      }
    }
  }

  private addShake(intensity: number, durationMs: number): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimerMs = Math.max(this.shakeTimerMs, durationMs);
    this.shakeDurationMs = Math.max(this.shakeDurationMs, this.shakeTimerMs);
  }

  private handleGroundImpact(x: number, groundY: number, heavy: boolean): void {
    if (featureFlags.isEnabled('hitSparksAndTrails')) {
      this.combat.spawnFx('dust_puff', x, groundY - 2, false, undefined, groundY - 0.3, heavy ? 1.05 : 0.55);
    }
    fmSynth.sfx('land_thud');
    if (heavy) {
      this.addShake(1.6, 80);
    }
  }

  private handleWallBounce(x: number, groundY: number, z: number, wallSide: -1 | 1): void {
    fmSynth.sfx('wall_bounce');
    const impactY = Math.round(groundY - z - 28);
    this.combat.spawnFx('dust_puff', x, impactY, wallSide === 1, undefined, groundY + 6, 1.05);
    this.combat.spawnFx('shock_ring', x, impactY, wallSide === 1, 0xfacc15, groundY + 7, 0.95);
    this.addShake(3, 105);
  }

  private handleJustEvade(fighter: FighterEntity): void {
    this.combat.awardScoreAndCheck1Up(fighter.playerIndex, 150, fighter.worldX, fighter.groundY - 96);
    this.addSuperMeter(fighter.playerIndex, 'specialEvent');
    fmSynth.sfx('combo_rank');
    this.combat.spawnFx('shock_ring', fighter.worldX, fighter.groundY - 28, false, 0x48e0f0, fighter.groundY + 7, 0.72);
    this.spawnPopup('EVADE! +150', fighter.worldX, fighter.groundY - 84, 0x48e0f0);
  }

  private handleConeTossEasterEgg(x: number, y: number, playerIndex: 0 | 1): void {
    if (this.coneEasterEggAwarded || this.stageDef.worldIndex !== 0) return;
    this.coneEasterEggAwarded = true;
    this.combat.awardScoreAndCheck1Up(playerIndex, 500, x, y - 14);
    fmSynth.sfx('combo_rank');
    this.spawnPopup('DUKE APPROVES! +500', x, y, 0xffcf44);
  }

  private handleEnemyDefeatBurst(enemy: EnemyEntity, stage: number): void {
    const isJk = enemy.def.role === 'boss_jk';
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
    if (this.cameraDirector.currentWaveIndex !== this.stageDef.waves.length - 1) return;

    if (killedEnemy.def.isBoss) {
      // Ensure no other living boss remains (e.g. Hanma Duo Baki + Yujiro on W2-3!)
      const otherBossAlive = this.enemies.some(
        (e) => e !== killedEnemy && !e.dead && e.state !== 'dying' && e.def.isBoss
      );
      if (otherBossAlive) return;

      // Auto-KO all remaining non-boss minions in sync & wipe enemy projectiles (#169 Sec 1B)
      this.clearEnemyHazardsOnFinalClear();
      this.bossDirector.dismissBossSplashCard();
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
      fmSynth.sfx('boss_transform');
      this.addShake(4.2, 420);
      return;
    }

    // Non-boss final wave (e.g. W1-2 Wave D, W3-1 Wave D): check all wave spawns out & zero living threats left
    if (activeWave.isBossWave) return;
    const expectedSpawns = activeWave.spawns.length;
    const expectedBikers = activeWave.bikers?.length ?? 0;
    if (this.waveEnemiesSpawned < expectedSpawns || this.waveBikersSpawned < expectedBikers) return;
    const otherLiving = this.enemies.some((e) => e !== killedEnemy && !e.dead && e.state !== 'dying');
    const bikersLiving = this.bikers.some((b) => !b.dead && (b.state === 'warn' || b.state === 'charge'));
    if (otherLiving || bikersLiving) return;

    this.clearEnemyHazardsOnFinalClear();
    this.defeatDramaMode = 'normal_final';
    this.defeatDramaElapsedMs = 0;
    this.applyHitstop(85);
    this.addShake(2.6, 200);
  }

  private emitBanter(trigger: BanterTrigger, key?: string, preferHeroId?: FighterId): void {
    if (!featureFlags.isEnabled('inStageBanter')) return;
    if (this.defeatDramaMode !== 'none' || this.continueMode || this.bossDirector?.scriptedDefeatTriggered) return;
    const leadHero = preferHeroId ?? this.fighters[0]?.fighterId;
    const payload = pickBanterPayload(trigger, key, leadHero);
    if (payload) {
      this.hideOnboardingTip();
      this.events.emit('hud:banter', payload);
    }
  }

  private recordGameOverRunScore(): void {
    if (this.runScoreRecorded) return;
    this.runScoreRecorded = true;
    const p1 = sessionStore.state.players[0];
    const p2 = sessionStore.state.players[1];
    const isCoop = sessionStore.state.twoPlayer && p2.active;
    const p1Score = p1.score;
    const p2Score = isCoop ? p2.score : 0;
    const rankScore = isCoop ? Math.max(p1Score, p2Score) : p1Score;
    if (rankScore <= 0) return;
    const grade: ArcadeGrade =
      rankScore >= 50000 ? 'S' : rankScore >= 32000 ? 'A' : rankScore >= 18000 ? 'B' : 'C';
    const leadHeroId = isCoop && p2Score > p1Score ? p2.activeFighter : p1.activeFighter;
    const leadInitials = (FIGHTER_MAP[leadHeroId]?.shortName ?? 'PLR').slice(0, 3);
    const worldReached = Math.max(1, Math.min(3, this.stageDef.worldIndex + 1));
    progressStore.recordRunScore({
      initials: leadInitials,
      score: rankScore,
      heroId: leadHeroId,
      difficulty: settingsStore.get().difficulty,
      worldReached,
      grade
    });
  }

  private registerComboHit(playerIndex: 0 | 1, grantSuperMeter = true): void {
    this.comboCount += 1;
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
        if (!target) return;
        const inFront = (target.worldX - en.worldX) * en.facing >= -14;
        const inReach = Math.abs(target.worldX - en.worldX) <= reachX + target.sizeProfile.hurtboxRadiusX;
        const inDepth = Math.abs(target.groundY - en.groundY) <= en.sizeProfile.meleeDepthToleranceY;
        if (inFront && inReach && inDepth) {
          if (target.tryJustEvade()) {
            this.handleJustEvade(target);
            return;
          }
          if (this.cameraDirector.activeWave?.isScriptedDefeatWave) {
            const effDmg = Math.max(dmg, 18);
            if (target.hp - effDmg <= Math.round(target.maxHp * 0.16)) {
              target.hp = 1;
              this.combat.spawnFx('hit_heavy', target.worldX, target.groundY - 40, en.facing === -1);
              this.bossDirector.triggerScriptedDefeat();
              return;
            }
          }
          if (target.takeDamage(dmg, en.facing, knock)) {
            this.addSuperMeter(target.playerIndex, 'damageTaken');
            fmSynth.sfx(knock ? 'hit_heavy' : 'hit_light');
            this.combat.spawnFx(knock ? 'hit_heavy' : 'hit_light', target.worldX, target.groundY - 40, en.facing === -1);
            this.addShake(knock ? 2.8 : 1.4, knock ? 130 : 65);
          }
        }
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
            } else if (f.takeDamage(20, f.worldX >= en.worldX ? 1 : -1, true)) {
              this.addSuperMeter(f.playerIndex, 'damageTaken');
            }
          }
        }
      },
      onJkMeteor: (mx, my) => this.bossDirector.spawnJkMeteor(mx, my),
      onJkPhase2: (en) => this.bossDirector.onJkPhase2(en)
    };
  }

  public create(): void {
    this.inputMgr = new InputManager(this);
    this.superMeter = new SuperMeterSystem();
    this.superMeter.reset(100);
    this.fighters = [];
    this.enemies = [];
    this.bikers = [];
    this.props = [];
    this.curbShadows = [];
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
    const unsubPadTip = gamepadToast.subscribe(() => {
      if (this.tipText?.active && this.activeTipBeat !== 0) {
        this.tipText.setText(this.getOnboardingTipLabel(this.activeTipBeat));
      }
    });
    const onResume = () => {
      this.pauseGuardMs = 180;
    };
    this.events.on(Phaser.Scenes.Events.RESUME, onResume);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsubSettings();
      unsubPadTip();
      detachToast();
      this.events.off(Phaser.Scenes.Events.RESUME, onResume);
      this.hitZoomTween?.stop();
      this.hitZoomTween = null;
      this.cameras?.main?.setZoom(1);
      this.stageStartBanterTimer?.remove(false);
      this.stageStartBanterTimer = null;
      this.tipDelayTimer?.remove(false);
      this.tipDelayTimer = null;
      this.hideOnboardingTip();
      if (this.corvidCameo) {
        if (this.corvidCameo.sprite.active) this.corvidCameo.sprite.destroy();
        this.corvidCameo = null;
      }
      for (let i = 0; i < this.curbShadows.length; i++) {
        if (this.curbShadows[i].shadow.active) this.curbShadows[i].shadow.destroy();
      }
      this.curbShadows.length = 0;
      this.bossDirector?.destroy();
      this.teamAssist?.destroy();
      this.parallax?.destroy();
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

    this.cameras?.main?.setBounds(0, 0, this.stageDef.length, GAME_HEIGHT);
    const worldNames = ['W1: GLASGOW', 'W2: BERLIN', 'W3: FANTASY'];
    window.dispatchEvent(
      new CustomEvent('sog:stage-change', {
        detail: `${worldNames[this.stageDef.worldIndex] ?? GAME_VERSION_LABEL} - ${this.stageDef.stageNumber}`
      })
    );

    // 5-Layer Multi-Level Parallax & Atmospheric Stage Renderer (+160px initial FG phase so poles never cover hero at x=96!)
    this.parallax = new StageParallaxRenderer(this, resolveStageVisuals(this.stageDef), this.stageDef.length, {
      skylineKey: this.stageDef.skylineKey,
      midBgKey: this.stageDef.midBgKey,
      roadKey: this.stageDef.roadKey
    });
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
      spawnPopup: (text, x, y, color) => this.spawnPopup(text, x, y, color),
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
          this.spawnPopup(`+${enemy.def.scoreValue}`, enemy.worldX, enemy.groundY - enemy.sizeProfile.popupOffsetY, 0xffe066);
          if (enemy.def.isFinalBoss) {
            this.clearEnemyHazardsOnFinalClear();
          }
          this.checkFinalDefeatDrama(enemy);
        }
      },
      onDropPickup: (item, x, groundY) => {
        const cx = Math.max(this.cameraDirector.getMinPlayerX(), Math.min(this.cameraDirector.getMaxPlayerX(), x));
        const cy = Math.max(this.stageDef.walkMinY, Math.min(this.stageDef.walkMaxY, groundY));
        this.pickups.push(new PickupEntity(this, item, cx, cy, true));
      },
      onPopup: (text, x, y, color) => this.spawnPopup(text, x, y, color),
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
          if (en.dead || en.state === 'dying') continue;
          if (Math.hypot(en.worldX - x, (en.groundY - groundY) * 1.35) <= 115) {
            const res = en.takeDamage(boomDmg, en.worldX >= x ? 1 : -1, true, true, 2);
            this.lastHitEnemy = en;
            this.combat.showDamageNumber(boomDmg, en.worldX, en.groundY + en.sizeProfile.hitFxOffsetY - 12, true);
            if (res.armorBroken) {
              fmSynth.sfx('armor_break');
              if (featureFlags.isEnabled('combatReadabilityHints')) {
                this.spawnPopup('ARMOR BREAK!', en.worldX, en.groundY - en.sizeProfile.popupOffsetY, 0xfacc15);
              }
              this.addSuperMeter(playerIndex, 'specialEvent');
            } else {
              this.addSuperMeter(playerIndex, 'heavyHit');
            }
            this.registerComboHit(playerIndex);
            this.bossDirector.checkBossTriggers(en);
            if (res.killed && en.hp <= 0) {
              this.combat.awardScoreAndCheck1Up(playerIndex, en.def.scoreValue, en.worldX, en.groundY - 96);
              this.spawnPopup(`+${en.def.scoreValue}`, en.worldX, en.groundY - en.sizeProfile.popupOffsetY, 0xffe066);
              fmSynth.sfx('ko_groan');
              this.checkFinalDefeatDrama(en);
            }
          }
        }
        this.spawnPopup('BOOM!', x, groundY - 68, 0xff8833);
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
          this.spawnPopup(`+${enemy.def.scoreValue}`, enemy.worldX, enemy.groundY - enemy.sizeProfile.popupOffsetY, 0xffe066);
          if (enemy.def.isFinalBoss) this.clearEnemyHazardsOnFinalClear();
          this.checkFinalDefeatDrama(enemy);
        }
      },
      onArmorBreak: (enemy) => this.bossDirector.onArmorBreak(enemy),
      onComboHit: (pIdx) => this.registerComboHit(pIdx),
      onPlayerHitEvent: (pIdx, kind) => this.addSuperMeter(pIdx, kind),
      onHitstop: (ms) => this.applyHitstop(ms),
      onShake: (intensity, durationMs) => this.addShake(intensity, durationMs),
      onPopup: (text, x, y, color) => this.spawnPopup(text, x, y, color),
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
      spawnPopup: (text, x, y, color) => this.spawnPopup(text, x, y, color),
      spawnCorvidSurge: (f, fromSpecial = false) => this.spawnCorvidSurge(f, fromSpecial),
      emitBanter: (trigger, key, preferHeroId) => this.emitBanter(trigger, key, preferHeroId)
    });

    const preBossKey = this.stageDef.preBossCutsceneId;
    this.cameraDirector = new CameraDirector(
      this.stageDef.length,
      this.stageDef.waves,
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
          if (!wave.isBossWave && this.cameraDirector.currentWaveIndex < this.stageDef.waves.length) {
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
      }
    );

    const diff = settingsStore.get().difficulty;
    for (const p of this.stageDef.props) {
      // Nudge curb props +6px onto road edge & strengthen contact shadows (alpha 0.72, +8px width, #169 Sec 2A #5)
      const isCurbProp = p.groundY <= 236;
      const resolvedY = isCurbProp ? p.groundY + 6 : p.groundY;
      const prop = new PropEntity(this, p.type, p.x, resolvedY, p.drop);
      if (isCurbProp) {
        if (prop.shadow instanceof Phaser.GameObjects.Ellipse) {
          prop.shadow.setSize(50, 13);
          prop.shadow.setFillStyle(0x05050a, 0.72);
        } else {
          prop.shadow.setScale(54 / 64, 15 / 24);
          const extraShadow = this.add
            .ellipse(prop.worldX, prop.groundY + 2, 50, 12, 0x05050a, 0.42)
            .setDepth(prop.groundY - 1.1);
          this.curbShadows.push({ prop, shadow: extraShadow, dimmed: false });
        }
      }
      this.props.push(prop);
    }
    for (const pk of this.stageDef.pickups) {
      // Authentic SoR2 Hard mode balance: W3-3 floor full-heal becomes mid-heal Irn-Bru
      const resolvedType: ItemType =
        this.stageDef.id === 'w3-3' && diff === 'hard' && pk.type === 'doner' ? 'irnbru' : pk.type;
      this.pickups.push(new PickupEntity(this, resolvedType, pk.x, pk.groundY, false, pk.remainingUses));
    }

    const carry = this.startAtBoss ? sessionStore.consumePreBossCarryover(this.stageDef.id) : null;
    if (carry) {
      this.timeLeft = Math.max(30, carry.timeLeft);
    }

    const startX = this.startAtBoss ? this.stageDef.waves[this.stageDef.waves.length - 1].lockMinX + 80 : 96;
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
    const f1 = new FighterEntity(this, 0, sessionStore.state.players[0].activeFighter, startX, 274);
    if (carry) {
      f1.hp = Math.max(1, carry.p1Hp);
      if (carry.p1Weapon && (carry.p1WeaponUses ?? 0) > 0) {
        f1.equipWeapon(carry.p1Weapon, carry.p1WeaponUses);
      }
    } else if (this.sandboxWeapon) {
      f1.equipWeapon(this.sandboxWeapon);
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
      const f2 = new FighterEntity(this, 1, sessionStore.state.players[1].activeFighter, Math.max(64, startX - 32), 304);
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
    }

    // Play stage music & pre-fetch boss MP3 tracks in background for zero-latency boss transitions (#187)
    fmSynth.playTrack(this.stageDef.music);
    if (this.stageDef.bossMusic && this.stageDef.bossMusic !== this.stageDef.music) {
      fmSynth.prefetchTrack(this.stageDef.bossMusic);
    }
    if (this.stageDef.id === 'w2-3') {
      fmSynth.prefetchTrack('yujiro_ogre');
    }

    if (this.startAtBoss) this.cameraDirector.jumpToBossWave(this.stageDef.waves.length - 1);

    this.buildOverlays();
    const hudInit: HudInitData = { sourceSceneKey: 'StageScene', mode: 'brawler' };
    this.scene.launch('HudScene', hudInit);

    if (!this.startAtBoss) {
      this.showStageIntroCard();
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
    const pad = gamepadToast.isConnected();
    if (beat === 1) {
      const atk = formatPromptGlyph('attack', pad).split('/')[0];
      const jmp = formatPromptGlyph('jump', pad).split('/')[0];
      const sp = formatPromptGlyph('special', pad).split('/')[0];
      const swp = formatPromptGlyph('swap', pad).split('/')[0];
      return `${atk}: HIT   ${jmp}: JUMP   ${sp}: SUPER   ${swp}: SWAP`;
    }
    const roll = formatPromptGlyph('dodge', pad);
    const assist = formatPromptGlyph('assist', pad);
    return `${roll}: ROLL   ${assist}: ASSIST   2xFWD: SPRINT`;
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
    if (!featureFlags.isEnabled('combatReadabilityHints')) return;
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
    if (!featureFlags.isEnabled('dynamicHitZoom') || featureFlags.isEnabled('piPerformanceMode')) return;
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
    this.enemies.push(enemy);
    if (enemy.def.isBoss) this.lastHitEnemy = enemy;
  }

  private spawnCorvidSurge(fighter: FighterEntity, fromSpecial = false): void {
    if (!sessionStore.getTeamModifiers().corvidSurgeFinisher) return;
    if (fighter.corvidSurgeCooldownMs > 0) return;
    fighter.corvidSurgeCooldownMs = 1800;

    const dmgScale = sessionStore.getTeamModifiers().damageMultiplier;
    const bird = new ProjectileEntity(
      this,
      'player',
      'corvid_swoop',
      fighter.playerIndex,
      fighter.worldX + fighter.facing * 26,
      fighter.groundY,
      40,
      fighter.facing,
      Math.max(1, Math.round(fighter.def.damage.finisher * 0.6 * dmgScale))
    );
    if (fromSpecial) {
      this.noSuperMeterProjectiles.add(bird);
    }
    this.projectiles.push(bird);
    fmSynth.sfx('corvid_caw');
    const burst = this.add.sprite(
      Math.round(fighter.worldX + fighter.facing * 24),
      Math.round(fighter.groundY - 40),
      'corvid-fx',
      2
    );
    burst.setDepth(fighter.groundY + 5);
    if (this.anims.exists('corvid-fx:burst')) {
      burst.play('corvid-fx:burst');
      burst.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => burst.destroy());
    } else {
      this.time.delayedCall(200, () => burst.destroy());
    }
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

  /** Spatial popup stagger prevents simultaneous labels from stacking on identical pixels (#163 Sec 3A #1). */
  private spawnPopup(text: string, x: number, y: number, color: number): void {
    const now = this.time.now;
    let py = Math.round(y);
    const px = Math.round(x);
    for (let pass = 0; pass < 3; pass++) {
      let overlap = false;
      for (let i = 0; i < this.recentPopups.length; i++) {
        const rp = this.recentPopups[i];
        if (now - rp.atMs <= 140 && Math.abs(rp.x - px) <= 34 && Math.abs(rp.y - py) <= 18) {
          overlap = true;
          break;
        }
      }
      if (!overlap) break;
      py -= 12;
    }
    this.recentPopups.push({ x: px, y: py, atMs: now });
    if (this.recentPopups.length > 10) this.recentPopups.shift();

    const t = this.add
      .bitmapText(px, py, FONT_SMALL, text, 8)
      .setOrigin(0.5)
      .setTint(color)
      .setDepth(STAGE_DEPTHS.POPUP);
    this.tweens.add({ targets: t, y: Math.round(py - 26), alpha: 0, duration: 640, onComplete: () => t.destroy() });
  }

  private updatePickupHints(): void {
    for (let i = 0; i < this.pickups.length; i++) {
      const pk = this.pickups[i];
      if (pk.collected) continue;
      let hint: 'PICK' | 'SWAP' | null = null;
      for (let j = 0; j < this.fighters.length; j++) {
        const f = this.fighters[j];
        if (f.state === 'ko' || this.playerDownWaiting[f.playerIndex]) continue;
        // Unified 44x28 pickup hint & grab radius (#163 Sec 3B #1)
        if (Math.abs(pk.worldX - f.worldX) <= 44 && Math.abs(pk.groundY - f.groundY) <= 28) {
          hint = pk.def.kind === 'weapon' && f.equippedWeapon ? 'SWAP' : 'PICK';
          break;
        }
      }
      pk.setHint(hint);
    }
  }

  /** Friendly golden-glint Corvid shoulder-circle cameo when awakened hero idles >4s (#169 Sec 3 #4). */
  private updateCorvidIdleCameo(dtSec: number, dtMs: number): void {
    if (this.corvidCameoCooldownMs > 0) {
      this.corvidCameoCooldownMs = Math.max(0, this.corvidCameoCooldownMs - dtMs);
    }
    if (
      !sessionStore.hasPhase('corvid_awakening') ||
      featureFlags.isEnabled('piPerformanceMode') ||
      !this.textures.exists('corvid')
    ) {
      return;
    }

    if (!this.corvidCameo) {
      if (this.corvidCameoCooldownMs > 0 || this.defeatDramaMode !== 'none' || this.cameraDirector.isLocked()) return;
      for (let i = 0; i < this.fighters.length; i++) {
        const f = this.fighters[i];
        if (!this.playerDownWaiting[f.playerIndex] && f.state === 'idle' && f.idleElapsedMs >= 4000) {
          const sx = Math.round(f.worldX - f.facing * 95);
          const sy = Math.round(f.groundY - 135);
          const sp = this.add.sprite(sx, sy, 'corvid', 2).setScale(0.82).setTint(0xfde68a).setDepth(f.groundY + 6);
          if (this.anims.exists('corvid:fly')) sp.play('corvid:fly');
          this.corvidCameo = {
            sprite: sp,
            fighter: f,
            state: 'swoop_in',
            elapsedMs: 0,
            x: sx,
            y: sy,
            sparkAccumMs: 0
          };
          break;
        }
      }
      return;
    }

    const c = this.corvidCameo;
    c.elapsedMs += dtMs;
    const f = c.fighter;
    const heroMoved = f.state !== 'idle' || this.defeatDramaMode !== 'none' || this.playerDownWaiting[f.playerIndex];

    if (heroMoved && c.state !== 'fly_out') {
      c.state = 'fly_out';
      c.elapsedMs = 0;
    }

    if (c.state === 'swoop_in') {
      const gx = f.worldX - f.facing * 14;
      const gy = f.groundY - 72;
      c.x += (gx - c.x) * Math.min(1, dtSec * 4.5);
      c.y += (gy - c.y) * Math.min(1, dtSec * 4.5);
      c.sprite.setFlipX(gx < c.x);
      if (Math.hypot(gx - c.x, gy - c.y) < 10 || c.elapsedMs >= 950) {
        c.state = 'orbit';
        c.elapsedMs = 0;
      }
    } else if (c.state === 'orbit') {
      const ang = c.elapsedMs * 0.0045;
      const ox = Math.cos(ang) * 26;
      const oy = Math.sin(ang * 1.6) * 8;
      c.x = f.worldX + ox;
      c.y = f.groundY - 78 + oy;
      c.sprite.setFlipX(Math.sin(ang) > 0);
      c.sparkAccumMs += dtMs;
      if (c.sparkAccumMs >= 260) {
        c.sparkAccumMs = 0;
        const dot = this.add
          .rectangle(Math.round(c.x), Math.round(c.y + 4), 2, 2, 0xfacc15, 0.9)
          .setDepth(f.groundY + 5);
        this.tweens.add({ targets: dot, y: dot.y - 10, alpha: 0, duration: 300, onComplete: () => dot.destroy() });
      }
      if (c.elapsedMs >= 4600) {
        c.state = 'fly_out';
        c.elapsedMs = 0;
      }
    } else {
      c.x += f.facing * 165 * dtSec;
      c.y -= 130 * dtSec;
      c.sprite.setFlipX(f.facing === -1);
      if (c.elapsedMs >= 950 || c.y < 36) {
        if (c.sprite.active) c.sprite.destroy();
        this.corvidCameo = null;
        this.corvidCameoCooldownMs = 15000;
        return;
      }
    }

    c.sprite.setPosition(Math.round(c.x), Math.round(c.y));
    c.sprite.setDepth(f.groundY + 6);
  }

  private handleFighterKO(fighter: FighterEntity): void {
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
      this.spawnPopup(`${FIGHTER_MAP[next].shortName}!`, fighter.worldX, fighter.groundY - 84, 0xffcf44);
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
      this.superMeter.refill(fighter.playerIndex);
      fighter.swapTo(pState.team[0].id);
      fighter.invulnMs = 1800;
      fighter.respawnBlinkMs = 1800;
      this.spawnPopup('TRY AGAIN!', fighter.worldX, fighter.groundY - 84, 0x48e0f0);
      return;
    }

    this.playerDownWaiting[fighter.playerIndex] = true;
    const allDown = this.fighters.every((f) => this.playerDownWaiting[f.playerIndex]);
    if (!allDown) {
      fighter.sprite.setVisible(false);
      fighter.shadow.setVisible(false);
      this.spawnPopup('PRESS START!', fighter.worldX, fighter.groundY - 84, 0xff4c4c);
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
    this.spawnPopup(wasBoss ? 'BOSS DEFEATED!' : 'STAGE CLEAR!', px, py, 0xffcf44);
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

  private applyCameraAndShake(dtMs: number): void {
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

    if (this.cameras?.main) {
      this.cameras.main.scrollX = sx + shakeOx;
      this.cameras.main.scrollY = shakeOy;
    }
    this.parallax.update(dtMs, sx + shakeOx, this.cameraDirector.isLocked(), shakeOy);
    if (this.fgTileRef) {
      this.fgTileRef.tilePositionX += 160;
    }
  }

  private resolveSpecialProjectile(proj: ProjectileEntity): void {
    const grantMeter = !this.noSuperMeterProjectiles.has(proj);
    const armorDmg = this.lightArmorProjectiles.has(proj) ? 1 : 2;

    // 1. Enemies
    for (let i = 0; i < this.enemies.length; i++) {
      const en = this.enemies[i];
      if (en.dead || en.state === 'dying' || proj.hitIds.has(en)) continue;
      const sp = en.sizeProfile;
      if (Math.abs(en.worldX - proj.worldX) <= sp.hurtboxRadiusX + 16 && Math.abs(en.groundY - proj.groundY) <= sp.hurtboxDepthY + 12) {
        proj.hitIds.add(en);
        const res = en.takeDamage(proj.damage, proj.facing, true, true, armorDmg);
        if (!this.hitstopVictims.includes(en)) this.hitstopVictims.push(en);
        const fxY = en.groundY + sp.hitFxOffsetY;
        const popY = en.groundY - sp.popupOffsetY;
        this.combat.spawnFx('hit_heavy', en.worldX, fxY, proj.facing === -1, undefined, en.groundY + 8, sp.hitFlashScale);
        this.combat.spawnImpactSparks(en.worldX, fxY, proj.facing, 0xffe066, 5);
        if (res.armorBroken) {
          fmSynth.sfx('armor_break');
          if (featureFlags.isEnabled('combatReadabilityHints')) {
            this.spawnPopup('ARMOR BREAK!', en.worldX, popY, 0xfacc15);
          }
          this.bossDirector.onArmorBreak(en);
          this.triggerHitZoom(1.028, 115);
          if (grantMeter) {
            this.addSuperMeter(proj.playerIndex, 'specialEvent');
          }
        } else if (res.armored) {
          fmSynth.sfx('armor_absorb');
          if (featureFlags.isEnabled('combatReadabilityHints')) {
            this.spawnPopup('ARMOR!', en.worldX, popY, 0xf59e0b);
          }
        } else if (res.poiseCounter) {
          fmSynth.sfx('armor_absorb');
          if (featureFlags.isEnabled('combatReadabilityHints')) {
            this.spawnPopup('POISE!', en.worldX, popY, 0xfacc15);
          }
        } else {
          fmSynth.sfx('hit_heavy');
          if (grantMeter) {
            this.addSuperMeter(proj.playerIndex, 'heavyHit');
          }
        }
        this.applyHitstop(48);
        this.addShake(2.2, 100);
        this.combat.showDamageNumber(proj.damage, en.worldX, fxY - 12, proj.kind !== 'corvid_swoop');
        this.registerComboHit(proj.playerIndex, grantMeter);
        this.lastHitEnemy = en;
        this.bossDirector.checkBossTriggers(en);
        if (res.killed && en.hp <= 0) {
          this.combat.awardScoreAndCheck1Up(proj.playerIndex, en.def.scoreValue, en.worldX, en.groundY - 96);
          this.spawnPopup(`+${en.def.scoreValue}`, en.worldX, popY, 0xffe066);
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
          this.spawnPopup('DISMOUNT! +600', bk.worldX, bk.groundY - 82, 0xffcf44);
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
        this.spawnPopup('NOT MY HAGGIS! +500', this.seagull.worldX, this.seagull.groundY - 72, 0x38bdf8);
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
    const p1F = this.fighters[0];
    const p2F = this.fighters[1];
    const swapCd = Math.max(1, sessionStore.getTeamModifiers().swapCooldownMs);
    const rank = getComboRank(this.comboCount);
    const camScrollX = this.cameraDirector.scrollX;
    let banterDimAlpha = false;
    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i];
      if (!this.playerDownWaiting[f.playerIndex] && f.worldX - camScrollX > 268 && f.groundY > 294) {
        banterDimAlpha = true;
        break;
      }
    }

    const snap = this.hudSnapScratch;
    snap.stageNumber = this.stageDef.stageNumber;
    snap.timeLeft = this.timeLeft;
    snap.showGo = this.cameraDirector.showGoArrow;
    snap.bossBanner = this.bossDirector.bossBanner;
    snap.bossTagline = this.bossDirector.bossBanner ? this.bossDirector.bossTagline : undefined;
    snap.bossHudKey = this.bossDirector.bossBanner ? this.bossDirector.bossHudKey : undefined;
    snap.p1SwapReady = p1F ? Math.max(0, Math.min(1, 1 - p1F.swapCooldownMs / swapCd)) : 1;
    snap.p2SwapReady = p2F ? Math.max(0, Math.min(1, 1 - p2F.swapCooldownMs / swapCd)) : 1;
    snap.p1AssistReady = p1F ? Math.max(0, Math.min(1, 1 - p1F.assistCooldownMs / ASSIST_COOLDOWN_MS)) : 1;
    snap.p2AssistReady = p2F ? Math.max(0, Math.min(1, 1 - p2F.assistCooldownMs / ASSIST_COOLDOWN_MS)) : 1;
    snap.p1SuperMeter = this.superMeter.getRatio(0);
    snap.p2SuperMeter = this.superMeter.getRatio(1);
    snap.p1NeedStarPulse = this.needStarPulseMs[0] > 0;
    snap.p2NeedStarPulse = this.needStarPulseMs[1] > 0;
    snap.p1Weapon = p1F ? p1F.getWeaponHudSnapshot() : null;
    snap.p2Weapon = p2F ? p2F.getWeaponHudSnapshot() : null;
    snap.p1PortraitMood = p1F ? p1F.getPortraitMood() : 0;
    snap.p2PortraitMood = p2F ? p2F.getPortraitMood() : 0;
    snap.comboCount = this.comboCount;
    snap.comboTimerMs = this.comboTimerMs;
    snap.comboRankLabel = rank.label || undefined;
    snap.comboTimerRatio = this.comboTimerMs > 0 ? Math.max(0, Math.min(1, this.comboTimerMs / 2400)) : 0;
    snap.banterDimAlpha = banterDimAlpha;

    const showEnemy =
      this.lastHitEnemy &&
      !this.lastHitEnemy.dead &&
      (this.lastHitEnemy.hp > 0 || (this.lastHitEnemy.def.isBoss && this.lastHitEnemy.state === 'dying'));
    if (showEnemy && this.lastHitEnemy) {
      const es = this.hudEnemyScratch;
      es.name = this.lastHitEnemy.displayName;
      es.hp = Math.max(0, this.lastHitEnemy.hp);
      es.maxHp = this.lastHitEnemy.maxHp;
      es.bars = this.lastHitEnemy.def.bars;
      es.isBoss = this.lastHitEnemy.def.isBoss;
      es.hudKey = this.lastHitEnemy.def.hudKey;
      es.superArmor = this.lastHitEnemy.superArmor;
      es.maxSuperArmor = this.lastHitEnemy.getMaxSuperArmor();
      es.armorActive = this.lastHitEnemy.isSuperArmorActive();
      snap.lastEnemy = es;
    } else {
      snap.lastEnemy = null;
    }
    this.events.emit('hud:update', snap);
  }

  private updateCurbPropShadows(): void {
    for (let i = 0; i < this.curbShadows.length; i++) {
      const cs = this.curbShadows[i];
      if (!cs.dimmed && cs.prop.broken) {
        cs.dimmed = true;
        if (cs.shadow.active) cs.shadow.setAlpha(0.14);
      }
    }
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
    this.updateCurbPropShadows();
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
        const p1Delta = Math.max(0, sessionStore.state.players[0].score - this.p1ScoreAtStart);
        const p2Delta = sessionStore.state.twoPlayer
          ? Math.max(0, sessionStore.state.players[1].score - this.p2ScoreAtStart)
          : 0;
        transitionToScene(
          this,
          'StageClearScene',
          {
            stageId: this.stageDef.id,
            timeLeft: Math.floor(this.timeLeft),
            stageScore: Math.max(p1Delta, p2Delta)
          },
          240
        );
      }
    }
  }

  public update(_time: number, delta: number): void {
    if (isSceneTransitioning(this)) return;
    const dtMs = Math.min(delta, 50);
    const dtSec = dtMs / 1000;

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
            this.superMeter.refill(f.playerIndex);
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
        this.recordGameOverRunScore();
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

    // Stylized 0.9s Arcade Boss Title Card freeze-frame (skippable on Attack/Start, #169 Sec 3 #1)
    if (this.bossDirector.isSplashCardActive()) {
      const skip =
        inp1.justAttack ||
        inp1.justStart ||
        Boolean(inp2 && (inp2.justAttack || inp2.justStart));
      if (this.bossDirector.updateSplashCard(dtMs, skip)) {
        this.applyCameraAndShake(dtMs);
        this.emitHudSnapshot();
        return;
      }
    }

    // Proper Phaser scene pause (ESC / Gamepad Start / P1-P2 Start; pauses BOTH HudScene & StageScene cleanly!)
    const p1Pause = !this.playerDownWaiting[0] && Boolean(inp1.justPause);
    const p2Pause = Boolean(inp2 && !this.playerDownWaiting[1] && inp2.justPause);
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
          this.spawnPopup(`${rank.label} +${bonus}`, px, py, 0x48e0f0);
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

    const minPX = this.cameraDirector.getMinPlayerX();
    const maxPX = this.cameraDirector.getMaxPlayerX();
    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i];
      const fInp = f.playerIndex === 0 ? inp1 : (inp2 ?? undefined);
      this.fighterCtrl.handlePlayerControl(f, dtSec, dtMs, fInp);
      if (!this.playerDownWaiting[f.playerIndex]) {
        f.updateVisuals(dtSec, dtMs, this.stageDef.walkMinY, this.stageDef.walkMaxY, minPX, maxPX);
        this.combat.resolveFighterAttack(f, this.enemies, this.bikers, this.props, this.seagull);
        if (this.fighters.length === 2) {
          const partner = this.fighters[1 - i];
          if (partner && !this.playerDownWaiting[partner.playerIndex]) {
            this.combat.resolveCoopFriendlyFire(f, partner);
          }
        }
      }
    }

    // Update active drive-by Tag Assist cameos & idle Corvid cameo
    this.teamAssist.update(dtSec, dtMs, this.enemies);
    this.updateCorvidIdleCameo(dtSec, dtMs);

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
          this.spawnPopup('YOINK!', tgt.worldX, tgt.groundY - 40, 0xffaa33);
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
        dtSec,
        dtMs,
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
        if (Math.abs(dx) < 22 && Math.abs(dy) < 14) {
          const pushX = (dx >= 0 ? 1 : -1) * 28 * dtSec;
          const pushY = (dy >= 0 ? 1 : -1) * 18 * dtSec;
          a.worldX -= pushX;
          b.worldX += pushX;
          a.groundY -= pushY;
          b.groundY += pushY;
        }
      }
    }

    for (let i = 0; i < this.enemies.length; i++) {
      const enemy = this.enemies[i];
      const target = this.pickNearestFighter(enemy.worldX, enemy.groundY);
      this.currentAiTarget = target;
      enemy.updateAI(
        dtSec,
        dtMs,
        target,
        this.cameraDirector.lockMinX,
        this.cameraDirector.lockMaxX,
        this.stageDef.walkMinY,
        this.stageDef.walkMaxY,
        this.activeAttackersBuf.has(enemy),
        this.enemyAiCallbacks,
        dtMs
      );
    }
    this.currentAiTarget = null;

    this.combat.resolveThrownBowling(this.enemies);
    for (let i = 0; i < this.props.length; i++) this.props[i].update(dtMs);
    this.updateCurbPropShadows();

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
    for (let i = 0; i < this.pickups.length; i++) {
      this.pickups[i].update(dtSec, dtMs, minPX, maxPX, this.magnetTargetsBuf);
    }
    compactInPlace(this.pickups, keepUncollectedPickup);
    this.updatePickupHints();

    for (let i = 0; i < this.projectiles.length; i++) {
      const proj = this.projectiles[i];
      proj.update(dtSec, dtMs);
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
              proj.destroy();
              break;
            }
          }
        }
      }
    }
    compactInPlace(this.projectiles, keepActiveProjectile);

    // Count dying enemies ONLY on final wave so CameraDirector never prematurely ends the stage mid-collapse (#166)!
    const isFinalWave = this.cameraDirector.currentWaveIndex === this.stageDef.waves.length - 1;
    let livingCount = this.defeatDramaMode !== 'none' ? 1 : 0;
    for (let i = 0; i < this.enemies.length; i++) {
      const en = this.enemies[i];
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

    this.cameraDirector.update(dtMs, this.fighterXsBuf, livingCount);
    if (isSceneTransitioning(this)) return;
    this.applyCameraAndShake(dtMs);
    this.bossDirector.syncCombatMusicIntensity();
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
