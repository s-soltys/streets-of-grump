import Phaser from 'phaser';
import { FIGHTER_MAP } from '../data/characters';
import { sessionStore } from '../systems/SessionStore';
import { applyRetroCameraFilters, settingsStore } from '../systems/SettingsStore';

export interface HudSnapshot {
  stageNumber: string;
  timeLeft: number;
  showGo: boolean;
  bossBanner: string | null;
  p1SwapReady: number;
  p2SwapReady: number;
  comboCount: number;
  comboTimerMs: number;
  lastEnemy: {
    name: string;
    hp: number;
    maxHp: number;
    bars: number;
    isBoss: boolean;
    hudKey?: string;
  } | null;
}

export class HudScene extends Phaser.Scene {
  private p1Portrait!: Phaser.GameObjects.Image;
  private p1Name!: Phaser.GameObjects.BitmapText;
  private p1Lives!: Phaser.GameObjects.BitmapText;
  private p1Score!: Phaser.GameObjects.BitmapText;
  private p1HpFill!: Phaser.GameObjects.Rectangle;
  private p1BenchBars: { bar: Phaser.GameObjects.Rectangle; box: Phaser.GameObjects.Rectangle }[] = [];
  private p1SwapPip!: Phaser.GameObjects.Rectangle;

  private p2Group!: Phaser.GameObjects.Container;
  private p2Portrait!: Phaser.GameObjects.Image;
  private p2Name!: Phaser.GameObjects.BitmapText;
  private p2Lives!: Phaser.GameObjects.BitmapText;
  private p2Score!: Phaser.GameObjects.BitmapText;
  private p2HpFill!: Phaser.GameObjects.Rectangle;
  private p2SwapPip!: Phaser.GameObjects.Rectangle;

  private stageText!: Phaser.GameObjects.BitmapText;
  private timerText!: Phaser.GameObjects.BitmapText;
  private corvidBadge!: Phaser.GameObjects.BitmapText;
  private p1Frame!: Phaser.GameObjects.Rectangle;
  private goArrow!: Phaser.GameObjects.Sprite;
  private bossBannerText!: Phaser.GameObjects.BitmapText;
  private comboText!: Phaser.GameObjects.BitmapText;

  private enemyContainer!: Phaser.GameObjects.Container;
  private enemyPanel!: Phaser.GameObjects.Rectangle;
  private enemyPortraitBox!: Phaser.GameObjects.Rectangle;
  private enemyPortrait!: Phaser.GameObjects.Image;
  private enemyName!: Phaser.GameObjects.BitmapText;
  private enemyHpBack!: Phaser.GameObjects.Rectangle;
  private enemyHpMid!: Phaser.GameObjects.Rectangle;
  private enemyHpTop!: Phaser.GameObjects.Rectangle;
  private enemyBarTag!: Phaser.GameObjects.BitmapText;
  private enemyHideTimer = 0;

  constructor() {
    super({ key: 'HudScene' });
  }

  public create(): void {
    this.p1BenchBars = [];
    this.enemyHideTimer = 0;
    applyRetroCameraFilters(this, this.cameras.main);

    const unsub = settingsStore.subscribe(() => applyRetroCameraFilters(this, this.cameras.main));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsub);

    this.add.rectangle(160, 21, 320, 42, 0x05060e, 0.68);

    // 1P HUD
    this.p1Frame = this.add.rectangle(16, 16, 26, 26, 0x090b16).setStrokeStyle(1, 0xf5b942);
    this.p1Portrait = this.add.image(16, 16, 'hud-danny');
    this.p1Name = this.add.bitmapText(33, 3, 'arcade', 'DANNY', 8).setTint(0xffcf44);
    this.p1Lives = this.add.bitmapText(120, 3, 'arcade', 'x3', 8).setOrigin(1, 0).setTint(0xffffff);
    this.p1Score = this.add.bitmapText(33, 12, 'arcade', '000000', 8).setTint(0x48e0f0);
    this.add.rectangle(77, 25, 88, 7, 0x7c1118).setStrokeStyle(1, 0x0d0e1a);
    this.p1HpFill = this.add.rectangle(34, 25, 86, 5, 0xffd633).setOrigin(0, 0.5);
    this.add.bitmapText(33, 31, 'arcade', 'TAG', 8).setTint(0x9ca4c0);
    this.p1SwapPip = this.add.rectangle(62, 35, 16, 4, 0x3be07e).setOrigin(0, 0.5);

    for (let i = 0; i < 2; i++) {
      const bx = 83 + i * 20;
      const box = this.add.rectangle(bx + 8, 35, 17, 4, 0x261218).setStrokeStyle(1, 0x3f4a70);
      const bar = this.add.rectangle(bx + 1, 35, 15, 2, 0x3be07e).setOrigin(0, 0.5);
      this.p1BenchBars.push({ box, bar });
    }

    // Center Stage, Timer & Corvid Awakening Badge
    this.stageText = this.add.bitmapText(160, 4, 'arcade', 'W1-1', 8).setOrigin(0.5, 0).setTint(0x48e0f0);
    this.timerText = this.add.bitmapText(160, 23, 'arcade', '99', 16).setOrigin(0.5).setTint(0xffcf44);
    this.corvidBadge = this.add.bitmapText(160, 38, 'arcade', 'CORVID', 8).setOrigin(0.5).setTint(0xc084fc).setVisible(false);

    // 2P HUD
    this.p2Group = this.add.container(0, 0);
    this.p2Group.add(this.add.rectangle(304, 16, 26, 26, 0x090b16).setStrokeStyle(1, 0x48e0f0));
    this.p2Portrait = this.add.image(304, 16, 'hud-brian');
    this.p2Name = this.add.bitmapText(287, 3, 'arcade', 'BRIAN', 8).setOrigin(1, 0).setTint(0x48e0f0);
    this.p2Lives = this.add.bitmapText(200, 3, 'arcade', 'x3', 8).setTint(0xffffff);
    this.p2Score = this.add.bitmapText(287, 12, 'arcade', '000000', 8).setOrigin(1, 0).setTint(0xffcf44);
    this.p2Group.add(this.add.rectangle(243, 25, 88, 7, 0x7c1118).setStrokeStyle(1, 0x0d0e1a));
    this.p2HpFill = this.add.rectangle(200, 25, 86, 5, 0x48e0f0).setOrigin(0, 0.5);
    this.p2SwapPip = this.add.rectangle(270, 35, 16, 4, 0x3be07e).setOrigin(0, 0.5);
    this.p2Group.add([this.p2Portrait, this.p2Name, this.p2Lives, this.p2Score, this.p2HpFill, this.p2SwapPip]);
    this.p2Group.setVisible(sessionStore.state.twoPlayer);

    // Flashing GO arrow & Boss Warning
    this.goArrow = this.add.sprite(280, 62, 'go-arrow', 0);
    this.goArrow.play('go-arrow:flash');
    this.goArrow.setVisible(false);

    this.bossBannerText = this.add.bitmapText(160, 66, 'arcade', '', 16).setOrigin(0.5).setTint(0xff4c4c).setVisible(false);

    // Combo Counter (Top-Right under 2P zone)
    this.comboText = this.add.bitmapText(312, 86, 'arcade', '', 8).setOrigin(1, 0.5).setTint(0xffcf44).setVisible(false);

    // Enemy / Multi-Bar Boss Health (Bottom-Left)
    this.enemyContainer = this.add.container(0, 0);
    this.enemyPanel = this.add.rectangle(90, 224, 172, 26, 0x070812, 0.84).setStrokeStyle(1, 0x47527c);
    this.enemyPortraitBox = this.add.rectangle(19, 224, 24, 24, 0x101324).setStrokeStyle(1, 0xf97316);
    this.enemyPortrait = this.add.image(19, 224, 'hud-boss_cone');
    this.enemyName = this.add.bitmapText(35, 213, 'arcade', 'ENEMY', 8).setTint(0xffb454);
    this.enemyHpBack = this.add.rectangle(35, 229, 130, 7, 0x261014).setOrigin(0, 0.5).setStrokeStyle(1, 0x0a0a12);
    this.enemyHpMid = this.add.rectangle(35, 229, 130, 5, 0xe63946).setOrigin(0, 0.5);
    this.enemyHpTop = this.add.rectangle(35, 229, 130, 5, 0x3be07e).setOrigin(0, 0.5);
    this.enemyBarTag = this.add.bitmapText(168, 213, 'arcade', '', 8).setOrigin(1, 0).setTint(0xffcf44);
    this.enemyContainer.add([
      this.enemyPanel, this.enemyPortraitBox, this.enemyPortrait, this.enemyName,
      this.enemyHpBack, this.enemyHpMid, this.enemyHpTop, this.enemyBarTag
    ]);
    this.enemyContainer.setVisible(false);

    const stageScene = this.scene.get('StageScene');
    const onHud = (snap: HudSnapshot) => this.applySnapshot(snap);
    stageScene.events.on('hud:update', onHud);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      stageScene.events.off('hud:update', onHud);
    });
  }

  private applySnapshot(snap: HudSnapshot): void {
    const p1 = sessionStore.state.players[0];
    const p1Def = FIGHTER_MAP[p1.activeFighter];
    const p1Mem = sessionStore.getMember(0, p1.activeFighter);
    const corvidActive = sessionStore.hasPhase('corvid_awakening');

    this.p1Frame.setStrokeStyle(corvidActive ? 2 : 1, corvidActive ? 0xc084fc : 0xf5b942);
    this.corvidBadge.setVisible(corvidActive);
    if (corvidActive) {
      this.corvidBadge.setTint(Math.floor(this.time.now / 260) % 2 === 0 ? 0xc084fc : 0xfacc15);
    }

    this.p1Portrait.setTexture(p1Def.hudKey);
    this.p1Name.setText(p1Def.shortName);
    this.p1Lives.setText(`x${p1.lives}`);
    this.p1Score.setText(String(p1.score).padStart(6, '0'));
    const p1Pct = Math.max(0, Math.min(1, p1Mem.hp / Math.max(1, p1Mem.maxHp)));
    this.p1HpFill.width = Math.round(86 * p1Pct);
    this.p1HpFill.setFillStyle(p1Pct > 0.3 ? 0xffd633 : 0xff4444);
    this.p1SwapPip.width = Math.round(16 * snap.p1SwapReady);
    this.p1SwapPip.setFillStyle(snap.p1SwapReady >= 1 ? 0x3be07e : 0xf59e0b);

    const bench = p1.team.filter((m) => m.id !== p1.activeFighter);
    bench.forEach((m, i) => {
      const ui = this.p1BenchBars[i];
      if (!ui) return;
      const pct = m.ko ? 0 : Math.max(0, Math.min(1, m.hp / Math.max(1, m.maxHp)));
      ui.bar.width = Math.round(15 * pct);
      ui.bar.setFillStyle(m.ko ? 0x444444 : FIGHTER_MAP[m.id].accentColor);
    });

    const p2 = sessionStore.state.players[1];
    this.p2Group.setVisible(p2.active);
    if (p2.active) {
      const p2Def = FIGHTER_MAP[p2.activeFighter];
      const p2Mem = sessionStore.getMember(1, p2.activeFighter);
      this.p2Portrait.setTexture(p2Def.hudKey);
      this.p2Name.setText(p2Def.shortName);
      this.p2Lives.setText(`x${p2.lives}`);
      this.p2Score.setText(String(p2.score).padStart(6, '0'));
      this.p2HpFill.width = Math.round(86 * Math.max(0, Math.min(1, p2Mem.hp / Math.max(1, p2Mem.maxHp))));
      this.p2SwapPip.width = Math.round(16 * snap.p2SwapReady);
    }

    this.stageText.setText(snap.stageNumber);
    this.timerText.setText(String(Math.max(0, Math.floor(snap.timeLeft))).padStart(2, '0'));
    this.timerText.setTint(snap.timeLeft <= 15 ? 0xff4c4c : 0xffcf44);
    this.goArrow.setVisible(snap.showGo);

    if (snap.bossBanner) {
      this.bossBannerText.setVisible(true);
      this.bossBannerText.setText(snap.bossBanner);
      this.bossBannerText.setAlpha(Math.floor(this.time.now / 120) % 2 === 0 ? 1 : 0.35);
    } else {
      this.bossBannerText.setVisible(false);
    }

    if (snap.comboCount >= 2 && snap.comboTimerMs > 0) {
      const tag = snap.comboCount >= 8 ? 'UNSTOPPABLE!' : snap.comboCount >= 5 ? 'RADICAL!' : 'HITS!';
      this.comboText.setVisible(true);
      this.comboText.setText(`${snap.comboCount} ${tag}`);
      this.comboText.setTint(snap.comboCount >= 8 ? 0xff66cc : snap.comboCount >= 5 ? 0x48e0f0 : 0xffcf44);
    } else {
      this.comboText.setVisible(false);
    }

    if (snap.lastEnemy && snap.lastEnemy.hp > 0) {
      this.enemyContainer.setVisible(true);
      this.enemyHideTimer = 2600;
      this.enemyName.setText(snap.lastEnemy.name.slice(0, 13));
      const hasPortrait = Boolean(snap.lastEnemy.hudKey);
      this.enemyPortraitBox.setVisible(hasPortrait);
      this.enemyPortrait.setVisible(hasPortrait);
      if (hasPortrait && snap.lastEnemy.hudKey) this.enemyPortrait.setTexture(snap.lastEnemy.hudKey);
      const leftX = hasPortrait ? 35 : 12;
      const barW = hasPortrait ? 130 : 146;
      this.enemyName.x = leftX;
      this.enemyHpBack.setPosition(leftX, 229);
      this.enemyHpBack.width = barW;
      this.enemyHpMid.setPosition(leftX, 229);
      this.enemyHpTop.setPosition(leftX, 229);
      this.enemyPanel.width = hasPortrait ? 172 : 162;
      this.enemyPanel.x = hasPortrait ? 90 : 85;
      const bars = snap.lastEnemy.bars;
      const maxBarHp = snap.lastEnemy.maxHp / bars;
      const barIdx = Math.min(bars - 1, Math.floor((snap.lastEnemy.hp - 0.01) / maxBarHp));
      const inBar = snap.lastEnemy.hp - barIdx * maxBarHp;
      const frac = Math.max(0, Math.min(1, inBar / Math.max(1, maxBarHp)));

      // Red -> Yellow -> Green -> Purple (4th bar for Empress J.K. Scowling!)
      const colors = [0xe63946, 0xffd633, 0x3be07e, 0xc084fc];
      this.enemyHpMid.setFillStyle(barIdx > 0 ? colors[Math.min(3, barIdx - 1)] : 0x261014);
      this.enemyHpMid.width = barIdx > 0 ? barW : 0;
      this.enemyHpTop.setFillStyle(colors[Math.min(3, barIdx)]);
      this.enemyHpTop.width = Math.round(barW * frac);
      this.enemyBarTag.setText(bars > 1 ? `x${barIdx + 1}` : '');
    } else if (this.enemyHideTimer > 0) {
      this.enemyHideTimer -= 16;
      if (this.enemyHideTimer <= 0) this.enemyContainer.setVisible(false);
    }
  }
}
