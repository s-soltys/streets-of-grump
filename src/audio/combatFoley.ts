import type { SfxName } from './sfx';

export type FoleyGroup = 'bodyFoley' | 'steelFoley' | 'floorFoley';

export const FOLEY_GROUP: Partial<Record<SfxName, FoleyGroup>> = {
  hit_light: 'bodyFoley', hit_heavy: 'bodyFoley', punch_light: 'bodyFoley', punch_heavy: 'bodyFoley',
  weapon_hit_blade: 'steelFoley', weapon_hit_metal: 'steelFoley',
  dodge_roll: 'floorFoley', land_thud: 'floorFoley'
};

export const FOLEY_RATE = 24000;
const samples = new Map<string, Float32Array>();
const buffers = new WeakMap<AudioContext, Map<string, AudioBuffer>>();

// Render each short mono clip once. A seeded noise source keeps Studio A/B
// comparisons repeatable and avoids consuming simulation randomness.
export function foleySamples(name: SfxName, mode: string): Float32Array {
  const key = name + ':' + mode;
  const cached = samples.get(key);
  if (cached) return cached;
  const out = new Float32Array(FOLEY_RATE * 0.4);
  let seed = 37594;
  const noise = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  };

  // Difference of two low passes, with a controllable attack for fabric.
  function texture(delay: number, attack: number, decay: number, low: number, high: number, gain: number) {
    let a = 0, b = 0;
    const slow = 1 - Math.exp(-2 * Math.PI * low / FOLEY_RATE);
    const fast = 1 - Math.exp(-2 * Math.PI * high / FOLEY_RATE);
    for (let i = Math.round(delay * FOLEY_RATE); i < out.length; i++) {
      const t = Math.max(0, i / FOLEY_RATE - delay);
      const n = noise();
      a += fast * (n - a);
      b += slow * (n - b);
      out[i] += (a - b) * gain * Math.min(1, t / attack) * Math.exp(-t / decay);
    }
  }

  // A damped resonator with a brief initial pitch drop for soft materials.
  function ring(delay: number, hz: number, decay: number, gain: number, drop = 0) {
    for (let i = Math.round(delay * FOLEY_RATE); i < out.length; i++) {
      const t = Math.max(0, i / FOLEY_RATE - delay);
      const cycles = hz * t + drop * 0.012 * (1 - Math.exp(-t / 0.012));
      out[i] += gain * Math.sin(2 * Math.PI * cycles) * Math.exp(-t / decay) * Math.min(1, t / 0.001);
    }
  }

  if (name === 'punch_light' || name === 'punch_heavy') {
    const heavy = name === 'punch_heavy';
    texture(0, heavy ? 0.028 : 0.013, heavy ? 0.04 : 0.022, 240, 1450, mode === 'cinema' ? 0.9 : 0.68);
    texture(0.009, 0.008, 0.014, 1400, 4800, heavy ? 0.21 : 0.14);
  } else if (name === 'hit_light' || name === 'hit_heavy') {
    const heavy = name === 'hit_heavy';
    const big = mode === 'cinema';
    texture(0, 0.0007, 0.009, 950, 6800, heavy ? 0.79 : 0.62);
    texture(0.003, 0.001, 0.021, 160, 1450, 0.86);
    ring(0.002, heavy ? 82 : 123, big ? 0.055 : 0.033, heavy ? 0.53 : 0.36, heavy ? 102 : 85);
    ring(0, 318, 0.011, 0.17, 74);
    if (big) texture(0.023, 0.001, 0.023, 510, 4200, 0.39);
  } else if (name === 'weapon_hit_blade' || name === 'weapon_hit_metal') {
    const blade = name === 'weapon_hit_blade';
    const long = mode === 'ringing';
    texture(0, 0.001, blade ? 0.031 : 0.014, blade ? 1700 : 510, 7400, 0.63);
    ring(0.002, blade ? 126 : 83, 0.031, 0.37, 112);
    const fundamental = blade ? 1430 : 426;
    for (const [i, ratio] of [1, 1.57, 2.67, 3.14].entries()) {
      ring(0.001, fundamental * ratio, (long ? 0.104 : 0.042) / (1 + i * 0.5),
        (long ? 0.18 : 0.14) / (1 + i));
    }
  } else {
    const gritty = mode === 'grit';
    const roll = name === 'dodge_roll';
    if (roll) {
      texture(0, 0.025, 0.061, 250, 1750, 0.66);
      ring(0.065, 105, 0.026, 0.23, 80);
      texture(0.071, 0.002, 0.025, 190, 1320, 0.48);
    }
    const heel = roll ? 0.19 : 0;
    ring(heel, 79, 0.035, roll ? 0.2 : 0.37, 92);
    texture(heel, 0.001, 0.022, 110, 1250, 0.8);
    texture(heel + 0.013, 0.006, 0.032, 1300, 4900, gritty ? 0.45 : 0.18);
    if (gritty) {
      for (let i = 0; i < 7; i++) texture(heel + 0.012 * i, 0.0005, 0.004, 2300, 8100, 0.18);
    }
  }
  for (let i = 0; i < out.length; i++) {
    out[i] = Math.tanh(out[i]) * Math.min(1, (out.length - 1 - i) / 480);
  }
  samples.set(key, out);
  return out;
}

export function playFoley(ctx: AudioContext, dest: AudioNode, name: SfxName, mode: string, rate: number, t: number): void {
  let cache = buffers.get(ctx);
  if (!cache) buffers.set(ctx, cache = new Map());
  const key = name + ':' + mode;
  let clip = cache.get(key);
  if (!clip) {
    const pcm = foleySamples(name, mode);
    clip = ctx.createBuffer(1, pcm.length, FOLEY_RATE);
    clip.getChannelData(0).set(pcm);
    cache.set(key, clip);
  }
  const src = ctx.createBufferSource();
  src.buffer = clip;
  src.playbackRate.value = rate;
  src.connect(dest);
  src.onended = () => src.disconnect();
  src.start(t);
}
