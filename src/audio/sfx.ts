import { FOLEY_NAMES, playFoley } from './combatFoley';
import { hzOf } from './tracks';

/**
 * Streets of Grump - Dual-Mode (Studio Modern / Classic 16-Bit) Arcade SFX Engine (v3.0 - 65 SFX).
 * Zero external samples, zero-click anti-pop envelopes, clean node disconnect GC hygiene,
 * anti-stacking rate guard, and organic pitch micro-variation in Modern mode.
 */

export type SfxName =
  | 'punch_light'
  | 'punch_heavy'
  | 'hit_light'
  | 'hit_heavy'
  | 'whoosh'
  | 'jump'
  | 'land_thud'
  | 'grapple_grab'
  | 'special'
  | 'swap'
  | 'crate_break'
  | 'pickup_food'
  | 'pickup_score'
  | 'pickup_weapon'
  | 'oneup_fanfare'
  | 'go_chime'
  | 'ko_groan'
  | 'menu_move'
  | 'menu_select'
  | 'pause_toggle'
  | 'boss_alert'
  | 'boss_warning'
  | 'boss_slam'
  | 'score_tick'
  | 'bike_rev'
  | 'explosion'
  | 'seagull'
  | 'sword_slash'
  | 'block_clang'
  | 'armor_absorb'
  | 'armor_break'
  | 'combo_cheer'
  | 'combo_rank'
  | 'boss_transform'
  | 'corvid_caw'
  | 'corvid_awaken'
  | 'weapon_swing_blunt'
  | 'weapon_cleave'
  | 'weapon_throw'
  | 'weapon_hit_metal'
  | 'weapon_hit_blade'
  | 'weapon_break'
  | 'gun_laser'
  | 'gun_smg'
  | 'gun_arcane'
  | 'grenade_bounce'
  | 'gun_empty_click'
  | 'prop_glass_smash'
  | 'wall_bounce'
  | 'arcade_countdown'
  | 'dodge_roll'
  | 'sprint_step'
  | 'back_attack'
  | 'assist_call'
  | 'super_burst'
  | 'super_danny'
  | 'super_charge'
  | 'super_beam'
  | 'super_brian'
  | 'super_arin'
  | 'super_jimothy'
  | 'bike_turbo'
  | 'rift_laser'
  | 'ramp_jump'
  | 'banter_pop'
  | 'crow_flock'
  | 'crow_wing_flap'
  | 'wind_boost'
  | 'golem_roar'
  | 'shield_pickup'
  | 'colossus_stomp';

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
  { id: 'wall_bounce', label: 'Wall Bounce', category: 'Combat' },
  { id: 'whoosh', label: 'Air Whoosh', category: 'Combat' },
  { id: 'dodge_roll', label: 'Dodge Roll', category: 'Combat' },
  { id: 'sprint_step', label: 'Sprint Step', category: 'Combat' },
  { id: 'back_attack', label: 'Back Attack', category: 'Combat' },
  { id: 'assist_call', label: 'Team Assist', category: 'Combat' },
  { id: 'super_burst', label: 'Star Super Burst', category: 'Combat' },
  { id: 'super_danny', label: 'Unicorn Wizard Encore', category: 'Combat' },
  { id: 'super_charge', label: 'Super Charge Swell', category: 'Combat' },
  { id: 'super_beam', label: 'Prism Mega-Cannon', category: 'Combat' },
  { id: 'super_brian', label: 'Shuriken Vortex Super', category: 'Combat' },
  { id: 'super_arin', label: 'Rage Quake Super', category: 'Combat' },
  { id: 'super_jimothy', label: 'The Big Roll Super', category: 'Combat' },
  { id: 'sword_slash', label: 'Sword Slash', category: 'Weapons' },
  { id: 'weapon_swing_blunt', label: 'Blunt Swing', category: 'Weapons' },
  { id: 'weapon_cleave', label: 'Heavy Cleave', category: 'Weapons' },
  { id: 'weapon_throw', label: 'Weapon Throw', category: 'Weapons' },
  { id: 'weapon_hit_metal', label: 'Metal Impact', category: 'Weapons' },
  { id: 'weapon_hit_blade', label: 'Blade Impact', category: 'Weapons' },
  { id: 'weapon_break', label: 'Weapon Break', category: 'Weapons' },
  { id: 'gun_laser', label: 'Synth Blaster Shot', category: 'Weapons' },
  { id: 'gun_smg', label: 'Berlin SMG Burst', category: 'Weapons' },
  { id: 'gun_arcane', label: 'Arcane Repeater Shot', category: 'Weapons' },
  { id: 'grenade_bounce', label: 'Fizz-Grenade Bounce', category: 'Weapons' },
  { id: 'gun_empty_click', label: 'Empty Trigger Click', category: 'Weapons' },
  { id: 'block_clang', label: 'Shield Block', category: 'Combat' },
  { id: 'armor_absorb', label: 'Armor Absorb', category: 'Combat' },
  { id: 'armor_break', label: 'Armor Break', category: 'Combat' },
  { id: 'grapple_grab', label: 'Grapple Grab', category: 'Combat' },
  { id: 'jump', label: 'Jump', category: 'Combat' },
  { id: 'land_thud', label: 'Land Thud', category: 'Combat' },
  { id: 'special', label: 'Special Attack', category: 'Combat' },
  { id: 'swap', label: 'Hero Swap', category: 'Combat' },
  { id: 'combo_cheer', label: 'Combo Cheer', category: 'Combat' },
  { id: 'combo_rank', label: 'Combo Rank Up', category: 'Combat' },
  { id: 'ko_groan', label: 'KO Groan', category: 'Combat' },
  { id: 'bike_turbo', label: 'Bike Turbo Nitro', category: 'Racing' },
  { id: 'rift_laser', label: 'Rift Shot / Laser', category: 'Racing' },
  { id: 'ramp_jump', label: 'Boost Ramp Jump', category: 'Racing' },
  { id: 'wind_boost', label: 'Wind Updraft Boost', category: 'Racing' },
  { id: 'crate_break', label: 'Crate Smash', category: 'World' },
  { id: 'prop_glass_smash', label: 'Glass/Crystal Smash', category: 'World' },
  { id: 'explosion', label: 'Barrel Boom', category: 'World' },
  { id: 'bike_rev', label: 'Biker Rev', category: 'World' },
  { id: 'seagull', label: 'Seagull Yoink', category: 'World' },
  { id: 'pickup_food', label: 'Food Heal', category: 'Pickups' },
  { id: 'pickup_score', label: 'Score Item', category: 'Pickups' },
  { id: 'pickup_weapon', label: 'Weapon Equip', category: 'Pickups' },
  { id: 'shield_pickup', label: 'Aegis Shield Pickup', category: 'Pickups' },
  { id: 'oneup_fanfare', label: '1UP Extra Life', category: 'Pickups' },
  { id: 'go_chime', label: 'GO! Arrow', category: 'UI & Story' },
  { id: 'arcade_countdown', label: 'Countdown Tick', category: 'UI & Story' },
  { id: 'banter_pop', label: 'Banter Pop', category: 'UI & Story' },
  { id: 'menu_move', label: 'Menu Move', category: 'UI & Story' },
  { id: 'menu_select', label: 'Menu Select', category: 'UI & Story' },
  { id: 'pause_toggle', label: 'Pause Chime', category: 'UI & Story' },
  { id: 'score_tick', label: 'Typewriter Tick', category: 'UI & Story' },
  { id: 'boss_alert', label: 'Boss Alert', category: 'Bosses & Story' },
  { id: 'boss_warning', label: 'Boss Warning Siren', category: 'Bosses & Story' },
  { id: 'boss_slam', label: 'Boss Tectonic Slam', category: 'Bosses & Story' },
  { id: 'boss_transform', label: 'Boss Transform', category: 'Bosses & Story' },
  { id: 'golem_roar', label: 'Colossus Golem Roar', category: 'Bosses & Story' },
  { id: 'colossus_stomp', label: 'Colossus Footstep Stomp', category: 'Bosses & Story' },
  { id: 'corvid_caw', label: 'Corvid Caw', category: 'Bosses & Story' },
  { id: 'corvid_awaken', label: 'Corvid Awaken', category: 'Bosses & Story' },
  { id: 'crow_flock', label: 'Crow Flock Liftoff', category: 'Bosses & Story' },
  { id: 'crow_wing_flap', label: 'Crow Wing Flap', category: 'Bosses & Story' }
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
  'wall_bounce',
  'whoosh',
  'dodge_roll',
  'sprint_step',
  'back_attack',
  'rift_laser',
  'gun_laser',
  'gun_smg',
  'gun_arcane',
  'grenade_bounce',
  'corvid_caw',
  'crow_wing_flap',
  'colossus_stomp',
  'sword_slash',
  'weapon_swing_blunt',
  'weapon_cleave',
  'weapon_throw',
  'weapon_hit_metal',
  'weapon_hit_blade',
  'block_clang',
  'armor_absorb',
  'grapple_grab',
  'land_thud',
  'crate_break',
  'prop_glass_smash'
]);

const SFX_COOLDOWN_MS: Partial<Record<SfxName, number>> = {
  score_tick: 30,
  land_thud: 45,
  dodge_roll: 65,
  sprint_step: 115,
  back_attack: 40,
  assist_call: 120,
  super_burst: 180,
  super_charge: 180,
  super_beam: 180,
  super_brian: 180,
  super_arin: 180,
  super_jimothy: 180,
  bike_turbo: 140,
  rift_laser: 45,
  gun_laser: 55,
  gun_smg: 55,
  gun_arcane: 55,
  grenade_bounce: 50,
  gun_empty_click: 90,
  ramp_jump: 120,
  wind_boost: 120,
  shield_pickup: 100,
  golem_roar: 260,
  colossus_stomp: 140,
  banter_pop: 90,
  crow_flock: 200,
  crow_wing_flap: 75
};

const lastTriggerMs = new Map<SfxName, number>();

const clampFreq = (f: number): number => Math.max(24, Math.min(18000, f));

function routeOut(sc: SfxContext, node: AudioNode, verbAmt = 0): AudioNode[] {
  const toDisconnect: AudioNode[] = [node];
  node.connect(sc.dryDest);
  if (sc.modern && sc.verbDest && verbAmt > 0.005) {
    const send = sc.ctx.createGain();
    send.gain.value = verbAmt;
    node.connect(send);
    send.connect(sc.verbDest);
    toDisconnect.push(send);
  }
  return toDisconnect;
}

function attachCleanup(src: AudioScheduledSourceNode, nodes: AudioNode[]): void {
  src.onended = () => {
    for (let i = 0; i < nodes.length; i++) {
      try {
        nodes[i].disconnect();
      } catch {
        // Ignore already disconnected node
      }
    }
  };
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
  const cleanupNodes = routeOut(sc, env, verbAmt);
  attachCleanup(osc, cleanupNodes);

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
  const cleanupNodes = routeOut(sc, env, verbAmt);
  attachCleanup(src, cleanupNodes);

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
  verbAmt = 0,
  filterOpts?: { type: BiquadFilterType; f0: number; f1?: number; q?: number }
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

  if (filterOpts) {
    const filter = ctx.createBiquadFilter();
    filter.type = filterOpts.type;
    filter.frequency.setValueAtTime(clampFreq(filterOpts.f0), startTime);
    if (filterOpts.f1 !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(clampFreq(filterOpts.f1), startTime + dur);
    }
    filter.Q.value = filterOpts.q ?? 1.0;
    carrier.connect(filter);
    filter.connect(env);
  } else {
    carrier.connect(env);
  }

  const cleanupNodes = routeOut(sc, env, verbAmt);
  attachCleanup(carrier, cleanupNodes);

  carrier.start(startTime);
  mod.start(startTime);
  carrier.stop(startTime + dur + 0.025);
  mod.stop(startTime + dur + 0.025);
}

function playSubImpact(
  sc: SfxContext,
  f0: number,
  f1: number,
  dur: number,
  peak: number,
  t: number,
  verbAmt = 0
): void {
  playToneSweep(sc, f0, f1, dur, 'sine', peak, t, verbAmt);
}

export function triggerSfx(name: SfxName, sc: SfxContext, audition?: { mode: string; delay: number }): void {
  const nowMs = performance.now();
  const minCooldown = SFX_COOLDOWN_MS[name] ?? 25;
  const prevMs = lastTriggerMs.get(name) ?? 0;
  if (!audition) {
    if (nowMs - prevMs < minCooldown) return;
    lastTriggerMs.set(name, nowMs);
  }

  const t = sc.ctx.currentTime + (audition?.delay ?? 0);
  const m = sc.modern;
  const p = !audition && m && COMBAT_PITCH_VARIED.has(name) ? 0.96 + Math.random() * 0.08 : 1.0;

  if (FOLEY_NAMES.has(name)) {
    playFoley(sc.ctx, sc.dryDest, name, p, t);
    return;
  }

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
        // Fuller sweeping air arc for jump kicks & grapple throws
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

    case 'wall_bounce':
      if (m) {
        // Heavy seismic concrete/steel wall-edge rebound: deep thud + hollow steel-wall ring + dual-stage crunch!
        playSubImpact(sc, 130 * p, 28 * p, 0.22, 0.56, t, 0.16);
        playFmVoice(sc, 310 * p, 0.18, 'triangle', 2.32, 460, 0.26, t, 145 * p, 0.24, {
          type: 'lowpass',
          f0: 2200,
          f1: 580,
          q: 1.6
        });
        playNoiseSweep(sc, 1500 * p, 280 * p, 0.145, 'bandpass', 0.40, t, 1.15, 0.22);
        playNoiseSweep(sc, 2900 * p, 640 * p, 0.085, 'bandpass', 0.22, t + 0.036, 1.7, 0.20);
      } else {
        playSubImpact(sc, 135, 32, 0.18, 0.50, t);
        playFmVoice(sc, 320, 0.15, 'triangle', 2.3, 420, 0.24, t, 140);
        playNoiseSweep(sc, 1600, 340, 0.13, 'bandpass', 0.38, t, 1.1);
        playNoiseSweep(sc, 2400, 720, 0.065, 'bandpass', 0.20, t + 0.035, 1.5);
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
        playFmVoice(sc, 880 * p, 0.17, 'sawtooth', 2.0, 520, 0.22, t, 190 * p, 0.24, {
          type: 'lowpass',
          f0: 3600,
          f1: 900
        });
        playSubImpact(sc, 170 * p, 40 * p, 0.16, 0.34, t, 0.1);
      } else {
        playNoiseSweep(sc, 3200, 420, 0.16, 'bandpass', 0.34, t, 1.4);
        playToneSweep(sc, 320, 62, 0.18, 'sawtooth', 0.28, t);
      }
      break;

    case 'weapon_throw':
      if (m) {
        // Crisp spinning Doppler projectile whip + release snap!
        playNoiseSweep(sc, 4400 * p, 1800 * p, 0.032, 'highpass', 0.18, t, 1.0, 0.08);
        playNoiseSweep(sc, 1950 * p, 460 * p, 0.155, 'bandpass', 0.30, t, 2.2, 0.15);
        playToneSweep(sc, 620 * p, 980 * p, 0.048, 'triangle', 0.16, t, 0.12);
        playToneSweep(sc, 580 * p, 290 * p, 0.095, 'triangle', 0.15, t + 0.048, 0.14);
      } else {
        playNoiseSweep(sc, 2400, 680, 0.13, 'bandpass', 0.26, t, 1.8);
        playToneSweep(sc, 760, 260, 0.12, 'triangle', 0.20, t);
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
        playFmVoice(sc, 920, 0.14, 'sawtooth', 2.3, 640, 0.24, t, 260, 0.2, {
          type: 'lowpass',
          f0: 3200,
          f1: 900
        });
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
        // Sparkling multi-shard glass/ceramic/crystal shatter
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

    case 'armor_absorb':
      if (m) {
        // Heavy titanium/stone poise thud (clearly distinct from bright steel block_clang!)
        playSubImpact(sc, 138 * p, 44 * p, 0.095, 0.44, t, 0.06);
        playFmVoice(sc, 390 * p, 0.11, 'triangle', 1.85, 340, 0.24, t, 260 * p, 0.16, {
          type: 'lowpass',
          f0: 1800,
          f1: 680
        });
        playFmVoice(sc, 680 * p, 0.08, 'sine', 2.41, 220, 0.14, t, 510 * p, 0.14);
        playNoiseSweep(sc, 1100 * p, 380 * p, 0.055, 'bandpass', 0.24, t, 1.5, 0.08);
      } else {
        playSubImpact(sc, 140, 48, 0.085, 0.40, t);
        playFmVoice(sc, 410, 0.095, 'triangle', 1.9, 320, 0.22, t, 250);
        playNoiseSweep(sc, 1200, 460, 0.055, 'bandpass', 0.22, t, 1.4);
      }
      break;

    case 'armor_break': {
      if (m) {
        // Dramatic poise-shatter crack + sub drop + golden armor shards!
        playSubImpact(sc, 185, 34, 0.26, 0.56, t, 0.16);
        playNoiseSweep(sc, 4600, 480, 0.22, 'bandpass', 0.42, t, 1.1, 0.28);
        playFmVoice(
          sc,
          980,
          0.28,
          'sawtooth',
          2.35,
          760,
          0.24,
          t,
          175,
          0.26,
          { type: 'lowpass', f0: 4200, f1: 720 }
        );
        const shards = [1860, 2740, 3580, 2320];
        shards.forEach((hz, idx) => {
          playFmVoice(
            sc,
            hz,
            0.11,
            'sine',
            2.76,
            hz * 0.45,
            0.14 - idx * 0.016,
            t + idx * 0.024,
            hz * 0.78,
            0.28
          );
        });
      } else {
        playSubImpact(sc, 180, 40, 0.22, 0.48, t);
        playNoiseSweep(sc, 3600, 520, 0.20, 'bandpass', 0.38, t, 1.2);
        playFmVoice(sc, 920, 0.24, 'square', 2.4, 680, 0.22, t, 180);
        playToneSweep(sc, 1680, 620, 0.14, 'triangle', 0.16, t + 0.04);
      }
      break;
    }

    case 'grapple_grab':
      if (m) {
        // Tactile cloth-clinch grab snap + tight body-lock thump
        playNoiseSweep(sc, 1650 * p, 480 * p, 0.052, 'bandpass', 0.26, t, 1.5, 0.06);
        playSubImpact(sc, 160 * p, 74 * p, 0.048, 0.24, t);
      } else {
        playNoiseSweep(sc, 1900, 620, 0.045, 'bandpass', 0.22, t, 1.3);
        playToneSweep(sc, 180, 82, 0.045, 'triangle', 0.20, t);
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

    case 'land_thud':
      if (m) {
        // Subtle tactile pavement landing / body-drop thump
        playSubImpact(sc, 118 * p, 42 * p, 0.068, 0.24, t, 0.05);
        playNoiseSweep(sc, 520 * p, 160 * p, 0.045, 'lowpass', 0.16, t, 0.9, 0.05);
      } else {
        playSubImpact(sc, 125, 48, 0.055, 0.20, t);
        playNoiseSweep(sc, 600, 220, 0.04, 'lowpass', 0.14, t, 0.8);
      }
      break;

    case 'special':
      if (m) {
        // Epic energy burst: sub drop + resonant FM surge + stereo hall shimmer!
        playSubImpact(sc, 160, 38, 0.28, 0.42, t, 0.18);
        playFmVoice(sc, 240, 0.34, 'sawtooth', 2.5, 520, 0.28, t, 540, 0.32, {
          type: 'lowpass',
          f0: 3600,
          f1: 1400
        });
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
        // Multi-layered wood/barrel smash + staggered wooden debris knocks!
        playSubImpact(sc, 165 * p, 40 * p, 0.15, 0.46, t, 0.14);
        playNoiseSweep(sc, 1950 * p, 340 * p, 0.15, 'bandpass', 0.44, t, 0.9, 0.24);
        playToneSweep(sc, 260 * p, 82 * p, 0.1, 'triangle', 0.24, t, 0.14);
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
        // Weighty mechanical lock click + metallic gleam!
        playSubImpact(sc, 165, 62, 0.042, 0.24, t);
        playFmVoice(sc, 420, 0.09, 'triangle', 2.4, 340, 0.22, t, 760, 0.16);
        playFmVoice(sc, 1280, 0.13, 'sine', 2.76, 480, 0.16, t + 0.04, 1520, 0.24);
        playNoiseSweep(sc, 4800, 2400, 0.045, 'highpass', 0.16, t + 0.02, 1.0, 0.12);
      } else {
        playToneSweep(sc, 300, 520, 0.08, 'sawtooth', 0.18, t);
        playNoiseSweep(sc, 6800, 4200, 0.06, 'highpass', 0.16, t + 0.03, 0.9);
      }
      break;

    case 'oneup_fanfare': {
      // Unmistakable joyful arcade 1UP 6-note rising fanfare!
      const notes = ['E5', 'G5', 'E6', 'C6', 'D6', 'G6'];
      if (m) {
        notes.forEach((n, idx) => {
          const hz = hzOf(n);
          const last = idx === notes.length - 1;
          playFmVoice(
            sc,
            hz,
            last ? 0.36 : 0.13,
            'sine',
            3.5,
            hz * (last ? 1.1 : 0.75),
            last ? 0.20 : 0.16,
            t + idx * 0.068,
            undefined,
            last ? 0.38 : 0.24
          );
        });
        playToneSweep(sc, hzOf('C5'), hzOf('C5'), 0.32, 'triangle', 0.11, t + 5 * 0.068, 0.34);
      } else {
        notes.forEach((n, idx) => {
          const hz = hzOf(n);
          const last = idx === notes.length - 1;
          playToneSweep(sc, hz, hz, last ? 0.24 : 0.075, 'square', 0.15, t + idx * 0.065);
        });
      }
      break;
    }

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

    case 'arcade_countdown':
      if (m) {
        // Crisp non-annoying glossy arcade countdown tick: warm A5+E6 dual-harmonic chime + micro clockwork tap!
        playFmVoice(sc, 880, 0.095, 'sine', 2.0, 160, 0.15, t, undefined, 0.22);
        playToneSweep(sc, 1318.51, 1318.51, 0.075, 'triangle', 0.085, t + 0.008, 0.26, 4200);
        playNoiseSweep(sc, 1850, 920, 0.015, 'bandpass', 0.06, t, 2.2, 0.06);
      } else {
        // Classic 16-bit arcade square timer pip
        playToneSweep(sc, 880, 880, 0.055, 'square', 0.14, t);
        playToneSweep(sc, 1760, 1760, 0.032, 'triangle', 0.055, t + 0.004);
      }
      break;

    case 'ko_groan':
      if (m) {
        // Iconic reverb-drenched arcade KO vocal formant fall (delayed 38ms past hit_heavy!) + body slump!
        playFmVoice(sc, 245, 0.38, 'sawtooth', 1.25, 190, 0.30, t + 0.038, 62, 0.36, {
          type: 'bandpass',
          f0: 760,
          f1: 310,
          q: 2.8
        });
        playSubImpact(sc, 124, 36, 0.22, 0.32, t + 0.095, 0.16);
      } else {
        playToneSweep(sc, 220, 62, 0.34, 'sawtooth', 0.24, t + 0.025);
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

    case 'pause_toggle':
      if (m) {
        // Signature glossy dual-tone arcade pause chime (pairs with 650Hz pause muffle!)
        playFmVoice(sc, 587.33, 0.095, 'sine', 2.0, 220, 0.16, t, undefined, 0.24);
        playFmVoice(sc, 880, 0.15, 'triangle', 2.0, 260, 0.18, t + 0.048, undefined, 0.30);
      } else {
        playToneSweep(sc, 587, 587, 0.055, 'square', 0.15, t);
        playToneSweep(sc, 880, 880, 0.09, 'square', 0.15, t + 0.052);
      }
      break;

    case 'boss_alert':
      if (m) {
        // Tight ominous mid-combat alert klaxon + sub threat pulse
        playSubImpact(sc, 92, 46, 0.42, 0.36, t, 0.18);
        playFmVoice(sc, 210, 0.22, 'sawtooth', 1.5, 220, 0.26, t, 128, 0.28, {
          type: 'lowpass',
          f0: 2100,
          f1: 900
        });
        playFmVoice(sc, 210, 0.28, 'sawtooth', 1.5, 240, 0.28, t + 0.22, 102, 0.32, {
          type: 'lowpass',
          f0: 2200,
          f1: 800
        });
        playFmVoice(sc, 1180, 0.18, 'sine', 2.76, 320, 0.10, t, undefined, 0.30);
      } else {
        playToneSweep(sc, 190, 110, 0.18, 'sawtooth', 0.28, t);
        playToneSweep(sc, 190, 95, 0.24, 'sawtooth', 0.28, t + 0.2);
      }
      break;

    case 'boss_warning': {
      if (m) {
        // Iconic 1.35s SoR2/4 WARNING! 3-pulse industrial klaxon siren + tension sub-heartbeat!
        for (let k = 0; k < 3; k++) {
          const st = t + k * 0.41;
          playSubImpact(sc, 82, 38, 0.36, 0.38, st, 0.20);
          playFmVoice(sc, 260, 0.21, 'sawtooth', 1.5, 260, 0.25, st, 495, 0.30, {
            type: 'lowpass',
            f0: 1900,
            f1: 2400,
            q: 1.8
          });
          playFmVoice(sc, 495, 0.18, 'sawtooth', 1.5, 200, 0.22, st + 0.19, 235, 0.32, {
            type: 'lowpass',
            f0: 2200,
            f1: 920,
            q: 1.5
          });
          playFmVoice(sc, 1480, 0.14, 'sine', 2.0, 260, 0.09, st, undefined, 0.36);
        }
      } else {
        for (let k = 0; k < 3; k++) {
          const st = t + k * 0.38;
          playToneSweep(sc, 260, 480, 0.19, 'sawtooth', 0.24, st);
          playToneSweep(sc, 480, 220, 0.16, 'sawtooth', 0.22, st + 0.18);
          playToneSweep(sc, 84, 42, 0.28, 'square', 0.18, st);
        }
      }
      break;
    }

    case 'boss_slam':
      if (m) {
        // Tectonic earthquake slam (Yujiro sky-drop, Colossus / Sven ground smash!)
        playSubImpact(sc, 144, 22, 0.46, 0.64, t, 0.22);
        playNoiseSweep(sc, 1400, 120, 0.44, 'lowpass', 0.46, t, 1.1, 0.30);
        playFmVoice(sc, 220, 0.32, 'sawtooth', 1.65, 420, 0.28, t, 42, 0.26, {
          type: 'lowpass',
          f0: 2400,
          f1: 380
        });
        playNoiseSweep(sc, 2600, 520, 0.16, 'bandpass', 0.22, t + 0.055, 1.4, 0.24);
        playNoiseSweep(sc, 1900, 420, 0.14, 'bandpass', 0.16, t + 0.125, 1.6, 0.22);
      } else {
        playSubImpact(sc, 145, 28, 0.36, 0.56, t);
        playNoiseSweep(sc, 1200, 160, 0.38, 'lowpass', 0.42, t, 1.0);
        playToneSweep(sc, 180, 38, 0.26, 'sawtooth', 0.26, t);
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
      if (m) {
        // Throaty filtered twin-cylinder street-bike exhaust growl
        playSubImpact(sc, 72, 138, 0.34, 0.24, t, 0.10);
        playFmVoice(sc, 68, 0.22, 'sawtooth', 0.5, 195, 0.26, t, 148, 0.14, {
          type: 'lowpass',
          f0: 1100,
          f1: 1850,
          q: 1.5
        });
        playFmVoice(sc, 118, 0.32, 'sawtooth', 0.5, 250, 0.26, t + 0.18, 270, 0.18, {
          type: 'lowpass',
          f0: 1400,
          f1: 2400,
          q: 1.4
        });
        playNoiseSweep(sc, 320, 1250, 0.46, 'bandpass', 0.16, t, 2.0, 0.14);
      } else {
        playFmVoice(sc, 68, 0.22, 'sawtooth', 0.5, 195, 0.25, t, 148);
        playFmVoice(sc, 118, 0.32, 'sawtooth', 0.5, 250, 0.25, t + 0.18, 270);
        playNoiseSweep(sc, 320, 1250, 0.46, 'bandpass', 0.16, t, 2.0);
      }
      break;

    case 'explosion':
      if (m) {
        // Massive theatrical sub-boom + roaring fire rumble + debris crackle + hall reverb!
        playSubImpact(sc, 132, 24, 0.52, 0.62, t, 0.24);
        playFmVoice(sc, 94, 0.38, 'sawtooth', 1.4, 300, 0.28, t, 28, 0.28, {
          type: 'lowpass',
          f0: 1800,
          f1: 320
        });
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
      if (m) {
        // Playful filtered coastal gull squawk (zero harsh unfiltered 2.2kHz square buzz!)
        playFmVoice(sc, 1280, 0.11, 'triangle', 1.35, 310, 0.17, t, 2040, 0.22, {
          type: 'bandpass',
          f0: 1900,
          f1: 2800,
          q: 1.6
        });
        playFmVoice(sc, 1980, 0.17, 'sawtooth', 1.2, 340, 0.15, t + 0.1, 980, 0.24, {
          type: 'lowpass',
          f0: 3100,
          f1: 1600,
          q: 1.4
        });
        playFmVoice(sc, 1380, 0.12, 'triangle', 1.4, 260, 0.14, t + 0.27, 2120, 0.26, {
          type: 'lowpass',
          f0: 3200,
          f1: 2400
        });
      } else {
        playFmVoice(sc, 1350, 0.11, 'square', 1.35, 360, 0.15, t, 2150);
        playFmVoice(sc, 2050, 0.16, 'sawtooth', 1.2, 420, 0.15, t + 0.1, 1020);
        playFmVoice(sc, 1420, 0.12, 'square', 1.4, 300, 0.12, t + 0.27, 2280);
      }
      break;

    case 'block_clang':
      if (m) {
        // Resonant 3-partial steel parry clang + spark + stereo ring
        playFmVoice(sc, 1180 * p, 0.24, 'triangle', 2.76, 1250, 0.24, t, undefined, 0.30);
        playFmVoice(sc, 1840 * p, 0.2, 'sine', 4.07, 940, 0.18, t, undefined, 0.28);
        playFmVoice(sc, 2920 * p, 0.14, 'sine', 2.1, 520, 0.12, t, undefined, 0.26);
        playNoiseSweep(sc, 6400 * p, 3200 * p, 0.038, 'highpass', 0.2, t, 1.0, 0.16);
      } else {
        playFmVoice(sc, 1120, 0.22, 'triangle', 2.76, 1200, 0.24, t);
        playFmVoice(sc, 1680, 0.18, 'sine', 4.07, 900, 0.18, t);
        playNoiseSweep(sc, 6200, 4800, 0.035, 'highpass', 0.18, t, 0.9);
      }
      break;

    case 'combo_cheer': {
      // Soaring upward major-9th arcade combo sparkle (resolved UP to E6!)
      const notes = m ? ['C5', 'E5', 'G5', 'B5', 'D6', 'E6'] : ['C5', 'E5', 'G5', 'B5', 'C6'];
      notes.forEach((n, idx) => {
        const hz = hzOf(n);
        playFmVoice(sc, hz, 0.22, 'triangle', 2.0, hz * 1.1, 0.15, t + idx * 0.04, undefined, m ? 0.30 : 0);
      });
      break;
    }

    case 'combo_rank': {
      // Glossy ascending E-major neon rank-up chord chime + air sparkle!
      const notes = ['E5', 'G#5', 'B5', 'E6'];
      if (m) {
        notes.forEach((n, idx) => {
          const hz = hzOf(n);
          const last = idx === notes.length - 1;
          playFmVoice(
            sc,
            hz,
            last ? 0.28 : 0.14,
            'sine',
            3.5,
            hz * 0.9,
            last ? 0.19 : 0.15,
            t + idx * 0.032,
            undefined,
            0.32
          );
        });
        playNoiseSweep(sc, 6400, 2800, 0.075, 'highpass', 0.10, t + 0.085, 1.0, 0.26);
      } else {
        ['E5', 'B5', 'E6'].forEach((n, idx) => {
          const hz = hzOf(n);
          playToneSweep(sc, hz, hz, idx === 2 ? 0.16 : 0.06, 'square', 0.15, t + idx * 0.045);
        });
      }
      break;
    }

    case 'boss_transform': {
      const chord = ['E2', 'A#2', 'E3', 'G#3'];
      chord.forEach((n) => {
        const hz = hzOf(n);
        playFmVoice(
          sc,
          hz,
          0.68,
          'sawtooth',
          1.5,
          hz * 2.2,
          0.16,
          t,
          hz * 1.9,
          m ? 0.34 : 0,
          m ? { type: 'lowpass', f0: 2800, f1: 4200 } : undefined
        );
      });
      if (m) playSubImpact(sc, 110, 32, 0.62, 0.38, t, 0.20);
      playNoiseSweep(sc, 280, 3600, 0.58, 'bandpass', 0.24, t, 1.8, m ? 0.30 : 0);
      playNoiseSweep(sc, 4800, 2600, 0.44, 'highpass', 0.28, t + 0.56, 0.8, m ? 0.34 : 0);
      break;
    }

    case 'corvid_caw':
      if (m) {
        // Resonant gothic raven formant caw (pitch-varied per bird in CorvidRitualScene!)
        playFmVoice(sc, 880 * p, 0.24, 'sawtooth', 1.72, 400, 0.20, t, 460 * p, 0.32, {
          type: 'bandpass',
          f0: 1550 * p,
          f1: 760 * p,
          q: 2.2
        });
        playNoiseSweep(sc, 1650 * p, 720 * p, 0.22, 'bandpass', 0.16, t + 0.02, 3.0, 0.28);
        playFmVoice(sc, 740 * p, 0.19, 'sawtooth', 1.5, 260, 0.15, t + 0.22, 410 * p, 0.32, {
          type: 'lowpass',
          f0: 2400 * p,
          f1: 1100 * p,
          q: 1.6
        });
      } else {
        playFmVoice(sc, 880, 0.24, 'sawtooth', 1.72, 420, 0.19, t, 460);
        playNoiseSweep(sc, 1650, 720, 0.22, 'bandpass', 0.16, t + 0.02, 3.0);
        playFmVoice(sc, 740, 0.18, 'square', 1.5, 290, 0.12, t + 0.22, 410);
      }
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

    case 'dodge_roll':
      if (m) {
        // Brisk grounded athletic evade roll: cloth-air swoop + crisp boot push-off + zippy wind flick
        playNoiseSweep(sc, 1650 * p, 380 * p, 0.145, 'bandpass', 0.26, t, 1.6, 0.12);
        playSubImpact(sc, 145 * p, 62 * p, 0.058, 0.20, t);
        playToneSweep(sc, 260 * p, 520 * p, 0.095, 'triangle', 0.14, t + 0.012, 0.08, 1800);
      } else {
        playNoiseSweep(sc, 4200, 1600, 0.10, 'highpass', 0.20, t, 0.9);
        playToneSweep(sc, 240, 460, 0.09, 'triangle', 0.15, t);
      }
      break;

    case 'sprint_step':
      if (m) {
        // Subtle non-fatiguing sneaker-on-pavement sprint footstep (pitch-varied)
        playSubImpact(sc, 108 * p, 44 * p, 0.034, 0.13, t);
        playNoiseSweep(sc, 1450 * p, 620 * p, 0.028, 'bandpass', 0.11, t, 1.4, 0.04);
      } else {
        playNoiseSweep(sc, 1200, 500, 0.026, 'bandpass', 0.10, t, 1.2);
        playToneSweep(sc, 110, 50, 0.028, 'triangle', 0.09, t);
      }
      break;

    case 'back_attack':
      if (m) {
        // Snappy SoR2/4 unarmed reverse back-elbow / spinning back-kick whip!
        playNoiseSweep(sc, 2800 * p, 760 * p, 0.078, 'bandpass', 0.28, t, 2.0, 0.10);
        playFmVoice(sc, 390 * p, 0.068, 'triangle', 1.8, 280, 0.22, t, 140 * p, 0.08);
        playSubImpact(sc, 175 * p, 65 * p, 0.060, 0.24, t);
      } else {
        playNoiseSweep(sc, 5800, 2200, 0.070, 'highpass', 0.24, t, 0.9);
        playToneSweep(sc, 380, 110, 0.075, 'square', 0.18, t);
      }
      break;

    case 'assist_call': {
      // Energetic arcade drive-by Tag Assist sting (brighter & punchier than hero swap!)
      const notes = ['E5', 'B5', 'E6'];
      if (m) {
        playNoiseSweep(sc, 1800, 5400, 0.095, 'bandpass', 0.18, t, 2.2, 0.20);
        notes.forEach((n, idx) => {
          const hz = hzOf(n);
          playFmVoice(
            sc,
            hz,
            idx === 2 ? 0.19 : 0.095,
            'triangle',
            2.0,
            hz * 0.72,
            idx === 2 ? 0.20 : 0.16,
            t + idx * 0.032,
            undefined,
            0.30
          );
        });
      } else {
        playNoiseSweep(sc, 2400, 5200, 0.07, 'highpass', 0.14, t, 1.0);
        notes.forEach((n, idx) => {
          const hz = hzOf(n);
          playToneSweep(sc, hz, hz, idx === 2 ? 0.14 : 0.05, 'square', 0.16, t + idx * 0.042);
        });
      }
      break;
    }

    case 'super_burst': {
      // Deepened A-major synth surge + sub punch (~0.75s)
      const chord = ['A4', 'C#5', 'E5', 'A5'];
      if (m) {
        playSubImpact(sc, 190, 26, 0.56, 0.62, t, 0.26);
        chord.forEach((n, idx) => {
          const hz = hzOf(n);
          playFmVoice(
            sc,
            hz,
            0.58,
            idx === 0 ? 'sawtooth' : 'triangle',
            2.0,
            hz * 1.08,
            0.16,
            t + idx * 0.024,
            hz * 1.01,
            0.40,
            { type: 'lowpass', f0: 1200, f1: 6200, q: 1.5 }
          );
        });
        ['A5', 'C#6', 'E6', 'A6'].forEach((n, idx) => {
          const hz = hzOf(n);
          playFmVoice(sc, hz, 0.28, 'triangle', 2.0, hz * 0.6, 0.14, t + 0.11 + idx * 0.055, hz * 1.02, 0.36);
        });
        playNoiseSweep(sc, 2000, 6600, 0.42, 'bandpass', 0.22, t + 0.04, 1.8, 0.34);
        playNoiseSweep(sc, 5600, 1800, 0.32, 'highpass', 0.20, t + 0.02, 0.9, 0.36);
      } else {
        playSubImpact(sc, 175, 36, 0.38, 0.50, t);
        ['A4', 'E5', 'A5'].forEach((n, idx) => {
          const hz = hzOf(n);
          playFmVoice(sc, hz, 0.42, 'sawtooth', 2.0, hz * 1.2, 0.16, t + idx * 0.03);
        });
        playNoiseSweep(sc, 4200, 1800, 0.22, 'highpass', 0.18, t, 0.9);
      }
      break;
    }

    case 'super_danny': {
      // Unicorn Wizard Encore glam-rock brass-synth fanfare swell (~0.85s)
      const chord = ['E4', 'G#4', 'B4', 'E5'];
      const arp = ['E5', 'G#5', 'B5', 'E6', 'G#6', 'B6'];
      if (m) {
        playSubImpact(sc, 210, 28, 0.68, 0.64, t, 0.26);
        chord.forEach((n, idx) => {
          const hz = hzOf(n);
          playFmVoice(
            sc,
            hz,
            0.78,
            idx < 2 ? 'sawtooth' : 'triangle',
            2.0,
            hz * 1.18,
            0.18,
            t + idx * 0.028,
            hz * 1.006,
            0.42,
            { type: 'lowpass', f0: 1000, f1: 6800, q: 1.7 }
          );
        });
        arp.forEach((n, idx) => {
          const hz = hzOf(n);
          playFmVoice(sc, hz, 0.28, 'triangle', 3.0, hz * 0.5, 0.18, t + 0.12 + idx * 0.065, hz * 1.02, 0.36);
        });
        playNoiseSweep(sc, 1800, 7200, 0.56, 'bandpass', 0.24, t + 0.06, 1.9, 0.34);
        playNoiseSweep(sc, 6400, 1800, 0.42, 'highpass', 0.20, t + 0.02, 0.9, 0.36);
      } else {
        playSubImpact(sc, 185, 34, 0.52, 0.52, t);
        ['E4', 'B4', 'E5'].forEach((n, idx) => {
          const hz = hzOf(n);
          playFmVoice(sc, hz, 0.58, 'sawtooth', 2.0, hz * 1.12, 0.18, t + idx * 0.032);
        });
        arp.forEach((n, idx) => {
          playToneSweep(sc, hzOf(n), hzOf(n) * 1.02, 0.16, 'triangle', 0.16, t + 0.14 + idx * 0.065);
        });
      }
      break;
    }

    case 'super_charge': {
      // Hold-Special power-up swell (~0.45s): rising FM crystal tone + resonant bandpass sweep + sub hum
      if (m) {
        playSubImpact(sc, 68, 128, 0.44, 0.34, t, 0.14);
        playFmVoice(sc, 220, 0.45, 'triangle', 2.0, 420, 0.20, t, 660, 0.30, {
          type: 'bandpass',
          f0: 500,
          f1: 3800,
          q: 2.2
        });
        playFmVoice(sc, 440, 0.42, 'sine', 3.0, 240, 0.12, t + 0.04, 1320, 0.26);
        playNoiseSweep(sc, 900, 5200, 0.44, 'bandpass', 0.22, t, 2.4, 0.26);
      } else {
        playToneSweep(sc, 190, 740, 0.42, 'triangle', 0.22, t);
        playNoiseSweep(sc, 800, 4400, 0.40, 'bandpass', 0.16, t, 2.0);
      }
      break;
    }

    case 'super_beam': {
      // Blazing Starlight Prism Cannon beam discharge (~0.95s)
      if (m) {
        playSubImpact(sc, 195, 28, 0.72, 0.66, t, 0.26);
        playFmVoice(sc, 110, 0.92, 'sawtooth', 1.5, 480, 0.32, t, 96, 0.36, {
          type: 'lowpass',
          f0: 3600,
          f1: 980,
          q: 1.8
        });
        playFmVoice(sc, 587, 0.88, 'triangle', 2.5, 620, 0.20, t + 0.03, 1175, 0.30);
        playNoiseSweep(sc, 4200, 1200, 0.90, 'bandpass', 0.36, t, 1.5, 0.32);
        playNoiseSweep(sc, 7000, 2600, 0.52, 'highpass', 0.18, t + 0.06, 1.0, 0.30);
      } else {
        playSubImpact(sc, 180, 36, 0.54, 0.52, t);
        playToneSweep(sc, 140, 88, 0.84, 'sawtooth', 0.28, t);
        playNoiseSweep(sc, 3800, 1200, 0.78, 'bandpass', 0.24, t, 1.4);
      }
      break;
    }

    case 'super_brian': {
      // Ninja Shadow Shuriken Vortex (~1.05s): temple gong + whistling blade spins + razor cuts
      if (m) {
        playSubImpact(sc, 130, 30, 0.62, 0.58, t, 0.22);
        playFmVoice(sc, 240, 0.95, 'sine', 2.76, 380, 0.22, t, 198, 0.36, {
          type: 'lowpass',
          f0: 2600,
          f1: 720,
          q: 1.4
        });
        for (let k = 0; k < 4; k++) {
          const st = t + 0.1 + k * 0.21;
          playNoiseSweep(sc, 2200 + k * 400, 6800, 0.16, 'bandpass', 0.24, st, 2.8, 0.26);
          playFmVoice(sc, 1080 + k * 140, 0.13, 'triangle', 3.4, 480, 0.18, st, 520, 0.22);
        }
      } else {
        playSubImpact(sc, 125, 34, 0.50, 0.48, t);
        for (let k = 0; k < 4; k++) {
          const st = t + 0.1 + k * 0.21;
          playToneSweep(sc, 1200, 420, 0.12, 'sawtooth', 0.18, st);
          playNoiseSweep(sc, 2800, 5600, 0.14, 'highpass', 0.16, st, 1.6);
        }
      }
      break;
    }

    case 'super_arin': {
      // Volcanic Rage Quake (~1.15s): tectonic sub drop + seismic rumble + 3 staggered eruption cracks
      if (m) {
        playSubImpact(sc, 118, 22, 0.95, 0.72, t, 0.30);
        playNoiseSweep(sc, 980, 120, 1.05, 'lowpass', 0.42, t, 1.8, 0.32);
        for (let k = 0; k < 3; k++) {
          const st = t + 0.16 + k * 0.28;
          playSubImpact(sc, 145 - k * 14, 24, 0.38, 0.62, st, 0.18);
          playNoiseSweep(sc, 3200, 260, 0.24, 'bandpass', 0.38, st, 1.2, 0.28);
          playFmVoice(sc, 130 - k * 10, 0.28, 'sawtooth', 1.8, 260, 0.28, st, 64, 0.28, {
            type: 'lowpass',
            f0: 2100,
            f1: 380
          });
        }
      } else {
        playSubImpact(sc, 110, 28, 0.75, 0.60, t);
        playNoiseSweep(sc, 900, 140, 0.92, 'lowpass', 0.30, t, 1.5);
        for (let k = 0; k < 3; k++) {
          const st = t + 0.16 + k * 0.28;
          playToneSweep(sc, 150, 48, 0.22, 'sawtooth', 0.24, st);
        }
      }
      break;
    }

    case 'super_jimothy': {
      // A bowling ball on wooden boards (~1.4s): rumble with passing boards, then two strikes
      playNoiseSweep(sc, 240, 620, 0.9, 'lowpass', m ? 0.44 : 0.32, t, 1.6);
      for (let k = 0; k < 9; k++) playToneSweep(sc, 96, 70, 0.05, 'triangle', 0.18, t + 0.08 + k * 0.095);
      for (const at of [0.42, 0.98]) {
        playSubImpact(sc, 170, 40, 0.3, m ? 0.6 : 0.46, t + at);
        [1480, 1120, 1720, 930].forEach((hz, k) => playToneSweep(sc, hz, hz * 0.72, 0.09, 'triangle', 0.17, t + at + 0.012 + k * 0.034));
        playNoiseSweep(sc, 3400, 1100, 0.2, 'bandpass', 0.26, t + at, 1.3);
      }
      break;
    }

    case 'bike_turbo':
      if (m) {
        // Thrilling OutRun / Metal Slug nitro-bike turbo boost ignition!
        playSubImpact(sc, 95, 190, 0.24, 0.34, t, 0.12);
        playFmVoice(sc, 78, 0.36, 'sawtooth', 0.5, 320, 0.28, t, 265, 0.20, {
          type: 'lowpass',
          f0: 900,
          f1: 3400,
          q: 1.6
        });
        playNoiseSweep(sc, 600, 4400, 0.34, 'bandpass', 0.26, t, 2.4, 0.26);
        playFmVoice(sc, 880, 0.16, 'sine', 2.0, 240, 0.14, t + 0.04, 1320, 0.28);
      } else {
        playToneSweep(sc, 85, 310, 0.30, 'sawtooth', 0.26, t);
        playNoiseSweep(sc, 700, 3800, 0.28, 'bandpass', 0.22, t, 2.0);
        playToneSweep(sc, 740, 1180, 0.14, 'square', 0.14, t + 0.04);
      }
      break;

    case 'rift_laser':
      if (m) {
        // Crisp, non-fatiguing rapid-fire highway glam/kunai energy bolt (pitch-varied)
        playFmVoice(sc, 1580 * p, 0.072, 'triangle', 1.5, 420, 0.19, t, 340 * p, 0.14, {
          type: 'lowpass',
          f0: 4800,
          f1: 1200,
          q: 1.3
        });
        playNoiseSweep(sc, 4600 * p, 2200 * p, 0.022, 'highpass', 0.09, t, 1.0, 0.08);
      } else {
        playToneSweep(sc, 1420, 280, 0.065, 'square', 0.16, t);
      }
      break;

    case 'ramp_jump': {
      // Exhilarating sky-high boost-ramp launch + ascending golden star-ring sparkle!
      const sparkle = ['G5', 'B5', 'D6'];
      if (m) {
        playToneSweep(sc, 180, 920, 0.22, 'sawtooth', 0.20, t, 0.22, 3200);
        playNoiseSweep(sc, 850, 3900, 0.24, 'bandpass', 0.18, t, 1.6, 0.20);
        sparkle.forEach((n, idx) => {
          const hz = hzOf(n);
          playFmVoice(sc, hz, 0.14, 'sine', 3.0, hz * 0.65, 0.13, t + 0.03 + idx * 0.035, undefined, 0.30);
        });
      } else {
        playToneSweep(sc, 200, 880, 0.19, 'square', 0.18, t);
        playToneSweep(sc, 784, 1175, 0.12, 'triangle', 0.15, t + 0.06);
      }
      break;
    }

    case 'banter_pop':
      if (m) {
        // Snappy, friendly non-startling comic speech bubble pop for mid-stage banter
        playToneSweep(sc, 360, 740, 0.055, 'sine', 0.16, t, 0.14);
        playFmVoice(sc, 1175, 0.065, 'sine', 2.0, 120, 0.09, t + 0.012, undefined, 0.18);
      } else {
        playToneSweep(sc, 440, 780, 0.045, 'triangle', 0.15, t);
      }
      break;

    case 'crow_flock':
      if (m) {
        // Dramatic multi-bird corvid murmuration liftoff rush + distant atmospheric raven calls!
        const flapOffsets = [0, 0.055, 0.125, 0.21];
        flapOffsets.forEach((off, idx) => {
          const st = t + off;
          playNoiseSweep(
            sc,
            480 + idx * 90,
            1350 - idx * 140,
            0.16,
            'bandpass',
            0.22 - idx * 0.025,
            st,
            1.5,
            0.34
          );
          playSubImpact(sc, 118 - idx * 6, 48, 0.075, 0.14, st, 0.12);
        });
        playFmVoice(sc, 790, 0.22, 'sawtooth', 1.65, 290, 0.12, t + 0.09, 440, 0.38, {
          type: 'bandpass',
          f0: 1400,
          f1: 780,
          q: 2.2
        });
        playFmVoice(sc, 920, 0.19, 'sawtooth', 1.55, 260, 0.10, t + 0.24, 510, 0.38, {
          type: 'bandpass',
          f0: 1550,
          f1: 820,
          q: 2.3
        });
      } else {
        playNoiseSweep(sc, 540, 1200, 0.18, 'bandpass', 0.22, t, 1.5);
        playNoiseSweep(sc, 680, 920, 0.18, 'bandpass', 0.20, t + 0.09, 1.5);
        playFmVoice(sc, 820, 0.18, 'sawtooth', 1.6, 300, 0.12, t + 0.10, 460);
      }
      break;

    case 'crow_wing_flap':
      if (m) {
        // Soft, warm feathered single-bird wing downstroke (pitch-varied for staggered liftoffs)
        playNoiseSweep(sc, 520 * p, 240 * p, 0.115, 'bandpass', 0.17, t, 1.7, 0.22);
        playSubImpact(sc, 98 * p, 48 * p, 0.060, 0.12, t, 0.08);
      } else {
        playNoiseSweep(sc, 680, 260, 0.095, 'bandpass', 0.17, t, 1.6);
      }
      break;

    case 'wind_boost':
      if (m) {
        // Vertical updraft / jetstream surge: stereo-reverb air rush + airy fifth FM chime + sub lift
        playNoiseSweep(sc, 420, 3800, 0.32, 'bandpass', 0.28, t, 1.8, 0.28);
        playFmVoice(sc, hzOf('A5'), 0.22, 'triangle', 2.0, hzOf('A5') * 0.45, 0.14, t, hzOf('E6'), 0.32);
        playFmVoice(sc, hzOf('E5'), 0.22, 'triangle', 2.0, hzOf('E5') * 0.45, 0.11, t + 0.015, hzOf('B5'), 0.32);
        playSubImpact(sc, 90, 210, 0.18, 0.20, t, 0.10);
      } else {
        playToneSweep(sc, 220, 1180, 0.24, 'triangle', 0.20, t);
        playToneSweep(sc, 330, 1480, 0.20, 'square', 0.12, t + 0.02);
        playNoiseSweep(sc, 900, 4200, 0.22, 'highpass', 0.18, t, 1.0);
      }
      break;

    case 'golem_roar':
      if (m) {
        // Colossal stone/arcane giant bellow: seismic sub + dual detuned monster formants + granite crumble (all <= 0.72s)
        playSubImpact(sc, 98, 34, 0.72, 0.58, t, 0.28);
        playFmVoice(sc, 118, 0.68, 'sawtooth', 1.37, 290, 0.26, t, 62, 0.38, {
          type: 'bandpass',
          f0: 680,
          f1: 240,
          q: 2.6
        });
        playFmVoice(sc, 168, 0.68, 'sawtooth', 1.37, 290, 0.22, t + 0.012, 78, 0.38, {
          type: 'bandpass',
          f0: 760,
          f1: 280,
          q: 2.5
        });
        playNoiseSweep(sc, 1400, 190, 0.64, 'lowpass', 0.34, t, 1.3, 0.32);
      } else {
        playFmVoice(sc, 135, 0.58, 'sawtooth', 1.35, 240, 0.28, t, 46);
        playNoiseSweep(sc, 1100, 180, 0.52, 'lowpass', 0.34, t, 1.1);
      }
      break;

    case 'shield_pickup': {
      // Protective crystal/aegis barrier equip: shimmering D-major crystalline triad + barrier lock-in hum
      const triad = ['D5', 'F#5', 'A5', 'D6'];
      if (m) {
        triad.forEach((n, idx) => {
          const hz = hzOf(n);
          playFmVoice(sc, hz, 0.24, 'sine', 3.5, hz * 0.72, 0.15, t + idx * 0.034, undefined, 0.36);
        });
        playFmVoice(sc, 293.66, 0.22, 'triangle', 2.0, 180, 0.16, t + 0.04, 587.33, 0.24, {
          type: 'lowpass',
          f0: 1200,
          f1: 4400,
          q: 1.5
        });
      } else {
        triad.forEach((n, idx) => {
          const hz = hzOf(n);
          playToneSweep(sc, hz, hz, idx === 3 ? 0.16 : 0.045, 'square', 0.15, t + idx * 0.045);
        });
        playToneSweep(sc, hzOf('D5'), hzOf('D5'), 0.22, 'triangle', 0.14, t + 0.135);
      }
      break;
    }

    case 'colossus_stomp':
      if (m) {
        // Heavy repeatable giant boss footstep (pitch-varied, tighter and earthier than boss_slam)
        playSubImpact(sc, 112 * p, 26 * p, 0.24, 0.54, t, 0.18);
        playNoiseSweep(sc, 780 * p, 115 * p, 0.19, 'lowpass', 0.38, t, 1.2, 0.22);
        playNoiseSweep(sc, 2100 * p, 640 * p, 0.09, 'bandpass', 0.18, t + 0.032, 1.8, 0.18);
      } else {
        playSubImpact(sc, 118, 30, 0.20, 0.48, t);
        playNoiseSweep(sc, 900, 160, 0.16, 'lowpass', 0.34, t, 1.0);
      }
      break;

    case 'gun_laser':
      if (m) {
        // NSP Starlight Laser Pistol: warm melodic synth-plasma zap + tight low-mid kick, zero piercing hiss!
        playSubImpact(sc, 210 * p, 64 * p, 0.062, 0.26, t);
        playFmVoice(sc, 1120 * p, 0.095, 'triangle', 1.5, 340, 0.22, t, 260 * p, 0.18, {
          type: 'lowpass',
          f0: 3400,
          f1: 880,
          q: 1.4
        });
        playToneSweep(sc, 740 * p, 220 * p, 0.085, 'sine', 0.14, t + 0.005, 0.16);
      } else {
        playToneSweep(sc, 1180, 240, 0.082, 'square', 0.18, t, 0, 2800);
        playToneSweep(sc, 240, 72, 0.055, 'triangle', 0.14, t);
      }
      break;

    case 'gun_smg':
      if (m) {
        // Metal Slug Neon Pulse Carbine: punchy chesty pop + tight muzzle crack + tiny brass casing clink (55ms cooldown, pitch-varied!)
        playSubImpact(sc, 195 * p, 56 * p, 0.048, 0.34, t);
        playNoiseSweep(sc, 1950 * p, 620 * p, 0.042, 'bandpass', 0.30, t, 1.35, 0.12);
        playToneSweep(sc, 320 * p, 95 * p, 0.038, 'triangle', 0.16, t);
        playFmVoice(sc, 2650 * p, 0.022, 'sine', 2.4, 210, 0.045, t + 0.018, 1750 * p, 0.08);
      } else {
        playNoiseSweep(sc, 2100, 740, 0.042, 'bandpass', 0.28, t, 1.2);
        playToneSweep(sc, 240, 68, 0.044, 'square', 0.18, t, 0, 1800);
      }
      break;

    case 'gun_arcane':
      if (m) {
        // Crystal Spell-Caster: warm twin-bolt harmonic crystalline chime-zap + airy velvet shimmer!
        playSubImpact(sc, 175 * p, 72 * p, 0.075, 0.20, t, 0.08);
        playFmVoice(sc, 880 * p, 0.125, 'triangle', 2.0, 290, 0.20, t, 360 * p, 0.26, {
          type: 'lowpass',
          f0: 3600,
          f1: 1100,
          q: 1.2
        });
        playFmVoice(sc, 1320 * p, 0.115, 'sine', 2.5, 260, 0.14, t + 0.012, 540 * p, 0.28, {
          type: 'lowpass',
          f0: 3800,
          f1: 1300,
          q: 1.1
        });
        playNoiseSweep(sc, 2800 * p, 1100 * p, 0.065, 'bandpass', 0.10, t, 1.8, 0.20);
      } else {
        playToneSweep(sc, 880, 380, 0.09, 'triangle', 0.18, t);
        playToneSweep(sc, 1320, 560, 0.09, 'square', 0.12, t + 0.015, 0, 2800);
      }
      break;

    case 'grenade_bounce':
      if (m) {
        // Irn-Bru Fizz-Grenade bounce: metallic tin/glass canister clink + tactile bounce thump + crisp soda-fizz spritz!
        playSubImpact(sc, 148 * p, 64 * p, 0.045, 0.22, t);
        playFmVoice(sc, 680 * p, 0.075, 'triangle', 2.38, 320, 0.20, t, 460 * p, 0.18, {
          type: 'lowpass',
          f0: 3100,
          f1: 1200
        });
        playFmVoice(sc, 1240 * p, 0.055, 'sine', 2.76, 220, 0.11, t + 0.004, 920 * p, 0.18);
        playNoiseSweep(sc, 2900 * p, 1450 * p, 0.075, 'bandpass', 0.14, t + 0.008, 1.6, 0.14);
      } else {
        playToneSweep(sc, 620, 380, 0.065, 'triangle', 0.20, t);
        playNoiseSweep(sc, 2600, 1200, 0.055, 'bandpass', 0.14, t + 0.008, 1.5);
      }
      break;

    case 'gun_empty_click':
      if (m) {
        // Crisp dry mechanical trigger/slide empty click (clear tactile feedback, zero harshness)
        playToneSweep(sc, 320, 135, 0.018, 'triangle', 0.18, t);
        playNoiseSweep(sc, 1850, 920, 0.016, 'bandpass', 0.20, t, 2.4, 0.06);
        playFmVoice(sc, 1380, 0.024, 'sine', 2.1, 180, 0.14, t + 0.014, 940, 0.08);
      } else {
        playToneSweep(sc, 380, 160, 0.020, 'square', 0.14, t, 0, 1800);
        playNoiseSweep(sc, 1800, 900, 0.015, 'bandpass', 0.16, t + 0.012, 2.0);
      }
      break;
  }
}
