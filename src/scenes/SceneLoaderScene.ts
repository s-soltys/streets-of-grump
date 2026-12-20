import Phaser from 'phaser';
import { CENTER_X, CENTER_Y, FONT_SMALL } from '../config/display';
import {
  registerAnimationsForKeys,
  resolveAsset,
  unloadStaleStreamedAssets,
  type SceneLoaderPayload
} from '../systems/AssetRegistry';

export class SceneLoaderScene extends Phaser.Scene {
  private payload!: SceneLoaderPayload;
  private failedAssets = new Set<string>();

  constructor() {
    super({ key: 'SceneLoaderScene' });
  }

  public init(data: SceneLoaderPayload): void {
    this.payload = data;
    this.failedAssets.clear();
  }

  public preload(): void {
    const { required, missing } = this.payload;
    const keepKeys = new Set(required.map((spec) => spec.key));
    unloadStaleStreamedAssets(this, keepKeys);

    const barW = 200;
    const barH = 14;
    this.add.bitmapText(CENTER_X, CENTER_Y - 18, FONT_SMALL, 'LOADING...', 8).setOrigin(0.5).setTint(0xffcf44);
    this.add.rectangle(CENTER_X, CENTER_Y, barW, barH, 0x0b0c14).setStrokeStyle(2, 0xf5b942);
    const fill = this.add.rectangle(CENTER_X - barW / 2 + 3, CENTER_Y, 0, barH - 6, 0x48c9d6).setOrigin(0, 0.5);

    this.load.on(Phaser.Loader.Events.PROGRESS, (v: number) => {
      fill.width = Math.round((barW - 6) * v);
    });
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (file: Phaser.Loader.File) => {
      if ((file.key.startsWith('portrait-') && file.key.endsWith('-anim')) || file.key.startsWith('fg-')) {
        console.warn(`[SceneLoaderScene] Optional art unavailable: ${file.key}`);
      } else {
        this.failedAssets.add(file.key);
      }
    });

    for (const spec of missing) {
      if (spec.kind === 'spritesheet') {
        this.load.spritesheet(spec.key, resolveAsset(spec.path), {
          frameWidth: spec.frameWidth ?? 120,
          frameHeight: spec.frameHeight ?? 120
        });
      } else {
        this.load.image(spec.key, resolveAsset(spec.path));
      }
    }
  }

  public create(): void {
    if (this.failedAssets.size > 0) {
      const names = [...this.failedAssets].slice(0, 3).join(', ');
      this.add.rectangle(CENTER_X, CENTER_Y, 440, 140, 0x0b0c14).setStrokeStyle(2, 0xf5b942);
      this.add.text(CENTER_X, CENTER_Y - 14, 'Could not load stage assets\n' + names, {
        fontFamily: 'monospace', fontSize: '13px', color: '#ffffff', align: 'center', wordWrap: { width: 400 }
      }).setOrigin(0.5);
      const retry = this.add.text(CENTER_X, CENTER_Y + 38, 'CLICK OR PRESS ENTER TO RETRY', {
        fontFamily: 'monospace', fontSize: '14px', color: '#ffcf44'
      }).setOrigin(0.5).setInteractive({ useHandCursor: true });
      const reload = () => window.location.reload();
      retry.once(Phaser.Input.Events.POINTER_DOWN, reload);
      this.input.keyboard?.once('keydown-ENTER', reload);
      return;
    }

    registerAnimationsForKeys(
      this,
      this.payload.required.map((spec) => spec.key)
    );
    this.scene.start(this.payload.targetKey, this.payload.targetData);
  }
}
