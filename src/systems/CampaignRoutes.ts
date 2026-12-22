import { CUTSCENES } from '../data/cutscenes';
import { WORLDS } from '../data/worlds';
import type { CutsceneDef, StageDef } from '../types/game';

type Destination = Pick<CutsceneDef, 'nextScene' | 'nextData'>;

export function afterCutscene(def: CutsceneDef): Destination {
  return { nextScene: def.nextScene, nextData: def.nextData };
}

export function afterClear(stage: StageDef): Destination {
  const cutsceneId = stage.nextCutsceneId;
  if (cutsceneId) {
    // The map opens after a world, unless its epilogue leads there itself.
    const closesWorld = stage.worldClearAfter && stage.worldClearAfter < WORLDS.length;
    if (closesWorld && CUTSCENES[cutsceneId].nextScene !== 'WorldMapScene') {
      return { nextScene: 'WorldMapScene', nextData: { nextCutsceneId: cutsceneId, clearedWorld: stage.worldClearAfter } };
    }
    return { nextScene: 'CutsceneScene', nextData: { cutsceneId } };
  }
  if (stage.nextStageId) return { nextScene: 'StageRouter', nextData: { stageId: stage.nextStageId } };
  return { nextScene: 'EndingScene', nextData: {} };
}
