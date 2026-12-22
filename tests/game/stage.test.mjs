import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { chromium } from 'playwright';
import { openGame } from './fixture.mjs';

let browser;
before(async () => { browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] }); });
after(async () => { await browser?.close(); });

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

test('everything is loaded at boot, so no later scene shows a loading screen', async t => {
  const { page, scene } = await openGame(browser, t);
  assert.equal(await scene(), 'TitleScene');
  const result = await page.evaluate(() => {
    const visited = [];
    const loader = game.scene.getScene('SceneLoaderScene');
    let loaderStarts = 0;
    loader.sys.events.on('start', () => loaderStarts++);
    const art = ['boss-duke', 'enemy-corner', 'enemy-spati', 'race-kraken', 'race-laserdino', 'boss-necromancer', 'ending-outline'];
    const missing = art.filter(key => !game.textures.exists(key));
    const press = () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13 }));
      step(2);
      window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13 }));
      step(40);
    };
    for (let i = 0; i < 40 && current().scene.key !== 'StageScene'; i++) {
      visited.push(current().scene.key);
      press();
    }
    visited.push(current().scene.key);
    return { missing, loaderStarts, visited: [...new Set(visited)] };
  });
  assert.deepEqual(result.missing, []);
  assert.equal(result.loaderStarts, 0);
  assert.ok(result.visited.includes('CutsceneScene') && result.visited.includes('StageScene'), result.visited.join(' > '));
});

test('low-memory mode streams stage textures on demand and unloads stale ones', async t => {
  const { page, scene } = await openGame(browser, t, '?stream=1');
  assert.equal(await scene(), 'TitleScene');
  assert.deepEqual(await page.evaluate(() => [
    game.textures.exists('boss-duke'),
    game.textures.exists('enemy-corner'),
    game.textures.exists('enemy-spati')
  ]), [false, false, false]);

  const w1 = await openGame(browser, t, '?stage=w1-1&stream=1');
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
  await w1.press('Enter');
  assert.equal(await w1.scene(), 'PauseScene', 'QUIT asks once');
  await w1.press('Enter', 30);
  assert.equal(await w1.scene(), 'TitleScene');
  assert.equal(await w1.page.evaluate(() => game.textures.exists('enemy-spati')), false);

  await w1.page.goto('https://cabinet.test/?stage=w2-1&stream=1');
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

/** Stands in the boss fight with the entrance talked through. */
async function bossFight(t, stage) {
  const { page } = await openGame(browser, t, `?stage=${stage}&boss=1&corvid=1`);
  await page.evaluate(() => {
    window.scn = game.scene.getScene('StageScene');
    window.boss = type => scn.enemies.find(e => e.def.type === type && !e.dead);
    for (let i = 0; i < 1500; i++) {
      step(1);
      if (scn.enemies.some(e => e.def.isBoss) && !scn.bossDirector.isEntranceActive()) break;
    }
    // Nobody gets hurt in here unless a test wants it.
    window.calm = (frames, each) => {
      for (let i = 0; i < frames; i++) {
        for (const f of scn.fighters) { f.hp = f.def.maxHp ?? 100; f.invulnMs = 500; }
        step(1);
        each?.();
      }
    };
  });
  return page;
}

test('the Necromancer calls his horse, and the fight leads to the cutscene where Brian finishes him with Danny', async t => {
  const page = await bossFight(t, 'w3-6');
  const ride = await page.evaluate(() => {
    const seen = { steed: false, frames: new Set(), hits: 0 };
    calm(600, () => {
      const horse = scn.projectiles.find(p => p.kind === 'steed' && p.active);
      if (!horse) return;
      seen.steed = horse.sprite.texture.key === 'bone-steed';
      seen.frames.add(horse.sprite.frame.name);
    });
    return { steed: seen.steed, frames: seen.frames.size };
  });
  assert.equal(ride.steed, true);
  assert.ok(ride.frames >= 6, `only ${ride.frames} gallop frames`);

  const trail = await page.evaluate(async () => {
    const necro = boss('necromancer');
    necro.awake = true;
    necro.brainStep = 0;
    necro.state = 'idle';
    necro.hp = 1;
    necro.takeDamage(5, 1, false, true);
    scn.checkFinalDefeatDrama(necro);
    const visited = [];
    for (let i = 0; i < 3000 && visited.at(-1) !== 'w3-7'; i++) {
      await stepAsync(1);
      const s = current();
      const id = s?.scene.key === 'CutsceneScene' ? s.def.id : s?.stageDef?.id;
      if (id && id !== visited.at(-1)) visited.push(id);
      const enter = s?.inputMgr?.keys?.ENTER;
      if (enter) enter.isDown = i % 28 < 4;
    }
    return visited;
  });
  assert.deepEqual(trail, ['w3-6', 'necro_rises', 'necro_finish', 'w3-7']);
});

test('The Tutorial cannot be hurt before it has finished explaining', async t => {
  const page = await bossFight(t, 'w3-5');
  const lesson = await page.evaluate(() => {
    const owl = boss('owl');
    calm(20);
    const before = owl.hp;
    owl.takeDamage(30, 1, false, true);
    const during = owl.hp;
    let guard = 0;
    while (owl.brainStep !== 4 && guard++ < 900) calm(1);
    owl.takeDamage(30, 1, false, true);
    return { before, during, after: owl.hp, state: owl.state };
  });
  assert.equal(lesson.during, lesson.before);
  assert.equal(lesson.state, 'hurt');
  assert.ok(lesson.after <= lesson.before - 29, `${lesson.after} of ${lesson.before}`);
});

test('the Samurai Abstinence Patrol fights as a pair, offers a truce and only loses together', async t => {
  const page = await bossFight(t, 'w4-1');
  const fight = await page.evaluate(() => {
    const [arin, barry] = [boss('neverbone'), boss('samuraibarry')];
    calm(30);
    const roles = [arin.duoRole, barry.duoRole].sort();
    arin.hp = arin.maxHp * 0.4;
    barry.hp = barry.maxHp * 0.4;
    calm(3);
    const truce = [arin.brainStep, barry.brainStep];
    calm(200);
    const broken = [arin.brainStep, barry.brainStep];
    arin.state = 'idle';
    arin.hp = 1;
    arin.takeDamage(9, 1, false, true);
    scn.checkFinalDefeatDrama(arin);
    calm(30);
    const alone = [scn.defeatDramaMode, barry.duoRole];
    barry.state = 'idle';
    barry.hp = 1;
    barry.takeDamage(9, 1, false, true);
    scn.checkFinalDefeatDrama(barry);
    return { roles, truce, broken, alone, end: scn.defeatDramaMode };
  });
  assert.deepEqual(fight.roles, ['primary', 'support']);
  assert.deepEqual(fight.truce, [1, 1]);
  assert.deepEqual(fight.broken, [2, 2]);
  assert.deepEqual(fight.alone, ['none', 'solo']);
  assert.equal(fight.end, 'boss_final');
});

test('the Kraken stamps the spot where a rider stood, and only that spot', async t => {
  const { page } = await openGame(browser, t, '?stage=w2-r&boss=1');
  const run = moves => page.evaluate(moves => {
    const s = current();
    const bike = s.bikes[0];
    const untouched = () => { bike.invulnMs = bike.graceInvulnMs = 0; s.clearAllEnemyHazards(); };
    for (let i = 0; i < 600 && !s.boss; i++) step(1);
    s.boss.attackState = 'idle';
    s.boss.attackTimerMs = 0;
    s.boss.cycleIndex = 1;
    untouched();
    bike.x = 150;
    bike.y = s.laneYs[2];
    step(1);
    const state = s.boss.attackState;
    const arms = s.arms.length;
    if (moves) bike.y = s.laneYs[4];
    let hits = 0;
    const damage = s.damagePlayerBike;
    s.damagePlayerBike = () => { hits++; };
    step(130);
    s.damagePlayerBike = damage;
    return { state, arms, hits, left: s.arms.length, face: s.boss.sprite.texture.key };
  }, moves);
  assert.deepEqual(await run(false), { state: 'stamp', arms: 1, hits: 1, left: 0, face: 'race-kraken' });
  assert.deepEqual(await run(true), { state: 'stamp', arms: 1, hits: 0, left: 0, face: 'race-kraken' });
});

test('the Laser Dinosaur fires down two lanes and sends sharks that can be shot', async t => {
  const { page } = await openGame(browser, t, '?stage=w3-r&boss=1');
  const fight = await page.evaluate(() => {
    const s = current();
    const seen = { states: new Set(), frames: new Set(), sharks: 0, gap: 0 };
    s.damagePlayerSkiff = () => {};
    for (let i = 0; i < 900; i++) {
      step(1);
      const b = s.boss;
      if (!b) continue;
      seen.states.add(b.attackState);
      seen.frames.add(Number(b.sprite.frame.name));
      if (b.attackState === 'beam_fire') seen.gap = s.laneXs[b.beamLanes[1]] - s.laneXs[b.beamLanes[0]];
      const sharks = s.obstacles.filter(o => !o.dead && o.sprite?.texture.key === 'race-lasershark');
      seen.sharks = Math.max(seen.sharks, sharks.filter(o => o.destructible).length);
    }
    return { ...seen, states: [...seen.states], frames: [...seen.frames] };
  });
  assert.ok(fight.states.includes('beam_fire') && fight.states.includes('pillar_barrage'), fight.states.join(', '));
  assert.ok([0, 2, 3].every(f => fight.frames.includes(f)), fight.frames.join(', '));
  assert.equal(fight.sharks, 3);
  assert.equal(fight.gap, 72);
});

test('every hero has a super that a grunt feels', async t => {
  for (const hero of ['danny', 'brian', 'arin', 'jimothy']) {
    const { page } = await openGame(browser, t, `?stage=w1-1&hero=${hero}`);
    const damage = await page.evaluate(() => {
      const s = current();
      step(90);
      for (const en of s.enemies) en.dead = true;
      step(2);
      s.spawnEnemy({ type: 'barista', side: 'right', groundY: 290 }, s.cameraDirector.scrollX, s.cameraDirector.scrollX + 480);
      const foe = s.enemies.at(-1);
      const f = s.fighters[0];
      Object.assign(f, { worldX: s.cameraDirector.scrollX + 150, groundY: 290, facing: 1 });
      f.setState('idle', 0);
      Object.assign(foe, { maxHp: 9999, hp: 9999, worldX: f.worldX + 80, groundY: 290, state: 'idle', attackCooldownMs: 9000 });
      s.superMeter.refill(0, 120);
      const { keys } = s.inputMgr;
      keys.C.isDown = keys.Z.isDown = true;
      step(3);
      keys.C.isDown = keys.Z.isDown = false;
      for (let i = 0; i < 150; i++) { f.invulnMs = 500; step(1); }
      return 9999 - foe.hp;
    });
    assert.ok(damage >= 55, `${hero}: ${damage}`);
  }
});

test('an enemy leans back before it hits', async t => {
  const { page } = await openGame(browser, t, '?stage=w1-1');
  const lean = await page.evaluate(() => {
    const s = current();
    const f = s.fighters[0];
    step(90);
    s.spawnEnemy({ type: 'barista', side: 'right', groundY: f.groundY }, s.cameraDirector.scrollX, s.cameraDirector.scrollX + 480);
    for (let i = 0; i < 900; i++) {
      f.hp = f.maxHp;
      step(1);
      const foe = s.enemies.find(e => e.state === 'windup');
      if (foe) return { back: (Math.round(foe.worldX) + foe.jitterOffsetX - foe.sprite.x) * foe.facing, anim: foe.sprite.anims.currentAnim?.key };
    }
  });
  assert.equal(lean?.back, 4);
  assert.match(lean.anim, /windup/);
});

test('somebody thrown to their end only pays out once', async t => {
  const { page } = await openGame(browser, t, '?stage=w1-1');
  const paid = await page.evaluate(() => {
    const s = current();
    step(120);
    const f = s.fighters[0];
    s.spawnEnemy({ type: 'raver', side: 'right', groundY: f.groundY }, s.cameraDirector.scrollX, s.cameraDirector.scrollX + 480);
    const foe = s.enemies.at(-1);
    Object.assign(foe, { state: 'idle', hp: 4, worldX: f.worldX + 40, groundY: f.groundY });
    let awards = 0;
    const award = s.combat.awardScoreAndCheck1Up.bind(s.combat);
    s.combat.awardScoreAndCheck1Up = (...args) => { awards++; return award(...args); };
    s.fighterCtrl.executeThrowLaunch(f, foe, 1, 'back', 10, 34, 315, 230);
    const thrown = foe.state;
    s.applySuperHit(f, foe, 50, true, 3, 0xffffff);
    return { thrown, awards };
  });
  assert.deepEqual(paid, { thrown: 'thrown', awards: 1 });
});

test('photo mode hides the ending text, and Start on a pad only closes it', async t => {
  const { page } = await openGame(browser, t);
  const seen = await page.evaluate(() => {
    connect(0);
    current().scene.start('EndingScene', {});
    step(20);
    const s = game.scene.getScene('EndingScene');
    for (let i = 0; i < 20 && s.teaseBox; i++) { tap(0, 2, 30); }
    step(200);
    const state = () => [s.photoMode, s.uiContainer.visible, current().scene.key];
    tap(0, 8, 30);
    const open = state();
    tap(0, 9, 30);
    return { open, closed: state() };
  });
  assert.deepEqual(seen, { open: [true, false, 'EndingScene'], closed: [false, true, 'EndingScene'] });
});

test('Studio lists the open decisions, keeps the answers and hands them over as text', async t => {
  const { page } = await openGame(browser, t);
  await page.goto('https://cabinet.test/studio/index.html?tab=decisions');
  const cards = await page.locator('.decision-card').count();
  assert.ok(cards > 0);
  assert.equal(await page.locator('.decision-pick').count(), cards);
  assert.equal(await page.locator('#tab-decisions-badge').innerText(), String(cards));
  const first = page.locator('.decision-card').first();
  const id = (await first.getAttribute('id')).replace('decision-', '');
  await first.locator('input[type=radio]').last().check();
  await first.locator('.decision-note').fill('later');
  await page.reload();
  assert.equal(await page.locator('#tab-decisions-badge').innerText(), String(cards - 1));
  assert.equal(await first.locator('input[type=radio]').last().isChecked(), true);
  const text = () => page.locator('.decisions-result').inputValue();
  assert.match(await text(), new RegExp(`- ${id}: .*Note: later`));
  await page.getByRole('button', { name: /RECOMMENDED/ }).click();
  assert.equal((await text()).match(/^- /gm).length, cards);
  assert.equal(await page.locator('#tab-decisions-badge').isVisible(), false);
  assert.equal(await first.locator('input[type=radio]').last().isChecked(), true);
});
