import type Phaser from 'phaser';
import { afterClear, afterCutscene } from './CampaignRoutes';
import { getStageDef } from '../data/worlds';
import type {
  CutsceneDef,
  StageDef,
  StageInitData,
  StageMode,
  StageSceneKey
} from '../types/game';
import { featureFlags } from './FeatureFlags';
import { sessionStore } from './SessionStore';
import { transitionToScene } from './SceneTransition';

/**
 * Central v2.0 Multi-Mode Stage & Campaign Router.
 *
 * Maps `StageMode` -> Phaser Scene Key and centralizes campaign transitions
 * (`bonusRaceStage` / `bonusVerticalStage` gating, `WorldMapScene` handoffs,
 * `CutsceneDef.conditionalNext`, and `PauseScene` restart routing) so zero
 * individual scenes duplicate mode switches.
 */

export const STAGE_MODE_TO_SCENE: Readonly<Record<StageMode, StageSceneKey>> = {
  brawler: 'StageScene',
  horizontal_race: 'HorizontalRaceScene',
  vertical_race: 'VerticalRaceScene',
  roaming_boss: 'RoamingBossScene'
};

export function getStageMode(stage: StageDef): StageMode {
  return stage.mode ?? 'brawler';
}

export function resolveStageSceneKey(
  stageOrId: StageDef | string,
  scenePlugin?: Phaser.Scenes.ScenePlugin
): StageSceneKey {
  const stage = typeof stageOrId === 'string' ? getStageDef(stageOrId) : stageOrId;
  const target = STAGE_MODE_TO_SCENE[getStageMode(stage)] ?? 'StageScene';
  if (scenePlugin && !scenePlugin.get(target)) {
    console.warn(
      `[StageRouter] Target scene '${target}' is not registered yet; falling back to 'StageScene' for '${stage.id}'.`
    );
    return 'StageScene';
  }
  return target;
}

export interface LaunchStageOptions {
  /** Fade duration in ms; pass 0 for immediate `scene.start(...)` (BootScene deep links & PauseScene restart). */
  transitionMs?: number;
  /** Honor `stage.campaignFeatureFlag` skip routing when advancing linearly in campaign (default false). */
  respectCampaignFlag?: boolean;
}

/**
 * Single authoritative entry point for starting ANY gameplay stage (`brawler`,
 * `horizontal_race`, `vertical_race`, or `roaming_boss`) across all menus, cutscenes,
 * deep links, and pause restarts.
 */
export function launchStage(
  fromScene: Phaser.Scene,
  stageOrId: StageDef | string,
  initData: StageInitData = {},
  options: LaunchStageOptions = {}
): void {
  const stage = typeof stageOrId === 'string' ? getStageDef(stageOrId) : stageOrId;
  const transitionMs = options.transitionMs ?? 200;

  if (
    options.respectCampaignFlag &&
    stage.campaignFeatureFlag &&
    !featureFlags.isEnabled(stage.campaignFeatureFlag)
  ) {
    if (stage.skipToCutsceneId) {
      if (transitionMs <= 0) {
        fromScene.scene.start('CutsceneScene', { cutsceneId: stage.skipToCutsceneId });
      } else {
        transitionToScene(fromScene, 'CutsceneScene', { cutsceneId: stage.skipToCutsceneId }, transitionMs);
      }
      return;
    }
    if (stage.skipToStageId) {
      launchStage(
        fromScene,
        stage.skipToStageId,
        { stageId: stage.skipToStageId },
        { ...options, respectCampaignFlag: false }
      );
      return;
    }
  }

  sessionStore.state.currentStageId = stage.id;
  const targetKey = resolveStageSceneKey(stage, fromScene.scene);
  const payload: StageInitData = { ...initData, stageId: stage.id };

  if (transitionMs <= 0) {
    fromScene.scene.start(targetKey, payload);
  } else {
    transitionToScene(fromScene, targetKey, payload, transitionMs);
  }
}

/**
 * Resolves a CutsceneDef's destination, applying `conditionalNext` when its
 * feature flag is active and delegating stage destinations to `launchStage`.
 */
export function advanceAfterCutscene(
  fromScene: Phaser.Scene,
  def: CutsceneDef,
  transitionMs = 200
): void {
  const { nextScene, nextData } = afterCutscene(def, flag => featureFlags.isEnabled(flag));
  if (
    nextScene === 'StageScene' ||
    nextScene === 'StageRouter' ||
    nextScene === 'HorizontalRaceScene' ||
    nextScene === 'VerticalRaceScene' ||
    nextScene === 'RoamingBossScene'
  ) {
    const stageId = typeof nextData.stageId === 'string' ? nextData.stageId : sessionStore.state.currentStageId;
    launchStage(fromScene, stageId, nextData as StageInitData, { transitionMs });
    return;
  }

  transitionToScene(fromScene, nextScene, nextData, transitionMs);
}

/**
 * Central post-clear campaign router called by `StageClearScene.proceed()`.
 */
export function advanceAfterStageClear(fromScene: Phaser.Scene, clearedStageId: string): void {
  const stage = getStageDef(clearedStageId);

  if (stage.id === 'w2-3') {
    sessionStore.unlockStoryNode('berlin_dome_hanmas', 'hanma_respect');
  }
  const { nextScene, nextData } = afterClear(stage, flag => featureFlags.isEnabled(flag));
  if (nextScene === 'StageRouter' && typeof nextData.stageId === 'string') {
    launchStage(fromScene, nextData.stageId, nextData, { transitionMs: 200, respectCampaignFlag: true });
    return;
  }
  transitionToScene(fromScene, nextScene, nextData, nextScene === 'EndingScene' ? 220 : 200);
}
