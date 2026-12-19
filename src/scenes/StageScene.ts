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
import { FIGHTER_MAP } from '../data/characters';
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
import { InputManager } from '../systems/InputManager';
import { sessionStore } from '../systems/SessionStore';
import { applyRetroCameraFilters, playStageWipeIn, settingsStore } from '../systems/SettingsStore';
import { StageParallaxRenderer } from '../systems/StageParallaxRenderer';
import type {
  BikerSpawn,
  FighterId,
  HudSnapshot,
  ItemType,
  StageDef,
  WaveEnemySpawn,
  WeaponType
} from '../types/game';
import type { PauseSceneData } from './PauseScene';

interface StageInitData {
  stageId?: string;
  startAtBoss?: boolean;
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
  private shakeTimerMs = 0;
  private shakeIntensity = 0;
  private hitZoomTween: Phaser.Tweens.Tween | null = null;
  private timeLeft = 99;
  private timeAccum = 0;
  private bossBanner: string | null = null;
  private bossBannerMs = 0;
  private stageClearDelayMs = -1;
  private startAtBoss = false;

  private comboCount = 0;
  private comboTimerMs = 0;

  private pauseGuardMs = 0;
  private continueMode = false;
  private continueSeconds = 10;
  private continueAccum = 0;
  private continueOverlay!: Phaser.GameObjects.Container;
  private continueNumText!: Phaser.GameObjects.BitmapText;
  private scoreAtStart = 0;

  private yujiroEntered = false;
  private hanmaPrimary: 'baki' | 'yujiro' = 'baki';
  private hanmaSwapTimerMs = 4500;
  private scriptedDefeatTimerMs = 0;
  private scriptedDefeatTriggered = false;
  private scriptedDefeatDelayMs = -1;

  constructor() {
    super({ key: 'StageScene' });
  }

  public init(data: StageInitData): void {
    this.stageDef = getStageDef(data?.stageId ?? sessionStore.state.currentStageId);
    sessionStore.state.currentStageId = this.stageDef.id;
    this.startAtBoss = Boolean(data?.startAtBoss);
    this.hitstopMs = 0;
    this.shakeTimerMs = 0;
    this.shakeIntensity = 0;
    this.hitZoomTween = null;
    this.timeLeft = this.stageDef.timeLimit;
    this.timeAccum = 0;
    this.bossBanner = null;
    this.bossBannerMs = 0;
    this.stageClearDelayMs = -1;
    this.pauseGuardMs = 0;
    this.continueMode = false;
    this.continueSeconds = 10;
    this.continueAccum = 0;
    this.lastHitEnemy = null;
    this.comboCount = 0;
    this.comboTimerMs = 0;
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

  public create(): void {
    this.inputMgr = new InputManager(this);
    this.fighters = [];
    this.enemies = [];
    this.bikers = [];
    this.props = [];
    this.pickups = [];
    this.projectiles = [];

    applyRetroCameraFilters(this, this.cameras.main);
    playStageWipeIn(this, this.cameras.main, 320);

    const unsubSettings = settingsStore.subscribe(() => applyRetroCameraFilters(this, this.cameras.main));
    const onResume = () => {
      this.pauseGuardMs = 180;
    };
    this.events.on(Phaser.Scenes.Events.RESUME, onResume);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsubSettings();
      this.events.off(Phaser.Scenes.Events.RESUME, onResume);
      this.hitZoomTween?.stop();
      this.cameras.main.setZoom(1);
      this.parallax?.destroy();
      this.scene.stop('HudScene');
    });

    this.cameras.main.setBounds(0, 0, this.stageDef.length, GAME_HEIGHT);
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
        this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
        this.shakeTimerMs = Math.max(this.shakeTimerMs, durationMs);
      },
      onHitZoom: (scale, durationMs) => this.triggerHitZoom(scale, durationMs),
      onArmorBreak: (enemy) => {
        if (this.stageDef.id === 'w2-3' && (enemy.def.type === 'baki' || enemy.def.type === 'yujiro')) {
          this.hanmaPrimary = enemy.def.type === 'baki' ? 'yujiro' : 'baki';
          this.hanmaSwapTimerMs = 4500;
        }
      },
      onThrownWeaponBounce: (weaponType, x, groundY, remainingUses) => {
        const clampedX = Math.max(this.cameraDirector.getMinPlayerX(), Math.min(this.cameraDirector.getMaxPlayerX(), x));
        const clampedY = Math.max(this.stageDef.walkMinY, Math.min(this.stageDef.walkMaxY, groundY));
        this.pickups.push(new PickupEntity(this, weaponType, clampedX, clampedY, true, remainingUses, 260));
      },
      onEnemyHit: (enemy, killed) => {
        this.lastHitEnemy = enemy;
        if (killed) {
          this.spawnPopup(`+${enemy.def.scoreValue}`, enemy.worldX, enemy.groundY - enemy.sizeProfile.popupOffsetY, 0xffe066);
        }
        this.checkBossTriggers(enemy);
      },
      onDropPickup: (item, x, groundY) => {
        this.pickups.push(new PickupEntity(this, item, x, groundY, true));
      },
      onPopup: (text, x, y, color) => this.spawnPopup(text, x, y, color),
      onBikerKnockOff: (biker) => {
        const dis = new EnemyEntity(this, biker.dismountType, biker.worldX, biker.groundY, settingsStore.get().difficulty);
        dis.takeDamage(1, biker.dir === 1 ? -1 : 1, true, true);
        this.enemies.push(dis);
      },
      onComboHit: (playerIndex) => {
        this.comboCount += 1;
        this.comboTimerMs = 2400;
        if (this.comboCount === 5 || this.comboCount === 10) {
          fmSynth.sfx('combo_cheer');
          sessionStore.addScore(playerIndex, this.comboCount * 100);
        }
      },
      onExplosion: (x, groundY, playerIndex) => {
        for (const en of this.enemies) {
          if (en.dead || en.state === 'dying') continue;
          if (Math.hypot(en.worldX - x, (en.groundY - groundY) * 1.35) <= 115) {
            const res = en.takeDamage(42, en.worldX >= x ? 1 : -1, true, true, 2);
            this.lastHitEnemy = en;
            if (res.killed) sessionStore.addScore(playerIndex, en.def.scoreValue);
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
            fmSynth.sfx('boss_alert');
            if (this.stageDef.bossMusic) fmSynth.playTrack(this.stageDef.bossMusic);
            this.bossBanner = wave.bossBanner ?? 'WARNING!';
            this.bossBannerMs = 2400;
          }
        },
        onWaveCleared: (wave) => {
          if (!wave.isBossWave && this.cameraDirector.currentWaveIndex < this.stageDef.waves.length) {
            fmSynth.sfx('go_chime');
          }
        },
        onPreBossCutscene: () => {
          if (preBossKey) sessionStore.state.bossIntrosSeen[preBossKey] = true;
          this.scene.stop('HudScene');
          this.scene.start('CutsceneScene', { cutsceneId: preBossKey });
        },
        onStageClear: () => {
          this.stageClearDelayMs = 1500;
          fmSynth.playTrack('stage_clear');
          for (const f of this.fighters) {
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

    const startX = this.startAtBoss ? this.stageDef.waves[this.stageDef.waves.length - 1].lockMinX + 80 : 96;
    sessionStore.resetTeamHealthForStage(0);
    const f1 = new FighterEntity(this, 0, sessionStore.state.players[0].activeFighter, startX, 274);
    f1.onDropWeapon = (wType, wx, wy, remUses) => {
      fmSynth.sfx('weapon_swing_blunt');
      this.pickups.push(new PickupEntity(this, wType, wx, wy, true, remUses, 400));
    };
    this.fighters.push(f1);

    if (sessionStore.state.players[1].active) {
      sessionStore.resetTeamHealthForStage(1);
      const f2 = new FighterEntity(this, 1, sessionStore.state.players[1].activeFighter, Math.max(64, startX - 32), 304);
      f2.onDropWeapon = (wType, wx, wy, remUses) => {
        fmSynth.sfx('weapon_swing_blunt');
        this.pickups.push(new PickupEntity(this, wType, wx, wy, true, remUses, 400));
      };
      this.fighters.push(f2);
    }

    fmSynth.playTrack(this.stageDef.music);
    if (this.startAtBoss) this.cameraDirector.jumpToBossWave(this.stageDef.waves.length - 1);

    this.buildOverlays();
    this.scene.launch('HudScene');

    const banner = this.add
      .bitmapText(CENTER_X, 140, FONT_MED, `${this.stageDef.stageNumber}: ${this.stageDef.title}`, 12)
      .setOrigin(0.5)
      .setTint(0xffcf44)
      .setScrollFactor(0)
      .setDepth(STAGE_DEPTHS.BANNER);
    this.time.delayedCall(1900, () => banner.destroy());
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
    this.hitZoomTween?.stop();
    this.cameras.main.setZoom(1);
    this.hitZoomTween = this.tweens.add({
      targets: this.cameras.main,
      zoom: scale,
      duration: Math.max(45, Math.round(durationMs * 0.45)),
      yoyo: true,
      ease: 'Quad.easeOut',
      onComplete: () => {
        this.cameras.main.setZoom(1);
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
    const x = sp.side === 'left' ? lockMinX - 44 : lockMaxX + 44;
    const enemy = new EnemyEntity(
      this,
      sp.type,
      x,
      Math.max(this.stageDef.walkMinY, Math.min(this.stageDef.walkMaxY, sp.groundY)),
      settingsStore.get().difficulty,
      sp.nameOverride
    );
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
    fmSynth.sfx('boss_alert');
    fmSynth.playTrack('yujiro_ogre');
    this.bossBanner = 'YUJIRO HANMA ENTERS!';
    this.bossBannerMs = 2800;
    this.cameras.main.flash(260, 220, 40, 40);
    this.shakeIntensity = 4.6;
    this.shakeTimerMs = 340;
    this.triggerHitZoom(1.045, 160);

    const dropX = Math.min(this.cameraDirector.lockMaxX - 60, this.cameraDirector.lockMinX + 410);
    const yujiro = new EnemyEntity(this, 'yujiro', dropX, 284, settingsStore.get().difficulty, 'YUJIRO HANMA');
    yujiro.startSkyDrop(240);
    this.enemies.push(yujiro);
    this.lastHitEnemy = yujiro;
  }

  private triggerScriptedDefeat(): void {
    if (this.scriptedDefeatTriggered) return;
    this.scriptedDefeatTriggered = true;
    this.scriptedDefeatDelayMs = 1250;
    this.bossBanner = 'DEFEATED?!';
    this.bossBannerMs = 1500;
    fmSynth.sfx('boss_transform');
    this.cameras.main.flash(320, 239, 68, 68);
    this.shakeIntensity = 4.5;
    this.shakeTimerMs = 380;
    for (const f of this.fighters) {
      f.hp = Math.max(1, f.hp);
      f.setState('knockdown', 1400);
      f.playAnim('knockdown', false);
    }
  }

  private spawnCorvidSurge(fighter: FighterEntity): void {
    if (!sessionStore.getTeamModifiers().corvidSurgeFinisher) return;
    if (fighter.corvidSurgeCooldownMs > 0) return;
    fighter.corvidSurgeCooldownMs = 1800;

    const bird = new ProjectileEntity(
      this,
      'player',
      'corvid_swoop',
      fighter.playerIndex,
      fighter.worldX + fighter.facing * 26,
      fighter.groundY,
      40,
      fighter.facing,
      Math.round(fighter.def.damage.finisher * 0.6)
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
      ring.destroy();
      this.combat.spawnFx('rage_ring', x, groundY - 22, false, 0xd884ff, groundY + 12);
      fmSynth.sfx('explosion');
      this.shakeIntensity = 3.2;
      this.shakeTimerMs = 160;
      for (const f of this.fighters) {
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
          canBreakBlock: cls === 'heavy',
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
          canBreakBlock: cls !== 'light',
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

  private launchWeaponThrow(fighter: FighterEntity): void {
    const wType = fighter.equippedWeapon;
    if (!wType) return;
    const wDef = ITEM_DEFS[wType];
    const profile = wDef.weaponProfile;
    const throwDmg = Math.round(24 + wDef.value * (profile?.throwMult ?? 1.4));

    // Find best enemy in facing cone for weaponThrowAssist (+/-22px Z-lane homing)
    let targetGroundY: number | undefined;
    let bestScore = Infinity;
    for (const en of this.enemies) {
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
    for (const pk of this.pickups) {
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
    return this.enemies.some(
      (e) =>
        !e.dead &&
        e.state !== 'dying' &&
        e.state !== 'knockdown' &&
        (e.worldX - fighter.worldX) * fighter.facing >= -12 &&
        Math.abs(e.worldX - fighter.worldX) <= 62 + e.sizeProfile.hurtboxRadiusX * 0.5 &&
        Math.abs(e.groundY - fighter.groundY) <= 22 + e.sizeProfile.hurtboxDepthY * 0.4
    );
  }

  private triggerDefensiveSpecial(fighter: FighterEntity): void {
    const spMult = sessionStore.getTeamModifiers().specialHpCostMultiplier;
    const cost = Math.max(1, Math.round(8 * spMult));
    if (fighter.hp > 1) fighter.hp = Math.max(1, fighter.hp - cost);
    fighter.invulnMs = 420;
    fighter.setState('special_def', 360);
    fighter.playAnim('special_def', false);
    fmSynth.sfx('special');
    fighter.triggerHitbox(114, 38, fighter.def.damage.specialDef, true, true, {
      activeStartPct: 0.08,
      activeEndPct: 0.78,
      armorDamage: 2,
      canBreakBlock: true
    });
    this.combat.spawnFx(
      fighter.fighterId === 'danny' ? 'star_burst' : fighter.fighterId === 'arin' ? 'rage_ring' : 'smoke',
      fighter.worldX,
      fighter.groundY - 34
    );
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
    if (fighter.state === 'ko') {
      fighter.stateTimerMs -= dtMs;
      if (fighter.stateTimerMs <= 0) this.handleFighterKO(fighter);
      return;
    }

    // Allow authentic SoR2 Defensive Special combo-breaker escape out of light `hurt` hitstun!
    if (fighter.state === 'hurt' && inp.justSpecial && inp.moveX === 0 && fighter.hp > 1) {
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

    if (fighter.isAttackLockedState()) {
      fighter.stateTimerMs -= dtMs;
      const p = fighter.getStateProgress();
      if (
        inp.justAttack &&
        p >= 0.32 &&
        (fighter.state === 'jab1' ||
          fighter.state === 'jab2' ||
          fighter.state === 'weapon_swing_1' ||
          fighter.state === 'weapon_swing_2')
      ) {
        fighter.comboQueued = true;
      }

      if (fighter.shouldFireSpecialProjectile()) {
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
            fighter.def.damage.specialOff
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
      if (target.dead || target.state === 'dying') {
        fighter.releaseGrapple();
        fighter.setState('idle', 0);
        return;
      }
      target.worldX = fighter.worldX + fighter.facing * 26;
      target.groundY = fighter.groundY;
      if (inp.justAttack) {
        if ((inp.left && fighter.facing === 1) || (inp.right && fighter.facing === -1) || fighter.grappleKnees >= 2) {
          const throwDir: 1 | -1 = inp.left ? -1 : inp.right ? 1 : (fighter.facing === 1 ? -1 : 1);
          fighter.facing = throwDir;
          fighter.grappleTarget = null;
          fighter.grappleKnees = 0;
          fighter.setState('throw', 320);
          fighter.playAnim('throw', false);
          fmSynth.sfx('punch_heavy');
          target.launchThrown(throwDir, fighter.playerIndex, fighter.def.damage.throwDmg);
          this.combat.spawnFx('hit_heavy', fighter.worldX + throwDir * 22, fighter.groundY - 40, throwDir === -1);
          return;
        }
        fighter.grappleKnees += 1;
        fmSynth.sfx('hit_light');
        const res = target.takeDamage(fighter.def.damage.knee, fighter.facing, false, true);
        target.state = res.killed ? 'dying' : 'grappled';
        this.combat.spawnFx('hit_light', target.worldX, target.groundY - 34, fighter.facing === -1);
        this.hitstopMs = 44;
        if (res.killed) {
          sessionStore.addScore(fighter.playerIndex, target.def.scoreValue);
          this.lastHitEnemy = target;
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
    const wantsThrowChord = fighter.equippedWeapon !== null && this.inputMgr.isAttackJumpChord(fighter.playerIndex);
    if (wantsThrowChord || inp.justThrow) {
      if (wantsThrowChord) {
        this.inputMgr.consumeAttackJumpChord(fighter.playerIndex);
      }
      const nearPk = this.findNearestPickup(fighter);
      if (inp.justThrow && nearPk && !wantsThrowChord) {
        this.collectPickup(fighter, nearPk);
        return;
      }
      if (fighter.equippedWeapon) {
        if (inp.moveX !== 0) fighter.facing = inp.moveX > 0 ? 1 : -1;
        const timing = getWeaponTiming(fighter.equippedWeapon);
        fighter.setState('weapon_throw', timing.throwMs);
        fighter.playAnim('weapon_throw', false);
        fmSynth.sfx('whoosh');
        return;
      }
      // Gamepad RB seamlessly falls back to Swap Hero when unarmed & not standing on a pickup
      if (this.inputMgr.isGamepadRbJustDown(fighter.playerIndex) && this.performHeroSwap(fighter)) {
        return;
      }
    }

    if (inp.justSpecial) {
      const spMult = sessionStore.getTeamModifiers().specialHpCostMultiplier;
      if (inp.moveX !== 0) {
        fighter.facing = inp.moveX > 0 ? 1 : -1;
        const cost = Math.max(1, Math.round(10 * spMult));
        if (fighter.hp > 1) fighter.hp = Math.max(1, fighter.hp - cost);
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

    if ((inp.justBlitzRight || inp.justBlitzLeft) && inp.attack) {
      const dir: 1 | -1 = inp.justBlitzRight ? 1 : -1;
      fighter.facing = dir;
      fighter.vx = dir * 252 * sessionStore.getTeamModifiers().speedMultiplier;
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
        const grabbable = this.enemies.find(
          (e) =>
            !e.dead &&
            e.def.canBeGrappled &&
            (e.state === 'idle' || e.state === 'walk') &&
            Math.abs(e.worldX - fighter.worldX) <= 26 &&
            Math.abs(e.groundY - fighter.groundY) <= 15
        );
        if (grabbable) {
          fighter.grappleTarget = grabbable;
          fighter.grappleKnees = 0;
          fighter.facing = grabbable.worldX >= fighter.worldX ? 1 : -1;
          fighter.setState('grapple', 0);
          grabbable.startGrappled();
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
        sessionStore.addScore(fighter.playerIndex, 1000);
        fmSynth.sfx('pickup_score');
        this.spawnPopup('+1000 BONUS!', fighter.worldX, fighter.groundY - 82, 0xffcf44);
      } else {
        fighter.hp = fighter.hp + def.value;
        fmSynth.sfx('pickup_food');
        this.spawnPopup(def.value >= 100 ? 'FULL HP!' : `+${def.value} HP`, fighter.worldX, fighter.groundY - 82, 0x3be07e);
      }
    } else if (def.kind === 'score') {
      sessionStore.addScore(fighter.playerIndex, def.value);
      fmSynth.sfx('pickup_score');
      this.spawnPopup(`+${def.value}`, fighter.worldX, fighter.groundY - 82, 0xffcf44);
    } else if (def.kind === 'oneup') {
      sessionStore.state.players[fighter.playerIndex].lives = Math.min(9, sessionStore.state.players[fighter.playerIndex].lives + 1);
      fmSynth.sfx('pickup_food');
      this.spawnPopup('1UP!', fighter.worldX, fighter.groundY - 86, 0xffcf44);
    } else if (def.kind === 'weapon') {
      // Safe weapon swap: drop previous weapon cleanly preserving remaining uses!
      if (fighter.equippedWeapon && fighter.weaponUses > 0) {
        const dropX = Math.max(
          this.cameraDirector.getMinPlayerX(),
          Math.min(this.cameraDirector.getMaxPlayerX(), fighter.worldX - fighter.facing * 20)
        );
        const dropY = Math.max(this.stageDef.walkMinY, Math.min(this.stageDef.walkMaxY, fighter.groundY + 6));
        this.pickups.push(new PickupEntity(this, fighter.equippedWeapon, dropX, dropY, true, fighter.weaponUses, 400));
      }
      fighter.equipWeapon(def.type as WeaponType, pk.remainingUses);
      fmSynth.sfx('pickup_weapon');
      this.spawnPopup(def.label, fighter.worldX, fighter.groundY - 82, def.slashColor ?? 0x48e0f0);
    }
    pk.destroy();
  }

  private updatePickupHints(): void {
    for (const pk of this.pickups) {
      if (pk.collected) continue;
      let hint: 'PICK' | 'SWAP' | null = null;
      for (const f of this.fighters) {
        if (f.state === 'ko') continue;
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
    const baki = this.enemies.find((e) => !e.dead && e.state !== 'dying' && e.def.type === 'baki');
    const yujiro = this.enemies.find((e) => !e.dead && e.state !== 'dying' && e.def.type === 'yujiro');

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

      // Prevent simultaneous unavoidable overlapping Dash + Earthquake Slam!
      if (baki.state === 'charge' || baki.state === 'attack2') {
        yujiro.partnerBusyMs = Math.max(yujiro.partnerBusyMs, 1100);
      }
      if (yujiro.state === 'slam' || yujiro.state === 'charge') {
        baki.partnerBusyMs = Math.max(baki.partnerBusyMs, 1100);
      }
    } else if (yujiro) {
      yujiro.duoRole = 'solo';
      if (!yujiro.ogreUnleashed && this.yujiroEntered) {
        yujiro.ogreUnleashed = true;
        fmSynth.sfx('boss_transform');
        this.spawnPopup('OGRE UNLEASHED!', yujiro.worldX, yujiro.groundY - yujiro.sizeProfile.popupOffsetY, 0xef4444);
        this.cameras.main.flash(200, 220, 30, 30);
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
      for (const m of pState.team) {
        m.hp = m.maxHp;
        m.ko = false;
        m.pendingRegen = 0;
      }
      fighter.swapTo(pState.team[0].id);
      fighter.invulnMs = 1800;
      fighter.respawnBlinkMs = 1800;
      this.spawnPopup('TRY AGAIN!', fighter.worldX, fighter.groundY - 84, 0x48e0f0);
    } else {
      this.continueMode = true;
      this.continueSeconds = 10;
      this.continueAccum = 0;
      this.continueOverlay.setVisible(true);
      fmSynth.playTrack('game_over');
    }
  }

  public update(_time: number, delta: number): void {
    const dtMs = Math.min(delta, 50);
    const dtSec = dtMs / 1000;

    if (this.pauseGuardMs > 0) this.pauseGuardMs = Math.max(0, this.pauseGuardMs - dtMs);

    if (this.continueMode) {
      const inp = this.inputMgr.poll(0, false, this.time.now);
      this.continueAccum += dtMs;
      if (this.continueAccum >= 1000) {
        this.continueAccum -= 1000;
        this.continueSeconds -= 1;
        fmSynth.sfx('score_tick');
      }
      this.continueNumText.setText(String(Math.max(0, this.continueSeconds)));
      if (inp.justAttack || inp.justStart) {
        sessionStore.continuePlayer(0);
        if (sessionStore.state.twoPlayer) sessionStore.continuePlayer(1);
        for (const f of this.fighters) {
          f.swapTo(sessionStore.state.players[f.playerIndex].activeFighter);
          f.invulnMs = 1800;
          f.respawnBlinkMs = 1800;
        }
        this.continueMode = false;
        this.continueOverlay.setVisible(false);
        fmSynth.playTrack(this.stageDef.music);
        return;
      }
      if (this.continueSeconds <= 0) {
        this.scene.stop('HudScene');
        this.scene.start('TitleScene');
      }
      return;
    }

    // Proper Phaser scene pause launching dedicated PauseScene (freezes tweens/timers/anims cleanly!)
    if (this.pauseGuardMs <= 0 && this.inputMgr.isEscJustDown()) {
      fmSynth.sfx('menu_move');
      this.pauseGuardMs = 180;
      const data: PauseSceneData = {
        stageId: this.stageDef.id,
        stageTitle: `${this.stageDef.stageNumber}: ${this.stageDef.title}`
      };
      this.scene.pause('StageScene');
      this.scene.launch('PauseScene', data);
      return;
    }

    if (this.hitstopMs > 0) {
      this.hitstopMs -= dtMs;
      this.updateShake(dtMs);
      return;
    }
    this.updateShake(dtMs);

    if (this.comboTimerMs > 0) {
      this.comboTimerMs -= dtMs;
      if (this.comboTimerMs <= 0) this.comboCount = 0;
    }

    if (this.stageClearDelayMs > 0) {
      this.stageClearDelayMs -= dtMs;
      if (this.stageClearDelayMs <= 0) {
        this.scene.stop('HudScene');
        this.scene.start('StageClearScene', {
          stageId: this.stageDef.id,
          timeLeft: Math.floor(this.timeLeft),
          stageScore: Math.max(0, sessionStore.state.players[0].score - this.scoreAtStart)
        });
      }
      return;
    }

    if (this.scriptedDefeatDelayMs > 0) {
      this.scriptedDefeatDelayMs -= dtMs;
      for (const f of this.fighters) {
        f.updateVisuals(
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
        this.scene.start('CorvidRitualScene', {
          defeatedFighterIds: this.fighters.map((f) => f.fighterId),
          stageId: this.stageDef.id
        });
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
      }
    }
    if (this.bossBannerMs > 0) {
      this.bossBannerMs -= dtMs;
      if (this.bossBannerMs <= 0) this.bossBanner = null;
    }

    const minPX = this.cameraDirector.getMinPlayerX();
    const maxPX = this.cameraDirector.getMaxPlayerX();
    for (const f of this.fighters) {
      this.handlePlayerControl(f, dtSec, dtMs);
      f.updateVisuals(dtSec, dtMs, this.stageDef.walkMinY, this.stageDef.walkMaxY, minPX, maxPX);
      this.combat.resolveFighterAttack(f, this.enemies, this.bikers, this.props, this.seagull);
    }

    // Cheeky Glasgow Stage 1-2 food-stealing seagull (480x360 scaled, 3200ms snappy swoop!)
    if (this.stageDef.hasSeagull) {
      this.seagullCooldownMs -= dtMs;
      const food = this.pickups.find(
        (pk) => !pk.collected && pk.def.kind === 'heal' && Math.abs(pk.worldX - (this.cameraDirector.scrollX + CENTER_X)) < 210
      );
      if (!this.seagull && food && this.seagullCooldownMs <= 0) {
        this.seagullTimerMs += dtMs;
        if (this.seagullTimerMs >= 3200) {
          this.seagull = new SeagullEntity(this, this.cameraDirector.scrollX - 36, food.worldX, food.groundY);
          this.seagullTimerMs = 0;
          this.seagullCooldownMs = 12000;
        }
      }
      if (this.seagull) {
        const stole = this.seagull.update(dtSec);
        if (stole && food && !food.collected) {
          this.spawnPopup('YOINK!', food.worldX, food.groundY - 40, 0xffaa33);
          food.destroy();
        }
        if (this.seagull.dead) this.seagull = null;
      }
    }

    // Bikers update + hit check against players (480x360 scaled)
    this.bikers = this.bikers.filter((b) => !b.dead);
    for (const bk of this.bikers) {
      bk.update(dtSec, dtMs, this.cameraDirector.lockMinX, this.cameraDirector.lockMaxX, (dx, dy) => {
        this.combat.spawnFx('smoke', dx, dy);
      });
      if (bk.state === 'charge') {
        for (const f of this.fighters) {
          if (bk.hitPlayerSet.has(f)) continue;
          if (Math.abs(f.worldX - bk.worldX) <= 42 && Math.abs(f.groundY - bk.groundY) <= 20 && f.z < 26) {
            bk.hitPlayerSet.add(f);
            if (f.takeDamage(14, bk.dir, true)) {
              fmSynth.sfx('hit_heavy');
              this.combat.spawnFx('hit_heavy', f.worldX, f.groundY - 38, bk.dir === -1);
              this.shakeIntensity = 3.0;
              this.shakeTimerMs = 140;
            }
          }
        }
      }
    }

    // Enemies AI: Proximity-sorted attack token slots (2 melee + 1 caster Normal / 3 melee Hard / +1 2P) + opposite-flank splitting
    this.enemies = this.enemies.filter((e) => !e.dead);
    this.updateHanmaDuoCoordination(dtMs);

    const diff = settingsStore.get().difficulty;
    const isCoop = sessionStore.state.twoPlayer;
    const meleeCap = (diff === 'hard' ? 3 : 2) + (isCoop ? 1 : 0);
    const casterCap = isCoop ? 2 : 1;

    const eligible = this.enemies
      .filter(
        (e) =>
          !e.def.isBoss &&
          e.state !== 'dying' &&
          e.state !== 'knockdown' &&
          e.state !== 'thrown' &&
          e.state !== 'grappled' &&
          e.state !== 'hurt'
      )
      .map((e) => {
        const t = this.pickNearestFighter(e.worldX, e.groundY);
        const dist = t ? Math.hypot(t.worldX - e.worldX, (t.groundY - e.groundY) * 1.4) : Infinity;
        return { e, dist };
      })
      .sort((a, b) => a.dist - b.dist);

    const activeAttackers = new Set<EnemyEntity>();
    let meleeSlots = 0;
    let casterSlots = 0;
    let waitIdx = 0;
    for (const item of eligible) {
      if (item.e.def.role === 'caster') {
        if (casterSlots < casterCap) {
          casterSlots += 1;
          activeAttackers.add(item.e);
        } else {
          item.e.flankSign = waitIdx++ % 2 === 0 ? 1 : -1;
        }
      } else if (meleeSlots < meleeCap) {
        meleeSlots += 1;
        activeAttackers.add(item.e);
      } else {
        item.e.flankSign = waitIdx++ % 2 === 0 ? 1 : -1;
      }
    }

    for (const enemy of this.enemies) {
      const target = this.pickNearestFighter(enemy.worldX, enemy.groundY);
      enemy.updateAI(
        dtSec,
        dtMs,
        target,
        this.cameraDirector.lockMinX,
        this.cameraDirector.lockMaxX,
        this.stageDef.walkMinY,
        this.stageDef.walkMaxY,
        activeAttackers.has(enemy),
        {
          onMeleeHit: (en, dmg, reachX, knock) => {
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
                this.shakeIntensity = knock ? 2.8 : 1.4;
                this.shakeTimerMs = knock ? 130 : 65;
              }
            }
          },
          onCastProjectile: (en, spread) => {
            this.projectiles.push(
              new ProjectileEntity(
                this,
                'enemy',
                'retcon_bolt',
                0,
                en.worldX + en.facing * 26,
                en.groundY,
                40,
                en.facing,
                en.def.attackDamage
              )
            );
            if (spread) {
              this.projectiles.push(
                new ProjectileEntity(
                  this,
                  'enemy',
                  'retcon_bolt',
                  0,
                  en.worldX + en.facing * 26,
                  en.groundY - 30,
                  40,
                  en.facing,
                  en.def.attackDamage
                )
              );
              this.projectiles.push(
                new ProjectileEntity(
                  this,
                  'enemy',
                  'retcon_bolt',
                  0,
                  en.worldX + en.facing * 26,
                  en.groundY + 30,
                  40,
                  en.facing,
                  en.def.attackDamage
                )
              );
            }
            fmSynth.sfx('special');
          },
          onBossSlam: (en, color) => {
            this.shakeIntensity = 4.2;
            this.shakeTimerMs = 250;
            fmSynth.sfx('hit_heavy');
            this.combat.spawnFx('shock_ring', en.worldX, en.groundY - 14, false, color, en.groundY + 6, en.sizeProfile.hitFlashScale);
            this.combat.spawnFx('rage_ring', en.worldX, en.groundY - 18, false, color, en.groundY + 8);
            const { rx, ry } = en.getSlamRadius();
            for (const f of this.fighters) {
              if (Math.abs(f.worldX - en.worldX) <= rx && Math.abs(f.groundY - en.groundY) <= ry && f.z < 22) {
                f.takeDamage(20, f.worldX >= en.worldX ? 1 : -1, true);
              }
            }
          },
          onJkMeteor: (mx, my) => this.spawnJkMeteor(mx, my),
          onJkPhase2: (en) => {
            fmSynth.sfx('boss_transform');
            this.bossBanner = 'EMPRESS OF RETCON!';
            this.bossBannerMs = 2400;
            this.combat.spawnFx('star_burst', en.worldX, en.groundY - 52, false, 0xd884ff);
            this.shakeIntensity = 4.2;
            this.shakeTimerMs = 300;
            this.triggerHitZoom(1.04, 150);
          }
        }
      );
    }

    this.combat.resolveThrownBowling(this.enemies);
    for (const pr of this.props) pr.update(dtMs);
    for (const pk of this.pickups) pk.update(dtSec, dtMs);
    this.pickups = this.pickups.filter((pk) => !pk.collected);
    this.updatePickupHints();

    for (const proj of this.projectiles) {
      proj.update(dtSec, dtMs);
      if (!proj.active) continue;
      if (proj.owner === 'player') {
        if (proj.kind === 'thrown_weapon') {
          this.combat.resolveThrownWeaponProjectile(proj, this.enemies, this.bikers, this.seagull);
          continue;
        }
        for (const en of this.enemies) {
          if (en.dead || en.state === 'dying' || proj.hitIds.has(en)) continue;
          const sp = en.sizeProfile;
          if (Math.abs(en.worldX - proj.worldX) <= sp.hurtboxRadiusX + 16 && Math.abs(en.groundY - proj.groundY) <= sp.hurtboxDepthY + 12) {
            proj.hitIds.add(en);
            const res = en.takeDamage(proj.damage, proj.facing, true, true, 2);
            this.combat.spawnFx('hit_heavy', en.worldX, en.groundY + sp.hitFxOffsetY, proj.facing === -1, undefined, en.groundY + 8, sp.hitFlashScale);
            fmSynth.sfx('hit_heavy');
            this.lastHitEnemy = en;
            if (res.killed) sessionStore.addScore(proj.playerIndex, en.def.scoreValue);
            this.checkBossTriggers(en);
            if (!proj.piercing) {
              proj.destroy();
              break;
            }
          }
        }
      } else {
        for (const f of this.fighters) {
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
    this.projectiles = this.projectiles.filter((p) => p.active);

    const livingCount =
      this.enemies.filter((e) => e.state !== 'dying').length +
      this.bikers.filter((b) => b.state === 'warn' || b.state === 'charge').length;
    this.cameraDirector.update(dtMs, this.fighters.map((f) => f.worldX), livingCount);

    const sx = Math.round(this.cameraDirector.scrollX);
    this.cameras.main.scrollX = sx;
    this.parallax.update(dtMs, sx, this.cameraDirector.isLocked());

    const p1F = this.fighters[0];
    const p2F = this.fighters[1];
    const swapCd = Math.max(1, sessionStore.getTeamModifiers().swapCooldownMs);
    const snap: HudSnapshot = {
      stageNumber: this.stageDef.stageNumber,
      timeLeft: this.timeLeft,
      showGo: this.cameraDirector.showGoArrow,
      bossBanner: this.bossBanner,
      p1SwapReady: p1F ? Math.max(0, Math.min(1, 1 - p1F.swapCooldownMs / swapCd)) : 1,
      p2SwapReady: p2F ? Math.max(0, Math.min(1, 1 - p2F.swapCooldownMs / swapCd)) : 1,
      p1Weapon: p1F ? p1F.getWeaponHudSnapshot() : null,
      p2Weapon: p2F ? p2F.getWeaponHudSnapshot() : null,
      p1PortraitMood: p1F ? p1F.getPortraitMood() : 0,
      p2PortraitMood: p2F ? p2F.getPortraitMood() : 0,
      comboCount: this.comboCount,
      comboTimerMs: this.comboTimerMs,
      lastEnemy:
        this.lastHitEnemy && !this.lastHitEnemy.dead && this.lastHitEnemy.hp > 0
          ? {
              name: this.lastHitEnemy.displayName,
              hp: this.lastHitEnemy.hp,
              maxHp: this.lastHitEnemy.maxHp,
              bars: this.lastHitEnemy.def.bars,
              isBoss: this.lastHitEnemy.def.isBoss,
              hudKey: this.lastHitEnemy.def.hudKey
            }
          : null
    };
    this.events.emit('hud:update', snap);
  }

  private pickNearestFighter(x: number, y: number): FighterEntity | null {
    let best: FighterEntity | null = null;
    let bestDist = Infinity;
    for (const f of this.fighters) {
      if (f.state === 'ko') continue;
      const d = Math.hypot(f.worldX - x, (f.groundY - y) * 1.4);
      if (d < bestDist) {
        bestDist = d;
        best = f;
      }
    }
    return best;
  }

  private updateShake(dtMs: number): void {
    if (this.shakeTimerMs > 0) {
      this.shakeTimerMs -= dtMs;
      const ox = Math.round((Math.random() * 2 - 1) * this.shakeIntensity);
      const oy = Math.round((Math.random() * 2 - 1) * this.shakeIntensity);
      this.cameras.main.scrollY = oy;
      this.cameras.main.scrollX = Math.round(this.cameraDirector.scrollX) + ox;
      if (this.shakeTimerMs <= 0) {
        this.shakeIntensity = 0;
        this.cameras.main.scrollY = 0;
      }
    } else {
      this.cameras.main.scrollY = 0;
    }
  }
}
