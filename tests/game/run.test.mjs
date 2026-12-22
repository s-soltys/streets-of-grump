import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { chromium } from 'playwright';
import { openGame } from './fixture.mjs';

let browser;
before(async () => { browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] }); });
after(async () => { await browser?.close(); });

const menu = page => page.evaluate(() => current().mainItems.map(item => item.label));
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('streets-of-grump-run-v1')));
/** Walks the pause menu to a row and answers the question it asks. */
const pauseRow = async ({ press }, row) => {
  await press('Escape', 20);
  for (let i = 0; i < row; i++) await press('ArrowDown');
  await press('Enter');
  await press('Enter', 60);
};
const RESTART = 3, QUIT = 4;

async function soloStage(t) {
  const g = await openGame(browser, t);
  await g.press('Enter', 40);
  await g.press('ArrowRight');
  await g.press('Enter', 80);
  await g.toStage();
  await g.advance(20);
  return g;
}

test('RESTART STAGE gives back score, lives and health from the start of the stage', async t => {
  const g = await soloStage(t);
  const { page, scene } = g;
  const player = () => page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem('streets-of-grump-run-v1')).state.players[0];
    const f = current().fighters[0];
    return { score: p.score, lives: p.lives, hero: f.fighterId, hp: f.hp, max: f.maxHp };
  });
  await page.evaluate(() => {
    const s = current();
    s.combat.awardScoreAndCheck1Up(0, 31000, 110, 225);
    s.fighters[0].takeDamage(40, 1, false);
  });
  await pauseRow(g, RESTART);
  assert.equal(await scene(), 'StageScene');
  const now = await player();
  assert.deepEqual([now.score, now.lives, now.hero, now.hp], [0, 3, 'brian', now.max]);
});

test('a run can be quit and continued, before and after a clear, and the ending closes it', async t => {
  const g = await soloStage(t);
  const { page, press, scene, advance } = g;
  await pauseRow(g, QUIT);
  assert.equal(await scene(), 'TitleScene');
  assert.equal((await menu(page))[0], 'CONTINUE W1-1');
  await press('Enter', 60);
  assert.equal(await scene(), 'StageScene');
  assert.deepEqual(await page.evaluate(() => [current().stageDef.id, current().fighters[0].fighterId]), ['w1-1', 'brian']);

  // Cleared, but the browser is closed on the score screen: the story goes on from there.
  await page.evaluate(async () => {
    const s = current();
    s.combat.awardScoreAndCheck1Up(0, 5000, 110, 225);
    s.beginVictoryHold(50, true);
    await stepAsync(80);
  });
  assert.equal(await scene(), 'StageClearScene');
  const run = await saved(page);
  assert.deepEqual([run.cleared, run.state.currentStageId, run.grades.length], [true, 'w1-1', 1]);
  assert.ok(run.state.players[0].score > 5000);
  await page.evaluate(async () => { current().scene.start('TitleScene'); await stepAsync(30); });
  assert.equal((await menu(page))[0], 'CONTINUE W1-2');
  await press('Enter', 60);
  for (let i = 0; i < 6 && await scene() !== 'StageScene'; i++) await press('Enter', 45);
  assert.equal(await page.evaluate(() => current().stageDef.id), 'w1-2');
  assert.equal((await saved(page)).state.players[0].score, run.state.players[0].score);

  await page.evaluate(async () => { current().scene.start('EndingScene'); await stepAsync(30); });
  assert.equal(await scene(), 'EndingScene');
  assert.equal(await saved(page), null);
});

test('two players continue through player select, and practice never replaces their run', async t => {
  const g = await openGame(browser, t);
  const { page, press, scene, selectCoop, toStage, advance } = g;
  await selectCoop();
  await press('f');
  await press('j', 80);
  await toStage();
  await advance(20);
  const { runId } = await saved(page);
  await pauseRow(g, QUIT);
  assert.equal((await menu(page))[0], 'CONTINUE 2P W1-1');

  // Practice W3 with two players from Stage Select.
  for (let i = 0; i < 3; i++) await press('ArrowDown');
  await press('Enter');
  await press('ArrowRight');
  await press('ArrowRight');
  await press('c');
  await press('Enter', 60);
  assert.deepEqual(await page.evaluate(() => [current().twoPlayer, current().startStageId]), [true, 'w3-1']);
  await press('f');
  await press('j', 90);
  assert.deepEqual(await page.evaluate(() => [current().stageDef.id, current().fighters.length]), ['w3-1', 2]);
  assert.equal((await saved(page)).runId, runId);
  await pauseRow(g, QUIT);

  await press('Enter', 60);
  assert.equal(await scene(), 'CharacterSelectScene');
  await press('ArrowRight', 2);
  await press('j');
  await press('f', 90);
  assert.deepEqual(await page.evaluate(() => [current().stageDef.id, current().fighters.length]), ['w1-1', 2]);
});

test('a browser without storage still plays, restarts and quits', async t => {
  const g = await openGame(browser, t);
  const { page, press, scene, toStage } = g;
  await page.evaluate(() => {
    const no = () => { throw new DOMException('denied', 'SecurityError'); };
    Object.defineProperty(window, 'localStorage', { get: no });
  });
  await press('Enter', 40);
  await press('Enter', 80);
  await toStage();
  await pauseRow(g, RESTART);
  assert.equal(await scene(), 'StageScene');
  await pauseRow(g, QUIT);
  assert.equal(await scene(), 'TitleScene');
  assert.equal((await menu(page))[0], '1P GAME');
});

test('quitting in the middle of a boss leaves nothing behind for the next run', async t => {
  const g = await openGame(browser, t, '?stage=w4-2&boss=1');
  const { page, press, scene, toStage, advance } = g;
  await advance(300);
  await pauseRow(g, QUIT);
  await press('Enter', 40);
  await press('Enter', 80);
  await toStage();
  await advance(60);
  assert.deepEqual(await page.evaluate(() => {
    const s = current();
    return [s.stageDef.id, s.enemies.some(e => e.def.isBoss), s.bossDirector.isEntranceActive(), s.superSlowMoMs, s.cameras.main.zoom];
  }), ['w1-1', false, false, 0, 1]);
  assert.equal(await scene(), 'StageScene');
});

test('Tab swaps heroes in a fight without leaving the game, and a gently tilted stick walks', async t => {
  const { page, press, advance } = await openGame(browser, t, '?stage=w1-1');
  const hero = () => page.evaluate(() => [current().fighters[0].fighterId, document.activeElement.tagName]);
  const walk = async frames => {
    const x = await page.evaluate(() => current().fighters[0].worldX);
    await advance(frames);
    return (await page.evaluate(() => current().fighters[0].worldX)) - x;
  };
  await page.locator('canvas').click();
  await advance(30);
  await press('Tab', 40);
  assert.deepEqual(await hero(), ['brian', 'CANVAS']);
  await page.keyboard.down('d');
  assert.ok(await walk(30) > 20);
  await page.keyboard.up('d');
  await advance(20);
  await page.evaluate(() => { connect(0); pads[0].axes = [0.4, 0.4, 0, 0]; });
  assert.ok(await walk(30) > 10);
});

test('leaving full screen pauses a fight, but not a menu', async t => {
  const { page, scene, advance } = await openGame(browser, t, '?stage=w1-1');
  const there = async wanted => {
    await page.waitForFunction(on => Boolean(document.fullscreenElement) === on, wanted);
    await page.waitForTimeout(100); // the browser reports the change a frame later
    await advance(20);
  };
  await page.click('#btn-fullscreen');
  await there(true);
  assert.equal(await scene(), 'StageScene');
  const picture = await page.locator('canvas').boundingBox();
  assert.ok(picture.height > 700, `The picture fills the screen (${picture.height})`);
  await page.evaluate(() => document.exitFullscreen());
  await there(false);
  assert.equal(await scene(), 'PauseScene');

  const title = await openGame(browser, t);
  await title.page.click('#btn-fullscreen');
  await title.page.waitForFunction(() => document.fullscreenElement);
  await title.page.evaluate(() => document.exitFullscreen());
  await title.page.waitForFunction(() => !document.fullscreenElement);
  await title.page.waitForTimeout(100);
  await title.advance(20);
  assert.equal(await title.scene(), 'TitleScene');
});

test('SHAKE + FLASH: LOW keeps the picture still and nobody blinks', async t => {
  const { page, press } = await openGame(browser, t, '?stage=w1-1');
  const shaken = () => page.evaluate(() => {
    const s = current(), zooms = new Set(), alphas = new Set();
    s.addShake(5, 200);
    const shake = s.shakeIntensity;
    s.triggerHitZoom(1.05, 200);
    s.fighters[0].invulnMs = 5000;
    for (let i = 0; i < 60; i++) { step(1); zooms.add(s.cameras.main.zoom); alphas.add(s.fighters[0].sprite.alpha); }
    return { shake, zooms: zooms.size, alphas: alphas.size };
  });
  const full = await shaken();
  assert.ok(full.shake === 5 && full.zooms > 1 && full.alphas === 2, JSON.stringify(full));
  await press('Escape', 20);
  for (const key of ['ArrowDown', 'ArrowDown', 'Enter', 'ArrowUp', 'ArrowUp', 'Enter', 'Escape', 'Escape']) await press(key, 10);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('streets-of-grump-settings-v1')).calmFx), true);
  assert.deepEqual(await shaken(), { shake: 0, zooms: 1, alphas: 1 });
});
