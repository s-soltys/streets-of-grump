import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import {
  CENTER_X,
  CENTER_Y,
  FONT_MED,
  FONT_SMALL,
  GAME_HEIGHT,
  GAME_VERSION_LABEL,
  GAME_WIDTH
} from '../config/display';
import { FEATURE_FLAG_CATALOG, featureFlags } from '../systems/FeatureFlags';
import { formatPromptGlyph, gamepadToast } from '../systems/GamepadToast';
import { InputManager } from '../systems/InputManager';
import { applyRetroCameraFilters, settingsStore } from '../systems/SettingsStore';
import { launchStage } from '../systems/StageRouter';
import type { PauseSceneData, StageSceneKey } from '../types/game';

export type { PauseSceneData };

type PauseSubMode = 'main' | 'options' | 'flags';

const MAIN_ITEMS = ['RESUME', 'OPTIONS', 'FEATURE FLAGS', 'RESTART STAGE', 'QUIT TO TITLE'] as const;
const FLAGS_VISIBLE_ROWS = 7;

/**
 * Parallel Pause overlay scene (480x360).
 * Launched via `scene.pause(parentSceneKey); scene.launch('PauseScene', { stageId, parentSceneKey });`
 * so Phaser timers, tweens, and animations inside any playable mode scene freeze cleanly.
 */
export class PauseScene extends Phaser.Scene {
  private inputMgr!: InputManager;
  private stageId = 'w1-1';
  private stageTitle = '';
  private parentSceneKey: StageSceneKey = 'StageScene';
  private hasHudScene = true;
  private mode: PauseSubMode = 'main';
  private cursor = 0;
  private flagScroll = 0;

  private panelContainer!: Phaser.GameObjects.Container;
  private upHeld = false;
  private downHeld = false;
  private leftHeld = false;
  private rightHeld = false;
  private guardMs = 160;

  constructor() {
    super({ key: 'PauseScene' });
  }

  public init(data: PauseSceneData): void {
    this.stageId = data?.stageId ?? 'w1-1';
    this.stageTitle = data?.stageTitle ?? '';
    this.parentSceneKey = data?.parentSceneKey ?? data?.sourceScene ?? 'StageScene';
    this.hasHudScene = data?.hasHudScene !== false;
    this.mode = 'main';
    this.cursor = 0;
    this.flagScroll = 0;
    this.upHeld = false;
    this.downHeld = false;
    this.leftHeld = false;
    this.rightHeld = false;
    this.guardMs = 160;
  }

  private setAudioMuffle(muffled: boolean): void {
    const engine = fmSynth as typeof fmSynth & { setPausedMuffle?: (paused: boolean) => void };
    engine.setPausedMuffle?.(muffled);
  }

  private playPauseSfx(): void {
    const sfx = fmSynth.sfx as (name: string) => void;
    sfx.call(fmSynth, 'pause_toggle');
  }

  private syncPauseAudioMuffle(): void {
    // Temporarily un-muffle inside Options so players live-auditioning AUDIO MIX / MUSIC VOL hear full spectrum
    this.setAudioMuffle(this.mode !== 'options');
  }

  public create(): void {
    this.inputMgr = new InputManager(this);
    if (this.cameras?.main) applyRetroCameraFilters(this, { overlay: true });
    this.syncPauseAudioMuffle();
    this.playPauseSfx();

    const onSync = () => {
      if (this.cameras?.main) applyRetroCameraFilters(this, { overlay: true });
      if (this.mode !== 'main') this.rebuildPanel();
    };
    const unsubSettings = settingsStore.subscribe(onSync);
    const unsubFlags = featureFlags.subscribe(onSync);
    const detachToast = gamepadToast.attachToScene(this);
    const unsubPad = gamepadToast.subscribe(() => {
      if (this.panelContainer?.active) this.rebuildPanel();
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.setAudioMuffle(false);
      unsubSettings();
      unsubFlags();
      unsubPad();
      detachToast();
    });

    this.add.rectangle(CENTER_X, CENTER_Y, GAME_WIDTH, GAME_HEIGHT, 0x05060e, 0.74);
    this.panelContainer = this.add.container(0, 0);
    this.rebuildPanel();
  }

  private resumeStage(): void {
    this.setAudioMuffle(false);
    this.playPauseSfx();
    if (this.hasHudScene && this.scene.isPaused('HudScene')) {
      this.scene.resume('HudScene');
    }
    this.scene.resume(this.parentSceneKey);
    this.scene.stop();
  }

  private restartStage(): void {
    this.setAudioMuffle(false);
    fmSynth.sfx('menu_select');
    if (this.hasHudScene) this.scene.stop('HudScene');
    this.scene.stop(this.parentSceneKey);
    launchStage(this, this.stageId, { stageId: this.stageId }, { transitionMs: 0 });
  }

  private quitToTitle(): void {
    this.setAudioMuffle(false);
    fmSynth.sfx('menu_select');
    window.dispatchEvent(new CustomEvent('sog:stage-change', { detail: GAME_VERSION_LABEL }));
    if (this.hasHudScene) this.scene.stop('HudScene');
    this.scene.stop(this.parentSceneKey);
    this.scene.start('TitleScene');
  }

  private panelRows: Array<{
    index: number;
    text: Phaser.GameObjects.BitmapText;
    baseLabel: string;
    normalColor: number;
    selectedColor: number;
  }> = [];
  private flagScrollText: Phaser.GameObjects.BitmapText | null = null;
  private flagDescText: Phaser.GameObjects.BitmapText | null = null;

  private getFlagDesc(cursorIdx: number): string {
    const activeMeta = cursorIdx < FEATURE_FLAG_CATALOG.length ? FEATURE_FLAG_CATALOG[cursorIdx] : null;
    if (activeMeta) return activeMeta.description.toUpperCase();
    return cursorIdx === FEATURE_FLAG_CATALOG.length
      ? `RESTORE ALL ${FEATURE_FLAG_CATALOG.length} FEATURE FLAGS TO V2.0 MODERN-RETRO DEFAULTS.`
      : 'RETURN TO MAIN PAUSE MENU.';
  }

  private refreshPanelHighlight(): void {
    for (const row of this.panelRows) {
      const sel = row.index === this.cursor;
      row.text.setText(`${sel ? '>' : ' '} ${row.baseLabel}`);
      row.text.setTint(sel ? row.selectedColor : row.normalColor);
    }
    if (this.mode === 'flags') {
      const totalRows = FEATURE_FLAG_CATALOG.length + 2;
      if (this.flagScrollText) {
        const scrollHint = `${this.flagScroll > 0 ? '^ ' : '  '}${this.cursor + 1}/${totalRows}${
          this.flagScroll + FLAGS_VISIBLE_ROWS < totalRows ? ' v' : '  '
        }`;
        this.flagScrollText.setText(scrollHint);
      }
      if (this.flagDescText) {
        this.flagDescText.setText(this.getFlagDesc(this.cursor));
      }
    }
  }

  private rebuildPanel(): void {
    this.panelContainer.removeAll(true);
    this.panelRows = [];
    this.flagScrollText = null;
    this.flagDescText = null;

    if (this.mode === 'main') {
      const box = this.add.rectangle(CENTER_X, CENTER_Y, 276, 206, 0x0e1122, 0.96).setStrokeStyle(2, 0xf5b942);
      const title = this.add.bitmapText(CENTER_X, 102, FONT_SMALL, 'PAUSED', 24).setOrigin(0.5).setTint(0xffcf44);
      this.panelContainer.add([box, title]);
      if (this.stageTitle) {
        this.panelContainer.add(
          this.add.bitmapText(CENTER_X, 126, FONT_SMALL, this.stageTitle.slice(0, 28), 8).setOrigin(0.5).setTint(0x48e0f0)
        );
      }

      MAIN_ITEMS.forEach((baseLabel, i) => {
        const y = 148 + i * 24;
        const sel = i === this.cursor;
        const txt = this.add
          .bitmapText(CENTER_X, y, FONT_MED, `${sel ? '>' : ' '} ${baseLabel}`, 12)
          .setOrigin(0.5)
          .setTint(sel ? 0xffcf44 : 0xdbe2f4);
        this.panelRows.push({ index: i, text: txt, baseLabel, normalColor: 0xdbe2f4, selectedColor: 0xffcf44 });
        const zone = this.add.rectangle(CENTER_X, y, 240, 20, 0x000000, 0).setInteractive({ useHandCursor: true });
        zone.on(Phaser.Input.Events.POINTER_OVER, () => {
          if (this.cursor !== i) {
            this.cursor = i;
            fmSynth.sfx('menu_move');
            this.refreshPanelHighlight();
          }
        });
        zone.on(Phaser.Input.Events.POINTER_DOWN, () => {
          this.cursor = i;
          this.activateMain();
        });
        this.panelContainer.add([txt, zone]);
      });

      this.panelContainer.add(
        this.add
          .bitmapText(
            CENTER_X,
            270,
            FONT_SMALL,
            `${formatPromptGlyph('pause')}/${formatPromptGlyph('jump')}: RESUME  ${formatPromptGlyph('attack')}: OK`,
            8
          )
          .setOrigin(0.5)
          .setTint(0x8e98b8)
      );
      return;
    }

    if (this.mode === 'options') {
      const s = settingsStore.get();
      const modernAudio = featureFlags.isEnabled('modernAudioMix');
      const vdpOn = s.vdpQuantize || !featureFlags.isEnabled('modernColorDepth');
      const rows = [
        `AUDIO MIX : ${modernAudio ? 'MODERN' : 'CLASSIC 16B'}`,
        `AUDIO     : ${s.muted ? 'MUTED' : 'ON'}`,
        `MUSIC VOL : < ${Math.round(s.musicVol * 100)}% >`,
        `SFX VOL   : < ${Math.round(s.sfxVol * 100)}% >`,
        `CRT LINES : ${s.crt ? 'ON' : 'OFF'}`,
        `9-BIT VDP : ${vdpOn ? 'ON' : 'OFF'}`,
        `DIFFICULTY: ${s.difficulty.toUpperCase()}`,
        'BACK'
      ];

      const box = this.add.rectangle(CENTER_X, CENTER_Y, 376, 254, 0x0e1122, 0.97).setStrokeStyle(2, 0x48e0f0);
      const head = this.add.bitmapText(CENTER_X, 74, FONT_MED, 'ARCADE OPTIONS', 12).setOrigin(0.5).setTint(0x48e0f0);
      this.panelContainer.add([box, head]);

      rows.forEach((baseLabel, i) => {
        const y = 104 + i * 22;
        const sel = i === this.cursor;
        const txt = this.add
          .bitmapText(CENTER_X, y, FONT_MED, `${sel ? '>' : ' '} ${baseLabel}`, 12)
          .setOrigin(0.5)
          .setTint(sel ? 0xffcf44 : 0xdbe2f4);
        this.panelRows.push({ index: i, text: txt, baseLabel, normalColor: 0xdbe2f4, selectedColor: 0xffcf44 });
        const zone = this.add.rectangle(CENTER_X, y, 344, 19, 0x000000, 0).setInteractive({ useHandCursor: true });
        zone.on(Phaser.Input.Events.POINTER_OVER, () => {
          if (this.cursor !== i) {
            this.cursor = i;
            fmSynth.sfx('menu_move');
            this.refreshPanelHighlight();
          }
        });
        zone.on(Phaser.Input.Events.POINTER_DOWN, () => {
          this.cursor = i;
          this.activateOption(1);
        });
        this.panelContainer.add([txt, zone]);
      });

      this.panelContainer.add(
        this.add
          .bitmapText(
            CENTER_X,
            292,
            FONT_SMALL,
            `LEFT/RIGHT: VOL  ${formatPromptGlyph('attack')}: TOGGLE  ${formatPromptGlyph('jump')}: BACK`,
            8
          )
          .setOrigin(0.5)
          .setTint(0x8e98b8)
      );
      return;
    }

    // FEATURE FLAGS scrollable panel (all flags + RESET DEFAULTS + BACK)
    const totalRows = FEATURE_FLAG_CATALOG.length + 2;
    if (this.cursor < this.flagScroll) this.flagScroll = this.cursor;
    if (this.cursor >= this.flagScroll + FLAGS_VISIBLE_ROWS) {
      this.flagScroll = this.cursor - FLAGS_VISIBLE_ROWS + 1;
    }
    this.flagScroll = Math.max(0, Math.min(totalRows - FLAGS_VISIBLE_ROWS, this.flagScroll));

    const box = this.add.rectangle(CENTER_X, CENTER_Y, 432, 286, 0x0e1122, 0.97).setStrokeStyle(2, 0xc084fc);
    const head = this.add.bitmapText(CENTER_X, 58, FONT_MED, 'FEATURE FLAGS (LIVE)', 12).setOrigin(0.5).setTint(0xc084fc);
    this.panelContainer.add([box, head]);

    for (let slot = 0; slot < FLAGS_VISIBLE_ROWS; slot++) {
      const idx = this.flagScroll + slot;
      if (idx >= totalRows) break;
      const y = 90 + slot * 24;
      const sel = idx === this.cursor;

      if (idx < FEATURE_FLAG_CATALOG.length) {
        const meta = FEATURE_FLAG_CATALOG[idx];
        const enabled = featureFlags.isEnabled(meta.key);
        const expTag = meta.experimental ? ' [EXP]' : '';
        const baseLabel = `${meta.label}${expTag}`;
        const stateText = enabled ? '[ON]' : '[OFF]';

        const lbl = this.add
          .bitmapText(44, y, FONT_MED, `${sel ? '>' : ' '} ${baseLabel}`, 12)
          .setOrigin(0, 0.5)
          .setTint(sel ? 0xffcf44 : 0xdbe2f4);
        this.panelRows.push({ index: idx, text: lbl, baseLabel, normalColor: 0xdbe2f4, selectedColor: 0xffcf44 });
        const st = this.add
          .bitmapText(436, y, FONT_MED, stateText, 12)
          .setOrigin(1, 0.5)
          .setTint(enabled ? 0x3be07e : 0x7c86a8);
        const zone = this.add.rectangle(CENTER_X, y, 404, 21, 0x000000, 0).setInteractive({ useHandCursor: true });
        zone.on(Phaser.Input.Events.POINTER_OVER, () => {
          if (this.cursor !== idx) {
            this.cursor = idx;
            fmSynth.sfx('menu_move');
            this.refreshPanelHighlight();
          }
        });
        zone.on(Phaser.Input.Events.POINTER_DOWN, () => {
          this.cursor = idx;
          this.activateFlag();
        });
        this.panelContainer.add([lbl, st, zone]);
      } else {
        const isReset = idx === FEATURE_FLAG_CATALOG.length;
        const baseLabel = isReset ? 'RESET ALL FLAGS TO DEFAULTS' : 'BACK TO PAUSE';
        const selectedColor = isReset ? 0xf97316 : 0xffcf44;
        const lbl = this.add
          .bitmapText(CENTER_X, y, FONT_MED, `${sel ? '>' : ' '} ${baseLabel}`, 12)
          .setOrigin(0.5)
          .setTint(sel ? selectedColor : 0xbac4df);
        this.panelRows.push({ index: idx, text: lbl, baseLabel, normalColor: 0xbac4df, selectedColor });
        const zone = this.add.rectangle(CENTER_X, y, 390, 21, 0x000000, 0).setInteractive({ useHandCursor: true });
        zone.on(Phaser.Input.Events.POINTER_OVER, () => {
          if (this.cursor !== idx) {
            this.cursor = idx;
            fmSynth.sfx('menu_move');
            this.refreshPanelHighlight();
          }
        });
        zone.on(Phaser.Input.Events.POINTER_DOWN, () => {
          this.cursor = idx;
          this.activateFlag();
        });
        this.panelContainer.add([lbl, zone]);
      }
    }

    // Scroll markers + active flag description footer
    const scrollHint = `${this.flagScroll > 0 ? '^ ' : '  '}${this.cursor + 1}/${totalRows}${
      this.flagScroll + FLAGS_VISIBLE_ROWS < totalRows ? ' v' : '  '
    }`;
    this.flagScrollText = this.add.bitmapText(436, 58, FONT_SMALL, scrollHint, 8).setOrigin(1, 0.5).setTint(0x9ca4c0);
    this.panelContainer.add(this.flagScrollText);

    const descBg = this.add.rectangle(CENTER_X, 278, 404, 34, 0x090b16, 0.92).setStrokeStyle(1, 0x3b4466);
    this.flagDescText = this.add
      .bitmapText(48, 266, FONT_SMALL, this.getFlagDesc(this.cursor), 8)
      .setMaxWidth(384)
      .setTint(0x9be2ff);
    const footer = this.add
      .bitmapText(
        CENTER_X,
        308,
        FONT_SMALL,
        `UP/DOWN: BROWSE  ${formatPromptGlyph('attack')}: TOGGLE  ${formatPromptGlyph('jump')}: BACK`,
        8
      )
      .setOrigin(0.5)
      .setTint(0x8e98b8);
    this.panelContainer.add([descBg, this.flagDescText, footer]);
  }

  private activateMain(): void {
    if (this.cursor === 0) {
      this.resumeStage();
    } else if (this.cursor === 1) {
      fmSynth.sfx('menu_select');
      this.mode = 'options';
      this.cursor = 0;
      this.syncPauseAudioMuffle();
      this.rebuildPanel();
    } else if (this.cursor === 2) {
      fmSynth.sfx('menu_select');
      this.mode = 'flags';
      this.cursor = 0;
      this.flagScroll = 0;
      this.syncPauseAudioMuffle();
      this.rebuildPanel();
    } else if (this.cursor === 3) {
      this.restartStage();
    } else {
      this.quitToTitle();
    }
  }

  private activateOption(dir: 1 | -1): void {
    const s = settingsStore.get();
    fmSynth.sfx('menu_select');
    if (this.cursor === 0) {
      featureFlags.toggle('modernAudioMix');
    } else if (this.cursor === 1) {
      settingsStore.update({ muted: !s.muted });
    } else if (this.cursor === 2) {
      const next = Math.max(0, Math.min(1, Math.round((s.musicVol + dir * 0.1) * 10) / 10));
      settingsStore.update({ musicVol: next });
    } else if (this.cursor === 3) {
      const next = Math.max(0, Math.min(1, Math.round((s.sfxVol + dir * 0.1) * 10) / 10));
      settingsStore.update({ sfxVol: next });
    } else if (this.cursor === 4) {
      settingsStore.update({ crt: !s.crt });
    } else if (this.cursor === 5) {
      settingsStore.update({ vdpQuantize: !s.vdpQuantize });
    } else if (this.cursor === 6) {
      settingsStore.setDifficulty(s.difficulty === 'normal' ? 'hard' : 'normal');
    } else {
      this.mode = 'main';
      this.cursor = 1;
      this.syncPauseAudioMuffle();
      this.rebuildPanel();
    }
  }

  private activateFlag(): void {
    fmSynth.sfx('menu_select');
    if (this.cursor < FEATURE_FLAG_CATALOG.length) {
      featureFlags.toggle(FEATURE_FLAG_CATALOG[this.cursor].key);
    } else if (this.cursor === FEATURE_FLAG_CATALOG.length) {
      // resetAll() triggers onSync -> rebuildPanel() automatically
      featureFlags.resetAll();
    } else {
      this.mode = 'main';
      this.cursor = 2;
      this.syncPauseAudioMuffle();
      this.rebuildPanel();
    }
  }

  public update(_time: number, delta: number): void {
    const dtMs = Math.min(delta, 50);
    if (this.guardMs > 0) {
      this.guardMs -= dtMs;
      return;
    }

    const inp = this.inputMgr.poll(0, false, this.time.now);
    const up = inp.moveY < 0 && !this.upHeld;
    const down = inp.moveY > 0 && !this.downHeld;
    const left = inp.moveX < 0 && !this.leftHeld;
    const right = inp.moveX > 0 && !this.rightHeld;
    this.upHeld = inp.moveY < 0;
    this.downHeld = inp.moveY > 0;
    this.leftHeld = inp.moveX < 0;
    this.rightHeld = inp.moveX > 0;

    if (this.mode === 'main') {
      if (up) {
        this.cursor = (this.cursor + MAIN_ITEMS.length - 1) % MAIN_ITEMS.length;
        fmSynth.sfx('menu_move');
        this.refreshPanelHighlight();
      } else if (down) {
        this.cursor = (this.cursor + 1) % MAIN_ITEMS.length;
        fmSynth.sfx('menu_move');
        this.refreshPanelHighlight();
      }
      if (this.inputMgr.isEscJustDown() || inp.justJump) {
        this.resumeStage();
      } else if (inp.justAttack || inp.justStart) {
        this.activateMain();
      }
      return;
    }

    if (this.mode === 'options') {
      const count = 8;
      if (up) {
        this.cursor = (this.cursor + count - 1) % count;
        fmSynth.sfx('menu_move');
        this.refreshPanelHighlight();
      } else if (down) {
        this.cursor = (this.cursor + 1) % count;
        fmSynth.sfx('menu_move');
        this.refreshPanelHighlight();
      } else if (left && (this.cursor === 2 || this.cursor === 3 || this.cursor === 0 || this.cursor === 6)) {
        this.activateOption(-1);
      } else if (right && (this.cursor === 2 || this.cursor === 3 || this.cursor === 0 || this.cursor === 6)) {
        this.activateOption(1);
      }
      if (this.inputMgr.isEscJustDown() || inp.justJump) {
        fmSynth.sfx('menu_move');
        this.mode = 'main';
        this.cursor = 1;
        this.syncPauseAudioMuffle();
        this.rebuildPanel();
      } else if (inp.justAttack || inp.justStart) {
        this.activateOption(1);
      }
      return;
    }

    // flags mode
    const total = FEATURE_FLAG_CATALOG.length + 2;
    if (up) {
      this.cursor = (this.cursor + total - 1) % total;
      fmSynth.sfx('menu_move');
      if (this.cursor < this.flagScroll || this.cursor >= this.flagScroll + FLAGS_VISIBLE_ROWS) {
        this.rebuildPanel();
      } else {
        this.refreshPanelHighlight();
      }
    } else if (down) {
      this.cursor = (this.cursor + 1) % total;
      fmSynth.sfx('menu_move');
      if (this.cursor < this.flagScroll || this.cursor >= this.flagScroll + FLAGS_VISIBLE_ROWS) {
        this.rebuildPanel();
      } else {
        this.refreshPanelHighlight();
      }
    } else if ((left || right) && this.cursor < FEATURE_FLAG_CATALOG.length) {
      this.activateFlag();
    }
    if (this.inputMgr.isEscJustDown() || inp.justJump) {
      fmSynth.sfx('menu_move');
      this.mode = 'main';
      this.cursor = 2;
      this.syncPauseAudioMuffle();
      this.rebuildPanel();
    } else if (inp.justAttack || inp.justStart) {
      this.activateFlag();
    }
  }
}
