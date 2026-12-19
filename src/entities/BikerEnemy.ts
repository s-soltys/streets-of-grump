import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { FONT_SMALL, GAME_WIDTH, STAGE_DEPTHS } from '../config/display';
import { BIKER_FRAMES, BIKER_SHEET } from '../data/spriteFrames';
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
  public speed = 310;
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
    this.worldX = side === 'left' ? lockMinX - 64 : lockMaxX + 64;

    const tex = `biker-${kind}`;
    this.shadow = scene.add.ellipse(Math.round(this.worldX), Math.round(groundY + 2), 68, 13, 0x05050a, 0.52);
    this.shadow.setDepth(groundY - 1);

    this.sprite = scene.add.sprite(Math.round(this.worldX), Math.round(groundY), tex, BIKER_FRAMES.ride[0]);
    this.sprite.setOrigin(0.5, BIKER_SHEET.footAnchorY / BIKER_SHEET.frameHeight);
    this.sprite.setFlipX(this.dir === -1);
    this.sprite.setDepth(groundY);
    this.sprite.setVisible(false);

    // Incoming lane warning signifier (480x360 safe margins)
    const warnScreenX = side === 'left' ? 32 : GAME_WIDTH - 32;
    this.warningText = scene.add
      .bitmapText(warnScreenX, Math.round(groundY - 26), FONT_SMALL, side === 'left' ? '!>' : '<!', 16)
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setTint(0xff4444)
      .setDepth(STAGE_DEPTHS.BANNER);

    fmSynth.sfx('bike_rev');
  }

  public knockedOffRider(): boolean {
    if (this.state !== 'charge') return false;
    this.state = 'empty_skid';
    this.timerMs = 950;
    this.sprite.stop();
    this.sprite.setFrame(BIKER_FRAMES.empty_skid[0]);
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
      onDust(this.worldX - this.dir * 38, this.groundY - 6);
    }

    if (this.state === 'empty_skid') {
      this.timerMs -= dtMs;
      this.sprite.setAlpha(Math.floor(this.timerMs / 50) % 2 === 0 ? 0.55 : 1);
    }

    this.shadow.setPosition(Math.round(this.worldX), Math.round(this.groundY + 2));
    this.sprite.setPosition(Math.round(this.worldX), Math.round(this.groundY));
    this.sprite.setDepth(this.groundY);

    if (this.worldX < lockMinX - 130 || this.worldX > lockMaxX + 130 || (this.state === 'empty_skid' && this.timerMs <= 0)) {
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
