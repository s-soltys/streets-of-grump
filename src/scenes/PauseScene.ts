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
import { featureFlags } from '../systems/FeatureFlags';
import { formatPromptGlyph, gamepadToast } from '../systems/GamepadToast';
import { InputManager } from '../systems/InputManager';
import { applyRetroCameraFilters, settingsStore } from '../systems/SettingsStore';
import { launchStage } from '../systems/StageRouter';
import type { PauseSceneData, StageSceneKey } from '../types/game';

export type { PauseSceneData };

type PauseSubMode = 'main' | 'controls' | 'options';

const MAIN_ITEMS = ['RESUME', 'CONTROLS', 'OPTIONS', 'RESTART STAGE', 'QUIT TO TITLE'] as const;
const OPTIONS_COUNT = 10;

interface PauseRowItem {
  index: number;
  text: Phaser.GameObjects.BitmapText;
  valueText?: Phaser.GameObjects.BitmapText;
  baseLabel: string;
  normalColor: number;
  selectedColor: number;
  valueNormalColor?: number;
  valueSelectedColor?: number;
}

/**
 * Parallel Pause overlay scene (480x360).
 * Launched via `scene.pause(parentSceneKey); scene.launch('PauseScene', { stageId, parentSceneKey });`
 * so Phaser timers, tweens, and animations inside any playable mode scene freeze cleanly.
 */
export class PauseScene extends Phaser.Scene {
  private inputMgr!: InputManager;
  private escKey: Phaser.Input.Keyboard.Key | null = null;
  private enterKey: Phaser.Input.Keyboard.Key | null = null;
  private stageId = 'w1-1';
  private stageTitle = '';
  private parentSceneKey: StageSceneKey = 'StageScene';
  private hasHudScene = true;
  private mode: PauseSubMode = 'main';
  private cursor = 0;

  private panelContainer!: Phaser.GameObjects.Container;
  private panelRows: PauseRowItem[] = [];
  private upHeld = false;
  private downHeld = false;
  private leftHeld = false;
  private rightHeld = false;
  private guardMs = 110;
  private awaitRelease = true;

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
    this.upHeld = false;
    this.downHeld = false;
    this.leftHeld = false;
    this.rightHeld = false;
    this.guardMs = 110;
    this.awaitRelease = true;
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

  private isPauseTriggerHeld(): boolean {
    if (this.escKey?.isDown || this.enterKey?.isDown) return true;
    const pads = this.input.gamepad?.gamepads;
    if (pads) {
      for (const pad of pads) {
        if (pad?.connected && pad.buttons?.[9]?.pressed) return true;
      }
    }
    return false;
  }

  public create(): void {
    this.inputMgr = new InputManager(this);
    const kb = this.input.keyboard;
    this.escKey = kb ? kb.addKey(Phaser.Input.Keyboard.KeyCodes.ESC, false, false) : null;
    this.enterKey = kb ? kb.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER, false, false) : null;

    if (this.cameras?.main) applyRetroCameraFilters(this, { overlay: true });
    this.syncPauseAudioMuffle();
    this.playPauseSfx();

    const onSync = () => {
      if (this.cameras?.main) applyRetroCameraFilters(this, { overlay: true });
      if (this.mode === 'options') this.rebuildPanel();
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

    this.add.rectangle(CENTER_X, CENTER_Y, GAME_WIDTH, GAME_HEIGHT, 0x05060e, 0.76);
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

  private refreshPanelHighlight(): void {
    for (const row of this.panelRows) {
      const sel = row.index === this.cursor;
      row.text.setText(`${sel ? '>' : ' '} ${row.baseLabel}`);
      row.text.setTint(sel ? row.selectedColor : row.normalColor);
      if (row.valueText) {
        row.valueText.setTint(sel ? (row.valueSelectedColor ?? 0xffcf44) : (row.valueNormalColor ?? 0xdbe2f4));
      }
    }
  }

  private rebuildPanel(): void {
    this.panelContainer.removeAll(true);
    this.panelRows = [];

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

    if (this.mode === 'controls') {
      const padOn = gamepadToast.isConnected();
      const box = this.add.rectangle(CENTER_X, CENTER_Y, 438, 284, 0x0e1122, 0.97).setStrokeStyle(2, 0xf5b942);
      this.panelContainer.add(box);

      this.panelContainer.add([
        this.add.bitmapText(40, 56, FONT_MED, 'CONTROLS', 12).setOrigin(0, 0.5).setTint(0xffcf44),
        this.add
          .bitmapText(440, 56, FONT_SMALL, padOn ? '[GAMEPAD / GAMEPI]' : '[KEYBOARD]', 8)
          .setOrigin(1, 0.5)
          .setTint(padOn ? 0x3be07e : 0x48e0f0),
        this.add.rectangle(CENTER_X, 68, 404, 1, 0x3b4466)
      ]);

      const bindings: ReadonlyArray<readonly [string, string]> = [
        ['MOVE / SPRINT', padOn ? 'D-PAD / STICK (2X FWD: SPRINT)' : 'WASD / ARROWS (2X FWD: SPRINT)'],
        ['HIT / SHOOT / PICK', `${formatPromptGlyph('attack')} (HOLD: AUTO-FIRE IN RACES)`],
        ['JUMP / VAULT', `${formatPromptGlyph('jump')} (VAULT LIGHTNING IN W3-R)`],
        ['SPECIAL / TURBO', `${formatPromptGlyph('special')} (STAR METER / RACE TURBO)`],
        ['DODGE ROLL', `${formatPromptGlyph('dodge')} OR 2X UP/DOWN`],
        ['TAG ASSIST', `${formatPromptGlyph('assist')} (SUMMON PARTNER - 8S CD)`],
        ['THROW / BACK-HIT', `${formatPromptGlyph('throw')} OR HIT+JUMP`],
        ['SWAP HERO / PAUSE', `${formatPromptGlyph('swap')} SWAP   ${formatPromptGlyph('pause')} PAUSE`]
      ];

      bindings.forEach(([action, keys], idx) => {
        const y = 84 + idx * 18;
        this.panelContainer.add([
          this.add.bitmapText(40, y, FONT_SMALL, action, 8).setOrigin(0, 0.5).setTint(0x9ca4c0),
          this.add.bitmapText(440, y, FONT_SMALL, keys, 8).setOrigin(1, 0.5).setTint(0xf4f1e6)
        ]);
      });

      this.panelContainer.add([
        this.add.rectangle(CENTER_X, 224, 404, 1, 0x2a3250),
        this.add
          .bitmapText(CENTER_X, 238, FONT_SMALL, 'WEAPONS: BLASTERS, KUNAI & BOMBS - HIT FIRES/THROWS!', 8)
          .setOrigin(0.5)
          .setTint(0x48e0f0),
        this.add
          .bitmapText(CENTER_X, 252, FONT_SMALL, 'STAR METER: COMBOS CHARGE SPECIALS WITH ZERO HP COST!', 8)
          .setOrigin(0.5)
          .setTint(0xffcf44),
        this.add
          .bitmapText(CENTER_X, 266, FONT_SMALL, '2P CO-OP: P1 WASD+F/G/H   P2 ARROWS+NUM1/2/3', 8)
          .setOrigin(0.5)
          .setTint(0xffa4c4)
      ]);

      const backTxt = this.add
        .bitmapText(CENTER_X, 290, FONT_MED, '> BACK TO PAUSE', 12)
        .setOrigin(0.5)
        .setTint(0xffcf44);
      const backZone = this.add.rectangle(CENTER_X, 290, 260, 22, 0x000000, 0).setInteractive({ useHandCursor: true });
      backZone.on(Phaser.Input.Events.POINTER_DOWN, () => {
        fmSynth.sfx('menu_select');
        this.mode = 'main';
        this.cursor = 1;
        this.syncPauseAudioMuffle();
        this.rebuildPanel();
      });

      this.panelContainer.add([
        backTxt,
        backZone,
        this.add
          .bitmapText(
            CENTER_X,
            310,
            FONT_SMALL,
            `${formatPromptGlyph('attack')}/${formatPromptGlyph('jump')}/${formatPromptGlyph('pause')}: BACK`,
            8
          )
          .setOrigin(0.5)
          .setTint(0x8e98b8)
      ]);
      return;
    }

    // Retail Pause OPTIONS (clean 2-column alignment, surfacing 2P FRIENDLY FIRE + PI PERF MODE)
    const s = settingsStore.get();
    const modernAudio = featureFlags.isEnabled('modernAudioMix');
    const vdpOn = s.vdpQuantize || !featureFlags.isEnabled('modernColorDepth');
    const friendlyFire = featureFlags.isEnabled('coopFriendlyFire');
    const piPerf = featureFlags.isEnabled('piPerformanceMode');

    const rows: Array<{
      label: string;
      value: string;
      normalColor: number;
      selectedColor: number;
      valueNormalColor: number;
      valueSelectedColor: number;
    }> = [
      {
        label: 'AUDIO MIX',
        value: modernAudio ? 'MODERN' : 'CLASSIC 16B',
        normalColor: 0xdbe2f4,
        selectedColor: 0xffcf44,
        valueNormalColor: modernAudio ? 0x3be07e : 0x48e0f0,
        valueSelectedColor: 0xffcf44
      },
      {
        label: 'AUDIO',
        value: s.muted ? 'MUTED' : 'ON',
        normalColor: 0xdbe2f4,
        selectedColor: 0xffcf44,
        valueNormalColor: s.muted ? 0xf97316 : 0x3be07e,
        valueSelectedColor: 0xffcf44
      },
      {
        label: 'MUSIC VOL',
        value: `< ${Math.round(s.musicVol * 100)}% >`,
        normalColor: 0xdbe2f4,
        selectedColor: 0xffcf44,
        valueNormalColor: 0x48e0f0,
        valueSelectedColor: 0xffcf44
      },
      {
        label: 'SFX VOL',
        value: `< ${Math.round(s.sfxVol * 100)}% >`,
        normalColor: 0xdbe2f4,
        selectedColor: 0xffcf44,
        valueNormalColor: 0x48e0f0,
        valueSelectedColor: 0xffcf44
      },
      {
        label: 'CRT SCANLINES',
        value: s.crt ? 'ON' : 'OFF',
        normalColor: 0xdbe2f4,
        selectedColor: 0xffcf44,
        valueNormalColor: s.crt ? 0x3be07e : 0x7c86a8,
        valueSelectedColor: 0xffcf44
      },
      {
        label: '9-BIT VDP',
        value: vdpOn ? 'ON' : 'OFF',
        normalColor: 0xdbe2f4,
        selectedColor: 0xffcf44,
        valueNormalColor: vdpOn ? 0x3be07e : 0x7c86a8,
        valueSelectedColor: 0xffcf44
      },
      {
        label: '2P FRIENDLY FIRE',
        value: friendlyFire ? 'ON' : 'OFF',
        normalColor: 0xdbe2f4,
        selectedColor: 0xffcf44,
        valueNormalColor: friendlyFire ? 0xf97316 : 0x7c86a8,
        valueSelectedColor: 0xffcf44
      },
      {
        label: 'PI PERF MODE',
        value: piPerf ? 'ON' : 'OFF',
        normalColor: 0xdbe2f4,
        selectedColor: 0xffcf44,
        valueNormalColor: piPerf ? 0x3be07e : 0x7c86a8,
        valueSelectedColor: 0xffcf44
      },
      {
        label: 'DIFFICULTY',
        value: s.difficulty.toUpperCase(),
        normalColor: 0xdbe2f4,
        selectedColor: 0xffcf44,
        valueNormalColor: s.difficulty === 'hard' ? 0xf97316 : 0x48e0f0,
        valueSelectedColor: 0xffcf44
      },
      {
        label: 'BACK',
        value: '',
        normalColor: 0xbac4df,
        selectedColor: 0xffcf44,
        valueNormalColor: 0xbac4df,
        valueSelectedColor: 0xffcf44
      }
    ];

    const box = this.add.rectangle(CENTER_X, CENTER_Y, 412, 286, 0x0e1122, 0.97).setStrokeStyle(2, 0x48e0f0);
    const head = this.add.bitmapText(CENTER_X, 56, FONT_MED, 'ARCADE OPTIONS', 12).setOrigin(0.5).setTint(0x48e0f0);
    this.panelContainer.add([box, head]);

    rows.forEach((row, i) => {
      const y = 84 + i * 21;
      const sel = i === this.cursor;
      const lbl = this.add
        .bitmapText(52, y, FONT_MED, `${sel ? '>' : ' '} ${row.label}`, 12)
        .setOrigin(0, 0.5)
        .setTint(sel ? row.selectedColor : row.normalColor);
      let valTxt: Phaser.GameObjects.BitmapText | undefined;
      if (row.value) {
        valTxt = this.add
          .bitmapText(428, y, FONT_MED, row.value, 12)
          .setOrigin(1, 0.5)
          .setTint(sel ? row.valueSelectedColor : row.valueNormalColor);
      }
      this.panelRows.push({
        index: i,
        text: lbl,
        valueText: valTxt,
        baseLabel: row.label,
        normalColor: row.normalColor,
        selectedColor: row.selectedColor,
        valueNormalColor: row.valueNormalColor,
        valueSelectedColor: row.valueSelectedColor
      });
      const zone = this.add.rectangle(CENTER_X, y, 386, 19, 0x000000, 0).setInteractive({ useHandCursor: true });
      zone.on(Phaser.Input.Events.POINTER_OVER, () => {
        if (this.cursor !== i) {
          this.cursor = i;
          fmSynth.sfx('menu_move');
          this.refreshPanelHighlight();
        }
      });
      zone.on(Phaser.Input.Events.POINTER_DOWN, (pointer: Phaser.Input.Pointer) => {
        this.cursor = i;
        const dir: 1 | -1 = (i === 2 || i === 3) && pointer.x < 350 ? -1 : 1;
        this.activateOption(dir);
      });
      this.panelContainer.add(valTxt ? [lbl, valTxt, zone] : [lbl, zone]);
    });

    this.panelContainer.add(
      this.add
        .bitmapText(
          CENTER_X,
          306,
          FONT_SMALL,
          `LEFT/RIGHT: ADJUST  ${formatPromptGlyph('attack')}: TOGGLE  ${formatPromptGlyph('jump')}: BACK`,
          8
        )
        .setOrigin(0.5)
        .setTint(0x8e98b8)
    );
  }

  private activateMain(): void {
    if (this.cursor === 0) {
      this.resumeStage();
    } else if (this.cursor === 1) {
      fmSynth.sfx('menu_select');
      this.mode = 'controls';
      this.cursor = 0;
      this.syncPauseAudioMuffle();
      this.rebuildPanel();
    } else if (this.cursor === 2) {
      fmSynth.sfx('menu_select');
      this.mode = 'options';
      this.cursor = 0;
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
      settingsStore.update({ musicVol: next, muted: next === 0 && s.sfxVol === 0 ? s.muted : false });
    } else if (this.cursor === 3) {
      const next = Math.max(0, Math.min(1, Math.round((s.sfxVol + dir * 0.1) * 10) / 10));
      settingsStore.update({ sfxVol: next, muted: next === 0 && s.musicVol === 0 ? s.muted : false });
    } else if (this.cursor === 4) {
      settingsStore.update({ crt: !s.crt });
    } else if (this.cursor === 5) {
      settingsStore.update({ vdpQuantize: !s.vdpQuantize });
    } else if (this.cursor === 6) {
      featureFlags.toggle('coopFriendlyFire');
    } else if (this.cursor === 7) {
      featureFlags.toggle('piPerformanceMode');
    } else if (this.cursor === 8) {
      settingsStore.setDifficulty(s.difficulty === 'normal' ? 'hard' : 'normal');
    } else {
      this.mode = 'main';
      this.cursor = 2;
      this.syncPauseAudioMuffle();
      this.rebuildPanel();
    }
  }

  public update(_time: number, delta: number): void {
    const dtMs = Math.min(delta, 50);
    const inp = this.inputMgr.poll(0, false, this.time.now);
    const escJustDown = this.inputMgr.isEscJustDown() || Boolean(inp.justPause && !inp.justStart);

    if (this.guardMs > 0) {
      this.guardMs = Math.max(0, this.guardMs - dtMs);
    }

    // Require ESC / Enter / Start release once after pausing so holding ESC never auto-unpauses!
    if (this.awaitRelease) {
      if (this.guardMs <= 0 && !this.isPauseTriggerHeld()) {
        this.awaitRelease = false;
      }
      this.upHeld = inp.moveY < 0;
      this.downHeld = inp.moveY > 0;
      this.leftHeld = inp.moveX < 0;
      this.rightHeld = inp.moveX > 0;
      return;
    }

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
      if (escJustDown || inp.justJump) {
        this.resumeStage();
      } else if (inp.justAttack || inp.justStart) {
        this.activateMain();
      }
      return;
    }

    if (this.mode === 'controls') {
      if (escJustDown || inp.justJump || inp.justAttack || inp.justStart) {
        fmSynth.sfx('menu_move');
        this.mode = 'main';
        this.cursor = 1;
        this.syncPauseAudioMuffle();
        this.rebuildPanel();
      }
      return;
    }

    // options mode
    if (up) {
      this.cursor = (this.cursor + OPTIONS_COUNT - 1) % OPTIONS_COUNT;
      fmSynth.sfx('menu_move');
      this.refreshPanelHighlight();
    } else if (down) {
      this.cursor = (this.cursor + 1) % OPTIONS_COUNT;
      fmSynth.sfx('menu_move');
      this.refreshPanelHighlight();
    } else if (left && this.cursor < OPTIONS_COUNT - 1) {
      this.activateOption(-1);
    } else if (right && this.cursor < OPTIONS_COUNT - 1) {
      this.activateOption(1);
    }
    if (escJustDown || inp.justJump) {
      fmSynth.sfx('menu_move');
      this.mode = 'main';
      this.cursor = 2;
      this.syncPauseAudioMuffle();
      this.rebuildPanel();
    } else if (inp.justAttack || inp.justStart) {
      this.activateOption(1);
    }
  }
}
