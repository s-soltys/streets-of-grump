// Prints what the game really loads and says, as JSON:
// { core, sheets: [{ path, frameWidth, frameHeight }], scenes: { label: [path] }, stages, panels, lines: { banter, entrances, cutscenes } }.
// The asset harness reads this instead of guessing from the TypeScript source.
import { build } from 'esbuild';

const bundle = await build({
  stdin: {
    contents: `
      export * from './src/systems/AssetRegistry';
      export * from './src/data/worlds';
      export * from './src/data/cutscenes';
      export * from './src/data/banter';
      export * from './src/data/bossEntrances';
    `,
    resolveDir: new URL('..', import.meta.url).pathname.replaceAll('%20', ' ')
  },
  format: 'esm',
  bundle: true,
  write: false,
  logLevel: 'error'
});
const { CORE_ASSETS, STREAMABLE_ASSETS, getRequiredAssetsForScene, ALL_STAGES, CUTSCENES, IN_STAGE_BANTER, BOSS_ENTRANCES } = await import(
  'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64')
);

const paths = (key, data) => getRequiredAssetsForScene(key, data).map((a) => a.path);
const scenes = { EndingScene: paths('EndingScene'), CorvidRitualScene: paths('CorvidRitualScene') };
for (const stage of ALL_STAGES) {
  const key = stage.horizontalRace ? 'HorizontalRaceScene' : stage.verticalRace ? 'VerticalRaceScene' : 'StageScene';
  scenes[`${key}:${stage.id}`] = paths(key, { stageId: stage.id });
}
for (const id of Object.keys(CUTSCENES)) scenes[`CutsceneScene:${id}`] = paths('CutsceneScene', { cutsceneId: id });

process.stdout.write(
  JSON.stringify({
    core: CORE_ASSETS.map((a) => a.path),
    streamable: Object.values(STREAMABLE_ASSETS).map((a) => a.path),
    sheets: [...CORE_ASSETS, ...Object.values(STREAMABLE_ASSETS)]
      .filter((a) => a.kind === 'spritesheet')
      .map(({ path, frameWidth, frameHeight }) => ({ path, frameWidth, frameHeight })),
    scenes,
    stages: ALL_STAGES.map(({ id, walkMinY, walkMaxY, visuals, props, waves }) => ({
      id, walkMinY, walkMaxY, visuals, props, waves: waves.length
    })),
    panels: [...new Set(Object.values(CUTSCENES).map((c) => c.panelKey))],
    lines: {
      banter: IN_STAGE_BANTER.map(({ id, text }) => ({ id, text })),
      entrances: Object.entries(BOSS_ENTRANCES).flatMap(([id, def]) => def.lines.map(({ text }) => ({ id, text }))),
      cutscenes: Object.values(CUTSCENES).flatMap(({ id, lines }) => lines.map(({ text }, i) => ({ id: `${id} #${i + 1}`, text })))
    }
  })
);
