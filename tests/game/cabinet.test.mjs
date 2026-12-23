import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { openGame } from './fixture.mjs';

let browser;
before(async () => { browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] }); });
after(async () => { await browser?.close(); });

test('cabinet activation stays in the DOM, MOVES freezes gameplay and respects pause', async t => {
  const { page, press, scene, advance, toStage } = await openGame(browser, t);
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'btn-fullscreen');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'btn-controls');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => game.isPaused);
  assert.equal(await page.locator('#controls-dialog').isVisible(), true);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !game.isPaused);
  await advance(10);
  assert.equal(await scene(), 'TitleScene');
  await press('Enter', 40);
  await press('Enter', 80);
  await toStage();
  await page.keyboard.down('ArrowRight');
  await advance(200);
  await page.locator('#btn-controls').click();
  await page.keyboard.up('ArrowRight');
  const snapshot = () => page.evaluate(() => {
    const s = game.scene.keys.StageScene;
    return [s.timeLeft, s.fighters[0].worldX, s.fighters[0].hp, s.time.now, game.scene.keys.HudScene.time.now];
  });
  const before = await snapshot();
  await advance(300);
  assert.deepEqual(await snapshot(), before);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !game.isPaused);
  await advance(10);
  assert.equal(await scene(), 'StageScene');
  await press('Escape', 20);
  assert.equal(await scene(), 'PauseScene');
  await page.locator('#btn-controls').click();
  await page.locator('#controls-dialog button').first().click();
  await page.waitForFunction(() => !game.isPaused);
  await advance(30);
  assert.equal(await scene(), 'PauseScene');
});

test('players see only FULL and MOVES, ?dev=true adds the studio and feedback, and the title menu shows the moves', async t => {
  const visible = page => page.locator('button:visible, a:visible').evaluateAll(list => list.map(el => el.id));
  const { page, press, scene } = await openGame(browser, t);
  assert.deepEqual(await visible(page), ['btn-fullscreen', 'btn-controls']);
  await press('`');
  assert.equal(await page.evaluate(() => game.isPaused), false);

  const texts = () => page.evaluate(() => current().panelContainer.list.filter(o => o.type === 'BitmapText').map(o => o.text).join('|'));
  for (let i = 0; i < 4; i++) await press('ArrowDown');
  await press('Enter');
  assert.match(await texts(), /MOVES.*TAG ASSIST.*BACK TO TITLE/s);
  await press('Escape');
  assert.deepEqual(await page.evaluate(() => [current().subMode, current().cursor]), ['main', 4]);
  // The options wrap around without empty rows, and their own MOVES row leads back to them.
  await press('ArrowDown');
  await press('Enter');
  for (let i = 0; i < 3; i++) await press('ArrowUp');
  await press('Enter');
  assert.match(await texts(), /BACK TO OPTIONS/);
  await press('Escape');
  assert.deepEqual(await page.evaluate(() => [current().subMode, current().cursor]), ['options', 7]);
  assert.equal(await scene(), 'TitleScene');

  const dev = await openGame(browser, t, '?dev=true');
  assert.deepEqual(await visible(dev.page), ['btn-fullscreen', 'btn-studio', 'btn-controls', 'btn-feedback', 'btn-feedback-hide']);
});

test('shared keys support distinct picks, undo, P2 pause, accessible rejoin and framing', async t => {
  const { page, press, selectCoop, scene, advance, toStage } = await openGame(browser, t);
  await selectCoop();
  await press('f');
  await press('g');
  assert.equal(await page.evaluate(() => current().p1Locked), false);
  await press('f');
  await press('ArrowLeft');
  await press('j');
  assert.deepEqual(await page.evaluate(() => [current().p1Locked, current().p2Locked]), [true, false]);
  await press('ArrowRight');
  await press('j', 80);
  await toStage();
  assert.deepEqual(await page.evaluate(() => {
    const keys = slot => document.querySelector(`[data-player-keys="${slot}"]`).textContent;
    return [current().fighters.map(f => f.fighterId), keys(1).includes('Q Swap'), keys(2).includes('U Swap'), keys(2).includes('O Assist')];
  }), [['danny', 'brian'], true, true, true]);
  await page.keyboard.down('d');
  await advance(180);
  await page.keyboard.down('ArrowLeft');
  const split = await page.evaluate(() => {
    const s = current();
    let min = Infinity, max = 0;
    for (let i = 0; i < 160; i++) {
      step();
      for (const f of s.fighters) {
        const x = f.worldX - s.cameraDirector.scrollX;
        min = Math.min(min, x);
        max = Math.max(max, x);
      }
    }
    return [s.cameraDirector.locked, min, max];
  });
  assert.ok(split[0] && split[1] >= 23.99 && split[2] <= 456.01, JSON.stringify(split));
  await page.keyboard.up('d');
  await page.keyboard.up('ArrowLeft');
  await page.evaluate(() => { current().playerDownWaiting[1] = true; });
  await press('Backspace', 20);
  assert.equal(await scene(), 'PauseScene');
  assert.equal(await page.evaluate(() => game.scene.keys.StageScene.playerDownWaiting[1]), true);
  await press('ArrowDown');
  // Playwright's physical Numpad1 emits End. Exercise Num Lock on here.
  await page.evaluate(() => {
    const key = { code: 'Numpad1', key: '1', keyCode: 97, location: 3, bubbles: true };
    window.dispatchEvent(new KeyboardEvent('keydown', key));
    step(2);
    window.dispatchEvent(new KeyboardEvent('keyup', key));
    step(5);
  });
  assert.equal(await page.evaluate(() => current().mode), 'controls');
  await press('k');
  await press('Escape', 22);
  await press('j');
  assert.equal(await page.evaluate(() => current().playerDownWaiting[1]), false);
});

test('Back can leave character select before claiming a pad', async t => {
  const { page, selectCoop, scene } = await openGame(browser, t);
  await selectCoop();
  await page.evaluate(() => { connect(3); tap(3, 8, 30); });
  assert.equal(await scene(), 'TitleScene');
});

test('holding Start through a skip or Attack through resume cannot pause or spend a continue', async t => {
  const { page, selectCoop, scene } = await openGame(browser, t);
  await selectCoop();
  await page.evaluate(async () => { connect(3); connect(1); tap(1, 2); tap(3, 2, 80); await settleLoader(); });
  assert.equal(await scene(), 'CutsceneScene');
  // Go to the last panel before the stage, then hold Start through the skip.
  while (await scene() === 'CutsceneScene' && await page.evaluate(() => !current().def.nextData.stageId)) {
    await page.evaluate(async () => { tap(3, 9); await stepAsync(45); });
  }
  await page.evaluate(async () => { button(3, 9, true); await stepAsync(45); });
  assert.equal(await scene(), 'StageScene');
  await page.evaluate(() => {
    button(3, 9, false);
    step(30);
    current().playerDownWaiting[1] = true;
    tap(3, 9, 20);
  });
  assert.equal(await scene(), 'PauseScene');
  await page.evaluate(() => { button(3, 2, true); step(4); });
  assert.equal(await scene(), 'StageScene');
  assert.equal(await page.evaluate(() => current().playerDownWaiting[1]), true);
  await page.evaluate(() => { button(3, 2, false); step(15); tap(3, 2); });
  assert.equal(await page.evaluate(() => current().playerDownWaiting[1]), false);
});

test('two sparse pads can join in reverse order, navigate and recover without stealing a slot', async t => {
  const { page, selectCoop, scene, advance, press, toStage } = await openGame(browser, t);
  await selectCoop();
  await page.evaluate(() => { connect(0); connect(3); tap(3, 2); });
  assert.deepEqual(await page.evaluate(() => [current().p1Locked, current().p2Locked]), [true, false]);
  await page.evaluate(async () => { tap(0, 2); await stepAsync(80); });
  await toStage();
  await page.evaluate(() => { tap(0, 9, 16); tap(0, 13); tap(0, 2); });
  assert.equal(await page.evaluate(() => current().mode), 'controls');
  await page.evaluate(() => { tap(3, 0); tap(3, 0, 30); });
  assert.equal(await scene(), 'StageScene');
  await page.evaluate(() => disconnect(0));
  await page.locator('#controller-notice').waitFor();
  assert.match(await page.locator('#controller-notice').innerText(), /P2/);
  const time = await page.evaluate(() => current().timeLeft);
  await advance(300);
  assert.equal(await page.evaluate(() => current().timeLeft), time);
  await page.evaluate(() => button(3, 9, true));
  await page.waitForTimeout(70);
  assert.equal(await page.evaluate(() => game.isPaused), true);
  await page.evaluate(() => { button(3, 9, false); connect(2); button(2, 9, true); });
  await page.waitForFunction(() => document.getElementById('controller-notice').textContent.includes('Release'));
  await page.evaluate(() => button(2, 9, false));
  await page.waitForFunction(() => !game.isPaused);
  await advance(24);
  assert.equal(await scene(), 'StageScene');
  await page.evaluate(() => disconnect(3));
  await page.locator('#controller-notice').waitFor();
  await press('f');
  await page.waitForFunction(() => !game.isPaused);
  assert.deepEqual(await page.evaluate(() => {
    const keys = slot => document.querySelector(`[data-player-keys="${slot}"]`).textContent;
    return [keys(1).includes('Q Swap'), keys(2).includes('LB Swap')];
  }), [true, true]);
});

test('mixed keyboard and pad keep independent controls', async t => {
  const { page, selectCoop, press, toStage } = await openGame(browser, t);
  await selectCoop();
  await page.evaluate(() => connect(2));
  await press('f');
  await page.evaluate(async () => { tap(2, 2); await stepAsync(80); });
  await toStage();
  await page.evaluate(() => step(30));
  assert.deepEqual(await page.evaluate(() => {
    const s = current();
    const keys = slot => document.querySelector(`[data-player-keys="${slot}"]`).textContent;
    const before = s.fighters.map(f => f.worldX);
    button(2, 15, true);
    step(10);
    button(2, 15, false);
    return [keys(1).includes('Q Swap'), keys(2).includes('LB Swap'), ...s.fighters.map((f, i) => f.worldX > before[i])];
  }), [true, true, false, true]);
});

test('feedback records the game state and a marked screenshot, and exports or copies one JSON', async t => {
  const { page, press, advance } = await openGame(browser, t, '?stage=w1-1&dev=true');
  await advance(60);
  await page.click('#btn-feedback');
  await page.waitForFunction(() => game.isPaused);
  const x = await page.evaluate(() => current().fighters[0].worldX);
  await page.click('[data-do=shot]');
  await page.locator('.fb-shot').click();
  await page.keyboard.type('fjk d');
  await page.keyboard.press('Control+Enter');
  await page.waitForFunction(() => !game.isPaused);
  await advance(5);
  assert.equal(await page.evaluate(() => current().fighters[0].worldX), x, 'Typing a note does not play the game');

  await page.click('#btn-feedback-hide');
  assert.equal(await page.locator('#btn-feedback').isVisible(), false);
  await page.keyboard.press('`');
  await page.click('[data-do=list]');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-do=export]')]);
  const { notes } = JSON.parse(await readFile(await download.path(), 'utf8'));
  assert.equal(notes.length, 1);
  assert.equal(notes[0].text, 'fjk d');
  assert.equal(notes[0].state.replay, '?stage=w1-1');
  assert.equal(notes[0].state.actors[0].who, 'P1 danny');
  assert.equal(notes[0].pins.length, 1);
  assert.ok(notes[0].image.startsWith('data:image/webp;base64,') && notes[0].image.length < 120_000);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.click('[data-do=copy]');
  await page.locator('[data-do=copy]', { hasText: 'COPIED!' }).waitFor();
  assert.deepEqual(JSON.parse(await page.evaluate(() => navigator.clipboard.readText())).notes, notes);
  await page.keyboard.press('Escape');
  await press('Escape', 20);
});

test('boss handoff preserves earlier points and counts a clear once', async t => {
  const { page, press, advance, scene } = await openGame(browser, t, '?stage=w3-2');
  await page.evaluate(() => {
    const s = current();
    s.combat.awardScoreAndCheck1Up(0, 2000, 110, 225);
    s.cameraDirector.cb.onPreBossCutscene();
  });
  await advance(30);
  assert.equal(await scene(), 'CutsceneScene');
  await press('Enter', 50);
  assert.equal(await scene(), 'StageScene');
  await page.evaluate(async () => {
    const s = current();
    s.combat.awardScoreAndCheck1Up(0, 500, 110, 225);
    s.beginVictoryHold(50, true);
    await stepAsync(80);
  });
  assert.equal(await scene(), 'StageClearScene');
  assert.equal(await page.evaluate(() => current().stageScore), 2500);
  await press('Enter');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('streets-of-grump-progress-v2')).stageBests['w3-2'].clears), 1);
});

test('boss walks on, talks, then fights, and Rowling mutates into a second fight', async t => {
  const { page, advance, press } = await openGame(browser, t, '?stage=w4-2&boss=1');
  const boss = () => page.evaluate(() => {
    const s = current();
    const e = s.enemies.find(e => e.def.type.startsWith('jk'));
    return { type: e?.def.type, state: e?.state, hp: e?.hp, max: e?.maxHp, x: e?.worldX,
      talking: s.bossDirector.isEntranceActive(), hud: s.hud.snapshot(0, 0, 0, '', null).bossBanner };
  });
  await advance(60);
  const intro = await boss();
  assert.equal(intro.talking, true);
  // Nothing can be hit and nobody attacks while people talk.
  await advance(30);
  assert.deepEqual([(await boss()).hp, (await boss()).x], [intro.max, intro.x]);
  let named = 0; // seconds, although somebody mashes Attack
  for (let i = 0; i < 14 && (await boss()).talking; i++) {
    if ((await boss()).hud) named += 22 / 60;
    await press('f', 20);
  }
  assert.equal((await boss()).talking, false);
  assert.ok(named >= 1.1, `The name banner can be read (${named.toFixed(2)} s)`);

  await page.evaluate(() => { current().enemies.find(e => e.def.type === 'jk').takeDamage(9999, 1, true); });
  await advance(60);
  const changing = await boss();
  assert.deepEqual([changing.type, changing.state, changing.hp], ['jk_beast', 'mutate', changing.max]);
  await page.evaluate(() => { current().enemies.find(e => e.def.type === 'jk_beast').takeDamage(9999, 1, true); });
  assert.equal((await boss()).hp, changing.max, 'The mutation cannot be interrupted');
  assert.equal(await page.evaluate(() => current().scene.key), 'StageScene');
  await advance(260);
  await page.evaluate(() => { current().enemies.find(e => e.def.type === 'jk_beast').takeDamage(9999, 1, true); });
  await advance(150);
  // She is down, but the stage is not over: the way to the car is open.
  assert.deepEqual(await page.evaluate(() => [current().scene.key, current().cameraDirector.locked, current().cameraDirector.showGoArrow]),
    ['StageScene', false, true]);
});

test('the chin move hits everybody, never kills, and leaves the epilogue open to attack', async t => {
  const { page, advance, press } = await openGame(browser, t, '?stage=w4-2&boss=2');
  const state = () => page.evaluate(() => {
    const s = current(), e = s.enemies.find(e => e.def.type === 'jk_head'), f = s.fighters[0];
    return { scene: s.scene.key, talking: s.bossDirector.isEntranceActive(), z: e?.z, boss: e?.state, hp: e?.hp, max: e?.maxHp, x: e?.worldX, hero: f?.state, heroHp: f?.hp, heroX: f?.worldX };
  });
  await advance(2);
  assert.ok((await state()).z < 0, 'She comes up through the deck');
  await advance(100);
  assert.equal((await state()).z, 0);
  for (let i = 0; i < 14 && (await state()).talking; i++) await press('f', 20);

  // Nearly dead, untouchable and still hit. Before that she cannot be rushed down.
  await page.evaluate(() => {
    const s = current();
    s.enemies.find(e => e.def.type === 'jk_head').takeDamage(9999, 1, true);
    s.fighters[0].hp = 4;
  });
  assert.equal((await state()).hp, (await state()).max / 2);
  for (let i = 0; i < 400 && (await state()).hero !== 'knockdown'; i++) {
    await page.evaluate(() => { current().fighters[0].invulnMs = 500; step(2); });
  }
  const hit = await state();
  assert.deepEqual([hit.hero, hit.heroHp], ['knockdown', 1]);
  await advance(20);
  assert.equal((await state()).boss, 'hurt', 'The chin is stuck');

  const { x } = hit;
  await page.evaluate(() => { current().fighters[0].worldX += 900; });
  await advance(2);
  assert.ok((await state()).heroX < x, 'Nobody walks past her');
  await page.evaluate(() => { current().enemies.find(e => e.def.type === 'jk_head').takeDamage(9999, 1, true); });
  await page.waitForFunction(async () => { await stepAsync(20); return current().scene.key !== 'StageScene'; });
});

for (const [id, key] of [['w2-r', 'HorizontalRaceScene'], ['w3-r', 'VerticalRaceScene']]) {
  test(id + ' freezes on disconnect and pays each rider once through the fade', async t => {
    const { page, selectCoop, advance, scene } = await openGame(browser, t);
    await selectCoop();
    await page.evaluate(async id => {
      current().startStageId = id;
      connect(1);
      connect(3);
      tap(3, 2);
      tap(1, 2, 100);
      await settleLoader();
    }, id);
    assert.equal(await scene(), key);
    await page.evaluate(() => disconnect(1));
    const time = await page.evaluate(() => current().raceTimeSec);
    await advance(300);
    assert.equal(await page.evaluate(() => current().raceTimeSec), time);
    await page.keyboard.press('j');
    await page.waitForFunction(() => !game.isPaused);
    await page.evaluate(async () => {
      const s = current();
      s.escapeClearSec = s.raceTimeSec + 0.1;
      await stepAsync(225);
    });
    assert.equal(await scene(), 'StageClearScene');
    assert.deepEqual(await page.evaluate(() => {
      const s = current();
      const bonus = s.clearBonus + s.timeBonus + s.hpBonus;
      return [s.p1TargetScore - bonus, s.p2TargetScore - bonus];
    }), [1500, 1500]);
    await page.evaluate(() => disconnect(3));
    assert.equal(await page.evaluate(() => game.isPaused), true);
    await page.keyboard.press('f');
    await page.waitForFunction(() => !game.isPaused);
    await advance(15);
    assert.equal(await scene(), 'StageClearScene');
  });
}

test('cabinet fits handheld and desktop viewports without clipping', async t => {
  const { page } = await openGame(browser, t);
  for (const [width, height] of [[320, 240], [480, 360], [390, 844], [1366, 768]]) {
    await page.setViewportSize({ width, height });
    // The canvas follows the window a few frames later. Until then the old size looks just as finished.
    await page.evaluate(wanted => new Promise(done => {
      let before = '';
      let calm = 0;
      let frames = 0;
      const look = () => {
        const parent = document.getElementById('game-container').getBoundingClientRect();
        const canvas = game.canvas.getBoundingClientRect();
        const fits = Math.abs(canvas.height - parent.height) <= 2 && Math.abs(canvas.width - parent.width) <= 5;
        const now = `${canvas.width}x${canvas.height}`;
        calm = innerWidth === wanted && fits && now === before ? calm + 1 : 0;
        before = now;
        if (calm >= 6 || ++frames > 600) done();
        else requestAnimationFrame(look);
      };
      look();
    }), width);
    const canvas = await page.locator('canvas').boundingBox();
    assert.ok(canvas.x >= 0 && canvas.y >= 0 && canvas.x + canvas.width <= width && canvas.y + canvas.height <= height);
    assert.ok(Math.abs(canvas.width - canvas.height * 4 / 3) < 2);
    if (height <= 360) assert.equal(canvas.width, width);
    assert.equal(await page.evaluate(() => document.body.scrollHeight), height);
  }
});

test('hitstop retains one input edge and MOVES freezes an active continue countdown', async t => {
  const { page, advance } = await openGame(browser, t, '?stage=w1-1');
  const edges = await page.evaluate(() => {
    const s = current();
    const input = s.inputMgr;
    const time = s.time.now;
    input.keys.F.isDown = true;
    input.pollDuringHitstop(0, false, time);
    input.keys.F.isDown = false;
    input.pollDuringHitstop(0, false, time + 10);
    const first = input.poll(0, false, time + 20).justAttack;
    const second = input.poll(0, false, time + 30).justAttack;
    s.continueMode = true;
    s.continueSeconds = 6;
    s.continueOverlay.setVisible(true);
    return [first, second];
  });
  assert.deepEqual(edges, [true, false]);
  await page.locator('#btn-controls').click();
  await advance(300);
  assert.equal(await page.evaluate(() => current().continueSeconds), 6);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !game.isPaused);
  await advance(65);
  assert.equal(await page.evaluate(() => current().continueSeconds), 5);
});

test('missing animated portrait falls back, missing fighter sheet offers a retry', async t => {
  const { page } = await openGame(browser, t);
  await page.route('**/portrait-danny-anim.png*', route => route.abort());
  await page.reload();
  await page.waitForFunction(() => window.game?.scene.isActive('TitleScene'));
  await page.route('**/hero-danny.png*', route => route.abort());
  await page.reload();
  await page.waitForFunction(() => window.game?.scene.keys.BootScene?.children?.list.some(o => o.text?.includes('TO RETRY')));
  assert.equal(await page.evaluate(() => game.scene.isActive('TitleScene')), false);
  await page.unroute('**/hero-danny.png*');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.game?.scene.isActive('TitleScene'));
});
