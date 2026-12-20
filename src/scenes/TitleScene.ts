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
import { FEATURE_FLAG_CATALOG, featureFlags } from '../systems/FeatureFlags';
import { formatPromptGlyph, gamepadToast } from '../systems/GamepadToast';
import { InputManager } from '../systems/InputManager';
import { progressStore, type ArcadeGrade } from '../systems/ProgressStore';
import {
  applyRetroCameraFilters,
  isSceneTransitioning,
  playStageWipeIn,
  settingsStore,
  transitionToScene
} from '../systems/SettingsStore';

type SubMode = 'main' | 'stage' | 'scores' | 'options' | 'flags';

const FLAGS_VISIBLE_ROWS = 6;
const MAIN_MENU_START_Y = 160;
const MAIN_MENU_STEP_Y = 26;

interface RainDropNode {
  rect: Phaser.GameObjects.Rectangle;
  isPrimary: boolean;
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
  private flagScroll = 0;
  private stageWorldIdx = 0;
  private resetScoresArmed = false;
  private mainItems = ['1P GAME', '2P CO-OP', 'STAGE SELECT', 'HIGH SCORES', 'OPTIONS & FLAGS'];
  private mainTexts: Phaser.GameObjects.BitmapText[] = [];
  private panelContainer!: Phaser.GameObjects.Container;
  private hiScoreText!: Phaser.GameObjects.BitmapText;
  private promptText!: Phaser.GameObjects.BitmapText;
  private rainDrops: RainDropNode[] = [];
  private heroSprites: Array<{ key: string; sprite: Phaser.GameObjects.Sprite }> = [];
  private cursorSprite!: Phaser.GameObjects.BitmapText;
  private upHeld = false;
  private downHeld = false;
  private leftHeld = false;
  private rightHeld = false;

  constructor() {
    super({ key: 'TitleScene' });
  }

  private getHiScoreLabel(): string {
    return `HI-SCORE ${String(progressStore.getTopScore()).padStart(6, '0')}`;
  }

  private getStartPromptLabel(): string {
    return gamepadToast.isConnected()
      ? `PRESS ${formatPromptGlyph('attack')} OR ${formatPromptGlyph('pause')}`
      : 'CLICK OR PRESS ENTER';
  }

  public create(): void {
    this.inputMgr = new InputManager(this);
    this.subMode = 'main';
    this.cursor = 0;
    this.flagScroll = 0;
    this.stageWorldIdx = 0;
    this.resetScoresArmed = false;
    this.mainTexts = [];
    this.rainDrops = [];
    this.heroSprites = [];

    if (this.cameras?.main) {
      applyRetroCameraFilters(this, this.cameras.main);
      playStageWipeIn(this, this.cameras.main, 240);
    }
    fmSynth.playTrack('title');

    const onSync = () => {
      if (this.cameras?.main) applyRetroCameraFilters(this, this.cameras.main);
      this.syncRainVisibility();
      if (this.subMode === 'options' || this.subMode === 'flags') this.rebuildSubPanel();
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
      if (this.promptText?.active) {
        this.promptText.setText(this.getStartPromptLabel());
      }
      if (this.subMode !== 'main') {
        this.rebuildSubPanel();
      }
    };

    const unsubSettings = settingsStore.subscribe(onSync);
    const unsubFlags = featureFlags.subscribe(onSync);
    const unsubProgress = progressStore.subscribe(onProgress);
    const unsubPad = gamepadToast.subscribe(onPadChange);
    const detachToast = gamepadToast.attachToScene(this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsubSettings();
      unsubFlags();
      unsubProgress();
      unsubPad();
      detachToast();
    });

    this.add.image(CENTER_X, CENTER_Y, 'title-bg').setDisplaySize(GAME_WIDTH, GAME_HEIGHT).setDepth(0);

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
    this.add.rectangle(CENTER_X, 11, 186, 14, 0x070812, 0.78).setStrokeStyle(1, 0x454e72).setDepth(10);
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
    const subBanner = this.add.rectangle(CENTER_X, 82, 286, 24, 0x0c0a18, 0.9).setDepth(10);
    subBanner.setStrokeStyle(1, 0xf5b942);
    this.add.bitmapText(CENTER_X, 82, FONT_MED, 'RAGE OF THE REALMS', 12).setOrigin(0.5).setTint(0x48e0f0).setDepth(11);
    this.add.bitmapText(CENTER_X, 106, FONT_SMALL, `${GAME_VERSION_LABEL} - ${WORLDS.length} WORLDS - ${ALL_STAGES.length} STAGES`, 8).setOrigin(0.5).setTint(0xffa4c4).setDepth(11);

    this.tweens.add({ targets: titleMain, y: 40, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    const menuBg = this.add.rectangle(CENTER_X, 212, 246, 144, 0x0a0b14, 0.88).setDepth(10);
    menuBg.setStrokeStyle(2, 0x454e72);
    this.cursorSprite = this.add.bitmapText(130, MAIN_MENU_START_Y, FONT_MED, '>', 12).setOrigin(0.5).setTint(0xffcf44).setDepth(12);

    for (let i = 0; i < this.mainItems.length; i++) {
      const y = MAIN_MENU_START_Y + i * MAIN_MENU_STEP_Y;
      const t = this.add.bitmapText(CENTER_X, y, FONT_MED, this.mainItems[i], 12).setOrigin(0.5).setDepth(12);
      const hitZone = this.add.rectangle(CENTER_X, y, 226, 22, 0x000000, 0).setDepth(13).setInteractive({ useHandCursor: true });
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
    }

    // All 3 heroes framing the cabinet menu with soft grounded shadows!
    const footOriginY = HERO_SHEET.footAnchorY / HERO_SHEET.frameHeight;
    const trio: Array<{ key: string; x: number; y: number; flipX: boolean; depth: number; scale: number }> = [
      { key: 'hero-danny', x: 52, y: 298, flipX: false, depth: 8, scale: 1 },
      { key: 'hero-brian', x: 96, y: 316, flipX: false, depth: 9, scale: 0.94 },
      { key: 'hero-arin', x: GAME_WIDTH - 56, y: 304, flipX: true, depth: 9, scale: 1 }
    ];
    for (const h of trio) {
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
    this.promptText = this.add
      .bitmapText(CENTER_X, 312, FONT_MED, this.getStartPromptLabel(), 12)
      .setOrigin(0.5)
      .setTint(0xffdd66)
      .setDepth(12);
    this.tweens.add({ targets: this.promptText, alpha: 0.28, duration: 460, yoyo: true, repeat: -1 });
    this.add.bitmapText(CENTER_X, 342, FONT_SMALL, '(C) 199X GRUMP & NSP ARCADE', 8).setOrigin(0.5).setTint(0x9ca4c0).setDepth(11);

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
    const showAtmo = featureFlags.isEnabled('enhancedAtmosphere');
    const piPerf = featureFlags.isEnabled('piPerformanceMode');
    for (const drop of this.rainDrops) {
      drop.rect.setVisible(showAtmo && (!piPerf || drop.isPrimary));
    }
  }

  private flexHeroesOnLaunch(): void {
    for (const h of this.heroSprites) {
      const anim = this.anims.exists(`${h.key}:victory`) ? `${h.key}:victory` : `${h.key}:jab1`;
      if (this.anims.exists(anim)) h.sprite.play(anim, true);
    }
  }

  private activateMainItem(): void {
    if (isSceneTransitioning(this)) return;
    fmSynth.unlock();
    fmSynth.sfx('menu_select');
    if (this.cursor === 0) {
      this.flexHeroesOnLaunch();
      transitionToScene(this, 'CharacterSelectScene', { twoPlayer: false, startStageId: 'w1-1' }, 200);
    } else if (this.cursor === 1) {
      this.flexHeroesOnLaunch();
      transitionToScene(this, 'CharacterSelectScene', { twoPlayer: true, startStageId: 'w1-1' }, 200);
    } else if (this.cursor === 2) {
      this.subMode = 'stage';
      this.cursor = 0;
      this.stageWorldIdx = 0;
      this.rebuildSubPanel();
    } else if (this.cursor === 3) {
      this.subMode = 'scores';
      this.cursor = 1; // Default highlight on BACK TO TITLE so players don't accidentally arm RESET
      this.resetScoresArmed = false;
      this.rebuildSubPanel();
    } else if (this.cursor === 4) {
      this.subMode = 'options';
      this.cursor = 0;
      this.rebuildSubPanel();
    }
  }

  private subRows: Array<{
    index: number;
    text: Phaser.GameObjects.BitmapText;
    baseLabel: string;
    normalColor: number;
    selectedColor: number;
  }> = [];
  private flagScrollText: Phaser.GameObjects.BitmapText | null = null;
  private flagDescText: Phaser.GameObjects.BitmapText | null = null;

  private refreshMainMenu(): void {
    this.mainTexts.forEach((txt, i) => txt.setTint(i === this.cursor ? 0xffcf44 : 0xdce2f5));
    this.cursorSprite.setVisible(this.subMode === 'main');
    this.cursorSprite.setPosition(130, MAIN_MENU_START_Y + this.cursor * MAIN_MENU_STEP_Y);
  }

  private getFlagDesc(cursorIdx: number): string {
    const activeMeta = cursorIdx < FEATURE_FLAG_CATALOG.length ? FEATURE_FLAG_CATALOG[cursorIdx] : null;
    if (activeMeta) return activeMeta.description.toUpperCase();
    return cursorIdx === FEATURE_FLAG_CATALOG.length
      ? `RESET ALL ${FEATURE_FLAG_CATALOG.length} FLAGS TO V2.0 MODERN-RETRO DEFAULTS.`
      : 'RETURN TO ARCADE OPTIONS.';
  }

  private refreshSubHighlight(): void {
    for (const row of this.subRows) {
      const sel = row.index === this.cursor;
      row.text.setText(`${sel ? '>' : ' '} ${row.baseLabel}`);
      row.text.setTint(sel ? row.selectedColor : row.normalColor);
    }
    if (this.subMode === 'flags') {
      const totalRows = FEATURE_FLAG_CATALOG.length + 2;
      if (this.flagScrollText) {
        const scrollHint = `${this.flagScroll > 0 ? '^ ' : '  '}${this.cursor + 1}/${totalRows}${
          this.flagScroll + FLAGS_VISIBLE_ROWS < totalRows ? ' v' : '  '
        }`;
        this.flagScrollText.setText(scrollHint);
      }
      if (this.flagDescText) {
        this.flagDescText.setText(this.getFlagDesc(this.cursor));
      }
    }
  }

  private rebuildSubPanel(): void {
    this.panelContainer.removeAll(true);
    this.subRows = [];
    this.flagScrollText = null;
    this.flagDescText = null;
    this.promptText?.setVisible(this.subMode === 'main');
    if (this.subMode === 'main') {
      this.resetScoresArmed = false;
      this.refreshMainMenu();
      return;
    }

    this.cursorSprite.setVisible(false);

    if (this.subMode === 'stage') {
      const world = WORLDS[this.stageWorldIdx];
      const compact = world.stages.length > 3;
      const boxH = compact ? 174 : 164;
      const boxY = compact ? 222 : 220;
      const box = this.add.rectangle(CENTER_X, boxY, 424, boxH, 0x0b0d18, 0.96).setStrokeStyle(2, 0xf5b942);
      this.panelContainer.add(box);
      const headerY = compact ? 154 : 158;
      const header = this.add
        .bitmapText(CENTER_X, headerY, FONT_MED, `< W${world.index + 1}: ${world.name} >`, 12)
        .setOrigin(0.5)
        .setTint(world.themeColor);
      const prevBtn = this.add.rectangle(72, headerY, 56, 24, 0x000000, 0).setInteractive({ useHandCursor: true });
      prevBtn.on(Phaser.Input.Events.POINTER_DOWN, () => {
        this.stageWorldIdx = (this.stageWorldIdx + WORLDS.length - 1) % WORLDS.length;
        this.cursor = 0;
        fmSynth.sfx('menu_move');
        this.rebuildSubPanel();
      });
      const nextBtn = this.add.rectangle(GAME_WIDTH - 72, headerY, 56, 24, 0x000000, 0).setInteractive({ useHandCursor: true });
      nextBtn.on(Phaser.Input.Events.POINTER_DOWN, () => {
        this.stageWorldIdx = (this.stageWorldIdx + 1) % WORLDS.length;
        this.cursor = 0;
        fmSynth.sfx('menu_move');
        this.rebuildSubPanel();
      });
      this.panelContainer.add([header, prevBtn, nextBtn]);

      const rowStartY = compact ? 184 : 194;
      const rowStepY = compact ? 22 : 27;
      world.stages.forEach((st, i) => {
        const sel = i === this.cursor;
        const rowY = rowStartY + i * rowStepY;
        const best = progressStore.getStageBest(st.id);
        const modeTag = st.modeBadge ? ` [${st.modeBadge}]` : '';
        const gradeTag = best ? ` [${best.bestGrade}]` : '';
        const maxTitleLen = modeTag ? 13 : 19;
        const baseLabel = `${st.stageNumber} ${st.title.slice(0, maxTitleLen)}${modeTag}${gradeTag}`;
        const t = this.add
          .bitmapText(CENTER_X, rowY, FONT_MED, `${sel ? '>' : ' '} ${baseLabel}`, 12)
          .setOrigin(0.5)
          .setTint(sel ? 0xffcf44 : 0xdbe2f4);
        this.subRows.push({ index: i, text: t, baseLabel, normalColor: 0xdbe2f4, selectedColor: 0xffcf44 });
        const zone = this.add.rectangle(CENTER_X, rowY, 392, compact ? 19 : 22, 0x000000, 0).setInteractive({ useHandCursor: true });
        zone.on(Phaser.Input.Events.POINTER_OVER, () => {
          if (this.cursor !== i) {
            this.cursor = i;
            fmSynth.sfx('menu_move');
            this.refreshSubHighlight();
          }
        });
        zone.on(Phaser.Input.Events.POINTER_DOWN, () => {
          if (isSceneTransitioning(this)) return;
          fmSynth.sfx('menu_select');
          transitionToScene(this, 'CharacterSelectScene', { twoPlayer: false, startStageId: st.id }, 190);
        });
        this.panelContainer.add([t, zone]);
      });

      this.panelContainer.add(
        this.add
          .bitmapText(
            CENTER_X,
            compact ? 292 : 286,
            FONT_SMALL,
            `LEFT/RIGHT: WORLD  ${formatPromptGlyph('attack')}: START  ${formatPromptGlyph('pause')}: BACK`,
            8
          )
          .setOrigin(0.5)
          .setTint(0x9ca4c0)
      );
      return;
    }

    if (this.subMode === 'scores') {
      const box = this.add.rectangle(CENTER_X, 224, 436, 228, 0x0b0d18, 0.97).setStrokeStyle(2, 0xffcf44);
      this.panelContainer.add(box);
      this.panelContainer.add(
        this.add.bitmapText(CENTER_X, 125, FONT_MED, 'ARCADE HIGH SCORES', 12).setOrigin(0.5).setTint(0xffcf44)
      );
      this.panelContainer.add(
        this.add
          .bitmapText(
            CENTER_X,
            142,
            FONT_SMALL,
            `CLEARS: ${progressStore.getTotalClears()}   MAX WORLD: W${progressStore.getHighestWorld()}`,
            8
          )
          .setOrigin(0.5)
          .setTint(0x48e0f0)
      );

      // Column headers
      this.panelContainer.add([
        this.add.bitmapText(44, 158, FONT_SMALL, 'RNK', 8).setOrigin(0, 0.5).setTint(0x9ca4c0),
        this.add.bitmapText(84, 158, FONT_SMALL, 'NAM', 8).setOrigin(0, 0.5).setTint(0x9ca4c0),
        this.add.bitmapText(134, 158, FONT_SMALL, 'HERO', 8).setOrigin(0, 0.5).setTint(0x9ca4c0),
        this.add.bitmapText(224, 158, FONT_SMALL, 'WLD', 8).setOrigin(0, 0.5).setTint(0x9ca4c0),
        this.add.bitmapText(278, 158, FONT_SMALL, 'GRD', 8).setOrigin(0.5, 0.5).setTint(0x9ca4c0),
        this.add.bitmapText(434, 158, FONT_SMALL, 'SCORE', 8).setOrigin(1, 0.5).setTint(0x9ca4c0),
        this.add.rectangle(CENTER_X, 166, 396, 1, 0x3b4466)
      ]);

      const board = progressStore.getLeaderboard();
      board.forEach((entry, idx) => {
        const rowY = 180 + idx * 19;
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

      this.panelContainer.add(this.add.rectangle(CENTER_X, 274, 396, 1, 0x2a3250));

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
        const rowY = 290 + idx * 20;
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

      this.panelContainer.add(
        this.add
          .bitmapText(
            CENTER_X,
            328,
            FONT_SMALL,
            `${formatPromptGlyph('attack')}: SELECT  ${formatPromptGlyph('jump')}/${formatPromptGlyph('pause')}: BACK`,
            8
          )
          .setOrigin(0.5)
          .setTint(0x9ca4c0)
      );
      return;
    }

    if (this.subMode === 'options') {
      const box = this.add.rectangle(CENTER_X, 220, 404, 212, 0x0b0d18, 0.97).setStrokeStyle(2, 0x48e0f0);
      this.panelContainer.add(box);
      const s = settingsStore.get();
      const modernAudio = featureFlags.isEnabled('modernAudioMix');
      const vdpOn = s.vdpQuantize || !featureFlags.isEnabled('modernColorDepth');
      const rows = [
        `DIFFICULTY: ${s.difficulty.toUpperCase()}`,
        `AUDIO MIX : ${modernAudio ? 'MODERN' : 'CLASSIC 16B'}`,
        `CRT LINES : ${s.crt ? 'ON' : 'OFF'}`,
        `9-BIT VDP : ${vdpOn ? 'ON' : 'OFF'}`,
        `AUDIO     : ${s.muted ? 'MUTED' : 'ON'}`,
        'FEATURE FLAGS >',
        'BACK'
      ];
      this.panelContainer.add(this.add.bitmapText(CENTER_X, 134, FONT_MED, 'ARCADE OPTIONS', 12).setOrigin(0.5).setTint(0x48e0f0));
      rows.forEach((baseLabel, i) => {
        const sel = i === this.cursor;
        const rowY = 162 + i * 21;
        const normalColor = i === 5 ? 0xc084fc : 0xdbe2f4;
        const text = this.add
          .bitmapText(CENTER_X, rowY, FONT_MED, `${sel ? '>' : ' '} ${baseLabel}`, 12)
          .setOrigin(0.5)
          .setTint(sel ? 0xffcf44 : normalColor);
        this.subRows.push({ index: i, text, baseLabel, normalColor, selectedColor: 0xffcf44 });
        const zone = this.add.rectangle(CENTER_X, rowY, 360, 18, 0x000000, 0).setInteractive({ useHandCursor: true });
        zone.on(Phaser.Input.Events.POINTER_OVER, () => {
          if (this.cursor !== i) {
            this.cursor = i;
            fmSynth.sfx('menu_move');
            this.refreshSubHighlight();
          }
        });
        zone.on(Phaser.Input.Events.POINTER_DOWN, () => {
          this.cursor = i;
          this.activateOptionItem();
        });
        this.panelContainer.add([text, zone]);
      });
      this.panelContainer.add(
        this.add
          .bitmapText(
            CENTER_X,
            314,
            FONT_SMALL,
            `${formatPromptGlyph('attack')}/CLICK: TOGGLE  ${formatPromptGlyph('pause')}: BACK`,
            8
          )
          .setOrigin(0.5)
          .setTint(0x9ca4c0)
      );
      return;
    }

    // FEATURE FLAGS sub-panel
    const totalRows = FEATURE_FLAG_CATALOG.length + 2;
    if (this.cursor < this.flagScroll) this.flagScroll = this.cursor;
    if (this.cursor >= this.flagScroll + FLAGS_VISIBLE_ROWS) {
      this.flagScroll = this.cursor - FLAGS_VISIBLE_ROWS + 1;
    }
    this.flagScroll = Math.max(0, Math.min(totalRows - FLAGS_VISIBLE_ROWS, this.flagScroll));

    const box = this.add.rectangle(CENTER_X, 224, 444, 240, 0x0b0d18, 0.97).setStrokeStyle(2, 0xc084fc);
    this.panelContainer.add(box);
    this.panelContainer.add(this.add.bitmapText(CENTER_X, 122, FONT_MED, 'FEATURE FLAGS', 12).setOrigin(0.5).setTint(0xc084fc));
    const scrollHint = `${this.flagScroll > 0 ? '^ ' : '  '}${this.cursor + 1}/${totalRows}${
      this.flagScroll + FLAGS_VISIBLE_ROWS < totalRows ? ' v' : '  '
    }`;
    this.flagScrollText = this.add.bitmapText(446, 122, FONT_SMALL, scrollHint, 8).setOrigin(1, 0.5).setTint(0x9ca4c0);
    this.panelContainer.add(this.flagScrollText);

    for (let slot = 0; slot < FLAGS_VISIBLE_ROWS; slot++) {
      const idx = this.flagScroll + slot;
      if (idx >= totalRows) break;
      const rowY = 148 + slot * 22;
      const sel = idx === this.cursor;

      if (idx < FEATURE_FLAG_CATALOG.length) {
        const meta = FEATURE_FLAG_CATALOG[idx];
        const enabled = featureFlags.isEnabled(meta.key);
        const exp = meta.experimental ? ' [EXP]' : '';
        const baseLabel = `${meta.label}${exp}`;
        const lbl = this.add
          .bitmapText(36, rowY, FONT_MED, `${sel ? '>' : ' '} ${baseLabel}`, 12)
          .setOrigin(0, 0.5)
          .setTint(sel ? 0xffcf44 : 0xdbe2f4);
        this.subRows.push({ index: idx, text: lbl, baseLabel, normalColor: 0xdbe2f4, selectedColor: 0xffcf44 });
        const st = this.add
          .bitmapText(444, rowY, FONT_MED, enabled ? '[ON]' : '[OFF]', 12)
          .setOrigin(1, 0.5)
          .setTint(enabled ? 0x3be07e : 0x7c86a8);
        const zone = this.add.rectangle(CENTER_X, rowY, 414, 19, 0x000000, 0).setInteractive({ useHandCursor: true });
        zone.on(Phaser.Input.Events.POINTER_OVER, () => {
          if (this.cursor !== idx) {
            this.cursor = idx;
            fmSynth.sfx('menu_move');
            this.refreshSubHighlight();
          }
        });
        zone.on(Phaser.Input.Events.POINTER_DOWN, () => {
          this.cursor = idx;
          this.activateFlagItem();
        });
        this.panelContainer.add([lbl, st, zone]);
      } else {
        const isReset = idx === FEATURE_FLAG_CATALOG.length;
        const baseLabel = isReset ? 'RESET DEFAULTS' : 'BACK TO OPTIONS';
        const selectedColor = isReset ? 0xf97316 : 0xffcf44;
        const lbl = this.add
          .bitmapText(CENTER_X, rowY, FONT_MED, `${sel ? '>' : ' '} ${baseLabel}`, 12)
          .setOrigin(0.5)
          .setTint(sel ? selectedColor : 0xbac4df);
        this.subRows.push({ index: idx, text: lbl, baseLabel, normalColor: 0xbac4df, selectedColor });
        const zone = this.add.rectangle(CENTER_X, rowY, 400, 19, 0x000000, 0).setInteractive({ useHandCursor: true });
        zone.on(Phaser.Input.Events.POINTER_OVER, () => {
          if (this.cursor !== idx) {
            this.cursor = idx;
            fmSynth.sfx('menu_move');
            this.refreshSubHighlight();
          }
        });
        zone.on(Phaser.Input.Events.POINTER_DOWN, () => {
          this.cursor = idx;
          this.activateFlagItem();
        });
        this.panelContainer.add([lbl, zone]);
      }
    }

    this.flagDescText = this.add.bitmapText(40, 289, FONT_SMALL, this.getFlagDesc(this.cursor), 8).setMaxWidth(400).setTint(0x9be2ff);
    this.panelContainer.add([
      this.add.rectangle(CENTER_X, 300, 416, 32, 0x070812, 0.92).setStrokeStyle(1, 0x3b4466),
      this.flagDescText,
      this.add
        .bitmapText(
          CENTER_X,
          330,
          FONT_SMALL,
          `UP/DOWN: BROWSE  ${formatPromptGlyph('attack')}: TOGGLE  ${formatPromptGlyph('pause')}: BACK`,
          8
        )
        .setOrigin(0.5)
        .setTint(0x9ca4c0)
    ]);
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
      this.cursor = 3;
      this.rebuildSubPanel();
    }
  }

  private activateOptionItem(): void {
    const s = settingsStore.get();
    fmSynth.sfx('menu_select');
    if (this.cursor === 0) settingsStore.setDifficulty(s.difficulty === 'normal' ? 'hard' : 'normal');
    else if (this.cursor === 1) featureFlags.toggle('modernAudioMix');
    else if (this.cursor === 2) settingsStore.update({ crt: !s.crt });
    else if (this.cursor === 3) settingsStore.update({ vdpQuantize: !s.vdpQuantize });
    else if (this.cursor === 4) settingsStore.update({ muted: !s.muted });
    else if (this.cursor === 5) {
      this.subMode = 'flags';
      this.cursor = 0;
      this.flagScroll = 0;
      this.rebuildSubPanel();
    } else {
      this.subMode = 'main';
      this.cursor = 4;
      this.rebuildSubPanel();
    }
  }

  private activateFlagItem(): void {
    fmSynth.sfx('menu_select');
    if (this.cursor < FEATURE_FLAG_CATALOG.length) {
      featureFlags.toggle(FEATURE_FLAG_CATALOG[this.cursor].key);
    } else if (this.cursor === FEATURE_FLAG_CATALOG.length) {
      featureFlags.resetAll();
      this.rebuildSubPanel();
    } else {
      this.subMode = 'options';
      this.cursor = 5;
      this.rebuildSubPanel();
    }
  }

  public update(_time: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    const showAtmo = featureFlags.isEnabled('enhancedAtmosphere');
    const piPerf = featureFlags.isEnabled('piPerformanceMode');
    if (showAtmo) {
      for (const drop of this.rainDrops) {
        if (piPerf && !drop.isPrimary) continue;
        const r = drop.rect;
        r.y += 310 * dt;
        r.x -= 42 * dt;
        if (r.y > GAME_HEIGHT + 12) {
          r.y = -14;
          r.x = Math.random() * (GAME_WIDTH + 30);
        }
      }
    }

    if (isSceneTransitioning(this)) return;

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
      if (inp.justJump || this.inputMgr.isEscJustDown()) {
        this.subMode = 'main';
        this.cursor = 2;
        this.rebuildSubPanel();
      } else if (inp.justAttack || inp.justStart) {
        fmSynth.sfx('menu_select');
        transitionToScene(
          this,
          'CharacterSelectScene',
          { twoPlayer: false, startStageId: world.stages[this.cursor].id },
          190
        );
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
      if (inp.justJump || this.inputMgr.isEscJustDown()) {
        fmSynth.sfx('menu_move');
        this.resetScoresArmed = false;
        this.subMode = 'main';
        this.cursor = 3;
        this.rebuildSubPanel();
      } else if (inp.justAttack || inp.justStart) {
        this.activateScoreAction();
      }
    } else if (this.subMode === 'options') {
      const count = 7;
      if (up) {
        this.cursor = (this.cursor + count - 1) % count;
        fmSynth.sfx('menu_move');
        this.refreshSubHighlight();
      } else if (down) {
        this.cursor = (this.cursor + 1) % count;
        fmSynth.sfx('menu_move');
        this.refreshSubHighlight();
      }
      if (inp.justJump || this.inputMgr.isEscJustDown()) {
        this.subMode = 'main';
        this.cursor = 4;
        this.rebuildSubPanel();
      } else if (inp.justAttack || inp.justStart || ((left || right) && this.cursor < 5)) {
        this.activateOptionItem();
      }
    } else if (this.subMode === 'flags') {
      const total = FEATURE_FLAG_CATALOG.length + 2;
      if (up) {
        this.cursor = (this.cursor + total - 1) % total;
        fmSynth.sfx('menu_move');
        if (this.cursor < this.flagScroll || this.cursor >= this.flagScroll + FLAGS_VISIBLE_ROWS) {
          this.rebuildSubPanel();
        } else {
          this.refreshSubHighlight();
        }
      } else if (down) {
        this.cursor = (this.cursor + 1) % total;
        fmSynth.sfx('menu_move');
        if (this.cursor < this.flagScroll || this.cursor >= this.flagScroll + FLAGS_VISIBLE_ROWS) {
          this.rebuildSubPanel();
        } else {
          this.refreshSubHighlight();
        }
      } else if ((left || right) && this.cursor < FEATURE_FLAG_CATALOG.length) {
        this.activateFlagItem();
      }
      if (inp.justJump || this.inputMgr.isEscJustDown()) {
        this.subMode = 'options';
        this.cursor = 5;
        this.rebuildSubPanel();
      } else if (inp.justAttack || inp.justStart) {
        this.activateFlagItem();
      }
    }
  }
}
