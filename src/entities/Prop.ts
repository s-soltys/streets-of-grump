import Phaser from 'phaser';
import { PROP_FRAME_CONTACTS } from '../data/groundContacts';
import { PROPS_SHEET, PROP_FRAMES } from '../data/spriteFrames';
import type { ItemType, PropType } from '../types/game';

export type PropMaterial = 'wood' | 'glass' | 'crystal' | 'metal';

export class PropEntity {
  public readonly sprite: Phaser.GameObjects.Sprite;
  public readonly shadow: Phaser.GameObjects.Image | Phaser.GameObjects.Ellipse;
  /** Tight dark ellipse where the base meets the floor (ambient occlusion), so props never read as hovering. */
  public readonly contact: Phaser.GameObjects.Ellipse;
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
  private curbEmphasis = false;

  constructor(scene: Phaser.Scene, propType: PropType, x: number, groundY: number, drop?: ItemType) {
    this.propType = propType;
    this.worldX = Math.round(x);
    this.groundY = Math.round(groundY);
    this.drop = drop;
    this.maxHp = propType === 'phone_booth' ? 3 : 2;
    this.hp = this.maxHp;

    if (scene.textures.exists('shadow-soft')) {
      this.shadow = scene.add.image(this.worldX, this.groundY, 'shadow-soft');
    } else {
      this.shadow = scene.add.ellipse(this.worldX, this.groundY, 42, 11, 0x05050a, 0.52);
    }
    this.contact = scene.add.ellipse(this.worldX, this.groundY, 30, 4, 0x05050a, 0.55);

    const startFrame = PROP_FRAMES[propType][0];
    this.sprite = scene.add.sprite(this.worldX, this.groundY, 'props', startFrame);
    this.sprite.setOrigin(0.5, PROPS_SHEET.footAnchorY / PROPS_SHEET.frameHeight);
    this.applyGroundContact(startFrame);
  }

  /**
   * Curb-edge props sit on the strip where the street meets the sidewalk: give them a slightly
   * wider, darker footprint so they stay planted against the busier background.
   */
  public setCurbEmphasis(on: boolean): void {
    this.curbEmphasis = on;
    this.applyGroundContact(Number(this.sprite.frame.name));
  }

  /** Place the soft shadow on the frame's real 3/4-view footprint and hug the base with a contact ellipse. */
  private applyGroundContact(frame: number): void {
    const c = PROP_FRAME_CONTACTS[frame];
    if (!c) return;
    const widen = this.curbEmphasis ? 8 : 0;
    const sx = this.worldX + c.shadowX;
    const shadowW = c.shadowW + widen;
    const shadowH = c.shadowH + (this.curbEmphasis ? 2 : 0);
    this.shadow.setPosition(sx, this.groundY + c.shadowY);
    if (this.shadow instanceof Phaser.GameObjects.Ellipse) {
      this.shadow.setSize(shadowW * 0.9, shadowH * 0.9);
      this.shadow.setFillStyle(0x05050a, this.curbEmphasis ? 0.66 : 0.52);
    } else {
      this.shadow.setDisplaySize(shadowW, shadowH);
      this.shadow.setAlpha(this.curbEmphasis ? 1 : 0.9);
    }
    this.contact.setPosition(sx, this.groundY + c.contactY);
    this.contact.setSize(c.contactW + widen * 0.5, c.contactH);
    this.contact.setFillStyle(0x05050a, this.broken ? 0.3 : this.curbEmphasis ? 0.62 : 0.55);
    const baseDepth = this.broken ? this.groundY - 6 : this.groundY;
    this.sprite.setDepth(baseDepth);
    this.contact.setDepth(baseDepth - 0.5);
    this.shadow.setDepth(baseDepth - 1);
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
    // Productized P33: material_burst recoil tilt
    this.recoilTiltMs = 150;
    this.recoilSign = Math.random() < 0.5 ? -1 : 1;
    this.sprite.setTint(0xffffff);
    this.sprite.setTintMode(Phaser.TintModes.FILL);

    const frames = PROP_FRAMES[this.propType];
    if (this.hp <= 0) {
      this.broken = true;
      const brokenFrame = frames[frames.length - 1];
      this.sprite.setFrame(brokenFrame);
      this.applyGroundContact(brokenFrame);
      this.shadow.setAlpha(0.25);
      return true; // just broke
    }
    if (frames.length === 3) {
      this.sprite.setFrame(frames[1]);
      this.applyGroundContact(frames[1]);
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
