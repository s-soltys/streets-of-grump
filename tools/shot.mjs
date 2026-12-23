// Pictures of the game as it is in the folder right now, on one sheet.
//
//   npm run shot -- w1-1 w2-r               stages, 3 seconds in
//   npm run shot -- w1-4:boss w4-2:boss2    boss fights
//   npm run shot -- jk_ritual title         cutscenes and screens (--list shows every name)
//   npm run shot -- w1-1@600                after 600 frames
//   npm run shot -- "?stage=w1-1&hero=arin&weapon=berlin_smg@60"    any address of the game
//   npm run shot -- --compare origin/main   before, after and difference of everything that looks different
//   npm run shot -- --compare HEAD w1-1     the same for one stage
//
// Sheets go to .shots/, which git ignores. For anything that needs key presses, write a few lines with tools/play.mjs.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildGame, closeGame, getBrowser, withGame } from './play.mjs';
import { REPO } from './tree.mjs';

const args = process.argv.slice(2);
const flag = name => args.includes(name) && args.splice(args.indexOf(name), 1).length > 0;
const list = flag('--list');
const all = flag('--all');
let ref = null;
if (args.includes('--compare')) {
  [, ref] = args.splice(args.indexOf('--compare'), 2);
  if (!ref) fail('--compare needs a branch or commit, for example origin/main');
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

const inventory = JSON.parse(execFileSync(process.execPath, [join(REPO, 'tools/scene_assets.mjs')], { cwd: REPO, encoding: 'utf8', maxBuffer: 1 << 28 }));
const stages = Object.keys(inventory.scenes).filter(label => /Scene:w\d/.test(label)).map(label => label.split(':')[1]);
const cutscenes = Object.keys(inventory.scenes).filter(label => label.startsWith('CutsceneScene:')).map(label => label.split(':')[1]);
const open = (key, data) => g => g.page.evaluate(([k, d]) => { current().scene.start(k, d); }, [key, data]);
const screens = {
  title: { query: '' },
  select: { query: '?scene=CharacterSelectScene' },
  clear: { query: '?scene=StageClearScene' },
  ritual: { query: '?scene=CorvidRitualScene' },
  map: { query: '', begin: open('WorldMapScene', { nextCutsceneId: 'glasgow_street', clearedWorld: 1 }) },
  ending: { query: '', begin: open('EndingScene', {}) }
};

if (list) {
  console.log(`Screens    ${Object.keys(screens).join(' ')}\nStages     ${stages.join(' ')}   (add :boss for the boss fight)\nCutscenes  ${cutscenes.join(' ')}`);
  process.exit(0);
}

function plan(name) {
  const [, what, frames] = /^(.*?)(?:@(\d+))?$/.exec(name);
  const [id, boss] = what.split(':');
  const wait = fallback => (frames ? Number(frames) : fallback);
  if (what.startsWith('?')) return { name, query: what, frames: wait(180) };
  if (screens[what]) return { name, ...screens[what], frames: wait(150) };
  if (cutscenes.includes(what)) return { name, query: `?cutscene=${what}`, frames: wait(150) };
  if (stages.includes(id) && (!boss || /^boss\d?$/.test(boss))) {
    return { name, query: `?stage=${id}${boss ? `&boss=${boss.slice(4) || 1}&corvid=1` : ''}`, frames: wait(boss ? 240 : 180) };
  }
  return fail(`I do not know "${name}". npm run shot -- --list shows every name.`);
}

const everything = [...Object.keys(screens), ...stages, ...cutscenes];
if (!args.length && !all && !ref) fail('Say what to look at, for example: npm run shot -- w1-1 w2-r   (or --all, --list, --compare origin/main)');
const plans = (args.length ? args : everything).map(plan);

/** Runs `job` over `items`, four at a time. */
async function inParallel(items, job) {
  const results = [];
  let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await job(items[i]);
    }
  }));
  return results;
}

const look = (p, root) => withGame(p.query, async g => {
  await p.begin?.(g);
  await g.advance(p.frames);
  return g.picture();
}, { root }).catch(error => ({ error: String(error.message).split('\n')[0] }));

/** Puts labelled pictures on a sheet, in rows of `columns`. */
async function sheet(file, cells, columns) {
  const page = await (await getBrowser()).newPage();
  const url = await page.evaluate(async ([pics, cols]) => {
    const w = 480, h = 360, bar = 20;
    const canvas = document.createElement('canvas');
    canvas.width = cols * w;
    canvas.height = Math.ceil(pics.length / cols) * (h + bar);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#05060e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.font = '13px monospace';
    for (const [i, { label, src }] of pics.entries()) {
      const x = (i % cols) * w, y = Math.floor(i / cols) * (h + bar);
      ctx.fillStyle = '#ffcf44';
      ctx.fillText(label, x + 6, y + 14);
      if (!src) continue;
      const img = new Image();
      img.src = src;
      await img.decode();
      ctx.drawImage(img, x, y + bar);
    }
    return canvas.toDataURL('image/png');
  }, [cells, columns]);
  await page.close();
  writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  return file;
}

/** Number of pixels that differ, and a picture of where: changed pixels in red on the darkened old one. */
async function difference(page, before, after) {
  return page.evaluate(async ([a, b]) => {
    const read = async src => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return { c, ctx, data: ctx.getImageData(0, 0, c.width, c.height) };
    };
    const [one, two] = [await read(a), await read(b)];
    let changed = 0;
    for (let i = 0; i < one.data.data.length; i += 4) {
      const p = one.data.data, q = two.data.data;
      if (p[i] !== q[i] || p[i + 1] !== q[i + 1] || p[i + 2] !== q[i + 2]) {
        changed++;
        [p[i], p[i + 1], p[i + 2]] = [255, 60, 60];
      } else for (let k = 0; k < 3; k++) p[i + k] = p[i + k] >> 2;
    }
    one.ctx.putImageData(one.data, 0, 0);
    return { changed, src: one.c.toDataURL('image/png') };
  }, [before, after]);
}

const out = join(REPO, '.shots');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const now = buildGame();
const after = await inParallel(plans, p => look(p, now));
const broken = plans.filter((_, i) => after[i].error);
const files = [];
const PER_SHEET = 12;

if (ref) {
  const old = buildGame(ref);
  const before = old === now ? after : await inParallel(plans, p => look(p, old));
  const page = await (await getBrowser()).newPage();
  const cells = [];
  let same = 0;
  for (const [i, p] of plans.entries()) {
    if (before[i].error || after[i].error) {
      if (before[i].error !== after[i].error) {
        cells.push({ label: `${p.name}  ${ref}${before[i].error ? ': error' : ''}`, src: before[i].error ? null : before[i] }, { label: `now${after[i].error ? ': error' : ''}`, src: after[i].error ? null : after[i] }, { label: '' });
      }
      continue;
    }
    const { changed, src } = await difference(page, before[i], after[i]);
    if (!changed) { same++; continue; }
    const share = (changed / (480 * 360)) * 100;
    console.log(`  changed  ${p.name.padEnd(22)} ${share < 0.1 ? `${changed} pixels` : `${share.toFixed(1)} % of the picture`}`);
    cells.push({ label: `${p.name}  ${ref}`, src: before[i] }, { label: 'now', src: after[i] }, { label: 'difference', src });
  }
  await page.close();
  for (let i = 0; i < cells.length; i += PER_SHEET) files.push(await sheet(join(out, `compare-${i / PER_SHEET + 1}.png`), cells.slice(i, i + PER_SHEET), 3));
  console.log(`${plans.length - same} of ${plans.length} pictures differ from ${ref}.`);
} else {
  const cells = plans.map((p, i) => ({ label: p.name + (after[i].error ? ': error' : ''), src: after[i].error ? null : after[i] }));
  for (let i = 0; i < cells.length; i += PER_SHEET) {
    const part = cells.slice(i, i + PER_SHEET);
    files.push(await sheet(join(out, `shot-${i / PER_SHEET + 1}.png`), part, Math.min(3, part.length)));
  }
}
await closeGame();
for (const [i, p] of plans.entries()) if (after[i].error) console.log(`  ERROR    ${p.name}: ${after[i].error}`);
for (const file of files) console.log(file);
process.exit(broken.length ? 1 : 0);
