import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import assert from 'node:assert/strict';

/** `root` is the build to play. tools/play.mjs uses it to compare two versions of the game. */
export async function openGame(browser, t, query = '', settings = null, root = resolve('dist')) {
  assert.ok(existsSync(resolve(root, 'index.html')), 'These tests play the built game, and there is no build. Run `npm run build` first, and again after every change.');
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  await page.route('https://cabinet.test/**', async route => {
    const name = new URL(route.request().url()).pathname.slice(1) || 'index.html';
    const file = resolve(root, name);
    if (!file.startsWith(root + sep)) return route.abort();
    if (/^assets\/main-.*\.js$/.test(name)) {
      // Instrument only the response inside this browser. Published files
      // contain no debug global or switches for controlling the simulation.
      const source = await readFile(file, 'utf8');
      const body = source.replace(/new (\w+)\.Game\(/, 'window.game=new $1.Game(');
      assert.ok(body !== source, 'Could not locate game constructor');
      return route.fulfill({ contentType: 'application/javascript', body });
    }
    return route.fulfill({ path: file });
  });
  await page.addInitScript(() => {
    let seed = 8723;
    // How many real frames the browser fits in while the game loads is luck. So clocks stand still during that time,
    // every loading frame starts with the same chance, and the loop stops in the very frame that opens the first scene.
    let clock = Date.now();
    const start = clock;
    Date.now = () => Math.round(clock);
    performance.now = () => 1000 + clock - start;
    window.passTime = ms => { clock += ms; return performance.now(); };
    let phaser;
    Object.defineProperty(window, 'game', {
      get: () => phaser,
      set: created => {
        phaser = created;
        const { loop } = created;
        const begin = loop.start.bind(loop);
        loop.start = callback => begin(() => {
          seed = 8723;
          loop.now = loop.time = performance.now();
          callback(loop.time, 1000 / 60);
          if (created.scene.getScenes(true).some(s => s.scene.key !== 'BootScene' && s.scene.key !== 'SceneLoaderScene')) loop.sleep();
        });
      }
    });
    Math.random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    window.pads = [null, null, null, null];
    Object.defineProperty(navigator, 'getGamepads', { value: () => pads });
    window.connect = index => {
      const pad = {
        index, id: 'Xbox ' + index, connected: true, mapping: 'standard', timestamp: 1,
        axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }))
      };
      pads[index] = pad;
      window.dispatchEvent(Object.assign(new Event('gamepadconnected'), { gamepad: pad }));
    };
    window.disconnect = index => {
      const pad = pads[index];
      pads[index] = null;
      pad.connected = false;
      window.dispatchEvent(Object.assign(new Event('gamepaddisconnected'), { gamepad: pad }));
    };
    window.button = (index, key, down) => {
      pads[index].buttons[key] = { pressed: down, value: Number(down) };
      pads[index].timestamp++;
    };
  });
  if (settings) {
    await page.addInitScript(values => localStorage.setItem('streets-of-grump-settings-v1', JSON.stringify(values)), settings);
  }
  await page.goto('https://cabinet.test/' + query);
  await page.waitForFunction(() => window.game && !game.loop.running && game.scene.getScenes(true).some(s => s.scene.key !== 'BootScene' && s.scene.key !== 'SceneLoaderScene'));
  await page.evaluate(() => {
    // Phaser's tweens read the wall clock, so it has to follow the frames as well.
    window.step = (frames = 1) => {
      for (let i = 0; i < frames; i++) {
        const changing = game.scene._queue.length > 0;
        game.loop.now = game.loop.time = passTime(1000 / 60);
        game.headlessStep(game.loop.time, 1000 / 60);
        // Drawing every frame would be slow, but the frames around a scene change must survive a real render:
        // art unloaded too early throws here, and in the browser that freezes the game for good.
        if (changing || game.scene._queue.length > 0) {
          game.renderer.preRender();
          game.scene.render(game.renderer);
          game.renderer.postRender();
        }
      }
    };
    window.current = () => game.scene.getScenes(true)[0];
    window.settleLoader = async () => {
      for (let i = 0; i < 600; i++) {
        const s = current();
        if (s && s.scene.key !== 'SceneLoaderScene') break;
        await new Promise(r => setTimeout(r, 5));
        step(1);
      }
    };
    window.stepAsync = async (frames = 1) => {
      for (let i = 0; i < frames; i++) {
        step(1);
        const s = current();
        if (!s || s.scene.key === 'SceneLoaderScene') {
          await settleLoader();
          i--;
        }
      }
    };
    window.tap = (index, key, frames = 4) => {
      button(index, key, true);
      step(2);
      button(index, key, false);
      step(frames);
    };
    step(40);
  });
  const advance = frames => page.evaluate(n => stepAsync(n), frames);
  const scene = () => page.evaluate(async () => { await settleLoader(); return current()?.scene.key; });
  const press = async (key, frames = 5) => {
    await page.keyboard.down(key);
    await advance(2);
    await page.keyboard.up(key);
    await advance(frames);
  };
  /** Skip the prologue panels and stand in W1-1. */
  const toStage = async () => {
    for (let i = 0; i < 6 && await scene() === 'CutsceneScene'; i++) await press('Enter', 45);
    assert.equal(await scene(), 'StageScene');
  };
  const selectCoop = async () => {
    await press('ArrowDown');
    await press('Enter', 36);
    assert.equal(await scene(), 'CharacterSelectScene');
    assert.equal(await page.evaluate(() => current().twoPlayer), true);
  };
  return { page, advance, scene, press, selectCoop, toStage };
}
