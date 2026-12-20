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
import { HERO_FRAMES, HERO_SHEET } from '../data/spriteFrames';
import { featureFlags } from '../systems/FeatureFlags';
import { formatPromptGlyph, gamepadToast } from '../systems/GamepadToast';
import { InputManager } from '../systems/InputManager';
import { sessionStore } from '../systems/SessionStore';
import {
  applyRetroCameraFilters,
  isSceneTransitioning,
  playStageWipeIn,
  settingsStore,
  transitionToScene
} from '../systems/SettingsStore';
import { launchStage } from '../systems/StageRouter';
import type { FighterId } from '../types/game';

interface SelectInitData {
  twoPlayer?: boolean;
  startStageId?: string;
}

const GRID_START_X = 60;
const GRID_STEP_X = 106;
const GRID_ROW_Y = [108, 214] as const;

export class CharacterSelectScene extends Phaser.Scene {
  private inputMgr!: InputManager;
  private twoPlayer = false;
  private startStageId = 'w1-1';
  private p1Idx = 0;
  private p2Idx = 1;
  private p1Locked = false;
  private p2Locked = false;
  private confirmTimerMs = -1;
  private launchDispatched = false;
  private p1PreviewToggle = false;
  private p2PreviewToggle = false;

  private slotFrames: Phaser.GameObjects.Rectangle[] = [];
  private slotPortraits: Array<{ id: FighterId; img: Phaser.GameObjects.Image } | null> = [];
  private p1Tag!: Phaser.GameObjects.BitmapText;
  private p2Tag!: Phaser.GameObjects.BitmapText;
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
    this.p1Idx = 0;
    this.p2Idx = 1;
    this.p1Locked = false;
    this.p2Locked = !this.twoPlayer;
    this.confirmTimerMs = -1;
    this.launchDispatched = false;
    this.p1PreviewToggle = false;
    this.p2PreviewToggle = false;
    this.prevX = [0, 0];
  }

  public create(): void {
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
    const unsubPad = gamepadToast.subscribe(() => {
      if (this.detailContainer?.active) this.refreshView(false, false);
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsub();
      unsubPad();
      detachToast();
    });

    this.add.rectangle(CENTER_X, CENTER_Y, GAME_WIDTH, GAME_HEIGHT, 0x0e1326);
    for (let y = 0; y < GAME_HEIGHT; y += 12) {
      this.add.rectangle(CENTER_X, y, GAME_WIDTH, 1, 0x1a2244, 0.7);
    }

    this.add.bitmapText(CENTER_X, 20, FONT_SMALL, 'PLAYER SELECT', 24).setOrigin(0.5).setTint(0xffcf44);
    this.add.bitmapText(CENTER_X, 44, FONT_MED, 'SWAP BETWEEN ALL 3 ANYTIME!', 12).setOrigin(0.5).setTint(0x48e0f0);

    // 6-slot SoR2 grid (100x100 frames holding 1:1 native 96x96 portraits!)
    ROSTER_SLOTS.forEach((slot, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const sx = GRID_START_X + col * GRID_STEP_X;
      const sy = GRID_ROW_Y[row];

      const frame = this.add.rectangle(sx, sy, PORTRAIT_SIZE + 4, PORTRAIT_SIZE + 4, slot.unlocked ? 0x182038 : 0x111421);
      frame.setStrokeStyle(2, slot.unlocked ? 0x4b5882 : 0x2a3048);
      this.slotFrames.push(frame);

      if (slot.unlocked) {
        const img = this.add
          .image(sx, sy, slot.portraitKey)
          .setDisplaySize(PORTRAIT_SIZE, PORTRAIT_SIZE)
          .setInteractive({ useHandCursor: true });

        img.on(Phaser.Input.Events.POINTER_OVER, () => {
          if (this.p1Locked || this.confirmTimerMs >= 0 || isSceneTransitioning(this)) return;
          if (this.p1Idx !== i) {
            this.p1Idx = i;
            fmSynth.sfx('menu_move');
            this.refreshView(true, false);
          }
        });

        img.on(Phaser.Input.Events.POINTER_DOWN, () => {
          if (this.confirmTimerMs >= 0 || isSceneTransitioning(this)) return;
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
      } else {
        this.slotPortraits.push(null);
        this.add.bitmapText(sx, sy - 8, FONT_MED, '???', 12).setOrigin(0.5).setTint(0x556080);
        this.add.bitmapText(sx, sy + 14, FONT_SMALL, 'SOON', 8).setOrigin(0.5).setTint(0x3f4866);
      }
    });

    this.p1Tag = this.add.bitmapText(GRID_START_X, 54, FONT_MED, '1P', 12).setOrigin(0.5).setTint(0xffcf44);
    this.p2Tag = this.add.bitmapText(GRID_START_X + GRID_STEP_X, 160, FONT_MED, '2P', 12).setOrigin(0.5).setTint(0x48e0f0);
    this.p2Tag.setVisible(this.twoPlayer);

    // Right hero preview card (fits 120x120 hero sprite + stats cleanly; side-by-side duo in 2P!)
    const card = this.add.rectangle(398, 161, 140, 206, 0x0b0d18, 0.92);
    card.setStrokeStyle(2, 0x4b5882);

    const footOriginY = HERO_SHEET.footAnchorY / HERO_SHEET.frameHeight;
    if (this.twoPlayer) {
      this.addGroundedShadow(368, 150, 44, 12, 9);
      this.addGroundedShadow(428, 150, 44, 12, 9);
      this.previewSprite = this.add
        .sprite(368, 149, 'hero-danny', HERO_FRAMES.idle[0])
        .setOrigin(0.5, footOriginY)
        .setScale(0.84)
        .setDepth(10);
      this.previewSpriteP2 = this.add
        .sprite(428, 149, 'hero-brian', HERO_FRAMES.idle[0])
        .setOrigin(0.5, footOriginY)
        .setFlipX(true)
        .setScale(0.84)
        .setDepth(10);
    } else {
      this.addGroundedShadow(398, 153, 56, 15, 9);
      this.previewSprite = this.add
        .sprite(398, 152, 'hero-danny', HERO_FRAMES.idle[0])
        .setOrigin(0.5, footOriginY)
        .setDepth(10);
    }

    this.detailContainer = this.add.container(0, 0).setDepth(10);

    // Bottom info strip
    const bot = this.add.rectangle(CENTER_X, 304, 456, 62, 0x0a0d19, 0.94).setDepth(2);
    bot.setStrokeStyle(2, 0xf5b942);

    // Clickable confirm hint
    const goZone = this.add.rectangle(CENTER_X, 348, 360, 18, 0x000000, 0).setInteractive({ useHandCursor: true });
    goZone.on(Phaser.Input.Events.POINTER_DOWN, () => {
      if (this.confirmTimerMs >= 0 || isSceneTransitioning(this)) return;
      fmSynth.unlock();
      this.p1Locked = true;
      if (this.twoPlayer) this.p2Locked = true;
      fmSynth.sfx('menu_select');
      this.refreshView(false, false);
      this.beginConfirmCelebration();
    });

    this.refreshView(false, false);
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
    if (this.p1Locked) return;
    this.p1Locked = true;
    fmSynth.sfx('menu_select');
    this.refreshView(false, false);
    if (this.p1Locked && this.p2Locked) {
      this.beginConfirmCelebration();
    }
  }

  private lockPlayer2(): void {
    if (this.p2Locked) return;
    this.p2Locked = true;
    fmSynth.sfx('menu_select');
    this.refreshView(false, false);
    if (this.p1Locked && this.p2Locked) {
      this.beginConfirmCelebration();
    }
  }

  private beginConfirmCelebration(): void {
    if (this.confirmTimerMs >= 0) return;
    // 520ms heroic victory lock-in celebration so players actually see the victory pose & shout portrait!
    this.confirmTimerMs = 520;
    this.cameras?.main?.flash(180, 255, 224, 130);
    fmSynth.sfx('combo_cheer');
  }

  private refreshPortraitFrames(): void {
    const useAnim = featureFlags.isEnabled('animatedPortraits');
    const blinkTick = this.time.now % 5400 < 140;

    this.slotPortraits.forEach((entry, i) => {
      if (!entry) return;
      const animKey = `portrait-${entry.id}-anim`;
      const isP1 = i === this.p1Idx;
      const isP2 = this.twoPlayer && i === this.p2Idx;
      const locked = (isP1 && this.p1Locked) || (isP2 && this.p2Locked);

      if (useAnim && this.textures.exists(animKey)) {
        const frame = locked ? 2 : (isP1 || isP2) && blinkTick ? 1 : 0;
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
        frame.setStrokeStyle(2, i < PLAYABLE_IDS.length ? 0x4b5882 : 0x2a3048);
      }
    });

    this.p1Tag.setPosition(GRID_START_X + (this.p1Idx % 3) * GRID_STEP_X, 54);
    this.p1Tag.setTint(this.p1Locked ? 0x3be07e : 0xffcf44);
    if (this.twoPlayer) {
      this.p2Tag.setVisible(true);
      this.p2Tag.setPosition(GRID_START_X + (this.p2Idx % 3) * GRID_STEP_X, 160);
      this.p2Tag.setTint(this.p2Locked ? 0x3be07e : 0x48e0f0);
    }

    if (p1Changed) this.p1PreviewToggle = !this.p1PreviewToggle;
    this.playPreviewPose(this.previewSprite, def.textureKey, this.p1Locked, p1Changed, this.p1PreviewToggle);

    if (this.previewSpriteP2) {
      if (p2Changed) this.p2PreviewToggle = !this.p2PreviewToggle;
      this.playPreviewPose(this.previewSpriteP2, def2.textureKey, this.p2Locked, p2Changed, this.p2PreviewToggle);
    }

    this.refreshPortraitFrames();
    this.detailContainer.removeAll(true);

    const stats: Array<[string, number]> = [
      ['PWR', def.stats.power],
      ['SPD', def.stats.speed],
      ['TEC', def.stats.technique],
      ['JMP', def.stats.jump]
    ];

    if (this.twoPlayer) {
      this.detailContainer.add(
        this.add
          .bitmapText(368, 164, FONT_SMALL, `1P:${def.shortName}`, 8)
          .setOrigin(0.5)
          .setTint(this.p1Locked ? 0x3be07e : def.accentColor)
      );
      this.detailContainer.add(
        this.add
          .bitmapText(428, 164, FONT_SMALL, `2P:${def2.shortName}`, 8)
          .setOrigin(0.5)
          .setTint(this.p2Locked ? 0x3be07e : def2.accentColor)
      );
    } else {
      this.detailContainer.add(
        this.add.bitmapText(398, 168, FONT_MED, def.shortName, 12).setOrigin(0.5).setTint(def.accentColor)
      );
    }

    stats.forEach(([label, val], idx) => {
      const y = 190 + idx * 18;
      this.detailContainer.add(this.add.bitmapText(338, y, FONT_MED, label, 12).setOrigin(0, 0.5).setTint(0xdbe2f4));
      for (let s = 0; s < 5; s++) {
        this.detailContainer.add(
          this.add.rectangle(388 + s * 14, y, 10, 8, s < val ? 0xffcf44 : 0x252c44)
        );
      }
    });

    // Bottom move list (sized strictly inside 456px box)
    this.detailContainer.add(
      this.add.bitmapText(24, 279, FONT_MED, `${def.shortName} - ${def.title}`, 12).setTint(0xffcf44)
    );
    this.detailContainer.add(
      this.add.bitmapText(24, 298, FONT_MED, `BLITZ: ${def.blitzName}`, 12).setTint(0xdce2f5)
    );
    this.detailContainer.add(
      this.add
        .bitmapText(24, 317, FONT_SMALL, `SP: ${def.specialDefName} / ${def.specialOffName}`.slice(0, 52), 8)
        .setTint(0x48e0f0)
    );
    const padActive = gamepadToast.isConnected();
    const hint =
      this.confirmTimerMs >= 0
        ? 'LETS ROCK! LOADING STAGE...'
        : this.twoPlayer
          ? padActive
            ? `PAD: ${formatPromptGlyph('attack')} LOCK  ${formatPromptGlyph('swap')} SWAP  2P READY`
            : 'P1: WASD+F  P2: ARROWS+NUM1  ESC: BACK'
          : padActive
            ? `LEFT/RIGHT: PICK  ${formatPromptGlyph('attack')}: FIGHT  ${formatPromptGlyph('pause')}: BACK`
            : `CLICK/${formatPromptGlyph('attack')}: FIGHT  ${formatPromptGlyph('pause')}: BACK`;
    this.detailContainer.add(
      this.add
        .bitmapText(CENTER_X, 348, FONT_SMALL, hint, 8)
        .setOrigin(0.5)
        .setTint(this.confirmTimerMs >= 0 ? 0x3be07e : 0x9ca4c0)
    );
  }

  public update(_time: number, delta: number): void {
    this.refreshPortraitFrames();

    if (this.confirmTimerMs >= 0) {
      this.confirmTimerMs -= Math.min(delta, 50);
      if (this.confirmTimerMs <= 0 && !this.launchDispatched) {
        this.launchDispatched = true;
        const p1Lead = PLAYABLE_IDS[this.p1Idx];
        const p2Lead = PLAYABLE_IDS[this.p2Idx === this.p1Idx ? (this.p2Idx + 1) % PLAYABLE_IDS.length : this.p2Idx];
        sessionStore.startNewCampaign(this.twoPlayer, p1Lead, p2Lead, this.startStageId);
        if (this.startStageId === 'w1-1') {
          transitionToScene(this, 'CutsceneScene', { cutsceneId: 'intro' }, 200);
        } else {
          launchStage(this, this.startStageId, { stageId: this.startStageId }, { transitionMs: 200 });
        }
      }
      return;
    }

    if (isSceneTransitioning(this)) return;

    const inp1 = this.inputMgr.poll(0, this.twoPlayer, this.time.now);
    const inp2 = this.inputMgr.poll(1, this.twoPlayer, this.time.now);

    if (this.inputMgr.isEscJustDown()) {
      fmSynth.sfx('menu_move');
      transitionToScene(this, 'TitleScene', undefined, 180);
      return;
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
