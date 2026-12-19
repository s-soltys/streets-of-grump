import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import {
  CENTER_X,
  CENTER_Y,
  FONT_MED,
  FONT_SMALL,
  GAME_HEIGHT,
  GAME_WIDTH,
  PORTRAIT_SIZE
} from '../config/display';
import { CUTSCENES } from '../data/cutscenes';
import { featureFlags } from '../systems/FeatureFlags';
import { InputManager } from '../systems/InputManager';
import { applyRetroCameraFilters, playStageWipeIn, settingsStore } from '../systems/SettingsStore';
import type { CutsceneDef } from '../types/game';

interface CutsceneInitData {
  cutsceneId?: string;
}

export class CutsceneScene extends Phaser.Scene {
  private inputMgr!: InputManager;
  private def!: CutsceneDef;
  private lineIdx = 0;
  private charCount = 0;
  private typeAccum = 0;
  private lineDone = false;

  private speakerText!: Phaser.GameObjects.BitmapText;
  private bodyText!: Phaser.GameObjects.BitmapText;
  private portrait!: Phaser.GameObjects.Image;
  private frameBorder!: Phaser.GameObjects.Rectangle;
  private nextHint!: Phaser.GameObjects.BitmapText;

  constructor() {
    super({ key: 'CutsceneScene' });
  }

  public init(data: CutsceneInitData): void {
    const id = data?.cutsceneId ?? 'intro';
    this.def = CUTSCENES[id] ?? CUTSCENES.intro;
    this.lineIdx = 0;
    this.charCount = 0;
    this.typeAccum = 0;
    this.lineDone = false;
  }

  public create(): void {
    this.inputMgr = new InputManager(this);
    applyRetroCameraFilters(this, this.cameras.main);
    playStageWipeIn(this, this.cameras.main, 260);
    fmSynth.playTrack(this.def.music ?? 'cutscene');

    const unsub = settingsStore.subscribe(() => applyRetroCameraFilters(this, this.cameras.main));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsub);

    this.add.rectangle(CENTER_X, CENTER_Y, GAME_WIDTH, GAME_HEIGHT, 0x090a14);

    this.add.bitmapText(CENTER_X, 14, FONT_MED, this.def.title, 12).setOrigin(0.5).setTint(0xffcf44);
    this.add.image(CENTER_X, 112, this.def.panelKey).setDisplaySize(GAME_WIDTH, 168);

    const dlgBox = this.add
      .rectangle(CENTER_X, 268, 456, 122, 0x101324, 0.96)
      .setInteractive({ useHandCursor: true })
      .setName('dlg-box');
    dlgBox.setStrokeStyle(2, 0x5c6896);
    dlgBox.on(Phaser.Input.Events.POINTER_DOWN, () => this.advance());

    this.frameBorder = this.add.rectangle(68, 268, PORTRAIT_SIZE + 6, PORTRAIT_SIZE + 6, 0x0b0d18);
    this.frameBorder.setStrokeStyle(2, 0xf5b942);
    this.portrait = this.add.image(68, 268, this.def.lines[0].portraitKey).setDisplaySize(PORTRAIT_SIZE, PORTRAIT_SIZE);

    this.speakerText = this.add.bitmapText(128, 216, FONT_MED, '', 12).setTint(0xffcf44);
    this.bodyText = this.add.bitmapText(128, 236, FONT_MED, '', 12).setMaxWidth(322).setTint(0xf2f4fa);
    this.nextHint = this.add.bitmapText(456, 318, FONT_SMALL, 'NEXT>', 8).setOrigin(1, 0.5).setTint(0xffcf44);
    this.nextHint.setVisible(false);

    const skip = this.add
      .bitmapText(CENTER_X, 346, FONT_SMALL, 'CLICK/HIT: NEXT  ENTER: SKIP', 8)
      .setOrigin(0.5)
      .setTint(0x7c86a8)
      .setInteractive({ useHandCursor: true });
    skip.on(Phaser.Input.Events.POINTER_DOWN, () => this.finish());

    this.loadLine();
  }

  private resolvePortraitAnimKey(portraitKey: string): string | null {
    if (!featureFlags.isEnabled('animatedPortraits')) return null;
    const animKey = `${portraitKey}-anim`;
    return this.textures.exists(animKey) ? animKey : null;
  }

  private syncPortraitFrame(): void {
    const line = this.def.lines[this.lineIdx];
    if (!line) return;
    const animKey = this.resolvePortraitAnimKey(line.portraitKey);
    if (!animKey) return;

    let frame = 0;
    if (!this.lineDone) {
      // Expressive talking cadence during typewriter reveal
      frame = Math.floor(this.charCount / 4) % 2 === 0 ? 1 : line.text.includes('!') ? 2 : 0;
    } else if (line.text.includes('!') && this.charCount > 0) {
      frame = Math.floor(this.time.now / 260) % 10 === 0 ? 1 : 2;
    } else {
      frame = Math.floor(this.time.now / 180) % 22 === 0 ? 1 : 0;
    }

    if (this.portrait.texture.key !== animKey || Number(this.portrait.frame.name) !== frame) {
      this.portrait.setTexture(animKey, frame);
      this.portrait.setDisplaySize(PORTRAIT_SIZE, PORTRAIT_SIZE);
    }
  }

  private loadLine(): void {
    const line = this.def.lines[this.lineIdx];
    if (!line) {
      this.finish();
      return;
    }
    this.charCount = 0;
    this.typeAccum = 0;
    this.lineDone = false;
    this.nextHint.setVisible(false);

    const dlgBox = this.children.getByName('dlg-box') as Phaser.GameObjects.Rectangle | null;
    if (dlgBox) {
      if (line.style === 'baki_narrator') {
        dlgBox.setFillStyle(0x21080c, 0.96);
        dlgBox.setStrokeStyle(2, 0xef4444);
      } else if (line.style === 'corvid_mystic') {
        dlgBox.setFillStyle(0x160d2a, 0.96);
        dlgBox.setStrokeStyle(2, 0xa855f7);
      } else {
        dlgBox.setFillStyle(0x101324, 0.96);
        dlgBox.setStrokeStyle(2, 0x5c6896);
      }
    }

    const animKey = this.resolvePortraitAnimKey(line.portraitKey);
    this.portrait.setTexture(animKey ?? line.portraitKey, animKey ? 0 : undefined);
    this.portrait.setDisplaySize(PORTRAIT_SIZE, PORTRAIT_SIZE);
    const leftSide = line.side === 'left';
    const px = leftSide ? 68 : GAME_WIDTH - 68;
    this.frameBorder.setPosition(px, 268);
    this.frameBorder.setStrokeStyle(2, line.accentColor);
    this.portrait.setPosition(px, 268);
    this.portrait.setFlipX(!leftSide && line.portraitKey.includes('danny'));

    const textX = leftSide ? 128 : 24;
    this.speakerText.setPosition(textX, 216);
    this.speakerText.setText(line.style === 'baki_narrator' ? `[${line.speaker}]` : line.speaker);
    this.speakerText.setTint(line.accentColor);

    this.bodyText.setPosition(textX, 236);
    this.bodyText.setText('');
  }

  private advance(): void {
    const line = this.def.lines[this.lineIdx];
    if (!line) return;
    if (!this.lineDone) {
      this.charCount = line.text.length;
      this.bodyText.setText(line.text);
      this.lineDone = true;
      this.nextHint.setVisible(true);
    } else {
      fmSynth.sfx('menu_move');
      this.lineIdx += 1;
      this.loadLine();
    }
  }

  private finish(): void {
    fmSynth.sfx('menu_select');
    this.scene.start(this.def.nextScene, this.def.nextData);
  }

  public update(_time: number, delta: number): void {
    const line = this.def.lines[this.lineIdx];
    if (!line) return;

    if (!this.lineDone) {
      this.typeAccum += Math.min(delta, 50);
      while (this.typeAccum >= 24 && this.charCount < line.text.length) {
        this.typeAccum -= 24;
        this.charCount += 1;
        this.bodyText.setText(line.text.slice(0, this.charCount));
        if (this.charCount % 3 === 0) fmSynth.sfx('score_tick');
      }
      if (this.charCount >= line.text.length) {
        this.lineDone = true;
        this.nextHint.setVisible(true);
      }
    }

    this.syncPortraitFrame();

    const inp = this.inputMgr.poll(0, false, this.time.now);
    if (inp.justStart || this.inputMgr.isEscJustDown()) {
      this.finish();
      return;
    }
    if (inp.justAttack || inp.justJump) {
      this.advance();
    }
  }
}
