import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const bundle = await build({
  stdin: {
    contents: `
      export * from './src/systems/CombatMotion';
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

test('each Batch 07 variant animates a distinct four-second preview with valid source cells', () => {
  const batch = motion.PITCH_BATCHES.find(b => b.status === 'active');
  assert.equal(batch.id, 'batch-07');
  const pitches = motion.getPitchesForBatch(batch.id);
  assert.equal(pitches.length, 10);
  assert.deepEqual(pitches.map(p => p.id), batch.pitchIds);
  const frames = [];
  const ctx = {
    fillRect() {}, beginPath() {}, ellipse() {}, fill() {}, save() {}, restore() {}, scale() {},
    translate(x, y) { frames.push(x, y); },
    rotate(a) { frames.push(a); },
    drawImage(img, x, y, w, h) {
      const [width, height] = img.src.includes('enemy-corner') ? [720, 720]
        : img.src.includes('held-weapons') ? [720, 60] : [1200, 1200];
      assert.ok(x >= 0 && y >= 0 && x + w <= width && y + h <= height, img.src);
      frames.push(x, y);
    }
  };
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
        assert.ok(frames.length && frames.every(Number.isFinite), key);
        samples.push(frames.join(','));
      }
      assert.ok(new Set(samples).size > 3, key);
      tracks.add(samples.join('|'));
    }
    assert.equal(tracks.size, 3, key);
  }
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
    for (const mode of ['low_roll', 'travel_roll']) {
      assert.equal(motion.rollPose(.97, v4, mode).frame, 43);
    }
    for (const mode of ['arc_match', 'late_tuck']) {
      assert.equal(motion.airPose(.12, .12, .82, 20, 200, false, v4, mode).frame, 13);
      assert.equal(motion.airPose(1, .12, .82, 3, -300, false, v4, mode).frame, 12);
    }
  }
  for (const sheet of [motion.BOSS_V4_FRAMES, motion.ENEMY_V4_FRAMES]) {
    assert.notEqual(motion.enemyStrike(sheet.attack1, 200, 360, 200, 'strike_sync').frame, 4);
    assert.equal(motion.enemyStrike(sheet.attack1, 199, 360, 200, 'strike_sync').frame, 4);
    assert.equal(motion.enemyStrike(sheet.attack2, 219, 380, 220, 'commit').frame, 5);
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
  const retreat = motion.enemyStride(0, -8, 0, 66, seq, 'backstep');
  assert.equal(retreat.frame, seq.at(-1));
  assert.equal(motion.enemyStride(retreat.phase, 8, 0, 66, seq, 'backstep').frame, seq[0]);
});

test('weapon rotation is continuous across drawing changes and mirrors around the actual grip', () => {
  for (const id of ['danny', 'brian', 'arin']) {
    const rig = motion.getHeroWeaponRig(id);
    for (const mode of ['flow_cut', 'weight_cut']) {
      for (const step of [1, 2, 3]) {
        let previous = rig.flair.meleeIdleDeg;
        for (let i = 0; i <= 1000; i++) {
          const pose = motion.bladePose(step, i / 1000, [.22, .24, .32][step - 1], [.58, .6, .66][step - 1],
            id === 'danny', mode, rig.flair.meleeIdleDeg, false);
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
  }
});
