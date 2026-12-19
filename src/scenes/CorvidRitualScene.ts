import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { FIGHTER_MAP, PLAYABLE_IDS } from '../data/characters';
import { HERO_SHEET } from '../data/spriteFrames';
import { InputManager } from '../systems/InputManager';
import { sessionStore } from '../systems/SessionStore';
import { applyRetroCameraFilters, playStageWipeIn, settingsStore } from '../systems/SettingsStore';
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

/**
 * Interactive 3-phase Berlin story centerpiece:
 *  A) Uncontrolled/benched teammate(s) rescue the fallen hero(es) dynamically (scales to future roster!).
 *  B) Spiritual-yet-cheesy Corvid Sanctuary dialogue with Elder Corvid, ravens, and crows.
 *  C) Animated team ritual that permanently unlocks the `corvid_awakening` phase & aura!
 */
export class CorvidRitualScene extends Phaser.Scene {
  private inputMgr!: InputManager;
  private defeatedIds: FighterId[] = ['danny'];
  private phase: Phase = 'rescue';

  private phaseContainer!: Phaser.GameObjects.Container;
  private lineIdx = 0;
  private charCount = 0;
  private typeAccum = 0;
  private lineDone = false;

  private dlgGroup!: Phaser.GameObjects.Container;
  private speakerText!: Phaser.GameObjects.BitmapText;
  private bodyText!: Phaser.GameObjects.BitmapText;
  private portrait!: Phaser.GameObjects.Image;
  private portraitFrame!: Phaser.GameObjects.Rectangle;
  private nextHint!: Phaser.GameObjects.BitmapText;

  private sanctuaryHeroes: Phaser.GameObjects.Sprite[] = [];
  private heroAuras: Phaser.GameObjects.Ellipse[] = [];
  private orbitingBirds: Phaser.GameObjects.Sprite[] = [];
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
    this.typeAccum = 0;
    this.lineDone = false;
    this.ritualAngle = 0;
    this.ritualTimerMs = 0;
    this.sanctuaryHeroes = [];
    this.heroAuras = [];
    this.orbitingBirds = [];
    this.councilSkipHint = null;
    this.rescueTimer = null;
    this.phaseGuardMs = 280;
  }

  public create(): void {
    this.inputMgr = new InputManager(this);
    applyRetroCameraFilters(this, this.cameras.main);
    playStageWipeIn(this, this.cameras.main, 300);

    const unsub = settingsStore.subscribe(() => applyRetroCameraFilters(this, this.cameras.main));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsub);

    window.dispatchEvent(new CustomEvent('sog:stage-change', { detail: 'W2: CORVID SANCTUARY' }));
    this.phaseContainer = this.add.container(0, 0);
    this.startRescuePhase();
  }

  private startRescuePhase(): void {
    this.phase = 'rescue';
    this.phaseGuardMs = 300;
    this.phaseContainer.removeAll(true);
    fmSynth.playTrack('cutscene');

    // Moody U8 tunnel aftermath
    this.phaseContainer.add([
      this.add.rectangle(160, 120, 320, 240, 0x090812),
      this.add.image(160, 74, 'bg-berlin-ubahn').setAlpha(0.32),
      this.add.rectangle(160, 184, 320, 112, 0x161422),
      this.add.rectangle(160, 128, 320, 2, 0xef4444, 0.55),
      this.add.bitmapText(160, 20, 'arcade', 'U8 EXPRESS - AFTERMATH', 8).setOrigin(0.5).setTint(0xef4444)
    ]);

    const fallenIds = this.defeatedIds.filter((id) => PLAYABLE_IDS.includes(id));
    if (fallenIds.length === 0) fallenIds.push(PLAYABLE_IDS[0]);
    const rescuers = PLAYABLE_IDS.filter((id) => !fallenIds.includes(id));
    if (rescuers.length === 0) rescuers.push(PLAYABLE_IDS[(PLAYABLE_IDS.indexOf(fallenIds[0]) + 1) % PLAYABLE_IDS.length]);

    const fallenSprites: Phaser.GameObjects.Sprite[] = [];
    fallenIds.forEach((fid, idx) => {
      const fx = fallenIds.length === 1 ? 160 : 128 + idx * 64;
      const sp = this.add.sprite(fx, 182, FIGHTER_MAP[fid].textureKey, 7);
      sp.setOrigin(0.5, HERO_SHEET.footAnchorY / HERO_SHEET.frameHeight);
      this.phaseContainer.add(sp);
      fallenSprites.push(sp);
    });

    const rescueLabel = this.add.bitmapText(160, 214, 'arcade', '', 8).setOrigin(0.5).setTint(0xc084fc);
    this.phaseContainer.add(rescueLabel);

    rescuers.forEach((rid, idx) => {
      const fromLeft = idx % 2 === 0;
      const targetX = fromLeft ? 104 : 216;
      const sp = this.add.sprite(fromLeft ? -28 : 348, 180 + idx * 6, FIGHTER_MAP[rid].textureKey, 1);
      sp.setOrigin(0.5, HERO_SHEET.footAnchorY / HERO_SHEET.frameHeight);
      sp.setFlipX(!fromLeft);
      sp.play(`${FIGHTER_MAP[rid].textureKey}:walk`);
      this.phaseContainer.add(sp);

      this.tweens.add({
        targets: sp,
        x: targetX,
        duration: 900,
        ease: 'Power2',
        onComplete: () => {
          if (this.phase !== 'rescue') return;
          sp.play(`${FIGHTER_MAP[rid].textureKey}:idle`);
          if (idx === 0) {
            const names = rescuers.map((r) => FIGHTER_MAP[r].shortName).join(' & ');
            rescueLabel.setText(`${names}: TO THE SANCTUARY!`);
            fallenSprites.forEach((fs, fi) => {
              fs.setTexture(FIGHTER_MAP[fallenIds[fi]].textureKey, 6);
            });
            fmSynth.sfx('corvid_caw');
            const swooper = this.add.sprite(-24, 96, 'corvid', 2).setScale(1.1);
            swooper.play('corvid:fly');
            this.phaseContainer.add(swooper);
            this.tweens.add({ targets: swooper, x: 348, y: 74, duration: 1350 });
            this.rescueTimer = this.time.delayedCall(1550, () => {
              if (this.phase === 'rescue') this.startCouncilPhase();
            });
          }
        }
      });
    });

    const skipHint = this.add.bitmapText(160, 232, 'arcade', 'CLICK / ENTER TO SKIP', 8)
      .setOrigin(0.5)
      .setTint(0x7c86a8)
      .setInteractive({ useHandCursor: true });
    skipHint.on(Phaser.Input.Events.POINTER_DOWN, () => {
      if (this.phase === 'rescue') this.startCouncilPhase();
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
    this.tweens.killAll();
    this.phaseContainer.removeAll(true);
    this.sanctuaryHeroes = [];
    this.heroAuras = [];
    this.orbitingBirds = [];
    this.cameras.main.flash(220, 120, 72, 220);
    fmSynth.playTrack('corvid_sanctuary');

    // Full-screen Berlin Corvid Sanctuary
    this.phaseContainer.add(this.add.image(160, 120, 'bg-corvid-sanctuary'));
    this.phaseContainer.add(
      this.add.bitmapText(160, 12, 'arcade', 'BERLIN CORVID SANCTUARY', 8).setOrigin(0.5).setTint(0xfacc15)
    );

    // Perched & circling animated ravens/crows
    const perchCoords: Array<[number, number, boolean]> = [
      [56, 74, false],
      [112, 62, true],
      [212, 72, true],
      [272, 66, true],
      [148, 86, false],
      [238, 108, true]
    ];
    perchCoords.forEach(([px, py, flip], i) => {
      const bird = this.add.sprite(px, py, 'corvid', 0).setFlipX(flip);
      bird.play('corvid:perch');
      this.phaseContainer.add(bird);
      if (i % 2 === 0) {
        this.tweens.add({ targets: bird, y: py - 2, duration: 1200 + i * 160, yoyo: true, repeat: -1 });
      }
      this.orbitingBirds.push(bird);
    });

    // ALL unlocked party heroes gather around the glowing sanctuary rune circle!
    const count = PLAYABLE_IDS.length;
    PLAYABLE_IDS.forEach((fid, idx) => {
      const spread = count === 1 ? 0 : (idx - (count - 1) / 2) * 52;
      const hx = Math.round(160 + spread);
      const hy = 160 - Math.abs(idx - (count - 1) / 2) * 6;

      const aura = this.add.ellipse(hx, hy + 1, 38, 11, 0x7e22ce, 0.25).setStrokeStyle(1, 0xfacc15, 0.9).setVisible(false);
      this.phaseContainer.add(aura);
      this.heroAuras.push(aura);

      const hero = this.add.sprite(hx, hy, FIGHTER_MAP[fid].textureKey, 0);
      hero.setOrigin(0.5, HERO_SHEET.footAnchorY / HERO_SHEET.frameHeight);
      hero.play(`${FIGHTER_MAP[fid].textureKey}:idle`);
      if (hx > 164) hero.setFlipX(true);
      this.phaseContainer.add(hero);
      this.sanctuaryHeroes.push(hero);
    });

    // Mystic dialogue overlay
    this.dlgGroup = this.add.container(0, 0);
    const dlgBox = this.add.rectangle(160, 198, 304, 68, 0x130d24, 0.94).setInteractive({ useHandCursor: true });
    dlgBox.setStrokeStyle(2, 0xa855f7);
    dlgBox.on(Phaser.Input.Events.POINTER_DOWN, () => this.advanceCouncil());

    this.portraitFrame = this.add.rectangle(36, 198, 48, 48, 0x0b0816).setStrokeStyle(2, 0xc084fc);
    this.portrait = this.add.image(36, 198, 'portrait-corvid_elder').setScale(0.9);
    this.speakerText = this.add.bitmapText(66, 170, 'arcade', '', 8).setTint(0xc084fc);
    this.bodyText = this.add.bitmapText(66, 184, 'arcade', '', 8).setMaxWidth(232).setTint(0xf4f1fb);
    this.nextHint = this.add.bitmapText(302, 222, 'arcade', 'NEXT>', 8).setOrigin(1, 0.5).setTint(0xfacc15).setVisible(false);
    this.dlgGroup.add([dlgBox, this.portraitFrame, this.portrait, this.speakerText, this.bodyText, this.nextHint]);
    this.phaseContainer.add(this.dlgGroup);

    this.councilSkipHint = this.add.bitmapText(160, 236, 'arcade', 'HIT/CLICK: NEXT  ENTER: RITUAL', 8)
      .setOrigin(0.5)
      .setTint(0x9ca4c0)
      .setInteractive({ useHandCursor: true });
    this.councilSkipHint.on(Phaser.Input.Events.POINTER_DOWN, () => {
      if (this.phase === 'council') this.startRitualPhase();
    });
    this.phaseContainer.add(this.councilSkipHint);

    this.lineIdx = 0;
    this.loadCouncilLine();
  }

  private loadCouncilLine(): void {
    const line = COUNCIL_LINES[this.lineIdx];
    if (!line) {
      this.startRitualPhase();
      return;
    }
    this.charCount = 0;
    this.typeAccum = 0;
    this.lineDone = false;
    this.nextHint.setVisible(false);
    if (line.speaker === 'ELDER CORVID') fmSynth.sfx('corvid_caw');

    const leftSide = line.side === 'left';
    this.portrait.setTexture(line.portraitKey);
    this.portraitFrame.setPosition(leftSide ? 36 : 284, 198).setStrokeStyle(2, line.accentColor);
    this.portrait.setPosition(leftSide ? 36 : 284, 198);
    this.speakerText.setPosition(leftSide ? 66 : 14, 170).setText(line.speaker).setTint(line.accentColor);
    this.bodyText.setPosition(leftSide ? 66 : 14, 184).setText('');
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

    // Expanding glowing arcane circles around the whole squad
    for (let i = 0; i < 3; i++) {
      const ring = this.add.ellipse(160, 158, 48 + i * 24, 16 + i * 8, 0x000000, 0)
        .setStrokeStyle(2, i === 1 ? 0xfacc15 : 0xc084fc, 0.9);
      this.phaseContainer.add(ring);
      this.tweens.add({
        targets: ring,
        scaleX: 2.3 + i * 0.4,
        scaleY: 2.3 + i * 0.4,
        alpha: 0.15,
        duration: 1500,
        delay: i * 180,
        repeat: 1,
        yoyo: true
      });
    }

    // Heroes power up in special/victory stances with permanent violet-gold auras!
    this.sanctuaryHeroes.forEach((hero, i) => {
      const fid = PLAYABLE_IDS[i];
      hero.setTint(0xe9d5ff).setTintMode(Phaser.TintModes.FILL);
      hero.play(`${FIGHTER_MAP[fid].textureKey}:special_def`);
      this.time.delayedCall(520, () => {
        if (!hero.active) return;
        hero.clearTint();
        hero.setTintMode(Phaser.TintModes.MULTIPLY);
        hero.play(`${FIGHTER_MAP[fid].textureKey}:victory`);
      });
      this.heroAuras[i]?.setVisible(true);
    });

    // Launch all perched birds into an upward swirling vortex
    this.orbitingBirds.forEach((b) => {
      b.play('corvid:fly');
    });

    // Shower of spectral violet & gold feathers!
    for (let i = 0; i < 24; i++) {
      this.time.delayedCall(i * 95, () => {
        if (this.scene.isActive() === false) return;
        const fx = this.add.sprite(
          48 + Math.random() * 224,
          172 + (Math.random() - 0.5) * 26,
          'corvid-fx',
          i % 3 === 0 ? 1 : 0
        );
        this.phaseContainer.add(fx);
        this.tweens.add({
          targets: fx,
          y: fx.y - 95 - Math.random() * 55,
          x: fx.x + (Math.random() - 0.5) * 60,
          angle: (Math.random() - 0.5) * 200,
          alpha: 0,
          duration: 1200,
          onComplete: () => fx.destroy()
        });
      });
    }

    this.cameras.main.flash(360, 210, 170, 255);
  }

  private showCompleteCard(): void {
    this.phase = 'complete';
    this.phaseGuardMs = 280;
    this.completeCard = this.add.container(0, 0);
    const box = this.add.rectangle(160, 200, 300, 66, 0x120b24, 0.96).setStrokeStyle(2, 0xfacc15);
    const hit = this.add.rectangle(160, 200, 300, 66, 0x000000, 0).setInteractive({ useHandCursor: true });
    hit.on(Phaser.Input.Events.POINTER_DOWN, () => this.finishToArena());
    this.completeCard.add([
      box,
      hit,
      this.add.bitmapText(160, 178, 'arcade', 'TEAM AWAKENED!', 16).setOrigin(0.5).setTint(0xfacc15),
      this.add.bitmapText(160, 198, 'arcade', 'CORVID BLESSING UNLOCKED', 8).setOrigin(0.5).setTint(0xc084fc),
      this.add.bitmapText(160, 210, 'arcade', '+25% DMG  +12% SPD  CORVID SURGE', 8).setOrigin(0.5).setTint(0x48e0f0),
      this.add.bitmapText(160, 224, 'arcade', 'ENTER / CLICK: FIGHT BAKI!', 8).setOrigin(0.5).setTint(0xf4f1fb)
    ]);
    this.phaseContainer.add(this.completeCard);
  }

  private finishToArena(): void {
    fmSynth.sfx('menu_select');
    this.scene.start('StageScene', { stageId: 'w2-3' });
  }

  public update(_time: number, delta: number): void {
    const dtMs = Math.min(delta, 50);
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
        this.typeAccum += dtMs;
        while (this.typeAccum >= 22 && this.charCount < line.text.length) {
          this.typeAccum -= 22;
          this.charCount += 1;
          this.bodyText.setText(line.text.slice(0, this.charCount));
          if (this.charCount % 3 === 0) fmSynth.sfx('score_tick');
        }
        if (this.charCount >= line.text.length) {
          this.lineDone = true;
          this.nextHint.setVisible(true);
        }
      }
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
        const rx = 86 + Math.sin(this.ritualAngle * 1.4 + i) * 18;
        const ry = 30;
        const nx = 160 + Math.cos(a) * rx;
        const ny = 104 + Math.sin(a) * ry;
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
