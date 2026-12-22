import { controlHelp } from '../systems/ControlHelp';
import { connectedPads, padBusy, playerDevices } from '../systems/PlayerDevices';
import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import {
  CENTER_X,
  CENTER_Y,
  FONT_MED,
  FONT_SMALL,
  GAME_HEIGHT,
  GAME_VERSION_LABEL,
  GAME_WIDTH
} from '../config/display';
import { HERO_FRAMES, HERO_SHEET } from '../data/spriteFrames';
import { ALL_STAGES, WORLDS } from '../data/worlds';
import { formatPromptGlyph, gamepadToast, onControlsChange } from '../systems/GamepadToast';
import { InputManager } from '../systems/InputManager';
import { progressStore, type ArcadeGrade } from '../systems/ProgressStore';
import { applyRetroCameraFilters, playStageWipeIn } from '../systems/CameraEffects';
import { readRun } from '../systems/RunSave';
import { isSceneTransitioning, transitionToScene } from '../systems/SceneTransition';
import { settingsStore } from '../systems/SettingsStore';
import { resumeSavedRun } from '../systems/StageRouter';

type SubMode = 'main' | 'stage' | 'scores' | 'options' | 'controls';

const MAIN_MENU_START_Y = 141;
const OPTIONS_COUNT = 10;
const MOVES_OPTION = 7;
const MAIN_ITEMS = [
  { id: 'solo', label: '1P GAME' },
  { id: 'coop', label: '2P CO-OP' },
  { id: 'stage', label: 'STAGE SELECT' },
  { id: 'scores', label: 'HIGH SCORES' },
  { id: 'moves', label: 'MOVES' },
  { id: 'options', label: 'OPTIONS' }
];

interface RainDropNode {
  rect: Phaser.GameObjects.Rectangle;
  isPrimary: boolean;
}

interface SubRowItem {
  index: number;
  text: Phaser.GameObjects.BitmapText;
  valueText?: Phaser.GameObjects.BitmapText;
  baseLabel: string;
  normalColor: number;
  selectedColor: number;
  valueNormalColor?: number;
  valueSelectedColor?: number;
}

function getGradeColor(grade: ArcadeGrade): number {
  if (grade === 'S') return 0xffcf44;
  if (grade === 'A') return 0x3be07e;
  if (grade === 'B') return 0x48e0f0;
  return 0xf97316;
}

export class TitleScene extends Phaser.Scene {
  private inputMgr!: InputManager;
  private subMode: SubMode = 'main';
  private cursor = 0;
  private stageWorldIdx = 0;
  private resetScoresArmed = false;
  private defaultsFlashUntil = 0;
  private mainItems = MAIN_ITEMS;
  /** Seven rows with CONTINUE have to fit into the box for six. */
  private menuStepY = 20;
  private stageTwoPlayer = false;
  /** Where the MOVES card was opened, so BACK goes there. */
  private movesFrom: 'main' | 'options' = 'main';
  private mainTexts: Phaser.GameObjects.BitmapText[] = [];
  private mainHitZones: Phaser.GameObjects.Rectangle[] = [];
  private menuBg!: Phaser.GameObjects.Rectangle;
  private menuActiveBar: Phaser.GameObjects.Rectangle | null = null;
  private neonHorizonGlow: Phaser.GameObjects.Rectangle | null = null;
  private titleElapsedSec = 0;
  private panelContainer!: Phaser.GameObjects.Container;
  private hiScoreText!: Phaser.GameObjects.BitmapText;
  private rainDrops: RainDropNode[] = [];
  private heroSprites: Array<{ key: string; sprite: Phaser.GameObjects.Sprite }> = [];
  private cursorSprite!: Phaser.GameObjects.BitmapText;
  private upHeld = false;
  private downHeld = false;
  private leftHeld = false;
  private rightHeld = false;
  private subRows: SubRowItem[] = [];

  constructor() {
    super({ key: 'TitleScene' });
  }

  private getHiScoreLabel(): string {
    return `HI-SCORE ${String(progressStore.getTopScore()).padStart(6, '0')}`;
  }

  /** CONTINUE comes first, but only if there is a run to go back to. */
  private buildMainItems(): void {
    const run = readRun();
    this.mainItems = MAIN_ITEMS;
    if (run) {
      const at = ALL_STAGES.findIndex((s) => s.id === run.state.currentStageId);
      const { stageNumber } = ALL_STAGES[Math.min(ALL_STAGES.length - 1, at + (run.cleared ? 1 : 0))];
      const players = run.state.twoPlayer ? ' 2P' : '';
      this.mainItems = [{ id: 'continue', label: `CONTINUE${players} ${stageNumber}` }, ...MAIN_ITEMS];
    }
    this.menuStepY = run ? 17 : 20;
  }

  private mainRow(id: string): number {
    return Math.max(0, this.mainItems.findIndex((item) => item.id === id));
  }

  public create(): void {
    playerDevices.begin(false);
    this.buildMainItems();
    this.stageTwoPlayer = false;
    this.inputMgr = new InputManager(this);
    this.subMode = 'main';
    this.cursor = 0;
    this.stageWorldIdx = 0;
    this.resetScoresArmed = false;
    this.defaultsFlashUntil = 0;
    this.mainTexts = [];
    this.mainHitZones = [];
    this.rainDrops = [];
    this.heroSprites = [];
    this.subRows = [];
    this.menuActiveBar = null;
    this.neonHorizonGlow = null;
    this.titleElapsedSec = 0;

    if (this.cameras?.main) {
      applyRetroCameraFilters(this, this.cameras.main);
      playStageWipeIn(this, this.cameras.main, 240);
    }
    fmSynth.playTrack('title');

    const onSync = () => {
      if (this.cameras?.main) applyRetroCameraFilters(this, this.cameras.main);
      this.syncRainVisibility();
      if (this.subMode === 'options') this.rebuildSubPanel();
    };
    const onProgress = () => {
      if (this.hiScoreText?.active) {
        this.hiScoreText.setText(this.getHiScoreLabel());
      }
      if (this.subMode === 'scores' || this.subMode === 'stage') {
        this.rebuildSubPanel();
      }
    };
    const onPadChange = () => {
      if (this.subMode !== 'main') {
        this.rebuildSubPanel();
      }
    };

    const unsubSettings = settingsStore.subscribe(onSync);
    const unsubProgress = progressStore.subscribe(onProgress);
    const unsubPad = onControlsChange(onPadChange);
    const detachToast = gamepadToast.attachToScene(this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsubSettings();
      unsubProgress();
      unsubPad();
      detachToast();
    });

    this.add.image(CENTER_X, CENTER_Y, 'title-bg').setDisplaySize(GAME_WIDTH, GAME_HEIGHT).setDepth(0);
    // Productized P52: neon_breathe cyan horizon wash
    this.neonHorizonGlow = this.add
      .rectangle(CENTER_X, 154, GAME_WIDTH, 28, 0x48e0f0, 0.12)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(1);

    // Pooled rain streaks dynamically gated by enhancedAtmosphere + piPerformanceMode
    for (let i = 0; i < 34; i++) {
      const r = this.add
        .rectangle(
          Math.random() * GAME_WIDTH,
          Math.random() * GAME_HEIGHT,
          1,
          10 + Math.floor(Math.random() * 8),
          0x9bd2ff,
          0.26
        )
        .setDepth(2);
      this.rainDrops.push({ rect: r, isPrimary: i % 2 === 0 });
    }
    this.syncRainVisibility();

    // Arcade HI-SCORE top bar
    this.add.rectangle(CENTER_X, 11, 186, 14, 0x070812, 0.82).setStrokeStyle(1, 0x454e72).setDepth(10);
    this.hiScoreText = this.add
      .bitmapText(CENTER_X, 11, FONT_SMALL, this.getHiScoreLabel(), 8)
      .setOrigin(0.5)
      .setTint(0xffcf44)
      .setDepth(11);

    // Heroic arcade title lockup (arcade 24px integer 3x)
    this.add.bitmapText(CENTER_X + 3, 41, FONT_SMALL, 'STREETS OF GRUMP', 24).setOrigin(0.5).setTint(0x280614).setDepth(10);
    this.add.bitmapText(CENTER_X, 35, FONT_SMALL, 'STREETS OF GRUMP', 24).setOrigin(0.5).setTint(0xe63946).setAlpha(0.45).setDepth(10);
    const titleMain = this.add.bitmapText(CENTER_X, 38, FONT_SMALL, 'STREETS OF GRUMP', 24).setOrigin(0.5).setTint(0xffcf44).setDepth(11);

    this.add.rectangle(CENTER_X, 64, 344, 2, 0xe63946).setDepth(10);
    const subBanner = this.add.rectangle(CENTER_X, 82, 286, 24, 0x0c0a18, 0.92).setDepth(10);
    subBanner.setStrokeStyle(1, 0xf5b942);
    this.add.bitmapText(CENTER_X, 82, FONT_MED, 'THE BIRTHDAY HEIST', 12).setOrigin(0.5).setTint(0x48e0f0).setDepth(11);

    const versionLine = `${GAME_VERSION_LABEL} - ${WORLDS.length} WORLDS - ${ALL_STAGES.length} STAGES`;
    this.add.rectangle(CENTER_X, 106, 376, 13, 0x070812, 0.62).setDepth(10);
    this.add.bitmapText(CENTER_X, 106, FONT_SMALL, versionLine, 8).setOrigin(0.5).setTint(0xffa4c4).setDepth(11);

    this.tweens.add({ targets: titleMain, y: 40, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // Slimmer centered main menu box placed high enough to keep the cobblestone street & sidewalks wide open
    this.menuBg = this.add.rectangle(CENTER_X, 192, 220, 136, 0x0a0b14, 0.88).setDepth(10);
    this.menuBg.setStrokeStyle(2, 0x454e72);
    this.menuActiveBar = this.add
      .rectangle(CENTER_X, MAIN_MENU_START_Y, 198, 19, 0xffcf44, 0.16)
      .setStrokeStyle(1, 0xffcf44, 0.5)
      .setDepth(11)
      .setVisible(false);
    this.cursorSprite = this.add.bitmapText(146, MAIN_MENU_START_Y, FONT_MED, '>', 12).setOrigin(0.5).setTint(0xffcf44).setDepth(12);

    for (let i = 0; i < this.mainItems.length; i++) {
      const y = MAIN_MENU_START_Y + i * this.menuStepY;
      const t = this.add.bitmapText(CENTER_X, y, FONT_MED, this.mainItems[i].label, 12).setOrigin(0.5).setDepth(12);
      const hitZone = this.add.rectangle(CENTER_X, y, 204, this.menuStepY, 0x000000, 0).setDepth(13).setInteractive({ useHandCursor: true });
      hitZone.on(Phaser.Input.Events.POINTER_OVER, () => {
        if (this.subMode === 'main' && !isSceneTransitioning(this) && this.cursor !== i) {
          this.cursor = i;
          fmSynth.sfx('menu_move');
          this.refreshMainMenu();
        }
      });
      hitZone.on(Phaser.Input.Events.POINTER_DOWN, () => {
        if (this.subMode !== 'main' || isSceneTransitioning(this)) return;
        this.cursor = i;
        this.activateMainItem();
      });
      this.mainTexts.push(t);
      this.mainHitZones.push(hitZone);
    }

    // All 4 heroes grounded squarely on the lower wet sidewalks & cobblestone street (y=332..344)
    const footOriginY = HERO_SHEET.footAnchorY / HERO_SHEET.frameHeight;
    const crew: Array<{ key: string; x: number; y: number; flipX: boolean; depth: number; scale: number }> = [
      { key: 'hero-danny', x: 76, y: 332, flipX: false, depth: 8, scale: 0.96 },
      { key: 'hero-brian', x: 118, y: 344, flipX: false, depth: 9, scale: 0.92 },
      { key: 'hero-arin', x: 412, y: 330, flipX: true, depth: 8, scale: 0.96 },
      { key: 'hero-jimothy', x: 366, y: 346, flipX: true, depth: 9, scale: 0.92 }
    ];
    for (const h of crew) {
      this.addGroundedShadow(h.x, h.y + 1, 52 * h.scale, 14 * h.scale, h.depth - 1);
      const sp = this.add
        .sprite(h.x, h.y, h.key, HERO_FRAMES.idle[0])
        .setOrigin(0.5, footOriginY)
        .setFlipX(h.flipX)
        .setScale(h.scale)
        .setDepth(h.depth);
      if (this.anims.exists(`${h.key}:idle`)) sp.play(`${h.key}:idle`);
      this.heroSprites.push({ key: h.key, sprite: sp });
    }

    this.panelContainer = this.add.container(0, 0).setDepth(20);

    // Subtle dark contrast pills behind the copyright line so text reads crisply over neon street puddles

    this.add
      .rectangle(CENTER_X, 346, 204, 14, 0x070812, 0.8)
      .setStrokeStyle(1, 0x2f3654, 0.55)
      .setDepth(10);
    this.add.bitmapText(CENTER_X, 346, FONT_SMALL, '(C) 199X GRUMP & NSP ARCADE', 8).setOrigin(0.5).setTint(0xa9b3d1).setDepth(11);

    this.refreshMainMenu();
  }

  private addGroundedShadow(x: number, y: number, w: number, h: number, depth: number): void {
    if (this.textures.exists('shadow-soft')) {
      this.add.image(x, y, 'shadow-soft').setDisplaySize(w, h).setAlpha(0.68).setDepth(depth);
    } else {
      this.add.ellipse(x, y, w * 0.85, h * 0.85, 0x05060e, 0.56).setDepth(depth);
    }
  }

  private syncRainVisibility(): void {
    for (const drop of this.rainDrops) {
      drop.rect.setVisible(true);
    }
  }

  private flexHeroesOnLaunch(): void {
    for (const h of this.heroSprites) {
      const anim = this.anims.exists(`${h.key}:victory`) ? `${h.key}:victory` : `${h.key}:jab1`;
      if (this.anims.exists(anim)) h.sprite.play(anim, true);
    }
  }

  private setMainMenuVisible(visible: boolean): void {
    this.menuBg?.setVisible(visible);
    this.menuActiveBar?.setVisible(visible);
    this.cursorSprite?.setVisible(visible);
    for (const t of this.mainTexts) t.setVisible(visible);
    for (const z of this.mainHitZones) z.setVisible(visible);
  }

  private activateMainItem(): void {
    if (isSceneTransitioning(this)) return;
    fmSynth.unlock();
    fmSynth.sfx('menu_select');
    const { id } = this.mainItems[this.cursor];
    if (id === 'continue') {
      this.flexHeroesOnLaunch();
      // Two players first show which controls are whose.
      if (readRun()?.state.twoPlayer) transitionToScene(this, 'CharacterSelectScene', { twoPlayer: true, resume: true }, 200);
      else resumeSavedRun(this);
    } else if (id === 'solo' || id === 'coop') {
      this.flexHeroesOnLaunch();
      transitionToScene(this, 'CharacterSelectScene', { twoPlayer: id === 'coop', startStageId: 'w1-1' }, 200);
    } else if (id === 'stage') {
      this.subMode = 'stage';
      this.cursor = 0;
      this.stageWorldIdx = 0;
      this.rebuildSubPanel();
    } else if (id === 'scores') {
      this.subMode = 'scores';
      this.cursor = 1; // Default highlight on BACK TO TITLE so players don't accidentally arm RESET
      this.resetScoresArmed = false;
      this.rebuildSubPanel();
    } else if (id === 'moves') {
      this.openMoves('main');
    } else if (id === 'options') {
      this.subMode = 'options';
      this.cursor = 0;
      this.rebuildSubPanel();
    }
  }

  private openMoves(from: 'main' | 'options'): void {
    this.movesFrom = from;
    this.subMode = 'controls';
    this.cursor = 0;
    this.rebuildSubPanel();
  }

  private closeMoves(): void {
    this.subMode = this.movesFrom;
    this.cursor = this.movesFrom === 'main' ? this.mainRow('moves') : MOVES_OPTION;
    this.rebuildSubPanel();
  }

  private refreshMainMenu(): void {
    this.setMainMenuVisible(this.subMode === 'main');
    this.mainTexts.forEach((txt, i) => txt.setTint(i === this.cursor ? 0xffcf44 : 0xdce2f5));
    const cy = MAIN_MENU_START_Y + this.cursor * this.menuStepY;
    this.cursorSprite.setPosition(146, cy);
    this.menuActiveBar?.setPosition(CENTER_X, cy);
  }

  private refreshSubHighlight(): void {
    for (const row of this.subRows) {
      const sel = row.index === this.cursor;
      row.text.setText(`${sel ? '>' : ' '} ${row.baseLabel}`);
      row.text.setTint(sel ? row.selectedColor : row.normalColor);
      if (row.valueText) {
        row.valueText.setTint(sel ? (row.valueSelectedColor ?? 0xffcf44) : (row.valueNormalColor ?? 0xdbe2f4));
      }
    }
  }

  private rebuildSubPanel(): void {
    this.panelContainer.removeAll(true);
    this.subRows = [];

    if (this.subMode === 'main') {
      this.resetScoresArmed = false;
      this.refreshMainMenu();
      return;
    }

    // Hide main menu chrome completely whenever any sub-panel is open (zero bleed-through!)
    this.setMainMenuVisible(false);

    if (this.subMode === 'stage') {
      const world = WORLDS[this.stageWorldIdx];
      const box = this.add.rectangle(CENTER_X, 224, 436, 196, 0x0b0d18, 0.97).setStrokeStyle(2, 0xf5b942);
      this.panelContainer.add(box);

      const headerY = 144;
      const header = this.add
        .bitmapText(CENTER_X, headerY, FONT_MED, `< W${world.index + 1}: ${world.name} >`, 12)
        .setOrigin(0.5)
        .setTint(world.themeColor);
      const prevBtn = this.add.rectangle(68, headerY, 64, 24, 0x000000, 0).setInteractive({ useHandCursor: true });
      prevBtn.on(Phaser.Input.Events.POINTER_DOWN, () => {
        this.stageWorldIdx = (this.stageWorldIdx + WORLDS.length - 1) % WORLDS.length;
        this.cursor = 0;
        fmSynth.sfx('menu_move');
        this.rebuildSubPanel();
      });
      const nextBtn = this.add.rectangle(GAME_WIDTH - 68, headerY, 64, 24, 0x000000, 0).setInteractive({ useHandCursor: true });
      nextBtn.on(Phaser.Input.Events.POINTER_DOWN, () => {
        this.stageWorldIdx = (this.stageWorldIdx + 1) % WORLDS.length;
        this.cursor = 0;
        fmSynth.sfx('menu_move');
        this.rebuildSubPanel();
      });
      this.panelContainer.add([header, prevBtn, nextBtn]);

      // World 3 has eight stages.
      const rowStartY = 171;
      const rowStepY = Math.min(26, Math.floor(128 / world.stages.length));
      world.stages.forEach((st, i) => {
        const sel = i === this.cursor;
        const rowY = rowStartY + i * rowStepY;
        const best = progressStore.getStageBest(st.id);
        const displayBadge = st.modeBadge === 'SHMUP' ? 'SKY' : st.modeBadge;
        const modeTag = displayBadge ? ` [${displayBadge}]` : '';
        const gradeTag = best ? ` [${best.bestGrade}]` : '';
        const cleanTitle = st.title.slice(0, 28 - modeTag.length).trimEnd();
        const baseLabel = `${st.stageNumber} ${cleanTitle}${modeTag}${gradeTag}`;
        const t = this.add
          .bitmapText(CENTER_X, rowY, FONT_MED, `${sel ? '>' : ' '} ${baseLabel}`, 12)
          .setOrigin(0.5)
          .setTint(sel ? 0xffcf44 : 0xdbe2f4);
        this.subRows.push({ index: i, text: t, baseLabel, normalColor: 0xdbe2f4, selectedColor: 0xffcf44 });
        const zone = this.add.rectangle(CENTER_X, rowY, 408, rowStepY, 0x000000, 0).setInteractive({ useHandCursor: true });
        zone.on(Phaser.Input.Events.POINTER_OVER, () => {
          if (this.cursor !== i) {
            this.cursor = i;
            fmSynth.sfx('menu_move');
            this.refreshSubHighlight();
          }
        });
        zone.on(Phaser.Input.Events.POINTER_DOWN, () => {
          this.cursor = i;
          this.launchSelectedStage();
        });
        this.panelContainer.add([t, zone]);
      });

      const players = this.add
        .bitmapText(CENTER_X, 308, FONT_SMALL, `${this.stageTwoPlayer ? '2 PLAYERS' : '1 PLAYER'}  ${formatPromptGlyph('special')}: CHANGE`, 8)
        .setOrigin(0.5)
        .setTint(this.stageTwoPlayer ? 0x3be07e : 0x48e0f0);
      const playersZone = this.add.rectangle(CENTER_X, 308, 260, 16, 0x000000, 0).setInteractive({ useHandCursor: true });
      playersZone.on(Phaser.Input.Events.POINTER_DOWN, () => this.toggleStagePlayers());
      this.panelContainer.add([players, playersZone]);
      return;
    }

    if (this.subMode === 'scores') {
      // Strictly inside y=116..334 (top=118, bottom=332)
      const box = this.add.rectangle(CENTER_X, 225, 436, 214, 0x0b0d18, 0.97).setStrokeStyle(2, 0xffcf44);
      this.panelContainer.add(box);
      this.panelContainer.add(
        this.add.bitmapText(CENTER_X, 130, FONT_MED, 'ARCADE HIGH SCORES', 12).setOrigin(0.5).setTint(0xffcf44)
      );
      this.panelContainer.add(
        this.add
          .bitmapText(
            CENTER_X,
            145,
            FONT_SMALL,
            `CLEARS: ${progressStore.getTotalClears()}   MAX WORLD: W${progressStore.getHighestWorld()}`,
            8
          )
          .setOrigin(0.5)
          .setTint(0x48e0f0)
      );

      this.panelContainer.add([
        this.add.bitmapText(44, 159, FONT_SMALL, 'RNK', 8).setOrigin(0, 0.5).setTint(0x9ca4c0),
        this.add.bitmapText(84, 159, FONT_SMALL, 'NAM', 8).setOrigin(0, 0.5).setTint(0x9ca4c0),
        this.add.bitmapText(134, 159, FONT_SMALL, 'HERO', 8).setOrigin(0, 0.5).setTint(0x9ca4c0),
        this.add.bitmapText(224, 159, FONT_SMALL, 'WLD', 8).setOrigin(0, 0.5).setTint(0x9ca4c0),
        this.add.bitmapText(278, 159, FONT_SMALL, 'GRD', 8).setOrigin(0.5, 0.5).setTint(0x9ca4c0),
        this.add.bitmapText(434, 159, FONT_SMALL, 'SCORE', 8).setOrigin(1, 0.5).setTint(0x9ca4c0),
        this.add.rectangle(CENTER_X, 166, 396, 1, 0x3b4466)
      ]);

      const board = progressStore.getLeaderboard();
      board.forEach((entry, idx) => {
        const rowY = 178 + idx * 17;
        const isTop = idx === 0;
        const isPlayerEntry = !entry.isDefault;
        const rowColor = isTop ? 0xffcf44 : isPlayerEntry ? 0x48e0f0 : 0xdbe2f4;
        const heroLabel = entry.heroId.toUpperCase().slice(0, 6);
        const worldLabel = `W${entry.worldReached}${entry.difficulty === 'hard' ? 'H' : ''}`;
        const scoreLabel = String(entry.score).padStart(6, '0');

        this.panelContainer.add([
          this.add.bitmapText(44, rowY, FONT_SMALL, `#${idx + 1}`, 8).setOrigin(0, 0.5).setTint(rowColor),
          this.add.bitmapText(84, rowY, FONT_SMALL, entry.initials, 8).setOrigin(0, 0.5).setTint(rowColor),
          this.add.bitmapText(134, rowY, FONT_SMALL, heroLabel, 8).setOrigin(0, 0.5).setTint(rowColor),
          this.add.bitmapText(224, rowY, FONT_SMALL, worldLabel, 8).setOrigin(0, 0.5).setTint(0xbac4df),
          this.add
            .bitmapText(278, rowY, FONT_SMALL, entry.grade, 8)
            .setOrigin(0.5, 0.5)
            .setTint(getGradeColor(entry.grade)),
          this.add.bitmapText(434, rowY, FONT_SMALL, scoreLabel, 8).setOrigin(1, 0.5).setTint(rowColor)
        ]);
      });

      this.panelContainer.add(this.add.rectangle(CENTER_X, 258, 396, 1, 0x2a3250));

      const scoreActions: Array<{ label: string; normalColor: number; selectedColor: number }> = [
        {
          label: this.resetScoresArmed ? 'CONFIRM RESET? PRESS AGAIN' : 'RESET RECORDS',
          normalColor: this.resetScoresArmed ? 0xff4c4c : 0xf97316,
          selectedColor: this.resetScoresArmed ? 0xff4c4c : 0xffcf44
        },
        {
          label: 'BACK TO TITLE',
          normalColor: 0xdbe2f4,
          selectedColor: 0xffcf44
        }
      ];

      scoreActions.forEach((act, idx) => {
        const rowY = 274 + idx * 20;
        const sel = idx === this.cursor;
        const txt = this.add
          .bitmapText(CENTER_X, rowY, FONT_MED, `${sel ? '>' : ' '} ${act.label}`, 12)
          .setOrigin(0.5)
          .setTint(sel ? act.selectedColor : act.normalColor);
        this.subRows.push({
          index: idx,
          text: txt,
          baseLabel: act.label,
          normalColor: act.normalColor,
          selectedColor: act.selectedColor
        });
        const zone = this.add.rectangle(CENTER_X, rowY, 360, 18, 0x000000, 0).setInteractive({ useHandCursor: true });
        zone.on(Phaser.Input.Events.POINTER_OVER, () => {
          if (this.cursor !== idx) {
            this.cursor = idx;
            if (idx !== 0 && this.resetScoresArmed) {
              this.resetScoresArmed = false;
              this.rebuildSubPanel();
              return;
            }
            fmSynth.sfx('menu_move');
            this.refreshSubHighlight();
          }
        });
        zone.on(Phaser.Input.Events.POINTER_DOWN, () => {
          this.cursor = idx;
          this.activateScoreAction();
        });
        this.panelContainer.add([txt, zone]);
      });

      return;
    }

    if (this.subMode === 'options') {
      // Retail ARCADE OPTIONS: clean 2-column alignment strictly inside y=116..334 (top=117, bottom=333)
      const box = this.add.rectangle(CENTER_X, 225, 436, 216, 0x0b0d18, 0.97).setStrokeStyle(2, 0x48e0f0);
      this.panelContainer.add(box);
      this.panelContainer.add(
        this.add.bitmapText(CENTER_X, 129, FONT_MED, 'ARCADE OPTIONS', 12).setOrigin(0.5).setTint(0x48e0f0)
      );

      const s = settingsStore.get();
      const vdpOn = s.vdpQuantize;
      const friendlyFire = s.friendlyFire;
      const justReset = this.time.now < this.defaultsFlashUntil;

      const rows: Array<{
        label: string;
        value: string;
        normalColor: number;
        selectedColor: number;
        valueNormalColor: number;
        valueSelectedColor: number;
      }> = [
        {
          label: 'DIFFICULTY',
          value: s.difficulty.toUpperCase(),
          normalColor: 0xdbe2f4,
          selectedColor: 0xffcf44,
          valueNormalColor: s.difficulty === 'hard' ? 0xf97316 : 0x48e0f0,
          valueSelectedColor: 0xffcf44
        },
        {
          label: 'MUSIC VOL',
          value: s.muted ? '< MUTED >' : `< ${Math.round(s.musicVol * 100)}% >`,
          normalColor: 0xdbe2f4,
          selectedColor: 0xffcf44,
          valueNormalColor: s.muted ? 0x7c86a8 : 0x48e0f0,
          valueSelectedColor: 0xffcf44
        },
        {
          label: 'SFX VOL',
          value: s.muted ? '< MUTED >' : `< ${Math.round(s.sfxVol * 100)}% >`,
          normalColor: 0xdbe2f4,
          selectedColor: 0xffcf44,
          valueNormalColor: s.muted ? 0x7c86a8 : 0x48e0f0,
          valueSelectedColor: 0xffcf44
        },
        {
          label: 'RETRO BLOOM',
          value: s.crt ? 'ON' : 'OFF',
          normalColor: 0xdbe2f4,
          selectedColor: 0xffcf44,
          valueNormalColor: s.crt ? 0x3be07e : 0x7c86a8,
          valueSelectedColor: 0xffcf44
        },
        {
          label: '9-BIT VDP',
          value: vdpOn ? 'ON' : 'OFF',
          normalColor: 0xdbe2f4,
          selectedColor: 0xffcf44,
          valueNormalColor: vdpOn ? 0x3be07e : 0x7c86a8,
          valueSelectedColor: 0xffcf44
        },
        {
          label: '2P FRIENDLY FIRE',
          value: friendlyFire ? 'ON' : 'OFF',
          normalColor: 0xdbe2f4,
          selectedColor: 0xffcf44,
          valueNormalColor: friendlyFire ? 0xf97316 : 0x7c86a8,
          valueSelectedColor: 0xffcf44
        },
        {
          label: 'SHAKE + FLASH',
          value: s.calmFx ? 'LOW' : 'FULL',
          normalColor: 0xdbe2f4,
          selectedColor: 0xffcf44,
          valueNormalColor: s.calmFx ? 0x7c86a8 : 0x3be07e,
          valueSelectedColor: 0xffcf44
        },
        {
          label: 'MOVES >',
          value: gamepadToast.isConnected() ? 'GAMEPAD' : 'KEYS',
          normalColor: 0x48e0f0,
          selectedColor: 0xffcf44,
          valueNormalColor: 0x9be2ff,
          valueSelectedColor: 0xffcf44
        },
        {
          label: 'RESET DEFAULTS',
          value: justReset ? 'RESTORED!' : 'V3.0',
          normalColor: justReset ? 0x3be07e : 0xf97316,
          selectedColor: justReset ? 0x3be07e : 0xffcf44,
          valueNormalColor: justReset ? 0x3be07e : 0x9ca4c0,
          valueSelectedColor: justReset ? 0x3be07e : 0xffcf44
        },
        {
          label: 'BACK',
          value: '',
          normalColor: 0xbac4df,
          selectedColor: 0xffcf44,
          valueNormalColor: 0xbac4df,
          valueSelectedColor: 0xffcf44
        }
      ];

      rows.forEach((row, i) => {
        const sel = i === this.cursor;
        const rowY = 146 + i * 16;
        const lbl = this.add
          .bitmapText(40, rowY, FONT_MED, `${sel ? '>' : ' '} ${row.label}`, 12)
          .setOrigin(0, 0.5)
          .setTint(sel ? row.selectedColor : row.normalColor);
        let valTxt: Phaser.GameObjects.BitmapText | undefined;
        if (row.value) {
          valTxt = this.add
            .bitmapText(440, rowY, FONT_MED, row.value, 12)
            .setOrigin(1, 0.5)
            .setTint(sel ? row.valueSelectedColor : row.valueNormalColor);
        }
        this.subRows.push({
          index: i,
          text: lbl,
          valueText: valTxt,
          baseLabel: row.label,
          normalColor: row.normalColor,
          selectedColor: row.selectedColor,
          valueNormalColor: row.valueNormalColor,
          valueSelectedColor: row.valueSelectedColor
        });
        const zone = this.add.rectangle(CENTER_X, rowY, 412, 15, 0x000000, 0).setInteractive({ useHandCursor: true });
        zone.on(Phaser.Input.Events.POINTER_OVER, () => {
          if (this.cursor !== i) {
            this.cursor = i;
            fmSynth.sfx('menu_move');
            this.refreshSubHighlight();
          }
        });
        zone.on(Phaser.Input.Events.POINTER_DOWN, (pointer: Phaser.Input.Pointer) => {
          this.cursor = i;
          const dir: 1 | -1 = (i === 1 || i === 2) && pointer.x < 404 ? -1 : 1;
          this.activateOptionItem(dir);
        });
        this.panelContainer.add(valTxt ? [lbl, valTxt, zone] : [lbl, zone]);
      });

      this.panelContainer.add(
        this.add
          .bitmapText(
            CENTER_X,
            323,
            FONT_SMALL,
            `LEFT/RIGHT: ADJUST  ${formatPromptGlyph('attack')}: TOGGLE  ${formatPromptGlyph('jump')}/ESC: BACK`,
            8
          )
          .setOrigin(0.5)
          .setTint(0x9ca4c0)
      );
      return;
    }

    // CONTROLS quick-card sub-panel (strictly inside y=116..334: top=117, bottom=333)
    const box = this.add.rectangle(CENTER_X, 225, 436, 216, 0x0b0d18, 0.97).setStrokeStyle(2, 0xf5b942);
    this.panelContainer.add(box);

    const help = controlHelp();
    this.panelContainer.add([
      this.add.bitmapText(40, 130, FONT_MED, 'MOVES', 12).setOrigin(0, 0.5).setTint(0xffcf44),
      this.add
        .bitmapText(440, 130, FONT_SMALL, help.header, 8)
        .setOrigin(1, 0.5)
        .setTint(0x48e0f0),
      this.add.rectangle(CENTER_X, 140, 404, 1, 0x3b4466)
    ]);

    help.rows.forEach(([action, keys], idx) => {
      const rowY = 152 + idx * 15;
      this.panelContainer.add([
        this.add.bitmapText(40, rowY, FONT_SMALL, action, 8).setOrigin(0, 0.5).setTint(0x9ca4c0),
        this.add.bitmapText(440, rowY, FONT_SMALL, keys, 8).setOrigin(1, 0.5).setTint(0xf4f1e6)
      ]);
    });

    this.panelContainer.add([
      this.add.rectangle(CENTER_X, 271, 404, 1, 0x2a3250),
      this.add
        .bitmapText(CENTER_X, 282, FONT_SMALL, 'WEAPONS: BLASTERS, KUNAI & BOMBS - HIT FIRES/THROWS!', 8)
        .setOrigin(0.5)
        .setTint(0x48e0f0),
      this.add
        .bitmapText(CENTER_X, 295, FONT_SMALL, help.hint, 8)
        .setOrigin(0.5)
        .setTint(0xffa4c4)
    ]);

    const backTxt = this.add
      .bitmapText(CENTER_X, 317, FONT_MED, this.movesFrom === 'main' ? '> BACK TO TITLE' : '> BACK TO OPTIONS', 12)
      .setOrigin(0.5)
      .setTint(0xffcf44);
    const backZone = this.add.rectangle(CENTER_X, 317, 260, 20, 0x000000, 0).setInteractive({ useHandCursor: true });
    backZone.on(Phaser.Input.Events.POINTER_DOWN, () => {
      fmSynth.sfx('menu_select');
      this.closeMoves();
    });
    this.panelContainer.add([backTxt, backZone]);
  }

  private toggleStagePlayers(): void {
    this.stageTwoPlayer = !this.stageTwoPlayer;
    fmSynth.sfx('menu_move');
    this.rebuildSubPanel();
  }

  private launchSelectedStage(): void {
    if (isSceneTransitioning(this)) return;
    fmSynth.unlock();
    fmSynth.sfx('menu_select');
    const startStageId = WORLDS[this.stageWorldIdx].stages[this.cursor].id;
    transitionToScene(this, 'CharacterSelectScene', { twoPlayer: this.stageTwoPlayer, startStageId }, 190);
  }

  private activateScoreAction(): void {
    if (this.cursor === 0) {
      if (!this.resetScoresArmed) {
        this.resetScoresArmed = true;
        fmSynth.sfx('menu_move');
        this.rebuildSubPanel();
      } else {
        this.resetScoresArmed = false;
        fmSynth.sfx('menu_select');
        progressStore.resetProgress();
      }
    } else {
      fmSynth.sfx('menu_select');
      this.resetScoresArmed = false;
      this.subMode = 'main';
      this.cursor = this.mainRow('scores');
      this.rebuildSubPanel();
    }
  }

  private activateOptionItem(dir: 1 | -1 = 1): void {
    const s = settingsStore.get();
    fmSynth.sfx('menu_select');
    if (this.cursor === 0) {
      settingsStore.setDifficulty(s.difficulty === 'normal' ? 'hard' : 'normal');
    } else if (this.cursor === 1) {
      const next = Math.max(0, Math.min(1, Math.round((s.musicVol + dir * 0.1) * 10) / 10));
      settingsStore.update({ musicVol: next, muted: next === 0 && s.sfxVol === 0 ? s.muted : false });
    } else if (this.cursor === 2) {
      const next = Math.max(0, Math.min(1, Math.round((s.sfxVol + dir * 0.1) * 10) / 10));
      settingsStore.update({ sfxVol: next, muted: next === 0 && s.musicVol === 0 ? s.muted : false });
    } else if (this.cursor === 3) {
      settingsStore.update({ crt: !s.crt });
    } else if (this.cursor === 4) {
      settingsStore.update({ vdpQuantize: !s.vdpQuantize });
    } else if (this.cursor === 5) {
      settingsStore.update({ friendlyFire: !s.friendlyFire });
    } else if (this.cursor === 6) {
      settingsStore.update({ calmFx: !s.calmFx });
    } else if (this.cursor === MOVES_OPTION) {
      this.openMoves('options');
    } else if (this.cursor === 8) {
      this.defaultsFlashUntil = this.time.now + 1200;
      settingsStore.resetDefaults();
      this.rebuildSubPanel();
    } else {
      this.subMode = 'main';
      this.cursor = this.mainRow('options');
      this.rebuildSubPanel();
    }
  }

  public update(_time: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    this.titleElapsedSec += dt;
    if (this.neonHorizonGlow) {
      this.neonHorizonGlow.setAlpha(0.08 + 0.08 * (0.5 + 0.5 * Math.sin(this.titleElapsedSec * 1.9)));
    }
    this.menuActiveBar?.setVisible(this.subMode === 'main');
    for (const drop of this.rainDrops) {
      const r = drop.rect;
      r.y += 310 * dt;
      r.x -= 42 * dt;
      if (r.y > GAME_HEIGHT + 12) {
        r.y = -14;
        r.x = Math.random() * (GAME_WIDTH + 30);
      }
    }

    if (isSceneTransitioning(this)) return;

    // Keys and clicks wake the sound for the whole page. A pad can only do it here.
    if (!fmSynth.audioReady && connectedPads().some((pad) => pad && padBusy(pad))) fmSynth.unlock();
    const inp = this.inputMgr.poll(0, false, this.time.now);
    const escJustDown = this.inputMgr.isEscJustDown() || Boolean(inp.justPause && !inp.justStart);
    const up = inp.moveY < 0 && !this.upHeld;
    const down = inp.moveY > 0 && !this.downHeld;
    const left = inp.moveX < 0 && !this.leftHeld;
    const right = inp.moveX > 0 && !this.rightHeld;
    this.upHeld = inp.moveY < 0;
    this.downHeld = inp.moveY > 0;
    this.leftHeld = inp.moveX < 0;
    this.rightHeld = inp.moveX > 0;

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
      if (inp.justAttack || inp.justStart) this.activateMainItem();
    } else if (this.subMode === 'stage') {
      const world = WORLDS[this.stageWorldIdx];
      if (left) {
        this.stageWorldIdx = (this.stageWorldIdx + WORLDS.length - 1) % WORLDS.length;
        this.cursor = 0;
        fmSynth.sfx('menu_move');
        this.rebuildSubPanel();
      } else if (right) {
        this.stageWorldIdx = (this.stageWorldIdx + 1) % WORLDS.length;
        this.cursor = 0;
        fmSynth.sfx('menu_move');
        this.rebuildSubPanel();
      } else if (up) {
        this.cursor = (this.cursor + world.stages.length - 1) % world.stages.length;
        fmSynth.sfx('menu_move');
        this.refreshSubHighlight();
      } else if (down) {
        this.cursor = (this.cursor + 1) % world.stages.length;
        fmSynth.sfx('menu_move');
        this.refreshSubHighlight();
      }
      if (inp.justJump || escJustDown) {
        this.subMode = 'main';
        this.cursor = this.mainRow('stage');
        this.rebuildSubPanel();
      } else if (inp.justAttack || inp.justStart) {
        this.launchSelectedStage();
      } else if (inp.justSpecial) {
        this.toggleStagePlayers();
      }
    } else if (this.subMode === 'scores') {
      if (up || down) {
        this.cursor = this.cursor === 0 ? 1 : 0;
        fmSynth.sfx('menu_move');
        if (this.cursor !== 0 && this.resetScoresArmed) {
          this.resetScoresArmed = false;
          this.rebuildSubPanel();
        } else {
          this.refreshSubHighlight();
        }
      }
      if (inp.justJump || escJustDown) {
        fmSynth.sfx('menu_move');
        this.resetScoresArmed = false;
        this.subMode = 'main';
        this.cursor = this.mainRow('scores');
        this.rebuildSubPanel();
      } else if (inp.justAttack || inp.justStart) {
        this.activateScoreAction();
      }
    } else if (this.subMode === 'options') {
      if (up) {
        this.cursor = (this.cursor + OPTIONS_COUNT - 1) % OPTIONS_COUNT;
        fmSynth.sfx('menu_move');
        this.refreshSubHighlight();
      } else if (down) {
        this.cursor = (this.cursor + 1) % OPTIONS_COUNT;
        fmSynth.sfx('menu_move');
        this.refreshSubHighlight();
      } else if (left && this.cursor < OPTIONS_COUNT - 1) {
        this.activateOptionItem(-1);
      } else if (right && this.cursor < OPTIONS_COUNT - 1) {
        this.activateOptionItem(1);
      }
      if (inp.justJump || escJustDown) {
        fmSynth.sfx('menu_move');
        this.subMode = 'main';
        this.cursor = this.mainRow('options');
        this.rebuildSubPanel();
      } else if (inp.justAttack || inp.justStart) {
        this.activateOptionItem(1);
      }
    } else if (this.subMode === 'controls') {
      if (inp.justJump || inp.justAttack || inp.justStart || escJustDown) {
        fmSynth.sfx('menu_move');
        this.closeMoves();
      }
    }
  }
}
