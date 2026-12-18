import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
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

    this.add.image(160, 120, 'world-map-bg');
    this.add.bitmapText(160, 18, 'arcade', `WORLD ${this.clearedWorld} CLEARED!`, 16).setOrigin(0.5).setTint(0xffcf44);

    const nextW = WORLDS[Math.min(2, this.clearedWorld)];
    this.add.bitmapText(160, 38, 'arcade', `NEXT STOP: ${nextW.name}`, 8).setOrigin(0.5).setTint(0x48e0f0);

    WORLDS.forEach((w) => {
      const done = sessionStore.state.clearedWorlds.includes(w.index + 1);
      const isNext = w.index === this.clearedWorld;
      const ring = this.add.circle(w.mapX, w.mapY, isNext ? 14 : 11, done ? 0x3be07e : isNext ? 0xffcf44 : 0x2f3554);
      ring.setStrokeStyle(2, done ? 0xffcf44 : w.themeColor);
      this.add.bitmapText(w.mapX, w.mapY, 'arcade', `W${w.index + 1}`, 8).setOrigin(0.5).setTint(0x0b0d18);
      this.add.bitmapText(w.mapX, w.mapY + 20, 'arcade', w.name.split(' ')[0], 8).setOrigin(0.5).setTint(done ? 0x3be07e : isNext ? 0xffcf44 : 0xbac4df);
      this.add.bitmapText(w.mapX, w.mapY + 31, 'arcade', done ? 'CLEAR' : isNext ? 'NEXT!' : 'LOCKED', 8).setOrigin(0.5).setTint(done ? 0x3be07e : isNext ? 0xffa4c4 : 0x7c86a8);
      if (isNext) {
        this.tweens.add({ targets: ring, scale: 1.25, duration: 480, yoyo: true, repeat: -1 });
      }
    });

    this.add.rectangle(160, 198, 260, 46, 0x0b0d18, 0.92).setStrokeStyle(2, 0xf5b942);
    this.add.bitmapText(160, 186, 'arcade', `SCORE: ${String(sessionStore.state.players[0].score).padStart(6, '0')}`, 8).setOrigin(0.5).setTint(0x48e0f0);
    const go = this.add.bitmapText(160, 206, 'arcade', 'CLICK / ATTACK TO TRAVEL!', 8).setOrigin(0.5).setTint(0xffcf44);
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
