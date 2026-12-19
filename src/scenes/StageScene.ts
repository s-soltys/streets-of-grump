import Phaser from 'phaser';
import { fmSynth, type CombatIntensityLevel } from '../audio/fmSynth';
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
import { FIGHTER_MAP } from '../data/characters';
import { ENEMY_DEFS } from '../data/enemies';
import { ITEM_DEFS, getWeaponTiming } from '../data/items';
import { HERO_FRAMES, HERO_SHEET } from '../data/spriteFrames';
import { resolveStageVisuals } from '../data/stageTemplates';
import { getStageDef } from '../data/worlds';
import { BikerEnemy } from '../entities/BikerEnemy';
import { EnemyEntity } from '../entities/Enemy';
import { FighterEntity } from '../entities/Fighter';
import { PickupEntity } from '../entities/Pickup';
import { ProjectileEntity } from '../entities/Projectile';
import { PropEntity } from '../entities/Prop';
import { SeagullEntity } from '../entities/SeagullEntity';
import { CameraDirector } from '../systems/CameraDirector';
import { CombatSystem } from '../systems/CombatSystem';
import { featureFlags } from '../systems/FeatureFlags';
import { gamepadToast } from '../systems/GamepadToast';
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
import type {
  BikerSpawn,
  EnemyType,
  FighterId,
  HudSnapshot,
  ItemType,
  StageDef,
  StageInitData,
  WaveEnemySpawn,
  WeaponType
} from '../types/game';
import type { PauseSceneData } from './PauseScene';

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

const BOSS_TAGLINES: Partial<Record<EnemyType, string>> = {
  jock: 'BARRAS BRAWLER',
  conehead: 'DUKE OF THE CLYDE',
  sven: 'GUARDIAN OF THE DOOR',
  baki: 'THE GRAPPLER',
  yujiro: 'THE OGRE',
  jk: 'EMPRESS OF RETCON'
};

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

export class StageScene extends Phaser.Scene {
  private stageDef!: StageDef;
  private inputMgr!: InputManager;
  private combat!: CombatSystem;
  private cameraDirector!: CameraDirector;
  private parallax!: StageParallaxRenderer;

  private fighters: FighterEntity[] = [];
  private enemies: EnemyEntity[] = [];
  private bikers: BikerEnemy[] = [];
  private props: PropEntity[] = [];
  private pickups: PickupEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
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
  private bossBanner: string | null = null;
  private bossTagline: string | undefined;
  private bossHudKey: string | undefined;
  private bossBannerMs = 0;
  private stageClearDelayMs = -1;
  private startAtBoss = false;
  private sandboxHero: FighterId | null = null;
  private sandboxWeapon: WeaponType | null = null;
  private combatIntensityLevel: CombatIntensityLevel = 0;
  private runScoreRecorded = false;

  private comboCount = 0;
  private comboTimerMs = 0;
  private comboLastTier = 0;
  private comboLastPlayer: 0 | 1 = 0;

  private pauseGuardMs = 0;
  private continueMode = false;
  private continueSeconds = 10;
  private continueAccum = 0;
  private continueOverlay!: Phaser.GameObjects.Container;
  private continueNumText!: Phaser.GameObjects.BitmapText;
  private playerDownWaiting: [boolean, boolean] = [false, false];
  private scoreAtStart = 0;

  private yujiroEntered = false;
  private hanmaPrimary: 'baki' | 'yujiro' = 'baki';
  private hanmaSwapTimerMs = 4500;
  private scriptedDefeatTimerMs = 0;
  private scriptedDefeatTriggered = false;
  private scriptedDefeatDelayMs = -1;

  // Reusable zero-GC hot-loop buffers & hoisted enemy AI callbacks
  private readonly eligibleBuf: { e: EnemyEntity; dist: number }[] = [];
  private readonly activeAttackersBuf = new Set<EnemyEntity>();
  private readonly fighterXsBuf: number[] = [];
  private currentAiTarget: FighterEntity | null = null;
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
    const allowUrlFallback = Boolean(urlParams && (!urlStage || urlStage === this.stageDef.id));
    this.sandboxHero =
      parseValidHero(data?.hero) ?? (allowUrlFallback ? parseValidHero(urlParams?.get('hero')) : null);
    this.sandboxWeapon =
      parseValidWeapon(data?.weapon ?? data?.startWeapon) ??
      (allowUrlFallback ? parseValidWeapon(urlParams?.get('weapon')) : null);
    this.combatIntensityLevel = 0;
    this.runScoreRecorded = false;
    this.hitstopMs = 0;
    this.hitstopVictims.length = 0;
    this.shakeTimerMs = 0;
    this.shakeDurationMs = 0;
    this.shakeIntensity = 0;
    this.hitZoomTween = null;
    this.timeLeft = this.stageDef.timeLimit;
    this.timeAccum = 0;
    this.bossBanner = null;
    this.bossTagline = undefined;
    this.bossHudKey = undefined;
    this.bossBannerMs = 0;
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
    this.seagull = null;
    this.seagullTimerMs = 0;
    this.seagullCooldownMs = 4500;
    this.scoreAtStart = sessionStore.state.players[0].score;
    this.yujiroEntered = false;
    this.hanmaPrimary = 'baki';
    this.hanmaSwapTimerMs = 4500;
    this.scriptedDefeatTimerMs = 0;
    this.scriptedDefeatTriggered = false;
    this.scriptedDefeatDelayMs = -1;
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

  private syncCombatMusicIntensity(): void {
    if (this.stageClearDelayMs > 0 || this.continueMode || this.scriptedDefeatTriggered) {
      if (this.combatIntensityLevel !== 0) {
        this.combatIntensityLevel = 0;
        fmSynth.setCombatIntensity(0);
      }
      return;
    }
    let activeBossAlive = false;
    let bakiAlive = false;
    let jkPhase2 = false;
    let ogreUnleashed = false;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.dead || e.state === 'dying') continue;
      if (e.def.isBoss) activeBossAlive = true;
      if (e.def.type === 'baki') bakiAlive = true;
      if (e.def.role === 'boss_jk' && e.jkPhase2Triggered) jkPhase2 = true;
      if (e.def.type === 'yujiro' && e.ogreUnleashed) ogreUnleashed = true;
    }
    const bakiDefeated = this.yujiroEntered && !bakiAlive && activeBossAlive;
    const desired: CombatIntensityLevel =
      this.comboCount >= 18 || bakiDefeated || jkPhase2 || ogreUnleashed
        ? 2
        : this.comboCount >= 10 || activeBossAlive
          ? 1
          : 0;
    if (desired !== this.combatIntensityLevel) {
      this.combatIntensityLevel = desired;
      fmSynth.setCombatIntensity(desired);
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

  private registerComboHit(playerIndex: 0 | 1): void {
    this.comboCount += 1;
    this.comboTimerMs = 2400;
    this.comboLastPlayer = playerIndex;
    const rank = getComboRank(this.comboCount);
    if (rank.tier > this.comboLastTier && rank.tier >= 2) {
      this.comboLastTier = rank.tier;
      fmSynth.sfx('combo_rank');
      const hero = this.fighters[playerIndex] ?? this.fighters[0];
      this.combat.awardScoreAndCheck1Up(
        playerIndex,
        this.comboCount * 100,
        hero ? hero.worldX : CENTER_X,
        hero ? hero.groundY - 96 : 160
      );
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
        // Fixed directional melee check: enemies cannot phantom-hit players behind them!
        const inFront = (target.worldX - en.worldX) * en.facing >= -14;
        const inReach = Math.abs(target.worldX - en.worldX) <= reachX + target.sizeProfile.hurtboxRadiusX;
        const inDepth = Math.abs(target.groundY - en.groundY) <= en.sizeProfile.meleeDepthToleranceY;
        if (inFront && inReach && inDepth) {
          if (this.cameraDirector.activeWave?.isScriptedDefeatWave) {
            const effDmg = Math.max(dmg, 18);
            if (target.hp - effDmg <= Math.round(target.maxHp * 0.16)) {
              target.hp = 1;
              this.combat.spawnFx('hit_heavy', target.worldX, target.groundY - 40, en.facing === -1);
              this.triggerScriptedDefeat();
              return;
            }
          }
          if (target.takeDamage(dmg, en.facing, knock)) {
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
              new ProjectileEntity(
                this,
                'enemy',
                'retcon_bolt',
                0,
                en.worldX + en.facing * 26,
                topY,
                40,
                en.facing,
                en.def.attackDamage
              )
            );
          }
          if (Math.abs(botY - en.groundY) >= 8) {
            this.projectiles.push(
              new ProjectileEntity(
                this,
                'enemy',
                'retcon_bolt',
                0,
                en.worldX + en.facing * 26,
                botY,
                40,
                en.facing,
                en.def.attackDamage
              )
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
            f.takeDamage(20, f.worldX >= en.worldX ? 1 : -1, true);
          }
        }
      },
      onJkMeteor: (mx, my) => this.spawnJkMeteor(mx, my),
      onJkPhase2: (en) => {
        fmSynth.sfx('boss_transform');
        en.playRoar(460);
        this.bossBanner = 'EMPRESS OF RETCON!';
        this.bossTagline = 'PHASE II - REALITY UNRAVELS';
        this.bossHudKey = en.def.hudKey;
        this.bossBannerMs = 2400;
        this.combat.spawnFx('star_burst', en.worldX, en.groundY - 52, false, 0xd884ff);
        this.addShake(4.2, 300);
        this.triggerHitZoom(1.04, 150);
      }
    };
  }

  public create(): void {
    this.inputMgr = new InputManager(this);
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
    const onResume = () => {
      this.pauseGuardMs = 180;
    };
    this.events.on(Phaser.Scenes.Events.RESUME, onResume);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsubSettings();
      detachToast();
      this.events.off(Phaser.Scenes.Events.RESUME, onResume);
      this.hitZoomTween?.stop();
      this.hitZoomTween = null;
      this.cameras?.main?.setZoom(1);
      this.combatIntensityLevel = 0;
      fmSynth.setCombatIntensity(0);
      this.parallax?.destroy();
      this.fighters.length = 0;
      this.enemies.length = 0;
      this.bikers.length = 0;
      this.props.length = 0;
      this.pickups.length = 0;
      this.projectiles.length = 0;
      this.hitstopVictims.length = 0;
      this.eligibleBuf.length = 0;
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
        if (this.stageDef.id === 'w2-3' && (enemy.def.type === 'baki' || enemy.def.type === 'yujiro')) {
          this.hanmaPrimary = enemy.def.type === 'baki' ? 'yujiro' : 'baki';
          this.hanmaSwapTimerMs = 4500;
        }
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
        this.checkBossTriggers(enemy);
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
      onComboHit: (playerIndex) => this.registerComboHit(playerIndex),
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
            }
            this.registerComboHit(playerIndex);
            if (res.killed) {
              this.combat.awardScoreAndCheck1Up(playerIndex, en.def.scoreValue, en.worldX, en.groundY - 96);
              this.spawnPopup(`+${en.def.scoreValue}`, en.worldX, en.groundY - en.sizeProfile.popupOffsetY, 0xffe066);
              fmSynth.sfx('ko_groan');
            }
            this.checkBossTriggers(en);
          }
        }
        this.spawnPopup('BOOM!', x, groundY - 68, 0xff8833);
      }
    });

    const preBossKey = this.stageDef.preBossCutsceneId;
    this.cameraDirector = new CameraDirector(
      this.stageDef.length,
      this.stageDef.waves,
      Boolean(preBossKey && !sessionStore.state.bossIntrosSeen[preBossKey]),
      {
        onSpawnEnemy: (sp, minX, maxX) => this.spawnEnemy(sp, minX, maxX),
        onSpawnBiker: (bk, minX, maxX) => this.spawnBiker(bk, minX, maxX),
        onWaveStart: (wave) => {
          if (wave.isBossWave) {
            fmSynth.sfx('boss_warning');
            if (this.stageDef.bossMusic) fmSynth.playTrack(this.stageDef.bossMusic);
            this.cameraDirector.startIntroPan(96, 1100);
            const bossSpawn = wave.spawns.find((s) => ENEMY_DEFS[s.type]?.isBoss) ?? wave.spawns[0];
            const bDef = bossSpawn ? ENEMY_DEFS[bossSpawn.type] : null;
            this.bossBanner = wave.bossBanner ?? 'WARNING!';
            this.bossTagline =
              bossSpawn?.nameOverride === 'AIR CAPTAIN'
                ? 'SKY DREADNOUGHT'
                : bossSpawn
                  ? BOSS_TAGLINES[bossSpawn.type]
                  : undefined;
            this.bossHudKey = bDef?.hudKey;
            this.bossBannerMs = 2800;
          }
        },
        onWaveCleared: (wave) => {
          if (!wave.isBossWave && this.cameraDirector.currentWaveIndex < this.stageDef.waves.length) {
            fmSynth.sfx('go_chime');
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
          this.combatIntensityLevel = 0;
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
    this.scene.launch('HudScene');
    if (!this.startAtBoss) this.showStageIntroCard();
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

  private checkBossTriggers(enemy: EnemyEntity): void {
    if (enemy.def.isBoss && enemy.hp > 0 && enemy.hp <= enemy.maxHp * 0.5) {
      this.cameraDirector.triggerBossReinforcements();
    }
    if (
      this.stageDef.id === 'w2-3' &&
      enemy.def.type === 'baki' &&
      !this.yujiroEntered &&
      enemy.hp <= enemy.maxHp * 0.4
    ) {
      this.triggerYujiroJumpIn(enemy);
    }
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

  private triggerYujiroJumpIn(baki: EnemyEntity): void {
    this.yujiroEntered = true;
    baki.dead = false;
    baki.hp = Math.max(baki.hp, Math.round(baki.maxHp * 0.4));
    if (baki.state === 'dying') {
      baki.state = 'hurt';
      baki.stateTimerMs = 240;
    }
    this.hanmaPrimary = 'yujiro';
    this.hanmaSwapTimerMs = 4500;
    this.spawnPopup('HANMA BLOOD!', baki.worldX, baki.groundY - baki.sizeProfile.popupOffsetY, 0xef4444);
    fmSynth.sfx('boss_transform');
    fmSynth.sfx('boss_warning');
    fmSynth.playTrack('yujiro_ogre');
    this.bossBanner = 'YUJIRO HANMA ENTERS!';
    this.bossTagline = BOSS_TAGLINES.yujiro;
    this.bossHudKey = ENEMY_DEFS.yujiro.hudKey;
    this.bossBannerMs = 2800;
    this.cameras?.main?.flash(260, 220, 40, 40);
    this.addShake(4.6, 340);
    this.triggerHitZoom(1.045, 160);

    const dropX = Math.min(this.cameraDirector.lockMaxX - 60, this.cameraDirector.lockMinX + 410);
    const yujiro = new EnemyEntity(this, 'yujiro', dropX, 284, settingsStore.get().difficulty, 'YUJIRO HANMA');
    yujiro.onGroundImpact = (gx, gy, heavy) => this.handleGroundImpact(gx, gy, heavy);
    yujiro.onWallBounce = (wx, gy, wz, wallSide) => this.handleWallBounce(wx, gy, wz, wallSide);
    yujiro.startSkyDrop(240);
    this.enemies.push(yujiro);
    this.lastHitEnemy = yujiro;
  }

  private triggerScriptedDefeat(): void {
    if (this.scriptedDefeatTriggered) return;
    this.scriptedDefeatTriggered = true;
    this.scriptedDefeatDelayMs = 1250;
    this.bossBanner = 'DEFEATED?!';
    this.bossTagline = 'OVERWHELMING POWER';
    this.bossHudKey = ENEMY_DEFS.baki.hudKey;
    this.bossBannerMs = 1500;
    fmSynth.sfx('boss_transform');
    this.cameras?.main?.flash(320, 239, 68, 68);
    this.addShake(4.5, 380);
    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i];
      f.hp = Math.max(1, f.hp);
      f.setState('knockdown', 1400);
      f.playAnim('knockdown', false);
    }
  }

  private spawnCorvidSurge(fighter: FighterEntity): void {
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

  private spawnJkMeteor(x: number, groundY: number): void {
    const ring = this.add
      .ellipse(Math.round(x), Math.round(groundY), 74, 26, 0xc084fc, 0.32)
      .setStrokeStyle(2, 0xff66dd)
      .setDepth(groundY - 1);
    this.time.delayedCall(740, () => {
      if (ring.active) ring.destroy();
      // Guard against post-death meteors killing players during J.K.'s dying animation or stage clear!
      const jkAlive = this.enemies.some((e) => !e.dead && e.state !== 'dying' && e.def.role === 'boss_jk');
      if (!jkAlive || this.stageClearDelayMs > 0 || this.continueMode) return;
      this.combat.spawnFx('rage_ring', x, groundY - 22, false, 0xd884ff, groundY + 12);
      fmSynth.sfx('explosion');
      this.addShake(3.2, 160);
      for (let i = 0; i < this.fighters.length; i++) {
        const f = this.fighters[i];
        if (Math.abs(f.worldX - x) <= 44 && Math.abs(f.groundY - groundY) <= 26 && f.z < 22) {
          f.takeDamage(18, f.worldX >= x ? 1 : -1, true);
        }
      }
    });
  }

  private spawnPopup(text: string, x: number, y: number, color: number): void {
    const t = this.add
      .bitmapText(Math.round(x), Math.round(y), FONT_SMALL, text, 8)
      .setOrigin(0.5)
      .setTint(color)
      .setDepth(STAGE_DEPTHS.POPUP);
    this.tweens.add({ targets: t, y: Math.round(y - 26), alpha: 0, duration: 640, onComplete: () => t.destroy() });
  }

  private startWeaponSwing(fighter: FighterEntity, step: 1 | 2 | 3): void {
    if (!fighter.equippedWeapon) return;
    const wDef = ITEM_DEFS[fighter.equippedWeapon];
    const profile = wDef.weaponProfile;
    const timing = getWeaponTiming(fighter.equippedWeapon);
    const rangeBonus = wDef.rangeBonus ?? 24;
    const depthBonus = profile?.depthBonus ?? 0;
    const cls = profile?.weaponClass ?? wDef.weaponClass ?? 'medium';

    if (step === 1) {
      fighter.setState('weapon_swing_1', timing.swing1Ms);
      fighter.playAnim('weapon_swing_1', false);
      fmSynth.sfx(profile?.sfxSwing ?? 'weapon_swing_blunt');
      fighter.triggerHitbox(
        50 + rangeBonus,
        24 + depthBonus,
        Math.round(fighter.def.damage.jab1 + wDef.value * 0.75),
        false,
        cls === 'heavy',
        {
          isWeapon: true,
          swingStep: 1,
          activeStartPct: 0.22,
          activeEndPct: 0.58,
          canBreakBlock: cls === 'heavy' || Boolean(profile?.guardBreakBonus),
          armorDamage: cls === 'heavy' ? 2 : 1
        }
      );
    } else if (step === 2) {
      fighter.setState('weapon_swing_2', timing.swing2Ms);
      fighter.playAnim('weapon_swing_2', false);
      fmSynth.sfx(profile?.sfxSwing ?? 'weapon_swing_blunt');
      fighter.triggerHitbox(
        54 + rangeBonus,
        26 + depthBonus,
        Math.round(fighter.def.damage.jab2 + wDef.value * 0.9),
        false,
        cls !== 'light',
        {
          isWeapon: true,
          swingStep: 2,
          activeStartPct: 0.24,
          activeEndPct: 0.6,
          canBreakBlock: cls !== 'light' || Boolean(profile?.guardBreakBonus),
          armorDamage: cls === 'heavy' ? 2 : 1
        }
      );
    } else {
      fighter.setState('weapon_swing_3', timing.swing3Ms);
      fighter.playAnim('weapon_swing_3', false);
      fmSynth.sfx('weapon_cleave');
      fighter.triggerHitbox(
        64 + rangeBonus,
        30 + depthBonus + (cls === 'heavy' ? 2 : 0),
        Math.round(fighter.def.damage.finisher + wDef.value * 1.15),
        true,
        true,
        {
          isWeapon: true,
          swingStep: 3,
          activeStartPct: 0.32,
          activeEndPct: 0.66,
          canBreakBlock: true,
          armorDamage: 2
        }
      );
      this.spawnCorvidSurge(fighter);
    }
  }

  private startWeaponThrowState(fighter: FighterEntity, moveX: number): void {
    if (!fighter.equippedWeapon) return;
    if (moveX !== 0) fighter.facing = moveX > 0 ? 1 : -1;
    const timing = getWeaponTiming(fighter.equippedWeapon);
    fighter.z = 0;
    fighter.vz = 0;
    fighter.vx = 0;
    fighter.vy = 0;
    fighter.setState('weapon_throw', timing.throwMs);
    fighter.playAnim('weapon_throw', false);
    fmSynth.sfx('weapon_throw');
  }

  private launchWeaponThrow(fighter: FighterEntity): void {
    const wType = fighter.equippedWeapon;
    if (!wType) return;
    const wDef = ITEM_DEFS[wType];
    const profile = wDef.weaponProfile;
    const dmgScale = sessionStore.getTeamModifiers().damageMultiplier;
    const throwDmg = Math.max(1, Math.round((24 + wDef.value * (profile?.throwMult ?? 1.4)) * dmgScale));

    // Find best enemy in facing cone for weaponThrowAssist (+/-22px Z-lane homing)
    let targetGroundY: number | undefined;
    let bestScore = Infinity;
    for (let i = 0; i < this.enemies.length; i++) {
      const en = this.enemies[i];
      if (en.dead || en.state === 'dying') continue;
      const dx = (en.worldX - fighter.worldX) * fighter.facing;
      const dy = Math.abs(en.groundY - fighter.groundY);
      if (dx > 12 && dx <= 380 && dy <= 42) {
        const sc = dy * 4 + dx * 0.25;
        if (sc < bestScore) {
          bestScore = sc;
          targetGroundY = en.groundY;
        }
      }
    }

    this.projectiles.push(
      new ProjectileEntity(
        this,
        'player',
        'thrown_weapon',
        fighter.playerIndex,
        fighter.worldX + fighter.facing * 26,
        fighter.groundY,
        42,
        fighter.facing,
        throwDmg,
        {
          weaponType: wType,
          remainingUses: fighter.weaponUses,
          targetGroundY
        }
      )
    );

    if (profile?.ammoThrow) {
      fighter.weaponUses -= 1;
      if (fighter.weaponUses <= 0) fighter.dropWeapon(false);
    } else {
      fighter.dropWeapon(false);
    }
  }

  private findNearestPickup(fighter: FighterEntity): PickupEntity | null {
    let best: PickupEntity | null = null;
    let bestDist = Infinity;
    for (let i = 0; i < this.pickups.length; i++) {
      const pk = this.pickups[i];
      if (!pk.canBePickedUp()) continue;
      const dx = Math.abs(pk.worldX - fighter.worldX);
      const dy = Math.abs(pk.groundY - fighter.groundY);
      if (dx <= 36 && dy <= 24) {
        const d = dx + dy * 1.4;
        if (d < bestDist) {
          bestDist = d;
          best = pk;
        }
      }
    }
    return best;
  }

  private hasFrontMeleeThreat(fighter: FighterEntity): boolean {
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (
        !e.dead &&
        e.state !== 'dying' &&
        e.state !== 'knockdown' &&
        (e.worldX - fighter.worldX) * fighter.facing >= -12 &&
        Math.abs(e.worldX - fighter.worldX) <= 62 + e.sizeProfile.hurtboxRadiusX * 0.5 &&
        Math.abs(e.groundY - fighter.groundY) <= 22 + e.sizeProfile.hurtboxDepthY * 0.4
      ) {
        return true;
      }
    }
    return false;
  }

  private triggerDefensiveSpecial(fighter: FighterEntity): boolean {
    if (fighter.hp <= 1) return false;
    const spMult = sessionStore.getTeamModifiers().specialHpCostMultiplier;
    const cost = Math.max(1, Math.round(8 * spMult));
    fighter.hp = Math.max(1, fighter.hp - cost);
    // 300ms invuln on a 360ms move keeps full active protection while preventing infinite back-to-back invuln spam
    fighter.invulnMs = 300;
    fighter.setState('special_def', 360);
    fighter.playAnim('special_def', false);
    fmSynth.sfx('special');
    // Symmetric 360-deg centered radial escape hitbox hits flanking enemies front AND behind!
    fighter.triggerHitbox(148, 40, fighter.def.damage.specialDef, true, true, {
      activeStartPct: 0.08,
      activeEndPct: 0.78,
      armorDamage: 2,
      canBreakBlock: true,
      centered: true
    });
    this.combat.spawnFx(
      fighter.fighterId === 'danny' ? 'star_burst' : fighter.fighterId === 'arin' ? 'rage_ring' : 'smoke',
      fighter.worldX,
      fighter.groundY - 34
    );
    return true;
  }

  private performHeroSwap(fighter: FighterEntity): boolean {
    if (fighter.swapCooldownMs > 0 || fighter.state === 'throw') return false;
    const next = this.getNextLivingTeammate(fighter.playerIndex, fighter.fighterId);
    if (!next) return false;
    fighter.swapTo(next);
    fmSynth.sfx('swap');
    this.combat.spawnFx(
      'swap_warp',
      fighter.worldX,
      fighter.groundY - 40,
      false,
      fighter.def.accentColor,
      fighter.groundY + 10
    );
    const quip = fighter.def.tagQuips[Math.floor(Math.random() * fighter.def.tagQuips.length)] ?? '';
    if (quip) this.spawnPopup(quip, fighter.worldX, fighter.groundY - 94, fighter.def.accentColor);
    return true;
  }

  private handlePlayerControl(fighter: FighterEntity, dtSec: number, dtMs: number): void {
    if (this.scriptedDefeatTriggered) return;
    const inp = this.inputMgr.poll(fighter.playerIndex, sessionStore.state.twoPlayer, this.time.now);
    if (fighter.state === 'victory') return;

    // 2P Co-op: downed player waiting while partner fights can press Start/Attack to spend a continue independently!
    if (this.playerDownWaiting[fighter.playerIndex]) {
      fighter.sprite.setVisible(false);
      fighter.shadow.setVisible(false);
      if (inp.justStart || inp.justAttack) {
        this.playerDownWaiting[fighter.playerIndex] = false;
        sessionStore.continuePlayer(fighter.playerIndex);
        fighter.sprite.setVisible(true);
        fighter.shadow.setVisible(true);
        fighter.swapTo(sessionStore.state.players[fighter.playerIndex].activeFighter);
        fighter.invulnMs = 1800;
        fighter.respawnBlinkMs = 1800;
        this.spawnPopup('BACK IN ACTION!', fighter.worldX, fighter.groundY - 86, 0x48e0f0);
        fmSynth.sfx('swap');
      }
      return;
    }

    if (fighter.state === 'ko') {
      fighter.stateTimerMs -= dtMs;
      if (fighter.stateTimerMs <= 0) this.handleFighterKO(fighter);
      return;
    }

    // Authentic SoR2 Defensive Special combo-breaker escape out of light `hurt` hitstun (works while holding directions!)
    if (fighter.state === 'hurt' && inp.justSpecial && fighter.hp > 1) {
      this.triggerDefensiveSpecial(fighter);
      return;
    }

    if (fighter.state === 'hurt' || fighter.state === 'knockdown') {
      fighter.stateTimerMs -= dtMs;
      if (fighter.stateTimerMs <= 0 && fighter.z <= 0) {
        fighter.setState('idle', 0);
        fighter.playAnim('idle', true);
      }
      return;
    }

    if (inp.justSwap && this.performHeroSwap(fighter)) {
      return;
    }

    // 60ms Attack+Jump 4-button chord startup-cancel from weapon_swing_1 or jump startup into clean weapon_throw!
    const wantsThrowChord = fighter.equippedWeapon !== null && this.inputMgr.isAttackJumpChord(fighter.playerIndex);
    if (
      wantsThrowChord &&
      ((fighter.state === 'weapon_swing_1' && fighter.stateElapsedMs <= 70 && !fighter.hitConnectedThisState) ||
        (fighter.state === 'jump' && fighter.stateElapsedMs <= 70))
    ) {
      this.inputMgr.consumeAttackJumpChord(fighter.playerIndex);
      this.startWeaponThrowState(fighter, inp.moveX);
      return;
    }

    if (fighter.isAttackLockedState()) {
      fighter.stateTimerMs -= dtMs;
      const p = fighter.getStateProgress();
      // Responsive combo buffer: opens early (15%) or immediately on hit connection so fast/on-impact presses never drop!
      if (
        inp.justAttack &&
        (p >= 0.15 || fighter.hitConnectedThisState) &&
        (fighter.state === 'jab1' ||
          fighter.state === 'jab2' ||
          fighter.state === 'weapon_swing_1' ||
          fighter.state === 'weapon_swing_2')
      ) {
        fighter.comboQueued = true;
      }

      if (fighter.shouldFireSpecialProjectile()) {
        const dmgScale = sessionStore.getTeamModifiers().damageMultiplier;
        this.projectiles.push(
          new ProjectileEntity(
            this,
            'player',
            fighter.def.offProjectileKind,
            fighter.playerIndex,
            fighter.worldX + fighter.facing * 30,
            fighter.groundY,
            40,
            fighter.facing,
            Math.max(1, Math.round(fighter.def.damage.specialOff * dmgScale))
          )
        );
        this.spawnCorvidSurge(fighter);
      }

      if (fighter.shouldFireWeaponThrow()) {
        this.launchWeaponThrow(fighter);
      }

      if (fighter.stateTimerMs <= 0 || fighter.canHitCancel()) {
        if (fighter.state === 'weapon_swing_1' && fighter.comboQueued && fighter.equippedWeapon) {
          this.startWeaponSwing(fighter, 2);
        } else if (fighter.state === 'weapon_swing_2' && fighter.comboQueued && fighter.equippedWeapon) {
          this.startWeaponSwing(fighter, 3);
        } else if (fighter.state === 'jab1' && fighter.comboQueued) {
          fighter.setState('jab2', 200);
          fighter.playAnim('jab2', false);
          fmSynth.sfx('punch_light');
          fighter.triggerHitbox(60, 24, fighter.def.damage.jab2, false, false, {
            activeStartPct: 0.16,
            activeEndPct: 0.68
          });
        } else if (fighter.state === 'jab2' && fighter.comboQueued) {
          fighter.setState('finisher', 300);
          fighter.playAnim('finisher', false);
          fmSynth.sfx('punch_heavy');
          fighter.triggerHitbox(68, 28, fighter.def.damage.finisher, true, true, {
            activeStartPct: 0.24,
            activeEndPct: 0.7,
            armorDamage: 2,
            canBreakBlock: true
          });
          this.spawnCorvidSurge(fighter);
        } else {
          fighter.setState('idle', 0);
          fighter.playAnim('idle', true);
        }
      }
      return;
    }

    if (fighter.state === 'grapple' && fighter.grappleTarget) {
      const target = fighter.grappleTarget;
      // Release immediately if enemy died or was knocked out of grapple (e.g., by 2P partner hit!)
      if (target.dead || target.state !== 'grappled') {
        fighter.releaseGrapple();
        fighter.setState('idle', 0);
        fighter.playAnim('idle', true);
        return;
      }
      // Classic SoR2 2.8s grapple timeout: enemy shoves free so grunts can't be frozen forever
      if (fighter.stateElapsedMs >= 2800) {
        const pushDir: 1 | -1 = fighter.facing === 1 ? -1 : 1;
        fighter.releaseGrapple();
        fighter.setState('hurt', 160);
        fighter.vx = pushDir * 72;
        fighter.playAnim('hurt', false);
        fmSynth.sfx('whoosh');
        if (featureFlags.isEnabled('combatReadabilityHints')) {
          this.spawnPopup('BROKE FREE!', target.worldX, target.groundY - target.sizeProfile.popupOffsetY, 0xffcf44);
        }
        return;
      }

      target.worldX = fighter.worldX + fighter.facing * 26;
      target.groundY = fighter.groundY;
      if (inp.justAttack) {
        const dmgScale = sessionStore.getTeamModifiers().damageMultiplier;
        if ((inp.left && fighter.facing === 1) || (inp.right && fighter.facing === -1) || fighter.grappleKnees >= 2) {
          const throwDir: 1 | -1 = inp.left ? -1 : inp.right ? 1 : (fighter.facing === 1 ? -1 : 1);
          const throwDmg = Math.max(1, Math.round(fighter.def.damage.throwDmg * dmgScale));
          fighter.facing = throwDir;
          fighter.grappleTarget = null;
          fighter.grappleKnees = 0;
          fighter.setState('throw', 320);
          fighter.playAnim('throw', false);
          fmSynth.sfx('punch_heavy');
          target.launchThrown(throwDir, fighter.playerIndex, throwDmg);
          this.combat.spawnFx('hit_heavy', fighter.worldX + throwDir * 22, fighter.groundY - 40, throwDir === -1);
          this.combat.showDamageNumber(throwDmg, target.worldX, target.groundY - 56, true);
          this.registerComboHit(fighter.playerIndex);
          this.lastHitEnemy = target;
          if (target.hp <= 0) {
            this.combat.awardScoreAndCheck1Up(fighter.playerIndex, target.def.scoreValue, fighter.worldX, fighter.groundY - 96);
            this.spawnPopup(`+${target.def.scoreValue}`, target.worldX, target.groundY - target.sizeProfile.popupOffsetY, 0xffe066);
            fmSynth.sfx('ko_groan');
          }
          return;
        }
        fighter.grappleKnees += 1;
        const kneeDmg = Math.max(1, Math.round(fighter.def.damage.knee * dmgScale));
        fmSynth.sfx('hit_light');
        const res = target.takeDamage(kneeDmg, fighter.facing, false, true);
        target.state = res.killed ? 'dying' : 'grappled';
        this.combat.spawnFx('hit_light', target.worldX, target.groundY - 34, fighter.facing === -1);
        this.combat.showDamageNumber(kneeDmg, target.worldX, target.groundY - 54, false);
        this.registerComboHit(fighter.playerIndex);
        this.hitstopMs = 44;
        this.lastHitEnemy = target;
        if (res.killed) {
          this.combat.awardScoreAndCheck1Up(fighter.playerIndex, target.def.scoreValue, fighter.worldX, fighter.groundY - 96);
          this.spawnPopup(`+${target.def.scoreValue}`, target.worldX, target.groundY - target.sizeProfile.popupOffsetY, 0xffe066);
          fmSynth.sfx('ko_groan');
          fighter.grappleTarget = null;
          fighter.setState('idle', 0);
        }
        return;
      }
      if (inp.justJump) {
        fighter.releaseGrapple();
        fighter.setState('jump', 0);
        fighter.vz = fighter.def.jumpVelocity;
        fighter.playAnim('jump', false);
        fmSynth.sfx('jump');
      }
      return;
    }

    if (fighter.state === 'jump' || fighter.state === 'jump_kick' || fighter.state === 'weapon_jump') {
      if (fighter.state === 'jump' && inp.justAttack) {
        if (fighter.equippedWeapon) {
          const wDef = ITEM_DEFS[fighter.equippedWeapon];
          const timing = getWeaponTiming(fighter.equippedWeapon);
          fighter.setState('weapon_jump', timing.jumpMs);
          fighter.playAnim('weapon_jump', false);
          fmSynth.sfx(wDef.weaponProfile?.sfxSwing ?? 'whoosh');
          fighter.triggerHitbox(
            56 + (wDef.rangeBonus ?? 24),
            26,
            Math.round(fighter.def.damage.jumpKick + wDef.value * 0.85),
            true,
            true,
            {
              isWeapon: true,
              swingStep: 2,
              activeStartPct: 0.15,
              activeEndPct: 0.75,
              armorDamage: 2,
              canBreakBlock: true
            }
          );
        } else {
          fighter.setState('jump_kick', 320);
          fighter.playAnim('jump_kick', false);
          fmSynth.sfx('whoosh');
          fighter.triggerHitbox(64, 24, fighter.def.damage.jumpKick, true, true, {
            activeStartPct: 0.12,
            activeEndPct: 0.82,
            armorDamage: 2,
            canBreakBlock: true
          });
        }
      }
      return;
    }

    // Deliberate Weapon Throw (Dedicated V/I/T/M/RB OR universal grounded 60ms Attack+Jump chord!)
    if (wantsThrowChord || inp.justThrow) {
      if (wantsThrowChord) {
        this.inputMgr.consumeAttackJumpChord(fighter.playerIndex);
      }
      const nearPk = this.findNearestPickup(fighter);
      // When already holding a weapon, dedicated Throw only swaps with nearby weapons (never hijacked by food/score!)
      const allowPickupOnThrow =
        inp.justThrow &&
        !wantsThrowChord &&
        nearPk !== null &&
        (fighter.equippedWeapon === null || nearPk.def.kind === 'weapon');
      if (allowPickupOnThrow && nearPk) {
        this.collectPickup(fighter, nearPk);
        return;
      }
      if (fighter.equippedWeapon) {
        this.startWeaponThrowState(fighter, inp.moveX);
        return;
      }
      // Gamepad RB seamlessly falls back to Swap Hero when unarmed & not standing on a pickup
      if (this.inputMgr.isGamepadRbJustDown(fighter.playerIndex) && this.performHeroSwap(fighter)) {
        return;
      }
    }

    if (inp.justSpecial) {
      // Prevent 1-HP zero-cost invincible special spam!
      if (fighter.hp <= 1) {
        fmSynth.sfx('menu_move');
        return;
      }
      const spMult = sessionStore.getTeamModifiers().specialHpCostMultiplier;
      if (inp.moveX !== 0) {
        fighter.facing = inp.moveX > 0 ? 1 : -1;
        const cost = Math.max(1, Math.round(10 * spMult));
        fighter.hp = Math.max(1, fighter.hp - cost);
        fighter.setState('special_off', 420);
        fighter.playAnim('special_off', false);
        fmSynth.sfx('special');
        this.combat.spawnFx(
          fighter.fighterId === 'danny' ? 'star_burst' : fighter.fighterId === 'arin' ? 'rage_ring' : 'smoke',
          fighter.worldX + fighter.facing * 20,
          fighter.groundY - 38,
          fighter.facing === -1
        );
      } else {
        this.triggerDefensiveSpecial(fighter);
      }
      return;
    }

    // Authentic SoR2 Blitz / Weapon Blitz: works BOTH on tap+hold AND within the 220ms post-double-tap Attack window!
    const blitzWindowDir = this.inputMgr.hasBlitzWindow(fighter.playerIndex, this.time.now);
    const blitzTapDir: 1 | -1 | 0 = inp.justBlitzRight ? 1 : inp.justBlitzLeft ? -1 : 0;
    const activeBlitzDir: 1 | -1 | 0 =
      blitzTapDir !== 0 && inp.attack
        ? blitzTapDir
        : blitzWindowDir !== 0 && inp.justAttack
          ? blitzWindowDir
          : 0;
    if (activeBlitzDir !== 0) {
      this.inputMgr.consumeBlitzWindow(fighter.playerIndex);
      fighter.facing = activeBlitzDir;
      fighter.vx = activeBlitzDir * 252 * sessionStore.getTeamModifiers().speedMultiplier;
      if (fighter.equippedWeapon) {
        const wDef = ITEM_DEFS[fighter.equippedWeapon];
        const timing = getWeaponTiming(fighter.equippedWeapon);
        fighter.setState('weapon_blitz', timing.blitzMs);
        fighter.playAnim('weapon_blitz', false);
        fmSynth.sfx('weapon_cleave');
        fighter.triggerHitbox(
          62 + (wDef.rangeBonus ?? 24),
          28,
          Math.round(fighter.def.damage.blitz + wDef.value),
          true,
          true,
          {
            isWeapon: true,
            swingStep: 3,
            activeStartPct: 0.18,
            activeEndPct: 0.72,
            armorDamage: 2,
            canBreakBlock: true
          }
        );
      } else {
        fighter.setState('blitz', 300);
        fighter.playAnim('blitz', false);
        fmSynth.sfx('punch_heavy');
        fighter.triggerHitbox(72, 26, fighter.def.damage.blitz, true, true, {
          activeStartPct: 0.16,
          activeEndPct: 0.74,
          armorDamage: 2,
          canBreakBlock: true
        });
      }

      if (sessionStore.getTeamModifiers().corvidAura && !featureFlags.isEnabled('piPerformanceMode')) {
        const blitzFrame = HERO_FRAMES.blitz[HERO_FRAMES.blitz.length - 1];
        for (let g = 1; g <= 3; g++) {
          this.time.delayedCall(g * 45, () => {
            if (!fighter.sprite.active) return;
            const ghost = this.add.sprite(fighter.sprite.x, fighter.sprite.y, fighter.def.textureKey, blitzFrame);
            ghost.setOrigin(0.5, HERO_SHEET.footAnchorY / HERO_SHEET.frameHeight);
            ghost.setFlipX(fighter.facing === -1);
            ghost.setTint(g % 2 === 0 ? 0x48e0f0 : 0xc084fc);
            ghost.setAlpha(0.52);
            ghost.setDepth(fighter.groundY - 0.6);
            this.tweens.add({ targets: ghost, alpha: 0, duration: 220, onComplete: () => ghost.destroy() });
          });
        }
      }
      return;
    }

    if (inp.justJump) {
      const spdMult = sessionStore.getTeamModifiers().speedMultiplier;
      fighter.vx = inp.moveX * fighter.def.walkSpeedX * spdMult * 0.92;
      fighter.vy = inp.moveY * fighter.def.walkSpeedY * spdMult * 0.55;
      fighter.vz = fighter.def.jumpVelocity;
      fighter.setState('jump', 0);
      fighter.playAnim('jump', false);
      fmSynth.sfx('jump');
      return;
    }

    if (inp.justAttack) {
      const nearPickup = this.findNearestPickup(fighter);
      const frontThreat = this.hasFrontMeleeThreat(fighter);
      const shouldGrabPickup =
        nearPickup !== null &&
        !frontThreat &&
        !(nearPickup.def.kind === 'heal' && fighter.hp >= fighter.maxHp && this.enemies.some((e) => !e.dead && e.state !== 'dying')) &&
        !(nearPickup.def.kind === 'weapon' && fighter.equippedWeapon !== null && this.enemies.some((e) => !e.dead && e.state !== 'dying' && Math.abs(e.worldX - fighter.worldX) < 110));

      if (shouldGrabPickup && nearPickup) {
        this.collectPickup(fighter, nearPickup);
        return;
      }

      if (fighter.equippedWeapon) {
        this.startWeaponSwing(fighter, 1);
        return;
      }

      fighter.setState('jab1', 185);
      fighter.playAnim('jab1', false);
      fmSynth.sfx('punch_light');
      fighter.triggerHitbox(56, 22, fighter.def.damage.jab1, false, false, {
        activeStartPct: 0.14,
        activeEndPct: 0.66
      });
      return;
    }

    if (inp.moveX !== 0 || inp.moveY !== 0) {
      if (inp.moveX !== 0) fighter.facing = inp.moveX > 0 ? 1 : -1;
      const len = Math.hypot(inp.moveX, inp.moveY);
      const spdMult = sessionStore.getTeamModifiers().speedMultiplier;
      fighter.worldX += (inp.moveX / len) * fighter.def.walkSpeedX * spdMult * dtSec;
      fighter.groundY += (inp.moveY / len) * fighter.def.walkSpeedY * spdMult * dtSec;
      fighter.state = 'walk';
      fighter.playAnim('walk', true);

      // Authentic SoR2 spacing: disable walk-into auto-grapple while wielding a weapon!
      if (!fighter.equippedWeapon) {
        let grabbable: EnemyEntity | null = null;
        for (let i = 0; i < this.enemies.length; i++) {
          const e = this.enemies[i];
          if (
            !e.dead &&
            e.def.canBeGrappled &&
            (e.state === 'idle' || e.state === 'walk') &&
            Math.abs(e.worldX - fighter.worldX) <= 26 &&
            Math.abs(e.groundY - fighter.groundY) <= 15
          ) {
            grabbable = e;
            break;
          }
        }
        if (grabbable) {
          fighter.grappleTarget = grabbable;
          fighter.grappleKnees = 0;
          fighter.facing = grabbable.worldX >= fighter.worldX ? 1 : -1;
          fighter.setState('grapple', 0);
          grabbable.startGrappled();
          fmSynth.sfx('grapple_grab');
        }
      }
    } else {
      fighter.state = 'idle';
      fighter.playAnim('idle', true);
    }
  }

  private collectPickup(fighter: FighterEntity, pk: PickupEntity): void {
    const def = pk.def;
    fighter.setState('pickup', 110);
    fighter.invulnMs = Math.max(fighter.invulnMs, 110); // Brief classic SoR2 grab-protection i-frames
    fighter.playAnim('pickup', false);
    if (def.kind === 'heal') {
      if (fighter.hp >= fighter.maxHp) {
        this.combat.awardScoreAndCheck1Up(fighter.playerIndex, 1000, fighter.worldX, fighter.groundY - 96);
        fmSynth.sfx('pickup_score');
        this.spawnPopup('+1000 BONUS!', fighter.worldX, fighter.groundY - 82, 0xffcf44);
      } else {
        fighter.hp = fighter.hp + def.value;
        fmSynth.sfx('pickup_food');
        this.spawnPopup(def.value >= 100 ? 'FULL HP!' : `+${def.value} HP`, fighter.worldX, fighter.groundY - 82, 0x3be07e);
      }
    } else if (def.kind === 'score') {
      this.combat.awardScoreAndCheck1Up(fighter.playerIndex, def.value, fighter.worldX, fighter.groundY - 96);
      fmSynth.sfx('pickup_score');
      this.spawnPopup(`+${def.value}`, fighter.worldX, fighter.groundY - 82, 0xffcf44);
    } else if (def.kind === 'oneup') {
      sessionStore.state.players[fighter.playerIndex].lives = Math.min(9, sessionStore.state.players[fighter.playerIndex].lives + 1);
      fmSynth.sfx('oneup_fanfare');
      this.spawnPopup('1UP!', fighter.worldX, fighter.groundY - 86, 0xffcf44);
    } else if (def.kind === 'weapon') {
      // Safe weapon swap: drop previous weapon cleanly preserving remaining uses & bouncing inward!
      if (fighter.equippedWeapon && fighter.weaponUses > 0) {
        const dropX = Math.max(
          this.cameraDirector.getMinPlayerX(),
          Math.min(this.cameraDirector.getMaxPlayerX(), fighter.worldX - fighter.facing * 20)
        );
        const dropY = Math.max(this.stageDef.walkMinY, Math.min(this.stageDef.walkMaxY, fighter.groundY + 6));
        const bounceDir: 1 | -1 = fighter.facing === 1 ? -1 : 1;
        this.pickups.push(new PickupEntity(this, fighter.equippedWeapon, dropX, dropY, true, fighter.weaponUses, 400, bounceDir));
      }
      fighter.equipWeapon(def.type as WeaponType, pk.remainingUses);
      fmSynth.sfx('pickup_weapon');
      this.spawnPopup(def.label, fighter.worldX, fighter.groundY - 82, def.slashColor ?? 0x48e0f0);
    }
    pk.destroy();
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

  private updateHanmaDuoCoordination(dtMs: number): void {
    if (this.stageDef.id !== 'w2-3') return;
    let baki: EnemyEntity | undefined;
    let yujiro: EnemyEntity | undefined;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.dead || e.state === 'dying') continue;
      if (e.def.type === 'baki') baki = e;
      else if (e.def.type === 'yujiro') yujiro = e;
    }

    if (baki && yujiro) {
      this.hanmaSwapTimerMs -= dtMs;
      if (this.hanmaSwapTimerMs <= 0) {
        this.hanmaSwapTimerMs = 4500;
        this.hanmaPrimary = this.hanmaPrimary === 'baki' ? 'yujiro' : 'baki';
      }
      baki.duoRole = this.hanmaPrimary === 'baki' ? 'primary' : 'support';
      yujiro.duoRole = this.hanmaPrimary === 'yujiro' ? 'primary' : 'support';
      baki.flankSign = -1;
      yujiro.flankSign = 1;

      // Prevent simultaneous unavoidable overlapping windup + Dash / Earthquake Slam!
      if (baki.state === 'windup' || baki.state === 'charge' || baki.state === 'attack2') {
        yujiro.partnerBusyMs = Math.max(yujiro.partnerBusyMs, 1100);
      }
      if (yujiro.state === 'windup' || yujiro.state === 'slam' || yujiro.state === 'charge') {
        baki.partnerBusyMs = Math.max(baki.partnerBusyMs, 1100);
      }
    } else if (yujiro) {
      yujiro.duoRole = 'solo';
      if (!yujiro.ogreUnleashed && this.yujiroEntered) {
        yujiro.ogreUnleashed = true;
        fmSynth.sfx('boss_transform');
        yujiro.playRoar(480);
        this.spawnPopup('OGRE UNLEASHED!', yujiro.worldX, yujiro.groundY - yujiro.sizeProfile.popupOffsetY, 0xef4444);
        this.cameras?.main?.flash(200, 220, 30, 30);
      }
    } else if (baki) {
      baki.duoRole = 'solo';
    }
  }

  private getNextLivingTeammate(playerIndex: 0 | 1, current: FighterId): FighterId | null {
    const team = sessionStore.state.players[playerIndex].team;
    const idx = team.findIndex((m) => m.id === current);
    for (let offset = 1; offset < team.length; offset++) {
      const candidate = team[(idx + offset) % team.length];
      if (!candidate.ko && candidate.hp > 0) return candidate.id;
    }
    return null;
  }

  private handleFighterKO(fighter: FighterEntity): void {
    if (this.cameraDirector.activeWave?.isScriptedDefeatWave) {
      fighter.hp = 1;
      this.triggerScriptedDefeat();
      return;
    }
    const next = this.getNextLivingTeammate(fighter.playerIndex, fighter.fighterId);
    if (next) {
      fighter.swapTo(next);
      fighter.invulnMs = 1100;
      fighter.respawnBlinkMs = 1100;
      this.spawnPopup(`${FIGHTER_MAP[next].shortName}!`, fighter.worldX, fighter.groundY - 84, 0xffcf44);
      fmSynth.sfx('swap');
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
    this.combatIntensityLevel = 0;
    fmSynth.setCombatIntensity(0);
    fmSynth.playTrack('game_over');
  }

  private restoreStageMusic(): void {
    if (this.yujiroEntered) {
      fmSynth.playTrack('yujiro_ogre');
    } else if (this.cameraDirector.activeWave?.isBossWave && this.stageDef.bossMusic) {
      fmSynth.playTrack(this.stageDef.bossMusic);
    } else {
      fmSynth.playTrack(this.stageDef.music);
    }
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
    // 1. Enemies
    for (let i = 0; i < this.enemies.length; i++) {
      const en = this.enemies[i];
      if (en.dead || en.state === 'dying' || proj.hitIds.has(en)) continue;
      const sp = en.sizeProfile;
      if (Math.abs(en.worldX - proj.worldX) <= sp.hurtboxRadiusX + 16 && Math.abs(en.groundY - proj.groundY) <= sp.hurtboxDepthY + 12) {
        proj.hitIds.add(en);
        const res = en.takeDamage(proj.damage, proj.facing, true, true, 2);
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
          if (this.stageDef.id === 'w2-3' && (en.def.type === 'baki' || en.def.type === 'yujiro')) {
            this.hanmaPrimary = en.def.type === 'baki' ? 'yujiro' : 'baki';
            this.hanmaSwapTimerMs = 4500;
          }
          this.triggerHitZoom(1.035, 115);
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
        }
        this.hitstopMs = Math.max(this.hitstopMs, 48);
        this.addShake(2.2, 100);
        this.combat.showDamageNumber(proj.damage, en.worldX, fxY - 12, proj.kind !== 'corvid_swoop');
        this.registerComboHit(proj.playerIndex);
        this.lastHitEnemy = en;
        if (res.killed) {
          this.combat.awardScoreAndCheck1Up(proj.playerIndex, en.def.scoreValue, en.worldX, en.groundY - 96);
          this.spawnPopup(`+${en.def.scoreValue}`, en.worldX, popY, 0xffe066);
          fmSynth.sfx('ko_groan');
          if (en.def.isFinalBoss) this.clearEnemyHazardsOnFinalClear();
        }
        this.checkBossTriggers(en);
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
          this.registerComboHit(proj.playerIndex);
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
        this.restoreStageMusic();
        return;
      }
      if (this.continueSeconds <= 0) {
        this.recordGameOverRunScore();
        this.scene.stop('HudScene');
        transitionToScene(this, 'TitleScene', undefined, 200);
      }
      return;
    }

    // Proper Phaser scene pause launching dedicated PauseScene (freezes tweens/timers/anims cleanly!)
    if (this.pauseGuardMs <= 0 && this.inputMgr.isEscJustDown()) {
      this.pauseGuardMs = 180;
      const data: PauseSceneData = {
        stageId: this.stageDef.id,
        stageTitle: `${this.stageDef.stageNumber}: ${this.stageDef.title}`
      };
      this.scene.pause('StageScene');
      this.scene.launch('PauseScene', data);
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
      }
    }

    if (this.stageClearDelayMs > 0) {
      this.stageClearDelayMs -= dtMs;
      if (this.stageClearDelayMs <= 0) {
        this.scene.stop('HudScene');
        transitionToScene(
          this,
          'StageClearScene',
          {
            stageId: this.stageDef.id,
            timeLeft: Math.floor(this.timeLeft),
            stageScore: Math.max(0, sessionStore.state.players[0].score - this.scoreAtStart)
          },
          200
        );
      }
      return;
    }

    if (this.scriptedDefeatDelayMs > 0) {
      this.scriptedDefeatDelayMs -= dtMs;
      for (let i = 0; i < this.fighters.length; i++) {
        this.fighters[i].updateVisuals(
          dtSec,
          dtMs,
          this.stageDef.walkMinY,
          this.stageDef.walkMaxY,
          this.cameraDirector.getMinPlayerX(),
          this.cameraDirector.getMaxPlayerX()
        );
      }
      if (this.scriptedDefeatDelayMs <= 0) {
        this.scene.stop('HudScene');
        transitionToScene(
          this,
          'CorvidRitualScene',
          {
            defeatedFighterIds: this.fighters.map((f) => f.fighterId),
            stageId: this.stageDef.id
          },
          220
        );
      }
      return;
    }

    if (this.cameraDirector.activeWave?.isScriptedDefeatWave && !this.scriptedDefeatTriggered) {
      this.scriptedDefeatTimerMs += dtMs;
      if (this.scriptedDefeatTimerMs >= 13500) {
        this.triggerScriptedDefeat();
        return;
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
    if (this.bossBannerMs > 0) {
      this.bossBannerMs -= dtMs;
      if (this.bossBannerMs <= 0) {
        this.bossBanner = null;
        this.bossTagline = undefined;
        this.bossHudKey = undefined;
      }
    }

    const minPX = this.cameraDirector.getMinPlayerX();
    const maxPX = this.cameraDirector.getMaxPlayerX();
    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i];
      this.handlePlayerControl(f, dtSec, dtMs);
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
    compactInPlace(this.bikers, (b) => !b.dead);
    for (let i = 0; i < this.bikers.length; i++) {
      const bk = this.bikers[i];
      bk.update(
        dtSec,
        dtMs,
        this.cameraDirector.lockMinX,
        this.cameraDirector.lockMaxX,
        (dx, dy) => {
          this.combat.spawnFx('smoke', dx, dy);
        },
        this.cameraDirector.scrollX
      );
      if (bk.state === 'charge') {
        for (let j = 0; j < this.fighters.length; j++) {
          const f = this.fighters[j];
          if (this.playerDownWaiting[f.playerIndex] || bk.hitPlayerSet.has(f)) continue;
          if (Math.abs(f.worldX - bk.worldX) <= 42 && Math.abs(f.groundY - bk.groundY) <= 20 && f.z < 26) {
            bk.hitPlayerSet.add(f);
            if (f.takeDamage(14, bk.dir, true)) {
              fmSynth.sfx('hit_heavy');
              this.combat.spawnFx('hit_heavy', f.worldX, f.groundY - 38, bk.dir === -1);
              this.addShake(3.0, 140);
            }
          }
        }
      }
    }

    // Enemies AI: Proximity-sorted attack slots + persistent flankSign + soft crowd separation (zero GC allocs!)
    compactInPlace(this.enemies, (e) => !e.dead);
    this.updateHanmaDuoCoordination(dtMs);

    const diff = settingsStore.get().difficulty;
    const isCoop = sessionStore.state.twoPlayer;
    const meleeCap = (diff === 'hard' ? 3 : 2) + (isCoop ? 1 : 0);
    const casterCap = isCoop ? 2 : 1;

    this.eligibleBuf.length = 0;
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
      this.eligibleBuf.push({ e, dist });
    }
    this.eligibleBuf.sort((a, b) => a.dist - b.dist);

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
    compactInPlace(this.pickups, (pk) => !pk.collected);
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
          if (this.playerDownWaiting[f.playerIndex]) continue;
          if (Math.abs(f.worldX - proj.worldX) <= 24 && Math.abs(f.groundY - proj.groundY) <= 18 && f.z < 46) {
            if (f.takeDamage(proj.damage, proj.facing, false)) {
              fmSynth.sfx('hit_light');
              this.combat.spawnFx('hit_light', f.worldX, f.groundY - 40, proj.facing === -1);
            }
            proj.destroy();
            break;
          }
        }
      }
    }
    compactInPlace(this.projectiles, (p) => p.active);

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
    this.syncCombatMusicIntensity();

    const p1F = this.fighters[0];
    const p2F = this.fighters[1];
    const swapCd = Math.max(1, sessionStore.getTeamModifiers().swapCooldownMs);
    const rank = getComboRank(this.comboCount);
    const snap: HudSnapshot = {
      stageNumber: this.stageDef.stageNumber,
      timeLeft: this.timeLeft,
      showGo: this.cameraDirector.showGoArrow,
      bossBanner: this.bossBanner,
      bossTagline: this.bossBanner ? this.bossTagline : undefined,
      bossHudKey: this.bossBanner ? this.bossHudKey : undefined,
      p1SwapReady: p1F ? Math.max(0, Math.min(1, 1 - p1F.swapCooldownMs / swapCd)) : 1,
      p2SwapReady: p2F ? Math.max(0, Math.min(1, 1 - p2F.swapCooldownMs / swapCd)) : 1,
      p1Weapon: p1F ? p1F.getWeaponHudSnapshot() : null,
      p2Weapon: p2F ? p2F.getWeaponHudSnapshot() : null,
      p1PortraitMood: p1F ? p1F.getPortraitMood() : 0,
      p2PortraitMood: p2F ? p2F.getPortraitMood() : 0,
      comboCount: this.comboCount,
      comboTimerMs: this.comboTimerMs,
      comboRankLabel: rank.label || undefined,
      comboTimerRatio: this.comboTimerMs > 0 ? Math.max(0, Math.min(1, this.comboTimerMs / 2400)) : 0,
      lastEnemy:
        this.lastHitEnemy && !this.lastHitEnemy.dead && this.lastHitEnemy.hp > 0
          ? {
              name: this.lastHitEnemy.displayName,
              hp: this.lastHitEnemy.hp,
              maxHp: this.lastHitEnemy.maxHp,
              bars: this.lastHitEnemy.def.bars,
              isBoss: this.lastHitEnemy.def.isBoss,
              hudKey: this.lastHitEnemy.def.hudKey,
              superArmor: this.lastHitEnemy.superArmor,
              maxSuperArmor: this.lastHitEnemy.getMaxSuperArmor(),
              armorActive: this.lastHitEnemy.isSuperArmorActive()
            }
          : null
    };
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
