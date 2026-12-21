import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { FONT_SMALL, STAGE_DEPTHS } from '../config/display';
import { ITEM_FRAME_BOTTOM } from '../data/groundContacts';
import { ITEM_DEFS } from '../data/items';
import { ITEMS_SHEET } from '../data/spriteFrames';
import { playerDevices } from '../systems/PlayerDevices';
import { playerGlyph } from '../systems/GamepadToast';
import { visualFlags } from '../systems/VisualFlags';
import type { ItemDef, ItemType } from '../types/game';

export class PickupEntity {
  public readonly sprite: Phaser.GameObjects.Sprite;
  public readonly shadow: Phaser.GameObjects.Image | Phaser.GameObjects.Ellipse;
  private readonly shadowBaseScaleX: number;
  private readonly shadowBaseScaleY: number;
  public readonly def: ItemDef;
  public worldX: number;
  public groundY: number;
  public z = 0;
  public vz = 0;
  public vx = 0;
  public collected = false;
  public remainingUses?: number;
  public pickupCooldownMs = 0;
  private ageMs = 0;
  private glintTimerMs = 0;
  private sparkleTimerMs = 0;
  private bouncedOnce = false;
  private hintText: Phaser.GameObjects.BitmapText | null = null;
  private glowGfx: Phaser.GameObjects.Graphics | null = null;
  private shineRect: Phaser.GameObjects.Rectangle | null = null;
  private currentHint: 'PICK' | 'SWAP' | null = null;
  private currentHintLabel = '';
  /** Sprite origin Y that puts the frame's lowest opaque row exactly on groundY. */
  private readonly originY: number;

  constructor(
    scene: Phaser.Scene,
    itemType: ItemType,
    x: number,
    groundY: number,
    pop = false,
    remainingUses?: number,
    pickupCooldownMs = 0,
    bounceDir?: 1 | -1
  ) {
    this.def = ITEM_DEFS[itemType];
    this.worldX = x;
    this.groundY = groundY;
    this.pickupCooldownMs = pickupCooldownMs;
    if (this.def.kind === 'weapon') {
      this.remainingUses = remainingUses !== undefined ? Math.max(1, remainingUses) : (this.def.durability ?? 6);
    }
    if (pop) {
      this.z = 22;
      this.vz = 200;
      const dir = bounceDir ?? (Math.random() < 0.5 ? -1 : 1);
      this.vx = dir * (30 + Math.random() * 24);
    }

    const sw = 26;
    const sh = 8;
    if (scene.textures.exists('shadow-soft')) {
      this.shadow = scene.add.image(Math.round(x), Math.round(groundY - 1), 'shadow-soft');
      this.shadowBaseScaleX = sw / 64;
      this.shadowBaseScaleY = sh / 24;
      this.shadow.setScale(this.shadowBaseScaleX, this.shadowBaseScaleY);
      this.shadow.setAlpha(0.85);
    } else {
      this.shadow = scene.add.ellipse(Math.round(x), Math.round(groundY - 1), sw, sh, 0x05050a, 0.5);
      this.shadowBaseScaleX = 1;
      this.shadowBaseScaleY = 1;
    }
    this.shadow.setDepth(groundY - 2);

    this.originY = (ITEM_FRAME_BOTTOM[this.def.frame] ?? ITEMS_SHEET.frameHeight * 0.9) / ITEMS_SHEET.frameHeight;
    this.sprite = scene.add.sprite(Math.round(x), Math.round(groundY - this.z), 'items', this.def.frame);
    this.sprite.setOrigin(0.5, this.originY);
    this.sprite.setDepth(groundY + 0.5);
  }

  public canBePickedUp(): boolean {
    return !this.collected && this.pickupCooldownMs <= 0 && this.z < 28;
  }

  /** Crisp 1-frame white flash + scale-pop feedback when collected (#169 Sec 3 #5). */
  public playCollectFlash(): void {
    const scene = this.sprite?.scene;
    if (!scene || !this.sprite?.active) return;
    const flash = scene.add.sprite(this.sprite.x, this.sprite.y, 'items', this.def.frame);
    flash.setOrigin(0.5, this.originY);
    flash.setDepth(this.groundY + 8);
    flash.setTint(0xffffff);
    flash.setTintMode(Phaser.TintModes.FILL);
    scene.tweens.add({
      targets: flash,
      scaleX: 1.48,
      scaleY: 1.48,
      y: flash.y - 8,
      alpha: 0,
      duration: 120,
      ease: 'Quad.easeOut',
      onComplete: () => flash.destroy()
    });
  }

  private formatHintLabel(mode: 'PICK' | 'SWAP', slot: 0 | 1): string {
    const rawGlyph = playerGlyph(mode === 'SWAP' ? 'throw' : 'attack', slot);
    const primary = rawGlyph.split('/')[0] || rawGlyph;
    return `${playerDevices.coop ? 'P' + (slot + 1) + ' ' : ''}${mode} [${primary}]`;
  }

  /** Displays or hides contextual device-aware PICK / SWAP micro-prompt when combatReadabilityHints is enabled. */
  public setHint(mode: 'PICK' | 'SWAP' | null, slot: 0 | 1 = 0): void {
    const allowed = mode !== null && true && this.canBePickedUp();
    const target = allowed ? mode : null;
    const label = target ? this.formatHintLabel(target, slot) : '';
    if (target === this.currentHint && label === this.currentHintLabel) return;
    this.currentHint = target;
    this.currentHintLabel = label;

    if (!target) {
      if (this.hintText) this.hintText.setVisible(false);
      return;
    }

    if (!this.hintText) {
      this.hintText = this.sprite.scene.add
        .bitmapText(Math.round(this.worldX), Math.round(this.groundY - 38), FONT_SMALL, label, 8)
        .setOrigin(0.5)
        .setDepth(STAGE_DEPTHS.POPUP - 2);
    }
    this.hintText.setText(label);
    this.hintText.setTint(target === 'SWAP' ? 0xfacc15 : 0x48e0f0);
    this.hintText.setVisible(true);
  }

  public update(
    dtSec: number,
    dtMs: number,
    minX?: number,
    maxX?: number,
    magnetTargets?: ReadonlyArray<{ worldX: number; groundY: number; active: boolean }>
  ): void {
    if (this.collected) return;
    this.ageMs += dtMs;
    if (this.pickupCooldownMs > 0) this.pickupCooldownMs = Math.max(0, this.pickupCooldownMs - dtMs);

    if (this.z > 0 || this.vz > 0) {
      this.worldX += this.vx * dtSec;
      if (minX !== undefined && this.worldX < minX) {
        this.worldX = minX;
        this.vx = Math.abs(this.vx) * 0.5;
      } else if (maxX !== undefined && this.worldX > maxX) {
        this.worldX = maxX;
        this.vx = -Math.abs(this.vx) * 0.5;
      }
      this.z += this.vz * dtSec;
      this.vz -= 690 * dtSec;
      if (this.z <= 0) {
        this.z = 0;
        if (Math.abs(this.vz) > 95) {
          if (!this.bouncedOnce && this.def.kind === 'weapon') {
            this.bouncedOnce = true;
            fmSynth.sfx('land_thud');
          }
          this.vz = -this.vz * 0.35;
          this.vx *= 0.45;
        } else {
          this.vz = 0;
          this.vx = 0;
        }
      }
    }

    // Gentle 44px magnetic glide toward nearest active player for score/heal/1UP pickups (#169 Sec 3 #5)
    if (
      this.z === 0 &&
      this.canBePickedUp() &&
      magnetTargets &&
      magnetTargets.length > 0 &&
      (this.def.kind === 'score' || this.def.kind === 'heal' || this.def.kind === 'oneup')
    ) {
      let bestDx = 0;
      let bestDy = 0;
      let bestDist = 44.01;
      for (let i = 0; i < magnetTargets.length; i++) {
        const t = magnetTargets[i];
        if (!t.active) continue;
        const dx = t.worldX - this.worldX;
        const dy = t.groundY - this.groundY;
        const d = Math.hypot(dx, dy);
        if (d > 4 && d < bestDist) {
          bestDist = d;
          bestDx = dx;
          bestDy = dy;
        }
      }
      if (bestDist <= 44) {
        const pull = 86 + (1 - bestDist / 44) * 58;
        this.worldX += (bestDx / bestDist) * pull * dtSec;
        this.groundY += (bestDy / bestDist) * pull * 0.72 * dtSec;
        if (minX !== undefined) this.worldX = Math.max(minX, this.worldX);
        if (maxX !== undefined) this.worldX = Math.min(maxX, this.worldX);
      }
    }

    // Items rest on the floor; 1UP always hovers, Batch 10 P111 gentle_bob adds soft hover on consumables.
    const beaconMode = visualFlags.get('pickupBeaconPolish');
    const gentleBob = this.z === 0 && (this.def.kind === 'oneup' || (beaconMode === 'gentle_bob' && this.def.kind !== 'weapon'));
    const bob = gentleBob ? -Math.round(Math.abs(Math.sin(this.ageMs * 0.006)) * 2) : 0;
    const rx = Math.round(this.worldX);
    const ry = Math.round(this.groundY);
    this.shadow.setPosition(rx, ry - 1);
    const shadowScale = Math.max(0.5, 1 - this.z / 160) * (gentleBob && bob < 0 ? 0.92 : 1);
    this.shadow.setScale(this.shadowBaseScaleX * shadowScale, this.shadowBaseScaleY * shadowScale);
    this.shadow.setDepth(this.groundY - 2);
    this.sprite.setPosition(rx, Math.round(this.groundY - this.z + bob));
    this.sprite.setDepth(this.groundY + 0.5);

    if (beaconMode === 'shine_sweep' && this.z === 0) {
      const cyc = this.ageMs % 2200;
      if (cyc < 140) {
        if (!this.shineRect) {
          this.shineRect = this.sprite.scene.add
            .rectangle(rx, ry - 12, 3, 18, 0xffffff, 0.85)
            .setAngle(22)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(this.groundY + 0.9);
        }
        const t = cyc / 140;
        this.shineRect.setVisible(true).setPosition(Math.round(rx - 10 + t * 20), Math.round(ry - 12)).setAlpha(0.85 * Math.sin(t * Math.PI));
      } else if (this.shineRect) {
        this.shineRect.setVisible(false);
      }
    } else if (this.shineRect) {
      this.shineRect.setVisible(false);
    }

    if (this.hintText && this.hintText.visible) {
      const hintBob = Math.round(Math.sin(this.ageMs * 0.01) * 2);
      this.hintText.setPosition(rx, Math.round(this.groundY - 40 + hintBob));
    }

    // Subtle rising 2x2 gold/emerald sparkle twinkles on heal/score/1UP items (#169 Sec 3 #5)
    if (
      (this.def.kind === 'score' || this.def.kind === 'heal' || this.def.kind === 'oneup') &&
      !false
    ) {
      this.sparkleTimerMs += dtMs;
      if (this.sparkleTimerMs >= 320) {
        this.sparkleTimerMs = 0;
        const sc = this.sprite.scene;
        const color = this.def.kind === 'heal' ? 0x4ade80 : 0xffcf44;
        const sx = rx + Math.round((Math.random() - 0.5) * 20);
        const sy = Math.round(this.groundY - this.z - 8 - Math.random() * 14);
        const dot = sc.add.rectangle(sx, sy, 2, 2, color, 0.92).setDepth(this.groundY + 1.5);
        sc.tweens.add({
          targets: dot,
          y: sy - 16,
          alpha: 0,
          duration: 360,
          ease: 'Quad.easeOut',
          onComplete: () => dot.destroy()
        });
      }
    }

    // Floor weapon & pickup beacons (productized beacon_ribbon)
    if (this.z <= 6 && (this.def.kind === 'weapon' || this.def.kind === 'heal' || this.def.kind === 'oneup' || this.def.kind === 'score')) {
      if (!this.glowGfx) {
        this.glowGfx = this.sprite.scene.add.graphics();
      }
      const g = this.glowGfx;
      g.clear();
      g.setVisible(true);
      g.setDepth(this.groundY - 1.2);
      const col =
        this.def.kind === 'weapon'
          ? (this.def.slashColor ?? 0x48e0f0)
          : this.def.kind === 'heal'
            ? 0x4ade80
            : this.def.kind === 'oneup'
              ? 0xfacc15
              : 0xffcf44;
      const pulse = 0.72 + 0.28 * Math.sin(this.ageMs * 0.008);
      g.lineStyle(1.5, col, 0.78 * pulse);
      g.strokeEllipse(rx, ry - 1, 28 + pulse * 6, 9 + pulse * 2);
      g.lineStyle(1, 0xffffff, 0.48 * pulse);
      g.strokeEllipse(rx, ry - 1, 20, 6);
      const dy = Math.round(Math.sin(this.ageMs * 0.006) * 2.5);
      g.fillStyle(col, 0.9);
      g.fillTriangle(rx, ry - 32 + dy, rx + 3, ry - 28 + dy, rx - 3, ry - 28 + dy);
    } else if (this.glowGfx) {
      this.glowGfx.clear();
      this.glowGfx.setVisible(false);
    }

    // Subtle retro sparkle blink on score/1UP items + periodic metallic glint on floor weapons
    if (this.def.kind === 'oneup' || this.def.kind === 'score') {
      this.sprite.setAlpha(Math.floor(this.ageMs / 160) % 4 === 0 ? 0.8 : 1);
    } else if (this.def.kind === 'weapon') {
      if (this.pickupCooldownMs > 0) {
        this.sprite.setAlpha(Math.floor(this.ageMs / 65) % 2 === 0 ? 0.55 : 1);
      } else {
        this.sprite.setAlpha(1);
        this.glintTimerMs += dtMs;
        if (this.glintTimerMs >= 1400) {
          if (this.glintTimerMs < 1490) {
            this.sprite.setTint(0xffffff);
            this.sprite.setTintMode(Phaser.TintModes.FILL);
          } else {
            this.glintTimerMs = 0;
            this.sprite.clearTint();
            this.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
          }
        }
      }
    }
  }

  public destroy(): void {
    this.collected = true;
    this.sprite.destroy();
    this.shadow.destroy();
    this.hintText?.destroy();
    this.hintText = null;
    this.glowGfx?.destroy();
    this.glowGfx = null;
    this.shineRect?.destroy();
    this.shineRect = null;
  }
}
