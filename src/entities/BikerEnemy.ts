import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { FONT_SMALL, GAME_WIDTH, STAGE_DEPTHS } from '../config/display';
import { BIKER_FRAMES, BIKER_SHEET } from '../data/spriteFrames';
import { visualFlags } from '../systems/VisualFlags';
import type { BikerKind, EnemyType } from '../types/game';

export class BikerEnemy {
  public readonly scene: Phaser.Scene;
  public readonly kind: BikerKind;
  public readonly dismountType: EnemyType;
  public readonly sprite: Phaser.GameObjects.Sprite;
  public readonly shadow: Phaser.GameObjects.Image | Phaser.GameObjects.Ellipse;
  public readonly warningText: Phaser.GameObjects.BitmapText;
  private readonly headlightCone: Phaser.GameObjects.Triangle | null = null;

  public worldX: number;
  public groundY: number;
  public dir: 1 | -1;
  public speed = 310;
  public state: 'warn' | 'charge' | 'empty_skid' | 'done' = 'warn';
  public timerMs = 680;
  public hitPlayerSet = new Set<object>();
  public dead = false;
  private puffAccum = 0;
  private juiceAccumMs = 0;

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
    if (scene.textures.exists('shadow-soft')) {
      this.shadow = scene.add.image(Math.round(this.worldX), Math.round(groundY + 2), 'shadow-soft').setScale(72 / 64, 15 / 24);
    } else {
      this.shadow = scene.add.ellipse(Math.round(this.worldX), Math.round(groundY + 2), 68, 13, 0x05050a, 0.52);
    }
    this.shadow.setDepth(groundY - 1);
    this.shadow.setVisible(false);

    this.sprite = scene.add.sprite(Math.round(this.worldX), Math.round(groundY), tex, BIKER_FRAMES.ride[0]);
    this.sprite.setOrigin(0.5, BIKER_SHEET.footAnchorY / BIKER_SHEET.frameHeight);
    this.sprite.setFlipX(this.dir === -1);
    this.sprite.setDepth(groundY);
    this.sprite.setVisible(false);

    // Subtle additive headlight beam on Glasgow e-bike & Berlin Vespa for crisp dark-street pop
    if ((kind === 'glasgow' || kind === 'berlin') && !false) {
      const beamLen = 78;
      const tipX = this.dir * beamLen;
      const coneColor = kind === 'glasgow' ? 0xdbeafe : 0xfef08a;
      this.headlightCone = scene.add
        .triangle(
          Math.round(this.worldX + this.dir * 34),
          Math.round(groundY - 30),
          0,
          0,
          tipX,
          -16,
          tipX,
          18,
          coneColor,
          0.18
        )
        .setOrigin(0, 0)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(groundY + 0.8)
        .setVisible(false);
    }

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
    if (this.warningText.active) this.warningText.destroy();
    if (visualFlags.get('bikerEntranceJuice') !== 'off') {
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const sp = this.scene.add
          .rectangle(Math.round(this.worldX), Math.round(this.groundY - 24), 4, 2, i % 2 === 0 ? 0xffffff : 0xffcf44, 0.95)
          .setDepth(this.groundY + 3);
        this.scene.tweens.add({
          targets: sp,
          x: Math.round(this.worldX + Math.cos(ang) * 28),
          y: Math.round(this.groundY - 24 + Math.sin(ang) * 20),
          alpha: 0,
          duration: 190,
          onComplete: () => sp.destroy()
        });
      }
    }
    return true;
  }

  public update(
    dtSec: number,
    dtMs: number,
    lockMinX: number,
    lockMaxX: number,
    onDust: (x: number, y: number) => void,
    scrollX = lockMinX
  ): void {
    if (this.dead) return;

    if (this.state === 'warn') {
      this.timerMs -= dtMs;
      this.warningText.setTint(Math.floor(this.timerMs / 80) % 2 === 0 ? 0xff4444 : 0xffcf44);
      if (this.timerMs <= 0) {
        this.sprite.setVisible(true);
        this.shadow.setVisible(true);
        if (this.headlightCone) this.headlightCone.setVisible(true);
        const animKey = `biker-${this.kind}:ride`;
        if (this.scene.anims.exists(animKey)) this.sprite.play(animKey);
        this.state = 'charge';
      }
      return;
    }

    this.worldX += this.dir * (this.state === 'empty_skid' ? this.speed * 1.15 : this.speed) * dtSec;

    // Keep edge warning flashing until the charging bike actually crosses into the visible viewport!
    if (this.warningText.active) {
      const enteredViewport =
        this.dir === 1 ? this.worldX >= scrollX - 18 : this.worldX <= scrollX + GAME_WIDTH + 18;
      if (enteredViewport || this.state !== 'charge') {
        this.warningText.destroy();
      } else {
        this.warningText.setTint(Math.floor(this.scene.time.now / 70) % 2 === 0 ? 0xff4444 : 0xffcf44);
      }
    }

    const smokeInterval = false ? 210 : 95;
    this.puffAccum += dtMs;
    if (this.puffAccum >= smokeInterval) {
      this.puffAccum = 0;
      onDust(this.worldX - this.dir * 38, this.groundY - 6);
    }

    if (this.state === 'empty_skid') {
      this.timerMs -= dtMs;
      this.sprite.setAlpha(Math.floor(this.timerMs / 50) % 2 === 0 ? 0.55 : 1);
      if (this.headlightCone) this.headlightCone.setAlpha(0.1);
    }

    // Visual Pitch P40: bikerEntranceJuice
    const bikerJuice = visualFlags.get('bikerEntranceJuice');
    if (bikerJuice !== 'off') {
      this.juiceAccumMs += dtMs;
      if (this.state === 'charge' && this.juiceAccumMs >= 65) {
        this.juiceAccumMs = 0;
        const sp = this.scene.add
          .rectangle(Math.round(this.worldX - this.dir * 32), Math.round(this.groundY - 4), 4, 2, 0xffcf44, 0.9)
          .setDepth(this.groundY + 1);
        this.scene.tweens.add({
          targets: sp,
          x: sp.x - this.dir * 16,
          y: sp.y - 8,
          alpha: 0,
          duration: 150,
          onComplete: () => sp.destroy()
        });
      } else if (bikerJuice === 'tire_skid_fade' && this.state === 'empty_skid' && this.juiceAccumMs >= 45) {
        this.juiceAccumMs = 0;
        const skid = this.scene.add
          .rectangle(Math.round(this.worldX - this.dir * 18), Math.round(this.groundY + 1), 10, 2, 0x05060e, 0.55)
          .setDepth(this.groundY - 1.5);
        this.scene.tweens.add({
          targets: skid,
          alpha: 0,
          duration: 600,
          onComplete: () => skid.destroy()
        });
      }
      if (this.headlightCone && this.state === 'charge') {
        this.headlightCone.setAlpha(0.28);
      }
    }

    const rx = Math.round(this.worldX);
    this.shadow.setPosition(rx, Math.round(this.groundY + 2));
    this.sprite.setPosition(rx, Math.round(this.groundY));
    this.sprite.setDepth(this.groundY);
    if (this.headlightCone) {
      this.headlightCone.setPosition(rx + this.dir * 34, Math.round(this.groundY - 30));
      this.headlightCone.setDepth(this.groundY + 0.8);
    }

    if (this.worldX < lockMinX - 130 || this.worldX > lockMaxX + 130 || (this.state === 'empty_skid' && this.timerMs <= 0)) {
      this.dead = true;
      this.destroy();
    }
  }

  public destroy(): void {
    this.sprite.destroy();
    this.shadow.destroy();
    this.headlightCone?.destroy();
    if (this.warningText.active) this.warningText.destroy();
  }
}
