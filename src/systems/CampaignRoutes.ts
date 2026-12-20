import { WORLDS } from '../data/worlds';
import type { CutsceneDef, StageDef } from '../types/game';
import type { FeatureFlagKey } from './FeatureFlags';

type Enabled = (flag: FeatureFlagKey) => boolean;
type Destination = Pick<CutsceneDef, 'nextScene' | 'nextData'>;

// Keep routing independent of the scene lifecycle, unlocks and fade effects.
// These branches preserve the existing race flags until steering is introduced.
export function afterCutscene(def: CutsceneDef, enabled: Enabled): Destination {
  const branch = def.conditionalNext;
  return branch && enabled(branch.flag)
    ? branch.whenTrue
    : { nextScene: def.nextScene, nextData: def.nextData };
}

export function afterClear(stage: StageDef, enabled: Enabled): Destination {
  const cutscene = (cutsceneId: string): Destination => ({ nextScene: 'CutsceneScene', nextData: { cutsceneId } });
  if (stage.id === 'w2-3') return cutscene('berlin_hanma_exit');
  if (stage.id === 'w3-2' && enabled('bonusVerticalStage')) return cutscene('spire_ascent_intro');
  if (stage.worldClearAfter && stage.worldClearAfter < WORLDS.length && stage.nextCutsceneId) {
    return {
      nextScene: 'WorldMapScene',
      nextData: { nextCutsceneId: stage.nextCutsceneId, clearedWorld: stage.worldClearAfter }
    };
  }
  if (stage.nextCutsceneId) return cutscene(stage.nextCutsceneId);
  if (stage.nextStageId) return { nextScene: 'StageRouter', nextData: { stageId: stage.nextStageId } };
  return { nextScene: 'EndingScene', nextData: {} };
}
