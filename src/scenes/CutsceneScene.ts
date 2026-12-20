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
import { formatPromptGlyph, gamepadToast } from '../systems/GamepadToast';
import { InputManager } from '../systems/InputManager';
import {
  applyRetroCameraFilters,
  isSceneTransitioning,
  playStageWipeIn,
  settingsStore
} from '../systems/SettingsStore';
import { advanceAfterCutscene } from '../systems/StageRouter';
import type { CutsceneDef, CutsceneLine } from '../types/game';

interface CutsceneInitData {
  cutsceneId?: string;
}

const PORTRAIT_BASE_Y = 268;
const PANEL_BASE_X = CENTER_X;
const PANEL_BASE_Y = 112;

/** Calm syllable mouth-dwell cadence (185ms -> ~2.7 open/close cycles/sec, zero rapid flashing!) */
const TALK_SYLLABLE_DWELL_MS = 185;
/** Natural calm idle blink interval (5.4s with 140ms blink hold) */
const IDLE_BLINK_MIN_MS = 4600;
const IDLE_BLINK_SPAN_MS = 2200;
const IDLE_BLINK_HOLD_MS = 140;

const PORTRAIT_ANIM_MAP: Readonly<Record<string, string>> = {
  'portrait-danny': 'portrait-danny-anim',
  'portrait-brian': 'portrait-brian-anim',
  'portrait-arin': 'portrait-arin-anim',
  'portrait-boss_cone': 'portrait-boss-conehead-anim',
  'portrait-boss_sven': 'portrait-boss-sven-anim',
  'portrait-boss_baki': 'portrait-boss-baki-anim',
  'portrait-boss_yujiro': 'portrait-boss-yujiro-anim',
  'portrait-jk': 'portrait-boss-jk-anim',
  'portrait-corvid_elder': 'portrait-corvid-elder-anim'
};

const DRAMATIC_CUE_RE = /\b(ENOUGH|NOOO|GET OUT|FINAL DRAFT|DEMON BACK|RAGE|GLORY|RETCON|KUKUKU|SHADOW)\b/;

export class CutsceneScene extends Phaser.Scene {
  private inputMgr!: InputManager;
  private def!: CutsceneDef;
  private lineIdx = 0;
  private charCount = 0;
  private typeDelayMs = 0;
  private lineDone = false;
  private guardMs = 220;
  private elapsedSec = 0;
  private talkFrame: 0 | 1 | 2 = 0;
  private talkDwellMs = 0;
  private idleBlinkCountdownMs = 5200;
  private idleBlinkHoldMs = 0;

  private panelImage!: Phaser.GameObjects.Image;
  private speakerText!: Phaser.GameObjects.BitmapText;
  private bodyText!: Phaser.GameObjects.BitmapText;
  private lineCounterText!: Phaser.GameObjects.BitmapText;
  private portrait!: Phaser.GameObjects.Image;
  private frameBorder!: Phaser.GameObjects.Rectangle;
  private nextHint!: Phaser.GameObjects.BitmapText;
  private skipHint!: Phaser.GameObjects.BitmapText;

  constructor() {
    super({ key: 'CutsceneScene' });
  }

  public init(data: CutsceneInitData): void {
    const id = data?.cutsceneId ?? 'intro';
    this.def = CUTSCENES[id] ?? CUTSCENES.intro;
    this.lineIdx = 0;
    this.charCount = 0;
    this.typeDelayMs = 0;
    this.lineDone = false;
    this.guardMs = 220;
    this.elapsedSec = 0;
    this.talkFrame = 0;
    this.talkDwellMs = 0;
    this.idleBlinkCountdownMs = IDLE_BLINK_MIN_MS + Math.floor(Math.random() * IDLE_BLINK_SPAN_MS);
    this.idleBlinkHoldMs = 0;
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
    const unsubPad = gamepadToast.subscribe(() => {
      if (this.skipHint?.active) {
        this.skipHint.setText(this.getSkipHintLabel());
      }
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsub();
      unsubPad();
      detachToast();
    });

    this.add.rectangle(CENTER_X, CENTER_Y, GAME_WIDTH, GAME_HEIGHT, 0x090a14);

    this.add.bitmapText(CENTER_X, 14, FONT_MED, this.def.title, 12).setOrigin(0.5).setTint(0xffcf44);
    this.panelImage = this.add.image(PANEL_BASE_X, PANEL_BASE_Y, this.def.panelKey).setDisplaySize(GAME_WIDTH, 168);

    const dlgBox = this.add
      .rectangle(CENTER_X, 268, 456, 122, 0x101324, 0.96)
      .setInteractive({ useHandCursor: true })
      .setName('dlg-box');
    dlgBox.setStrokeStyle(2, 0x5c6896);
    dlgBox.on(Phaser.Input.Events.POINTER_DOWN, () => {
      if (this.guardMs <= 0 && !isSceneTransitioning(this)) this.advance();
    });

    this.frameBorder = this.add.rectangle(68, PORTRAIT_BASE_Y, PORTRAIT_SIZE + 6, PORTRAIT_SIZE + 6, 0x0b0d18);
    this.frameBorder.setStrokeStyle(2, 0xf5b942);
    this.portrait = this.add
      .image(68, PORTRAIT_BASE_Y, this.def.lines[0].portraitKey)
      .setDisplaySize(PORTRAIT_SIZE, PORTRAIT_SIZE);

    this.speakerText = this.add.bitmapText(128, 216, FONT_MED, '', 12).setTint(0xffcf44);
    this.lineCounterText = this.add
      .bitmapText(456, 218, FONT_SMALL, '', 8)
      .setOrigin(1, 0)
      .setTint(0x7c86a8);
    this.bodyText = this.add.bitmapText(128, 236, FONT_MED, '', 12).setMaxWidth(322).setTint(0xf2f4fa);

    this.nextHint = this.add
      .bitmapText(456, 318, FONT_SMALL, 'NEXT>', 8)
      .setOrigin(1, 0.5)
      .setTint(0xffcf44)
      .setVisible(false);
    this.tweens.add({
      targets: this.nextHint,
      x: 459,
      alpha: 0.35,
      duration: 380,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });

    this.skipHint = this.add
      .bitmapText(CENTER_X, 346, FONT_SMALL, this.getSkipHintLabel(), 8)
      .setOrigin(0.5)
      .setTint(0x7c86a8)
      .setInteractive({ useHandCursor: true });
    this.skipHint.on(Phaser.Input.Events.POINTER_DOWN, () => {
      if (this.guardMs <= 0 && !isSceneTransitioning(this)) this.finish();
    });

    this.loadLine();
  }

  private getSkipHintLabel(): string {
    return `CLICK/${formatPromptGlyph('attack')}: NEXT  ${formatPromptGlyph('pause')}: SKIP`;
  }

  private resolvePortraitAnimKey(portraitKey: string): string | null {
    if (!featureFlags.isEnabled('animatedPortraits')) return null;
    const animKey = PORTRAIT_ANIM_MAP[portraitKey] ?? `${portraitKey}-anim`;
    return this.textures.exists(animKey) ? animKey : null;
  }

  private isDramaticLine(line: CutsceneLine): boolean {
    const trimmed = line.text.trimEnd();
    return (
      trimmed.endsWith('!') ||
      line.text.includes('?!') ||
      line.style === 'baki_narrator' ||
      line.style === 'corvid_mystic' ||
      DRAMATIC_CUE_RE.test(line.text)
    );
  }

  private syncPortraitFrame(dtMs: number): void {
    const line = this.def.lines[this.lineIdx];
    if (!line) return;
    const animKey = this.resolvePortraitAnimKey(line.portraitKey);
    const dramatic = this.isDramaticLine(line);
    const isSilentStageDir = line.text.trimStart().startsWith('...');

    if (animKey) {
      let desired: 0 | 1 | 2 = this.talkFrame;
      if (!this.lineDone) {
        if (isSilentStageDir) {
          // Ninja Brian silent stage-direction lines stay stoic & closed-mouth (no fidgeting!)
          desired = 0;
          this.talkDwellMs = TALK_SYLLABLE_DWELL_MS;
        } else {
          const ch = line.text[Math.max(0, this.charCount - 1)] ?? ' ';
          const isRest = ch === ' ' || ch === '.' || ch === ',' || ch === ':' || ch === '-';
          this.talkDwellMs -= dtMs;
          if (isRest) {
            if (this.talkDwellMs <= 0) {
              desired = dramatic && this.charCount > line.text.length * 0.72 ? 2 : 0;
              this.talkDwellMs = TALK_SYLLABLE_DWELL_MS;
            }
          } else if (this.talkDwellMs <= 0) {
            // Calm syllable cadence (185ms per open/close beat, never strobing per character!)
            if (dramatic && this.charCount > line.text.length * 0.68) {
              desired = this.talkFrame === 2 ? 1 : 2;
            } else {
              desired = this.talkFrame === 1 ? 0 : 1;
            }
            this.talkDwellMs = TALK_SYLLABLE_DWELL_MS;
          }
        }
      } else {
        // Line finished: serene resting pose (f0 neutral or f2 dramatic) with calm 4.6-6.8s natural blinks
        const restFrame: 0 | 2 = dramatic && !isSilentStageDir && this.charCount > 0 ? 2 : 0;
        if (this.idleBlinkHoldMs > 0) {
          this.idleBlinkHoldMs = Math.max(0, this.idleBlinkHoldMs - dtMs);
          desired = restFrame === 0 ? 1 : restFrame;
        } else {
          this.idleBlinkCountdownMs -= dtMs;
          if (this.idleBlinkCountdownMs <= 0) {
            this.idleBlinkHoldMs = IDLE_BLINK_HOLD_MS;
            this.idleBlinkCountdownMs = IDLE_BLINK_MIN_MS + Math.floor(Math.random() * IDLE_BLINK_SPAN_MS);
            desired = restFrame === 0 ? 1 : restFrame;
          } else {
            desired = restFrame;
          }
        }
      }

      this.talkFrame = desired;
      if (this.portrait.texture.key !== animKey || Number(this.portrait.frame.name) !== desired) {
        this.portrait.setTexture(animKey, desired);
        this.portrait.setDisplaySize(PORTRAIT_SIZE, PORTRAIT_SIZE);
      }
      // Rock-steady portrait framing on animated strips (zero fidgety vertical bounce!)
      this.portrait.y = PORTRAIT_BASE_Y;
    } else if (this.portrait.texture.key !== line.portraitKey) {
      this.portrait.setTexture(line.portraitKey);
      this.portrait.setDisplaySize(PORTRAIT_SIZE, PORTRAIT_SIZE);
      this.portrait.y = PORTRAIT_BASE_Y;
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
    this.talkFrame = 0;
    this.talkDwellMs = 40;
    this.idleBlinkCountdownMs = IDLE_BLINK_MIN_MS + Math.floor(Math.random() * IDLE_BLINK_SPAN_MS);
    this.idleBlinkHoldMs = 0;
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

    const animKey = this.resolvePortraitAnimKey(line.portraitKey);
    this.portrait.setTexture(animKey ?? line.portraitKey, animKey ? 0 : undefined);
    this.portrait.setDisplaySize(PORTRAIT_SIZE, PORTRAIT_SIZE);

    const leftSide = line.side === 'left';
    const px = leftSide ? 68 : GAME_WIDTH - 68;
    this.frameBorder.setPosition(px, PORTRAIT_BASE_Y);
    this.frameBorder.setStrokeStyle(2, line.accentColor);
    this.portrait.setPosition(px, PORTRAIT_BASE_Y);

    const isHeroPortrait =
      line.portraitKey.includes('danny') || line.portraitKey.includes('arin') || line.portraitKey.includes('brian');
    this.portrait.setFlipX(!leftSide && isHeroPortrait);

    const textX = leftSide ? 128 : 24;
    this.speakerText.setPosition(textX, 216);
    this.speakerText.setText(line.style === 'baki_narrator' ? `[${line.speaker}]` : line.speaker);
    this.speakerText.setTint(line.accentColor);

    this.lineCounterText.setPosition(leftSide ? 456 : 352, 218).setText(`${this.lineIdx + 1}/${this.def.lines.length}`);
    this.nextHint.setPosition(leftSide ? 456 : 352, 318);

    this.bodyText.setPosition(textX, 236);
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

  public update(_time: number, delta: number): void {
    const dtMs = Math.min(delta, 50);
    this.elapsedSec += dtMs / 1000;
    if (this.guardMs > 0) this.guardMs = Math.max(0, this.guardMs - dtMs);

    // Subtle Ken Burns breathing drift on storyboard panel (enhancedAtmosphere + non-Pi)
    if (featureFlags.isEnabled('enhancedAtmosphere') && !featureFlags.isEnabled('piPerformanceMode')) {
      this.panelImage.x = PANEL_BASE_X + Math.sin(this.elapsedSec * 0.45) * 2.5;
      this.panelImage.y = PANEL_BASE_Y + Math.cos(this.elapsedSec * 0.35) * 1.2;
    } else {
      this.panelImage.setPosition(PANEL_BASE_X, PANEL_BASE_Y);
    }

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

    if (this.guardMs > 0 || isSceneTransitioning(this)) return;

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
