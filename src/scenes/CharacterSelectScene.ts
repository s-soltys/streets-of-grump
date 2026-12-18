import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { FIGHTER_MAP, PLAYABLE_IDS, ROSTER_SLOTS } from '../data/characters';
import { InputManager } from '../systems/InputManager';
import { sessionStore } from '../systems/SessionStore';
import { applyRetroCameraFilters, playStageWipeIn, settingsStore } from '../systems/SettingsStore';
import type { FighterId } from '../types/game';

interface SelectInitData {
  twoPlayer?: boolean;
  startStageId?: string;
}

export class CharacterSelectScene extends Phaser.Scene {
  private inputMgr!: InputManager;
  private twoPlayer = false;
  private startStageId = 'w1-1';
  private p1Idx = 0;
  private p2Idx = 1;
  private p1Locked = false;
  private p2Locked = false;

  private slotFrames: Phaser.GameObjects.Rectangle[] = [];
  private p1Tag!: Phaser.GameObjects.BitmapText;
  private p2Tag!: Phaser.GameObjects.BitmapText;
  private detailContainer!: Phaser.GameObjects.Container;
  private previewSprite!: Phaser.GameObjects.Sprite;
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
    this.prevX = [0, 0];
  }

  public create(): void {
    this.inputMgr = new InputManager(this);
    this.slotFrames = [];
    applyRetroCameraFilters(this, this.cameras.main);
    playStageWipeIn(this, this.cameras.main, 240);
    fmSynth.playTrack('select');

    const unsub = settingsStore.subscribe(() => applyRetroCameraFilters(this, this.cameras.main));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsub);

    this.add.rectangle(160, 120, 320, 240, 0x0e1326);
    for (let y = 0; y < 240; y += 8) {
      this.add.rectangle(160, y, 320, 1, 0x1a2244, 0.7);
    }

    this.add.bitmapText(160, 13, 'arcade', 'PLAYER SELECT', 16).setOrigin(0.5).setTint(0xffcf44);
    this.add.bitmapText(160, 30, 'arcade', 'SWAP BETWEEN ALL 3 ANYTIME!', 8).setOrigin(0.5).setTint(0x48e0f0);

    // 6-slot SoR2 grid
    const startX = 52;
    const stepX = 62;
    const rowY = [76, 136];

    ROSTER_SLOTS.forEach((slot, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const sx = startX + col * stepX;
      const sy = rowY[row];

      const frame = this.add.rectangle(sx, sy, 52, 52, slot.unlocked ? 0x182038 : 0x111421);
      frame.setStrokeStyle(2, slot.unlocked ? 0x4b5882 : 0x2a3048);
      this.slotFrames.push(frame);

      if (slot.unlocked) {
        const img = this.add.image(sx, sy, slot.portraitKey).setInteractive({ useHandCursor: true });
        img.on(Phaser.Input.Events.POINTER_DOWN, () => {
          fmSynth.unlock();
          if (this.p1Idx === i) {
            this.p1Locked = true;
            fmSynth.sfx('menu_select');
          } else {
            this.p1Idx = i;
            fmSynth.sfx('menu_move');
          }
          this.refreshView();
        });
      } else {
        this.add.bitmapText(sx, sy - 6, 'arcade', '???', 8).setOrigin(0.5).setTint(0x556080);
        this.add.bitmapText(sx, sy + 10, 'arcade', 'SOON', 8).setOrigin(0.5).setTint(0x3f4866);
      }
    });

    this.p1Tag = this.add.bitmapText(52, 44, 'arcade', '1P', 8).setOrigin(0.5).setTint(0xffcf44);
    this.p2Tag = this.add.bitmapText(114, 108, 'arcade', '2P', 8).setOrigin(0.5).setTint(0x48e0f0);
    this.p2Tag.setVisible(this.twoPlayer);

    // Right info card
    const card = this.add.rectangle(262, 106, 98, 118, 0x0b0d18, 0.92);
    card.setStrokeStyle(2, 0x4b5882);

    this.previewSprite = this.add.sprite(262, 96, 'hero-danny', 0).setDepth(10);
    this.detailContainer = this.add.container(0, 0).setDepth(10);

    // Bottom info strip
    const bot = this.add.rectangle(160, 198, 300, 50, 0x0a0d19, 0.94).setDepth(2);
    bot.setStrokeStyle(2, 0xf5b942);

    // Clickable confirm hint
    const goZone = this.add.rectangle(160, 232, 260, 14, 0x000000, 0).setInteractive({ useHandCursor: true });
    goZone.on(Phaser.Input.Events.POINTER_DOWN, () => {
      fmSynth.unlock();
      fmSynth.sfx('menu_select');
      this.p1Locked = true;
      if (this.twoPlayer) this.p2Locked = true;
    });

    this.refreshView();
  }

  private refreshView(): void {
    const p1Id: FighterId = PLAYABLE_IDS[this.p1Idx];
    const def = FIGHTER_MAP[p1Id];

    this.slotFrames.forEach((frame, i) => {
      if (i === this.p1Idx) {
        frame.setStrokeStyle(3, this.p1Locked ? 0x3be07e : 0xffcf44);
      } else if (this.twoPlayer && i === this.p2Idx) {
        frame.setStrokeStyle(3, this.p2Locked ? 0x3be07e : 0x48e0f0);
      } else {
        frame.setStrokeStyle(2, i < 3 ? 0x4b5882 : 0x2a3048);
      }
    });

    this.p1Tag.setPosition(52 + this.p1Idx * 62, 44);
    this.p1Tag.setTint(this.p1Locked ? 0x3be07e : 0xffcf44);
    if (this.twoPlayer) {
      this.p2Tag.setVisible(true);
      this.p2Tag.setPosition(52 + this.p2Idx * 62, 108);
      this.p2Tag.setTint(this.p2Locked ? 0x3be07e : 0x48e0f0);
    }

    this.previewSprite.setTexture(def.textureKey, 0);
    this.previewSprite.play(`${def.textureKey}:idle`, true);

    this.detailContainer.removeAll(true);

    const stats: Array<[string, number]> = [
      ['PWR', def.stats.power],
      ['SPD', def.stats.speed],
      ['TEC', def.stats.technique],
      ['JMP', def.stats.jump]
    ];
    this.detailContainer.add(
      this.add.bitmapText(262, 106, 'arcade', def.shortName, 8).setOrigin(0.5).setTint(def.accentColor)
    );
    stats.forEach(([label, val], idx) => {
      const y = 120 + idx * 11;
      this.detailContainer.add(this.add.bitmapText(220, y, 'arcade', label, 8).setOrigin(0, 0.5).setTint(0xdbe2f4));
      for (let s = 0; s < 5; s++) {
        this.detailContainer.add(
          this.add.rectangle(256 + s * 9, y, 7, 6, s < val ? 0xffcf44 : 0x252c44)
        );
      }
    });

    // Bottom move list (sized strictly to stay inside 300px box!)
    this.detailContainer.add(
      this.add.bitmapText(18, 179, 'arcade', `${def.shortName} - ${def.title}`, 8).setTint(0xffcf44)
    );
    this.detailContainer.add(
      this.add.bitmapText(18, 193, 'arcade', `BLITZ: ${def.blitzName}`, 8).setTint(0xdce2f5)
    );
    this.detailContainer.add(
      this.add.bitmapText(18, 207, 'arcade', `SP: ${def.specialDefName} / ${def.specialOffName}`.slice(0, 35), 8).setTint(0x48e0f0)
    );
    const hint = this.twoPlayer ? 'P1: WASD+F  P2: ARROWS+NUM1' : 'CLICK HERO / ENTER: FIGHT';
    this.detailContainer.add(
      this.add.bitmapText(160, 232, 'arcade', hint, 8).setOrigin(0.5).setTint(0x9ca4c0)
    );
  }

  public update(): void {
    const inp1 = this.inputMgr.poll(0, this.twoPlayer, this.time.now);
    const inp2 = this.inputMgr.poll(1, this.twoPlayer, this.time.now);

    if (this.inputMgr.isEscJustDown()) {
      fmSynth.sfx('menu_move');
      this.scene.start('TitleScene');
      return;
    }

    if (!this.p1Locked) {
      if (inp1.moveX !== 0 && this.prevX[0] === 0) {
        this.p1Idx = (this.p1Idx + inp1.moveX + PLAYABLE_IDS.length) % PLAYABLE_IDS.length;
        fmSynth.sfx('menu_move');
        this.refreshView();
      }
      if (inp1.justAttack || inp1.justStart) {
        this.p1Locked = true;
        fmSynth.sfx('menu_select');
        this.refreshView();
      }
    }

    if (this.twoPlayer && !this.p2Locked) {
      if (inp2.moveX !== 0 && this.prevX[1] === 0) {
        this.p2Idx = (this.p2Idx + inp2.moveX + PLAYABLE_IDS.length) % PLAYABLE_IDS.length;
        fmSynth.sfx('menu_move');
        this.refreshView();
      }
      if (inp2.justAttack || inp2.justStart) {
        this.p2Locked = true;
        fmSynth.sfx('menu_select');
        this.refreshView();
      }
    }

    this.prevX[0] = inp1.moveX;
    this.prevX[1] = inp2.moveX;

    if (this.p1Locked && this.p2Locked) {
      const p1Lead = PLAYABLE_IDS[this.p1Idx];
      const p2Lead = PLAYABLE_IDS[this.p2Idx === this.p1Idx ? (this.p2Idx + 1) % PLAYABLE_IDS.length : this.p2Idx];
      sessionStore.startNewCampaign(this.twoPlayer, p1Lead, p2Lead, this.startStageId);
      if (this.startStageId === 'w1-1') {
        this.scene.start('CutsceneScene', { cutsceneId: 'intro' });
      } else {
        this.scene.start('StageScene', { stageId: this.startStageId });
      }
    }
  }
}
