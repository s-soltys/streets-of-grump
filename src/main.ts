import Phaser from 'phaser';
import { fmSynth } from './audio/fmSynth';
import { GAME_HEIGHT, GAME_WIDTH } from './config/display';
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
import { wireCabinetControls } from './systems/CabinetControls';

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
    // InputManager samples browser pads by assigned index, including sparse slots.
    gamepad: false
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.NO_CENTER,
    autoRound: true,
    width: GAME_WIDTH,
    height: GAME_HEIGHT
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

const disposeCabinet = wireCabinetControls(game, __STUDIO_ENABLED__);

// Clean Vite HMR teardown (Phaser 4 guideline)
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    disposeCabinet();
    fmSynth.stopMusic();
    game.destroy(true);
  });
}
