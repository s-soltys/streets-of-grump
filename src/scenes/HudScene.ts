import { QUICK_SPECIAL_COST, SUPER_COST_CORVID, SUPER_METER_MAX } from '../systems/SuperMeterSystem';
import Phaser from 'phaser';
import { CENTER_X, FONT_MED, FONT_SMALL, GAME_WIDTH, HUD_HEIGHT } from '../config/display';
import { FIGHTER_MAP } from '../data/characters';
import { BanterOverlay } from '../systems/BanterOverlay';
import { gamepadToast, onControlsChange, playerGlyph } from '../systems/GamepadToast';
import { sessionStore } from '../systems/SessionStore';
import { applyRetroCameraFilters } from '../systems/CameraEffects';
import { settingsStore } from '../systems/SettingsStore';
import { visualFlags } from '../systems/VisualFlags';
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
  ammoBarBg: Phaser.GameObjects.Rectangle;
  ammoBarFill: Phaser.GameObjects.Rectangle;
  ammoText: Phaser.GameObjects.BitmapText;
  lastType: string;
  lastUses: number;
  lastFlash: boolean;
  lastIsRanged: boolean | null;
}

interface BenchBarUi {
  box: Phaser.GameObjects.Rectangle;
  grayBar: Phaser.GameObjects.Rectangle;
  bar: Phaser.GameObjects.Rectangle;
  lastWidth: number;
  lastGrayWidth: number;
  lastColor: number;
}

interface HeroPowerUi {
  crestGems: Phaser.GameObjects.Rectangle[];
  crestTag: Phaser.GameObjects.BitmapText;
}

interface StyleRankInfo {
  grade: string;
  label: string;
  color: number;
  tier: number;
}

function getStyleRankInfo(hits: number): StyleRankInfo {
  if (hits >= 20) return { grade: 'SS', label: 'SEXBANG!!', color: 0xffcf44, tier: 6 };
  if (hits >= 16) return { grade: 'S', label: 'GRUMP GOD!', color: 0xc084fc, tier: 5 };
  if (hits >= 12) return { grade: 'A', label: 'OUTRAGEOUS!', color: 0xf472b6, tier: 4 };
  if (hits >= 8) return { grade: 'B', label: "ROCKIN'!", color: 0x48e0f0, tier: 3 };
  if (hits >= 5) return { grade: 'C', label: 'COOL!', color: 0x3be07e, tier: 2 };
  return { grade: 'D', label: 'NICE', color: 0xffcf44, tier: 1 };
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
  private p1HpTrail!: Phaser.GameObjects.Rectangle;
  private p1HpGray!: Phaser.GameObjects.Rectangle;
  private p1HpFill!: Phaser.GameObjects.Rectangle;
  private p1BenchBars: BenchBarUi[] = [];
  private p1SwapLbl!: Phaser.GameObjects.BitmapText;
  private p1SwapPip!: Phaser.GameObjects.Rectangle;
  private p1AssistLbl!: Phaser.GameObjects.BitmapText;
  private p1AssistBox!: Phaser.GameObjects.Rectangle;
  private p1AssistPip!: Phaser.GameObjects.Rectangle;
  private p1WeaponUi!: WeaponBadgeUi;
  private p1PowerUi!: HeroPowerUi;
  private p1SpecialGlyph = 'C';

  private p2Group!: Phaser.GameObjects.Container;
  private p2Frame!: Phaser.GameObjects.Rectangle;
  private p2Portrait!: Phaser.GameObjects.Image;
  private p2Name!: Phaser.GameObjects.BitmapText;
  private p2Lives!: Phaser.GameObjects.BitmapText;
  private p2Score!: Phaser.GameObjects.BitmapText;
  private p2HpTrail!: Phaser.GameObjects.Rectangle;
  private p2HpGray!: Phaser.GameObjects.Rectangle;
  private p2HpFill!: Phaser.GameObjects.Rectangle;
  private p2BenchBars: BenchBarUi[] = [];
  private p2SwapLbl!: Phaser.GameObjects.BitmapText;
  private p2SwapPip!: Phaser.GameObjects.Rectangle;
  private p2AssistLbl!: Phaser.GameObjects.BitmapText;
  private p2AssistBox!: Phaser.GameObjects.Rectangle;
  private p2AssistPip!: Phaser.GameObjects.Rectangle;
  private p2WeaponUi!: WeaponBadgeUi;
  private p2PowerUi!: HeroPowerUi;
  private p2SpecialGlyph = 'L';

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

  // Arcade Combo Counter & Style Rank Badge (D -> C -> B -> A -> S -> SS)
  private comboContainer!: Phaser.GameObjects.Container;
  private comboBg!: Phaser.GameObjects.Rectangle;
  private comboGradeBox!: Phaser.GameObjects.Rectangle;
  private comboGradeText!: Phaser.GameObjects.BitmapText;
  private comboCountText!: Phaser.GameObjects.BitmapText;
  private comboRankText!: Phaser.GameObjects.BitmapText;
  private comboBarBack!: Phaser.GameObjects.Rectangle;
  private comboBarFill!: Phaser.GameObjects.Rectangle;
  private lastComboCount = 0;
  private lastComboGrade = '';
  private lastComboBarW = -1;
  private lastComboStyleKey = '';
  private comboPopTween: Phaser.Tweens.Tween | null = null;
  private gradePopTween: Phaser.Tweens.Tween | null = null;

  // Low-HP peripheral vignette & trail state
  private lowHpEdgeLeft!: Phaser.GameObjects.Rectangle;
  private lowHpEdgeRight!: Phaser.GameObjects.Rectangle;
  private lowHpEdgeTop!: Phaser.GameObjects.Rectangle;
  private lowHpEdgeBottom!: Phaser.GameObjects.Rectangle;
  private p1TrailW = 138;
  private p1TrailHoldMs = 0;
  private p2TrailW = 138;
  private p2TrailHoldMs = 0;
  private enemyTrailW = 0;
  private enemyTrailHoldMs = 0;
  private lastEnemyTrailKey = '';
  // Productized P101 (tweaked smaller top bar + 2P centered pill)
  private compactEnemyContainer!: Phaser.GameObjects.Container;
  private compactEnemyPanel!: Phaser.GameObjects.Rectangle;
  private compactEnemyPortBox!: Phaser.GameObjects.Rectangle;
  private compactEnemyPort!: Phaser.GameObjects.Image;
  private compactEnemyName!: Phaser.GameObjects.BitmapText;
  private compactEnemyHpBack!: Phaser.GameObjects.Rectangle;
  private compactEnemyHpMid!: Phaser.GameObjects.Rectangle;
  private compactEnemyHpTrail!: Phaser.GameObjects.Rectangle;
  private compactEnemyHpTop!: Phaser.GameObjects.Rectangle;
  private compactEnemyBarTag!: Phaser.GameObjects.BitmapText;
  private compactArmorPips: Phaser.GameObjects.Rectangle[] = [];
  private lastCompactLayoutKey = '';
  private lastP1FrameStroke = '';
  private lastP2FrameStroke = '';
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
  private lastP2Name = '';
  private lastP2Lives = -1;
  private lastP2Score = -1;
  private lastP2HpW = -1;
  private lastP2HpLow = false;
  private lastP2SwapW = -1;
  private lastP2SwapReady = false;
  private lastP2AssistW = -1;
  private lastEnemyName = '';
  private lastEnemyTopW = -1;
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
    this.compactArmorPips = [];
    this.lastCompactLayoutKey = '';
    this.lastComboStyleKey = '';
    this.lastP1FrameStroke = '';
    this.lastP2FrameStroke = '';
    this.p1TrailW = 138;
    this.p1TrailHoldMs = 0;
    this.p2TrailW = 138;
    this.p2TrailHoldMs = 0;
    this.enemyTrailW = 0;
    this.enemyTrailHoldMs = 0;
    this.lastEnemyTrailKey = '';
    this.enemyHideTimer = 0;
    this.lastSnapTimeMs = this.time.now;
    this.lastBossBannerKey = '';
    this.lastBossPulse = null;
    this.lastComboCount = 0;
    this.lastComboGrade = '';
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
    this.lastP2Name = '';
    this.lastP2Lives = -1;
    this.lastP2Score = -1;
    this.lastP2HpW = -1;
    this.lastP2HpLow = false;
    this.lastP2SwapW = -1;
    this.lastP2SwapReady = false;
    this.lastP2AssistW = -1;
    this.lastEnemyName = '';
    this.lastEnemyTopW = -1;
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
    const unsubPad = onControlsChange(() => this.syncControlGlyphs());
    const detachToast = gamepadToast.attachToScene(this);

    // Top HUD strip (480x56, 0.88 opacity + crisp 1px lower border eliminates y=48..55 parallax bleed)
    this.add.rectangle(CENTER_X, HUD_HEIGHT / 2, GAME_WIDTH, HUD_HEIGHT, 0x05060e, 0.88);
    this.add.rectangle(CENTER_X, HUD_HEIGHT, GAME_WIDTH, 1, 0x3b4466, 0.95);

    // ---- 1P HUD (Left: x = 0..212; productized P102 compact_crest) ----
    this.p1Frame = this.add.rectangle(23, 28, 38, 38, 0x090b16).setStrokeStyle(2, 0xf5b942);
    this.p1Portrait = this.add.image(23, 28, 'hud-danny').setDisplaySize(34, 34);
    this.p1Name = this.add.bitmapText(54, 4, FONT_MED, 'DANNY', 12).setTint(0xffcf44);
    this.p1Lives = this.add.bitmapText(194, 4, FONT_MED, 'x3', 12).setOrigin(1, 0).setTint(0xffffff);
    this.p1Score = this.add.bitmapText(54, 17, FONT_SMALL, '000000', 8).setTint(0x48e0f0);
    this.add.rectangle(124, 31, 140, 8, 0x7c1118).setStrokeStyle(1, 0x0d0e1a);
    this.p1HpTrail = this.add.rectangle(55, 31, 138, 6, 0xff5555).setOrigin(0, 0.5).setVisible(false);
    this.p1HpGray = this.add.rectangle(55, 31, 0, 6, 0xcbd5e1, 0.65).setOrigin(0, 0.5).setVisible(false);
    this.p1HpFill = this.add.rectangle(55, 31, 138, 6, 0xffd633).setOrigin(0, 0.5);

    // Bottom micro-row: Q/LB Swap glyph + SwapPip + 2 Bench Bars + E/LT Assist glyph + AssistPip (x=54..196)
    this.p1SwapLbl = this.add.bitmapText(54, 45, FONT_SMALL, 'Q', 8).setTint(0x9ca4c0);
    this.p1SwapPip = this.add.rectangle(72, 49, 20, 5, 0x3be07e).setOrigin(0, 0.5);

    for (let i = 0; i < 2; i++) {
      const bx = 97 + i * 27;
      const box = this.add.rectangle(bx + 12, 49, 24, 5, 0x261218).setStrokeStyle(1, 0x3f4a70);
      const grayBar = this.add.rectangle(bx + 1, 49, 0, 3, 0xcbd5e1, 0.65).setOrigin(0, 0.5).setVisible(false);
      const bar = this.add.rectangle(bx + 1, 49, 22, 3, 0x3be07e).setOrigin(0, 0.5);
      this.p1BenchBars.push({ box, grayBar, bar, lastWidth: 22, lastGrayWidth: 0, lastColor: 0x3be07e });
    }
    this.p1AssistLbl = this.add.bitmapText(155, 45, FONT_SMALL, 'E', 8).setTint(0x9ca4c0);
    this.p1AssistBox = this.add.rectangle(184, 49, 20, 5, 0x161a2e).setStrokeStyle(1, 0x3f4a70);
    this.p1AssistPip = this.add.rectangle(175, 49, 18, 3, 0x48e0f0).setOrigin(0, 0.5);

    // 1P Weapon Badge (below top HUD bar, visible only while holding a weapon)
    this.p1WeaponUi = this.buildWeaponBadge(8, 60);
    this.p1PowerUi = this.buildHeroPowerUi(0);

    // ---- Center Stage, Timer & Corvid Awakening Badge ----
    this.stageText = this.add.bitmapText(CENTER_X, 5, FONT_SMALL, 'W1-1', 8).setOrigin(0.5, 0).setTint(0x48e0f0);
    this.timerText = this.add.bitmapText(CENTER_X, 29, FONT_SMALL, '99', 24).setOrigin(0.5).setTint(0xffcf44);
    this.corvidBadge = this.add
      .bitmapText(CENTER_X, 49, FONT_SMALL, 'CORVID', 8)
      .setOrigin(0.5)
      .setTint(0xc084fc)
      .setVisible(false);

    // ---- 2P HUD (Right mirrored: x = 268..480; productized P102 compact_crest) ----
    this.p2Group = this.add.container(0, 0);
    this.p2Frame = this.add.rectangle(GAME_WIDTH - 23, 28, 38, 38, 0x090b16).setStrokeStyle(2, 0x48e0f0);
    this.p2Portrait = this.add.image(GAME_WIDTH - 23, 28, 'hud-brian').setDisplaySize(34, 34);
    this.p2Name = this.add.bitmapText(GAME_WIDTH - 54, 4, FONT_MED, 'BRIAN', 12).setOrigin(1, 0).setTint(0x48e0f0);
    this.p2Lives = this.add.bitmapText(GAME_WIDTH - 194, 4, FONT_MED, 'x3', 12).setTint(0xffffff);
    this.p2Score = this.add.bitmapText(GAME_WIDTH - 54, 17, FONT_SMALL, '000000', 8).setOrigin(1, 0).setTint(0xffcf44);
    const p2HpBack = this.add.rectangle(GAME_WIDTH - 124, 31, 140, 8, 0x7c1118).setStrokeStyle(1, 0x0d0e1a);
    this.p2HpTrail = this.add.rectangle(GAME_WIDTH - 193, 31, 138, 6, 0xff5555).setOrigin(0, 0.5).setVisible(false);
    this.p2HpGray = this.add.rectangle(GAME_WIDTH - 193, 31, 0, 6, 0xcbd5e1, 0.65).setOrigin(0, 0.5).setVisible(false);
    this.p2HpFill = this.add.rectangle(GAME_WIDTH - 193, 31, 138, 6, 0x48e0f0).setOrigin(0, 0.5);

    this.p2SwapLbl = this.add.bitmapText(GAME_WIDTH - 54, 45, FONT_SMALL, 'Q', 8).setOrigin(1, 0).setTint(0x9ca4c0);
    this.p2SwapPip = this.add.rectangle(GAME_WIDTH - 92, 49, 20, 5, 0x3be07e).setOrigin(0, 0.5);
    this.p2AssistLbl = this.add.bitmapText(GAME_WIDTH - 155, 45, FONT_SMALL, 'E', 8).setOrigin(1, 0).setTint(0x9ca4c0);
    this.p2AssistBox = this.add.rectangle(GAME_WIDTH - 184, 49, 20, 5, 0x161a2e).setStrokeStyle(1, 0x3f4a70);
    this.p2AssistPip = this.add.rectangle(GAME_WIDTH - 193, 49, 18, 3, 0x48e0f0).setOrigin(0, 0.5);

    const p2Elems: Phaser.GameObjects.GameObject[] = [
      this.p2Frame,
      this.p2Portrait,
      this.p2Name,
      this.p2Lives,
      this.p2Score,
      p2HpBack,
      this.p2HpTrail,
      this.p2HpGray,
      this.p2HpFill,
      this.p2SwapLbl,
      this.p2SwapPip,
      this.p2AssistLbl,
      this.p2AssistBox,
      this.p2AssistPip
    ];
    for (let i = 0; i < 2; i++) {
      const bx = GAME_WIDTH - 121 - i * 27;
      const box = this.add.rectangle(bx + 12, 49, 24, 5, 0x261218).setStrokeStyle(1, 0x3f4a70);
      const grayBar = this.add.rectangle(bx + 1, 49, 0, 3, 0xcbd5e1, 0.65).setOrigin(0, 0.5).setVisible(false);
      const bar = this.add.rectangle(bx + 1, 49, 22, 3, 0x3be07e).setOrigin(0, 0.5);
      this.p2BenchBars.push({ box, grayBar, bar, lastWidth: 22, lastGrayWidth: 0, lastColor: 0x3be07e });
      p2Elems.push(box, grayBar, bar);
    }
    this.p2Group.add(p2Elems);
    this.p2PowerUi = this.buildHeroPowerUi(1);
    this.p2Group.add([
      ...this.p2PowerUi.crestGems,
      this.p2PowerUi.crestTag
    ]);
    this.p2Group.setVisible(sessionStore.state.twoPlayer);

    this.p2WeaponUi = this.buildWeaponBadge(GAME_WIDTH - 166, 60);

    // ---- Lightweight Race Telemetry Strip (y = 58..73, zero overlap between RINGS, Progress, & KMH!) ----
    this.raceContainer = this.add.container(0, 0).setVisible(false);
    const raceBg = this.add.rectangle(CENTER_X, 65, 232, 14, 0x070914, 0.86).setStrokeStyle(1, 0xa855f7);
    const raceProgBg = this.add.rectangle(244, 65, 88, 5, 0x1b1f38).setStrokeStyle(1, 0x384166);
    this.raceProgFill = this.add.rectangle(200, 65, 0, 4, 0x48e0f0).setOrigin(0, 0.5);
    this.raceRingsText = this.add.bitmapText(128, 61, FONT_SMALL, 'RINGS:00', 8).setTint(0xffcf44);
    this.raceSpeedText = this.add.bitmapText(352, 61, FONT_SMALL, '285KMH', 8).setOrigin(1, 0).setTint(0x48e0f0);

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
    this.bossBannerPort = this.add.image(-164, 0, 'hud-danny').setDisplaySize(38, 38).setVisible(false);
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

    // ---- Arcade Style Rank Badge (D -> C -> B -> A -> S -> SS) + Combo Counter ----
    this.comboContainer = this.add.container(GAME_WIDTH - 10, 134).setVisible(false);
    this.comboBg = this.add.rectangle(-65, 2, 130, 34, 0x070914, 0.84).setStrokeStyle(1, 0x454e72);
    this.comboGradeBox = this.add.rectangle(-114, -1, 24, 20, 0x101428, 0.96).setStrokeStyle(2, 0xffcf44);
    this.comboGradeText = this.add.bitmapText(-114, -1, FONT_MED, 'D', 12).setOrigin(0.5).setTint(0xffcf44);
    this.comboCountText = this.add.bitmapText(-4, -9, FONT_MED, '', 12).setOrigin(1, 0.5).setTint(0xffcf44);
    this.comboRankText = this.add.bitmapText(-4, 4, FONT_SMALL, '', 8).setOrigin(1, 0.5).setTint(0x48e0f0);
    this.comboBarBack = this.add.rectangle(-124, 14, 118, 4, 0x1a1e34).setOrigin(0, 0.5);
    this.comboBarFill = this.add.rectangle(-124, 14, 118, 4, 0xffcf44).setOrigin(0, 0.5);
    this.comboContainer.add([
      this.comboBg,
      this.comboGradeBox,
      this.comboGradeText,
      this.comboCountText,
      this.comboRankText,
      this.comboBarBack,
      this.comboBarFill
    ]);

    // Productized P101 (tweaked smaller top bar: 148x26/30 in 1P header, 136x15 centered pill in 2P)
    this.compactEnemyContainer = this.add.container(0, 0).setVisible(false);
    this.compactEnemyPanel = this.add.rectangle(400, 21, 148, 26, 0x070812, 0.9).setStrokeStyle(1, 0x47527c);
    this.compactEnemyPortBox = this.add.rectangle(460, 21, 22, 22, 0x101324).setStrokeStyle(1, 0xf97316);
    this.compactEnemyPort = this.add.image(460, 21, 'hud-danny').setDisplaySize(20, 20);
    this.compactEnemyName = this.add.bitmapText(331, 11, FONT_SMALL, 'ENEMY', 8).setTint(0xffb454);
    this.compactEnemyBarTag = this.add.bitmapText(444, 11, FONT_SMALL, '', 8).setOrigin(1, 0).setTint(0xffcf44);
    this.compactEnemyHpBack = this.add
      .rectangle(331, 24, 113, 7, 0x261014)
      .setOrigin(0, 0.5)
      .setStrokeStyle(1, 0x0a0a12);
    this.compactEnemyHpMid = this.add.rectangle(331, 24, 113, 5, 0xe63946).setOrigin(0, 0.5);
    this.compactEnemyHpTrail = this.add.rectangle(331, 24, 0, 5, 0xfff3b0).setOrigin(0, 0.5).setVisible(false);
    this.compactEnemyHpTop = this.add.rectangle(331, 24, 113, 5, 0x3be07e).setOrigin(0, 0.5);
    const compactElems: Phaser.GameObjects.GameObject[] = [
      this.compactEnemyPanel,
      this.compactEnemyPortBox,
      this.compactEnemyPort,
      this.compactEnemyName,
      this.compactEnemyBarTag,
      this.compactEnemyHpBack,
      this.compactEnemyHpMid,
      this.compactEnemyHpTrail,
      this.compactEnemyHpTop
    ];
    for (let i = 0; i < MAX_ARMOR_PIPS; i++) {
      const pip = this.add
        .rectangle(331 + i * 8, 32, 5, 3, 0x14182a)
        .setOrigin(0, 0.5)
        .setStrokeStyle(1, 0x47527c)
        .setVisible(false);
      this.compactArmorPips.push(pip);
      compactElems.push(pip);
    }
    this.compactEnemyContainer.add(compactElems);

    // Subtle Low-HP peripheral vignette (productized P08 edge_pulse, calmed down)
    this.lowHpEdgeLeft = this.add.rectangle(0, HUD_HEIGHT, 10, 360 - HUD_HEIGHT, 0xe63946, 0.08).setOrigin(0, 0).setDepth(18).setVisible(false);
    this.lowHpEdgeRight = this.add.rectangle(GAME_WIDTH - 10, HUD_HEIGHT, 10, 360 - HUD_HEIGHT, 0xe63946, 0.08).setOrigin(0, 0).setDepth(18).setVisible(false);
    this.lowHpEdgeTop = this.add.rectangle(0, HUD_HEIGHT, GAME_WIDTH, 6, 0xe63946, 0.06).setOrigin(0, 0).setDepth(18).setVisible(false);
    this.lowHpEdgeBottom = this.add.rectangle(0, 354, GAME_WIDTH, 6, 0xe63946, 0.06).setOrigin(0, 0).setDepth(18).setVisible(false);

    // ---- Non-blocking Bottom-Right Comic Banter Overlay (x=282..474, y=306..356) ----
    this.banterOverlay = new BanterOverlay(this);
    this.syncControlGlyphs();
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
      unsubPad();
      detachToast();
      sourceScene?.events?.off('hud:update', onHud);
      sourceScene?.events?.off('hud:banter', onBanter);
      this.banterOverlay?.destroy();
      this.banterOverlay = null;
      this.bossBannerPopTween?.stop();
      this.bossBannerPopTween = null;
      this.comboPopTween?.stop();
      this.comboPopTween = null;
      this.gradePopTween?.stop();
      this.gradePopTween = null;
    });
  }

  private syncControlGlyphs(): void {
    this.p1SwapLbl?.setText(playerGlyph('swap', 0).split('/')[0]);
    this.p2SwapLbl?.setText(playerGlyph('swap', 1).split('/')[0]);
    this.p1AssistLbl?.setText(playerGlyph('assist', 0));
    this.p2AssistLbl?.setText(playerGlyph('assist', 1));
    this.p1SpecialGlyph = playerGlyph('special', 0).split('/')[0];
    this.p2SpecialGlyph = playerGlyph('special', 1).split('/')[0];
  }

  private buildHeroPowerUi(slot: 0 | 1): HeroPowerUi {
    const tierX = slot === 0 ? 194 : GAME_WIDTH - 194;
    const crestGems: Phaser.GameObjects.Rectangle[] = [];
    const gemX = slot === 0 ? 46 : GAME_WIDTH - 46;
    for (let i = 0; i < 3; i++) {
      const gem = this.add
        .rectangle(gemX, 15 + i * 12, 6, 8, 0x1a2036, 0.96)
        .setStrokeStyle(1, 0x05060e);
      crestGems.push(gem);
    }
    const crestTag = this.add
      .bitmapText(tierX, 17, FONT_SMALL, '', 8)
      .setOrigin(slot === 0 ? 1 : 0, 0)
      .setTint(0xffcf44);
    return { crestGems, crestTag };
  }

  private setHeroPowerUiVisible(ui: HeroPowerUi, visible: boolean): void {
    for (let i = 0; i < ui.crestGems.length; i++) {
      ui.crestGems[i].setVisible(visible);
    }
    ui.crestTag.setVisible(visible);
  }

  private syncOptionalMetersVisibility(): void {
    const isRace = this.stageMode === 'horizontal_race' || this.stageMode === 'vertical_race';
    const showSuper = !isRace;
    const showAssist = !isRace;

    this.setHeroPowerUiVisible(this.p1PowerUi, showSuper);
    this.setHeroPowerUiVisible(this.p2PowerUi, showSuper);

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
    const bg = this.add.rectangle(w / 2, h / 2, w, h, 0x080a16, 0.88).setStrokeStyle(1, 0x48e0f0);
    const iconBox = this.add.rectangle(15, h / 2, 24, 22, 0x101428).setStrokeStyle(1, 0x3a4468);
    const icon = this.add.sprite(15, h / 2, 'items', 5).setScale(0.6);
    const label = this.add.bitmapText(32, 3, FONT_SMALL, '', 8).setTint(0xf4f1e6);

    const pips: Phaser.GameObjects.Rectangle[] = [];
    for (let i = 0; i < 10; i++) {
      const pip = this.add.rectangle(34 + i * 7, 19, 5, 6, 0x3be07e).setVisible(false);
      pips.push(pip);
    }

    // Sleek filled ammo bar + x24 numeric readout for guns / >10 ammo weapons (#168 Sec 4)
    const ammoBarBg = this.add
      .rectangle(70, 19, 76, 6, 0x161b30)
      .setStrokeStyle(1, 0x3a4468)
      .setVisible(false);
    const ammoBarFill = this.add
      .rectangle(33, 19, 74, 4, 0x48e0f0)
      .setOrigin(0, 0.5)
      .setVisible(false);
    const ammoText = this.add
      .bitmapText(152, 15, FONT_SMALL, 'x24', 8)
      .setOrigin(1, 0)
      .setTint(0xffcf44)
      .setVisible(false);

    container.add([bg, iconBox, icon, label, ...pips, ammoBarBg, ammoBarFill, ammoText]);
    container.setVisible(false);
    return {
      container,
      bg,
      icon,
      label,
      pips,
      ammoBarBg,
      ammoBarFill,
      ammoText,
      lastType: '',
      lastUses: -1,
      lastFlash: false,
      lastIsRanged: null
    };
  }

  private updateWeaponBadge(ui: WeaponBadgeUi, weapon: HudWeaponSnapshot | null | undefined): void {
    if (!weapon || weapon.uses <= 0) {
      if (ui.container.visible) {
        ui.container.setVisible(false);
        ui.lastType = '';
        ui.lastUses = -1;
        ui.lastIsRanged = null;
      }
      return;
    }
    if (!ui.container.visible) ui.container.setVisible(true);

    const maxUses = Math.max(1, weapon.weaponMaxAmmo ?? weapon.maxUses);
    const uses = weapon.weaponAmmo ?? weapon.uses;
    const isAmmoBar = Boolean(weapon.weaponIsRanged || weapon.gripArchetype === 'ranged_gun' || maxUses > 10);
    const lowThreshold = isAmmoBar ? Math.max(2, Math.ceil(maxUses * 0.2)) : 2;
    const low = uses <= lowThreshold;
    const flashOn = low && Math.floor(this.time.now / 83) % 2 === 0;

    if (
      ui.lastType === weapon.type &&
      ui.lastUses === uses &&
      ui.lastFlash === flashOn &&
      ui.lastIsRanged === isAmmoBar
    ) {
      return;
    }
    ui.lastType = weapon.type;
    ui.lastUses = uses;
    ui.lastFlash = flashOn;
    ui.lastIsRanged = isAmmoBar;

    ui.icon.setFrame(weapon.itemFrame);
    ui.label.setText(weapon.label.slice(0, 14));

    const activeColor = low ? (flashOn ? 0xff4444 : 0xffcf44) : weapon.slashColor;
    ui.bg.setStrokeStyle(1, low && flashOn ? 0xff4444 : weapon.slashColor);

    if (isAmmoBar) {
      for (let i = 0; i < ui.pips.length; i++) {
        ui.pips[i].setVisible(false);
      }
      ui.ammoBarBg.setVisible(true);
      ui.ammoBarFill.setVisible(true);
      ui.ammoText.setVisible(true);
      const frac = Math.max(0, Math.min(1, uses / maxUses));
      ui.ammoBarFill.width = Math.round(74 * frac);
      ui.ammoBarFill.setFillStyle(activeColor);
      ui.ammoText.setText(`x${uses}`).setTint(low ? (flashOn ? 0xff4444 : 0xffcf44) : 0xf4f1e6);
    } else {
      ui.ammoBarBg.setVisible(false);
      ui.ammoBarFill.setVisible(false);
      ui.ammoText.setVisible(false);
      const maxPips = Math.min(10, maxUses);
      for (let i = 0; i < ui.pips.length; i++) {
        const pip = ui.pips[i];
        if (i < maxPips) {
          pip.setVisible(true);
          pip.setFillStyle(i < uses ? activeColor : 0x22283d);
        } else {
          pip.setVisible(false);
        }
      }
    }
  }

  /**
   * 4-Frame Portrait HUD Driver (#179 & #167 Sec 1C):
   *  - Shout/hurt/combo>=4 -> f3 (dramatic battle frame, fallback f2 on 3f sheets)
   *  - Calm 0->1->2->1->0 idle blink strictly restricted to Ninja Brian (never mouth-gasps on Danny/Arin!)
   */
  private updateHeroPortrait(
    img: Phaser.GameObjects.Image,
    fighterId: FighterId,
    hudKey: string,
    mood: 0 | 1 | 2,
    comboCount: number
  ): void {
    const animKey = `portrait-${fighterId}-anim`;
    if (true && this.textures.exists(animKey)) {
      const has4f = this.textures.get(animKey).frameTotal - 1 >= 4;
      const shoutFrame = has4f ? 3 : 2;
      let frame = 0;
      if (mood === 2 || comboCount >= 4) {
        frame = shoutFrame;
      } else if (fighterId === 'brian') {
        const cyc = this.time.now % 5800;
        if (cyc < 45) frame = 1;
        else if (cyc < 155) frame = 2;
        else if (cyc < 200) frame = 1;
        else frame = 0;
      }
      if (img.texture.key !== animKey || Number(img.frame.name) !== frame) {
        img.setTexture(animKey, frame);
        img.setDisplaySize(34, 34);
      }
    } else if (img.texture.key !== hudKey) {
      img.setTexture(hudKey);
      img.setDisplaySize(32, 32);
    }
  }

  private updateBenchBars(player: PlayerSessionState, bars: BenchBarUi[], _now: number): void {
    let slot = 0;
    for (let i = 0; i < player.team.length && slot < bars.length; i++) {
      const m = player.team[i];
      if (m.id === player.activeFighter) continue;
      const ui = bars[slot++];
      const maxHp = Math.max(1, m.maxHp);
      const pct = m.ko ? 0 : Math.max(0, Math.min(1, m.hp / maxHp));
      const w = Math.round(22 * pct);
      const regenPct = m.ko ? 0 : Math.max(0, Math.min(1, (m.hp + m.pendingRegen) / maxHp));
      const gw = !m.ko && m.pendingRegen > 0 ? Math.round(22 * regenPct) : 0;
      const col = m.ko ? 0x444444 : FIGHTER_MAP[m.id].accentColor;
      if (ui.lastWidth !== w) {
        ui.bar.width = w;
        ui.lastWidth = w;
      }
      if (ui.lastGrayWidth !== gw || ui.grayBar.visible !== (gw > w)) {
        ui.grayBar.width = gw;
        ui.grayBar.setVisible(gw > w);
        ui.lastGrayWidth = gw;
      }
      if (gw > w) {
        ui.grayBar.setFillStyle(0xcbd5e1, 0.65);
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

    const progW = Math.round(88 * Math.max(0, Math.min(1, race.progressRatio)));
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
      this.raceRingsText.setText(`RINGS:${String(rings).padStart(2, '0')}`);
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
    roar: boolean,
    animSize = 38,
    staticSize = 36
  ): void {
    const animKey = BOSS_HUD_TO_ANIM[hudKey];
    if (true && animKey && this.textures.exists(animKey)) {
      const has4f = this.textures.get(animKey).frameTotal - 1 >= 4;
      const frame = roar ? (has4f ? 3 : 2) : 0;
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
      this.updateBossPortrait(this.bossBannerPort, snap.bossHudKey, true, 38, 36);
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

  private spawnStyleRankSparkles(color: number): void {
    if (false) return;
    const cx = GAME_WIDTH - 124;
    const cy = 133;
    const offsets: Array<[number, number]> = [
      [-14, -12],
      [14, -12],
      [-14, 10],
      [14, 10]
    ];
    for (let i = 0; i < offsets.length; i++) {
      const [ox, oy] = offsets[i];
      const dot = this.add.rectangle(cx, cy, 3, 3, i % 2 === 0 ? 0xffffff : color, 1);
      this.tweens.add({
        targets: dot,
        x: cx + ox,
        y: cy + oy,
        alpha: 0,
        scale: 0.4,
        duration: 240,
        ease: 'Quad.easeOut',
        onComplete: () => dot.destroy()
      });
    }
  }

  private updateComboDisplay(snap: HudSnapshot): void {
    if (snap.comboCount >= 2 && snap.comboTimerMs > 0) {
      if (!this.comboContainer.visible) this.comboContainer.setVisible(true);

      const info = getStyleRankInfo(snap.comboCount);
      // Batch 10 P107: comboStyleShift
      const styleShift = visualFlags.get('comboStyleShift');
      const isCompact = styleShift === 'compact_ticker';
      const styleKey = `${styleShift}|${info.tier}`;
      if (this.lastComboStyleKey !== styleKey) {
        this.lastComboStyleKey = styleKey;
        if (isCompact) {
          this.comboContainer.setPosition(GAME_WIDTH - 8, 108);
          this.comboBg.setPosition(-52, 2).setSize(104, 26);
          this.comboGradeBox.setPosition(-90, -1).setSize(20, 18);
          this.comboGradeText.setPosition(-90, -1);
          this.comboBarBack.setPosition(-99, 11).setSize(94, 3);
          this.comboBarFill.setPosition(-99, 11).setSize(this.comboBarFill.width, 3);
        } else {
          this.comboContainer.setPosition(GAME_WIDTH - 10, 134);
          this.comboBg.setPosition(-65, 2).setSize(130, 34);
          this.comboGradeBox.setPosition(-114, -1).setSize(24, 20);
          this.comboGradeText.setPosition(-114, -1);
          this.comboBarBack.setPosition(-124, 14).setSize(118, 4);
          this.comboBarFill.setPosition(-124, 14).setSize(this.comboBarFill.width, 4);
        }
        const glowOn = styleShift === 'rank_glow' && info.tier >= 4;
        this.comboBg.setStrokeStyle(glowOn ? 2 : 1, glowOn ? info.color : 0x454e72);
      }

      if (styleShift === 'rank_glow' && info.tier >= 4) {
        const pulseCol = Math.floor(this.time.now / 160) % 2 === 0 ? info.color : 0xffffff;
        this.comboBg.setStrokeStyle(2, pulseCol);
      }

      if (snap.comboCount !== this.lastComboCount) {
        this.lastComboCount = snap.comboCount;
        const rankLabel = snap.comboRankLabel || info.label;

        this.comboCountText.setText(`${snap.comboCount} HITS`).setTint(info.color);
        this.comboRankText.setText(rankLabel.slice(0, 12)).setTint(0xf4f1e6);
        this.comboBarFill.setFillStyle(info.color);

        this.comboPopTween?.stop();
        this.comboContainer.setScale(1.14);
        this.comboPopTween = this.tweens.add({
          targets: this.comboContainer,
          scale: 1,
          duration: 110,
          ease: 'Quad.easeOut'
        });

        if (info.grade !== this.lastComboGrade) {
          this.lastComboGrade = info.grade;
          this.comboGradeText.setText(info.grade).setTint(info.color);
          this.comboGradeBox.setStrokeStyle(2, info.color);
          this.gradePopTween?.stop();
          this.comboGradeBox.setScale(1.42);
          this.comboGradeText.setScale(1.48);
          this.gradePopTween = this.tweens.add({
            targets: [this.comboGradeBox, this.comboGradeText],
            scale: 1,
            duration: 170,
            ease: 'Back.easeOut'
          });
          if (info.tier >= 2) {
            this.spawnStyleRankSparkles(info.color);
          }
        }
      }

      if (info.grade === 'SS') {
        const ssPulse = Math.floor(this.time.now / 120) % 2 === 0;
        this.comboGradeText.setTint(ssPulse ? 0xffcf44 : 0xff55cc);
        this.comboGradeBox.setStrokeStyle(2, ssPulse ? 0xff55cc : 0xffcf44);
      }

      const ratio = Math.max(
        0,
        Math.min(1, snap.comboTimerRatio !== undefined ? snap.comboTimerRatio : snap.comboTimerMs / 2400)
      );
      const comboW = Math.round((isCompact ? 94 : 118) * ratio);
      if (this.lastComboBarW !== comboW) {
        this.lastComboBarW = comboW;
        this.comboBarFill.width = comboW;
      }
    } else if (this.comboContainer.visible) {
      this.comboContainer.setVisible(false);
      this.lastComboCount = 0;
      this.lastComboGrade = '';
      this.lastComboBarW = -1;
    }
  }

  private applyHeroPowerMode(
    slot: 0 | 1,
    superModeOn: boolean,
    corvidActive: boolean,
    meter: number,
    superThreshold: number,
    chargeRatio: number,
    encoreRatio: number,
    superActive: boolean,
    warnPulse: boolean,
    now: number
  ): void {
    const isP1 = slot === 0;
    const frame = isP1 ? this.p1Frame : this.p2Frame;
    const ui = isP1 ? this.p1PowerUi : this.p2PowerUi;
    const glyph = isP1 ? this.p1SpecialGlyph : this.p2SpecialGlyph;

    if (!superModeOn) {
      this.setHeroPowerUiVisible(ui, false);
      return;
    }

    // Productized P102: compact_crest vertical diamonds + concise tier tag
    this.setHeroPowerUiVisible(ui, true);
    const empowered = encoreRatio > 0 || superActive;
    const sFull = meter >= superThreshold;
    const sQuick = meter >= QUICK_SPECIAL_COST / SUPER_METER_MAX;
    const sPips = Math.floor(meter * 3 + 0.001);
    const blinkFast = Math.floor(now / 120) % 2 === 0;
    const blinkSlow = Math.floor(now / 220) % 2 === 0;
    const warnBlink = warnPulse && Math.floor(now / 90) % 2 === 0;

    for (let i = 0; i < 3; i++) {
      const pipIndex = 2 - i;
      const lit = encoreRatio > 0 || meter >= (pipIndex + 1) / 3 - 0.001;
      const col = warnBlink
        ? 0xff4444
        : encoreRatio > 0
          ? (blinkFast ? 0xffcf44 : 0x48e0f0)
          : chargeRatio > 0
            ? (blinkFast ? 0xffffff : 0xffcf44)
            : sFull
              ? (blinkSlow ? 0xffcf44 : 0xffffff)
              : lit
                ? 0x48e0f0
                : 0x1a2036;
      ui.crestGems[i].setFillStyle(col, 0.98).setStrokeStyle(1, lit ? 0xffcf44 : 0x05060e);
    }

    if (empowered) {
      ui.crestTag.setText('OVR!').setTint(blinkFast ? 0xffcf44 : 0x48e0f0);
    } else if (chargeRatio > 0) {
      ui.crestTag.setText('CHG').setTint(0xffffff);
    } else if (sFull) {
      ui.crestTag.setText(`MAX ${glyph}`).setTint(blinkSlow ? 0xffcf44 : 0xffffff);
    } else if (sQuick) {
      ui.crestTag.setText('SP').setTint(0x48e0f0);
    } else {
      ui.crestTag.setText('');
    }

    const fCol = warnBlink ? 0xff4444 : (empowered || sFull) ? 0xffcf44 : corvidActive ? 0xc084fc : sPips >= 1 ? 0x48e0f0 : 0x3b4466;
    const key = `2:${fCol}`;
    if (isP1 && this.lastP1FrameStroke !== key) { this.lastP1FrameStroke = key; frame.setStrokeStyle(2, fCol); }
    if (!isP1 && this.lastP2FrameStroke !== key) { this.lastP2FrameStroke = key; frame.setStrokeStyle(2, fCol); }
  }

  private updateCompactEnemyPanel(
    snap: HudSnapshot,
    twoPlayer: boolean,
    isRace: boolean,
    frameDeltaMs: number,
    now: number
  ): void {
    const hasEnemy = Boolean(snap.lastEnemy && (snap.lastEnemy.hp > 0 || snap.lastEnemy.isBoss));
    if (!hasEnemy || !snap.lastEnemy) {
      if (this.enemyHideTimer > 0) {
        this.enemyHideTimer -= frameDeltaMs > 0 ? frameDeltaMs : 16;
        if (this.enemyHideTimer <= 0) this.compactEnemyContainer.setVisible(false);
      } else {
        this.compactEnemyContainer.setVisible(false);
      }
      return;
    }

    const e = snap.lastEnemy;
    this.compactEnemyContainer.setVisible(true);
    this.enemyHideTimer = e.hp > 0 ? 2600 : Math.min(this.enemyHideTimer || 1400, 1400);

    const maxArmor = Math.min(MAX_ARMOR_PIPS, Math.max(0, Math.round(e.maxSuperArmor ?? 0)));
    const hasArmor = maxArmor > 0;
    const hasPortrait = !twoPlayer && this.hasBossOrEnemyPortrait(e.hudKey);
    const layoutKey = `${twoPlayer ? '2p' : '1p'}|${hasPortrait ? 'p' : 'n'}|${hasArmor ? 'a' : 'f'}|${isRace ? 'r' : 'b'}`;
    if (this.lastCompactLayoutKey !== layoutKey) {
      this.lastCompactLayoutKey = layoutKey;
      if (twoPlayer) {
        // Ultra-compact 136x15 centered top pill (clear of HUD_HEIGHT=56 & both weapon badges!)
        const topY = isRace ? 82 : 65;
        const barW = hasArmor ? 92 : 128;
        this.compactEnemyPanel.setPosition(CENTER_X, topY).setSize(136, 15);
        this.compactEnemyPortBox.setVisible(false);
        this.compactEnemyPort.setVisible(false);
        this.compactEnemyName.setPosition(CENTER_X - 64, topY - 6);
        this.compactEnemyBarTag.setPosition(CENTER_X + 64, topY - 6);
        this.compactEnemyHpBack.setPosition(CENTER_X - 64, topY + 4).setSize(barW, 5);
        this.compactEnemyHpMid.setPosition(CENTER_X - 64, topY + 4).setSize(barW, 3);
        this.compactEnemyHpTrail.setPosition(CENTER_X - 64, topY + 4).setSize(0, 3);
        this.compactEnemyHpTop.setPosition(CENTER_X - 64, topY + 4).setSize(barW, 3);
        for (let i = 0; i < this.compactArmorPips.length; i++) {
          this.compactArmorPips[i].setPosition(CENTER_X + 32 + i * 6, topY + 4).setSize(4, 3);
        }
      } else {
        // Smaller 1P top-right header bar: 148x26 (148x30 with boss armor pips)
        const barW = hasPortrait ? 113 : 138;
        const panelH = hasArmor ? 30 : 26;
        const panelY = hasArmor ? 23 : 21;
        this.compactEnemyPanel.setPosition(400, panelY).setSize(148, panelH);
        this.compactEnemyPortBox.setPosition(460, panelY).setSize(22, 22).setVisible(hasPortrait);
        this.compactEnemyPort.setPosition(460, panelY).setVisible(hasPortrait);
        this.compactEnemyName.setPosition(331, 11);
        this.compactEnemyBarTag.setPosition(hasPortrait ? 444 : 469, 11);
        this.compactEnemyHpBack.setPosition(331, 24).setSize(barW, 7);
        this.compactEnemyHpMid.setPosition(331, 24).setSize(barW, 5);
        this.compactEnemyHpTrail.setPosition(331, 24).setSize(0, 5);
        this.compactEnemyHpTop.setPosition(331, 24).setSize(barW, 5);
        for (let i = 0; i < this.compactArmorPips.length; i++) {
          this.compactArmorPips[i].setPosition(331 + i * 8, 32).setSize(5, 3);
        }
      }
    }

    const barW = twoPlayer ? (hasArmor ? 92 : 128) : (hasPortrait ? 113 : 138);
    const barH = twoPlayer ? 3 : 5;
    const trimmedName = e.name.slice(0, twoPlayer ? 10 : 11);
    if (this.lastEnemyName !== trimmedName) {
      this.lastEnemyName = trimmedName;
      this.compactEnemyName.setText(trimmedName);
    }
    if (hasPortrait && e.hudKey) {
      const ratio = e.hp / Math.max(1, e.maxHp);
      const isRoar = ratio < 0.4 || Boolean(e.armorActive);
      this.updateBossPortrait(this.compactEnemyPort, e.hudKey, isRoar, 20, 20);
      this.compactEnemyPortBox.setStrokeStyle(1, isRoar ? 0xef4444 : 0xf97316);
    }

    let midColor = 0x261014;
    let midW = 0;
    let topColor: number = ENEMY_BAR_COLORS[0];
    let topW = 0;
    let barTag = '';
    if (e.hp > 0) {
      const bars = Math.max(1, e.bars);
      const maxBarHp = e.maxHp / bars;
      const barIdx = Math.min(bars - 1, Math.max(0, Math.floor((e.hp - 0.01) / maxBarHp)));
      const inBar = e.hp - barIdx * maxBarHp;
      const frac = Math.max(0, Math.min(1, inBar / Math.max(1, maxBarHp)));
      midColor = barIdx > 0 ? ENEMY_BAR_COLORS[Math.min(3, barIdx - 1)] : 0x261014;
      midW = barIdx > 0 ? barW : 0;
      topColor = ENEMY_BAR_COLORS[Math.min(3, barIdx)];
      topW = Math.round(barW * frac);
      barTag = bars > 1 ? `x${barIdx + 1}` : '';
    }

    const prevTopW = this.lastEnemyTopW;
    this.lastEnemyTopW = topW;
    this.compactEnemyHpMid.setFillStyle(midColor).setSize(midW, barH);
    this.compactEnemyHpTop.setFillStyle(topColor).setSize(topW, barH);

    const enemyTrailKey = `c|${trimmedName}|${barTag}`;
    if (this.lastEnemyTrailKey !== enemyTrailKey) {
      this.lastEnemyTrailKey = enemyTrailKey;
      this.enemyTrailW = topW;
      this.enemyTrailHoldMs = 0;
    } else if (topW < this.enemyTrailW) {
      if (topW < prevTopW) this.enemyTrailHoldMs = 180;
      if (this.enemyTrailHoldMs > 0) this.enemyTrailHoldMs = Math.max(0, this.enemyTrailHoldMs - frameDeltaMs);
      else this.enemyTrailW = Math.max(topW, this.enemyTrailW - 0.11 * frameDeltaMs);
    } else {
      this.enemyTrailW = topW;
    }
    this.compactEnemyHpTrail.setVisible(this.enemyTrailW > topW + 0.5).setSize(Math.round(this.enemyTrailW), barH).setFillStyle(0xfff3b0, 0.92);
    this.compactEnemyBarTag.setText(barTag);

    const curArmor = Math.max(0, Math.round(e.superArmor ?? 0));
    const armorActive = Boolean(e.armorActive);
    const pulseGlow = armorActive && Math.floor(now / 110) % 2 === 0;
    for (let i = 0; i < this.compactArmorPips.length; i++) {
      const pip = this.compactArmorPips[i];
      const vis = i < maxArmor;
      pip.setVisible(vis);
      if (vis) {
        const filled = i < curArmor;
        pip.setFillStyle(filled ? (pulseGlow ? 0xffffff : armorActive ? 0x48e0f0 : 0xffcf44) : 0x14182a);
        pip.setStrokeStyle(1, filled ? 0x101324 : 0x47527c);
      }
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
    const superModeOn = !isRace;
    const superThreshold = corvidActive ? SUPER_COST_CORVID / SUPER_METER_MAX : 1;

    if (corvidActive !== this.lastCorvidActive) {
      this.lastCorvidActive = corvidActive;
      this.lastP1FrameStroke = '';
      this.lastP2FrameStroke = '';
      this.corvidBadge.setVisible(corvidActive);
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
    const hpDrainSpeed = 0.11;

    if (this.lastP1HpW !== p1HpW) {
      if (p1HpW < this.lastP1HpW) {
        this.p1TrailHoldMs = 180;
      }
      this.lastP1HpW = p1HpW;
      this.p1HpFill.width = p1HpW;
    }
    if (p1HpW >= this.p1TrailW) {
      this.p1TrailW = p1HpW;
    } else if (this.p1TrailHoldMs > 0) {
      this.p1TrailHoldMs = Math.max(0, this.p1TrailHoldMs - frameDeltaMs);
    } else {
      this.p1TrailW = Math.max(p1HpW, this.p1TrailW - hpDrainSpeed * frameDeltaMs);
    }
    this.p1HpTrail.setVisible(this.p1TrailW > p1HpW + 0.5);
    this.p1HpTrail.width = Math.round(this.p1TrailW);
    this.p1HpTrail.setFillStyle(0xff5555, 0.92);

    const p1RegenW = p1Mem.pendingRegen > 0
      ? Math.round(138 * Math.min(1, (p1Mem.hp + p1Mem.pendingRegen) / Math.max(1, p1Mem.maxHp)))
      : 0;
    this.p1HpGray.setVisible(p1RegenW > p1HpW);
    this.p1HpGray.width = p1RegenW;
    this.p1HpGray.setFillStyle(0xcbd5e1, 0.65);
    if (this.lastP1HpLow !== p1Low) {
      this.lastP1HpLow = p1Low;
      this.p1HpFill.setFillStyle(p1Low ? 0xff4444 : 0xffd633);
    }
    const p1SwapW = Math.round(20 * snap.p1SwapReady);
    const p1Ready = snap.p1SwapReady >= 1;
    if (this.lastP1SwapW !== p1SwapW) {
      this.lastP1SwapW = p1SwapW;
      this.p1SwapPip.width = p1SwapW;
    }
    if (this.lastP1SwapReady !== p1Ready) {
      this.lastP1SwapReady = p1Ready;
      this.p1SwapPip.setFillStyle(p1Ready ? 0x3be07e : 0xf59e0b);
      this.p1SwapLbl.setTint(p1Ready ? 0x3be07e : 0x7c86a8);
    }

    if (!isRace && true) {
      const a1 = Math.max(0, Math.min(1, snap.p1AssistReady ?? 1));
      const a1W = Math.round(18 * a1);
      if (this.lastP1AssistW !== a1W) {
        this.lastP1AssistW = a1W;
        this.p1AssistPip.width = a1W;
        this.p1AssistPip.setFillStyle(a1 >= 1 ? 0x48e0f0 : 0xf59e0b);
        this.p1AssistLbl.setTint(a1 >= 1 ? 0x48e0f0 : 0x7c86a8);
      }
    }
    this.applyHeroPowerMode(
      0,
      superModeOn,
      corvidActive,
      Math.max(0, Math.min(1, snap.p1SuperMeter ?? 1)),
      superThreshold,
      Math.max(0, Math.min(1, snap.p1SuperChargeRatio ?? 0)),
      Math.max(0, Math.min(1, snap.p1EncoreRatio ?? 0)),
      Boolean(snap.p1SuperActive),
      Boolean(snap.p1NeedStarPulse),
      now
    );

    this.updateBenchBars(p1, this.p1BenchBars, now);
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
        if (p2HpW < this.lastP2HpW) {
          this.p2TrailHoldMs = 180;
        }
        this.lastP2HpW = p2HpW;
        this.p2HpFill.width = p2HpW;
      }
      if (p2HpW >= this.p2TrailW) {
        this.p2TrailW = p2HpW;
      } else if (this.p2TrailHoldMs > 0) {
        this.p2TrailHoldMs = Math.max(0, this.p2TrailHoldMs - frameDeltaMs);
      } else {
        this.p2TrailW = Math.max(p2HpW, this.p2TrailW - hpDrainSpeed * frameDeltaMs);
      }
      this.p2HpTrail.setVisible(this.p2TrailW > p2HpW + 0.5);
      this.p2HpTrail.width = Math.round(this.p2TrailW);
      this.p2HpTrail.setFillStyle(0xff5555, 0.92);

      const p2RegenW = p2Mem.pendingRegen > 0
        ? Math.round(138 * Math.min(1, (p2Mem.hp + p2Mem.pendingRegen) / Math.max(1, p2Mem.maxHp)))
        : 0;
      this.p2HpGray.setVisible(p2RegenW > p2HpW);
      this.p2HpGray.width = p2RegenW;
      this.p2HpGray.setFillStyle(0xcbd5e1, 0.65);
      if (this.lastP2HpLow !== p2Low) {
        this.lastP2HpLow = p2Low;
        this.p2HpFill.setFillStyle(p2Low ? 0xff4444 : 0x48e0f0);
      }
      const p2SwapW = Math.round(20 * snap.p2SwapReady);
      const p2Ready = snap.p2SwapReady >= 1;
      if (this.lastP2SwapW !== p2SwapW) {
        this.lastP2SwapW = p2SwapW;
        this.p2SwapPip.width = p2SwapW;
      }
      if (this.lastP2SwapReady !== p2Ready) {
        this.lastP2SwapReady = p2Ready;
        this.p2SwapPip.setFillStyle(p2Ready ? 0x3be07e : 0xf59e0b);
        this.p2SwapLbl.setTint(p2Ready ? 0x3be07e : 0x7c86a8);
      }

      if (!isRace && true) {
        const a2 = Math.max(0, Math.min(1, snap.p2AssistReady ?? 1));
        const a2W = Math.round(18 * a2);
        if (this.lastP2AssistW !== a2W) {
          this.lastP2AssistW = a2W;
          this.p2AssistPip.width = a2W;
          this.p2AssistPip.setFillStyle(a2 >= 1 ? 0x48e0f0 : 0xf59e0b);
          this.p2AssistLbl.setTint(a2 >= 1 ? 0x48e0f0 : 0x7c86a8);
        }
      }
      this.applyHeroPowerMode(
        1,
        superModeOn,
        corvidActive,
        Math.max(0, Math.min(1, snap.p2SuperMeter ?? 1)),
        superThreshold,
        Math.max(0, Math.min(1, snap.p2SuperChargeRatio ?? 0)),
        Math.max(0, Math.min(1, snap.p2EncoreRatio ?? 0)),
        Boolean(snap.p2SuperActive),
        Boolean(snap.p2NeedStarPulse),
        now
      );

      this.updateBenchBars(p2, this.p2BenchBars, now);
      this.updateWeaponBadge(this.p2WeaponUi, snap.p2Weapon);
    } else if (this.p2WeaponUi.container.visible) {
      this.p2WeaponUi.container.setVisible(false);
    }

    // Subtle Low-HP edge pulse & gentle swap nudge (productized P08 edge_pulse)
    const p1Danger = p1Mem.hp > 0 && !p1Mem.ko && p1Pct <= 0.3;
    const p2Danger = p2.active && (() => {
      const m2 = sessionStore.getMember(1, p2.activeFighter);
      return m2.hp > 0 && !m2.ko && m2.hp / Math.max(1, m2.maxHp) <= 0.3;
    })();
    if (!p1Danger && !p2Danger) {
      this.lowHpEdgeLeft.setVisible(false);
      this.lowHpEdgeRight.setVisible(false);
      this.lowHpEdgeTop.setVisible(false);
      this.lowHpEdgeBottom.setVisible(false);
      this.p1SwapLbl.setTint(this.lastP1SwapReady ? 0x3be07e : 0x7c86a8);
      if (p2.active) this.p2SwapLbl.setTint(this.lastP2SwapReady ? 0x3be07e : 0x7c86a8);
    } else {
      const minPct = p1Danger ? p1Pct : 0.25;
      const freq = minPct <= 0.15 ? 0.008 : 0.005;
      const beat = 0.5 + 0.5 * Math.sin(now * freq);
      const edgeAlpha = 0.025 + beat * 0.08;
      this.lowHpEdgeLeft.setVisible(true).setAlpha(edgeAlpha);
      this.lowHpEdgeRight.setVisible(true).setAlpha(edgeAlpha);
      this.lowHpEdgeTop.setVisible(true).setAlpha(edgeAlpha * 0.72);
      this.lowHpEdgeBottom.setVisible(true).setAlpha(edgeAlpha * 0.72);
      if (p1Danger && p1Ready) this.p1SwapLbl.setTint(beat > 0.6 ? 0xffcf44 : 0x3be07e);
      else this.p1SwapLbl.setTint(this.lastP1SwapReady ? 0x3be07e : 0x7c86a8);
      if (p2Danger && this.lastP2SwapReady) this.p2SwapLbl.setTint(beat > 0.6 ? 0xffcf44 : 0x3be07e);
      else if (p2.active) this.p2SwapLbl.setTint(this.lastP2SwapReady ? 0x3be07e : 0x7c86a8);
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

    // ---- Productized P101: Smaller Top Enemy Bar (1P header / 2P slim centered pill) ----
    this.updateCompactEnemyPanel(snap, p2.active, isRace, frameDeltaMs, now);
  }
}
