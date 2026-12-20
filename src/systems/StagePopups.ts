import type Phaser from 'phaser';
import { FONT_SMALL, STAGE_DEPTHS } from '../config/display';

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

    const t = this.scene.add
      .bitmapText(px, py, FONT_SMALL, text, 8)
      .setOrigin(0.5)
      .setTint(color)
      .setDepth(STAGE_DEPTHS.POPUP);
    this.scene.tweens.add({ targets: t, y: Math.round(py - 26), alpha: 0, duration: 640, onComplete: () => t.destroy() });
  }
}
