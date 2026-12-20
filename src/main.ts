import Phaser from 'phaser';
import { fmSynth } from './audio/fmSynth';
import { GAME_HEIGHT, GAME_VERSION_LABEL, GAME_WIDTH } from './config/display';
import { BootScene } from './scenes/BootScene';
import { CharacterSelectScene } from './scenes/CharacterSelectScene';
import { CorvidRitualScene } from './scenes/CorvidRitualScene';
import { CutsceneScene } from './scenes/CutsceneScene';
import { EndingScene } from './scenes/EndingScene';
import { HorizontalRaceScene } from './scenes/HorizontalRaceScene';
import { HudScene } from './scenes/HudScene';
import { PauseScene } from './scenes/PauseScene';
import { StageClearScene } from './scenes/StageClearScene';
import { StageScene } from './scenes/StageScene';
import { TitleScene } from './scenes/TitleScene';
import { VerticalRaceScene } from './scenes/VerticalRaceScene';
import { WorldMapScene } from './scenes/WorldMapScene';
import { featureFlags } from './systems/FeatureFlags';
import { settingsStore } from './systems/SettingsStore';

declare const __STUDIO_ENABLED__: boolean;

// Apply session-only ?ff=... feature flag overrides before scene boot
featureFlags.applyUrlOverrides();

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game-container',
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  backgroundColor: '#05050a',
  pixelArt: true,
  antialias: false,
  roundPixels: true,
  fps: {
    limit: 60,
    target: 60
  },
  render: {
    pixelArt: true,
    antialias: false,
    roundPixels: true,
    sdfShapes: false,
    stencil: false,
    mipmapRegeneration: false,
    powerPreference: 'high-performance'
  },
  input: {
    keyboard: true,
    gamepad: true
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.NO_CENTER,
    autoRound: true,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    min: { width: 320, height: 240 }
  },
  scene: [
    BootScene,
    TitleScene,
    CharacterSelectScene,
    CutsceneScene,
    CorvidRitualScene,
    StageScene,
    HorizontalRaceScene,
    VerticalRaceScene,
    HudScene,
    PauseScene,
    StageClearScene,
    WorldMapScene,
    EndingScene
  ]
};

const game = new Phaser.Game(config);

// Wire arcade cabinet bezel controls
function wireCabinetControls(): void {
  const btnCrt = document.getElementById('btn-scanlines');
  const btnVdp = document.getElementById('btn-vdp');
  const btnMute = document.getElementById('btn-mute');
  const btnFull = document.getElementById('btn-fullscreen');
  const crtOverlay = document.getElementById('crt-overlay');
  const controlsBtn = document.getElementById('btn-controls') as HTMLButtonElement | null;
  const controlsDialog = document.getElementById('controls-dialog') as HTMLDialogElement | null;

  const worldLabel = document.getElementById('cabinet-world-label');
  if (worldLabel) {
    worldLabel.textContent = GAME_VERSION_LABEL;
  }

  const syncUi = () => {
    const s = settingsStore.get();
    const vdpActive = s.vdpQuantize || !featureFlags.isEnabled('modernColorDepth');
    if (btnCrt) {
      btnCrt.setAttribute('aria-pressed', String(s.crt));
      btnCrt.textContent = s.crt ? 'CRT: ON' : 'CRT: OFF';
    }
    if (crtOverlay) {
      crtOverlay.classList.toggle('is-off', !s.crt);
    }
    if (btnVdp) {
      btnVdp.setAttribute('aria-pressed', String(vdpActive));
      btnVdp.textContent = vdpActive ? '9-BIT: ON' : '9-BIT: OFF';
    }
    if (btnMute) {
      btnMute.setAttribute('aria-pressed', String(s.muted));
      btnMute.textContent = s.muted ? 'SFX: OFF' : 'SFX: ON';
    }
  };

  syncUi();
  settingsStore.subscribe(syncUi);
  featureFlags.subscribe(syncUi);

  btnCrt?.addEventListener('click', () => {
    const s = settingsStore.get();
    settingsStore.update({ crt: !s.crt });
  });
  btnVdp?.addEventListener('click', () => {
    const s = settingsStore.get();
    settingsStore.update({ vdpQuantize: !s.vdpQuantize });
  });
  btnMute?.addEventListener('click', () => {
    fmSynth.unlock();
    const s = settingsStore.get();
    settingsStore.update({ muted: !s.muted });
  });
  btnFull?.addEventListener('click', () => {
    const viewport = document.getElementById('screen-viewport');
    if (!document.fullscreenElement && viewport?.requestFullscreen) {
      void viewport.requestFullscreen();
    } else if (document.fullscreenElement && document.exitFullscreen) {
      void document.exitFullscreen();
    }
  });

  window.addEventListener('sog:stage-change', (ev: Event) => {
    const custom = ev as CustomEvent<string>;
    if (worldLabel && custom.detail) worldLabel.textContent = custom.detail;
  });

  // Unlock Web Audio & focus game cleanly on first interaction (blurring header buttons)
  const gameContainer = document.getElementById('game-container');
  gameContainer?.addEventListener('pointerdown', () => {
    const active = document.activeElement as HTMLElement | null;
    if (active && active !== document.body && active.tagName === 'BUTTON') {
      active.blur();
    }
    const canvas = gameContainer.querySelector('canvas');
    if (canvas) {
      canvas.setAttribute('tabindex', '0');
      canvas.focus({ preventScroll: true });
    }
    window.focus();
    fmSynth.unlock();
  });
  controlsDialog?.addEventListener('close', () => {
    const active = document.activeElement as HTMLElement | null;
    if (active && active.tagName === 'BUTTON') active.blur();
    const canvas = gameContainer?.querySelector('canvas');
    if (canvas) {
      canvas.setAttribute('tabindex', '0');
      canvas.focus({ preventScroll: true });
    }
  });
  window.addEventListener('keydown', () => fmSynth.unlock(), { once: true });

  const studioBtn = document.getElementById('btn-studio');
  const isStandalone = Boolean((window as unknown as { __SOG_INLINE_ASSETS__?: unknown }).__SOG_INLINE_ASSETS__);
  if (studioBtn && (!__STUDIO_ENABLED__ || isStandalone)) {
    studioBtn.remove();
  }

  // Modern Web Guidance progressive enhancement fallbacks for Invoker Commands & closedby
  if (controlsDialog && controlsBtn && !('commandForElement' in HTMLButtonElement.prototype)) {
    controlsBtn.addEventListener('click', () => {
      controlsDialog.showModal();
    });
  }
  if (controlsDialog && !('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e: PointerEvent, dlg: HTMLDialogElement) => {
      const r = dlg.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    controlsDialog.addEventListener('pointerdown', (e) => {
      pressedOutside = outside(e, controlsDialog);
    });
    controlsDialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && outside(e, controlsDialog)) controlsDialog.close();
    });
  }
}

wireCabinetControls();

// Clean Vite HMR teardown (Phaser 4 guideline)
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    fmSynth.stopMusic();
    game.destroy(true);
  });
}
