import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { CENTER_X, CENTER_Y, FONT_MED, FONT_SMALL, GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import { WORLDS } from '../data/worlds';
import { formatPromptGlyph, gamepadToast, onControlsChange } from '../systems/GamepadToast';
import { InputManager } from '../systems/InputManager';
import { progressStore, type ArcadeGrade } from '../systems/ProgressStore';
import { sessionStore } from '../systems/SessionStore';
import { applyRetroCameraFilters, playStageWipeIn } from '../systems/CameraEffects';
import { isSceneTransitioning, transitionToScene } from '../systems/SceneTransition';
import { settingsStore } from '../systems/SettingsStore';
import { visualFlags } from '../systems/VisualFlags';

interface MapInitData {
  nextCutsceneId?: string;
  clearedWorld?: number;
}

function getGradeColor(grade: ArcadeGrade): number {
  if (grade === 'S') return 0xffcf44;
  if (grade === 'A') return 0x3be07e;
  if (grade === 'B') return 0x48e0f0;
  return 0xf97316;
}

export class WorldMapScene extends Phaser.Scene {
  private inputMgr!: InputManager;
  private nextCutsceneId?: string;
  private clearedWorld = 1;
  private guardMs = 300;

  private traveler!: Phaser.GameObjects.Container;
  private travelT = 0;
  private travelDurationSec = 1.25;
  private travelDone = false;
  private fromPos = { x: 106, y: 180 };
  private ctrlPos = { x: 173, y: 132 };
  private toPos = { x: 240, y: 180 };
  private trailAccum = 0;
  private arrivalRing!: Phaser.GameObjects.Arc;
  private goPrompt!: Phaser.GameObjects.BitmapText;
  private routeBeads: Phaser.GameObjects.Rectangle[] = [];
  private skyClouds: Array<{ obj: Phaser.GameObjects.Rectangle; speed: number }> = [];
  private mapElapsedSec = 0;

  constructor() {
    super({ key: 'WorldMapScene' });
  }

  public init(data: MapInitData): void {
    this.nextCutsceneId = data?.nextCutsceneId;
    this.clearedWorld = data?.clearedWorld ?? 1;
    this.guardMs = 300;
    this.travelT = 0;
    this.travelDone = false;
    this.trailAccum = 0;
    this.routeBeads = [];
    this.skyClouds = [];
    this.mapElapsedSec = 0;
  }

  private getTravelPromptLabel(): string {
    return `CLICK / ${formatPromptGlyph('attack')} TO TRAVEL!`;
  }

  public create(): void {
    this.inputMgr = new InputManager(this);
    if (this.cameras?.main) {
      applyRetroCameraFilters(this, this.cameras.main);
      playStageWipeIn(this, this.cameras.main, 260);
    }
    fmSynth.playTrack('select');

    const unsub = settingsStore.subscribe(() => {
      if (this.cameras?.main) applyRetroCameraFilters(this, this.cameras.main);
    });
    const detachToast = gamepadToast.attachToScene(this);
    const unsubPad = onControlsChange(() => {
      if (this.goPrompt?.active) {
        this.goPrompt.setText(this.getTravelPromptLabel());
      }
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsub();
      unsubPad();
      detachToast();
    });

    this.add.image(CENTER_X, CENTER_Y, 'world-map-bg').setDisplaySize(GAME_WIDTH, GAME_HEIGHT);

    // Batch 10 P106: worldMapLive pooled clouds & route beads
    for (let i = 0; i < 4; i++) {
      const cloud = this.add
        .rectangle(60 + i * 130, 82 + (i % 2) * 28, 88 + (i % 3) * 18, 14, 0xdbeafe, 0.1)
        .setDepth(1)
        .setVisible(false);
      this.skyClouds.push({ obj: cloud, speed: 12 + i * 4 });
      const bead = this.add
        .rectangle(0, 0, 5, 5, 0xffcf44, 0.92)
        .setAngle(45)
        .setDepth(16)
        .setVisible(false);
      this.routeBeads.push(bead);
    }

    // Top header banner
    this.add.rectangle(CENTER_X, 38, 430, 56, 0x070914, 0.78).setStrokeStyle(1, 0xf5b942);
    this.add.bitmapText(CENTER_X, 24, FONT_SMALL, `WORLD ${this.clearedWorld} CLEARED!`, 24).setOrigin(0.5).setTint(0xffcf44);

    const prevIdx = Math.max(0, Math.min(WORLDS.length - 1, this.clearedWorld - 1));
    const nextIdx = Math.max(0, Math.min(WORLDS.length - 1, this.clearedWorld));
    const prevW = WORLDS[prevIdx];
    const nextW = WORLDS[nextIdx];

    this.add.bitmapText(CENTER_X, 52, FONT_MED, `NEXT STOP: ${nextW.name}`, 12).setOrigin(0.5).setTint(0x48e0f0);

    // Sleek glowing hub beacons + 3 persisted stage rank chips (S/A/B/C) & best score summary per world
    WORLDS.forEach((w) => {
      const done = sessionStore.state.clearedWorlds.includes(w.index + 1) || w.index < this.clearedWorld;
      const isNext = w.index === nextIdx;
      const col = done ? 0x3be07e : isNext ? 0xffcf44 : 0x5c6896;

      // Outer subtle halo ring
      const halo = this.add.circle(w.mapX, w.mapY, isNext ? 15 : 11, col, isNext ? 0.22 : 0.14);
      halo.setStrokeStyle(2, col, 0.95);

      // Compact inner diamond marker (cleanly lets landmark art peek around it)
      const gem = this.add
        .rectangle(w.mapX, w.mapY, isNext ? 11 : 8, isNext ? 11 : 8, col, 0.95)
        .setAngle(45)
        .setStrokeStyle(1, 0x0b0d18);

      // World tag & name neatly backed by a compact dark pill for high readability over island art
      const worldTag = `W${w.index + 1} ${w.name.split(' ')[0]}`;
      const namePillW = Math.min(126, Math.max(88, worldTag.length * 10 + 10));
      this.add
        .rectangle(w.mapX, w.mapY + 25, namePillW, 16, 0x070914, 0.8)
        .setStrokeStyle(1, done ? 0x2d7a4f : isNext ? 0x8c6d1f : 0x2e3652, 0.75);
      this.add
        .bitmapText(w.mapX, w.mapY + 25, FONT_MED, worldTag, 12)
        .setOrigin(0.5)
        .setTint(done ? 0x3be07e : isNext ? 0xffcf44 : 0xbac4df);

      // Stage chips showing persisted S/A/B/C rank for every cleared stage (adapts cleanly to 3 or 4+ stages)
      let worldBestScore = 0;
      let anyPersisted = false;
      const chipCount = w.stages.length;
      const chipStep = chipCount > 3 ? 19 : 22;
      const chipW = chipCount > 3 ? 16 : 18;
      w.stages.forEach((st, si) => {
        const best = progressStore.getStageBest(st.id);
        if (best) {
          anyPersisted = true;
          if (best.bestScore > worldBestScore) worldBestScore = best.bestScore;
        }
        const stDone = sessionStore.state.clearedStages.includes(st.id) || done || best !== null;
        const px = Math.round(w.mapX + (si - (chipCount - 1) / 2) * chipStep);
        const py = w.mapY + 42;
        const chipCol = best ? getGradeColor(best.bestGrade) : stDone ? 0x3be07e : w.themeColor;
        this.add
          .rectangle(px, py, chipW, 12, stDone ? 0x10172b : isNext ? 0x221c34 : 0x151a2e, 0.94)
          .setStrokeStyle(1, chipCol);
        const chipLabel = best ? best.bestGrade : stDone ? '*' : '-';
        this.add
          .bitmapText(px, py, FONT_SMALL, chipLabel, 8)
          .setOrigin(0.5)
          .setTint(best ? chipCol : stDone ? 0x3be07e : 0x5c6896);
      });

      const statusLabel = anyPersisted
        ? `BEST ${String(worldBestScore).padStart(5, '0')}`
        : done
          ? 'CLEAR'
          : isNext
            ? 'NEXT!'
            : 'LOCKED';
      const statusTint = anyPersisted ? 0xffcf44 : done ? 0x3be07e : isNext ? 0xffa4c4 : 0x8f9bb8;
      const statusPillW = Math.max(54, statusLabel.length * 8 + 12);
      this.add
        .rectangle(w.mapX, w.mapY + 57, statusPillW, 13, 0x070914, 0.88)
        .setStrokeStyle(1, statusTint, 0.65);
      this.add
        .bitmapText(w.mapX, w.mapY + 57, FONT_SMALL, statusLabel, 8)
        .setOrigin(0.5)
        .setTint(statusTint);

      if (isNext) {
        this.arrivalRing = halo;
        this.tweens.add({ targets: halo, scale: 1.32, alpha: 0.42, duration: 520, yoyo: true, repeat: -1 });
        this.tweens.add({ targets: gem, scale: 1.16, duration: 520, yoyo: true, repeat: -1 });
      }
    });

    // Animated quadratic Bezier travel beacon gliding from cleared world -> next world
    this.fromPos = { x: prevW.mapX, y: prevW.mapY };
    this.toPos = { x: nextW.mapX, y: nextW.mapY };
    this.ctrlPos = {
      x: Math.round((prevW.mapX + nextW.mapX) / 2),
      y: Math.min(prevW.mapY, nextW.mapY) - 44
    };

    this.traveler = this.add.container(this.fromPos.x, this.fromPos.y).setDepth(20);
    const beaconGlow = this.add.circle(0, 0, 10, 0xffcf44, 0.28);
    if (this.textures.exists('corvid')) {
      const bird = this.add.sprite(0, -2, 'corvid', 2).setScale(0.62);
      if (this.anims.exists('corvid:fly')) bird.play('corvid:fly');
      this.traveler.add([beaconGlow, bird]);
    } else {
      const core = this.add.rectangle(0, 0, 8, 8, 0xffcf44).setAngle(45).setStrokeStyle(1, 0xffffff);
      this.traveler.add([beaconGlow, core]);
    }

    // Bottom info card displaying cleared world's persisted stage records (rank + best score) & next world info
    this.add.rectangle(CENTER_X, 306, 446, 84, 0x0b0d18, 0.93).setStrokeStyle(2, nextW.themeColor);
    this.add
      .bitmapText(CENTER_X, 274, FONT_SMALL, `${nextW.subtitle}`, 8)
      .setOrigin(0.5)
      .setTint(nextW.themeColor);

    const prevStageSummary = prevW.stages
      .map((st) => {
        const rec = progressStore.getStageBest(st.id);
        return rec ? `${st.stageNumber}:${rec.bestGrade} ${rec.bestScore}` : `${st.stageNumber}:--`;
      })
      .join(prevW.stages.length > 3 ? ' ' : '  ');
    this.add
      .bitmapText(CENTER_X, 287, FONT_SMALL, prevStageSummary.slice(0, 52), 8)
      .setOrigin(0.5)
      .setTint(0xffcf44);

    this.add
      .bitmapText(CENTER_X, 300, FONT_SMALL, nextW.description, 8)
      .setOrigin(0.5)
      .setTint(0xdbe2f4);
    this.add
      .bitmapText(
        CENTER_X,
        316,
        FONT_MED,
        `SCORE: ${String(sessionStore.state.players[0].score).padStart(6, '0')}  HI: ${String(progressStore.getTopScore()).padStart(6, '0')}`,
        12
      )
      .setOrigin(0.5)
      .setTint(0x48e0f0);

    this.goPrompt = this.add
      .bitmapText(CENTER_X, 336, FONT_MED, this.getTravelPromptLabel(), 12)
      .setOrigin(0.5)
      .setTint(0xffcf44);
    this.tweens.add({ targets: this.goPrompt, alpha: 0.3, duration: 420, yoyo: true, repeat: -1 });

    this.input.on(Phaser.Input.Events.POINTER_DOWN, () => {
      if (this.guardMs <= 0) this.proceed();
    });
  }

  private proceed(): void {
    if (isSceneTransitioning(this)) return;
    fmSynth.sfx('menu_select');
    if (this.nextCutsceneId) {
      transitionToScene(this, 'CutsceneScene', { cutsceneId: this.nextCutsceneId }, 200);
    } else {
      transitionToScene(this, 'EndingScene', undefined, 220);
    }
  }

  public update(_time: number, delta: number): void {
    const dtMs = Math.min(delta, 50);
    const dtSec = dtMs / 1000;
    this.mapElapsedSec += dtSec;

    const mapMode = visualFlags.get('worldMapLive');
    const showBeads = mapMode === 'route_pulse';
    const showClouds = mapMode === 'sky_clouds';
    for (let i = 0; i < this.routeBeads.length; i++) {
      const bead = this.routeBeads[i];
      bead.setVisible(showBeads);
      if (showBeads) {
        const u = (this.mapElapsedSec * 0.55 + i * 0.25) % 1;
        const inv = 1 - u;
        bead.setPosition(
          Math.round(inv * inv * this.fromPos.x + 2 * inv * u * this.ctrlPos.x + u * u * this.toPos.x),
          Math.round(inv * inv * this.fromPos.y + 2 * inv * u * this.ctrlPos.y + u * u * this.toPos.y)
        );
      }
    }
    for (let i = 0; i < this.skyClouds.length; i++) {
      const c = this.skyClouds[i];
      c.obj.setVisible(showClouds);
      if (showClouds) {
        c.obj.x += c.speed * dtSec;
        if (c.obj.x > GAME_WIDTH + 60) c.obj.x = -60;
      }
    }

    if (this.guardMs > 0) this.guardMs = Math.max(0, this.guardMs - dtMs);

    // Animate Bezier traveler gliding along the golden map arc
    if (!this.travelDone) {
      this.travelT = Math.min(1, this.travelT + dtSec / this.travelDurationSec);
      const u = 1 - Math.pow(1 - this.travelT, 2); // quad ease-out
      const inv = 1 - u;
      const bx = inv * inv * this.fromPos.x + 2 * inv * u * this.ctrlPos.x + u * u * this.toPos.x;
      const by = inv * inv * this.fromPos.y + 2 * inv * u * this.ctrlPos.y + u * u * this.toPos.y;
      this.traveler.setPosition(Math.round(bx), Math.round(by));

      if (!false) {
        this.trailAccum += dtMs;
        if (this.trailAccum >= 75) {
          this.trailAccum = 0;
          const spark = this.add.rectangle(Math.round(bx), Math.round(by), 3, 3, 0xffcf44, 0.85).setDepth(15);
          this.tweens.add({
            targets: spark,
            alpha: 0,
            scale: 0.3,
            duration: 420,
            onComplete: () => {
              if (spark.active) spark.destroy();
            }
          });
        }
      }

      if (this.travelT >= 1) {
        this.travelDone = true;
        fmSynth.sfx('go_chime');
        if (this.arrivalRing) {
          const pulse = this.add
            .circle(this.toPos.x, this.toPos.y, 12, 0xffcf44, 0)
            .setStrokeStyle(2, 0xffcf44, 0.95)
            .setDepth(18);
          this.tweens.add({
            targets: pulse,
            scale: 2.6,
            alpha: 0,
            duration: 560,
            ease: 'Quad.easeOut',
            onComplete: () => {
              if (pulse.active) pulse.destroy();
            }
          });
        }
      }
    }

    if (this.guardMs > 0 || isSceneTransitioning(this)) return;

    const inp = this.inputMgr.poll(0, false, this.time.now);
    if (inp.justAttack || inp.justStart) this.proceed();
  }
}
