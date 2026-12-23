// Plays the game without a window, for looking at it and for measuring. `npm run shot` is built on this.
//
//   import { withGame, closeGame } from '<repo>/tools/play.mjs';
//   await withGame('?stage=w1-1&hero=arin', async g => {
//     await g.advance(180);                        // 180 frames, 60 per second
//     await g.press('f', 20);                      // tap a key, then wait 20 frames
//     await g.shot('/abs/path/punch.png');         // the 480x360 picture
//     console.log(await g.page.evaluate(() => current().enemies.map(e => [e.def.type, e.hp])));
//   });
//   await closeGame();
//
// Inside page.evaluate(): `game` is the Phaser game, `current()` the scene on screen, `step(n)` runs n frames.
// A StageScene has fighters, enemies, props, pickups, projectiles, cameraDirector, superMeter and bossDirector.
// Chance is seeded and time only moves with the frames, so the same steps always give the same picture.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, statSync, utimesSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { openGame } from '../tests/game/fixture.mjs';
import { REPO, commitTree, exportTree, folderTree } from './tree.mjs';

const CACHE = join(REPO, 'node_modules/.cache/sog-builds');
const KEEP_BUILDS = 6;

/** Folder of the built game: the files as they are now, or `ref`. A state that was built before is not built again. */
export function buildGame(ref = null) {
  const tree = ref ? commitTree(ref) : folderTree();
  const out = join(CACHE, tree);
  if (existsSync(out)) {
    utimesSync(out, new Date(), new Date());
    return out;
  }
  mkdirSync(CACHE, { recursive: true });
  const source = ref ? mkdtempSync(join(tmpdir(), 'sog-build-')) : REPO;
  const unfinished = mkdtempSync(join(CACHE, 'tmp-'));
  try {
    if (ref) exportTree(ref, source);
    const vite = join(REPO, 'node_modules/vite/bin/vite.js');
    const run = spawnSync(process.execPath, [vite, 'build', '--outDir', unfinished, '--emptyOutDir', '--logLevel', 'error'], { cwd: source, encoding: 'utf8' });
    if (run.status !== 0) throw new Error(`The build of ${ref ?? 'the folder'} failed:\n${run.stdout}${run.stderr}`);
    if (!existsSync(out)) renameSync(unfinished, out);
  } finally {
    rmSync(unfinished, { recursive: true, force: true });
    if (ref) rmSync(source, { recursive: true, force: true });
  }
  const builds = readdirSync(CACHE).map(name => join(CACHE, name)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  for (const old of builds.slice(KEEP_BUILDS)) rmSync(old, { recursive: true, force: true });
  return out;
}

let browser;
export const getBrowser = () => (browser ??= chromium.launch({ args: ['--enable-unsafe-swiftshader'] }).catch(error => {
  if (!/Permission denied|not permitted|EPERM/.test(error.message)) throw error;
  console.error('This sandbox does not let the browser start, but the same command works outside it. Run it again with approval. In Codex: sandbox_permissions "require_escalated".');
  process.exit(1);
}));

export async function closeGame() {
  await (await browser)?.close();
  browser = undefined;
}

/** Opens the game at `query`, hands it to `play` and closes it. Fails if the game threw an error meanwhile. */
export async function withGame(query, play, { root = buildGame(), settings = null } = {}) {
  const cleanups = [];
  try {
    const g = await openGame(await getBrowser(), { after: fn => cleanups.push(fn) }, query, settings, root);
    g.picture = () => g.page.evaluate(() => {
      game.renderer.preRender();
      game.scene.render(game.renderer);
      game.renderer.postRender();
      return game.canvas.toDataURL('image/png');
    });
    g.shot = async file => writeFile(file, Buffer.from((await g.picture()).split(',')[1], 'base64'));
    return await play(g);
  } finally {
    for (const cleanup of cleanups) await cleanup();
  }
}
