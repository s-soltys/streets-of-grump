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
import { FIGHTER_MAP, PLAYABLE_IDS } from '../data/characters';
import { HERO_FRAMES, HERO_SHEET } from '../data/spriteFrames';
import { featureFlags } from '../systems/FeatureFlags';
import { formatPromptGlyph, gamepadToast, onControlsChange } from '../systems/GamepadToast';
import { InputManager } from '../systems/InputManager';
import {
  PortraitTalkController,
  resolvePortraitAnimKey
} from '../systems/PortraitTalkController';
import { sessionStore } from '../systems/SessionStore';
import { applyRetroCameraFilters, playStageWipeIn } from '../systems/CameraEffects';
import { isSceneTransitioning } from '../systems/SceneTransition';
import { settingsStore } from '../systems/SettingsStore';
import { launchStage } from '../systems/StageRouter';
import type { FighterId } from '../types/game';

interface RitualInitData {
  defeatedFighterIds?: FighterId[];
  stageId?: string;
}

interface CouncilLine {
  speaker: string;
  fighterId?: FighterId;
  portraitKey: string;
  side: 'left' | 'right';
  accentColor: number;
  text: string;
  mystic?: boolean;
}

type PerchSurface = 'branch' | 'brick' | 'railing' | 'ground';

interface PerchPoint {
  x: number;
  y: number;
  flipX: boolean;
  depth: number;
  scale: number;
}

interface PerchSlot extends PerchPoint {
  id: string;
  surface: PerchSurface;
  hopX: number;
  /** 1..8 selects the prioritized Pi Zero 2 W flock subset; 0 = standard mode only. */
  piPriority: number;
  /** Optional Act 4 landing perch so zero perched birds hide behind the upper banner. */
  act4Perch?: PerchPoint;
  isGrudgeCrow?: boolean;
}

type RavenState = 'perched' | 'hopping' | 'taking_off' | 'murmuration' | 'landing';

interface BezierFlight {
  p0x: number;
  p0y: number;
  p1x: number;
  p1y: number;
  p2x: number;
  p2y: number;
  elapsedMs: number;
  durationMs: number;
  landTriggered: boolean;
}

interface SanctuaryRaven {
  id: string;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  homePerch: PerchSlot;
  activePerch: PerchPoint;
  state: RavenState;
  behaviorTimerMs: number;
  baseScale: number;
  prevX: number;
  prevY: number;
  // Individual 3D murmuration ribbon parameters
  orbitRibbon: number;
  angleOffset: number;
  angularSpeed: number;
  radiusX: number;
  radiusY: number;
  centerY: number;
  bobFreq: number;
  bobAmp: number;
  weavePhase: number;
  takeoffDelayMs: number;
  landDelayMs: number;
  preferSoar: boolean;
  flight: BezierFlight | null;
  hopStartX: number;
  hopTargetX: number;
  hopElapsedMs: number;
  hopDurationMs: number;
}

interface OrbitingHeroFeather {
  sprite: Phaser.GameObjects.Sprite;
  heroIdx: number;
  angleOffset: number;
  speed: number;
}

const COUNCIL_LINES: CouncilLine[] = [
  {
    speaker: 'ELDER CORVID',
    portraitKey: 'portrait-corvid_elder',
    side: 'right',
    accentColor: 0xc084fc,
    mystic: true,
    text: 'CAW... WELCOME, STRANGELY BOUND WARRIORS. THE PARLIAMENT OF RAVENS AND CROWS SAW YOUR DEFEAT.'
  },
  {
    speaker: 'DANNY SEXBANG',
    fighterId: 'danny',
    portraitKey: 'portrait-danny',
    side: 'left',
    accentColor: 0x3fa9f5,
    text: 'WAIT... A MYSTICAL BERLIN CROW COUNCIL?! THIS IS THE MOST METAL YET WHOLESOME THING EVER!'
  },
  {
    speaker: 'ARIN HANSON',
    fighterId: 'arin',
    portraitKey: 'portrait-arin',
    side: 'left',
    accentColor: 0xf59e0b,
    text: 'IS THAT RAVEN JUDGING MY POSTURE? ALSO WHY DO I FEEL LIKE IT HOLDS A 40-YEAR GRUDGE?!'
  },
  {
    speaker: 'NINJA BRIAN',
    fighterId: 'brian',
    portraitKey: 'portrait-brian',
    side: 'left',
    accentColor: 0xe63946,
    text: '... (EXCHANGES A DEEP TELEPATHIC NOD WITH THE ELDER RAVEN.)'
  },
  {
    speaker: 'ARIN HANSON',
    fighterId: 'arin',
    portraitKey: 'portrait-arin',
    side: 'left',
    accentColor: 0xf59e0b,
    text: 'WAIT DID YOU TWO JUST TELEPATHICALLY BOND?! NOBODY TOLD ME CROWS HAD WI-FI!'
  },
  {
    speaker: 'ELDER CORVID',
    portraitKey: 'portrait-corvid_elder',
    side: 'right',
    accentColor: 0xc084fc,
    mystic: true,
    text: 'WE NEVER FORGET A LOYAL FRIEND OR A SHINY GIFT. YOUR HEARTS SHINE BRIGHTER THAN ANY CROWN!'
  },
  {
    speaker: 'ELDER CORVID',
    portraitKey: 'portrait-corvid_elder',
    side: 'right',
    accentColor: 0xfacc15,
    mystic: true,
    text: 'REMEMBER EVERY FRIEND AND FOE. STEP INTO THE RUNE CIRCLE AND CLAIM THE CORVID BLESSING!'
  }
];

type Phase = 'rescue' | 'council' | 'ritual' | 'complete';

// Calibrated pixel landmarks measured directly on clean crow-free bg-corvid-sanctuary.png (480x360)
const PORTRAIT_BASE_Y = 298;
const RUNE_CENTER_X = 239;
const RUNE_CENTER_Y = 304;
const RUNE_RX = 126;
const RUNE_RY = 37;

const ELDER_KEYSTONE_X = 240;
const ELDER_KEYSTONE_Y = 143;
const ELDER_HOVER_X = 240;
const ELDER_HOVER_Y = 166;
const ELDER_PEDESTAL_X = 240;
const ELDER_PEDESTAL_Y = 235;

const RAVEN_FOOT_ORIGIN_Y = 43 / 48;
const ELDER_FOOT_ORIGIN_Y = 72 / 80;
const FLIGHT_Y_OFFSET = -16;

// Exact warm amber lantern positions calibrated on bg-corvid-sanctuary.png
const LANTERN_COORDS: ReadonlyArray<readonly [number, number, number]> = [
  [105, 145, 56],
  [225, 107, 56],
  [360, 180, 48],
  [432, 174, 52]
];

// 17 pixel-calibrated architectural perches across oak boughs, brick walls, arch shoulders, rails & cobbles.
// High-canopy birds (#3, #4, #5) gracefully land onto lower courtyard/oak perches for Act 4 so ZERO birds
// are obscured by the sleek upper CORVID AWAKENING banner (y=10..74).
const PERCH_SLOTS: readonly PerchSlot[] = [
  {
    id: 'oak_trunk',
    surface: 'branch',
    x: 24,
    y: 99,
    flipX: false,
    depth: 135,
    scale: 0.92,
    hopX: 0,
    piPriority: 1
  },
  {
    id: 'oak_mid_left',
    surface: 'branch',
    x: 86,
    y: 106,
    flipX: false,
    depth: 140,
    scale: 0.94,
    hopX: 12,
    piPriority: 2
  },
  {
    id: 'oak_canopy_moon',
    surface: 'branch',
    x: 178,
    y: 68,
    flipX: false,
    depth: 132,
    scale: 0.88,
    hopX: 8,
    piPriority: 0,
    act4Perch: { x: 66, y: 278, flipX: false, depth: 278, scale: 1.02 }
  },
  {
    id: 'oak_canopy_center',
    surface: 'branch',
    x: 216,
    y: 78,
    flipX: true,
    depth: 134,
    scale: 0.88,
    hopX: 8,
    piPriority: 0,
    act4Perch: { x: 416, y: 276, flipX: true, depth: 276, scale: 1.02 }
  },
  {
    id: 'oak_canopy_tip',
    surface: 'branch',
    x: 264,
    y: 79,
    flipX: true,
    depth: 136,
    scale: 0.84,
    hopX: 0,
    piPriority: 0,
    act4Perch: { x: 132, y: 115, flipX: false, depth: 150, scale: 0.90 }
  },
  {
    id: 'oak_lower_limb',
    surface: 'branch',
    x: 150,
    y: 127,
    flipX: false,
    depth: 152,
    scale: 0.90,
    hopX: 10,
    piPriority: 3
  },
  {
    id: 'wall_low_left_a',
    surface: 'brick',
    x: 96,
    y: 212,
    flipX: false,
    depth: 202,
    scale: 0.98,
    hopX: 16,
    piPriority: 4
  },
  {
    id: 'wall_low_left_b',
    surface: 'brick',
    x: 132,
    y: 212,
    flipX: false,
    depth: 202,
    scale: 0.94,
    hopX: 14,
    piPriority: 0
  },
  {
    id: 'wall_mid_left',
    surface: 'brick',
    x: 160,
    y: 193,
    flipX: false,
    depth: 190,
    scale: 0.94,
    hopX: 10,
    piPriority: 0
  },
  {
    id: 'arch_shoulder_left',
    surface: 'brick',
    x: 194,
    y: 143,
    flipX: false,
    depth: 166,
    scale: 0.94,
    hopX: 0,
    piPriority: 0
  },
  {
    id: 'arch_shoulder_right',
    surface: 'brick',
    x: 286,
    y: 143,
    flipX: true,
    depth: 166,
    scale: 0.94,
    hopX: 0,
    piPriority: 5
  },
  {
    id: 'wall_right_a',
    surface: 'brick',
    x: 316,
    y: 193,
    flipX: true,
    depth: 190,
    scale: 0.96,
    hopX: 14,
    piPriority: 0
  },
  {
    id: 'wall_right_b',
    surface: 'brick',
    x: 344,
    y: 193,
    flipX: true,
    depth: 190,
    scale: 0.92,
    hopX: 10,
    piPriority: 0
  },
  {
    id: 'terrace_pier',
    surface: 'brick',
    x: 376,
    y: 108,
    flipX: true,
    depth: 150,
    scale: 0.92,
    hopX: 0,
    piPriority: 0
  },
  {
    id: 'iron_rail_mid',
    surface: 'railing',
    x: 404,
    y: 106,
    flipX: true,
    depth: 146,
    scale: 0.90,
    hopX: 12,
    piPriority: 6
  },
  {
    id: 'far_right_pillar',
    surface: 'brick',
    x: 460,
    y: 64,
    flipX: true,
    depth: 138,
    scale: 0.94,
    hopX: 0,
    piPriority: 7
  },
  {
    id: 'courtyard_grudge_crow',
    surface: 'ground',
    x: 382,
    y: 242,
    flipX: true,
    depth: 244,
    scale: 1.04,
    hopX: 20,
    piPriority: 8,
    isGrudgeCrow: true,
    act4Perch: { x: 388, y: 256, flipX: true, depth: 256, scale: 1.04 }
  }
];

/**
 * Interactive 4-Act Living Berlin Corvid Sanctuary centerpiece (480x360):
 *  Act 1) U8 Express aftermath rescue + swooping guide raven -> atmospheric Sanctuary Arrival.
 *  Act 2) Living Spiritual Council with full-body Elder Corvid on the Gothic arch keystone,
 *         17 (8 Pi) individually-behaving perched ravens (curious head-tilts, blinking, ruffling,
 *         two-footed hops, Arin's Grudge Crow, and Brian/Elder's synchronized telepathic nod!).
 *  Act 3) Staggered Bezier flock liftoff into a 3D depth-sorted murmuration vortex sweeping both
 *         behind and in front of Elder Corvid & levitating wind-blown heroes as carved floor runes ignite!
 *  Act 4) Smooth Bezier flock settle back onto architectural perches, Elder Corvid bowing on the
 *         carved stone pedestal, empowered heroes with permanent orbiting feathers, & zero-overlap banner.
 */
export class CorvidRitualScene extends Phaser.Scene {
  private inputMgr!: InputManager;
  private defeatedIds: FighterId[] = ['danny'];
  private phase: Phase = 'rescue';

  private phaseContainer!: Phaser.GameObjects.Container;
  private bgLayer!: Phaser.GameObjects.Container;
  private actorLayer!: Phaser.GameObjects.Container;
  private uiLayer!: Phaser.GameObjects.Container;

  private readonly phaseTweens = new Set<Phaser.Tweens.Tween>();
  private readonly phaseTimers = new Set<Phaser.Time.TimerEvent>();
  private readonly ephemeralFx = new Set<Phaser.GameObjects.GameObject>();
  private readonly murmurationScratch = { x: 0, y: 0, z: 0 };

  private lineIdx = 0;
  private charCount = 0;
  private typeDelayMs = 0;
  private lineDone = false;

  private readonly portraitTalk = new PortraitTalkController();

  private dlgGroup!: Phaser.GameObjects.Container;
  private speakerText!: Phaser.GameObjects.BitmapText;
  private bodyText!: Phaser.GameObjects.BitmapText;
  private lineCounterText!: Phaser.GameObjects.BitmapText;
  private portrait!: Phaser.GameObjects.Image;
  private portraitFrame!: Phaser.GameObjects.Rectangle;
  private nextHint!: Phaser.GameObjects.BitmapText;
  private titleBanner: Phaser.GameObjects.BitmapText | null = null;
  private titleBannerBg: Phaser.GameObjects.Rectangle | null = null;
  private rescueSkipHint: Phaser.GameObjects.BitmapText | null = null;
  private councilSkipHint: Phaser.GameObjects.BitmapText | null = null;
  private councilSkipBg: Phaser.GameObjects.Rectangle | null = null;
  private completeCtaText: Phaser.GameObjects.BitmapText | null = null;
  private completeCard: Phaser.GameObjects.Container | null = null;

  private sanctuaryHeroes: Phaser.GameObjects.Sprite[] = [];
  private heroShadows: Array<Phaser.GameObjects.Image | Phaser.GameObjects.Ellipse> = [];
  private heroAuras: Phaser.GameObjects.Container[] = [];
  private heroBasePositions: Array<{ x: number; y: number }> = [];
  private heroBeams: Phaser.GameObjects.Rectangle[] = [];
  private heroOrbitFeathers: OrbitingHeroFeather[] = [];

  private elderSprite: Phaser.GameObjects.Sprite | null = null;
  private elderShadow: Phaser.GameObjects.Ellipse | null = null;
  private elderHalo: Phaser.GameObjects.Container | null = null;
  private elderBaseY = ELDER_KEYSTONE_Y;
  private elderHoverActive = false;

  private ravens: SanctuaryRaven[] = [];
  private mistBands: Phaser.GameObjects.Rectangle[] = [];
  private lanternHalos: Phaser.GameObjects.Ellipse[] = [];
  private runeOuterGfx: Phaser.GameObjects.Graphics | null = null;
  private runeInnerGfx: Phaser.GameObjects.Graphics | null = null;
  private runeGlowLevel = 0;
  private runeTargetGlow = 0;
  private runePulseAngle = 0;

  private ritualAngle = 0;
  private ritualTimerMs = 0;
  private ritualLandingStarted = false;
  private lastAmbientCawMs = 0;
  private phaseGuardMs = 0;

  constructor() {
    super({ key: 'CorvidRitualScene' });
  }

  public init(data: RitualInitData): void {
    const activeDefault = sessionStore.state.players
      .filter((p) => p.active)
      .map((p) => p.activeFighter);
    this.defeatedIds = data?.defeatedFighterIds?.length ? data.defeatedFighterIds : activeDefault;
    this.phase = 'rescue';
    this.lineIdx = 0;
    this.charCount = 0;
    this.typeDelayMs = 0;
    this.lineDone = false;
    this.ritualAngle = 0;
    this.ritualTimerMs = 0;
    this.ritualLandingStarted = false;
    this.lastAmbientCawMs = 0;
    this.phaseTweens.clear();
    this.phaseTimers.clear();
    this.ephemeralFx.clear();
    this.sanctuaryHeroes = [];
    this.heroShadows = [];
    this.heroAuras = [];
    this.heroBasePositions = [];
    this.heroBeams = [];
    this.heroOrbitFeathers = [];
    this.ravens = [];
    this.mistBands = [];
    this.lanternHalos = [];
    this.elderSprite = null;
    this.elderShadow = null;
    this.elderHalo = null;
    this.elderHoverActive = false;
    this.runeOuterGfx = null;
    this.runeInnerGfx = null;
    this.runeGlowLevel = 0;
    this.runeTargetGlow = 0;
    this.runePulseAngle = 0;
    this.titleBanner = null;
    this.titleBannerBg = null;
    this.rescueSkipHint = null;
    this.councilSkipHint = null;
    this.councilSkipBg = null;
    this.completeCtaText = null;
    this.completeCard = null;
    this.phaseGuardMs = 300;
  }

  private getRescueSkipLabel(): string {
    return `CLICK / ${formatPromptGlyph('pause')} TO SKIP`;
  }

  private getCouncilSkipLabel(): string {
    return `${formatPromptGlyph('attack')}/CLICK: NEXT  ${formatPromptGlyph('pause')}: RITUAL`;
  }

  private getCompleteCtaLabel(): string {
    return `CLICK OR ${formatPromptGlyph('attack')}: FIGHT BAKI!`;
  }

  public create(): void {
    this.inputMgr = new InputManager(this);
    this.ensureCorvidAnimations();

    if (this.cameras?.main) {
      applyRetroCameraFilters(this, this.cameras.main);
      playStageWipeIn(this, this.cameras.main, 260);
    }

    const unsub = settingsStore.subscribe(() => {
      if (this.cameras?.main) applyRetroCameraFilters(this, this.cameras.main);
    });
    const detachToast = gamepadToast.attachToScene(this);
    const unsubPad = onControlsChange(() => {
      if (this.rescueSkipHint?.active) this.rescueSkipHint.setText(this.getRescueSkipLabel());
      if (this.councilSkipHint?.active) this.councilSkipHint.setText(this.getCouncilSkipLabel());
      if (this.completeCtaText?.active) this.completeCtaText.setText(this.getCompleteCtaLabel());
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsub();
      unsubPad();
      detachToast();
      this.stopPhaseTweensAndTimers();
      this.resetHeroTints();
    });

    window.dispatchEvent(new CustomEvent('sog:stage-change', { detail: 'W2: CORVID SANCTUARY' }));
    this.phaseContainer = this.add.container(0, 0);
    this.startRescuePhase();
  }

  /**
   * Defensively registers any `corvid-sanctuary:*` or `corvid-elder:*` clips not yet registered
   * by BootScene so all living behaviors work seamlessly with zero missing-animation warnings.
   */
  private ensureCorvidAnimations(): void {
    const ensure = (tex: string, name: string, frames: readonly number[], frameRate: number, repeat: number): void => {
      const key = `${tex}:${name}`;
      if (this.anims.exists(key) || !this.textures.exists(tex)) return;
      const maxFrame = Math.max(0, this.textures.get(tex).frameTotal - 2);
      const safe = frames.map((f) => Math.min(f, maxFrame));
      this.anims.create({
        key,
        frames: this.anims.generateFrameNumbers(tex, { frames: safe }),
        frameRate,
        repeat
      });
    };

    if (this.textures.exists('corvid-sanctuary')) {
      ensure('corvid-sanctuary', 'idle', [0, 0, 0, 1, 0, 0], 3, -1);
      ensure('corvid-sanctuary', 'tilt', [0, 2, 2, 0, 3, 3, 0], 4, 0);
      ensure('corvid-sanctuary', 'ruffle', [0, 4, 4, 0], 6, 0);
      ensure('corvid-sanctuary', 'caw', [4, 5, 5, 4, 0], 7, 0);
      ensure('corvid-sanctuary', 'hop', [6, 7, 7, 6, 0], 10, 0);
      ensure('corvid-sanctuary', 'liftoff', [8, 9, 10], 11, 0);
      ensure('corvid-sanctuary', 'land', [14, 9, 8, 4, 0], 10, 0);
      ensure('corvid-sanctuary', 'fly', [10, 11, 12, 13, 14, 15], 11, -1);
      ensure('corvid-sanctuary', 'soar', [12, 12, 15, 12, 14, 10], 8, -1);
    }

    if (this.textures.exists('corvid-elder')) {
      ensure('corvid-elder', 'idle', [0, 0, 0, 1, 0, 0], 3, -1);
      ensure('corvid-elder', 'nod', [0, 2, 2, 2, 0], 5, 0);
      ensure('corvid-elder', 'summon', [4, 5, 5, 4], 6, -1);
      ensure('corvid-elder', 'hover', [6, 7], 6, -1);
    }
  }

  private trackTween(config: Phaser.Types.Tweens.TweenBuilderConfig): Phaser.Tweens.Tween {
    const userComplete = config.onComplete;
    const tw = this.tweens.add({
      ...config,
      onComplete: (tween, targets, ...args: unknown[]) => {
        this.phaseTweens.delete(tween);
        if (typeof userComplete === 'function') {
          (userComplete as (...cbArgs: unknown[]) => void)(tween, targets, ...args);
        }
      }
    });
    this.phaseTweens.add(tw);
    return tw;
  }

  private trackTimer(delayMs: number, callback: () => void): Phaser.Time.TimerEvent {
    const ev = this.time.delayedCall(delayMs, () => {
      this.phaseTimers.delete(ev);
      callback();
    });
    this.phaseTimers.add(ev);
    return ev;
  }

  private trackEphemeralFx<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.ephemeralFx.add(obj);
    obj.once(Phaser.GameObjects.Events.DESTROY, () => {
      this.ephemeralFx.delete(obj);
    });
    return obj;
  }

  private stopPhaseTweensAndTimers(): void {
    // Strictly stop ONLY phase-local tweens/timers/ephemeral VFX so we NEVER kill playStageWipeIn's external Wipe filter tween!
    for (const tw of this.phaseTweens) {
      if (tw && tw.isPlaying()) tw.stop();
    }
    this.phaseTweens.clear();

    for (const ev of this.phaseTimers) {
      if (ev) ev.remove(false);
    }
    this.phaseTimers.clear();

    for (const fx of [...this.ephemeralFx]) {
      if (fx && fx.active) fx.destroy();
    }
    this.ephemeralFx.clear();
  }

  private resetHeroTints(): void {
    for (const hero of this.sanctuaryHeroes) {
      if (hero && hero.active) {
        hero.clearTint();
        hero.setTintMode(Phaser.TintModes.MULTIPLY);
      }
    }
  }

  private createGroundedShadow(
    x: number,
    y: number,
    w: number,
    h: number,
    alpha = 0.66
  ): Phaser.GameObjects.Image | Phaser.GameObjects.Ellipse {
    if (this.textures.exists('shadow-soft')) {
      return this.add.image(x, y, 'shadow-soft').setDisplaySize(w, h).setAlpha(alpha);
    }
    return this.add.ellipse(x, y, w * 0.84, h * 0.84, 0x05060e, alpha * 0.82);
  }

  private getSanctuaryBirdKey(): string {
    return this.textures.exists('corvid-sanctuary') ? 'corvid-sanctuary' : 'corvid';
  }

  private playBirdAnim(sprite: Phaser.GameObjects.Sprite, name: string, ignoreIfPlaying = false): void {
    const tex = sprite.texture.key;
    const key = `${tex}:${name}`;
    if (this.anims.exists(key)) {
      sprite.play(key, ignoreIfPlaying);
      return;
    }
    // Graceful fallback if running against legacy 4-frame corvid.png
    const fallback = name === 'fly' || name === 'soar' || name === 'liftoff' ? 'corvid:fly' : 'corvid:perch';
    if (this.anims.exists(fallback)) sprite.play(fallback, ignoreIfPlaying);
  }

  private playElderAnim(name: string, ignoreIfPlaying = false): void {
    if (!this.elderSprite || !this.elderSprite.active) return;
    const key = `corvid-elder:${name}`;
    if (this.anims.exists(key)) {
      this.elderSprite.play(key, ignoreIfPlaying);
    } else if (this.anims.exists('corvid:perch')) {
      this.elderSprite.play('corvid:perch', ignoreIfPlaying);
    }
  }

  // =========================================================================
  // ACT 1: U8 EXPRESS AFTERMATH & RESCUE -> GUIDE RAVEN TO SANCTUARY
  // =========================================================================

  private startRescuePhase(): void {
    this.phase = 'rescue';
    this.phaseGuardMs = 300;
    this.stopPhaseTweensAndTimers();
    this.phaseContainer.removeAll(true);
    this.mistBands = [];
    this.lanternHalos = [];
    this.ravens = [];
    this.heroOrbitFeathers = [];
    this.rescueSkipHint = null;
    this.councilSkipHint = null;
    this.completeCtaText = null;
    fmSynth.playTrack('cutscene');

    // Moody U8 tunnel aftermath with real road-ubahn tileSprite floor (480x360)
    this.phaseContainer.add(this.add.rectangle(CENTER_X, CENTER_Y, GAME_WIDTH, GAME_HEIGHT, 0x090812));
    if (this.textures.exists('sky-berlin-underground')) {
      this.phaseContainer.add(
        this.add.tileSprite(0, 55, GAME_WIDTH, 156, 'sky-berlin-underground').setOrigin(0, 0).setAlpha(0.55)
      );
    }
    if (this.textures.exists('mid-berlin-ubahn')) {
      this.phaseContainer.add(
        this.add.tileSprite(0, 48, GAME_WIDTH, 166, 'mid-berlin-ubahn').setOrigin(0, 0).setAlpha(0.46)
      );
    }
    if (this.textures.exists('road-ubahn')) {
      this.phaseContainer.add(
        this.add.tileSprite(0, 210, GAME_WIDTH, 150, 'road-ubahn').setOrigin(0, 0).setTint(0xaab0cc)
      );
    } else {
      this.phaseContainer.add(this.add.rectangle(CENTER_X, 286, GAME_WIDTH, 148, 0x161422));
    }
    this.phaseContainer.add([
      this.add.rectangle(CENTER_X, 212, GAME_WIDTH, 2, 0xef4444, 0.55),
      this.add.bitmapText(CENTER_X, 28, FONT_MED, 'U8 EXPRESS - AFTERMATH', 12).setOrigin(0.5).setTint(0xef4444)
    ]);

    const footOriginY = HERO_SHEET.footAnchorY / HERO_SHEET.frameHeight;
    const fallenIds = this.defeatedIds.filter((id) => PLAYABLE_IDS.includes(id));
    if (fallenIds.length === 0) fallenIds.push(PLAYABLE_IDS[0]);
    const rescuers = PLAYABLE_IDS.filter((id) => !fallenIds.includes(id));
    if (rescuers.length === 0) {
      rescuers.push(PLAYABLE_IDS[(PLAYABLE_IDS.indexOf(fallenIds[0]) + 1) % PLAYABLE_IDS.length]);
    }

    const fallenSprites: Phaser.GameObjects.Sprite[] = [];
    fallenIds.forEach((fid, idx) => {
      const fx = fallenIds.length === 1 ? CENTER_X : 192 + idx * 96;
      const sh = this.createGroundedShadow(fx, 280, 58, 15);
      const sp = this.add.sprite(fx, 278, FIGHTER_MAP[fid].textureKey, HERO_FRAMES.knockdown[0]);
      sp.setOrigin(0.5, footOriginY);
      this.phaseContainer.add([sh, sp]);
      fallenSprites.push(sp);
    });

    const rescueLabel = this.add.bitmapText(CENTER_X, 316, FONT_MED, '', 12).setOrigin(0.5).setTint(0xc084fc);
    this.phaseContainer.add(rescueLabel);

    rescuers.forEach((rid, idx) => {
      const fromLeft = idx % 2 === 0;
      const startX = fromLeft ? -48 : GAME_WIDTH + 48;
      const targetX = fromLeft ? 156 : GAME_WIDTH - 156;
      const ry = 274 + idx * 10;

      const sh = this.createGroundedShadow(startX, ry + 2, 50, 13);
      const sp = this.add.sprite(startX, ry, FIGHTER_MAP[rid].textureKey, HERO_FRAMES.walk[0]);
      sp.setOrigin(0.5, footOriginY);
      sp.setFlipX(!fromLeft);
      if (this.anims.exists(`${FIGHTER_MAP[rid].textureKey}:walk`)) {
        sp.play(`${FIGHTER_MAP[rid].textureKey}:walk`);
      }
      this.phaseContainer.add([sh, sp]);

      this.trackTween({
        targets: [sp, sh],
        x: targetX,
        duration: 880,
        ease: 'Power2',
        onComplete: () => {
          if (this.phase !== 'rescue') return;
          if (this.anims.exists(`${FIGHTER_MAP[rid].textureKey}:idle`)) {
            sp.play(`${FIGHTER_MAP[rid].textureKey}:idle`);
          }
          if (idx === 0) {
            const names = rescuers.map((r) => FIGHTER_MAP[r].shortName).join(' & ');
            rescueLabel.setText(`${names}: TO THE SANCTUARY!`);
            fallenSprites.forEach((fs, fi) => {
              fs.setTexture(FIGHTER_MAP[fallenIds[fi]].textureKey, HERO_FRAMES.pickup[0]);
            });
            fmSynth.sfx('corvid_caw');
            fmSynth.sfx('crow_wing_flap');

            // Guide raven swooping across the tunnel in graceful curved flight, shedding sacred feathers
            const birdKey = this.getSanctuaryBirdKey();
            const swooper = this.add.sprite(-36, 148, birdKey, birdKey === 'corvid-sanctuary' ? 10 : 2).setScale(1.06);
            this.playBirdAnim(swooper, 'fly');
            this.phaseContainer.add(swooper);

            this.trackTween({
              targets: swooper,
              x: GAME_WIDTH + 48,
              duration: 1320,
              ease: 'Sine.easeInOut',
              onUpdate: (tw) => {
                const p = tw.progress;
                swooper.y = Math.round(148 - Math.sin(p * Math.PI) * 52 - p * 26);
                swooper.setAngle(Math.round((0.5 - p) * 20));
              }
            });

            if (this.textures.exists('corvid-fx')) {
              for (let f = 0; f < 3; f++) {
                this.trackTimer(240 + f * 260, () => {
                  if (this.phase !== 'rescue' || !swooper.active) return;
                  const fth = this.trackEphemeralFx(
                    this.add.sprite(swooper.x - 8, swooper.y + 4, 'corvid-fx', f % 2).setScale(0.8)
                  );
                  this.phaseContainer.add(fth);
                  this.trackTween({
                    targets: fth,
                    y: fth.y + 52,
                    x: fth.x - 18,
                    angle: 110 * (f % 2 === 0 ? 1 : -1),
                    alpha: 0,
                    duration: 900,
                    onComplete: () => {
                      if (fth.active) fth.destroy();
                    }
                  });
                });
              }
            }

            this.trackTimer(1480, () => {
              if (this.phase === 'rescue') this.startCouncilPhase();
            });
          }
        }
      });
    });

    const rescueSkipBg = this.add
      .rectangle(CENTER_X, 344, 194, 14, 0x090714, 0.78)
      .setStrokeStyle(1, 0x4c3a6e, 0.45);
    const skipHint = this.add
      .bitmapText(CENTER_X, 344, FONT_SMALL, this.getRescueSkipLabel(), 8)
      .setOrigin(0.5)
      .setTint(0xc8d2f0)
      .setInteractive({ useHandCursor: true });
    skipHint.on(Phaser.Input.Events.POINTER_DOWN, () => {
      if (this.phase === 'rescue' && this.phaseGuardMs <= 0) this.startCouncilPhase();
    });
    this.rescueSkipHint = skipHint;
    this.phaseContainer.add([rescueSkipBg, skipHint]);
  }

  // =========================================================================
  // ACT 2: LIVING SANCTUARY ARRIVAL & SPIRITUAL COUNCIL WITH ELDER CORVID
  // =========================================================================

  private buildPrebakedRuneOverlay(): void {
    // Pre-bake soft layered violet-gold arcane floor glows ONCE (zero per-frame clear, zero harsh 1px CAD rings!)
    const outer = this.add.graphics().setAlpha(0);
    outer.fillStyle(0x581c87, 0.14);
    outer.fillEllipse(RUNE_CENTER_X, RUNE_CENTER_Y, RUNE_RX * 2.12, RUNE_RY * 2.12);
    outer.fillStyle(0x7e22ce, 0.16);
    outer.fillEllipse(RUNE_CENTER_X, RUNE_CENTER_Y, RUNE_RX * 1.92, RUNE_RY * 1.92);
    outer.fillStyle(0xc084fc, 0.10);
    outer.fillEllipse(RUNE_CENTER_X, RUNE_CENTER_Y, RUNE_RX * 1.62, RUNE_RY * 1.62);
    // Soft luminous glowing rune sparks around the carved stone circle perimeter
    for (let s = 0; s < 12; s++) {
      const a = -Math.PI * 0.5 + (s / 12) * Math.PI * 2;
      const px = RUNE_CENTER_X + Math.cos(a) * (RUNE_RX * 0.94);
      const py = RUNE_CENTER_Y + Math.sin(a) * (RUNE_RY * 0.94);
      const isGold = s % 2 === 0;
      outer.fillStyle(isGold ? 0xfacc15 : 0xc084fc, 0.22);
      outer.fillEllipse(px, py, 16, 6);
      outer.fillStyle(isGold ? 0xfef08a : 0xe9d5ff, 0.42);
      outer.fillEllipse(px, py, 6, 3);
    }
    this.bgLayer.add(outer);
    this.runeOuterGfx = outer;

    const inner = this.add.graphics().setAlpha(0);
    // Layered pulsing violet-gold inner sanctuary radiance (replaces harsh 1px geometric wireframe!)
    inner.fillStyle(0x9333ea, 0.16);
    inner.fillEllipse(RUNE_CENTER_X, RUNE_CENTER_Y, RUNE_RX * 1.46, RUNE_RY * 1.46);
    inner.fillStyle(0xfacc15, 0.11);
    inner.fillEllipse(RUNE_CENTER_X, RUNE_CENTER_Y, RUNE_RX * 1.08, RUNE_RY * 1.08);
    inner.fillStyle(0xfef08a, 0.14);
    inner.fillEllipse(RUNE_CENTER_X, RUNE_CENTER_Y, RUNE_RX * 0.64, RUNE_RY * 0.64);
    inner.fillStyle(0xe9d5ff, 0.12);
    inner.fillEllipse(RUNE_CENTER_X, RUNE_CENTER_Y, RUNE_RX * 0.36, RUNE_RY * 0.36);
    this.bgLayer.add(inner);
    this.runeInnerGfx = inner;
  }

  private startCouncilPhase(): void {
    this.phase = 'council';
    this.phaseGuardMs = 340;
    this.stopPhaseTweensAndTimers();
    this.phaseContainer.removeAll(true);

    this.sanctuaryHeroes = [];
    this.heroShadows = [];
    this.heroAuras = [];
    this.heroBasePositions = [];
    this.heroBeams = [];
    this.heroOrbitFeathers = [];
    this.ravens = [];
    this.mistBands = [];
    this.lanternHalos = [];
    this.elderSprite = null;
    this.elderShadow = null;
    this.elderHalo = null;
    this.elderHoverActive = false;
    this.runeOuterGfx = null;
    this.runeInnerGfx = null;
    this.runeGlowLevel = 0;
    this.runeTargetGlow = 0;
    this.ritualLandingStarted = false;
    this.titleBannerBg = null;
    this.rescueSkipHint = null;
    this.councilSkipBg = null;
    this.completeCtaText = null;
    this.completeCard = null;

    this.cameras?.main?.flash(220, 118, 72, 210);
    fmSynth.playTrack('corvid_sanctuary');

    // Ordered display layers inside phaseContainer:
    //   bgLayer -> actorLayer (depth-sorted dynamically!) -> uiLayer (always on top)
    this.bgLayer = this.add.container(0, 0);
    this.actorLayer = this.add.container(0, 0);
    this.uiLayer = this.add.container(0, 0);
    this.phaseContainer.add([this.bgLayer, this.actorLayer, this.uiLayer]);

    // 1. Clean crow-free Berlin Corvid Sanctuary backdrop (480x360)
    this.bgLayer.add(
      this.add.image(CENTER_X, CENTER_Y, 'bg-corvid-sanctuary').setDisplaySize(GAME_WIDTH, GAME_HEIGHT)
    );

    const piPerf = featureFlags.isEnabled('piPerformanceMode');
    if (featureFlags.isEnabled('enhancedAtmosphere')) {
      const starCount = piPerf ? 6 : 14;
      for (let i = 0; i < starCount; i++) {
        const star = this.add.rectangle(
          22 + Math.random() * (GAME_WIDTH - 44),
          18 + Math.random() * 78,
          2,
          2,
          0xfef08a,
          0.68
        );
        this.bgLayer.add(star);
        this.trackTween({
          targets: star,
          alpha: 0.14,
          duration: 900 + (i % 5) * 320,
          yoyo: true,
          repeat: -1
        });
      }

      for (const [lx, ly, size] of LANTERN_COORDS) {
        const halo = this.add.ellipse(lx, ly, size, size, 0xffcf5c, 0.16);
        this.bgLayer.add(halo);
        this.lanternHalos.push(halo);
      }

      const mistCount = piPerf ? 2 : 3;
      for (let m = 0; m < mistCount; m++) {
        const band = this.add.rectangle(100 + m * 140, 214 + m * 16, 180, 14, 0xc084fc, 0.075);
        this.bgLayer.add(band);
        this.mistBands.push(band);
      }
    }

    // Pre-baked carved cobblestone floor rune overlays aligned to (239, 304)
    this.buildPrebakedRuneOverlay();

    // 2. Spawn the Living Animated Flock (17 ravens standard / 8 prioritized ravens in Pi mode)
    const activeSlots = piPerf
      ? PERCH_SLOTS.filter((s) => s.piPriority > 0).sort((a, b) => a.piPriority - b.piPriority)
      : [...PERCH_SLOTS];
    this.spawnLivingFlock(activeSlots);

    // 3. Spawn Full-Body Elder Corvid gliding gracefully from the moonlit sky onto Central Arch Keystone (240, 143)!
    this.spawnElderCorvidArrival();

    // 4. Spawn ALL unlocked heroes staggering/walking cleanly into the courtyard above the dialogue box
    this.spawnSanctuaryHeroesArrival();

    // Sort actor layer immediately for clean initial frame depth
    this.actorLayer.sort('depth');

    // 5. UI Layer: Title banner with subtle dark contrast pill + Mystic Council Dialogue Box (y=250..346, h=96)
    this.titleBannerBg = this.add
      .rectangle(CENTER_X, 14, 248, 18, 0x0b0818, 0.78)
      .setStrokeStyle(1, 0x7e22ce, 0.52);
    this.titleBanner = this.add
      .bitmapText(CENTER_X, 14, FONT_MED, 'BERLIN CORVID SANCTUARY', 12)
      .setOrigin(0.5)
      .setTint(0xfacc15);
    this.uiLayer.add([this.titleBannerBg, this.titleBanner]);

    this.dlgGroup = this.add.container(0, 0).setAlpha(0);
    const dlgBox = this.add
      .rectangle(CENTER_X, PORTRAIT_BASE_Y, 456, 96, 0x130d24, 0.94)
      .setInteractive({ useHandCursor: true });
    dlgBox.setStrokeStyle(2, 0xa855f7);
    dlgBox.on(Phaser.Input.Events.POINTER_DOWN, () => {
      if (this.phase === 'council' && this.phaseGuardMs <= 0) this.advanceCouncil();
    });

    const portraitDim = 82;
    this.portraitFrame = this.add
      .rectangle(60, PORTRAIT_BASE_Y, portraitDim + 4, portraitDim + 4, 0x0b0816)
      .setStrokeStyle(2, 0xc084fc);
    this.portrait = this.add
      .image(60, PORTRAIT_BASE_Y, 'portrait-corvid_elder')
      .setDisplaySize(portraitDim, portraitDim);
    this.speakerText = this.add.bitmapText(112, 256, FONT_MED, '', 12).setTint(0xc084fc);
    this.lineCounterText = this.add
      .bitmapText(456, 258, FONT_SMALL, `1/${COUNCIL_LINES.length}`, 8)
      .setOrigin(1, 0)
      .setTint(0x9ca4c0);
    this.bodyText = this.add.bitmapText(112, 274, FONT_MED, '', 12).setMaxWidth(342).setTint(0xf4f1fb);
    this.nextHint = this.add
      .bitmapText(456, 336, FONT_SMALL, 'NEXT>', 8)
      .setOrigin(1, 0.5)
      .setTint(0xfacc15)
      .setVisible(false);
    this.trackTween({ targets: this.nextHint, alpha: 0.35, duration: 420, yoyo: true, repeat: -1 });
    this.dlgGroup.add([
      dlgBox,
      this.portraitFrame,
      this.portrait,
      this.speakerText,
      this.lineCounterText,
      this.bodyText,
      this.nextHint
    ]);
    this.uiLayer.add(this.dlgGroup);

    this.councilSkipBg = this.add
      .rectangle(CENTER_X, 353, 292, 13, 0x090714, 0.82)
      .setStrokeStyle(1, 0x5b3a8a, 0.45);
    this.councilSkipHint = this.add
      .bitmapText(CENTER_X, 353, FONT_SMALL, this.getCouncilSkipLabel(), 8)
      .setOrigin(0.5)
      .setTint(0xc8d2f0)
      .setInteractive({ useHandCursor: true });
    this.councilSkipHint.on(Phaser.Input.Events.POINTER_DOWN, () => {
      if (this.phase === 'council' && this.phaseGuardMs <= 0) this.startRitualPhase();
    });
    this.uiLayer.add([this.councilSkipBg, this.councilSkipHint]);

    // Smooth atmospheric fade-in of dialogue box right as heroes finish walking in (~340ms)
    this.trackTween({
      targets: this.dlgGroup,
      alpha: 1,
      duration: 280,
      delay: 260,
      ease: 'Quad.easeOut'
    });

    this.lineIdx = 0;
    this.loadCouncilLine();
  }

  private spawnLivingFlock(slots: readonly PerchSlot[]): void {
    const birdKey = this.getSanctuaryBirdKey();
    const isRichSheet = birdKey === 'corvid-sanctuary';
    const total = slots.length;

    // Order liftoff peel-off from outer canopy & far corners inward toward the central archway
    const takeoffOrder = slots
      .map((s, idx) => ({ idx, dist: Math.hypot(s.x - CENTER_X, s.y - 180) }))
      .sort((a, b) => b.dist - a.dist);
    const takeoffRank = new Map<number, number>();
    takeoffOrder.forEach((entry, rank) => takeoffRank.set(entry.idx, rank));

    const piPerf = featureFlags.isEnabled('piPerformanceMode');
    const staggerMs = piPerf ? 92 : 52;

    slots.forEach((slot, i) => {
      const shadowW = slot.surface === 'ground' ? 24 : 18;
      const shadow = this.add
        .ellipse(slot.x, slot.y + 1, shadowW, 5, 0x05060e, slot.surface === 'railing' ? 0.25 : 0.5)
        .setDepth(slot.depth - 0.5);
      this.actorLayer.add(shadow);

      const sprite = this.add
        .sprite(slot.x, slot.y, birdKey, 0)
        .setOrigin(0.5, isRichSheet ? RAVEN_FOOT_ORIGIN_Y : 0.85)
        .setScale(slot.scale)
        .setFlipX(slot.flipX)
        .setDepth(slot.depth);
      this.playBirdAnim(sprite, 'idle');
      this.actorLayer.add(sprite);

      const ribbon = i % 3;
      const rank = takeoffRank.get(i) ?? i;
      const raven: SanctuaryRaven = {
        id: slot.id,
        sprite,
        shadow,
        homePerch: slot,
        activePerch: {
          x: slot.x,
          y: slot.y,
          flipX: slot.flipX,
          depth: slot.depth,
          scale: slot.scale
        },
        state: 'perched',
        behaviorTimerMs: 380 + ((i * 271) % 1850),
        baseScale: slot.scale,
        prevX: slot.x,
        prevY: slot.y,
        orbitRibbon: ribbon,
        angleOffset: (i / Math.max(1, total)) * Math.PI * 2,
        angularSpeed: (ribbon === 1 ? -1 : 1) * (1.75 + (i % 5) * 0.14),
        radiusX: 118 + ribbon * 28 + (i % 3) * 10,
        radiusY: 28 + ribbon * 12,
        centerY: 162 + ribbon * 30,
        bobFreq: 1.5 + (i % 4) * 0.35,
        bobAmp: 10 + (i % 3) * 6,
        weavePhase: i * 0.9,
        takeoffDelayMs: 90 + rank * staggerMs,
        landDelayMs: 65 * Math.floor(i / 2),
        preferSoar: i % 3 === 1,
        flight: null,
        hopStartX: slot.x,
        hopTargetX: slot.x,
        hopElapsedMs: 0,
        hopDurationMs: 0
      };
      this.ravens.push(raven);
    });
  }

  private spawnElderCorvidArrival(): void {
    const hasElder = this.textures.exists('corvid-elder');
    const tex = hasElder ? 'corvid-elder' : this.getSanctuaryBirdKey();

    // Soft layered pulsing violet-gold glow behind Elder Corvid (zero harsh 1px CAD wireframe!)
    this.elderHalo = this.add
      .container(ELDER_KEYSTONE_X, ELDER_KEYSTONE_Y - 30, [
        this.add.ellipse(0, 0, 98, 84, 0x7e22ce, 0.24),
        this.add.ellipse(0, 0, 70, 60, 0xc084fc, 0.22),
        this.add.ellipse(0, 0, 44, 38, 0xfacc15, 0.20)
      ])
      .setAlpha(0)
      .setDepth(176);
    this.actorLayer.add(this.elderHalo);

    this.elderShadow = this.add
      .ellipse(ELDER_KEYSTONE_X, ELDER_KEYSTONE_Y + 1, 40, 8, 0x05060e, 0)
      .setDepth(177);
    this.actorLayer.add(this.elderShadow);

    this.elderSprite = this.add
      .sprite(ELDER_KEYSTONE_X, -34, tex, hasElder ? 6 : 2)
      .setOrigin(0.5, hasElder ? ELDER_FOOT_ORIGIN_Y : 0.85)
      .setScale(hasElder ? 1.0 : 1.35)
      .setDepth(178);
    if (hasElder) {
      this.playElderAnim('hover');
    } else {
      this.playBirdAnim(this.elderSprite, 'fly');
    }
    this.actorLayer.add(this.elderSprite);

    fmSynth.sfx('crow_wing_flap');
    this.elderBaseY = ELDER_KEYSTONE_Y;

    // Dramatic moonlit swoop-in onto the Central Gothic Archway Keystone (240, 143)
    this.trackTween({
      targets: this.elderSprite,
      y: ELDER_KEYSTONE_Y,
      duration: 620,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        if (!this.elderSprite || !this.elderSprite.active) return;
        if (this.phase === 'council') {
          this.elderSprite.setFrame(hasElder ? 4 : 0);
          this.trackTimer(150, () => {
            if (this.phase === 'council' && this.elderSprite?.active) {
              this.playElderAnim('idle');
            }
          });
        }
      }
    });
    this.trackTween({
      targets: this.elderShadow,
      alpha: 0.56,
      duration: 420,
      delay: 200,
      ease: 'Quad.easeOut'
    });
  }

  private spawnSanctuaryHeroesArrival(): void {
    const footOriginY = HERO_SHEET.footAnchorY / HERO_SHEET.frameHeight;
    const count = PLAYABLE_IDS.length;
    const spacing = count <= 3 ? 88 : Math.max(54, Math.floor(300 / Math.max(1, count - 1)));

    PLAYABLE_IDS.forEach((fid, idx) => {
      const spread = count === 1 ? 0 : (idx - (count - 1) / 2) * spacing;
      const targetX = Math.round(CENTER_X + spread);
      const targetY = Math.round(246 - Math.abs(idx - (count - 1) / 2) * 3);
      const startX = Math.max(-28, targetX - 78);

      const shadow = this.createGroundedShadow(startX, targetY + 2, 52, 14);
      shadow.setDepth(targetY - 1);
      this.actorLayer.add(shadow);
      this.heroShadows.push(shadow);

      // Soft pulsing violet-gold floor radiance beneath each empowered hero (zero harsh 1px CAD ring!)
      const aura = this.add
        .container(startX, targetY + 1, [
          this.add.ellipse(0, 0, 62, 18, 0x7e22ce, 0.24),
          this.add.ellipse(0, 0, 42, 12, 0xfacc15, 0.18)
        ])
        .setDepth(targetY - 0.5)
        .setVisible(false);
      this.actorLayer.add(aura);
      this.heroAuras.push(aura);

      const beam = this.add
        .rectangle(targetX, targetY - 62, 36, 132, 0xc084fc, 0)
        .setDepth(targetY - 0.6)
        .setVisible(false);
      this.actorLayer.add(beam);
      this.heroBeams.push(beam);

      const hero = this.add.sprite(startX, targetY, FIGHTER_MAP[fid].textureKey, HERO_FRAMES.walk[0]);
      hero.setOrigin(0.5, footOriginY);
      hero.setDepth(targetY);
      if (this.anims.exists(`${FIGHTER_MAP[fid].textureKey}:walk`)) {
        hero.play(`${FIGHTER_MAP[fid].textureKey}:walk`);
      }
      this.actorLayer.add(hero);
      this.sanctuaryHeroes.push(hero);
      this.heroBasePositions.push({ x: targetX, y: targetY });

      const wasDefeated = this.defeatedIds.includes(fid);
      this.trackTween({
        targets: [hero, shadow, aura],
        x: targetX,
        duration: 480 + idx * 55,
        ease: 'Quad.easeOut',
        onComplete: () => {
          if (this.phase !== 'council' || !hero.active) return;
          hero.setFlipX(targetX > CENTER_X + 12);
          if (wasDefeated) {
            // Brief battered catch-breath kneel before rising to face Elder Corvid
            hero.stop();
            hero.setFrame(HERO_FRAMES.pickup[0]);
            this.trackTimer(220, () => {
              if (this.phase === 'council' && hero.active && this.anims.exists(`${FIGHTER_MAP[fid].textureKey}:idle`)) {
                hero.play(`${FIGHTER_MAP[fid].textureKey}:idle`, true);
              }
            });
          } else if (this.anims.exists(`${FIGHTER_MAP[fid].textureKey}:idle`)) {
            hero.play(`${FIGHTER_MAP[fid].textureKey}:idle`, true);
          }
        }
      });
    });
  }

  /**
   * Smooth vowel/syllable-aware 4-frame portrait & full-body Elder Corvid sync via PortraitTalkController:
   *  - Smooth 0->1->2->1->0 mouth/beak envelope while typing (zero f3 strobing mid-sentence!)
   *  - Ninja Brian rests calmly on f0 with natural upper-eyelid blinks only
   *  - Elder Corvid ONLY holds calm non-strobing f3 prophecy AFTER its final line finishes typing!
   */
  private syncCouncilPortraitAndElder(dtMs: number): void {
    const line = COUNCIL_LINES[this.lineIdx];
    if (!line) return;

    const frame = this.portraitTalk.update(dtMs, line.text, this.charCount, this.lineDone);
    const animKey = resolvePortraitAnimKey(this, line.portraitKey);
    const isElderFinalLine = line.speaker === 'ELDER CORVID' && this.lineIdx === COUNCIL_LINES.length - 1;

    if (animKey) {
      if (this.portrait.texture.key !== animKey || Number(this.portrait.frame.name) !== frame) {
        this.portrait.setTexture(animKey, frame);
        this.portrait.setDisplaySize(82, 82);
      }
    } else if (this.portrait.texture.key !== line.portraitKey) {
      this.portrait.setTexture(line.portraitKey);
      this.portrait.setDisplaySize(82, 82);
    }
    this.portrait.y = PORTRAIT_BASE_Y;

    // Sync full-body Elder Corvid sprite cleanly during Elder's lines
    if (
      line.speaker === 'ELDER CORVID' &&
      this.elderSprite?.active &&
      this.textures.exists('corvid-elder') &&
      this.elderSprite.y >= ELDER_KEYSTONE_Y - 2
    ) {
      if (!this.lineDone) {
        const targetFrame = this.portraitTalk.isMouthOpen() ? 3 : 0;
        if (this.elderSprite.anims.isPlaying) this.elderSprite.stop();
        if (Number(this.elderSprite.frame.name) !== targetFrame) {
          this.elderSprite.setFrame(targetFrame);
        }
      } else if (isElderFinalLine) {
        this.playElderAnim('summon', true);
      } else {
        this.playElderAnim('idle', true);
      }
    }
  }

  private loadCouncilLine(): void {
    const line = COUNCIL_LINES[this.lineIdx];
    if (!line) {
      this.startRitualPhase();
      return;
    }
    this.charCount = 0;
    this.typeDelayMs = 24;
    this.lineDone = false;
    const isElderFinalLine = line.speaker === 'ELDER CORVID' && this.lineIdx === COUNCIL_LINES.length - 1;
    // Hold calm non-strobing f3 ONLY after Elder Corvid's final prophecy line finishes typing!
    this.portraitTalk.startLine(line.portraitKey, line.text, isElderFinalLine ? 3 : 0);
    this.nextHint.setVisible(false);

    if (line.speaker === 'ELDER CORVID') fmSynth.sfx('corvid_caw');

    const leftSide = line.side === 'left';
    const animKey = resolvePortraitAnimKey(this, line.portraitKey);
    this.portrait.setTexture(animKey ?? line.portraitKey, animKey ? 0 : undefined);
    this.portrait.setDisplaySize(Math.min(82, PORTRAIT_SIZE), Math.min(82, PORTRAIT_SIZE));

    const px = leftSide ? 60 : GAME_WIDTH - 60;
    const rightEdgeX = leftSide ? 456 : 368;
    this.portraitFrame.setPosition(px, PORTRAIT_BASE_Y).setStrokeStyle(2, line.accentColor);
    this.portrait.setPosition(px, PORTRAIT_BASE_Y);
    this.speakerText.setPosition(leftSide ? 112 : 22, 256).setText(line.speaker).setTint(line.accentColor);
    this.lineCounterText.setPosition(rightEdgeX, 258).setText(`${this.lineIdx + 1}/${COUNCIL_LINES.length}`);
    this.nextHint.setPosition(rightEdgeX, 336);
    this.bodyText.setPosition(leftSide ? 112 : 22, 274).setText('');

    this.triggerCouncilBeat(this.lineIdx);
  }

  /**
   * Hand-crafted living character & flock reaction beats for every single Council line!
   */
  private triggerCouncilBeat(idx: number): void {
    const heroById = (fid: FighterId): Phaser.GameObjects.Sprite | null => {
      const i = PLAYABLE_IDS.indexOf(fid);
      return i >= 0 ? (this.sanctuaryHeroes[i] ?? null) : null;
    };

    if (idx === 0) {
      // Elder greets the heroes: nearby archway/wall ravens perk up, turn toward party, and ruffle/tilt
      this.ravens.forEach((r, i) => {
        if (r.state === 'perched' && i % 4 === 0) {
          this.playBirdAnim(r.sprite, i % 8 === 0 ? 'ruffle' : 'tilt');
        }
      });
      return;
    }

    if (idx === 1) {
      // Danny: "MOST METAL YET WHOLESOME THING EVER!" -> joyful victory fist-raise + little hop
      const danny = heroById('danny');
      if (danny && danny.active) {
        const baseY = this.heroBasePositions[PLAYABLE_IDS.indexOf('danny')]?.y ?? danny.y;
        danny.stop();
        danny.setFrame(HERO_FRAMES.victory[0]);
        this.trackTween({
          targets: danny,
          y: baseY - 7,
          duration: 180,
          yoyo: true,
          ease: 'Sine.easeOut',
          onComplete: () => {
            if (this.phase === 'council' && danny.active) {
              this.trackTimer(320, () => {
                if (this.phase === 'council' && danny.active && this.anims.exists('hero-danny:idle')) {
                  danny.play('hero-danny:idle', true);
                }
              });
            }
          }
        });
      }
      // Left oak ravens tilt heads curiously down toward Danny!
      this.ravens.forEach((r) => {
        if (r.state === 'perched' && r.sprite.x < 170) {
          r.sprite.setFlipX(false);
          this.playBirdAnim(r.sprite, 'tilt');
        }
      });
      return;
    }

    if (idx === 2) {
      // Arin: "IS THAT RAVEN JUDGING MY POSTURE? 40-YEAR GRUDGE?!"
      // The courtyard Grudge Crow hops cheeks-first right up beside Arin, tilts hard, and caws at him!
      const grudge = this.ravens.find((r) => r.homePerch.isGrudgeCrow);
      const arin = heroById('arin');
      if (grudge && grudge.state === 'perched') {
        grudge.sprite.setFlipX(true);
        this.startRavenHop(grudge, Math.max(354, grudge.sprite.x - 16), 290);
        this.trackTimer(340, () => {
          if (this.phase !== 'council' || !grudge.sprite.active) return;
          this.startRavenHop(grudge, Math.max(344, grudge.sprite.x - 12), 260);
          this.trackTimer(320, () => {
            if (this.phase !== 'council' || !grudge.sprite.active) return;
            this.playBirdAnim(grudge.sprite, 'tilt');
            this.trackTimer(460, () => {
              if (this.phase !== 'council' || !grudge.sprite.active) return;
              this.playBirdAnim(grudge.sprite, 'caw');
              fmSynth.sfx('corvid_caw');
            });
          });
        });
      }
      if (arin && arin.active) {
        arin.setFlipX(false); // Turns right to glare back at the Grudge Crow!
        arin.stop();
        arin.setFrame(HERO_FRAMES.hurt[0]);
        this.trackTimer(360, () => {
          if (this.phase !== 'council' || !arin.active) return;
          arin.setFrame(HERO_FRAMES.special_def[0]);
          this.trackTimer(520, () => {
            if (this.phase === 'council' && arin.active && this.anims.exists('hero-arin:idle')) {
              arin.play('hero-arin:idle', true);
            }
          });
        });
      }
      return;
    }

    if (idx === 3) {
      // Ninja Brian: "... (EXCHANGES A DEEP TELEPATHIC NOD WITH THE ELDER RAVEN.)"
      const brian = heroById('brian');
      if (brian && brian.active) {
        const bBaseY = this.heroBasePositions[PLAYABLE_IDS.indexOf('brian')]?.y ?? brian.y;
        brian.stop();
        brian.setFrame(HERO_FRAMES.victory[0]); // Iconic stoic crossed-arms Ninja Brian stance!
        this.trackTimer(220, () => {
          if (this.phase !== 'council') return;
          // Synchronized solemn telepathic nod between Ninja Brian and Elder Corvid!
          if (this.elderSprite?.active) this.playElderAnim('nod');
          this.trackTween({
            targets: brian,
            y: bBaseY + 2,
            duration: 280,
            yoyo: true,
            ease: 'Sine.easeInOut'
          });
          // Subtle psychic violet-gold glint arc connecting Brian & Elder Corvid
          const glint = this.trackEphemeralFx(
            this.add.ellipse(CENTER_X, 148, 22, 22, 0xfacc15, 0.42).setDepth(260)
          );
          this.actorLayer.add(glint);
          this.trackTween({
            targets: glint,
            scale: 2.1,
            alpha: 0,
            duration: 520,
            ease: 'Quad.easeOut',
            onComplete: () => {
              if (glint.active) glint.destroy();
            }
          });
        });
      }
      // Flanking ravens pause respectfully
      this.ravens.forEach((r) => {
        if (r.state === 'perched') {
          r.behaviorTimerMs = Math.max(r.behaviorTimerMs, 1600);
          this.playBirdAnim(r.sprite, 'idle', true);
        }
      });
      return;
    }

    if (idx === 4) {
      // Arin: "WAIT DID YOU TWO JUST TELEPATHICALLY BOND?! NOBODY TOLD ME CROWS HAD WI-FI!"
      const arin = heroById('arin');
      if (arin && arin.active) {
        const aBaseY = this.heroBasePositions[PLAYABLE_IDS.indexOf('arin')]?.y ?? arin.y;
        arin.setFlipX(true); // Turns left toward Brian & Elder!
        arin.stop();
        arin.setFrame(HERO_FRAMES.special_def[0]);
        this.trackTween({
          targets: arin,
          y: aBaseY - 6,
          duration: 160,
          yoyo: true,
          ease: 'Sine.easeOut',
          onComplete: () => {
            if (this.phase === 'council' && arin.active) {
              this.trackTimer(280, () => {
                if (this.phase === 'council' && arin.active && this.anims.exists('hero-arin:idle')) {
                  arin.play('hero-arin:idle', true);
                }
              });
            }
          }
        });
      }
      // Nearby wall ravens tilt heads in cheeky unison at Arin's Wi-Fi remark
      this.ravens.forEach((r, i) => {
        if (r.state === 'perched' && i % 3 === 1) {
          this.playBirdAnim(r.sprite, 'tilt');
        }
      });
      return;
    }

    if (idx === 5) {
      // Elder Corvid: warm tribute to loyal friends & shiny gifts
      if (this.elderSprite?.active) this.playElderAnim('nod');
      this.ravens.forEach((r, i) => {
        if (r.state === 'perched' && i % 3 === 0) {
          this.trackTimer(80 + i * 28, () => {
            if (this.phase === 'council' && r.state === 'perched' && r.sprite.active) {
              this.playBirdAnim(r.sprite, 'ruffle');
            }
          });
        }
      });
      return;
    }

    if (idx === 6) {
      // Elder's climactic call to step into the rune circle: runes flicker awake + flock coils to launch!
      this.runeTargetGlow = 0.28;
      if (this.elderHalo) {
        this.trackTween({
          targets: this.elderHalo,
          alpha: 0.65,
          duration: 420,
          ease: 'Quad.easeOut'
        });
      }
      this.ravens.forEach((r, i) => {
        if (r.state === 'perched') {
          this.trackTimer(120 + i * 35, () => {
            if (this.phase === 'council' && r.state === 'perched' && r.sprite.active) {
              this.playBirdAnim(r.sprite, 'ruffle');
            }
          });
        }
      });
    }
  }

  private advanceCouncil(): void {
    const line = COUNCIL_LINES[this.lineIdx];
    if (!line) return;
    if (!this.lineDone) {
      this.charCount = line.text.length;
      this.bodyText.setText(line.text);
      this.lineDone = true;
      this.nextHint.setVisible(true);
    } else {
      fmSynth.sfx('menu_move');
      this.lineIdx += 1;
      this.loadCouncilLine();
    }
  }

  // =========================================================================
  // ACT 3: STAGGERED FLOCK LIFTOFF & 3D DEPTH-SORTED AWAKENING VORTEX
  // =========================================================================

  private computeHeroRitualPositions(): Array<{ x: number; y: number }> {
    const count = PLAYABLE_IDS.length;
    if (count === 1) return [{ x: CENTER_X, y: 314 }];
    if (count === 2) {
      return [
        { x: CENTER_X - 58, y: 310 },
        { x: CENTER_X + 58, y: 310 }
      ];
    }
    if (count === 3) {
      // Heroic V-formation inside carved stone circle (center hero clear below Elder on pedestal!)
      return [
        { x: 162, y: 306 },
        { x: 240, y: 326 },
        { x: 318, y: 306 }
      ];
    }
    // Dynamic arc supporting future Heroes #4..#6 inside the 252px-wide rune circle
    const out: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const angle = Math.PI * (0.14 + t * 0.72); // smooth forward-facing semicircle
      out.push({
        x: Math.round(RUNE_CENTER_X - Math.cos(angle) * 102),
        y: Math.round(RUNE_CENTER_Y + Math.sin(angle) * 24)
      });
    }
    return out;
  }

  private startRitualPhase(): void {
    this.phase = 'ritual';
    this.phaseGuardMs = 340;
    this.ritualTimerMs = 0;
    this.ritualLandingStarted = false;
    this.stopPhaseTweensAndTimers();
    this.resetHeroTints();

    this.dlgGroup.setVisible(false);
    this.councilSkipHint?.setVisible(false);
    this.councilSkipBg?.setVisible(false);

    // Permanently unlock Corvid Sanctuary Awakening & restore full party HP!
    sessionStore.unlockStoryNode('berlin_corvid_ritual', 'corvid_awakening');
    sessionStore.healWholeParty();

    fmSynth.sfx('corvid_caw');
    fmSynth.sfx('crow_flock');

    // Light up the dormant carved cobblestone rune circle progressively
    this.runeTargetGlow = 1.0;

    // 1. Elder Corvid spreads wings wide, lifts off Arch Keystone (240,143), & hovers chanting at (240,166)!
    if (this.elderSprite?.active) {
      this.playElderAnim('summon');
      this.elderSprite.setDepth(275);
      if (this.elderHalo) {
        this.elderHalo.setPosition(ELDER_HOVER_X, ELDER_HOVER_Y - 26).setDepth(274).setAlpha(0.58);
        this.trackTween({
          targets: this.elderHalo,
          alpha: 0.95,
          scaleX: 1.16,
          scaleY: 1.16,
          duration: 580,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut'
        });
      }
      if (this.elderShadow) {
        this.trackTween({ targets: this.elderShadow, alpha: 0.14, duration: 360 });
      }
      this.trackTween({
        targets: this.elderSprite,
        x: ELDER_HOVER_X,
        y: ELDER_HOVER_Y,
        duration: 520,
        ease: 'Sine.easeInOut',
        onComplete: () => {
          if (this.phase === 'ritual' && this.elderSprite?.active) {
            this.elderBaseY = ELDER_HOVER_Y;
            this.elderHoverActive = true;
            this.playElderAnim('hover');
          }
        }
      });
    }

    // 2. Soft expanding arcane glow waves centered precisely on carved cobblestone circle (239, 304)
    for (let i = 0; i < 3; i++) {
      const ring = this.trackEphemeralFx(
        this.add
          .ellipse(RUNE_CENTER_X, RUNE_CENTER_Y, 88 + i * 42, 26 + i * 11, i === 1 ? 0xfacc15 : 0x9333ea, 0.16)
      );
      this.bgLayer.add(ring);
      this.trackTween({
        targets: ring,
        scaleX: 1.85 + i * 0.25,
        scaleY: 1.85 + i * 0.25,
        alpha: 0,
        duration: 1450,
        delay: i * 240,
        repeat: 1,
        onComplete: () => {
          if (ring.active) ring.destroy();
        }
      });
    }

    // 3. Heroes walk smoothly into the carved rune circle -> charge -> wind-blown levitation -> empowered victory!
    const targets = this.computeHeroRitualPositions();
    this.sanctuaryHeroes.forEach((hero, i) => {
      const fid = PLAYABLE_IDS[i];
      const pos = targets[i];
      this.heroBasePositions[i] = { x: pos.x, y: pos.y };
      const shadow = this.heroShadows[i];
      const aura = this.heroAuras[i];
      const beam = this.heroBeams[i];

      hero.setFlipX(pos.x > CENTER_X + 12);
      hero.setDepth(pos.y);
      if (this.anims.exists(`${FIGHTER_MAP[fid].textureKey}:walk`)) {
        hero.play(`${FIGHTER_MAP[fid].textureKey}:walk`, true);
      }

      this.trackTween({
        targets: hero,
        x: pos.x,
        y: pos.y,
        duration: 500,
        ease: 'Quad.easeOut',
        onComplete: () => {
          if (this.phase !== 'ritual' || !hero.active) return;
          if (this.anims.exists(`${FIGHTER_MAP[fid].textureKey}:special_def`)) {
            hero.play(`${FIGHTER_MAP[fid].textureKey}:special_def`, true);
          }
        }
      });

      if (shadow) {
        shadow.setDepth(pos.y - 1);
        this.trackTween({ targets: shadow, x: pos.x, y: pos.y + 2, duration: 500, ease: 'Quad.easeOut' });
      }
      if (aura) {
        aura.setVisible(true).setDepth(pos.y - 0.5);
        this.trackTween({ targets: aura, x: pos.x, y: pos.y + 1, duration: 500, ease: 'Quad.easeOut' });
      }
      if (beam) {
        beam.setPosition(pos.x, pos.y - 62).setDepth(pos.y - 0.6).setVisible(true);
      }
    });

    // 4. Staggered Organic Flock Liftoff (ravens peel off their perches one by one!)
    let cawCalls = 0;
    this.ravens.forEach((r) => {
      this.trackTimer(r.takeoffDelayMs, () => {
        if (this.phase !== 'ritual' || !r.sprite.active) return;
        this.launchRavenIntoMurmuration(r);
        fmSynth.sfx('crow_wing_flap');
        if (cawCalls < 3 && (r.orbitRibbon === 0 || r.homePerch.isGrudgeCrow)) {
          cawCalls += 1;
          fmSynth.sfx('corvid_caw');
        }
      });
    });

    // 5. Climax Awakening Surge + Hero Wind-Blown Levitation (1120ms..2120ms)
    this.trackTimer(1120, () => {
      if (this.phase !== 'ritual') return;
      fmSynth.sfx('corvid_awaken');
      this.cameras?.main?.flash(300, 196, 152, 255);

      this.sanctuaryHeroes.forEach((hero, i) => {
        if (!hero.active) return;
        const basePos = this.heroBasePositions[i];
        const shadow = this.heroShadows[i];
        const beam = this.heroBeams[i];

        // Frame 12 (HERO_FRAMES.jump[1]) gives capes & scarves a natural wind-blown levitation silhouette!
        hero.stop();
        hero.setFrame(HERO_FRAMES.jump[1]);
        hero.setTint(0xe9d5ff);

        this.trackTween({
          targets: hero,
          y: basePos.y - 14,
          duration: 460,
          ease: 'Sine.easeOut',
          yoyo: true,
          hold: 160,
          onComplete: () => {
            if (this.phase !== 'ritual' || !hero.active) return;
            const fid = PLAYABLE_IDS[i];
            hero.clearTint();
            hero.setTintMode(Phaser.TintModes.MULTIPLY);
            hero.y = basePos.y;
            if (this.anims.exists(`${FIGHTER_MAP[fid].textureKey}:victory`)) {
              hero.play(`${FIGHTER_MAP[fid].textureKey}:victory`, true);
            } else {
              hero.setFrame(HERO_FRAMES.victory[0]);
            }
          }
        });

        if (shadow) {
          this.trackTween({
            targets: shadow,
            scaleX: shadow.scaleX * 0.78,
            scaleY: shadow.scaleY * 0.78,
            alpha: 0.42,
            duration: 460,
            yoyo: true,
            hold: 160
          });
        }
        if (beam) {
          this.trackTween({
            targets: beam,
            alpha: 0.22,
            duration: 360,
            yoyo: true,
            hold: 260,
            onComplete: () => {
              if (beam.active) beam.setVisible(false);
            }
          });
        }
      });
    });

    // 6. Activate permanent orbiting spectral feathers around each hero on touchdown (2120ms)
    this.trackTimer(2120, () => {
      if (this.phase !== 'ritual') return;
      fmSynth.sfx('land_thud');
      this.spawnHeroOrbitFeathers();
    });

    // 7. Rising iridescent violet & gold feather shower throughout the climax
    if (this.textures.exists('corvid-fx')) {
      const featherCount = featureFlags.isEnabled('piPerformanceMode') ? 10 : 20;
      for (let i = 0; i < featherCount; i++) {
        this.trackTimer(260 + i * 95, () => {
          if (this.phase !== 'ritual' || !this.actorLayer?.active) return;
          const fx = this.trackEphemeralFx(
            this.add
              .sprite(
                112 + Math.random() * 256,
                RUNE_CENTER_Y + (Math.random() - 0.5) * 38,
                'corvid-fx',
                i % 3 === 0 ? 1 : 0
              )
              .setScale(0.82 + Math.random() * 0.28)
              .setDepth(260 + Math.random() * 110)
          );
          this.actorLayer.add(fx);
          this.trackTween({
            targets: fx,
            y: fx.y - 135 - Math.random() * 75,
            x: fx.x + (Math.random() - 0.5) * 84,
            angle: (Math.random() - 0.5) * 210,
            alpha: 0,
            duration: 1220,
            ease: 'Quad.easeOut',
            onComplete: () => {
              if (fx.active) fx.destroy();
            }
          });
        });
      }
    }
  }

  private launchRavenIntoMurmuration(r: SanctuaryRaven): void {
    const isRich = r.sprite.texture.key === 'corvid-sanctuary';
    const startX = r.sprite.x;
    const startY = r.sprite.y + (isRich ? FLIGHT_Y_OFFSET : 0);

    r.state = 'taking_off';
    r.sprite.setOrigin(0.5, 0.5);
    r.sprite.setPosition(startX, startY);
    this.playBirdAnim(r.sprite, 'liftoff');
    this.trackTween({ targets: r.shadow, alpha: 0, duration: 220 });

    // Small perch feather burst on launch (non-Pi mode for crisp performance)
    if (!featureFlags.isEnabled('piPerformanceMode') && this.textures.exists('corvid-fx')) {
      const f = this.trackEphemeralFx(
        this.add
          .sprite(startX, startY + 6, 'corvid-fx', 0)
          .setScale(0.65)
          .setDepth(r.sprite.depth + 2)
      );
      this.actorLayer.add(f);
      this.trackTween({
        targets: f,
        y: f.y - 18,
        x: f.x + (r.sprite.flipX ? 14 : -14),
        angle: 90,
        alpha: 0,
        duration: 620,
        onComplete: () => {
          if (f.active) f.destroy();
        }
      });
    }

    const durationMs = 520 + (r.orbitRibbon * 55);
    const futureAngle = this.ritualAngle + (durationMs / 1000) * 1.45;
    const target = this.sampleMurmurationPoint(r, futureAngle);
    r.flight = {
      p0x: startX,
      p0y: startY,
      p1x: (startX + target.x) * 0.5,
      p1y: Math.min(startY, target.y) - 38,
      p2x: target.x,
      p2y: target.y,
      elapsedMs: 0,
      durationMs,
      landTriggered: false
    };
  }

  private beginFlockLandingSettle(): void {
    if (this.ritualLandingStarted) return;
    this.ritualLandingStarted = true;

    // Elder Corvid glides serenely from ritual hover (240,166) onto Carved Stone Pedestal (240,235)!
    if (this.elderSprite?.active) {
      this.elderHoverActive = false;
      this.playElderAnim('hover', true);
      this.elderSprite.setDepth(ELDER_PEDESTAL_Y);
      this.trackTween({
        targets: this.elderSprite,
        x: ELDER_PEDESTAL_X,
        y: ELDER_PEDESTAL_Y,
        duration: 720,
        ease: 'Cubic.easeInOut',
        onComplete: () => {
          if (!this.elderSprite?.active) return;
          this.elderBaseY = ELDER_PEDESTAL_Y;
          this.playElderAnim('nod');
          this.trackTimer(760, () => {
            if (this.elderSprite?.active) this.playElderAnim('idle', true);
          });
        }
      });
      if (this.elderShadow) {
        this.elderShadow.setPosition(ELDER_PEDESTAL_X, ELDER_PEDESTAL_Y + 1).setDepth(ELDER_PEDESTAL_Y - 1);
        this.trackTween({ targets: this.elderShadow, alpha: 0.56, duration: 540, delay: 180 });
      }
      if (this.elderHalo) {
        this.trackTween({
          targets: this.elderHalo,
          x: ELDER_PEDESTAL_X,
          y: ELDER_PEDESTAL_Y - 30,
          alpha: 0.62,
          scaleX: 0.90,
          scaleY: 0.90,
          duration: 720
        });
      }
    }

    // Ravens peel out of the 3D vortex in staggered pairs back to their architectural perches!
    this.ravens.forEach((r) => {
      this.trackTimer(r.landDelayMs, () => {
        if (!r.sprite.active || (this.phase !== 'ritual' && this.phase !== 'complete')) return;
        const dest = r.homePerch.act4Perch ?? r.homePerch;
        r.activePerch = { ...dest };
        const isRich = r.sprite.texture.key === 'corvid-sanctuary';
        const sx = r.sprite.x;
        const sy = r.sprite.y;
        const endY = dest.y + (isRich ? FLIGHT_Y_OFFSET : 0);
        r.state = 'landing';
        r.flight = {
          p0x: sx,
          p0y: sy,
          p1x: (sx + dest.x) * 0.5,
          p1y: Math.min(sy, endY) - 34,
          p2x: dest.x,
          p2y: endY,
          elapsedMs: 0,
          durationMs: 700 + r.orbitRibbon * 75,
          landTriggered: false
        };
      });
    });
  }

  private spawnHeroOrbitFeathers(): void {
    if (this.heroOrbitFeathers.length > 0 || !this.textures.exists('corvid-fx')) return;
    const perHero = featureFlags.isEnabled('piPerformanceMode') ? 2 : 3;
    this.sanctuaryHeroes.forEach((_hero, hi) => {
      for (let f = 0; f < perHero; f++) {
        const sp = this.add
          .sprite(CENTER_X, RUNE_CENTER_Y, 'corvid-fx', f % 2)
          .setScale(0.68)
          .setAlpha(0.88);
        this.actorLayer.add(sp);
        this.heroOrbitFeathers.push({
          sprite: sp,
          heroIdx: hi,
          angleOffset: (f / perHero) * Math.PI * 2 + hi * 0.8,
          speed: 2.3 + (hi % 2) * 0.3
        });
      }
    });
  }

  private fastForwardRitualToComplete(): void {
    this.stopPhaseTweensAndTimers();
    this.resetHeroTints();
    this.runeGlowLevel = 0.72;
    this.runeTargetGlow = 0.72;

    const targets = this.computeHeroRitualPositions();
    this.sanctuaryHeroes.forEach((hero, i) => {
      const fid = PLAYABLE_IDS[i];
      const pos = targets[i];
      this.heroBasePositions[i] = { x: pos.x, y: pos.y };
      hero.setPosition(pos.x, pos.y).setDepth(pos.y).setFlipX(pos.x > CENTER_X + 12);
      if (this.anims.exists(`${FIGHTER_MAP[fid].textureKey}:victory`)) {
        hero.play(`${FIGHTER_MAP[fid].textureKey}:victory`, true);
      } else {
        hero.setFrame(HERO_FRAMES.victory[0]);
      }
      const sh = this.heroShadows[i];
      if (sh) {
        sh.setPosition(pos.x, pos.y + 2).setAlpha(0.66).setDepth(pos.y - 1);
        if (sh instanceof Phaser.GameObjects.Image) sh.setDisplaySize(52, 14);
        else sh.setScale(1);
      }
      this.heroAuras[i]?.setPosition(pos.x, pos.y + 1).setVisible(true).setDepth(pos.y - 0.5);
      this.heroBeams[i]?.setVisible(false);
    });

    this.spawnHeroOrbitFeathers();

    // Snap Elder Corvid cleanly onto the Carved Stone Pedestal (240, 235)
    if (this.elderSprite?.active) {
      this.elderHoverActive = false;
      this.elderBaseY = ELDER_PEDESTAL_Y;
      this.elderSprite.setPosition(ELDER_PEDESTAL_X, ELDER_PEDESTAL_Y).setDepth(ELDER_PEDESTAL_Y).setAngle(0);
      this.playElderAnim('idle', true);
    }
    this.elderShadow?.setPosition(ELDER_PEDESTAL_X, ELDER_PEDESTAL_Y + 1).setAlpha(0.56).setDepth(ELDER_PEDESTAL_Y - 1);
    this.elderHalo?.setPosition(ELDER_PEDESTAL_X, ELDER_PEDESTAL_Y - 30).setAlpha(0.62).setScale(0.90).setDepth(ELDER_PEDESTAL_Y - 1.5);

    // Snap every raven cleanly onto its settled Act 4 perch (zero floating mid-air birds!)
    const isRich = this.getSanctuaryBirdKey() === 'corvid-sanctuary';
    this.ravens.forEach((r, idx) => {
      const dest = r.homePerch.act4Perch ?? r.homePerch;
      r.activePerch = { ...dest };
      r.state = 'perched';
      r.flight = null;
      r.behaviorTimerMs = 500 + (idx * 213) % 1600;
      r.sprite
        .setOrigin(0.5, isRich ? RAVEN_FOOT_ORIGIN_Y : 0.85)
        .setPosition(dest.x, dest.y)
        .setScale(dest.scale)
        .setFlipX(dest.flipX)
        .setAngle(0)
        .clearTint()
        .setDepth(dest.depth);
      r.shadow.setPosition(dest.x, dest.y + 1).setAlpha(r.homePerch.surface === 'railing' ? 0.25 : 0.5).setDepth(dest.depth - 0.5);
      this.playBirdAnim(r.sprite, 'idle', true);
    });

    this.actorLayer.sort('depth');
    this.showCompleteCard();
  }

  // =========================================================================
  // ACT 4: EMPOWERED SETTLE & ZERO-OVERLAP CORVID AWAKENING BANNER
  // =========================================================================

  private showCompleteCard(): void {
    if (this.phase === 'complete') return;
    this.phase = 'complete';
    this.phaseGuardMs = 280;
    this.runeTargetGlow = 0.72;

    if (this.titleBanner) {
      this.titleBanner.setVisible(false);
    }
    if (this.titleBannerBg) {
      this.titleBannerBg.setVisible(false);
    }

    // Sleek upper-sky royal banner (x=67..413, y=10..74) leaving Elder Corvid (y=175..235),
    // empowered heroes (y=218..326), rune circle, and ALL perched ravens 100% unobstructed!
    const cardY = 42;
    const cardW = 346;
    const cardH = 64;
    this.completeCard = this.add.container(0, 0).setAlpha(0);

    const box = this.add
      .rectangle(CENTER_X, cardY, cardW, cardH, 0x120b24, 0.92)
      .setStrokeStyle(2, 0xfacc15);
    const innerLine = this.add
      .rectangle(CENTER_X, cardY, cardW - 6, cardH - 6, 0x000000, 0)
      .setStrokeStyle(1, 0xc084fc, 0.45);
    const hit = this.add
      .rectangle(CENTER_X, CENTER_Y, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0)
      .setInteractive({ useHandCursor: true });
    hit.on(Phaser.Input.Events.POINTER_DOWN, () => {
      if (this.phase === 'complete' && this.phaseGuardMs <= 0) this.finishToArena();
    });

    const cta = this.add
      .bitmapText(CENTER_X, cardY + 20, FONT_MED, this.getCompleteCtaLabel(), 12)
      .setOrigin(0.5)
      .setTint(0xf4f1fb);
    this.completeCtaText = cta;
    this.trackTween({ targets: cta, alpha: 0.45, duration: 520, yoyo: true, repeat: -1 });

    this.completeCard.add([
      hit,
      box,
      innerLine,
      this.add.bitmapText(CENTER_X, cardY - 20, FONT_MED, 'CORVID AWAKENING!', 12).setOrigin(0.5).setTint(0xfacc15),
      this.add.bitmapText(CENTER_X, cardY - 6, FONT_SMALL, 'PARLIAMENT BLESSING UNLOCKED', 8).setOrigin(0.5).setTint(0xc084fc),
      this.add.bitmapText(CENTER_X, cardY + 6, FONT_SMALL, '+15% DMG  +12% SPD  -25% SP  CORVID SURGE', 8).setOrigin(0.5).setTint(0x48e0f0),
      cta
    ]);
    this.uiLayer.add(this.completeCard);

    this.trackTween({
      targets: this.completeCard,
      alpha: 1,
      duration: 320,
      ease: 'Quad.easeOut'
    });
  }

  private finishToArena(): void {
    if (isSceneTransitioning(this)) return;
    fmSynth.sfx('menu_select');
    launchStage(this, 'w2-3', { stageId: 'w2-3' }, { transitionMs: 200 });
  }

  // =========================================================================
  // LIVING FLOCK SIMULATION, 3D MURMURATION & PROGRESSIVE RUNE RENDERER
  // =========================================================================

  private sampleMurmurationPoint(r: SanctuaryRaven, baseAngle: number): { x: number; y: number; z: number } {
    const theta = baseAngle * r.angularSpeed + r.angleOffset;
    const rx = r.radiusX + Math.sin(baseAngle * 1.15 + r.weavePhase) * 20;
    const x = CENTER_X + Math.cos(theta) * rx;
    // z in [-1, +1]: -1 = far behind archway/heroes, +1 = sweeping close across foreground!
    const z = Math.sin(theta);
    const y =
      r.centerY +
      z * r.radiusY +
      Math.sin(baseAngle * r.bobFreq + r.weavePhase) * r.bobAmp;
    this.murmurationScratch.x = x;
    this.murmurationScratch.y = y;
    this.murmurationScratch.z = z;
    return this.murmurationScratch;
  }

  private startRavenHop(r: SanctuaryRaven, targetX: number, durationMs = 280): void {
    r.state = 'hopping';
    r.hopStartX = r.sprite.x;
    r.hopTargetX = targetX;
    r.hopElapsedMs = 0;
    r.hopDurationMs = durationMs;
    r.sprite.setFlipX(targetX < r.hopStartX);
    this.playBirdAnim(r.sprite, 'hop');
  }

  private updateLivingFlock(dtMs: number): boolean {
    if (this.ravens.length === 0) return false;
    let needsDepthSort = false;
    const isRich = this.getSanctuaryBirdKey() === 'corvid-sanctuary';

    for (let i = 0; i < this.ravens.length; i++) {
      const r = this.ravens[i];
      if (!r.sprite.active) continue;

      if (r.state === 'perched') {
        r.behaviorTimerMs -= dtMs;
        if (r.behaviorTimerMs <= 0) {
          r.behaviorTimerMs = 1050 + Math.random() * 1900;
          const roll = Math.random();
          if (roll < 0.34) {
            // Iconic curious corvid head-tilt!
            if (Math.random() < 0.35) r.sprite.setFlipX(r.sprite.x > CENTER_X);
            this.playBirdAnim(r.sprite, 'tilt');
          } else if (roll < 0.54) {
            this.playBirdAnim(r.sprite, 'idle', true);
          } else if (roll < 0.72) {
            this.playBirdAnim(r.sprite, 'ruffle');
          } else if (roll < 0.88 && r.homePerch.hopX > 0) {
            const minX = r.activePerch.x - r.homePerch.hopX;
            const maxX = r.activePerch.x + r.homePerch.hopX;
            const step = (Math.random() < 0.5 ? -1 : 1) * (10 + Math.random() * 10);
            const nextX = Phaser.Math.Clamp(r.sprite.x + step, minX, maxX);
            if (Math.abs(nextX - r.sprite.x) >= 6) {
              this.startRavenHop(r, Math.round(nextX), 280);
            } else {
              this.playBirdAnim(r.sprite, 'tilt');
            }
          } else {
            this.playBirdAnim(r.sprite, 'caw');
            if (this.time.now - this.lastAmbientCawMs >= 2600 && (this.phase === 'council' || this.phase === 'complete')) {
              this.lastAmbientCawMs = this.time.now;
              fmSynth.sfx('corvid_caw');
            }
          }
        }
        continue;
      }

      if (r.state === 'hopping') {
        r.hopElapsedMs += dtMs;
        const t = Math.min(1, r.hopElapsedMs / Math.max(1, r.hopDurationMs));
        const ease = t * (2 - t);
        const nx = r.hopStartX + (r.hopTargetX - r.hopStartX) * ease;
        const arcY = Math.sin(t * Math.PI) * 6;
        r.sprite.setPosition(Math.round(nx), Math.round(r.activePerch.y - arcY));
        r.shadow.setPosition(Math.round(nx), r.activePerch.y + 1);
        if (t >= 1) {
          r.state = 'perched';
          r.sprite.setPosition(Math.round(r.hopTargetX), r.activePerch.y);
          r.shadow.setPosition(Math.round(r.hopTargetX), r.activePerch.y + 1);
          r.behaviorTimerMs = 850 + Math.random() * 1500;
          this.playBirdAnim(r.sprite, 'idle');
        }
        continue;
      }

      if (r.state === 'taking_off' && r.flight) {
        needsDepthSort = true;
        r.flight.elapsedMs += dtMs;
        const t = Math.min(1, r.flight.elapsedMs / r.flight.durationMs);
        const inv = 1 - t;
        // Dynamically track moving orbit target at end of Bezier so join is 100% seamless!
        const liveTarget = this.sampleMurmurationPoint(r, this.ritualAngle);
        const p2x = liveTarget.x;
        const p2y = liveTarget.y;
        const nx = inv * inv * r.flight.p0x + 2 * inv * t * r.flight.p1x + t * t * p2x;
        const ny = inv * inv * r.flight.p0y + 2 * inv * t * r.flight.p1y + t * t * p2y;

        const vx = nx - r.prevX;
        const vy = ny - r.prevY;
        r.prevX = nx;
        r.prevY = ny;

        r.sprite.setPosition(Math.round(nx), Math.round(ny));
        if (Math.abs(vx) > 0.25) r.sprite.setFlipX(vx < 0);
        r.sprite.setAngle(Phaser.Math.Clamp(vy * 2.2 * (r.sprite.flipX ? -1 : 1), -18, 18));
        r.sprite.setDepth(Phaser.Math.Linear(r.activePerch.depth, 304 + liveTarget.z * 86, t));

        if (t > 0.45 && r.sprite.anims.currentAnim?.key !== `${r.sprite.texture.key}:fly`) {
          this.playBirdAnim(r.sprite, r.preferSoar ? 'soar' : 'fly', true);
        }

        if (t >= 1) {
          r.state = 'murmuration';
          r.flight = null;
          this.playBirdAnim(r.sprite, r.preferSoar ? 'soar' : 'fly', true);
        }
        continue;
      }

      if (r.state === 'murmuration') {
        needsDepthSort = true;
        const pt = this.sampleMurmurationPoint(r, this.ritualAngle);
        const vx = pt.x - r.prevX;
        const vy = pt.y - r.prevY;
        r.prevX = pt.x;
        r.prevY = pt.y;

        // 3D depth sorting: sweeps smoothly behind (218) AND directly in front of (390) heroes & Elder!
        const depth = 304 + pt.z * 86;
        const perspScale = r.baseScale * (0.76 + 0.38 * ((pt.z + 1) * 0.5));

        r.sprite.setPosition(Math.round(pt.x), Math.round(pt.y));
        r.sprite.setScale(perspScale);
        r.sprite.setDepth(depth);
        if (Math.abs(vx) > 0.2) r.sprite.setFlipX(vx < 0);
        r.sprite.setAngle(Phaser.Math.Clamp(vy * 2.4 * (r.sprite.flipX ? -1 : 1), -18, 18));

        // Atmospheric depth tinting: recessed indigo behind archway, luminous moonlit clarity in foreground!
        if (pt.z < -0.15) {
          r.sprite.setTint(0x9ea8dd);
        } else if (pt.z > 0.35 && this.runeGlowLevel > 0.65) {
          r.sprite.setTint(0xfff4d6);
        } else {
          r.sprite.clearTint();
        }
        continue;
      }

      if (r.state === 'landing' && r.flight) {
        needsDepthSort = true;
        r.flight.elapsedMs += dtMs;
        const rawT = Math.min(1, r.flight.elapsedMs / r.flight.durationMs);
        // Smooth ease-out deceleration into flared-wing perch touch
        const t = 1 - (1 - rawT) * (1 - rawT);
        const inv = 1 - t;
        const nx = inv * inv * r.flight.p0x + 2 * inv * t * r.flight.p1x + t * t * r.flight.p2x;
        const ny = inv * inv * r.flight.p0y + 2 * inv * t * r.flight.p1y + t * t * r.flight.p2y;

        const vx = nx - r.prevX;
        const vy = ny - r.prevY;
        r.prevX = nx;
        r.prevY = ny;

        r.sprite.setPosition(Math.round(nx), Math.round(ny));
        r.sprite.setScale(Phaser.Math.Linear(r.sprite.scaleX, r.activePerch.scale, 0.14));
        r.sprite.setDepth(Phaser.Math.Linear(r.sprite.depth, r.activePerch.depth, 0.14));
        r.sprite.clearTint();
        if (Math.abs(vx) > 0.25) r.sprite.setFlipX(vx < 0);
        r.sprite.setAngle(Phaser.Math.Clamp(vy * 1.4 * (r.sprite.flipX ? -1 : 1) * (1 - rawT), -14, 14));

        if (rawT >= 0.65 && !r.flight.landTriggered) {
          r.flight.landTriggered = true;
          this.playBirdAnim(r.sprite, 'land');
        }

        if (rawT >= 1) {
          r.state = 'perched';
          r.flight = null;
          r.sprite
            .setOrigin(0.5, isRich ? RAVEN_FOOT_ORIGIN_Y : 0.85)
            .setPosition(r.activePerch.x, r.activePerch.y)
            .setScale(r.activePerch.scale)
            .setFlipX(r.activePerch.flipX)
            .setAngle(0)
            .setDepth(r.activePerch.depth);
          r.shadow
            .setPosition(r.activePerch.x, r.activePerch.y + 1)
            .setAlpha(r.homePerch.surface === 'railing' ? 0.25 : 0.5)
            .setDepth(r.activePerch.depth - 0.5);
          r.behaviorTimerMs = 900 + Math.random() * 1600;
          this.playBirdAnim(r.sprite, 'idle', true);
        }
      }
    }

    return needsDepthSort;
  }

  private drawCarvedRuneOverlay(dtSec: number): void {
    if (!this.runeOuterGfx || !this.runeInnerGfx) return;
    if (Math.abs(this.runeTargetGlow - this.runeGlowLevel) > 0.004) {
      const rate = this.runeTargetGlow > this.runeGlowLevel ? 0.95 : 0.65;
      this.runeGlowLevel = Phaser.Math.Clamp(
        this.runeGlowLevel + Math.sign(this.runeTargetGlow - this.runeGlowLevel) * rate * dtSec,
        0,
        1
      );
    }

    if (this.runeGlowLevel <= 0.01) {
      if (this.runeOuterGfx.alpha !== 0) this.runeOuterGfx.setAlpha(0);
      if (this.runeInnerGfx.alpha !== 0) this.runeInnerGfx.setAlpha(0);
      return;
    }

    this.runePulseAngle += dtSec * 1.6;
    const pulse = 0.82 + 0.18 * Math.sin(this.runePulseAngle * 2.2);
    const outerAlpha = this.runeGlowLevel * pulse;
    const innerAlpha =
      this.runeGlowLevel > 0.32 ? Math.min(1, (this.runeGlowLevel - 0.32) / 0.45) * pulse : 0;

    // Update pre-baked Graphics layers via alpha only (ZERO per-frame clear/tessellation!)
    this.runeOuterGfx.setAlpha(outerAlpha);
    this.runeInnerGfx.setAlpha(innerAlpha);
  }

  private updateHeroOrbitFeathers(): boolean {
    if (this.heroOrbitFeathers.length === 0) return false;
    const t = this.time.now * 0.001;
    for (let i = 0; i < this.heroOrbitFeathers.length; i++) {
      const f = this.heroOrbitFeathers[i];
      const hero = this.sanctuaryHeroes[f.heroIdx];
      const basePos = this.heroBasePositions[f.heroIdx];
      if (!hero?.active || !basePos || !f.sprite.active) continue;
      const a = t * f.speed + f.angleOffset;
      const fx = hero.x + Math.cos(a) * 26;
      const fy = hero.y - 44 + Math.sin(a * 1.5) * 10;
      const front = Math.sin(a) >= 0;
      f.sprite.setPosition(Math.round(fx), Math.round(fy));
      f.sprite.setDepth(basePos.y + (front ? 3 : -2));
      f.sprite.setAngle(Math.round(Math.sin(a) * 28));
    }
    return true;
  }

  // =========================================================================
  // MAIN FRAME UPDATE
  // =========================================================================

  public update(_time: number, delta: number): void {
    const dtMs = Math.min(delta, 50);
    const dtSec = dtMs / 1000;

    // Gentle ambient mist, warm lantern shimmer, carved floor runes & living flock in sanctuary phases
    if (this.phase !== 'rescue') {
      for (let i = 0; i < this.mistBands.length; i++) {
        const m = this.mistBands[i];
        m.x += (11 + i * 4.5) * dtSec;
        if (m.x > GAME_WIDTH + 100) m.x = -100;
      }
      for (let i = 0; i < this.lanternHalos.length; i++) {
        this.lanternHalos[i].setAlpha(0.11 + 0.06 * Math.sin(this.time.now * 0.0032 + i * 1.6));
      }
      this.drawCarvedRuneOverlay(dtSec);

      if (this.elderHoverActive && this.elderSprite?.active) {
        this.elderSprite.y = Math.round(this.elderBaseY + Math.sin(this.time.now * 0.005) * 4);
      }

      if (this.phase === 'ritual' || this.phase === 'complete') {
        this.ritualAngle += dtSec * 1.45;
      }

      const flockMoved = this.updateLivingFlock(dtMs);
      const feathersMoved = this.updateHeroOrbitFeathers();
      if ((flockMoved || feathersMoved) && this.actorLayer?.active) {
        this.actorLayer.sort('depth');
      }

      if (this.phase === 'ritual' || this.phase === 'complete') {
        for (let i = 0; i < this.heroAuras.length; i++) {
          const aura = this.heroAuras[i];
          if (aura.visible) {
            aura.setScale(0.95 + Math.sin(this.ritualAngle * 2.2 + i) * 0.1);
          }
        }
      }
    }

    if (isSceneTransitioning(this)) return;

    const inp = this.inputMgr.poll(0, false, this.time.now);
    if (this.phaseGuardMs > 0) {
      this.phaseGuardMs -= dtMs;
      return;
    }

    if (this.phase === 'rescue') {
      if (inp.justStart || inp.justAttack || this.inputMgr.isEscJustDown()) {
        this.startCouncilPhase();
      }
      return;
    }

    if (this.phase === 'council') {
      const line = COUNCIL_LINES[this.lineIdx];
      if (line && !this.lineDone) {
        this.typeDelayMs -= dtMs;
        while (this.typeDelayMs <= 0 && this.charCount < line.text.length) {
          const ch = line.text[this.charCount];
          const prevCh = this.charCount > 0 ? line.text[this.charCount - 1] : '';
          this.charCount += 1;
          this.bodyText.setText(line.text.slice(0, this.charCount));
          const isSilent = ch === ' ' || (ch === '.' && prevCh === '.');
          if (!isSilent && this.charCount % 3 === 0) fmSynth.sfx('score_tick');
          this.typeDelayMs +=
            ch === '.' || ch === '!' || ch === '?'
              ? prevCh === '.'
                ? 90
                : 135
              : ch === ','
                ? 75
                : 23;
        }
        if (this.charCount >= line.text.length) {
          this.lineDone = true;
          this.nextHint.setVisible(true);
        }
      }
      this.syncCouncilPortraitAndElder(dtMs);

      if (inp.justStart || this.inputMgr.isEscJustDown()) {
        this.startRitualPhase();
        return;
      }
      if (inp.justAttack || inp.justJump) this.advanceCouncil();
      return;
    }

    if (this.phase === 'ritual') {
      this.ritualTimerMs += dtMs;
      if (this.ritualTimerMs >= 2550 && !this.ritualLandingStarted) {
        this.beginFlockLandingSettle();
      }
      if (this.ritualTimerMs >= 3800) {
        this.showCompleteCard();
        return;
      }
      if (inp.justStart || this.inputMgr.isEscJustDown()) {
        this.fastForwardRitualToComplete();
      }
      return;
    }

    if (this.phase === 'complete') {
      if (inp.justStart || inp.justAttack || inp.justJump) {
        this.finishToArena();
      }
    }
  }
}
