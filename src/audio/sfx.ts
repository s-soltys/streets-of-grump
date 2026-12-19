import { hzOf } from './tracks';

/**
 * Streets of Grump — Dual-Mode (Modern-Retro Hybrid / Classic 16-Bit) Arcade SFX Engine.
 * Zero external samples, zero-click anti-pop envelopes, anti-stacking rate guard,
 * and subtle organic pitch micro-variation in Modern mode.
 */

export type SfxName =
  | 'punch_light'
  | 'punch_heavy'
  | 'hit_light'
  | 'hit_heavy'
  | 'whoosh'
  | 'jump'
  | 'special'
  | 'swap'
  | 'crate_break'
  | 'pickup_food'
  | 'pickup_score'
  | 'pickup_weapon'
  | 'go_chime'
  | 'ko_groan'
  | 'menu_move'
  | 'menu_select'
  | 'boss_alert'
  | 'score_tick'
  | 'bike_rev'
  | 'explosion'
  | 'seagull'
  | 'sword_slash'
  | 'block_clang'
  | 'combo_cheer'
  | 'boss_transform'
  | 'corvid_caw'
  | 'corvid_awaken'
  | 'weapon_swing_blunt'
  | 'weapon_cleave'
  | 'weapon_hit_metal'
  | 'weapon_hit_blade'
  | 'weapon_break'
  | 'prop_glass_smash';

export interface SfxCatalogItem {
  id: SfxName;
  label: string;
  category: string;
}

export const SFX_CATALOG: SfxCatalogItem[] = [
  { id: 'punch_light', label: 'Light Punch', category: 'Combat' },
  { id: 'punch_heavy', label: 'Heavy Punch', category: 'Combat' },
  { id: 'hit_light', label: 'Light Hit', category: 'Combat' },
  { id: 'hit_heavy', label: 'Heavy Hit', category: 'Combat' },
  { id: 'whoosh', label: 'Air Whoosh', category: 'Combat' },
  { id: 'sword_slash', label: 'Sword Slash', category: 'Weapons' },
  { id: 'weapon_swing_blunt', label: 'Blunt Swing', category: 'Weapons' },
  { id: 'weapon_cleave', label: 'Heavy Cleave', category: 'Weapons' },
  { id: 'weapon_hit_metal', label: 'Metal Impact', category: 'Weapons' },
  { id: 'weapon_hit_blade', label: 'Blade Impact', category: 'Weapons' },
  { id: 'weapon_break', label: 'Weapon Break', category: 'Weapons' },
  { id: 'block_clang', label: 'Shield Block', category: 'Combat' },
  { id: 'jump', label: 'Jump', category: 'Combat' },
  { id: 'special', label: 'Special Attack', category: 'Combat' },
  { id: 'swap', label: 'Hero Swap', category: 'Combat' },
  { id: 'combo_cheer', label: 'Combo Cheer', category: 'Combat' },
  { id: 'ko_groan', label: 'KO Groan', category: 'Combat' },
  { id: 'crate_break', label: 'Crate Smash', category: 'World' },
  { id: 'prop_glass_smash', label: 'Glass/Crystal Smash', category: 'World' },
  { id: 'explosion', label: 'Barrel Boom', category: 'World' },
  { id: 'bike_rev', label: 'Biker Rev', category: 'World' },
  { id: 'seagull', label: 'Seagull Yoink', category: 'World' },
  { id: 'pickup_food', label: 'Food Heal', category: 'Pickups' },
  { id: 'pickup_score', label: 'Score Item', category: 'Pickups' },
  { id: 'pickup_weapon', label: 'Weapon Equip', category: 'Pickups' },
  { id: 'go_chime', label: 'GO! Arrow', category: 'UI & Story' },
  { id: 'menu_move', label: 'Menu Move', category: 'UI & Story' },
  { id: 'menu_select', label: 'Menu Select', category: 'UI & Story' },
  { id: 'score_tick', label: 'Typewriter Tick', category: 'UI & Story' },
  { id: 'boss_alert', label: 'Boss Alert', category: 'Bosses & Story' },
  { id: 'boss_transform', label: 'Boss Transform', category: 'Bosses & Story' },
  { id: 'corvid_caw', label: 'Corvid Caw', category: 'Bosses & Story' },
  { id: 'corvid_awaken', label: 'Corvid Awaken', category: 'Bosses & Story' }
];

export interface SfxContext {
  ctx: AudioContext;
  noiseBuffer: AudioBuffer;
  dryDest: AudioNode;
  verbDest: AudioNode | null;
  modern: boolean;
}

const COMBAT_PITCH_VARIED = new Set<SfxName>([
  'punch_light',
  'punch_heavy',
  'hit_light',
  'hit_heavy',
  'whoosh',
  'sword_slash',
  'weapon_swing_blunt',
  'weapon_cleave',
  'weapon_hit_metal',
  'weapon_hit_blade',
  'crate_break',
  'prop_glass_smash'
]);

const lastTriggerMs = new Map<SfxName, number>();

const clampFreq = (f: number): number => Math.max(24, Math.min(18000, f));

function routeOut(sc: SfxContext, node: AudioNode, verbAmt = 0): void {
  node.connect(sc.dryDest);
  if (sc.modern && sc.verbDest && verbAmt > 0.005) {
    const send = sc.ctx.createGain();
    send.gain.value = verbAmt;
    node.connect(send);
    send.connect(sc.verbDest);
  }
}

function playToneSweep(
  sc: SfxContext,
  f0: number,
  f1: number,
  dur: number,
  type: OscillatorType,
  peak: number,
  startTime: number,
  verbAmt = 0,
  lpfHz?: number
): void {
  const { ctx } = sc;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(clampFreq(f0), startTime);
  osc.frequency.exponentialRampToValueAtTime(clampFreq(f1), startTime + Math.max(0.005, dur));

  const atk = Math.min(0.004, dur * 0.25);
  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(peak, startTime + atk);
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

  if (lpfHz !== undefined) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(clampFreq(lpfHz), startTime);
    osc.connect(filter);
    filter.connect(env);
  } else {
    osc.connect(env);
  }
  routeOut(sc, env, verbAmt);

  osc.start(startTime);
  osc.stop(startTime + dur + 0.025);
}

function playNoiseSweep(
  sc: SfxContext,
  f0: number,
  f1: number,
  dur: number,
  filterType: BiquadFilterType,
  peak: number,
  startTime: number,
  q = 1.2,
  verbAmt = 0
): void {
  const { ctx, noiseBuffer } = sc;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(clampFreq(f0), startTime);
  filter.frequency.exponentialRampToValueAtTime(clampFreq(f1), startTime + Math.max(0.005, dur));
  filter.Q.value = q;

  const env = ctx.createGain();
  const atk = Math.min(0.003, dur * 0.2);
  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(peak, startTime + atk);
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

  src.connect(filter);
  filter.connect(env);
  routeOut(sc, env, verbAmt);

  src.start(startTime);
  src.stop(startTime + dur + 0.025);
}

function playFmVoice(
  sc: SfxContext,
  freq: number,
  dur: number,
  carrierType: OscillatorType,
  modRatio: number,
  modDepth: number,
  peak: number,
  startTime: number,
  endFreq?: number,
  verbAmt = 0
): void {
  const { ctx } = sc;
  const carrier = ctx.createOscillator();
  const mod = ctx.createOscillator();
  const modGain = ctx.createGain();
  const env = ctx.createGain();

  const fStart = clampFreq(freq);
  const fEnd = endFreq !== undefined ? clampFreq(endFreq) : fStart;

  carrier.type = carrierType;
  carrier.frequency.setValueAtTime(fStart, startTime);
  if (endFreq !== undefined) {
    carrier.frequency.exponentialRampToValueAtTime(fEnd, startTime + dur);
  }

  mod.type = 'sine';
  mod.frequency.setValueAtTime(clampFreq(fStart * modRatio), startTime);
  if (endFreq !== undefined) {
    mod.frequency.exponentialRampToValueAtTime(clampFreq(fEnd * modRatio), startTime + dur);
  }
  modGain.gain.setValueAtTime(Math.max(1, modDepth), startTime);
  modGain.gain.exponentialRampToValueAtTime(1, startTime + dur);

  const atk = Math.min(0.005, dur * 0.25);
  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(peak, startTime + atk);
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

  mod.connect(modGain);
  modGain.connect(carrier.frequency);
  carrier.connect(env);
  routeOut(sc, env, verbAmt);

  carrier.start(startTime);
  mod.start(startTime);
  carrier.stop(startTime + dur + 0.025);
  mod.stop(startTime + dur + 0.025);
}

function playSubImpact(sc: SfxContext, f0: number, f1: number, dur: number, peak: number, t: number, verbAmt = 0): void {
  playToneSweep(sc, f0, f1, dur, 'sine', peak, t, verbAmt);
}

export function triggerSfx(name: SfxName, sc: SfxContext): void {
  const nowMs = performance.now();
  const minCooldown = name === 'score_tick' ? 30 : 25;
  const prevMs = lastTriggerMs.get(name) ?? 0;
  if (nowMs - prevMs < minCooldown) return;
  lastTriggerMs.set(name, nowMs);

  const t = sc.ctx.currentTime;
  const m = sc.modern;
  const p = m && COMBAT_PITCH_VARIED.has(name) ? 0.96 + Math.random() * 0.08 : 1.0;

  switch (name) {
    case 'punch_light':
      if (m) {
        // Fast crisp cloth/air jab whip + subtle tight low snap
        playNoiseSweep(sc, 2100 * p, 680 * p, 0.058, 'bandpass', 0.22, t, 1.8, 0.06);
        playToneSweep(sc, 230 * p, 88 * p, 0.052, 'sine', 0.16, t);
      } else {
        playNoiseSweep(sc, 6800, 5200, 0.065, 'highpass', 0.18, t, 0.8);
        playToneSweep(sc, 280, 95, 0.07, 'triangle', 0.14, t);
      }
      break;

    case 'whoosh':
      if (m) {
        // Fuller sweeping air arc for jump kicks, kunai throws, grapple throws
        playNoiseSweep(sc, 1450 * p, 340 * p, 0.115, 'bandpass', 0.28, t, 1.4, 0.12);
        playNoiseSweep(sc, 4200 * p, 1200 * p, 0.08, 'highpass', 0.11, t, 0.8, 0.08);
        playToneSweep(sc, 320 * p, 110 * p, 0.085, 'triangle', 0.12, t);
      } else {
        playNoiseSweep(sc, 6400, 3200, 0.075, 'highpass', 0.2, t, 0.9);
        playToneSweep(sc, 260, 90, 0.075, 'triangle', 0.15, t);
      }
      break;

    case 'punch_heavy':
      if (m) {
        // Deep chesty heavy haymaker air cleave
        playNoiseSweep(sc, 1150 * p, 240 * p, 0.14, 'bandpass', 0.34, t, 1.3, 0.12);
        playSubImpact(sc, 185 * p, 46 * p, 0.125, 0.26, t);
        playToneSweep(sc, 260 * p, 68 * p, 0.11, 'triangle', 0.14, t);
      } else {
        playNoiseSweep(sc, 6000, 2600, 0.11, 'highpass', 0.28, t, 0.9);
        playToneSweep(sc, 200, 52, 0.14, 'sawtooth', 0.22, t);
      }
      break;

    case 'hit_light':
      if (m) {
        // Tight martial-arts smack: sub thump + crisp skin/leather crack + micro air
        playSubImpact(sc, 148 * p, 52 * p, 0.068, 0.38, t);
        playNoiseSweep(sc, 2700 * p, 900 * p, 0.052, 'bandpass', 0.36, t, 1.1, 0.14);
        playToneSweep(sc, 380 * p, 115 * p, 0.045, 'triangle', 0.22, t);
      } else {
        playNoiseSweep(sc, 1950, 1400, 0.095, 'bandpass', 0.34, t, 0.9);
        playToneSweep(sc, 340, 88, 0.08, 'square', 0.22, t);
      }
      break;

    case 'hit_heavy':
      if (m) {
        // Earth-shaking SoR4 heavy blow: booming sub + bone crack + chest slam + room bloom!
        playSubImpact(sc, 165 * p, 34 * p, 0.16, 0.58, t, 0.10);
        playNoiseSweep(sc, 2200 * p, 420 * p, 0.125, 'bandpass', 0.44, t, 0.9, 0.24);
        playNoiseSweep(sc, 5200 * p, 1800 * p, 0.045, 'highpass', 0.2, t, 0.8, 0.16);
        playToneSweep(sc, 240 * p, 58 * p, 0.13, 'sawtooth', 0.22, t, 0.14, 980);
      } else {
        playSubImpact(sc, 168, 42, 0.13, 0.52, t);
        playNoiseSweep(sc, 1950, 1100, 0.115, 'bandpass', 0.4, t, 0.9);
        playToneSweep(sc, 210, 48, 0.16, 'sawtooth', 0.28, t);
      }
      break;

    case 'sword_slash':
      if (m) {
        // Razor metallic blade arc through air with stereo sheen
        playNoiseSweep(sc, 6800 * p, 1500 * p, 0.145, 'bandpass', 0.32, t, 2.2, 0.24);
        playFmVoice(sc, 1680 * p, 0.13, 'triangle', 2.76, 860, 0.2, t, 560 * p, 0.26);
        playToneSweep(sc, 520 * p, 180 * p, 0.085, 'sine', 0.12, t);
      } else {
        playNoiseSweep(sc, 5800, 1400, 0.13, 'bandpass', 0.3, t, 2.4);
        playFmVoice(sc, 1480, 0.11, 'triangle', 2.76, 820, 0.18, t, 460);
      }
      break;

    case 'weapon_swing_blunt':
      if (m) {
        // Pipe / traffic cone / baton shaft swing whoosh + hollow air whistle
        playNoiseSweep(sc, 1100 * p, 290 * p, 0.125, 'bandpass', 0.32, t, 1.8, 0.12);
        playToneSweep(sc, 420 * p, 145 * p, 0.105, 'triangle', 0.18, t, 0.08);
        playSubImpact(sc, 130 * p, 54 * p, 0.08, 0.16, t);
      } else {
        playNoiseSweep(sc, 1400, 420, 0.11, 'bandpass', 0.28, t, 1.6);
        playToneSweep(sc, 260, 88, 0.11, 'triangle', 0.2, t);
      }
      break;

    case 'weapon_cleave':
      if (m) {
        // Heavy 3rd-hit weapon finisher / Weapon Blitz / Buster Blade sweeping cleave!
        playNoiseSweep(sc, 2600 * p, 260 * p, 0.19, 'bandpass', 0.38, t, 1.4, 0.26);
        playFmVoice(sc, 880 * p, 0.17, 'sawtooth', 2.0, 520, 0.22, t, 190 * p, 0.24);
        playSubImpact(sc, 170 * p, 40 * p, 0.16, 0.34, t, 0.1);
      } else {
        playNoiseSweep(sc, 3200, 420, 0.16, 'bandpass', 0.34, t, 1.4);
        playToneSweep(sc, 320, 62, 0.18, 'sawtooth', 0.28, t);
      }
      break;

    case 'weapon_hit_metal':
      if (m) {
        // Resonant steel pipe / baton / cone whack + meaty sub thump!
        playSubImpact(sc, 160 * p, 38 * p, 0.14, 0.52, t, 0.1);
        playFmVoice(sc, 640 * p, 0.16, 'triangle', 2.41, 680, 0.28, t, 460 * p, 0.24);
        playFmVoice(sc, 1320 * p, 0.12, 'sine', 3.12, 420, 0.16, t, 980 * p, 0.22);
        playNoiseSweep(sc, 2600 * p, 700 * p, 0.075, 'bandpass', 0.34, t, 1.3, 0.16);
      } else {
        playSubImpact(sc, 165, 44, 0.12, 0.48, t);
        playFmVoice(sc, 720, 0.14, 'triangle', 2.5, 620, 0.26, t, 500);
        playNoiseSweep(sc, 2200, 900, 0.08, 'bandpass', 0.3, t, 1.2);
      }
      break;

    case 'weapon_hit_blade':
      if (m) {
        // Crisp slicing blade/kunai impact cut + shimmering steel ring + punch!
        playSubImpact(sc, 150 * p, 44 * p, 0.11, 0.42, t, 0.08);
        playNoiseSweep(sc, 6200 * p, 1200 * p, 0.11, 'bandpass', 0.38, t, 1.6, 0.24);
        playFmVoice(sc, 1940 * p, 0.15, 'triangle', 2.76, 1100, 0.24, t, 820 * p, 0.28);
        playToneSweep(sc, 420 * p, 120 * p, 0.075, 'sawtooth', 0.16, t, 0.08, 1200);
      } else {
        playNoiseSweep(sc, 5600, 1200, 0.11, 'bandpass', 0.36, t, 1.8);
        playFmVoice(sc, 1620, 0.12, 'triangle', 2.76, 900, 0.24, t, 640);
        playSubImpact(sc, 160, 48, 0.1, 0.36, t);
      }
      break;

    case 'weapon_break':
      if (m) {
        // Dramatic durability snap + falling metallic/wood clatter!
        playNoiseSweep(sc, 3800, 620, 0.14, 'bandpass', 0.4, t, 1.2, 0.22);
        playFmVoice(sc, 920, 0.14, 'sawtooth', 2.3, 640, 0.24, t, 260, 0.2);
        playFmVoice(sc, 1340, 0.12, 'triangle', 3.1, 520, 0.16, t + 0.06, 780, 0.22);
        playFmVoice(sc, 760, 0.11, 'triangle', 2.7, 360, 0.14, t + 0.125, 420, 0.2);
      } else {
        playNoiseSweep(sc, 2800, 520, 0.15, 'bandpass', 0.38, t, 1.3);
        playToneSweep(sc, 680, 140, 0.16, 'square', 0.22, t);
        playToneSweep(sc, 420, 120, 0.1, 'triangle', 0.18, t + 0.08);
      }
      break;

    case 'prop_glass_smash':
      if (m) {
        // Sparkling multi-shard glass/ceramic/crystal shatter (phone booth, Sterni crate, clay pot, crystal!)
        playNoiseSweep(sc, 7200 * p, 2200 * p, 0.16, 'highpass', 0.36, t, 0.8, 0.30);
        playSubImpact(sc, 150 * p, 48 * p, 0.085, 0.3, t);
        const shards = [2480, 3620, 4480, 3120, 5140];
        shards.forEach((hz, idx) => {
          const st = t + idx * 0.026;
          playFmVoice(sc, hz * p, 0.095, 'sine', 2.76, hz * 0.55, 0.14 - idx * 0.018, st, hz * 0.82 * p, 0.28);
        });
      } else {
        playNoiseSweep(sc, 6200, 1800, 0.16, 'highpass', 0.36, t, 0.9);
        playFmVoice(sc, 2600, 0.09, 'triangle', 2.8, 900, 0.16, t, 1400);
        playFmVoice(sc, 3400, 0.1, 'triangle', 3.1, 800, 0.14, t + 0.04, 1900);
      }
      break;

    case 'jump':
      if (m) {
        // Sleek airy upward spring
        playToneSweep(sc, 195, 520, 0.115, 'triangle', 0.2, t, 0.10, 2800);
        playNoiseSweep(sc, 900, 2600, 0.07, 'bandpass', 0.1, t, 1.5, 0.08);
      } else {
        playToneSweep(sc, 180, 440, 0.11, 'square', 0.16, t);
      }
      break;

    case 'special':
      if (m) {
        // Epic energy burst: sub drop + resonant FM surge + stereo hall shimmer!
        playSubImpact(sc, 160, 38, 0.28, 0.42, t, 0.18);
        playFmVoice(sc, 240, 0.34, 'sawtooth', 2.5, 520, 0.28, t, 540, 0.32);
        playFmVoice(sc, 660, 0.28, 'triangle', 2.0, 360, 0.18, t + 0.03, 180, 0.28);
        playNoiseSweep(sc, 650, 3800, 0.24, 'bandpass', 0.24, t, 1.6, 0.26);
      } else {
        playFmVoice(sc, 220, 0.28, 'sawtooth', 2.5, 420, 0.28, t);
        playToneSweep(sc, 660, 140, 0.26, 'square', 0.2, t + 0.04);
      }
      break;

    case 'swap':
      if (m) {
        // Glossy stylish hero tag-in chord whoosh
        playNoiseSweep(sc, 1200, 4200, 0.1, 'bandpass', 0.14, t, 1.8, 0.18);
        playFmVoice(sc, 440, 0.11, 'triangle', 2.0, 220, 0.18, t, 660, 0.22);
        playFmVoice(sc, 660, 0.16, 'triangle', 2.0, 260, 0.2, t + 0.055, 990, 0.28);
      } else {
        playToneSweep(sc, 320, 880, 0.09, 'square', 0.18, t);
        playToneSweep(sc, 540, 1120, 0.12, 'triangle', 0.18, t + 0.06);
      }
      break;

    case 'crate_break':
      if (m) {
        // Multi-layered wood/barrel smash + 3 staggered wooden debris knocks!
        playSubImpact(sc, 165 * p, 40 * p, 0.15, 0.46, t, 0.14);
        playNoiseSweep(sc, 1950 * p, 340 * p, 0.15, 'bandpass', 0.44, t, 0.9, 0.24);
        playToneSweep(sc, 260 * p, 82 * p, 0.1, 'triangle', 0.24, t, 0.14);
        // Staggered splinter debris clatter
        playNoiseSweep(sc, 1400 * p, 520 * p, 0.055, 'bandpass', 0.22, t + 0.042, 2.2, 0.18);
        playToneSweep(sc, 340 * p, 150 * p, 0.048, 'triangle', 0.14, t + 0.045, 0.15);
        playNoiseSweep(sc, 1100 * p, 420 * p, 0.05, 'bandpass', 0.16, t + 0.092, 2.4, 0.16);
      } else {
        playNoiseSweep(sc, 1950, 900, 0.12, 'bandpass', 0.48, t, 0.85);
        playToneSweep(sc, 170, 44, 0.18, 'square', 0.24, t);
      }
      break;

    case 'pickup_food':
      if (m) {
        // Warm glossy ascending heal triad sparkle
        ['C5', 'E5', 'G5', 'C6'].forEach((n, idx) => {
          const hz = hzOf(n);
          playFmVoice(sc, hz, 0.18, 'triangle', 2.0, hz * 0.6, 0.16, t + idx * 0.045, undefined, 0.26);
        });
      } else {
        playToneSweep(sc, 440, 660, 0.08, 'square', 0.18, t);
        playToneSweep(sc, 660, 990, 0.14, 'square', 0.18, t + 0.07);
      }
      break;

    case 'pickup_score':
      if (m) {
        // Shimmering modern arcade score chime
        playFmVoice(sc, 880, 0.11, 'sine', 3.0, 420, 0.16, t, undefined, 0.24);
        playFmVoice(sc, 1318.5, 0.17, 'triangle', 2.0, 380, 0.18, t + 0.055, undefined, 0.30);
      } else {
        playToneSweep(sc, 740, 1100, 0.07, 'square', 0.15, t);
        playToneSweep(sc, 1100, 1480, 0.11, 'triangle', 0.16, t + 0.06);
      }
      break;

    case 'pickup_weapon':
      if (m) {
        // Crisp metallic lock-and-load equip clack + gleam
        playFmVoice(sc, 420, 0.09, 'triangle', 2.4, 340, 0.22, t, 760, 0.16);
        playFmVoice(sc, 1280, 0.13, 'sine', 2.76, 480, 0.16, t + 0.04, 1520, 0.24);
        playNoiseSweep(sc, 4800, 2400, 0.045, 'highpass', 0.16, t + 0.02, 1.0, 0.12);
      } else {
        playToneSweep(sc, 300, 520, 0.08, 'sawtooth', 0.18, t);
        playNoiseSweep(sc, 6800, 4200, 0.06, 'highpass', 0.16, t + 0.03, 0.9);
      }
      break;

    case 'go_chime':
      if (m) {
        // Bright iconic stereo-shimmering GO! bell
        playFmVoice(sc, 880, 0.12, 'triangle', 2.0, 420, 0.18, t, undefined, 0.28);
        playFmVoice(sc, 1174.66, 0.22, 'triangle', 2.0, 520, 0.2, t + 0.085, undefined, 0.34);
      } else {
        playToneSweep(sc, 880, 880, 0.07, 'square', 0.18, t);
        playToneSweep(sc, 1174, 1174, 0.14, 'square', 0.18, t + 0.09);
      }
      break;

    case 'ko_groan':
      if (m) {
        // Dramatic arcade KO body drop + dark vocal-ish filtered fall
        playFmVoice(sc, 235, 0.34, 'sawtooth', 1.2, 180, 0.24, t, 64, 0.22);
        playSubImpact(sc, 120, 38, 0.2, 0.28, t + 0.08, 0.12);
      } else {
        playToneSweep(sc, 220, 62, 0.34, 'sawtooth', 0.24, t);
      }
      break;

    case 'menu_move':
      if (m) {
        // Sleek glossy modern-arcade UI tick (zero shrill square!)
        playFmVoice(sc, 660, 0.052, 'sine', 2.0, 160, 0.13, t, 820, 0.12);
      } else {
        playToneSweep(sc, 520, 620, 0.045, 'square', 0.12, t);
      }
      break;

    case 'menu_select':
      if (m) {
        // Crisp modern-arcade 2-note confirm chime
        playFmVoice(sc, 659.25, 0.085, 'triangle', 2.0, 220, 0.16, t, undefined, 0.20);
        playFmVoice(sc, 987.77, 0.15, 'triangle', 2.0, 280, 0.18, t + 0.055, undefined, 0.28);
      } else {
        playToneSweep(sc, 580, 880, 0.07, 'square', 0.16, t);
        playToneSweep(sc, 880, 1180, 0.09, 'square', 0.16, t + 0.05);
      }
      break;

    case 'boss_alert':
      if (m) {
        // Ominous cinematic arcade warning klaxon + sub threat pulse
        playSubImpact(sc, 92, 46, 0.42, 0.36, t, 0.18);
        playFmVoice(sc, 210, 0.22, 'sawtooth', 1.5, 220, 0.26, t, 128, 0.28);
        playFmVoice(sc, 210, 0.28, 'sawtooth', 1.5, 240, 0.28, t + 0.22, 102, 0.32);
      } else {
        playToneSweep(sc, 190, 110, 0.18, 'sawtooth', 0.28, t);
        playToneSweep(sc, 190, 95, 0.24, 'sawtooth', 0.28, t + 0.2);
      }
      break;

    case 'score_tick':
      if (m) {
        // Soft clean glassy digital counter tick (non-fatiguing for typewriter text)
        playToneSweep(sc, 1120, 1380, 0.026, 'sine', 0.085, t, 0.06);
      } else {
        playToneSweep(sc, 980, 1240, 0.025, 'square', 0.09, t);
      }
      break;

    case 'bike_rev':
      playFmVoice(sc, 68, 0.22, 'sawtooth', 0.5, 195, 0.25, t, 148, m ? 0.14 : 0);
      playFmVoice(sc, 118, 0.32, 'sawtooth', 0.5, 250, 0.25, t + 0.18, 270, m ? 0.18 : 0);
      playNoiseSweep(sc, 320, 1250, 0.46, 'bandpass', 0.16, t, 2.0, m ? 0.14 : 0);
      break;

    case 'explosion':
      if (m) {
        // Massive theatrical sub-boom + roaring fire rumble + debris crackle + hall reverb!
        playSubImpact(sc, 132, 24, 0.52, 0.62, t, 0.24);
        playFmVoice(sc, 94, 0.38, 'sawtooth', 1.4, 300, 0.28, t, 28, 0.28);
        playNoiseSweep(sc, 1850, 140, 0.58, 'lowpass', 0.48, t, 1.0, 0.34);
        playNoiseSweep(sc, 3800, 820, 0.28, 'bandpass', 0.26, t + 0.035, 1.4, 0.26);
        playNoiseSweep(sc, 2800, 620, 0.16, 'bandpass', 0.16, t + 0.16, 1.8, 0.22);
      } else {
        playSubImpact(sc, 135, 28, 0.42, 0.52, t);
        playFmVoice(sc, 92, 0.34, 'sawtooth', 1.4, 280, 0.26, t, 30);
        playNoiseSweep(sc, 1600, 180, 0.52, 'lowpass', 0.42, t, 1.0);
        playNoiseSweep(sc, 3400, 900, 0.26, 'bandpass', 0.24, t + 0.03, 1.5);
      }
      break;

    case 'seagull':
      playFmVoice(sc, 1350, 0.11, 'square', 1.35, 360, 0.15, t, 2150, m ? 0.18 : 0);
      playFmVoice(sc, 2050, 0.16, 'sawtooth', 1.2, 420, 0.15, t + 0.1, 1020, m ? 0.20 : 0);
      playFmVoice(sc, 1420, 0.12, 'square', 1.4, 300, 0.12, t + 0.27, 2280, m ? 0.22 : 0);
      break;

    case 'block_clang':
      if (m) {
        // Resonant 3-partial steel parry clang + spark + stereo ring
        playFmVoice(sc, 1180, 0.24, 'triangle', 2.76, 1250, 0.24, t, undefined, 0.30);
        playFmVoice(sc, 1840, 0.2, 'sine', 4.07, 940, 0.18, t, undefined, 0.28);
        playFmVoice(sc, 2920, 0.14, 'sine', 2.1, 520, 0.12, t, undefined, 0.26);
        playNoiseSweep(sc, 6400, 3200, 0.038, 'highpass', 0.2, t, 1.0, 0.16);
      } else {
        playFmVoice(sc, 1120, 0.22, 'triangle', 2.76, 1200, 0.24, t);
        playFmVoice(sc, 1680, 0.18, 'sine', 4.07, 900, 0.18, t);
        playNoiseSweep(sc, 6200, 4800, 0.035, 'highpass', 0.18, t, 0.9);
      }
      break;

    case 'combo_cheer': {
      const notes = m ? ['C5', 'E5', 'G5', 'B5', 'D6', 'C6'] : ['C5', 'E5', 'G5', 'B5', 'C6'];
      notes.forEach((n, idx) => {
        const hz = hzOf(n);
        playFmVoice(sc, hz, 0.22, 'triangle', 2.0, hz * 1.15, 0.15, t + idx * 0.042, undefined, m ? 0.30 : 0);
      });
      break;
    }

    case 'boss_transform': {
      const chord = ['E2', 'A#2', 'E3', 'G#3'];
      chord.forEach((n) => {
        const hz = hzOf(n);
        playFmVoice(sc, hz, 0.68, 'sawtooth', 1.5, hz * 2.2, 0.16, t, hz * 1.9, m ? 0.34 : 0);
      });
      if (m) playSubImpact(sc, 110, 32, 0.62, 0.38, t, 0.20);
      playNoiseSweep(sc, 280, 3600, 0.58, 'bandpass', 0.24, t, 1.8, m ? 0.30 : 0);
      playNoiseSweep(sc, 4800, 2600, 0.44, 'highpass', 0.28, t + 0.56, 0.8, m ? 0.34 : 0);
      break;
    }

    case 'corvid_caw':
      playFmVoice(sc, 880, 0.24, 'sawtooth', 1.72, 420, 0.19, t, 460, m ? 0.32 : 0);
      playNoiseSweep(sc, 1650, 720, 0.22, 'bandpass', 0.16, t + 0.02, 3.0, m ? 0.28 : 0);
      playFmVoice(sc, 740, 0.18, 'square', 1.5, 290, 0.12, t + 0.22, 410, m ? 0.32 : 0);
      break;

    case 'corvid_awaken': {
      const ritual = ['A3', 'C4', 'E4', 'A4', 'C5', 'E5', 'A5'];
      ritual.forEach((n, idx) => {
        const hz = hzOf(n);
        playFmVoice(sc, hz, 0.62, 'triangle', 2.0, hz * 1.15, 0.14, t + idx * 0.065, undefined, m ? 0.42 : 0);
      });
      if (m) playSubImpact(sc, 110, 55, 0.72, 0.26, t, 0.26);
      playNoiseSweep(sc, 320, 5200, 0.74, 'bandpass', 0.2, t, 2.2, m ? 0.36 : 0);
      playNoiseSweep(sc, 5000, 3200, 0.52, 'highpass', 0.2, t + 0.42, 0.8, m ? 0.38 : 0);
      break;
    }
  }
}
