import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { WORLDS } from '../data/worlds';
import { InputManager } from '../systems/InputManager';
import { applyRetroCameraFilters, playStageWipeIn, settingsStore } from '../systems/SettingsStore';

type SubMode = 'main' | 'stage' | 'options';

export class TitleScene extends Phaser.Scene {
  private inputMgr!: InputManager;
  private subMode: SubMode = 'main';
  private cursor = 0;
  private stageWorldIdx = 0;
  private mainItems = ['1P GAME', '2P CO-OP', 'STAGE SELECT', 'OPTIONS'];
  private mainTexts: Phaser.GameObjects.BitmapText[] = [];
  private panelContainer!: Phaser.GameObjects.Container;
  private promptText!: Phaser.GameObjects.BitmapText;
  private rainDrops: Phaser.GameObjects.Rectangle[] = [];
  private cursorSprite!: Phaser.GameObjects.BitmapText;
  private upHeld = false;
  private downHeld = false;
  private leftHeld = false;
  private rightHeld = false;

  constructor() {
    super({ key: 'TitleScene' });
  }

  public create(): void {
    this.inputMgr = new InputManager(this);
    this.subMode = 'main';
    this.cursor = 0;
    this.stageWorldIdx = 0;
    this.mainTexts = [];
    this.rainDrops = [];

    applyRetroCameraFilters(this, this.cameras.main);
    playStageWipeIn(this, this.cameras.main, 280);
    fmSynth.playTrack('title');

    const unsub = settingsStore.subscribe(() => {
      applyRetroCameraFilters(this, this.cameras.main);
      if (this.subMode === 'options') this.rebuildSubPanel();
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsub);

    this.add.image(160, 120, 'title-bg').setDepth(0);

    for (let i = 0; i < 24; i++) {
      const r = this.add.rectangle(Math.random() * 320, Math.random() * 240, 1, 8 + Math.floor(Math.random() * 6), 0x9bd2ff, 0.26).setDepth(2);
      this.rainDrops.push(r);
    }

    this.add.bitmapText(162, 27, 'arcade', 'STREETS OF GRUMP', 16).setOrigin(0.5).setTint(0x280614).setDepth(10);
    this.add.bitmapText(160, 23, 'arcade', 'STREETS OF GRUMP', 16).setOrigin(0.5).setTint(0xe63946).setAlpha(0.45).setDepth(10);
    const titleMain = this.add.bitmapText(160, 25, 'arcade', 'STREETS OF GRUMP', 16).setOrigin(0.5).setTint(0xffcf44).setDepth(11);

    this.add.rectangle(160, 44, 240, 2, 0xe63946).setDepth(10);
    const subBanner = this.add.rectangle(160, 56, 204, 16, 0x0c0a18, 0.9).setDepth(10);
    subBanner.setStrokeStyle(1, 0xf5b942);
    this.add.bitmapText(160, 56, 'arcade', 'RAGE OF THE REALMS', 8).setOrigin(0.5).setTint(0x48e0f0).setDepth(11);
    this.add.bitmapText(160, 74, 'arcade', 'V1.0 - 3 WORLDS - 9 STAGES', 8).setOrigin(0.5).setTint(0xffa4c4).setDepth(11);

    this.tweens.add({ targets: titleMain, y: 26, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    const menuBg = this.add.rectangle(160, 140, 160, 82, 0x0a0b14, 0.88).setDepth(10);
    menuBg.setStrokeStyle(2, 0x454e72);
    this.cursorSprite = this.add.bitmapText(94, 111, 'arcade', '>', 8).setOrigin(0.5).setTint(0xffcf44).setDepth(12);

    for (let i = 0; i < this.mainItems.length; i++) {
      const t = this.add.bitmapText(160, 111 + i * 19, 'arcade', this.mainItems[i], 8).setOrigin(0.5).setDepth(12);
      const hitZone = this.add.rectangle(160, 111 + i * 19, 146, 16, 0x000000, 0).setDepth(13).setInteractive({ useHandCursor: true });
      hitZone.on(Phaser.Input.Events.POINTER_OVER, () => {
        if (this.subMode === 'main' && this.cursor !== i) {
          this.cursor = i;
          fmSynth.sfx('menu_move');
          this.refreshMainMenu();
        }
      });
      hitZone.on(Phaser.Input.Events.POINTER_DOWN, () => {
        if (this.subMode !== 'main') return;
        this.cursor = i;
        this.activateMainItem();
      });
      this.mainTexts.push(t);
    }

    // Flanked by the new high-detail Danny & Ninja Brian sprites!
    this.add.sprite(40, 186, 'hero-danny', 0).setDepth(9);
    this.add.sprite(280, 186, 'hero-brian', 0).setFlipX(true).setDepth(9);

    this.panelContainer = this.add.container(0, 0).setDepth(20);
    this.promptText = this.add.bitmapText(160, 204, 'arcade', 'CLICK OR PRESS ENTER', 8).setOrigin(0.5).setTint(0xffdd66).setDepth(12);
    this.tweens.add({ targets: this.promptText, alpha: 0.28, duration: 460, yoyo: true, repeat: -1 });
    this.add.bitmapText(160, 224, 'arcade', '(C) 199X GRUMP & NSP ARCADE', 8).setOrigin(0.5).setTint(0x9ca4c0).setDepth(11);

    this.refreshMainMenu();
  }

  private activateMainItem(): void {
    fmSynth.unlock();
    fmSynth.sfx('menu_select');
    if (this.cursor === 0) this.scene.start('CharacterSelectScene', { twoPlayer: false, startStageId: 'w1-1' });
    else if (this.cursor === 1) this.scene.start('CharacterSelectScene', { twoPlayer: true, startStageId: 'w1-1' });
    else if (this.cursor === 2) {
      this.subMode = 'stage';
      this.cursor = 0;
      this.stageWorldIdx = 0;
      this.rebuildSubPanel();
    } else if (this.cursor === 3) {
      this.subMode = 'options';
      this.cursor = 0;
      this.rebuildSubPanel();
    }
  }

  private refreshMainMenu(): void {
    this.mainTexts.forEach((txt, i) => txt.setTint(i === this.cursor ? 0xffcf44 : 0xdce2f5));
    this.cursorSprite.setVisible(this.subMode === 'main');
    this.cursorSprite.setPosition(94, 111 + this.cursor * 19);
  }

  private rebuildSubPanel(): void {
    this.panelContainer.removeAll(true);
    if (this.subMode === 'main') {
      this.refreshMainMenu();
      return;
    }

    this.cursorSprite.setVisible(false);
    const box = this.add.rectangle(160, 148, 286, 110, 0x0b0d18, 0.96).setStrokeStyle(2, 0xf5b942);
    this.panelContainer.add(box);

    if (this.subMode === 'stage') {
      const world = WORLDS[this.stageWorldIdx];
      const header = this.add.bitmapText(160, 108, 'arcade', `< W${world.index + 1}: ${world.name} >`, 8).setOrigin(0.5).setTint(world.themeColor);
      const prevBtn = this.add.rectangle(46, 108, 42, 16, 0x000000, 0).setInteractive({ useHandCursor: true });
      prevBtn.on(Phaser.Input.Events.POINTER_DOWN, () => {
        this.stageWorldIdx = (this.stageWorldIdx + WORLDS.length - 1) % WORLDS.length;
        this.cursor = 0;
        fmSynth.sfx('menu_move');
        this.rebuildSubPanel();
      });
      const nextBtn = this.add.rectangle(274, 108, 42, 16, 0x000000, 0).setInteractive({ useHandCursor: true });
      nextBtn.on(Phaser.Input.Events.POINTER_DOWN, () => {
        this.stageWorldIdx = (this.stageWorldIdx + 1) % WORLDS.length;
        this.cursor = 0;
        fmSynth.sfx('menu_move');
        this.rebuildSubPanel();
      });
      this.panelContainer.add([header, prevBtn, nextBtn]);

      world.stages.forEach((st, i) => {
        const sel = i === this.cursor;
        const rowY = 132 + i * 18;
        const label = `${sel ? '>' : ' '} ${st.stageNumber} ${st.title.slice(0, 22)}`;
        const t = this.add.bitmapText(160, rowY, 'arcade', label, 8).setOrigin(0.5).setTint(sel ? 0xffcf44 : 0xdbe2f4);
        const zone = this.add.rectangle(160, rowY, 260, 14, 0x000000, 0).setInteractive({ useHandCursor: true });
        zone.on(Phaser.Input.Events.POINTER_DOWN, () => {
          fmSynth.sfx('menu_select');
          this.scene.start('CharacterSelectScene', { twoPlayer: false, startStageId: st.id });
        });
        this.panelContainer.add([t, zone]);
      });

      const hint = this.add.bitmapText(160, 190, 'arcade', 'LEFT/RIGHT: WORLD  ESC: BACK', 8).setOrigin(0.5).setTint(0x9ca4c0);
      this.panelContainer.add(hint);
    } else if (this.subMode === 'options') {
      const s = settingsStore.get();
      const rows = [
        `DIFFICULTY: ${s.difficulty.toUpperCase()}`,
        `CRT LINES : ${s.crt ? 'ON' : 'OFF'}`,
        `9-BIT VDP : ${s.vdpQuantize ? 'ON' : 'OFF'}`,
        `AUDIO     : ${s.muted ? 'MUTED' : 'ON'}`,
        'BACK'
      ];
      this.panelContainer.add(this.add.bitmapText(160, 108, 'arcade', 'ARCADE OPTIONS', 8).setOrigin(0.5).setTint(0x48e0f0));
      rows.forEach((label, i) => {
        const sel = i === this.cursor;
        const rowY = 126 + i * 14;
        const text = this.add.bitmapText(160, rowY, 'arcade', `${sel ? '>' : ' '} ${label}`, 8).setOrigin(0.5).setTint(sel ? 0xffcf44 : 0xdbe2f4);
        const zone = this.add.rectangle(160, rowY, 240, 12, 0x000000, 0).setInteractive({ useHandCursor: true });
        zone.on(Phaser.Input.Events.POINTER_DOWN, () => {
          this.cursor = i;
          this.activateOptionItem();
        });
        this.panelContainer.add([text, zone]);
      });
    }
  }

  private activateOptionItem(): void {
    const s = settingsStore.get();
    fmSynth.sfx('menu_select');
    if (this.cursor === 0) settingsStore.setDifficulty(s.difficulty === 'normal' ? 'hard' : 'normal');
    else if (this.cursor === 1) settingsStore.update({ crt: !s.crt });
    else if (this.cursor === 2) settingsStore.update({ vdpQuantize: !s.vdpQuantize });
    else if (this.cursor === 3) settingsStore.update({ muted: !s.muted });
    else {
      this.subMode = 'main';
      this.cursor = 3;
      this.rebuildSubPanel();
    }
  }

  public update(_time: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    for (const r of this.rainDrops) {
      r.y += 220 * dt;
      r.x -= 28 * dt;
      if (r.y > 250) { r.y = -12; r.x = Math.random() * 340; }
    }

    const inp = this.inputMgr.poll(0, false, this.time.now);
    const up = inp.moveY < 0 && !this.upHeld;
    const down = inp.moveY > 0 && !this.downHeld;
    const left = inp.moveX < 0 && !this.leftHeld;
    const right = inp.moveX > 0 && !this.rightHeld;
    this.upHeld = inp.moveY < 0;
    this.downHeld = inp.moveY > 0;
    this.leftHeld = inp.moveX < 0;
    this.rightHeld = inp.moveX > 0;

    if (this.subMode === 'main') {
      if (up) { this.cursor = (this.cursor + this.mainItems.length - 1) % this.mainItems.length; fmSynth.sfx('menu_move'); this.refreshMainMenu(); }
      else if (down) { this.cursor = (this.cursor + 1) % this.mainItems.length; fmSynth.sfx('menu_move'); this.refreshMainMenu(); }
      if (inp.justAttack || inp.justStart) this.activateMainItem();
    } else if (this.subMode === 'stage') {
      const world = WORLDS[this.stageWorldIdx];
      if (left) { this.stageWorldIdx = (this.stageWorldIdx + WORLDS.length - 1) % WORLDS.length; this.cursor = 0; fmSynth.sfx('menu_move'); this.rebuildSubPanel(); }
      else if (right) { this.stageWorldIdx = (this.stageWorldIdx + 1) % WORLDS.length; this.cursor = 0; fmSynth.sfx('menu_move'); this.rebuildSubPanel(); }
      else if (up) { this.cursor = (this.cursor + world.stages.length - 1) % world.stages.length; fmSynth.sfx('menu_move'); this.rebuildSubPanel(); }
      else if (down) { this.cursor = (this.cursor + 1) % world.stages.length; fmSynth.sfx('menu_move'); this.rebuildSubPanel(); }
      if (inp.justJump || this.inputMgr.isEscJustDown()) { this.subMode = 'main'; this.cursor = 2; this.rebuildSubPanel(); }
      else if (inp.justAttack || inp.justStart) {
        fmSynth.sfx('menu_select');
        this.scene.start('CharacterSelectScene', { twoPlayer: false, startStageId: world.stages[this.cursor].id });
      }
    } else if (this.subMode === 'options') {
      if (up) { this.cursor = (this.cursor + 4) % 5; fmSynth.sfx('menu_move'); this.rebuildSubPanel(); }
      else if (down) { this.cursor = (this.cursor + 1) % 5; fmSynth.sfx('menu_move'); this.rebuildSubPanel(); }
      if (inp.justJump || this.inputMgr.isEscJustDown()) { this.subMode = 'main'; this.cursor = 3; this.rebuildSubPanel(); }
      else if (inp.justAttack || inp.justStart) this.activateOptionItem();
    }
  }
}
