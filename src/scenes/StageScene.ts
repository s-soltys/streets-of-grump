import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { FIGHTER_MAP } from '../data/characters';
import { ITEM_DEFS } from '../data/items';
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
import { InputManager } from '../systems/InputManager';
import { sessionStore } from '../systems/SessionStore';
import { applyRetroCameraFilters, playStageWipeIn, settingsStore } from '../systems/SettingsStore';
import type { BikerSpawn, FighterId, ItemType, StageDef, WaveEnemySpawn, WeaponType } from '../types/game';
import type { HudSnapshot } from './HudScene';

interface StageInitData {
  stageId?: string;
  startAtBoss?: boolean;
}

export class StageScene extends Phaser.Scene {
  private stageDef!: StageDef;
  private inputMgr!: InputManager;
  private combat!: CombatSystem;
  private cameraDirector!: CameraDirector;

  private skylineTile!: Phaser.GameObjects.TileSprite;
  private midBgTile!: Phaser.GameObjects.TileSprite;
  private roadTile!: Phaser.GameObjects.TileSprite;
  private weatherStreaks: Phaser.GameObjects.Rectangle[] = [];
  private ambientParticles: Phaser.GameObjects.Rectangle[] = [];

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
  private timeLeft = 99;
  private timeAccum = 0;
  private bossBanner: string | null = null;
  private bossBannerMs = 0;
  private stageClearDelayMs = -1;
  private startAtBoss = false;

  private comboCount = 0;
  private comboTimerMs = 0;

  private paused = false;
  private pauseCursor = 0;
  private pauseOverlay!: Phaser.GameObjects.Container;
  private continueMode = false;
  private continueSeconds = 10;
  private continueAccum = 0;
  private continueOverlay!: Phaser.GameObjects.Container;
  private continueNumText!: Phaser.GameObjects.BitmapText;
  private prevMenuY = 0;
  private scoreAtStart = 0;
  private yujiroEntered = false;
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
    this.timeLeft = this.stageDef.timeLimit;
    this.timeAccum = 0;
    this.bossBanner = null;
    this.bossBannerMs = 0;
    this.stageClearDelayMs = -1;
    this.paused = false;
    this.pauseCursor = 0;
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
    this.weatherStreaks = [];
    this.ambientParticles = [];

    applyRetroCameraFilters(this, this.cameras.main);
    playStageWipeIn(this, this.cameras.main, 320);

    const unsub = settingsStore.subscribe(() => applyRetroCameraFilters(this, this.cameras.main));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsub();
      this.scene.stop('HudScene');
    });

    this.cameras.main.setBounds(0, 0, this.stageDef.length, 240);
    const worldNames = ['W1: GLASGOW', 'W2: BERLIN', 'W3: FANTASY'];
    window.dispatchEvent(
      new CustomEvent('sog:stage-change', { detail: `${worldNames[this.stageDef.worldIndex] ?? 'V1.0'} - ${this.stageDef.stageNumber}` })
    );

    this.skylineTile = this.add.tileSprite(0, 0, 320, 112, this.stageDef.skylineKey).setOrigin(0, 0).setScrollFactor(0).setDepth(-30);
    this.midBgTile = this.add.tileSprite(0, 4, 320, 148, this.stageDef.midBgKey).setOrigin(0, 0).setScrollFactor(0).setDepth(-20);
    this.roadTile = this.add.tileSprite(0, 144, 320, 96, this.stageDef.roadKey).setOrigin(0, 0).setScrollFactor(0).setDepth(-10);

    this.buildAtmosphere();

    this.combat = new CombatSystem(this, {
      onHitstop: (ms) => { this.hitstopMs = Math.max(this.hitstopMs, ms); },
      onShake: (intensity, durationMs) => {
        this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
        this.shakeTimerMs = Math.max(this.shakeTimerMs, durationMs);
      },
      onEnemyHit: (enemy, killed) => {
        this.lastHitEnemy = enemy;
        if (killed) this.spawnPopup(`+${enemy.def.scoreValue}`, enemy.worldX, enemy.groundY - 46, 0xffe066);
        if (enemy.def.isBoss && enemy.hp > 0 && enemy.hp <= enemy.maxHp * 0.5) {
          this.cameraDirector.triggerBossReinforcements();
        }
        if (
          this.stageDef.id === 'w2-3' &&
          enemy.def.type === 'baki' &&
          !this.yujiroEntered &&
          enemy.hp > 0 &&
          enemy.hp <= enemy.maxHp * 0.38
        ) {
          this.triggerYujiroJumpIn(enemy);
        }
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
          if (Math.hypot(en.worldX - x, (en.groundY - groundY) * 1.4) <= 78) {
            const res = en.takeDamage(42, en.worldX >= x ? 1 : -1, true, true);
            this.lastHitEnemy = en;
            if (res.killed) sessionStore.addScore(playerIndex, en.def.scoreValue);
          }
        }
        this.spawnPopup('BOOM!', x, groundY - 44, 0xff8833);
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

    for (const p of this.stageDef.props) this.props.push(new PropEntity(this, p.type, p.x, p.groundY, p.drop));
    for (const pk of this.stageDef.pickups) this.pickups.push(new PickupEntity(this, pk.type, pk.x, pk.groundY, false));

    const startX = this.startAtBoss ? this.stageDef.waves[this.stageDef.waves.length - 1].lockMinX + 44 : 68;
    sessionStore.resetTeamHealthForStage(0);
    const f1 = new FighterEntity(this, 0, sessionStore.state.players[0].activeFighter, startX, 184);
    f1.onDropWeapon = (wType, wx, wy) => this.pickups.push(new PickupEntity(this, wType, wx, wy, true));
    this.fighters.push(f1);

    if (sessionStore.state.players[1].active) {
      sessionStore.resetTeamHealthForStage(1);
      const f2 = new FighterEntity(this, 1, sessionStore.state.players[1].activeFighter, startX - 18, 204);
      f2.onDropWeapon = (wType, wx, wy) => this.pickups.push(new PickupEntity(this, wType, wx, wy, true));
      this.fighters.push(f2);
    }

    fmSynth.playTrack(this.stageDef.music);
    if (this.startAtBoss) this.cameraDirector.jumpToBossWave(this.stageDef.waves.length - 1);

    this.buildOverlays();
    this.scene.launch('HudScene');

    const banner = this.add.bitmapText(160, 96, 'arcade', `${this.stageDef.stageNumber}: ${this.stageDef.title}`, 8)
      .setOrigin(0.5)
      .setTint(0xffcf44)
      .setScrollFactor(0)
      .setDepth(290);
    this.time.delayedCall(1900, () => banner.destroy());
  }

  private buildAtmosphere(): void {
    const w = this.stageDef.weather;
    if (w === 'rain' || w === 'subway_plaza' || w === 'berlin_night') {
      const count = w === 'rain' ? 28 : 16;
      for (let i = 0; i < count; i++) {
        const drop = this.add.rectangle(Math.random() * 320, Math.random() * 240, 1, 7 + Math.floor(Math.random() * 5), w === 'berlin_night' ? 0x7ae8ff : 0xa2d6ff, 0.24)
          .setScrollFactor(0).setDepth(280);
        this.weatherStreaks.push(drop);
      }
    } else if (w === 'ubahn_express') {
      // High-speed fluorescent tunnel light streaks rushing past!
      for (let i = 0; i < 8; i++) {
        const light = this.add.rectangle(Math.random() * 320, 44 + (i % 2) * 14, 24, 2, 0x8ef5ff, 0.45)
          .setScrollFactor(0).setDepth(-15);
        this.weatherStreaks.push(light);
      }
    } else if (w === 'club_lights') {
      for (let i = 0; i < 6; i++) {
        const beam = this.add.rectangle(40 + i * 52, 74, 2, 130, i % 2 === 0 ? 0x38bdf8 : 0xff3b70, 0.14)
          .setScrollFactor(0).setDepth(-12);
        this.ambientParticles.push(beam);
      }
    }

    if (w === 'docks_rift' || w === 'throne_storm') {
      for (let i = 0; i < 18; i++) {
        const em = this.add.rectangle(Math.random() * 320, 16 + Math.random() * 140, 2, 2, i % 2 === 0 ? 0xd088ff : 0xff77dd, 0.65)
          .setScrollFactor(0).setDepth(280);
        this.ambientParticles.push(em);
      }
    } else if (w === 'zelda_meadow') {
      for (let i = 0; i < 16; i++) {
        const ff = this.add.rectangle(Math.random() * 320, 50 + Math.random() * 130, 2, 2, 0xfef08a, 0.72)
          .setScrollFactor(0).setDepth(280);
        this.ambientParticles.push(ff);
      }
    } else if (w === 'airship_clouds') {
      for (let i = 0; i < 14; i++) {
        const cloud = this.add.rectangle(Math.random() * 320, 18 + Math.random() * 110, 16, 2, 0xfff8dc, 0.35)
          .setScrollFactor(0).setDepth(-16);
        this.weatherStreaks.push(cloud);
      }
    } else if (w === 'baki_arena') {
      // Dramatic overhead fight-dome crimson/amber dust motes + floodlight beams
      for (let i = 0; i < 3; i++) {
        const beam = this.add.rectangle(76 + i * 84, 72, 22, 148, 0xfff2c2, 0.06)
          .setScrollFactor(0).setDepth(-12);
        this.ambientParticles.push(beam);
      }
      for (let i = 0; i < 14; i++) {
        const mote = this.add.rectangle(Math.random() * 320, 30 + Math.random() * 140, 2, 2, i % 2 === 0 ? 0xf97316 : 0xef4444, 0.55)
          .setScrollFactor(0).setDepth(280);
        this.ambientParticles.push(mote);
      }
    }
  }

  private buildOverlays(): void {
    this.pauseOverlay = this.add.container(0, 0).setScrollFactor(0).setDepth(320).setVisible(false);
    this.pauseOverlay.add([
      this.add.rectangle(160, 120, 320, 240, 0x05060e, 0.7),
      this.add.rectangle(160, 120, 176, 98, 0x101324).setStrokeStyle(2, 0xf5b942),
      this.add.bitmapText(160, 86, 'arcade', 'PAUSED', 16).setOrigin(0.5).setTint(0xffcf44)
    ]);
    ['RESUME', 'RESTART STAGE', 'QUIT TO TITLE'].forEach((lbl, i) => {
      this.pauseOverlay.add(this.add.bitmapText(160, 114 + i * 16, 'arcade', lbl, 8).setOrigin(0.5).setName(`pause-opt-${i}`));
    });

    this.continueOverlay = this.add.container(0, 0).setScrollFactor(0).setDepth(330).setVisible(false);
    this.continueNumText = this.add.bitmapText(160, 120, 'arcade', '10', 24).setOrigin(0.5).setTint(0xff4c4c);
    this.continueOverlay.add([
      this.add.rectangle(160, 120, 320, 240, 0x05060e, 0.82),
      this.add.rectangle(160, 120, 210, 96, 0x120e1e).setStrokeStyle(2, 0xe63946),
      this.add.bitmapText(160, 88, 'arcade', 'CONTINUE?', 16).setOrigin(0.5).setTint(0xffcf44),
      this.continueNumText,
      this.add.bitmapText(160, 152, 'arcade', 'HIT / ENTER TO CONTINUE', 8).setOrigin(0.5).setTint(0xdbe2f4)
    ]);
  }

  private refreshPauseMenu(): void {
    for (let i = 0; i < 3; i++) {
      const t = this.pauseOverlay.getByName(`pause-opt-${i}`) as Phaser.GameObjects.BitmapText | null;
      if (t) t.setTint(i === this.pauseCursor ? 0xffcf44 : 0xcbd5f0);
    }
  }

  private spawnEnemy(sp: WaveEnemySpawn, lockMinX: number, lockMaxX: number): void {
    const x = sp.side === 'left' ? lockMinX - 24 : lockMaxX + 24;
    const enemy = new EnemyEntity(
      this, sp.type, x,
      Math.max(this.stageDef.walkMinY, Math.min(this.stageDef.walkMaxY, sp.groundY)),
      settingsStore.get().difficulty, sp.nameOverride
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
    baki.hp = Math.max(baki.hp, Math.round(baki.maxHp * 0.38));
    this.spawnPopup('HANMA BLOOD!', baki.worldX, baki.groundY - 58, 0xef4444);
    fmSynth.sfx('boss_transform');
    fmSynth.sfx('boss_alert');
    fmSynth.playTrack('yujiro_ogre');
    this.bossBanner = 'YUJIRO HANMA ENTERS!';
    this.bossBannerMs = 2800;
    this.cameras.main.flash(260, 220, 40, 40);
    this.shakeIntensity = 4.2;
    this.shakeTimerMs = 340;

    const dropX = this.cameraDirector.lockMinX + 215;
    const yujiro = new EnemyEntity(this, 'yujiro', dropX, 190, settingsStore.get().difficulty, 'YUJIRO HANMA');
    yujiro.startSkyDrop(165);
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
    const bird = new ProjectileEntity(
      this,
      'player',
      'corvid_swoop',
      fighter.playerIndex,
      fighter.worldX + fighter.facing * 18,
      fighter.groundY,
      26,
      fighter.facing,
      Math.round(fighter.def.damage.finisher * 0.85)
    );
    this.projectiles.push(bird);
    fmSynth.sfx('corvid_caw');
    const burst = this.add.sprite(
      Math.round(fighter.worldX + fighter.facing * 16),
      Math.round(fighter.groundY - 26),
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
      this, bk.kind, bk.side, lockMinX, lockMaxX,
      Math.max(this.stageDef.walkMinY + 6, Math.min(this.stageDef.walkMaxY - 6, bk.groundY)),
      bk.dismountType
    );
    this.bikers.push(biker);
  }

  private spawnJkMeteor(x: number, groundY: number): void {
    const ring = this.add.ellipse(Math.round(x), Math.round(groundY), 44, 16, 0xc084fc, 0.35).setStrokeStyle(2, 0xff66dd).setDepth(groundY - 1);
    this.time.delayedCall(720, () => {
      ring.destroy();
      this.combat.spawnFx('rage_ring', x, groundY - 14, false, 0xd884ff, groundY + 12);
      fmSynth.sfx('explosion');
      this.shakeIntensity = 2.8;
      this.shakeTimerMs = 150;
      for (const f of this.fighters) {
        if (Math.abs(f.worldX - x) <= 28 && Math.abs(f.groundY - groundY) <= 18 && f.z < 14) {
          f.takeDamage(18, f.worldX >= x ? 1 : -1, true);
        }
      }
    });
  }

  private spawnPopup(text: string, x: number, y: number, color: number): void {
    const t = this.add.bitmapText(Math.round(x), Math.round(y), 'arcade', text, 8).setOrigin(0.5).setTint(color).setDepth(270);
    this.tweens.add({ targets: t, y: Math.round(y - 18), alpha: 0, duration: 620, onComplete: () => t.destroy() });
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
    if (fighter.state === 'hurt' || fighter.state === 'knockdown') {
      fighter.stateTimerMs -= dtMs;
      if (fighter.stateTimerMs <= 0 && fighter.z <= 0) {
        fighter.setState('idle', 0);
        fighter.playAnim('idle', true);
      }
      return;
    }

    if (inp.justSwap && fighter.swapCooldownMs <= 0 && fighter.state !== 'throw') {
      const next = this.getNextLivingTeammate(fighter.playerIndex, fighter.fighterId);
      if (next) {
        fighter.swapTo(next);
        fmSynth.sfx('swap');
        this.combat.spawnFx('swap_warp', fighter.worldX, fighter.groundY - 26, false, fighter.def.accentColor, fighter.groundY + 10);
        const quip = fighter.def.tagQuips[Math.floor(Math.random() * fighter.def.tagQuips.length)] ?? '';
        if (quip) this.spawnPopup(quip, fighter.worldX, fighter.groundY - 58, fighter.def.accentColor);
        return;
      }
    }

    if (
      fighter.state === 'jab1' || fighter.state === 'jab2' || fighter.state === 'finisher' ||
      fighter.state === 'blitz' || fighter.state === 'special_def' || fighter.state === 'special_off' ||
      fighter.state === 'throw' || fighter.state === 'pickup' || fighter.state === 'weapon_swing'
    ) {
      fighter.stateTimerMs -= dtMs;
      if (inp.justAttack && (fighter.state === 'jab1' || fighter.state === 'jab2')) fighter.comboQueued = true;
      if (fighter.shouldFireSpecialProjectile()) {
        this.projectiles.push(
          new ProjectileEntity(
            this, 'player', fighter.def.offProjectileKind, fighter.playerIndex,
            fighter.worldX + fighter.facing * 20, fighter.groundY, 26, fighter.facing, fighter.def.damage.specialOff
          )
        );
        this.spawnCorvidSurge(fighter);
      }
      if (fighter.stateTimerMs <= 0) {
        if (fighter.state === 'jab1' && fighter.comboQueued) {
          fighter.setState('jab2', 200);
          fighter.playAnim('jab2', false);
          fmSynth.sfx('punch_light');
          fighter.triggerHitbox(40, 16, fighter.def.damage.jab2, false, false);
        } else if (fighter.state === 'jab2' && fighter.comboQueued) {
          fighter.setState('finisher', 300);
          fighter.playAnim('finisher', false);
          fmSynth.sfx('punch_heavy');
          fighter.triggerHitbox(46, 18, fighter.def.damage.finisher, true, true);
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
      if (target.dead || target.state === 'dying') { fighter.releaseGrapple(); fighter.setState('idle', 0); return; }
      target.worldX = fighter.worldX + fighter.facing * 18;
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
          this.combat.spawnFx('hit_heavy', fighter.worldX + throwDir * 14, fighter.groundY - 26, throwDir === -1);
          return;
        }
        fighter.grappleKnees += 1;
        fmSynth.sfx('hit_light');
        const res = target.takeDamage(fighter.def.damage.knee, fighter.facing, false, true);
        target.state = res.killed ? 'dying' : 'grappled';
        this.combat.spawnFx('hit_light', target.worldX, target.groundY - 22, fighter.facing === -1);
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

    if (fighter.state === 'jump' || fighter.state === 'jump_kick') {
      if (fighter.state === 'jump' && inp.justAttack) {
        fighter.setState('jump_kick', 320);
        fighter.playAnim('jump_kick', false);
        fmSynth.sfx('whoosh');
        fighter.triggerHitbox(42, 16, fighter.def.damage.jumpKick, true, true);
      }
      return;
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
        this.combat.spawnFx(fighter.fighterId === 'danny' ? 'star_burst' : fighter.fighterId === 'arin' ? 'rage_ring' : 'smoke', fighter.worldX + fighter.facing * 12, fighter.groundY - 24, fighter.facing === -1);
      } else {
        const cost = Math.max(1, Math.round(8 * spMult));
        if (fighter.hp > 1) fighter.hp = Math.max(1, fighter.hp - cost);
        fighter.invulnMs = 420;
        fighter.setState('special_def', 360);
        fighter.playAnim('special_def', false);
        fmSynth.sfx('special');
        fighter.triggerHitbox(76, 26, fighter.def.damage.specialDef, true, true);
        this.combat.spawnFx(fighter.fighterId === 'danny' ? 'star_burst' : fighter.fighterId === 'arin' ? 'rage_ring' : 'smoke', fighter.worldX, fighter.groundY - 20);
      }
      return;
    }

    if ((inp.justBlitzRight || inp.justBlitzLeft) && inp.attack) {
      const dir: 1 | -1 = inp.justBlitzRight ? 1 : -1;
      fighter.facing = dir;
      fighter.vx = dir * 168 * sessionStore.getTeamModifiers().speedMultiplier;
      fighter.setState('blitz', 300);
      fighter.playAnim('blitz', false);
      fmSynth.sfx('punch_heavy');
      fighter.triggerHitbox(48, 18, fighter.def.damage.blitz, true, true);
      if (sessionStore.getTeamModifiers().corvidAura) {
        for (let g = 1; g <= 3; g++) {
          this.time.delayedCall(g * 45, () => {
            const ghost = this.add.sprite(fighter.sprite.x, fighter.sprite.y, fighter.def.textureKey, 11);
            ghost.setOrigin(0.5, 76 / 80);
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
      const nearPickup = this.pickups.find(
        (pk) => !pk.collected && Math.abs(pk.worldX - fighter.worldX) <= 24 && Math.abs(pk.groundY - fighter.groundY) <= 16
      );
      if (nearPickup) { this.collectPickup(fighter, nearPickup); return; }

      if (fighter.equippedWeapon) {
        const wDef = ITEM_DEFS[fighter.equippedWeapon];
        if (wDef.throwable) {
          this.projectiles.push(new ProjectileEntity(this, 'player', 'kunai', fighter.playerIndex, fighter.worldX + fighter.facing * 18, fighter.groundY, 26, fighter.facing, wDef.value));
          fmSynth.sfx('whoosh');
          fighter.weaponUses -= 1;
          if (fighter.weaponUses <= 0) fighter.dropWeapon(false);
          fighter.setState('jab1', 180);
          fighter.playAnim('jab1', false);
          return;
        }
        fighter.setState('weapon_swing', 220);
        fighter.playAnim('weapon_swing', false);
        fmSynth.sfx(fighter.equippedWeapon === 'hero_sword' || fighter.equippedWeapon === 'buster_blade' ? 'sword_slash' : 'punch_heavy');
        fighter.triggerHitbox(40 + (wDef.rangeBonus ?? 20), 18, fighter.def.damage.jab2, false, true);
        return;
      }

      fighter.setState('jab1', 185);
      fighter.playAnim('jab1', false);
      fmSynth.sfx('punch_light');
      fighter.triggerHitbox(38, 16, fighter.def.damage.jab1, false, false);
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

      const grabbable = this.enemies.find(
        (e) => !e.dead && e.def.canBeGrappled && (e.state === 'idle' || e.state === 'walk') &&
          Math.abs(e.worldX - fighter.worldX) <= 18 && Math.abs(e.groundY - fighter.groundY) <= 10
      );
      if (grabbable) {
        fighter.grappleTarget = grabbable;
        fighter.grappleKnees = 0;
        fighter.facing = grabbable.worldX >= fighter.worldX ? 1 : -1;
        fighter.setState('grapple', 0);
        grabbable.startGrappled();
      }
    } else {
      fighter.state = 'idle';
      fighter.playAnim('idle', true);
    }
  }

  private collectPickup(fighter: FighterEntity, pk: PickupEntity): void {
    const def = pk.def;
    fighter.setState('pickup', 150);
    fighter.playAnim('pickup', false);
    if (def.kind === 'heal') {
      fighter.hp = fighter.hp + def.value;
      fmSynth.sfx('pickup_food');
      this.spawnPopup(def.value >= 100 ? 'FULL HP!' : `+${def.value} HP`, fighter.worldX, fighter.groundY - 50, 0x3be07e);
    } else if (def.kind === 'score') {
      sessionStore.addScore(fighter.playerIndex, def.value);
      fmSynth.sfx('pickup_score');
      this.spawnPopup(`+${def.value}`, fighter.worldX, fighter.groundY - 50, 0xffcf44);
    } else if (def.kind === 'oneup') {
      sessionStore.state.players[fighter.playerIndex].lives = Math.min(9, sessionStore.state.players[fighter.playerIndex].lives + 1);
      fmSynth.sfx('pickup_food');
      this.spawnPopup('1UP!', fighter.worldX, fighter.groundY - 52, 0xffcf44);
    } else if (def.kind === 'weapon') {
      fighter.equipWeapon(def.type as WeaponType);
      fmSynth.sfx('pickup_weapon');
      this.spawnPopup(def.label, fighter.worldX, fighter.groundY - 50, 0x48e0f0);
    }
    pk.destroy();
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
      this.spawnPopup(`${FIGHTER_MAP[next].shortName}!`, fighter.worldX, fighter.groundY - 52, 0xffcf44);
      fmSynth.sfx('swap');
      return;
    }
    const pState = sessionStore.state.players[fighter.playerIndex];
    if (pState.lives > 1) {
      pState.lives -= 1;
      for (const m of pState.team) { m.hp = m.maxHp; m.ko = false; m.pendingRegen = 0; }
      fighter.swapTo(pState.team[0].id);
      fighter.invulnMs = 1800;
      fighter.respawnBlinkMs = 1800;
      this.spawnPopup('TRY AGAIN!', fighter.worldX, fighter.groundY - 52, 0x48e0f0);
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
      if (this.continueSeconds <= 0) { this.scene.stop('HudScene'); this.scene.start('TitleScene'); }
      return;
    }

    if (this.paused) {
      const inp = this.inputMgr.poll(0, false, this.time.now);
      if (inp.moveY !== 0 && this.prevMenuY === 0) {
        this.pauseCursor = (this.pauseCursor + (inp.moveY > 0 ? 1 : 2)) % 3;
        fmSynth.sfx('menu_move');
        this.refreshPauseMenu();
      }
      this.prevMenuY = inp.moveY;
      if (this.inputMgr.isEscJustDown()) { this.paused = false; this.pauseOverlay.setVisible(false); return; }
      if (inp.justAttack || inp.justStart) {
        fmSynth.sfx('menu_select');
        if (this.pauseCursor === 0) { this.paused = false; this.pauseOverlay.setVisible(false); }
        else if (this.pauseCursor === 1) this.scene.restart({ stageId: this.stageDef.id });
        else {
          window.dispatchEvent(new CustomEvent('sog:stage-change', { detail: 'V1.0: 3 WORLDS' }));
          this.scene.stop('HudScene');
          this.scene.start('TitleScene');
        }
      }
      return;
    }

    if (this.inputMgr.isEscJustDown()) {
      this.paused = true;
      this.pauseCursor = 0;
      this.refreshPauseMenu();
      this.pauseOverlay.setVisible(true);
      fmSynth.sfx('menu_move');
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
        f.updateVisuals(dtSec, dtMs, this.stageDef.walkMinY, this.stageDef.walkMaxY, this.cameraDirector.getMinPlayerX(), this.cameraDirector.getMaxPlayerX());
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

    if (this.timeLeft > 0 && !this.cameraDirector.allWavesCleared) {
      this.timeAccum += dtMs;
      if (this.timeAccum >= 1000) { this.timeAccum -= 1000; this.timeLeft -= 1; }
    }
    if (this.bossBannerMs > 0) { this.bossBannerMs -= dtMs; if (this.bossBannerMs <= 0) this.bossBanner = null; }

    this.updateAtmosphere(dtSec);

    const minPX = this.cameraDirector.getMinPlayerX();
    const maxPX = this.cameraDirector.getMaxPlayerX();
    for (const f of this.fighters) {
      this.handlePlayerControl(f, dtSec, dtMs);
      f.updateVisuals(dtSec, dtMs, this.stageDef.walkMinY, this.stageDef.walkMaxY, minPX, maxPX);
      this.combat.resolveFighterAttack(f, this.enemies, this.bikers, this.props, this.seagull);
    }

    // Cheeky Glasgow Stage 1-2 food-stealing seagull!
    if (this.stageDef.hasSeagull) {
      this.seagullCooldownMs -= dtMs;
      const food = this.pickups.find((pk) => !pk.collected && pk.def.kind === 'heal' && Math.abs(pk.worldX - this.cameraDirector.scrollX - 160) < 140);
      if (!this.seagull && food && this.seagullCooldownMs <= 0) {
        this.seagullTimerMs += dtMs;
        if (this.seagullTimerMs >= 3800) {
          this.seagull = new SeagullEntity(this, this.cameraDirector.scrollX - 24, food.worldX, food.groundY);
          this.seagullTimerMs = 0;
          this.seagullCooldownMs = 12000;
        }
      }
      if (this.seagull) {
        const stole = this.seagull.update(dtSec);
        if (stole && food && !food.collected) {
          this.spawnPopup('YOINK!', food.worldX, food.groundY - 24, 0xffaa33);
          food.destroy();
        }
        if (this.seagull.dead) this.seagull = null;
      }
    }

    // Bikers update + hit check against players
    this.bikers = this.bikers.filter((b) => !b.dead);
    for (const bk of this.bikers) {
      bk.update(dtSec, dtMs, this.cameraDirector.lockMinX, this.cameraDirector.lockMaxX, (dx, dy) => {
        this.combat.spawnFx('smoke', dx, dy);
      });
      if (bk.state === 'charge') {
        for (const f of this.fighters) {
          if (bk.hitPlayerSet.has(f)) continue;
          if (Math.abs(f.worldX - bk.worldX) <= 28 && Math.abs(f.groundY - bk.groundY) <= 14 && f.z < 18) {
            bk.hitPlayerSet.add(f);
            if (f.takeDamage(14, bk.dir, true)) {
              fmSynth.sfx('hit_heavy');
              this.combat.spawnFx('hit_heavy', f.worldX, f.groundY - 24, bk.dir === -1);
              this.shakeIntensity = 2.8;
              this.shakeTimerMs = 140;
            }
          }
        }
      }
    }

    // Enemies AI update
    this.enemies = this.enemies.filter((e) => !e.dead);
    const activeAttackers = new Set<EnemyEntity>();
    for (const e of this.enemies) {
      if (e.state !== 'dying' && !e.def.isBoss && activeAttackers.size < 2) activeAttackers.add(e);
    }
    for (const enemy of this.enemies) {
      const target = this.pickNearestFighter(enemy.worldX, enemy.groundY);
      enemy.updateAI(dtSec, dtMs, target, this.cameraDirector.lockMinX, this.cameraDirector.lockMaxX, this.stageDef.walkMinY, this.stageDef.walkMaxY, activeAttackers.has(enemy), {
        onMeleeHit: (en, dmg, reachX, knock) => {
          if (target && Math.abs(target.worldX - en.worldX) <= reachX + 10 && Math.abs(target.groundY - en.groundY) <= 15) {
            if (this.cameraDirector.activeWave?.isScriptedDefeatWave) {
              const effDmg = Math.max(dmg, 18);
              if (target.hp - effDmg <= Math.round(target.maxHp * 0.16)) {
                target.hp = 1;
                this.combat.spawnFx('hit_heavy', target.worldX, target.groundY - 24, en.facing === -1);
                this.triggerScriptedDefeat();
                return;
              }
            }
            if (target.takeDamage(dmg, en.facing, knock)) {
              fmSynth.sfx(knock ? 'hit_heavy' : 'hit_light');
              this.combat.spawnFx(knock ? 'hit_heavy' : 'hit_light', target.worldX, target.groundY - 24, en.facing === -1);
              this.shakeIntensity = knock ? 2.4 : 1.2;
              this.shakeTimerMs = knock ? 120 : 60;
            }
          }
        },
        onCastProjectile: (en, spread) => {
          this.projectiles.push(new ProjectileEntity(this, 'enemy', 'retcon_bolt', 0, en.worldX + en.facing * 16, en.groundY, 26, en.facing, en.def.attackDamage));
          if (spread) {
            this.projectiles.push(new ProjectileEntity(this, 'enemy', 'retcon_bolt', 0, en.worldX + en.facing * 16, en.groundY - 20, 26, en.facing, en.def.attackDamage));
            this.projectiles.push(new ProjectileEntity(this, 'enemy', 'retcon_bolt', 0, en.worldX + en.facing * 16, en.groundY + 20, 26, en.facing, en.def.attackDamage));
          }
          fmSynth.sfx('special');
        },
        onBossSlam: (en, color) => {
          this.shakeIntensity = 3.6;
          this.shakeTimerMs = 240;
          fmSynth.sfx('hit_heavy');
          this.combat.spawnFx('rage_ring', en.worldX, en.groundY - 12, false, color);
          for (const f of this.fighters) {
            if (Math.abs(f.worldX - en.worldX) <= 72 && Math.abs(f.groundY - en.groundY) <= 28 && f.z < 14) {
              f.takeDamage(20, f.worldX >= en.worldX ? 1 : -1, true);
            }
          }
        },
        onJkMeteor: (mx, my) => this.spawnJkMeteor(mx, my),
        onJkPhase2: (en) => {
          fmSynth.sfx('boss_transform');
          this.bossBanner = 'EMPRESS OF RETCON!';
          this.bossBannerMs = 2400;
          this.combat.spawnFx('star_burst', en.worldX, en.groundY - 32, false, 0xd884ff);
          this.shakeIntensity = 4;
          this.shakeTimerMs = 300;
        }
      });
    }

    this.combat.resolveThrownBowling(this.enemies);
    for (const pr of this.props) pr.update(dtMs);
    for (const pk of this.pickups) pk.update(dtSec, dtMs);
    this.pickups = this.pickups.filter((pk) => !pk.collected);

    for (const proj of this.projectiles) {
      proj.update(dtSec, dtMs);
      if (!proj.active) continue;
      if (proj.owner === 'player') {
        for (const en of this.enemies) {
          if (en.dead || en.state === 'dying' || proj.hitIds.has(en)) continue;
          if (Math.abs(en.worldX - proj.worldX) <= 24 && Math.abs(en.groundY - proj.groundY) <= 18) {
            proj.hitIds.add(en);
            const res = en.takeDamage(proj.damage, proj.facing, true, true);
            this.combat.spawnFx('hit_heavy', en.worldX, en.groundY - 24, proj.facing === -1);
            fmSynth.sfx('hit_heavy');
            this.lastHitEnemy = en;
            if (res.killed) sessionStore.addScore(proj.playerIndex, en.def.scoreValue);
            if (
              this.stageDef.id === 'w2-3' &&
              en.def.type === 'baki' &&
              !this.yujiroEntered &&
              en.hp > 0 &&
              en.hp <= en.maxHp * 0.38
            ) {
              this.triggerYujiroJumpIn(en);
            }
            if (!proj.piercing) { proj.destroy(); break; }
          }
        }
      } else {
        for (const f of this.fighters) {
          if (Math.abs(f.worldX - proj.worldX) <= 18 && Math.abs(f.groundY - proj.groundY) <= 14) {
            if (f.takeDamage(proj.damage, proj.facing, false)) {
              fmSynth.sfx('hit_light');
              this.combat.spawnFx('hit_light', f.worldX, f.groundY - 24, proj.facing === -1);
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
    this.skylineTile.tilePositionX = Math.round(sx * 0.2);
    this.midBgTile.tilePositionX = Math.round(sx * 0.55);
    this.roadTile.tilePositionX = sx;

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

  private updateAtmosphere(dtSec: number): void {
    const w = this.stageDef.weather;
    if (w === 'rain' || w === 'subway_plaza' || w === 'berlin_night') {
      for (const r of this.weatherStreaks) {
        r.y += 240 * dtSec;
        r.x -= 36 * dtSec;
        if (r.y > 246) { r.y = -10; r.x = Math.random() * 340; }
      }
    } else if (w === 'ubahn_express') {
      for (const l of this.weatherStreaks) {
        l.x -= 420 * dtSec;
        if (l.x < -30) { l.x = 340; }
      }
    } else if (w === 'airship_clouds') {
      for (const c of this.weatherStreaks) {
        c.x -= 95 * dtSec;
        if (c.x < -24) { c.x = 340; }
      }
    } else if (w === 'club_lights') {
      for (let i = 0; i < this.ambientParticles.length; i++) {
        this.ambientParticles[i].setAlpha(0.08 + 0.14 * Math.abs(Math.sin(this.time.now * 0.004 + i)));
      }
    } else if (w === 'baki_arena') {
      for (let i = 0; i < this.ambientParticles.length; i++) {
        const p = this.ambientParticles[i];
        if (i < 3) {
          p.setAlpha(0.05 + 0.04 * Math.abs(Math.sin(this.time.now * 0.002 + i * 1.4)));
        } else {
          p.y -= 16 * dtSec;
          p.x += Math.sin(this.time.now * 0.004 + p.y) * 9 * dtSec;
          if (p.y < 14) { p.y = 160; p.x = Math.random() * 320; }
        }
      }
    }

    if (w === 'docks_rift' || w === 'throne_storm' || w === 'zelda_meadow') {
      for (const em of this.ambientParticles) {
        em.y -= (w === 'zelda_meadow' ? 12 : 18) * dtSec;
        em.x += Math.sin(this.time.now * 0.003 + em.y) * 10 * dtSec;
        if (em.y < 8) { em.y = 148; em.x = Math.random() * 320; }
      }
    }
  }

  private pickNearestFighter(x: number, y: number): FighterEntity | null {
    let best: FighterEntity | null = null;
    let bestDist = Infinity;
    for (const f of this.fighters) {
      if (f.state === 'ko') continue;
      const d = Math.hypot(f.worldX - x, (f.groundY - y) * 1.4);
      if (d < bestDist) { bestDist = d; best = f; }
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
      if (this.shakeTimerMs <= 0) { this.shakeIntensity = 0; this.cameras.main.scrollY = 0; }
    } else {
      this.cameras.main.scrollY = 0;
    }
  }
}
