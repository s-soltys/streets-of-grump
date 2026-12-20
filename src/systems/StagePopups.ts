import type Phaser from 'phaser';
import { FONT_SMALL, STAGE_DEPTHS } from '../config/display';
import { visualFlags } from './VisualFlags';

export class StagePopups {
  private readonly recentPopups: Array<{ x: number; y: number; atMs: number }> = [];

  constructor(private readonly scene: Phaser.Scene) {}

  /** Spatial popup stagger prevents simultaneous labels from stacking on identical pixels (#163 Sec 3A #1). */
  public show(text: string, x: number, y: number, color: number): void {
    const now = this.scene.time.now;
    let py = Math.round(y);
    const px = Math.round(x);
    for (let pass = 0; pass < 3; pass++) {
      let overlap = false;
      for (let i = 0; i < this.recentPopups.length; i++) {
        const rp = this.recentPopups[i];
        if (now - rp.atMs <= 140 && Math.abs(rp.x - px) <= 34 && Math.abs(rp.y - py) <= 18) {
          overlap = true;
          break;
        }
      }
      if (!overlap) break;
      py -= 12;
    }
    this.recentPopups.push({ x: px, y: py, atMs: now });
    if (this.recentPopups.length > 10) this.recentPopups.shift();

    const mode = visualFlags.get('popupBackdrop');
    if (mode === 'off') {
      const t = this.scene.add
        .bitmapText(px, py, FONT_SMALL, text, 8)
        .setOrigin(0.5)
        .setTint(color)
        .setDepth(STAGE_DEPTHS.POPUP);
      this.scene.tweens.add({ targets: t, y: Math.round(py - 26), alpha: 0, duration: 640, onComplete: () => t.destroy() });
      return;
    }

    const container = this.scene.add.container(px, py).setDepth(STAGE_DEPTHS.POPUP);
    if (mode === 'arcade_pill') {
      const pillW = Math.max(38, text.length * 8 + 10);
      const pill = this.scene.add
        .rectangle(0, 0, pillW, 13, 0x070914, 0.86)
        .setStrokeStyle(1, color, 0.85);
      const accent = this.scene.add.rectangle(Math.round(-pillW / 2 + 2), 0, 2, 11, color, 0.95);
      const shadow = this.scene.add.bitmapText(1, 1, FONT_SMALL, text, 8).setOrigin(0.5).setTint(0x05060e).setAlpha(0.9);
      const fg = this.scene.add.bitmapText(0, 0, FONT_SMALL, text, 8).setOrigin(0.5).setTint(color);
      container.add([pill, accent, shadow, fg]);
      container.setScale(1.18);
      this.scene.tweens.add({
        targets: container,
        scaleX: 1,
        scaleY: 1,
        duration: 110,
        ease: 'Back.easeOut'
      });
      this.scene.tweens.add({
        targets: container,
        y: Math.round(py - 26),
        alpha: 0,
        duration: 680,
        ease: 'Quad.easeOut',
        onComplete: () => container.destroy()
      });
      return;
    }

    // shadow_pop variant
    const shadow = this.scene.add.bitmapText(1, 1, FONT_SMALL, text, 8).setOrigin(0.5).setTint(0x05060e).setAlpha(0.92);
    const fg = this.scene.add.bitmapText(0, 0, FONT_SMALL, text, 8).setOrigin(0.5).setTint(color);
    container.add([shadow, fg]);
    container.setScale(1.28);
    this.scene.tweens.add({
      targets: container,
      scaleX: 1,
      scaleY: 1,
      duration: 110,
      ease: 'Back.easeOut'
    });
    this.scene.tweens.add({
      targets: container,
      y: Math.round(py - 28),
      alpha: 0,
      duration: 660,
      ease: 'Quad.easeOut',
      onComplete: () => container.destroy()
    });
  }
}
