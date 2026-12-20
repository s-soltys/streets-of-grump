import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { FONT_SMALL, GAME_WIDTH } from '../config/display';
import type { HudBanterPayload } from '../types/game';
import { featureFlags } from './FeatureFlags';
import { PortraitTalkController, resolvePortraitAnimKey } from './PortraitTalkController';

/**
 * Non-blocking In-Stage Comic Banter Overlay (v2.2 — hosted inside `HudScene`).
 *
 * Layout: Bottom-right box `x = 282..474, y = 306..356` (`192x50`), leaving a clean
 * 6px gutter right of the Bottom-Left Enemy/Boss HP panel (`x = 8..276`) and well below
 * the Combo Counter (`y = 119..149`) in both 1P and 2P modes across `StageScene`,
 * `HorizontalRaceScene`, and `VerticalRaceScene`.
 *
 * Uses shared `PortraitTalkController` for smooth 3-state vowel/syllable-aware mouth
 * envelopes (`0 -> 1 -> 2 -> 1 -> 0`), resting cleanly on `f0` (zero `f3` rage snaps!).
 */

const BOX_W = 192;
const BOX_H = 50;
const TARGET_X = 282 + BOX_W / 2; // 378 (spans 282..474)
const TARGET_Y = 306 + BOX_H / 2; // 331 (spans 306..356)
const HIDDEN_X = GAME_WIDTH + BOX_W / 2 + 12;

const NORMAL_THROTTLE_MS = 6500;
const PRIORITY_THROTTLE_MS = 2500;
const DEFAULT_DURATION_MS = 2800;

export class BanterOverlay {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  private readonly bg: Phaser.GameObjects.Rectangle;
  private readonly portBorder: Phaser.GameObjects.Rectangle;
  private readonly portrait: Phaser.GameObjects.Image;
  private readonly speakerText: Phaser.GameObjects.BitmapText;
  private readonly bodyText: Phaser.GameObjects.BitmapText;
  private readonly portraitTalk = new PortraitTalkController();

  private activeTween: Phaser.Tweens.Tween | null = null;
  private hideTimer: Phaser.Time.TimerEvent | null = null;
  private lastShownAtMs = -99999;
  private lastShownWasPriority = false;
  private activePayload: HudBanterPayload | null = null;
  private activeAnimKey: string | null = null;
  private activeText = '';
  private bossBannerBlocking = false;
  private dimmed = false;
  private visibleActive = false;
  private readonly unsubFlag: () => void;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.container = scene.add.container(HIDDEN_X, TARGET_Y).setVisible(false).setDepth(24);

    this.bg = scene.add
      .rectangle(0, 0, BOX_W, BOX_H, 0x070914, 0.92)
      .setStrokeStyle(1, 0x48e0f0);
    this.portBorder = scene.add
      .rectangle(-BOX_W / 2 + 20, 0, 34, 34, 0x0d1020)
      .setStrokeStyle(1, 0xf5b942);
    this.portrait = scene.add
      .image(-BOX_W / 2 + 20, 0, 'portrait-danny')
      .setDisplaySize(32, 32);

    this.speakerText = scene.add
      .bitmapText(-BOX_W / 2 + 41, -21, FONT_SMALL, 'DANNY', 8)
      .setOrigin(0, 0)
      .setTint(0xffcf44);
    this.bodyText = scene.add
      .bitmapText(-BOX_W / 2 + 41, -10, FONT_SMALL, '', 8)
      .setOrigin(0, 0)
      .setMaxWidth(146)
      .setTint(0xf2f4fa);

    this.container.add([this.bg, this.portBorder, this.portrait, this.speakerText, this.bodyText]);

    this.scene.events.on(Phaser.Scenes.Events.UPDATE, this.onSceneUpdate, this);
    this.unsubFlag = featureFlags.subscribeKey('inStageBanter', (enabled) => {
      if (!enabled) this.hideImmediately();
    });
  }

  public setBossBannerActive(active: boolean): void {
    this.bossBannerBlocking = active;
    if (active && this.visibleActive) {
      this.hideImmediately();
    }
  }

  public setDimmed(dim: boolean): void {
    if (this.dimmed === dim) return;
    this.dimmed = dim;
    if (this.visibleActive && this.container.active) {
      this.container.setAlpha(dim ? 0.42 : 1);
    }
  }

  public show(payload: HudBanterPayload): boolean {
    if (!featureFlags.isEnabled('inStageBanter')) return false;
    if (this.bossBannerBlocking) return false;
    if (!this.scene.sys || !this.scene.scene?.isActive()) return false;

    const now = this.scene.time.now;
    const interruptsNormal = Boolean(payload.priority && !this.lastShownWasPriority);
    const minGap = payload.priority ? PRIORITY_THROTTLE_MS : NORMAL_THROTTLE_MS;
    if (!interruptsNormal && now - this.lastShownAtMs < minGap) return false;

    this.lastShownAtMs = now;
    this.lastShownWasPriority = Boolean(payload.priority);
    this.activePayload = payload;
    this.clearTimers();

    const clippedText = payload.text.slice(0, 48);
    this.activeText = clippedText;
    this.bg.setStrokeStyle(1, payload.accentColor);
    this.portBorder.setStrokeStyle(1, payload.accentColor);
    this.speakerText.setText(payload.speaker.slice(0, 16)).setTint(payload.accentColor);
    this.bodyText.setText(clippedText);

    const animKey = resolvePortraitAnimKey(this.scene, payload.portraitKey);
    this.activeAnimKey = animKey;
    // Calm 0->1->2->1->0 speech envelope resting cleanly on f0 (never snaps to f3 rage!)
    this.portraitTalk.startLine(payload.portraitKey, clippedText, 0);

    if (animKey) {
      this.portrait.setTexture(animKey, 0).setDisplaySize(32, 32);
    } else if (this.scene.textures.exists(payload.portraitKey)) {
      this.portrait.setTexture(payload.portraitKey).setDisplaySize(32, 32);
    }

    this.visibleActive = true;
    this.container.setVisible(true);
    this.container.setPosition(HIDDEN_X, TARGET_Y);
    this.container.setAlpha(this.dimmed ? 0.42 : 1);

    const sfxFn = fmSynth.sfx as (name: string) => void;
    sfxFn.call(fmSynth, 'banter_pop');

    this.activeTween = this.scene.tweens.add({
      targets: this.container,
      x: TARGET_X,
      duration: 160,
      ease: 'Quad.easeOut'
    });

    const holdMs = Math.max(1200, payload.durationMs ?? DEFAULT_DURATION_MS);
    this.hideTimer = this.scene.time.delayedCall(160 + holdMs, () => {
      this.hideTimer = null;
      this.slideOut();
    });
    return true;
  }

  private onSceneUpdate(_time: number, delta: number): void {
    if (!this.visibleActive || !this.portrait.active || !this.activePayload) return;

    const animKey = this.activeAnimKey;
    if (animKey && featureFlags.isEnabled('animatedPortraits') && this.scene.textures.exists(animKey)) {
      const frame = this.portraitTalk.updateTimed(Math.min(delta, 50), this.activeText);
      if (this.portrait.texture.key !== animKey || Number(this.portrait.frame.name) !== frame) {
        this.portrait.setTexture(animKey, frame).setDisplaySize(32, 32);
      }
    } else if (
      this.scene.textures.exists(this.activePayload.portraitKey) &&
      this.portrait.texture.key !== this.activePayload.portraitKey
    ) {
      this.portrait.setTexture(this.activePayload.portraitKey).setDisplaySize(32, 32);
    }
  }

  private slideOut(): void {
    if (!this.visibleActive || !this.container.active) return;
    if (this.activeTween) {
      this.activeTween.stop();
      this.activeTween = null;
    }
    this.activeTween = this.scene.tweens.add({
      targets: this.container,
      x: HIDDEN_X,
      duration: 180,
      ease: 'Quad.easeIn',
      onComplete: () => {
        this.activeTween = null;
        this.visibleActive = false;
        this.activePayload = null;
        this.activeAnimKey = null;
        this.activeText = '';
        if (this.container.active) this.container.setVisible(false);
      }
    });
  }

  private clearTimers(): void {
    if (this.activeTween) {
      this.activeTween.stop();
      this.activeTween = null;
    }
    if (this.hideTimer) {
      this.hideTimer.remove(false);
      this.hideTimer = null;
    }
  }

  public hideImmediately(): void {
    this.clearTimers();
    this.visibleActive = false;
    this.activePayload = null;
    this.activeAnimKey = null;
    this.activeText = '';
    if (this.container.active) {
      this.container.setVisible(false).setPosition(HIDDEN_X, TARGET_Y);
    }
  }

  public getActivePayload(): HudBanterPayload | null {
    return this.activePayload;
  }

  public destroy(): void {
    this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.onSceneUpdate, this);
    this.unsubFlag();
    this.clearTimers();
    this.activePayload = null;
    this.activeAnimKey = null;
    this.activeText = '';
    if (this.container.active) {
      this.container.destroy();
    }
  }
}
