import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { chromium } from 'playwright';
import { openGame } from './fixture.mjs';

let browser;
before(async () => { browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] }); });
after(async () => { await browser?.close(); });

/** Two simple players walk up to the nearest enemy and hit it, from the title to the ending. */
async function playCampaign(t, { usePads = false, difficulty = 'normal' } = {}) {
  const { page, selectCoop, press } = await openGame(browser, t, '', { difficulty });
  await selectCoop();
  if (usePads) {
    await page.evaluate(async () => { connect(0); connect(3); tap(0, 2); tap(3, 2, 75); await settleLoader(); });
  } else {
    await press('f');
    await press('j', 75);
  }
  const trace = await page.evaluate(async ({ usePads, difficulty }) => {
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
        // On Hard the question is whether every stage leads to the next one, not whether two robots are good enough.
        // The U8 fight has to be lost.
        if (difficulty === 'hard' && s.stageDef.id !== 'w1-3') for (const f of s.fighters) if (f.hp > 0) f.hp = f.maxHp;
        if (s.enemies.some(e => e.difficulty !== difficulty)) throw new Error('wrong difficulty');
        chase(s, s.fighters[0], keys, ['A', 'D', 'W', 'S', 'F'], frame);
        chase(s, s.fighters[1], keys, ['LEFT', 'RIGHT', 'UP', 'DOWN', 'J'], frame);
      } else if (name?.endsWith('RaceScene')) {
        // The races can be won without steering. See DECISIONS in Dev Studio.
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
  }, { usePads, difficulty });
  assert.deepEqual(trace, ['w1-1', 'w1-2', 'w1-3', 'w1-4', 'w2-1', 'w2-2', 'w2-r', 'w2-3',
    'w3-1', 'w3-2', 'w3-3', 'w3-4', 'w3-5', 'w3-6', 'w3-7', 'w3-r', 'w4-1', 'w4-2', 'ending']);
}

test('Normal reaches the ending through all 18 stages on shared keys', t => playCampaign(t));
test('Normal reaches the ending through all 18 stages on simulated gamepads', t => playCampaign(t, { usePads: true }));
test('Hard leads through the same 18 stages to the ending', t => playCampaign(t, { difficulty: 'hard' }));
