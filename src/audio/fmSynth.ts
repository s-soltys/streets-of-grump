import type { MusicTrack } from '../types/game';

/**
 * Pure Web Audio YM2612-style FM synthesizer & 16th-note chiptune sequencer.
 * Zero external audio files — engineered for authentic Sega Genesis punch
 * (Yuzo Koshiro slap bass, detuned dual-osc FM leads, 90s house triad stabs,
 * sparkling arpeggios, 7-piece retro kit, and warm master soft-limiting).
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
  | 'corvid_awaken';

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

type BassStyle = 'slap' | 'acid' | 'rock' | 'synth';
type LeadStyle = 'brass' | 'synth' | 'trance' | 'hero' | 'guitar' | 'bell';
type ChordStyle = 'house' | 'organ' | 'pad' | 'rave' | 'stabs';
type NoteToken = string | null;
type ChordToken = [string, string, string] | '-' | null;

interface CompiledNote {
  hz: number;
  steps: number;
}

interface CompiledChord {
  hz: [number, number, number];
  steps: number;
}

interface TrackSpec {
  bpm: number;
  loop: boolean;
  bassStyle: BassStyle;
  leadStyle: LeadStyle;
  chordStyle: ChordStyle;
  bassVol?: number;
  leadVol?: number;
  chordVol?: number;
  arpVol?: number;
  bass: NoteToken[];
  lead: NoteToken[];
  chord: ChordToken[];
  arp?: NoteToken[];
  drums: string; // K=kick, S=snare, P=clap, h=closed hat, H=open hat, T=tom, C=crash, .=rest
  perc?: string; // optional layered percussion line (same legend)
}

interface TrackData {
  bpm: number;
  loop: boolean;
  length: number;
  bassStyle: BassStyle;
  leadStyle: LeadStyle;
  chordStyle: ChordStyle;
  bassVol: number;
  leadVol: number;
  chordVol: number;
  arpVol: number;
  bass: (CompiledNote | null)[];
  lead: (CompiledNote | null)[];
  chord: (CompiledChord | null)[];
  arp: (CompiledNote | null)[];
  drums: string;
  perc: string;
}

// ---------------------------------------------------------------------------
// Pitch table & compact composition helpers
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

const hzOf = (name: string): number => {
  const normalized = name.length === 3 && name[1] === 'b' ? `${FLAT_MAP[name.slice(0, 2)] ?? name.slice(0, 2)}${name[2]}` : name;
  return NOTE_HZ[normalized] ?? 0;
};

/** Parse a line of note names with '-' tie tokens into sustained CompiledNotes. */
const compileLine = (tokens: NoteToken[]): (CompiledNote | null)[] => {
  const out: (CompiledNote | null)[] = new Array(tokens.length).fill(null);
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (!tok || tok === '-') continue;
    const hz = hzOf(tok);
    if (hz <= 0) continue;
    let steps = 1;
    while (i + steps < tokens.length && tokens[i + steps] === '-') {
      steps++;
    }
    out[i] = { hz, steps };
  }
  return out;
};

/** Parse a line of 3-note chord voicings with '-' tie tokens. */
const compileChords = (tokens: ChordToken[]): (CompiledChord | null)[] => {
  const out: (CompiledChord | null)[] = new Array(tokens.length).fill(null);
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (!tok || tok === '-') continue;
    const h0 = hzOf(tok[0]);
    const h1 = hzOf(tok[1]);
    const h2 = hzOf(tok[2]);
    if (h0 <= 0 || h1 <= 0 || h2 <= 0) continue;
    let steps = 1;
    while (i + steps < tokens.length && tokens[i + steps] === '-') {
      steps++;
    }
    out[i] = { hz: [h0, h1, h2], steps };
  }
  return out;
};

/** Build a 16-step chord bar by placing one triad on selected step offsets. */
const stabBar = (triad: [string, string, string], steps: number[], tieLen = 0): ChordToken[] => {
  const bar: ChordToken[] = new Array(16).fill(null);
  for (const s of steps) {
    if (s >= 0 && s < 16) {
      bar[s] = triad;
      for (let t = 1; t <= tieLen && s + t < 16; t++) {
        bar[s + t] = '-';
      }
    }
  }
  return bar;
};

/** Build a 16-step split bar with two chords (first 8 steps, last 8 steps). */
const splitChordBar = (
  a: [string, string, string],
  stepsA: number[],
  b: [string, string, string],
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

/** Repeat a short arpeggio motif cleanly to fill `count` 16th-note steps. */
const arpFill = (motif: NoteToken[], count = 16): NoteToken[] => {
  const out: NoteToken[] = [];
  for (let i = 0; i < count; i++) out.push(motif[i % motif.length]);
  return out;
};

const compileTrack = (spec: TrackSpec): TrackData => {
  const length = spec.bass.length;
  return {
    bpm: spec.bpm,
    loop: spec.loop,
    length,
    bassStyle: spec.bassStyle,
    leadStyle: spec.leadStyle,
    chordStyle: spec.chordStyle,
    bassVol: spec.bassVol ?? 0.25,
    leadVol: spec.leadVol ?? 0.125,
    chordVol: spec.chordVol ?? 0.055,
    arpVol: spec.arpVol ?? 0.058,
    bass: compileLine(spec.bass),
    lead: compileLine(spec.lead),
    chord: compileChords(spec.chord),
    arp: spec.arp ? compileLine(spec.arp) : new Array(length).fill(null),
    drums: spec.drums,
    perc: spec.perc ?? '.'.repeat(length)
  };
};

// Reusable triad voicings (rich 90s Genesis inversions)
const CH = {
  C: ['C3', 'E3', 'G3'] as [string, string, string],
  Cm: ['C3', 'D#3', 'G3'] as [string, string, string],
  Csm: ['C#3', 'E3', 'G#3'] as [string, string, string],
  D: ['D3', 'F#3', 'A3'] as [string, string, string],
  Dm: ['D3', 'F3', 'A3'] as [string, string, string],
  Dm7: ['D3', 'F3', 'C4'] as [string, string, string],
  E: ['E3', 'G#3', 'B3'] as [string, string, string],
  E7: ['E3', 'G#3', 'D4'] as [string, string, string],
  Em: ['E3', 'G3', 'B3'] as [string, string, string],
  Em7: ['E3', 'B3', 'D4'] as [string, string, string],
  F: ['F3', 'A3', 'C4'] as [string, string, string],
  Fsm: ['F#3', 'A3', 'C#4'] as [string, string, string],
  G: ['G3', 'B3', 'D4'] as [string, string, string],
  Gm: ['G3', 'A#3', 'D4'] as [string, string, string],
  G6: ['G3', 'B3', 'E4'] as [string, string, string],
  A: ['A2', 'C#3', 'E3'] as [string, string, string],
  Am: ['A3', 'C4', 'E4'] as [string, string, string],
  AmLow: ['A2', 'C3', 'E3'] as [string, string, string],
  Am7: ['A3', 'C4', 'G4'] as [string, string, string],
  Ab: ['G#3', 'C4', 'D#4'] as [string, string, string],
  Bb: ['A#2', 'D3', 'F3'] as [string, string, string],
  B: ['B2', 'D#3', 'F#3'] as [string, string, string],
  Bm: ['B2', 'D3', 'F#3'] as [string, string, string]
};

// ---------------------------------------------------------------------------
// 14 Iconic 16-Bit Tracks (every bar = exact 16 sixteenth-note steps)
// ---------------------------------------------------------------------------

const _ = null;

const RAW_TRACKS: Record<MusicTrackExt, TrackSpec> = {
  // 1. TITLE — Moody neon intro (bars 1-2) -> funky SoR2 slap-bass main hook (bars 3-4)
  title: {
    bpm: 124,
    loop: true,
    bassStyle: 'slap',
    leadStyle: 'brass',
    chordStyle: 'stabs',
    bassVol: 0.27,
    leadVol: 0.13,
    chordVol: 0.052,
    arpVol: 0.052,
    bass: [
      // Bar 1: Em -> C moody pulse
      'E2', '-', _, 'E3',  'E2', _, 'G2', _,   'C2', '-', _, 'C3',  'C2', _, 'G2', _,
      // Bar 2: D -> B7 rising slap fill into hook
      'D2', '-', _, 'D3',  'D2', _, 'A2', _,   'B1', _, 'B2', _,  'A2', 'G2', 'F#2', 'D#2',
      // Bar 3: Em -> C slap-bass funk hook!
      'E2', 'E2', 'E3', 'E2',  _, 'G2', 'A2', 'B2',   'C2', 'C2', 'C3', 'C2',  _, 'G2', 'A2', 'B2',
      // Bar 4: D -> B7 bouncy turnaround
      'D2', 'D2', 'D3', 'D2',  _, 'A2', 'G2', 'F#2',  'B1', _, 'B2', 'B1',  'F#2', 'G2', 'A2', 'B2'
    ],
    lead: [
      // Bar 1: Moody neon call
      'B4', '-', '-', '-',  'E5', '-', 'D5', 'B4',   'G4', '-', '-', '-',  _, _, _, _,
      // Bar 2: Tension swell into drop
      'A4', '-', '-', 'C5',  'B4', '-', 'A4', 'F#4',  'B4', '-', '-', 'D#5',  'F#5', '-', _, _,
      // Bar 3: Iconic funky main hook
      'E5', '-', _, 'E5',  'G5', '-', 'F#5', 'E5',   'D5', 'E5', 'G5', '-',  'E5', 'D5', 'B4', _,
      // Bar 4: Brass answer & resolve
      'F#5', '-', _, 'D5',  'A4', '-', 'D5', 'F#5',  'B5', '-', 'A5', 'F#5',  'D#5', 'B4', '-', _
    ],
    chord: [
      ...splitChordBar(CH.Em, [0], CH.C, [8], 6),
      ...splitChordBar(CH.D, [0], CH.B, [8, 12], 5),
      ...splitChordBar(CH.Em, [0, 3, 6], CH.C, [8, 11, 14], 1),
      ...splitChordBar(CH.D, [0, 3, 6], CH.B, [8, 10, 12, 14], 1)
    ],
    arp: [
      ...arpFill(['E4', 'G4', 'B4', 'E5'], 8), ...arpFill(['C4', 'E4', 'G4', 'C5'], 8),
      ...arpFill(['D4', 'F#4', 'A4', 'D5'], 8), ...arpFill(['B3', 'D#4', 'F#4', 'B4'], 8),
      ...arpFill(['E4', 'B4', 'G4', 'E5'], 8), ...arpFill(['C4', 'G4', 'E4', 'C5'], 8),
      ...arpFill(['D4', 'A4', 'F#4', 'D5'], 8), ...arpFill(['B3', 'F#4', 'D#4', 'B4'], 8)
    ],
    drums:
      'K...S...K..KS...' +
      'K...S...K.K.TTSS' +
      'K..hS..hK.K.S..h' +
      'K..hS..hK.K.TTST',
    perc:
      '..H...H...H...H.' +
      '..H...H...H.P..C' +
      'C.H.P.H...H.P.H.' +
      '..H.P.H...H.P..C'
  },

  // 2. SELECT — Bright energetic character-select funk groove (32 steps, A minor Dorian funk)
  select: {
    bpm: 126,
    loop: true,
    bassStyle: 'slap',
    leadStyle: 'synth',
    chordStyle: 'house',
    bassVol: 0.27,
    leadVol: 0.125,
    chordVol: 0.06,
    bass: [
      // Bar 1: Am7 -> Dm7
      'A2', 'A2', _, 'A3',  _, 'G2', 'A2', 'C3',   'D2', 'D2', _, 'D3',  _, 'C3', 'A2', 'G2',
      // Bar 2: F -> G6 / E7 snappy turnaround
      'F2', 'F2', _, 'F3',  _, 'E2', 'F2', 'G2',   'G2', _, 'B2', 'G2',  'E2', 'G#2', 'B2', 'E3'
    ],
    lead: [
      'E5', _, 'G5', 'E5',  'C5', _, 'D5', 'E5',   'F5', _, 'A5', 'F5',  'D5', 'E5', 'C5', _,
      'A4', _, 'C5', 'D5',  'E5', 'F5', 'E5', 'C5',  'D5', _, 'G5', 'D5',  'E5', 'B4', 'G#4', 'E5'
    ],
    chord: [
      ...splitChordBar(CH.Am7, [2, 6], CH.Dm7, [10, 14], 1),
      ...splitChordBar(CH.F, [2, 6], CH.E7, [12, 14], 1)
    ],
    arp: [
      ...arpFill(['A4', 'C5', 'E5', 'G5'], 8), ...arpFill(['D4', 'F4', 'A4', 'C5'], 8),
      ...arpFill(['F4', 'A4', 'C5', 'E5'], 8), ...arpFill(['G4', 'B4', 'D5', 'G4'], 4),
      'E4', 'G#4', 'B4', 'E5'
    ],
    drums:
      'K.h.S.h.K.K.S.h.' +
      'K.h.S.h.K.K.STTS',
    perc:
      'C.H.P.H...H.P.H.' +
      '..H.P.H...H.P..H'
  },

  // 3. GLASGOW STREET — "Sauchiehall Strut" (128 BPM 90s house-funk, Scottish pentatonic A C D E G)
  glasgow_street: {
    bpm: 128,
    loop: true,
    bassStyle: 'slap',
    leadStyle: 'brass',
    chordStyle: 'house',
    bassVol: 0.28,
    leadVol: 0.13,
    chordVol: 0.062,
    arpVol: 0.046,
    bass: [
      // Bar 1 (A): Am -> G house-funk bounce
      'A2', 'A2', _, 'A3',  _, 'E2', 'G2', 'A2',   'G2', 'G2', _, 'G3',  _, 'D2', 'E2', 'G2',
      // Bar 2 (B): F -> G strut lift
      'F2', 'F2', _, 'F3',  _, 'C2', 'F2', 'G2',   'G2', _, 'G3', 'G2',  'D2', 'E2', 'G2', 'B2',
      // Bar 3 (Chorus 1): Am -> C BIG energy
      'A2', _, 'A3', 'A2',  'G2', 'A2', 'C3', 'D3',  'C2', _, 'C3', 'C2',  'G2', 'A2', 'C3', 'E3',
      // Bar 4 (Chorus 2): F -> Em turnaround
      'F2', 'F2', 'F3', 'F2',  'C2', 'F2', 'G2', 'A2',  'E2', _, 'E3', 'E2',  'G2', 'A2', 'B2', 'G2'
    ],
    lead: [
      // Bar 1 (A): Catchy Scottish-pentatonic strut motif
      'A4', _, 'C5', 'D5',  'E5', '-', 'G5', 'E5',   'D5', _, 'C5', 'D5',  'E5', 'D5', 'C5', 'A4',
      // Bar 2 (B): Answering climb
      'C5', _, 'A4', 'C5',  'D5', '-', 'E5', 'G5',   'A5', '-', 'G5', 'E5',  'D5', 'C5', 'D5', '-',
      // Bar 3 (Chorus 1): Soaring octave hook
      'E5', '-', 'G5', 'A5',  '-', 'G5', 'E5', 'C5',  'E5', '-', 'G5', 'A5',  '-', 'G5', 'E5', 'D5',
      // Bar 4 (Chorus 2): Triumphant bounce back home
      'C5', '-', 'D5', 'E5',  'G5', '-', 'E5', 'D5',  'C5', '-', 'A4', 'G4',  'A4', '-', 'E5', 'D5'
    ],
    chord: [
      ...splitChordBar(CH.Am7, [2, 6], CH.G, [10, 14], 1),
      ...splitChordBar(CH.F, [2, 6], CH.G, [10, 14], 1),
      ...splitChordBar(CH.Am, [0, 2, 6], CH.C, [8, 10, 14], 1),
      ...splitChordBar(CH.F, [0, 2, 6], CH.Em, [8, 10, 14], 1)
    ],
    arp: [
      ...arpFill(['A4', 'C5', 'E5', 'G5'], 8), ...arpFill(['G4', 'B4', 'D5', 'G5'], 8),
      ...arpFill(['F4', 'A4', 'C5', 'A4'], 8), ...arpFill(['G4', 'B4', 'D5', 'G5'], 8),
      ...arpFill(['A4', 'E5', 'C5', 'A5'], 8), ...arpFill(['C5', 'G5', 'E5', 'C6'], 8),
      ...arpFill(['F4', 'C5', 'A4', 'F5'], 8), ...arpFill(['E4', 'B4', 'G4', 'E5'], 8)
    ],
    drums:
      'K.h.K.h.K.h.K.h.' +
      'K.h.K.h.K.h.K.TT' +
      'K.h.K.h.K.h.K.h.' +
      'K.h.K.h.K.h.K.ST',
    perc:
      'C.H.P.H...H.P.H.' +
      '..H.P.H...H.P.H.' +
      'C.H.P.H...H.P.H.' +
      '..H.P.H...H.P..C'
  },

  // 4. GLASGOW SUBWAY — "Clockwork Groove" (136 BPM punchy breakbeat + syncopated slap bass, D minor)
  glasgow_subway: {
    bpm: 136,
    loop: true,
    bassStyle: 'slap',
    leadStyle: 'synth',
    chordStyle: 'stabs',
    bassVol: 0.28,
    leadVol: 0.13,
    chordVol: 0.056,
    bass: [
      // Bar 1: Dm syncopated tunnel groove
      'D2', 'D2', _, 'D3',  _, 'F2', 'G2', _,   'D2', _, 'D3', 'C3',  'A2', 'G2', 'F2', 'E2',
      // Bar 2: Bb -> C climb
      'A#1', 'A#1', _, 'A#2',  _, 'D2', 'F2', _,  'C2', 'C2', _, 'C3',  _, 'G2', 'A2', 'C3',
      // Bar 3: Dm -> F tension run
      'D2', _, 'D3', 'D2',  'F2', 'G2', 'A2', _,  'F2', 'F2', _, 'F3',  _, 'E2', 'F2', 'G2',
      // Bar 4: Gm -> A7 frantic clockwork turnaround
      'G2', 'G2', _, 'G3',  _, 'F2', 'E2', 'D2',  'A1', _, 'A2', 'C#2',  'E2', 'G2', 'A2', 'C#3'
    ],
    lead: [
      // Bar 1: Tight rhythmic underground riff
      'D5', _, 'F5', 'D5',  'G5', '-', 'F5', 'D5',  'A5', _, 'F5', 'D5',  'C5', 'D5', 'F5', _,
      // Bar 2: Answering breakbeat hook
      'A#4', _, 'D5', 'F5',  'D5', '-', 'F5', 'G5',  'E5', _, 'G5', 'C6',  'A5', 'G5', 'E5', 'C5',
      // Bar 3: Driving push
      'D5', 'F5', 'A5', '-',  'G5', 'F5', 'E5', 'D5',  'F5', 'A5', 'C6', '-',  'A5', 'F5', 'C5', _,
      // Bar 4: Dominant snap back to D minor
      'G5', _, 'A#5', 'G5',  'F5', 'E5', 'D5', _,  'E5', 'C#5', 'A4', 'C#5',  'E5', 'G5', 'A5', '-'
    ],
    chord: [
      ...stabBar(CH.Dm, [0, 3, 6, 10, 14], 1),
      ...splitChordBar(CH.Bb, [0, 3, 6], CH.C, [8, 11, 14], 1),
      ...splitChordBar(CH.Dm, [0, 3, 6], CH.F, [8, 11, 14], 1),
      ...splitChordBar(CH.Gm, [0, 3, 6], CH.A, [8, 10, 12, 14], 0)
    ],
    drums:
      'K.h.S..h.hK.S.h.' +
      'K.h.S..h.KK.S.h.' +
      'K.h.S..h.hK.S.h.' +
      'K.K.S..h.hK.STTS',
    perc:
      'C..h..h.H...h.H.' +
      '...h..h.H...h.H.' +
      'C..h..h.H...h.H.' +
      '...h..h.H..P...C'
  },

  // 5. BERLIN STREET — "Kotti Midnight" (134 BPM classic early-'90s synth-house banger, E minor)
  berlin_street: {
    bpm: 134,
    loop: true,
    bassStyle: 'synth',
    leadStyle: 'synth',
    chordStyle: 'house',
    bassVol: 0.27,
    leadVol: 0.13,
    chordVol: 0.068,
    arpVol: 0.042,
    bass: [
      // Bar 1: Em classic M1/FM offbeat octave house pump
      'E2', _, 'E3', _,  'E2', _, 'G2', 'B2',   'E2', _, 'E3', _,  'E2', _, 'D3', 'B2',
      // Bar 2: C
      'C2', _, 'C3', _,  'C2', _, 'E2', 'G2',   'C2', _, 'C3', _,  'C2', _, 'G2', 'B2',
      // Bar 3: D
      'D2', _, 'D3', _,  'D2', _, 'F#2', 'A2',  'D2', _, 'D3', _,  'D2', _, 'A2', 'F#2',
      // Bar 4: Bm -> D lift
      'B1', _, 'B2', _,  'B1', _, 'D2', 'F#2',  'D2', _, 'A2', 'D3',  'B2', 'A2', 'G2', 'F#2'
    ],
    lead: [
      // Bar 1: Nocturnal unforgettable Berlin anthem lead
      'B4', '-', 'E5', '-',  'G5', '-', 'F#5', 'E5',  'D5', _, 'E5', '-',  'B4', '-', _, _,
      // Bar 2: Emotional house lift
      'C5', '-', 'E5', '-',  'G5', '-', 'A5', 'G5',   'E5', '-', 'C5', '-',  'E5', 'G5', 'A5', _,
      // Bar 3: Peak soaring phrase
      'F#5', '-', 'A5', '-',  'B5', '-', 'A5', 'F#5',  'D5', '-', 'F#5', 'A5',  'G5', 'F#5', 'E5', _,
      // Bar 4: Resolution hook
      'D5', '-', 'B4', '-',  'F#5', '-', 'E5', 'D5',  'B4', '-', 'D5', 'E5',  'F#5', 'E5', 'D5', _
    ],
    chord: [
      // Iconic offbeat 90s house triad stabs on steps 2, 6, 10, 14!
      ...stabBar(CH.Em, [2, 6, 10, 14], 1),
      ...stabBar(CH.C, [2, 6, 10, 14], 1),
      ...stabBar(CH.D, [2, 6, 10, 14], 1),
      ...splitChordBar(CH.Bm, [2, 6], CH.D, [10, 12, 14], 1)
    ],
    arp: [
      ...arpFill(['E4', 'G4', 'B4', 'E5'], 16),
      ...arpFill(['C4', 'E4', 'G4', 'C5'], 16),
      ...arpFill(['D4', 'F#4', 'A4', 'D5'], 16),
      ...arpFill(['B3', 'D4', 'F#4', 'B4'], 8), ...arpFill(['D4', 'F#4', 'A4', 'D5'], 8)
    ],
    drums:
      'K..hK..hK..hK..h' +
      'K..hK..hK..hK..h' +
      'K..hK..hK..hK..h' +
      'K..hK..hK..hK.ST',
    perc:
      'C.H.P.H...H.P.H.' +
      '..H.P.H...H.P.H.' +
      'C.H.P.H...H.P.H.' +
      '..H.P.H...H.P..H'
  },

  // 6. BERLIN CLUB — "U-Bahn Rave" (142 BPM warehouse techno, acid-FM bass & trance hook, F# minor)
  berlin_club: {
    bpm: 142,
    loop: true,
    bassStyle: 'acid',
    leadStyle: 'trance',
    chordStyle: 'rave',
    bassVol: 0.25,
    leadVol: 0.125,
    chordVol: 0.06,
    arpVol: 0.055,
    bass: [
      // Bar 1: F#m relentless 16th acid-FM bassline
      'F#2', 'F#2', 'F#3', 'F#2',  'A2', 'F#2', 'F#3', 'F#2',  'F#2', 'F#2', 'E3', 'F#2',  'C#3', 'A2', 'F#2', 'E2',
      // Bar 2: D
      'D2', 'D2', 'D3', 'D2',  'F#2', 'D2', 'D3', 'D2',  'D2', 'D2', 'A2', 'D2',  'D3', 'A2', 'F#2', 'D2',
      // Bar 3: E
      'E2', 'E2', 'E3', 'E2',  'G#2', 'E2', 'E3', 'E2',  'E2', 'E2', 'B2', 'E2',  'E3', 'B2', 'G#2', 'E2',
      // Bar 4: C#m -> E strobe climax
      'C#2', 'C#2', 'C#3', 'C#2',  'E2', 'C#2', 'G#2', 'C#2',  'E2', 'E2', 'E3', 'E2',  'B2', 'G#2', 'E2', 'F#2'
    ],
    lead: [
      // Bar 1: Soaring warehouse trance hook
      'C#5', '-', 'F#5', '-',  'A5', '-', 'G#5', 'F#5',  'E5', '-', 'F#5', '-',  'C#5', '-', _, _,
      // Bar 2: Lift
      'D5', '-', 'F#5', '-',  'A5', '-', 'B5', 'A5',   'F#5', '-', 'D5', '-',  'F#5', 'A5', 'B5', _,
      // Bar 3: Hands in the air peak!
      'E5', '-', 'G#5', '-',  'B5', '-', 'C#6', 'B5',  'G#5', '-', 'E5', '-',  'B5', '-', 'G#5', 'E5',
      // Bar 4: Driving rave cascade back to F#m
      'G#5', '-', 'C#6', '-',  'B5', 'A5', 'G#5', 'F#5',  'E5', 'G#5', 'B5', '-',  'A5', 'G#5', 'F#5', 'E5'
    ],
    chord: [
      ...stabBar(CH.Fsm, [0, 3, 6, 10, 14], 0),
      ...stabBar(CH.D, [0, 3, 6, 10, 14], 0),
      ...stabBar(CH.E, [0, 3, 6, 10, 14], 0),
      ...splitChordBar(CH.Csm, [0, 3, 6], CH.E, [8, 11, 14], 0)
    ],
    arp: [
      ...arpFill(['F#4', 'A4', 'C#5', 'F#5'], 16),
      ...arpFill(['D4', 'F#4', 'A4', 'D5'], 16),
      ...arpFill(['E4', 'G#4', 'B4', 'E5'], 16),
      ...arpFill(['C#4', 'E4', 'G#4', 'C#5'], 8), ...arpFill(['E4', 'G#4', 'B4', 'E5'], 8)
    ],
    drums:
      'Khh.Khh.Khh.Khh.' +
      'Khh.Khh.Khh.Khh.' +
      'Khh.Khh.Khh.Khh.' +
      'Khh.Khh.Khh.SSSS',
    perc:
      'C.H.P.H...H.P.H.' +
      '..H.P.H...H.P.H.' +
      'C.H.P.H...H.P.H.' +
      '..H.P.H...H.TTTC'
  },

  // 7. FANTASY ZELDA — "Emerald Overworld" (132 BPM heroic 16-bit RPG march + harp arp, G major)
  fantasy_zelda: {
    bpm: 132,
    loop: true,
    bassStyle: 'synth',
    leadStyle: 'hero',
    chordStyle: 'stabs',
    bassVol: 0.25,
    leadVol: 0.135,
    chordVol: 0.052,
    arpVol: 0.068,
    bass: [
      // Bar 1: G heroic gallop
      'G2', _, 'D3', _,  'G2', 'A2', 'B2', 'D3',  'G2', _, 'D3', _,  'G2', 'F#2', 'E2', 'D2',
      // Bar 2: Em -> C
      'E2', _, 'B2', _,  'E2', 'F#2', 'G2', 'B2',  'C3', _, 'G2', _,  'C3', 'B2', 'A2', 'G2',
      // Bar 3: G -> D
      'G2', _, 'D3', _,  'G2', 'B2', 'D3', 'B2',  'D2', _, 'A2', _,  'D2', 'F#2', 'A2', 'D3',
      // Bar 4: C -> D triumphant resolve straight to Bar 1 G!
      'C3', _, 'G2', _,  'C3', 'D3', 'E3', 'C3',  'D2', _, 'A2', _,  'D2', 'D2', 'E2', 'F#2'
    ],
    lead: [
      // Bar 1: Super catchy heroic march!
      'G4', '-', _, 'B4',  'D5', '-', 'G5', '-',   'F#5', 'E5', 'D5', '-',  'B4', '-', _, _,
      // Bar 2: Brave overworld turn
      'E5', '-', _, 'B4',  'G4', '-', 'E4', 'G4',  'C5', '-', 'E5', '-',   'G5', 'E5', 'C5', _,
      // Bar 3: Soaring vista
      'D5', '-', _, 'B4',  'G4', '-', 'B4', 'D5',  'A5', '-', 'F#5', '-',  'D5', '-', 'A4', _,
      // Bar 4: Fanfare climb back to G!
      'C5', '-', _, 'E5',  'G5', '-', 'E5', 'C5',  'D5', '-', 'F#5', '-',  'A5', 'G5', 'F#5', '-'
    ],
    chord: [
      ...stabBar(CH.G, [0, 4, 8, 12], 2),
      ...splitChordBar(CH.Em, [0, 4], CH.C, [8, 12], 2),
      ...splitChordBar(CH.G, [0, 4], CH.D, [8, 12], 2),
      ...splitChordBar(CH.C, [0, 4], CH.D, [8, 12], 2)
    ],
    arp: [
      ...arpFill(['G4', 'B4', 'D5', 'G5'], 16),
      ...arpFill(['E4', 'G4', 'B4', 'E5'], 8), ...arpFill(['C4', 'E4', 'G4', 'C5'], 8),
      ...arpFill(['G4', 'B4', 'D5', 'G5'], 8), ...arpFill(['D4', 'F#4', 'A4', 'D5'], 8),
      ...arpFill(['C4', 'E4', 'G4', 'C5'], 8), ...arpFill(['D4', 'F#4', 'A4', 'D5'], 8)
    ],
    drums:
      'K.h.S.h.K.K.S.h.' +
      'K.h.S.h.K.h.S.hH' +
      'K.h.S.h.K.K.S.h.' +
      'K.h.S.h.K.K.STTS',
    perc:
      'C...H...C...H...' +
      '....H.......H...' +
      'C...H...C...H...' +
      '....H.......H..C'
  },

  // 8. FANTASY AIRSHIP — "Crystal Dreadnought" (140 BPM soaring FF airship rock + rapid 16th triangle arp, C major)
  fantasy_airship: {
    bpm: 140,
    loop: true,
    bassStyle: 'rock',
    leadStyle: 'brass',
    chordStyle: 'stabs',
    bassVol: 0.26,
    leadVol: 0.135,
    chordVol: 0.055,
    arpVol: 0.072,
    bass: [
      // Bar 1: C driving sky-ship pedal
      'C2', 'C2', 'G2', 'C2',  'C2', 'E2', 'G2', 'C2',  'C2', 'C2', 'G2', 'C2',  'C3', 'B2', 'A2', 'G2',
      // Bar 2: Am
      'A1', 'A1', 'E2', 'A1',  'A1', 'C2', 'E2', 'A1',  'A1', 'A1', 'E2', 'A1',  'A2', 'G2', 'F2', 'E2',
      // Bar 3: F
      'F2', 'F2', 'C3', 'F2',  'F2', 'A2', 'C3', 'F2',  'F2', 'F2', 'C3', 'F2',  'F2', 'G2', 'A2', 'F2',
      // Bar 4: G rocket climb back to C!
      'G2', 'G2', 'D3', 'G2',  'G2', 'B2', 'D3', 'G2',  'G2', 'A2', 'B2', 'D3',  'G3', 'F3', 'D3', 'B2'
    ],
    lead: [
      // Bar 1: Soaring Final Fantasy airship brass melody
      'G5', '-', '-', 'E5',  'C5', '-', 'D5', 'E5',  'G5', '-', 'A5', '-',  'G5', '-', '-', _,
      // Bar 2: Heroic sweep
      'A5', '-', '-', 'E5',  'C5', '-', 'E5', 'A5',  'C6', '-', 'B5', 'A5',  'E5', '-', '-', _,
      // Bar 3: Through the clouds!
      'F5', '-', '-', 'A5',  'C6', '-', 'B5', 'A5',  'F5', '-', 'C5', '-',  'F5', '-', 'A5', '-',
      // Bar 4: Climax fanfare
      'G5', '-', '-', 'B5',  'D6', '-', 'B5', 'G5',  'B5', '-', 'A5', 'G5',  'D5', '-', 'F5', 'G5'
    ],
    chord: [
      ...stabBar(CH.C, [0, 6, 12], 1),
      ...stabBar(CH.AmLow, [0, 6, 12], 1),
      ...stabBar(CH.F, [0, 6, 12], 1),
      ...stabBar(CH.G, [0, 6, 10, 14], 1)
    ],
    arp: [
      ...arpFill(['C4', 'E4', 'G4', 'C5', 'E5', 'C5', 'G4', 'E4'], 16),
      ...arpFill(['A3', 'C4', 'E4', 'A4', 'C5', 'A4', 'E4', 'C4'], 16),
      ...arpFill(['F4', 'A4', 'C5', 'F5', 'C5', 'A4', 'F4', 'A4'], 16),
      ...arpFill(['G4', 'B4', 'D5', 'G5', 'D5', 'B4', 'G4', 'B4'], 16)
    ],
    drums:
      'K.h.S.h.K.KK.hS.' +
      'K.h.S.h.K.K.S.hH' +
      'K.h.S.h.K.KK.hS.' +
      'K.K.S.h.K.KKTTSS',
    perc:
      'C...H...C...H...' +
      '....H...C...H...' +
      'C...H...C...H...' +
      '....H...C...P..C'
  },

  // 9. BOSS — "Street Boss" (150 BPM relentless driving FM synth-metal groove, E minor / Phrygian)
  boss: {
    bpm: 150,
    loop: true,
    bassStyle: 'rock',
    leadStyle: 'guitar',
    chordStyle: 'rave',
    bassVol: 0.28,
    leadVol: 0.13,
    chordVol: 0.06,
    bass: [
      // Bar 1: Em/F relentless chugging metal bass
      'E2', 'E2', 'F2', 'E2',  'E2', 'E2', 'G2', 'F2',  'E2', 'E2', 'F2', 'E2',  'A#2', 'A2', 'G2', 'F#2',
      // Bar 2: Em/F heavier stab
      'E2', 'E2', 'E3', 'E2',  'F2', 'E2', 'G2', 'E2',  'E2', 'E2', 'E3', 'E2',  'C3', 'B2', 'A2', 'G2',
      // Bar 3: C -> D rising danger
      'C2', 'C2', 'C3', 'C2',  'D2', 'C2', 'E2', 'D2',  'D2', 'D2', 'D3', 'D2',  'E2', 'D2', 'F#2', 'E2',
      // Bar 4: B relentless clash!
      'B1', 'B1', 'B2', 'B1',  'C2', 'B1', 'D#2', 'B1',  'B1', 'C2', 'D#2', 'F#2',  'B2', 'A2', 'G2', 'F#2'
    ],
    lead: [
      // Bar 1: Screaming boss riff
      'E5', 'E5', _, 'B4',  'C5', '-', 'A#4', 'B4',  'E5', _, 'G5', 'F#5',  'E5', 'D5', 'B4', 'G4',
      // Bar 2: Tension climb
      'E5', '-', 'F5', 'E5',  'G5', '-', 'F5', 'E5',  'B5', '-', 'A5', 'G5',  'F#5', 'E5', 'D5', 'B4',
      // Bar 3: Furious ascent
      'C5', 'C5', _, 'G4',  'A4', '-', 'C5', 'D5',  'D5', 'D5', _, 'A4',  'B4', '-', 'D5', 'E5',
      // Bar 4: Razor climax
      'F#5', '-', 'D#5', 'B4',  'D#5', 'F#5', 'B5', '-',  'C6', 'B5', 'A5', 'F#5',  'D#5', 'F#5', 'B5', '-'
    ],
    chord: [
      ...stabBar(CH.Em, [0, 3, 6, 8, 11, 14], 0),
      ...stabBar(CH.Em, [0, 3, 6, 8, 11, 14], 0),
      ...splitChordBar(CH.C, [0, 3, 6], CH.D, [8, 11, 14], 0),
      ...stabBar(CH.B, [0, 3, 6, 8, 10, 12, 14], 0)
    ],
    drums:
      'KKh.S.KKK.h.S.KK' +
      'KKh.S.KKK.KKSTTS' +
      'KKh.S.KKK.h.S.KK' +
      'KKh.S.KKK.K.SSSS',
    perc:
      'C.H...H...H...H.' +
      'C.H...H...H...C.' +
      'C.H...H...H...H.' +
      'C.H...H...H..TTC'
  },

  // 10. FINAL BOSS — "Empress of Retcon" (156 BPM gothic organ exploding into E Phrygian Dominant anthem)
  final_boss: {
    bpm: 156,
    loop: true,
    bassStyle: 'rock',
    leadStyle: 'guitar',
    chordStyle: 'organ',
    bassVol: 0.28,
    leadVol: 0.13,
    chordVol: 0.068,
    arpVol: 0.062,
    bass: [
      // Bar 1: Dramatic gothic organ pedal -> slam!
      'E2', '-', '-', '-',  'E2', '-', 'G#2', 'B2',  'F2', '-', '-', '-',  'F2', 'G#2', 'A2', 'B2',
      // Bar 2: EXPLOSION into blistering Dm -> E shredding!
      'D2', 'D2', 'D3', 'D2',  'F2', 'D2', 'A2', 'D2',  'E2', 'E2', 'E3', 'E2',  'G#2', 'E2', 'B2', 'G#2',
      // Bar 3: Towering Am -> F cathedral run
      'A1', 'A1', 'A2', 'A1',  'C2', 'A1', 'E2', 'A1',  'F2', 'F2', 'F3', 'F2',  'A2', 'F2', 'C3', 'A2',
      // Bar 4: Dm -> E Phrygian Dominant finale!
      'D2', 'D2', 'D3', 'D2',  'A2', 'F2', 'D2', 'F2',  'E2', 'E2', 'E3', 'E2',  'B2', 'G#2', 'F2', 'E2'
    ],
    lead: [
      // Bar 1: Ominous gothic cathedral organ proclamation
      'E5', '-', '-', '-',  'G#5', '-', 'B5', '-',  'C6', '-', 'A5', '-',  'F5', '-', 'E5', _,
      // Bar 2: Blistering Phrygian-dominant eruption!
      'D5', 'F5', 'A5', 'D6',  'C6', 'A5', 'F5', 'D5',  'E5', 'G#5', 'B5', 'E6',  'D6', 'B5', 'G#5', 'E5',
      // Bar 3: Majestic furious duel
      'C6', '-', 'B5', 'A5',  'E5', 'A5', 'C6', 'E6',  'F6', '-', 'E6', 'C6',  'A5', 'F5', 'A5', 'C6',
      // Bar 4: Descending wrath straight back to Bar 1!
      'D6', '-', 'A5', 'F5',  'D5', 'F5', 'A5', 'D6',  'E6', 'D6', 'C6', 'B5',  'A5', 'G#5', 'F5', 'E5'
    ],
    chord: [
      // Bar 1: Massive sustained gothic cathedral organ chords!
      ...splitChordBar(CH.E, [0], CH.F, [8], 6),
      // Bars 2-4: Driving organ blasts!
      ...splitChordBar(CH.Dm, [0, 4], CH.E, [8, 12], 3),
      ...splitChordBar(CH.AmLow, [0, 4], CH.F, [8, 12], 3),
      ...splitChordBar(CH.Dm, [0, 4], CH.E, [8, 12], 3)
    ],
    arp: [
      ...arpFill(['E4', 'G#4', 'B4', 'E5'], 8), ...arpFill(['F4', 'A4', 'C5', 'F5'], 8),
      ...arpFill(['D4', 'F4', 'A4', 'D5'], 8), ...arpFill(['E4', 'G#4', 'B4', 'E5'], 8),
      ...arpFill(['A4', 'C5', 'E5', 'A5'], 8), ...arpFill(['F4', 'A4', 'C5', 'F5'], 8),
      ...arpFill(['D4', 'F4', 'A4', 'D5'], 8), ...arpFill(['E4', 'G#4', 'B4', 'E5'], 8)
    ],
    drums:
      'K...T...K..TTTSS' +
      'KKh.S.KKK.KKSTTS' +
      'KKh.S.KKK.KK.hSS' +
      'KKh.S.KKK.KKTTSS',
    perc:
      'C.......C..P..C.' +
      'C.H...H...H...H.' +
      'C.H...H...H...H.' +
      'C.H...H...H.P..C'
  },

  // 11. CUTSCENE — Cinematic 96 BPM moody synth drama (32 steps, A minor)
  cutscene: {
    bpm: 96,
    loop: true,
    bassStyle: 'synth',
    leadStyle: 'bell',
    chordStyle: 'pad',
    bassVol: 0.22,
    leadVol: 0.125,
    chordVol: 0.055,
    arpVol: 0.048,
    bass: [
      'A2', '-', '-', '-',  '-', '-', _, _,   'F2', '-', '-', '-',  '-', '-', _, _,
      'D2', '-', '-', '-',  '-', '-', _, _,   'E2', '-', '-', '-',  '-', '-', 'G#2', _
    ],
    lead: [
      'E5', '-', '-', 'C5',  'B4', '-', 'A4', '-',  'C5', '-', '-', 'A4',  'F4', '-', _, _,
      'D5', '-', 'F5', '-',  'E5', '-', 'D5', 'C5',  'B4', '-', '-', '-',  '-', _, _, _
    ],
    chord: [
      ...splitChordBar(CH.Am, [0], CH.F, [8], 7),
      ...splitChordBar(CH.Dm, [0], CH.E, [8], 7)
    ],
    arp: [
      'A4', _, 'E5', _,  'C5', _, 'A4', _,   'F4', _, 'C5', _,  'A4', _, 'F4', _,
      'D4', _, 'A4', _,  'F4', _, 'D4', _,   'E4', _, 'B4', _,  'G#4', _, 'E4', _
    ],
    drums:
      'K.......S...K.h.' +
      'K.......S...T.h.',
    perc:
      '....h.......h...' +
      '....h...P.......'
  },

  // 12. STAGE CLEAR — Joyful triumphant one-shot arcade fanfare (16 steps, C major)
  stage_clear: {
    bpm: 120,
    loop: false,
    bassStyle: 'slap',
    leadStyle: 'brass',
    chordStyle: 'stabs',
    bassVol: 0.26,
    leadVol: 0.14,
    chordVol: 0.065,
    arpVol: 0.07,
    bass: [
      'C3', _, 'G2', 'C3',  'F2', _, 'F2', _,  'G2', _, 'G2', _,  'C3', '-', '-', '-'
    ],
    lead: [
      'C5', 'C5', 'E5', 'G5',  'F5', '-', 'A5', '-',  'G5', '-', 'B5', '-',  'C6', '-', '-', '-'
    ],
    chord: [
      CH.C, '-', '-', '-',  CH.F, '-', '-', '-',  CH.G, '-', '-', '-',  CH.C, '-', '-', '-'
    ],
    arp: [
      'C5', 'E5', 'G5', 'C6',  'F5', 'A5', 'C6', 'A5',  'G5', 'B5', 'D6', 'B5',  'C6', 'E6', 'G6', '-'
    ],
    drums: 'K.h.S.h.K.TTK...',
    perc:  'C.......C...C...'
  },

  // 13. VICTORY ENDING — Bright celebratory upbeat birthday credits jam (64 steps, 126 BPM, C major)
  victory_ending: {
    bpm: 126,
    loop: true,
    bassStyle: 'slap',
    leadStyle: 'bell',
    chordStyle: 'house',
    bassVol: 0.26,
    leadVol: 0.135,
    chordVol: 0.062,
    arpVol: 0.062,
    bass: [
      // Bar 1: C -> G sunny bounce
      'C2', _, 'C3', 'C2',  'E2', 'G2', 'A2', 'G2',  'G2', _, 'G3', 'G2',  'D2', 'G2', 'B2', 'G2',
      // Bar 2: Am -> F warm nostalgia
      'A1', _, 'A2', 'A1',  'C2', 'E2', 'G2', 'E2',  'F2', _, 'F3', 'F2',  'C2', 'F2', 'A2', 'F2',
      // Bar 3: C -> F party lift!
      'C2', _, 'C3', 'C2',  'G2', 'C3', 'E2', 'G2',  'F2', _, 'F3', 'F2',  'A2', 'G2', 'F2', 'E2',
      // Bar 4: G -> C happy birthday bow!
      'G2', _, 'G3', 'G2',  'D2', 'G2', 'B2', 'D3',  'C2', _, 'C3', 'G2',  'E2', 'G2', 'A2', 'B2'
    ],
    lead: [
      // Bar 1: Joyful bright melody
      'E5', '-', 'G5', 'A5',  'G5', '-', 'E5', 'C5',  'D5', '-', 'G5', 'A5',  'B5', '-', 'G5', _,
      // Bar 2: Heartwarming answer
      'C6', '-', 'B5', 'A5',  'E5', '-', 'A5', 'G5',  'F5', '-', 'A5', 'C6',  'A5', '-', 'F5', 'G5',
      // Bar 3: Celebratory chorus peak!
      'E5', 'G5', 'C6', '-',  'B5', 'G5', 'E5', 'C5',  'F5', 'A5', 'C6', '-',  'D6', 'C6', 'A5', 'F5',
      // Bar 4: Sparkling credits cadence
      'G5', '-', 'B5', 'D6',  'C6', 'B5', 'G5', 'D5',  'C5', '-', 'E5', 'G5',  'C6', '-', '-', _
    ],
    chord: [
      ...splitChordBar(CH.C, [0, 2, 6], CH.G, [8, 10, 14], 1),
      ...splitChordBar(CH.Am, [0, 2, 6], CH.F, [8, 10, 14], 1),
      ...splitChordBar(CH.C, [0, 2, 6], CH.F, [8, 10, 14], 1),
      ...splitChordBar(CH.G, [0, 2, 6], CH.C, [8, 10, 14], 1)
    ],
    arp: [
      ...arpFill(['C5', 'E5', 'G5', 'C6'], 8), ...arpFill(['G4', 'B4', 'D5', 'G5'], 8),
      ...arpFill(['A4', 'C5', 'E5', 'A5'], 8), ...arpFill(['F4', 'A4', 'C5', 'F5'], 8),
      ...arpFill(['C5', 'E5', 'G5', 'C6'], 8), ...arpFill(['F4', 'A4', 'C5', 'F5'], 8),
      ...arpFill(['G4', 'B4', 'D5', 'G5'], 8), ...arpFill(['C5', 'E5', 'G5', 'C6'], 8)
    ],
    drums:
      'K.h.K.h.K.h.K.h.' +
      'K.h.K.h.K.h.K.hH' +
      'K.h.K.h.K.h.K.h.' +
      'K.h.K.h.K.K.STTS',
    perc:
      'C.H.P.H...H.P.H.' +
      '..H.P.H...H.P.H.' +
      'C.H.P.H...H.P.H.' +
      '..H.P.H...H.P..C'
  },

  // 14. GAME OVER — Classic somber descending arcade motif (16 steps, 92 BPM, C minor)
  game_over: {
    bpm: 92,
    loop: false,
    bassStyle: 'rock',
    leadStyle: 'hero',
    chordStyle: 'organ',
    bassVol: 0.25,
    leadVol: 0.135,
    chordVol: 0.068,
    bass: [
      'C3', '-', 'B2', '-',  'A#2', '-', 'A2', '-',  'G#2', '-', 'G2', '-',  'C2', '-', '-', '-'
    ],
    lead: [
      'G4', '-', 'F#4', '-',  'F4', '-', 'E4', '-',  'D#4', '-', 'D4', '-',  'C4', '-', '-', '-'
    ],
    chord: [
      CH.Cm, '-', '-', '-',  CH.F, '-', '-', '-',  CH.Ab, '-', '-', '-',  CH.Cm, '-', '-', '-'
    ],
    drums: 'S...S...T...K...',
    perc:  '........C.......'
  },

  // 15. CORVID SANCTUARY — Moonlit mystical twilight & hopeful awakening (64 steps, 104 BPM, A minor)
  corvid_sanctuary: {
    bpm: 104,
    loop: true,
    bassStyle: 'synth',
    leadStyle: 'bell',
    chordStyle: 'pad',
    bassVol: 0.2,
    leadVol: 0.145,
    chordVol: 0.068,
    arpVol: 0.064,
    bass: [
      'A2', '-', '-', '-',  'A2', '-', 'E2', '-',  'F2', '-', '-', '-',  'F2', '-', 'C2', '-',
      'G2', '-', '-', '-',  'G2', '-', 'D2', '-',  'E2', '-', '-', '-',  'E2', '-', 'G#2', '-',
      'A2', '-', '-', '-',  'E3', '-', 'C3', '-',  'F2', '-', '-', '-',  'C3', '-', 'A2', '-',
      'D2', '-', '-', '-',  'D2', '-', 'F2', '-',  'E2', '-', 'G#2', '-', 'B2', '-', 'E2', '-'
    ],
    lead: [
      'E5', '-', 'A5', '-',  'C6', '-', 'B5', 'A5',  'A5', '-', 'F5', '-',  'C5', '-', 'F5', 'G5',
      'G5', '-', 'D5', '-',  'B4', '-', 'D5', 'G5',  'E5', '-', 'G#5', '-', 'B5', '-', 'E6', _,
      'C6', '-', 'B5', 'A5', 'E5', '-', 'A5', 'C6',  'D6', '-', 'C6', 'A5', 'F5', '-', 'A5', 'C6',
      'F5', '-', 'A5', 'D6', 'C6', '-', 'A5', 'F5',  'E5', '-', 'B4', 'E5', 'G#5', '-', 'B5', _
    ],
    chord: [
      ...splitChordBar(CH.Am, [0, 4], CH.F, [8, 12], 3),
      ...splitChordBar(CH.G, [0, 4], CH.E, [8, 12], 3),
      ...splitChordBar(CH.Am, [0, 4], CH.F, [8, 12], 3),
      ...splitChordBar(CH.Dm, [0, 4], CH.E7, [8, 12], 3)
    ],
    arp: [
      ...arpFill(['A4', 'C5', 'E5', 'A5'], 8), ...arpFill(['F4', 'A4', 'C5', 'F5'], 8),
      ...arpFill(['G4', 'B4', 'D5', 'G5'], 8), ...arpFill(['E4', 'G#4', 'B4', 'E5'], 8),
      ...arpFill(['A4', 'C5', 'E5', 'B5'], 8), ...arpFill(['F4', 'A4', 'C5', 'E5'], 8),
      ...arpFill(['D4', 'F4', 'A4', 'D5'], 8), ...arpFill(['E4', 'G#4', 'B4', 'E5'], 8)
    ],
    drums:
      'K...h...S...h...' +
      'K...h...S..hh.h.' +
      'K...h...S...h...' +
      'K...h.K.S...T.T.',
    perc:
      'C.......H.......' +
      '........H.......' +
      'C.......H.......' +
      '........H...C...'
  },

  // 16. BAKI ARENA — Relentless Underground Fight Dome rock (64 steps, 152 BPM, E minor)
  baki_arena: {
    bpm: 152,
    loop: true,
    bassStyle: 'rock',
    leadStyle: 'guitar',
    chordStyle: 'stabs',
    bassVol: 0.28,
    leadVol: 0.15,
    chordVol: 0.068,
    arpVol: 0.056,
    bass: [
      'E2', 'E2', 'E2', 'G2',  'E2', 'E2', 'A2', 'G2',  'E2', 'E2', 'E2', 'B2',  'A2', 'G2', 'F#2', 'G2',
      'C2', 'C2', 'C2', 'E2',  'D2', 'D2', 'F#2', 'D2', 'E2', 'E2', 'G2', 'B2',  'A2', 'G2', 'F#2', 'D2',
      'E2', 'E2', 'B2', 'E2',  'G2', 'G2', 'D3', 'G2',  'A2', 'A2', 'E3', 'A2',  'B2', 'B2', 'A2', 'G2',
      'C2', 'C2', 'G2', 'C3',  'D2', 'D2', 'A2', 'D3',  'B1', 'B1', 'F#2', 'B2', 'D#2', 'E2', 'F#2', 'B2'
    ],
    lead: [
      'E5', '-', 'G5', 'A5',  'B5', '-', 'A5', 'G5',  'E5', 'E5', 'B4', 'E5',  'F#5', 'G5', 'A5', _,
      'C5', '-', 'E5', 'G5',  'A5', '-', 'F#5', 'D5', 'E5', '-', 'B5', 'A5',  'G5', 'F#5', 'E5', _,
      'E5', 'G5', 'B5', '-',  'D6', 'B5', 'G5', 'B5', 'C6', '-', 'A5', 'E5',  'F#5', 'G5', 'A5', 'B5',
      'E5', 'G5', 'C6', '-',  'F#5', 'A5', 'D6', '-', 'B5', 'F#5', 'D#5', 'B4', 'E5', '-', '-', _
    ],
    chord: [
      ...stabBar(CH.Em, [0, 3, 6, 10, 14], 1),
      ...splitChordBar(CH.C, [0, 3, 6], CH.D, [8, 11, 14], 1),
      ...splitChordBar(CH.Em, [0, 4], CH.G, [8, 12], 1),
      ...splitChordBar(CH.C, [0, 4], CH.B, [8, 12], 1)
    ],
    arp: [
      ...arpFill(['E4', 'G4', 'B4', 'E5'], 16),
      ...arpFill(['C4', 'E4', 'G4', 'C5'], 8), ...arpFill(['D4', 'F#4', 'A4', 'D5'], 8),
      ...arpFill(['E4', 'B4', 'G4', 'E5'], 8), ...arpFill(['A4', 'C5', 'E5', 'A5'], 8),
      ...arpFill(['C4', 'G4', 'D4', 'A4'], 8), ...arpFill(['B4', 'D#5', 'F#5', 'B5'], 8)
    ],
    drums:
      'K.hKS.h.K.hKS.h.' +
      'K.hKS.h.K.KKSTTS' +
      'K.H.S.h.K.H.S.h.' +
      'K.K.S.h.K.K.STTS',
    perc:
      'C.......H...P...' +
      '....H...C...P...' +
      'C...H...P...H...' +
      'C...H...P...C..C'
  },

  // 17. YUJIRO THE OGRE — Apocalyptic Demon Back boss theme (64 steps, 164 BPM, D minor)
  yujiro_ogre: {
    bpm: 164,
    loop: true,
    bassStyle: 'acid',
    leadStyle: 'brass',
    chordStyle: 'stabs',
    bassVol: 0.29,
    leadVol: 0.16,
    chordVol: 0.072,
    arpVol: 0.06,
    bass: [
      'D2', 'D2', 'D2', 'D#2', 'D2', 'D2', 'A2', 'D2',  'D2', 'D2', 'F2', 'E2',  'C#2', 'D2', 'G#2', 'A2',
      'Bb1', 'Bb1', 'Bb1', 'F2', 'A1', 'A1', 'E2', 'A2', 'D2', 'D2', 'A2', 'F2', 'G2', 'G#2', 'A2', 'A1',
      'D2', 'F2', 'A2', 'D3',  'D2', 'F2', 'G#2', 'A2', 'Bb1', 'D2', 'F2', 'Bb2', 'C2', 'E2', 'G2', 'C3',
      'G#1', 'G#1', 'D2', 'G#2', 'A1', 'A1', 'E2', 'A2', 'A#1', 'A1', 'G1', 'F1', 'E1', 'F1', 'G#1', 'A1'
    ],
    lead: [
      'D5', '-', 'D#5', '-',  'A4', '-', 'F5', 'E5',  'D5', '-', 'C#5', '-',  'A4', 'D5', 'E5', 'F5',
      'A#5', '-', 'A5', 'F5', 'E5', '-', 'A4', 'C#5', 'D5', 'F5', 'A5', 'D6', 'C#6', '-', 'A5', _,
      'F5', 'D5', 'A5', '-',  'G#5', 'F5', 'D5', 'G#5', 'A#5', '-', 'F5', 'D5', 'G5', 'E5', 'C5', 'G5',
      'G#5', '-', 'D6', 'G#5', 'A5', '-', 'E6', 'A5', 'F5', 'E5', 'D5', 'C#5', 'D5', '-', '-', _
    ],
    chord: [
      ...stabBar(CH.Dm, [0, 3, 6, 9, 12, 14], 1),
      ...splitChordBar(CH.Bb, [0, 3, 6], CH.A, [8, 11, 14], 1),
      ...splitChordBar(CH.Dm, [0, 4], CH.Bb, [8, 12], 1),
      ...splitChordBar(CH.A, [0, 3, 6, 8, 10, 12], CH.Dm, [14], 1)
    ],
    arp: [
      ...arpFill(['D4', 'F4', 'G#4', 'A4'], 16),
      ...arpFill(['A#4', 'D5', 'F5', 'A#5'], 8), ...arpFill(['A4', 'C#5', 'E5', 'A5'], 8),
      ...arpFill(['D5', 'F5', 'A5', 'D6'], 8), ...arpFill(['A#4', 'F5', 'C5', 'G5'], 8),
      ...arpFill(['G#4', 'D5', 'A4', 'E5'], 8), ...arpFill(['A5', 'E5', 'C#5', 'A4'], 8)
    ],
    drums:
      'K.KKShhK.KKS.hKS' +
      'K.KKShhK.KKS.TTT' +
      'KKSKS.hKKKSKS.hK' +
      'K.KKSTTSK.KKSTTC',
    perc:
      'C...P...C...P...' +
      'C...P...C...P..C' +
      'C.H.P.H.C.H.P.H.' +
      'C.H.P.H.C.C.C..C'
  }
};

export interface MusicCatalogItem {
  id: MusicTrack;
  title: string;
  world: string;
  bpm: number;
  mood: string;
}

export interface SfxCatalogItem {
  id: SfxName;
  label: string;
  category: string;
}

export const MUSIC_TRACK_CATALOG: MusicCatalogItem[] = [
  { id: 'title', title: 'Neon Rain Title', world: 'Global', bpm: RAW_TRACKS.title.bpm, mood: 'Streets of Rage Intro' },
  { id: 'select', title: 'Player Select Groove', world: 'Global', bpm: RAW_TRACKS.select.bpm, mood: 'Bouncy FM Funk' },
  { id: 'glasgow_street', title: 'Sauchiehall Strut', world: 'W1 Glasgow', bpm: RAW_TRACKS.glasgow_street.bpm, mood: 'Slap-Bass House' },
  { id: 'glasgow_subway', title: 'Clockwork Subcrawl', world: 'W1 Glasgow', bpm: RAW_TRACKS.glasgow_subway.bpm, mood: 'Driving Acid Sprint' },
  { id: 'berlin_street', title: 'Kotti & Spati Midnight', world: 'W2 Berlin', bpm: RAW_TRACKS.berlin_street.bpm, mood: '90s Kreuzberg Electro' },
  { id: 'berlin_club', title: 'Concrete Club 140', world: 'W2 Berlin', bpm: RAW_TRACKS.berlin_club.bpm, mood: 'Berlin Techno Stomp' },
  { id: 'corvid_sanctuary', title: 'Parliament of Ravens', world: 'W2 Berlin', bpm: RAW_TRACKS.corvid_sanctuary.bpm, mood: 'Mystic Twilight Awakening' },
  { id: 'baki_arena', title: 'Underground Fight Dome', world: 'W2 Berlin', bpm: RAW_TRACKS.baki_arena.bpm, mood: 'Baki Martial Rock' },
  { id: 'yujiro_ogre', title: 'The Ogre Descends', world: 'W2 Berlin', bpm: RAW_TRACKS.yujiro_ogre.bpm, mood: 'Demon Back Metal' },
  { id: 'fantasy_zelda', title: 'Emerald Ruins March', world: 'W3 Fantasy', bpm: RAW_TRACKS.fantasy_zelda.bpm, mood: 'Heroic Retro Quest' },
  { id: 'fantasy_airship', title: 'Crystal Sky Dreadnought', world: 'W3 Fantasy', bpm: RAW_TRACKS.fantasy_airship.bpm, mood: 'JRPG Airship Rush' },
  { id: 'boss', title: 'Boss Clash', world: 'Combat', bpm: RAW_TRACKS.boss.bpm, mood: 'Intense Arcade Boss' },
  { id: 'final_boss', title: 'Empress of Retcon', world: 'W3 Fantasy', bpm: RAW_TRACKS.final_boss.bpm, mood: 'Gothic Final Showdown' },
  { id: 'cutscene', title: 'Story Interlude', world: 'Story', bpm: RAW_TRACKS.cutscene.bpm, mood: 'Dramatic Synth Pulse' },
  { id: 'stage_clear', title: 'Stage Clear Fanfare', world: 'Jingle', bpm: RAW_TRACKS.stage_clear.bpm, mood: 'Short Victory Cue' },
  { id: 'victory_ending', title: 'Birthday Credits Jam', world: 'Ending', bpm: RAW_TRACKS.victory_ending.bpm, mood: 'Warm Celebratory Synth' },
  { id: 'game_over', title: 'Game Over', world: 'Jingle', bpm: RAW_TRACKS.game_over.bpm, mood: 'Arcade Continue Cue' }
];

export const SFX_CATALOG: SfxCatalogItem[] = [
  { id: 'punch_light', label: 'Light Punch', category: 'Combat' },
  { id: 'punch_heavy', label: 'Heavy Punch', category: 'Combat' },
  { id: 'hit_light', label: 'Light Hit', category: 'Combat' },
  { id: 'hit_heavy', label: 'Heavy Hit', category: 'Combat' },
  { id: 'whoosh', label: 'Whoosh', category: 'Combat' },
  { id: 'sword_slash', label: 'Sword Slash', category: 'Combat' },
  { id: 'block_clang', label: 'Shield Block', category: 'Combat' },
  { id: 'jump', label: 'Jump', category: 'Combat' },
  { id: 'special', label: 'Special Attack', category: 'Combat' },
  { id: 'swap', label: 'Hero Swap', category: 'Combat' },
  { id: 'combo_cheer', label: 'Combo Cheer', category: 'Combat' },
  { id: 'ko_groan', label: 'KO Groan', category: 'Combat' },
  { id: 'crate_break', label: 'Crate Break', category: 'World' },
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

const TRACKS: Record<string, TrackData> = {};
for (const [key, spec] of Object.entries(RAW_TRACKS)) {
  TRACKS[key] = compileTrack(spec);
}

// ---------------------------------------------------------------------------
// FM Synth Engine (Web Audio API, YM2612-flavored)
// ---------------------------------------------------------------------------

class FmSynthEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private musicBusFilter: BiquadFilterNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  private timer: number | null = null;
  private step = 0;
  private nextNoteTime = 0;
  private currentTrack: string | null = null;
  private muted = false;
  private musicVol = 0.36;
  private sfxVol = 0.65;

  public unlock(): void {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();

        // Warm master soft-limiter / dynamics compressor so chords, bass, and SFX sit thick without clipping
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 1;

        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 64;
        this.analyser.smoothingTimeConstant = 0.72;

        this.masterGain.connect(this.analyser);
        this.analyser.connect(this.ctx.destination);

        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.value = -14;
        this.compressor.knee.value = 12;
        this.compressor.ratio.value = 4;
        this.compressor.attack.value = 0.004;
        this.compressor.release.value = 0.14;
        this.compressor.connect(this.masterGain);

        // Subtle YM2612 DAC warmth lowpass on music bus only (keeps SFX crisp & snappy)
        this.musicBusFilter = this.ctx.createBiquadFilter();
        this.musicBusFilter.type = 'lowpass';
        this.musicBusFilter.frequency.value = 9200;
        this.musicBusFilter.Q.value = 0.55;
        this.musicBusFilter.connect(this.compressor);

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = this.musicVol;
        this.musicGain.connect(this.musicBusFilter);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = this.sfxVol;
        this.sfxGain.connect(this.compressor);

        this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
    } catch {
      // Gracefully ignore audio errors in restricted sandboxes
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.8);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(muted ? 0 : 1, this.ctx.currentTime);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolumes(musicVol: number, sfxVol: number): void {
    this.musicVol = Math.max(0, Math.min(1, musicVol));
    this.sfxVol = Math.max(0, Math.min(1, sfxVol));
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setValueAtTime(this.musicVol, this.ctx.currentTime);
    }
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setValueAtTime(this.sfxVol, this.ctx.currentTime);
    }
  }

  public setMusicVolume(v: number): void {
    this.setVolumes(v, this.sfxVol);
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  public isPlaying(): boolean {
    return this.timer !== null && this.currentTrack !== null;
  }

  public getCurrentTrack(): string | null {
    return this.currentTrack;
  }

  public playTrack(track: MusicTrackExt | string): void {
    const data = TRACKS[track];
    if (!data) return;
    if (this.currentTrack === track && this.timer !== null) return;
    this.stopMusic();
    this.currentTrack = track;
    this.step = 0;
    this.nextNoteTime = 0;
    // Tight 25ms lookahead scheduler drives exact 16th-note timing (stepSec = 60 / bpm / 4)
    this.schedulerTick(data);
    this.timer = window.setInterval(() => this.schedulerTick(data), 25);
  }

  public stopMusic(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    this.currentTrack = null;
    this.nextNoteTime = 0;
  }

  private schedulerTick(data: TrackData): void {
    if (!this.ctx || !this.musicGain || this.muted || this.ctx.state !== 'running') {
      this.nextNoteTime = 0;
      return;
    }
    const now = this.ctx.currentTime;
    const stepSec = 60 / data.bpm / 4; // True 16th-note grid

    // Recover cleanly after tab backgrounding without firing a burst of old steps
    if (this.nextNoteTime === 0 || this.nextNoteTime < now - 0.12) {
      this.nextNoteTime = now + 0.015;
    }

    const lookahead = 0.07;
    while (this.nextNoteTime < now + lookahead) {
      if (this.step >= data.length) {
        if (!data.loop) {
          this.stopMusic();
          return;
        }
        this.step = 0;
      }
      this.renderStep(data, this.step, this.nextNoteTime, stepSec);
      this.step++;
      this.nextNoteTime += stepSec;
    }
  }

  private renderStep(data: TrackData, i: number, time: number, stepSec: number): void {
    const dest = this.musicGain;
    if (!dest) return;

    const bass = data.bass[i];
    if (bass) {
      const dur = Math.max(stepSec * 0.85, bass.steps * stepSec * (data.loop ? 0.94 : 1.15));
      this.playBassVoice(bass.hz, dur, data.bassStyle, data.bassVol, dest, time);
    }

    const lead = data.lead[i];
    if (lead) {
      const dur = Math.max(stepSec * 0.9, lead.steps * stepSec * (data.loop ? 0.97 : 1.18));
      this.playLeadVoice(lead.hz, dur, data.leadStyle, data.leadVol, dest, time);
    }

    const chord = data.chord[i];
    if (chord) {
      const dur = Math.max(stepSec * 0.9, chord.steps * stepSec * (data.loop ? 0.96 : 1.25));
      this.playChordTriad(chord.hz, dur, data.chordStyle, data.chordVol, dest, time);
    }

    const arp = data.arp[i];
    if (arp) {
      const dur = Math.max(stepSec * 0.72, arp.steps * stepSec * 0.85);
      this.playArpVoice(arp.hz, dur, data.arpVol, dest, time);
    }

    const d = data.drums[i % data.drums.length];
    if (d && d !== '.') this.triggerDrum(d, time, dest, i);

    const p = data.perc[i % data.perc.length];
    if (p && p !== '.' && p !== d) this.triggerDrum(p, time, dest, i);
  }

  // -------------------------------------------------------------------------
  // Authentic YM2612 Instrument Voices
  // -------------------------------------------------------------------------

  /** Slap / Acid / Rock / Synth FM bass with rapid modulator index envelope snap. */
  private playBassVoice(
    freq: number,
    dur: number,
    style: BassStyle,
    peak: number,
    dest: AudioNode,
    t: number
  ): void {
    if (!this.ctx) return;
    const carrier = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    filter.type = 'lowpass';

    if (style === 'slap') {
      // Classic YM2612 Streets of Rage 2 rubbery slap bass!
      carrier.type = 'triangle';
      mod.type = 'sine';
      mod.frequency.setValueAtTime(freq * 2.0, t);
      modGain.gain.setValueAtTime(freq * 3.8, t);
      modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.4), t + 0.08);
      filter.frequency.setValueAtTime(Math.min(3400, freq * 12), t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(180, freq * 3.2), t + 0.09);
      filter.Q.value = 1.6;
    } else if (style === 'acid') {
      // Warehouse acid-FM techno bassline
      carrier.type = 'sawtooth';
      mod.type = 'sine';
      mod.frequency.setValueAtTime(freq * 1.0, t);
      modGain.gain.setValueAtTime(freq * 4.0, t);
      modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.45), t + 0.085);
      filter.frequency.setValueAtTime(2800, t);
      filter.frequency.exponentialRampToValueAtTime(260, t + Math.min(0.11, dur));
      filter.Q.value = 5.5;
    } else if (style === 'rock') {
      // Aggressive FM synth-metal / boss bass
      carrier.type = 'sawtooth';
      mod.type = 'sine';
      mod.frequency.setValueAtTime(freq * 2.0, t);
      modGain.gain.setValueAtTime(freq * 2.8, t);
      modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.45), t + 0.075);
      filter.frequency.setValueAtTime(2200, t);
      filter.frequency.exponentialRampToValueAtTime(420, t + 0.1);
      filter.Q.value = 1.2;
    } else {
      // Warm bouncy house / RPG FM bass
      carrier.type = 'triangle';
      mod.type = 'sine';
      mod.frequency.setValueAtTime(freq * 1.0, t);
      modGain.gain.setValueAtTime(freq * 2.6, t);
      modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.35), t + 0.09);
      filter.frequency.setValueAtTime(1600, t);
      filter.frequency.exponentialRampToValueAtTime(340, t + 0.1);
      filter.Q.value = 0.9;
    }

    carrier.frequency.setValueAtTime(freq, t);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(peak, t + 0.005);
    env.gain.exponentialRampToValueAtTime(Math.max(0.001, peak * 0.55), t + Math.min(0.07, dur * 0.5));
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(filter);
    filter.connect(env);
    env.connect(dest);

    carrier.start(t);
    mod.start(t);
    carrier.stop(t + dur + 0.025);
    mod.stop(t + dur + 0.025);
  }

  /** Huge warm detuned dual-oscillator (-4 / +4 cents) FM lead voice. */
  private playLeadVoice(
    freq: number,
    dur: number,
    style: LeadStyle,
    peak: number,
    dest: AudioNode,
    t: number
  ): void {
    if (!this.ctx) return;
    const oscA = this.ctx.createOscillator();
    const oscB = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    let detuneCents = 4;
    let attack = 0.01;
    let modRatio = 1.0;
    let modStart = freq * 1.1;
    let modEnd = freq * 0.25;
    let cutoffStart = 4200;
    let cutoffEnd = 1600;

    if (style === 'brass') {
      oscA.type = 'sawtooth';
      oscB.type = 'square';
      attack = 0.014;
      modRatio = 1.0;
      modStart = freq * 1.9;
      modEnd = freq * 0.35;
      cutoffStart = 4800;
      cutoffEnd = 1500;
    } else if (style === 'synth') {
      oscA.type = 'sawtooth';
      oscB.type = 'square';
      modRatio = 2.0;
      modStart = freq * 1.1;
      modEnd = freq * 0.22;
      cutoffStart = 4400;
      cutoffEnd = 1900;
    } else if (style === 'trance') {
      oscA.type = 'sawtooth';
      oscB.type = 'sawtooth';
      detuneCents = 6;
      modRatio = 1.0;
      modStart = freq * 0.8;
      modEnd = freq * 0.2;
      cutoffStart = 6200;
      cutoffEnd = 2400;
    } else if (style === 'hero') {
      oscA.type = 'square';
      oscB.type = 'triangle';
      attack = 0.012;
      modRatio = 1.0;
      modStart = freq * 0.7;
      modEnd = freq * 0.18;
      cutoffStart = 3600;
      cutoffEnd = 1500;
    } else if (style === 'guitar') {
      oscA.type = 'sawtooth';
      oscB.type = 'square';
      detuneCents = 5;
      modRatio = 2.0;
      modStart = freq * 1.8;
      modEnd = freq * 0.55;
      cutoffStart = 5000;
      cutoffEnd = 1800;
    } else {
      // bell
      oscA.type = 'triangle';
      oscB.type = 'sine';
      modRatio = 3.0;
      modStart = freq * 2.2;
      modEnd = freq * 0.15;
      cutoffStart = 6400;
      cutoffEnd = 2200;
    }

    oscA.frequency.setValueAtTime(freq, t);
    oscB.frequency.setValueAtTime(freq, t);
    oscA.detune.setValueAtTime(-detuneCents, t);
    oscB.detune.setValueAtTime(detuneCents, t);

    mod.type = 'sine';
    mod.frequency.setValueAtTime(freq * modRatio, t);
    modGain.gain.setValueAtTime(modStart, t);
    modGain.gain.exponentialRampToValueAtTime(Math.max(1, modEnd), t + Math.min(0.14, dur));

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffStart, t);
    filter.frequency.exponentialRampToValueAtTime(cutoffEnd, t + Math.min(0.2, dur));
    filter.Q.value = style === 'trance' ? 1.8 : 0.9;

    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(peak * 0.6, t + attack);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0005, peak * 0.36), t + Math.min(0.16, dur * 0.72));
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    mod.connect(modGain);
    modGain.connect(oscA.frequency);
    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(env);
    env.connect(dest);

    oscA.start(t);
    oscB.start(t);
    mod.start(t);
    oscA.stop(t + dur + 0.025);
    oscB.stop(t + dur + 0.025);
    mod.stop(t + dur + 0.025);
  }

  /** Authentic 3-note triad voicings (90s house piano/organ stabs, gothic organ, warm pads). */
  private playChordTriad(
    freqs: [number, number, number],
    dur: number,
    style: ChordStyle,
    peak: number,
    dest: AudioNode,
    t: number
  ): void {
    if (!this.ctx) return;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const env = this.ctx.createGain();

    let oscType: OscillatorType = 'triangle';
    let effDur = dur;
    let attack = 0.006;

    if (style === 'house') {
      oscType = 'sawtooth';
      effDur = Math.min(dur, 0.22);
      filter.frequency.setValueAtTime(2800, t);
      filter.frequency.exponentialRampToValueAtTime(850, t + effDur);
      filter.Q.value = 1.2;
    } else if (style === 'rave') {
      oscType = 'sawtooth';
      effDur = Math.min(dur, 0.16);
      filter.frequency.setValueAtTime(3600, t);
      filter.frequency.exponentialRampToValueAtTime(1100, t + effDur);
      filter.Q.value = 2.0;
    } else if (style === 'organ') {
      oscType = 'square';
      attack = 0.015;
      filter.frequency.setValueAtTime(1900, t);
      filter.Q.value = 0.7;
    } else if (style === 'pad') {
      oscType = 'triangle';
      attack = 0.055;
      filter.frequency.setValueAtTime(1350, t);
      filter.Q.value = 0.5;
    } else {
      oscType = 'triangle';
      effDur = Math.min(dur, 0.28);
      filter.frequency.setValueAtTime(2400, t);
      filter.frequency.exponentialRampToValueAtTime(900, t + effDur);
    }

    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(peak, t + attack);
    if (style === 'organ' || style === 'pad') {
      env.gain.setValueAtTime(peak * 0.85, Math.max(t + attack, t + effDur * 0.75));
    }
    env.gain.exponentialRampToValueAtTime(0.0001, t + effDur);

    filter.connect(env);
    env.connect(dest);

    const oscs: OscillatorNode[] = [];
    for (let n = 0; n < 3; n++) {
      const osc = this.ctx.createOscillator();
      osc.type = oscType;
      osc.frequency.setValueAtTime(freqs[n], t);
      osc.detune.setValueAtTime((n - 1) * 4, t);
      osc.connect(filter);
      osc.start(t);
      osc.stop(t + effDur + 0.02);
      oscs.push(osc);
    }
    // Slight gothic harmonic drawbar layer on organ chords
    if (style === 'organ') {
      const sub = this.ctx.createOscillator();
      sub.type = 'triangle';
      sub.frequency.setValueAtTime(freqs[0] * 0.5, t);
      sub.connect(filter);
      sub.start(t);
      sub.stop(t + effDur + 0.02);
    }
  }

  /** Sparkling 16th-note triangle arpeggio voice with light FM shimmer. */
  private playArpVoice(freq: number, dur: number, peak: number, dest: AudioNode, t: number): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(peak, t + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(env);
    env.connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.015);
  }

  /** General 2-operator FM voice used for rich SFX synthesis. */
  private playFmVoice(
    freq: number,
    dur: number,
    carrierType: OscillatorType,
    modRatio: number,
    modDepth: number,
    peak: number,
    dest: AudioNode,
    startTime: number,
    endFreq?: number
  ): void {
    if (!this.ctx) return;
    const carrier = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const env = this.ctx.createGain();

    carrier.type = carrierType;
    carrier.frequency.setValueAtTime(freq, startTime);
    if (endFreq !== undefined) {
      carrier.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + dur);
    }
    mod.type = 'sine';
    mod.frequency.setValueAtTime(freq * modRatio, startTime);
    if (endFreq !== undefined) {
      mod.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq * modRatio), startTime + dur);
    }
    modGain.gain.setValueAtTime(modDepth, startTime);
    modGain.gain.exponentialRampToValueAtTime(1, startTime + dur);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peak, startTime + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(env);
    env.connect(dest);

    carrier.start(startTime);
    mod.start(startTime);
    carrier.stop(startTime + dur + 0.02);
    mod.stop(startTime + dur + 0.02);
  }

  // -------------------------------------------------------------------------
  // Enhanced 7-Piece Retro Drum Kit (K, S, P, h, H, T, C)
  // -------------------------------------------------------------------------

  private triggerDrum(ch: string, time: number, dest: AudioNode, stepIndex: number): void {
    switch (ch) {
      case 'K': this.playKick(time, 0.38, dest); break;
      case 'S': this.playSnare(time, 0.23, dest); break;
      case 'P': this.playClap(time, 0.19, dest); break;
      case 'h': this.playHat(time, 0.068, dest, 0.032, 7800); break;
      case 'H': this.playHat(time, 0.078, dest, 0.145, 6500); break;
      case 'T': this.playTom(time, stepIndex % 2 === 0 ? 225 : 172, 0.24, dest); break;
      case 'C': this.playCrash(time, 0.15, dest); break;
    }
  }

  private playKick(time: number, peak: number, dest: AudioNode): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(168, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.095);
    env.gain.setValueAtTime(peak, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.13);
    osc.connect(env);
    env.connect(dest);
    osc.start(time);
    osc.stop(time + 0.14);

    // Subtle punchy beater click
    const click = this.ctx.createOscillator();
    const cEnv = this.ctx.createGain();
    click.type = 'triangle';
    click.frequency.setValueAtTime(280, time);
    click.frequency.exponentialRampToValueAtTime(70, time + 0.025);
    cEnv.gain.setValueAtTime(peak * 0.35, time);
    cEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.03);
    click.connect(cEnv);
    cEnv.connect(dest);
    click.start(time);
    click.stop(time + 0.035);
  }

  private playSnare(time: number, peak: number, dest: AudioNode): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1950, time);
    filter.Q.value = 0.85;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(peak, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.115);
    src.connect(filter);
    filter.connect(env);
    env.connect(dest);
    src.start(time);
    src.stop(time + 0.125);

    // Woody snare body snap
    const body = this.ctx.createOscillator();
    const bEnv = this.ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(215, time);
    body.frequency.exponentialRampToValueAtTime(98, time + 0.06);
    bEnv.gain.setValueAtTime(peak * 0.55, time);
    bEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.075);
    body.connect(bEnv);
    bEnv.connect(dest);
    body.start(time);
    body.stop(time + 0.08);
  }

  private playClap(time: number, peak: number, dest: AudioNode): void {
    if (!this.ctx || !this.noiseBuffer) return;
    // Classic 90s house 3-tap micro-burst clap + crisp gated tail
    const offsets = [0, 0.011, 0.022];
    for (let k = 0; k < offsets.length; k++) {
      const st = time + offsets[k];
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1450, st);
      filter.Q.value = 1.6;
      const env = this.ctx.createGain();
      const tail = k === 2 ? 0.12 : 0.018;
      env.gain.setValueAtTime(peak * (k === 2 ? 1 : 0.72), st);
      env.gain.exponentialRampToValueAtTime(0.0001, st + tail);
      src.connect(filter);
      filter.connect(env);
      env.connect(dest);
      src.start(st);
      src.stop(st + tail + 0.01);
    }
  }

  private playHat(time: number, peak: number, dest: AudioNode, dur = 0.04, cutoff = 6800): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(cutoff, time);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(peak, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(filter);
    filter.connect(env);
    env.connect(dest);
    src.start(time);
    src.stop(time + dur + 0.01);
  }

  private playTom(time: number, startHz: number, peak: number, dest: AudioNode): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(startHz, time);
    osc.frequency.exponentialRampToValueAtTime(startHz * 0.42, time + 0.13);
    env.gain.setValueAtTime(peak, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.145);
    osc.connect(env);
    env.connect(dest);
    osc.start(time);
    osc.stop(time + 0.16);
  }

  private playCrash(time: number, peak: number, dest: AudioNode): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(4800, time);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(peak, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.42);
    src.connect(filter);
    filter.connect(env);
    env.connect(dest);
    src.start(time);
    src.stop(time + 0.45);
  }

  private playNoiseSweep(
    f0: number,
    f1: number,
    dur: number,
    filterType: BiquadFilterType,
    peak: number,
    dest: AudioNode,
    startTime: number,
    q = 1.2
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(f0, startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, f1), startTime + dur);
    filter.Q.value = q;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(peak, startTime);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
    src.connect(filter);
    filter.connect(env);
    env.connect(dest);
    src.start(startTime);
    src.stop(startTime + dur + 0.02);
  }

  private playToneSweep(
    f0: number,
    f1: number,
    dur: number,
    type: OscillatorType,
    peak: number,
    dest: AudioNode,
    startTime: number
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), startTime + dur);
    env.gain.setValueAtTime(peak, startTime);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
    osc.connect(env);
    env.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.015);
  }

  // -------------------------------------------------------------------------
  // 25 Punchy Retro Arcade SFX
  // -------------------------------------------------------------------------

  public sfx(name: SfxName): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const dest = this.sfxGain;

    switch (name) {
      case 'whoosh':
      case 'punch_light':
        this.playHat(t, 0.18, dest, 0.07);
        this.playToneSweep(280, 95, 0.07, 'triangle', 0.14, dest, t);
        break;
      case 'punch_heavy':
        this.playHat(t, 0.28, dest, 0.11);
        this.playToneSweep(200, 52, 0.14, 'sawtooth', 0.22, dest, t);
        break;
      case 'hit_light':
        this.playSnare(t, 0.34, dest);
        this.playToneSweep(340, 88, 0.08, 'square', 0.22, dest, t);
        break;
      case 'hit_heavy':
        this.playKick(t, 0.55, dest);
        this.playSnare(t, 0.42, dest);
        this.playToneSweep(210, 48, 0.16, 'sawtooth', 0.28, dest, t);
        break;
      case 'jump':
        this.playToneSweep(180, 440, 0.11, 'square', 0.16, dest, t);
        break;
      case 'special':
        this.playFmVoice(220, 0.28, 'sawtooth', 2.5, 420, 0.28, dest, t);
        this.playToneSweep(660, 140, 0.26, 'square', 0.2, dest, t + 0.04);
        break;
      case 'swap':
        this.playToneSweep(320, 880, 0.09, 'square', 0.18, dest, t);
        this.playToneSweep(540, 1120, 0.12, 'triangle', 0.18, dest, t + 0.06);
        break;
      case 'crate_break':
        this.playSnare(t, 0.48, dest);
        this.playToneSweep(170, 44, 0.18, 'square', 0.24, dest, t);
        break;
      case 'pickup_food':
        this.playToneSweep(440, 660, 0.08, 'square', 0.18, dest, t);
        this.playToneSweep(660, 990, 0.14, 'square', 0.18, dest, t + 0.07);
        break;
      case 'pickup_score':
        this.playToneSweep(740, 1100, 0.07, 'square', 0.15, dest, t);
        this.playToneSweep(1100, 1480, 0.11, 'triangle', 0.16, dest, t + 0.06);
        break;
      case 'pickup_weapon':
        this.playToneSweep(300, 520, 0.08, 'sawtooth', 0.18, dest, t);
        this.playHat(t + 0.03, 0.16, dest, 0.06);
        break;
      case 'go_chime':
        this.playToneSweep(880, 880, 0.07, 'square', 0.18, dest, t);
        this.playToneSweep(1174, 1174, 0.14, 'square', 0.18, dest, t + 0.09);
        break;
      case 'ko_groan':
        this.playToneSweep(220, 62, 0.34, 'sawtooth', 0.24, dest, t);
        break;
      case 'menu_move':
        this.playToneSweep(520, 620, 0.045, 'square', 0.12, dest, t);
        break;
      case 'menu_select':
        this.playToneSweep(580, 880, 0.07, 'square', 0.16, dest, t);
        this.playToneSweep(880, 1180, 0.09, 'square', 0.16, dest, t + 0.05);
        break;
      case 'boss_alert':
        this.playToneSweep(190, 110, 0.18, 'sawtooth', 0.28, dest, t);
        this.playToneSweep(190, 95, 0.24, 'sawtooth', 0.28, dest, t + 0.2);
        break;
      case 'score_tick':
        this.playToneSweep(980, 1240, 0.025, 'square', 0.09, dest, t);
        break;

      // ---- 7 New Arcade SFX ----
      case 'bike_rev':
        // Rumbling rising motorcycle/scooter engine rev!
        this.playFmVoice(68, 0.22, 'sawtooth', 0.5, 190, 0.24, dest, t, 145);
        this.playFmVoice(118, 0.3, 'sawtooth', 0.5, 240, 0.24, dest, t + 0.18, 265);
        this.playNoiseSweep(320, 1100, 0.44, 'bandpass', 0.14, dest, t, 2.2);
        break;
      case 'explosion':
        // Big chunky arcade barrel explosion boom + crackle!
        this.playToneSweep(135, 28, 0.42, 'sine', 0.52, dest, t);
        this.playFmVoice(92, 0.34, 'sawtooth', 1.4, 280, 0.26, dest, t, 30);
        this.playNoiseSweep(1600, 180, 0.52, 'lowpass', 0.42, dest, t, 1.0);
        this.playNoiseSweep(3400, 900, 0.26, 'bandpass', 0.24, dest, t + 0.03, 1.5);
        break;
      case 'seagull':
        // Hilarious squawking downward-rising retro seagull chirp!
        this.playFmVoice(1350, 0.11, 'square', 1.35, 360, 0.16, dest, t, 2150);
        this.playFmVoice(2050, 0.16, 'sawtooth', 1.2, 420, 0.16, dest, t + 0.1, 1020);
        this.playFmVoice(1420, 0.12, 'square', 1.4, 300, 0.13, dest, t + 0.27, 2280);
        break;
      case 'sword_slash':
        // Bright metallic slashing swoosh!
        this.playNoiseSweep(5800, 1400, 0.13, 'bandpass', 0.3, dest, t, 2.4);
        this.playFmVoice(1480, 0.11, 'triangle', 2.76, 820, 0.18, dest, t, 460);
        break;
      case 'block_clang':
        // Crisp high-pitched metallic shield guard clang!
        this.playFmVoice(1120, 0.22, 'triangle', 2.76, 1200, 0.24, dest, t);
        this.playFmVoice(1680, 0.18, 'sine', 4.07, 900, 0.18, dest, t);
        this.playHat(t, 0.18, dest, 0.035, 6200);
        break;
      case 'combo_cheer': {
        // Sparkling ascending chord chime for 5+ hit combos!
        const notes = ['C5', 'E5', 'G5', 'B5', 'C6'];
        notes.forEach((n, idx) => {
          const hz = hzOf(n);
          this.playFmVoice(hz, 0.2, 'triangle', 2.0, hz * 1.4, 0.15, dest, t + idx * 0.045);
        });
        break;
      }
      case 'boss_transform': {
        // Dramatic ominous power-up chord sweep!
        const chord = ['E2', 'A#2', 'E3', 'G#3'];
        chord.forEach((n) => {
          const hz = hzOf(n);
          this.playFmVoice(hz, 0.65, 'sawtooth', 1.5, hz * 2.4, 0.16, dest, t, hz * 1.9);
        });
        this.playNoiseSweep(280, 3200, 0.58, 'bandpass', 0.22, dest, t, 1.8);
        this.playCrash(t + 0.56, 0.3, dest);
        break;
      }
      case 'corvid_caw':
        // Mystical raven caw (raspy downward FM squawk with dark harmonic ring)
        this.playFmVoice(880, 0.24, 'sawtooth', 1.72, 420, 0.19, dest, t, 460);
        this.playNoiseSweep(1650, 720, 0.22, 'bandpass', 0.16, dest, t + 0.02, 3.0);
        this.playFmVoice(740, 0.18, 'square', 1.5, 290, 0.12, dest, t + 0.22, 410);
        break;
      case 'corvid_awaken': {
        // Shimmering arcane raven ritual ascension chord + gold chime cascade!
        const ritual = ['A3', 'C4', 'E4', 'A4', 'C5', 'E5', 'A5'];
        ritual.forEach((n, idx) => {
          const hz = hzOf(n);
          this.playFmVoice(hz, 0.55, 'triangle', 2.0, hz * 1.35, 0.14, dest, t + idx * 0.065);
        });
        this.playNoiseSweep(320, 4800, 0.72, 'bandpass', 0.18, dest, t, 2.2);
        this.playCrash(t + 0.42, 0.2, dest);
        break;
      }
    }
  }
}

export const fmSynth = new FmSynthEngine();
