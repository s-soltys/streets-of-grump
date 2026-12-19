import Phaser from 'phaser';
import { CENTER_X, FONT_MED, FONT_SMALL, GAME_WIDTH, HUD_HEIGHT } from '../config/display';
import { FIGHTER_MAP } from '../data/characters';
import { featureFlags } from '../systems/FeatureFlags';
import { sessionStore } from '../systems/SessionStore';
import { applyRetroCameraFilters, settingsStore } from '../systems/SettingsStore';
import type { FighterId, HudSnapshot, HudWeaponSnapshot } from '../types/game';

export type { HudSnapshot, HudWeaponSnapshot };

interface WeaponBadgeUi {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Rectangle;
  icon: Phaser.GameObjects.Sprite;
  label: Phaser.GameObjects.BitmapText;
  pips: Phaser.GameObjects.Rectangle[];
}

export class HudScene extends Phaser.Scene {
  private p1Frame!: Phaser.GameObjects.Rectangle;
  private p1Portrait!: Phaser.GameObjects.Image;
  private p1Name!: Phaser.GameObjects.BitmapText;
  private p1Lives!: Phaser.GameObjects.BitmapText;
  private p1Score!: Phaser.GameObjects.BitmapText;
  private p1HpFill!: Phaser.GameObjects.Rectangle;
  private p1BenchBars: { bar: Phaser.GameObjects.Rectangle; box: Phaser.GameObjects.Rectangle }[] = [];
  private p1SwapPip!: Phaser.GameObjects.Rectangle;
  private p1WeaponUi!: WeaponBadgeUi;

  private p2Group!: Phaser.GameObjects.Container;
  private p2Frame!: Phaser.GameObjects.Rectangle;
  private p2Portrait!: Phaser.GameObjects.Image;
  private p2Name!: Phaser.GameObjects.BitmapText;
  private p2Lives!: Phaser.GameObjects.BitmapText;
  private p2Score!: Phaser.GameObjects.BitmapText;
  private p2HpFill!: Phaser.GameObjects.Rectangle;
  private p2SwapPip!: Phaser.GameObjects.Rectangle;
  private p2WeaponUi!: WeaponBadgeUi;

  private stageText!: Phaser.GameObjects.BitmapText;
  private timerText!: Phaser.GameObjects.BitmapText;
  private corvidBadge!: Phaser.GameObjects.BitmapText;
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

    // Top translucent HUD strip (480x56)
    this.add.rectangle(CENTER_X, HUD_HEIGHT / 2, GAME_WIDTH, HUD_HEIGHT, 0x05060e, 0.74);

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
      this.p1BenchBars.push({ box, bar });
    }

    // 1P Weapon Badge (below top HUD bar, visible only while holding a weapon)
    this.p1WeaponUi = this.buildWeaponBadge(8, 60);

    // ---- Center Stage, Timer & Corvid Awakening Badge ----
    this.stageText = this.add.bitmapText(CENTER_X, 5, FONT_SMALL, 'W1-1', 8).setOrigin(0.5, 0).setTint(0x48e0f0);
    this.timerText = this.add.bitmapText(CENTER_X, 29, FONT_SMALL, '99', 24).setOrigin(0.5).setTint(0xffcf44);
    this.corvidBadge = this.add.bitmapText(CENTER_X, 49, FONT_SMALL, 'CORVID', 8).setOrigin(0.5).setTint(0xc084fc).setVisible(false);

    // ---- 2P HUD (Right mirrored: x = 282..480) ----
    this.p2Group = this.add.container(0, 0);
    this.p2Frame = this.add.rectangle(GAME_WIDTH - 26, 28, 44, 44, 0x090b16).setStrokeStyle(1, 0x48e0f0);
    this.p2Portrait = this.add.image(GAME_WIDTH - 26, 28, 'hud-brian');
    this.p2Name = this.add.bitmapText(GAME_WIDTH - 54, 4, FONT_MED, 'BRIAN', 12).setOrigin(1, 0).setTint(0x48e0f0);
    this.p2Lives = this.add.bitmapText(GAME_WIDTH - 194, 4, FONT_MED, 'x3', 12).setTint(0xffffff);
    this.p2Score = this.add.bitmapText(GAME_WIDTH - 54, 18, FONT_SMALL, '000000', 8).setOrigin(1, 0).setTint(0xffcf44);
    const p2HpBack = this.add.rectangle(GAME_WIDTH - 124, 32, 140, 9, 0x7c1118).setStrokeStyle(1, 0x0d0e1a);
    this.p2HpFill = this.add.rectangle(GAME_WIDTH - 193, 32, 138, 7, 0x48e0f0).setOrigin(0, 0.5);
    this.p2SwapPip = this.add.rectangle(GAME_WIDTH - 80, 47, 26, 5, 0x3be07e).setOrigin(0, 0.5);
    this.p2Group.add([
      this.p2Frame,
      this.p2Portrait,
      this.p2Name,
      this.p2Lives,
      this.p2Score,
      p2HpBack,
      this.p2HpFill,
      this.p2SwapPip
    ]);
    this.p2Group.setVisible(sessionStore.state.twoPlayer);

    this.p2WeaponUi = this.buildWeaponBadge(GAME_WIDTH - 166, 60);

    // ---- Flashing GO arrow, Boss Warning & Combo Counter ----
    this.goArrow = this.add.sprite(426, 94, 'go-arrow', 0);
    if (this.anims.exists('go-arrow:flash')) this.goArrow.play('go-arrow:flash');
    this.goArrow.setVisible(false);

    this.bossBannerText = this.add
      .bitmapText(CENTER_X, 96, FONT_SMALL, '', 16)
      .setOrigin(0.5)
      .setTint(0xff4c4c)
      .setVisible(false);

    this.comboText = this.add
      .bitmapText(GAME_WIDTH - 12, 122, FONT_MED, '', 12)
      .setOrigin(1, 0.5)
      .setTint(0xffcf44)
      .setVisible(false);

    // ---- Enemy / Multi-Bar Boss Health (Bottom-Left) ----
    this.enemyContainer = this.add.container(0, 0);
    this.enemyPanel = this.add.rectangle(142, 334, 268, 42, 0x070812, 0.86).setStrokeStyle(1, 0x47527c);
    this.enemyPortraitBox = this.add.rectangle(28, 334, 40, 40, 0x101324).setStrokeStyle(1, 0xf97316);
    this.enemyPortrait = this.add.image(28, 334, 'hud-boss_cone');
    this.enemyName = this.add.bitmapText(54, 317, FONT_MED, 'ENEMY', 12).setTint(0xffb454);
    this.enemyHpBack = this.add.rectangle(54, 342, 212, 10, 0x261014).setOrigin(0, 0.5).setStrokeStyle(1, 0x0a0a12);
    this.enemyHpMid = this.add.rectangle(54, 342, 212, 8, 0xe63946).setOrigin(0, 0.5);
    this.enemyHpTop = this.add.rectangle(54, 342, 212, 8, 0x3be07e).setOrigin(0, 0.5);
    this.enemyBarTag = this.add.bitmapText(268, 319, FONT_SMALL, '', 8).setOrigin(1, 0).setTint(0xffcf44);
    this.enemyContainer.add([
      this.enemyPanel,
      this.enemyPortraitBox,
      this.enemyPortrait,
      this.enemyName,
      this.enemyHpBack,
      this.enemyHpMid,
      this.enemyHpTop,
      this.enemyBarTag
    ]);
    this.enemyContainer.setVisible(false);

    const stageScene = this.scene.get('StageScene');
    const onHud = (snap: HudSnapshot) => this.applySnapshot(snap);
    stageScene.events.on('hud:update', onHud);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      stageScene.events.off('hud:update', onHud);
    });
  }

  private buildWeaponBadge(leftX: number, topY: number): WeaponBadgeUi {
    const w = 158;
    const h = 26;
    const container = this.add.container(leftX, topY);
    const bg = this.add.rectangle(w / 2, h / 2, w, h, 0x080a16, 0.84).setStrokeStyle(1, 0x48e0f0);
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
    return { container, bg, icon, label, pips };
  }

  private updateWeaponBadge(ui: WeaponBadgeUi, weapon: HudWeaponSnapshot | null | undefined): void {
    if (!weapon || weapon.uses <= 0) {
      ui.container.setVisible(false);
      return;
    }
    ui.container.setVisible(true);
    ui.icon.setFrame(weapon.itemFrame);
    ui.label.setText(weapon.label.slice(0, 14));

    const low = weapon.uses <= 2;
    const flashOn = Math.floor(this.time.now / 83) % 2 === 0; // ~6 Hz warning flash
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
      }
      img.setDisplaySize(42, 42);
    } else {
      if (img.texture.key !== hudKey) img.setTexture(hudKey);
      img.setDisplaySize(36, 36);
    }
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

    this.updateHeroPortrait(this.p1Portrait, p1.activeFighter, p1Def.hudKey, snap.p1PortraitMood ?? 0, snap.comboCount);
    this.p1Name.setText(p1Def.shortName);
    this.p1Lives.setText(`x${p1.lives}`);
    this.p1Score.setText(String(p1.score).padStart(6, '0'));
    const p1Pct = Math.max(0, Math.min(1, p1Mem.hp / Math.max(1, p1Mem.maxHp)));
    this.p1HpFill.width = Math.round(138 * p1Pct);
    this.p1HpFill.setFillStyle(p1Pct > 0.3 ? 0xffd633 : 0xff4444);
    this.p1SwapPip.width = Math.round(26 * snap.p1SwapReady);
    this.p1SwapPip.setFillStyle(snap.p1SwapReady >= 1 ? 0x3be07e : 0xf59e0b);

    const bench = p1.team.filter((m) => m.id !== p1.activeFighter);
    bench.forEach((m, i) => {
      const ui = this.p1BenchBars[i];
      if (!ui) return;
      const pct = m.ko ? 0 : Math.max(0, Math.min(1, m.hp / Math.max(1, m.maxHp)));
      ui.bar.width = Math.round(24 * pct);
      ui.bar.setFillStyle(m.ko ? 0x444444 : FIGHTER_MAP[m.id].accentColor);
    });

    this.updateWeaponBadge(this.p1WeaponUi, snap.p1Weapon);

    const p2 = sessionStore.state.players[1];
    this.p2Group.setVisible(p2.active);
    if (p2.active) {
      const p2Def = FIGHTER_MAP[p2.activeFighter];
      const p2Mem = sessionStore.getMember(1, p2.activeFighter);
      this.updateHeroPortrait(this.p2Portrait, p2.activeFighter, p2Def.hudKey, snap.p2PortraitMood ?? 0, snap.comboCount);
      this.p2Name.setText(p2Def.shortName);
      this.p2Lives.setText(`x${p2.lives}`);
      this.p2Score.setText(String(p2.score).padStart(6, '0'));
      this.p2HpFill.width = Math.round(138 * Math.max(0, Math.min(1, p2Mem.hp / Math.max(1, p2Mem.maxHp))));
      this.p2SwapPip.width = Math.round(26 * snap.p2SwapReady);
      this.updateWeaponBadge(this.p2WeaponUi, snap.p2Weapon);
    } else {
      this.p2WeaponUi.container.setVisible(false);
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
      this.enemyName.setText(snap.lastEnemy.name.slice(0, 14));
      const hasPortrait = Boolean(snap.lastEnemy.hudKey && this.textures.exists(snap.lastEnemy.hudKey));
      this.enemyPortraitBox.setVisible(hasPortrait);
      this.enemyPortrait.setVisible(hasPortrait);
      if (hasPortrait && snap.lastEnemy.hudKey) {
        this.enemyPortrait.setTexture(snap.lastEnemy.hudKey);
        this.enemyPortrait.setDisplaySize(36, 36);
      }
      const leftX = hasPortrait ? 54 : 18;
      const barW = hasPortrait ? 212 : 228;
      const panelW = hasPortrait ? 268 : 248;
      this.enemyName.x = leftX;
      this.enemyHpBack.setPosition(leftX, 342);
      if (this.enemyHpBack.width !== barW) this.enemyHpBack.setSize(barW, 10);
      this.enemyHpMid.setPosition(leftX, 342);
      this.enemyHpTop.setPosition(leftX, 342);
      if (this.enemyPanel.width !== panelW) this.enemyPanel.setSize(panelW, 42);
      this.enemyPanel.x = hasPortrait ? 142 : 132;
      this.enemyBarTag.x = leftX + barW;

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
