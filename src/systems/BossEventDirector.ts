import Phaser from 'phaser';
import { fmSynth, type CombatIntensityLevel } from '../audio/fmSynth';
import { CENTER_X, CENTER_Y, FONT_MED, FONT_SMALL, GAME_HEIGHT, GAME_WIDTH, STAGE_DEPTHS } from '../config/display';
import { ENEMY_DEFS } from '../data/enemies';
import { EnemyEntity } from '../entities/Enemy';
import type { FighterEntity } from '../entities/Fighter';
import type { EnemyType, StageDef, WaveDef } from '../types/game';
import type { CameraDirector } from './CameraDirector';
import type { CombatSystem } from './CombatSystem';
import { settingsStore } from './SettingsStore';
import { transitionToScene } from './SceneTransition';
import { visualFlags } from './VisualFlags';

/**
 * Modular Boss Choreography, Duo Coordination, Arcade Splash Cards & Dynamic Intensity Director (v3.0).
 *
 * Extracted from StageScene.ts so brawler boss events (Hanma Duo coordination & Yujiro
 * sky-drop, W2-2 Baki scripted defeat -> CorvidRitualScene, J.K. Scowling Phase 2 &
 * Retcon Meteors, 0.9s Arcade Boss Splash Freeze-Frame Cards, and dynamic music intensity)
 * remain isolated and reusable by future `RoamingBossScene` templates.
 */

export const BOSS_TAGLINES: Partial<Record<EnemyType, string>> = {
  jock: 'BARRAS BRAWLER',
  conehead: 'DUKE OF THE CLYDE',
  sven: 'GUARDIAN OF THE DOOR',
  baki: 'SON OF OGRE',
  yujiro: 'THE OGRE',
  jk: 'EMPRESS OF RETCON'
};

const SPLASH_BOSS_PORTRAIT_ANIM: Partial<Record<EnemyType, string>> = {
  conehead: 'portrait-boss-conehead-anim',
  sven: 'portrait-boss-sven-anim',
  baki: 'portrait-boss-baki-anim',
  yujiro: 'portrait-boss-yujiro-anim',
  jk: 'portrait-boss-jk-anim'
};

const SPLASH_BOSS_ACCENT: Partial<Record<EnemyType, number>> = {
  conehead: 0xf97316,
  sven: 0x38bdf8,
  baki: 0xf59e0b,
  yujiro: 0xef4444,
  jk: 0xc084fc
};

export interface BossEventDirectorCallbacks {
  getStageDef: () => StageDef;
  getEnemies: () => EnemyEntity[];
  getFighters: () => FighterEntity[];
  getCameraDirector: () => CameraDirector;
  getCombat: () => CombatSystem;
  isStageClearOrContinue: () => boolean;
  getComboCount: () => number;
  setLastHitEnemy: (enemy: EnemyEntity) => void;
  addShake: (intensity: number, durationMs: number) => void;
  triggerHitZoom: (scale: number, durationMs: number) => void;
  spawnPopup: (text: string, x: number, y: number, color: number) => void;
  onGroundImpact: (x: number, groundY: number, heavy: boolean) => void;
  onWallBounce: (x: number, groundY: number, z: number, wallSide: -1 | 1) => void;
  onJustEvade: (fighter: FighterEntity) => void;
  onPlayerDamaged?: (playerIndex: 0 | 1) => void;
  onBossBanter: (bossKey: string) => void;
  onDefeatBurst?: (enemy: EnemyEntity, stage: number) => void;
}

export class BossEventDirector {
  private readonly scene: Phaser.Scene;
  private readonly cb: BossEventDirectorCallbacks;

  public bossBanner: string | null = null;
  public bossTagline: string | undefined;
  public bossHudKey: string | undefined;
  public bossBannerMs = 0;

  public yujiroEntered = false;
  public hanmaPrimary: 'baki' | 'yujiro' = 'baki';
  public hanmaSwapTimerMs = 4500;

  public scriptedDefeatTimerMs = 0;
  public scriptedDefeatTriggered = false;
  public scriptedDefeatDelayMs = -1;

  public combatIntensityLevel: CombatIntensityLevel = 0;
  private readonly meteorTimers = new Set<Phaser.Time.TimerEvent>();
  private readonly meteorRings = new Set<Phaser.GameObjects.Ellipse>();

  // Stylized 0.9s Arcade Boss Title Card / Splash Freeze-Frame (#169 Sec 3 #1)
  private splashContainer: Phaser.GameObjects.Container | null = null;
  private splashPortrait: Phaser.GameObjects.Image | null = null;
  private splashPortBaseX = 104;
  private splashPortBaseY = 186;
  private splashRemainingMs = 0;
  private splashElapsedMs = 0;
  private readonly splashTweens: Phaser.Tweens.Tween[] = [];

  constructor(scene: Phaser.Scene, cb: BossEventDirectorCallbacks) {
    this.scene = scene;
    this.cb = cb;
  }

  private trackTimer(delayMs: number, fn: () => void): Phaser.Time.TimerEvent {
    const ev = this.scene.time.delayedCall(delayMs, () => {
      this.meteorTimers.delete(ev);
      fn();
    });
    this.meteorTimers.add(ev);
    return ev;
  }

  public reset(): void {
    this.bossBanner = null;
    this.bossTagline = undefined;
    this.bossHudKey = undefined;
    this.bossBannerMs = 0;
    this.yujiroEntered = false;
    this.hanmaPrimary = 'baki';
    this.hanmaSwapTimerMs = 4500;
    this.scriptedDefeatTimerMs = 0;
    this.scriptedDefeatTriggered = false;
    this.scriptedDefeatDelayMs = -1;
    this.combatIntensityLevel = 0;
    this.dismissBossSplashCard();
    this.clearPendingMeteors();
  }

  public isSplashCardActive(): boolean {
    return this.splashRemainingMs > 0 && Boolean(this.splashContainer?.active);
  }

  /**
   * Advances the 0.9s Boss Splash Card freeze-frame. Returns true while active so StageScene
   * holds combat briefly, auto-dismissing immediately on Attack/Start after a 140ms safety beat.
   */
  public updateSplashCard(dtMs: number, skipPressed: boolean): boolean {
    if (!this.isSplashCardActive()) return false;
    this.splashElapsedMs += dtMs;
    this.splashRemainingMs -= dtMs;
    // Visual Pitch P45: bossSplashDrama (roar_shake)
    if (
      visualFlags.get('bossSplashDrama') === 'roar_shake' &&
      this.splashPortrait?.active &&
      this.splashElapsedMs >= 150
    ) {
      const ox = Math.sin(this.splashElapsedMs * 0.11) * 1.5;
      const oy = Math.cos(this.splashElapsedMs * 0.17) * 1.2;
      const pulse = 1 + 0.04 * Math.sin(this.splashElapsedMs * 0.024);
      this.splashPortrait.setPosition(Math.round(this.splashPortBaseX + ox), Math.round(this.splashPortBaseY + oy));
      this.splashPortrait.setDisplaySize(Math.round(96 * pulse), Math.round(96 * pulse));
    }
    if ((skipPressed && this.splashElapsedMs >= 140) || this.splashRemainingMs <= 0) {
      this.dismissBossSplashCard();
      return false;
    }
    return true;
  }

  public dismissBossSplashCard(): void {
    this.splashRemainingMs = 0;
    this.splashElapsedMs = 0;
    for (let i = 0; i < this.splashTweens.length; i++) {
      this.splashTweens[i].stop();
    }
    this.splashTweens.length = 0;
    this.splashPortrait = null;
    if (this.splashContainer) {
      if (this.splashContainer.active) this.splashContainer.destroy();
      this.splashContainer = null;
    }
  }

  private showBossSplashCard(bossType: EnemyType, displayName: string, epithet: string): void {
    if (!true || false) return;
    const animKey = SPLASH_BOSS_PORTRAIT_ANIM[bossType];
    if (!animKey) return;

    this.dismissBossSplashCard();
    const accent = SPLASH_BOSS_ACCENT[bossType] ?? 0xef4444;
    const bDef = ENEMY_DEFS[bossType];

    const container = this.scene.add
      .container(0, 0)
      .setScrollFactor(0)
      .setDepth(STAGE_DEPTHS.BANNER + 15);

    // Subtle dark dramatic dim + top/bottom arcade cinema bars
    const dim = this.scene.add.rectangle(CENTER_X, CENTER_Y, GAME_WIDTH, GAME_HEIGHT, 0x05030c, 0.56);
    const topBar = this.scene.add.rectangle(CENTER_X, 24, GAME_WIDTH, 48, 0x090512, 0.92);
    const botBar = this.scene.add.rectangle(CENTER_X, GAME_HEIGHT - 24, GAME_WIDTH, 48, 0x090512, 0.92);

    // Diagonal crimson/gold anime slash ribbon across center screen
    const ribbon = this.scene.add.graphics();
    ribbon.fillStyle(0x16050e, 0.94);
    ribbon.beginPath();
    ribbon.moveTo(-24, 134);
    ribbon.lineTo(GAME_WIDTH + 24, 108);
    ribbon.lineTo(GAME_WIDTH + 24, 244);
    ribbon.lineTo(-24, 270);
    ribbon.closePath();
    ribbon.fillPath();

    ribbon.lineStyle(3, accent, 0.95);
    ribbon.lineBetween(-24, 134, GAME_WIDTH + 24, 108);
    ribbon.lineStyle(3, 0xffcf44, 0.95);
    ribbon.lineBetween(-24, 270, GAME_WIDTH + 24, 244);

    // Crisp horizontal speedlines behind text
    ribbon.fillStyle(accent, 0.22);
    ribbon.fillRect(0, 152, GAME_WIDTH, 3);
    ribbon.fillStyle(0xffcf44, 0.18);
    ribbon.fillRect(0, 212, GAME_WIDTH, 2);
    ribbon.fillStyle(0xffffff, 0.12);
    ribbon.fillRect(40, 184, GAME_WIDTH - 80, 2);

    // Visual Pitch P45: bossSplashDrama (diagonal_cut)
    if (visualFlags.get('bossSplashDrama') === 'diagonal_cut') {
      ribbon.fillStyle(0x05060e, 0.96);
      ribbon.beginPath();
      ribbon.moveTo(26, 98);
      ribbon.lineTo(188, 98);
      ribbon.lineTo(156, 276);
      ribbon.lineTo(-8, 276);
      ribbon.closePath();
      ribbon.fillPath();
      ribbon.fillStyle(accent, 0.85);
      ribbon.beginPath();
      ribbon.moveTo(188, 98);
      ribbon.lineTo(198, 98);
      ribbon.lineTo(166, 276);
      ribbon.lineTo(156, 276);
      ribbon.closePath();
      ribbon.fillPath();
    }

    // 96x96 Boss Portrait locked on f3 dramatic battle-roar frame
    const portX = 104;
    const portY = 186;
    const portPlate = this.scene.add
      .rectangle(portX, portY, 106, 106, 0x090612, 0.98)
      .setStrokeStyle(3, 0xffcf44);
    const portAccentFrame = this.scene.add
      .rectangle(portX, portY, 112, 112, 0x000000, 0)
      .setStrokeStyle(2, accent, 0.9);

    let portrait: Phaser.GameObjects.Image;
    if (this.scene.textures.exists(animKey)) {
      const has4f = this.scene.textures.get(animKey).frameTotal - 1 >= 4;
      portrait = this.scene.add.image(portX, portY, animKey, has4f ? 3 : 2).setDisplaySize(96, 96);
    } else if (bDef.portraitKey && this.scene.textures.exists(bDef.portraitKey)) {
      portrait = this.scene.add.image(portX, portY, bDef.portraitKey).setDisplaySize(96, 96);
    } else {
      portrait = this.scene.add.image(portX, portY, bDef.hudKey ?? 'hud-boss_cone').setDisplaySize(96, 96);
    }

    const textGroup = this.scene.add.container(312, 184);
    const warnLbl = this.scene.add
      .bitmapText(0, -34, FONT_SMALL, 'BOSS CHALLENGER', 8)
      .setOrigin(0.5)
      .setTint(0xff4c4c);
    const safeName = displayName.toUpperCase().slice(0, 16);
    const nameSize = safeName.length > 12 ? 12 : 24;
    const nameTxt = this.scene.add
      .bitmapText(0, -4, FONT_MED, safeName, nameSize)
      .setOrigin(0.5)
      .setTint(0xffcf44);
    const epiTxt = this.scene.add
      .bitmapText(0, 24, FONT_SMALL, `"${epithet.toUpperCase().slice(0, 26)}"`, 8)
      .setOrigin(0.5)
      .setTint(0x9be2ff);
    const skipHint = this.scene.add
      .bitmapText(GAME_WIDTH - 14, GAME_HEIGHT - 16, FONT_SMALL, 'HIT/START: SKIP', 8)
      .setOrigin(1, 0.5)
      .setTint(0x9ca4c0);
    textGroup.add([warnLbl, nameTxt, epiTxt]);

    container.add([dim, ribbon, topBar, botBar, portAccentFrame, portPlate, portrait, textGroup, skipHint]);

    // Snappy diagonal slash-in animation (140ms) -> 620ms dramatic hold -> 140ms snap-out = 900ms total
    ribbon.x = -64;
    portPlate.x = portX - 54;
    portAccentFrame.x = portX - 54;
    portrait.x = portX - 54;
    textGroup.x = 376;

    this.splashTweens.push(
      this.scene.tweens.add({
        targets: ribbon,
        x: 0,
        duration: 140,
        ease: 'Cubic.easeOut'
      }),
      this.scene.tweens.add({
        targets: [portPlate, portAccentFrame, portrait],
        x: portX,
        duration: 150,
        ease: 'Back.easeOut'
      }),
      this.scene.tweens.add({
        targets: textGroup,
        x: 312,
        duration: 155,
        ease: 'Back.easeOut'
      }),
      this.scene.tweens.add({
        targets: container,
        alpha: 0,
        delay: 760,
        duration: 140,
        ease: 'Quad.easeIn'
      })
    );

    this.splashContainer = container;
    this.splashPortrait = portrait;
    this.splashPortBaseX = portX;
    this.splashPortBaseY = portY;
    this.splashRemainingMs = 900;
    this.splashElapsedMs = 0;
  }

  public onWaveStart(wave: WaveDef): void {
    if (!wave.isBossWave) return;
    const stageDef = this.cb.getStageDef();
    fmSynth.sfx('boss_warning');
    if (stageDef.bossMusic) fmSynth.playTrack(stageDef.bossMusic);
    this.cb.getCameraDirector().startIntroPan(96, 1100);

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

    if (bossSpawn && bDef) {
      const bType = bossSpawn.type;
      const epithet = this.bossTagline ?? bDef.displayName;
      if (SPLASH_BOSS_PORTRAIT_ANIM[bType]) {
        this.showBossSplashCard(bType, bossSpawn.nameOverride ?? bDef.displayName, epithet);
      }
      if (bType === 'conehead' || bType === 'sven' || bType === 'baki') {
        this.trackTimer(2900, () => {
          if (!this.cb.isStageClearOrContinue() && !this.scriptedDefeatTriggered) {
            this.cb.onBossBanter(bType);
          }
        });
      }
    }
  }

  public onArmorBreak(enemy: EnemyEntity): void {
    if (this.cb.getStageDef().id === 'w2-3' && (enemy.def.type === 'baki' || enemy.def.type === 'yujiro')) {
      this.hanmaPrimary = enemy.def.type === 'baki' ? 'yujiro' : 'baki';
      this.hanmaSwapTimerMs = 4500;
    }
  }

  public checkBossTriggers(enemy: EnemyEntity): void {
    if (enemy.def.isBoss && enemy.hp > 0 && enemy.hp <= enemy.maxHp * 0.5) {
      this.cb.getCameraDirector().triggerBossReinforcements();
    }
    if (
      this.cb.getStageDef().id === 'w2-3' &&
      enemy.def.type === 'baki' &&
      !this.yujiroEntered &&
      enemy.hp <= enemy.maxHp * 0.4
    ) {
      this.triggerYujiroJumpIn(enemy);
    }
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
    this.cb.spawnPopup('HANMA BLOOD!', baki.worldX, baki.groundY - baki.sizeProfile.popupOffsetY, 0xef4444);
    fmSynth.sfx('boss_transform');
    fmSynth.sfx('boss_warning');
    fmSynth.playTrack('yujiro_ogre');
    this.bossBanner = 'YUJIRO HANMA ENTERS!';
    this.bossTagline = BOSS_TAGLINES.yujiro;
    this.bossHudKey = ENEMY_DEFS.yujiro.hudKey;
    this.bossBannerMs = 2800;
    this.scene.cameras?.main?.flash(260, 220, 40, 40);
    this.cb.addShake(4.6, 340);
    this.cb.triggerHitZoom(1.04, 160);
    this.showBossSplashCard('yujiro', 'YUJIRO HANMA', BOSS_TAGLINES.yujiro ?? 'THE OGRE');

    const camDir = this.cb.getCameraDirector();
    const dropX = Math.min(camDir.lockMaxX - 60, camDir.lockMinX + 410);
    const yujiro = new EnemyEntity(this.scene, 'yujiro', dropX, 284, settingsStore.get().difficulty, 'YUJIRO HANMA');
    yujiro.onGroundImpact = this.cb.onGroundImpact;
    yujiro.onWallBounce = this.cb.onWallBounce;
    yujiro.onDefeatBurst = this.cb.onDefeatBurst;
    yujiro.startSkyDrop(240);
    this.cb.getEnemies().push(yujiro);
    this.cb.setLastHitEnemy(yujiro);

    this.trackTimer(2900, () => {
      if (!this.cb.isStageClearOrContinue()) this.cb.onBossBanter('yujiro');
    });
  }

  public triggerScriptedDefeat(): void {
    if (this.scriptedDefeatTriggered) return;
    this.scriptedDefeatTriggered = true;
    this.dismissBossSplashCard();
    this.scriptedDefeatDelayMs = 1250;
    this.bossBanner = 'DEFEATED?!';
    this.bossTagline = 'OVERWHELMING POWER';
    this.bossHudKey = ENEMY_DEFS.baki.hudKey;
    this.bossBannerMs = 1500;
    fmSynth.sfx('boss_transform');
    this.scene.cameras?.main?.flash(320, 239, 68, 68);
    this.cb.addShake(4.5, 380);
    const fighters = this.cb.getFighters();
    for (let i = 0; i < fighters.length; i++) {
      const f = fighters[i];
      f.hp = Math.max(1, f.hp);
      f.setState('knockdown', 1400);
      f.playAnim('knockdown', false);
    }
  }

  /**
   * Advances W2-2 scripted defeat transition & timeout.
   * Returns `true` when StageScene should short-circuit its regular update frame.
   */
  public updateScriptedDefeat(dtSec: number, dtMs: number): boolean {
    const stageDef = this.cb.getStageDef();
    const camDir = this.cb.getCameraDirector();

    if (this.scriptedDefeatDelayMs > 0) {
      this.scriptedDefeatDelayMs -= dtMs;
      const fighters = this.cb.getFighters();
      for (let i = 0; i < fighters.length; i++) {
        fighters[i].updateVisuals(
          dtSec,
          dtMs,
          stageDef.walkMinY,
          stageDef.walkMaxY,
          camDir.getMinPlayerX(),
          camDir.getMaxPlayerX()
        );
      }
      if (this.scriptedDefeatDelayMs <= 0) {
        this.scene.scene.stop('HudScene');
        transitionToScene(
          this.scene,
          'CorvidRitualScene',
          {
            defeatedFighterIds: fighters.map((f) => f.fighterId),
            stageId: stageDef.id
          },
          220
        );
      }
      return true;
    }

    if (camDir.activeWave?.isScriptedDefeatWave && !this.scriptedDefeatTriggered) {
      this.scriptedDefeatTimerMs += dtMs;
      if (this.scriptedDefeatTimerMs >= 13500) {
        this.triggerScriptedDefeat();
        return true;
      }
    }

    return false;
  }

  public onJkPhase2(enemy: EnemyEntity): void {
    fmSynth.sfx('boss_transform');
    enemy.playRoar(460);
    this.bossBanner = 'EMPRESS OF RETCON!';
    this.bossTagline = 'PHASE II - REALITY UNRAVELS';
    this.bossHudKey = enemy.def.hudKey;
    this.bossBannerMs = 2400;
    this.cb.getCombat().spawnFx('star_burst', enemy.worldX, enemy.groundY - 52, false, 0xd884ff);
    this.cb.addShake(4.2, 300);
    this.cb.triggerHitZoom(1.04, 150);

    this.trackTimer(2500, () => {
      if (!this.cb.isStageClearOrContinue()) this.cb.onBossBanter('jk');
    });
  }

  public spawnJkMeteor(x: number, groundY: number): void {
    const ring = this.scene.add
      .ellipse(Math.round(x), Math.round(groundY), 74, 26, 0xc084fc, 0.32)
      .setStrokeStyle(2, 0xff66dd)
      .setDepth(groundY - 1);
    this.meteorRings.add(ring);

    this.trackTimer(740, () => {
      this.meteorRings.delete(ring);
      if (ring.active) ring.destroy();
      // Guard against post-death meteors killing players during J.K.'s dying animation or stage clear!
      const enemies = this.cb.getEnemies();
      const jkAlive = enemies.some((e) => !e.dead && e.state !== 'dying' && e.def.role === 'boss_jk');
      if (!jkAlive || this.cb.isStageClearOrContinue()) return;
      this.cb.getCombat().spawnFx('rage_ring', x, groundY - 22, false, 0xd884ff, groundY + 12);
      fmSynth.sfx('explosion');
      this.cb.addShake(3.2, 160);
      const fighters = this.cb.getFighters();
      for (let i = 0; i < fighters.length; i++) {
        const f = fighters[i];
        if (Math.abs(f.worldX - x) <= 44 && Math.abs(f.groundY - groundY) <= 26 && f.z < 22) {
          if (f.tryJustEvade()) {
            this.cb.onJustEvade(f);
          } else if (f.takeDamage(18, f.worldX >= x ? 1 : -1, true)) {
            this.cb.onPlayerDamaged?.(f.playerIndex);
            fmSynth.sfx('hit_heavy');
            this.cb.getCombat().spawnFx('hit_heavy', f.worldX, f.groundY - 40, f.worldX < x);
          }
        }
      }
    });
  }

  public updateBannerTimer(dtMs: number): void {
    if (this.bossBannerMs > 0) {
      this.bossBannerMs -= dtMs;
      if (this.bossBannerMs <= 0) {
        this.bossBanner = null;
        this.bossTagline = undefined;
        this.bossHudKey = undefined;
      }
    }
  }

  public updateHanmaDuoCoordination(dtMs: number): void {
    if (this.cb.getStageDef().id !== 'w2-3') return;
    const enemies = this.cb.getEnemies();
    let baki: EnemyEntity | undefined;
    let yujiro: EnemyEntity | undefined;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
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
        this.cb.spawnPopup('OGRE UNLEASHED!', yujiro.worldX, yujiro.groundY - yujiro.sizeProfile.popupOffsetY, 0xef4444);
        this.scene.cameras?.main?.flash(200, 220, 30, 30);
      }
    } else if (baki) {
      baki.duoRole = 'solo';
    }
  }

  public syncCombatMusicIntensity(): void {
    if (this.cb.isStageClearOrContinue() || this.scriptedDefeatTriggered) {
      if (this.combatIntensityLevel !== 0) {
        this.combatIntensityLevel = 0;
        fmSynth.setCombatIntensity(0);
      }
      return;
    }
    const enemies = this.cb.getEnemies();
    let activeBossAlive = false;
    let bakiAlive = false;
    let jkPhase2 = false;
    let ogreUnleashed = false;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.dead || e.state === 'dying') continue;
      if (e.def.isBoss) activeBossAlive = true;
      if (e.def.type === 'baki') bakiAlive = true;
      if (e.def.role === 'boss_jk' && e.jkPhase2Triggered) jkPhase2 = true;
      if (e.def.type === 'yujiro' && e.ogreUnleashed) ogreUnleashed = true;
    }
    const bakiDefeated = this.yujiroEntered && !bakiAlive && activeBossAlive;
    const comboCount = this.cb.getComboCount();
    const desired: CombatIntensityLevel =
      comboCount >= 18 || bakiDefeated || jkPhase2 || ogreUnleashed
        ? 2
        : comboCount >= 10 || activeBossAlive
          ? 1
          : 0;
    if (desired !== this.combatIntensityLevel) {
      this.combatIntensityLevel = desired;
      fmSynth.setCombatIntensity(desired);
    }
  }

  public restoreStageMusic(): void {
    const stageDef = this.cb.getStageDef();
    if (this.yujiroEntered) {
      fmSynth.playTrack('yujiro_ogre');
    } else if (this.cb.getCameraDirector().activeWave?.isBossWave && stageDef.bossMusic) {
      fmSynth.playTrack(stageDef.bossMusic);
    } else {
      fmSynth.playTrack(stageDef.music);
    }
  }

  private clearPendingMeteors(): void {
    for (const ev of this.meteorTimers) {
      ev.remove(false);
    }
    this.meteorTimers.clear();
    for (const ring of this.meteorRings) {
      if (ring.active) ring.destroy();
    }
    this.meteorRings.clear();
  }

  public destroy(): void {
    this.dismissBossSplashCard();
    this.clearPendingMeteors();
    this.combatIntensityLevel = 0;
    fmSynth.setCombatIntensity(0);
  }
}
