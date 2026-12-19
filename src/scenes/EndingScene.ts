import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { CENTER_X, CENTER_Y, FONT_MED, FONT_SMALL, GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import { FIGHTER_MAP } from '../data/characters';
import { featureFlags } from '../systems/FeatureFlags';
import { formatPromptGlyph, gamepadToast } from '../systems/GamepadToast';
import { InputManager } from '../systems/InputManager';
import { progressStore, type ArcadeGrade } from '../systems/ProgressStore';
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

function getGradeColor(grade: ArcadeGrade): number {
  if (grade === 'S') return 0xffcf44;
  if (grade === 'A') return 0x3be07e;
  if (grade === 'B') return 0x48e0f0;
  return 0xf97316;
}

export class EndingScene extends Phaser.Scene {
  private inputMgr!: InputManager;
  private creditsText!: Phaser.GameObjects.BitmapText;
  private canExit = false;
  private sparklers: SparklerParticle[] = [];
  private elapsedSec = 0;
  private creditsTimer: Phaser.Time.TimerEvent | null = null;

  constructor() {
    super({ key: 'EndingScene' });
  }

  public create(): void {
    this.inputMgr = new InputManager(this);
    this.canExit = false;
    this.sparklers = [];
    this.elapsedSec = 0;
    this.creditsTimer = null;

    if (this.cameras?.main) {
      applyRetroCameraFilters(this, this.cameras.main);
      playStageWipeIn(this, this.cameras.main, 360);
    }
    fmSynth.playTrack('victory_ending');

    const unsub = settingsStore.subscribe(() => {
      if (this.cameras?.main) applyRetroCameraFilters(this, this.cameras.main);
    });
    const unsubFlags = featureFlags.subscribe(() => this.syncSparklerVisibility());
    const detachToast = gamepadToast.attachToScene(this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsub();
      unsubFlags();
      detachToast();
      if (this.creditsTimer) {
        this.creditsTimer.remove(false);
        this.creditsTimer = null;
      }
    });

    this.add.image(CENTER_X, CENTER_Y, 'ending-birthday').setDisplaySize(GAME_WIDTH, GAME_HEIGHT);

    // Pooled celebratory sparkler & firework glint particles (gated by enhancedAtmosphere + Pi mode)
    for (let i = 0; i < 18; i++) {
      const col = SPARK_COLORS[i % SPARK_COLORS.length];
      const sz = i % 3 === 0 ? 3 : 2;
      const rect = this.add.rectangle(
        24 + Math.random() * (GAME_WIDTH - 48),
        56 + Math.random() * 190,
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

    const p1 = sessionStore.state.players[0];
    const p2 = sessionStore.state.players[1];
    const p1Score = p1.score;
    const isCoop = sessionStore.state.twoPlayer && p2.active;
    const p2Score = isCoop ? p2.score : 0;
    const rankScore = isCoop ? Math.max(p1Score, p2Score) : p1Score;
    const rank: ArcadeGrade = rankScore >= 50000 ? 'S' : rankScore >= 32000 ? 'A' : rankScore >= 18000 ? 'B' : 'C';

    const leadHeroId = isCoop && p2Score > p1Score ? p2.activeFighter : p1.activeFighter;
    const leadInitials = (FIGHTER_MAP[leadHeroId]?.shortName ?? 'PLR').slice(0, 3);
    const runResult = progressStore.recordRunScore({
      initials: leadInitials,
      score: rankScore,
      heroId: leadHeroId,
      difficulty: settingsStore.get().difficulty,
      worldReached: 3,
      grade: rank
    });

    if (runResult.rank !== null) {
      const badgeColor = runResult.isTopScore ? 0xffcf44 : 0x3be07e;
      const badgeText = runResult.isTopScore
        ? '#1 HIGH SCORE! NEW RECORD!'
        : `#${runResult.rank} HIGH SCORE!`;
      const badgeContainer = this.add.container(CENTER_X, 80);
      const badgeBg = this.add.rectangle(0, 0, 248, 18, 0x160f04, 0.92).setStrokeStyle(1, badgeColor);
      const badgeLbl = this.add.bitmapText(0, 0, FONT_SMALL, badgeText, 8).setOrigin(0.5).setTint(badgeColor);
      badgeContainer.add([badgeBg, badgeLbl]);
      this.tweens.add({
        targets: badgeContainer,
        scale: 1.04,
        alpha: 0.78,
        duration: 420,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
    }

    // Bottom arcade tally card (y=250..352) leaving center birthday art clearly visible
    this.add.rectangle(CENTER_X, 301, 448, 102, 0x070812, 0.91).setStrokeStyle(2, 0x48e0f0);

    if (isCoop) {
      this.add
        .bitmapText(
          CENTER_X,
          263,
          FONT_SMALL,
          `1P:${String(p1Score).padStart(6, '0')}  2P:${String(p2Score).padStart(6, '0')}  RANK:${rank}`,
          8
        )
        .setOrigin(0.5)
        .setTint(0x48e0f0);
    } else {
      this.add
        .bitmapText(CENTER_X, 263, FONT_MED, `FINAL SCORE: ${String(p1Score).padStart(6, '0')}  RANK: ${rank}`, 12)
        .setOrigin(0.5)
        .setTint(0x48e0f0);
    }

    this.add.rectangle(CENTER_X, 275, 420, 1, 0x3b4466);

    // Compact Top-3 Arcade Leaderboard Tally
    const topBoard = progressStore.getLeaderboard().slice(0, 3);
    topBoard.forEach((entry, idx) => {
      const rowY = 285 + idx * 12;
      const isNewRow = runResult.rank === idx + 1;
      const rowTint = isNewRow ? 0xffcf44 : idx === 0 ? 0xfef08a : 0xdbe2f4;
      const marker = isNewRow ? '>' : ' ';
      const heroCol = entry.heroId.toUpperCase().slice(0, 5).padEnd(5, ' ');
      const worldCol = `W${entry.worldReached}`;
      const scoreCol = String(entry.score).padStart(6, '0');

      this.add
        .bitmapText(34, rowY, FONT_SMALL, `${marker}#${idx + 1} ${entry.initials.padEnd(3, ' ')}  ${heroCol}  ${worldCol}`, 8)
        .setOrigin(0, 0.5)
        .setTint(rowTint);
      this.add
        .bitmapText(312, rowY, FONT_SMALL, entry.grade, 8)
        .setOrigin(0.5)
        .setTint(getGradeColor(entry.grade));
      this.add
        .bitmapText(446, rowY, FONT_SMALL, scoreCol, 8)
        .setOrigin(1, 0.5)
        .setTint(rowTint);
    });

    this.add.rectangle(CENTER_X, 321, 420, 1, 0x2a3250);

    const getLines = (): string[] => [
      'STARRING: DANNY, BRIAN & ARIN',
      'WORLD 1: GLASGOW   WORLD 2: BERLIN',
      'WORLD 3: FANTASY REALM',
      `PRESS ${formatPromptGlyph('pause')} OR ${formatPromptGlyph('attack')} FOR TITLE`
    ];
    this.creditsText = this.add.bitmapText(CENTER_X, 336, FONT_MED, getLines()[0], 12).setOrigin(0.5).setTint(0xffcf44);

    let lineIdx = 0;
    this.creditsTimer = this.time.addEvent({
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
            const currentLines = getLines();
            lineIdx = (lineIdx + 1) % currentLines.length;
            this.creditsText.setText(currentLines[lineIdx]);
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
