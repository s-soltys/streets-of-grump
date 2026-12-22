import Phaser from 'phaser';
import { fmSynth, type CombatIntensityLevel } from '../audio/fmSynth';
import { CENTER_X } from '../config/display';
import { getBossEntrance } from '../data/bossEntrances';
import { ENEMY_DEFS } from '../data/enemies';
import { EnemyEntity } from '../entities/Enemy';
import type { FighterEntity } from '../entities/Fighter';
import type { EnemyType, StageDef, WaveDef } from '../types/game';
import { BossEntrance } from './BossEntrance';
import type { CameraDirector } from './CameraDirector';
import type { CombatSystem } from './CombatSystem';
import { settingsStore } from './SettingsStore';
import { transitionToScene } from './SceneTransition';
import { flashCamera } from './CameraEffects';

/**
 * Modular Boss Choreography, Duo Coordination, Entrances & Dynamic Intensity Director (v3.0).
 *
 * Extracted from StageScene.ts so brawler boss events (Hanma Duo coordination & Yujiro
 * sky-drop, the scripted defeat against Baki -> CorvidRitualScene, Rowling's mutation & Retcon
 * Meteors, walk-on boss entrances, and dynamic music intensity)
 * remain isolated and reusable by future `RoamingBossScene` templates.
 */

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

  private entrance: BossEntrance | null = null;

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
    this.cancelEntrance();
    this.clearPendingMeteors();
  }

  public isEntranceActive(): boolean {
    return this.entrance !== null;
  }

  /** Advances the entrance. Returns true while StageScene should hold combat. */
  public updateEntrance(dtSec: number, dtMs: number, skipPressed: boolean): boolean {
    if (!this.entrance) return false;
    if (this.entrance.update(dtSec, dtMs, skipPressed)) return true;
    this.entrance = null;
    this.bossBannerMs = 0;
    this.bossBanner = null;
    this.cb.spawnPopup('FIGHT!', this.cb.getCameraDirector().scrollX + CENTER_X, 176, 0xffcf44);
    return false;
  }

  public cancelEntrance(): void {
    this.entrance?.destroy();
    this.entrance = null;
  }

  private startEntrance(type: EnemyType): boolean {
    const def = getBossEntrance(type, this.cb.getStageDef().id);
    if (!def) return false;
    this.cancelEntrance();
    const camDir = this.cb.getCameraDirector();
    const findBoss = (): EnemyEntity | undefined => this.cb.getEnemies().find((e) => e.def.type === type && !e.isUntouchable());
    // A boss that is already in the arena talks from where it stands.
    const present = findBoss();
    this.entrance = new BossEntrance(this.scene, def, {
      getBoss: findBoss,
      getPartner: () => this.cb.getEnemies().find((e) => e.def.type === def.partner && !e.isUntouchable()),
      getMarkX: () => {
        if (ENEMY_DEFS[type].rooted) return camDir.lockMaxX - 88;
        if (present) return present.worldX;
        const heroX = Math.max(...this.cb.getFighters().map((f) => f.worldX));
        return Math.min(Math.max(camDir.scrollX + 350, heroX + 120), camDir.scrollX + 420, camDir.lockMaxX - 60);
      },
      getBounds: () => {
        const stage = this.cb.getStageDef();
        return [stage.walkMinY, stage.walkMaxY, camDir.lockMinX, camDir.lockMaxX + 80];
      },
      onRise: () => {
        this.cb.addShake(1.8, 90);
        fmSynth.sfx('colossus_stomp');
      },
      onName: (d) => {
        this.bossBanner = d.name;
        this.bossTagline = d.epithet;
        this.bossHudKey = ENEMY_DEFS[type].hudKey;
        this.bossBannerMs = 4000;
      }
    });
    return true;
  }

  public onWaveStart(wave: WaveDef): void {
    if (!wave.isBossWave) return;
    const stageDef = this.cb.getStageDef();
    if (stageDef.bossMusic) fmSynth.playTrack(stageDef.bossMusic);
    const bossSpawn = wave.spawns.find((s) => ENEMY_DEFS[s.type]?.isBoss);
    if (bossSpawn) this.startEntrance(bossSpawn.type);
  }

  /** The fight Baki's father walks into. */
  private isFamilyMeeting(): boolean {
    return Boolean(this.cb.getCameraDirector().activeWave?.dadArrives);
  }

  public onArmorBreak(enemy: EnemyEntity): void {
    if (this.isFamilyMeeting() && (enemy.def.type === 'baki' || enemy.def.type === 'yujiro')) {
      this.hanmaPrimary = enemy.def.type === 'baki' ? 'yujiro' : 'baki';
      this.hanmaSwapTimerMs = 4500;
    }
  }

  public checkBossTriggers(enemy: EnemyEntity): void {
    if (enemy.def.isBoss && enemy.hp > 0 && enemy.hp <= enemy.maxHp * 0.5) {
      this.cb.getCameraDirector().triggerBossReinforcements();
    }
    if (
      this.isFamilyMeeting() &&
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
    fmSynth.playTrack('yujiro_ogre');
    this.cb.addShake(4.6, 340);

    const camDir = this.cb.getCameraDirector();
    const dropX = Math.min(camDir.lockMaxX - 60, camDir.lockMinX + 410);
    const yujiro = new EnemyEntity(this.scene, 'yujiro', dropX, 284, settingsStore.get().difficulty, 'YUJIRO HANMA');
    yujiro.onGroundImpact = this.cb.onGroundImpact;
    yujiro.onWallBounce = this.cb.onWallBounce;
    yujiro.onDefeatBurst = this.cb.onDefeatBurst;
    yujiro.startSkyDrop(240);
    this.cb.getEnemies().push(yujiro);
    this.cb.setLastHitEnemy(yujiro);

    // Let him land first, then talk.
    this.trackTimer(900, () => {
      if (!this.cb.isStageClearOrContinue()) this.startEntrance('yujiro');
    });
  }

  public triggerScriptedDefeat(): void {
    if (this.scriptedDefeatTriggered) return;
    this.scriptedDefeatTriggered = true;
    this.cancelEntrance();
    this.scriptedDefeatDelayMs = 2200;
    this.bossBanner = 'DEFEATED?!';
    this.bossTagline = 'OVERWHELMING POWER';
    this.bossHudKey = ENEMY_DEFS.baki.hudKey;
    this.bossBannerMs = 2400;
    fmSynth.sfx('boss_transform');
    flashCamera(this.scene, 320, 239, 68, 68);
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
   * Advances the scripted defeat transition & timeout.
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

    if (camDir.activeWave?.isScriptedDefeatWave && !this.scriptedDefeatTriggered && !this.isEntranceActive()) {
      this.scriptedDefeatTimerMs += dtMs;
      if (this.scriptedDefeatTimerMs >= 13500) {
        this.triggerScriptedDefeat();
        return true;
      }
    }

    return false;
  }

  /** The boss is down but the street goes on. The ship does not take it well. */
  public onBossWaveCleared(): void {
    this.cb.onBossBanter('escape');
    for (const delay of [700, 1900, 3100, 4300]) {
      this.trackTimer(delay, () => {
        if (this.entrance || this.cb.isStageClearOrContinue()) return;
        this.cb.addShake(1.6, 320);
        fmSynth.sfx('colossus_stomp');
      });
    }
  }

  /** First form beaten: the next one is born on the same spot, with its own full health bar. */
  public onNextForm(enemy: EnemyEntity): void {
    const nextForm = enemy.def.nextForm;
    if (!nextForm) return;
    const next = new EnemyEntity(this.scene, nextForm, enemy.worldX, enemy.groundY, enemy.difficulty);
    next.facing = enemy.facing;
    next.onGroundImpact = enemy.onGroundImpact;
    next.onWallBounce = enemy.onWallBounce;
    next.onDefeatBurst = enemy.onDefeatBurst;
    const mutates = nextForm === 'jk_beast';
    if (mutates) {
      next.onMutationBeat = (e, beat) => this.onMutationBeat(e, beat);
      next.startMutation();
    } else {
      next.playRoar(900);
    }
    this.cb.getEnemies().push(next);
    this.cb.setLastHitEnemy(next);
    enemy.dead = true;
    enemy.destroy();

    if (mutates) fmSynth.playTrack('colossus_arena');
    fmSynth.sfx('boss_transform');
    this.cb.onBossBanter(mutates ? 'jk_mutate' : nextForm);
    this.cb.addShake(2.4, 260);
    // Clear the floor around her without costing any health.
    for (const f of this.cb.getFighters()) {
      if (Math.abs(f.worldX - next.worldX) < 130) f.takeDamage(0, f.worldX >= next.worldX ? 1 : -1, true);
    }
  }

  private onMutationBeat(enemy: EnemyEntity, beat: number): void {
    const top = enemy.groundY - 40 - beat * 11;
    this.cb.getCombat().spawnImpactSparks(enemy.worldX, top, beat % 2 === 0 ? 1 : -1, beat % 2 === 0 ? 0xd884ff : 0xf0a0b8, 4 + beat, true);
    this.cb.addShake(1 + beat * 0.3, 130);
    fmSynth.sfx(beat >= 7 ? 'colossus_stomp' : 'hit_heavy');
    if (beat < 10) return;
    this.bossBanner = 'ROWLING UNCUT';
    this.bossTagline = 'NOW WITH MORE HEADS';
    this.bossHudKey = enemy.def.hudKey;
    this.bossBannerMs = 2400;
    this.trackTimer(1700, () => {
      if (!this.cb.isStageClearOrContinue()) this.cb.onBossBanter('jk_beast');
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
      const casterAlive = enemies.some((e) => !e.dead && e.state !== 'dying' && e.def.role === 'boss_beast');
      if (!casterAlive || this.cb.isStageClearOrContinue()) return;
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
    if (!this.isFamilyMeeting()) return;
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
        yujiro.unleash();
        fmSynth.sfx('boss_transform');
        yujiro.playRoar(480);
        this.cb.spawnPopup('OGRE UNLEASHED!', yujiro.worldX, yujiro.groundY - yujiro.sizeProfile.popupOffsetY, 0xef4444);
        flashCamera(this.scene, 200, 220, 30, 30);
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
    let beastAlive = false;
    let ogreUnleashed = false;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.dead || e.state === 'dying') continue;
      if (e.def.isBoss) activeBossAlive = true;
      if (e.def.type === 'baki') bakiAlive = true;
      if (e.def.role === 'boss_beast') beastAlive = true;
      if (e.def.type === 'yujiro' && e.ogreUnleashed) ogreUnleashed = true;
    }
    const bakiDefeated = this.yujiroEntered && !bakiAlive && activeBossAlive;
    const comboCount = this.cb.getComboCount();
    const desired: CombatIntensityLevel =
      comboCount >= 18 || bakiDefeated || beastAlive || ogreUnleashed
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
    } else if (this.cb.getEnemies().some((e) => e.def.type === 'jk_beast')) {
      fmSynth.playTrack('colossus_arena');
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
    this.cancelEntrance();
    this.clearPendingMeteors();
    this.combatIntensityLevel = 0;
    fmSynth.setCombatIntensity(0);
  }
}
