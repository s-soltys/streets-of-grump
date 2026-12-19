import Phaser from 'phaser';
import { CENTER_X, FONT_MED, FONT_SMALL, GAME_WIDTH, HUD_HEIGHT } from '../config/display';
import { FIGHTER_MAP } from '../data/characters';
import { featureFlags } from '../systems/FeatureFlags';
import { gamepadToast } from '../systems/GamepadToast';
import { sessionStore } from '../systems/SessionStore';
import { applyRetroCameraFilters, settingsStore } from '../systems/SettingsStore';
import type { FighterId, HudSnapshot, HudWeaponSnapshot, PlayerSessionState } from '../types/game';

export type { HudSnapshot, HudWeaponSnapshot };

// Red -> Yellow -> Green -> Purple (4th bar for Empress J.K. Scowling!)
const ENEMY_BAR_COLORS = [0xe63946, 0xffd633, 0x3be07e, 0xc084fc] as const;
const MAX_ARMOR_PIPS = 5;

const BOSS_HUD_TO_ANIM: Readonly<Record<string, string>> = {
  'hud-boss_cone': 'portrait-boss-conehead-anim',
  'hud-boss_sven': 'portrait-boss-sven-anim',
  'hud-boss_baki': 'portrait-boss-baki-anim',
  'hud-boss_yujiro': 'portrait-boss-yujiro-anim',
  'hud-jk': 'portrait-boss-jk-anim'
};

interface WeaponBadgeUi {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Rectangle;
  icon: Phaser.GameObjects.Sprite;
  label: Phaser.GameObjects.BitmapText;
  pips: Phaser.GameObjects.Rectangle[];
  lastType: string;
  lastUses: number;
  lastFlash: boolean;
}

interface BenchBarUi {
  box: Phaser.GameObjects.Rectangle;
  bar: Phaser.GameObjects.Rectangle;
  lastWidth: number;
  lastColor: number;
}

function getFallbackComboRank(hits: number): { label: string; color: number } {
  if (hits >= 16) return { label: 'GRUMP GOD!', color: 0xc084fc };
  if (hits >= 12) return { label: 'OUTRAGEOUS!', color: 0xf472b6 };
  if (hits >= 8) return { label: 'ROCKIN!', color: 0x48e0f0 };
  if (hits >= 5) return { label: 'GREAT!', color: 0x3be07e };
  return { label: 'GOOD', color: 0xffcf44 };
}

function getComboRankColor(hits: number): number {
  if (hits >= 16) return 0xc084fc;
  if (hits >= 12) return 0xf472b6;
  if (hits >= 8) return 0x48e0f0;
  if (hits >= 5) return 0x3be07e;
  return 0xffcf44;
}

export class HudScene extends Phaser.Scene {
  private p1Frame!: Phaser.GameObjects.Rectangle;
  private p1Portrait!: Phaser.GameObjects.Image;
  private p1Name!: Phaser.GameObjects.BitmapText;
  private p1Lives!: Phaser.GameObjects.BitmapText;
  private p1Score!: Phaser.GameObjects.BitmapText;
  private p1HpFill!: Phaser.GameObjects.Rectangle;
  private p1BenchBars: BenchBarUi[] = [];
  private p1SwapPip!: Phaser.GameObjects.Rectangle;
  private p1WeaponUi!: WeaponBadgeUi;

  private p2Group!: Phaser.GameObjects.Container;
  private p2Frame!: Phaser.GameObjects.Rectangle;
  private p2Portrait!: Phaser.GameObjects.Image;
  private p2Name!: Phaser.GameObjects.BitmapText;
  private p2Lives!: Phaser.GameObjects.BitmapText;
  private p2Score!: Phaser.GameObjects.BitmapText;
  private p2HpFill!: Phaser.GameObjects.Rectangle;
  private p2BenchBars: BenchBarUi[] = [];
  private p2SwapPip!: Phaser.GameObjects.Rectangle;
  private p2WeaponUi!: WeaponBadgeUi;

  private stageText!: Phaser.GameObjects.BitmapText;
  private timerText!: Phaser.GameObjects.BitmapText;
  private corvidBadge!: Phaser.GameObjects.BitmapText;

  private goContainer!: Phaser.GameObjects.Container;
  private goArrow!: Phaser.GameObjects.Sprite;

  // Cinematic Boss Warning Strip
  private bossBannerContainer!: Phaser.GameObjects.Container;
  private bossBannerBg!: Phaser.GameObjects.Rectangle;
  private bossBannerTopStripe!: Phaser.GameObjects.Rectangle;
  private bossBannerBotStripe!: Phaser.GameObjects.Rectangle;
  private bossBannerWarn!: Phaser.GameObjects.BitmapText;
  private bossBannerTitle!: Phaser.GameObjects.BitmapText;
  private bossBannerSub!: Phaser.GameObjects.BitmapText;
  private bossBannerPortBox!: Phaser.GameObjects.Rectangle;
  private bossBannerPort!: Phaser.GameObjects.Image;
  private lastBossBannerKey = '';
  private bossBannerPopTween: Phaser.Tweens.Tween | null = null;

  // Arcade Combo Counter & Rank Bar
  private comboContainer!: Phaser.GameObjects.Container;
  private comboCountText!: Phaser.GameObjects.BitmapText;
  private comboRankText!: Phaser.GameObjects.BitmapText;
  private comboBarFill!: Phaser.GameObjects.Rectangle;
  private lastComboCount = 0;
  private comboPopTween: Phaser.Tweens.Tween | null = null;

  // Enemy / Multi-Bar Boss Health + Super Armor Pips (Bottom-Left)
  private enemyContainer!: Phaser.GameObjects.Container;
  private enemyPanel!: Phaser.GameObjects.Rectangle;
  private enemyPortraitBox!: Phaser.GameObjects.Rectangle;
  private enemyPortrait!: Phaser.GameObjects.Image;
  private enemyName!: Phaser.GameObjects.BitmapText;
  private enemyHpBack!: Phaser.GameObjects.Rectangle;
  private enemyHpMid!: Phaser.GameObjects.Rectangle;
  private enemyHpTop!: Phaser.GameObjects.Rectangle;
  private enemyBarTag!: Phaser.GameObjects.BitmapText;
  private armorLabel!: Phaser.GameObjects.BitmapText;
  private armorPips: Phaser.GameObjects.Rectangle[] = [];
  private enemyHideTimer = 0;

  // Dirty-check caches for zero-churn 60fps updates
  private lastStageNum = '';
  private lastTimerStr = '';
  private lastTimerLow = false;
  private lastCorvidActive = false;
  private lastP1Name = '';
  private lastP1Lives = -1;
  private lastP1Score = -1;
  private lastP1HpW = -1;
  private lastP1HpLow = false;
  private lastP1SwapW = -1;
  private lastP1SwapReady = false;
  private lastP2Name = '';
  private lastP2Lives = -1;
  private lastP2Score = -1;
  private lastP2HpW = -1;
  private lastP2HpLow = false;
  private lastP2SwapW = -1;
  private lastP2SwapReady = false;
  private lastEnemyName = '';
  private lastEnemyHudKey = '';
  private lastEnemyHasPortrait: boolean | null = null;
  private lastEnemyBarTag = '';

  constructor() {
    super({ key: 'HudScene' });
  }

  public create(): void {
    this.p1BenchBars = [];
    this.p2BenchBars = [];
    this.armorPips = [];
    this.enemyHideTimer = 0;
    this.lastBossBannerKey = '';
    this.lastComboCount = 0;
    this.lastStageNum = '';
    this.lastTimerStr = '';
    this.lastTimerLow = false;
    this.lastCorvidActive = false;
    this.lastP1Name = '';
    this.lastP1Lives = -1;
    this.lastP1Score = -1;
    this.lastP1HpW = -1;
    this.lastP1HpLow = false;
    this.lastP1SwapW = -1;
    this.lastP1SwapReady = false;
    this.lastP2Name = '';
    this.lastP2Lives = -1;
    this.lastP2Score = -1;
    this.lastP2HpW = -1;
    this.lastP2HpLow = false;
    this.lastP2SwapW = -1;
    this.lastP2SwapReady = false;
    this.lastEnemyName = '';
    this.lastEnemyHudKey = '';
    this.lastEnemyHasPortrait = null;
    this.lastEnemyBarTag = '';

    // Overlay mode skips redundant Barrel & ColorMatrix WebGL FBO passes
    if (this.cameras?.main) applyRetroCameraFilters(this, { overlay: true });

    const unsub = settingsStore.subscribe(() => {
      if (this.cameras?.main) applyRetroCameraFilters(this, { overlay: true });
    });
    const detachToast = gamepadToast.attachToScene(this);

    // Top HUD strip (480x56, 0.88 opacity + crisp 1px lower border eliminates y=48..55 parallax bleed)
    this.add.rectangle(CENTER_X, HUD_HEIGHT / 2, GAME_WIDTH, HUD_HEIGHT, 0x05060e, 0.88);
    this.add.rectangle(CENTER_X, HUD_HEIGHT, GAME_WIDTH, 1, 0x3b4466, 0.95);

    // ---- 1P HUD (Left: x = 0..198) ----
    this.p1Frame = this.add.rectangle(26, 28, 44, 44, 0x090b16).setStrokeStyle(1, 0xf5b942);
    this.p1Portrait = this.add.image(26, 28, 'hud-danny');
    this.p1Name = this.add.bitmapText(54, 4, FONT_MED, 'DANNY', 12).setTint(0xffcf44);
    this.p1Lives = this.add.bitmapText(194, 4, FONT_MED, 'x3', 12).setOrigin(1, 0).setTint(0xffffff);
    this.p1Score = this.add.bitmapText(54, 18, FONT_SMALL, '000000', 8).setTint(0x48e0f0);
    this.add.rectangle(124, 32, 140, 9, 0x7c1118).setStrokeStyle(1, 0x0d0e1a);
    this.p1HpFill = this.add.rectangle(55, 32, 138, 7, 0xffd633).setOrigin(0, 0.5);
    this.add.bitmapText(54, 43, FONT_SMALL, 'TAG', 8).setTint(0x9ca4c0);
    this.p1SwapPip = this.add.rectangle(86, 47, 26, 5, 0x3be07e).setOrigin(0, 0.5);

    for (let i = 0; i < 2; i++) {
      const bx = 118 + i * 32;
      const box = this.add.rectangle(bx + 13, 47, 26, 5, 0x261218).setStrokeStyle(1, 0x3f4a70);
      const bar = this.add.rectangle(bx + 1, 47, 24, 3, 0x3be07e).setOrigin(0, 0.5);
      this.p1BenchBars.push({ box, bar, lastWidth: 24, lastColor: 0x3be07e });
    }

    // 1P Weapon Badge (below top HUD bar, visible only while holding a weapon)
    this.p1WeaponUi = this.buildWeaponBadge(8, 60);

    // ---- Center Stage, Timer & Corvid Awakening Badge ----
    this.stageText = this.add.bitmapText(CENTER_X, 5, FONT_SMALL, 'W1-1', 8).setOrigin(0.5, 0).setTint(0x48e0f0);
    this.timerText = this.add.bitmapText(CENTER_X, 29, FONT_SMALL, '99', 24).setOrigin(0.5).setTint(0xffcf44);
    this.corvidBadge = this.add
      .bitmapText(CENTER_X, 49, FONT_SMALL, 'CORVID', 8)
      .setOrigin(0.5)
      .setTint(0xc084fc)
      .setVisible(false);

    // ---- 2P HUD (Right mirrored: x = 282..480 — full parity with 1P!) ----
    this.p2Group = this.add.container(0, 0);
    this.p2Frame = this.add.rectangle(GAME_WIDTH - 26, 28, 44, 44, 0x090b16).setStrokeStyle(1, 0x48e0f0);
    this.p2Portrait = this.add.image(GAME_WIDTH - 26, 28, 'hud-brian');
    this.p2Name = this.add.bitmapText(GAME_WIDTH - 54, 4, FONT_MED, 'BRIAN', 12).setOrigin(1, 0).setTint(0x48e0f0);
    this.p2Lives = this.add.bitmapText(GAME_WIDTH - 194, 4, FONT_MED, 'x3', 12).setTint(0xffffff);
    this.p2Score = this.add.bitmapText(GAME_WIDTH - 54, 18, FONT_SMALL, '000000', 8).setOrigin(1, 0).setTint(0xffcf44);
    const p2HpBack = this.add.rectangle(GAME_WIDTH - 124, 32, 140, 9, 0x7c1118).setStrokeStyle(1, 0x0d0e1a);
    this.p2HpFill = this.add.rectangle(GAME_WIDTH - 193, 32, 138, 7, 0x48e0f0).setOrigin(0, 0.5);
    const p2TagLbl = this.add.bitmapText(GAME_WIDTH - 54, 43, FONT_SMALL, 'TAG', 8).setOrigin(1, 0).setTint(0x9ca4c0);
    this.p2SwapPip = this.add.rectangle(GAME_WIDTH - 112, 47, 26, 5, 0x3be07e).setOrigin(0, 0.5);

    const p2Elems: Phaser.GameObjects.GameObject[] = [
      this.p2Frame,
      this.p2Portrait,
      this.p2Name,
      this.p2Lives,
      this.p2Score,
      p2HpBack,
      this.p2HpFill,
      p2TagLbl,
      this.p2SwapPip
    ];
    for (let i = 0; i < 2; i++) {
      const bx = GAME_WIDTH - 146 - i * 32;
      const box = this.add.rectangle(bx + 13, 47, 26, 5, 0x261218).setStrokeStyle(1, 0x3f4a70);
      const bar = this.add.rectangle(bx + 1, 47, 24, 3, 0x3be07e).setOrigin(0, 0.5);
      this.p2BenchBars.push({ box, bar, lastWidth: 24, lastColor: 0x3be07e });
      p2Elems.push(box, bar);
    }
    this.p2Group.add(p2Elems);
    this.p2Group.setVisible(sessionStore.state.twoPlayer);

    this.p2WeaponUi = this.buildWeaponBadge(GAME_WIDTH - 166, 60);

    // ---- Flashing GO >>> Arrow with Contrast Pill & Rightward Nudge (y=98, clear of P2 weapon badge) ----
    this.goContainer = this.add.container(430, 98).setVisible(false);
    const goPill = this.add.rectangle(0, 0, 62, 26, 0x070914, 0.72).setStrokeStyle(1, 0xffcf44, 0.8);
    this.goArrow = this.add.sprite(0, 0, 'go-arrow', 0);
    if (this.anims.exists('go-arrow:flash')) this.goArrow.play('go-arrow:flash');
    this.goContainer.add([goPill, this.goArrow]);
    this.tweens.add({
      targets: this.goContainer,
      x: 440,
      duration: 360,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });

    // ---- Cinematic Slanted/Letterboxed Arcade Boss Warning Strip (y=90..134) ----
    this.bossBannerContainer = this.add.container(CENTER_X, 112).setVisible(false);
    this.bossBannerBg = this.add.rectangle(0, 0, GAME_WIDTH, 44, 0x16050c, 0.9);
    this.bossBannerTopStripe = this.add.rectangle(0, -21, GAME_WIDTH, 2, 0xef4444, 0.95);
    this.bossBannerBotStripe = this.add.rectangle(0, 21, GAME_WIDTH, 2, 0xffcf44, 0.95);
    this.bossBannerPortBox = this.add
      .rectangle(-164, 0, 40, 40, 0x0b0816)
      .setStrokeStyle(2, 0xffcf44)
      .setVisible(false);
    this.bossBannerPort = this.add.image(-164, 0, 'hud-boss_cone').setDisplaySize(38, 38).setVisible(false);
    this.bossBannerWarn = this.add
      .bitmapText(0, -15, FONT_SMALL, 'WARNING!', 8)
      .setOrigin(0.5)
      .setTint(0xff4c4c);
    this.bossBannerTitle = this.add
      .bitmapText(0, 0, FONT_MED, '', 12)
      .setOrigin(0.5)
      .setTint(0xffcf44);
    this.bossBannerSub = this.add
      .bitmapText(0, 14, FONT_SMALL, '', 8)
      .setOrigin(0.5)
      .setTint(0x9be2ff);
    this.bossBannerContainer.add([
      this.bossBannerBg,
      this.bossBannerTopStripe,
      this.bossBannerBotStripe,
      this.bossBannerPortBox,
      this.bossBannerPort,
      this.bossBannerWarn,
      this.bossBannerTitle,
      this.bossBannerSub
    ]);

    // ---- Arcade Combo Counter, Tiered Rank Callout & Draining Bar ----
    this.comboContainer = this.add.container(GAME_WIDTH - 12, 134).setVisible(false);
    const comboBg = this.add.rectangle(-46, 2, 96, 30, 0x070914, 0.78).setStrokeStyle(1, 0x454e72);
    this.comboCountText = this.add.bitmapText(-4, -9, FONT_MED, '', 12).setOrigin(1, 0.5).setTint(0xffcf44);
    this.comboRankText = this.add.bitmapText(-4, 4, FONT_SMALL, '', 8).setOrigin(1, 0.5).setTint(0x48e0f0);
    const comboBarBack = this.add.rectangle(-88, 12, 84, 4, 0x1a1e34).setOrigin(0, 0.5);
    this.comboBarFill = this.add.rectangle(-88, 12, 84, 4, 0xffcf44).setOrigin(0, 0.5);
    this.comboContainer.add([comboBg, this.comboCountText, this.comboRankText, comboBarBack, this.comboBarFill]);

    // ---- Enemy / Multi-Bar Boss Health + Super Armor Pips (Bottom-Left) ----
    this.enemyContainer = this.add.container(0, 0);
    this.enemyPanel = this.add.rectangle(142, 333, 268, 44, 0x070812, 0.88).setStrokeStyle(1, 0x47527c);
    this.enemyPortraitBox = this.add.rectangle(28, 333, 40, 40, 0x101324).setStrokeStyle(1, 0xf97316);
    this.enemyPortrait = this.add.image(28, 333, 'hud-boss_cone');
    this.enemyName = this.add.bitmapText(54, 315, FONT_MED, 'ENEMY', 12).setTint(0xffb454);
    this.enemyHpBack = this.add
      .rectangle(54, 336, 212, 10, 0x261014)
      .setOrigin(0, 0.5)
      .setStrokeStyle(1, 0x0a0a12);
    this.enemyHpMid = this.add.rectangle(54, 336, 212, 8, 0xe63946).setOrigin(0, 0.5);
    this.enemyHpTop = this.add.rectangle(54, 336, 212, 8, 0x3be07e).setOrigin(0, 0.5);
    this.enemyBarTag = this.add.bitmapText(268, 317, FONT_SMALL, '', 8).setOrigin(1, 0).setTint(0xffcf44);
    this.armorLabel = this.add
      .bitmapText(54, 345, FONT_SMALL, 'ARMOR', 8)
      .setOrigin(0, 0)
      .setTint(0xffcf44)
      .setVisible(false);

    const enemyElems: Phaser.GameObjects.GameObject[] = [
      this.enemyPanel,
      this.enemyPortraitBox,
      this.enemyPortrait,
      this.enemyName,
      this.enemyHpBack,
      this.enemyHpMid,
      this.enemyHpTop,
      this.enemyBarTag,
      this.armorLabel
    ];
    for (let i = 0; i < MAX_ARMOR_PIPS; i++) {
      const pip = this.add
        .rectangle(108 + i * 16, 348, 13, 5, 0xffcf44)
        .setOrigin(0, 0.5)
        .setStrokeStyle(1, 0x101324)
        .setVisible(false);
      this.armorPips.push(pip);
      enemyElems.push(pip);
    }
    this.enemyContainer.add(enemyElems);
    this.enemyContainer.setVisible(false);

    const stageScene = this.scene.get('StageScene');
    const onHud = (snap: HudSnapshot) => this.applySnapshot(snap);
    stageScene?.events?.on('hud:update', onHud);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsub();
      detachToast();
      stageScene?.events?.off('hud:update', onHud);
      this.bossBannerPopTween?.stop();
      this.bossBannerPopTween = null;
      this.comboPopTween?.stop();
      this.comboPopTween = null;
    });
  }

  private buildWeaponBadge(leftX: number, topY: number): WeaponBadgeUi {
    const w = 158;
    const h = 26;
    const container = this.add.container(leftX, topY);
    const bg = this.add.rectangle(w / 2, h / 2, w, h, 0x080a16, 0.86).setStrokeStyle(1, 0x48e0f0);
    const iconBox = this.add.rectangle(15, h / 2, 24, 22, 0x101428).setStrokeStyle(1, 0x3a4468);
    const icon = this.add.sprite(15, h / 2, 'items', 5).setScale(0.6);
    const label = this.add.bitmapText(32, 3, FONT_SMALL, '', 8).setTint(0xf4f1e6);
    const pips: Phaser.GameObjects.Rectangle[] = [];
    for (let i = 0; i < 10; i++) {
      const pip = this.add.rectangle(34 + i * 7, 19, 5, 6, 0x3be07e).setVisible(false);
      pips.push(pip);
    }
    container.add([bg, iconBox, icon, label, ...pips]);
    container.setVisible(false);
    return { container, bg, icon, label, pips, lastType: '', lastUses: -1, lastFlash: false };
  }

  private updateWeaponBadge(ui: WeaponBadgeUi, weapon: HudWeaponSnapshot | null | undefined): void {
    if (!weapon || weapon.uses <= 0) {
      if (ui.container.visible) {
        ui.container.setVisible(false);
        ui.lastType = '';
        ui.lastUses = -1;
      }
      return;
    }
    if (!ui.container.visible) ui.container.setVisible(true);

    const low = weapon.uses <= 2;
    const flashOn = low && Math.floor(this.time.now / 83) % 2 === 0;
    if (ui.lastType === weapon.type && ui.lastUses === weapon.uses && ui.lastFlash === flashOn) {
      return;
    }
    ui.lastType = weapon.type;
    ui.lastUses = weapon.uses;
    ui.lastFlash = flashOn;

    ui.icon.setFrame(weapon.itemFrame);
    ui.label.setText(weapon.label.slice(0, 14));

    const activeColor = low ? (flashOn ? 0xff4444 : 0xffcf44) : weapon.slashColor;
    ui.bg.setStrokeStyle(1, low && flashOn ? 0xff4444 : weapon.slashColor);

    const maxPips = Math.min(10, Math.max(1, weapon.maxUses));
    for (let i = 0; i < ui.pips.length; i++) {
      const pip = ui.pips[i];
      if (i < maxPips) {
        pip.setVisible(true);
        pip.setFillStyle(i < weapon.uses ? activeColor : 0x22283d);
      } else {
        pip.setVisible(false);
      }
    }
  }

  private updateHeroPortrait(
    img: Phaser.GameObjects.Image,
    fighterId: FighterId,
    hudKey: string,
    mood: 0 | 1 | 2,
    comboCount: number
  ): void {
    const animKey = `portrait-${fighterId}-anim`;
    if (featureFlags.isEnabled('animatedPortraits') && this.textures.exists(animKey)) {
      let frame: number = mood;
      if (frame === 0) {
        if (comboCount >= 4) frame = 2;
        else if (Math.floor(this.time.now / 140) % 24 === 0) frame = 1; // periodic natural blink
      }
      if (img.texture.key !== animKey || Number(img.frame.name) !== frame) {
        img.setTexture(animKey, frame);
        img.setDisplaySize(40, 40);
      }
    } else if (img.texture.key !== hudKey) {
      img.setTexture(hudKey);
      img.setDisplaySize(36, 36);
    }
  }

  private updateBenchBars(player: PlayerSessionState, bars: BenchBarUi[]): void {
    let slot = 0;
    for (let i = 0; i < player.team.length && slot < bars.length; i++) {
      const m = player.team[i];
      if (m.id === player.activeFighter) continue;
      const ui = bars[slot++];
      const pct = m.ko ? 0 : Math.max(0, Math.min(1, m.hp / Math.max(1, m.maxHp)));
      const w = Math.round(24 * pct);
      const col = m.ko ? 0x444444 : FIGHTER_MAP[m.id].accentColor;
      if (ui.lastWidth !== w) {
        ui.bar.width = w;
        ui.lastWidth = w;
      }
      if (ui.lastColor !== col) {
        ui.bar.setFillStyle(col);
        ui.lastColor = col;
      }
    }
  }

  private updateBossPortrait(
    img: Phaser.GameObjects.Image,
    hudKey: string,
    frame: 0 | 1 | 2,
    animSize = 38,
    staticSize = 36
  ): void {
    const animKey = BOSS_HUD_TO_ANIM[hudKey];
    if (featureFlags.isEnabled('animatedPortraits') && animKey && this.textures.exists(animKey)) {
      if (img.texture.key !== animKey || Number(img.frame.name) !== frame) {
        img.setTexture(animKey, frame);
        img.setDisplaySize(animSize, animSize);
      }
    } else if (this.textures.exists(hudKey) && img.texture.key !== hudKey) {
      img.setTexture(hudKey);
      img.setDisplaySize(staticSize, staticSize);
    }
  }

  private hasBossOrEnemyPortrait(hudKey: string | undefined): boolean {
    if (!hudKey) return false;
    const animKey = BOSS_HUD_TO_ANIM[hudKey];
    return this.textures.exists(hudKey) || Boolean(animKey && this.textures.exists(animKey));
  }

  private updateBossBanner(snap: HudSnapshot): void {
    if (!snap.bossBanner) {
      if (this.bossBannerContainer.visible) {
        this.bossBannerContainer.setVisible(false);
        this.lastBossBannerKey = '';
      }
      return;
    }

    const hasPort = this.hasBossOrEnemyPortrait(snap.bossHudKey);
    const key = `${snap.bossBanner}|${snap.bossTagline ?? ''}|${snap.bossHudKey ?? ''}`;
    if (key !== this.lastBossBannerKey) {
      this.lastBossBannerKey = key;
      this.bossBannerContainer.setVisible(true);

      this.bossBannerPortBox.setVisible(hasPort);
      this.bossBannerPort.setVisible(hasPort);

      const textShiftX = hasPort ? 16 : 0;
      const hasSub = Boolean(snap.bossTagline);
      const cleanedTitle = snap.bossBanner.replace(/^WARNING!?\s*/i, '').trim() || snap.bossBanner;
      this.bossBannerWarn.setX(textShiftX);
      this.bossBannerTitle.setPosition(textShiftX, hasSub ? -1 : 4).setText(cleanedTitle.slice(0, 26));
      this.bossBannerSub.setPosition(textShiftX, 14).setText((snap.bossTagline ?? '').slice(0, 38)).setVisible(hasSub);

      this.bossBannerPopTween?.stop();
      this.bossBannerContainer.setScale(1, 0.15).setAlpha(0.2);
      this.bossBannerPopTween = this.tweens.add({
        targets: this.bossBannerContainer,
        scaleY: 1,
        alpha: 1,
        duration: 180,
        ease: 'Back.easeOut'
      });
    }

    const pulse = Math.floor(this.time.now / 120) % 2 === 0;
    if (hasPort && snap.bossHudKey) {
      // Dramatic battle roar (f2) on Boss Warning Strip with subtle beat contrast
      this.updateBossPortrait(this.bossBannerPort, snap.bossHudKey, 2, 38, 36);
      this.bossBannerPortBox.setStrokeStyle(2, pulse ? 0xef4444 : 0xffcf44);
    }

    this.bossBannerWarn.setTint(pulse ? 0xff4c4c : 0xffcf44);
    this.bossBannerTopStripe.setFillStyle(pulse ? 0xef4444 : 0xffcf44, 0.95);
    this.bossBannerBotStripe.setFillStyle(pulse ? 0xffcf44 : 0xef4444, 0.95);
  }

  private updateComboDisplay(snap: HudSnapshot): void {
    if (snap.comboCount >= 2 && snap.comboTimerMs > 0) {
      if (!this.comboContainer.visible) this.comboContainer.setVisible(true);

      if (snap.comboCount !== this.lastComboCount) {
        this.lastComboCount = snap.comboCount;
        const fallback = getFallbackComboRank(snap.comboCount);
        const rankLabel = snap.comboRankLabel || fallback.label;
        const color = getComboRankColor(snap.comboCount);

        this.comboCountText.setText(`${snap.comboCount} HITS`).setTint(color);
        this.comboRankText.setText(rankLabel.slice(0, 14)).setTint(0xf4f1e6);
        this.comboBarFill.setFillStyle(color);

        this.comboPopTween?.stop();
        this.comboContainer.setScale(1.18);
        this.comboPopTween = this.tweens.add({
          targets: this.comboContainer,
          scale: 1,
          duration: 110,
          ease: 'Quad.easeOut'
        });
      }

      const ratio = Math.max(
        0,
        Math.min(1, snap.comboTimerRatio !== undefined ? snap.comboTimerRatio : snap.comboTimerMs / 2400)
      );
      this.comboBarFill.width = Math.round(84 * ratio);
    } else if (this.comboContainer.visible) {
      this.comboContainer.setVisible(false);
      this.lastComboCount = 0;
    }
  }

  private applySnapshot(snap: HudSnapshot): void {
    const p1 = sessionStore.state.players[0];
    const p1Def = FIGHTER_MAP[p1.activeFighter];
    const p1Mem = sessionStore.getMember(0, p1.activeFighter);
    const corvidActive = sessionStore.hasPhase('corvid_awakening');

    if (corvidActive !== this.lastCorvidActive) {
      this.lastCorvidActive = corvidActive;
      this.p1Frame.setStrokeStyle(corvidActive ? 2 : 1, corvidActive ? 0xc084fc : 0xf5b942);
      this.p2Frame.setStrokeStyle(corvidActive ? 2 : 1, corvidActive ? 0xc084fc : 0x48e0f0);
      this.corvidBadge.setVisible(corvidActive);
    }
    if (corvidActive) {
      this.corvidBadge.setTint(Math.floor(this.time.now / 260) % 2 === 0 ? 0xc084fc : 0xfacc15);
    }

    // ---- 1P Updates (dirty-checked) ----
    this.updateHeroPortrait(this.p1Portrait, p1.activeFighter, p1Def.hudKey, snap.p1PortraitMood ?? 0, snap.comboCount);
    if (this.lastP1Name !== p1Def.shortName) {
      this.lastP1Name = p1Def.shortName;
      this.p1Name.setText(p1Def.shortName);
    }
    if (this.lastP1Lives !== p1.lives) {
      this.lastP1Lives = p1.lives;
      this.p1Lives.setText(`x${p1.lives}`);
    }
    if (this.lastP1Score !== p1.score) {
      this.lastP1Score = p1.score;
      this.p1Score.setText(String(p1.score).padStart(6, '0'));
    }
    const p1Pct = Math.max(0, Math.min(1, p1Mem.hp / Math.max(1, p1Mem.maxHp)));
    const p1HpW = Math.round(138 * p1Pct);
    const p1Low = p1Pct <= 0.3;
    if (this.lastP1HpW !== p1HpW) {
      this.lastP1HpW = p1HpW;
      this.p1HpFill.width = p1HpW;
    }
    if (this.lastP1HpLow !== p1Low) {
      this.lastP1HpLow = p1Low;
      this.p1HpFill.setFillStyle(p1Low ? 0xff4444 : 0xffd633);
    }
    const p1SwapW = Math.round(26 * snap.p1SwapReady);
    const p1Ready = snap.p1SwapReady >= 1;
    if (this.lastP1SwapW !== p1SwapW) {
      this.lastP1SwapW = p1SwapW;
      this.p1SwapPip.width = p1SwapW;
    }
    if (this.lastP1SwapReady !== p1Ready) {
      this.lastP1SwapReady = p1Ready;
      this.p1SwapPip.setFillStyle(p1Ready ? 0x3be07e : 0xf59e0b);
    }
    this.updateBenchBars(p1, this.p1BenchBars);
    this.updateWeaponBadge(this.p1WeaponUi, snap.p1Weapon);

    // ---- 2P Updates (dirty-checked, full parity) ----
    const p2 = sessionStore.state.players[1];
    if (this.p2Group.visible !== p2.active) this.p2Group.setVisible(p2.active);
    if (p2.active) {
      const p2Def = FIGHTER_MAP[p2.activeFighter];
      const p2Mem = sessionStore.getMember(1, p2.activeFighter);
      this.updateHeroPortrait(this.p2Portrait, p2.activeFighter, p2Def.hudKey, snap.p2PortraitMood ?? 0, snap.comboCount);
      if (this.lastP2Name !== p2Def.shortName) {
        this.lastP2Name = p2Def.shortName;
        this.p2Name.setText(p2Def.shortName);
      }
      if (this.lastP2Lives !== p2.lives) {
        this.lastP2Lives = p2.lives;
        this.p2Lives.setText(`x${p2.lives}`);
      }
      if (this.lastP2Score !== p2.score) {
        this.lastP2Score = p2.score;
        this.p2Score.setText(String(p2.score).padStart(6, '0'));
      }
      const p2Pct = Math.max(0, Math.min(1, p2Mem.hp / Math.max(1, p2Mem.maxHp)));
      const p2HpW = Math.round(138 * p2Pct);
      const p2Low = p2Pct <= 0.3;
      if (this.lastP2HpW !== p2HpW) {
        this.lastP2HpW = p2HpW;
        this.p2HpFill.width = p2HpW;
      }
      if (this.lastP2HpLow !== p2Low) {
        this.lastP2HpLow = p2Low;
        this.p2HpFill.setFillStyle(p2Low ? 0xff4444 : 0x48e0f0);
      }
      const p2SwapW = Math.round(26 * snap.p2SwapReady);
      const p2Ready = snap.p2SwapReady >= 1;
      if (this.lastP2SwapW !== p2SwapW) {
        this.lastP2SwapW = p2SwapW;
        this.p2SwapPip.width = p2SwapW;
      }
      if (this.lastP2SwapReady !== p2Ready) {
        this.lastP2SwapReady = p2Ready;
        this.p2SwapPip.setFillStyle(p2Ready ? 0x3be07e : 0xf59e0b);
      }
      this.updateBenchBars(p2, this.p2BenchBars);
      this.updateWeaponBadge(this.p2WeaponUi, snap.p2Weapon);
    } else if (this.p2WeaponUi.container.visible) {
      this.p2WeaponUi.container.setVisible(false);
    }

    // ---- Center Stage, Timer & GO >>> ----
    if (this.lastStageNum !== snap.stageNumber) {
      this.lastStageNum = snap.stageNumber;
      this.stageText.setText(snap.stageNumber);
    }
    const timerStr = String(Math.max(0, Math.floor(snap.timeLeft))).padStart(2, '0');
    if (this.lastTimerStr !== timerStr) {
      this.lastTimerStr = timerStr;
      this.timerText.setText(timerStr);
    }
    const timerLow = snap.timeLeft <= 15;
    if (this.lastTimerLow !== timerLow) {
      this.lastTimerLow = timerLow;
      this.timerText.setTint(timerLow ? 0xff4c4c : 0xffcf44);
    }
    if (this.goContainer.visible !== snap.showGo) {
      this.goContainer.setVisible(snap.showGo);
    }

    this.updateBossBanner(snap);
    this.updateComboDisplay(snap);

    // ---- Enemy / Multi-Bar Boss Health + Super Armor Pips ----
    if (snap.lastEnemy && snap.lastEnemy.hp > 0) {
      if (!this.enemyContainer.visible) this.enemyContainer.setVisible(true);
      this.enemyHideTimer = 2600;

      const trimmedName = snap.lastEnemy.name.slice(0, 14);
      if (this.lastEnemyName !== trimmedName) {
        this.lastEnemyName = trimmedName;
        this.enemyName.setText(trimmedName);
      }

      const hasPortrait = this.hasBossOrEnemyPortrait(snap.lastEnemy.hudKey);
      if (this.lastEnemyHasPortrait !== hasPortrait) {
        this.lastEnemyHasPortrait = hasPortrait;
        this.enemyPortraitBox.setVisible(hasPortrait);
        this.enemyPortrait.setVisible(hasPortrait);
        const leftX = hasPortrait ? 54 : 18;
        const barW = hasPortrait ? 212 : 228;
        const panelW = hasPortrait ? 268 : 248;
        this.enemyName.x = leftX;
        this.enemyHpBack.setPosition(leftX, 336);
        this.enemyHpBack.setSize(barW, 10);
        this.enemyHpMid.setPosition(leftX, 336);
        this.enemyHpTop.setPosition(leftX, 336);
        this.enemyPanel.setSize(panelW, 44);
        this.enemyPanel.x = hasPortrait ? 142 : 132;
        this.enemyBarTag.x = leftX + barW;
        this.armorLabel.x = leftX;
        for (let i = 0; i < this.armorPips.length; i++) {
          this.armorPips[i].x = leftX + 54 + i * 16;
        }
      }
      if (hasPortrait && snap.lastEnemy.hudKey) {
        const enemyHpRatio = snap.lastEnemy.hp / Math.max(1, snap.lastEnemy.maxHp);
        const isBossRoar = enemyHpRatio < 0.4 || Boolean(snap.lastEnemy.armorActive);
        const portraitFrame: 0 | 2 = isBossRoar ? 2 : 0;
        this.lastEnemyHudKey = snap.lastEnemy.hudKey;
        this.updateBossPortrait(this.enemyPortrait, snap.lastEnemy.hudKey, portraitFrame, 38, 36);
        this.enemyPortraitBox.setStrokeStyle(1, isBossRoar ? 0xef4444 : 0xf97316);
      }

      const barW = hasPortrait ? 212 : 228;
      const bars = snap.lastEnemy.bars;
      const maxBarHp = snap.lastEnemy.maxHp / bars;
      const barIdx = Math.min(bars - 1, Math.floor((snap.lastEnemy.hp - 0.01) / maxBarHp));
      const inBar = snap.lastEnemy.hp - barIdx * maxBarHp;
      const frac = Math.max(0, Math.min(1, inBar / Math.max(1, maxBarHp)));

      this.enemyHpMid.setFillStyle(barIdx > 0 ? ENEMY_BAR_COLORS[Math.min(3, barIdx - 1)] : 0x261014);
      this.enemyHpMid.width = barIdx > 0 ? barW : 0;
      this.enemyHpTop.setFillStyle(ENEMY_BAR_COLORS[Math.min(3, barIdx)]);
      this.enemyHpTop.width = Math.round(barW * frac);

      const barTag = bars > 1 ? `x${barIdx + 1}` : '';
      if (this.lastEnemyBarTag !== barTag) {
        this.lastEnemyBarTag = barTag;
        this.enemyBarTag.setText(barTag);
      }

      // Boss Super Armor Pip Bar (visible when maxSuperArmor > 0)
      const maxArmor = Math.min(MAX_ARMOR_PIPS, Math.max(0, Math.round(snap.lastEnemy.maxSuperArmor ?? 0)));
      const curArmor = Math.max(0, Math.round(snap.lastEnemy.superArmor ?? 0));
      const armorActive = Boolean(snap.lastEnemy.armorActive);
      const showArmor = maxArmor > 0;
      this.armorLabel.setVisible(showArmor);
      if (showArmor) {
        const pulseGlow = armorActive && Math.floor(this.time.now / 110) % 2 === 0;
        this.armorLabel.setTint(curArmor > 0 ? (pulseGlow ? 0xffffff : 0xffcf44) : 0x6b7280);
        for (let i = 0; i < this.armorPips.length; i++) {
          const pip = this.armorPips[i];
          if (i < maxArmor) {
            pip.setVisible(true);
            const filled = i < curArmor;
            pip.setFillStyle(filled ? (pulseGlow ? 0xffffff : armorActive ? 0x48e0f0 : 0xffcf44) : 0x1d2236);
          } else {
            pip.setVisible(false);
          }
        }
      } else {
        for (let i = 0; i < this.armorPips.length; i++) {
          this.armorPips[i].setVisible(false);
        }
      }
    } else if (this.enemyHideTimer > 0) {
      this.enemyHideTimer -= 16;
      if (this.enemyHideTimer <= 0) this.enemyContainer.setVisible(false);
    }
  }
}
