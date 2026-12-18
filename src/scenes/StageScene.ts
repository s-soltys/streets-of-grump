import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { FIGHTER_MAP } from '../data/characters';
import { ITEM_DEFS } from '../data/items';
import { getStageDef } from '../data/worlds';
import { EnemyEntity } from '../entities/Enemy';
import { FighterEntity } from '../entities/Fighter';
import { PickupEntity } from '../entities/Pickup';
import { ProjectileEntity } from '../entities/Projectile';
import { PropEntity } from '../entities/Prop';
import { CameraDirector } from '../systems/CameraDirector';
import { CombatSystem } from '../systems/CombatSystem';
import { InputManager } from '../systems/InputManager';
import { sessionStore } from '../systems/SessionStore';
import { applyRetroCameraFilters, playStageWipeIn, settingsStore } from '../systems/SettingsStore';
import type { FighterId, ItemType, StageDef, WaveEnemySpawn, WeaponType } from '../types/game';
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
  private rainDrops: Phaser.GameObjects.Rectangle[] = [];
  private riftEmbers: Phaser.GameObjects.Rectangle[] = [];

  private fighters: FighterEntity[] = [];
  private enemies: EnemyEntity[] = [];
  private props: PropEntity[] = [];
  private pickups: PickupEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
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
    this.scoreAtStart = sessionStore.state.players[0].score;
  }

  public create(): void {
    this.inputMgr = new InputManager(this);
    this.fighters = [];
    this.enemies = [];
    this.props = [];
    this.pickups = [];
    this.projectiles = [];
    this.rainDrops = [];
    this.riftEmbers = [];

    applyRetroCameraFilters(this, this.cameras.main);
    playStageWipeIn(this, this.cameras.main, 320);

    const unsub = settingsStore.subscribe(() => applyRetroCameraFilters(this, this.cameras.main));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsub();
      this.scene.stop('HudScene');
    });

    // Camera bounds cover full scrolling stage width
    this.cameras.main.setBounds(0, 0, this.stageDef.length, 240);

    // 3-layer integer-scrolled parallax environment
    this.skylineTile = this.add
      .tileSprite(0, 0, 320, 112, this.stageDef.skylineKey)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(-30);

    this.midBgTile = this.add
      .tileSprite(0, 6, 320, 148, this.stageDef.midBgKey)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(-20);

    this.roadTile = this.add
      .tileSprite(0, 144, 320, 96, this.stageDef.roadKey)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(-10);

    // Atmospheric weather
    if (this.stageDef.weather === 'rain' || this.stageDef.weather === 'subway_plaza') {
      for (let i = 0; i < 26; i++) {
        const drop = this.add.rectangle(
          Math.random() * 320,
          Math.random() * 240,
          1,
          7 + Math.floor(Math.random() * 5),
          0xa2d6ff,
          this.stageDef.weather === 'rain' ? 0.28 : 0.16
        );
        drop.setScrollFactor(0).setDepth(280);
        this.rainDrops.push(drop);
      }
    }
    if (this.stageDef.weather === 'docks_rift') {
      for (let i = 0; i < 16; i++) {
        const ember = this.add.rectangle(
          Math.random() * 320,
          20 + Math.random() * 140,
          2,
          2,
          i % 2 === 0 ? 0xd088ff : 0xff77dd,
          0.65
        );
        ember.setScrollFactor(0).setDepth(280);
        this.riftEmbers.push(ember);
      }
    }

    // Combat system
    this.combat = new CombatSystem(this, {
      onHitstop: (ms) => {
        this.hitstopMs = Math.max(this.hitstopMs, ms);
      },
      onShake: (intensity, durationMs) => {
        this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
        this.shakeTimerMs = Math.max(this.shakeTimerMs, durationMs);
      },
      onEnemyHit: (enemy, killed) => {
        this.lastHitEnemy = enemy;
        if (killed) {
          this.spawnPopup(`+${enemy.def.scoreValue}`, enemy.worldX, enemy.groundY - 40, 0xffe066);
        }
        // Trigger mid-boss / boss reinforcements at 50% HP
        if (enemy.def.isBoss && enemy.hp > 0 && enemy.hp <= enemy.maxHp * 0.5) {
          this.cameraDirector.triggerBossReinforcements();
        }
      },
      onDropPickup: (item, x, groundY) => {
        this.pickups.push(new PickupEntity(this, item, x, groundY, true));
      },
      onPopup: (text, x, y, color) => this.spawnPopup(text, x, y, color)
    });

    // Camera Director
    this.cameraDirector = new CameraDirector(
      this.stageDef.length,
      this.stageDef.waves,
      Boolean(this.stageDef.preBossCutsceneId && !sessionStore.state.bossIntroSeen),
      {
        onSpawnEnemy: (sp, minX, maxX) => this.spawnEnemy(sp, minX, maxX),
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
          sessionStore.state.bossIntroSeen = true;
          this.scene.stop('HudScene');
          this.scene.start('CutsceneScene', { cutsceneId: this.stageDef.preBossCutsceneId });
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

    // Stage props & initial floor pickups
    for (const p of this.stageDef.props) {
      this.props.push(new PropEntity(this, p.type, p.x, p.groundY, p.drop));
    }
    for (const pk of this.stageDef.pickups) {
      this.pickups.push(new PickupEntity(this, pk.type, pk.x, pk.groundY, false));
    }

    // Spawn players (starting near left or right before boss arena if resuming after cutscene)
    const startX = this.startAtBoss ? this.stageDef.waves[this.stageDef.waves.length - 1].lockMinX + 44 : 68;
    sessionStore.resetTeamHealthForStage(0);
    const p1 = sessionStore.state.players[0];
    this.fighters.push(new FighterEntity(this, 0, p1.activeFighter, startX, 184));

    const p2 = sessionStore.state.players[1];
    if (p2.active) {
      sessionStore.resetTeamHealthForStage(1);
      this.fighters.push(new FighterEntity(this, 1, p2.activeFighter, startX - 18, 204));
    }

    // Stage music
    fmSynth.playTrack(this.stageDef.music);

    // Jump straight into boss wave when returning from pre-boss cutscene
    if (this.startAtBoss) {
      this.cameraDirector.jumpToBossWave(this.stageDef.waves.length - 1);
    }

    // Build Pause & Continue overlays (screen-space via scrollFactor 0)
    this.buildOverlays();

    // Launch HUD overlay scene in parallel
    this.scene.launch('HudScene');

    // Stage intro flash banner
    const banner = this.add.bitmapText(160, 96, 'arcade', `${this.stageDef.stageNumber}: ${this.stageDef.title}`, 8)
      .setOrigin(0.5)
      .setTint(0xffcf44)
      .setScrollFactor(0)
      .setDepth(290);
    this.time.delayedCall(1900, () => banner.destroy());
  }

  private buildOverlays(): void {
    this.pauseOverlay = this.add.container(0, 0).setScrollFactor(0).setDepth(320).setVisible(false);
    const pBg = this.add.rectangle(160, 120, 320, 240, 0x05060e, 0.7);
    const pBox = this.add.rectangle(160, 120, 176, 98, 0x101324).setStrokeStyle(2, 0xf5b942);
    this.pauseOverlay.add([pBg, pBox]);
    this.pauseOverlay.add(this.add.bitmapText(160, 86, 'arcade', 'PAUSED', 16).setOrigin(0.5).setTint(0xffcf44));
    const labels = ['RESUME', 'RESTART STAGE', 'QUIT TO TITLE'];
    labels.forEach((lbl, i) => {
      const t = this.add.bitmapText(160, 114 + i * 16, 'arcade', lbl, 8).setOrigin(0.5).setName(`pause-opt-${i}`);
      this.pauseOverlay.add(t);
    });

    this.continueOverlay = this.add.container(0, 0).setScrollFactor(0).setDepth(330).setVisible(false);
    const cBg = this.add.rectangle(160, 120, 320, 240, 0x05060e, 0.82);
    const cBox = this.add.rectangle(160, 120, 210, 96, 0x120e1e).setStrokeStyle(2, 0xe63946);
    this.continueOverlay.add([cBg, cBox]);
    this.continueOverlay.add(this.add.bitmapText(160, 88, 'arcade', 'CONTINUE?', 16).setOrigin(0.5).setTint(0xffcf44));
    this.continueNumText = this.add.bitmapText(160, 120, 'arcade', '10', 24).setOrigin(0.5).setTint(0xff4c4c);
    this.continueOverlay.add(this.continueNumText);
    this.continueOverlay.add(this.add.bitmapText(160, 152, 'arcade', 'HIT / ENTER TO CONTINUE', 8).setOrigin(0.5).setTint(0xdbe2f4));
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
      this,
      sp.type,
      x,
      Math.max(this.stageDef.walkMinY, Math.min(this.stageDef.walkMaxY, sp.groundY)),
      settingsStore.get().difficulty,
      sp.nameOverride
    );
    this.enemies.push(enemy);
    if (enemy.def.isBoss) {
      this.lastHitEnemy = enemy;
    }
  }

  private spawnPopup(text: string, x: number, y: number, color: number): void {
    const t = this.add.bitmapText(Math.round(x), Math.round(y), 'arcade', text, 8)
      .setOrigin(0.5)
      .setTint(color)
      .setDepth(270);
    this.tweens.add({
      targets: t,
      y: Math.round(y - 18),
      alpha: 0,
      duration: 620,
      onComplete: () => t.destroy()
    });
  }

  private handlePlayerControl(fighter: FighterEntity, dtSec: number, dtMs: number): void {
    const inp = this.inputMgr.poll(fighter.playerIndex, sessionStore.state.twoPlayer, this.time.now);

    if (fighter.state === 'victory') return;

    if (fighter.state === 'ko') {
      fighter.stateTimerMs -= dtMs;
      if (fighter.stateTimerMs <= 0) {
        this.handleFighterKO(fighter);
      }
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

    // On-the-fly Character Swap!
    if (inp.justSwap && fighter.swapCooldownMs <= 0 && fighter.state !== 'throw') {
      const next = this.getNextLivingTeammate(fighter.playerIndex, fighter.fighterId);
      if (next) {
        fighter.swapTo(next);
        fmSynth.sfx('swap');
        this.combat.spawnFx('swap_warp', fighter.worldX, fighter.groundY - 22, false, fighter.def.accentColor, fighter.groundY + 10);
        const quip = fighter.def.tagQuips[Math.floor(Math.random() * fighter.def.tagQuips.length)] ?? '';
        if (quip) this.spawnPopup(quip, fighter.worldX, fighter.groundY - 52, fighter.def.accentColor);
        return;
      }
    }

    // Active attack / special / throw timers
    if (
      fighter.state === 'jab1' ||
      fighter.state === 'jab2' ||
      fighter.state === 'finisher' ||
      fighter.state === 'blitz' ||
      fighter.state === 'special_def' ||
      fighter.state === 'special_off' ||
      fighter.state === 'throw' ||
      fighter.state === 'pickup' ||
      fighter.state === 'weapon_swing'
    ) {
      fighter.stateTimerMs -= dtMs;
      if (inp.justAttack && (fighter.state === 'jab1' || fighter.state === 'jab2')) {
        fighter.comboQueued = true;
      }

      if (fighter.shouldFireSpecialProjectile()) {
        const kind = fighter.def.offProjectileKind;
        this.projectiles.push(
          new ProjectileEntity(
            this,
            'player',
            kind,
            fighter.playerIndex,
            fighter.worldX + fighter.facing * 20,
            fighter.groundY,
            24,
            fighter.facing,
            fighter.def.damage.specialOff
          )
        );
      }

      if (fighter.stateTimerMs <= 0) {
        if (fighter.state === 'jab1' && fighter.comboQueued) {
          fighter.setState('jab2', 200);
          fighter.playAnim('jab2', false);
          fmSynth.sfx('punch_light');
          fighter.triggerHitbox(38, 16, fighter.def.damage.jab2, false, false);
        } else if (fighter.state === 'jab2' && fighter.comboQueued) {
          fighter.setState('finisher', 300);
          fighter.playAnim('finisher', false);
          fmSynth.sfx('punch_heavy');
          fighter.triggerHitbox(44, 18, fighter.def.damage.finisher, true, true);
        } else {
          fighter.setState('idle', 0);
          fighter.playAnim('idle', true);
        }
      }
      return;
    }

    // Grapple clinch state (2 knees -> throw!)
    if (fighter.state === 'grapple' && fighter.grappleTarget) {
      const target = fighter.grappleTarget;
      if (target.dead || target.state === 'dying') {
        fighter.releaseGrapple();
        fighter.setState('idle', 0);
        return;
      }
      target.worldX = fighter.worldX + fighter.facing * 16;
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
        // Knee strike
        fighter.grappleKnees += 1;
        fighter.sprite.setFrame(39);
        fmSynth.sfx('hit_light');
        const killed = target.takeDamage(fighter.def.damage.knee, fighter.facing, false);
        target.state = killed ? 'dying' : 'grappled';
        this.combat.spawnFx('hit_light', target.worldX, target.groundY - 22, fighter.facing === -1);
        this.hitstopMs = 45;
        if (killed) {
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

    // Jump / Jump Kick
    if (fighter.state === 'jump' || fighter.state === 'jump_kick') {
      if (fighter.state === 'jump' && inp.justAttack) {
        fighter.setState('jump_kick', 320);
        fighter.playAnim('jump_kick', false);
        fmSynth.sfx('whoosh');
        fighter.triggerHitbox(40, 16, fighter.def.damage.jumpKick, true, true);
      }
      return;
    }

    // Specials (Defensive 360° or Forward Offensive Blast — cannot drop below 1 HP!)
    if (inp.justSpecial) {
      if (inp.moveX !== 0) {
        fighter.facing = inp.moveX > 0 ? 1 : -1;
        if (fighter.hp > 1) fighter.hp = Math.max(1, fighter.hp - 10);
        fighter.setState('special_off', 420);
        fighter.playAnim('special_off', false);
        fmSynth.sfx('special');
        this.combat.spawnFx(
          fighter.fighterId === 'danny' ? 'star_burst' : fighter.fighterId === 'arin' ? 'rage_ring' : 'smoke',
          fighter.worldX + fighter.facing * 12,
          fighter.groundY - 24,
          fighter.facing === -1
        );
      } else {
        if (fighter.hp > 1) fighter.hp = Math.max(1, fighter.hp - 8);
        fighter.invulnMs = 420;
        fighter.setState('special_def', 360);
        fighter.playAnim('special_def', false);
        fmSynth.sfx('special');
        fighter.triggerHitbox(74, 26, fighter.def.damage.specialDef, true, true);
        this.combat.spawnFx(
          fighter.fighterId === 'danny' ? 'star_burst' : fighter.fighterId === 'arin' ? 'rage_ring' : 'smoke',
          fighter.worldX,
          fighter.groundY - 20
        );
      }
      return;
    }

    // Double-tap Blitz Rush Attack
    if ((inp.justBlitzRight || inp.justBlitzLeft) && inp.attack) {
      const dir: 1 | -1 = inp.justBlitzRight ? 1 : -1;
      fighter.facing = dir;
      fighter.vx = dir * 165;
      fighter.setState('blitz', 300);
      fighter.playAnim('blitz', false);
      fmSynth.sfx('punch_heavy');
      fighter.triggerHitbox(46, 18, fighter.def.damage.blitz, true, true);
      return;
    }

    // Jump
    if (inp.justJump) {
      fighter.vx = inp.moveX * fighter.def.walkSpeedX * 0.92;
      fighter.vy = inp.moveY * fighter.def.walkSpeedY * 0.55;
      fighter.vz = fighter.def.jumpVelocity;
      fighter.setState('jump', 0);
      fighter.playAnim('jump', false);
      fmSynth.sfx('jump');
      return;
    }

    // Attack / Pickup / Weapon Swing / Throwable Kunai
    if (inp.justAttack) {
      const nearPickup = this.pickups.find(
        (pk) => !pk.collected && Math.abs(pk.worldX - fighter.worldX) <= 22 && Math.abs(pk.groundY - fighter.groundY) <= 14
      );
      if (nearPickup) {
        this.collectPickup(fighter, nearPickup);
        return;
      }

      if (fighter.equippedWeapon) {
        const wDef = ITEM_DEFS[fighter.equippedWeapon];
        if (wDef.throwable) {
          this.projectiles.push(
            new ProjectileEntity(this, 'player', 'kunai', fighter.playerIndex, fighter.worldX + fighter.facing * 16, fighter.groundY, 24, fighter.facing, wDef.value)
          );
          fmSynth.sfx('whoosh');
          fighter.weaponUses -= 1;
          if (fighter.weaponUses <= 0) fighter.dropWeapon();
          fighter.setState('jab1', 180);
          fighter.playAnim('jab1', false);
          return;
        }
        fighter.setState('weapon_swing', 220);
        fighter.playAnim('weapon_swing', false);
        fmSynth.sfx('punch_heavy');
        fighter.triggerHitbox(38 + (wDef.rangeBonus ?? 18), 18, fighter.def.damage.jab2, false, true);
        return;
      }

      fighter.setState('jab1', 185);
      fighter.playAnim('jab1', false);
      fmSynth.sfx('punch_light');
      fighter.triggerHitbox(36, 16, fighter.def.damage.jab1, false, false);
      return;
    }

    // Standard 8-way belt-scroller movement
    if (inp.moveX !== 0 || inp.moveY !== 0) {
      if (inp.moveX !== 0) fighter.facing = inp.moveX > 0 ? 1 : -1;
      const len = Math.hypot(inp.moveX, inp.moveY);
      fighter.worldX += (inp.moveX / len) * fighter.def.walkSpeedX * dtSec;
      fighter.groundY += (inp.moveY / len) * fighter.def.walkSpeedY * dtSec;
      fighter.state = 'walk';
      fighter.playAnim('walk', true);

      // Walk-in grapple detection (SoR2 signature!)
      const grabbable = this.enemies.find(
        (e) =>
          !e.dead &&
          e.def.canBeGrappled &&
          (e.state === 'idle' || e.state === 'walk') &&
          Math.abs(e.worldX - fighter.worldX) <= 17 &&
          Math.abs(e.groundY - fighter.groundY) <= 9
      );
      if (grabbable) {
        fighter.grappleTarget = grabbable;
        fighter.grappleKnees = 0;
        fighter.facing = grabbable.worldX >= fighter.worldX ? 1 : -1;
        fighter.setState('grapple', 0);
        fighter.sprite.setFrame(38);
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
      this.spawnPopup(def.value >= 100 ? 'FULL HP!' : `+${def.value} HP`, fighter.worldX, fighter.groundY - 46, 0x3be07e);
    } else if (def.kind === 'score') {
      sessionStore.addScore(fighter.playerIndex, def.value);
      fmSynth.sfx('pickup_score');
      this.spawnPopup(`+${def.value}`, fighter.worldX, fighter.groundY - 46, 0xffcf44);
    } else if (def.kind === 'oneup') {
      const p = sessionStore.state.players[fighter.playerIndex];
      p.lives = Math.min(9, p.lives + 1);
      fmSynth.sfx('pickup_food');
      this.spawnPopup('1UP!', fighter.worldX, fighter.groundY - 48, 0xffcf44);
    } else if (def.kind === 'weapon') {
      fighter.equipWeapon(def.type as WeaponType);
      fmSynth.sfx('pickup_weapon');
      this.spawnPopup(def.label, fighter.worldX, fighter.groundY - 46, 0x48e0f0);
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
    const next = this.getNextLivingTeammate(fighter.playerIndex, fighter.fighterId);
    if (next) {
      fighter.swapTo(next);
      fighter.invulnMs = 1100;
      fighter.respawnBlinkMs = 1100;
      this.spawnPopup(`${FIGHTER_MAP[next].shortName}!`, fighter.worldX, fighter.groundY - 48, 0xffcf44);
      fmSynth.sfx('swap');
      return;
    }

    // All 3 heroes down — spend a life or trigger Continue?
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
      this.spawnPopup('TRY AGAIN!', fighter.worldX, fighter.groundY - 50, 0x48e0f0);
    } else {
      // Check if all active players are down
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

    // Update Pause / Continue menus first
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

    if (this.paused) {
      const inp = this.inputMgr.poll(0, false, this.time.now);
      if (inp.moveY !== 0 && this.prevMenuY === 0) {
        this.pauseCursor = (this.pauseCursor + (inp.moveY > 0 ? 1 : 2)) % 3;
        fmSynth.sfx('menu_move');
        this.refreshPauseMenu();
      }
      this.prevMenuY = inp.moveY;
      if (inp.justStart || this.inputMgr.isEscJustDown()) {
        this.paused = false;
        this.pauseOverlay.setVisible(false);
        return;
      }
      if (inp.justAttack) {
        fmSynth.sfx('menu_select');
        if (this.pauseCursor === 0) {
          this.paused = false;
          this.pauseOverlay.setVisible(false);
        } else if (this.pauseCursor === 1) {
          this.scene.restart({ stageId: this.stageDef.id });
        } else {
          this.scene.stop('HudScene');
          this.scene.start('TitleScene');
        }
      }
      return;
    }

    // Check pause toggle
    if (this.inputMgr.isEscJustDown()) {
      this.paused = true;
      this.pauseCursor = 0;
      this.refreshPauseMenu();
      this.pauseOverlay.setVisible(true);
      fmSynth.sfx('menu_move');
      return;
    }

    // Hitstop freeze frames (signature SoR2 impact crunch!)
    if (this.hitstopMs > 0) {
      this.hitstopMs -= dtMs;
      this.updateShake(dtMs);
      return;
    }

    this.updateShake(dtMs);

    // Stage clear delay -> StageClearScene tally
    if (this.stageClearDelayMs > 0) {
      this.stageClearDelayMs -= dtMs;
      if (this.stageClearDelayMs <= 0) {
        const earned = Math.max(0, sessionStore.state.players[0].score - this.scoreAtStart);
        this.scene.stop('HudScene');
        this.scene.start('StageClearScene', {
          stageId: this.stageDef.id,
          timeLeft: Math.floor(this.timeLeft),
          stageScore: earned
        });
      }
      return;
    }

    // Arcade timer countdown
    if (this.timeLeft > 0 && !this.cameraDirector.allWavesCleared) {
      this.timeAccum += dtMs;
      if (this.timeAccum >= 1000) {
        this.timeAccum -= 1000;
        this.timeLeft -= 1;
      }
    }

    if (this.bossBannerMs > 0) {
      this.bossBannerMs -= dtMs;
      if (this.bossBannerMs <= 0) this.bossBanner = null;
    }

    // Weather particles
    for (const r of this.rainDrops) {
      r.y += 240 * dtSec;
      r.x -= 36 * dtSec;
      if (r.y > 246) {
        r.y = -10;
        r.x = Math.random() * 340;
      }
    }
    for (const em of this.riftEmbers) {
      em.y -= 18 * dtSec;
      em.x += Math.sin(this.time.now * 0.003 + em.y) * 10 * dtSec;
      if (em.y < 8) {
        em.y = 148;
        em.x = Math.random() * 320;
      }
    }

    // Player controls & combat hit checks
    const minPX = this.cameraDirector.getMinPlayerX();
    const maxPX = this.cameraDirector.getMaxPlayerX();
    for (const f of this.fighters) {
      this.handlePlayerControl(f, dtSec, dtMs);
      f.updateVisuals(dtSec, dtMs, this.stageDef.walkMinY, this.stageDef.walkMaxY, minPX, maxPX);
      this.combat.resolveFighterAttack(f, this.enemies, this.props);
    }

    // Auto-collect score/food on close walk-over? Classic SoR uses Attack pickup, keep Attack OR direct walk-over for Irn-Bru? Classic Attack pickup only, except let's keep generous Attack range.
    // Enemies with AI flank slot manager (max 2 non-boss active attackers)
    this.enemies = this.enemies.filter((e) => !e.dead);
    const livingNonBoss = this.enemies.filter((e) => e.state !== 'dying' && !e.def.isBoss);
    const activeAttackers = new Set<EnemyEntity>();
    for (const e of livingNonBoss) {
      if (activeAttackers.size < 2) activeAttackers.add(e);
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
            if (Math.abs(target.worldX - en.worldX) <= reachX + 10 && Math.abs(target.groundY - en.groundY) <= 15) {
              const hit = target.takeDamage(dmg, en.facing, knock);
              if (hit) {
                fmSynth.sfx(knock ? 'hit_heavy' : 'hit_light');
                this.combat.spawnFx(knock ? 'hit_heavy' : 'hit_light', target.worldX, target.groundY - 22, en.facing === -1);
                this.shakeIntensity = knock ? 2.4 : 1.2;
                this.shakeTimerMs = knock ? 120 : 60;
              }
            }
          },
          onCastProjectile: (en) => {
            this.projectiles.push(
              new ProjectileEntity(this, 'enemy', 'retcon_bolt', 0, en.worldX + en.facing * 16, en.groundY, 24, en.facing, en.def.attackDamage)
            );
            fmSynth.sfx('special');
          },
          onBossSlam: (en) => {
            this.shakeIntensity = 3.6;
            this.shakeTimerMs = 240;
            fmSynth.sfx('hit_heavy');
            this.combat.spawnFx('rage_ring', en.worldX, en.groundY - 12, false, 0xf97316);
            for (const f of this.fighters) {
              if (Math.abs(f.worldX - en.worldX) <= 68 && Math.abs(f.groundY - en.groundY) <= 28 && f.z < 14) {
                f.takeDamage(20, f.worldX >= en.worldX ? 1 : -1, true);
              }
            }
          }
        }
      );
    }

    // Thrown enemy bowling collision
    this.combat.resolveThrownBowling(this.enemies);

    // Update props & pickups
    for (const pr of this.props) pr.update(dtMs);
    for (const pk of this.pickups) pk.update(dtSec, dtMs);
    this.pickups = this.pickups.filter((pk) => !pk.collected);

    // Update projectiles & collisions
    for (const proj of this.projectiles) {
      proj.update(dtSec, dtMs);
      if (!proj.active) continue;
      if (proj.owner === 'player') {
        for (const en of this.enemies) {
          if (en.dead || en.state === 'dying' || proj.hitIds.has(en)) continue;
          if (Math.abs(en.worldX - proj.worldX) <= 24 && Math.abs(en.groundY - proj.groundY) <= 18) {
            proj.hitIds.add(en);
            const killed = en.takeDamage(proj.damage, proj.facing, true);
            this.combat.spawnFx('hit_heavy', en.worldX, en.groundY - 24, proj.facing === -1);
            fmSynth.sfx('hit_heavy');
            this.lastHitEnemy = en;
            if (killed) sessionStore.addScore(proj.playerIndex, en.def.scoreValue);
            if (!proj.piercing) {
              proj.destroy();
              break;
            }
          }
        }
      } else {
        for (const f of this.fighters) {
          if (Math.abs(f.worldX - proj.worldX) <= 18 && Math.abs(f.groundY - proj.groundY) <= 14) {
            const hit = f.takeDamage(proj.damage, proj.facing, false);
            if (hit) {
              fmSynth.sfx('hit_light');
              this.combat.spawnFx('hit_light', f.worldX, f.groundY - 22, proj.facing === -1);
            }
            proj.destroy();
            break;
          }
        }
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.active);

    // Update Camera Director + integer parallax scrolling
    const livingCount = this.enemies.filter((e) => e.state !== 'dying').length;
    this.cameraDirector.update(dtMs, this.fighters.map((f) => f.worldX), livingCount);
    const sx = Math.round(this.cameraDirector.scrollX);
    this.cameras.main.scrollX = sx;
    this.skylineTile.tilePositionX = Math.round(sx * 0.2);
    this.midBgTile.tilePositionX = Math.round(sx * 0.55);
    this.roadTile.tilePositionX = sx;

    // Emit HUD snapshot
    const p1F = this.fighters[0];
    const p2F = this.fighters[1];
    const snap: HudSnapshot = {
      stageNumber: this.stageDef.stageNumber,
      timeLeft: this.timeLeft,
      showGo: this.cameraDirector.showGoArrow,
      bossBanner: this.bossBanner,
      p1SwapReady: p1F ? Math.max(0, Math.min(1, 1 - p1F.swapCooldownMs / 1500)) : 1,
      p2SwapReady: p2F ? Math.max(0, Math.min(1, 1 - p2F.swapCooldownMs / 1500)) : 1,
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
