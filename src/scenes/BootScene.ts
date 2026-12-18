import Phaser from 'phaser';
import {
  BOSS_CONE_FRAMES,
  ENEMY_FRAMES,
  FX_FRAMES,
  HERO_FRAMES,
  HERO_SHEET
} from '../data/spriteFrames';
import { ENEMY_DEFS } from '../data/enemies';
import { applyRetroCameraFilters } from '../systems/SettingsStore';

declare global {
  interface Window {
    __SOG_INLINE_ASSETS__?: Record<string, { mime: string; b64: string }>;
  }
}

const blobUrlCache = new Map<string, string>();

function resolveAsset(path: string): string {
  const inline = window.__SOG_INLINE_ASSETS__?.[path];
  if (!inline) return path;
  const cached = blobUrlCache.get(path);
  if (cached) return cached;
  const bin = atob(inline.b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([bytes], { type: inline.mime }));
  blobUrlCache.set(path, url);
  return url;
}

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  public preload(): void {
    const cx = 160;
    const cy = 120;

    // Minimal crisp retro boot bar
    const border = this.add.rectangle(cx, cy, 164, 14, 0x0b0c14);
    border.setStrokeStyle(2, 0xf5b942);
    const fill = this.add.rectangle(cx - 78, cy, 0, 8, 0x48c9d6).setOrigin(0, 0.5);

    this.load.on(Phaser.Loader.Events.PROGRESS, (value: number) => {
      fill.width = Math.round(156 * value);
    });

    // Processed 16-bit hybrid art
    this.load.image('title-bg', resolveAsset('assets/art/title-bg.png'));
    this.load.image('cutscene-intro', resolveAsset('assets/art/cutscene-intro.png'));
    this.load.image('world-map-bg', resolveAsset('assets/art/world-map-bg.png'));

    for (const id of ['danny', 'brian', 'arin', 'jk', 'boss_cone']) {
      this.load.image(`portrait-${id}`, resolveAsset(`assets/art/portrait-${id}.png`));
      this.load.image(`hud-${id}`, resolveAsset(`assets/art/hud-${id}.png`));
    }

    this.load.image('bg-glasgow-skyline', resolveAsset('assets/art/bg-glasgow-skyline.png'));
    this.load.image('bg-glasgow-street', resolveAsset('assets/art/bg-glasgow-street.png'));
    this.load.image('bg-glasgow-subway', resolveAsset('assets/art/bg-glasgow-subway.png'));
    this.load.image('bg-glasgow-docks', resolveAsset('assets/art/bg-glasgow-docks.png'));
    this.load.image('road-glasgow', resolveAsset('assets/art/road-glasgow.png'));
    this.load.image('road-subway', resolveAsset('assets/art/road-subway.png'));
    this.load.image('road-docks', resolveAsset('assets/art/road-docks.png'));

    // Playable hero sheets (64x64, 56 frames)
    for (const key of ['hero-danny', 'hero-brian', 'hero-arin']) {
      this.load.spritesheet(key, resolveAsset(`assets/sprites/${key}.png`), {
        frameWidth: HERO_SHEET.frameWidth,
        frameHeight: HERO_SHEET.frameHeight
      });
    }

    // Enemy & Boss sheets
    for (const def of Object.values(ENEMY_DEFS)) {
      this.load.spritesheet(def.textureKey, resolveAsset(`assets/sprites/${def.textureKey}.png`), {
        frameWidth: def.frameWidth,
        frameHeight: def.frameHeight
      });
    }

    // Props, items, FX & GO arrow
    this.load.spritesheet('props', resolveAsset('assets/sprites/props.png'), { frameWidth: 48, frameHeight: 64 });
    this.load.spritesheet('items', resolveAsset('assets/sprites/items.png'), { frameWidth: 24, frameHeight: 24 });
    this.load.spritesheet('fx', resolveAsset('assets/sprites/fx.png'), { frameWidth: 48, frameHeight: 48 });
    this.load.spritesheet('go-arrow', resolveAsset('assets/sprites/go-arrow.png'), { frameWidth: 64, frameHeight: 32 });

    // Offline 8x8 arcade bitmap font
    this.load.bitmapFont(
      'arcade',
      resolveAsset('assets/font/arcade-font.png'),
      resolveAsset('assets/font/arcade-font.xml')
    );
  }

  public create(): void {
    this.registerHeroAnimations();
    this.registerEnemyAnimations();
    this.registerFxAnimations();
    applyRetroCameraFilters(this, this.cameras.main);
    this.scene.start('TitleScene');
  }

  private registerHeroAnimations(): void {
    for (const key of ['hero-danny', 'hero-brian', 'hero-arin']) {
      this.makeAnim(key, 'idle', HERO_FRAMES.idle, 5, -1);
      this.makeAnim(key, 'walk', HERO_FRAMES.walk, 10, -1);
      this.makeAnim(key, 'jab1', HERO_FRAMES.jab1, 18, 0);
      this.makeAnim(key, 'jab2', HERO_FRAMES.jab2, 18, 0);
      this.makeAnim(key, 'finisher', HERO_FRAMES.finisher, 14, 0);
      this.makeAnim(key, 'jump', HERO_FRAMES.jump, 6, 0);
      this.makeAnim(key, 'jump_kick', HERO_FRAMES.jump_kick, 10, 0);
      this.makeAnim(key, 'blitz', HERO_FRAMES.blitz, 14, 0);
      this.makeAnim(key, 'special_def', HERO_FRAMES.special_def, 14, 0);
      this.makeAnim(key, 'special_off', HERO_FRAMES.special_off, 12, 0);
      this.makeAnim(key, 'grapple', HERO_FRAMES.grapple, 6, 0);
      this.makeAnim(key, 'throw', HERO_FRAMES.throw, 11, 0);
      this.makeAnim(key, 'hurt', HERO_FRAMES.hurt, 9, 0);
      this.makeAnim(key, 'knockdown', HERO_FRAMES.knockdown, 5, 0);
      this.makeAnim(key, 'pickup', HERO_FRAMES.pickup, 10, 0);
      this.makeAnim(key, 'victory', HERO_FRAMES.victory, 6, -1);
      this.makeAnim(key, 'weapon_swing', HERO_FRAMES.weapon_swing, 12, 0);
    }
  }

  private registerEnemyAnimations(): void {
    for (const def of Object.values(ENEMY_DEFS)) {
      const k = def.textureKey;
      this.makeAnim(k, 'idle', ENEMY_FRAMES.idle, 5, -1);
      this.makeAnim(k, 'walk', ENEMY_FRAMES.walk, 8, -1);
      this.makeAnim(k, 'attack1', ENEMY_FRAMES.attack1, 12, 0);
      this.makeAnim(k, 'attack2', ENEMY_FRAMES.attack2, 11, 0);
      this.makeAnim(k, 'hurt', ENEMY_FRAMES.hurt, 9, 0);
      this.makeAnim(k, 'knockdown', ENEMY_FRAMES.knockdown, 7, 0);
      if (def.type === 'conehead') {
        this.makeAnim(k, 'slam', BOSS_CONE_FRAMES.slam, 9, 0);
      }
    }
  }

  private registerFxAnimations(): void {
    this.makeAnim('fx', 'hit_light', FX_FRAMES.hit_light, 20, 0);
    this.makeAnim('fx', 'hit_heavy', FX_FRAMES.hit_heavy, 18, 0);
    this.makeAnim('fx', 'smoke', FX_FRAMES.smoke, 12, 0);
    this.makeAnim('fx', 'star_burst', FX_FRAMES.star_burst, 14, 0);
    this.makeAnim('fx', 'rage_ring', FX_FRAMES.rage_ring, 14, 0);
    this.makeAnim('fx', 'death_glare', FX_FRAMES.death_glare, 16, 0);
    this.makeAnim('fx', 'swap_warp', FX_FRAMES.swap_warp, 16, 0);
    this.makeAnim('go-arrow', 'flash', [0, 1], 4, -1);
  }

  private makeAnim(texture: string, name: string, frames: readonly number[], frameRate: number, repeat: number): void {
    const key = `${texture}:${name}`;
    if (this.anims.exists(key)) return;
    this.anims.create({
      key,
      frames: this.anims.generateFrameNumbers(texture, { frames: [...frames] }),
      frameRate,
      repeat
    });
  }
}
