import Phaser from 'phaser';
import { PROPS_SHEET, PROP_FRAMES } from '../data/spriteFrames';
import { visualFlags } from '../systems/VisualFlags';
import type { ItemType, PropType } from '../types/game';

export type PropMaterial = 'wood' | 'glass' | 'crystal' | 'metal';

export class PropEntity {
  public readonly sprite: Phaser.GameObjects.Sprite;
  public readonly shadow: Phaser.GameObjects.Image | Phaser.GameObjects.Ellipse;
  public readonly propType: PropType;
  public readonly worldX: number;
  public readonly groundY: number;
  public readonly drop?: ItemType;
  public hp: number;
  public readonly maxHp: number;
  public broken = false;
  private flashTimer = 0;
  private shakeTimer = 0;
  private recoilTiltMs = 0;
  private recoilSign = 1;

  constructor(scene: Phaser.Scene, propType: PropType, x: number, groundY: number, drop?: ItemType) {
    this.propType = propType;
    this.worldX = Math.round(x);
    this.groundY = Math.round(groundY);
    this.drop = drop;
    this.maxHp = propType === 'phone_booth' ? 3 : 2;
    this.hp = this.maxHp;

    if (scene.textures.exists('shadow-soft')) {
      this.shadow = scene.add.image(this.worldX, this.groundY + 2, 'shadow-soft').setScale(46 / 64, 13 / 24);
    } else {
      this.shadow = scene.add.ellipse(this.worldX, this.groundY + 2, 42, 11, 0x05050a, 0.52);
    }
    this.shadow.setDepth(this.groundY - 1);

    const startFrame = PROP_FRAMES[propType][0];
    this.sprite = scene.add.sprite(this.worldX, this.groundY, 'props', startFrame);
    this.sprite.setOrigin(0.5, PROPS_SHEET.footAnchorY / PROPS_SHEET.frameHeight);
    this.sprite.setDepth(this.groundY);
  }

  public getMaterial(): PropMaterial {
    if (this.propType === 'phone_booth' || this.propType === 'sterni_crate' || this.propType === 'clay_pot') {
      return 'glass';
    }
    if (this.propType === 'crystal_pedestal') {
      return 'crystal';
    }
    if (this.propType === 'trash_bin' || this.propType === 'hazard_drum') {
      return 'metal';
    }
    return 'wood';
  }

  public hit(dmg: number): boolean {
    if (this.broken) return false;
    this.hp -= Math.max(1, dmg > 18 ? 2 : 1);
    this.flashTimer = 90;
    this.shakeTimer = 140;
    const spec = visualFlags.get('propBreakSpectacle');
    if (spec !== 'off') {
      this.recoilTiltMs = 150;
      this.recoilSign = Math.random() < 0.5 ? -1 : 1;
      if (spec === 'comic_pop') {
        this.sprite.setScale(1.14, 0.88);
        this.sprite.scene.tweens.add({
          targets: this.sprite,
          scaleX: 1,
          scaleY: 1,
          duration: 140,
          ease: 'Quad.easeOut'
        });
      }
    }
    this.sprite.setTint(0xffffff);
    this.sprite.setTintMode(Phaser.TintModes.FILL);

    const frames = PROP_FRAMES[this.propType];
    if (this.hp <= 0) {
      this.broken = true;
      this.sprite.setFrame(frames[frames.length - 1]);
      this.sprite.setDepth(this.groundY - 6);
      this.shadow.setAlpha(0.25);
      return true; // just broke
    }
    if (frames.length === 3) {
      this.sprite.setFrame(frames[1]);
    }
    return false;
  }

  public update(dtMs: number): void {
    if (this.flashTimer > 0) {
      this.flashTimer -= dtMs;
      if (this.flashTimer <= 0) {
        this.sprite.clearTint();
        this.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
      }
    }
    if (this.shakeTimer > 0) {
      this.shakeTimer -= dtMs;
      const offset = this.shakeTimer > 0 ? (Math.floor(this.shakeTimer / 25) % 2 === 0 ? -3 : 3) : 0;
      this.sprite.x = this.worldX + offset;
    } else {
      this.sprite.x = this.worldX;
    }
    if (this.recoilTiltMs > 0) {
      this.recoilTiltMs = Math.max(0, this.recoilTiltMs - dtMs);
      this.sprite.setAngle(this.recoilTiltMs > 0 ? this.recoilSign * 8 * (this.recoilTiltMs / 150) : 0);
    } else if (this.sprite.angle !== 0) {
      this.sprite.setAngle(0);
    }
  }
}
