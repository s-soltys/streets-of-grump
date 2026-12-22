import Phaser from 'phaser';
import { fmSynth, type CombatIntensityLevel } from '../audio/fmSynth';
import type { SfxName } from '../audio/sfx';
import {
  RaceContinueController,
  awardRaceScore,
  clamp,
  compactInPlace,
  isSparkAlive
} from '../systems/RaceModeHelpers';
import { isSceneTransitioning } from '../systems/SceneTransition';
import { settingsStore } from '../systems/SettingsStore';
import type { HudBanterPayload } from '../types/game';

const HIT_ZOOM_COOLDOWN_MS = 350;

export interface SparkParticle {
  rect: Phaser.GameObjects.Rectangle;
  vx: number;
  vy: number;
  lifeMs: number;
  maxLifeMs: number;
}

interface RaceBossState {
  active: boolean;
  defeated: boolean;
  escaped?: boolean;
  phase2Triggered: boolean;
  visual: Phaser.GameObjects.Container;
  sprite: Phaser.GameObjects.Sprite | null;
}

/** What both races do the same way: pooled hit sets, timers, shake, sparks, music level and score. */
export abstract class BaseRaceScene extends Phaser.Scene {
  protected abstract boss: RaceBossState | null;
  protected activeTimers: Phaser.Time.TimerEvent[] = [];
  protected activeTweens: Phaser.Tweens.Tween[] = [];
  protected readonly hitSetPool: Set<number>[] = [];
  protected sparks: SparkParticle[] = [];
  protected shakeTimerMs = 0;
  protected shakeDurationMs = 0;
  protected shakeIntensity = 0;
  protected hitZoomTween: Phaser.Tweens.Tween | null = null;
  protected lastHitZoomAtMs = -1000;
  protected combatIntensity: CombatIntensityLevel = 0;
  protected stageClearDelayMs = -1;
  protected readonly continueCtrl = new RaceContinueController();
  protected comboCount = 0;
  protected bossPhaseActive = false;
  protected bossDefeatShudderMs = 0;
  protected bossDefeatFlashMs = 0;
  protected bossBaseDefeatX = 0;
  protected bossBaseDefeatY = 0;

  protected abstract spawnPopup(text: string, x: number, y: number, color?: number, durationMs?: number): void;

  protected acquireHitSet(): Set<number> {
    const s = this.hitSetPool.pop();
    if (s) {
      s.clear();
      return s;
    }
    return new Set<number>();
  }

  protected releaseHitSet(s: Set<number> | null): void {
    if (s && this.hitSetPool.length < 48) {
      s.clear();
      this.hitSetPool.push(s);
    }
  }

  protected trackTimer(delayMs: number, callback: () => void): Phaser.Time.TimerEvent {
    const ev = this.time.delayedCall(delayMs, () => {
      const idx = this.activeTimers.indexOf(ev);
      if (idx >= 0) this.activeTimers.splice(idx, 1);
      if (this.scene.isActive() && !isSceneTransitioning(this)) {
        callback();
      }
    });
    this.activeTimers.push(ev);
    return ev;
  }

  protected trackTween(config: Phaser.Types.Tweens.TweenBuilderConfig): Phaser.Tweens.Tween {
    const origComplete = config.onComplete;
    const tw = this.tweens.add({
      ...config,
      onComplete: (tween, targets, ...rest: unknown[]) => {
        const idx = this.activeTweens.indexOf(tw);
        if (idx >= 0) this.activeTweens.splice(idx, 1);
        if (typeof origComplete === 'function') {
          (origComplete as (t: Phaser.Tweens.Tween, tg: unknown[], ...r: unknown[]) => void)(
            tween,
            targets,
            ...rest
          );
        }
      }
    });
    this.activeTweens.push(tw);
    return tw;
  }

  protected safeSfx(name: SfxName): void {
    fmSynth.sfx(name);
  }

  protected emitBanter(payload: HudBanterPayload | null): void {
    if (!payload) return;
    this.events.emit('hud:banter', payload);
  }

  protected awardScore(playerIndex: 0 | 1, amount: number, popupX: number, popupY: number): void {
    if (awardRaceScore(playerIndex, amount)) {
      this.safeSfx('oneup_fanfare');
      this.spawnPopup('1UP!', popupX, popupY - 14, 0x3be07e);
    }
  }

  protected setMusicIntensity(level: CombatIntensityLevel): void {
    if (this.combatIntensity !== level) {
      this.combatIntensity = level;
      fmSynth.setCombatIntensity(level);
    }
  }

  protected syncDynamicAudioIntensity(): void {
    if (this.stageClearDelayMs > 0 || this.continueCtrl.active) {
      this.setMusicIntensity(0);
      return;
    }
    const bossAlive = Boolean(this.boss && this.boss.active && !this.boss.defeated && !this.boss.escaped);
    const bossP2 = Boolean(this.boss?.phase2Triggered);
    const desired: CombatIntensityLevel =
      bossP2 || this.comboCount >= 18 ? 2 : bossAlive || this.bossPhaseActive || this.comboCount >= 10 ? 1 : 0;
    this.setMusicIntensity(desired);
  }

  protected updateSparks(dtSec: number, dtMs: number): void {
    for (let i = 0; i < this.sparks.length; i++) {
      const sp = this.sparks[i];
      sp.lifeMs -= dtMs;
      if (sp.lifeMs <= 0) {
        sp.rect.destroy();
        continue;
      }
      sp.rect.x += sp.vx * dtSec;
      sp.rect.y += sp.vy * dtSec;
      sp.rect.setAlpha(clamp(sp.lifeMs / sp.maxLifeMs, 0, 1));
    }
    compactInPlace(this.sparks, isSparkAlive);
  }

  protected addShake(intensity: number, durationMs: number): void {
    if (settingsStore.get().calmFx) return;
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimerMs = Math.max(this.shakeTimerMs, durationMs);
    this.shakeDurationMs = Math.max(this.shakeDurationMs, this.shakeTimerMs);
  }

  protected updateCameraShake(dtMs: number): void {
    const cam = this.cameras?.main;
    if (!cam) return;
    if (this.shakeTimerMs > 0) {
      this.shakeTimerMs = Math.max(0, this.shakeTimerMs - dtMs);
      const decay = this.shakeDurationMs > 0 ? this.shakeTimerMs / this.shakeDurationMs : 0;
      const eff = this.shakeIntensity * (0.25 + 0.75 * decay);
      const ox = Math.round((Math.random() * 2 - 1) * eff);
      const oy = Math.round((Math.random() * 2 - 1) * Math.min(2.4, eff * 0.7));
      cam.setScroll(ox, oy);
      if (this.shakeTimerMs <= 0) {
        this.shakeIntensity = 0;
        this.shakeDurationMs = 0;
        cam.setScroll(0, 0);
      }
    }
  }

  /** The beaten boss goes white once and trembles until the last blast. */
  protected updateBossDefeat(dtMs: number): void {
    const boss = this.boss;
    if (!boss?.defeated || this.bossDefeatShudderMs <= 0) {
      this.bossDefeatFlashMs = 0;
      return;
    }
    const white = this.bossDefeatFlashMs === 0;
    this.bossDefeatFlashMs += dtMs;
    this.bossDefeatShudderMs = Math.max(0, this.bossDefeatShudderMs - dtMs);
    const calm = settingsStore.get().calmFx;
    const tremble = () => (calm ? 0 : Math.round((Math.random() * 2 - 1) * 4));
    boss.visual.setPosition(Math.round(this.bossBaseDefeatX + tremble()), Math.round(this.bossBaseDefeatY + tremble()));
    if (!boss.sprite || calm) return;
    if (white) {
      boss.sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    } else if (this.bossDefeatFlashMs >= 130) {
      boss.sprite.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
    }
  }

  protected triggerHitZoom(scale: number, durationMs: number): void {
    const cam = this.cameras?.main;
    if (!cam || settingsStore.get().calmFx) return;
    const now = this.time.now;
    if (this.hitZoomTween || now - this.lastHitZoomAtMs < HIT_ZOOM_COOLDOWN_MS) return;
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
}
