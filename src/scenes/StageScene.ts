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
import { SuperMeterSystem } from '../systems/SuperMeterSystem';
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
const VALID_WEAPON_TYPES = new Set<string>([
  'cone_bat',
  'lead_pipe',
  'kunai',
  'club_mate',
  'ubahn_baton',
  'hero_sword',
  'buster_blade'
]);

function parseValidHero(raw: unknown): FighterId | null {
  return typeof raw === 'string' && VALID_HERO_IDS.has(raw) ? (raw as FighterId) : null;
}

function parseValidWeapon(raw: unknown): WeaponType | null {
  return typeof raw === 'string' && VALID_WEAPON_TYPES.has(raw) ? (raw as WeaponType) : null;
}

function getComboRank(count: number): { label: string; tier: number } {
  if (count >= 18) return { label: 'GRUMP GOD!', tier: 5 };
  if (count >= 12) return { label: 'OUTRAGEOUS!', tier: 4 };
  if (count >= 8) return { label: "ROCKIN'!", tier: 3 };
  if (count >= 5) return { label: 'GREAT!', tier: 2 };
  if (count >= 3) return { label: 'GOOD!', tier: 1 };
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
  private timeLeft = 99;
  private timeAccum = 0;
  private stageClearDelayMs = -1;
  private startAtBoss = false;
  private sandboxHero: FighterId | null = null;
  private sandboxWeapon: WeaponType | null = null;
  private runScoreRecorded = false;

  private comboCount = 0;
  private comboTimerMs = 0;
  private comboLastTier = 0;
  private comboLastPlayer: 0 | 1 = 0;
  private highComboBanterMilestone = 0;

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
  private tipContainer: Phaser.GameObjects.Container | null = null;
  private tipText: Phaser.GameObjects.BitmapText | null = null;
  private tipTimer: Phaser.Time.TimerEvent | null = null;

  // Reusable zero-GC hot-loop buffers, hoisted callbacks & HUD scratch objects
  private readonly eligiblePool: { e: EnemyEntity; dist: number }[] = [];
  private readonly eligibleBuf: { e: EnemyEntity; dist: number }[] = [];
  private readonly activeAttackersBuf = new Set<EnemyEntity>();
  private readonly fighterXsBuf: number[] = [];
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
    // Strictly require matching urlStage so ?scene=CorvidRitualScene&hero=... never leaks into later stages!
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
    this.timeLeft = this.stageDef.timeLimit;
    this.timeAccum = 0;
    this.stageClearDelayMs = -1;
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
    this.seagull = null;
    this.seagullTimerMs = 0;
    this.seagullCooldownMs = 4500;
    this.p1ScoreAtStart = sessionStore.state.players[0].score;
    this.p2ScoreAtStart = sessionStore.state.players[1].score;
    this.stageStartBanterTimer = null;
    this.tipContainer = null;
    this.tipText = null;
    this.tipTimer = null;
  }

  private addShake(intensity: number, durationMs: number): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimerMs = Math.max(this.shakeTimerMs, durationMs);
    this.shakeDurationMs = Math.max(this.shakeDurationMs, this.shakeTimerMs);
  }

  private handleGroundImpact(x: number, groundY: number, heavy: boolean): void {
    if (featureFlags.isEnabled('hitSparksAndTrails')) {
      this.combat.spawnFx('dust_puff', x, groundY - 2, false, undefined, groundY - 0.3, heavy ? 1.15 : 0.78);
    }
    fmSynth.sfx('land_thud');
    if (heavy) {
      this.addShake(1.6, 80);
    }
  }

  private handleWallBounce(x: number, groundY: number, z: number, wallSide: -1 | 1): void {
    fmSynth.sfx('wall_bounce');
    const impactY = Math.round(groundY - z - 28);
    this.combat.spawnFx('dust_puff', x, impactY, wallSide === 1, undefined, groundY + 6, 1.15);
    this.combat.spawnFx('shock_ring', x, impactY, wallSide === 1, 0xfacc15, groundY + 7, 0.95);
    this.addShake(3, 105);
  }

  private handleJustEvade(fighter: FighterEntity): void {
    this.combat.awardScoreAndCheck1Up(fighter.playerIndex, 150, fighter.worldX, fighter.groundY - 96);
    this.superMeter.add(fighter.playerIndex, 'specialEvent');
    fmSynth.sfx('combo_rank');
    this.combat.spawnFx('shock_ring', fighter.worldX, fighter.groundY - 28, false, 0x48e0f0, fighter.groundY + 7, 0.72);
    this.spawnPopup('EVADE! +150', fighter.worldX, fighter.groundY - 84, 0x48e0f0);
  }

  private emitBanter(trigger: BanterTrigger, key?: string, preferHeroId?: FighterId): void {
    if (!featureFlags.isEnabled('inStageBanter')) return;
    if (this.stageClearDelayMs > 0 || this.continueMode || this.bossDirector?.scriptedDefeatTriggered) return;
    const leadHero = preferHeroId ?? this.fighters[0]?.fighterId;
    const payload = pickBanterPayload(trigger, key, leadHero);
    if (payload) {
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
        this.superMeter.add(playerIndex, 'comboTier');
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
            this.superMeter.add(target.playerIndex, 'damageTaken');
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
              this.superMeter.add(f.playerIndex, 'damageTaken');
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
      if (this.tipText?.active) {
        this.tipText.setText(this.getMovesetTipLabel());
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
      this.tipTimer?.remove(false);
      this.tipTimer = null;
      if (this.tipContainer?.active) this.tipContainer.destroy();
      this.tipContainer = null;
      this.tipText = null;
      this.bossDirector?.destroy();
      this.teamAssist?.destroy();
      this.parallax?.destroy();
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

    // 5-Layer Multi-Level Parallax & Atmospheric Stage Renderer
    this.parallax = new StageParallaxRenderer(this, resolveStageVisuals(this.stageDef), this.stageDef.length, {
      skylineKey: this.stageDef.skylineKey,
      midBgKey: this.stageDef.midBgKey,
      roadKey: this.stageDef.roadKey
    });

    this.bossDirector = new BossEventDirector(this, {
      getStageDef: () => this.stageDef,
      getEnemies: () => this.enemies,
      getFighters: () => this.fighters,
      getCameraDirector: () => this.cameraDirector,
      getCombat: () => this.combat,
      isStageClearOrContinue: () => this.stageClearDelayMs > 0 || this.continueMode,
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
      onPlayerDamaged: (pIdx) => this.superMeter.add(pIdx, 'damageTaken'),
      onBossBanter: (bossKey) => this.emitBanter('boss_phase', bossKey)
    });

    this.combat = new CombatSystem(this, {
      onHitstop: (ms) => {
        this.hitstopMs = Math.max(this.hitstopMs, ms);
      },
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
        this.superMeter.add(playerIndex, kind);
      },
      onThrownWeaponBounce: (weaponType, x, groundY, remainingUses, bounceDir) => {
        const clampedX = Math.max(this.cameraDirector.getMinPlayerX(), Math.min(this.cameraDirector.getMaxPlayerX(), x));
        const clampedY = Math.max(this.stageDef.walkMinY, Math.min(this.stageDef.walkMaxY, groundY));
        this.pickups.push(new PickupEntity(this, weaponType, clampedX, clampedY, true, remainingUses, 260, bounceDir));
      },
      onEnemyHit: (enemy, killed) => {
        this.lastHitEnemy = enemy;
        if (killed) {
          this.spawnPopup(`+${enemy.def.scoreValue}`, enemy.worldX, enemy.groundY - enemy.sizeProfile.popupOffsetY, 0xffe066);
          if (enemy.def.isFinalBoss) {
            this.clearEnemyHazardsOnFinalClear();
          }
        }
        this.bossDirector.checkBossTriggers(enemy);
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
              this.superMeter.add(playerIndex, 'specialEvent');
            } else {
              this.superMeter.add(playerIndex, 'heavyHit');
            }
            this.registerComboHit(playerIndex);
            if (res.killed) {
              this.combat.awardScoreAndCheck1Up(playerIndex, en.def.scoreValue, en.worldX, en.groundY - 96);
              this.spawnPopup(`+${en.def.scoreValue}`, en.worldX, en.groundY - en.sizeProfile.popupOffsetY, 0xffe066);
              fmSynth.sfx('ko_groan');
            }
            this.bossDirector.checkBossTriggers(en);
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
        if (killed) {
          this.spawnPopup(`+${enemy.def.scoreValue}`, enemy.worldX, enemy.groundY - enemy.sizeProfile.popupOffsetY, 0xffe066);
          if (enemy.def.isFinalBoss) this.clearEnemyHazardsOnFinalClear();
        }
        this.bossDirector.checkBossTriggers(enemy);
      },
      onArmorBreak: (enemy) => this.bossDirector.onArmorBreak(enemy),
      onComboHit: (pIdx) => this.registerComboHit(pIdx),
      onPlayerHitEvent: (pIdx, kind) => this.superMeter.add(pIdx, kind),
      onHitstop: (ms) => {
        this.hitstopMs = Math.max(this.hitstopMs, ms);
      },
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
      isScriptedDefeatTriggered: () => this.bossDirector.scriptedDefeatTriggered,
      isPlayerDownWaiting: (pIdx) => this.playerDownWaiting[pIdx],
      clearPlayerDownWaiting: (pIdx) => {
        this.playerDownWaiting[pIdx] = false;
      },
      setLastHitEnemy: (enemy) => {
        this.lastHitEnemy = enemy;
      },
      setHitstop: (ms) => {
        this.hitstopMs = Math.max(this.hitstopMs, ms);
      },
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
        onSpawnEnemy: (sp, minX, maxX) => this.spawnEnemy(sp, minX, maxX),
        onSpawnBiker: (bk, minX, maxX) => this.spawnBiker(bk, minX, maxX),
        onWaveStart: (wave) => this.bossDirector.onWaveStart(wave),
        onWaveCleared: (wave) => {
          if (!wave.isBossWave && this.cameraDirector.currentWaveIndex < this.stageDef.waves.length) {
            fmSynth.sfx('go_chime');
            this.emitBanter('wave_clear');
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
          this.clearEnemyHazardsOnFinalClear();
          this.stageClearDelayMs = 1500;
          this.bossDirector.combatIntensityLevel = 0;
          fmSynth.setCombatIntensity(0);
          fmSynth.playTrack('stage_clear');
          for (let i = 0; i < this.fighters.length; i++) {
            const f = this.fighters[i];
            f.setState('victory', 2000);
            f.playAnim('victory', false);
          }
        }
      }
    );

    const diff = settingsStore.get().difficulty;
    for (const p of this.stageDef.props) {
      this.props.push(new PropEntity(this, p.type, p.x, p.groundY, p.drop));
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

    fmSynth.playTrack(this.stageDef.music);
    if (this.startAtBoss) this.cameraDirector.jumpToBossWave(this.stageDef.waves.length - 1);

    this.buildOverlays();
    const hudInit: HudInitData = { sourceSceneKey: 'StageScene', mode: 'brawler' };
    this.scene.launch('HudScene', hudInit);

    if (!this.startAtBoss) {
      this.showStageIntroCard();
      this.showMovesetTipIfW1();
      this.stageStartBanterTimer = this.time.delayedCall(2100, () => {
        this.emitBanter('stage_start', this.stageDef.id);
      });
    }
  }

  private getMovesetTipLabel(): string {
    const pad = gamepadToast.isConnected();
    const roll = formatPromptGlyph('dodge', pad);
    const assist = formatPromptGlyph('assist', pad);
    const atk = formatPromptGlyph('attack', pad).split('/')[0];
    const jmp = formatPromptGlyph('jump', pad).split('/')[0];
    return `${roll}/2xU-D: ROLL  ${assist}: ASSIST  ${atk}+${jmp}: BACK/THROW`;
  }

  private showMovesetTipIfW1(): void {
    if (this.stageDef.id !== 'w1-1' || !featureFlags.isEnabled('combatReadabilityHints')) return;
    const label = this.getMovesetTipLabel();
    const container = this.add.container(CENTER_X, 172).setScrollFactor(0).setDepth(STAGE_DEPTHS.BANNER - 2).setAlpha(0);
    const bg = this.add.rectangle(0, 0, 404, 18, 0x070914, 0.82).setStrokeStyle(1, 0x48e0f0, 0.75);
    const txt = this.add.bitmapText(0, 0, FONT_SMALL, label, 8).setOrigin(0.5).setTint(0xdbe2f4);
    container.add([bg, txt]);
    this.tipContainer = container;
    this.tipText = txt;

    this.tweens.add({ targets: container, alpha: 1, duration: 220, ease: 'Quad.easeOut' });
    this.tipTimer = this.time.delayedCall(5400, () => {
      if (!container.active) return;
      this.tweens.add({
        targets: container,
        alpha: 0,
        duration: 280,
        onComplete: () => {
          if (container.active) container.destroy();
          if (this.tipContainer === container) {
            this.tipContainer = null;
            this.tipText = null;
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

  private triggerHitZoom(scale: number, durationMs: number): void {
    if (!featureFlags.isEnabled('dynamicHitZoom') || featureFlags.isEnabled('piPerformanceMode')) return;
    const cam = this.cameras?.main;
    if (!cam) return;
    this.hitZoomTween?.stop();
    this.hitZoomTween = null;
    cam.setZoom(1);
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
      // Spawn bosses just off the active viewport right edge so they stride onscreen while the Warning Strip is live!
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

  private spawnPopup(text: string, x: number, y: number, color: number): void {
    const t = this.add
      .bitmapText(Math.round(x), Math.round(y), FONT_SMALL, text, 8)
      .setOrigin(0.5)
      .setTint(color)
      .setDepth(STAGE_DEPTHS.POPUP);
    this.tweens.add({ targets: t, y: Math.round(y - 26), alpha: 0, duration: 640, onComplete: () => t.destroy() });
  }

  private updatePickupHints(): void {
    for (let i = 0; i < this.pickups.length; i++) {
      const pk = this.pickups[i];
      if (pk.collected) continue;
      let hint: 'PICK' | 'SWAP' | null = null;
      for (let j = 0; j < this.fighters.length; j++) {
        const f = this.fighters[j];
        if (f.state === 'ko' || this.playerDownWaiting[f.playerIndex]) continue;
        if (Math.abs(pk.worldX - f.worldX) <= 40 && Math.abs(pk.groundY - f.groundY) <= 26) {
          hint = pk.def.kind === 'weapon' && f.equippedWeapon ? 'SWAP' : 'PICK';
          break;
        }
      }
      pk.setHint(hint);
    }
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

    // 2P Co-op: only open full Continue overlay when ALL active players are out of lives!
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

  private clearHitstopVibration(): void {
    if (this.hitstopVictims.length === 0) return;
    for (let i = 0; i < this.hitstopVictims.length; i++) {
      const v = this.hitstopVictims[i];
      if (!v.dead) {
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
      // Keep vertical shake tighter (<=2px) and synced to parallax so shadows stay planted on the road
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
          this.triggerHitZoom(1.035, 115);
          if (grantMeter) {
            this.superMeter.add(proj.playerIndex, 'specialEvent');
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
            this.superMeter.add(proj.playerIndex, 'heavyHit');
          }
        }
        this.hitstopMs = Math.max(this.hitstopMs, 48);
        this.addShake(2.2, 100);
        this.combat.showDamageNumber(proj.damage, en.worldX, fxY - 12, proj.kind !== 'corvid_swoop');
        this.registerComboHit(proj.playerIndex, grantMeter);
        this.lastHitEnemy = en;
        if (res.killed) {
          this.combat.awardScoreAndCheck1Up(proj.playerIndex, en.def.scoreValue, en.worldX, en.groundY - 96);
          this.spawnPopup(`+${en.def.scoreValue}`, en.worldX, popY, 0xffe066);
          fmSynth.sfx('ko_groan');
          if (en.def.isFinalBoss) this.clearEnemyHazardsOnFinalClear();
        }
        this.bossDirector.checkBossTriggers(en);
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
            this.superMeter.add(proj.playerIndex, 'specialEvent');
          }
          this.registerComboHit(proj.playerIndex, grantMeter);
          const dis = new EnemyEntity(this, bk.dismountType, bk.worldX, bk.groundY, settingsStore.get().difficulty);
          dis.onGroundImpact = (gx, gy, heavy) => this.handleGroundImpact(gx, gy, heavy);
          dis.onWallBounce = (wx, gy, wz, wallSide) => this.handleWallBounce(wx, gy, wz, wallSide);
          dis.takeDamage(1, bk.dir === 1 ? -1 : 1, true, true);
          this.enemies.push(dis);
          if (!proj.piercing) {
            proj.destroy();
            return;
          }
        }
      }
    }

    // 3. Seagull
    if (this.seagull && !this.seagull.dead && this.seagull.state === 'swoop' && !proj.hitIds.has(this.seagull)) {
      if (Math.abs(this.seagull.worldX - proj.worldX) <= 44 && Math.abs(this.seagull.groundY - proj.groundY) <= 34) {
        proj.hitIds.add(this.seagull);
        this.seagull.scareAway();
        this.combat.awardScoreAndCheck1Up(proj.playerIndex, 500, this.seagull.worldX, this.seagull.groundY - 82);
        this.combat.spawnFx('hit_light', this.seagull.worldX, this.seagull.groundY - this.seagull.z);
        this.spawnPopup('SHOO! +500', this.seagull.worldX, this.seagull.groundY - 72, 0x38bdf8);
        if (!proj.piercing) {
          proj.destroy();
          return;
        }
      }
    }

    // 4. Breakable props (e.g., blasting hazard drums with Unicorn Blast / Death Glare / Chin Wave!)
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

  public update(_time: number, delta: number): void {
    if (isSceneTransitioning(this)) return;
    const dtMs = Math.min(delta, 50);
    const dtSec = dtMs / 1000;

    if (this.pauseGuardMs > 0) this.pauseGuardMs = Math.max(0, this.pauseGuardMs - dtMs);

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

    if (this.stageClearDelayMs > 0) {
      this.stageClearDelayMs -= dtMs;
      if (this.stageClearDelayMs <= 0) {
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
          200
        );
      }
      return;
    }

    if (this.bossDirector.updateScriptedDefeat(dtSec, dtMs)) {
      return;
    }

    const isCoop = sessionStore.state.twoPlayer;
    const inp1 = this.inputMgr.poll(0, isCoop, this.time.now);
    const inp2 = isCoop && this.fighters.length > 1 ? this.inputMgr.poll(1, true, this.time.now) : null;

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
              this.superMeter.add(f.playerIndex, 'damageTaken');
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
        this.enemyAiCallbacks
      );
    }
    this.currentAiTarget = null;

    this.combat.resolveThrownBowling(this.enemies);
    for (let i = 0; i < this.props.length; i++) this.props[i].update(dtMs);
    for (let i = 0; i < this.pickups.length; i++) this.pickups[i].update(dtSec, dtMs, minPX, maxPX);
    compactInPlace(this.pickups, keepUncollectedPickup);
    this.updatePickupHints();

    for (let i = 0; i < this.projectiles.length; i++) {
      const proj = this.projectiles[i];
      proj.update(dtSec, dtMs);
      if (!proj.active) continue;
      if (proj.owner === 'player') {
        if (proj.kind === 'thrown_weapon') {
          this.combat.resolveThrownWeaponProjectile(proj, this.enemies, this.bikers, this.seagull, this.props);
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
              this.superMeter.add(f.playerIndex, 'damageTaken');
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

    let livingCount = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      if (this.enemies[i].state !== 'dying') livingCount += 1;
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
    snap.p1Weapon = p1F ? p1F.getWeaponHudSnapshot() : null;
    snap.p2Weapon = p2F ? p2F.getWeaponHudSnapshot() : null;
    snap.p1PortraitMood = p1F ? p1F.getPortraitMood() : 0;
    snap.p2PortraitMood = p2F ? p2F.getPortraitMood() : 0;
    snap.comboCount = this.comboCount;
    snap.comboTimerMs = this.comboTimerMs;
    snap.comboRankLabel = rank.label || undefined;
    snap.comboTimerRatio = this.comboTimerMs > 0 ? Math.max(0, Math.min(1, this.comboTimerMs / 2400)) : 0;
    snap.banterDimAlpha = banterDimAlpha;

    if (this.lastHitEnemy && !this.lastHitEnemy.dead && this.lastHitEnemy.hp > 0) {
      const es = this.hudEnemyScratch;
      es.name = this.lastHitEnemy.displayName;
      es.hp = this.lastHitEnemy.hp;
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
