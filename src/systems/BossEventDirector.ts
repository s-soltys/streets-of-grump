import Phaser from 'phaser';
import { fmSynth, type CombatIntensityLevel } from '../audio/fmSynth';
import { ENEMY_DEFS } from '../data/enemies';
import { EnemyEntity } from '../entities/Enemy';
import type { FighterEntity } from '../entities/Fighter';
import type { EnemyType, StageDef, WaveDef } from '../types/game';
import type { CameraDirector } from './CameraDirector';
import type { CombatSystem } from './CombatSystem';
import { settingsStore, transitionToScene } from './SettingsStore';

/**
 * Modular Boss Choreography, Duo Coordination & Dynamic Intensity Director (v2.0).
 *
 * Extracted from StageScene.ts so brawler boss events (Hanma Duo coordination & Yujiro
 * sky-drop, W2-2 Baki scripted defeat -> CorvidRitualScene, J.K. Scowling Phase 2 &
 * Retcon Meteors, and dynamic music intensity) remain isolated and reusable by future
 * `RoamingBossScene` templates.
 */

export const BOSS_TAGLINES: Partial<Record<EnemyType, string>> = {
  jock: 'BARRAS BRAWLER',
  conehead: 'DUKE OF THE CLYDE',
  sven: 'GUARDIAN OF THE DOOR',
  baki: 'THE GRAPPLER',
  yujiro: 'THE OGRE',
  jk: 'EMPRESS OF RETCON'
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
    this.clearPendingMeteors();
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

    if (bossSpawn) {
      const bType = bossSpawn.type;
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
    this.cb.triggerHitZoom(1.045, 160);

    const camDir = this.cb.getCameraDirector();
    const dropX = Math.min(camDir.lockMaxX - 60, camDir.lockMinX + 410);
    const yujiro = new EnemyEntity(this.scene, 'yujiro', dropX, 284, settingsStore.get().difficulty, 'YUJIRO HANMA');
    yujiro.onGroundImpact = this.cb.onGroundImpact;
    yujiro.onWallBounce = this.cb.onWallBounce;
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
    this.clearPendingMeteors();
    this.combatIntensityLevel = 0;
    fmSynth.setCombatIntensity(0);
  }
}
