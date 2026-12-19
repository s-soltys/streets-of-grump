import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { CENTER_X, CENTER_Y, FONT_MED, FONT_SMALL, GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import { FIGHTER_MAP } from '../data/characters';
import { HERO_FRAMES, HERO_SHEET } from '../data/spriteFrames';
import { getStageDef } from '../data/worlds';
import { InputManager } from '../systems/InputManager';
import { sessionStore } from '../systems/SessionStore';
import { applyRetroCameraFilters, playStageWipeIn, settingsStore } from '../systems/SettingsStore';

interface ClearData {
  stageId: string;
  timeLeft: number;
  stageScore: number;
}

export class StageClearScene extends Phaser.Scene {
  private inputMgr!: InputManager;
  private stageId = 'w1-1';
  private timeLeft = 0;
  private clearBonus = 3000;
  private timeBonus = 0;
  private hpBonus = 0;
  private tallyShown = 0;
  private totalText!: Phaser.GameObjects.BitmapText;
  private readyPrompt!: Phaser.GameObjects.BitmapText;
  private ready = false;

  constructor() {
    super({ key: 'StageClearScene' });
  }

  public init(data: ClearData): void {
    this.stageId = data?.stageId ?? 'w1-1';
    this.timeLeft = Math.max(0, data?.timeLeft ?? 0);
    this.clearBonus = 3000;
    this.timeBonus = this.timeLeft * 50;
    const p1 = sessionStore.state.players[0];
    this.hpBonus = p1.team.reduce((acc, m) => acc + Math.max(0, Math.round(m.hp)), 0) * 10;
    this.tallyShown = 0;
    this.ready = false;
  }

  public create(): void {
    this.inputMgr = new InputManager(this);
    applyRetroCameraFilters(this, this.cameras.main);
    playStageWipeIn(this, this.cameras.main, 240);
    fmSynth.playTrack('stage_clear');

    const unsub = settingsStore.subscribe(() => applyRetroCameraFilters(this, this.cameras.main));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsub);

    const stage = getStageDef(this.stageId);
    if (!sessionStore.state.clearedStages.includes(stage.id)) sessionStore.state.clearedStages.push(stage.id);
    if (stage.worldClearAfter && !sessionStore.state.clearedWorlds.includes(stage.worldClearAfter)) {
      sessionStore.state.clearedWorlds.push(stage.worldClearAfter);
    }

    this.add.rectangle(CENTER_X, CENTER_Y, GAME_WIDTH, GAME_HEIGHT, 0x0b0e1e);
    this.add.rectangle(CENTER_X, CENTER_Y, 430, 298, 0x10142a).setStrokeStyle(2, 0xf5b942);
    this.add.bitmapText(CENTER_X, 54, FONT_SMALL, 'STAGE CLEAR!', 24).setOrigin(0.5).setTint(0xffcf44);
    this.add.bitmapText(CENTER_X, 86, FONT_MED, `${stage.stageNumber} - ${stage.title}`, 12).setOrigin(0.5).setTint(0x48e0f0);

    const p1 = sessionStore.state.players[0];
    const heroDef = FIGHTER_MAP[p1.activeFighter];
    const hero = this.add
      .sprite(90, 242, heroDef.textureKey, HERO_FRAMES.victory[0])
      .setOrigin(0.5, HERO_SHEET.footAnchorY / HERO_SHEET.frameHeight);
    if (this.anims.exists(`${heroDef.textureKey}:victory`)) {
      hero.play(`${heroDef.textureKey}:victory`);
    }

    this.add.bitmapText(158, 126, FONT_MED, 'CLEAR BONUS', 12).setTint(0xdbe2f4);
    this.add.bitmapText(422, 126, FONT_MED, String(this.clearBonus).padStart(6, '0'), 12).setOrigin(1, 0).setTint(0xffcf44);
    this.add.bitmapText(158, 156, FONT_MED, 'TIME BONUS', 12).setTint(0xdbe2f4);
    this.add.bitmapText(422, 156, FONT_MED, String(this.timeBonus).padStart(6, '0'), 12).setOrigin(1, 0).setTint(0x3be07e);
    this.add.bitmapText(158, 186, FONT_MED, 'HP BONUS', 12).setTint(0xdbe2f4);
    this.add.bitmapText(422, 186, FONT_MED, String(this.hpBonus).padStart(6, '0'), 12).setOrigin(1, 0).setTint(0x48e0f0);
    this.add.rectangle(290, 214, 268, 2, 0x5c6896);
    this.add.bitmapText(158, 230, FONT_MED, 'SCORE', 12).setTint(0xffa4c4);
    this.totalText = this.add
      .bitmapText(422, 230, FONT_MED, String(p1.score).padStart(6, '0'), 12)
      .setOrigin(1, 0)
      .setTint(0xffcf44);

    const totalAdd = this.clearBonus + this.timeBonus + this.hpBonus;
    sessionStore.addScore(0, totalAdd);
    if (sessionStore.state.twoPlayer) sessionStore.addScore(1, totalAdd);
    this.tallyShown = p1.score - totalAdd;

    this.add.bitmapText(CENTER_X, 276, FONT_MED, heroDef.victoryLine, 12).setOrigin(0.5).setTint(heroDef.accentColor);
    this.readyPrompt = this.add
      .bitmapText(CENTER_X, 308, FONT_MED, 'CLICK / ATTACK TO CONTINUE', 12)
      .setOrigin(0.5)
      .setTint(0xffcf44)
      .setVisible(false);

    this.input.on(Phaser.Input.Events.POINTER_DOWN, () => {
      if (this.tallyShown >= sessionStore.state.players[0].score) this.proceed();
    });
  }

  private proceed(): void {
    fmSynth.sfx('menu_select');
    const stage = getStageDef(this.stageId);
    if (stage.id === 'w2-3') {
      sessionStore.unlockStoryNode('berlin_dome_hanmas', 'hanma_respect');
      this.scene.start('CutsceneScene', { cutsceneId: 'berlin_hanma_exit' });
    } else if (stage.worldClearAfter && stage.worldClearAfter < 3 && stage.nextCutsceneId) {
      this.scene.start('WorldMapScene', { nextCutsceneId: stage.nextCutsceneId, clearedWorld: stage.worldClearAfter });
    } else if (stage.nextCutsceneId) {
      this.scene.start('CutsceneScene', { cutsceneId: stage.nextCutsceneId });
    } else if (stage.nextStageId) {
      this.scene.start('StageScene', { stageId: stage.nextStageId });
    } else {
      this.scene.start('EndingScene');
    }
  }

  public update(): void {
    const target = sessionStore.state.players[0].score;
    if (this.tallyShown < target) {
      this.tallyShown = Math.min(target, this.tallyShown + 280);
      this.totalText.setText(String(this.tallyShown).padStart(6, '0'));
      if (Math.random() < 0.35) fmSynth.sfx('score_tick');
    } else if (!this.ready) {
      this.ready = true;
      this.readyPrompt.setVisible(true);
    }

    const inp = this.inputMgr.poll(0, false, this.time.now);
    if ((inp.justAttack || inp.justStart) && this.tallyShown >= target) {
      this.proceed();
    }
  }
}
