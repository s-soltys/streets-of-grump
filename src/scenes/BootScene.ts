import Phaser from 'phaser';
import { assetUrl } from '../config/build';
import { CENTER_X, CENTER_Y, FONT_MED, FONT_SMALL } from '../config/display';
import { fmSynth } from '../audio/fmSynth';
import {
  CORE_ASSETS,
  STREAMABLE_ASSETS,
  queueAssets,
  registerAnimationsForKeys,
  startSceneWithAssets,
  streamsArt,
  type AssetSpec
} from '../systems/AssetRegistry';
import { PLAYABLE_IDS } from '../data/characters';
import { applyRetroCameraFilters } from '../systems/CameraEffects';
import { sessionStore } from '../systems/SessionStore';
import { resolveStageSceneKey } from '../systems/StageRouter';
import type { FighterId } from '../types/game';

/** Without any new file for this long, the loading screen offers a fresh start. */
const STALL_MS = 15000;

export class BootScene extends Phaser.Scene {
  private failedAssets = new Set<string>();
  private bootAssets: readonly AssetSpec[] = [];

  constructor() {
    super({ key: 'BootScene' });
  }

  public preload(): void {
    this.failedAssets.clear();
    this.bootAssets = streamsArt() ? CORE_ASSETS : [...CORE_ASSETS, ...Object.values(STREAMABLE_ASSETS)];

    const barW = 240;
    const barH = 18;
    const border = this.add.rectangle(CENTER_X, CENTER_Y, barW, barH, 0x0b0c14);
    border.setStrokeStyle(2, 0xf5b942);
    const fill = this.add.rectangle(CENTER_X - barW / 2 + 4, CENTER_Y, 0, barH - 6, 0x48c9d6).setOrigin(0, 0.5);
    const status = this.add
      .text(CENTER_X, CENTER_Y + 24, 'LOADING', { fontFamily: 'monospace', fontSize: '12px', color: '#dbe2f4' })
      .setOrigin(0.5);
    let stall = 0;
    const watchForStall = (): void => {
      window.clearTimeout(stall);
      stall = window.setTimeout(() => {
        status.setText('THIS IS SLOW. CLICK OR PRESS ENTER TO TRY AGAIN');
        // Files that already arrived come from the browser cache.
        window.addEventListener('pointerdown', reloadPage, { once: true });
        window.addEventListener('keydown', reloadOnEnter);
      }, STALL_MS);
    };
    const reloadPage = (): void => window.location.reload();
    const reloadOnEnter = (e: KeyboardEvent): void => {
      if (e.key === 'Enter') reloadPage();
    };
    const calm = (): void => {
      window.clearTimeout(stall);
      window.removeEventListener('pointerdown', reloadPage);
      window.removeEventListener('keydown', reloadOnEnter);
    };
    watchForStall();
    this.load.on(Phaser.Loader.Events.PROGRESS, (v: number) => {
      fill.width = Math.round((barW - 8) * v);
      status.setText(`LOADING ${Math.floor(v * 100)}%`);
      calm();
      watchForStall();
    });
    this.load.once(Phaser.Loader.Events.COMPLETE, calm);
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (file: Phaser.Loader.File) => {
      if ((file.key.startsWith('portrait-') && file.key.endsWith('-anim')) || file.key.startsWith('fg-')) {
        console.warn(`[BootScene] Optional art unavailable: ${file.key}`);
      } else if (file.key in STREAMABLE_ASSETS) {
        // Not fatal here: the scene that needs it asks for it again.
        console.warn(`[BootScene] Will retry later: ${file.key}`);
      } else {
        this.failedAssets.add(file.key);
      }
    });

    queueAssets(this.load, this.bootAssets);

    // Dual integer BMFonts: native 8px ('arcade') + native 12px ('arcade12')
    this.load.bitmapFont(
      FONT_SMALL,
      assetUrl('assets/font/arcade-font.png'),
      assetUrl('assets/font/arcade-font.xml')
    );
    this.load.bitmapFont(
      FONT_MED,
      assetUrl('assets/font/arcade-font-12.png'),
      assetUrl('assets/font/arcade-font-12.xml')
    );
  }

  public create(): void {
    if (this.failedAssets.size) {
      const names = [...this.failedAssets].slice(0, 3).join(', ');
      this.add.rectangle(CENTER_X, CENTER_Y, 450, 160, 0x0b0c14).setStrokeStyle(2, 0xf5b942);
      this.add.text(CENTER_X, CENTER_Y - 15, 'Could not load game assets\n' + names, {
        fontFamily: 'monospace', fontSize: '14px', color: '#ffffff', align: 'center', wordWrap: { width: 410 }
      }).setOrigin(0.5);
      const retry = this.add.text(CENTER_X, CENTER_Y + 45, 'CLICK OR PRESS ENTER TO RETRY', {
        fontFamily: 'monospace', fontSize: '15px', color: '#ffcf44'
      }).setOrigin(0.5).setInteractive({ useHandCursor: true });
      const reload = () => window.location.reload();
      retry.once(Phaser.Input.Events.POINTER_DOWN, reload);
      this.input.keyboard?.once('keydown-ENTER', reload);
      return;
    }

    this.createSoftShadowTexture();
    registerAnimationsForKeys(
      this,
      this.bootAssets.map((spec) => spec.key).filter((key) => this.textures.exists(key))
    );
    if (!streamsArt()) fmSynth.preloadAllTracks();
    if (this.cameras?.main) applyRetroCameraFilters(this);

    // Optional deep-link routing for Dev Studio quick testing
    const params = new URLSearchParams(window.location.search);
    const stageParam = params.get('stage');
    const sceneParam = params.get('scene');
    const cutsceneParam = params.get('cutscene');
    const bossParam = Number(params.get('boss'));
    const corvidParam = params.get('corvid') === '1';
    const rawHero = params.get('hero');
    const heroLead: FighterId =
      PLAYABLE_IDS.find((id) => id === rawHero) ?? 'danny';
    const p2Lead: FighterId = heroLead === 'brian' ? 'danny' : 'brian';
    const weaponParam = params.get('weapon') ?? undefined;
    const rawDemoHp = params.get('demoHp');
    const parsedDemoHp = rawDemoHp !== null && rawDemoHp !== '' ? Number(rawDemoHp) : NaN;
    const demoHp = Number.isFinite(parsedDemoHp) ? Math.max(1, Math.min(100, Math.round(parsedDemoHp))) : undefined;
    const rawDemoRegen = params.get('demoRegen');
    const parsedDemoRegen = rawDemoRegen !== null && rawDemoRegen !== '' ? Number(rawDemoRegen) : NaN;
    const demoRegen = Number.isFinite(parsedDemoRegen) ? Math.max(0, Math.min(30, Math.round(parsedDemoRegen))) : undefined;

    if (stageParam || sceneParam || cutsceneParam) {
      const initialStageId =
        stageParam ??
        (sceneParam === 'HorizontalRaceScene'
          ? 'w2-r'
          : sceneParam === 'VerticalRaceScene'
            ? 'w3-r'
            : 'w2-2');
      sessionStore.startNewCampaign(false, heroLead, p2Lead, initialStageId);
      if (corvidParam) {
        sessionStore.unlockStoryNode('berlin_corvid_ritual', 'corvid_awakening');
      }
      if (sceneParam === 'TitleScene') {
        startSceneWithAssets(this, 'TitleScene');
        return;
      }
      if (sceneParam === 'CharacterSelectScene') {
        startSceneWithAssets(this, 'CharacterSelectScene', { twoPlayer: false });
        return;
      }
      if (sceneParam === 'CorvidRitualScene') {
        startSceneWithAssets(this, 'CorvidRitualScene', { defeatedFighterIds: [heroLead], stageId: 'w2-2' });
        return;
      }
      if (sceneParam === 'StageClearScene') {
        startSceneWithAssets(this, 'StageClearScene', {
          stageId: stageParam ?? 'w1-1',
          timeLeft: 48,
          stageScore: 8400
        });
        return;
      }
      if (sceneParam === 'HorizontalRaceScene') {
        const sid = stageParam ?? 'w2-r';
        startSceneWithAssets(this, resolveStageSceneKey(sid, this.scene), {
          stageId: sid,
          startAtBoss: bossParam,
          hero: heroLead
        });
        return;
      }
      if (sceneParam === 'VerticalRaceScene') {
        const sid = stageParam ?? 'w3-r';
        startSceneWithAssets(this, resolveStageSceneKey(sid, this.scene), {
          stageId: sid,
          startAtBoss: bossParam,
          hero: heroLead
        });
        return;
      }
      if (cutsceneParam) {
        startSceneWithAssets(this, 'CutsceneScene', { cutsceneId: cutsceneParam });
        return;
      }
      if (stageParam) {
        startSceneWithAssets(this, resolveStageSceneKey(stageParam, this.scene), {
          stageId: stageParam,
          startAtBoss: bossParam,
          hero: heroLead,
          startWeapon: weaponParam,
          demoHp,
          demoRegen
        });
        return;
      }
    }

    startSceneWithAssets(this, 'TitleScene');
  }

  private createSoftShadowTexture(): void {
    if (this.textures.exists('shadow-soft')) return;
    const canvasTex = this.textures.createCanvas('shadow-soft', 64, 24);
    if (!canvasTex) return;
    const ctx = canvasTex.getContext();
    ctx.clearRect(0, 0, 64, 24);

    const rings: Array<[number, number, string]> = [
      [31, 11, 'rgba(5, 5, 10, 0.14)'],
      [23, 8, 'rgba(5, 5, 10, 0.24)'],
      [15, 5.5, 'rgba(5, 5, 10, 0.35)']
    ];
    for (const [rx, ry, fill] of rings) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(32, 12, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    canvasTex.refresh();
  }
}
