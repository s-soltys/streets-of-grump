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
  assert.deepEqual(await page.evaluate(() => [current().subMode, current().cursor]), ['options', 6]);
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

async function playCampaign(t, usePads) {
  const { page, selectCoop, press } = await openGame(browser, t);
  await selectCoop();
  if (usePads) {
    await page.evaluate(async () => { connect(0); connect(3); tap(0, 2); tap(3, 2, 75); await settleLoader(); });
  } else {
    await press('f');
    await press('j', 75);
  }
  const trace = await page.evaluate(async usePads => {
    const visited = new Set();
    function chase(s, fighter, keys, bindings, frame) {
      const [left, right, up, down, attack] = bindings;
      const dx = enemy => enemy.worldX - fighter.worldX;
      const dy = enemy => enemy.groundY - fighter.groundY;
      const distance = enemy => Math.hypot(dx(enemy), dy(enemy));
      const target = s.enemies.filter(e => !e.dead && e.hp > 0).sort((a, b) => distance(a) - distance(b))[0];
      const x = target ? dx(target) : 300;
      const y = target ? dy(target) : 0;
      // The giant head keeps everybody at arm's length.
      const reach = target?.def.rooted ? 100 : 53;
      const set = (key, padButton, held) => {
        if (usePads) button(fighter.playerIndex === 0 ? 0 : 3, padButton, held);
        else keys[key].isDown = held;
      };
      set(right, 15, x > 46 || (x > 0 && fighter.facing < 0));
      set(left, 14, x < -46 || (x < 0 && fighter.facing > 0));
      set(down, 13, y > 8);
      set(up, 12, y < -8);
      set(attack, 2, frame % 8 < 3 &&
        (s.continueMode || s.playerDownWaiting[fighter.playerIndex] || (Math.abs(x) < reach && Math.abs(y) < 17)));
    }
    let previous;
    for (let frame = 0; frame < 60 * 1500; frame++) {
      let s = current();
      let name = s?.scene.key;
      if (!s || name === 'SceneLoaderScene') {
        await settleLoader();
        s = current();
        name = s?.scene.key;
        frame--;
        continue;
      }
      const keys = s?.inputMgr?.keys;
      if (name === 'EndingScene') return [...visited, 'ending'];
      if (s?.stageDef) visited.add(s.stageDef.id);
      if (usePads && name !== previous) {
        for (const index of [0, 3]) {
          for (const action of [2, 9, 12, 13, 14, 15]) button(index, action, false);
        }
        previous = name;
      }
      if (name === 'StageScene') {
        chase(s, s.fighters[0], keys, ['A', 'D', 'W', 'S', 'F'], frame);
        chase(s, s.fighters[1], keys, ['LEFT', 'RIGHT', 'UP', 'DOWN', 'J'], frame);
      } else if (name?.endsWith('RaceScene')) {
        // Baseline for the current races. Replace with steering when gates land.
        if (usePads) {
          button(0, 2, true);
          button(3, 2, true);
        } else keys.F.isDown = keys.J.isDown = true;
      } else if (keys) {
        if (usePads) button(3, 9, frame % 28 < 4);
        else keys.ENTER.isDown = frame % 28 < 4;
      }
      step();
    }
    const scene = current();
    return [...visited, scene.scene.key, {
      wave: scene.cameraDirector?.currentWaveIndex,
      fighters: scene.fighters?.map(f => [f.state, f.hp, f.worldX, f.groundY]),
      targets: scene.enemies?.map(f => [f.def.type, f.state, f.hp, f.worldX, f.groundY])
    }];
  }, usePads);
  assert.deepEqual(trace, ['w1-1', 'w1-2', 'w1-3', 'w1-4', 'w2-1', 'w2-2', 'w2-r', 'w2-3',
    'w3-1', 'w3-2', 'w3-3', 'w3-4', 'w3-5', 'w3-6', 'w3-7', 'w3-r', 'w4-1', 'w4-2', 'ending']);
}

test('Normal reaches the ending through all 18 stages on shared keys', t => playCampaign(t, false));
test('Normal reaches the ending through all 18 stages on simulated gamepads', t => playCampaign(t, true));

test('session visual flag overrides stay temporary and help reflects productized controls', async t => {
  const { page, press } = await openGame(browser, t, '?vfMode=preview&vf=bossArenaMood:eclipse_tint');
  // Bloom and 9-bit live in the options: rows 4 and 5.
  for (let i = 0; i < 5; i++) await press('ArrowDown');
  await press('Enter');
  for (let i = 0; i < 3; i++) await press('ArrowDown');
  await press('Enter');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('streets-of-grump-settings-v1')));
  assert.equal(saved.crt, false);
  assert.equal(saved.vdpQuantize, true);
  assert.equal(await page.evaluate(() => localStorage.getItem('streets-of-grump-visual-flags-v1')), null);
  assert.equal(await page.locator('#screen-viewport').getAttribute('data-vf-active'), '');
  assert.equal(await page.locator('#screen-viewport').evaluate(el => el.classList.contains('bloom-off')), true);
  await press('ArrowDown');
  await press('Enter');
  const savedAfterVdp = await page.evaluate(() => JSON.parse(localStorage.getItem('streets-of-grump-settings-v1')));
  assert.equal(savedAfterVdp.vdpQuantize, false);
  await page.locator('#btn-controls').click();
  assert.match(await page.locator('#controls-dialog').innerText(), /Star meter/);
  assert.ok((await page.locator('[data-assist]:visible').count()) > 0);
});

test('Danny grabs a Spaeti Regular, delivers clinch knee, and back-throws with overhead arc', async t => {
  const { page, scene, advance } = await openGame(browser, t, '?stage=w1-1');
  assert.equal(await scene(), 'StageScene');
  // Walk slightly right until W1-1 spawns the Spaeti Regular, who has the full 36-frame grapple sheet
  await page.keyboard.down('d');
  for (let i = 0; i < 12; i++) {
    const hasEnemy = await page.evaluate(() => Boolean(current()?.enemies?.some(e => e.def.type === 'spati' && !e.dead)));
    if (hasEnemy) break;
    await advance(25);
  }
  await page.keyboard.up('d');
  await advance(2);
  const prep = await page.evaluate(() => {
    const sc = current();
    const f = sc.fighters[0];
    const target = sc.enemies.find(e => e.def.type === 'spati' && !e.dead);
    if (!target) return { error: `no grabbable enemy (x=${f.worldX}, enemies=${sc.enemies.length}, wave=${sc.cameraDirector?.currentWaveIndex})` };
    sc.hitstopMs = 0;
    f.facing = 1;
    f.setState('idle', 0);
    f.groundY = 324; // clear of the prop he may have smashed on the way
    target.state = 'idle';
    target.worldX = f.worldX + 34;
    target.groundY = f.groundY;
    return { ok: true, hpBefore: target.hp };
  });
  assert.equal(prep.error, undefined);
  // 1. Trigger manual grab via V (throw/grab)
  await page.keyboard.down('v');
  await advance(2);
  await page.keyboard.up('v');
  const grabSnap = await page.evaluate(() => {
    const sc = current();
    const f = sc.fighters[0];
    const t = f.grappleTarget;
    return {
      fState: f.state,
      fAnim: f.sprite.anims.currentAnim?.key,
      fDepth: f.sprite.depth,
      tDepth: t?.sprite.depth ?? -1,
      dx: t ? Math.round(Math.abs(t.worldX - f.worldX)) : -1,
      tState: t?.state,
      tFacing: t?.facing,
      fFacing: f.facing,
      tFrame: t ? Number(t.sprite.frame?.name) : -1,
      tHpBefore: t?.hp ?? 0
    };
  });
  assert.equal(grabSnap.fState, 'grapple');
  assert.equal(grabSnap.tState, 'grappled');
  assert.equal(grabSnap.tFacing, -grabSnap.fFacing);
  assert.ok(grabSnap.fDepth > grabSnap.tDepth, `expected hero depth (${grabSnap.fDepth}) > victim depth (${grabSnap.tDepth})`);
  assert.equal(grabSnap.dx, 38);
  assert.ok(grabSnap.tFrame >= 24, `expected Spaeti Regular grapple frame >= 24, got ${grabSnap.tFrame}`);

  // 2. Tap Attack (j) for clinch knee
  await advance(4);
  await page.keyboard.down('j');
  await advance(2);
  await page.keyboard.up('j');
  const kneeSnap = await page.evaluate(() => {
    const f = current().fighters[0];
    const t = f.grappleTarget;
    return {
      knees: f.grappleKnees,
      tHpAfterKnee: t?.hp ?? 0,
      tState: t?.state
    };
  });
  assert.equal(kneeSnap.knees, 1);
  assert.ok(kneeSnap.tHpAfterKnee < grabSnap.tHpBefore);

  // 3. Hold Back (a) + Attack (j) for overhead back-throw
  await advance(14);
  await page.keyboard.down('a');
  await page.keyboard.down('j');
  await advance(2);
  await page.keyboard.up('j');
  await page.keyboard.up('a');
  await advance(4);
  const hoistSnap = await page.evaluate(() => {
    const f = current().fighters[0];
    const t = f.throwTarget;
    return {
      fState: f.state,
      fDepth: f.sprite.depth,
      tDepth: t?.sprite.depth ?? -1,
      tHoisted: Boolean(t?.isThrowHoisted),
      tZ: t?.z ?? 0
    };
  });
  assert.equal(hoistSnap.fState, 'throw');
  assert.equal(hoistSnap.tHoisted, true);
  assert.ok(hoistSnap.fDepth > hoistSnap.tDepth, `expected hero depth (${hoistSnap.fDepth}) > hoisted victim depth (${hoistSnap.tDepth})`);
  assert.ok(hoistSnap.tZ > 0 && hoistSnap.tZ <= 52, `expected hoisted victim z in (0, 52], got ${hoistSnap.tZ}`);

  await advance(12);
  const launchSnap = await page.evaluate(() => {
    const sc = current();
    const t = sc.enemies.find(e => e.state === 'thrown');
    return {
      tState: t?.state,
      tVx: t?.vx ?? 0,
      tZ: t?.z ?? 0,
      tFrame: t ? Number(t.sprite.frame?.name) : -1,
      tAngle: t?.sprite.angle ?? -999
    };
  });
  assert.equal(launchSnap.tState, 'thrown');
  assert.ok(launchSnap.tVx < 0, `expected victim launched backward (vx < 0), got ${launchSnap.tVx}`);
  assert.ok(launchSnap.tFrame >= 30 && launchSnap.tFrame <= 33, `expected hurdled tumble frame 30..33, got ${launchSnap.tFrame}`);
  assert.equal(launchSnap.tAngle, 0);
});

test('Danny 3-pip Quick Special cancels jab1 and Super Special triggers Encore sheet & comets', async t => {
  const { page, scene, advance } = await openGame(browser, t, '?stage=w1-1&hero=danny');
  assert.equal(await scene(), 'StageScene');

  // Hard-earned meter starts at 0 (no free full super at stage start)
  const startSnap = await page.evaluate(() => {
    const sc = current();
    return { meter: sc.superMeter.getValue(0), pips: sc.superMeter.getPips(0) };
  });
  assert.equal(startSnap.meter, 0);
  assert.equal(startSnap.pips, 0);

  // Refill to 120 for testing Quick Special cancel -> spends 40 (1 pip), leaves 80
  await page.evaluate(() => { current().superMeter.refill(0, 120); });

  // 1. Tap Attack (z) then cancel straight into Quick Special (c) -> spends 40 (1 pip), leaves 80
  await page.keyboard.down('z');
  await advance(1);
  await page.keyboard.up('z');
  await advance(4);
  await page.keyboard.down('c');
  await advance(2);
  await page.keyboard.up('c');
  const quickSnap = await page.evaluate(() => {
    const sc = current();
    const f = sc.fighters[0];
    return {
      state: f.state,
      meter: sc.superMeter.getValue(0),
      pips: sc.superMeter.getPips(0),
      tex: f.sprite.texture.key
    };
  });
  assert.ok(quickSnap.state === 'special_def' || quickSnap.state === 'special_off', `expected quick special state, got ${quickSnap.state}`);
  assert.equal(quickSnap.meter, 80);
  assert.equal(quickSnap.pips, 2);
  assert.equal(quickSnap.tex, 'hero-danny');

  // Wait for Quick Special recovery, refill to full 120, and trigger Special+Attack chord for Super Special
  await advance(32);
  await page.evaluate(() => {
    const sc = current();
    const f = sc.fighters[0];
    sc.hitstopMs = 0;
    sc.superMeter.refill(0, 120);
    f.quickSpecialCooldownMs = 0;
    f.hp = Math.max(1, f.hp - 20);
  });
  const hpBeforeSuper = await page.evaluate(() => current().fighters[0].hp);

  await page.keyboard.down('c');
  await page.keyboard.down('z');
  await advance(3);
  await page.keyboard.up('c');
  await page.keyboard.up('z');

  const superStart = await page.evaluate(() => {
    const sc = current();
    const f = sc.fighters[0];
    return {
      state: f.state,
      meter: sc.superMeter.getValue(0),
      tex: f.sprite.texture.key
    };
  });
  assert.equal(superStart.state, 'super_special');
  assert.equal(superStart.meter, 0);
  assert.equal(superStart.tex, 'super-danny');

  // Advance across slower 1850ms shockwave/comet/Encore beats
  let sawComets = false;
  for (let i = 0; i < 24; i++) {
    await advance(6);
    const hasComet = await page.evaluate(() => current().projectiles.some(p => p.kind === 'star_comet'));
    if (hasComet) sawComets = true;
  }
  assert.equal(sawComets, true, 'expected Danny Super Special to fire star_comet projectiles');

  const superEnd = await page.evaluate(() => {
    const sc = current();
    const f = sc.fighters[0];
    return {
      state: f.state,
      tex: f.sprite.texture.key,
      encoreBuffMs: f.encoreBuffMs,
      hpAfter: f.hp
    };
  });
  assert.equal(superEnd.state, 'idle');
  assert.equal(superEnd.tex, 'hero-danny');
  assert.ok(superEnd.encoreBuffMs > 0, 'expected Encore Groove buff active after Super Special');
  assert.ok(superEnd.hpAfter >= hpBeforeSuper + 18, `expected Encore rally heal >= +18 HP (${hpBeforeSuper} -> ${superEnd.hpAfter})`);

  // Also verify Hold Special (>= 480ms at full 3 pips) launches Super Power-Up Mode & extended slow-mo!
  await page.evaluate(() => {
    const sc = current();
    const f = sc.fighters[0];
    sc.hitstopMs = 0;
    sc.superMeter.refill(0, 120);
    f.quickSpecialCooldownMs = 0;
    f.encoreBuffMs = 0;
    f.hp = Math.max(1, f.hp - 24);
  });
  const hpBeforeHold = await page.evaluate(() => current().fighters[0].hp);
  await page.keyboard.down('c');
  await advance(34);
  await page.keyboard.up('c');

  const holdSnap = await page.evaluate(() => {
    const sc = current();
    const f = sc.fighters[0];
    return {
      state: f.state,
      meter: sc.superMeter.getValue(0),
      slowMoMs: sc.superSlowMoMs,
      tex: f.sprite.texture.key
    };
  });
  assert.equal(holdSnap.state, 'super_special');
  assert.equal(holdSnap.meter, 0);
  assert.ok(holdSnap.slowMoMs > 1000, `expected extended world slow-mo > 1000ms, got ${holdSnap.slowMoMs}`);
  assert.equal(holdSnap.tex, 'super-danny');

  await advance(130);
  const holdEnd = await page.evaluate(() => {
    const f = current().fighters[0];
    return {
      state: f.state,
      tex: f.sprite.texture.key,
      encoreBuffMs: f.encoreBuffMs,
      dmgMult: f.getDamageMultiplier(),
      hpAfter: f.hp
    };
  });
  assert.equal(holdEnd.state, 'idle');
  assert.equal(holdEnd.tex, 'hero-danny');
  assert.ok(holdEnd.encoreBuffMs > 0);
  assert.ok(holdEnd.dmgMult > 1);
  assert.ok(holdEnd.hpAfter >= hpBeforeHold + 18, `expected Hold Super rally heal >= +18 HP (${hpBeforeHold} -> ${holdEnd.hpAfter})`);

  // Verify Brian, Arin and Jimothy unique supers launch cleanly
  for (const hero of ['brian', 'arin', 'jimothy']) {
    const s = await openGame(browser, t, `?stage=w1-1&hero=${hero}`);
    await s.page.evaluate(() => { current().superMeter.refill(0, 120); });
    await s.page.keyboard.down('c');
    await s.page.keyboard.down('z');
    await s.advance(3);
    await s.page.keyboard.up('c');
    await s.page.keyboard.up('z');
    const hs = await s.page.evaluate(() => {
      const sc = current();
      return { state: sc.fighters[0].state, meter: sc.superMeter.getValue(0), slowMoMs: sc.superSlowMoMs };
    });
    assert.equal(hs.state, 'super_special', `${hero} super should launch`);
    assert.equal(hs.meter, 0);
    assert.ok(hs.slowMoMs > 1000, `${hero} super slow-mo ${hs.slowMoMs} <= 1000`);
  }
});

test('forward-throwing a Spaeti Regular uses airborne flight frames 30..33 with zero rigid rotation', async t => {
  const { page, scene, advance } = await openGame(browser, t, '?stage=w1-1&hero=danny');
  assert.equal(await scene(), 'StageScene');
  await page.keyboard.down('d');
  for (let i = 0; i < 12; i++) {
    const hasEnemy = await page.evaluate(() => Boolean(current()?.enemies?.some(e => e.def.type === 'spati' && !e.dead)));
    if (hasEnemy) break;
    await advance(25);
  }
  await page.keyboard.up('d');
  await advance(2);
  await page.evaluate(() => {
    const sc = current();
    const f = sc.fighters[0];
    const target = sc.enemies.find(e => e.def.type === 'spati' && !e.dead);
    sc.hitstopMs = 0;
    f.facing = 1;
    f.setState('idle', 0);
    f.groundY = 324; // clear of the prop he may have smashed on the way
    target.state = 'idle';
    target.worldX = f.worldX + 34;
    target.groundY = f.groundY;
  });
  await page.keyboard.down('v');
  await advance(2);
  await page.keyboard.up('v');
  await advance(4);
  await page.keyboard.down('d');
  await page.keyboard.down('j');
  await advance(2);
  await page.keyboard.up('j');
  await page.keyboard.up('d');
  await advance(16);
  const fwdSnap = await page.evaluate(() => {
    const sc = current();
    const f = sc.fighters[0];
    const t = sc.enemies.find(e => e.state === 'thrown');
    return {
      heroFacing: f.facing,
      tState: t?.state,
      tVx: t?.vx ?? 0,
      tFrame: t ? Number(t.sprite.frame?.name) : -1,
      tAngle: t?.sprite.angle ?? -999
    };
  });
  assert.equal(fwdSnap.tState, 'thrown');
  assert.equal(fwdSnap.heroFacing, 1);
  assert.ok(fwdSnap.tVx > 0, `expected victim launched forward (vx > 0), got ${fwdSnap.tVx}`);
  assert.ok(fwdSnap.tFrame >= 30 && fwdSnap.tFrame <= 33, `expected airborne flight frame 30..33, got ${fwdSnap.tFrame}`);
  assert.equal(fwdSnap.tAngle, 0);
});

test('cabinet fits handheld and desktop viewports without clipping', async t => {
  const { page } = await openGame(browser, t);
  for (const [width, height] of [[320, 240], [480, 360], [390, 844], [1366, 768]]) {
    await page.setViewportSize({ width, height });
    await page.waitForFunction(() => {
      const parent = document.getElementById('game-container').getBoundingClientRect();
      const canvas = game.canvas.getBoundingClientRect();
      return Math.abs(canvas.height - parent.height) <= 2 && Math.abs(canvas.width - parent.width) <= 5;
    });
    const canvas = await page.locator('canvas').boundingBox();
    assert.ok(canvas.x >= 0 && canvas.y >= 0 && canvas.x + canvas.width <= width && canvas.y + canvas.height <= height);
    assert.ok(Math.abs(canvas.width - canvas.height * 4 / 3) < 2);
    if (height <= 360) assert.equal(canvas.width, width);
    assert.equal(await page.evaluate(() => document.body.scrollHeight), height);
  }
});

test('opposite W4-1 casters return to reach when the pair is at maximum separation', async t => {
  const { page, selectCoop, press } = await openGame(browser, t);
  await selectCoop();
  await page.evaluate(() => { current().startStageId = 'w4-1'; });
  await press('f');
  await press('j', 75);
  const positions = await page.evaluate(() => {
    const s = current();
    const camera = s.cameraDirector;
    camera.jumpToBossWave(0);
    camera.pendingSpawns.length = 0;
    camera.scrollX = Math.round((camera.lockMinX + camera.lockMaxX - 480) / 2);
    s.fighters[0].worldX = camera.scrollX + 24;
    s.fighters[1].worldX = camera.scrollX + 456;
    for (const spawn of camera.activeWave.spawns.filter(sp => sp.type === 'ghostwriter')) {
      s.spawnEnemy(spawn, camera.lockMinX, camera.lockMaxX);
      const enemy = s.enemies.at(-1);
      const left = spawn.side === 'left';
      enemy.state = 'walk';
      enemy.worldX = left ? camera.lockMinX + 18 : camera.lockMaxX - 18;
      enemy.groundY = s.fighters[left ? 0 : 1].groundY;
      enemy.attackCooldownMs = 5000;
    }
    step(120);
    return s.enemies.map(enemy => enemy.worldX - camera.scrollX).sort((a, b) => a - b);
  });
  assert.equal(positions.length, 2);
  assert.ok(positions[0] > 0 && positions[0] < 60 && positions[1] > 420 && positions[1] < 480, positions.join(', '));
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
  await page.route('**/portrait-danny-anim.png', route => route.abort());
  await page.reload();
  await page.waitForFunction(() => window.game?.scene.isActive('TitleScene'));
  await page.route('**/hero-danny.png', route => route.abort());
  await page.reload();
  await page.waitForFunction(() => window.game?.scene.keys.BootScene?.children?.list.some(o => o.text?.includes('TO RETRY')));
  assert.equal(await page.evaluate(() => game.scene.isActive('TitleScene')), false);
  await page.unroute('**/hero-danny.png');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.game?.scene.isActive('TitleScene'));
});

test('on-demand asset streaming loads stage textures on demand and unloads stale ones', async t => {
  const { page, scene } = await openGame(browser, t);
  assert.equal(await scene(), 'TitleScene');
  assert.deepEqual(await page.evaluate(() => [
    game.textures.exists('boss-duke'),
    game.textures.exists('enemy-corner'),
    game.textures.exists('enemy-spati')
  ]), [false, false, false]);

  const w1 = await openGame(browser, t, '?stage=w1-1');
  assert.equal(await w1.scene(), 'StageScene');
  assert.deepEqual(await w1.page.evaluate(() => [
    game.textures.exists('enemy-spati'),
    game.textures.get('enemy-spati').frameTotal - 1,
    game.textures.get('hero-danny').frameTotal - 1,
    game.textures.exists('enemy-corner')
  ]), [true, 36, 100, false]);

  await w1.press('Escape', 20);
  assert.equal(await w1.scene(), 'PauseScene');
  for (let i = 0; i < 4; i++) await w1.press('ArrowDown');
  await w1.press('Enter', 30);
  assert.equal(await w1.scene(), 'TitleScene');
  assert.equal(await w1.page.evaluate(() => game.textures.exists('enemy-spati')), false);

  await w1.page.goto('https://cabinet.test/?stage=w2-1');
  await w1.page.waitForFunction(() => window.game?.scene.isActive('StageScene') && game.textures.exists('enemy-corner'));
  assert.deepEqual(await w1.page.evaluate(() => [
    game.textures.exists('enemy-corner'),
    game.textures.exists('enemy-spati'),
    game.textures.exists('boss-duke')
  ]), [true, false, false]);
});

test('arcade step carries the hitbox and productized contact pose holds through hitstop', async t => {
  const { page, advance } = await openGame(browser, t, '?stage=w1-1&vfMode=preview');
  const start = await page.evaluate(() => current().fighters[0].worldX);
  await page.keyboard.down('f');
  await advance(2);
  await page.keyboard.up('f');
  const result = await page.evaluate(() => {
    const s = current();
    const f = s.fighters[0];
    const hit = f.activeHitbox;
    const frame = Number(f.sprite.frame.name);
    const active = f.isHitboxActiveNow();
    const aligned = hit.x === f.worldX + hit.facing * (hit.reachX * 0.52);
    s.hitstopMs = 100;
    step(5);
    return { frame, active, aligned, held: Number(f.sprite.frame.name), x: f.worldX };
  });
  assert.equal(result.frame, 17);
  assert.equal(result.active, true);
  assert.equal(result.aligned, true);
  assert.equal(result.held, 17);
  assert.ok(result.x > start);
  await advance(16);
  const after = await page.evaluate(() => {
    const f = current().fighters[0];
    return { state: f.state, timeScale: f.sprite.anims.timeScale };
  });
  assert.equal(after.state, 'idle');
  assert.equal(after.timeScale, 1);
});

test('Jimothy plays from the start: four legs, one busy paw, a lid that comes back and a bowling super', async t => {
  const { page, advance } = await openGame(browser, t, '?stage=w1-1&hero=jimothy');
  const me = () => page.evaluate(() => {
    const f = current().fighters[0];
    return { id: f.fighterId, state: f.state, tex: f.sprite.texture.key, weapon: f.weaponSprite?.visible };
  });
  assert.deepEqual([(await me()).id, (await me()).tex], ['jimothy', 'hero-jimothy']);
  assert.equal(await page.evaluate(() => game.scene.keys.HudScene.p1Mates.filter(m => m.face.visible).length), 3);

  // Armed, he walks on three legs and the weapon stays in the fourth.
  await page.evaluate(() => current().fighters[0].equipWeapon('lead_pipe'));
  await page.keyboard.down('d');
  await advance(40);
  const armed = await me();
  assert.deepEqual([armed.state, armed.tex, armed.weapon], ['walk', 'jimothy-armed', true]);
  await page.keyboard.up('d');
  await advance(30);
  assert.equal((await me()).tex, 'hero-jimothy');

  const wall = () => page.evaluate(() => {
    const s = current(), f = s.fighters[0];
    s.hitstopMs = 0;
    f.facing = 1;
    f.setState('idle', 0);
    const e = s.enemies.find(e => !e.dead);
    e.hp = e.maxHp = 9999;
    e.worldX = f.worldX + 120;
    e.groundY = f.groundY;
    return e.hp;
  });
  await page.keyboard.down('d');
  for (let i = 0; i < 30 && !(await page.evaluate(() => current().enemies.some(e => !e.dead))); i++) await advance(20);
  await page.keyboard.up('d');
  await wall();
  await page.evaluate(() => { const s = current(); s.superMeter.refill(0, 120); });
  await page.keyboard.down('c');
  await page.keyboard.down('z');
  await advance(3);
  await page.keyboard.up('c');
  await page.keyboard.up('z');
  assert.equal((await me()).state, 'super_special');
  let far = 0;
  for (let i = 0; i < 40; i++) {
    await advance(4);
    far = Math.max(far, await page.evaluate(() => Math.abs(current().fighters[0].superRollX - current().fighters[0].worldX)));
  }
  assert.ok(far > 100, `the ball rolls through the screen (${far} px)`);
  assert.ok(await page.evaluate(() => current().enemies.some(e => e.maxHp === 9999 && e.hp < 9999)));
  assert.equal((await me()).tex, 'hero-jimothy');
});

test('the world map does not spoil the worlds after Glasgow', async t => {
  const { page, advance } = await openGame(browser, t);
  const names = async clearedWorld => {
    await page.evaluate(clearedWorld => current().scene.start('WorldMapScene', { nextCutsceneId: 'glasgow_street', clearedWorld }), clearedWorld);
    await advance(20);
    return page.evaluate(() => current().children.list.filter(o => o.type === 'BitmapText').map(o => o.text).join('|'));
  };
  const first = await names(1);
  assert.match(first, /NEXT STOP: GLASGOW/);
  const second = await names(2);
  assert.match(second, /NEXT STOP: \?\?\?/);
  for (const text of [first, second]) assert.doesNotMatch(text, /RETCON|FLEET|WORLD [34]/);
});

test('Studio archives Batches 01 to 11 and exposes zero visual pitch flags', async t => {
  const { page } = await openGame(browser, t);
  await page.goto('https://cabinet.test/studio/index.html');
  await page.locator('#tab-pitches').click();
  const select = page.locator('#pitch-batch-select');
  assert.equal(await select.inputValue(), 'batch-11');
  assert.equal(await page.locator('.pitch-card--archived.is-accepted').count(), 1);
  await select.selectOption('batch-10');
  assert.equal(await page.locator('.pitch-card--archived.is-accepted').count(), 3);
  assert.equal(await page.locator('.pitch-card--archived.is-rejected').count(), 9);
  await select.selectOption('batch-09');
  assert.equal(await page.locator('.pitch-card--archived.is-accepted').count(), 9);
  assert.equal(await page.locator('.pitch-card--archived.is-rejected').count(), 5);
  await select.selectOption('batch-08');
  assert.equal(await page.locator('.pitch-card--archived.is-accepted').count(), 12);
  assert.equal(await page.locator('.pitch-card--archived.is-rejected').count(), 1);
  await select.selectOption('batch-07');
  assert.equal(await page.locator('.pitch-card--archived.is-accepted').count(), 10);
  await select.selectOption('batch-06');
  assert.equal(await page.locator('.pitch-card--archived.is-accepted').count(), 2);
  assert.equal(await page.locator('.pitch-card--archived.is-rejected').count(), 10);
  await select.selectOption('batch-05');
  assert.equal(await page.locator('.pitch-card--archived.is-accepted').count(), 12);
  await page.locator('#tab-flags').click();
  assert.match(await page.locator('[data-filter="visual_pitch"]').innerText(), /\(0\)/);
  assert.equal(await page.locator('.vf-variant-select').count(), 0);
});

test('classic SoR2 HUD and productized Batch 08-10 defaults run with zero active visual flags', async t => {
  const { page, advance } = await openGame(browser, t, '?stage=w1-1&hero=brian&vfMode=preview');
  await page.keyboard.down('b');
  await advance(1);
  await page.keyboard.up('b');
  await advance(6);
  const tuck = await page.evaluate(() => {
    const f = current().fighters[0];
    const h = game.scene.keys.HudScene;
    return {
      state: f.state,
      frame: Number(f.sprite.frame.name),
      angle: f.sprite.angle,
      alpha: f.sprite.alpha,
      hasPlumeTex: game.textures.exists('combat-footPlumes'),
      hpBarH: h.p1HpFill.height,
      gemCount: h.p1PowerUi.sockets.length,
      gemVisible: h.p1PowerUi.sockets[0].visible,
      compactW: h.compactEnemyPanel.width,
      compactH: h.compactEnemyPanel.height,
      hasUnderfoot: f.underfootPowerPips !== undefined
    };
  });
  assert.equal(tuck.state, 'dodge');
  assert.equal(tuck.frame, 41);
  assert.notEqual(tuck.angle, 0);
  assert.equal(tuck.alpha, 1);
  assert.equal(tuck.hasPlumeTex, true);
  assert.ok(tuck.hpBarH >= 10, `expected bold SoR2 HP bar >= 10px, got ${tuck.hpBarH}`);
  assert.equal(tuck.gemCount, 3);
  assert.equal(tuck.gemVisible, true);
  assert.equal(tuck.compactW, 190);
  assert.ok(tuck.compactH <= 28, `unexpected 1P enemy bar height ${tuck.compactH}`);
  assert.equal(tuck.hasUnderfoot, false);

  await page.evaluate(() => window.postMessage({
    type: 'sog:set-visual-flags',
    flags: {
      comboStyleShift: 'compact_ticker',
      bossArenaMood: 'eclipse_tint'
    },
    replaceAll: true
  }, location.origin));
  await advance(2);
  assert.equal(await page.evaluate(() => document.querySelector('#screen-viewport').dataset.vfActive), '');
});

test('Title and stage actors stay grounded, 2P HUD clears badges, and Corvid awakening hides persistent aura', async t => {
  // 1. Title screen crew sits on lower sidewalks / wet cobblestones
  const title = await openGame(browser, t);
  const trio = await title.page.evaluate(() =>
    current().heroSprites.map(h => ({ key: h.key, x: h.sprite.x, y: h.sprite.y }))
  );
  assert.equal(trio.length, 4);
  for (const h of trio) {
    assert.ok(h.x >= 68 && h.x <= 412, `${h.key} x=${h.x}`);
    assert.ok(h.y >= 324 && h.y <= 352, `${h.key} y=${h.y}`);
  }

  // 2. Calibrated stage floor bounds & sprite foot-anchor alignment across the worlds
  for (const stageId of ['w1-1', 'w1-3', 'w2-2', 'w3-2', 'w4-1']) {
    const s = await openGame(browser, t, `?stage=${stageId}`);
    await s.page.keyboard.down('d');
    await s.advance(20);
    await s.page.keyboard.up('d');
    const report = await s.page.evaluate(() => {
      const sc = current();
      const { walkMinY, walkMaxY } = sc.stageDef;
      const checks = [];
      for (const f of sc.fighters) {
        checks.push({ kind: 'fighter', y: f.groundY, z: f.z, sy: f.sprite.y, originY: f.sprite.originY, expectedOrigin: f.sizeProfile.footAnchorY / f.sizeProfile.frameHeight });
      }
      for (const e of sc.enemies) {
        if (!e.dead) checks.push({ kind: 'enemy', y: e.groundY, z: e.z, sy: e.sprite.y, originY: e.sprite.originY, expectedOrigin: e.sizeProfile.footAnchorY / e.sizeProfile.frameHeight });
      }
      for (const p of sc.props) {
        checks.push({ kind: 'prop', y: p.groundY });
      }
      for (const pk of sc.pickups) {
        checks.push({ kind: 'pickup', y: pk.groundY });
      }
      return { walkMinY, walkMaxY, checks };
    });
    for (const c of report.checks) {
      assert.ok(
        c.y >= report.walkMinY - 1 && c.y <= report.walkMaxY + 1,
        `${stageId} ${c.kind} groundY=${c.y} outside ${report.walkMinY}..${report.walkMaxY}`
      );
      if (c.sy !== undefined && c.z === 0) {
        assert.ok(Math.abs(c.sy - (c.y - c.z)) <= 2, `${stageId} ${c.kind} sprite.y=${c.sy} vs groundY=${c.y}`);
        assert.ok(Math.abs(c.originY - c.expectedOrigin) < 0.01, `${stageId} ${c.kind} originY=${c.originY} vs ${c.expectedOrigin}`);
      }
    }
  }

  // 3. Corvid awakening applies permanent cost/stat perk with zero persistent aura sprites
  const corv = await openGame(browser, t, '?stage=w2-3&corvid=1');
  const corvSnap = await corv.page.evaluate(() => {
    const sc = current();
    const f = sc.fighters[0];
    const h = game.scene.keys.HudScene;
    return {
      superCost: sc.superMeter.getSuperCost(),
      hasRing: f.corvidRing !== undefined,
      hasFeathers: f.corvidFeathers !== undefined,
      hasBadge: h.corvidBadge !== undefined
    };
  });
  assert.equal(corvSnap.superCost, 90);
  assert.equal(corvSnap.hasRing, false);
  assert.equal(corvSnap.hasFeathers, false);
  assert.equal(corvSnap.hasBadge, false);

  // 4. 2P SoR2 enemy bar centers cleanly at (240, 69) with width <= 150
  const coop = await openGame(browser, t);
  await coop.selectCoop();
  await coop.press('f');
  await coop.press('ArrowRight');
  await coop.press('j', 80);
  await coop.toStage();
  await coop.page.keyboard.down('d');
  await coop.advance(180);
  await coop.page.keyboard.up('d');
  const coopHud = await coop.page.evaluate(() => {
    const sc = current();
    if (!sc.lastHitEnemy && sc.enemies.length > 0) sc.lastHitEnemy = sc.enemies[0];
    sc.emitHudSnapshot();
    const p = game.scene.keys.HudScene.compactEnemyPanel;
    return { hasEnemy: Boolean(sc.lastHitEnemy), x: p.x, y: p.y, w: p.width };
  });
  assert.equal(coopHud.hasEnemy, true);
  assert.equal(coopHud.x, 240);
  assert.equal(coopHud.y, 69);
  assert.ok(coopHud.w <= 150, `expected 2P enemy pill width <= 150, got ${coopHud.w}`);
});
