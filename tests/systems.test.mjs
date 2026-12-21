import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

// Bundle the actual TypeScript modules together, preserving their singleton
// session state. Keep Phaser and browser-only code out of these tests.
const bundle = await build({
  stdin: {
    contents: `
      export * from './src/systems/Controls';
      export * from './src/systems/PlayerDevices';
      export * from './src/systems/CameraDirector';
      export * from './src/systems/CampaignRoutes';
      export * from './src/systems/GameSettings';
      export * from './src/systems/SessionStore';
      export * from './src/systems/SuperMeterSystem';
      export * from './src/systems/ProgressStore';
      export * from './src/systems/VisualFlags';
      export * from './src/data/worlds';
      export * from './src/data/cutscenes';
      export * from './src/systems/AssetRegistry';
    `,
    resolveDir: process.cwd()
  },
  format: 'esm', bundle: true, write: false
});
const stored = '{"highestWorld":2,"stageBests":{"w1-1":{"bestScore":2000,"bestGrade":"A","clears":1},"bad":null},"leaderboard":[null]}';
globalThis.localStorage = { getItem: () => stored };
const {
  glyph, SHARED_KEYS, PlayerDevices, CameraDirector, afterClear, afterCutscene, ALL_STAGES, CUTSCENES,
  DEFAULT_SETTINGS, parseSettings, sessionStore, SuperMeterSystem, progressStore,
  DEFAULT_VISUAL_FLAGS, VISUAL_FLAG_KEYS, parseVisualFlags, parseVisualFlagQuery,
  serializeVisualFlagQuery, visualFlags,
  CORE_ASSETS, STREAMABLE_ASSETS, CORE_ASSET_KEYS, getRequiredAssetsForScene
} = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
delete globalThis.localStorage;

test('settings reject corrupt fields and clamp finite volume levels', () => {
  assert.equal(DEFAULT_SETTINGS.crt, true);
  assert.equal(DEFAULT_SETTINGS.vdpQuantize, true);
  assert.deepEqual(parseSettings(null), DEFAULT_SETTINGS);
  assert.deepEqual(parseSettings({ muted: 'true', crt: 1, sfxVol: Infinity, difficulty: 'easy' }), DEFAULT_SETTINGS);
  assert.deepEqual(parseSettings({ musicVol: 4, sfxVol: -1, difficulty: 'hard', extra: 1 }),
    { ...DEFAULT_SETTINGS, musicVol: 1, sfxVol: 0, difficulty: 'hard' });
});

test('older cabinet records survive corrupt neighbors and missing defaults', () => {
  assert.equal(progressStore.getHighestWorld(), 2);
  assert.equal(progressStore.getStageBest('w1-1').bestScore, 2000);
  assert.equal(progressStore.getLeaderboard().length, 5);
  assert.equal(progressStore.getStageBest('bad'), null);
});

test('cutscene and clear destinations resolve with bonus race stages always enabled', () => {
  assert.equal(ALL_STAGES.length, 11);
  const stage = id => ALL_STAGES.find(s => s.id === id);
  const exit = afterCutscene(CUTSCENES.berlin_hanma_exit);
  assert.equal(exit.nextScene, 'CutsceneScene');
  assert.equal(exit.nextData.cutsceneId, 'rift_highway_intro');
  const airship = afterClear(stage('w3-2'));
  assert.equal(airship.nextData.cutsceneId, 'spire_ascent_intro');
  for (const { nextData: data } of [
    ...ALL_STAGES.map(s => afterClear(s)),
    ...Object.values(CUTSCENES).map(c => afterCutscene(c))
  ]) {
    if (data.stageId) assert.ok(stage(data.stageId), data.stageId);
    if (data.cutsceneId || data.nextCutsceneId) assert.ok(CUTSCENES[data.cutsceneId ?? data.nextCutsceneId]);
  }
});

test('two-player stage baseline survives one matching boss handoff and resets on new campaign', () => {
  sessionStore.startNewCampaign(true, 'danny', 'arin');
  sessionStore.addScore(0, 1200);
  sessionStore.addScore(1, 4500);
  sessionStore.results.beginAttempt();
  sessionStore.addScore(0, 2000);
  sessionStore.addScore(1, 2000);
  sessionStore.savePreBossCarryover({ stageId: 'w1-3', timeLeft: 35, p1Hp: 10 });
  assert.equal(sessionStore.consumePreBossCarryover('w2-3'), null);
  assert.equal(sessionStore.consumePreBossCarryover('w1-3').timeLeft, 35);
  assert.equal(sessionStore.consumePreBossCarryover('w1-3'), null);
  sessionStore.addScore(1, 500);
  assert.equal(sessionStore.results.stageScore, 2500);
  sessionStore.startNewCampaign(false, 'danny', 'brian');
  assert.equal(sessionStore.results.stageScore, 0);
});

test('super 3-pip cost and readiness agree before and after the Corvid unlock', () => {
  const meter = new SuperMeterSystem();
  sessionStore.startNewCampaign(true, 'danny', 'brian');
  assert.equal(meter.getValue(0), 120);
  assert.equal(meter.getPips(0), 3);
  assert.equal(meter.spendQuick(0), true);
  assert.equal(meter.getValue(0), 80);
  assert.equal(meter.getPips(0), 2);
  assert.equal(meter.canSpendQuick(0), true);
  assert.equal(meter.canSpendSuper(0), false);
  assert.equal(meter.spend(0), false);
  assert.equal(meter.didCrossQuickReady(39, 40), true);
  assert.equal(meter.didCrossQuickReady(40, 60), false);
  meter.refund(0, 10);
  assert.equal(meter.getValue(0), 90);
  sessionStore.setPhaseEnabled('corvid_awakening', true);
  assert.equal(meter.didCrossReadyThreshold(89, 90), true);
  assert.equal(meter.canSpendSuper(0), true);
  assert.equal(meter.spend(0), true);
  assert.equal(meter.getValue(0), 0);
  assert.equal(meter.getValue(1), 120);
});

test('every shared keyboard prompt is a real binding and keyboard sides are disjoint', () => {
  const p1 = new Set(Object.values(SHARED_KEYS[0]).flat());
  for (const key of Object.values(SHARED_KEYS[1]).flat()) assert.equal(p1.has(key), false, key);
  for (const slot of [0, 1]) {
    for (const action of ['attack', 'jump', 'special', 'swap', 'throw', 'dodge', 'assist', 'pause']) {
      assert.ok(SHARED_KEYS[slot][action].includes(glyph(action, false, slot)));
    }
  }
});

test('pad ownership follows join order across sparse indices and explicit reconnects', () => {
  const one = { id: 'one', index: 3, buttons: [{ pressed: true }], axes: [0, 0], connected: true };
  const two = { ...one, id: 'two', index: 0 };
  const slots = new PlayerDevices();
  slots.begin(true);
  slots.join([null, null, null, one]);
  slots.join([two, null, null, one]);
  assert.equal(slots.owner(one), 0);
  assert.equal(slots.owner(two), 1);
  slots.check([two, null, null, { ...one, id: 'new' }]);
  assert.equal(slots.waiting, 0);
  slots.restore(0, two);
  assert.equal(slots.waiting, 0);
  slots.restore(0);
  assert.equal(slots.label(0), 'KEYS');
  assert.equal(slots.owner(two), 1);
});

test('wide locks frame both heroes during opposing motion, pan and regrouping', () => {
  for (const id of ['w1-1', 'w3-3']) {
    const stage = ALL_STAGES.find(s => s.id === id);
    const index = id === 'w1-1' ? 0 : stage.waves.length - 1;
    const wave = stage.waves[index];
    const camera = new CameraDirector(stage.length, stage.waves, false, {
      onWaveStart() {}, onSpawnEnemy() {}, onSpawnBiker() {}
    });
    camera.jumpToBossWave(index);
    camera.startIntroPan(160);
    let left = wave.lockMinX + 80, right = left + 10;
    for (let frame = 0; frame < 180; frame++) {
      left = Math.max(camera.getMinPlayerX(right), left - 5);
      right = Math.min(camera.getMaxPlayerX(left), right + 8);
      camera.update(16, [left, right], 1);
      assert.ok(left - camera.scrollX >= 23.99);
      assert.ok(right - camera.scrollX <= 456.01);
    }
    assert.equal(right - left, 432);
    assert.ok(camera.getMaxPlayerX() > right);
    camera.update(16, [right, right], 1);
    assert.ok(right - camera.scrollX <= 456);
  }
});

test('one stage bonus and cabinet entry per run, highlights exclude previous records', () => {
  sessionStore.startNewCampaign(true, 'arin', 'brian');
  const results = sessionStore.results;
  results.beginAttempt();
  results.noteCombo(15);
  sessionStore.addScore(1, 60000);
  const tally = results.clear(ALL_STAGES[0], 60000, 3000, 'C');
  assert.equal(results.clear(ALL_STAGES[0], 60000, 3000, 'C'), tally);
  assert.deepEqual(sessionStore.state.players.map(p => p.score), [3000, 63000]);
  assert.equal(progressStore.getStageBest('w1-1').bestGrade, 'A');
  assert.equal(results.bestStageGrade, 'C');
  results.beginAttempt();
  results.noteCombo(4);
  assert.equal(results.maxCombo, 15);
  const final = results.finish('normal', 1);
  assert.equal(final.grade, 'S');
  assert.equal(results.finish('normal', 1), final);
  assert.equal(progressStore.getLeaderboard().filter(entry => entry.score === 63000).length, 1);
  sessionStore.startNewCampaign(false, 'danny', 'arin');
  assert.equal(sessionStore.results.maxCombo, 0);
  assert.equal(sessionStore.results.bestStageGrade, null);
});

test('visual flags expose Batch 05, 07 and 09 pitches, default to off, and reject unknown values', () => {
  const expectedKeys = [
    'perfectEvadeDrama',
    'cutscenePanelMotion',
    'stageClearRankSlam',
    'bossSplashDrama',
    'assistCallFlash',
    'guardClashSparks',
    'healPickupAura',
    'specialCastRipple',
    'rainFloorRipples',
    'heavyHitCameraKick',
    'titleBackdropAlive',
    'knockdownDustWave',
    'comboPoses',
    'superCinema',
    'superBlastStyle',
    'superAuraStyle',
    'superChargeCue',
    'throwImpactSpec',
    'heroCapeFlow',
    'bossPhaseSurge',
    'weaponImpactBloom',
    'neonHorizonPulse',
    'ambientStageLife',
    'finisherZoomCut',
    'superAudioDrama',
    'enemyPowerDisplay',
    'heroPowerHud'
  ];
  assert.deepEqual(VISUAL_FLAG_KEYS, expectedKeys);
  for (const key of expectedKeys) {
    assert.equal(DEFAULT_VISUAL_FLAGS[key], 'off');
  }
  assert.equal(visualFlags.getActiveCount(), 0);
  assert.equal(visualFlags.toQueryString(), '');

  const parsed = parseVisualFlags({
    perfectEvadeDrama: 'time_snap',
    stageClearRankSlam: 'stamp_slam',
    bossSplashDrama: 'bogus_value',
    propBreakSpectacle: 'material_burst',
    rollAxis: 'shoulder',
    specialMotion: 'cast_sync',
    bodyFoley: 'cinema'
  });
  assert.equal(parsed.perfectEvadeDrama, 'time_snap');
  assert.equal(parsed.stageClearRankSlam, 'stamp_slam');
  assert.equal(parsed.bossSplashDrama, 'off');
  assert.equal('propBreakSpectacle' in parsed, false);
  assert.equal('rollAxis' in parsed, false);
  assert.equal('specialMotion' in parsed, false);
  assert.equal('bodyFoley' in parsed, false);

  const q = parseVisualFlagQuery('guardClashSparks:shield_clash,rainFloorRipples:subtle_puddles,foo:bar');
  assert.deepEqual(q, {
    guardClashSparks: 'shield_clash',
    rainFloorRipples: 'subtle_puddles'
  });
  assert.equal(
    serializeVisualFlagQuery(q),
    'guardClashSparks:shield_clash,rainFloorRipples:subtle_puddles'
  );

  const events = [];
  const off = visualFlags.subscribe(state => events.push(state));
  visualFlags.setMany({ titleBackdropAlive: 'neon_breathe' }, { persist: false });
  assert.equal(visualFlags.getActiveCount(), 1);
  assert.equal(visualFlags.toQueryString(), 'titleBackdropAlive:neon_breathe');
  visualFlags.resetAll();
  off();
  assert.equal(visualFlags.getActiveCount(), 0);
  assert.equal(events.length, 2);
});

test('AssetRegistry covers every stage, race, cutscene, sanctuary, and ending with disjoint pools', () => {
  assert.ok(CORE_ASSETS.length > 0);
  assert.ok(Object.keys(STREAMABLE_ASSETS).length > 0);
  for (const key of CORE_ASSET_KEYS) {
    assert.equal(key in STREAMABLE_ASSETS, false, `Key in both core and streamable: ${key}`);
  }
  const check = (sceneKey, data) => {
    const specs = getRequiredAssetsForScene(sceneKey, data);
    assert.ok(specs.length > 0, `Empty required assets for ${sceneKey} ${JSON.stringify(data)}`);
    for (const spec of specs) {
      assert.ok(spec && spec.key && spec.path, `Invalid spec for ${sceneKey}`);
      assert.equal(CORE_ASSET_KEYS.has(spec.key), false, `Core asset returned as streamable: ${spec.key}`);
    }
  };
  for (const stage of ALL_STAGES) {
    if (stage.horizontalRace) check('HorizontalRaceScene', { stageId: stage.id });
    else if (stage.verticalRace) check('VerticalRaceScene', { stageId: stage.id });
    else check('StageScene', { stageId: stage.id });
  }
  for (const id of Object.keys(CUTSCENES)) {
    check('CutsceneScene', { cutsceneId: id });
  }
  check('CorvidRitualScene');
  check('EndingScene');
});
