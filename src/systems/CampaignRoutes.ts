import { WORLDS } from '../data/worlds';
import type { CutsceneDef, StageDef } from '../types/game';

type Destination = Pick<CutsceneDef, 'nextScene' | 'nextData'>;

export function afterCutscene(def: CutsceneDef): Destination {
  return { nextScene: def.nextScene, nextData: def.nextData };
}

export function afterClear(stage: StageDef): Destination {
  const cutscene = (cutsceneId: string): Destination => ({ nextScene: 'CutsceneScene', nextData: { cutsceneId } });
  if (stage.id === 'w2-3') return cutscene('berlin_hanma_exit');
  if (stage.id === 'w3-2') return cutscene('spire_ascent_intro');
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
