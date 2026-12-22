import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const bundle = await build({
  stdin: {
    contents: `
      export * from './src/systems/CombatMotion';
      export * from './src/systems/CombatParticles';
      export * from './src/audio/combatFoley';
      export * from './src/systems/VisualFlags';
      export * from './src/studio/pitchCatalog';
      export * from './src/studio/pitchPreviews';
      export * from './src/data/weaponSockets';
      export * from './src/data/spriteFrames';
    `,
    resolveDir: process.cwd()
  },
  format: 'esm', bundle: true, write: false
});
globalThis.Image = class { complete = true; naturalWidth = 1200; };
const motion = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
delete globalThis.Image;

test('all Batch 06 outcomes are archived and stale selections are ignored', () => {
  const resolved = motion.getResolvedForBatch('batch-06');
  assert.equal(resolved.length, 12);
  assert.deepEqual(resolved.filter(r => r.outcome === 'productized').map(r => [r.id, r.variant]),
    [['P55', 'arcade_step'], ['P62', 'crisp_spacing']]);
  for (const { flagKey } of resolved) assert.equal(motion.isVisualFlagKey(flagKey), false);
  assert.deepEqual(motion.parseVisualFlagQuery('comboStepLunge:magnetic_track,enemyHitFlashPolish:ko_silhouette'), {});
});

function createMockCtx(frames) {
  const grad = () => ({ addColorStop() {} });
  return {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    globalAlpha: 1,
    imageSmoothingEnabled: false,
    fillRect(x, y, w, h) { frames.push(x, y, w, h); },
    strokeRect(x, y, w, h) { frames.push(x, y, w, h); },
    clearRect(x, y, w, h) { frames.push(x, y, w, h); },
    beginPath() {},
    closePath() {},
    moveTo(x, y) { frames.push(x, y); },
    lineTo(x, y) { frames.push(x, y); },
    quadraticCurveTo(cx, cy, x, y) { frames.push(cx, cy, x, y); },
    ellipse(x, y, rx, ry) { frames.push(x, y, rx, ry); },
    rect(x, y, w, h) { frames.push(x, y, w, h); },
    clip() {},
    fill() {},
    stroke() {},
    fillText(text, x, y) { frames.push(text, x, y); },
    save() {},
    restore() {},
    scale(sx, sy) { frames.push(sx, sy); },
    translate(x, y) { frames.push(x, y); },
    rotate(a) { frames.push(a); },
    createRadialGradient() { return grad(); },
    createLinearGradient() { return grad(); },
    drawImage(img, x, y, w, h) {
      const src = img.src ?? '';
      const [width, height] = src.includes('super-danny') ? [960, 120]
        : src.includes('portrait-') ? [384, 96]
          : src.includes('items.png') ? [648, 36]
            : src.includes('world-map-bg') ? [480, 360]
              : src.includes('enemy-corner') || src.includes('enemy-subcrawl') ? [720, 720]
                : src.includes('boss-yujiro') ? [640, 800]
                  : src.includes('hero-brian') || src.includes('hero-arin') ? [960, 960]
                    : src.includes('props.png') ? [1224, 96]
                      : src.includes('fx.png') ? [432, 360]
                        : src.includes('held-weapons') ? [720, 60]
                          : [1200, 1200];
      assert.ok(x >= 0 && y >= 0 && x + w <= width && y + h <= height, `${src} rect ${x},${y},${w},${h} > ${width}x${height}`);
      frames.push(src, x, y, w, h);
    }
  };
}

function assertBatchPreviews(batchId, expectedCount) {
  const batch = motion.PITCH_BATCHES.find(b => b.id === batchId);
  assert.equal(batch?.status, 'active');
  const pitches = motion.getPitchesForBatch(batch.id);
  assert.equal(pitches.length, expectedCount);
  assert.deepEqual(pitches.map(p => p.id), batch.pitchIds);
  const frames = [];
  const ctx = createMockCtx(frames);
  for (const pitch of pitches) {
    const key = pitch.flagKey;
    assert.equal(motion.VISUAL_FLAG_BATCHES[key], batch.id);
    assert.deepEqual(pitch.variants.map(v => v.id), motion.VISUAL_FLAG_VARIANTS[key]);
    const tracks = new Set();
    for (const { id } of pitch.variants) {
      const samples = [];
      for (let i = 0; i < 240; i++) {
        frames.length = 0;
        motion.renderPitchPreviewFrame(ctx, key, id, i / 60, 320, 168);
        assert.ok(frames.length && frames.every(v => typeof v === 'string' || Number.isFinite(v)), key);
        samples.push(frames.join(','));
      }
      assert.ok(new Set(samples).size > 3, key);
      tracks.add(samples.join('|'));
    }
    assert.equal(tracks.size, 3, key);
  }
}

test('Batch 11 pitches only Jimothy and all older visual pitch batches are resolved', () => {
  assert.deepEqual(motion.PITCH_BATCHES.filter(b => b.status !== 'resolved').map(b => b.id), ['batch-11']);
  assert.deepEqual(motion.VISUAL_PITCHES.map(p => [p.id, p.flagKey, p.batchId]), [['P115', 'jimothy', 'batch-11']]);
  for (const v of motion.VISUAL_PITCHES[0].variants) assert.equal(motion.isValidVisualVariant('jimothy', v.id), true);

  const resolved10 = motion.getResolvedForBatch('batch-10');
  assert.equal(resolved10.length, 12);
  assert.deepEqual(
    resolved10.filter(r => r.outcome === 'productized').map(r => r.id),
    ['P103', 'P104', 'P106']
  );
  assert.equal(resolved10.filter(r => r.outcome === 'rejected').length, 9);
  for (const r of resolved10) assert.equal(motion.isVisualFlagKey(r.flagKey), false);

  const resolved09 = motion.getResolvedForBatch('batch-09');
  assert.equal(resolved09.length, 14);
  assert.equal(resolved09.filter(r => r.outcome === 'productized').length, 9);
  assert.equal(resolved09.filter(r => r.outcome === 'rejected').length, 5);
  for (const r of resolved09) assert.equal(motion.isVisualFlagKey(r.flagKey), false);

  const shipped07 = motion.getResolvedForBatch('batch-07');
  assert.equal(shipped07.length, 10);
  assert.equal(shipped07.filter(r => r.outcome === 'productized').length, 10);
  for (const r of shipped07) assert.equal(motion.isVisualFlagKey(r.flagKey), false);

  const resolved05 = motion.getResolvedForBatch('batch-05');
  assert.equal(resolved05.length, 12);
  assert.equal(resolved05.filter(r => r.outcome === 'productized').length, 12);
  for (const r of resolved05) assert.equal(motion.isVisualFlagKey(r.flagKey), false);

  const resolved08 = motion.getResolvedForBatch('batch-08');
  assert.equal(resolved08.length, 13);
  assert.equal(resolved08.filter(r => r.outcome === 'productized').length, 12);
  assert.deepEqual(resolved08.filter(r => r.outcome === 'rejected').map(r => r.id), ['P80']);
  for (const r of resolved08) assert.equal(motion.isVisualFlagKey(r.flagKey), false);
  assert.equal('specialPose' in motion, false);
});

test('productized Batch 08 motion helpers keep frames valid, ground tucked rolls, and anchor jumps', () => {
  for (const hero of ['danny', 'brian', 'arin']) {
    const maxFrames = hero === 'danny' ? 100 : 64;
    for (let i = 0; i <= 60; i++) {
      const p = i / 60;
      const pose = motion.shoulderRoll(p, hero);
      assert.ok(pose.frame >= 0 && pose.frame < maxFrames, `${hero} frame ${pose.frame}`);
      assert.ok(Number.isFinite(pose.x) && Number.isFinite(pose.y ?? 0) && Number.isFinite(pose.tilt ?? 0));
      if (pose.frame !== 41) assert.equal(pose.tilt, 0);
    }
    const mid = motion.shoulderRoll(0.45, hero);
    assert.equal(mid.frame, 41);
    if (hero === 'brian') assert.ok((mid.y ?? 0) > 0);
  }
  assert.equal(motion.airShift('brian', 11, 0), 0);
  assert.ok(motion.airShift('brian', 11, 30) > 0);
  assert.ok(motion.airShift('brian', 13, 30) < 0);
  for (const boss of [false, true]) {
    assert.ok(motion.compactStrike(260, 360, 200, boss, false).frame < 16);
    assert.equal(motion.compactStrike(190, 360, 200, boss, false).frame, 4);
    assert.equal(motion.compactStrike(190, 360, 200, boss, true).frame, 5);
    assert.ok(Number.isFinite(motion.compactStrike(0, 0, 0, boss, false).x));
  }
});

test('productized Batch 08 particles emit finite geometry in [0, 1) and no-op outside', () => {
  const frames = [];
  const ctx = createMockCtx(frames);
  for (const kind of ['sparkTrails', 'footPlumes', 'contactLight', 'landingCloud', 'fragmentFlight']) {
    frames.length = 0;
    motion.paintParticle(ctx, kind, -0.1);
    motion.paintParticle(ctx, kind, 1.0);
    assert.equal(frames.length, 0, `${kind} should no-op outside [0,1)`);
    for (const t of [0, 0.25, 0.6, 0.95]) {
      frames.length = 0;
      motion.paintParticle(ctx, kind, t);
      assert.ok(frames.length > 0 && frames.every(v => typeof v === 'string' || Number.isFinite(v)), `${kind}@${t}`);
    }
  }
});

test('productized Batch 08 combat foley clips are finite, bounded, deterministic, and audible', () => {
  for (const name of ['punch_light', 'punch_heavy', 'hit_light', 'hit_heavy', 'weapon_hit_blade', 'weapon_hit_metal', 'dodge_roll', 'land_thud']) {
    const a = motion.foleySamples(name);
    assert.equal(a, motion.foleySamples(name));
    let energy = 0;
    for (let i = 0; i < a.length; i++) {
      assert.ok(Number.isFinite(a[i]) && Math.abs(a[i]) <= 1, `${name}[${i}]`);
      energy += a[i] * a[i];
    }
    assert.ok(energy > 0.1, `${name} silent`);
    assert.ok(Math.abs(a[a.length - 1]) < 0.01, `${name} tail click`);
  }
});

test('throwPose differentiates back suplex and forward heave, tumbleFrame stays in 30..33', () => {
  for (const v4 of [false, true]) {
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const back = motion.throwPose(t, t, v4, 'back');
      const fwd = motion.throwPose(t, t, v4, 'forward');
      const maxF = v4 ? 100 : 64;
      assert.ok(back.frame >= 0 && back.frame < maxF);
      assert.ok(fwd.frame >= 0 && fwd.frame < maxF);
      assert.ok(Number.isFinite(back.x) && Number.isFinite(fwd.x));
    }
  }
  assert.ok(motion.throwPose(1, 0.5, true, 'forward').x >= motion.throwPose(1, 0.5, true, 'back').x);
  assert.equal(motion.throwPose(1, 0.5, true, 'forward').frame, 20);
  assert.equal(motion.throwPose(1, 0.5, true, 'back').frame, 26);
  for (let i = 0; i <= 40; i++) {
    const f = motion.tumbleFrame(i / 40);
    assert.ok(f >= 30 && f <= 33, `tumbleFrame out of range: ${f}`);
  }
  assert.equal(motion.tumbleFrame(0), 30);
  assert.equal(motion.tumbleFrame(0.3), 31);
  assert.equal(motion.tumbleFrame(0.6), 32);
  assert.equal(motion.tumbleFrame(1), 33);
});

test('contact frames respect the simulation clock and both hero sheet sizes', () => {
  for (const v4 of [true, false]) {
    for (const [state, start, end, frame] of [['jab1', .14, .66, 17], ['jab2', .16, .68, 18], ['finisher', .24, .7, 20]]) {
      const sample = t => motion.comboPose(state, t, start, end, true, v4);
      assert.notEqual(sample(start - .001).frame, frame);
      assert.equal(sample(start).frame, frame);
      assert.notEqual(sample(.97).frame, 8);
      assert.equal(sample(1).x, 0);
      for (let i = 0; i <= 60; i++) assert.ok(sample(i / 60).frame < (v4 ? 100 : 64));
    }
    assert.equal(motion.rollPose(.97, v4).frame, 43);
    assert.equal(motion.airPose(.12, .12, .82, 20, 200, false, v4).frame, 13);
    assert.equal(motion.airPose(1, .12, .82, 3, -300, false, v4).frame, 12);
  }
  for (const sheet of [motion.BOSS_V4_FRAMES, motion.ENEMY_V4_FRAMES]) {
    assert.notEqual(motion.enemyStrike(sheet.attack1, 200, 360, 200).frame, 4);
    assert.equal(motion.enemyStrike(sheet.attack1, 199, 360, 200).frame, 4);
    assert.equal(motion.enemyStrike(sheet.attack2, 219, 380, 220).frame, 5);
  }
});

test('gait depends on travel across frame rates, freezes at a wall and reverses on retreat', () => {
  for (const fps of [30, 60, 120]) {
    let phase = 0;
    for (let i = 0; i < fps; i++) phase = motion.advanceStride(phase, 125 / fps, 74);
    assert.ok(Math.abs(phase - 51 / 74) < 1e-10);
    assert.equal(motion.advanceStride(phase, 0, 74), phase);
  }
  const seq = motion.ENEMY_V4_FRAMES.walk;
  const retreat = motion.enemyStride(0, -8, 0, 66, seq);
  assert.equal(retreat.frame, seq.at(-1));
  assert.equal(motion.enemyStride(retreat.phase, 8, 0, 66, seq).frame, seq[0]);
});

test('weapon rotation is continuous across drawing changes and mirrors around the actual grip', () => {
  for (const id of ['danny', 'brian', 'arin']) {
    const rig = motion.getHeroWeaponRig(id);
    for (const step of [1, 2, 3]) {
      let previous = rig.flair.meleeIdleDeg;
      for (let i = 0; i <= 1000; i++) {
        const pose = motion.bladePose(step, i / 1000, [.22, .24, .32][step - 1], [.58, .6, .66][step - 1],
          id === 'danny', rig.flair.meleeIdleDeg, false);
        assert.ok(Math.abs(pose.wrist - previous) < 3);
        previous = pose.wrist;
        const socket = rig.byFrame[pose.frame];
        assert.ok(socket, id + ' frame ' + pose.frame);
        for (const facing of [-1, 1]) {
          const out = motion.resolveWeaponRigTransform({ heroId: id, state: 'weapon_swing_' + step, frameIdx: pose.frame,
            progress: i / 1000, facing, anchorX: 100, anchorY: 100, swingAngleDeg: pose.wrist });
          assert.equal(out.x, 100 + facing * socket.x);
          assert.equal(out.y, 100 - socket.y);
          assert.equal(out.worldAngleDeg, facing * pose.wrist);
        }
      }
      assert.equal(previous, rig.flair.meleeIdleDeg);
    }
  }
});
