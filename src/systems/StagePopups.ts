import type Phaser from 'phaser';
import { FONT_SMALL, STAGE_DEPTHS } from '../config/display';

export class StagePopups {
  private readonly recentPopups: Array<{ x: number; y: number; atMs: number }> = [];

  constructor(private readonly scene: Phaser.Scene) {}

  /** Spatial popup stagger prevents simultaneous labels from stacking on identical pixels (#163 Sec 3A #1). */
  public show(text: string, x: number, y: number, color: number, durationMs = 660): void {
    const now = this.scene.time.now;
    let py = Math.round(y);
    // A long line near the edge moves inwards, so nobody's joke gets cut off.
    const { scrollX, width } = this.scene.cameras.main;
    const inset = Math.min(text.length * 5.2 + 4, width / 2); // it pops in 1.28 times larger
    const onScreen = x >= scrollX && x <= scrollX + width;
    const px = Math.round(onScreen ? Math.min(Math.max(x, scrollX + inset), scrollX + width - inset) : x);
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

    const container = this.scene.add.container(px, py).setDepth(STAGE_DEPTHS.POPUP);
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
      duration: durationMs,
      ease: durationMs > 660 ? 'Quad.easeIn' : 'Quad.easeOut',
      onComplete: () => container.destroy()
    });
  }
}
