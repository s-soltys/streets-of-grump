import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { ALL_STAGES } from '../data/worlds';
import { InputManager } from '../systems/InputManager';
import { applyRetroCameraFilters, playStageWipeIn, settingsStore } from '../systems/SettingsStore';

type SubMode = 'main' | 'stage' | 'options';

export class TitleScene extends Phaser.Scene {
  private inputMgr!: InputManager;
  private subMode: SubMode = 'main';
  private cursor = 0;
  private mainItems = ['1P GAME', '2P CO-OP', 'STAGE SELECT', 'OPTIONS'];
  private mainTexts: Phaser.GameObjects.BitmapText[] = [];
  private panelContainer!: Phaser.GameObjects.Container;
  private promptText!: Phaser.GameObjects.BitmapText;
  private rainDrops: Phaser.GameObjects.Rectangle[] = [];
  private cursorSprite!: Phaser.GameObjects.BitmapText;
  private upHeld = false;
  private downHeld = false;

  constructor() {
    super({ key: 'TitleScene' });
  }

  public create(): void {
    this.inputMgr = new InputManager(this);
    this.subMode = 'main';
    this.cursor = 0;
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

    // Rainy Glasgow Alley backdrop
    this.add.image(160, 120, 'title-bg').setDepth(0);

    // Subtle animated pixel rain streaks
    for (let i = 0; i < 24; i++) {
      const r = this.add.rectangle(
        Math.random() * 320,
        Math.random() * 240,
        1,
        8 + Math.floor(Math.random() * 6),
        0x9bd2ff,
        0.26
      );
      r.setDepth(2);
      this.rainDrops.push(r);
    }

    // Crisp retro Streets of Rage 2-style stacked arcade emblem
    this.add.bitmapText(162, 27, 'arcade', 'STREETS OF GRUMP', 16).setOrigin(0.5).setTint(0x280614).setDepth(10);
    this.add.bitmapText(160, 23, 'arcade', 'STREETS OF GRUMP', 16).setOrigin(0.5).setTint(0xe63946).setAlpha(0.45).setDepth(10);
    const titleMain = this.add.bitmapText(160, 25, 'arcade', 'STREETS OF GRUMP', 16).setOrigin(0.5).setTint(0xffcf44).setDepth(11);

    this.add.rectangle(160, 44, 240, 2, 0xe63946).setDepth(10);
    const subBanner = this.add.rectangle(160, 56, 204, 16, 0x0c0a18, 0.9).setDepth(10);
    subBanner.setStrokeStyle(1, 0xf5b942);
    this.add.bitmapText(160, 56, 'arcade', 'RAGE OF THE REALMS', 8).setOrigin(0.5).setTint(0x48e0f0).setDepth(11);
    this.add.bitmapText(160, 74, 'arcade', 'BIRTHDAY EDITION - W1 GLASGOW', 8).setOrigin(0.5).setTint(0xffa4c4).setDepth(11);

    this.tweens.add({
      targets: titleMain,
      y: 26,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });

    // Main menu box
    const menuBg = this.add.rectangle(160, 140, 160, 82, 0x0a0b14, 0.88).setDepth(10);
    menuBg.setStrokeStyle(2, 0x454e72);

    this.cursorSprite = this.add.bitmapText(94, 111, 'arcade', '>', 8).setOrigin(0.5).setTint(0xffcf44).setDepth(12);

    for (let i = 0; i < this.mainItems.length; i++) {
      const t = this.add.bitmapText(160, 111 + i * 19, 'arcade', this.mainItems[i], 8)
        .setOrigin(0.5)
        .setDepth(12);
      const hitZone = this.add.rectangle(160, 111 + i * 19, 146, 16, 0x000000, 0)
        .setDepth(13)
        .setInteractive({ useHandCursor: true });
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

    // Mini hero silhouettes flanking the menu
    const danny = this.add.sprite(40, 186, 'hero-danny', 0).setDepth(9);
    danny.play('hero-danny:idle');
    const brian = this.add.sprite(280, 186, 'hero-brian', 0).setFlipX(true).setDepth(9);
    brian.play('hero-brian:idle');

    this.panelContainer = this.add.container(0, 0).setDepth(20);
    this.promptText = this.add.bitmapText(160, 202, 'arcade', 'CLICK OR PRESS ENTER', 8)
      .setOrigin(0.5)
      .setTint(0xffdd66)
      .setDepth(12);
    this.tweens.add({
      targets: this.promptText,
      alpha: 0.28,
      duration: 460,
      yoyo: true,
      repeat: -1
    });

    this.add.bitmapText(160, 224, 'arcade', '(C) 199X GRUMP & NSP ARCADE', 8)
      .setOrigin(0.5)
      .setTint(0x9ca4c0)
      .setDepth(11);

    this.refreshMainMenu();
  }

  private activateMainItem(): void {
    fmSynth.unlock();
    fmSynth.sfx('menu_select');
    if (this.cursor === 0) {
      this.scene.start('CharacterSelectScene', { twoPlayer: false, startStageId: 'w1-1' });
    } else if (this.cursor === 1) {
      this.scene.start('CharacterSelectScene', { twoPlayer: true, startStageId: 'w1-1' });
    } else if (this.cursor === 2) {
      this.subMode = 'stage';
      this.cursor = 0;
      this.rebuildSubPanel();
    } else if (this.cursor === 3) {
      this.subMode = 'options';
      this.cursor = 0;
      this.rebuildSubPanel();
    }
  }

  private refreshMainMenu(): void {
    this.mainTexts.forEach((txt, i) => {
      txt.setTint(i === this.cursor ? 0xffcf44 : 0xdce2f5);
    });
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
    const box = this.add.rectangle(160, 146, 276, 102, 0x0b0d18, 0.96);
    box.setStrokeStyle(2, 0xf5b942);
    this.panelContainer.add(box);

    if (this.subMode === 'stage') {
      this.panelContainer.add(
        this.add.bitmapText(160, 108, 'arcade', 'SELECT GLASGOW STAGE', 8).setOrigin(0.5).setTint(0x48e0f0)
      );
      ALL_STAGES.forEach((st, i) => {
        const sel = i === this.cursor;
        const label = `${sel ? '>' : ' '} ${st.stageNumber} ${st.title}`;
        const rowY = 128 + i * 17;
        const text = this.add.bitmapText(160, rowY, 'arcade', label, 8)
          .setOrigin(0.5)
          .setTint(sel ? 0xffcf44 : 0xdbe2f4);
        const zone = this.add.rectangle(160, rowY, 250, 14, 0x000000, 0).setInteractive({ useHandCursor: true });
        zone.on(Phaser.Input.Events.POINTER_OVER, () => {
          if (this.cursor !== i) {
            this.cursor = i;
            fmSynth.sfx('menu_move');
            this.rebuildSubPanel();
          }
        });
        zone.on(Phaser.Input.Events.POINTER_DOWN, () => {
          this.cursor = i;
          fmSynth.sfx('menu_select');
          this.scene.start('CharacterSelectScene', { twoPlayer: false, startStageId: st.id });
        });
        this.panelContainer.add([text, zone]);
      });
      const back = this.add.bitmapText(160, 184, 'arcade', 'ESC / JUMP: BACK', 8).setOrigin(0.5).setTint(0x9ca4c0);
      const backZone = this.add.rectangle(160, 184, 160, 12, 0x000000, 0).setInteractive({ useHandCursor: true });
      backZone.on(Phaser.Input.Events.POINTER_DOWN, () => {
        fmSynth.sfx('menu_move');
        this.subMode = 'main';
        this.cursor = 2;
        this.rebuildSubPanel();
      });
      this.panelContainer.add([back, backZone]);
    } else if (this.subMode === 'options') {
      const s = settingsStore.get();
      const rows = [
        `DIFFICULTY: ${s.difficulty.toUpperCase()}`,
        `CRT LINES : ${s.crt ? 'ON' : 'OFF'}`,
        `9-BIT VDP : ${s.vdpQuantize ? 'ON' : 'OFF'}`,
        `AUDIO     : ${s.muted ? 'MUTED' : 'ON'}`,
        'BACK'
      ];
      this.panelContainer.add(
        this.add.bitmapText(160, 108, 'arcade', 'ARCADE OPTIONS', 8).setOrigin(0.5).setTint(0x48e0f0)
      );
      rows.forEach((label, i) => {
        const sel = i === this.cursor;
        const rowY = 124 + i * 14;
        const text = this.add.bitmapText(160, rowY, 'arcade', `${sel ? '>' : ' '} ${label}`, 8)
          .setOrigin(0.5)
          .setTint(sel ? 0xffcf44 : 0xdbe2f4);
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
      if (r.y > 250) {
        r.y = -12;
        r.x = Math.random() * 340;
      }
    }

    const inp = this.inputMgr.poll(0, false, this.time.now);
    const up = inp.moveY < 0 && !this.upHeld;
    const down = inp.moveY > 0 && !this.downHeld;
    this.upHeld = inp.moveY < 0;
    this.downHeld = inp.moveY > 0;

    if (this.subMode === 'main') {
      if (up) {
        this.cursor = (this.cursor + this.mainItems.length - 1) % this.mainItems.length;
        fmSynth.sfx('menu_move');
        this.refreshMainMenu();
      } else if (down) {
        this.cursor = (this.cursor + 1) % this.mainItems.length;
        fmSynth.sfx('menu_move');
        this.refreshMainMenu();
      }
      if (inp.justAttack || inp.justStart) {
        this.activateMainItem();
      }
    } else if (this.subMode === 'stage') {
      if (up) {
        this.cursor = (this.cursor + ALL_STAGES.length - 1) % ALL_STAGES.length;
        fmSynth.sfx('menu_move');
        this.rebuildSubPanel();
      } else if (down) {
        this.cursor = (this.cursor + 1) % ALL_STAGES.length;
        fmSynth.sfx('menu_move');
        this.rebuildSubPanel();
      }
      if (inp.justJump || this.inputMgr.isEscJustDown()) {
        fmSynth.sfx('menu_move');
        this.subMode = 'main';
        this.cursor = 2;
        this.rebuildSubPanel();
      } else if (inp.justAttack || inp.justStart) {
        fmSynth.sfx('menu_select');
        const chosen = ALL_STAGES[this.cursor];
        this.scene.start('CharacterSelectScene', { twoPlayer: false, startStageId: chosen.id });
      }
    } else if (this.subMode === 'options') {
      const count = 5;
      if (up) {
        this.cursor = (this.cursor + count - 1) % count;
        fmSynth.sfx('menu_move');
        this.rebuildSubPanel();
      } else if (down) {
        this.cursor = (this.cursor + 1) % count;
        fmSynth.sfx('menu_move');
        this.rebuildSubPanel();
      }
      if (inp.justJump || this.inputMgr.isEscJustDown()) {
        this.subMode = 'main';
        this.cursor = 3;
        this.rebuildSubPanel();
        return;
      }
      if (inp.justAttack || inp.justStart) {
        this.activateOptionItem();
      }
    }
  }
}
