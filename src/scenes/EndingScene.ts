import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { CENTER_X, CENTER_Y, FONT_MED, FONT_SMALL, GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import { FIGHTER_MAP } from '../data/characters';
import { formatPromptGlyph, gamepadToast, onControlsChange } from '../systems/GamepadToast';
import { InputManager } from '../systems/InputManager';
import { progressStore, type ArcadeGrade } from '../systems/ProgressStore';
import { sessionStore } from '../systems/SessionStore';
import { applyRetroCameraFilters, playStageWipeIn } from '../systems/CameraEffects';
import { isSceneTransitioning, transitionToScene } from '../systems/SceneTransition';
import { settingsStore } from '../systems/SettingsStore';

interface SparklerParticle {
  obj: Phaser.GameObjects.Rectangle;
  vx: number;
  vy: number;
  phase: number;
  twinkleFreq: number;
  isPrimary: boolean;
}

interface CelebrationParticle {
  obj: Phaser.GameObjects.Rectangle;
  vx: number;
  vy: number;
  gravity: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  age: number;
  life: number;
}

interface CorvidFlyby {
  container: Phaser.GameObjects.Container;
  x: number;
  baseY: number;
  vx: number;
  phase: number;
  glintAccum: number;
}

/** The last joke: she is back in the doorway, and something is standing behind her. */
const TEASE_LINES: ReadonlyArray<{ speaker: string; color: number; text: string }> = [
  { speaker: 'A FAMILIAR OUTLINE', color: 0xffcf44, text: 'SORRY I AM LATE. YOU WILL NOT BELIEVE THE QUEUE.' },
  { speaker: 'DANNY SEXBANG', color: 0x3fa9f5, text: 'WAIT. WHAT IS THAT BEHIND YOU?' },
  { speaker: 'A FAMILIAR OUTLINE', color: 0xffcf44, text: 'OH. THAT IS FOR THE SEQUEL.' }
];
const TEASE_LINE_MS = 3400;
const TEASE_GUARD_MS = 420;

const SPARK_COLORS = [0xffcf44, 0x48e0f0, 0xff66cc, 0x3be07e, 0xfef08a, 0xc084fc] as const;

const BIRTHDAY_TOASTS: ReadonlyArray<{ x: number; color: number; lines: readonly string[] }> = [
  {
    x: 118,
    color: 0x3fa9f5,
    lines: ['DANNY: HAPPY BIRTHDAY!!', 'DANNY: WE KEPT YOUR DRINK!', 'DANNY: TIME TO PARTY!']
  },
  {
    x: 240,
    color: 0xe63946,
    lines: ['BRIAN: ... (THUMBS UP)', 'BRIAN: *APPROVING STARE*', 'BRIAN: ...HAPPY BDAY.']
  },
  {
    x: 368,
    color: 0xf59e0b,
    lines: ['ARIN: BEST BDAY EVER!', 'ARIN: IS IT STILL THERE?', 'ARIN: NOBODY LOOK BACK!']
  }
];

function getGradeColor(grade: ArcadeGrade): number {
  if (grade === 'S') return 0xffcf44;
  if (grade === 'A') return 0x3be07e;
  if (grade === 'B') return 0x48e0f0;
  return 0xf97316;
}

export class EndingScene extends Phaser.Scene {
  private inputMgr!: InputManager;
  private hKey: Phaser.Input.Keyboard.Key | null = null;
  private hHeld = false;
  private uiContainer!: Phaser.GameObjects.Container;
  private teaseIdx = 0;
  private teaseMs = 0;
  private teaseBox: Phaser.GameObjects.Container | null = null;
  private teaseSpeaker!: Phaser.GameObjects.BitmapText;
  private teaseText!: Phaser.GameObjects.BitmapText;
  private doorGlow!: Phaser.GameObjects.Ellipse;
  private watchingEyes: Phaser.GameObjects.Rectangle[] = [];
  private creditsText!: Phaser.GameObjects.BitmapText;
  private footerText!: Phaser.GameObjects.BitmapText;
  private canExit = false;
  private photoMode = false;
  private sparklers: SparklerParticle[] = [];
  private burstParticles: CelebrationParticle[] = [];
  private activeCorvid: CorvidFlyby | null = null;
  private nextCorvidAtSec = 2.6;
  private fireworkCount = 0;
  private lastToastAtMs = -9999;
  private toastHeroCursor = 0;
  private elapsedSec = 0;
  private creditsTimer: Phaser.Time.TimerEvent | null = null;
  private photoToastContainer: Phaser.GameObjects.Container | null = null;

  constructor() {
    super({ key: 'EndingScene' });
  }

  private getFooterLabel(): string {
    return `CLICK/${formatPromptGlyph('attack')}: CONFETTI   [H]: PHOTO   ${formatPromptGlyph('pause')}: TITLE`;
  }

  public create(): void {
    this.inputMgr = new InputManager(this);
    this.hKey = this.input.keyboard ? this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.H, false, false) : null;
    this.hHeld = false;
    this.canExit = false;
    this.photoMode = false;
    this.sparklers = [];
    this.burstParticles = [];
    this.activeCorvid = null;
    this.nextCorvidAtSec = 2.6;
    this.fireworkCount = 0;
    this.lastToastAtMs = -9999;
    this.toastHeroCursor = 0;
    this.elapsedSec = 0;
    this.creditsTimer = null;
    this.photoToastContainer = null;
    this.teaseIdx = 0;
    this.teaseMs = 0;
    this.watchingEyes = [];

    if (this.cameras?.main) {
      applyRetroCameraFilters(this, this.cameras.main);
      playStageWipeIn(this, this.cameras.main, 360);
    }
    fmSynth.playTrack('victory_ending');

    const unsub = settingsStore.subscribe(() => {
      if (this.cameras?.main) applyRetroCameraFilters(this, this.cameras.main);
    });
    const detachToast = gamepadToast.attachToScene(this);
    const unsubPad = onControlsChange(() => {
      if (this.footerText?.active) {
        this.footerText.setText(this.getFooterLabel());
      }
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsub();
      unsubPad();
      detachToast();
      if (this.creditsTimer) {
        this.creditsTimer.remove(false);
        this.creditsTimer = null;
      }
      this.clearDynamicFx();
    });

    this.add.image(CENTER_X, CENTER_Y, 'ending-outline').setDisplaySize(GAME_WIDTH, GAME_HEIGHT).setDepth(0);
    this.doorGlow = this.add
      .ellipse(243, 112, 104, 128, 0xffb347, 0.12)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(1);

    // Pooled celebratory ambient sparkler particles (gated by enhancedAtmosphere + Pi mode)
    for (let i = 0; i < 18; i++) {
      const col = SPARK_COLORS[i % SPARK_COLORS.length];
      const sz = i % 3 === 0 ? 3 : 2;
      const rect = this.add
        .rectangle(24 + Math.random() * (GAME_WIDTH - 48), 58 + Math.random() * 196, sz, sz, col, 0.82)
        .setDepth(5);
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

    // All UI chrome lives in uiContainer so [H] PHOTO MODE hides/restores everything cleanly!
    this.uiContainer = this.add.container(0, 0).setDepth(30);

    const topBanner = this.add.rectangle(CENTER_X, 34, 444, 52, 0x070812, 0.82).setStrokeStyle(2, 0xffcf44);
    const titleTxt = this.add.bitmapText(CENTER_X, 22, FONT_SMALL, 'TO BE CONTINUED', 24).setOrigin(0.5).setTint(0xffcf44);
    const subTxt = this.add
      .bitmapText(CENTER_X, 46, FONT_MED, 'THE BIRTHDAY GIRL WILL RETURN', 12)
      .setOrigin(0.5)
      .setTint(0xffa4c4);
    this.uiContainer.add([topBanner, titleTxt, subTxt]);

    const p1 = sessionStore.state.players[0];
    const p2 = sessionStore.state.players[1];
    const p1Score = p1.score;
    const isCoop = sessionStore.state.twoPlayer && p2.active;
    const p2Score = isCoop ? p2.score : 0;
    const runResult = sessionStore.results.finish(settingsStore.get().difficulty, 4);
    const rank = runResult.grade;

    if (runResult.rank !== null) {
      const badgeColor = runResult.isTopScore ? 0xffcf44 : 0x3be07e;
      const badgeText = runResult.isTopScore ? '#1 HIGH SCORE! NEW RECORD!' : `#${runResult.rank} HIGH SCORE!`;
      const badgeContainer = this.add.container(CENTER_X, 72);
      const badgeBg = this.add.rectangle(0, 0, 248, 16, 0x160f04, 0.92).setStrokeStyle(1, badgeColor);
      const badgeLbl = this.add.bitmapText(0, 0, FONT_SMALL, badgeText, 8).setOrigin(0.5).setTint(badgeColor);
      badgeContainer.add([badgeBg, badgeLbl]);
      this.uiContainer.add(badgeContainer);
      this.tweens.add({
        targets: badgeContainer,
        scale: 1.04,
        alpha: 0.8,
        duration: 420,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
    }

    // Compact bottom tally card (y=294..358, h=64) clear of the doorway and the three heroes' heads
    const cardBg = this.add.rectangle(CENTER_X, 326, 456, 64, 0x070812, 0.9).setStrokeStyle(2, 0x48e0f0);
    this.uiContainer.add(cardBg);

    if (isCoop) {
      this.uiContainer.add(
        this.add
          .bitmapText(
            CENTER_X,
            303,
            FONT_SMALL,
            `1P:${String(p1Score).padStart(6, '0')}  2P:${String(p2Score).padStart(6, '0')}  RANK:${rank}`,
            8
          )
          .setOrigin(0.5)
          .setTint(0x48e0f0)
      );
    } else {
      this.uiContainer.add(
        this.add
          .bitmapText(CENTER_X, 303, FONT_MED, `FINAL SCORE: ${String(p1Score).padStart(6, '0')}  RANK: ${rank}`, 12)
          .setOrigin(0.5)
          .setTint(0x48e0f0)
      );
    }

    this.uiContainer.add(this.add.rectangle(CENTER_X, 312, 434, 1, 0x3b4466));

    // Run Highlights Strip: MAX COMBO, STAGE RANK, HEROES
    const { maxCombo, bestStageGrade } = sessionStore.results;
    const heroTriad = p1.team.map((m) => (FIGHTER_MAP[m.id]?.shortName ?? m.id.toUpperCase()).slice(0, 3)).join('/');
    const comboStr = maxCombo > 0 ? String(maxCombo) : '--';

    this.uiContainer.add([
      this.add.bitmapText(24, 321, FONT_SMALL, `MAX COMBO:${comboStr}`, 8).setOrigin(0, 0.5).setTint(0xffa4c4),
      this.add
        .bitmapText(CENTER_X - 18, 321, FONT_SMALL, `STAGE RANK:${bestStageGrade ?? '--'}`, 8)
        .setOrigin(0.5)
        .setTint(bestStageGrade ? getGradeColor(bestStageGrade) : 0x9ca4c0),
      this.add.bitmapText(456, 321, FONT_SMALL, `HEROES:${heroTriad}`, 8).setOrigin(1, 0.5).setTint(0x3be07e)
    ]);

    const topEntry = progressStore.getLeaderboard()[0];
    const getLines = (): string[] => [
      'STARRING: DANNY SEXBANG, NINJA BRIAN & ARIN HANSON',
      topEntry
        ? `CABINET #1: ${topEntry.initials} ${String(topEntry.score).padStart(6, '0')} (${topEntry.grade}) - CLEARS: ${progressStore.getTotalClears()}`
        : 'BERLIN - GLASGOW - RETCON REALMS - THE FLEET',
      'NO CROWS, DUKES OR HEDGEHOGS WERE HARMED. THE DUKE IS A STATUE.',
      'HAPPY BIRTHDAY! CLICK OR ATTACK FOR CONFETTI!'
    ];
    this.creditsText = this.add.bitmapText(CENTER_X, 334, FONT_SMALL, getLines()[0], 8).setOrigin(0.5).setTint(0xffcf44);
    this.uiContainer.add(this.creditsText);

    this.footerText = this.add
      .bitmapText(CENTER_X, 348, FONT_SMALL, this.getFooterLabel(), 8)
      .setOrigin(0.5)
      .setTint(0x9be2ff);
    this.uiContainer.add(this.footerText);

    let lineIdx = 0;
    this.creditsTimer = this.time.addEvent({
      delay: 2600,
      loop: true,
      callback: () => {
        if (!this.creditsText?.active) return;
        this.tweens.add({
          targets: this.creditsText,
          alpha: 0,
          duration: 180,
          onComplete: () => {
            if (!this.creditsText?.active) return;
            const currentLines = getLines();
            lineIdx = (lineIdx + 1) % currentLines.length;
            this.creditsText.setText(currentLines[lineIdx]);
            this.tweens.add({ targets: this.creditsText, alpha: 1, duration: 200 });
          }
        });
      }
    });

    this.startTease();

    // Interactive pointer handler: click [H]: PHOTO zone to toggle photo mode, click TITLE zone to exit,
    // click anywhere else to launch pixel fireworks, rising confetti, and hero birthday toasts!
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (pointer: Phaser.Input.Pointer) => {
      if (isSceneTransitioning(this)) return;
      fmSynth.unlock();
      if (this.teaseBox) {
        this.nextTeaseLine();
        return;
      }

      if (!this.photoMode && pointer.y >= 339 && pointer.y <= 358) {
        if (pointer.x >= 210 && pointer.x <= 324) {
          this.togglePhotoMode();
          return;
        }
        if (pointer.x >= 340 && pointer.x <= 462 && this.canExit) {
          this.exitToTitle();
          return;
        }
      }

      const fx = Math.max(28, Math.min(GAME_WIDTH - 28, Math.round(pointer.x)));
      const fy = Math.max(46, Math.min(268, Math.round(pointer.y)));
      this.spawnFirework(fx, fy, true);
    });
  }

  private startTease(): void {
    this.uiContainer.setVisible(false);
    for (const sp of this.sparklers) sp.obj.setVisible(false);
    // Low in the dark left corner of the doorway, well clear of her outline
    this.watchingEyes = [181, 189].map((x) => this.add.rectangle(x, 74, 5, 3, 0xff2d3f, 1).setAlpha(0).setDepth(2));

    const box = this.add.rectangle(CENTER_X, 313, 456, 64, 0x070812, 0.92).setStrokeStyle(2, 0x5c6896);
    this.teaseSpeaker = this.add.bitmapText(28, 288, FONT_MED, '', 12);
    this.teaseText = this.add.bitmapText(28, 306, FONT_MED, '', 12).setMaxWidth(424).setTint(0xf2f4fa);
    this.teaseBox = this.add.container(0, 0, [box, this.teaseSpeaker, this.teaseText]).setDepth(30);
    this.showTeaseLine();
  }

  private showTeaseLine(): void {
    const line = TEASE_LINES[this.teaseIdx];
    this.teaseMs = 0;
    this.teaseSpeaker.setText(line.speaker).setTint(line.color);
    this.teaseText.setText(line.text);
    if (this.teaseIdx === 1) {
      fmSynth.sfx('menu_move');
      this.tweens.add({ targets: this.watchingEyes, alpha: 1, duration: 700, ease: 'Sine.easeIn' });
    }
  }

  private nextTeaseLine(): void {
    if (!this.teaseBox || this.teaseMs < TEASE_GUARD_MS) return;
    this.teaseIdx += 1;
    if (this.teaseIdx < TEASE_LINES.length) this.showTeaseLine();
    else this.finishTease();
  }

  private finishTease(): void {
    this.teaseBox?.destroy();
    this.teaseBox = null;
    for (const eye of this.watchingEyes) {
      this.tweens.killTweensOf(eye);
      this.tweens.add({ targets: eye.setAlpha(1), scaleY: 0, duration: 140, yoyo: true, repeat: -1, repeatDelay: 2600 });
    }
    this.syncSparklerVisibility();
    this.uiContainer.setVisible(true).setAlpha(0);
    this.tweens.add({ targets: this.uiContainer, alpha: 1, duration: 320 });
    this.spawnFirework(116, 102, false);
    this.time.delayedCall(400, () => {
      if (this.scene.isActive()) this.spawnFirework(366, 98, false);
    });
    this.time.delayedCall(600, () => {
      this.canExit = true;
    });
  }

  private clearDynamicFx(): void {
    for (const p of this.burstParticles) {
      if (p.obj.active) p.obj.destroy();
    }
    this.burstParticles = [];
    if (this.activeCorvid) {
      if (this.activeCorvid.container.active) this.activeCorvid.container.destroy();
      this.activeCorvid = null;
    }
    if (this.photoToastContainer) {
      if (this.photoToastContainer.active) this.photoToastContainer.destroy();
      this.photoToastContainer = null;
    }
  }

  private exitToTitle(): void {
    if (!this.canExit || isSceneTransitioning(this)) return;
    fmSynth.sfx('menu_select');
    transitionToScene(this, 'TitleScene', undefined, 220);
  }

  private togglePhotoMode(): void {
    this.photoMode = !this.photoMode;
    fmSynth.sfx('menu_move');
    this.tweens.killTweensOf(this.uiContainer);

    if (this.photoMode) {
      this.tweens.add({
        targets: this.uiContainer,
        alpha: 0,
        duration: 180,
        onComplete: () => {
          if (this.photoMode && this.uiContainer?.active) {
            this.uiContainer.setVisible(false);
          }
        }
      });
      this.showBriefPhotoToast('PHOTO MODE - PRESS H TO SHOW UI');
    } else {
      this.uiContainer.setVisible(true);
      this.tweens.add({
        targets: this.uiContainer,
        alpha: 1,
        duration: 180
      });
      if (this.photoToastContainer?.active) {
        this.photoToastContainer.destroy();
        this.photoToastContainer = null;
      }
    }
  }

  private showBriefPhotoToast(message: string): void {
    if (this.photoToastContainer?.active) {
      this.photoToastContainer.destroy();
      this.photoToastContainer = null;
    }
    const c = this.add.container(CENTER_X, 344).setDepth(45).setAlpha(0);
    const bg = this.add.rectangle(0, 0, 274, 16, 0x070812, 0.86).setStrokeStyle(1, 0xffcf44);
    const txt = this.add.bitmapText(0, 0, FONT_SMALL, message, 8).setOrigin(0.5).setTint(0xffcf44);
    c.add([bg, txt]);
    this.photoToastContainer = c;
    this.tweens.add({
      targets: c,
      alpha: 1,
      duration: 160,
      onComplete: () => {
        if (!c.active) return;
        this.tweens.add({
          targets: c,
          alpha: 0,
          delay: 1100,
          duration: 280,
          onComplete: () => {
            if (c.active) c.destroy();
            if (this.photoToastContainer === c) this.photoToastContainer = null;
          }
        });
      }
    });
  }

  private spawnFirework(x: number, y: number, interactive: boolean): void {
    const piPerf = false;
    const maxParticles = piPerf ? 48 : 130;
    const burstCount = piPerf ? 8 : 16;
    const confettiCount = piPerf ? 3 : 7;

    if (interactive) {
      const chime = this.fireworkCount % 3 === 0 ? 'combo_rank' : this.fireworkCount % 3 === 1 ? 'super_burst' : 'pickup_score';
      fmSynth.sfx(chime);
    }

    const baseColor = SPARK_COLORS[this.fireworkCount % SPARK_COLORS.length];
    const altColor = SPARK_COLORS[(this.fireworkCount + 2) % SPARK_COLORS.length];
    this.fireworkCount += 1;

    // Bright firework flash ring
    const ring = this.add.circle(x, y, 5, baseColor, 0.45).setStrokeStyle(2, 0xffffff, 0.9).setDepth(16);
    this.tweens.add({
      targets: ring,
      scale: 3.1,
      alpha: 0,
      duration: 280,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (ring.active) ring.destroy();
      }
    });

    // Radial pixel firework sparks
    for (let i = 0; i < burstCount; i++) {
      if (this.burstParticles.length >= maxParticles) break;
      const angle = (i / burstCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
      const speed = 56 + Math.random() * 76;
      const col = i % 3 === 0 ? 0xffffff : i % 2 === 0 ? baseColor : altColor;
      const sz = i % 2 === 0 ? 3 : 2;
      const obj = this.add.rectangle(x, y, sz, sz, col, 1).setDepth(17);
      this.burstParticles.push({
        obj,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 16,
        gravity: 96,
        swayAmp: 0,
        swayFreq: 0,
        phase: Math.random() * Math.PI * 2,
        age: 0,
        life: 0.62 + Math.random() * 0.34
      });
    }

    // Rising then fluttering celebratory confetti squares
    for (let i = 0; i < confettiCount; i++) {
      if (this.burstParticles.length >= maxParticles) break;
      const col = SPARK_COLORS[(this.fireworkCount + i) % SPARK_COLORS.length];
      const cx = x + (Math.random() - 0.5) * 34;
      const cy = y + (Math.random() - 0.5) * 16;
      const obj = this.add.rectangle(cx, cy, 4, 2, col, 0.95).setDepth(16);
      this.burstParticles.push({
        obj,
        vx: (Math.random() - 0.5) * 38,
        vy: -42 - Math.random() * 36,
        gravity: 68,
        swayAmp: 22 + Math.random() * 16,
        swayFreq: 5.5 + Math.random() * 2.5,
        phase: Math.random() * Math.PI * 2,
        age: 0,
        life: 1.35 + Math.random() * 0.55
      });
    }

    // Mini Danny / Brian / Arin birthday toast popup (rate-limited so screen stays crisp)
    if (interactive && !this.photoMode && this.time.now - this.lastToastAtMs >= 1450) {
      this.lastToastAtMs = this.time.now;
      const hero = BIRTHDAY_TOASTS[this.toastHeroCursor % BIRTHDAY_TOASTS.length];
      const msg = hero.lines[Math.floor(this.toastHeroCursor / BIRTHDAY_TOASTS.length) % hero.lines.length];
      this.toastHeroCursor += 1;
      this.spawnHeroToast(hero.x, 114, msg, hero.color);
    }

    // Trigger friendly golden-glint Corvid cameo on every 4th firework if not already flying
    if (interactive && this.fireworkCount % 4 === 0 && !this.activeCorvid) {
      this.launchCorvidCameo();
    }
  }

  private spawnHeroToast(x: number, y: number, text: string, accent: number): void {
    const clampedX = Math.max(104, Math.min(GAME_WIDTH - 104, x));
    const pillW = Math.min(214, Math.max(120, text.length * 8 + 16));
    const container = this.add.container(clampedX, y).setDepth(26).setAlpha(0);
    const bg = this.add.rectangle(0, 0, pillW, 16, 0x070812, 0.92).setStrokeStyle(1, accent);
    const lbl = this.add.bitmapText(0, 0, FONT_SMALL, text, 8).setOrigin(0.5).setTint(0xfef08a);
    container.add([bg, lbl]);

    this.tweens.add({
      targets: container,
      y: y - 16,
      alpha: 1,
      duration: 240,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (!container.active) return;
        this.tweens.add({
          targets: container,
          y: y - 28,
          alpha: 0,
          delay: 950,
          duration: 320,
          onComplete: () => {
            if (container.active) container.destroy();
          }
        });
      }
    });
  }

  private launchCorvidCameo(): void {
    if (this.activeCorvid) return;
    const fromLeft = Math.random() < 0.5;
    const startX = fromLeft ? -26 : GAME_WIDTH + 26;
    const baseY = 82 + Math.random() * 44;
    const vx = fromLeft ? 132 : -132;

    const container = this.add.container(startX, baseY).setDepth(20);
    const aura = this.add.circle(0, 0, 12, 0xffcf44, 0.24);
    container.add(aura);

    if (this.textures.exists('corvid')) {
      const bird = this.add.sprite(0, 0, 'corvid', 2).setScale(0.76).setFlipX(!fromLeft);
      if (this.anims.exists('corvid:fly')) bird.play('corvid:fly');
      container.add(bird);
    } else {
      const gem = this.add.rectangle(0, 0, 10, 6, 0xc084fc).setStrokeStyle(1, 0xffcf44);
      container.add(gem);
    }

    fmSynth.sfx('corvid_caw');
    this.activeCorvid = {
      container,
      x: startX,
      baseY,
      vx,
      phase: Math.random() * Math.PI * 2,
      glintAccum: 0
    };
  }

  private syncSparklerVisibility(): void {
    const show = true;
    const piPerf = false;
    for (const sp of this.sparklers) {
      sp.obj.setVisible(show && (!piPerf || sp.isPrimary));
    }
  }

  private updateTease(dtMs: number): void {
    this.teaseMs += dtMs;
    if (isSceneTransitioning(this)) return;
    const inp = this.inputMgr.poll(0, false, this.time.now);
    if (inp.justAttack || inp.justJump || inp.justStart || this.teaseMs >= TEASE_LINE_MS) this.nextTeaseLine();
  }

  public update(_time: number, delta: number): void {
    const dtSec = Math.min(delta, 50) / 1000;
    this.elapsedSec += dtSec;
    this.doorGlow.setAlpha(0.7 + 0.3 * Math.sin(this.elapsedSec * 2.1));
    if (this.teaseBox) {
      this.updateTease(dtSec * 1000);
      return;
    }

    if (true) {
      const piPerf = false;
      for (const sp of this.sparklers) {
        if (piPerf && !sp.isPrimary) continue;
        sp.obj.x += (sp.vx + Math.sin(this.elapsedSec * 2.2 + sp.phase) * 10) * dtSec;
        sp.obj.y += sp.vy * dtSec;
        sp.obj.setAlpha(0.3 + 0.65 * Math.abs(Math.sin(this.elapsedSec * sp.twinkleFreq + sp.phase)));
        if (sp.obj.y > 282) {
          sp.obj.y = 62;
          sp.obj.x = 24 + Math.random() * (GAME_WIDTH - 48);
        }
      }
    }

    // Update active firework & confetti burst particles
    for (let i = this.burstParticles.length - 1; i >= 0; i--) {
      const p = this.burstParticles[i];
      p.age += dtSec;
      if (p.age >= p.life || !p.obj.active) {
        if (p.obj.active) p.obj.destroy();
        this.burstParticles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dtSec;
      const sway = p.swayAmp > 0 ? Math.sin(this.elapsedSec * p.swayFreq + p.phase) * p.swayAmp : 0;
      p.obj.x += (p.vx + sway) * dtSec;
      p.obj.y += p.vy * dtSec;
      const lifeRatio = 1 - p.age / p.life;
      p.obj.setAlpha(Math.max(0, Math.min(1, lifeRatio * 1.35)));
      if (p.swayAmp > 0) {
        p.obj.angle += 210 * dtSec;
      }
    }

    // Update swooping friendly golden-glint Corvid cameo
    if (!this.activeCorvid && this.elapsedSec >= this.nextCorvidAtSec) {
      this.nextCorvidAtSec = this.elapsedSec + 13.5;
      this.launchCorvidCameo();
    }
    if (this.activeCorvid) {
      const c = this.activeCorvid;
      c.x += c.vx * dtSec;
      const cy = c.baseY + Math.sin(this.elapsedSec * 4.2 + c.phase) * 12;
      c.container.setPosition(Math.round(c.x), Math.round(cy));

      if (!false) {
        c.glintAccum += dtSec;
        if (c.glintAccum >= 0.065) {
          c.glintAccum = 0;
          const glint = this.add
            .rectangle(Math.round(c.x), Math.round(cy + 2), 3, 3, Math.random() < 0.65 ? 0xffcf44 : 0xc084fc, 0.92)
            .setDepth(18);
          this.tweens.add({
            targets: glint,
            y: glint.y + 12,
            alpha: 0,
            scale: 0.3,
            duration: 460,
            onComplete: () => {
              if (glint.active) glint.destroy();
            }
          });
        }
      }

      if (c.x < -44 || c.x > GAME_WIDTH + 44) {
        c.container.destroy();
        this.activeCorvid = null;
      }
    }

    if (isSceneTransitioning(this)) return;

    const hDown = Boolean(this.hKey?.isDown);
    const hJustDown = hDown && !this.hHeld;
    this.hHeld = hDown;
    if (hJustDown) {
      this.togglePhotoMode();
      return;
    }

    const inp = this.inputMgr.poll(0, false, this.time.now);
    const escJustDown = this.inputMgr.isEscJustDown() || Boolean(inp.justPause && !inp.justStart);

    // Attack or Jump launches festive sky fireworks & confetti!
    if (inp.justAttack || inp.justJump) {
      const fx = Math.round(72 + Math.random() * (GAME_WIDTH - 144));
      const fy = Math.round(72 + Math.random() * 102);
      this.spawnFirework(fx, fy, true);
      return;
    }

    if (escJustDown && this.photoMode) {
      this.togglePhotoMode();
      return;
    }

    if (this.canExit && (inp.justStart || escJustDown)) {
      this.exitToTitle();
    }
  }
}
