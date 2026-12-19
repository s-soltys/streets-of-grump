import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { CENTER_X, CENTER_Y, FONT_MED, FONT_SMALL, GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import { WORLDS } from '../data/worlds';
import { InputManager } from '../systems/InputManager';
import { sessionStore } from '../systems/SessionStore';
import { applyRetroCameraFilters, playStageWipeIn, settingsStore } from '../systems/SettingsStore';

interface MapInitData {
  nextCutsceneId?: string;
  clearedWorld?: number;
}

export class WorldMapScene extends Phaser.Scene {
  private inputMgr!: InputManager;
  private nextCutsceneId?: string;
  private clearedWorld = 1;

  constructor() {
    super({ key: 'WorldMapScene' });
  }

  public init(data: MapInitData): void {
    this.nextCutsceneId = data?.nextCutsceneId;
    this.clearedWorld = data?.clearedWorld ?? 1;
  }

  public create(): void {
    this.inputMgr = new InputManager(this);
    applyRetroCameraFilters(this, this.cameras.main);
    playStageWipeIn(this, this.cameras.main, 300);
    fmSynth.playTrack('select');

    const unsub = settingsStore.subscribe(() => applyRetroCameraFilters(this, this.cameras.main));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsub);

    this.add.image(CENTER_X, CENTER_Y, 'world-map-bg').setDisplaySize(GAME_WIDTH, GAME_HEIGHT);
    this.add.bitmapText(CENTER_X, 26, FONT_SMALL, `WORLD ${this.clearedWorld} CLEARED!`, 24).setOrigin(0.5).setTint(0xffcf44);

    const nextW = WORLDS[Math.min(WORLDS.length - 1, this.clearedWorld)];
    this.add.bitmapText(CENTER_X, 56, FONT_MED, `NEXT STOP: ${nextW.name}`, 12).setOrigin(0.5).setTint(0x48e0f0);

    WORLDS.forEach((w) => {
      const done = sessionStore.state.clearedWorlds.includes(w.index + 1);
      const isNext = w.index === this.clearedWorld;
      const ring = this.add.circle(w.mapX, w.mapY, isNext ? 21 : 16, done ? 0x3be07e : isNext ? 0xffcf44 : 0x2f3554);
      ring.setStrokeStyle(2, done ? 0xffcf44 : w.themeColor);
      this.add.bitmapText(w.mapX, w.mapY, FONT_MED, `W${w.index + 1}`, 12).setOrigin(0.5).setTint(0x0b0d18);
      this.add
        .bitmapText(w.mapX, w.mapY + 30, FONT_MED, w.name.split(' ')[0], 12)
        .setOrigin(0.5)
        .setTint(done ? 0x3be07e : isNext ? 0xffcf44 : 0xbac4df);
      this.add
        .bitmapText(w.mapX, w.mapY + 46, FONT_SMALL, done ? 'CLEAR' : isNext ? 'NEXT!' : 'LOCKED', 8)
        .setOrigin(0.5)
        .setTint(done ? 0x3be07e : isNext ? 0xffa4c4 : 0x7c86a8);
      if (isNext) {
        this.tweens.add({ targets: ring, scale: 1.24, duration: 480, yoyo: true, repeat: -1 });
      }
    });

    this.add.rectangle(CENTER_X, 298, 390, 68, 0x0b0d18, 0.92).setStrokeStyle(2, 0xf5b942);
    this.add
      .bitmapText(CENTER_X, 280, FONT_MED, `SCORE: ${String(sessionStore.state.players[0].score).padStart(6, '0')}`, 12)
      .setOrigin(0.5)
      .setTint(0x48e0f0);
    const go = this.add
      .bitmapText(CENTER_X, 310, FONT_MED, 'CLICK / ATTACK TO TRAVEL!', 12)
      .setOrigin(0.5)
      .setTint(0xffcf44);
    this.tweens.add({ targets: go, alpha: 0.3, duration: 420, yoyo: true, repeat: -1 });

    this.input.on(Phaser.Input.Events.POINTER_DOWN, () => this.proceed());
  }

  private proceed(): void {
    fmSynth.sfx('menu_select');
    if (this.nextCutsceneId) {
      this.scene.start('CutsceneScene', { cutsceneId: this.nextCutsceneId });
    } else {
      this.scene.start('EndingScene');
    }
  }

  public update(): void {
    const inp = this.inputMgr.poll(0, false, this.time.now);
    if (inp.justAttack || inp.justStart) this.proceed();
  }
}
