import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { CENTER_X, CENTER_Y, FONT_MED, FONT_SMALL, GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import { featureFlags } from '../systems/FeatureFlags';
import { InputManager } from '../systems/InputManager';
import { sessionStore } from '../systems/SessionStore';
import {
  applyRetroCameraFilters,
  isSceneTransitioning,
  playStageWipeIn,
  settingsStore,
  transitionToScene
} from '../systems/SettingsStore';

interface SparklerParticle {
  obj: Phaser.GameObjects.Rectangle;
  vx: number;
  vy: number;
  phase: number;
  twinkleFreq: number;
  isPrimary: boolean;
}

const SPARK_COLORS = [0xffcf44, 0x48e0f0, 0xff66cc, 0x3be07e, 0xfef08a] as const;

export class EndingScene extends Phaser.Scene {
  private inputMgr!: InputManager;
  private creditsText!: Phaser.GameObjects.BitmapText;
  private canExit = false;
  private sparklers: SparklerParticle[] = [];
  private elapsedSec = 0;

  constructor() {
    super({ key: 'EndingScene' });
  }

  public create(): void {
    this.inputMgr = new InputManager(this);
    this.canExit = false;
    this.sparklers = [];
    this.elapsedSec = 0;

    applyRetroCameraFilters(this, this.cameras.main);
    playStageWipeIn(this, this.cameras.main, 360);
    fmSynth.playTrack('victory_ending');

    const unsub = settingsStore.subscribe(() => applyRetroCameraFilters(this, this.cameras.main));
    const unsubFlags = featureFlags.subscribe(() => this.syncSparklerVisibility());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsub();
      unsubFlags();
    });

    this.add.image(CENTER_X, CENTER_Y, 'ending-birthday').setDisplaySize(GAME_WIDTH, GAME_HEIGHT);

    // Pooled celebratory sparkler & firework glint particles (gated by enhancedAtmosphere + Pi mode)
    for (let i = 0; i < 18; i++) {
      const col = SPARK_COLORS[i % SPARK_COLORS.length];
      const sz = i % 3 === 0 ? 3 : 2;
      const rect = this.add.rectangle(
        24 + Math.random() * (GAME_WIDTH - 48),
        56 + Math.random() * 210,
        sz,
        sz,
        col,
        0.82
      );
      this.sparklers.push({
        obj: rect,
        vx: (Math.random() - 0.5) * 18,
        vy: 14 + (i % 4) * 7,
        phase: i * 1.13 + Math.random() * Math.PI * 2,
        twinkleFreq: 4.5 + (i % 4) * 1.2,
        isPrimary: i % 2 === 0
      });
    }
    this.syncSparklerVisibility();

    this.add.rectangle(CENTER_X, 40, 444, 56, 0x070812, 0.82).setStrokeStyle(2, 0xffcf44);
    this.add.bitmapText(CENTER_X, 27, FONT_SMALL, 'HAPPY BIRTHDAY!', 24).setOrigin(0.5).setTint(0xffcf44);
    this.add.bitmapText(CENTER_X, 53, FONT_MED, 'YOU SAVED ALL THREE REALMS!', 12).setOrigin(0.5).setTint(0xffa4c4);

    const p1Score = sessionStore.state.players[0].score;
    const isCoop = sessionStore.state.twoPlayer && sessionStore.state.players[1].active;
    const p2Score = isCoop ? sessionStore.state.players[1].score : 0;
    const rankScore = isCoop ? Math.max(p1Score, p2Score) : p1Score;
    const rank = rankScore >= 50000 ? 'S' : rankScore >= 32000 ? 'A' : rankScore >= 18000 ? 'B' : 'C';

    this.add.rectangle(CENTER_X, 308, 444, 78, 0x070812, 0.9).setStrokeStyle(2, 0x48e0f0);

    if (isCoop) {
      this.add
        .bitmapText(
          CENTER_X,
          284,
          FONT_SMALL,
          `1P:${String(p1Score).padStart(6, '0')}  2P:${String(p2Score).padStart(6, '0')}  RANK:${rank}`,
          8
        )
        .setOrigin(0.5)
        .setTint(0x48e0f0);
    } else {
      this.add
        .bitmapText(CENTER_X, 286, FONT_MED, `FINAL SCORE: ${String(p1Score).padStart(6, '0')}   RANK: ${rank}`, 12)
        .setOrigin(0.5)
        .setTint(0x48e0f0);
    }

    const lines = [
      'STARRING: DANNY, BRIAN & ARIN',
      'WORLD 1: GLASGOW   WORLD 2: BERLIN',
      'WORLD 3: FANTASY REALM',
      'PRESS ENTER FOR TITLE'
    ];
    this.creditsText = this.add.bitmapText(CENTER_X, 318, FONT_MED, lines[0], 12).setOrigin(0.5).setTint(0xffcf44);

    let lineIdx = 0;
    this.time.addEvent({
      delay: 2300,
      loop: true,
      callback: () => {
        if (!this.creditsText.active) return;
        this.tweens.add({
          targets: this.creditsText,
          alpha: 0,
          duration: 200,
          onComplete: () => {
            if (!this.creditsText.active) return;
            lineIdx = (lineIdx + 1) % lines.length;
            this.creditsText.setText(lines[lineIdx]);
            this.tweens.add({ targets: this.creditsText, alpha: 1, duration: 220 });
          }
        });
      }
    });

    this.time.delayedCall(900, () => {
      this.canExit = true;
    });
    this.input.on(Phaser.Input.Events.POINTER_DOWN, () => {
      if (this.canExit && !isSceneTransitioning(this)) {
        fmSynth.sfx('menu_select');
        transitionToScene(this, 'TitleScene', undefined, 220);
      }
    });
  }

  private syncSparklerVisibility(): void {
    const show = featureFlags.isEnabled('enhancedAtmosphere');
    const piPerf = featureFlags.isEnabled('piPerformanceMode');
    for (const sp of this.sparklers) {
      sp.obj.setVisible(show && (!piPerf || sp.isPrimary));
    }
  }

  public update(_time: number, delta: number): void {
    const dtSec = Math.min(delta, 50) / 1000;
    this.elapsedSec += dtSec;

    if (featureFlags.isEnabled('enhancedAtmosphere')) {
      const piPerf = featureFlags.isEnabled('piPerformanceMode');
      for (const sp of this.sparklers) {
        if (piPerf && !sp.isPrimary) continue;
        sp.obj.x += (sp.vx + Math.sin(this.elapsedSec * 2.2 + sp.phase) * 10) * dtSec;
        sp.obj.y += sp.vy * dtSec;
        sp.obj.setAlpha(0.3 + 0.65 * Math.abs(Math.sin(this.elapsedSec * sp.twinkleFreq + sp.phase)));
        if (sp.obj.y > 268) {
          sp.obj.y = 66;
          sp.obj.x = 24 + Math.random() * (GAME_WIDTH - 48);
        }
      }
    }

    if (!this.canExit || isSceneTransitioning(this)) return;
    const inp = this.inputMgr.poll(0, false, this.time.now);
    if (inp.justStart || inp.justAttack) {
      fmSynth.sfx('menu_select');
      transitionToScene(this, 'TitleScene', undefined, 220);
    }
  }
}
