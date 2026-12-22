import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import {
  CENTER_X,
  CENTER_Y,
  FONT_MED,
  FONT_SMALL,
  GAME_HEIGHT,
  GAME_WIDTH,
  PORTRAIT_SIZE
} from '../config/display';
import { FIGHTER_MAP, PLAYABLE_IDS, ROSTER_SLOTS } from '../data/characters';
import { FIRST_CUTSCENE } from '../data/cutscenes';
import { HERO_FRAMES, HERO_SHEET } from '../data/spriteFrames';
import { gamepadToast } from '../systems/GamepadToast';
import { playerDevices } from '../systems/PlayerDevices';
import { InputManager } from '../systems/InputManager';
import { readRun } from '../systems/RunSave';
import { sessionStore } from '../systems/SessionStore';
import { applyRetroCameraFilters, flashCamera, playStageWipeIn } from '../systems/CameraEffects';
import { isSceneTransitioning, transitionToScene } from '../systems/SceneTransition';
import { settingsStore } from '../systems/SettingsStore';
import { launchStage, resumeSavedRun } from '../systems/StageRouter';
import type { FighterId } from '../types/game';

interface SelectInitData {
  twoPlayer?: boolean;
  startStageId?: string;
  /** Go on with the saved run instead of a new one. */
  resume?: boolean;
}

const GRID_STEP_X = 112;
const GRID_START_X = CENTER_X - (GRID_STEP_X * (PLAYABLE_IDS.length - 1)) / 2;
const PORTRAIT_ROW_Y = 118;
const HERO_FOOT_Y = 306;

export class CharacterSelectScene extends Phaser.Scene {
  private inputMgr!: InputManager;
  private twoPlayer = false;
  private startStageId = 'w1-1';
  private resume = false;
  private p1Idx = 0;
  private p2Idx = 1;
  private p1Locked = false;
  private p2Locked = false;
  private confirmTimerMs = -1;
  private launchDispatched = false;
  private p1PreviewToggle = false;
  private p2PreviewToggle = false;

  private slotFrames: Phaser.GameObjects.Rectangle[] = [];
  private slotPortraits: Array<{ id: FighterId; img: Phaser.GameObjects.Image }> = [];
  private p1Badge!: Phaser.GameObjects.Container;
  private p1BadgeBg!: Phaser.GameObjects.Rectangle;
  private p1BadgeTxt!: Phaser.GameObjects.BitmapText;
  private p2Badge!: Phaser.GameObjects.Container;
  private p2BadgeBg!: Phaser.GameObjects.Rectangle;
  private p2BadgeTxt!: Phaser.GameObjects.BitmapText;
  private detailContainer!: Phaser.GameObjects.Container;
  private previewSprite!: Phaser.GameObjects.Sprite;
  private previewSpriteP2: Phaser.GameObjects.Sprite | null = null;
  private prevX = [0, 0];

  constructor() {
    super({ key: 'CharacterSelectScene' });
  }

  public init(data: SelectInitData): void {
    this.twoPlayer = Boolean(data?.twoPlayer);
    this.startStageId = data?.startStageId ?? 'w1-1';
    const saved = data?.resume ? readRun() : null;
    this.resume = saved !== null;
    const [lead1, lead2] = saved?.state.players.map((p) => PLAYABLE_IDS.indexOf(p.activeFighter)) ?? [0, 1];
    this.p1Idx = lead1;
    this.p2Idx = lead2;
    this.p1Locked = false;
    this.p2Locked = !this.twoPlayer;
    this.confirmTimerMs = -1;
    this.launchDispatched = false;
    this.p1PreviewToggle = false;
    this.p2PreviewToggle = false;
    this.prevX = [0, 0];
  }

  public create(): void {
    playerDevices.begin(this.twoPlayer);
    this.inputMgr = new InputManager(this);
    this.slotFrames = [];
    this.slotPortraits = [];
    this.previewSpriteP2 = null;

    if (this.cameras?.main) {
      applyRetroCameraFilters(this, this.cameras.main);
      playStageWipeIn(this, this.cameras.main, 220);
    }
    fmSynth.playTrack('select');

    const unsub = settingsStore.subscribe(() => {
      if (this.cameras?.main) applyRetroCameraFilters(this, this.cameras.main);
    });
    const detachToast = gamepadToast.attachToScene(this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsub();
      detachToast();
    });

    this.add.rectangle(CENTER_X, CENTER_Y, GAME_WIDTH, GAME_HEIGHT, 0x0e1326);
    for (let y = 0; y < GAME_HEIGHT; y += 12) {
      this.add.rectangle(CENTER_X, y, GAME_WIDTH, 1, 0x1a2244, 0.7);
    }

    this.add.bitmapText(CENTER_X, 32, FONT_SMALL, 'PLAYER SELECT', 24).setOrigin(0.5).setTint(0xffcf44);

    // Unlocked playable hero portrait cards (100x100 frames holding 1:1 native 96x96 portraits)
    const unlockedSlots = ROSTER_SLOTS.filter((slot) => slot.unlocked);
    unlockedSlots.forEach((slot, i) => {
      const sx = GRID_START_X + i * GRID_STEP_X;
      const sy = PORTRAIT_ROW_Y;

      const frame = this.add.rectangle(sx, sy, PORTRAIT_SIZE + 4, PORTRAIT_SIZE + 4, 0x182038).setDepth(2);
      frame.setStrokeStyle(2, 0x4b5882);
      this.slotFrames.push(frame);

      const img = this.add
        .image(sx, sy, slot.portraitKey)
        .setDisplaySize(PORTRAIT_SIZE, PORTRAIT_SIZE)
        .setDepth(3)
        .setInteractive({ useHandCursor: true });

      img.on(Phaser.Input.Events.POINTER_OVER, () => {
        if (this.p1Locked || playerDevices.pad(0) || this.confirmTimerMs >= 0 || isSceneTransitioning(this)) return;
        if (this.p1Idx !== i) {
          this.p1Idx = i;
          fmSynth.sfx('menu_move');
          this.refreshView(true, false);
        }
      });

      img.on(Phaser.Input.Events.POINTER_DOWN, () => {
        if (this.p1Locked || playerDevices.pad(0) || this.confirmTimerMs >= 0 || isSceneTransitioning(this)) return;
        fmSynth.unlock();
        if (this.p1Idx === i) {
          this.lockPlayer1();
        } else {
          this.p1Idx = i;
          fmSynth.sfx('menu_move');
          this.refreshView(true, false);
        }
      });
      this.slotPortraits.push({ id: slot.id as FighterId, img });
    });

    // 1P / 2P badges sit in opposite corners, so both fit on one portrait
    this.p1Badge = this.add.container(GRID_START_X - 34, PORTRAIT_ROW_Y - 41).setDepth(8);
    this.p1BadgeBg = this.add.rectangle(0, 0, 26, 14, 0x070914, 0.94).setStrokeStyle(1, 0xffcf44);
    this.p1BadgeTxt = this.add.bitmapText(0, 0, FONT_SMALL, '1P', 8).setOrigin(0.5).setTint(0xffcf44);
    this.p1Badge.add([this.p1BadgeBg, this.p1BadgeTxt]);

    this.p2Badge = this.add.container(GRID_START_X + GRID_STEP_X + 34, PORTRAIT_ROW_Y - 41).setDepth(8);
    this.p2BadgeBg = this.add.rectangle(0, 0, 26, 14, 0x070914, 0.94).setStrokeStyle(1, 0x48e0f0);
    this.p2BadgeTxt = this.add.bitmapText(0, 0, FONT_SMALL, '2P', 8).setOrigin(0.5).setTint(0x48e0f0);
    this.p2Badge.add([this.p2BadgeBg, this.p2BadgeTxt]);
    this.p2Badge.setVisible(this.twoPlayer);

    // Below: whoever is picked, full size
    const [x1, x2] = this.twoPlayer ? [150, 330] : [150, 0];
    this.previewSprite = this.addPreview(x1, 'hero-danny');
    this.previewSpriteP2 = this.twoPlayer ? this.addPreview(x2, 'hero-brian').setFlipX(true) : null;
    this.detailContainer = this.add.container(0, 0).setDepth(10);

    this.refreshView(false, false);
  }

  private addPreview(x: number, texture: string): Phaser.GameObjects.Sprite {
    this.addGroundedShadow(x, HERO_FOOT_Y + 1, 56, 15, 9);
    return this.add
      .sprite(x, HERO_FOOT_Y, texture, HERO_FRAMES.idle[0])
      .setOrigin(0.5, HERO_SHEET.footAnchorY / HERO_SHEET.frameHeight)
      .setDepth(10);
  }

  private addGroundedShadow(x: number, y: number, w: number, h: number, depth: number): void {
    if (this.textures.exists('shadow-soft')) {
      this.add.image(x, y, 'shadow-soft').setDisplaySize(w, h).setAlpha(0.66).setDepth(depth);
    } else {
      this.add.ellipse(x, y, w * 0.84, h * 0.84, 0x05060e, 0.54).setDepth(depth);
    }
  }

  private playPreviewPose(
    sprite: Phaser.GameObjects.Sprite,
    textureKey: string,
    locked: boolean,
    triggerPunch: boolean,
    useBlitz: boolean
  ): void {
    sprite.off(Phaser.Animations.Events.ANIMATION_COMPLETE);
    if (locked) {
      const vicKey = `${textureKey}:victory`;
      sprite.setTexture(textureKey, HERO_FRAMES.victory[0]);
      if (this.anims.exists(vicKey)) sprite.play(vicKey, true);
      return;
    }
    if (triggerPunch) {
      const attackAnim = useBlitz ? `${textureKey}:blitz` : `${textureKey}:jab1`;
      const idleAnim = `${textureKey}:idle`;
      if (this.anims.exists(attackAnim)) {
        sprite.setTexture(textureKey, HERO_FRAMES.idle[0]);
        sprite.play(attackAnim, false);
        sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
          if (sprite.active && this.anims.exists(idleAnim)) {
            sprite.play(idleAnim, true);
          }
        });
        return;
      }
    }
    const idleKey = `${textureKey}:idle`;
    sprite.setTexture(textureKey, HERO_FRAMES.idle[0]);
    if (this.anims.exists(idleKey)) sprite.play(idleKey, true);
  }

  private lockPlayer1(): void {
    if (this.p1Locked || (this.twoPlayer && this.p2Locked && this.p1Idx === this.p2Idx)) return;
    playerDevices.claimKeys(0);
    this.p1Locked = true;
    fmSynth.sfx('menu_select');
    this.refreshView(false, false);
    if (this.p1Locked && this.p2Locked) {
      this.beginConfirmCelebration();
    }
  }

  private lockPlayer2(): void {
    if (this.p2Locked || (this.p1Locked && this.p1Idx === this.p2Idx)) return;
    this.p2Locked = true;
    fmSynth.sfx('menu_select');
    this.refreshView(false, false);
    if (this.p1Locked && this.p2Locked) {
      this.beginConfirmCelebration();
    }
  }

  private beginConfirmCelebration(): void {
    if (this.confirmTimerMs >= 0) return;
    // 520ms heroic victory lock-in celebration so players see the victory pose & shout portrait
    this.confirmTimerMs = 520;
    this.refreshView(false, false);
    flashCamera(this, 180, 255, 224, 130);
    fmSynth.sfx('combo_cheer');
  }

  private refreshPortraitFrames(): void {
    const blinkCycle = this.time.now % 5600;

    this.slotPortraits.forEach((entry, i) => {
      const animKey = `portrait-${entry.id}-anim`;
      const isP1 = i === this.p1Idx;
      const isP2 = this.twoPlayer && i === this.p2Idx;
      const locked = (isP1 && this.p1Locked) || (isP2 && this.p2Locked);

      if (this.textures.exists(animKey)) {
        const tex = this.textures.get(animKey);
        // Phaser spritesheet frameTotal includes __BASE
        const frameCount = Math.max(1, tex.frameTotal - 1);
        const shoutFrame = frameCount >= 4 ? 3 : Math.min(2, frameCount - 1);

        let frame = 0;
        if (locked) {
          frame = shoutFrame;
        } else if (entry.id === 'brian') {
          // Only Ninja Brian blinks calmly (0->1->2->1->0 on 4f strips); the others rest serenely on f0!
          if (frameCount >= 4) {
            if (blinkCycle < 45) frame = 1;
            else if (blinkCycle < 135) frame = 2;
            else if (blinkCycle < 180) frame = 1;
            else frame = 0;
          } else {
            frame = blinkCycle < 140 ? 1 : 0;
          }
        }

        if (entry.img.texture.key !== animKey || Number(entry.img.frame.name) !== frame) {
          entry.img.setTexture(animKey, frame);
          entry.img.setDisplaySize(PORTRAIT_SIZE, PORTRAIT_SIZE);
        }
      } else {
        const staticKey = FIGHTER_MAP[entry.id].portraitKey;
        if (entry.img.texture.key !== staticKey) {
          entry.img.setTexture(staticKey);
          entry.img.setDisplaySize(PORTRAIT_SIZE, PORTRAIT_SIZE);
        }
      }
    });
  }

  private refreshView(p1Changed = false, p2Changed = false): void {
    const p1Id: FighterId = PLAYABLE_IDS[this.p1Idx];
    const p2Id: FighterId = PLAYABLE_IDS[this.p2Idx];
    const def = FIGHTER_MAP[p1Id];
    const def2 = FIGHTER_MAP[p2Id];

    this.slotFrames.forEach((frame, i) => {
      if (i === this.p1Idx) {
        frame.setStrokeStyle(3, this.p1Locked ? 0x3be07e : 0xffcf44);
      } else if (this.twoPlayer && i === this.p2Idx) {
        frame.setStrokeStyle(3, this.p2Locked ? 0x3be07e : 0x48e0f0);
      } else {
        frame.setStrokeStyle(2, 0x4b5882);
      }
    });

    const p1Color = this.p1Locked ? 0x3be07e : 0xffcf44;
    this.p1Badge.setPosition(GRID_START_X + this.p1Idx * GRID_STEP_X - 34, PORTRAIT_ROW_Y - 41);
    this.p1BadgeBg.setStrokeStyle(1, p1Color);
    this.p1BadgeTxt.setTint(p1Color);

    if (this.twoPlayer) {
      const p2Color = this.p2Locked ? 0x3be07e : 0x48e0f0;
      this.p2Badge.setVisible(true);
      this.p2Badge.setPosition(GRID_START_X + this.p2Idx * GRID_STEP_X + 34, PORTRAIT_ROW_Y - 41);
      this.p2BadgeBg.setStrokeStyle(1, p2Color);
      this.p2BadgeTxt.setTint(p2Color);
    }

    if (p1Changed) this.p1PreviewToggle = !this.p1PreviewToggle;
    this.playPreviewPose(this.previewSprite, def.textureKey, this.p1Locked, p1Changed, this.p1PreviewToggle);

    if (this.previewSpriteP2) {
      if (p2Changed) this.p2PreviewToggle = !this.p2PreviewToggle;
      this.playPreviewPose(this.previewSpriteP2, def2.textureKey, this.p2Locked, p2Changed, this.p2PreviewToggle);
    }

    this.refreshPortraitFrames();
    this.detailContainer.removeAll(true);

    const text = (x: number, y: number, font: string, str: string, size: number, tint: number) =>
      this.add.bitmapText(x, y, font, str, size).setTint(tint);

    if (this.twoPlayer) {
      const taken = this.p1Idx === this.p2Idx && (this.p1Locked || this.p2Locked);
      const caption = (hero: typeof def, x: number, locked: boolean) =>
        this.detailContainer.add(
          text(x, 326, FONT_MED, locked ? 'READY!' : taken ? 'TAKEN' : hero.shortName, 12, locked ? 0x3be07e : taken ? 0xe63946 : hero.accentColor)
            .setOrigin(0.5)
        );
      caption(def, 150, this.p1Locked);
      caption(def2, 330, this.p2Locked);
      return;
    }

    const left = 214;
    this.detailContainer.add([
      text(left, 204, FONT_SMALL, def.shortName, 16, def.accentColor),
      text(left, 226, FONT_MED, def.title, 12, 0xdbe2f4)
    ]);
    const stats: Array<[string, number]> = [
      ['POWER', def.stats.power],
      ['SPEED', def.stats.speed],
      ['TECH', def.stats.technique],
      ['JUMP', def.stats.jump]
    ];
    stats.forEach(([label, val], idx) => {
      const y = 256 + idx * 16;
      this.detailContainer.add(text(left, y, FONT_SMALL, label, 8, 0x9ca4c0).setOrigin(0, 0.5));
      for (let s = 0; s < 5; s++) {
        this.detailContainer.add(this.add.rectangle(left + 62 + s * 18, y, 14, 7, s < val ? 0xffcf44 : 0x252c44));
      }
    });
  }

  public update(_time: number, delta: number): void {
    this.refreshPortraitFrames();

    if (this.confirmTimerMs >= 0) {
      this.confirmTimerMs -= Math.min(delta, 50);
      if (this.confirmTimerMs <= 0 && !this.launchDispatched) {
        this.launchDispatched = true;
        const p1Lead = PLAYABLE_IDS[this.p1Idx];
        const p2Lead = PLAYABLE_IDS[this.p2Idx];
        if (this.resume) {
          resumeSavedRun(this, [p1Lead, p2Lead]);
          return;
        }
        sessionStore.startNewCampaign(this.twoPlayer, p1Lead, p2Lead, this.startStageId, true);
        if (this.startStageId === 'w1-1') {
          transitionToScene(this, 'CutsceneScene', { cutsceneId: FIRST_CUTSCENE }, 200);
        } else {
          launchStage(this, this.startStageId, { stageId: this.startStageId }, { transitionMs: 200 });
        }
      }
      return;
    }

    if (isSceneTransitioning(this)) return;

    if (this.inputMgr.selectBackPressed()) {
      fmSynth.sfx('menu_move');
      transitionToScene(this, 'TitleScene', undefined, 180);
      return;
    }

    if (this.twoPlayer) this.inputMgr.joinPlayers();
    const inp1 = this.inputMgr.poll(0, this.twoPlayer, this.time.now);
    const inp2 = this.inputMgr.poll(1, this.twoPlayer, this.time.now);

    if (this.twoPlayer && ((this.p1Locked && inp1.justJump) || (this.p2Locked && inp2.justJump))) {
      if (inp1.justJump) this.p1Locked = false;
      if (inp2.justJump) this.p2Locked = false;
      this.refreshView(false, false);
    }

    if (!this.p1Locked) {
      if (inp1.moveX !== 0 && this.prevX[0] === 0) {
        this.p1Idx = (this.p1Idx + inp1.moveX + PLAYABLE_IDS.length) % PLAYABLE_IDS.length;
        fmSynth.sfx('menu_move');
        this.refreshView(true, false);
      }
      if (inp1.justAttack || inp1.justStart) {
        this.lockPlayer1();
      }
    }

    if (this.twoPlayer && !this.p2Locked) {
      if (inp2.moveX !== 0 && this.prevX[1] === 0) {
        this.p2Idx = (this.p2Idx + inp2.moveX + PLAYABLE_IDS.length) % PLAYABLE_IDS.length;
        fmSynth.sfx('menu_move');
        this.refreshView(false, true);
      }
      if (inp2.justAttack || inp2.justStart) {
        this.lockPlayer2();
      }
    }

    this.prevX[0] = inp1.moveX;
    this.prevX[1] = inp2.moveX;
  }
}
