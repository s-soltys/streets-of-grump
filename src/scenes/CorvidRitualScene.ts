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
import { gamepadToast } from '../systems/GamepadToast';
import { InputManager } from '../systems/InputManager';
import { sessionStore } from '../systems/SessionStore';
import {
  applyRetroCameraFilters,
  isSceneTransitioning,
  playStageWipeIn,
  settingsStore,
  transitionToScene
} from '../systems/SettingsStore';
import type { FighterId } from '../types/game';

interface RitualInitData {
  defeatedFighterIds?: FighterId[];
  stageId?: string;
}

interface CouncilLine {
  speaker: string;
  portraitKey: string;
  side: 'left' | 'right';
  accentColor: number;
  text: string;
  mystic?: boolean;
}

const CORVID_PORTRAIT_ANIM_MAP: Readonly<Record<string, string>> = {
  'portrait-danny': 'portrait-danny-anim',
  'portrait-brian': 'portrait-brian-anim',
  'portrait-arin': 'portrait-arin-anim',
  'portrait-corvid_elder': 'portrait-corvid-elder-anim'
};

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
    portraitKey: 'portrait-danny',
    side: 'left',
    accentColor: 0x3fa9f5,
    text: 'WAIT... A MYSTICAL BERLIN CROW COUNCIL?! THIS IS THE MOST METAL YET WHOLESOME THING EVER!'
  },
  {
    speaker: 'ARIN HANSON',
    portraitKey: 'portrait-arin',
    side: 'left',
    accentColor: 0xf59e0b,
    text: 'IS THAT RAVEN JUDGING MY POSTURE? ALSO WHY DO I FEEL LIKE IT HOLDS A 40-YEAR GRUDGE?!'
  },
  {
    speaker: 'NINJA BRIAN',
    portraitKey: 'portrait-brian',
    side: 'left',
    accentColor: 0xe63946,
    text: '... (EXCHANGES A DEEP TELEPATHIC NOD WITH THE ELDER RAVEN.)'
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

const PORTRAIT_BASE_Y = 294;
const RUNE_CENTER_Y = 298;

/**
 * Interactive 3-phase Berlin story centerpiece (480x360):
 *  A) Uncontrolled/benched teammate(s) rescue the fallen hero(es) dynamically (scales to future roster!).
 *  B) Spiritual-yet-cheesy Corvid Sanctuary dialogue with Elder Corvid, ravens, and crows.
 *  C) Animated team ritual where heroes step into the painted cobblestone rune circle and unlock `corvid_awakening`!
 */
export class CorvidRitualScene extends Phaser.Scene {
  private inputMgr!: InputManager;
  private defeatedIds: FighterId[] = ['danny'];
  private phase: Phase = 'rescue';

  private phaseContainer!: Phaser.GameObjects.Container;
  private phaseTweens: Phaser.Tweens.Tween[] = [];
  private lineIdx = 0;
  private charCount = 0;
  private typeDelayMs = 0;
  private lineDone = false;

  private dlgGroup!: Phaser.GameObjects.Container;
  private speakerText!: Phaser.GameObjects.BitmapText;
  private bodyText!: Phaser.GameObjects.BitmapText;
  private portrait!: Phaser.GameObjects.Image;
  private portraitFrame!: Phaser.GameObjects.Rectangle;
  private nextHint!: Phaser.GameObjects.BitmapText;
  private ritualElderShrine: Phaser.GameObjects.Container | null = null;

  private sanctuaryHeroes: Phaser.GameObjects.Sprite[] = [];
  private heroShadows: Array<Phaser.GameObjects.Image | Phaser.GameObjects.Ellipse> = [];
  private heroAuras: Phaser.GameObjects.Ellipse[] = [];
  private orbitingBirds: Phaser.GameObjects.Sprite[] = [];
  private mistBands: Phaser.GameObjects.Rectangle[] = [];
  private lanternHalos: Phaser.GameObjects.Ellipse[] = [];
  private ritualAngle = 0;
  private ritualTimerMs = 0;
  private completeCard!: Phaser.GameObjects.Container;
  private councilSkipHint: Phaser.GameObjects.BitmapText | null = null;
  private rescueTimer: Phaser.Time.TimerEvent | null = null;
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
    this.phaseTweens = [];
    this.sanctuaryHeroes = [];
    this.heroShadows = [];
    this.heroAuras = [];
    this.orbitingBirds = [];
    this.mistBands = [];
    this.lanternHalos = [];
    this.councilSkipHint = null;
    this.ritualElderShrine = null;
    this.rescueTimer = null;
    this.phaseGuardMs = 300;
  }

  public create(): void {
    this.inputMgr = new InputManager(this);
    if (this.cameras?.main) {
      applyRetroCameraFilters(this, this.cameras.main);
      playStageWipeIn(this, this.cameras.main, 260);
    }

    const unsub = settingsStore.subscribe(() => {
      if (this.cameras?.main) applyRetroCameraFilters(this, this.cameras.main);
    });
    const detachToast = gamepadToast.attachToScene(this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsub();
      detachToast();
      if (this.rescueTimer) {
        this.rescueTimer.remove(false);
        this.rescueTimer = null;
      }
      this.stopPhaseTweens();
    });

    window.dispatchEvent(new CustomEvent('sog:stage-change', { detail: 'W2: CORVID SANCTUARY' }));
    this.phaseContainer = this.add.container(0, 0);
    this.startRescuePhase();
  }

  private trackTween(config: Phaser.Types.Tweens.TweenBuilderConfig): Phaser.Tweens.Tween {
    const tw = this.tweens.add(config);
    this.phaseTweens.push(tw);
    return tw;
  }

  private stopPhaseTweens(): void {
    // Only stop phase-local tweens so we NEVER kill playStageWipeIn's external Wipe filter tween!
    for (const tw of this.phaseTweens) {
      if (tw && tw.isPlaying()) tw.stop();
    }
    this.phaseTweens = [];
  }

  private createGroundedShadow(x: number, y: number, w: number, h: number): Phaser.GameObjects.Image | Phaser.GameObjects.Ellipse {
    if (this.textures.exists('shadow-soft')) {
      return this.add.image(x, y, 'shadow-soft').setDisplaySize(w, h).setAlpha(0.66);
    }
    return this.add.ellipse(x, y, w * 0.84, h * 0.84, 0x05060e, 0.54);
  }

  private startRescuePhase(): void {
    this.phase = 'rescue';
    this.phaseGuardMs = 300;
    this.stopPhaseTweens();
    this.phaseContainer.removeAll(true);
    this.mistBands = [];
    this.lanternHalos = [];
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
        duration: 920,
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
              fs.setTexture(FIGHTER_MAP[fallenIds[fi]].textureKey, HERO_FRAMES.hurt[0]);
            });
            fmSynth.sfx('corvid_caw');
            const swooper = this.add.sprite(-36, 138, 'corvid', 2).setScale(1.1);
            if (this.anims.exists('corvid:fly')) swooper.play('corvid:fly');
            this.phaseContainer.add(swooper);
            this.trackTween({ targets: swooper, x: GAME_WIDTH + 44, y: 102, duration: 1350 });
            this.rescueTimer = this.time.delayedCall(1550, () => {
              if (this.phase === 'rescue') this.startCouncilPhase();
            });
          }
        }
      });
    });

    const skipHint = this.add
      .bitmapText(CENTER_X, 344, FONT_SMALL, 'CLICK / ENTER TO SKIP', 8)
      .setOrigin(0.5)
      .setTint(0x7c86a8)
      .setInteractive({ useHandCursor: true });
    skipHint.on(Phaser.Input.Events.POINTER_DOWN, () => {
      if (this.phase === 'rescue' && this.phaseGuardMs <= 0) this.startCouncilPhase();
    });
    this.phaseContainer.add(skipHint);
  }

  private startCouncilPhase(): void {
    this.phase = 'council';
    this.phaseGuardMs = 340;
    if (this.rescueTimer) {
      this.rescueTimer.remove(false);
      this.rescueTimer = null;
    }
    this.stopPhaseTweens();
    this.phaseContainer.removeAll(true);
    this.sanctuaryHeroes = [];
    this.heroShadows = [];
    this.heroAuras = [];
    this.orbitingBirds = [];
    this.mistBands = [];
    this.lanternHalos = [];
    this.ritualElderShrine = null;
    this.cameras?.main?.flash(220, 120, 72, 220);
    fmSynth.playTrack('corvid_sanctuary');

    // Full-screen Berlin Corvid Sanctuary (480x360)
    this.phaseContainer.add(
      this.add.image(CENTER_X, CENTER_Y, 'bg-corvid-sanctuary').setDisplaySize(GAME_WIDTH, GAME_HEIGHT)
    );

    // Moonlit mist, warm amber halos precisely aligned to all 4 painted lanterns, & twinkling stars
    if (featureFlags.isEnabled('enhancedAtmosphere')) {
      const piPerf = featureFlags.isEnabled('piPerformanceMode');
      const starCount = piPerf ? 6 : 14;
      for (let i = 0; i < starCount; i++) {
        const star = this.add.rectangle(
          24 + Math.random() * (GAME_WIDTH - 48),
          22 + Math.random() * 76,
          2,
          2,
          0xfef08a,
          0.7
        );
        this.phaseContainer.add(star);
        this.trackTween({
          targets: star,
          alpha: 0.15,
          duration: 900 + (i % 5) * 320,
          yoyo: true,
          repeat: -1
        });
      }
      // Exact painted lantern positions in bg-corvid-sanctuary.png (warm amber!)
      const lanternCoords: Array<[number, number, number]> = [
        [104, 140, 56],
        [224, 108, 56],
        [362, 180, 48],
        [432, 174, 52]
      ];
      for (const [lx, ly, size] of lanternCoords) {
        const halo = this.add.ellipse(lx, ly, size, size, 0xffcf5c, 0.15);
        this.phaseContainer.add(halo);
        this.lanternHalos.push(halo);
      }
      for (let m = 0; m < 3; m++) {
        const band = this.add.rectangle(100 + m * 140, 212 + m * 14, 180, 14, 0xc084fc, 0.08);
        this.phaseContainer.add(band);
        this.mistBands.push(band);
      }
    }

    this.phaseContainer.add(
      this.add.bitmapText(CENTER_X, 16, FONT_MED, 'BERLIN CORVID SANCTUARY', 12).setOrigin(0.5).setTint(0xfacc15)
    );

    // Perched crows strictly aligned onto actual tree branches & brick wall ledges (zero midair floating!)
    const perchCoords: Array<[number, number, boolean]> = [
      [112, 82, false],
      [194, 70, true],
      [274, 144, false],
      [336, 144, true],
      [422, 118, true],
      [456, 70, true]
    ];
    perchCoords.forEach(([px, py, flip], i) => {
      const bird = this.add.sprite(px, py, 'corvid', 0).setFlipX(flip);
      if (this.anims.exists('corvid:perch')) bird.play('corvid:perch');
      this.phaseContainer.add(bird);
      if (i % 2 === 0) {
        this.trackTween({ targets: bird, y: py - 2, duration: 1200 + i * 160, yoyo: true, repeat: -1 });
      }
      this.orbitingBirds.push(bird);
    });

    // ALL unlocked party heroes stand above the dialogue box initially, then step INTO the painted rune circle (y=294)!
    const footOriginY = HERO_SHEET.footAnchorY / HERO_SHEET.frameHeight;
    const count = PLAYABLE_IDS.length;
    PLAYABLE_IDS.forEach((fid, idx) => {
      const spread = count === 1 ? 0 : (idx - (count - 1) / 2) * 82;
      const hx = Math.round(CENTER_X + spread);
      const hy = Math.round(234 - Math.abs(idx - (count - 1) / 2) * 8);

      const shadow = this.createGroundedShadow(hx, hy + 2, 52, 14);
      this.phaseContainer.add(shadow);
      this.heroShadows.push(shadow);

      const aura = this.add
        .ellipse(hx, hy + 1, 56, 16, 0x7e22ce, 0.25)
        .setStrokeStyle(1, 0xfacc15, 0.9)
        .setVisible(false);
      this.phaseContainer.add(aura);
      this.heroAuras.push(aura);

      const hero = this.add.sprite(hx, hy, FIGHTER_MAP[fid].textureKey, HERO_FRAMES.idle[0]);
      hero.setOrigin(0.5, footOriginY);
      if (this.anims.exists(`${FIGHTER_MAP[fid].textureKey}:idle`)) {
        hero.play(`${FIGHTER_MAP[fid].textureKey}:idle`);
      }
      if (hx > CENTER_X + 6) hero.setFlipX(true);
      this.phaseContainer.add(hero);
      this.sanctuaryHeroes.push(hero);
    });

    // Mystic dialogue overlay (y=244..344)
    this.dlgGroup = this.add.container(0, 0);
    const dlgBox = this.add
      .rectangle(CENTER_X, 294, 456, 100, 0x130d24, 0.94)
      .setInteractive({ useHandCursor: true });
    dlgBox.setStrokeStyle(2, 0xa855f7);
    dlgBox.on(Phaser.Input.Events.POINTER_DOWN, () => {
      if (this.phase === 'council' && this.phaseGuardMs <= 0) this.advanceCouncil();
    });

    const portraitDim = 84;
    this.portraitFrame = this.add
      .rectangle(60, PORTRAIT_BASE_Y, portraitDim + 4, portraitDim + 4, 0x0b0816)
      .setStrokeStyle(2, 0xc084fc);
    this.portrait = this.add.image(60, PORTRAIT_BASE_Y, 'portrait-corvid_elder').setDisplaySize(portraitDim, portraitDim);
    this.speakerText = this.add.bitmapText(112, 251, FONT_MED, '', 12).setTint(0xc084fc);
    this.bodyText = this.add.bitmapText(112, 270, FONT_MED, '', 12).setMaxWidth(342).setTint(0xf4f1fb);
    this.nextHint = this.add
      .bitmapText(456, 332, FONT_SMALL, 'NEXT>', 8)
      .setOrigin(1, 0.5)
      .setTint(0xfacc15)
      .setVisible(false);
    this.trackTween({ targets: this.nextHint, alpha: 0.35, duration: 380, yoyo: true, repeat: -1 });
    this.dlgGroup.add([dlgBox, this.portraitFrame, this.portrait, this.speakerText, this.bodyText, this.nextHint]);
    this.phaseContainer.add(this.dlgGroup);

    this.councilSkipHint = this.add
      .bitmapText(CENTER_X, 352, FONT_SMALL, 'HIT/CLICK: NEXT  ENTER: RITUAL', 8)
      .setOrigin(0.5)
      .setTint(0x9ca4c0)
      .setInteractive({ useHandCursor: true });
    this.councilSkipHint.on(Phaser.Input.Events.POINTER_DOWN, () => {
      if (this.phase === 'council' && this.phaseGuardMs <= 0) this.startRitualPhase();
    });
    this.phaseContainer.add(this.councilSkipHint);

    this.lineIdx = 0;
    this.loadCouncilLine();
  }

  private resolveCouncilAnimKey(portraitKey: string): string | null {
    if (!featureFlags.isEnabled('animatedPortraits')) return null;
    const animKey = CORVID_PORTRAIT_ANIM_MAP[portraitKey] ?? `${portraitKey}-anim`;
    return this.textures.exists(animKey) ? animKey : null;
  }

  private syncCouncilPortrait(): void {
    const line = COUNCIL_LINES[this.lineIdx];
    if (!line) return;
    const animKey = this.resolveCouncilAnimKey(line.portraitKey);
    if (animKey) {
      const isElderBlessing = line.portraitKey === 'portrait-corvid_elder' && line.text.includes('!');
      let frame: number;
      if (!this.lineDone) {
        // Elder Corvid uses speaking beak (f1) synced to typewriter cadence during council
        const ch = line.text[Math.max(0, this.charCount - 1)] ?? ' ';
        const spoken = ch !== ' ' && ch !== '.';
        frame = spoken && Math.floor(this.charCount / 4) % 2 === 0 ? 1 : isElderBlessing ? 2 : 0;
      } else {
        frame = line.text.includes('!') ? 2 : 0;
      }
      if (this.portrait.texture.key !== animKey || Number(this.portrait.frame.name) !== frame) {
        this.portrait.setTexture(animKey, frame);
        this.portrait.setDisplaySize(84, 84);
      }
    } else if (this.portrait.texture.key !== line.portraitKey) {
      // Clean fallback if animatedPortraits toggled OFF mid-line
      this.portrait.setTexture(line.portraitKey);
      this.portrait.setDisplaySize(84, 84);
    }

    const ch = line.text[Math.max(0, this.charCount - 1)] ?? ' ';
    const bob = !this.lineDone && ch !== ' ' && ch !== '.' && Math.floor(this.charCount / 2) % 2 === 0 ? 1.5 : 0;
    this.portrait.y = Math.round(PORTRAIT_BASE_Y - bob);
  }

  private loadCouncilLine(): void {
    const line = COUNCIL_LINES[this.lineIdx];
    if (!line) {
      this.startRitualPhase();
      return;
    }
    this.charCount = 0;
    this.typeDelayMs = 22;
    this.lineDone = false;
    this.nextHint.setVisible(false);
    if (line.speaker === 'ELDER CORVID') fmSynth.sfx('corvid_caw');

    const leftSide = line.side === 'left';
    const animKey = this.resolveCouncilAnimKey(line.portraitKey);
    this.portrait.setTexture(animKey ?? line.portraitKey, animKey ? 0 : undefined);
    this.portrait.setDisplaySize(Math.min(84, PORTRAIT_SIZE), Math.min(84, PORTRAIT_SIZE));

    const px = leftSide ? 60 : GAME_WIDTH - 60;
    this.portraitFrame.setPosition(px, PORTRAIT_BASE_Y).setStrokeStyle(2, line.accentColor);
    this.portrait.setPosition(px, PORTRAIT_BASE_Y);
    this.speakerText.setPosition(leftSide ? 112 : 22, 251).setText(line.speaker).setTint(line.accentColor);
    this.bodyText.setPosition(leftSide ? 112 : 22, 270).setText('');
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

  private startRitualPhase(): void {
    this.phase = 'ritual';
    this.phaseGuardMs = 340;
    this.ritualTimerMs = 0;
    this.dlgGroup.setVisible(false);
    this.councilSkipHint?.setVisible(false);

    // Permanently unlock Corvid Sanctuary Awakening & restore full party HP!
    sessionStore.unlockStoryNode('berlin_corvid_ritual', 'corvid_awakening');
    sessionStore.healWholeParty();

    fmSynth.sfx('corvid_caw');
    fmSynth.sfx('corvid_awaken');

    // Elder Corvid prophecy apparition with glowing golden-violet eyes (frame 2) during the ritual chant!
    const elderAnimKey = this.resolveCouncilAnimKey('portrait-corvid_elder');
    const shrine = this.add.container(CENTER_X, 92).setAlpha(0);
    const shrineHalo = this.add.ellipse(0, -4, 96, 96, 0x7e22ce, 0.24).setStrokeStyle(2, 0xfacc15, 0.72);
    const shrineFrame = this.add.rectangle(0, -4, 72, 72, 0x0b0816, 0.94).setStrokeStyle(2, 0xfacc15);
    const shrineImg = this.add
      .image(0, -4, elderAnimKey ?? 'portrait-corvid_elder', elderAnimKey ? 2 : undefined)
      .setDisplaySize(68, 68);
    const chantBanner = this.add
      .bitmapText(0, 42, FONT_SMALL, 'CORVID PROPHECY AWAKENS!', 8)
      .setOrigin(0.5)
      .setTint(0xfacc15);
    shrine.add([shrineHalo, shrineFrame, shrineImg, chantBanner]);
    this.phaseContainer.add(shrine);
    this.ritualElderShrine = shrine;
    this.trackTween({
      targets: shrine,
      alpha: 1,
      duration: 360,
      ease: 'Quad.easeOut'
    });
    this.trackTween({
      targets: shrineHalo,
      scale: 1.14,
      alpha: 0.44,
      duration: 620,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });

    // Expanding glowing arcane circles centered directly on the painted cobblestone rune circle (y=298)!
    for (let i = 0; i < 3; i++) {
      const ring = this.add
        .ellipse(CENTER_X, RUNE_CENTER_Y, 84 + i * 38, 26 + i * 12, 0x000000, 0)
        .setStrokeStyle(2, i === 1 ? 0xfacc15 : 0xc084fc, 0.92);
      this.phaseContainer.add(ring);
      this.trackTween({
        targets: ring,
        scaleX: 2.1 + i * 0.35,
        scaleY: 2.1 + i * 0.35,
        alpha: 0.14,
        duration: 1500,
        delay: i * 180,
        repeat: 1,
        yoyo: true
      });
    }

    // Heroes smoothly step INTO the painted floor rune circle (y=294) and power up!
    const count = PLAYABLE_IDS.length;
    this.sanctuaryHeroes.forEach((hero, i) => {
      const fid = PLAYABLE_IDS[i];
      const spread = count === 1 ? 0 : (i - (count - 1) / 2) * 70;
      const targetX = Math.round(CENTER_X + spread);
      const targetY = Math.round(294 - Math.abs(i - (count - 1) / 2) * 6);
      const shadow = this.heroShadows[i];
      const aura = this.heroAuras[i];

      if (this.anims.exists(`${FIGHTER_MAP[fid].textureKey}:walk`)) {
        hero.play(`${FIGHTER_MAP[fid].textureKey}:walk`, true);
      }

      this.trackTween({
        targets: hero,
        x: targetX,
        y: targetY,
        duration: 460,
        ease: 'Quad.easeOut',
        onComplete: () => {
          if (!hero.active) return;
          hero.setTint(0xe9d5ff).setTintMode(Phaser.TintModes.FILL);
          if (this.anims.exists(`${FIGHTER_MAP[fid].textureKey}:special_def`)) {
            hero.play(`${FIGHTER_MAP[fid].textureKey}:special_def`);
          }
          this.time.delayedCall(520, () => {
            if (!hero.active) return;
            hero.clearTint();
            hero.setTintMode(Phaser.TintModes.MULTIPLY);
            if (this.anims.exists(`${FIGHTER_MAP[fid].textureKey}:victory`)) {
              hero.play(`${FIGHTER_MAP[fid].textureKey}:victory`);
            }
          });
        }
      });

      if (shadow) {
        this.trackTween({ targets: shadow, x: targetX, y: targetY + 2, duration: 460, ease: 'Quad.easeOut' });
      }
      if (aura) {
        aura.setVisible(true);
        this.trackTween({ targets: aura, x: targetX, y: targetY + 1, duration: 460, ease: 'Quad.easeOut' });
      }
    });

    // Launch all perched birds into an upward swirling vortex
    this.orbitingBirds.forEach((b) => {
      if (this.anims.exists('corvid:fly')) b.play('corvid:fly');
    });

    // Shower of spectral violet & gold feathers rising from the rune circle!
    const featherCount = featureFlags.isEnabled('piPerformanceMode') ? 12 : 24;
    for (let i = 0; i < featherCount; i++) {
      this.time.delayedCall(i * 95, () => {
        if (!this.scene?.isActive()) return;
        const fx = this.add.sprite(
          84 + Math.random() * 312,
          292 + (Math.random() - 0.5) * 34,
          'corvid-fx',
          i % 3 === 0 ? 1 : 0
        );
        this.phaseContainer.add(fx);
        this.trackTween({
          targets: fx,
          y: fx.y - 145 - Math.random() * 75,
          x: fx.x + (Math.random() - 0.5) * 86,
          angle: (Math.random() - 0.5) * 200,
          alpha: 0,
          duration: 1200,
          onComplete: () => {
            if (fx.active) fx.destroy();
          }
        });
      });
    }

    this.cameras?.main?.flash(360, 210, 170, 255);
  }

  private showCompleteCard(): void {
    this.phase = 'complete';
    this.phaseGuardMs = 280;
    if (this.ritualElderShrine) {
      this.ritualElderShrine.setVisible(false);
    }
    this.completeCard = this.add.container(0, 0);
    // Position card cleanly at upper-mid (y=124) so heroes standing in the glowing cobblestone rune circle remain 100% visible below!
    const cardY = 122;
    const box = this.add.rectangle(CENTER_X, cardY, 438, 102, 0x120b24, 0.94).setStrokeStyle(2, 0xfacc15);
    const hit = this.add.rectangle(CENTER_X, cardY, 438, 102, 0x000000, 0).setInteractive({ useHandCursor: true });
    hit.on(Phaser.Input.Events.POINTER_DOWN, () => {
      if (this.phaseGuardMs <= 0) this.finishToArena();
    });
    this.completeCard.add([
      box,
      hit,
      this.add.bitmapText(CENTER_X, cardY - 30, FONT_SMALL, 'TEAM AWAKENED!', 24).setOrigin(0.5).setTint(0xfacc15),
      this.add.bitmapText(CENTER_X, cardY - 2, FONT_MED, 'CORVID BLESSING UNLOCKED', 12).setOrigin(0.5).setTint(0xc084fc),
      this.add.bitmapText(CENTER_X, cardY + 17, FONT_SMALL, '+15% DMG  +12% SPD  CORVID SURGE', 8).setOrigin(0.5).setTint(0x48e0f0),
      this.add.bitmapText(CENTER_X, cardY + 35, FONT_MED, 'ENTER / CLICK: FIGHT BAKI!', 12).setOrigin(0.5).setTint(0xf4f1fb)
    ]);
    this.phaseContainer.add(this.completeCard);
  }

  private finishToArena(): void {
    if (isSceneTransitioning(this)) return;
    fmSynth.sfx('menu_select');
    transitionToScene(this, 'StageScene', { stageId: 'w2-3' }, 200);
  }

  public update(_time: number, delta: number): void {
    const dtMs = Math.min(delta, 50);
    const dtSec = dtMs / 1000;

    // Gentle ambient mist & warm lantern shimmer in sanctuary phases
    if (this.mistBands.length > 0) {
      for (let i = 0; i < this.mistBands.length; i++) {
        const m = this.mistBands[i];
        m.x += (12 + i * 5) * dtSec;
        if (m.x > GAME_WIDTH + 100) m.x = -100;
      }
      for (let i = 0; i < this.lanternHalos.length; i++) {
        this.lanternHalos[i].setAlpha(0.11 + 0.06 * Math.sin(this.time.now * 0.0032 + i * 1.6));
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
          this.typeDelayMs += ch === '.' || ch === '!' || ch === '?' ? (prevCh === '.' ? 90 : 135) : ch === ',' ? 75 : 22;
        }
        if (this.charCount >= line.text.length) {
          this.lineDone = true;
          this.nextHint.setVisible(true);
        }
      }
      this.syncCouncilPortrait();
      if (inp.justStart || this.inputMgr.isEscJustDown()) {
        this.startRitualPhase();
        return;
      }
      if (inp.justAttack || inp.justJump) this.advanceCouncil();
      return;
    }

    if (this.phase === 'ritual' || this.phase === 'complete') {
      this.ritualAngle += dtMs * 0.0045;
      this.orbitingBirds.forEach((b, i) => {
        const a = this.ritualAngle + i * ((Math.PI * 2) / this.orbitingBirds.length);
        const rx = 132 + Math.sin(this.ritualAngle * 1.4 + i) * 26;
        const ry = 40;
        const nx = CENTER_X + Math.cos(a) * rx;
        const ny = 186 + Math.sin(a) * ry;
        b.setFlipX(Math.sin(a) > 0);
        b.setPosition(Math.round(nx), Math.round(ny));
      });
      this.heroAuras.forEach((aura, i) => {
        aura.setScale(0.95 + Math.sin(this.ritualAngle * 2.5 + i) * 0.12);
      });

      if (this.phase === 'ritual') {
        this.ritualTimerMs += dtMs;
        if (this.ritualTimerMs >= 2600) {
          this.showCompleteCard();
        }
      } else if (inp.justStart || inp.justAttack || inp.justJump) {
        this.finishToArena();
      }
    }
  }
}
