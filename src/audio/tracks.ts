import type { MusicTrack } from '../types/game';

/**
 * Streets of Grump — Modern-Retro Hybrid Soundtrack Compositions (17 Tracks)
 *
 * All major looping stage, boss, title, sanctuary, and credits tracks use full
 * 128-step (8-bar) A/B multi-section arrangements with extended voicings,
 * bar-by-bar filter curves, velocity accents (! / ?), B-section timbre lifts,
 * countermelodies, and 10-piece groove drum programming.
 */

export type MusicTrackExt =
  | MusicTrack
  | 'select'
  | 'berlin_street'
  | 'berlin_club'
  | 'corvid_sanctuary'
  | 'baki_arena'
  | 'yujiro_ogre'
  | 'fantasy_zelda'
  | 'fantasy_airship'
  | 'final_boss'
  | 'victory_ending';

export type BassStyle = 'slap' | 'electro_funk' | 'acid' | 'rock' | 'synth' | 'sub_reese';
export type LeadStyle = 'brass' | 'synth' | 'supersaw' | 'trance' | 'hero' | 'guitar' | 'bell' | 'choir_lead';
export type ChordStyle = 'house' | 'organ' | 'pad' | 'strings' | 'choir_pad' | 'rave' | 'stabs' | 'power_chords';
export type ArpStyle = 'pluck' | 'harp' | 'acid_seq' | 'bell_sparkle' | 'counter_lead';
export type KickStyle = 'punch' | 'techno' | 'rock' | 'soft';

export type NoteToken = string | null;
export type ChordToken = string[] | '-' | null;

export interface CompiledNote {
  hz: number;
  steps: number;
  vel: number;
  accent: boolean;
}

export interface CompiledChord {
  hz: number[];
  steps: number;
  vel: number;
}

export interface TrackSpec {
  bpm: number;
  loop: boolean;
  bassStyle: BassStyle;
  bassStyleB?: BassStyle;
  leadStyle: LeadStyle;
  leadStyleB?: LeadStyle;
  chordStyle: ChordStyle;
  chordStyleB?: ChordStyle;
  arpStyle?: ArpStyle;
  counterStyle?: LeadStyle;
  kickStyle?: KickStyle;
  swing?: number;
  sidechainDepth?: number;
  reverbMix?: number;
  delayMix?: number;
  sectionFilter?: number[];
  bassVol?: number;
  leadVol?: number;
  chordVol?: number;
  arpVol?: number;
  counterVol?: number;
  bass: NoteToken[];
  lead: NoteToken[];
  chord: ChordToken[];
  arp?: NoteToken[];
  counter?: NoteToken[];
  /**
   * 10-piece drum legend:
   * K=kick, k=ghost kick, S=snare, s=ghost snare, P=clap,
   * h=closed hat, H=open hat, T=high/mid tom, t=floor tom, C=crash, R=ride/shaker, .=rest
   */
  drums: string;
  perc?: string;
}

export interface TrackData {
  bpm: number;
  loop: boolean;
  length: number;
  bars: number;
  bassStyle: BassStyle;
  bassStyleB: BassStyle;
  leadStyle: LeadStyle;
  leadStyleB: LeadStyle;
  chordStyle: ChordStyle;
  chordStyleB: ChordStyle;
  arpStyle: ArpStyle;
  counterStyle: LeadStyle;
  kickStyle: KickStyle;
  swing: number;
  sidechainDepth: number;
  reverbMix: number;
  delayMix: number;
  sectionFilter: number[];
  bassVol: number;
  leadVol: number;
  chordVol: number;
  arpVol: number;
  counterVol: number;
  bass: (CompiledNote | null)[];
  lead: (CompiledNote | null)[];
  chord: (CompiledChord | null)[];
  arp: (CompiledNote | null)[];
  counter: (CompiledNote | null)[];
  drums: string;
  perc: string;
}

export interface MusicCatalogItem {
  id: MusicTrack;
  title: string;
  world: string;
  bpm: number;
  mood: string;
  bars?: number;
}

// ---------------------------------------------------------------------------
// Pitch Table & Expression-Aware Pattern Compiler
// ---------------------------------------------------------------------------

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_MAP: Record<string, string> = {
  Db: 'C#',
  Eb: 'D#',
  Gb: 'F#',
  Ab: 'G#',
  Bb: 'A#'
};

const NOTE_HZ: Record<string, number> = {};
for (let oct = 1; oct <= 7; oct++) {
  for (let i = 0; i < 12; i++) {
    const midi = (oct + 1) * 12 + i;
    NOTE_HZ[`${NOTE_NAMES[i]}${oct}`] = 440 * Math.pow(2, (midi - 69) / 12);
  }
}

export const hzOf = (name: string): number => {
  const clean = name.endsWith('!') || name.endsWith('?') ? name.slice(0, -1) : name;
  const normalized =
    clean.length === 3 && clean[1] === 'b'
      ? `${FLAT_MAP[clean.slice(0, 2)] ?? clean.slice(0, 2)}${clean[2]}`
      : clean;
  return NOTE_HZ[normalized] ?? 0;
};

const compileLine = (tokens: NoteToken[], targetLen: number): (CompiledNote | null)[] => {
  const out: (CompiledNote | null)[] = new Array(targetLen).fill(null);
  const len = Math.min(tokens.length, targetLen);
  for (let i = 0; i < len; i++) {
    const tok = tokens[i];
    if (!tok || tok === '-') continue;
    let vel = 1.0;
    let accent = false;
    let raw = tok;
    if (tok.endsWith('!')) {
      vel = 1.22;
      accent = true;
      raw = tok.slice(0, -1);
    } else if (tok.endsWith('?')) {
      vel = 0.56;
      raw = tok.slice(0, -1);
    }
    const hz = hzOf(raw);
    if (hz <= 0) continue;
    let steps = 1;
    while (i + steps < len && tokens[i + steps] === '-') {
      steps++;
    }
    out[i] = { hz, steps, vel, accent };
  }
  return out;
};

const compileChords = (tokens: ChordToken[], targetLen: number): (CompiledChord | null)[] => {
  const out: (CompiledChord | null)[] = new Array(targetLen).fill(null);
  const len = Math.min(tokens.length, targetLen);
  for (let i = 0; i < len; i++) {
    const tok = tokens[i];
    if (!tok || tok === '-') continue;
    const hz: number[] = [];
    for (const n of tok) {
      const f = hzOf(n);
      if (f > 0) hz.push(f);
    }
    if (hz.length === 0) continue;
    let steps = 1;
    while (i + steps < len && tokens[i + steps] === '-') {
      steps++;
    }
    out[i] = { hz, steps, vel: 1.0 };
  }
  return out;
};

const restBar = (bars = 1): NoteToken[] => new Array(bars * 16).fill(null);

const stabBar = (chord: string[], steps: number[], tieLen = 0): ChordToken[] => {
  const bar: ChordToken[] = new Array(16).fill(null);
  for (const s of steps) {
    if (s >= 0 && s < 16) {
      bar[s] = chord;
      for (let t = 1; t <= tieLen && s + t < 16; t++) {
        bar[s + t] = '-';
      }
    }
  }
  return bar;
};

const padBar = (chord: string[]): ChordToken[] => stabBar(chord, [0], 15);

const splitChordBar = (
  a: string[],
  stepsA: number[],
  b: string[],
  stepsB: number[],
  tieLen = 0
): ChordToken[] => {
  const bar: ChordToken[] = new Array(16).fill(null);
  for (const s of stepsA) {
    if (s >= 0 && s < 8) {
      bar[s] = a;
      for (let t = 1; t <= tieLen && s + t < 8; t++) bar[s + t] = '-';
    }
  }
  for (const s of stepsB) {
    if (s >= 8 && s < 16) {
      bar[s] = b;
      for (let t = 1; t <= tieLen && s + t < 16; t++) bar[s + t] = '-';
    }
  }
  return bar;
};

const splitPadBar = (a: string[], b: string[]): ChordToken[] =>
  splitChordBar(a, [0], b, [8], 7);

/** Build a rhythmic, velocity-shaded arpeggio motif (spaces & dynamics instead of flat 16th spam). */
const arpFill = (motif: NoteToken[], count = 16): NoteToken[] => {
  const out: NoteToken[] = [];
  for (let i = 0; i < count; i++) out.push(motif[i % motif.length]);
  return out;
};

const compileTrack = (spec: TrackSpec): TrackData => {
  const length = spec.bass.length;
  const bars = Math.max(1, Math.round(length / 16));
  const defaultFilter = new Array(bars).fill(1.0);
  const drums =
    spec.drums.length >= length
      ? spec.drums.slice(0, length)
      : spec.drums.padEnd(length, '.');
  const percRaw = spec.perc ?? '.'.repeat(length);
  const perc =
    percRaw.length >= length ? percRaw.slice(0, length) : percRaw.padEnd(length, '.');

  return {
    bpm: spec.bpm,
    loop: spec.loop,
    length,
    bars,
    bassStyle: spec.bassStyle,
    bassStyleB: spec.bassStyleB ?? spec.bassStyle,
    leadStyle: spec.leadStyle,
    leadStyleB: spec.leadStyleB ?? spec.leadStyle,
    chordStyle: spec.chordStyle,
    chordStyleB: spec.chordStyleB ?? spec.chordStyle,
    arpStyle: spec.arpStyle ?? 'pluck',
    counterStyle: spec.counterStyle ?? 'synth',
    kickStyle: spec.kickStyle ?? 'punch',
    swing: spec.swing ?? 0,
    sidechainDepth: spec.sidechainDepth ?? 0.22,
    reverbMix: spec.reverbMix ?? 0.32,
    delayMix: spec.delayMix ?? 0.24,
    sectionFilter: spec.sectionFilter && spec.sectionFilter.length > 0 ? spec.sectionFilter : defaultFilter,
    bassVol: spec.bassVol ?? 0.28,
    leadVol: spec.leadVol ?? 0.145,
    chordVol: spec.chordVol ?? 0.068,
    arpVol: spec.arpVol ?? 0.056,
    counterVol: spec.counterVol ?? 0.095,
    bass: compileLine(spec.bass, length),
    lead: compileLine(spec.lead, length),
    chord: compileChords(spec.chord, length),
    arp: spec.arp ? compileLine(spec.arp, length) : new Array(length).fill(null),
    counter: spec.counter ? compileLine(spec.counter, length) : new Array(length).fill(null),
    drums,
    perc
  };
};

// ---------------------------------------------------------------------------
// Extended Modern-Retro Chord Dictionary (7ths, 9ths, 6ths, Power Chords)
// ---------------------------------------------------------------------------

const CH = {
  C: ['C3', 'E3', 'G3'],
  Cmaj7: ['C3', 'E3', 'G3', 'B3'],
  Cm: ['C3', 'D#3', 'G3'],
  Cm7: ['C3', 'D#3', 'G3', 'A#3'],
  Csm: ['C#3', 'E3', 'G#3'],
  Csm7: ['C#3', 'E3', 'G#3', 'B3'],
  D: ['D3', 'F#3', 'A3'],
  D6: ['D3', 'F#3', 'A3', 'B3'],
  D7: ['D3', 'F#3', 'A3', 'C4'],
  Dm: ['D3', 'F3', 'A3'],
  Dm7: ['D3', 'F3', 'A3', 'C4'],
  Dm9: ['D3', 'F3', 'A3', 'E4'],
  Eb: ['D#3', 'G3', 'A#3'],
  E: ['E3', 'G#3', 'B3'],
  E7: ['E3', 'G#3', 'B3', 'D4'],
  Em: ['E3', 'G3', 'B3'],
  Em7: ['E3', 'G3', 'B3', 'D4'],
  Em9: ['E3', 'G3', 'B3', 'F#4'],
  F: ['F3', 'A3', 'C4'],
  Fm: ['F3', 'G#3', 'C4'],
  Fmaj7: ['F3', 'A3', 'C4', 'E4'],
  Fsm: ['F#3', 'A3', 'C#4'],
  Fsm7: ['F#3', 'A3', 'C#4', 'E4'],
  G: ['G3', 'B3', 'D4'],
  G6: ['G3', 'B3', 'D4', 'E4'],
  G7: ['G3', 'B3', 'D4', 'F4'],
  Gm: ['G3', 'A#3', 'D4'],
  Gm7: ['G3', 'A#3', 'D4', 'F4'],
  Ab: ['G#3', 'C4', 'D#4'],
  A: ['A2', 'C#3', 'E3'],
  A7: ['A2', 'C#3', 'E3', 'G3'],
  Am: ['A3', 'C4', 'E4'],
  AmLow: ['A2', 'C3', 'E3'],
  Am7: ['A3', 'C4', 'E4', 'G4'],
  Am9: ['A3', 'C4', 'E4', 'B4'],
  Bb: ['A#2', 'D3', 'F3'],
  Bbmaj7: ['A#2', 'D3', 'F3', 'A3'],
  B: ['B2', 'D#3', 'F#3'],
  B7: ['B2', 'D#3', 'F#3', 'A3'],
  Bm: ['B2', 'D3', 'F#3'],
  Bm7: ['B2', 'D3', 'F#3', 'A3'],
  // Punchy rock/metal power chords (Root + 5th + Octave)
  Em5: ['E3', 'B3', 'E4'],
  F5: ['F3', 'C4', 'F4'],
  G5: ['G3', 'D4', 'G4'],
  A5: ['A2', 'E3', 'A3'],
  B5: ['B2', 'F#3', 'B3'],
  C5: ['C3', 'G3', 'C4'],
  D5: ['D3', 'A3', 'D4'],
  Dm5: ['D3', 'A3', 'D4'],
  Bb5: ['A#2', 'F3', 'A#3'],
  Eb5: ['D#3', 'A#3', 'D#4'],
  Fsm5: ['F#3', 'C#4', 'F#4']
};

const _ = null;

// ---------------------------------------------------------------------------
// 17 Upgraded Modern-Retro Compositions
// ---------------------------------------------------------------------------

const RAW_TRACKS: Record<MusicTrackExt, TrackSpec> = {
  // 1. TITLE — "Neon Rain Title" (128 steps, 122 BPM, E minor)
  // A (Bars 1-4): Atmospheric SoR4 rain-slick synthwave intro (Reese + lush pads + delay bells)
  // B (Bars 5-8): Punchy electro-funk slap-bass drop + soaring supersaw brass main hook!
  title: {
    bpm: 122,
    loop: true,
    bassStyle: 'sub_reese',
    bassStyleB: 'electro_funk',
    leadStyle: 'bell',
    leadStyleB: 'brass',
    chordStyle: 'pad',
    chordStyleB: 'house',
    arpStyle: 'pluck',
    counterStyle: 'supersaw',
    kickStyle: 'punch',
    swing: 0.045,
    sidechainDepth: 0.30,
    reverbMix: 0.42,
    delayMix: 0.30,
    sectionFilter: [0.72, 0.80, 0.90, 1.05, 1.08, 1.14, 1.22, 1.28],
    bassVol: 0.29,
    leadVol: 0.15,
    chordVol: 0.072,
    arpVol: 0.052,
    counterVol: 0.085,
    bass: [
      // Section A: Moody neon synthwave build
      'E2', '-', '-', '-',  '-', '-', 'E2?', 'G2?',   'C2', '-', '-', '-',  '-', '-', 'B1?', 'C2?',
      'D2', '-', '-', '-',  '-', '-', 'A2?', 'D2?',   'B1', '-', '-', '-',  'B1', 'D#2', 'F#2', 'A2',
      'E2', '-', _, 'E3?',  'E2', '-', 'G2', _,       'C2', '-', _, 'C3?',  'C2', '-', 'G2', _,
      'D2', '-', _, 'D3?',  'D2', '-', 'A2', 'G2',    'B1!', _, 'B2!', _,   'A2', 'G2', 'F#2', 'D#2',
      // Section B: Iconic Streets of Grump slap-bass electro-funk DROP!
      'E2!', 'E2?', 'E3!', 'E2',  _, 'G2', 'A2', 'B2',   'C2!', 'C2?', 'C3!', 'C2',  _, 'G2', 'A2', 'B2',
      'D2!', 'D2?', 'D3!', 'D2',  _, 'A2', 'G2', 'F#2',  'B1!', _, 'B2!', 'B1',     'F#2', 'G2', 'A2', 'B2',
      'E2!', 'E2?', 'E3!', 'E2',  _, 'B2', 'A2', 'G2',   'C2!', 'C2?', 'C3!', 'C2',  _, 'E2', 'G2', 'A2',
      'A2!', 'A2?', 'A3!', 'G2',  'F#2', _, 'D2', 'F#2', 'B1!', _, 'B2!', 'A2',     'G2', 'F#2', 'E2', 'D#2'
    ],
    lead: [
      // Section A: Shimmering raindrop bell call
      'B4', '-', '-', '-',  'E5', '-', 'D5', 'B4',   'G4', '-', '-', '-',  '-', _, _, _,
      'A4', '-', '-', 'C5', 'B4', '-', 'A4', 'F#4',  'B4', '-', '-', '-',  _, _, _, _,
      'B4', '-', 'E5', '-', 'G5', '-', 'F#5', 'E5',  'G5', '-', 'E5', '-', 'C5', '-', _, _,
      'F#5', '-', 'D5', '-', 'A4', '-', 'D5', 'F#5', 'B5!', '-', 'F#5', '-', 'D#5', '-', _, _,
      // Section B: Soaring anthemic synth-brass hook
      'E5!', '-', _, 'E5',  'G5!', '-', 'F#5', 'E5',  'D5', 'E5', 'G5!', '-',  'E5', 'D5', 'B4', _,
      'F#5!', '-', _, 'D5', 'A4', '-', 'D5', 'F#5',   'B5!', '-', 'A5', 'F#5', 'D#5', 'B4', '-', _,
      'E5!', '-', 'G5', 'A5', 'B5!', '-', 'A5', 'G5', 'G5', '-', 'E5', 'D5',   'C5', 'D5', 'E5', 'G5',
      'A5!', '-', 'G5', 'F#5', 'D5', '-', 'F#5', 'A5', 'B5!', '-', 'A5', 'F#5', 'D#5', 'B4', '-', _
    ],
    chord: [
      ...splitPadBar(CH.Em9, CH.Cmaj7),
      ...splitPadBar(CH.D6, CH.B7),
      ...splitPadBar(CH.Em9, CH.Cmaj7),
      ...splitChordBar(CH.D6, [0], CH.B7, [8, 12], 5),
      // Section B: Punchy offbeat house-funk stabs
      ...splitChordBar(CH.Em9, [0, 3, 6], CH.Cmaj7, [8, 11, 14], 1),
      ...splitChordBar(CH.D6, [0, 3, 6], CH.B7, [8, 10, 12, 14], 1),
      ...splitChordBar(CH.Em7, [0, 3, 6], CH.Cmaj7, [8, 11, 14], 1),
      ...splitChordBar(CH.Am7, [0, 3], CH.B7, [8, 11, 14], 1)
    ],
    arp: [
      // Sparse syncopated delay plucks (let ping-pong delay fill the air!)
      'E4?', _, _, 'B4',  _, _, 'G4?', _,   'C4?', _, _, 'G4',  _, _, 'E4?', _,
      'D4?', _, _, 'A4',  _, _, 'F#4?', _,  'B3?', _, _, 'F#4', _, _, 'D#4?', _,
      'E4?', _, 'G4', _,  'B4', _, _, 'E5?', 'C4?', _, 'E4', _, 'G4', _, _, 'B4?',
      'D4?', _, 'F#4', _, 'A4', _, 'D5', _,  'B3', _, 'D#4', 'F#4', 'B4!', _, _, _,
      'E4', _, 'B4?', _,  'G4', _, 'E5?', _, 'C4', _, 'G4?', _, 'E4', _, 'B4?', _,
      'D4', _, 'A4?', _,  'F#4', _, 'D5?', _, 'B3', _, 'F#4?', _, 'D#4', _, 'B4', _,
      'E4', _, 'B4?', 'G4', _, 'E5', _, 'B4?', 'C4', _, 'G4?', 'E4', _, 'B4', _, 'G4?',
      'A4', _, 'E5?', 'C5', 'D4', _, 'A4', _, 'B3', _, 'F#4', 'A4', 'B4!', _, _, _
    ],
    counter: [
      ...restBar(4),
      // B-section lush harmony answer
      _, _, _, _,  'B4', '-', '-', '-',  'G4', '-', '-', '-',  _, _, _, _,
      _, _, _, _,  'F#4', '-', '-', '-', 'F#4', '-', 'A4', '-', 'B4', '-', _, _,
      'G5', '-', '-', '-', 'E5', '-', '-', '-', 'E5', '-', '-', '-', 'C5', '-', _, _,
      'C5', '-', 'E5', '-', 'A4', '-', 'D5', '-', 'F#5', '-', 'D#5', '-', 'B4', '-', _, _
    ],
    drums:
      'K.......k.......' +
      'K.......k...t.t.' +
      'K...S..sk..KS..s' +
      'K...S..sk.K.TTSS' +
      'K..hS.shK.K.S.sh' +
      'K..hS.shK.K.STtS' +
      'K..hS.shK.K.S.sh' +
      'K..hS.shK.K.TTSt',
    perc:
      '..R...R...R...R.' +
      '..R...R...R.....' +
      'C.H...H...H...H.' +
      '..H...H...H.P..C' +
      'C.H.P.H...H.P.H.' +
      '..H.P.H...H.P.H.' +
      'C.H.P.H...H.P.H.' +
      '..H.P.H...H.P..C'
  },

  // 2. SELECT — "Player Select Groove" (64 steps, 126 BPM, A Dorian electro-funk)
  select: {
    bpm: 126,
    loop: true,
    bassStyle: 'electro_funk',
    leadStyle: 'synth',
    leadStyleB: 'brass',
    chordStyle: 'house',
    arpStyle: 'pluck',
    kickStyle: 'punch',
    swing: 0.06,
    sidechainDepth: 0.26,
    reverbMix: 0.24,
    delayMix: 0.22,
    sectionFilter: [0.95, 1.02, 1.12, 1.18],
    bassVol: 0.29,
    leadVol: 0.145,
    chordVol: 0.068,
    arpVol: 0.048,
    bass: [
      'A2!', 'A2?', _, 'A3!',  _, 'G2', 'A2', 'C3',    'D2!', 'D2?', _, 'D3!',  _, 'C3', 'A2', 'G2',
      'F2!', 'F2?', _, 'F3!',  _, 'E2', 'F2', 'G2',    'G2!', _, 'B2', 'G2',    'E2!', 'G#2', 'B2', 'E3',
      'A2!', 'A2?', _, 'A3!',  _, 'G2', 'A2', 'C3',    'D2!', 'D2?', _, 'D3!',  _, 'A2', 'C3', 'D3',
      'F2!', _, 'F3!', 'E2',   'D2', _, 'G2!', 'B2',   'E2!', 'E2?', 'B2', 'D3', 'E3!', 'D3', 'B2', 'G#2'
    ],
    lead: [
      'E5!', _, 'G5', 'E5',   'C5', _, 'D5', 'E5',     'F5!', _, 'A5', 'F5',    'D5', 'E5', 'C5', _,
      'A4', _, 'C5', 'D5',    'E5', 'F5', 'E5', 'C5',  'D5!', _, 'G5', 'D5',    'E5', 'B4', 'G#4', _,
      'A5!', '-', 'G5', 'E5', 'C5', _, 'D5', 'E5',     'A5!', '-', 'G5', 'F5',  'D5', _, 'C5', 'D5',
      'E5!', _, 'G5', 'A5',   'G5', 'E5', 'D5', 'B4',  'E5!', '-', 'G#5', 'B5', 'A5', 'G#5', 'E5', _
    ],
    chord: [
      ...splitChordBar(CH.Am9, [2, 6], CH.Dm9, [10, 14], 1),
      ...splitChordBar(CH.Fmaj7, [2, 6], CH.E7, [12, 14], 1),
      ...splitChordBar(CH.Am7, [0, 3, 6], CH.Dm7, [8, 11, 14], 1),
      ...splitChordBar(CH.Fmaj7, [2, 6], CH.E7, [10, 12, 14], 1)
    ],
    arp: [
      _, 'A4?', _, 'E5',  _, 'G5?', _, _,   _, 'D4?', _, 'A4',  _, 'C5?', _, _,
      _, 'F4?', _, 'C5',  _, 'E5?', _, _,   _, 'G4?', _, 'D5',  'E4', _, 'B4', _,
      'A4?', _, 'E5', _,  'G5', _, 'C5?', _, 'D4?', _, 'A4', _, 'F5', _, 'C5?', _,
      'F4?', _, 'C5', _,  'G4', _, 'D5', _,  'E4', _, 'G#4', 'B4', 'E5!', _, _, _
    ],
    drums:
      'K.h.S.shK.K.S.h.' +
      'K.h.S.shK.K.STtS' +
      'K.h.S.shK.K.S.sh' +
      'K.h.S.shK.K.STTS',
    perc:
      'C.H.P.H...H.P.H.' +
      '..H.P.H...H.P..H' +
      'C.H.P.H...H.P.H.' +
      '..H.P.H...H.P..C'
  },

  // 3. GLASGOW STREET — "Sauchiehall Strut" (128 steps, 130 BPM, A minor Scottish Pentatonic)
  // World 1 Glasgow: Gritty electro-punk / modern synth-rock drive with anthemic soaring chorus!
  glasgow_street: {
    bpm: 130,
    loop: true,
    bassStyle: 'electro_funk',
    bassStyleB: 'rock',
    leadStyle: 'guitar',
    leadStyleB: 'brass',
    chordStyle: 'power_chords',
    chordStyleB: 'house',
    arpStyle: 'pluck',
    counterStyle: 'supersaw',
    kickStyle: 'rock',
    swing: 0.04,
    sidechainDepth: 0.26,
    reverbMix: 0.30,
    delayMix: 0.24,
    sectionFilter: [0.92, 0.98, 1.04, 1.12, 1.14, 1.20, 1.24, 1.30],
    bassVol: 0.30,
    leadVol: 0.15,
    chordVol: 0.072,
    arpVol: 0.046,
    counterVol: 0.09,
    bass: [
      // Section A: Gritty electro-punk strut (Am -> G -> F -> G -> Am -> C -> F -> E7)
      'A2!', 'A2?', _, 'A3!',  _, 'E2', 'G2', 'A2',    'G2!', 'G2?', _, 'G3!',  _, 'D2', 'E2', 'G2',
      'F2!', 'F2?', _, 'F3!',  _, 'C2', 'F2', 'G2',    'G2!', _, 'G3', 'G2',    'D2', 'E2', 'G2', 'B2',
      'A2!', 'A2', 'A3', 'A2', 'G2', 'A2', 'C3', 'D3', 'C2!', 'C2', 'C3', 'C2', 'G2', 'A2', 'C3', 'E3',
      'F2!', 'F2', 'F3', 'F2', 'C2', 'F2', 'G2', 'A2', 'E2!', _, 'E3!', 'E2',   'G#2', 'A2', 'B2', 'G#2',
      // Section B: Anthemic Glasgow street-rock chorus (Am -> C -> F -> G -> Dm -> C -> G -> E7!)
      'A2!', 'A2', 'E2', 'A2', 'G2', 'A2', 'C3', 'A2', 'C2!', 'C2', 'G2', 'C3', 'B2', 'A2', 'G2', 'E2',
      'F2!', 'F2', 'C3', 'F2', 'E2', 'F2', 'A2', 'F2', 'G2!', 'G2', 'D3', 'G2', 'F2', 'E2', 'D2', 'B1',
      'D2!', 'D2', 'A2', 'D3', 'C3', 'A2', 'F2', 'D2', 'C2!', 'C2', 'G2', 'C3', 'B2', 'G2', 'E2', 'C2',
      'G2!', 'G2', 'D3', 'G2', 'A2', 'G2', 'F2', 'D2', 'E2!', 'E2', 'B2', 'E3', 'D3', 'B2', 'G#2', 'E2'
    ],
    lead: [
      // Section A: Swaggering Scottish-pentatonic electro-punk hook
      'A4!', _, 'C5', 'D5',   'E5!', '-', 'G5', 'E5',  'D5', _, 'C5', 'D5',    'E5', 'D5', 'C5', 'A4',
      'C5!', _, 'A4', 'C5',   'D5!', '-', 'E5', 'G5',  'A5!', '-', 'G5', 'E5', 'D5', 'C5', 'D5', _,
      'E5!', '-', 'G5', 'A5', '-', 'G5', 'E5', 'C5',   'E5!', '-', 'G5', 'A5', '-', 'G5', 'E5', 'D5',
      'C5!', '-', 'D5', 'E5', 'G5', '-', 'E5', 'D5',   'B4!', '-', 'E5', 'D5', 'B4', 'G#4', 'E4', _,
      // Section B: Anthemic soaring dual-lead chorus!
      'A5!', '-', 'G5', 'E5', 'C5', '-', 'D5', 'E5',   'G5!', '-', 'E5', 'C5', 'D5', '-', 'E5', 'G5',
      'A5!', '-', 'C6', 'A5', 'G5', '-', 'F5', 'E5',   'D5!', '-', 'G5', 'A5', 'B5', '-', 'G5', _,
      'F5!', '-', 'A5', 'G5', 'F5', 'E5', 'D5', 'C5',  'E5!', '-', 'G5', 'A5', 'G5', '-', 'E5', 'C5',
      'D5!', '-', 'G5', 'B5', 'A5', 'G5', 'F5', 'D5',  'E5!', '-', 'G#5', 'B5', 'E6!', '-', 'B5', _
    ],
    chord: [
      ...splitChordBar(CH.A5, [0, 3, 6], CH.G5, [8, 11, 14], 1),
      ...splitChordBar(CH.F5, [0, 3, 6], CH.G5, [8, 11, 14], 1),
      ...splitChordBar(CH.A5, [0, 3, 6], CH.C5, [8, 11, 14], 1),
      ...splitChordBar(CH.F5, [0, 3, 6], CH.E7, [8, 11, 14], 1),
      // Section B: Open anthemic house/synth-rock chords
      ...splitChordBar(CH.Am7, [0, 2, 6], CH.Cmaj7, [8, 10, 14], 1),
      ...splitChordBar(CH.Fmaj7, [0, 2, 6], CH.G6, [8, 10, 14], 1),
      ...splitChordBar(CH.Dm7, [0, 2, 6], CH.C, [8, 10, 14], 1),
      ...splitChordBar(CH.G, [0, 2, 6], CH.E7, [8, 10, 12, 14], 1)
    ],
    arp: [
      ...restBar(2),
      'A4?', _, 'E5', _,  'C5?', _, 'G5', _,   'C5?', _, 'G5', _,  'E5?', _, 'B5', _,
      'F4?', _, 'C5', _,  'A4?', _, 'E5', _,   'E4', _, 'B4', _,   'G#4', _, 'E5', _,
      'A4', _, 'E5?', 'C5', _, 'A5?', _, 'E5', 'C5', _, 'G5?', 'E5', _, 'C6?', _, 'G5',
      'F4', _, 'C5?', 'A4', _, 'F5?', _, 'C5', 'G4', _, 'D5?', 'B4', _, 'G5?', _, 'D5',
      'D4', _, 'A4?', 'F4', _, 'D5?', _, 'A4', 'C4', _, 'G4?', 'E4', _, 'C5?', _, 'G4',
      'G4', _, 'D5?', 'B4', _, 'G5', _, _,     'E4', _, 'G#4', 'B4', 'E5!', _, _, _
    ],
    counter: [
      ...restBar(4),
      'C5', '-', '-', '-',  'E5', '-', '-', '-',  'E5', '-', '-', '-',  'G5', '-', _, _,
      'F5', '-', '-', '-',  'A5', '-', 'G5', '-', 'B5', '-', '-', '-',  'G5', '-', _, _,
      'A4', '-', 'D5', '-', 'F5', '-', '-', '-',  'C5', '-', 'E5', '-', 'G5', '-', _, _,
      'B4', '-', 'D5', '-', 'G5', '-', '-', '-',  'G#5', '-', 'B5', '-', 'G#5', '-', _, _
    ],
    drums:
      'K.h.S.shK.K.S.h.' +
      'K.h.S.shK.K.S.Tt' +
      'K.h.S.shK.K.S.sh' +
      'K.h.S.shK.K.STtS' +
      'K.hKS.h.K.K.S.sh' +
      'K.hKS.h.K.K.S.Tt' +
      'K.hKS.h.K.K.S.sh' +
      'K.hKS.h.K.KKTTSS',
    perc:
      'C.H.P.H...H.P.H.' +
      '..H.P.H...H.P.H.' +
      'C.H.P.H...H.P.H.' +
      '..H.P.H...H.P..C' +
      'C.R.P.R.R.R.P.R.' +
      '..R.P.R.R.R.P.H.' +
      'C.R.P.R.R.R.P.R.' +
      '..R.P.R.R.R.P..C'
  },

  // 4. GLASGOW SUBWAY — "Clockwork Subcrawl" (128 steps, 138 BPM, D minor)
  // World 1 Glasgow: Kinetic breakbeat electro-rock tunnel rush + sweeping resonant chorus!
  glasgow_subway: {
    bpm: 138,
    loop: true,
    bassStyle: 'slap',
    bassStyleB: 'acid',
    leadStyle: 'synth',
    leadStyleB: 'guitar',
    chordStyle: 'stabs',
    chordStyleB: 'power_chords',
    arpStyle: 'acid_seq',
    counterStyle: 'brass',
    kickStyle: 'punch',
    swing: 0.02,
    sidechainDepth: 0.28,
    reverbMix: 0.28,
    delayMix: 0.26,
    sectionFilter: [0.88, 0.96, 1.05, 1.15, 1.10, 1.18, 1.26, 1.36],
    bassVol: 0.29,
    leadVol: 0.145,
    chordVol: 0.066,
    arpVol: 0.052,
    counterVol: 0.09,
    bass: [
      // Section A: Syncopated underground breakbeat slap groove
      'D2!', 'D2?', _, 'D3!',  _, 'F2', 'G2', _,     'D2!', _, 'D3', 'C3',    'A2', 'G2', 'F2', 'E2',
      'Bb1!', 'Bb1?', _, 'Bb2!', _, 'D2', 'F2', _,   'C2!', 'C2?', _, 'C3!',  _, 'G2', 'A2', 'C3',
      'D2!', _, 'D3', 'D2',    'F2', 'G2', 'A2', _,  'F2!', 'F2?', _, 'F3!',  _, 'E2', 'F2', 'G2',
      'G2!', 'G2?', _, 'G3!',  _, 'F2', 'E2', 'D2',  'A1!', _, 'A2!', 'C#2',  'E2', 'G2', 'A2', 'C#3',
      // Section B: Acid-rock tunnel surge (Gm -> Dm -> Bb -> A7 -> Dm -> F -> G -> A7!)
      'G2!', 'G2', 'G3!', 'G2', 'A#2', 'G2', 'D3', 'G2', 'D2!', 'D2', 'D3!', 'D2', 'F2', 'D2', 'A2', 'D2',
      'Bb1!', 'Bb1', 'Bb2!', 'Bb1', 'D2', 'F2', 'A2', 'F2', 'A1!', 'A1', 'A2!', 'A1', 'E2', 'G2', 'A2', 'C#3',
      'D2!', 'D2', 'D3!', 'C3', 'A2', 'G2', 'F2', 'D2',  'F2!', 'F2', 'F3!', 'E3', 'C3', 'A2', 'F2', 'A2',
      'G2!', 'G2', 'G3!', 'F3', 'D3', 'A#2', 'G2', 'F2', 'A1!', 'A1', 'A2!', 'C#3', 'E3!', 'C#3', 'A2', 'G2'
    ],
    lead: [
      // Section A: Tight kinetic tunnel riff
      'D5!', _, 'F5', 'D5',   'G5!', '-', 'F5', 'D5',  'A5!', _, 'F5', 'D5',   'C5', 'D5', 'F5', _,
      'A#4!', _, 'D5', 'F5',  'D5', '-', 'F5', 'G5',   'E5!', _, 'G5', 'C6',   'A5', 'G5', 'E5', 'C5',
      'D5!', 'F5', 'A5!', '-', 'G5', 'F5', 'E5', 'D5', 'F5!', 'A5', 'C6!', '-', 'A5', 'F5', 'C5', _,
      'G5!', _, 'A#5', 'G5',  'F5', 'E5', 'D5', _,     'E5!', 'C#5', 'A4', 'C#5', 'E5', 'G5', 'A5!', '-',
      // Section B: Urgent overdriven electro-rock rush!
      'A#5!', '-', 'A5', 'G5', 'D5', '-', 'G5', 'A#5', 'A5!', '-', 'F5', 'D5', 'F5', '-', 'A5', _,
      'A#5!', '-', 'G5', 'F5', 'D5', 'F5', 'A#5', 'A5', 'E5!', '-', 'G5', 'A5', 'C#6!', '-', 'A5', _,
      'D6!', '-', 'C6', 'A5',  'F5', '-', 'A5', 'D6',  'C6!', '-', 'A5', 'F5', 'C5', '-', 'F5', 'A5',
      'A#5!', '-', 'A5', 'G5', 'F5', 'E5', 'D5', 'F5', 'E5!', 'A5', 'C#6', 'E6!', 'D6', 'C#6', 'A5', _
    ],
    chord: [
      ...stabBar(CH.Dm7, [0, 3, 6, 10, 14], 1),
      ...splitChordBar(CH.Bbmaj7, [0, 3, 6], CH.C, [8, 11, 14], 1),
      ...splitChordBar(CH.Dm7, [0, 3, 6], CH.Fmaj7, [8, 11, 14], 1),
      ...splitChordBar(CH.Gm7, [0, 3, 6], CH.A7, [8, 10, 12, 14], 0),
      // Section B: Driving power chords
      ...splitChordBar(CH.Gm, [0, 3, 6], CH.Dm5, [8, 11, 14], 1),
      ...splitChordBar(CH.Bb5, [0, 3, 6], CH.A7, [8, 11, 14], 1),
      ...splitChordBar(CH.Dm5, [0, 3, 6], CH.F5, [8, 11, 14], 1),
      ...splitChordBar(CH.Gm, [0, 3, 6], CH.A7, [8, 10, 12, 14], 0)
    ],
    arp: [
      'D4?', _, _, 'A4',  _, 'F4?', _, _,   'D4?', _, _, 'C5',  _, 'A4?', _, _,
      'A#3?', _, _, 'F4', _, 'D4?', _, _,   'C4?', _, _, 'G4',  _, 'E4?', _, _,
      'D4', _, 'A4?', _,  'F4', _, 'D5?', _, 'F4', _, 'C5?', _, 'A4', _, 'F5?', _,
      'G4', _, 'D5?', _,  'A#4', _, _, _,   'A4', _, 'C#5', 'E5', 'A5!', _, _, _,
      'G4', _, 'A#4!', 'D5', _, 'G5?', _, 'D5', 'D4', _, 'F4!', 'A4', _, 'D5?', _, 'A4',
      'A#3', _, 'D4!', 'F4', _, 'A#4?', _, 'F4', 'A3', _, 'C#4!', 'E4', _, 'A4', _, 'G4',
      'D4', _, 'A4!', 'F4', _, 'D5', _, 'A4',   'F4', _, 'C5!', 'A4', _, 'F5', _, 'C5',
      'G4', _, 'D5!', 'A#4', _, 'G5', _, 'D5',  'A4', 'C#5', 'E5!', 'G5', 'A5!', _, _, _
    ],
    counter: [
      ...restBar(4),
      'D5', '-', '-', '-',  'G5', '-', '-', '-',  'F5', '-', '-', '-',  'D5', '-', _, _,
      'F5', '-', '-', '-',  'D5', '-', '-', '-',  'C#5', '-', 'E5', '-', 'A5', '-', _, _,
      'A5', '-', '-', '-',  'F5', '-', '-', '-',  'A5', '-', '-', '-',  'F5', '-', _, _,
      'G5', '-', 'A#5', '-', 'G5', '-', '-', '-', 'A5', '-', 'G5', '-', 'E5', '-', _, _
    ],
    drums:
      'K.h.S.sh.hK.S.h.' +
      'K.h.S.sh.KK.S.h.' +
      'K.h.S.sh.hK.S.sh' +
      'K.K.S.sh.hK.STtS' +
      'K.hKS..h.hK.S.sh' +
      'K.hKS..h.KK.S.Tt' +
      'K.hKS..h.hK.S.sh' +
      'K.K.S.sK.KK.TTSS',
    perc:
      'C..h..h.H...h.H.' +
      '...h..h.H...h.H.' +
      'C..h..h.H...h.H.' +
      '...h..h.H..P...C' +
      'C.H.P.H.R.H.P.H.' +
      '..H.P.H.R.H.P.H.' +
      'C.H.P.H.R.H.P.H.' +
      '..H.P.H.R.H.P..C'
  },

  // 5. BERLIN STREET — "Kotti & Späti Midnight" (128 steps, 132 BPM, E minor)
  // World 2 Berlin: Sleek modern nocturnal electro-house / synthwave with kick-pumped octave bass!
  berlin_street: {
    bpm: 132,
    loop: true,
    bassStyle: 'synth',
    bassStyleB: 'electro_funk',
    leadStyle: 'synth',
    leadStyleB: 'supersaw',
    chordStyle: 'house',
    chordStyleB: 'strings',
    arpStyle: 'pluck',
    counterStyle: 'bell',
    kickStyle: 'techno',
    swing: 0.04,
    sidechainDepth: 0.40,
    reverbMix: 0.36,
    delayMix: 0.30,
    sectionFilter: [0.85, 0.94, 1.02, 1.12, 1.12, 1.20, 1.28, 1.32],
    bassVol: 0.29,
    leadVol: 0.145,
    chordVol: 0.075,
    arpVol: 0.048,
    counterVol: 0.088,
    bass: [
      // Section A: Hypnotic Berlin midnight offbeat octave house pulse (Em -> C -> D -> Bm/D)
      'E2!', _, 'E3!', _,  'E2', _, 'G2', 'B2',   'E2!', _, 'E3!', _,  'E2', _, 'D3', 'B2',
      'C2!', _, 'C3!', _,  'C2', _, 'E2', 'G2',   'C2!', _, 'C3!', _,  'C2', _, 'G2', 'B2',
      'D2!', _, 'D3!', _,  'D2', _, 'F#2', 'A2',  'D2!', _, 'D3!', _,  'D2', _, 'A2', 'F#2',
      'B1!', _, 'B2!', _,  'B1', _, 'D2', 'F#2',  'D2!', _, 'A2', 'D3', 'B2', 'A2', 'G2', 'F#2',
      // Section B: Euphoric Kreuzberg rooftop chorus (C -> D -> Em -> G -> Am -> Bm -> C -> D!)
      'C2!', _, 'C3!', _,  'C2', _, 'G2', 'C3',   'D2!', _, 'D3!', _,  'D2', _, 'A2', 'D3',
      'E2!', _, 'E3!', _,  'E2', _, 'B2', 'E3',   'G2!', _, 'G3!', _,  'G2', _, 'D3', 'B2',
      'A1!', _, 'A2!', _,  'A1', _, 'E2', 'A2',   'B1!', _, 'B2!', _,  'B1', _, 'F#2', 'B2',
      'C2!', _, 'C3!', _,  'C2', _, 'G2', 'C3',   'D2!', _, 'D3!', 'A2', 'F#2', 'G2', 'A2', 'B2'
    ],
    lead: [
      // Section A: Iconic nocturnal Berlin anthem
      'B4', '-', 'E5!', '-', 'G5', '-', 'F#5', 'E5', 'D5', _, 'E5', '-',   'B4', '-', _, _,
      'C5', '-', 'E5!', '-', 'G5', '-', 'A5', 'G5',  'E5', '-', 'C5', '-', 'E5', 'G5', 'A5', _,
      'F#5!', '-', 'A5', '-', 'B5!', '-', 'A5', 'F#5', 'D5', '-', 'F#5', 'A5', 'G5', 'F#5', 'E5', _,
      'D5', '-', 'B4', '-',  'F#5', '-', 'E5', 'D5', 'B4', '-', 'D5', 'E5', 'F#5', 'E5', 'D5', _,
      // Section B: Euphoric supersaw chorus lift!
      'G5!', '-', 'E5', '-', 'C5', '-', 'E5', 'G5',  'A5!', '-', 'F#5', '-', 'D5', '-', 'F#5', 'A5',
      'B5!', '-', 'A5', 'G5', 'E5', '-', 'G5', 'B5', 'D6!', '-', 'B5', 'A5', 'G5', '-', 'F#5', 'E5',
      'C6!', '-', 'B5', 'A5', 'E5', '-', 'A5', 'C6', 'B5!', '-', 'A5', 'F#5', 'D5', '-', 'F#5', 'B5',
      'C6!', '-', 'B5', 'G5', 'E5', '-', 'G5', 'C6', 'A5!', '-', 'F#5', 'D5', 'E5', 'F#5', 'G5', 'A5'
    ],
    chord: [
      ...stabBar(CH.Em9, [2, 6, 10, 14], 1),
      ...stabBar(CH.Cmaj7, [2, 6, 10, 14], 1),
      ...stabBar(CH.D6, [2, 6, 10, 14], 1),
      ...splitChordBar(CH.Bm7, [2, 6], CH.D6, [10, 12, 14], 1),
      // Section B: Wide lush synthwave string pads pumping with kick sidechain!
      ...splitPadBar(CH.Cmaj7, CH.D6),
      ...splitPadBar(CH.Em9, CH.G6),
      ...splitPadBar(CH.Am9, CH.Bm7),
      ...splitPadBar(CH.Cmaj7, CH.D6)
    ],
    arp: [
      'E4?', _, 'B4', _,  _, 'G4?', _, 'E5',   'E4?', _, 'B4', _,  _, 'D5?', _, 'B4',
      'C4?', _, 'G4', _,  _, 'E4?', _, 'B4',   'C4?', _, 'G4', _,  _, 'E5?', _, 'B4',
      'D4?', _, 'A4', _,  _, 'F#4?', _, 'D5',  'D4?', _, 'A4', _,  _, 'F#5?', _, 'D5',
      'B3?', _, 'F#4', _, _, 'D4?', _, 'A4',   'D4', _, 'A4', _,   'F#4', _, 'D5', _,
      'C5', _, 'G5?', _,  'E5', _, 'B5?', _,   'D5', _, 'A5?', _,  'F#5', _, 'D6?', _,
      'E5', _, 'B5?', _,  'G5', _, 'E6?', _,   'G4', _, 'D5?', _,  'B4', _, 'G5?', _,
      'A4', _, 'E5?', _,  'C5', _, 'A5?', _,   'B4', _, 'F#5?', _, 'D5', _, 'B5?', _,
      'C5', _, 'G5?', _,  'E5', _, 'C6?', _,   'D5', _, 'A5', _,   'F#5', _, 'D5', _
    ],
    counter: [
      ...restBar(4),
      'E5', _, _, 'G5',  _, _, 'C5', _,   'F#5', _, _, 'A5',  _, _, 'D5', _,
      'G5', _, _, 'B5',  _, _, 'E5', _,   'B5', _, _, 'G5',   _, _, 'D5', _,
      'E5', _, _, 'C6',  _, _, 'A5', _,   'F#5', _, _, 'B5',  _, _, 'D5', _,
      'G5', _, _, 'E5',  _, _, 'C5', _,   'F#5', '-', 'A5', '-', 'D5', '-', _, _
    ],
    drums:
      'K..hK..hK..hK..h' +
      'K..hK..hK..hK.sh' +
      'K..hK..hK..hK..h' +
      'K..hK..hK..hK.ST' +
      'K..hK..hK..hK..h' +
      'K..hK..hK..hK.Tt' +
      'K..hK..hK..hK..h' +
      'K..hK..hK.K.TTSS',
    perc:
      'C.H.P.H...H.P.H.' +
      '..H.P.H...H.P.H.' +
      'C.H.P.H...H.P.H.' +
      '..H.P.H...H.P..H' +
      'C.H.P.H.R.H.P.H.' +
      '..H.P.H.R.H.P.H.' +
      'C.H.P.H.R.H.P.H.' +
      '..H.P.H.R.H.P..C'
  },

  // 6. BERLIN CLUB — "Concrete Club 140" (128 steps, 140 BPM, F# minor)
  // World 2 Berlin: Dark hypnotic Berghain industrial techno + squelchy TB-303 acid filter sweep!
  berlin_club: {
    bpm: 140,
    loop: true,
    bassStyle: 'acid',
    bassStyleB: 'acid',
    leadStyle: 'trance',
    leadStyleB: 'supersaw',
    chordStyle: 'rave',
    chordStyleB: 'rave',
    arpStyle: 'acid_seq',
    counterStyle: 'trance',
    kickStyle: 'techno',
    swing: 0,
    sidechainDepth: 0.50,
    reverbMix: 0.34,
    delayMix: 0.32,
    // Iconic warehouse acid filter sweep opening from dark hypnotic to searing strobe peak!
    sectionFilter: [0.68, 0.78, 0.90, 1.08, 1.15, 1.24, 1.32, 1.44],
    bassVol: 0.29,
    leadVol: 0.145,
    chordVol: 0.068,
    arpVol: 0.056,
    counterVol: 0.09,
    bass: [
      // Section A: Hypnotic Berghain rolling TB-303 acidline with step accents (!)
      'F#2!', 'F#2?', 'F#3!', 'F#2?', 'A2', 'F#2?', 'F#3!', 'F#2?', 'F#2', 'F#2?', 'E3!', 'F#2?', 'C#3', 'A2', 'F#2', 'E2',
      'D2!',  'D2?',  'D3!',  'D2?',  'F#2', 'D2?', 'D3!',  'D2?',  'D2',  'D2?',  'A2!', 'D2?',  'D3',  'A2', 'F#2', 'D2',
      'E2!',  'E2?',  'E3!',  'E2?',  'G#2', 'E2?', 'E3!',  'E2?',  'E2',  'E2?',  'B2!', 'E2?',  'E3',  'B2', 'G#2', 'E2',
      'C#2!', 'C#2?', 'C#3!', 'C#2?', 'E2',  'C#2?', 'G#2!', 'C#2?', 'E2!', 'E2?', 'E3!', 'E2',   'B2!', 'G#2', 'E2', 'F#2',
      // Section B: Full warehouse acid peak (F#m -> A -> D -> C#m -> Bm -> D -> E -> C#7!)
      'F#2!', 'F#2?', 'F#3!', 'A2',   'C#3!', 'F#2?', 'F#3!', 'E3', 'A2!', 'A2?', 'A3!', 'A2',   'E3', 'C#3', 'A2', 'G#2',
      'D2!',  'D2?',  'D3!',  'F#2',  'A2!',  'D2?',  'D3!',  'A2', 'C#2!', 'C#2?', 'C#3!', 'E2', 'G#2', 'C#3', 'B2', 'G#2',
      'B1!',  'B1?',  'B2!',  'D2',   'F#2!', 'B1?',  'B2!',  'A2', 'D2!', 'D2?', 'D3!', 'F#2',   'A2!', 'D3', 'C#3', 'A2',
      'E2!',  'E2?',  'E3!',  'G#2',  'B2!',  'E2?',  'E3!',  'B2', 'C#2!', 'C#3!', 'G#2', 'C#3!', 'E3!', 'C#3', 'B2', 'G#2'
    ],
    lead: [
      // Section A: Dark minimal industrial hook entering smoothly
      _, _, _, _,           'C#5', '-', 'F#5', '-', 'A5!', '-', 'G#5', 'F#5', 'E5', '-', 'C#5', _,
      _, _, _, _,           'D5', '-', 'F#5', '-',  'A5!', '-', 'B5', 'A5',   'F#5', '-', 'D5', _,
      'E5!', '-', 'G#5', '-', 'B5!', '-', 'C#6', 'B5', 'G#5', '-', 'E5', '-', 'B5', '-', 'G#5', 'E5',
      'G#5!', '-', 'C#6', '-', 'B5', 'A5', 'G#5', 'F#5', 'E5!', 'G#5', 'B5!', '-', 'A5', 'G#5', 'F#5', 'E5',
      // Section B: Massive strobe supersaw trance anthem!
      'F#5!', '-', 'A5', '-', 'C#6!', '-', 'B5', 'A5',  'E5!', '-', 'A5', '-', 'C#6!', '-', 'B5', 'A5',
      'F#5!', '-', 'A5', '-', 'D6!', '-', 'C#6', 'A5',  'G#5!', '-', 'C#6', '-', 'B5', 'G#5', 'E5', _,
      'D5!', '-', 'F#5', '-', 'B5!', '-', 'A5', 'F#5',  'A5!', '-', 'D6', '-', 'C#6', 'A5', 'F#5', _,
      'G#5!', '-', 'B5', '-', 'E6!', '-', 'C#6', 'B5',  'C#6!', '-', 'B5', 'G#5', 'F#5', 'G#5', 'A5', 'B5'
    ],
    chord: [
      ...stabBar(CH.Fsm7, [0, 6, 10], 0),
      ...stabBar(CH.D6, [0, 6, 10], 0),
      ...stabBar(CH.E, [0, 3, 6, 10, 14], 0),
      ...splitChordBar(CH.Csm7, [0, 3, 6], CH.E, [8, 11, 14], 0),
      // Section B: Relentless Berlin rave stabs
      ...splitChordBar(CH.Fsm7, [0, 3, 6], CH.A, [8, 11, 14], 0),
      ...splitChordBar(CH.D, [0, 3, 6], CH.Csm7, [8, 11, 14], 0),
      ...splitChordBar(CH.Bm7, [0, 3, 6], CH.D, [8, 11, 14], 0),
      ...splitChordBar(CH.E, [0, 3, 6], CH.Csm, [8, 10, 12, 14], 0)
    ],
    arp: [
      'F#4?', _, 'C#5', _, 'A4?', _, 'F#5', _, 'F#4?', _, 'C#5', _, 'E5', _, 'A4?', _,
      'D4?',  _, 'A4',  _, 'F#4?', _, 'D5', _, 'D4?',  _, 'A4',  _, 'F#5', _, 'A4?', _,
      'E4?',  _, 'B4',  _, 'G#4?', _, 'E5', _, 'E4?',  _, 'B4',  _, 'G#5', _, 'B4?', _,
      'C#4?', _, 'G#4', _, 'E4?',  _, 'C#5', _, 'E4',  _, 'B4',  _, 'G#4', _, 'E5!', _,
      'F#4', _, 'A4!', 'C#5', _, 'F#5', _, 'C#5', 'A4', _, 'C#5!', 'E5', _, 'A5', _, 'E5',
      'D4',  _, 'F#4!', 'A4', _, 'D5',  _, 'A4',  'C#4', _, 'E4!', 'G#4', _, 'C#5', _, 'G#4',
      'B3',  _, 'D4!', 'F#4', _, 'B4',  _, 'F#4', 'D4', _, 'F#4!', 'A4', _, 'D5', _, 'A4',
      'E4',  _, 'G#4!', 'B4', _, 'E5',  _, 'B4',  'C#5', 'E5', 'G#5!', 'B5', 'C#6!', _, _, _
    ],
    counter: [
      ...restBar(4),
      'C#5', '-', '-', '-', 'F#5', '-', '-', '-', 'C#5', '-', '-', '-', 'E5', '-', _, _,
      'D5', '-', '-', '-',  'A5', '-', '-', '-',  'G#5', '-', '-', '-', 'E5', '-', _, _,
      'B4', '-', '-', '-',  'F#5', '-', '-', '-', 'A5', '-', '-', '-',  'D5', '-', _, _,
      'B5', '-', '-', '-',  'G#5', '-', '-', '-', 'G#5', '-', 'E5', '-', 'C#5', '-', _, _
    ],
    drums:
      'Khh.Khh.Khh.Khh.' +
      'Khh.Khh.Khh.Khh.' +
      'Khh.Khh.Khh.Khh.' +
      'Khh.Khh.Khh.sSSS' +
      'Khh.Khh.Khh.Khh.' +
      'Khh.Khh.Khh.KhhT' +
      'Khh.Khh.Khh.Khh.' +
      'Khh.Khh.K.K.SSSS',
    perc:
      'C.H.P.H...H.P.H.' +
      '..H.P.H...H.P.H.' +
      'C.H.P.H...H.P.H.' +
      '..H.P.H...H.TTtC' +
      'C.H.P.H.R.H.P.H.' +
      '..H.P.H.R.H.P.H.' +
      'C.H.P.H.R.H.P.H.' +
      '..H.P.H.R.H.TTTC'
  },

  // 7. CORVID SANCTUARY — "Parliament of Ravens" (128 steps, 102 BPM, A minor / Dorian)
  // World 2 Berlin: Haunting ethereal formant choral-synth pads, Reese sub drone & twilight awakening!
  corvid_sanctuary: {
    bpm: 102,
    loop: true,
    bassStyle: 'sub_reese',
    bassStyleB: 'synth',
    leadStyle: 'bell',
    leadStyleB: 'choir_lead',
    chordStyle: 'choir_pad',
    chordStyleB: 'strings',
    arpStyle: 'harp',
    counterStyle: 'bell',
    kickStyle: 'soft',
    swing: 0.02,
    sidechainDepth: 0.14,
    reverbMix: 0.62,
    delayMix: 0.42,
    sectionFilter: [0.76, 0.82, 0.90, 0.98, 1.06, 1.14, 1.22, 1.10],
    bassVol: 0.22,
    leadVol: 0.145,
    chordVol: 0.088,
    arpVol: 0.056,
    counterVol: 0.095,
    bass: [
      // Section A: Deep moonlit Reese drone (Am -> F -> G -> E -> Am -> F -> Dm -> E7)
      'A2', '-', '-', '-',  'A2?', '-', 'E2', '-',   'F2', '-', '-', '-',  'F2?', '-', 'C2', '-',
      'G2', '-', '-', '-',  'G2?', '-', 'D2', '-',   'E2', '-', '-', '-',  'E2?', '-', 'G#2', '-',
      'A2', '-', '-', '-',  'E3?', '-', 'C3', '-',   'F2', '-', '-', '-',  'C3?', '-', 'A2', '-',
      'D2', '-', '-', '-',  'D2?', '-', 'F2', '-',   'E2', '-', 'G#2', '-', 'B2', '-', 'E2', '-',
      // Section B: Radiant twilight awakening! (F -> G -> Am -> C -> Dm -> Em -> F -> E7!)
      'F2', '-', '-', '-',  'C3?', '-', 'F2', '-',   'G2', '-', '-', '-',  'D3?', '-', 'G2', '-',
      'A2', '-', '-', '-',  'E3?', '-', 'A2', '-',   'C3', '-', '-', '-',  'G2?', '-', 'C3', '-',
      'D2', '-', '-', '-',  'A2?', '-', 'D2', '-',   'E2', '-', '-', '-',  'B2?', '-', 'E2', '-',
      'F2', '-', '-', '-',  'A2?', '-', 'F2', '-',   'E2', '-', 'G#2', '-', 'B2', '-', 'E2', '-'
    ],
    lead: [
      // Section A: Delicate twilight crystalline bell prayer
      'E5', '-', 'A5', '-',  'C6', '-', 'B5', 'A5',   'A5', '-', 'F5', '-',  'C5', '-', 'F5', 'G5',
      'G5', '-', 'D5', '-',  'B4', '-', 'D5', 'G5',   'E5', '-', 'G#5', '-', 'B5', '-', 'E6', _,
      'C6', '-', 'B5', 'A5', 'E5', '-', 'A5', 'C6',   'D6', '-', 'C6', 'A5', 'F5', '-', 'A5', 'C6',
      'F5', '-', 'A5', 'D6', 'C6', '-', 'A5', 'F5',   'E5', '-', 'B4', 'E5', 'G#5', '-', 'B5', _,
      // Section B: Haunting soaring ethereal choir-lead awakening!
      'A5!', '-', '-', 'C6', 'B5', '-', 'A5', 'G5',   'B5!', '-', '-', 'D6', 'C6', '-', 'B5', 'G5',
      'C6!', '-', '-', 'E6', 'D6', '-', 'C6', 'B5',   'G5!', '-', 'C6', '-', 'E6', '-', 'D6', 'C6',
      'A5!', '-', '-', 'F5', 'D5', '-', 'F5', 'A5',   'B5!', '-', '-', 'G5', 'E5', '-', 'G5', 'B5',
      'C6!', '-', 'A5', 'F5', 'A5', '-', 'C6', 'A5',  'B5!', '-', 'G#5', 'E5', 'B5', '-', 'E6', _
    ],
    chord: [
      ...splitPadBar(CH.Am9, CH.Fmaj7),
      ...splitPadBar(CH.G6, CH.E7),
      ...splitPadBar(CH.Am9, CH.Fmaj7),
      ...splitPadBar(CH.Dm9, CH.E7),
      // Section B: Full radiant string/choir swell
      ...splitPadBar(CH.Fmaj7, CH.G6),
      ...splitPadBar(CH.Am9, CH.Cmaj7),
      ...splitPadBar(CH.Dm9, CH.Em7),
      ...splitPadBar(CH.Fmaj7, CH.E7)
    ],
    arp: [
      'A4?', _, 'C5', _, 'E5', _, 'A5?', _,   'F4?', _, 'A4', _, 'C5', _, 'F5?', _,
      'G4?', _, 'B4', _, 'D5', _, 'G5?', _,   'E4?', _, 'G#4', _, 'B4', _, 'E5?', _,
      'A4?', _, 'E5', _, 'C5', _, 'B5?', _,   'F4?', _, 'C5', _, 'A4', _, 'E5?', _,
      'D4?', _, 'A4', _, 'F4', _, 'D5?', _,   'E4?', _, 'B4', _, 'G#4', _, 'E5?', _,
      'F4', _, 'A4?', 'C5', 'E5', _, 'C5?', _, 'G4', _, 'B4?', 'D5', 'G5', _, 'D5?', _,
      'A4', _, 'C5?', 'E5', 'A5', _, 'E5?', _, 'C5', _, 'E5?', 'G5', 'C6', _, 'G5?', _,
      'D4', _, 'F4?', 'A4', 'D5', _, 'A4?', _, 'E4', _, 'G4?', 'B4', 'E5', _, 'B4?', _,
      'F4', _, 'A4?', 'C5', 'F5', _, 'C5?', _, 'E4', _, 'G#4?', 'B4', 'E5', _, _, _
    ],
    counter: [
      ...restBar(4),
      'C5', '-', '-', '-',  'F5', '-', '-', '-',  'D5', '-', '-', '-',  'G5', '-', _, _,
      'E5', '-', '-', '-',  'A5', '-', '-', '-',  'E5', '-', '-', '-',  'G5', '-', _, _,
      'F5', '-', '-', '-',  'A5', '-', '-', '-',  'G5', '-', '-', '-',  'B5', '-', _, _,
      'A5', '-', '-', '-',  'F5', '-', '-', '-',  'G#5', '-', '-', '-', 'E5', '-', _, _
    ],
    drums:
      'K.......s.......' +
      'K.......s...h...' +
      'K...h...S...h...' +
      'K...h.k.S...T.t.' +
      'K..kh...S..sh...' +
      'K..kh...S..hh.h.' +
      'K..kh...S..sh...' +
      'K..kh.K.S...T.t.',
    perc:
      'C...............' +
      '........H.......' +
      'C.......H.......' +
      '........H...C...' +
      'C...R...H...R...' +
      '....R...H...R...' +
      'C...R...H...R...' +
      '....R...H...C...'
  },

  // 8. BAKI ARENA — "Underground Fight Dome" (128 steps, 150 BPM, E minor)
  // World 2 Berlin: Hyper-intense martial synth-rock / orchestral-metal adrenaline!
  baki_arena: {
    bpm: 150,
    loop: true,
    bassStyle: 'rock',
    bassStyleB: 'rock',
    leadStyle: 'guitar',
    leadStyleB: 'brass',
    chordStyle: 'power_chords',
    chordStyleB: 'strings',
    arpStyle: 'counter_lead',
    counterStyle: 'guitar',
    kickStyle: 'rock',
    swing: 0,
    sidechainDepth: 0.22,
    reverbMix: 0.30,
    delayMix: 0.20,
    sectionFilter: [0.96, 1.02, 1.08, 1.16, 1.18, 1.24, 1.30, 1.36],
    bassVol: 0.30,
    leadVol: 0.155,
    chordVol: 0.075,
    arpVol: 0.056,
    counterVol: 0.095,
    bass: [
      // Section A: Ferocious martial chug (Em -> C/D -> Em/G -> Am/B -> C/D/B7)
      'E2!', 'E2', 'E2', 'G2',  'E2!', 'E2', 'A2', 'G2',  'E2!', 'E2', 'E2', 'B2',   'A2', 'G2', 'F#2', 'G2',
      'C2!', 'C2', 'C2', 'E2',  'D2!', 'D2', 'F#2', 'D2', 'E2!', 'E2', 'G2', 'B2',   'A2', 'G2', 'F#2', 'D2',
      'E2!', 'E2', 'B2', 'E2',  'G2!', 'G2', 'D3', 'G2',  'A2!', 'A2', 'E3', 'A2',   'B2!', 'B2', 'A2', 'G2',
      'C2!', 'C2', 'G2', 'C3',  'D2!', 'D2', 'A2', 'D3',  'B1!', 'B1', 'F#2', 'B2',  'D#2', 'E2', 'F#2', 'B2',
      // Section B: Heroic tournament showdown orchestral-metal chorus!
      'C2!', 'C2', 'G2', 'C3',  'C2', 'G2', 'C3', 'G2',   'D2!', 'D2', 'A2', 'D3',   'D2', 'A2', 'D3', 'A2',
      'E2!', 'E2', 'B2', 'E3',  'D3', 'B2', 'G2', 'E2',   'G2!', 'G2', 'D3', 'G3',   'F#3', 'D3', 'B2', 'G2',
      'A1!', 'A1', 'E2', 'A2',  'A1', 'E2', 'A2', 'E2',   'C2!', 'C2', 'G2', 'C3',   'C2', 'G2', 'C3', 'G2',
      'D2!', 'D2', 'A2', 'D3',  'D2', 'A2', 'F#2', 'D2',  'B1!', 'B1', 'F#2', 'B2',  'D#2!', 'F#2', 'A2', 'B2'
    ],
    lead: [
      // Section A: Blistering fighting-spirit guitar riff
      'E5!', '-', 'G5', 'A5',   'B5!', '-', 'A5', 'G5',   'E5', 'E5', 'B4', 'E5',    'F#5', 'G5', 'A5', _,
      'C5!', '-', 'E5', 'G5',   'A5!', '-', 'F#5', 'D5',  'E5!', '-', 'B5', 'A5',    'G5', 'F#5', 'E5', _,
      'E5!', 'G5', 'B5!', '-',  'D6', 'B5', 'G5', 'B5',   'C6!', '-', 'A5', 'E5',    'F#5', 'G5', 'A5', 'B5',
      'E5!', 'G5', 'C6!', '-',  'F#5', 'A5', 'D6!', '-',  'B5!', 'F#5', 'D#5', 'B4', 'E5', '-', '-', _,
      // Section B: Soaring brass + metal showdown chorus!
      'G5!', '-', 'C6', '-',    'B5', 'A5', 'G5', 'E5',   'A5!', '-', 'D6', '-',     'C6', 'B5', 'A5', 'F#5',
      'B5!', '-', 'E6', '-',    'D6', 'C6', 'B5', 'G5',   'B5!', '-', 'D6', 'B5',    'G5', '-', 'A5', 'B5',
      'C6!', '-', 'B5', 'A5',   'E5', '-', 'A5', 'C6',    'E6!', '-', 'D6', 'C6',    'G5', '-', 'C6', 'E6',
      'F#6!', '-', 'D6', 'A5',  'F#5', 'A5', 'D6', 'F#6', 'B5!', '-', 'A5', 'F#5',   'D#5!', 'F#5', 'B5', '-'
    ],
    chord: [
      ...stabBar(CH.Em5, [0, 3, 6, 10, 14], 1),
      ...splitChordBar(CH.C5, [0, 3, 6], CH.D5, [8, 11, 14], 1),
      ...splitChordBar(CH.Em5, [0, 4], CH.G5, [8, 12], 1),
      ...splitChordBar(CH.C5, [0, 4], CH.B5, [8, 12], 1),
      // Section B: Sweeping orchestral string drama over chugging metal bass!
      ...splitPadBar(CH.C, CH.D),
      ...splitPadBar(CH.Em, CH.G),
      ...splitPadBar(CH.Am, CH.C),
      ...splitChordBar(CH.D, [0, 4], CH.B7, [8, 10, 12, 14], 1)
    ],
    arp: [
      'E4?', _, 'B4', _, 'G4?', _, 'E5', _,   'E4?', _, 'B4', _, 'G4?', _, 'B4', _,
      'C4?', _, 'G4', _, 'D4?', _, 'A4', _,   'E4?', _, 'B4', _, 'G4?', _, 'E5', _,
      'E4', _, 'B4', 'E5', 'G4', _, 'D5', 'G5', 'A4', _, 'E5', 'A5', 'B4', _, 'F#5', 'B5',
      'C4', _, 'G4', 'C5', 'D4', _, 'A4', 'D5', 'B4', 'D#5', 'F#5', 'B5', 'B4', _, _, _,
      // Section B: Frantic orchestral string 16th ostinato!
      ...arpFill(['C5', 'E5', 'G5', 'C6'], 8), ...arpFill(['D5', 'F#5', 'A5', 'D6'], 8),
      ...arpFill(['E5', 'G5', 'B5', 'E6'], 8), ...arpFill(['G4', 'B4', 'D5', 'G5'], 8),
      ...arpFill(['A4', 'C5', 'E5', 'A5'], 8), ...arpFill(['C5', 'E5', 'G5', 'C6'], 8),
      ...arpFill(['D5', 'F#5', 'A5', 'D6'], 8), ...arpFill(['B4', 'D#5', 'F#5', 'B5'], 8)
    ],
    counter: [
      ...restBar(4),
      'E5', '-', 'G5', '-',  'E5', '-', 'C5', '-',  'F#5', '-', 'A5', '-', 'F#5', '-', 'D5', '-',
      'G5', '-', 'B5', '-',  'G5', '-', 'E5', '-',  'G5', '-', 'B5', '-',  'D5', '-', _, _,
      'A5', '-', 'E5', '-',  'C5', '-', 'E5', '-',  'G5', '-', 'C6', '-',  'E5', '-', _, _,
      'A5', '-', 'F#5', '-', 'D5', '-', 'A5', '-',  'F#5', '-', 'D#5', '-', 'B4', '-', _, _
    ],
    drums:
      'K.hKS.h.K.hKS.h.' +
      'K.hKS.h.K.KKSTtS' +
      'K.H.S.h.K.H.S.h.' +
      'K.K.S.h.K.K.STTS' +
      'KKh.S.KKK.hKS.h.' +
      'KKh.S.KKK.KKSTtS' +
      'KKh.S.KKK.hKS.h.' +
      'KKh.S.KKK.KKTTSS',
    perc:
      'C.......H...P...' +
      '....H...C...P...' +
      'C...H...P...H...' +
      'C...H...P...C..C' +
      'C.R.P.R.C.R.P.R.' +
      '..R.P.R.C.R.P..C' +
      'C.R.P.R.C.R.P.R.' +
      'C.R.P.R.C.C.P..C'
  },

  // 9. YUJIRO THE OGRE — "The Ogre Descends" (128 steps, 162 BPM, D minor / Harmonic & Phrygian)
  // World 2 Berlin: Apocalyptic orchestral-metal synth adrenaline — Demon Back fury!
  yujiro_ogre: {
    bpm: 162,
    loop: true,
    bassStyle: 'acid',
    bassStyleB: 'rock',
    leadStyle: 'brass',
    leadStyleB: 'guitar',
    chordStyle: 'power_chords',
    chordStyleB: 'choir_pad',
    arpStyle: 'acid_seq',
    counterStyle: 'brass',
    kickStyle: 'rock',
    swing: 0,
    sidechainDepth: 0.24,
    reverbMix: 0.36,
    delayMix: 0.22,
    sectionFilter: [1.0, 1.08, 1.16, 1.24, 1.20, 1.28, 1.36, 1.44],
    bassVol: 0.30,
    leadVol: 0.16,
    chordVol: 0.082,
    arpVol: 0.058,
    counterVol: 0.10,
    bass: [
      // Section A: Menacing Phrygian Demon Back stomp
      'D2!', 'D2', 'D2', 'D#2!', 'D2', 'D2', 'A2', 'D2',   'D2!', 'D2', 'F2', 'E2',   'C#2', 'D2', 'G#2!', 'A2',
      'Bb1!', 'Bb1', 'Bb1', 'F2', 'A1!', 'A1', 'E2', 'A2', 'D2!', 'D2', 'A2', 'F2',   'G2', 'G#2', 'A2', 'A1',
      'D2!', 'F2', 'A2', 'D3',    'D2!', 'F2', 'G#2', 'A2', 'Bb1!', 'D2', 'F2', 'Bb2', 'C2!', 'E2', 'G2', 'C3',
      'G#1!', 'G#1', 'D2', 'G#2', 'A1!', 'A1', 'E2', 'A2', 'A#1!', 'A1', 'G1', 'F1',  'E1', 'F1', 'G#1', 'A1',
      // Section B: Apocalyptic orchestral-metal boss assault (Dm -> Bb -> Gm -> A7 -> Bb -> C -> Dm -> A7!)
      'D2!', 'D2', 'A2', 'D3',  'D2', 'A2', 'F2', 'D2',   'Bb1!', 'Bb1', 'F2', 'Bb2', 'Bb1', 'F2', 'D2', 'Bb1',
      'G1!', 'G1', 'D2', 'G2',  'G1', 'D2', 'A#2', 'G2',  'A1!', 'A1', 'E2', 'A2',    'C#2', 'E2', 'G2', 'A2',
      'Bb1!', 'Bb1', 'F2', 'Bb2', 'C2!', 'C2', 'G2', 'C3', 'D2!', 'D2', 'A2', 'D3',   'C3', 'A#2', 'A2', 'F2',
      'G1!', 'G1', 'D2', 'G2',  'G#1!', 'G#1', 'D2', 'G#2', 'A1!', 'A1', 'E2', 'A2',  'C#3!', 'A2', 'G2', 'E2'
    ],
    lead: [
      // Section A: Ominous brass proclamation
      'D5!', '-', 'D#5!', '-',  'A4', '-', 'F5', 'E5',    'D5!', '-', 'C#5', '-',  'A4', 'D5', 'E5', 'F5',
      'A#5!', '-', 'A5', 'F5',  'E5!', '-', 'A4', 'C#5',  'D5!', 'F5', 'A5', 'D6!', 'C#6', '-', 'A5', _,
      'F5!', 'D5', 'A5!', '-',  'G#5', 'F5', 'D5', 'G#5', 'A#5!', '-', 'F5', 'D5', 'G5', 'E5', 'C5', 'G5',
      'G#5!', '-', 'D6', 'G#5', 'A5!', '-', 'E6', 'A5',   'F5', 'E5', 'D5', 'C#5', 'D5', '-', '-', _,
      // Section B: Blistering harmonic-minor shred climax!
      'D6!', '-', 'A5', 'F5',   'D5', 'F5', 'A5', 'D6',   'A#5!', '-', 'F5', 'D5', 'A#4', 'D5', 'F5', 'A#5',
      'G5!', 'A#5', 'D6!', '-', 'C6', 'A#5', 'A5', 'G5',  'A5!', '-', 'E5', 'C#5', 'A4', 'C#5', 'E5', 'A5',
      'A#5!', '-', 'D6', 'F6',  'E6!', '-', 'C6', 'G5',   'F6!', '-', 'E6', 'D6',  'A5', 'F5', 'A5', 'D6',
      'A#5!', 'A5', 'G5', 'F5', 'G#5!', 'B5', 'D6', 'F6', 'E6!', '-', 'C#6', 'A5', 'G5', 'F5', 'E5', 'C#5'
    ],
    chord: [
      ...stabBar(CH.Dm5, [0, 3, 6, 9, 12, 14], 1),
      ...splitChordBar(CH.Bb5, [0, 3, 6], CH.A7, [8, 11, 14], 1),
      ...splitChordBar(CH.Dm5, [0, 4], CH.Bb5, [8, 12], 1),
      ...splitChordBar(CH.A7, [0, 3, 6, 8, 10, 12], CH.Dm5, [14], 1),
      // Section B: Towering demonic orchestral choir chords!
      ...splitPadBar(CH.Dm, CH.Bb),
      ...splitPadBar(CH.Gm, CH.A7),
      ...splitChordBar(CH.Bb, [0, 4], CH.C, [8, 12], 3),
      ...splitChordBar(CH.Gm, [0, 4], CH.A7, [8, 10, 12, 14], 1)
    ],
    arp: [
      ...arpFill(['D4', 'F4', 'G#4!', 'A4'], 16),
      ...arpFill(['A#4', 'D5', 'F5!', 'A#5'], 8), ...arpFill(['A4', 'C#5', 'E5!', 'A5'], 8),
      ...arpFill(['D5', 'F5', 'A5!', 'D6'], 8),   ...arpFill(['A#4', 'F5', 'C5', 'G5'], 8),
      ...arpFill(['G#4', 'D5', 'A4!', 'E5'], 8),  ...arpFill(['A5', 'E5', 'C#5', 'A4'], 8),
      ...arpFill(['D5', 'A5', 'F5!', 'D6'], 8),   ...arpFill(['A#4', 'F5', 'D5!', 'A#5'], 8),
      ...arpFill(['G4', 'D5', 'A#4!', 'G5'], 8),  ...arpFill(['A4', 'E5', 'C#5!', 'A5'], 8),
      ...arpFill(['A#4', 'D5', 'F5!', 'A#5'], 8), ...arpFill(['C5', 'E5', 'G5!', 'C6'], 8),
      ...arpFill(['G4', 'A#4', 'D5!', 'G#5'], 8), ...arpFill(['A5', 'G5', 'E5!', 'C#5'], 8)
    ],
    counter: [
      ...restBar(4),
      'F5', '-', '-', '-',  'A5', '-', '-', '-',  'D5', '-', '-', '-',  'F5', '-', _, _,
      'A#4', '-', '-', '-', 'D5', '-', '-', '-',  'C#5', '-', '-', '-', 'E5', '-', _, _,
      'D5', '-', 'F5', '-', 'E5', '-', 'G5', '-', 'A5', '-', 'F5', '-', 'D5', '-', _, _,
      'D5', '-', 'G5', '-', 'G#5', '-', 'F5', '-', 'E5', '-', 'C#5', '-', 'A4', '-', _, _
    ],
    drums:
      'K.KKShhK.KKS.hKS' +
      'K.KKShhK.KKS.TTt' +
      'KKSKS.hKKKSKS.hK' +
      'K.KKSTtSK.KKSTTC' +
      'KKhKShhKKKhKS.hK' +
      'KKhKShhKKKKS.TTt' +
      'KKSKS.hKKKSKS.hK' +
      'KKKKSTtSKKKKSSSS',
    perc:
      'C...P...C...P...' +
      'C...P...C...P..C' +
      'C.H.P.H.C.H.P.H.' +
      'C.H.P.H.C.C.C..C' +
      'C.R.P.R.C.R.P.R.' +
      'C.R.P.R.C.R.P..C' +
      'C.H.P.H.C.H.P.H.' +
      'C.H.P.H.C.C.C..C'
  },

  // 10. FANTASY ZELDA — "Emerald Ruins March" (128 steps, 132 BPM, G major)
  // World 3 Fantasy: Heroic JRPG-meets-synthwave symphonic rock!
  fantasy_zelda: {
    bpm: 132,
    loop: true,
    bassStyle: 'synth',
    bassStyleB: 'rock',
    leadStyle: 'hero',
    leadStyleB: 'brass',
    chordStyle: 'strings',
    chordStyleB: 'strings',
    arpStyle: 'harp',
    counterStyle: 'hero',
    kickStyle: 'punch',
    swing: 0.02,
    sidechainDepth: 0.16,
    reverbMix: 0.44,
    delayMix: 0.28,
    sectionFilter: [0.92, 0.98, 1.05, 1.12, 1.14, 1.20, 1.26, 1.22],
    bassVol: 0.26,
    leadVol: 0.15,
    chordVol: 0.075,
    arpVol: 0.062,
    counterVol: 0.095,
    bass: [
      // Section A: Heroic overworld march (G -> Em -> C -> G -> D -> C -> D)
      'G2!', _, 'D3', _,   'G2', 'A2', 'B2', 'D3',  'G2!', _, 'D3', _,   'G2', 'F#2', 'E2', 'D2',
      'E2!', _, 'B2', _,   'E2', 'F#2', 'G2', 'B2', 'C3!', _, 'G2', _,   'C3', 'B2', 'A2', 'G2',
      'G2!', _, 'D3', _,   'G2', 'B2', 'D3', 'B2',  'D2!', _, 'A2', _,   'D2', 'F#2', 'A2', 'D3',
      'C3!', _, 'G2', _,   'C3', 'D3', 'E3', 'C3',  'D2!', _, 'A2', _,   'D2', 'D2', 'E2', 'F#2',
      // Section B: Sweeping symphonic-synthwave vista chorus (Em -> C -> G -> D -> C -> D -> Bm -> Em -> C -> D!)
      'E2!', 'E2', 'B2', 'E3', 'E2', 'G2', 'B2', 'E2', 'C2!', 'C2', 'G2', 'C3', 'C2', 'E2', 'G2', 'C2',
      'G2!', 'G2', 'D3', 'G2', 'G2', 'B2', 'D3', 'G2', 'D2!', 'D2', 'A2', 'D3', 'D2', 'F#2', 'A2', 'D2',
      'C2!', 'C2', 'G2', 'C3', 'D2!', 'D2', 'A2', 'D3', 'B1!', 'B1', 'F#2', 'B2', 'E2!', 'E2', 'B2', 'E3',
      'C2!', 'C2', 'G2', 'C3', 'B2', 'A2', 'G2', 'E2', 'D2!', 'D2', 'A2', 'D3', 'C3', 'B2', 'A2', 'F#2'
    ],
    lead: [
      // Section A: Iconic heroic march
      'G4!', '-', _, 'B4',  'D5!', '-', 'G5', '-',    'F#5', 'E5', 'D5', '-', 'B4', '-', _, _,
      'E5!', '-', _, 'B4',  'G4', '-', 'E4', 'G4',    'C5!', '-', 'E5', '-',  'G5', 'E5', 'C5', _,
      'D5!', '-', _, 'B4',  'G4', '-', 'B4', 'D5',    'A5!', '-', 'F#5', '-', 'D5', '-', 'A4', _,
      'C5!', '-', _, 'E5',  'G5', '-', 'E5', 'C5',    'D5!', '-', 'F#5', '-', 'A5', 'G5', 'F#5', '-',
      // Section B: Soaring symphonic adventure vista!
      'B5!', '-', '-', 'G5', 'E5', '-', 'G5', 'B5',   'C6!', '-', 'B5', 'A5', 'G5', '-', 'E5', _,
      'B5!', '-', 'A5', 'G5', 'D5', '-', 'G5', 'B5',  'A5!', '-', 'F#5', 'D5', 'A4', '-', 'D5', 'F#5',
      'G5!', '-', 'E5', 'C5', 'A5!', '-', 'F#5', 'D5', 'B5!', '-', 'F#5', 'D5', 'G5!', '-', 'B5', 'E6',
      'C6!', '-', 'B5', 'A5', 'G5', '-', 'E5', 'C5',  'D6!', '-', 'C6', 'B5', 'A5', 'G5', 'F#5', '-'
    ],
    chord: [
      ...padBar(CH.G6),
      ...splitPadBar(CH.Em7, CH.Cmaj7),
      ...splitPadBar(CH.G, CH.D),
      ...splitPadBar(CH.Cmaj7, CH.D7),
      // Section B: Lush symphonic string ensemble
      ...splitPadBar(CH.Em9, CH.Cmaj7),
      ...splitPadBar(CH.G6, CH.D6),
      ...splitChordBar(CH.C, [0, 4], CH.Bm7, [8, 12], 3),
      ...splitPadBar(CH.Cmaj7, CH.D7)
    ],
    arp: [
      'G4?', _, 'B4', 'D5', 'G5', _, 'D5?', _,  'G4?', _, 'B4', 'D5', 'G5', _, 'D5?', _,
      'E4?', _, 'G4', 'B4', 'E5', _, 'B4?', _,  'C4?', _, 'E4', 'G4', 'C5', _, 'G4?', _,
      'G4?', _, 'B4', 'D5', 'G5', _, 'D5?', _,  'D4?', _, 'F#4', 'A4', 'D5', _, 'A4?', _,
      'C4?', _, 'E4', 'G4', 'C5', _, 'G4?', _,  'D4?', _, 'F#4', 'A4', 'D5', _, 'F#5', _,
      ...arpFill(['E4', 'G4', 'B4', 'E5'], 8),  ...arpFill(['C4', 'E4', 'G4', 'C5'], 8),
      ...arpFill(['G4', 'B4', 'D5', 'G5'], 8),  ...arpFill(['D4', 'F#4', 'A4', 'D5'], 8),
      ...arpFill(['C4', 'E4', 'G4', 'C5'], 4),  ...arpFill(['D4', 'F#4', 'A4', 'D5'], 4),
      ...arpFill(['B3', 'D4', 'F#4', 'B4'], 4), ...arpFill(['E4', 'G4', 'B4', 'E5'], 4),
      ...arpFill(['C4', 'E4', 'G4', 'C5'], 8),  ...arpFill(['D4', 'F#4', 'A4', 'D5'], 8)
    ],
    counter: [
      ...restBar(4),
      'G5', '-', '-', '-',  'E5', '-', '-', '-',  'E5', '-', '-', '-',  'G5', '-', _, _,
      'D5', '-', '-', '-',  'G5', '-', '-', '-',  'F#5', '-', '-', '-', 'D5', '-', _, _,
      'E5', '-', 'G5', '-', 'F#5', '-', 'A5', '-', 'F#5', '-', 'B5', '-', 'E5', '-', _, _,
      'E5', '-', 'G5', '-', 'C6', '-', '-', '-',  'A5', '-', 'F#5', '-', 'D5', '-', _, _
    ],
    drums:
      'K.h.S.shK.K.S.h.' +
      'K.h.S.shK.h.S.hH' +
      'K.h.S.shK.K.S.h.' +
      'K.h.S.shK.K.STtS' +
      'K.hKS.h.K.K.S.sh' +
      'K.hKS.h.K.h.S.Tt' +
      'K.hKS.h.K.K.S.sh' +
      'K.hKS.h.K.KKTTSS',
    perc:
      'C...H...C...H...' +
      '....H.......H...' +
      'C...H...C...H...' +
      '....H.......H..C' +
      'C.R.H.R.C.R.H.R.' +
      '..R.H.R...R.H.R.' +
      'C.R.H.R.C.R.H.R.' +
      '..R.H.R...R.H..C'
  },

  // 11. FANTASY AIRSHIP — "Crystal Sky Dreadnought" (128 steps, 140 BPM, C major)
  // World 3 Fantasy: High-flying symphonic synthwave airship rock!
  fantasy_airship: {
    bpm: 140,
    loop: true,
    bassStyle: 'rock',
    bassStyleB: 'rock',
    leadStyle: 'brass',
    leadStyleB: 'supersaw',
    chordStyle: 'stabs',
    chordStyleB: 'strings',
    arpStyle: 'harp',
    counterStyle: 'brass',
    kickStyle: 'rock',
    swing: 0,
    sidechainDepth: 0.22,
    reverbMix: 0.40,
    delayMix: 0.28,
    sectionFilter: [0.96, 1.02, 1.10, 1.18, 1.16, 1.24, 1.30, 1.36],
    bassVol: 0.28,
    leadVol: 0.15,
    chordVol: 0.072,
    arpVol: 0.064,
    counterVol: 0.095,
    bass: [
      // Section A: Driving sky-ship pedal (C -> Am -> F -> G)
      'C2!', 'C2', 'G2', 'C2',  'C2', 'E2', 'G2', 'C2',  'C2!', 'C2', 'G2', 'C2',  'C3', 'B2', 'A2', 'G2',
      'A1!', 'A1', 'E2', 'A1',  'A1', 'C2', 'E2', 'A1',  'A1!', 'A1', 'E2', 'A1',  'A2', 'G2', 'F2', 'E2',
      'F2!', 'F2', 'C3', 'F2',  'F2', 'A2', 'C3', 'F2',  'F2!', 'F2', 'C3', 'F2',  'F2', 'G2', 'A2', 'F2',
      'G2!', 'G2', 'D3', 'G2',  'G2', 'B2', 'D3', 'G2',  'G2!', 'A2', 'B2', 'D3',  'G3', 'F3', 'D3', 'B2',
      // Section B: Cloud-piercing bridge & triumphant modulation lift (Am -> F -> G -> E7 -> Am -> Dm -> F -> G!)
      'A1!', 'A1', 'E2', 'A2',  'A1', 'E2', 'A2', 'G2',  'F2!', 'F2', 'C3', 'F2',  'F2', 'A2', 'C3', 'A2',
      'G2!', 'G2', 'D3', 'G2',  'G2', 'B2', 'D3', 'B2',  'E2!', 'E2', 'B2', 'E3',  'E2', 'G#2', 'B2', 'D3',
      'A1!', 'A1', 'E2', 'A2',  'G2', 'E2', 'C2', 'A1',  'D2!', 'D2', 'A2', 'D3',  'C3', 'A2', 'F2', 'D2',
      'F2!', 'F2', 'C3', 'F2',  'F2', 'A2', 'C3', 'A2',  'G2!', 'G2', 'D3', 'G3',  'F3', 'D3', 'B2', 'G2'
    ],
    lead: [
      // Section A: Soaring FF-style airship brass melody
      'G5!', '-', '-', 'E5',  'C5', '-', 'D5', 'E5',   'G5!', '-', 'A5', '-',  'G5', '-', '-', _,
      'A5!', '-', '-', 'E5',  'C5', '-', 'E5', 'A5',   'C6!', '-', 'B5', 'A5', 'E5', '-', '-', _,
      'F5!', '-', '-', 'A5',  'C6!', '-', 'B5', 'A5',  'F5', '-', 'C5', '-',   'F5', '-', 'A5', '-',
      'G5!', '-', '-', 'B5',  'D6!', '-', 'B5', 'G5',  'B5', '-', 'A5', 'G5',  'D5', '-', 'F5', 'G5',
      // Section B: Through the storm clouds — dramatic JRPG symphonic peak!
      'C6!', '-', '-', 'B5',  'A5', '-', 'E5', 'A5',   'C6!', '-', 'D6', 'C6', 'A5', '-', 'F5', _,
      'B5!', '-', '-', 'A5',  'G5', '-', 'D5', 'G5',   'B5!', '-', 'E6', 'D6', 'B5', '-', 'G#5', _,
      'A5!', '-', 'C6', 'E6', 'D6', 'C6', 'B5', 'A5',  'F5!', '-', 'A5', 'D6', 'C6', 'A5', 'F5', _,
      'A5!', '-', 'C6', 'F6', 'E6', 'D6', 'C6', 'A5',  'B5!', '-', 'D6', 'G6', 'F6', 'D6', 'B5', 'G5'
    ],
    chord: [
      ...stabBar(CH.Cmaj7, [0, 6, 12], 1),
      ...stabBar(CH.Am7, [0, 6, 12], 1),
      ...stabBar(CH.Fmaj7, [0, 6, 12], 1),
      ...stabBar(CH.G6, [0, 6, 10, 14], 1),
      // Section B: Soaring sky-ship strings!
      ...splitPadBar(CH.Am7, CH.Fmaj7),
      ...splitPadBar(CH.G, CH.E7),
      ...splitPadBar(CH.Am, CH.Dm7),
      ...splitPadBar(CH.Fmaj7, CH.G7)
    ],
    arp: [
      ...arpFill(['C4', 'E4', 'G4', 'C5', 'E5', 'C5', 'G4', 'E4'], 16),
      ...arpFill(['A3', 'C4', 'E4', 'A4', 'C5', 'A4', 'E4', 'C4'], 16),
      ...arpFill(['F4', 'A4', 'C5', 'F5', 'C5', 'A4', 'F4', 'A4'], 16),
      ...arpFill(['G4', 'B4', 'D5', 'G5', 'D5', 'B4', 'G4', 'B4'], 16),
      ...arpFill(['A4', 'C5', 'E5', 'A5'], 8), ...arpFill(['F4', 'A4', 'C5', 'F5'], 8),
      ...arpFill(['G4', 'B4', 'D5', 'G5'], 8), ...arpFill(['E4', 'G#4', 'B4', 'E5'], 8),
      ...arpFill(['A4', 'E5', 'C5', 'A5'], 8), ...arpFill(['D4', 'A4', 'F4', 'D5'], 8),
      ...arpFill(['F4', 'C5', 'A4', 'F5'], 8), ...arpFill(['G4', 'D5', 'B4', 'G5'], 8)
    ],
    counter: [
      ...restBar(4),
      'E5', '-', '-', '-',  'A5', '-', '-', '-',  'A5', '-', '-', '-',  'F5', '-', _, _,
      'G5', '-', '-', '-',  'B5', '-', '-', '-',  'G#5', '-', '-', '-', 'B5', '-', _, _,
      'C6', '-', 'A5', '-', 'E5', '-', '-', '-',  'A5', '-', 'F5', '-', 'D5', '-', _, _,
      'C6', '-', 'A5', '-', 'F5', '-', '-', '-',  'D6', '-', 'B5', '-', 'G5', '-', _, _
    ],
    drums:
      'K.h.S.h.K.KK.hS.' +
      'K.h.S.h.K.K.S.hH' +
      'K.h.S.h.K.KK.hS.' +
      'K.K.S.h.K.KKTTSS' +
      'K.hKS.h.K.KK.hS.' +
      'K.hKS.h.K.K.S.Tt' +
      'K.hKS.h.K.KK.hS.' +
      'K.K.S.h.K.KKTTSS',
    perc:
      'C...H...C...H...' +
      '....H...C...H...' +
      'C...H...C...H...' +
      '....H...C...P..C' +
      'C.R.H.R.C.R.H.R.' +
      '..R.H.R.C.R.H.R.' +
      'C.R.H.R.C.R.H.R.' +
      '..R.H.R.C...P..C'
  },

  // 12. BOSS — "Boss Clash" (128 steps, 148 BPM, E minor / Phrygian)
  // High-stakes Streets of Rage 4 industrial-funk-metal boss clash!
  boss: {
    bpm: 148,
    loop: true,
    bassStyle: 'rock',
    bassStyleB: 'acid',
    leadStyle: 'guitar',
    leadStyleB: 'brass',
    chordStyle: 'power_chords',
    chordStyleB: 'rave',
    arpStyle: 'acid_seq',
    counterStyle: 'guitar',
    kickStyle: 'rock',
    swing: 0,
    sidechainDepth: 0.28,
    reverbMix: 0.30,
    delayMix: 0.24,
    sectionFilter: [0.96, 1.04, 1.12, 1.22, 1.18, 1.26, 1.32, 1.40],
    bassVol: 0.30,
    leadVol: 0.15,
    chordVol: 0.075,
    arpVol: 0.052,
    counterVol: 0.095,
    bass: [
      // Section A: Gritty Phrygian boss riff
      'E2!', 'E2', 'F2!', 'E2',  'E2', 'E2', 'G2', 'F2',  'E2!', 'E2', 'F2!', 'E2',  'A#2!', 'A2', 'G2', 'F#2',
      'E2!', 'E2', 'E3!', 'E2',  'F2', 'E2', 'G2', 'E2',  'E2!', 'E2', 'E3!', 'E2',  'C3', 'B2', 'A2', 'G2',
      'C2!', 'C2', 'C3!', 'C2',  'D2', 'C2', 'E2', 'D2',  'D2!', 'D2', 'D3!', 'D2',  'E2', 'D2', 'F#2', 'E2',
      'B1!', 'B1', 'B2!', 'B1',  'C2', 'B1', 'D#2', 'B1', 'B1!', 'C2', 'D#2', 'F#2', 'B2!', 'A2', 'G2', 'F#2',
      // Section B: Frenetic second-phase counterattack (Am -> G -> F -> E7 -> C -> D -> B7!)
      'A1!', 'A1', 'A2!', 'A1',  'C2', 'A1', 'E2', 'A1',  'G1!', 'G1', 'G2!', 'G1',  'B1', 'G1', 'D2', 'G1',
      'F2!', 'F2', 'F3!', 'F2',  'A2', 'F2', 'C3', 'F2',  'E2!', 'E2', 'E3!', 'E2',  'G#2', 'B2', 'D3', 'B2',
      'C2!', 'C2', 'C3!', 'G2',  'E2', 'G2', 'C3', 'G2',  'D2!', 'D2', 'D3!', 'A2',  'F#2', 'A2', 'D3', 'A2',
      'B1!', 'B1', 'B2!', 'B1',  'D#2!', 'F#2', 'B2!', 'F#2', 'B1!', 'C2', 'D#2', 'F#2', 'B2!', 'C3', 'B2', 'A2'
    ],
    lead: [
      // Section A: Screaming street boss theme
      'E5!', 'E5', _, 'B4',    'C5!', '-', 'A#4', 'B4',  'E5!', _, 'G5', 'F#5',   'E5', 'D5', 'B4', 'G4',
      'E5!', '-', 'F5', 'E5',  'G5!', '-', 'F5', 'E5',   'B5!', '-', 'A5', 'G5',  'F#5', 'E5', 'D5', 'B4',
      'C5!', 'C5', _, 'G4',    'A4', '-', 'C5', 'D5',    'D5!', 'D5', _, 'A4',    'B4', '-', 'D5', 'E5',
      'F#5!', '-', 'D#5', 'B4', 'D#5', 'F#5', 'B5!', '-', 'C6!', 'B5', 'A5', 'F#5', 'D#5', 'F#5', 'B5!', '-',
      // Section B: Rising brass stabs & furious shred!
      'A5!', '-', 'C6', 'B5',  'A5', '-', 'E5', 'A5',    'G5!', '-', 'B5', 'A5',  'G5', '-', 'D5', 'G5',
      'F5!', '-', 'A5', 'G5',  'F5', '-', 'C5', 'F5',    'G#5!', '-', 'B5', 'E6', 'D6', 'B5', 'G#5', 'E5',
      'G5!', 'C6', 'E6!', '-', 'D6', 'C6', 'B5', 'G5',   'A5!', 'D6', 'F#6!', '-', 'E6', 'D6', 'C6', 'A5',
      'B5!', '-', 'F#5', 'D#5', 'F#5', 'B5', 'D#6!', '-', 'E6!', 'D#6', 'B5', 'A5', 'F#5', 'D#5', 'B4', _
    ],
    chord: [
      ...stabBar(CH.Em5, [0, 3, 6, 8, 11, 14], 0),
      ...stabBar(CH.Em5, [0, 3, 6, 8, 11, 14], 0),
      ...splitChordBar(CH.C5, [0, 3, 6], CH.D5, [8, 11, 14], 0),
      ...stabBar(CH.B5, [0, 3, 6, 8, 10, 12, 14], 0),
      // Section B: Staccato rave/brass hits
      ...splitChordBar(CH.Am7, [0, 3, 6], CH.G, [8, 11, 14], 0),
      ...splitChordBar(CH.F, [0, 3, 6], CH.E7, [8, 11, 14], 0),
      ...splitChordBar(CH.C, [0, 3, 6], CH.D, [8, 11, 14], 0),
      ...stabBar(CH.B7, [0, 3, 6, 8, 10, 12, 14], 0)
    ],
    arp: [
      ...restBar(4),
      'A4', _, 'E5?', 'C5', _, 'A5', _, 'E5',  'G4', _, 'D5?', 'B4', _, 'G5', _, 'D5',
      'F4', _, 'C5?', 'A4', _, 'F5', _, 'C5',  'E4', _, 'B4?', 'G#4', _, 'E5', _, 'B4',
      'C5', _, 'G5?', 'E5', _, 'C6', _, 'G5',  'D5', _, 'A5?', 'F#5', _, 'D6', _, 'A5',
      'B4', 'D#5', 'F#5!', 'B5', 'F#5', 'D#5', 'B4', 'F#5', 'B5!', _, 'F#5', _, 'D#5', _, _, _
    ],
    counter: [
      ...restBar(4),
      'E5', '-', '-', '-',  'C5', '-', '-', '-',  'D5', '-', '-', '-',  'B4', '-', _, _,
      'C5', '-', '-', '-',  'A4', '-', '-', '-',  'B4', '-', 'E5', '-', 'G#5', '-', _, _,
      'E5', '-', 'G5', '-', 'C6', '-', '-', '-',  'F#5', '-', 'A5', '-', 'D6', '-', _, _,
      'F#5', '-', 'B5', '-', 'A5', '-', 'F#5', '-', 'D#5', '-', 'B4', '-', _, _, _, _
    ],
    drums:
      'KKh.S.KKK.h.S.KK' +
      'KKh.S.KKK.KKSTtS' +
      'KKh.S.KKK.h.S.KK' +
      'KKh.S.KKK.K.SSSS' +
      'KKh.S.KKK.hKS.KK' +
      'KKh.S.KKK.KKSTtS' +
      'KKh.S.KKK.hKS.KK' +
      'KKh.S.KKK.KKTTSS',
    perc:
      'C.H...H...H...H.' +
      'C.H...H...H...C.' +
      'C.H...H...H...H.' +
      'C.H...H...H..TTC' +
      'C.H.P.H.C.H.P.H.' +
      'C.H.P.H.C.H.P..C' +
      'C.H.P.H.C.H.P.H.' +
      'C.H.P.H.C.C.P..C'
  },

  // 13. FINAL BOSS — "Empress of Retcon" (128 steps, 156 BPM, E Phrygian Dominant)
  // World 3 Fantasy: Dramatic gothic cathedral organ + choir exploding into symphonic-metal shred!
  final_boss: {
    bpm: 156,
    loop: true,
    bassStyle: 'rock',
    bassStyleB: 'rock',
    leadStyle: 'guitar',
    leadStyleB: 'brass',
    chordStyle: 'organ',
    chordStyleB: 'choir_pad',
    arpStyle: 'harp',
    counterStyle: 'guitar',
    kickStyle: 'rock',
    swing: 0,
    sidechainDepth: 0.22,
    reverbMix: 0.48,
    delayMix: 0.26,
    sectionFilter: [0.94, 1.08, 1.18, 1.26, 1.22, 1.30, 1.38, 1.44],
    bassVol: 0.29,
    leadVol: 0.15,
    chordVol: 0.085,
    arpVol: 0.062,
    counterVol: 0.10,
    bass: [
      // Section A: Cathedral organ proclamation exploding into E Phrygian Dominant shred!
      'E2!', '-', '-', '-',  'E2', '-', 'G#2', 'B2',   'F2!', '-', '-', '-',  'F2', 'G#2', 'A2', 'B2',
      'D2!', 'D2', 'D3!', 'D2', 'F2', 'D2', 'A2', 'D2', 'E2!', 'E2', 'E3!', 'E2', 'G#2', 'E2', 'B2', 'G#2',
      'A1!', 'A1', 'A2!', 'A1', 'C2', 'A1', 'E2', 'A1', 'F2!', 'F2', 'F3!', 'F2', 'A2', 'F2', 'C3', 'A2',
      'D2!', 'D2', 'D3!', 'D2', 'A2', 'F2', 'D2', 'F2', 'E2!', 'E2', 'E3!', 'E2', 'B2', 'G#2', 'F2', 'E2',
      // Section B: Transcendent gothic symphonic-metal final duel! (Am -> F -> Dm -> E -> F -> G -> Am -> B7 -> E!)
      'A1!', 'A1', 'E2', 'A2',  'A1', 'C2', 'E2', 'A2', 'F2!', 'F2', 'C3', 'F2',  'F2', 'A2', 'C3', 'A2',
      'D2!', 'D2', 'A2', 'D3',  'D2', 'F2', 'A2', 'F2', 'E2!', 'E2', 'B2', 'E3',  'E2', 'G#2', 'B2', 'G#2',
      'F2!', 'F2', 'C3', 'F2',  'G2!', 'G2', 'D3', 'G2', 'A1!', 'A1', 'E2', 'A2', 'C3', 'B2', 'A2', 'G2',
      'F2!', 'F2', 'A2', 'C3',  'B1!', 'B1', 'F#2', 'B2', 'E2!', 'E2', 'B2', 'E3', 'D3', 'B2', 'G#2', 'F2'
    ],
    lead: [
      // Section A: Gothic proclamation -> Phrygian eruption
      'E5!', '-', '-', '-',    'G#5!', '-', 'B5', '-',  'C6!', '-', 'A5', '-',   'F5', '-', 'E5', _,
      'D5!', 'F5', 'A5', 'D6!', 'C6', 'A5', 'F5', 'D5', 'E5!', 'G#5', 'B5', 'E6!', 'D6', 'B5', 'G#5', 'E5',
      'C6!', '-', 'B5', 'A5',  'E5', 'A5', 'C6', 'E6',  'F6!', '-', 'E6', 'C6',  'A5', 'F5', 'A5', 'C6',
      'D6!', '-', 'A5', 'F5',  'D5', 'F5', 'A5', 'D6',  'E6!', 'D6', 'C6', 'B5', 'A5', 'G#5', 'F5', 'E5',
      // Section B: Tragic-heroic soaring final battle anthem!
      'E6!', '-', 'D6', 'C6',  'B5', '-', 'A5', 'E5',   'F6!', '-', 'E6', 'C6',  'A5', '-', 'C6', 'F6',
      'D6!', '-', 'C6', 'A5',  'F5', '-', 'A5', 'D6',   'E6!', '-', 'D6', 'B5',  'G#5', '-', 'B5', 'E6',
      'F6!', '-', 'E6', 'C6',  'G6!', '-', 'F6', 'D6',  'E6!', '-', 'C6', 'A5',  'E5', 'A5', 'C6', 'E6',
      'F6!', '-', 'D6', 'A5',  'F#5!', 'A5', 'B5', 'D#6', 'E6!', '-', 'D6', 'B5', 'G#5', 'F5', 'E5', _
    ],
    chord: [
      ...splitPadBar(CH.E, CH.F),
      ...splitChordBar(CH.Dm, [0, 4], CH.E, [8, 12], 3),
      ...splitChordBar(CH.AmLow, [0, 4], CH.F, [8, 12], 3),
      ...splitChordBar(CH.Dm, [0, 4], CH.E, [8, 12], 3),
      // Section B: Massive haunted cathedral choir pads!
      ...splitPadBar(CH.Am, CH.F),
      ...splitPadBar(CH.Dm, CH.E),
      ...splitChordBar(CH.F, [0, 4], CH.Am, [8, 12], 3),
      ...splitChordBar(CH.Dm, [0, 4], CH.E, [8, 12], 3)
    ],
    arp: [
      // Baroque harpsichord-synth cathedral arpeggios!
      ...arpFill(['E4', 'G#4', 'B4', 'E5'], 8), ...arpFill(['F4', 'A4', 'C5', 'F5'], 8),
      ...arpFill(['D4', 'F4', 'A4', 'D5'], 8),  ...arpFill(['E4', 'G#4', 'B4', 'E5'], 8),
      ...arpFill(['A4', 'C5', 'E5', 'A5'], 8),  ...arpFill(['F4', 'A4', 'C5', 'F5'], 8),
      ...arpFill(['D4', 'F4', 'A4', 'D5'], 8),  ...arpFill(['E4', 'G#4', 'B4', 'E5'], 8),
      ...arpFill(['A4', 'E5', 'C5', 'A5'], 8),  ...arpFill(['F4', 'C5', 'A4', 'F5'], 8),
      ...arpFill(['D4', 'A4', 'F4', 'D5'], 8),  ...arpFill(['E4', 'B4', 'G#4', 'E5'], 8),
      ...arpFill(['F4', 'A4', 'C5', 'F5'], 4),  ...arpFill(['G4', 'B4', 'D5', 'G5'], 4),
      ...arpFill(['A4', 'C5', 'E5', 'A5'], 8),
      ...arpFill(['D4', 'F4', 'A4', 'D5'], 4),  ...arpFill(['B3', 'D#4', 'F#4', 'B4'], 4),
      ...arpFill(['E4', 'G#4', 'B4', 'E5'], 8)
    ],
    counter: [
      ...restBar(4),
      'C6', '-', '-', '-',  'A5', '-', '-', '-',  'C6', '-', '-', '-',  'A5', '-', _, _,
      'A5', '-', '-', '-',  'F5', '-', '-', '-',  'B5', '-', '-', '-',  'G#5', '-', _, _,
      'C6', '-', 'A5', '-', 'D6', '-', 'B5', '-', 'C6', '-', 'A5', '-', 'E5', '-', _, _,
      'A5', '-', 'F5', '-', 'D#5', '-', 'B5', '-', 'G#5', '-', 'B5', '-', 'E5', '-', _, _
    ],
    drums:
      'K...T...K..TTtSS' +
      'KKh.S.KKK.KKSTtS' +
      'KKh.S.KKK.KK.hSS' +
      'KKh.S.KKK.KKTTSS' +
      'KKh.S.KKK.hKS.KK' +
      'KKh.S.KKK.KKSTtS' +
      'KKh.S.KKK.hKS.KK' +
      'KKh.S.KKK.KKTTSS',
    perc:
      'C.......C..P..C.' +
      'C.H...H...H...H.' +
      'C.H...H...H...H.' +
      'C.H...H...H.P..C' +
      'C.R.P.R.C.R.P.R.' +
      'C.R.P.R.C.R.P..C' +
      'C.R.P.R.C.R.P.R.' +
      'C.R.P.R.C.C.P..C'
  },

  // 14. CUTSCENE — "Story Interlude" (64 steps, 96 BPM, A minor)
  // Cinematic synth-noir drama: lush analog pads, deep sub pulse, stereo glass bells.
  cutscene: {
    bpm: 96,
    loop: true,
    bassStyle: 'sub_reese',
    bassStyleB: 'synth',
    leadStyle: 'bell',
    leadStyleB: 'hero',
    chordStyle: 'pad',
    chordStyleB: 'strings',
    arpStyle: 'bell_sparkle',
    kickStyle: 'soft',
    swing: 0.02,
    sidechainDepth: 0.14,
    reverbMix: 0.56,
    delayMix: 0.38,
    sectionFilter: [0.80, 0.90, 1.04, 0.96],
    bassVol: 0.23,
    leadVol: 0.135,
    chordVol: 0.078,
    arpVol: 0.048,
    bass: [
      'A2', '-', '-', '-',  '-', '-', 'E2?', _,  'F2', '-', '-', '-',  '-', '-', 'C2?', _,
      'D2', '-', '-', '-',  '-', '-', 'A2?', _,  'E2', '-', '-', '-',  '-', '-', 'G#2', _,
      'F2', '-', '-', '-',  '-', '-', 'C2?', _,  'G2', '-', '-', '-',  '-', '-', 'D2?', _,
      'E2', '-', '-', '-',  '-', '-', 'B1?', _,  'A2', '-', '-', '-',  '-', '-', 'E2?', _
    ],
    lead: [
      'E5', '-', '-', 'C5', 'B4', '-', 'A4', '-',  'C5', '-', '-', 'A4', 'F4', '-', _, _,
      'D5', '-', 'F5', '-', 'E5', '-', 'D5', 'C5', 'B4', '-', '-', '-',  '-', _, _, _,
      'A4', '-', 'C5', '-', 'F5', '-', 'E5', 'C5', 'B4', '-', 'D5', '-', 'G5', '-', 'F5', 'D5',
      'E5', '-', 'G5', '-', 'B5', '-', 'G#5', 'E5', 'A5', '-', '-', '-', 'E5', '-', _, _
    ],
    chord: [
      ...splitPadBar(CH.Am9, CH.Fmaj7),
      ...splitPadBar(CH.Dm9, CH.E7),
      ...splitPadBar(CH.Fmaj7, CH.G6),
      ...splitPadBar(CH.Em7, CH.Am9)
    ],
    arp: [
      'A4?', _, _, 'E5',  _, _, 'C5?', _,   'F4?', _, _, 'C5',  _, _, 'A4?', _,
      'D4?', _, _, 'A4',  _, _, 'F4?', _,   'E4?', _, _, 'B4',  _, _, 'G#4?', _,
      'F4?', _, 'C5', _,  'A4?', _, 'E5', _, 'G4?', _, 'D5', _, 'B4?', _, 'G5', _,
      'E4?', _, 'B4', _,  'G#4?', _, 'E5', _, 'A4?', _, 'E5', _, 'C5?', _, _, _
    ],
    drums:
      'K.......s...k.h.' +
      'K.......s...t.h.' +
      'K...h...S...k.h.' +
      'K...h...S...T.t.',
    perc:
      'C...R.......R...' +
      '....R...P.......' +
      'C...R.......R...' +
      '....R...P...C...'
  },

  // 15. STAGE CLEAR — "Stage Clear Fanfare" (32 steps, 126 BPM, C major, non-looping)
  // Triumphant modern-retro supersaw brass arcade fanfare (C -> F -> G -> Ab -> Bb -> C!)
  stage_clear: {
    bpm: 126,
    loop: false,
    bassStyle: 'electro_funk',
    leadStyle: 'brass',
    chordStyle: 'house',
    arpStyle: 'bell_sparkle',
    counterStyle: 'supersaw',
    kickStyle: 'punch',
    swing: 0,
    sidechainDepth: 0.16,
    reverbMix: 0.45,
    delayMix: 0.30,
    sectionFilter: [1.10, 1.28],
    bassVol: 0.28,
    leadVol: 0.16,
    chordVol: 0.08,
    arpVol: 0.068,
    counterVol: 0.10,
    bass: [
      'C3!', _, 'G2', 'C3',  'F2!', _, 'A2', 'F2',   'G2!', _, 'B2', 'G2',   'C3!', _, 'E2', 'G2',
      'Ab2!', '-', 'Ab2', _, 'Bb2!', '-', 'Bb2', _,  'C3!', '-', '-', '-',   '-', '-', '-', '-'
    ],
    lead: [
      'C5!', 'C5', 'E5', 'G5', 'F5!', '-', 'A5', '-', 'G5!', '-', 'B5', '-', 'C6!', '-', 'G5', _,
      'G#5!', '-', 'C6!', '-', 'A#5!', '-', 'D6!', '-', 'C6!', '-', '-', '-', '-', '-', '-', '-'
    ],
    chord: [
      CH.Cmaj7, '-', '-', '-',  CH.Fmaj7, '-', '-', '-',  CH.G6, '-', '-', '-',  CH.Cmaj7, '-', '-', '-',
      CH.Ab, '-', '-', '-',     CH.Bb, '-', '-', '-',     CH.Cmaj7, '-', '-', '-', '-', '-', '-', '-'
    ],
    arp: [
      'C5', 'E5', 'G5', 'C6',  'F5', 'A5', 'C6', 'A5',  'G5', 'B5', 'D6', 'B5',  'C6', 'E6', 'G6', _,
      'G#5', 'C6', 'D#6', _,   'A#5', 'D6', 'F6', _,    'C6', 'E6', 'G6', 'C7!', '-', '-', _, _
    ],
    counter: [
      'G4', '-', '-', '-',  'A4', '-', '-', '-',  'B4', '-', '-', '-',  'E5', '-', _, _,
      'D#5', '-', '-', '-', 'F5', '-', '-', '-',  'G5!', '-', '-', '-', '-', '-', _, _
    ],
    drums:
      'K.h.S.h.K.TTS.h.' +
      'K...K...K.......',
    perc:
      'C.......C...C...' +
      'C...C...C.......'
  },

  // 16. VICTORY ENDING — "Birthday Credits Jam" (128 steps, 124 BPM, C major)
  // Warm celebratory synthwave / city-pop credits jam!
  victory_ending: {
    bpm: 124,
    loop: true,
    bassStyle: 'electro_funk',
    bassStyleB: 'slap',
    leadStyle: 'bell',
    leadStyleB: 'brass',
    chordStyle: 'house',
    chordStyleB: 'strings',
    arpStyle: 'bell_sparkle',
    counterStyle: 'supersaw',
    kickStyle: 'punch',
    swing: 0.055,
    sidechainDepth: 0.28,
    reverbMix: 0.38,
    delayMix: 0.28,
    sectionFilter: [0.95, 1.02, 1.10, 1.16, 1.14, 1.20, 1.26, 1.22],
    bassVol: 0.28,
    leadVol: 0.145,
    chordVol: 0.075,
    arpVol: 0.056,
    counterVol: 0.09,
    bass: [
      // Section A: Sunny city-pop groove (C -> G -> Am -> F -> C -> F -> G -> C)
      'C2!', _, 'C3!', 'C2',  'E2', 'G2', 'A2', 'G2',  'G2!', _, 'G3!', 'G2',  'D2', 'G2', 'B2', 'G2',
      'A1!', _, 'A2!', 'A1',  'C2', 'E2', 'G2', 'E2',  'F2!', _, 'F3!', 'F2',  'C2', 'F2', 'A2', 'F2',
      'C2!', _, 'C3!', 'C2',  'G2', 'C3', 'E2', 'G2',  'F2!', _, 'F3!', 'F2',  'A2', 'G2', 'F2', 'E2',
      'G2!', _, 'G3!', 'G2',  'D2', 'G2', 'B2', 'D3',  'C2!', _, 'C3!', 'G2',  'E2', 'G2', 'A2', 'B2',
      // Section B: Heartfelt nostalgic city-pop chorus (Fmaj7 -> G6 -> Em7 -> Am7 -> Dm7 -> G7 -> Cmaj7!)
      'F2!', _, 'F3!', 'F2',  'C2', 'F2', 'A2', 'F2',  'G2!', _, 'G3!', 'G2',  'D2', 'G2', 'B2', 'G2',
      'E2!', _, 'E3!', 'E2',  'B1', 'E2', 'G2', 'E2',  'A1!', _, 'A2!', 'A1',  'E2', 'G2', 'A2', 'G2',
      'D2!', _, 'D3!', 'D2',  'A1', 'D2', 'F2', 'A2',  'G2!', _, 'G3!', 'G2',  'D2', 'F2', 'G2', 'B2',
      'C2!', _, 'C3!', 'C2',  'G2', 'E2', 'C2', 'G2',  'C2!', _, 'G2', 'C3',   'B2', 'A2', 'G2', 'E2'
    ],
    lead: [
      // Section A: Sparkling joyful credits melody
      'E5!', '-', 'G5', 'A5',  'G5', '-', 'E5', 'C5',  'D5!', '-', 'G5', 'A5',  'B5', '-', 'G5', _,
      'C6!', '-', 'B5', 'A5',  'E5', '-', 'A5', 'G5',  'F5!', '-', 'A5', 'C6',  'A5', '-', 'F5', 'G5',
      'E5!', 'G5', 'C6!', '-', 'B5', 'G5', 'E5', 'C5', 'F5!', 'A5', 'C6!', '-', 'D6', 'C6', 'A5', 'F5',
      'G5!', '-', 'B5', 'D6',  'C6', 'B5', 'G5', 'D5', 'C5!', '-', 'E5', 'G5',  'C6', '-', '-', _,
      // Section B: Soaring celebratory birthday chorus!
      'A5!', '-', 'C6', 'D6',  'C6', '-', 'A5', 'F5',  'B5!', '-', 'D6', 'E6',  'D6', '-', 'B5', 'G5',
      'G5!', '-', 'B5', 'D6',  'B5', '-', 'G5', 'E5',  'A5!', '-', 'C6', 'E6',  'C6', '-', 'A5', 'G5',
      'F5!', '-', 'A5', 'C6',  'D6', '-', 'C6', 'A5',  'B5!', '-', 'D6', 'G6',  'F6', 'E6', 'D6', 'B5',
      'C6!', '-', 'G5', 'E5',  'G5', '-', 'C6', 'E6',  'C6!', '-', '-', '-',    'G5', '-', _, _
    ],
    chord: [
      ...splitChordBar(CH.Cmaj7, [0, 2, 6], CH.G6, [8, 10, 14], 1),
      ...splitChordBar(CH.Am7, [0, 2, 6], CH.Fmaj7, [8, 10, 14], 1),
      ...splitChordBar(CH.Cmaj7, [0, 2, 6], CH.Fmaj7, [8, 10, 14], 1),
      ...splitChordBar(CH.G6, [0, 2, 6], CH.Cmaj7, [8, 10, 14], 1),
      // Section B: Warm nostalgic strings!
      ...splitPadBar(CH.Fmaj7, CH.G6),
      ...splitPadBar(CH.Em7, CH.Am9),
      ...splitPadBar(CH.Dm9, CH.G7),
      ...padBar(CH.Cmaj7)
    ],
    arp: [
      'C5?', _, 'G5', _, 'E5?', _, 'C6', _,   'G4?', _, 'D5', _, 'B4?', _, 'G5', _,
      'A4?', _, 'E5', _, 'C5?', _, 'A5', _,   'F4?', _, 'C5', _, 'A4?', _, 'F5', _,
      'C5?', _, 'G5', _, 'E5?', _, 'C6', _,   'F4?', _, 'C5', _, 'A4?', _, 'F5', _,
      'G4?', _, 'D5', _, 'B4?', _, 'G5', _,   'C5', _, 'G5', _,  'E5', _, 'C6', _,
      'F4', _, 'A4?', 'C5', 'E5', _, 'C5?', _, 'G4', _, 'B4?', 'D5', 'G5', _, 'D5?', _,
      'E4', _, 'G4?', 'B4', 'D5', _, 'B4?', _, 'A4', _, 'C5?', 'E5', 'G5', _, 'E5?', _,
      'D4', _, 'F4?', 'A4', 'C5', _, 'A4?', _, 'G4', _, 'B4?', 'D5', 'F5', _, 'D5?', _,
      'C5', _, 'E5?', 'G5', 'B5', _, 'G5?', _, 'C5', _, 'G5', _, 'E5', _, 'C6', _
    ],
    counter: [
      ...restBar(4),
      'F5', '-', '-', '-',  'A5', '-', '-', '-',  'G5', '-', '-', '-',  'B5', '-', _, _,
      'E5', '-', '-', '-',  'G5', '-', '-', '-',  'E5', '-', '-', '-',  'A5', '-', _, _,
      'A5', '-', 'F5', '-', 'D5', '-', '-', '-',  'G5', '-', 'B5', '-', 'D6', '-', _, _,
      'E5', '-', 'G5', '-', 'C6', '-', '-', '-',  'E6', '-', '-', '-',  _, _, _, _
    ],
    drums:
      'K.h.S.shK.h.S.h.' +
      'K.h.S.shK.h.S.hH' +
      'K.h.S.shK.h.S.sh' +
      'K.h.S.shK.K.STtS' +
      'K.h.S.shK.K.S.sh' +
      'K.h.S.shK.K.S.hH' +
      'K.h.S.shK.K.S.sh' +
      'K.h.S.shK.K.STTS',
    perc:
      'C.H.P.H...H.P.H.' +
      '..H.P.H...H.P.H.' +
      'C.H.P.H...H.P.H.' +
      '..H.P.H...H.P..C' +
      'C.R.P.R.R.R.P.R.' +
      '..R.P.R.R.R.P.H.' +
      'C.R.P.R.R.R.P.R.' +
      '..R.P.R.R.R.P..C'
  },

  // 17. GAME OVER — "Game Over" (32 steps, 90 BPM, C minor, non-looping)
  // Dramatic somber synth-noir continue cue with lush descending strings & cathedral organ.
  game_over: {
    bpm: 90,
    loop: false,
    bassStyle: 'sub_reese',
    leadStyle: 'hero',
    chordStyle: 'strings',
    kickStyle: 'soft',
    swing: 0,
    sidechainDepth: 0.10,
    reverbMix: 0.60,
    delayMix: 0.30,
    sectionFilter: [0.92, 0.78],
    bassVol: 0.25,
    leadVol: 0.14,
    chordVol: 0.082,
    bass: [
      'C3', '-', 'B2', '-',  'A#2', '-', 'A2', '-',  'G#2', '-', 'G2', '-',  'F2', '-', 'G2', '-',
      'G#2', '-', '-', '-',  'G2', '-', '-', '-',    'C2', '-', '-', '-',    '-', '-', '-', '-'
    ],
    lead: [
      'G4', '-', 'F#4', '-', 'F4', '-', 'E4', '-',   'D#4', '-', 'D4', '-',  'C4', '-', 'D4', '-',
      'D#4', '-', 'C4', '-', 'B3', '-', 'D4', '-',   'C4', '-', '-', '-',    '-', '-', '-', '-'
    ],
    chord: [
      CH.Cm7, '-', '-', '-', CH.Fm, '-', '-', '-',   CH.Ab, '-', '-', '-',   CH.G7, '-', '-', '-',
      CH.Ab, '-', '-', '-',  CH.G7, '-', '-', '-',   CH.Cm, '-', '-', '-',   '-', '-', '-', '-'
    ],
    drums:
      'S...S...T...t...' +
      'K...T...K.......',
    perc:
      '........C.......' +
      '........C.......'
  }
};

export const TRACKS: Record<string, TrackData> = {};
for (const [key, spec] of Object.entries(RAW_TRACKS)) {
  TRACKS[key] = compileTrack(spec);
}

export const MUSIC_TRACK_CATALOG: MusicCatalogItem[] = [
  { id: 'title', title: 'Neon Rain Title', world: 'Global', bpm: RAW_TRACKS.title.bpm, mood: 'SoR4 Synthwave -> Electro-Funk', bars: TRACKS.title.bars },
  { id: 'select', title: 'Player Select Groove', world: 'Global', bpm: RAW_TRACKS.select.bpm, mood: 'Swung Electro-Funk', bars: TRACKS.select.bars },
  { id: 'glasgow_street', title: 'Sauchiehall Strut', world: 'W1 Glasgow', bpm: RAW_TRACKS.glasgow_street.bpm, mood: 'Electro-Punk Synth-Rock', bars: TRACKS.glasgow_street.bars },
  { id: 'glasgow_subway', title: 'Clockwork Subcrawl', world: 'W1 Glasgow', bpm: RAW_TRACKS.glasgow_subway.bpm, mood: 'Breakbeat Acid-Rock', bars: TRACKS.glasgow_subway.bars },
  { id: 'berlin_street', title: 'Kotti & Spati Midnight', world: 'W2 Berlin', bpm: RAW_TRACKS.berlin_street.bpm, mood: 'Kreuzberg Electro-House', bars: TRACKS.berlin_street.bars },
  { id: 'berlin_club', title: 'Concrete Club 140', world: 'W2 Berlin', bpm: RAW_TRACKS.berlin_club.bpm, mood: 'Berghain Industrial Acid', bars: TRACKS.berlin_club.bars },
  { id: 'corvid_sanctuary', title: 'Parliament of Ravens', world: 'W2 Berlin', bpm: RAW_TRACKS.corvid_sanctuary.bpm, mood: 'Ethereal Choral Synth', bars: TRACKS.corvid_sanctuary.bars },
  { id: 'baki_arena', title: 'Underground Fight Dome', world: 'W2 Berlin', bpm: RAW_TRACKS.baki_arena.bpm, mood: 'Martial Orchestral-Metal', bars: TRACKS.baki_arena.bars },
  { id: 'yujiro_ogre', title: 'The Ogre Descends', world: 'W2 Berlin', bpm: RAW_TRACKS.yujiro_ogre.bpm, mood: 'Demon Back Synth-Metal', bars: TRACKS.yujiro_ogre.bars },
  { id: 'fantasy_zelda', title: 'Emerald Ruins March', world: 'W3 Fantasy', bpm: RAW_TRACKS.fantasy_zelda.bpm, mood: 'JRPG Symphonic Synthwave', bars: TRACKS.fantasy_zelda.bars },
  { id: 'fantasy_airship', title: 'Crystal Sky Dreadnought', world: 'W3 Fantasy', bpm: RAW_TRACKS.fantasy_airship.bpm, mood: 'Symphonic Airship Rock', bars: TRACKS.fantasy_airship.bars },
  { id: 'boss', title: 'Boss Clash', world: 'Combat', bpm: RAW_TRACKS.boss.bpm, mood: 'Industrial-Funk Boss', bars: TRACKS.boss.bars },
  { id: 'final_boss', title: 'Empress of Retcon', world: 'W3 Fantasy', bpm: RAW_TRACKS.final_boss.bpm, mood: 'Gothic Cathedral Metal', bars: TRACKS.final_boss.bars },
  { id: 'cutscene', title: 'Story Interlude', world: 'Story', bpm: RAW_TRACKS.cutscene.bpm, mood: 'Cinematic Synth-Noir', bars: TRACKS.cutscene.bars },
  { id: 'stage_clear', title: 'Stage Clear Fanfare', world: 'Jingle', bpm: RAW_TRACKS.stage_clear.bpm, mood: 'Supersaw Victory Cue', bars: TRACKS.stage_clear.bars },
  { id: 'victory_ending', title: 'Birthday Credits Jam', world: 'Ending', bpm: RAW_TRACKS.victory_ending.bpm, mood: 'City-Pop Synthwave Credits', bars: TRACKS.victory_ending.bars },
  { id: 'game_over', title: 'Game Over', world: 'Jingle', bpm: RAW_TRACKS.game_over.bpm, mood: 'Noir Strings Continue Cue', bars: TRACKS.game_over.bars }
];
