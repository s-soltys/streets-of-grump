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
import { formatPromptGlyph, gamepadToast, playerGlyph, onControlsChange } from '../systems/GamepadToast';
import { PAD, SHARED_KEYS } from '../systems/Controls';
import { playerDevices } from '../systems/PlayerDevices';
import { InputManager } from '../systems/InputManager';
import { sessionStore } from '../systems/SessionStore';
import { applyRetroCameraFilters, playStageWipeIn } from '../systems/CameraEffects';
import { isSceneTransitioning, transitionToScene } from '../systems/SceneTransition';
import { settingsStore } from '../systems/SettingsStore';
import { visualFlags } from '../systems/VisualFlags';
import { launchStage } from '../systems/StageRouter';
import type { FighterId } from '../types/game';

interface SelectInitData {
  twoPlayer?: boolean;
  startStageId?: string;
}

const GRID_START_X = 60;
const GRID_STEP_X = 106;
const PORTRAIT_ROW_Y = 106;

const SYNERGY_ROLES: ReadonlyArray<{ id: FighterId; label: string; color: number }> = [
  { id: 'danny', label: 'DANNY  ALL-ROUNDER + GLAM BLAST', color: 0x3fa9f5 },
  { id: 'brian', label: 'BRIAN  SPEEDSTER + DEATH GLARE', color: 0xe63946 },
  { id: 'arin', label: 'ARIN   HEAVY HIT + CHIN SHOCK', color: 0xf59e0b }
];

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
  private spotlightCone: Phaser.GameObjects.Rectangle | null = null;
  private previewCard: Phaser.GameObjects.Rectangle | null = null;
  private selectElapsedSec = 0;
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
    const unsubPad = onControlsChange(() => {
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

    this.add.bitmapText(CENTER_X, 18, FONT_SMALL, 'PLAYER SELECT', 24).setOrigin(0.5).setTint(0xffcf44);
    this.add.bitmapText(CENTER_X, 38, FONT_MED, 'SWAP BETWEEN ALL 3 ANYTIME!', 12).setOrigin(0.5).setTint(0x48e0f0);

    // 3 unlocked playable hero portrait cards (100x100 frames holding 1:1 native 96x96 portraits)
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

    // Sleek corner-tucked 1P / 2P badges (zero overlap with cyan subtitle or each other!)
    this.p1Badge = this.add.container(GRID_START_X - 34, PORTRAIT_ROW_Y - 41).setDepth(8);
    this.p1BadgeBg = this.add.rectangle(0, 0, 26, 14, 0x070914, 0.94).setStrokeStyle(1, 0xffcf44);
    this.p1BadgeTxt = this.add.bitmapText(0, 0, FONT_SMALL, '1P', 8).setOrigin(0.5).setTint(0xffcf44);
    this.p1Badge.add([this.p1BadgeBg, this.p1BadgeTxt]);

    this.p2Badge = this.add.container(GRID_START_X + GRID_STEP_X + 34, PORTRAIT_ROW_Y - 41).setDepth(8);
    this.p2BadgeBg = this.add.rectangle(0, 0, 26, 14, 0x070914, 0.94).setStrokeStyle(1, 0x48e0f0);
    this.p2BadgeTxt = this.add.bitmapText(0, 0, FONT_SMALL, '2P', 8).setOrigin(0.5).setTint(0x48e0f0);
    this.p2Badge.add([this.p2BadgeBg, this.p2BadgeTxt]);
    this.p2Badge.setVisible(this.twoPlayer);

    // Row 2: TRIO SYNERGY & QUICK MOVES PLAQUE (replaces empty prototype slots)
    const plaque = this.add.rectangle(166, 214, 312, 100, 0x0b0e1d, 0.95).setDepth(2);
    plaque.setStrokeStyle(2, 0x4b5882);
    this.add.rectangle(166, 166, 304, 1, 0xf5b942, 0.65).setDepth(3);

    // Right hero preview card (aligns symmetrically with portraits + synergy plaque: y=56..264)
    const card = this.add.rectangle(398, 160, 140, 208, 0x0b0d18, 0.94).setDepth(2);
    card.setStrokeStyle(2, 0x4b5882);
    this.previewCard = card;
    this.spotlightCone = this.add
      .rectangle(398, 118, 86, 118, 0xffcf44, 0.14)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(8)
      .setVisible(false);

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
      if (this.p1Locked || playerDevices.pad(0) || this.confirmTimerMs >= 0 || isSceneTransitioning(this)) return;
      fmSynth.unlock();
      this.lockPlayer1();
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
    this.cameras?.main?.flash(180, 255, 224, 130);
    fmSynth.sfx('combo_cheer');
  }

  private refreshPortraitFrames(): void {
    const useAnim = true;
    const blinkCycle = this.time.now % 5600;

    this.slotPortraits.forEach((entry, i) => {
      const animKey = `portrait-${entry.id}-anim`;
      const isP1 = i === this.p1Idx;
      const isP2 = this.twoPlayer && i === this.p2Idx;
      const locked = (isP1 && this.p1Locked) || (isP2 && this.p2Locked);

      if (useAnim && this.textures.exists(animKey)) {
        const tex = this.textures.get(animKey);
        // Phaser spritesheet frameTotal includes __BASE
        const frameCount = Math.max(1, tex.frameTotal - 1);
        const shoutFrame = frameCount >= 4 ? 3 : Math.min(2, frameCount - 1);

        let frame = 0;
        if (locked) {
          frame = shoutFrame;
        } else if (entry.id === 'brian') {
          // Only Ninja Brian blinks calmly (0->1->2->1->0 on 4f strips); Danny & Arin rest serenely on f0!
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
    const rosterMode = visualFlags.get('charSelectPolish') === 'roster_preview';
    this.slotPortraits.forEach((sp, i) => {
      const focused = i === this.p1Idx || (this.twoPlayer && i === this.p2Idx);
      sp.img.setAlpha(rosterMode && !focused ? 0.62 : 1);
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

    // Row 2 TRIO SYNERGY & QUICK MOVES PLAQUE contents
    this.detailContainer.add(
      this.add
        .bitmapText(166, 176, FONT_SMALL, 'TRIO SYNERGY & QUICK MOVES', 8)
        .setOrigin(0.5)
        .setTint(0xffcf44)
    );

    SYNERGY_ROLES.forEach((role, idx) => {
      const y = 192 + idx * 12;
      const active = role.id === p1Id || (this.twoPlayer && role.id === p2Id);
      const dot = this.add.rectangle(24, y, 5, 5, role.color, active ? 1 : 0.45);
      const txt = this.add
        .bitmapText(34, y, FONT_SMALL, role.label, 8)
        .setOrigin(0, 0.5)
        .setTint(active ? role.color : 0x8f9bb8);
      this.detailContainer.add([dot, txt]);
    });

    this.detailContainer.add(this.add.rectangle(166, 226, 290, 1, 0x2f3858));

    const playerLine = (slot: 0 | 1, locked: boolean) => {
      const action = locked ? 'UNDO' : 'LOCK';
      const key = playerGlyph(locked ? 'jump' : 'attack', slot);
      const move = playerDevices.pad(slot) ? 'D-PAD' : slot === 0 ? 'WASD' : 'ARROWS';
      return `P${slot + 1} ${playerDevices.label(slot)}  ${move}  ${key}:${action}`;
    };
    const line1 = this.twoPlayer ? playerLine(0, this.p1Locked) : `${formatPromptGlyph('attack')}:HIT/SHOOT  ${formatPromptGlyph('jump')}:JUMP  ${formatPromptGlyph('special')}:SUPER`;
    const assist = true ? `${formatPromptGlyph('assist')}:ASSIST ` : '';
    const line2 = this.twoPlayer ? playerLine(1, this.p2Locked) :
      `${formatPromptGlyph('swap')}:SWAP ${assist}${formatPromptGlyph('dodge')}:ROLL ${formatPromptGlyph('throw')}:THROW`;
    this.detailContainer.add([
      this.add.bitmapText(166, 238, FONT_SMALL, line1, 8).setOrigin(0.5).setTint(0x48e0f0),
      this.add.bitmapText(166, 252, FONT_SMALL, line2, 8).setOrigin(0.5).setTint(0xdbe2f4)
    ]);

    const stats: Array<[string, number]> = [
      ['PWR', def.stats.power],
      ['SPD', def.stats.speed],
      ['TEC', def.stats.technique],
      ['JMP', def.stats.jump]
    ];

    if (this.twoPlayer) {
      this.detailContainer.add(
        this.add
          .bitmapText(362, 164, FONT_SMALL, `1P:${def.shortName}`, 8)
          .setOrigin(0.5)
          .setTint(this.p1Locked ? 0x3be07e : def.accentColor)
      );
      this.detailContainer.add(
        this.add
          .bitmapText(434, 164, FONT_SMALL, `2P:${def2.shortName}`, 8)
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
    const back = padActive ? `${PAD.back[1]} / ESC` : 'ESC';
    const join = SHARED_KEYS.map(keys => keys.attack[0]).join(' / ');
    const hint =
      this.confirmTimerMs >= 0
        ? 'LETS ROCK! LOADING STAGE...'
        : this.twoPlayer
          ? this.p1Idx === this.p2Idx && (this.p1Locked || this.p2Locked)
            ? `P${this.p1Locked ? 2 : 1} - HERO TAKEN! MOVE LEFT OR RIGHT`
            : `${join} OR PAD BUTTON TO JOIN   ${back}: EXIT`
          : padActive
            ? `LEFT/RIGHT: PICK  ${formatPromptGlyph('attack')}: FIGHT  ${back}: EXIT`
            : `CLICK/${formatPromptGlyph('attack')}: FIGHT  ${back}: EXIT`;
    this.detailContainer.add(
      this.add
        .bitmapText(CENTER_X, 348, FONT_SMALL, hint, 8)
        .setOrigin(0.5)
        .setTint(this.confirmTimerMs >= 0 ? 0x3be07e : 0x9ca4c0)
    );
  }

  public update(_time: number, delta: number): void {
    this.selectElapsedSec += Math.min(delta, 50) / 1000;
    const csMode = visualFlags.get('charSelectPolish');
    const isSpot = csMode === 'stage_spotlight';
    if (this.spotlightCone) {
      this.spotlightCone.setVisible(isSpot);
      if (isSpot) {
        const def = FIGHTER_MAP[PLAYABLE_IDS[this.p1Idx]];
        this.spotlightCone.setFillStyle(def.accentColor, 0.1 + 0.08 * (0.5 + 0.5 * Math.sin(this.selectElapsedSec * 3.2)));
      }
    }
    if (this.previewCard) {
      this.previewCard.setStrokeStyle(2, isSpot ? (Math.sin(this.selectElapsedSec * 4) > 0 ? 0xffcf44 : 0x48e0f0) : 0x4b5882);
    }
    const rosterMode = csMode === 'roster_preview';
    this.slotPortraits.forEach((sp, i) => {
      const focused = i === this.p1Idx || (this.twoPlayer && i === this.p2Idx);
      sp.img.setAlpha(rosterMode && !focused ? 0.62 : 1);
      sp.img.setScale(rosterMode && focused ? 1 + 0.04 * Math.sin(this.selectElapsedSec * 5) : 1);
    });
    this.refreshPortraitFrames();

    if (this.confirmTimerMs >= 0) {
      this.confirmTimerMs -= Math.min(delta, 50);
      if (this.confirmTimerMs <= 0 && !this.launchDispatched) {
        this.launchDispatched = true;
        const p1Lead = PLAYABLE_IDS[this.p1Idx];
        const p2Lead = PLAYABLE_IDS[this.p2Idx];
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
