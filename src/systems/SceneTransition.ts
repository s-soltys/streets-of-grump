import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { startSceneWithAssets } from './AssetRegistry';

const transitioningScenes = new WeakSet<Phaser.Scene>();

/**
 * Returns true while `transitionToScene` is playing its input-locked fade-out on `scene`.
 */
export function isSceneTransitioning(scene: Phaser.Scene): boolean {
  return transitioningScenes.has(scene);
}

const SCENE_DEFAULT_TRACK: Readonly<Record<string, string>> = {
  TitleScene: 'title',
  CharacterSelectScene: 'select',
  WorldMapScene: 'select',
  StageClearScene: 'stage_clear',
  EndingScene: 'victory_ending'
};

/**
 * Smooth input-locked retro fade-out transition (180-200ms) before starting `targetKey`.
 * Fades out active music over 180ms when transitioning between scenes with different tracks,
 * guards against duplicate triggers while fading, and restores input state cleanly on shutdown.
 */
export function transitionToScene(
  scene: Phaser.Scene,
  targetKey: string,
  data?: object,
  durationMs = 190
): void {
  if (transitioningScenes.has(scene)) return;
  // start() queues work for the next scene update. Keep the final frame locked too.
  const cam = scene.cameras?.main;
  const onComplete = () => {
    if (scene.scene.isActive(scene.scene.key)) startSceneWithAssets(scene, targetKey, data);
  };
  transitioningScenes.add(scene);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    cam?.off(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, onComplete);
    transitioningScenes.delete(scene);
    if (scene.input) scene.input.enabled = true;
  });
  if (!cam || durationMs <= 0) {
    startSceneWithAssets(scene, targetKey, data);
    return;
  }

  if (scene.input) scene.input.enabled = false;

  const currentTrack = fmSynth.getCurrentTrack();
  const expectedTargetTrack = SCENE_DEFAULT_TRACK[targetKey];
  if (currentTrack && expectedTargetTrack !== currentTrack) {
    fmSynth.fadeOutMusic(Math.min(180, durationMs));
  }

  cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, onComplete);
  cam.fadeOut(durationMs, 8, 8, 16);
}
