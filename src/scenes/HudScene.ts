import Phaser from 'phaser';
import { CENTER_X, FONT_MED, FONT_SMALL, GAME_WIDTH, HUD_HEIGHT } from '../config/display';
import { FIGHTER_MAP } from '../data/characters';
import { BanterOverlay } from '../systems/BanterOverlay';
import { featureFlags } from '../systems/FeatureFlags';
import { gamepadToast } from '../systems/GamepadToast';
import { sessionStore } from '../systems/SessionStore';
import { applyRetroCameraFilters, settingsStore } from '../systems/SettingsStore';
import type {
  FighterId,
  HudBanterPayload,
  HudInitData,
  HudRaceSnapshot,
  HudSnapshot,
  HudWeaponSnapshot,
  PlayerSessionState,
  StageMode,
  StageSceneKey
} from '../types/game';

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
  private sourceSceneKey: StageSceneKey = 'StageScene';
  private stageMode: StageMode = 'brawler';
  private banterOverlay: BanterOverlay | null = null;

  private p1Frame!: Phaser.GameObjects.Rectangle;
  private p1Portrait!: Phaser.GameObjects.Image;
  private p1Name!: Phaser.GameObjects.BitmapText;
  private p1Lives!: Phaser.GameObjects.BitmapText;
  private p1Score!: Phaser.GameObjects.BitmapText;
  private p1HpFill!: Phaser.GameObjects.Rectangle;
  private p1SuperBack!: Phaser.GameObjects.Rectangle;
  private p1SuperFill!: Phaser.GameObjects.Rectangle;
  private p1SuperNotch!: Phaser.GameObjects.Rectangle;
  private p1SuperStar!: Phaser.GameObjects.BitmapText;
  private p1BenchBars: BenchBarUi[] = [];
  private p1SwapPip!: Phaser.GameObjects.Rectangle;
  private p1AssistLbl!: Phaser.GameObjects.BitmapText;
  private p1AssistBox!: Phaser.GameObjects.Rectangle;
  private p1AssistPip!: Phaser.GameObjects.Rectangle;
  private p1WeaponUi!: WeaponBadgeUi;

  private p2Group!: Phaser.GameObjects.Container;
  private p2Frame!: Phaser.GameObjects.Rectangle;
  private p2Portrait!: Phaser.GameObjects.Image;
  private p2Name!: Phaser.GameObjects.BitmapText;
  private p2Lives!: Phaser.GameObjects.BitmapText;
  private p2Score!: Phaser.GameObjects.BitmapText;
  private p2HpFill!: Phaser.GameObjects.Rectangle;
  private p2SuperBack!: Phaser.GameObjects.Rectangle;
  private p2SuperFill!: Phaser.GameObjects.Rectangle;
  private p2SuperNotch!: Phaser.GameObjects.Rectangle;
  private p2SuperStar!: Phaser.GameObjects.BitmapText;
  private p2BenchBars: BenchBarUi[] = [];
  private p2SwapPip!: Phaser.GameObjects.Rectangle;
  private p2AssistLbl!: Phaser.GameObjects.BitmapText;
  private p2AssistBox!: Phaser.GameObjects.Rectangle;
  private p2AssistPip!: Phaser.GameObjects.Rectangle;
  private p2WeaponUi!: WeaponBadgeUi;

  // Lightweight Horizontal/Vertical Race Telemetry Strip (visible only when snap.raceHud is present)
  private raceContainer!: Phaser.GameObjects.Container;
  private raceProgFill!: Phaser.GameObjects.Rectangle;
  private raceRingsText!: Phaser.GameObjects.BitmapText;
  private raceSpeedText!: Phaser.GameObjects.BitmapText;
  private raceP1TurboFill!: Phaser.GameObjects.Rectangle;
  private raceP2TurboGroup!: Phaser.GameObjects.Container;
  private raceP2TurboFill!: Phaser.GameObjects.Rectangle;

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
  private lastBossPulse: boolean | null = null;
  private bossBannerPopTween: Phaser.Tweens.Tween | null = null;

  // Arcade Combo Counter & Rank Bar
  private comboContainer!: Phaser.GameObjects.Container;
  private comboCountText!: Phaser.GameObjects.BitmapText;
  private comboRankText!: Phaser.GameObjects.BitmapText;
  private comboBarFill!: Phaser.GameObjects.Rectangle;
  private lastComboCount = 0;
  private lastComboBarW = -1;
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
  private lastSnapTimeMs = 0;

  // Dirty-check caches for zero-churn 60fps updates
  private lastStageNum = '';
  private lastTimerStr = '';
  private lastTimerLow = false;
  private lastCorvidActive = false;
  private lastCorvidTint = -1;
  private lastP1Name = '';
  private lastP1Lives = -1;
  private lastP1Score = -1;
  private lastP1HpW = -1;
  private lastP1HpLow = false;
  private lastP1SwapW = -1;
  private lastP1SwapReady = false;
  private lastP1AssistW = -1;
  private lastP1SuperW = -1;
  private lastP1SuperColor = -1;
  private lastP1SuperFull: boolean | null = null;
  private lastP2Name = '';
  private lastP2Lives = -1;
  private lastP2Score = -1;
  private lastP2HpW = -1;
  private lastP2HpLow = false;
  private lastP2SwapW = -1;
  private lastP2SwapReady = false;
  private lastP2AssistW = -1;
  private lastP2SuperW = -1;
  private lastP2SuperColor = -1;
  private lastP2SuperFull: boolean | null = null;
  private lastEnemyName = '';
  private lastEnemyHudKey = '';
  private lastEnemyHasPortrait: boolean | null = null;
  private lastEnemyRoar: boolean | null = null;
  private lastEnemyBarTag = '';
  private lastEnemyMidColor = -1;
  private lastEnemyMidW = -1;
  private lastEnemyTopColor = -1;
  private lastEnemyTopW = -1;
  private lastArmorVisible: boolean | null = null;
  private lastArmorLabelTint = -1;
  private lastArmorPipColors: number[] = [];
  private lastArmorPipVisible: boolean[] = [];
  private lastRaceProgW = -1;
  private lastRaceBossPhase: boolean | null = null;
  private lastRaceRings = -1;
  private lastRaceSpeed = -1;
  private lastRaceP1TurboW = -1;
  private lastRaceP1TurboColor = -1;
  private lastRaceP2TurboW = -1;
  private lastRaceP2TurboColor = -1;

  constructor() {
    super({ key: 'HudScene' });
  }

  public init(data?: HudInitData): void {
    this.sourceSceneKey = data?.sourceSceneKey ?? 'StageScene';
    this.stageMode = data?.mode ?? 'brawler';
  }

  public create(): void {
    this.p1BenchBars = [];
    this.p2BenchBars = [];
    this.armorPips = [];
    this.enemyHideTimer = 0;
    this.lastSnapTimeMs = this.time.now;
    this.lastBossBannerKey = '';
    this.lastBossPulse = null;
    this.lastComboCount = 0;
    this.lastComboBarW = -1;
    this.lastStageNum = '';
    this.lastTimerStr = '';
    this.lastTimerLow = false;
    this.lastCorvidActive = false;
    this.lastCorvidTint = -1;
    this.lastP1Name = '';
    this.lastP1Lives = -1;
    this.lastP1Score = -1;
    this.lastP1HpW = -1;
    this.lastP1HpLow = false;
    this.lastP1SwapW = -1;
    this.lastP1SwapReady = false;
    this.lastP1AssistW = -1;
    this.lastP1SuperW = -1;
    this.lastP1SuperColor = -1;
    this.lastP1SuperFull = null;
    this.lastP2Name = '';
    this.lastP2Lives = -1;
    this.lastP2Score = -1;
    this.lastP2HpW = -1;
    this.lastP2HpLow = false;
    this.lastP2SwapW = -1;
    this.lastP2SwapReady = false;
    this.lastP2AssistW = -1;
    this.lastP2SuperW = -1;
    this.lastP2SuperColor = -1;
    this.lastP2SuperFull = null;
    this.lastEnemyName = '';
    this.lastEnemyHudKey = '';
    this.lastEnemyHasPortrait = null;
    this.lastEnemyRoar = null;
    this.lastEnemyBarTag = '';
    this.lastEnemyMidColor = -1;
    this.lastEnemyMidW = -1;
    this.lastEnemyTopColor = -1;
    this.lastEnemyTopW = -1;
    this.lastArmorVisible = null;
    this.lastArmorLabelTint = -1;
    this.lastArmorPipColors = new Array<number>(MAX_ARMOR_PIPS).fill(-1);
    this.lastArmorPipVisible = new Array<boolean>(MAX_ARMOR_PIPS).fill(false);
    this.lastRaceProgW = -1;
    this.lastRaceBossPhase = null;
    this.lastRaceRings = -1;
    this.lastRaceSpeed = -1;
    this.lastRaceP1TurboW = -1;
    this.lastRaceP1TurboColor = -1;
    this.lastRaceP2TurboW = -1;
    this.lastRaceP2TurboColor = -1;

    // Overlay mode skips redundant Barrel & ColorMatrix WebGL FBO passes
    if (this.cameras?.main) applyRetroCameraFilters(this, { overlay: true });

    const unsub = settingsStore.subscribe(() => {
      if (this.cameras?.main) applyRetroCameraFilters(this, { overlay: true });
    });
    const unsubFlags = featureFlags.subscribe(() => this.syncOptionalMetersVisibility());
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

    // Optional v2.0 Star Super Meter (y=39.5, nestled cleanly between HP bar & TAG row!)
    this.p1SuperBack = this.add.rectangle(124, 39.5, 140, 3, 0x161b30).setVisible(false);
    this.p1SuperFill = this.add.rectangle(55, 39.5, 138, 3, 0x48e0f0).setOrigin(0, 0.5).setVisible(false);
    // 75% gold notch visible when Corvid Awakening reduces Star Special cost to 75
    this.p1SuperNotch = this.add.rectangle(Math.round(55 + 138 * 0.75), 39.5, 2, 5, 0xfacc15).setVisible(false);
    this.p1SuperStar = this.add.bitmapText(196, 39.5, FONT_SMALL, '*', 8).setOrigin(0, 0.5).setTint(0xffcf44).setVisible(false);

    // Bottom micro-row: TAG + SwapPip + 2 Bench Bars + AST Assist Pip (fits strictly x=54..196)
    this.add.bitmapText(54, 44, FONT_SMALL, 'TAG', 8).setTint(0x9ca4c0);
    this.p1SwapPip = this.add.rectangle(80, 48, 22, 5, 0x3be07e).setOrigin(0, 0.5);

    for (let i = 0; i < 2; i++) {
      const bx = 108 + i * 28;
      const box = this.add.rectangle(bx + 12, 48, 24, 5, 0x261218).setStrokeStyle(1, 0x3f4a70);
      const bar = this.add.rectangle(bx + 1, 48, 22, 3, 0x3be07e).setOrigin(0, 0.5);
      this.p1BenchBars.push({ box, bar, lastWidth: 22, lastColor: 0x3be07e });
    }
    this.p1AssistLbl = this.add.bitmapText(166, 44, FONT_SMALL, 'A', 8).setTint(0x9ca4c0);
    this.p1AssistBox = this.add.rectangle(185, 48, 20, 5, 0x161a2e).setStrokeStyle(1, 0x3f4a70);
    this.p1AssistPip = this.add.rectangle(176, 48, 18, 3, 0x48e0f0).setOrigin(0, 0.5);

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

    this.p2SuperBack = this.add.rectangle(GAME_WIDTH - 124, 39.5, 140, 3, 0x161b30).setVisible(false);
    this.p2SuperFill = this.add.rectangle(GAME_WIDTH - 193, 39.5, 138, 3, 0x48e0f0).setOrigin(0, 0.5).setVisible(false);
    this.p2SuperNotch = this.add
      .rectangle(Math.round(GAME_WIDTH - 193 + 138 * 0.75), 39.5, 2, 5, 0xfacc15)
      .setVisible(false);
    this.p2SuperStar = this.add.bitmapText(GAME_WIDTH - 198, 39.5, FONT_SMALL, '*', 8).setOrigin(1, 0.5).setTint(0xffcf44).setVisible(false);

    const p2TagLbl = this.add.bitmapText(GAME_WIDTH - 54, 44, FONT_SMALL, 'TAG', 8).setOrigin(1, 0).setTint(0x9ca4c0);
    this.p2SwapPip = this.add.rectangle(GAME_WIDTH - 102, 48, 22, 5, 0x3be07e).setOrigin(0, 0.5);
    this.p2AssistLbl = this.add.bitmapText(GAME_WIDTH - 166, 44, FONT_SMALL, 'A', 8).setOrigin(1, 0).setTint(0x9ca4c0);
    this.p2AssistBox = this.add.rectangle(GAME_WIDTH - 185, 48, 20, 5, 0x161a2e).setStrokeStyle(1, 0x3f4a70);
    this.p2AssistPip = this.add.rectangle(GAME_WIDTH - 194, 48, 18, 3, 0x48e0f0).setOrigin(0, 0.5);

    const p2Elems: Phaser.GameObjects.GameObject[] = [
      this.p2Frame,
      this.p2Portrait,
      this.p2Name,
      this.p2Lives,
      this.p2Score,
      p2HpBack,
      this.p2HpFill,
      this.p2SuperBack,
      this.p2SuperFill,
      this.p2SuperNotch,
      this.p2SuperStar,
      p2TagLbl,
      this.p2SwapPip,
      this.p2AssistLbl,
      this.p2AssistBox,
      this.p2AssistPip
    ];
    for (let i = 0; i < 2; i++) {
      const bx = GAME_WIDTH - 132 - i * 28;
      const box = this.add.rectangle(bx + 12, 48, 24, 5, 0x261218).setStrokeStyle(1, 0x3f4a70);
      const bar = this.add.rectangle(bx + 1, 48, 22, 3, 0x3be07e).setOrigin(0, 0.5);
      this.p2BenchBars.push({ box, bar, lastWidth: 22, lastColor: 0x3be07e });
      p2Elems.push(box, bar);
    }
    this.p2Group.add(p2Elems);
    this.p2Group.setVisible(sessionStore.state.twoPlayer);

    this.p2WeaponUi = this.buildWeaponBadge(GAME_WIDTH - 166, 60);

    // ---- Lightweight Race Telemetry Strip (y = 58..73, shown only when snap.raceHud is present) ----
    this.raceContainer = this.add.container(0, 0).setVisible(false);
    const raceBg = this.add.rectangle(CENTER_X, 65, 226, 14, 0x070914, 0.86).setStrokeStyle(1, 0xa855f7);
    const raceProgBg = this.add.rectangle(CENTER_X, 68, 120, 4, 0x1b1f38);
    this.raceProgFill = this.add.rectangle(CENTER_X - 60, 68, 0, 4, 0x48e0f0).setOrigin(0, 0.5);
    this.raceRingsText = this.add.bitmapText(132, 61, FONT_SMALL, 'R:00', 8).setTint(0xffcf44);
    this.raceSpeedText = this.add.bitmapText(348, 61, FONT_SMALL, '320KMH', 8).setOrigin(1, 0).setTint(0x48e0f0);

    const p1TurboBg = this.add.rectangle(62, 65, 108, 14, 0x070914, 0.86).setStrokeStyle(1, 0xf5b942);
    const p1TurboLbl = this.add.bitmapText(14, 61, FONT_SMALL, 'TRB', 8).setTint(0xffcf44);
    const p1TurboBarBg = this.add.rectangle(76, 65, 68, 6, 0x1a1e34);
    this.raceP1TurboFill = this.add.rectangle(43, 65, 66, 4, 0x48e0f0).setOrigin(0, 0.5);

    this.raceP2TurboGroup = this.add.container(0, 0).setVisible(false);
    const p2TurboBg = this.add.rectangle(GAME_WIDTH - 62, 65, 108, 14, 0x070914, 0.86).setStrokeStyle(1, 0x48e0f0);
    const p2TurboLbl = this.add.bitmapText(GAME_WIDTH - 14, 61, FONT_SMALL, 'TRB', 8).setOrigin(1, 0).setTint(0x48e0f0);
    const p2TurboBarBg = this.add.rectangle(GAME_WIDTH - 76, 65, 68, 6, 0x1a1e34);
    this.raceP2TurboFill = this.add.rectangle(GAME_WIDTH - 109, 65, 66, 4, 0x48e0f0).setOrigin(0, 0.5);
    this.raceP2TurboGroup.add([p2TurboBg, p2TurboLbl, p2TurboBarBg, this.raceP2TurboFill]);

    this.raceContainer.add([
      raceBg,
      raceProgBg,
      this.raceProgFill,
      this.raceRingsText,
      this.raceSpeedText,
      p1TurboBg,
      p1TurboLbl,
      p1TurboBarBg,
      this.raceP1TurboFill,
      this.raceP2TurboGroup
    ]);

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

    // ---- Enemy / Multi-Bar Boss Health + Super Armor Pips (Bottom-Left: x=8..276) ----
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

    // ---- Non-blocking Bottom-Right Comic Banter Overlay (x=282..474, y=306..356) ----
    this.banterOverlay = new BanterOverlay(this);
    this.syncOptionalMetersVisibility();

    const sourceScene = this.scene.get(this.sourceSceneKey);
    const onHud = (snap: HudSnapshot) => this.applySnapshot(snap);
    const onBanter = (payload: HudBanterPayload) => {
      this.banterOverlay?.show(payload);
    };
    sourceScene?.events?.on('hud:update', onHud);
    sourceScene?.events?.on('hud:banter', onBanter);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsub();
      unsubFlags();
      detachToast();
      sourceScene?.events?.off('hud:update', onHud);
      sourceScene?.events?.off('hud:banter', onBanter);
      this.banterOverlay?.destroy();
      this.banterOverlay = null;
      this.bossBannerPopTween?.stop();
      this.bossBannerPopTween = null;
      this.comboPopTween?.stop();
      this.comboPopTween = null;
    });
  }

  private syncOptionalMetersVisibility(): void {
    const isRace = this.stageMode === 'horizontal_race' || this.stageMode === 'vertical_race';
    const showSuper = !isRace && featureFlags.isEnabled('superMeterMode');
    const showNotch = showSuper && sessionStore.hasPhase('corvid_awakening');
    const showAssist = !isRace && featureFlags.isEnabled('teamAssist');

    this.p1SuperBack?.setVisible(showSuper);
    this.p1SuperFill?.setVisible(showSuper);
    this.p1SuperNotch?.setVisible(showNotch);
    if (!showSuper) {
      this.p1SuperStar?.setVisible(false);
      this.lastP1SuperFull = false;
    }
    this.p2SuperBack?.setVisible(showSuper);
    this.p2SuperFill?.setVisible(showSuper);
    this.p2SuperNotch?.setVisible(showNotch);
    if (!showSuper) {
      this.p2SuperStar?.setVisible(false);
      this.lastP2SuperFull = false;
    }

    this.p1AssistLbl?.setVisible(showAssist);
    this.p1AssistBox?.setVisible(showAssist);
    this.p1AssistPip?.setVisible(showAssist);
    this.p2AssistLbl?.setVisible(showAssist);
    this.p2AssistBox?.setVisible(showAssist);
    this.p2AssistPip?.setVisible(showAssist);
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
        else if (this.time.now % 5600 < 140) frame = 1; // calm natural 5.6s blink cadence!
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
      const w = Math.round(22 * pct);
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

  private updateRaceHud(race: HudRaceSnapshot | null | undefined, p2Active: boolean): void {
    if (!race) {
      if (this.raceContainer.visible) this.raceContainer.setVisible(false);
      return;
    }
    if (!this.raceContainer.visible) this.raceContainer.setVisible(true);

    const progW = Math.round(120 * Math.max(0, Math.min(1, race.progressRatio)));
    if (this.lastRaceProgW !== progW) {
      this.lastRaceProgW = progW;
      this.raceProgFill.width = progW;
    }
    if (this.lastRaceBossPhase !== race.bossPhase) {
      this.lastRaceBossPhase = race.bossPhase;
      this.raceProgFill.setFillStyle(race.bossPhase ? 0xef4444 : 0xc084fc);
    }

    const rings = Math.max(0, Math.floor(race.ringsCollected));
    if (rings !== this.lastRaceRings) {
      this.lastRaceRings = rings;
      this.raceRingsText.setText(`R:${String(rings).padStart(2, '0')}`);
    }
    const kmh = Math.max(0, Math.round(race.speedKmh));
    if (kmh !== this.lastRaceSpeed) {
      this.lastRaceSpeed = kmh;
      this.raceSpeedText.setText(`${kmh}KMH`);
    }

    const t1 = Math.max(0, Math.min(1, race.p1TurboRatio));
    const t1W = Math.round(66 * t1);
    const t1Color = t1 >= 1 ? 0xffcf44 : t1 >= 0.5 ? 0x48e0f0 : 0xf97316;
    if (this.lastRaceP1TurboW !== t1W) {
      this.lastRaceP1TurboW = t1W;
      this.raceP1TurboFill.width = t1W;
    }
    if (this.lastRaceP1TurboColor !== t1Color) {
      this.lastRaceP1TurboColor = t1Color;
      this.raceP1TurboFill.setFillStyle(t1Color);
    }

    const showP2Turbo = p2Active && race.p2TurboRatio !== undefined;
    if (this.raceP2TurboGroup.visible !== showP2Turbo) {
      this.raceP2TurboGroup.setVisible(showP2Turbo);
    }
    if (showP2Turbo && race.p2TurboRatio !== undefined) {
      const t2 = Math.max(0, Math.min(1, race.p2TurboRatio));
      const t2W = Math.round(66 * t2);
      const t2Color = t2 >= 1 ? 0xffcf44 : t2 >= 0.5 ? 0x48e0f0 : 0xf97316;
      if (this.lastRaceP2TurboW !== t2W) {
        this.lastRaceP2TurboW = t2W;
        this.raceP2TurboFill.width = t2W;
      }
      if (this.lastRaceP2TurboColor !== t2Color) {
        this.lastRaceP2TurboColor = t2Color;
        this.raceP2TurboFill.setFillStyle(t2Color);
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
        this.lastBossPulse = null;
      }
      return;
    }

    const hasPort = this.hasBossOrEnemyPortrait(snap.bossHudKey);
    const key = `${snap.bossBanner}|${snap.bossTagline ?? ''}|${snap.bossHudKey ?? ''}`;
    if (key !== this.lastBossBannerKey) {
      this.lastBossBannerKey = key;
      this.lastBossPulse = null;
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
      this.updateBossPortrait(this.bossBannerPort, snap.bossHudKey, 2, 38, 36);
    }
    if (this.lastBossPulse !== pulse) {
      this.lastBossPulse = pulse;
      if (hasPort) {
        this.bossBannerPortBox.setStrokeStyle(2, pulse ? 0xef4444 : 0xffcf44);
      }
      this.bossBannerWarn.setTint(pulse ? 0xff4c4c : 0xffcf44);
      this.bossBannerTopStripe.setFillStyle(pulse ? 0xef4444 : 0xffcf44, 0.95);
      this.bossBannerBotStripe.setFillStyle(pulse ? 0xffcf44 : 0xef4444, 0.95);
    }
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
      const comboW = Math.round(84 * ratio);
      if (this.lastComboBarW !== comboW) {
        this.lastComboBarW = comboW;
        this.comboBarFill.width = comboW;
      }
    } else if (this.comboContainer.visible) {
      this.comboContainer.setVisible(false);
      this.lastComboCount = 0;
      this.lastComboBarW = -1;
    }
  }

  private applySnapshot(snap: HudSnapshot): void {
    const now = this.time.now;
    const frameDeltaMs = Math.max(0, Math.min(50, now - this.lastSnapTimeMs));
    this.lastSnapTimeMs = now;

    const p1 = sessionStore.state.players[0];
    const p1Def = FIGHTER_MAP[p1.activeFighter];
    const p1Mem = sessionStore.getMember(0, p1.activeFighter);
    const corvidActive = sessionStore.hasPhase('corvid_awakening');
    const isRace = this.stageMode === 'horizontal_race' || this.stageMode === 'vertical_race';
    const superModeOn = !isRace && featureFlags.isEnabled('superMeterMode');
    const superThreshold = corvidActive ? 0.75 : 1;

    if (corvidActive !== this.lastCorvidActive) {
      this.lastCorvidActive = corvidActive;
      this.p1Frame.setStrokeStyle(corvidActive ? 2 : 1, corvidActive ? 0xc084fc : 0xf5b942);
      this.p2Frame.setStrokeStyle(corvidActive ? 2 : 1, corvidActive ? 0xc084fc : 0x48e0f0);
      this.corvidBadge.setVisible(corvidActive);
      this.p1SuperNotch.setVisible(superModeOn && corvidActive);
      this.p2SuperNotch.setVisible(superModeOn && corvidActive);
      this.lastCorvidTint = -1;
    }
    if (corvidActive) {
      const cTint = Math.floor(now / 260) % 2 === 0 ? 0xc084fc : 0xfacc15;
      if (this.lastCorvidTint !== cTint) {
        this.lastCorvidTint = cTint;
        this.corvidBadge.setTint(cTint);
      }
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
    const p1SwapW = Math.round(22 * snap.p1SwapReady);
    const p1Ready = snap.p1SwapReady >= 1;
    if (this.lastP1SwapW !== p1SwapW) {
      this.lastP1SwapW = p1SwapW;
      this.p1SwapPip.width = p1SwapW;
    }
    if (this.lastP1SwapReady !== p1Ready) {
      this.lastP1SwapReady = p1Ready;
      this.p1SwapPip.setFillStyle(p1Ready ? 0x3be07e : 0xf59e0b);
    }

    if (!isRace && featureFlags.isEnabled('teamAssist')) {
      const a1 = Math.max(0, Math.min(1, snap.p1AssistReady ?? 1));
      const a1W = Math.round(18 * a1);
      if (this.lastP1AssistW !== a1W) {
        this.lastP1AssistW = a1W;
        this.p1AssistPip.width = a1W;
        this.p1AssistPip.setFillStyle(a1 >= 1 ? 0x48e0f0 : 0xf59e0b);
        this.p1AssistLbl.setTint(a1 >= 1 ? 0x48e0f0 : 0x7c86a8);
      }
    }
    if (superModeOn) {
      const s1 = Math.max(0, Math.min(1, snap.p1SuperMeter ?? 1));
      const s1W = Math.round(138 * s1);
      const s1Full = s1 >= superThreshold;
      const s1Color = s1Full ? (Math.floor(now / 220) % 2 === 0 ? 0xffcf44 : 0xfff3a8) : 0x48e0f0;
      if (this.lastP1SuperW !== s1W) {
        this.lastP1SuperW = s1W;
        this.p1SuperFill.width = s1W;
      }
      if (this.lastP1SuperColor !== s1Color) {
        this.lastP1SuperColor = s1Color;
        this.p1SuperFill.setFillStyle(s1Color);
      }
      if (this.lastP1SuperFull !== s1Full) {
        this.lastP1SuperFull = s1Full;
        this.p1SuperStar.setVisible(s1Full);
      }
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
      const p2SwapW = Math.round(22 * snap.p2SwapReady);
      const p2Ready = snap.p2SwapReady >= 1;
      if (this.lastP2SwapW !== p2SwapW) {
        this.lastP2SwapW = p2SwapW;
        this.p2SwapPip.width = p2SwapW;
      }
      if (this.lastP2SwapReady !== p2Ready) {
        this.lastP2SwapReady = p2Ready;
        this.p2SwapPip.setFillStyle(p2Ready ? 0x3be07e : 0xf59e0b);
      }

      if (!isRace && featureFlags.isEnabled('teamAssist')) {
        const a2 = Math.max(0, Math.min(1, snap.p2AssistReady ?? 1));
        const a2W = Math.round(18 * a2);
        if (this.lastP2AssistW !== a2W) {
          this.lastP2AssistW = a2W;
          this.p2AssistPip.width = a2W;
          this.p2AssistPip.setFillStyle(a2 >= 1 ? 0x48e0f0 : 0xf59e0b);
          this.p2AssistLbl.setTint(a2 >= 1 ? 0x48e0f0 : 0x7c86a8);
        }
      }
      if (superModeOn) {
        const s2 = Math.max(0, Math.min(1, snap.p2SuperMeter ?? 1));
        const s2W = Math.round(138 * s2);
        const s2Full = s2 >= superThreshold;
        const s2Color = s2Full ? (Math.floor(now / 220) % 2 === 0 ? 0xffcf44 : 0xfff3a8) : 0x48e0f0;
        if (this.lastP2SuperW !== s2W) {
          this.lastP2SuperW = s2W;
          this.p2SuperFill.width = s2W;
        }
        if (this.lastP2SuperColor !== s2Color) {
          this.lastP2SuperColor = s2Color;
          this.p2SuperFill.setFillStyle(s2Color);
        }
        if (this.lastP2SuperFull !== s2Full) {
          this.lastP2SuperFull = s2Full;
          this.p2SuperStar.setVisible(s2Full);
        }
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

    this.updateRaceHud(snap.raceHud, p2.active);
    this.updateBossBanner(snap);
    this.updateComboDisplay(snap);
    this.banterOverlay?.setBossBannerActive(Boolean(snap.bossBanner));
    this.banterOverlay?.setDimmed(Boolean(snap.banterDimAlpha));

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
        this.lastEnemyRoar = null;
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
        if (this.lastEnemyRoar !== isBossRoar) {
          this.lastEnemyRoar = isBossRoar;
          this.enemyPortraitBox.setStrokeStyle(1, isBossRoar ? 0xef4444 : 0xf97316);
        }
      }

      const barW = hasPortrait ? 212 : 228;
      const bars = snap.lastEnemy.bars;
      const maxBarHp = snap.lastEnemy.maxHp / bars;
      const barIdx = Math.min(bars - 1, Math.floor((snap.lastEnemy.hp - 0.01) / maxBarHp));
      const inBar = snap.lastEnemy.hp - barIdx * maxBarHp;
      const frac = Math.max(0, Math.min(1, inBar / Math.max(1, maxBarHp)));

      const midColor = barIdx > 0 ? ENEMY_BAR_COLORS[Math.min(3, barIdx - 1)] : 0x261014;
      const midW = barIdx > 0 ? barW : 0;
      const topColor = ENEMY_BAR_COLORS[Math.min(3, barIdx)];
      const topW = Math.round(barW * frac);

      if (this.lastEnemyMidColor !== midColor) {
        this.lastEnemyMidColor = midColor;
        this.enemyHpMid.setFillStyle(midColor);
      }
      if (this.lastEnemyMidW !== midW) {
        this.lastEnemyMidW = midW;
        this.enemyHpMid.width = midW;
      }
      if (this.lastEnemyTopColor !== topColor) {
        this.lastEnemyTopColor = topColor;
        this.enemyHpTop.setFillStyle(topColor);
      }
      if (this.lastEnemyTopW !== topW) {
        this.lastEnemyTopW = topW;
        this.enemyHpTop.width = topW;
      }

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
      if (this.lastArmorVisible !== showArmor) {
        this.lastArmorVisible = showArmor;
        this.armorLabel.setVisible(showArmor);
      }
      if (showArmor) {
        const pulseGlow = armorActive && Math.floor(now / 110) % 2 === 0;
        const lblTint = curArmor > 0 ? (pulseGlow ? 0xffffff : 0xffcf44) : 0x6b7280;
        if (this.lastArmorLabelTint !== lblTint) {
          this.lastArmorLabelTint = lblTint;
          this.armorLabel.setTint(lblTint);
        }
        for (let i = 0; i < this.armorPips.length; i++) {
          const pip = this.armorPips[i];
          const vis = i < maxArmor;
          if (this.lastArmorPipVisible[i] !== vis) {
            this.lastArmorPipVisible[i] = vis;
            pip.setVisible(vis);
          }
          if (vis) {
            const filled = i < curArmor;
            const col = filled ? (pulseGlow ? 0xffffff : armorActive ? 0x48e0f0 : 0xffcf44) : 0x1d2236;
            if (this.lastArmorPipColors[i] !== col) {
              this.lastArmorPipColors[i] = col;
              pip.setFillStyle(col);
            }
          }
        }
      } else {
        for (let i = 0; i < this.armorPips.length; i++) {
          if (this.lastArmorPipVisible[i]) {
            this.lastArmorPipVisible[i] = false;
            this.armorPips[i].setVisible(false);
          }
        }
      }
    } else if (this.enemyHideTimer > 0) {
      this.enemyHideTimer -= frameDeltaMs > 0 ? frameDeltaMs : 16;
      if (this.enemyHideTimer <= 0) this.enemyContainer.setVisible(false);
    }
  }
}
