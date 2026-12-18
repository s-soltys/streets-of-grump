import Phaser from 'phaser';
import { ITEM_DEFS } from '../data/items';
import type { ItemDef, ItemType } from '../types/game';

export class PickupEntity {
  public readonly sprite: Phaser.GameObjects.Sprite;
  public readonly shadow: Phaser.GameObjects.Ellipse;
  public readonly def: ItemDef;
  public worldX: number;
  public groundY: number;
  public z = 0;
  public vz = 0;
  public vx = 0;
  public collected = false;
  private ageMs = 0;

  constructor(scene: Phaser.Scene, itemType: ItemType, x: number, groundY: number, pop = false) {
    this.def = ITEM_DEFS[itemType];
    this.worldX = x;
    this.groundY = groundY;
    if (pop) {
      this.z = 16;
      this.vz = 135;
      this.vx = (Math.random() < 0.5 ? -1 : 1) * (18 + Math.random() * 18);
    }

    this.shadow = scene.add.ellipse(Math.round(x), Math.round(groundY + 1), 16, 4, 0x05050a, 0.5);
    this.shadow.setDepth(groundY - 2);

    this.sprite = scene.add.sprite(Math.round(x), Math.round(groundY - this.z), 'items', this.def.frame);
    this.sprite.setOrigin(0.5, 0.9);
    this.sprite.setDepth(groundY + 1);
  }

  public update(dtSec: number, dtMs: number): void {
    if (this.collected) return;
    this.ageMs += dtMs;
    if (this.z > 0 || this.vz > 0) {
      this.worldX += this.vx * dtSec;
      this.z += this.vz * dtSec;
      this.vz -= 460 * dtSec;
      if (this.z <= 0) {
        this.z = 0;
        if (Math.abs(this.vz) > 65) {
          this.vz = -this.vz * 0.35;
          this.vx *= 0.45;
        } else {
          this.vz = 0;
          this.vx = 0;
        }
      }
    }
    const bob = this.z === 0 ? Math.round(Math.sin(this.ageMs * 0.006)) : 0;
    this.shadow.setPosition(Math.round(this.worldX), Math.round(this.groundY + 1));
    this.sprite.setPosition(Math.round(this.worldX), Math.round(this.groundY - this.z + bob));
    this.sprite.setDepth(this.groundY + 0.5);
    // Subtle retro sparkle blink on score/1UP items
    if (this.def.kind === 'oneup' || this.def.kind === 'score') {
      this.sprite.setAlpha(Math.floor(this.ageMs / 160) % 4 === 0 ? 0.8 : 1);
    }
  }

  public destroy(): void {
    this.collected = true;
    this.sprite.destroy();
    this.shadow.destroy();
  }
}
