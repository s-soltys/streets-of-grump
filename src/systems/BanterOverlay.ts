import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { FONT_SMALL, GAME_WIDTH } from '../config/display';
import type { HudBanterPayload } from '../types/game';
import { featureFlags } from './FeatureFlags';

/**
 * Non-blocking In-Stage Comic Banter Overlay (v2.0 — hosted inside `HudScene`).
 *
 * Layout: Bottom-right box `x = 282..474, y = 306..356` (`192x50`), leaving a clean
 * 6px gutter right of the Bottom-Left Enemy/Boss HP panel (`x = 8..276`) and well below
 * the Combo Counter (`y = 119..149`) in both 1P and 2P modes across `StageScene`,
 * `HorizontalRaceScene`, and `VerticalRaceScene`.
 *
 * Follows the v2.0 Portrait Anti-Fidget Standard: calm syllable cadence (185ms dwell,
 * zero per-letter strobe, zero vertical bounce on animated strips).
 */

const BOX_W = 192;
const BOX_H = 50;
const TARGET_X = 282 + BOX_W / 2; // 378 (spans 282..474)
const TARGET_Y = 306 + BOX_H / 2; // 331 (spans 306..356)
const HIDDEN_X = GAME_WIDTH + BOX_W / 2 + 12;

const PORTRAIT_ANIM_MAP: Readonly<Record<string, string>> = {
  'portrait-danny': 'portrait-danny-anim',
  'portrait-brian': 'portrait-brian-anim',
  'portrait-arin': 'portrait-arin-anim',
  'portrait-boss_cone': 'portrait-boss-conehead-anim',
  'portrait-boss_sven': 'portrait-boss-sven-anim',
  'portrait-boss_baki': 'portrait-boss-baki-anim',
  'portrait-boss_yujiro': 'portrait-boss-yujiro-anim',
  'portrait-jk': 'portrait-boss-jk-anim',
  'portrait-corvid_elder': 'portrait-corvid-elder-anim'
};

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

  private activeTween: Phaser.Tweens.Tween | null = null;
  private hideTimer: Phaser.Time.TimerEvent | null = null;
  private cadenceTimer: Phaser.Time.TimerEvent | null = null;
  private lastShownAtMs = -99999;
  private lastShownWasPriority = false;
  private activePayload: HudBanterPayload | null = null;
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

    this.bg.setStrokeStyle(1, payload.accentColor);
    this.portBorder.setStrokeStyle(1, payload.accentColor);
    this.speakerText.setText(payload.speaker.slice(0, 16)).setTint(payload.accentColor);
    this.bodyText.setText(payload.text.slice(0, 48));

    const animKey = this.resolveAnimKey(payload.portraitKey);
    const isSilent = payload.text.trimStart().startsWith('...');
    const restFrame: 0 | 2 = payload.mood === 2 && !isSilent ? 2 : 0;

    if (animKey) {
      // Calm syllable-paced talk burst (3 beats @ 190ms, then calm rest — zero rapid strobing!)
      const startFrame = isSilent ? restFrame : 1;
      this.portrait.setTexture(animKey, startFrame).setDisplaySize(32, 32);
      if (!isSilent) {
        let step = 0;
        const seq: Array<0 | 1 | 2> = [0, 1, restFrame];
        this.cadenceTimer = this.scene.time.addEvent({
          delay: 190,
          repeat: seq.length - 1,
          callback: () => {
            if (!this.portrait.active || !this.visibleActive) return;
            const f = seq[Math.min(step++, seq.length - 1)];
            if (featureFlags.isEnabled('animatedPortraits') && this.scene.textures.exists(animKey)) {
              this.portrait.setTexture(animKey, f).setDisplaySize(32, 32);
            }
          }
        });
      }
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

  private resolveAnimKey(portraitKey: string): string | null {
    if (!featureFlags.isEnabled('animatedPortraits')) return null;
    const mapped = PORTRAIT_ANIM_MAP[portraitKey] ?? `${portraitKey}-anim`;
    return this.scene.textures.exists(mapped) ? mapped : null;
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
    if (this.cadenceTimer) {
      this.cadenceTimer.remove(false);
      this.cadenceTimer = null;
    }
  }

  public hideImmediately(): void {
    this.clearTimers();
    this.visibleActive = false;
    this.activePayload = null;
    if (this.container.active) {
      this.container.setVisible(false).setPosition(HIDDEN_X, TARGET_Y);
    }
  }

  public getActivePayload(): HudBanterPayload | null {
    return this.activePayload;
  }

  public destroy(): void {
    this.unsubFlag();
    this.clearTimers();
    this.activePayload = null;
    if (this.container.active) {
      this.container.destroy();
    }
  }
}
