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
      const [width, height] = src.includes('enemy-corner') || src.includes('enemy-subcrawl') ? [720, 720]
        : src.includes('boss-conehead') ? [640, 640]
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

test('each Batch 08 and remaining Batch 07 variant animates a distinct four-second preview with valid source cells', () => {
  const firstActive = motion.PITCH_BATCHES.find(b => b.status === 'active');
  assert.equal(firstActive.id, 'batch-08');
  assertBatchPreviews('batch-08', 13);
  assertBatchPreviews('batch-07', 1);
  const shipped = motion.getResolvedForBatch('batch-07');
  assert.equal(shipped.length, 9);
  for (const r of shipped) assert.equal(motion.isVisualFlagKey(r.flagKey), false);
});

test('Batch 08 motion helpers keep frames valid, ground tucked rolls, and anchor jumps', () => {
  for (const hero of ['danny', 'brian', 'arin']) {
    const maxFrames = hero === 'danny' ? 100 : 64;
    for (const mode of ['shoulder', 'tight_spin']) {
      for (let i = 0; i <= 60; i++) {
        const p = i / 60;
        const pose = motion.shoulderRoll(p, hero, mode);
        assert.ok(pose.frame >= 0 && pose.frame < maxFrames, `${hero} ${mode} frame ${pose.frame}`);
        assert.ok(Number.isFinite(pose.x) && Number.isFinite(pose.y ?? 0) && Number.isFinite(pose.tilt ?? 0));
        if (pose.frame !== 41) assert.equal(pose.tilt, 0);
      }
      const mid = motion.shoulderRoll(0.45, hero, mode);
      assert.equal(mid.frame, 41);
      if (hero === 'brian') assert.ok((mid.y ?? 0) > 0);
    }
  }
  assert.equal(motion.airShift('brian', 11, 20, 'off'), 0);
  assert.equal(motion.airShift('brian', 11, 0, 'steady'), 0);
  assert.ok(motion.airShift('brian', 11, 30, 'steady') > 0);
  assert.ok(motion.airShift('brian', 13, 30, 'steady') < 0);
  for (const boss of [false, true]) {
    for (const mode of ['guard_return', 'step_through']) {
      assert.ok(motion.compactStrike(260, 360, 200, boss, false, mode).frame < 16);
      assert.equal(motion.compactStrike(190, 360, 200, boss, false, mode).frame, 4);
      assert.equal(motion.compactStrike(190, 360, 200, boss, true, mode).frame, 5);
      assert.ok(Number.isFinite(motion.compactStrike(0, 0, 0, boss, false, mode).x));
    }
  }
  for (const v4 of [false, true]) {
    const maxFrames = v4 ? 100 : 64;
    for (const defensive of [false, true]) {
      for (const mode of ['cast_sync', 'full_reach']) {
        for (let i = 0; i <= 40; i++) {
          const p = i / 40;
          const pose = motion.specialPose(defensive, p, p >= 0.43, v4, mode);
          assert.ok(pose.frame >= 0 && pose.frame < maxFrames);
          assert.ok(Number.isFinite(pose.x));
        }
      }
    }
  }
});

test('Batch 08 particles emit finite geometry in [0, 1) and no-op outside', () => {
  const frames = [];
  const ctx = createMockCtx(frames);
  const cases = [
    ['sparkTrails', ['silk', 'spray']],
    ['footPlumes', ['haze', 'billow']],
    ['contactLight', ['lens', 'star']],
    ['landingCloud', ['split', 'settle']],
    ['fragmentFlight', ['shards', 'chips']]
  ];
  for (const [kind, modes] of cases) {
    for (const mode of modes) {
      frames.length = 0;
      motion.paintParticle(ctx, kind, mode, -0.1);
      motion.paintParticle(ctx, kind, mode, 1.0);
      assert.equal(frames.length, 0, `${kind}:${mode} should no-op outside [0,1)`);
      for (const t of [0, 0.25, 0.6, 0.95]) {
        frames.length = 0;
        motion.paintParticle(ctx, kind, mode, t);
        assert.ok(frames.length > 0 && frames.every(v => typeof v === 'string' || Number.isFinite(v)), `${kind}:${mode}@${t}`);
      }
    }
  }
});

test('Batch 08 combat foley clips are finite, bounded, deterministic, and distinct per variant', () => {
  const groups = [
    [['punch_light', 'punch_heavy', 'hit_light', 'hit_heavy'], ['leather', 'cinema']],
    [['weapon_hit_blade', 'weapon_hit_metal'], ['forged', 'ringing']],
    [['dodge_roll', 'land_thud'], ['canvas', 'grit']]
  ];
  for (const [names, [m1, m2]] of groups) {
    for (const name of names) {
      const a = motion.foleySamples(name, m1);
      const b = motion.foleySamples(name, m2);
      assert.equal(a, motion.foleySamples(name, m1));
      assert.equal(a.length, b.length);
      let energy = 0;
      let diff = 0;
      for (let i = 0; i < a.length; i++) {
        assert.ok(Number.isFinite(a[i]) && Math.abs(a[i]) <= 1, `${name}:${m1}[${i}]`);
        assert.ok(Number.isFinite(b[i]) && Math.abs(b[i]) <= 1, `${name}:${m2}[${i}]`);
        energy += a[i] * a[i];
        diff += Math.abs(a[i] - b[i]);
      }
      assert.ok(energy > 0.1, `${name}:${m1} silent`);
      assert.ok(diff > 1, `${name} variants identical`);
      assert.ok(Math.abs(a[a.length - 1]) < 0.01, `${name}:${m1} tail click`);
      assert.ok(Math.abs(b[b.length - 1]) < 0.01, `${name}:${m2} tail click`);
    }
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
    for (const mode of ['contact_lock', 'power_hold']) {
      for (const [state, start, end, frame] of [['jab1', .14, .66, 17], ['jab2', .16, .68, 18], ['finisher', .24, .7, 20]]) {
        const sample = t => motion.comboPose(state, t, start, end, true, v4, mode);
        assert.notEqual(sample(start - .001).frame, frame);
        assert.equal(sample(start).frame, frame);
        assert.notEqual(sample(.97).frame, 8);
        assert.equal(sample(1).x, 0);
        for (let i = 0; i <= 60; i++) assert.ok(sample(i / 60).frame < (v4 ? 100 : 64));
      }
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
