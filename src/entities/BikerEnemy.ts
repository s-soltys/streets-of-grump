import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import type { BikerKind, EnemyType } from '../types/game';

export class BikerEnemy {
  public readonly scene: Phaser.Scene;
  public readonly kind: BikerKind;
  public readonly dismountType: EnemyType;
  public readonly sprite: Phaser.GameObjects.Sprite;
  public readonly shadow: Phaser.GameObjects.Ellipse;
  public readonly warningText: Phaser.GameObjects.BitmapText;

  public worldX: number;
  public groundY: number;
  public dir: 1 | -1;
  public speed = 212;
  public state: 'warn' | 'charge' | 'empty_skid' | 'done' = 'warn';
  public timerMs = 680;
  public hitPlayerSet = new Set<object>();
  public dead = false;
  private puffAccum = 0;

  constructor(
    scene: Phaser.Scene,
    kind: BikerKind,
    side: 'left' | 'right',
    lockMinX: number,
    lockMaxX: number,
    groundY: number,
    dismountType: EnemyType
  ) {
    this.scene = scene;
    this.kind = kind;
    this.dismountType = dismountType;
    this.dir = side === 'left' ? 1 : -1;
    this.groundY = groundY;
    this.worldX = side === 'left' ? lockMinX - 42 : lockMaxX + 42;

    const tex = `biker-${kind}`;
    this.shadow = scene.add.ellipse(Math.round(this.worldX), Math.round(groundY + 1), 46, 8, 0x05050a, 0.52);
    this.shadow.setDepth(groundY - 1);

    this.sprite = scene.add.sprite(Math.round(this.worldX), Math.round(groundY), tex, 0);
    this.sprite.setOrigin(0.5, 76 / 80);
    this.sprite.setFlipX(this.dir === -1);
    this.sprite.setDepth(groundY);
    this.sprite.setVisible(false);

    // Incoming lane warning signifier!
    const warnScreenX = side === 'left' ? 22 : 298;
    this.warningText = scene.add
      .bitmapText(warnScreenX, Math.round(groundY - 18), 'arcade', side === 'left' ? '!>' : '<!', 16)
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setTint(0xff4444)
      .setDepth(290);

    fmSynth.sfx('bike_rev');
  }

  public knockedOffRider(): boolean {
    if (this.state !== 'charge') return false;
    this.state = 'empty_skid';
    this.timerMs = 950;
    this.sprite.stop();
    this.sprite.setFrame(3); // empty riderless skidding bike / scooter / war-boar!
    return true;
  }

  public update(dtSec: number, dtMs: number, lockMinX: number, lockMaxX: number, onDust: (x: number, y: number) => void): void {
    if (this.dead) return;

    if (this.state === 'warn') {
      this.timerMs -= dtMs;
      this.warningText.setTint(Math.floor(this.timerMs / 80) % 2 === 0 ? 0xff4444 : 0xffcf44);
      if (this.timerMs <= 0) {
        this.warningText.destroy();
        this.sprite.setVisible(true);
        const animKey = `biker-${this.kind}:ride`;
        if (this.scene.anims.exists(animKey)) this.sprite.play(animKey);
        this.state = 'charge';
      }
      return;
    }

    this.worldX += this.dir * (this.state === 'empty_skid' ? this.speed * 1.15 : this.speed) * dtSec;
    this.puffAccum += dtMs;
    if (this.puffAccum >= 95) {
      this.puffAccum = 0;
      onDust(this.worldX - this.dir * 26, this.groundY - 4);
    }

    if (this.state === 'empty_skid') {
      this.timerMs -= dtMs;
      this.sprite.setAlpha(Math.floor(this.timerMs / 50) % 2 === 0 ? 0.55 : 1);
    }

    this.shadow.setPosition(Math.round(this.worldX), Math.round(this.groundY + 1));
    this.sprite.setPosition(Math.round(this.worldX), Math.round(this.groundY));
    this.sprite.setDepth(this.groundY);

    if (this.worldX < lockMinX - 88 || this.worldX > lockMaxX + 88 || (this.state === 'empty_skid' && this.timerMs <= 0)) {
      this.dead = true;
      this.destroy();
    }
  }

  public destroy(): void {
    this.sprite.destroy();
    this.shadow.destroy();
    if (this.warningText.active) this.warningText.destroy();
  }
}
