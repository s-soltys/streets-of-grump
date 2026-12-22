import Phaser from 'phaser';
import { fmSynth } from './audio/fmSynth';
import { BUILD_ID } from './config/build';
import { GAME_HEIGHT, GAME_WIDTH } from './config/display';
import { mountFeedback } from './feedback/feedbackWidget';
import { BootScene } from './scenes/BootScene';
import { CharacterSelectScene } from './scenes/CharacterSelectScene';
import { CorvidRitualScene } from './scenes/CorvidRitualScene';
import { CutsceneScene } from './scenes/CutsceneScene';
import { EndingScene } from './scenes/EndingScene';
import { HorizontalRaceScene } from './scenes/HorizontalRaceScene';
import { HudScene } from './scenes/HudScene';
import { PauseScene } from './scenes/PauseScene';
import { SceneLoaderScene } from './scenes/SceneLoaderScene';
import { StageClearScene } from './scenes/StageClearScene';
import { StageScene } from './scenes/StageScene';
import { TitleScene } from './scenes/TitleScene';
import { VerticalRaceScene } from './scenes/VerticalRaceScene';
import { WorldMapScene } from './scenes/WorldMapScene';
import { wireCabinetControls } from './systems/CabinetControls';
import { attachVisualFlagsMessageBridge } from './systems/VisualFlags';

declare const __STUDIO_ENABLED__: boolean;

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
    // CabinetControls gives the container whole device pixels per game pixel. Rounding here would undo that.
    autoRound: false,
    width: GAME_WIDTH,
    height: GAME_HEIGHT
  },
  scene: [
    BootScene,
    SceneLoaderScene,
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

console.info(`Streets of Grump, build ${BUILD_ID}`);
const game = new Phaser.Game(config);

// Players see a clean cabinet. ?dev=true brings back the STUDIO link and the feedback tool.
const dev = new URLSearchParams(window.location.search).get('dev') === 'true';
const disposeFeedback = dev ? mountFeedback(game) : () => {};
const disposeCabinet = wireCabinetControls(game, dev && __STUDIO_ENABLED__);
const disposeVisualFlags = attachVisualFlagsMessageBridge();

// Clean Vite HMR teardown (Phaser 4 guideline)
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    disposeVisualFlags();
    disposeCabinet();
    disposeFeedback();
    fmSynth.stopMusic();
    game.destroy(true);
  });
}
