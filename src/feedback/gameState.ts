import type Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { BUILD_ID } from '../config/build';
import { GAME_VERSION_LABEL } from '../config/display';
import { settingsStore } from '../systems/SettingsStore';

/** What a scene reports about itself. Positions are world pixels, `at` is canvas pixels. */
export interface SceneReport {
  summary: string;
  /** Query string that opens the game at about the same place. */
  replay?: string;
  actors?: ActorReport[];
  [key: string]: unknown;
}

export interface ActorReport {
  who: string;
  state?: string;
  hp?: number;
  at: [number, number];
  [key: string]: unknown;
}

export interface ReportingScene {
  describeForFeedback(): SceneReport;
}

export interface GameState extends SceneReport {
  version: string;
  scene: string;
}

/** The last few errors, so a note about a glitch arrives with its cause. */
const recentErrors: string[] = [];

export function watchErrors(signal: AbortSignal): void {
  const add = (message: unknown): void => {
    recentErrors.push(String(message).slice(0, 200));
    if (recentErrors.length > 3) recentErrors.shift();
  };
  window.addEventListener('error', (e) => add(e.message), { signal });
  window.addEventListener('unhandledrejection', (e) => add(e.reason), { signal });
}

export function readGameState(game: Phaser.Game): GameState {
  const active = game.scene.getScenes(true).filter((s) => s.scene.key !== 'HudScene');
  // A paused stage under the pause menu is still what the note is about.
  const paused = game.scene.scenes.filter((s) => s.sys.isPaused());
  const reporting = [...active, ...paused].find((s) => 'describeForFeedback' in s) as unknown as ReportingScene | undefined;
  let report: SceneReport = { summary: (active[0]?.scene.key ?? 'Loading').replace(/Scene$/, '') };
  try {
    if (reporting) report = reporting.describeForFeedback();
  } catch (err) {
    report.stateError = String(err).slice(0, 200);
  }
  const s = settingsStore.get();
  return {
    version: `${GAME_VERSION_LABEL} (${BUILD_ID})`,
    scene: active.map((x) => x.scene.key).join('+'),
    ...report,
    music: fmSynth.getCurrentTrack(),
    difficulty: s.difficulty,
    display: [s.crt && 'bloom', s.vdpQuantize && '9bit', s.muted && 'muted'].filter(Boolean).join(' '),
    fps: Math.round(game.loop.actualFps),
    window: `${window.innerWidth}x${window.innerHeight}@${window.devicePixelRatio}`,
    browser: navigator.userAgent.replace(/^Mozilla\/5\.0 /, ''),
    ...(recentErrors.length ? { errors: [...recentErrors] } : {})
  };
}
