import type Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { CENTER_X, FONT_MED, FONT_SMALL, GAME_HEIGHT, GAME_WIDTH, STAGE_DEPTHS } from '../config/display';
import type { BossEntranceDef, BossEntranceLine } from '../data/bossEntrances';
import type { EnemyEntity } from '../entities/Enemy';
import { PortraitTalkController, resolvePortraitAnimKey } from './PortraitTalkController';

/**
 * Boss entrance: walk on, talk, fight. One thing happens at a time.
 *
 *   walk    the room dims, the boss walks on as a black cut-out
 *   talk    one boss line, one hero answer
 *   name    siren, roar and the name banner
 *
 * StageScene holds combat while this runs. Attack or Start jumps to the next step.
 */

type Step = 'walk' | 'lineA' | 'lineB' | 'name' | 'done';

const WALK_LIMIT_MS = 2600;
const LINE_HOLD_MS = 950;
const CHAR_MS = 26;
/** The name banner has to be readable, so mashing Attack through the talk does not skip it at once. */
const NAME_MS = 2400;
const NAME_LEAST_MS = 1200;
const SKIP_GUARD_MS = 160;
const PARTNER_GAP_PX = 58;

const BOX_Y = GAME_HEIGHT - 34;
const BOX_W = 440;
const BOX_H = 52;

export interface BossEntranceCallbacks {
  /** Undefined until the wave has spawned the boss. */
  getBoss: () => EnemyEntity | undefined;
  /** Whoever walks on beside the boss. */
  getPartner?: () => EnemyEntity | undefined;
  getMarkX: () => number;
  getBounds: () => readonly [number, number, number, number];
  /** Every frame while a rooted boss is still coming up. */
  onRise?: () => void;
  onName: (def: BossEntranceDef) => void;
}

export class BossEntrance {
  private step: Step = 'walk';
  private stepMs = 0;
  private lineMs = 0;
  private readonly dim: Phaser.GameObjects.Rectangle;
  private box: Phaser.GameObjects.Container | null = null;
  private portrait: Phaser.GameObjects.Image | null = null;
  private body: Phaser.GameObjects.BitmapText | null = null;
  private animKey: string | null = null;
  private readonly talk = new PortraitTalkController();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly def: BossEntranceDef,
    private readonly cb: BossEntranceCallbacks
  ) {
    // Under the fighters, over the scenery: the room goes dark, the people do not.
    this.dim = scene.add
      .rectangle(CENTER_X, GAME_HEIGHT / 2, GAME_WIDTH + 40, GAME_HEIGHT + 40, 0x05040e, 1)
      .setScrollFactor(0)
      .setDepth(STAGE_DEPTHS.ROAD_FX + 1)
      .setAlpha(0);
  }

  /** Returns true while combat should stay on hold. */
  public update(dtSec: number, dtMs: number, skip: boolean): boolean {
    if (this.step === 'done') return false;
    this.stepMs += dtMs;
    this.dim.setAlpha(Math.min(0.55, this.dim.alpha + dtSec * 2));
    const skipped = skip && this.stepMs >= SKIP_GUARD_MS;

    if (this.step === 'walk') {
      const boss = this.cb.getBoss();
      if (!boss) return true;
      const rushed = skipped || this.stepMs >= WALK_LIMIT_MS;
      const arrived = boss.walkToMark(this.cb.getMarkX(), rushed ? 60 : dtSec, this.cb.getBounds());
      boss.setSilhouette(!arrived);
      this.bringPartner(this.cb.getMarkX(), rushed ? 60 : dtSec);
      if (boss.def.rooted && !arrived) this.cb.onRise?.();
      if (arrived) this.sayLine('lineA', this.def.lines[0], boss);
      return true;
    }

    const boss = this.cb.getBoss();
    boss?.walkToMark(boss.worldX, dtSec, this.cb.getBounds());
    if (boss) this.bringPartner(boss.worldX, skipped ? 60 : dtSec);

    if (this.step === 'lineA' || this.step === 'lineB') {
      const line = this.def.lines[this.step === 'lineA' ? 0 : 1];
      this.updateLine(line, dtMs);
      if (!skipped && this.stepMs < this.lineMs) return true;
      if (this.step === 'lineA') {
        this.sayLine('lineB', this.def.lines[1]);
      } else {
        this.closeBox();
        this.setStep('name');
        fmSynth.sfx('boss_warning');
        boss?.playRoar(NAME_MS);
        this.cb.getPartner?.()?.playRoar(NAME_MS);
        this.cb.onName(this.def);
      }
      return true;
    }

    // walkToMark parks the boss in idle, so keep its roar pose up for the banner.
    boss?.playAnim('roar', true);
    if ((skipped && this.stepMs >= NAME_LEAST_MS) || this.stepMs >= NAME_MS) {
      this.destroy();
      return false;
    }
    return true;
  }

  private bringPartner(bossMarkX: number, dtSec: number): void {
    const partner = this.cb.getPartner?.();
    if (!partner) return;
    partner.setSilhouette(!partner.walkToMark(bossMarkX - PARTNER_GAP_PX, dtSec, this.cb.getBounds()));
  }

  private setStep(step: Step): void {
    this.step = step;
    this.stepMs = 0;
  }

  private sayLine(step: 'lineA' | 'lineB', line: BossEntranceLine, boss?: EnemyEntity): void {
    this.closeBox();
    this.setStep(step);
    this.lineMs = line.text.length * CHAR_MS + LINE_HOLD_MS;

    // Boss on the right, hero on the left, like they stand on screen.
    const side = boss ? 1 : -1;
    const portX = side * (BOX_W / 2 - 27);
    const textX = side === 1 ? -BOX_W / 2 + 14 : -BOX_W / 2 + 60;
    const bg = this.scene.add.rectangle(0, 0, BOX_W, BOX_H, 0x05060e, 0.95).setStrokeStyle(2, line.accentColor);
    const frame = this.scene.add.rectangle(portX, 0, 44, 44, 0x0d1020).setStrokeStyle(2, line.accentColor);
    const name = this.scene.add.bitmapText(textX, -18, FONT_SMALL, line.speaker, 8).setTint(line.accentColor);
    this.body = this.scene.add.bitmapText(textX, -3, FONT_MED, '', 12).setTint(0xf2f4fa);

    this.animKey = line.portraitKey ? resolvePortraitAnimKey(this.scene, line.portraitKey) : null;
    if (line.portraitKey) {
      this.portrait = this.scene.add
        .image(portX, 0, this.animKey ?? line.portraitKey, this.animKey ? 0 : undefined)
        .setDisplaySize(40, 40);
      this.talk.startLine(line.portraitKey, line.text, 0);
    } else if (boss) {
      // No portrait of their own yet: show the head from the sprite sheet at 1:1.
      const w = boss.def.frameWidth;
      const top = boss.sizeProfile.footAnchorY - boss.sizeProfile.targetHeightPx;
      this.portrait = this.scene.add.image(portX, 0, boss.def.textureKey, 0).setOrigin(0, 0);
      const cropX = w / 2 - 20;
      this.portrait.setCrop(cropX, top - 4, 40, 40).setPosition(portX - w / 2, -20 - (top - 4));
    }

    this.box = this.scene.add
      .container(CENTER_X, BOX_Y + 14, [bg, frame, name, this.body])
      .setScrollFactor(0)
      .setDepth(STAGE_DEPTHS.BANNER + 15)
      .setAlpha(0);
    if (this.portrait) this.box.add(this.portrait);
    fmSynth.sfx('banter_pop');
  }

  private updateLine(line: BossEntranceLine, dtMs: number): void {
    if (!this.box || !this.body) return;
    const inT = Math.min(1, this.stepMs / 110);
    this.box.setAlpha(inT).setY(Math.round(BOX_Y + 14 * (1 - inT) * (1 - inT)));
    const shown = line.text.slice(0, Math.ceil(this.stepMs / CHAR_MS));
    if (this.body.text !== shown) this.body.setText(shown);
    if (this.animKey && this.portrait) {
      const typing = shown.length < line.text.length;
      const frame = typing ? this.talk.updateTimed(Math.min(dtMs, 50), line.text) : 0;
      if (Number(this.portrait.frame.name) !== frame) this.portrait.setFrame(frame).setDisplaySize(40, 40);
    }
  }

  private closeBox(): void {
    this.box?.destroy();
    this.box = null;
    this.portrait = null;
    this.body = null;
    this.animKey = null;
  }

  public destroy(): void {
    this.closeBox();
    this.step = 'done';
    if (!this.dim.active) return;
    this.scene.tweens.add({ targets: this.dim, alpha: 0, duration: 220, onComplete: () => this.dim.destroy() });
  }
}
