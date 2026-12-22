import type { SceneReport } from '../feedback/gameState';
import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import {
  CENTER_X,
  CENTER_Y,
  FONT_MED,
  FONT_SMALL,
  GAME_HEIGHT,
  GAME_WIDTH
} from '../config/display';
import { CUTSCENES, FIRST_CUTSCENE } from '../data/cutscenes';
import { formatPromptGlyph, gamepadToast, onControlsChange } from '../systems/GamepadToast';
import { InputManager } from '../systems/InputManager';
import {
  PortraitTalkController,
  resolvePortraitAnimKey
} from '../systems/PortraitTalkController';
import { applyRetroCameraFilters, playStageWipeIn } from '../systems/CameraEffects';
import { isSceneTransitioning } from '../systems/SceneTransition';
import { settingsStore } from '../systems/SettingsStore';
import { advanceAfterCutscene } from '../systems/StageRouter';
import type { CutsceneDef } from '../types/game';

interface CutsceneInitData {
  cutsceneId?: string;
}

/** Window the 480x360 scene art shows through; the camera drifts down it and settles on `panelFocusY`. */
const PANEL_TOP = 26;
const PANEL_H = 210;
const PAN_MS = 5200;
/** Largest crop offset that still fills the window. */
const PAN_MAX = GAME_HEIGHT - PANEL_H;

const DLG_Y = 289;
const DLG_H = 98;
const DLG_TOP = DLG_Y - DLG_H / 2;
const PORTRAIT_DIM = 84;
const PORTRAIT_X = 60;
const TEXT_X = 112;
const TEXT_W = 340;

export class CutsceneScene extends Phaser.Scene {
  private inputMgr!: InputManager;
  private def!: CutsceneDef;
  private lineIdx = 0;
  private charCount = 0;
  private typeDelayMs = 0;
  private lineDone = false;
  private guardMs = 220;
  private elapsedSec = 0;
  private readonly portraitTalk = new PortraitTalkController();

  private panelImage!: Phaser.GameObjects.Image;
  private speakerText!: Phaser.GameObjects.BitmapText;
  private bodyText!: Phaser.GameObjects.BitmapText;
  private lineCounterText!: Phaser.GameObjects.BitmapText;
  private portrait!: Phaser.GameObjects.Image;
  private frameBorder!: Phaser.GameObjects.Rectangle;
  private nextHint!: Phaser.GameObjects.BitmapText;
  private nextHintTween: Phaser.Tweens.Tween | null = null;
  private skipHint!: Phaser.GameObjects.BitmapText;

  constructor() {
    super({ key: 'CutsceneScene' });
  }

  public init(data: CutsceneInitData): void {
    const id = data?.cutsceneId ?? FIRST_CUTSCENE;
    this.def = (CUTSCENES as Record<string, CutsceneDef>)[id] ?? CUTSCENES[FIRST_CUTSCENE];
    this.lineIdx = 0;
    this.charCount = 0;
    this.typeDelayMs = 0;
    this.lineDone = false;
    this.guardMs = 220;
    this.elapsedSec = 0;
    this.nextHintTween = null;
  }

  public create(): void {
    this.inputMgr = new InputManager(this);
    if (this.cameras?.main) {
      applyRetroCameraFilters(this, this.cameras.main);
      playStageWipeIn(this, this.cameras.main, 220);
    }
    fmSynth.playTrack(this.def.music ?? 'cutscene');

    const unsub = settingsStore.subscribe(() => {
      if (this.cameras?.main) applyRetroCameraFilters(this, this.cameras.main);
    });
    const detachToast = gamepadToast.attachToScene(this);
    const unsubPad = onControlsChange(() => {
      if (this.skipHint?.active) {
        this.skipHint.setText(this.getSkipHintLabel());
      }
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsub();
      unsubPad();
      detachToast();
      this.nextHintTween?.stop();
      this.nextHintTween = null;
    });

    this.add.rectangle(CENTER_X, CENTER_Y, GAME_WIDTH, GAME_HEIGHT, 0x090a14);

    this.add.bitmapText(CENTER_X, 13, FONT_MED, this.def.title, 12).setOrigin(0.5).setTint(0xffcf44);
    this.panelImage = this.add.image(0, PANEL_TOP, this.def.panelKey).setOrigin(0, 0);
    this.panPanel();
    this.add.rectangle(CENTER_X, PANEL_TOP, GAME_WIDTH, 1, 0xffcf44, 0.9);
    this.add.rectangle(CENTER_X, PANEL_TOP + PANEL_H, GAME_WIDTH, 1, 0xffcf44, 0.9);

    const dlgBox = this.add
      .rectangle(CENTER_X, DLG_Y, 456, DLG_H, 0x101324, 0.96)
      .setInteractive({ useHandCursor: true })
      .setName('dlg-box');
    dlgBox.setStrokeStyle(2, 0x5c6896);
    dlgBox.on(Phaser.Input.Events.POINTER_DOWN, () => {
      if (this.guardMs <= 0 && !isSceneTransitioning(this)) this.advance();
    });

    this.frameBorder = this.add.rectangle(PORTRAIT_X, DLG_Y, PORTRAIT_DIM + 4, PORTRAIT_DIM + 4, 0x0b0d18);
    this.frameBorder.setStrokeStyle(2, 0xf5b942);
    this.portrait = this.add
      .image(PORTRAIT_X, DLG_Y, this.def.lines[0].portraitKey)
      .setDisplaySize(PORTRAIT_DIM, PORTRAIT_DIM);

    this.speakerText = this.add.bitmapText(TEXT_X, DLG_TOP + 8, FONT_MED, '', 12).setTint(0xffcf44);
    this.lineCounterText = this.add
      .bitmapText(456, DLG_TOP + 10, FONT_SMALL, '', 8)
      .setOrigin(1, 0)
      .setTint(0x7c86a8);
    this.bodyText = this.add.bitmapText(TEXT_X, DLG_TOP + 27, FONT_MED, '', 12).setMaxWidth(TEXT_W).setTint(0xf2f4fa);

    this.nextHint = this.add
      .bitmapText(456, DLG_Y + 39, FONT_SMALL, 'NEXT>', 8)
      .setOrigin(1, 0.5)
      .setTint(0xffcf44)
      .setVisible(false);

    this.skipHint = this.add
      .bitmapText(CENTER_X, 350, FONT_SMALL, this.getSkipHintLabel(), 8)
      .setOrigin(0.5)
      .setTint(0x7c86a8)
      .setInteractive({ useHandCursor: true });
    this.skipHint.on(Phaser.Input.Events.POINTER_DOWN, () => {
      if (this.guardMs <= 0 && !isSceneTransitioning(this)) this.finish();
    });

    this.loadLine();
  }

  /** Slow film pan over the tall art, from the far end of the picture to its focus. */
  private panPanel(): void {
    const focus = Phaser.Math.Clamp(this.def.panelFocusY ?? PAN_MAX / 2, 0, PAN_MAX);
    const start = focus > PAN_MAX / 2 ? 0 : PAN_MAX;
    const t = Phaser.Math.Easing.Sine.InOut(Math.min(1, (this.elapsedSec * 1000) / PAN_MS));
    const top = Math.round(start + (focus - start) * t);
    this.panelImage.setCrop(0, top, GAME_WIDTH, PANEL_H).setY(PANEL_TOP - top);
  }

  private getSkipHintLabel(): string {
    return `CLICK/${formatPromptGlyph('attack')}: NEXT  ${formatPromptGlyph('pause')}: SKIP`;
  }

  private syncPortraitFrame(dtMs: number): void {
    const line = this.def.lines[this.lineIdx];
    if (!line) return;
    const animKey = resolvePortraitAnimKey(this, line.portraitKey);

    if (animKey) {
      // Smooth 3-state vowel/syllable-aware mouth envelope (0->1->2->1->0), Brian-only calm blinks, zero f3 strobing!
      const desired = this.portraitTalk.update(dtMs, line.text, this.charCount, this.lineDone);
      if (this.portrait.texture.key !== animKey || Number(this.portrait.frame.name) !== desired) {
        this.portrait.setTexture(animKey, desired);
        this.portrait.setDisplaySize(PORTRAIT_DIM, PORTRAIT_DIM);
      }
      // Rock-steady portrait framing on animated strips (zero fidgety vertical bounce!)
      this.portrait.y = DLG_Y;
    } else if (this.portrait.texture.key !== line.portraitKey) {
      this.portrait.setTexture(line.portraitKey);
      this.portrait.setDisplaySize(PORTRAIT_DIM, PORTRAIT_DIM);
      this.portrait.y = DLG_Y;
    }

    // Subtle calm speaker border glow while active
    if (!this.lineDone) {
      this.frameBorder.setStrokeStyle(2, line.accentColor, 0.8 + 0.2 * Math.abs(Math.sin(this.elapsedSec * 4.5)));
    } else {
      this.frameBorder.setStrokeStyle(2, line.accentColor, 1);
    }
  }

  private loadLine(): void {
    const line = this.def.lines[this.lineIdx];
    if (!line) {
      this.finish();
      return;
    }
    this.charCount = 0;
    this.typeDelayMs = 24;
    this.lineDone = false;
    this.portraitTalk.startLine(line.portraitKey, line.text, 0);
    this.nextHint.setVisible(false);

    const dlgBox = this.children.getByName('dlg-box') as Phaser.GameObjects.Rectangle | null;
    if (dlgBox) {
      if (line.style === 'baki_narrator') {
        dlgBox.setFillStyle(0x21080c, 0.96);
        dlgBox.setStrokeStyle(2, 0xef4444);
        this.cameras?.main?.shake(150, 0.0045);
      } else if (line.style === 'corvid_mystic') {
        dlgBox.setFillStyle(0x160d2a, 0.96);
        dlgBox.setStrokeStyle(2, 0xa855f7);
      } else {
        dlgBox.setFillStyle(0x101324, 0.96);
        dlgBox.setStrokeStyle(2, 0x5c6896);
      }
    }

    const animKey = resolvePortraitAnimKey(this, line.portraitKey);
    this.portrait.setTexture(animKey ?? line.portraitKey, animKey ? 0 : undefined);
    this.portrait.setDisplaySize(PORTRAIT_DIM, PORTRAIT_DIM);

    const leftSide = line.side === 'left';
    const px = leftSide ? PORTRAIT_X : GAME_WIDTH - PORTRAIT_X;
    this.frameBorder.setPosition(px, DLG_Y);
    this.frameBorder.setStrokeStyle(2, line.accentColor);
    this.portrait.setPosition(px, DLG_Y);
    this.frameBorder.setScale(1);

    const isHeroPortrait =
      line.portraitKey.includes('danny') || line.portraitKey.includes('arin') || line.portraitKey.includes('brian');
    this.portrait.setFlipX(!leftSide && isHeroPortrait);

    const textX = leftSide ? TEXT_X : 22;
    this.speakerText.setPosition(textX, DLG_TOP + 8);
    this.speakerText.setText(line.style === 'baki_narrator' ? `[${line.speaker}]` : line.speaker);
    this.speakerText.setTint(line.accentColor);

    const hintBaseX = leftSide ? 456 : 366;
    this.lineCounterText.setPosition(hintBaseX, DLG_TOP + 10).setText(`${this.lineIdx + 1}/${this.def.lines.length}`);
    this.nextHintTween?.stop();
    this.nextHintTween = null;
    this.nextHint.setPosition(hintBaseX, DLG_Y + 39).setAlpha(1);
    this.nextHintTween = this.tweens.add({
      targets: this.nextHint,
      x: hintBaseX + 3,
      alpha: 0.35,
      duration: 380,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });

    this.bodyText.setPosition(textX, DLG_TOP + 27);
    this.bodyText.setText('');
  }

  private getCharCadenceDelay(ch: string, prevCh: string): number {
    if (ch === '.' || ch === '!' || ch === '?') {
      return prevCh === '.' ? 95 : 145;
    }
    if (ch === ',' || ch === ':') return 85;
    return 24;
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
    if (isSceneTransitioning(this)) return;
    fmSynth.sfx('menu_select');
    advanceAfterCutscene(this, this.def, 200);
  }

  public describeForFeedback(): SceneReport {
    const line = this.def.lines[this.lineIdx];
    return {
      summary: `CUTSCENE ${this.def.title} / LINE ${this.lineIdx + 1}`,
      cutscene: this.def.id,
      line: line && `${line.speaker}: ${line.text}`
    };
  }

  public update(_time: number, delta: number): void {
    const dtMs = Math.min(delta, 50);
    this.elapsedSec += dtMs / 1000;
    if (this.guardMs > 0) this.guardMs = Math.max(0, this.guardMs - dtMs);

    // The art is unloaded in the last frame of the fade-out, so leave it alone from there on
    if (isSceneTransitioning(this)) return;
    this.panPanel();

    const line = this.def.lines[this.lineIdx];
    if (!line) return;

    if (!this.lineDone) {
      this.typeDelayMs -= dtMs;
      while (this.typeDelayMs <= 0 && this.charCount < line.text.length) {
        const ch = line.text[this.charCount];
        const prevCh = this.charCount > 0 ? line.text[this.charCount - 1] : '';
        this.charCount += 1;
        this.bodyText.setText(line.text.slice(0, this.charCount));

        const isSilentPunct = ch === ' ' || (ch === '.' && prevCh === '.');
        if (!isSilentPunct && this.charCount % 3 === 0) {
          fmSynth.sfx('score_tick');
        }
        this.typeDelayMs += this.getCharCadenceDelay(ch, prevCh);
      }
      if (this.charCount >= line.text.length) {
        this.lineDone = true;
        this.nextHint.setVisible(true);
      }
    }

    this.syncPortraitFrame(dtMs);

    if (this.guardMs > 0) return;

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
