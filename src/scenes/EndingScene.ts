import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { InputManager } from '../systems/InputManager';
import { sessionStore } from '../systems/SessionStore';
import { applyRetroCameraFilters, playStageWipeIn, settingsStore } from '../systems/SettingsStore';

export class EndingScene extends Phaser.Scene {
  private inputMgr!: InputManager;
  private creditsText!: Phaser.GameObjects.BitmapText;
  private canExit = false;

  constructor() {
    super({ key: 'EndingScene' });
  }

  public create(): void {
    this.inputMgr = new InputManager(this);
    this.canExit = false;
    applyRetroCameraFilters(this, this.cameras.main);
    playStageWipeIn(this, this.cameras.main, 420);
    fmSynth.playTrack('victory_ending');

    const unsub = settingsStore.subscribe(() => applyRetroCameraFilters(this, this.cameras.main));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsub);

    this.add.image(160, 120, 'ending-birthday');
    this.add.rectangle(160, 26, 296, 36, 0x070812, 0.78).setStrokeStyle(2, 0xffcf44);
    this.add.bitmapText(160, 18, 'arcade', 'HAPPY BIRTHDAY!', 16).setOrigin(0.5).setTint(0xffcf44);
    this.add.bitmapText(160, 35, 'arcade', 'YOU SAVED ALL THREE REALMS!', 8).setOrigin(0.5).setTint(0xffa4c4);

    const score = sessionStore.state.players[0].score;
    const rank = score >= 50000 ? 'S' : score >= 32000 ? 'A' : score >= 18000 ? 'B' : 'C';

    const bot = this.add.rectangle(160, 206, 296, 52, 0x070812, 0.88).setStrokeStyle(2, 0x48e0f0);
    void bot;
    this.add.bitmapText(160, 189, 'arcade', `FINAL SCORE: ${String(score).padStart(6, '0')}   RANK: ${rank}`, 8).setOrigin(0.5).setTint(0x48e0f0);

    const credits = [
      'STARRING: DANNY, BRIAN & ARIN',
      'WORLD 1: GLASGOW   WORLD 2: BERLIN',
      'WORLD 3: FANTASY REALM',
      'PRESS ENTER FOR TITLE'
    ].join('\n');
    this.creditsText = this.add.bitmapText(160, 211, 'arcade', credits.split('\n')[0], 8).setOrigin(0.5).setTint(0xffcf44);

    let lineIdx = 0;
    const lines = credits.split('\n');
    this.time.addEvent({
      delay: 2100,
      loop: true,
      callback: () => {
        lineIdx = (lineIdx + 1) % lines.length;
        this.creditsText.setText(lines[lineIdx]);
      }
    });

    this.time.delayedCall(900, () => { this.canExit = true; });
    this.input.on(Phaser.Input.Events.POINTER_DOWN, () => {
      if (this.canExit) this.scene.start('TitleScene');
    });
  }

  public update(): void {
    if (!this.canExit) return;
    const inp = this.inputMgr.poll(0, false, this.time.now);
    if (inp.justStart || inp.justAttack) {
      fmSynth.sfx('menu_select');
      this.scene.start('TitleScene');
    }
  }
}
