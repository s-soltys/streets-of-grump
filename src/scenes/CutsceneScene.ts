import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { CUTSCENES } from '../data/cutscenes';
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

    this.add.rectangle(160, 120, 320, 240, 0x090a14);

    this.add.bitmapText(160, 12, 'arcade', this.def.title, 8).setOrigin(0.5).setTint(0xffcf44);
    this.add.image(160, 78, this.def.panelKey);

    const dlgBox = this.add.rectangle(160, 182, 304, 84, 0x101324, 0.96).setInteractive({ useHandCursor: true }).setName('dlg-box');
    dlgBox.setStrokeStyle(2, 0x5c6896);
    dlgBox.on(Phaser.Input.Events.POINTER_DOWN, () => this.advance());

    this.frameBorder = this.add.rectangle(42, 182, 54, 54, 0x0b0d18);
    this.frameBorder.setStrokeStyle(2, 0xf5b942);
    this.portrait = this.add.image(42, 182, this.def.lines[0].portraitKey);

    this.speakerText = this.add.bitmapText(76, 146, 'arcade', '', 8).setTint(0xffcf44);
    this.bodyText = this.add.bitmapText(76, 160, 'arcade', '', 8).setMaxWidth(222).setTint(0xf2f4fa);
    this.nextHint = this.add.bitmapText(302, 214, 'arcade', 'NEXT>', 8).setOrigin(1, 0.5).setTint(0xffcf44);
    this.nextHint.setVisible(false);

    const skip = this.add.bitmapText(160, 232, 'arcade', 'CLICK/HIT: NEXT  ENTER: SKIP', 8)
      .setOrigin(0.5)
      .setTint(0x7c86a8)
      .setInteractive({ useHandCursor: true });
    skip.on(Phaser.Input.Events.POINTER_DOWN, () => this.finish());

    this.loadLine();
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

    this.portrait.setTexture(line.portraitKey);
    const leftSide = line.side === 'left';
    this.frameBorder.setPosition(leftSide ? 42 : 278, 182);
    this.frameBorder.setStrokeStyle(2, line.accentColor);
    this.portrait.setPosition(leftSide ? 42 : 278, 182);
    this.portrait.setFlipX(!leftSide && line.portraitKey.includes('danny'));

    this.speakerText.setPosition(leftSide ? 76 : 16, 146);
    this.speakerText.setText(line.style === 'baki_narrator' ? `[${line.speaker}]` : line.speaker);
    this.speakerText.setTint(line.accentColor);

    this.bodyText.setPosition(leftSide ? 76 : 16, 160);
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
