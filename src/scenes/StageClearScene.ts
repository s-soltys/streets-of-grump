import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { CENTER_X, CENTER_Y, FONT_MED, FONT_SMALL, GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import { FIGHTER_MAP } from '../data/characters';
import { HERO_FRAMES, HERO_SHEET } from '../data/spriteFrames';
import { getStageDef } from '../data/worlds';
import { formatPromptGlyph, gamepadToast, onControlsChange } from '../systems/GamepadToast';
import { InputManager } from '../systems/InputManager';
import type { ArcadeGrade } from '../systems/ProgressStore';
import { sessionStore } from '../systems/SessionStore';
import { applyRetroCameraFilters, playStageWipeIn } from '../systems/CameraEffects';
import { isSceneTransitioning } from '../systems/SceneTransition';
import { settingsStore } from '../systems/SettingsStore';
import { advanceAfterStageClear } from '../systems/StageRouter';
import { visualFlags } from '../systems/VisualFlags';
import type { StageClearData } from '../types/game';

type TallyPhase = 'clear' | 'time' | 'hp' | 'done';

export class StageClearScene extends Phaser.Scene {
  private inputMgr!: InputManager;
  private stageId = 'w1-1';
  private timeLeft = 0;
  private stageScore = 0;
  private clearBonus = 3000;
  private timeBonus = 0;
  private hpBonus = 0;
  private row3Label = 'HP BONUS';
  private clearRem = 0;
  private timeRem = 0;
  private hpRem = 0;

  private p1TargetScore = 0;
  private p1ShownScore = 0;
  private p2TargetScore = 0;
  private p2ShownScore = 0;

  private tallyPhase: TallyPhase = 'clear';
  private tickSfxAccumMs = 0;
  private guardMs = 260;
  private gradeLetter: ArcadeGrade = 'A';
  private isNewBest = false;

  private clearValText!: Phaser.GameObjects.BitmapText;
  private timeValText!: Phaser.GameObjects.BitmapText;
  private hpValText!: Phaser.GameObjects.BitmapText;
  private totalText!: Phaser.GameObjects.BitmapText;
  private p2ScoreText: Phaser.GameObjects.BitmapText | null = null;
  private rankBadge!: Phaser.GameObjects.Container;
  private rankHaloTween: Phaser.Tweens.Tween | null = null;
  private gradeColor = 0xffcf44;
  private newBestBadge: Phaser.GameObjects.Container | null = null;
  private readyPrompt!: Phaser.GameObjects.BitmapText;
  private ready = false;

  constructor() {
    super({ key: 'StageClearScene' });
  }

  public init(data: StageClearData): void {
    this.stageId = data?.stageId ?? 'w1-1';
    this.timeLeft = Math.max(0, data?.timeLeft ?? 0);
    this.stageScore = Math.max(0, Math.round(data?.stageScore ?? 0));
    this.clearBonus = 3000;
    this.timeBonus = this.timeLeft * 50;
    const p1 = sessionStore.state.players[0];
    const totalHp = p1.team.reduce((acc, m) => acc + Math.max(0, Math.round(m.hp)), 0);
    const totalMaxHp = Math.max(1, p1.team.reduce((acc, m) => acc + Math.max(1, Math.round(m.maxHp)), 0));
    const baseHpBonus = totalHp * 10;
    if (data?.extraBonusLabel && typeof data.extraBonusValue === 'number') {
      this.row3Label = data.extraBonusLabel.toUpperCase().slice(0, 14);
      this.hpBonus = Math.max(0, Math.round(data.extraBonusValue));
    } else {
      this.row3Label = 'HP BONUS';
      this.hpBonus = baseHpBonus;
    }

    const stage = getStageDef(this.stageId);
    const mode = data?.mode ?? stage.mode ?? 'brawler';
    const hpRatio = totalHp / totalMaxHp;
    if (mode === 'horizontal_race' || mode === 'vertical_race') {
      const totalStagePts = this.stageScore + this.clearBonus + this.timeBonus + this.hpBonus;
      if (hpRatio >= 0.72 && totalStagePts >= 11000) this.gradeLetter = 'S';
      else if (hpRatio >= 0.5 && totalStagePts >= 7500) this.gradeLetter = 'A';
      else if (hpRatio >= 0.3) this.gradeLetter = 'B';
      else this.gradeLetter = 'C';
    } else if (mode === 'roaming_boss') {
      if (hpRatio >= 0.75 && this.timeLeft >= 35) this.gradeLetter = 'S';
      else if (hpRatio >= 0.55 && this.timeLeft >= 18) this.gradeLetter = 'A';
      else if (hpRatio >= 0.32) this.gradeLetter = 'B';
      else this.gradeLetter = 'C';
    } else if (hpRatio >= 0.82 && this.timeLeft >= 38) {
      this.gradeLetter = 'S';
    } else if (hpRatio >= 0.62 && this.timeLeft >= 20) {
      this.gradeLetter = 'A';
    } else if (hpRatio >= 0.38) {
      this.gradeLetter = 'B';
    } else {
      this.gradeLetter = 'C';
    }

    this.clearRem = this.clearBonus;
    this.timeRem = this.timeBonus;
    this.hpRem = this.hpBonus;
    this.tallyPhase = 'clear';
    this.tickSfxAccumMs = 0;
    this.guardMs = 260;
    this.isNewBest = false;
    this.newBestBadge = null;
    this.ready = false;
  }

  private getContinuePromptLabel(): string {
    return `CLICK / ${formatPromptGlyph('attack')} TO CONTINUE`;
  }

  public create(): void {
    this.inputMgr = new InputManager(this);
    this.p2ScoreText = null;
    if (this.cameras?.main) {
      applyRetroCameraFilters(this, this.cameras.main);
      playStageWipeIn(this, this.cameras.main, 220);
    }
    fmSynth.playTrack('stage_clear');

    const unsub = settingsStore.subscribe(() => {
      if (this.cameras?.main) applyRetroCameraFilters(this, this.cameras.main);
    });
    const detachToast = gamepadToast.attachToScene(this);
    const unsubPad = onControlsChange(() => {
      if (this.readyPrompt?.active) {
        this.readyPrompt.setText(this.getContinuePromptLabel());
      }
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsub();
      unsubPad();
      detachToast();
      this.rankHaloTween?.stop();
      this.rankHaloTween = null;
    });

    const stage = getStageDef(this.stageId);
    if (!sessionStore.state.clearedStages.includes(stage.id)) sessionStore.state.clearedStages.push(stage.id);
    if (stage.worldClearAfter && !sessionStore.state.clearedWorlds.includes(stage.worldClearAfter)) {
      sessionStore.state.clearedWorlds.push(stage.worldClearAfter);
    }

    this.add.rectangle(CENTER_X, CENTER_Y, GAME_WIDTH, GAME_HEIGHT, 0x0b0e1e);
    this.add.rectangle(CENTER_X, CENTER_Y, 440, 308, 0x10142a).setStrokeStyle(2, 0xf5b942);
    this.add.bitmapText(CENTER_X, 50, FONT_SMALL, 'STAGE CLEAR!', 24).setOrigin(0.5).setTint(0xffcf44);
    this.add.bitmapText(CENTER_X, 80, FONT_MED, `${stage.stageNumber} - ${stage.title}`, 12).setOrigin(0.5).setTint(0x48e0f0);
    this.add.rectangle(CENTER_X, 94, 404, 1, 0x2f3858);

    const p1 = sessionStore.state.players[0];
    const p2 = sessionStore.state.players[1];
    const heroDef = FIGHTER_MAP[p1.activeFighter];
    const footOriginY = HERO_SHEET.footAnchorY / HERO_SHEET.frameHeight;

    if (sessionStore.state.twoPlayer && p2.active) {
      const hero2Def = FIGHTER_MAP[p2.activeFighter];
      this.addGroundedShadow(64, 244, 44, 12);
      this.addGroundedShadow(116, 250, 44, 12);
      const h1 = this.add
        .sprite(64, 243, heroDef.textureKey, HERO_FRAMES.victory[0])
        .setOrigin(0.5, footOriginY)
        .setScale(0.86);
      const h2 = this.add
        .sprite(116, 249, hero2Def.textureKey, HERO_FRAMES.victory[0])
        .setOrigin(0.5, footOriginY)
        .setScale(0.86);
      if (this.anims.exists(`${heroDef.textureKey}:victory`)) h1.play(`${heroDef.textureKey}:victory`);
      if (this.anims.exists(`${hero2Def.textureKey}:victory`)) h2.play(`${hero2Def.textureKey}:victory`);
    } else {
      this.addGroundedShadow(88, 246, 56, 14);
      const hero = this.add
        .sprite(88, 245, heroDef.textureKey, HERO_FRAMES.victory[0])
        .setOrigin(0.5, footOriginY);
      if (this.anims.exists(`${heroDef.textureKey}:victory`)) {
        hero.play(`${heroDef.textureKey}:victory`);
      }
    }

    const totalAdd = this.clearBonus + this.timeBonus + this.hpBonus;
    const tally = sessionStore.results.clear(stage, this.stageScore, totalAdd, this.gradeLetter);
    this.p1ShownScore = tally.p1Start;
    this.p2ShownScore = tally.p2Start;
    this.p1TargetScore = tally.p1Target;
    this.p2TargetScore = tally.p2Target;
    this.isNewBest = tally.newBest;

    this.add.bitmapText(162, 118, FONT_MED, 'CLEAR BONUS', 12).setTint(0xdbe2f4);
    this.clearValText = this.add
      .bitmapText(426, 118, FONT_MED, String(this.clearRem).padStart(6, '0'), 12)
      .setOrigin(1, 0)
      .setTint(0xffcf44);

    this.add.bitmapText(162, 146, FONT_MED, 'TIME BONUS', 12).setTint(0xdbe2f4);
    this.timeValText = this.add
      .bitmapText(426, 146, FONT_MED, String(this.timeRem).padStart(6, '0'), 12)
      .setOrigin(1, 0)
      .setTint(0x3be07e);

    this.add.bitmapText(162, 174, FONT_MED, this.row3Label, 12).setTint(0xdbe2f4);
    this.hpValText = this.add
      .bitmapText(426, 174, FONT_MED, String(this.hpRem).padStart(6, '0'), 12)
      .setOrigin(1, 0)
      .setTint(0x48e0f0);

    this.add.rectangle(294, 200, 268, 2, 0x5c6896);

    this.add.bitmapText(162, 212, FONT_MED, sessionStore.state.twoPlayer ? '1P SCORE' : 'SCORE', 12).setTint(0xffa4c4);
    this.totalText = this.add
      .bitmapText(426, 212, FONT_MED, String(this.p1ShownScore).padStart(6, '0'), 12)
      .setOrigin(1, 0)
      .setTint(0xffcf44);

    if (sessionStore.state.twoPlayer && p2.active) {
      this.add.bitmapText(162, 234, FONT_MED, '2P SCORE', 12).setTint(0x48e0f0);
      this.p2ScoreText = this.add
        .bitmapText(426, 234, FONT_MED, String(this.p2ShownScore).padStart(6, '0'), 12)
        .setOrigin(1, 0)
        .setTint(0x48e0f0);
    }

    // Stamp-in arcade Stage Grade Badge (S / A / B / C) cleanly positioned above hero head
    const gradeColor =
      this.gradeLetter === 'S'
        ? 0xffcf44
        : this.gradeLetter === 'A'
          ? 0x3be07e
          : this.gradeLetter === 'B'
            ? 0x48e0f0
            : 0xf97316;
    this.gradeColor = gradeColor;
    this.rankHaloTween = null;
    this.rankBadge = this.add.container(88, 130).setVisible(false);
    const badgeBg = this.add.rectangle(0, 0, 56, 40, 0x0b0d18, 0.96).setStrokeStyle(2, gradeColor);
    const badgeLbl = this.add.bitmapText(0, -12, FONT_SMALL, 'RANK', 8).setOrigin(0.5).setTint(0x9ca4c0);
    const badgeVal = this.add.bitmapText(0, 6, FONT_SMALL, this.gradeLetter, 24).setOrigin(0.5).setTint(gradeColor);
    this.rankBadge.add([badgeBg, badgeLbl, badgeVal]);

    if (this.isNewBest) {
      this.newBestBadge = this.add.container(88, 102).setVisible(false);
      const nbBg = this.add.rectangle(0, 0, 84, 15, 0x221604, 0.96).setStrokeStyle(1, 0xffcf44);
      const nbTxt = this.add.bitmapText(0, 0, FONT_SMALL, 'NEW BEST!', 8).setOrigin(0.5).setTint(0xffcf44);
      this.newBestBadge.add([nbBg, nbTxt]);
    }

    this.add.bitmapText(CENTER_X, 276, FONT_MED, heroDef.victoryLine, 12).setOrigin(0.5).setTint(heroDef.accentColor);
    this.readyPrompt = this.add
      .bitmapText(CENTER_X, 308, FONT_MED, this.getContinuePromptLabel(), 12)
      .setOrigin(0.5)
      .setTint(0xffcf44)
      .setVisible(false);

    this.input.on(Phaser.Input.Events.POINTER_DOWN, () => {
      if (this.guardMs > 0 || isSceneTransitioning(this)) return;
      if (!this.ready) {
        this.finishTallyImmediately();
      } else {
        this.proceed();
      }
    });
  }

  private addGroundedShadow(x: number, y: number, w: number, h: number): void {
    if (this.textures.exists('shadow-soft')) {
      this.add.image(x, y, 'shadow-soft').setDisplaySize(w, h).setAlpha(0.65);
    } else {
      this.add.ellipse(x, y, w * 0.84, h * 0.84, 0x05060e, 0.54);
    }
  }

  private completeTallyPresentation(): void {
    if (this.ready) return;
    this.ready = true;
    this.tallyPhase = 'done';
    this.clearRem = 0;
    this.timeRem = 0;
    this.hpRem = 0;
    this.p1ShownScore = this.p1TargetScore;
    this.p2ShownScore = this.p2TargetScore;

    this.clearValText.setText(String(this.clearBonus).padStart(6, '0'));
    this.timeValText.setText(String(this.timeBonus).padStart(6, '0'));
    this.hpValText.setText(String(this.hpBonus).padStart(6, '0'));
    this.totalText.setText(String(this.p1ShownScore).padStart(6, '0'));
    this.p2ScoreText?.setText(String(this.p2ShownScore).padStart(6, '0'));

    fmSynth.sfx('combo_cheer');
    const slamMode = visualFlags.get('stageClearRankSlam');
    if (slamMode === 'neon_halo') {
      const halo = this.add
        .ellipse(88, 130, 74, 54, this.gradeColor, 0.22)
        .setStrokeStyle(2, this.gradeColor, 0.85)
        .setBlendMode(Phaser.BlendModes.ADD);
      this.children.moveBelow(halo, this.rankBadge);
      this.rankHaloTween = this.tweens.add({
        targets: halo,
        scaleX: 1.22,
        scaleY: 1.22,
        alpha: 0.35,
        duration: 540,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
    }
    this.rankBadge.setVisible(true).setScale(slamMode === 'stamp_slam' ? 2.5 : 2.1).setAlpha(0);
    this.tweens.add({
      targets: this.rankBadge,
      scale: 1,
      alpha: 1,
      duration: slamMode === 'stamp_slam' ? 220 : 240,
      ease: 'Back.easeOut'
    });
    if (slamMode === 'stamp_slam') {
      this.cameras?.main?.shake(110, 0.004);
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2;
        const col = i % 3 === 0 ? 0xffcf44 : i % 3 === 1 ? 0xffffff : 0x48e0f0;
        const sp = this.add.rectangle(88, 130, 4, 2, col, 0.96).setAngle((ang * 180) / Math.PI);
        this.tweens.add({
          targets: sp,
          x: 88 + Math.cos(ang) * 44,
          y: 130 + Math.sin(ang) * 32,
          alpha: 0,
          duration: 360,
          ease: 'Quad.easeOut',
          onComplete: () => {
            if (sp.active) sp.destroy();
          }
        });
      }
    } else if (!false) {
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const spark = this.add.rectangle(88, 130, 3, 3, i % 2 === 0 ? 0xffcf44 : 0x48e0f0, 0.95);
        this.tweens.add({
          targets: spark,
          x: 88 + Math.cos(ang) * 34,
          y: 130 + Math.sin(ang) * 26,
          alpha: 0,
          scale: 0.25,
          duration: 380,
          ease: 'Quad.easeOut',
          onComplete: () => {
            if (spark.active) spark.destroy();
          }
        });
      }
    }
    if (this.newBestBadge) {
      this.newBestBadge.setVisible(true).setScale(1.6).setAlpha(0);
      this.tweens.add({
        targets: this.newBestBadge,
        scale: 1,
        alpha: 1,
        duration: 260,
        delay: 110,
        ease: 'Back.easeOut',
        onComplete: () => {
          if (!this.newBestBadge?.active) return;
          this.tweens.add({
            targets: this.newBestBadge,
            alpha: 0.65,
            duration: 380,
            yoyo: true,
            repeat: -1
          });
        }
      });
    }
    this.readyPrompt.setVisible(true);
    this.tweens.add({
      targets: this.readyPrompt,
      alpha: 0.35,
      duration: 420,
      yoyo: true,
      repeat: -1
    });
  }

  private finishTallyImmediately(): void {
    this.completeTallyPresentation();
  }

  private proceed(): void {
    if (isSceneTransitioning(this)) return;
    fmSynth.sfx('menu_select');
    advanceAfterStageClear(this, this.stageId);
  }

  public update(_time: number, delta: number): void {
    const dtMs = Math.min(delta, 50);
    const dtSec = dtMs / 1000;
    if (this.guardMs > 0) this.guardMs = Math.max(0, this.guardMs - dtMs);

    // Frame-rate independent sequential SoR2 bonus drain into total score (~1.35s total)
    if (!this.ready) {
      const totalAdd = Math.max(1, this.clearBonus + this.timeBonus + this.hpBonus);
      const drainStep = Math.max(40, Math.round((totalAdd / 1.35) * dtSec));
      let drained = 0;

      if (this.tallyPhase === 'clear') {
        drained = Math.min(this.clearRem, drainStep);
        this.clearRem -= drained;
        this.clearValText.setText(String(this.clearRem).padStart(6, '0'));
        if (this.clearRem <= 0) this.tallyPhase = 'time';
      } else if (this.tallyPhase === 'time') {
        drained = Math.min(this.timeRem, drainStep);
        this.timeRem -= drained;
        this.timeValText.setText(String(this.timeRem).padStart(6, '0'));
        if (this.timeRem <= 0) this.tallyPhase = 'hp';
      } else if (this.tallyPhase === 'hp') {
        drained = Math.min(this.hpRem, drainStep);
        this.hpRem -= drained;
        this.hpValText.setText(String(this.hpRem).padStart(6, '0'));
        if (this.hpRem <= 0) {
          this.completeTallyPresentation();
        }
      }

      if (drained > 0) {
        this.p1ShownScore = Math.min(this.p1TargetScore, this.p1ShownScore + drained);
        this.totalText.setText(String(this.p1ShownScore).padStart(6, '0'));
        if (this.p2ScoreText) {
          this.p2ShownScore = Math.min(this.p2TargetScore, this.p2ShownScore + drained);
          this.p2ScoreText.setText(String(this.p2ShownScore).padStart(6, '0'));
        }
        this.tickSfxAccumMs += dtMs;
        if (this.tickSfxAccumMs >= 55) {
          this.tickSfxAccumMs -= 55;
          fmSynth.sfx('score_tick');
        }
      }
    }

    if (this.guardMs > 0 || isSceneTransitioning(this)) return;

    const inp = this.inputMgr.poll(0, false, this.time.now);
    const escJustDown = this.inputMgr.isEscJustDown() || Boolean(inp.justPause && !inp.justStart);
    if (inp.justAttack || inp.justStart || inp.justJump || escJustDown) {
      if (!this.ready) {
        this.finishTallyImmediately();
      } else {
        this.proceed();
      }
    }
  }
}
