// Display-only motion tracks shared by the game and Studio's frame scrubber.
// X is measured in pixels along facing. Never feed pose offsets back into physics.
import { HERO_V2_FRAMES, HERO_V4_FRAMES } from '../data/spriteFrames';

export interface Pose {
  frame: number;
  x: number;
  y?: number;
  tilt?: number;
  wrist?: number;
}

const clamp = (n: number) => Math.min(1, Math.max(0, n));
function ease(t: number): number {
  const u = clamp(t);
  return u * u * (3 - 2 * u);
}

function drive(p: number, contact: number, release: number, reach: number): number {
  return Math.round(reach * ease(p / contact) * (1 - ease((p - release) / (1 - release))));
}

export function comboPose(state: 'jab1' | 'jab2' | 'finisher', p: number, start: number, end: number,
  queued: boolean, v4: boolean): Pose {
  const heavy = state === 'finisher';
  const second = state === 'jab2';
  const u = (p - start) / (end - start);
  const reach = heavy ? 7 : 4;
  let frame: number;
  if (u < 0) {
    if (heavy) frame = p < start * 0.52 ? 19 : v4 ? 82 : 44;
    else frame = p < start * 0.48 ? (second ? 49 : 16) : second ? 50 : 48;
  } else if (u < 0.54 || (!v4 && u < 1)) {
    frame = heavy ? 20 : second ? 18 : 17;
  } else if (u < 1) {
    frame = heavy ? 83 : second ? 81 : 80;
  } else {
    frame = p > 0.91 && !queued ? 8 : heavy ? 45 : 49;
  }
  return { frame, x: drive(p, start + 0.08, end - 0.13, reach) };
}

// Integrate distance, not elapsed time. The signed phase also supports a retreat.
export function advanceStride(phase: number, distance: number, stride: number): number {
  const next = phase + distance / Math.max(1, stride);
  return next - Math.floor(next);
}

export function strideFrame(phase: number, sprint: boolean, v4: boolean): number {
  const seq = (v4 ? HERO_V4_FRAMES : HERO_V2_FRAMES)[sprint ? 'sprint' : 'walk'];
  return seq[Math.floor(phase * seq.length) % seq.length];
}

export function plantPose(elapsed: number, reversing: boolean): Pose | undefined {
  const t = elapsed / 90;
  if (t >= 1) return;
  const frame = t < 0.42 ? 3 : reversing ? 4 : 16;
  return { frame, x: Math.round((reversing ? -1 : 1) * 2 * (1 - ease(t))) };
}

export function rollPose(p: number, v4: boolean): Pose {
  // Mirror the speed drop to 55% at 65% of the roll.
  const t = (Math.min(p, 0.65) + Math.max(0, p - 0.65) * 0.55) / 0.8425;
  const frame = t < 0.21 ? 40
    : v4 && t < 0.38 ? 68
    : t < 0.54 ? 41
    : v4 && t < 0.69 ? 69
    : t < 0.84 ? 42 : 43;
  return { frame, x: Math.round(-Math.sin(2 * Math.PI * t)) };
}

export function bladePose(step: number, p: number, start: number, end: number, v4: boolean,
  readyAngle: number, heavy: boolean): Pose {
  const reverse = step === 2;
  const final = step === 3;
  const wind = reverse ? 80 : final ? -116 : -80;
  const peak = (reverse ? -1 : 1) * ((final ? 90 : 68) + 16);
  // The source blade points up at 45 degrees. Face the edge forward at
  // contact even on a short swing, then carry it beyond the target.
  const windEnd = start * 0.43;
  const contactAngle = reverse ? 48 : 18;
  const peakAt = end + 0.09;
  const angle = p < windEnd ? readyAngle + (wind - readyAngle) * ease(p / windEnd)
    : p < start ? wind + (contactAngle - wind) * ease((p - windEnd) / (start - windEnd))
    : p < peakAt ? contactAngle + (peak - contactAngle) * ease((p - start) / (peakAt - start))
    : peak + (readyAngle - peak) * ease((p - peakAt) / (1 - peakAt));
  let frame: number;
  if (p < start) {
    frame = reverse ? 23 : final && p < 0.1 ? 19 : v4 && p >= windEnd ? 98 : 22;
  } else if (p < end) {
    frame = (p < (start + end) / 2) !== reverse ? 46 : 23;
  } else if (p < 0.88) {
    frame = final ? 45 : v4 ? (reverse ? 98 : 80) : 49;
  } else {
    frame = heavy ? 57 : 56;
  }
  const x = drive(p, (start + end) / 2, end, final ? 10 : 6)
    - Math.round(5 * Math.sin(Math.PI * clamp(p / start)));
  return { frame, x, wrist: angle };
}

export function airPose(p: number, start: number, end: number, z: number, vz: number,
  armed: boolean, v4: boolean): Pose {
  const landing = vz < 0 && z < 16;
  const u = (p - start) / (end - start);
  const frame = landing && u > 1 ? 12
    : u < 0 ? (armed ? 22 : v4 ? 72 : 33)
    : u <= 0.8 ? (armed ? 23 : 13)
    : u <= 1 ? (armed ? 46 : v4 ? 73 : 13)
    : vz > -100 ? 33 : v4 ? 71 : 12;
  return { frame, x: drive(p, start, end - 0.12, 3) };
}

export function throwPose(lift: number, p: number, v4: boolean, mode: 'back' | 'forward' = 'back'): Pose {
  if (mode === 'forward') {
    const frame = lift < 0.34 ? (v4 ? 89 : 16)
      : lift < 0.78 ? (v4 ? 19 : 16)
      : lift < 1 ? (v4 ? 91 : 26)
      : p < 0.68 ? 20 : p < 0.85 ? 54 : 45;
    return { frame, x: drive(p, 0.44, 0.64, 6) };
  }
  const frame = lift < 0.34 ? (v4 ? 89 : 16)
    : lift < 1 ? (v4 ? 91 : 26)
    : p < 0.65 ? 26 : p < 0.82 ? 54 : 45;
  return { frame, x: drive(p, 0.46, 0.52, 4) };
}

export function tumbleFrame(progress: number): number {
  const t = clamp(progress);
  return 30 + Math.min(3, Math.floor(t * 4));
}

export function fallPose(hero: boolean, z: number, vz: number, bounced: boolean,
  remainingMs: number): Pose {
  const flat = hero ? 27 : 7;
  if (z > 0 && !bounced) {
    const frame = hero ? (vz > 60 ? 78 : 79) : 23;
    return { frame, x: 0, tilt: Math.round((ease((110 - vz) / 300) - 0.5) * 12) };
  }
  const rise = 155;
  if (z <= 0 && remainingMs < rise) {
    const low = remainingMs > rise * 0.42;
    return { frame: hero ? (low ? 14 : 32) : (low ? 26 : 2), x: 0, tilt: 0 };
  }
  return { frame: flat, x: 0, tilt: 0 };
}

export function enemyStride(phase: number, dx: number, dy: number, stride: number, seq: readonly number[]): { phase: number; frame: number } {
  const distance = Math.hypot(dx, dy * 1.35) * (dx < 0 && Math.abs(dx) > Math.abs(dy) ? -1 : 1);
  phase = advanceStride(phase, distance, stride);
  const index = Math.floor(phase * seq.length);
  return { phase, frame: seq[index] };
}

// Countdown thresholds match the melee/cast callbacks, including Baki's shorter recovery.
export function enemyStrike(seq: readonly number[], remaining: number, duration: number,
  threshold: number): Pose {
  const contact = seq.length === 6 ? 3 : 1;
  const before = remaining >= threshold;
  const t = clamp((duration - remaining) / (duration - threshold));
  const u = clamp(1 - remaining / threshold);
  const hold = 0.32;
  const index = before ? Math.min(contact - 1, Math.floor(t * contact))
    : contact + Math.ceil(clamp((u - hold) / (1 - hold)) * (seq.length - contact - 1));
  const x = 3 * (before ? ease(t) : 1 - ease((u - hold) / (1 - hold)));
  return { frame: seq[index], x: Math.round(x) };
}

// Frame 41: opaque-pixel centroid relative to the foot anchor, followed by
// floor support distances at 15-degree intervals from -120 to +120 degrees.
// Using the silhouette avoids rotating a 120px cell around its bottom edge.
const TUCK = {
  danny: [-1, -18, 19, 24, 27, 28, 28, 26, 22, 20, 18, 18, 20, 22, 23, 24, 24, 23, 21],
  brian: [0, -39, 32, 32, 29, 25, 25, 26, 27, 26, 24, 21, 20, 23, 26, 27, 28, 28, 26],
  arin: [-2, -38, 24, 22, 22, 23, 24, 23, 23, 23, 23, 25, 25, 24, 25, 25, 24, 22, 23],
  jimothy: [0, -29, 31, 30, 30, 30, 30, 29, 29, 29, 29, 30, 30, 30, 30, 30, 29, 29, 30]
};

export function shoulderRoll(p: number, hero: keyof typeof TUCK): Pose {
  const start = 0.24;
  const end = 0.61;
  if (p < start) {
    const reach = p > start * 0.52;
    return { frame: reach ? 14 : 40, x: hero === 'brian' && !reach ? -4 : 0, tilt: 0 };
  }
  if (p >= end) {
    const u = (p - end) / (1 - end);
    return { frame: u < 0.28 ? (hero === 'danny' || hero === 'jimothy' ? 69 : 14) : u < 0.71 ? 42 : 43, x: 0, tilt: 0 };
  }
  const u = (p - start) / (end - start);
  const tilt = 154 * (0.65 * u + 0.35 * ease(u) - 0.5);
  const profile = TUCK[hero];
  const [cx, cy] = profile;
  const k = 10 + tilt / 15;
  const i = Math.floor(k);
  const radius = profile[i] + (profile[i + 1] - profile[i]) * (k - i);
  const sin = Math.sin(tilt * Math.PI / 180);
  const cos = Math.cos(tilt * Math.PI / 180);
  return {
    frame: 41, tilt,
    x: Math.round(cy * sin - cx * cos),
    y: Math.round(-radius - cx * sin - cy * cos)
  };
}

// The airborne poses on the three sheets have different amounts of blank
// space below the boots. Follow the torso in flight and release at touchdown.
// Jimothy's sheet is drawn with the torso at one height, so he needs none.
const AIR_CENTERS: Record<string, Record<number, number>> = {
  danny: { 32: 40, 11: 45, 70: 44, 33: 41, 71: 45, 12: 47, 72: 33, 13: 27, 73: 38 },
  brian: { 32: 39, 11: 57, 33: 54, 12: 56, 13: 39 },
  arin: { 32: 38, 11: 55, 33: 53, 12: 54, 13: 41 }
};

export function airShift(hero: string, frame: number, z: number): number {
  const center = AIR_CENTERS[hero]?.[frame];
  if (!center) return 0;
  const target = hero === 'danny' ? 43 : 47;
  return Math.round((center - target) * ease(z / 18) * 0.68);
}

/** Jimothy's super: he rolls to one side of the screen, to the other and home again. */
export const SUPER_ROLL = { start: 0.14, end: 0.9 } as const;

export function superRoll(p: number, x: number, facing: 1 | -1, minX: number, maxX: number): { x: number; frame: number } | undefined {
  if (p < SUPER_ROLL.start || p >= SUPER_ROLL.end) return;
  const ends = facing === 1 ? [maxX, minX] : [minX, maxX];
  const stops = [x, ends[0], ends[1], x];
  const total = Math.abs(stops[1] - x) + Math.abs(stops[2] - stops[1]) + Math.abs(x - stops[2]);
  let left = total * (p - SUPER_ROLL.start) / (SUPER_ROLL.end - SUPER_ROLL.start);
  const rolled = left;
  for (let i = 0; i < 3; i++) {
    const leg = stops[i + 1] - stops[i];
    if (left <= Math.abs(leg)) {
      const turn = Math.floor(rolled / 34) % 3;
      return { x: stops[i] + Math.sign(leg) * left, frame: [86, 21, 87][leg * facing >= 0 ? turn : 2 - turn] };
    }
    left -= Math.abs(leg);
  }
  return { x, frame: 86 };
}

export function compactStrike(remaining: number, duration: number, threshold: number,
  boss: boolean, second: boolean, ready = boss ? 14 : 2): Pose {
  const dur = Math.max(1, duration);
  const t = clamp(1 - remaining / dur);
  const contact = 1 - threshold / dur;
  const release = contact + 0.18;
  const frame = remaining >= threshold ? ready
    : t < release ? (second ? 5 : 4) : t < 0.92 ? ready : 0;
  const x = drive(t, contact, release, 4) - Math.round(3 * Math.sin(clamp(t / contact) * Math.PI));
  return { frame, x };
}
