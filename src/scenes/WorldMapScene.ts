import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { WORLDS } from '../data/worlds';
import { InputManager } from '../systems/InputManager';
import { sessionStore } from '../systems/SessionStore';
import { applyRetroCameraFilters, playStageWipeIn, settingsStore } from '../systems/SettingsStore';

export class WorldMapScene extends Phaser.Scene {
  private inputMgr!: InputManager;
  private cursor = 0;
  private options = ['REPLAY GLASGOW (1-1)', 'HARD MODE REPLAY', 'RETURN TO TITLE'];
  private optTexts: Phaser.GameObjects.BitmapText[] = [];
  private prevY = 0;

  constructor() {
    super({ key: 'WorldMapScene' });
  }

  public create(): void {
    this.inputMgr = new InputManager(this);
    this.cursor = 0;
    this.optTexts = [];
    sessionStore.state.world1Cleared = true;

    applyRetroCameraFilters(this, this.cameras.main);
    playStageWipeIn(this, this.cameras.main, 300);
    fmSynth.playTrack('title');

    const unsub = settingsStore.subscribe(() => applyRetroCameraFilters(this, this.cameras.main));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsub);

    this.add.image(160, 120, 'world-map-bg');

    this.add.bitmapText(160, 16, 'arcade', 'CAMPAIGN PROGRESS', 16).setOrigin(0.5).setTint(0xffcf44);
    this.add.bitmapText(160, 35, 'arcade', 'HAPPY BIRTHDAY! WORLD 1 CLEARED!', 8).setOrigin(0.5).setTint(0xffa4c4);

    // Draw the 3 World Nodes (Glasgow cleared, Berlin & Fantasy Realm teased!)
    WORLDS.forEach((w) => {
      const ring = this.add.circle(w.mapX, w.mapY, 12, w.playable ? 0x3be07e : 0x2f3554);
      ring.setStrokeStyle(2, w.playable ? 0xffcf44 : w.themeColor);
      this.add.bitmapText(w.mapX, w.mapY, 'arcade', `W${w.index + 1}`, 8).setOrigin(0.5).setTint(0x0b0d18);
      this.add.bitmapText(w.mapX, w.mapY + 20, 'arcade', w.name, 8).setOrigin(0.5).setTint(w.playable ? 0x3be07e : 0xbac4df);
      const badge = w.playable ? 'CLEARED!' : 'SOON';
      this.add.bitmapText(w.mapX, w.mapY + 31, 'arcade', badge, 8).setOrigin(0.5).setTint(w.playable ? 0xffcf44 : 0x7c86a8);
      if (w.index === 2) {
        this.add.bitmapText(w.mapX, w.mapY - 22, 'arcade', 'ZELDA/FF', 8).setOrigin(0.5).setTint(0xd088ff);
      }
    });

    this.add.rectangle(160, 198, 250, 62, 0x0b0d18, 0.92).setStrokeStyle(2, 0xf5b942);
    this.add.bitmapText(160, 174, 'arcade', `FINAL SCORE: ${String(sessionStore.state.players[0].score).padStart(6, '0')}`, 8)
      .setOrigin(0.5)
      .setTint(0x48e0f0);

    this.options.forEach((label, i) => {
      const t = this.add.bitmapText(160, 190 + i * 12, 'arcade', label, 8).setOrigin(0.5);
      this.optTexts.push(t);
    });
    this.refreshMenu();
  }

  private refreshMenu(): void {
    this.optTexts.forEach((t, i) => {
      t.setText(`${i === this.cursor ? '>' : ' '} ${this.options[i]}`);
      t.setTint(i === this.cursor ? 0xffcf44 : 0xdce2f5);
    });
  }

  public update(): void {
    const inp = this.inputMgr.poll(0, false, this.time.now);
    if (inp.moveY !== 0 && this.prevY === 0) {
      this.cursor = (this.cursor + (inp.moveY > 0 ? 1 : 2)) % 3;
      fmSynth.sfx('menu_move');
      this.refreshMenu();
    }
    this.prevY = inp.moveY;

    if (inp.justAttack || inp.justStart) {
      fmSynth.sfx('menu_select');
      if (this.cursor === 0) {
        settingsStore.setDifficulty('normal');
        sessionStore.startNewCampaign(sessionStore.state.twoPlayer, 'danny', 'brian', 'w1-1');
        this.scene.start('StageScene', { stageId: 'w1-1' });
      } else if (this.cursor === 1) {
        settingsStore.setDifficulty('hard');
        sessionStore.startNewCampaign(sessionStore.state.twoPlayer, 'danny', 'brian', 'w1-1');
        this.scene.start('StageScene', { stageId: 'w1-1' });
      } else {
        this.scene.start('TitleScene');
      }
    }
  }
}
