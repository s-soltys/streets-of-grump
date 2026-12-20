import type { MusicTrack } from '../types/game';

/**
 * Streets of Grump - v3.0 Studio Soundtrack Scorebook (21 Tracks)
 *
 * Single source of truth for BOTH:
 * - tools/render_soundtrack.py (multi-stem FluidSynth + Analog + SoX studio mastering -> 96kbps MP3s)
 * - src/audio/fmSynth.ts (Warm Web Audio v3 fallback & Classic 16-Bit live A/B toggle)
 *
 * All 21 compositions obey the 6 Studio Musical Rules:
 * 1. Human / Live-Band Register: Lead median A3-G4 (220-392Hz), <=25% >=C5, 0% >=A5.
 * 2. Singable Call-and-Response Phrasing: 3.5-6.5 lead notes/bar, >=28% rests, >=25% sustained (>=1/4).
 * 3. Human Groove Pocket: 4-8 bass notes/bar, sparse warm arps/pads, <=1 crash per 4 bars, <=18 atk/s.
 * 4. Lush Consonant Harmony: 0 minor-2nd clashes; open triads, sus2/sus4, m7, power chords in G2-C4.
 * 5. Genuine 4-Section Dynamics: Quiet verse (A) -> groove lift (A2) -> anthem chorus (B) -> solo/bridge (C).
 * 6. Authentic Artist Tributes: Pet Shop Boys, Roxette, NSP, TWRP, Poets of the Fall, Dogstar,
 *    The Prodigy, Simple Minds, The Blue Nile, Deacon Blue, Orange Juice, JAMC, and Metal Slug.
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
  | 'victory_ending'
  | 'rift_highway'
  | 'banter_groove'
  | 'spire_ascent'
  | 'colossus_arena';

export type SongSection = 'A' | 'A2' | 'B' | 'C';

export type BassStyle =
  | 'slap'
  | 'electro_funk'
  | 'acid'
  | 'rock'
  | 'synth'
  | 'sub_reese'
  | 'funk_bass'
  | 'picked_rock_bass';

export type LeadStyle =
  | 'brass'
  | 'synth'
  | 'supersaw'
  | 'trance'
  | 'hero'
  | 'guitar'
  | 'bell'
  | 'choir_lead'
  | 'horn_section'
  | 'lead_guitar'
  | 'sax_solo'
  | 'talkbox_lead'
  | 'clean_guitar';

export type ChordStyle =
  | 'house'
  | 'organ'
  | 'pad'
  | 'strings'
  | 'choir_pad'
  | 'rave'
  | 'stabs'
  | 'power_chords'
  | 'rhodes_ep'
  | 'hammond_organ'
  | 'rhythm_guitar'
  | 'horn_stabs'
  | 'orch_hit';

export type ArpStyle =
  | 'pluck'
  | 'harp'
  | 'acid_seq'
  | 'bell_sparkle'
  | 'counter_lead'
  | 'funk_clav'
  | 'brass_riff'
  | 'piano_comp'
  | 'clean_guitar_arp';

export type KickStyle = 'punch' | 'techno' | 'rock' | 'soft' | 'acoustic_band';
export type SnareStyle = 'live' | 'gated80s' | 'breakbeat';

export type NoteToken = string | null;
export type ChordToken = string[] | '-' | null;

export interface SectionTimbre {
  bassStyle?: BassStyle;
  leadStyle?: LeadStyle;
  chordStyle?: ChordStyle;
  arpStyle?: ArpStyle;
  counterStyle?: LeadStyle;
  snareStyle?: SnareStyle;
}

export interface ResolvedSectionTimbre {
  bassStyle: BassStyle;
  leadStyle: LeadStyle;
  chordStyle: ChordStyle;
  arpStyle: ArpStyle;
  counterStyle: LeadStyle;
  snareStyle: SnareStyle;
}

export interface CompiledNote {
  hz: number;
  prevHz: number;
  steps: number;
  vel: number;
  accent: boolean;
  slide: boolean;
  scoop: boolean;
  fall: boolean;
  staccato: boolean;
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
  sections?: Partial<Record<SongSection, SectionTimbre>>;
  kickStyle?: KickStyle;
  snareStyle?: SnareStyle;
  swing?: number;
  humanize?: boolean;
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
   * 16-piece drum & percussion legend:
   * K=kick, k=ghost kick, S=snare, s=ghost snare, x=rimshot, f=snare flam,
   * P=clap, h=closed hat, H=open hat, T=high/mid tom, t=floor tom,
   * C=crash, R=ride/shaker, w=ride bell, m=timbale, g=conga, b=cowbell, .=rest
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
  sections: Record<SongSection, ResolvedSectionTimbre>;
  kickStyle: KickStyle;
  snareStyle: SnareStyle;
  swing: number;
  humanize: boolean;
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
  id: MusicTrackExt;
  title: string;
  world: string;
  bpm: number;
  mood: string;
  bars?: number;
  inspiration?: string;
}

// ---------------------------------------------------------------------------
// Pitch Table & Articulation-Aware Pattern Compiler
// ---------------------------------------------------------------------------

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_MAP: Record<string, string> = {
  Db: 'C#',
  Eb: 'D#',
  Gb: 'F#',
  Ab: 'G#',
  Bb: 'A#'
};
const MODIFIER_CHARS = new Set(['!', '?', '~', '^', 'v', "'"]);

const NOTE_HZ: Record<string, number> = {};
for (let oct = 1; oct <= 7; oct++) {
  for (let i = 0; i < 12; i++) {
    const midi = (oct + 1) * 12 + i;
    NOTE_HZ[`${NOTE_NAMES[i]}${oct}`] = 440 * Math.pow(2, (midi - 69) / 12);
  }
}

export const hzOf = (name: string): number => {
  let end = name.length;
  while (end > 0 && MODIFIER_CHARS.has(name[end - 1])) {
    end--;
  }
  const clean = name.slice(0, end);
  const normalized =
    clean.length === 3 && clean[1] === 'b'
      ? `${FLAT_MAP[clean.slice(0, 2)] ?? clean.slice(0, 2)}${clean[2]}`
      : clean;
  return NOTE_HZ[normalized] ?? 0;
};

const compileLine = (tokens: NoteToken[], targetLen: number): (CompiledNote | null)[] => {
  const out: (CompiledNote | null)[] = new Array(targetLen).fill(null);
  const len = Math.min(tokens.length, targetLen);
  let lastHz = 0;
  let lastEndStep = -99;

  for (let i = 0; i < len; i++) {
    const tok = tokens[i];
    if (!tok || tok === '-') continue;

    let vel = 1.0;
    let accent = false;
    let slide = false;
    let scoop = false;
    let fall = false;
    let staccato = false;

    let end = tok.length;
    while (end > 0 && MODIFIER_CHARS.has(tok[end - 1])) {
      const ch = tok[end - 1];
      if (ch === '!') {
        vel = 1.22;
        accent = true;
      } else if (ch === '?') {
        vel = 0.56;
      } else if (ch === '~') {
        slide = true;
      } else if (ch === '^') {
        scoop = true;
      } else if (ch === 'v') {
        fall = true;
      } else if (ch === "'") {
        staccato = true;
      }
      end--;
    }

    const hz = hzOf(tok.slice(0, end));
    if (hz <= 0) continue;

    let steps = 1;
    while (i + steps < len && tokens[i + steps] === '-') {
      steps++;
    }

    const prevHz =
      slide && lastHz > 0 && i - lastEndStep <= 4 && Math.abs(lastHz - hz) > 0.5 ? lastHz : 0;

    out[i] = { hz, prevHz, steps, vel, accent, slide, scoop, fall, staccato };
    lastHz = hz;
    lastEndStep = i + steps;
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

/** Compact readable 16-step bar helper (`-` sustains previous note, `.` or `_` rests). */
const bar = (spec: string): NoteToken[] => {
  const toks = spec.trim().split(/\s+/);
  const out: NoteToken[] = new Array(16).fill(null);
  for (let i = 0; i < Math.min(16, toks.length); i++) {
    const tk = toks[i];
    out[i] = tk === '.' || tk === '_' ? null : tk;
  }
  return out;
};

const bars = (...lines: string[]): NoteToken[] => lines.flatMap(bar);
const restBar = (n = 1): NoteToken[] => new Array<NoteToken>(n * 16).fill(null);

const stabBar = (chord: string[], steps: number[], tieLen = 0): ChordToken[] => {
  const out: ChordToken[] = new Array(16).fill(null);
  for (const s of steps) {
    if (s >= 0 && s < 16) {
      out[s] = chord;
      for (let t = 1; t <= tieLen && s + t < 16; t++) {
        out[s + t] = '-';
      }
    }
  }
  return out;
};

const padBar = (chord: string[]): ChordToken[] => stabBar(chord, [0], 15);

const splitChordBar = (
  a: string[],
  stepsA: number[],
  b: string[],
  stepsB: number[],
  tieLen = 0
): ChordToken[] => {
  const out: ChordToken[] = new Array(16).fill(null);
  for (const s of stepsA) {
    if (s >= 0 && s < 8) {
      out[s] = a;
      for (let t = 1; t <= tieLen && s + t < 8; t++) out[s + t] = '-';
    }
  }
  for (const s of stepsB) {
    if (s >= 8 && s < 16) {
      out[s] = b;
      for (let t = 1; t <= tieLen && s + t < 16; t++) out[s + t] = '-';
    }
  }
  return out;
};

const splitPadBar = (a: string[], b: string[]): ChordToken[] =>
  splitChordBar(a, [0], b, [8], 7);

const resolveSections = (spec: TrackSpec): Record<SongSection, ResolvedSectionTimbre> => {
  const defaultSnare: SnareStyle = spec.snareStyle ?? 'live';
  const baseA: ResolvedSectionTimbre = {
    bassStyle: spec.bassStyle,
    leadStyle: spec.leadStyle,
    chordStyle: spec.chordStyle,
    arpStyle: spec.arpStyle ?? 'pluck',
    counterStyle: spec.counterStyle ?? 'synth',
    snareStyle: defaultSnare
  };
  const baseB: ResolvedSectionTimbre = {
    bassStyle: spec.bassStyleB ?? spec.bassStyle,
    leadStyle: spec.leadStyleB ?? spec.leadStyle,
    chordStyle: spec.chordStyleB ?? spec.chordStyle,
    arpStyle: spec.arpStyle ?? 'pluck',
    counterStyle: spec.counterStyle ?? 'synth',
    snareStyle: defaultSnare
  };
  const sec = spec.sections ?? {};
  return {
    A: { ...baseA, ...(sec.A ?? {}) },
    A2: { ...baseA, ...(sec.A2 ?? {}) },
    B: { ...baseB, ...(sec.B ?? {}) },
    C: { ...baseB, ...(sec.C ?? {}) }
  };
};

const compileTrack = (spec: TrackSpec): TrackData => {
  const length = spec.bass.length;
  const barCount = Math.max(1, Math.round(length / 16));
  const defaultFilter = new Array(barCount).fill(1.0);
  const drums =
    spec.drums.length >= length
      ? spec.drums.slice(0, length)
      : spec.drums.padEnd(length, '.');
  const percRaw = spec.perc ?? '.'.repeat(length);
  const perc =
    percRaw.length >= length ? percRaw.slice(0, length) : percRaw.padEnd(length, '.');
  const sections = resolveSections(spec);

  return {
    bpm: spec.bpm,
    loop: spec.loop,
    length,
    bars: barCount,
    bassStyle: sections.A.bassStyle,
    bassStyleB: sections.B.bassStyle,
    leadStyle: sections.A.leadStyle,
    leadStyleB: sections.B.leadStyle,
    chordStyle: sections.A.chordStyle,
    chordStyleB: sections.B.chordStyle,
    arpStyle: sections.A.arpStyle,
    counterStyle: sections.A.counterStyle,
    sections,
    kickStyle: spec.kickStyle ?? 'punch',
    snareStyle: spec.snareStyle ?? 'live',
    swing: spec.swing ?? 0,
    humanize: spec.humanize ?? true,
    sidechainDepth: spec.sidechainDepth ?? 0.18,
    reverbMix: spec.reverbMix ?? 0.30,
    delayMix: spec.delayMix ?? 0.22,
    sectionFilter:
      spec.sectionFilter && spec.sectionFilter.length > 0 ? spec.sectionFilter : defaultFilter,
    bassVol: spec.bassVol ?? 0.28,
    leadVol: spec.leadVol ?? 0.15,
    chordVol: spec.chordVol ?? 0.072,
    arpVol: spec.arpVol ?? 0.052,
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
// Lush Consonant Chord Dictionary (Voiced Strictly in F2-C4, Below Melody!)
// ---------------------------------------------------------------------------

const CH = {
  C: ['C3', 'E3', 'G3'],
  Cm: ['C3', 'D#3', 'G3'],
  Cm7: ['C3', 'D#3', 'G3', 'A#3'],
  Csus2: ['C3', 'D3', 'G3'],
  C5: ['C3', 'G3', 'C4'],
  Csm: ['C#3', 'E3', 'G#3'],
  Csm7: ['C#3', 'E3', 'G#3', 'B3'],
  Cs5: ['C#3', 'G#3', 'C#4'],
  D: ['D3', 'F#3', 'A3'],
  Dm: ['D3', 'F3', 'A3'],
  Dm7: ['D3', 'F3', 'A3', 'C4'],
  Dsus2: ['D3', 'E3', 'A3'],
  Dsus4: ['D3', 'G3', 'A3'],
  D5: ['D3', 'A3', 'D4'],
  Dm5: ['D3', 'A3', 'D4'],
  Eb: ['D#3', 'G3', 'A#3'],
  Eb5: ['D#3', 'A#3', 'D#4'],
  E: ['E3', 'G#3', 'B3'],
  E7: ['E2', 'G#2', 'B2', 'D3'],
  Em: ['E3', 'G3', 'B3'],
  Em7: ['E3', 'G3', 'B3', 'D4'],
  Esus2: ['E3', 'F#3', 'B3'],
  Esus4: ['E3', 'A3', 'B3'],
  E5: ['E3', 'B3', 'E4'],
  Em5: ['E3', 'B3', 'E4'],
  F: ['F2', 'A2', 'C3'],
  Fm: ['F2', 'G#2', 'C3'],
  Fm7: ['F2', 'G#2', 'C3', 'D#3'],
  Fsus2: ['F2', 'G2', 'C3'],
  F5: ['F2', 'C3', 'F3'],
  Fsm: ['F#2', 'A2', 'C#3'],
  Fsm7: ['F#2', 'A2', 'C#3', 'E3'],
  Fsm5: ['F#2', 'C#3', 'F#3'],
  G: ['G2', 'B2', 'D3'],
  Gm: ['G2', 'A#2', 'D3'],
  Gm7: ['G2', 'A#2', 'D3', 'F3'],
  Gsus4: ['G2', 'C3', 'D3'],
  G5: ['G2', 'D3', 'G3'],
  Ab: ['G#2', 'C3', 'D#3'],
  Ab5: ['G#2', 'D#3', 'G#3'],
  A: ['A2', 'C#3', 'E3'],
  A7: ['A2', 'C#3', 'E3', 'G3'],
  Am: ['A2', 'C3', 'E3'],
  Am7: ['A2', 'C3', 'E3', 'G3'],
  Asus2: ['A2', 'B2', 'E3'],
  Asus4: ['A2', 'D3', 'E3'],
  A5: ['A2', 'E3', 'A3'],
  Bb: ['A#2', 'D3', 'F3'],
  Bb5: ['A#2', 'F3', 'A#3'],
  B: ['B2', 'D#3', 'F#3'],
  B7: ['B2', 'D#3', 'F#3', 'A3'],
  Bm: ['B2', 'D3', 'F#3'],
  Bm7: ['B2', 'D3', 'F#3', 'A3'],
  B5: ['B2', 'F#3', 'B3']
};

// ---------------------------------------------------------------------------
// 21 v3.0 Studio-Grade Compositions
// ---------------------------------------------------------------------------

const RAW_TRACKS: Record<MusicTrackExt, TrackSpec> = {
  // =========================================================================
  // 1. TITLE - "Neon Rain Anthem" (16 bars, 118 BPM, E Minor)
  // The Blue Nile x Pet Shop Boys x NSP
  // =========================================================================
  title: {
    bpm: 118,
    loop: true,
    bassStyle: 'sub_reese',
    leadStyle: 'clean_guitar',
    chordStyle: 'rhodes_ep',
    arpStyle: 'clean_guitar_arp',
    counterStyle: 'bell',
    sections: {
      A:  { bassStyle: 'sub_reese',        leadStyle: 'clean_guitar', chordStyle: 'rhodes_ep',     arpStyle: 'clean_guitar_arp', counterStyle: 'bell',         snareStyle: 'live' },
      A2: { bassStyle: 'electro_funk',     leadStyle: 'brass',        chordStyle: 'strings',       arpStyle: 'pluck',            counterStyle: 'clean_guitar', snareStyle: 'gated80s' },
      B:  { bassStyle: 'synth',            leadStyle: 'horn_section', chordStyle: 'rhythm_guitar', arpStyle: 'piano_comp',       counterStyle: 'supersaw',     snareStyle: 'gated80s' },
      C:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'strings',       arpStyle: 'piano_comp',       counterStyle: 'horn_section', snareStyle: 'gated80s' }
    },
    kickStyle: 'punch',
    snareStyle: 'gated80s',
    swing: 0,
    sidechainDepth: 0.22,
    reverbMix: 0.36,
    delayMix: 0.26,
    sectionFilter: [
      0.82, 0.86, 0.90, 0.94,
      0.94, 0.97, 1.00, 1.03,
      1.02, 1.05, 1.08, 1.08,
      1.00, 1.04, 1.06, 1.04
    ],
    bassVol: 0.29,
    leadVol: 0.16,
    chordVol: 0.078,
    arpVol: 0.048,
    counterVol: 0.09,
    bass: bars(
      // A: Rain-slick Blue Nile warm bass (Em -> C -> Am -> Bm)
      'E2  -   -   -   .   .   B2? -   C2  -   -   -   .   .   G2? -',
      'A1  -   -   -   .   .   E2? -   B1  -   -   -   .   .   F#2 -',
      'E2  -   -   -   G2  -   B2  -   C2  -   -   -   E2  -   G2  -',
      'D2  -   -   -   A2  -   F#2 -   B1! -   -   -   F#2 -   B1  .',
      // A2: Pet Shop Boys lush Juno octave bass pocket
      'E2! -   E3  -   B2  -   G2  .   C2! -   C3  -   G2  -   E2  .',
      'A1! -   A2  -   E2  -   G2  .   B1! -   B2  -   F#2 -   A2  .',
      'E2! -   E3  -   G2  -   B2  .   C2! -   C3  -   G2  -   E2  .',
      'D2! -   D3  -   A2  -   F#2 .   B1! -   B2  -   F#2 -   D#2 .',
      // B: Soaring NSP anthem chorus (Em -> C -> G -> D -> Em -> C -> Am -> B)
      'E2! -   E3  .   B2  -   G2  .   C2! -   C3  .   G2  -   E2  .',
      'G1! -   G2  .   D2  -   B1  .   D2! -   D3  .   A2  -   F#2 .',
      'E2! -   E3  .   B2  -   G2  .   C2! -   C3  .   G2  -   E2  .',
      'A1! -   A2  .   E2  -   G2  .   B1! -   B2  .   F#2 -   D#2 .',
      // C: Warm glam-rock guitar solo bass (C -> D -> Em -> G -> Am -> C -> D -> B)
      'C2! -   G2  -   C3  -   G2  .   D2! -   A2  -   D3  -   A2  .',
      'E2! -   B2  -   E3  -   B2  .   G1! -   D2  -   G2  -   D2  .',
      'A1! -   E2  -   A2  -   G2  .   C2! -   G2  -   C3  -   G2  .',
      'D2! -   A2  -   F#2 -   D2  .   B1! -   -   -   F#2 -   B1  .'
    ),
    lead: bars(
      // A: Intimate Blue Nile midnight melody (B3-G4, big breath!)
      'B3  -   -   -   E4  F#4 .   .   G4  -   -   -   .   .   .   .',
      'E4  -   -   -   D4  -   B3  -   -   -   .   .   .   .   .   .',
      'B3  -   E4  -   G4! -   F#4 -   E4  -   D4  -   .   .   .   .',
      'F#4 -   -   -   E4  D4  .   .   F#4 -   -   -   .   .   .   .',
      // A2: Pet Shop Boys cool hook (B3-B4)
      'G4! -   -   -   F#4 E4  .   .   G4  -   E4  -   .   .   .   .',
      'E4  -   -   -   G4  A4  .   .   F#4 -   -   -   .   .   .   .',
      'G4! -   -   -   F#4 E4  .   .   G4! -   -   -   .   .   .   .',
      'A4! -   -   -   F#4 D4  .   .   F#4 -   -   -   .   .   .   .',
      // B: Soaring warm NSP mid-register anthem chorus (E4-E5!)
      'E4! G4  B4! -   -   -   .   .   D5  -   B4  -   .   .   .   .',
      'G4! -   -   -   B4  D5! .   .   A4  -   -   -   .   .   .   .',
      'E4! G4  B4! -   -   -   .   .   E5! D5  B4  -   .   .   .   .',
      'C5! -   -   -   A4  G4  .   .   F#4 -   -   -   .   .   .   .',
      // C: Expressive glam guitar solo (singing bends & sustained phrasing!)
      'E4^ -   -   -   G4  B4~ .   .   A4! -   -   -   .   .   .   .',
      'B4^ -   -   -   D5  B4  .   .   G4  -   -   -   .   .   .   .',
      'C5^ -   -   -   A4  E4  .   .   G4  -   -   -   .   .   .   .',
      'A4! -   -   -   F#4 D4  .   .   F#4v -   -   -   .   .   .   .'
    ),
    chord: [
      ...splitPadBar(CH.Em7, CH.C),
      ...splitPadBar(CH.Am7, CH.Bm7),
      ...splitPadBar(CH.Em7, CH.C),
      ...splitPadBar(CH.D, CH.B),
      ...splitPadBar(CH.Em7, CH.C),
      ...splitPadBar(CH.Am7, CH.Bm7),
      ...splitPadBar(CH.Em7, CH.C),
      ...splitPadBar(CH.D, CH.B),
      ...splitChordBar(CH.Em, [0, 6], CH.C, [8, 14], 1),
      ...splitChordBar(CH.G, [0, 6], CH.D, [8, 14], 1),
      ...splitChordBar(CH.Em, [0, 6], CH.C, [8, 14], 1),
      ...splitChordBar(CH.Am, [0, 6], CH.B, [8, 12], 2),
      ...splitPadBar(CH.C, CH.D),
      ...splitPadBar(CH.Em7, CH.G),
      ...splitPadBar(CH.Am7, CH.C),
      ...splitPadBar(CH.D, CH.B)
    ],
    arp: bars(
      // A: Sparse Blue Nile clean-guitar raindrops
      'B3? .   .   E4? .   .   .   .   G3? .   .   D4? .   .   .   .',
      'E3? .   .   A3? .   .   .   .   F#3? .  .   B3? .   .   .   .',
      'B3? .   .   G4? .   .   .   .   E3? .   .   G3? .   .   .   .',
      'A3? .   .   D4? .   .   .   .   F#3? .  .   B3? .   .   .   .',
      // A2: Gentle PSB synth pulse
      'E4? .   B3? .   G4? .   .   .   C4? .   G3? .   E4? .   .   .',
      'A3? .   E4? .   G4? .   .   .   B3? .   F#4? .  D4? .   .   .',
      'E4? .   B3? .   G4? .   .   .   C4? .   G3? .   E4? .   .   .',
      'D4? .   A3? .   F#4? .  .   .   B3? .   F#4? .  D#4? .  .   .',
      // B: Warm piano comp accents
      '.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .',
      '.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .',
      'E4? .   .   .   B3? .   .   .   C4? .   .   .   G3? .   .   .',
      'A3? .   .   .   E4? .   .   .   B3? .   .   .   F#4? .  .   .',
      // C: Warm piano comp under solo
      'G3? .   .   C4? .   .   .   .   A3? .   .   D4? .   .   .   .',
      'B3? .   .   E4? .   .   .   .   G3? .   .   B3? .   .   .   .',
      'E3? .   .   A3? .   .   .   .   G3? .   .   C4? .   .   .   .',
      'A3? .   .   D4? .   .   .   .   B3? .   .   F#4? .  .   .   .'
    ),
    counter: bars(
      ...Array(4).fill('.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .'),
      // A2: Call-and-response answers in the rests!
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   F#4 -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   F#4 -   B4  -',
      // B: Lush chorus harmony answers
      '.   .   .   .   .   .   .   .   .   .   .   .   G4  -   E4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   F#4 -   D4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   G4  -   E4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D#4 -   F#4 -',
      // C: Warm horn stabs answering guitar solo
      '.   .   .   .   .   .   .   .   .   .   .   .   F#4 -   A4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   F#4 -   .   .'
    ),
    drums:
      'K...x...K...x...' +
      'K...x...K...x...' +
      'K...x...K..Kx...' +
      'K...S...K..KS.t.' +
      'K..hS..hK..hS..h' +
      'K..hS..hK..hS.t.' +
      'K..hS..hK..hS..h' +
      'K..hS..hK.K.S.Tt' +
      'K..KS...K.K.S...' +
      'K..KS...K.K.S.t.' +
      'K..KS...K.K.S...' +
      'K..KS...K.K.fTt.' +
      'K..hS..hK..KS..h' +
      'K..hS..hK..KS.t.' +
      'K..hS..hK..KS..h' +
      'K..KS...f.T.t...',
    perc:
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      'C...P.......P...' +
      '....P.......P...' +
      '....P.......P...' +
      '....P.......P...' +
      'C...w.......w...' +
      '....w.......w...' +
      '....w.......w...' +
      '....w.......w...' +
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R...........'
  },

  // =========================================================================
  // 2. SELECT - "Player Select Funk" (16 bars, 116 BPM, A Dorian)
  // TWRP x NSP: Laid-back rubbery slap-bass, velvety Rhodes & chill talkbox!
  // =========================================================================
  select: {
    bpm: 116,
    loop: true,
    bassStyle: 'funk_bass',
    leadStyle: 'talkbox_lead',
    chordStyle: 'rhodes_ep',
    arpStyle: 'funk_clav',
    counterStyle: 'clean_guitar',
    sections: {
      A:  { bassStyle: 'funk_bass', leadStyle: 'talkbox_lead', chordStyle: 'rhodes_ep',     arpStyle: 'funk_clav',        counterStyle: 'clean_guitar', snareStyle: 'live' },
      A2: { bassStyle: 'funk_bass', leadStyle: 'talkbox_lead', chordStyle: 'rhodes_ep',     arpStyle: 'clean_guitar_arp', counterStyle: 'sax_solo',     snareStyle: 'gated80s' },
      B:  { bassStyle: 'funk_bass', leadStyle: 'horn_section', chordStyle: 'rhythm_guitar', arpStyle: 'piano_comp',       counterStyle: 'talkbox_lead', snareStyle: 'gated80s' },
      C:  { bassStyle: 'slap',      leadStyle: 'sax_solo',     chordStyle: 'rhodes_ep',     arpStyle: 'funk_clav',        counterStyle: 'talkbox_lead', snareStyle: 'live' }
    },
    kickStyle: 'acoustic_band',
    snareStyle: 'gated80s',
    swing: 0.06,
    sidechainDepth: 0.18,
    reverbMix: 0.28,
    delayMix: 0.22,
    sectionFilter: [
      0.86, 0.88, 0.90, 0.92,
      0.92, 0.94, 0.96, 0.98,
      0.98, 1.02, 1.04, 1.04,
      0.94, 0.96, 0.98, 0.96
    ],
    bassVol: 0.30,
    leadVol: 0.155,
    chordVol: 0.078,
    arpVol: 0.048,
    counterVol: 0.09,
    bass: bars(
      // A: Chill rubbery TWRP slap-bass pocket (Am7 -> D -> F -> E7)
      'A1! -   .   A2  .   G2  E2  .   D2! -   .   D3  .   A2  .   .',
      'F2! -   .   C3  .   A2  .   .   E2! -   .   B2  .   G#2 E2  .',
      'A1! -   .   A2  .   G2  E2  .   D2! -   .   D3  .   A2  .   .',
      'F2! -   .   C3  .   A2  .   .   E2! -   .   B2  .   D2  E2  .',
      // A2: Funky groove lift
      'A1! -   E2  A2  .   G2  E2  .   D2! -   A2  D3  .   A2  F#2 .',
      'G1! -   D2  G2  .   D2  B1  .   E2! -   B2  D3  .   B2  G#2 .',
      'A1! -   E2  A2  .   G2  E2  .   D2! -   A2  D3  .   A2  F#2 .',
      'F2! -   C3  A2  .   G2  .   .   E2! -   .   B2  .   G#2 E2  .',
      // B: Warm NSP funk-brass chorus
      'A1! -   A2  .   G2  -   E2  .   D2! -   D3  .   A2  -   F#2 .',
      'F2! -   C3  .   A2  -   F2  .   E2! -   B2  .   G#2 -   E2  .',
      'C2! -   C3  .   G2  -   E2  .   D2! -   D3  .   A2  -   F#2 .',
      'F2! -   A2  .   G2  -   D2  .   E2! -   .   B2  .   E2  .   .',
      // C: Smooth velvety lounge bridge
      'A1! -   .   E2  .   G2  A2  .   D2! -   .   A2  .   F#2 D2  .',
      'G1! -   .   D2  .   B1  G1  .   C2! -   .   G2  .   E2  C2  .',
      'F2! -   .   C3  .   A2  F2  .   D2! -   .   A2  .   F#2 D2  .',
      'E2! -   .   B2  .   D2  .   .   E2! -   -   -   .   .   .   .'
    ),
    lead: bars(
      // A: Velvety talkbox hook (A3-A4, chill & singable!)
      'A3^ C4  E4! -   -   -   .   .   F#4 -   D4  -   .   .   .   .',
      'A4  -   -   -   G4  -   E4  -   -   -   .   .   .   .   .   .',
      'A3^ C4  E4! -   -   -   .   .   F#4 -   A4  -   .   .   .   .',
      'G4  -   -   -   E4  -   D4  -   E4v -   .   .   .   .   .   .',
      // A2: Playful talkbox bounce
      'E4^ -   -   -   G4  A4  .   .   F#4 -   -   -   .   .   .   .',
      'G4  -   -   -   D4  B3  .   .   E4  -   -   -   .   .   .   .',
      'E4^ -   -   -   G4  A4  .   .   F#4 -   D4  -   .   .   .   .',
      'C4  -   -   -   D4  -   E4  -   E4v -   .   .   .   .   .   .',
      // B: Warm brass chorus (A4-D5 max!)
      'A4! -   -   -   G4  E4  .   .   F#4 -   -   -   .   .   .   .',
      'A4! -   -   -   C5  A4  .   .   B4  -   -   -   .   .   .   .',
      'C5! -   -   -   G4  E4  .   .   A4! -   -   -   .   .   .   .',
      'A4  -   -   -   B4  -   G4  -   B4v -   .   .   .   .   .   .',
      // C: Velvety sax solo chillout
      'E4^ -   -   -   G4  E4  .   .   F#4 -   -   -   .   .   .   .',
      'G4  -   -   -   B4  G4  .   .   E4  -   -   -   .   .   .   .',
      'A4^ -   -   -   G4  A4  .   .   F#4 -   D4  -   .   .   .   .',
      'E4! -   -   -   G#4 -   B4  -   E4v -   .   .   .   .   .   .'
    ),
    chord: [
      ...splitPadBar(CH.Am7, CH.D),
      ...splitPadBar(CH.F, CH.E7),
      ...splitPadBar(CH.Am7, CH.D),
      ...splitPadBar(CH.F, CH.E7),
      ...splitChordBar(CH.Am7, [0, 6], CH.D, [8, 14], 1),
      ...splitChordBar(CH.G, [0, 6], CH.E7, [8, 14], 1),
      ...splitChordBar(CH.Am7, [0, 6], CH.D, [8, 14], 1),
      ...splitChordBar(CH.F, [0, 6], CH.E7, [8, 12], 2),
      ...splitChordBar(CH.Am7, [0, 6], CH.D, [8, 14], 1),
      ...splitChordBar(CH.F, [0, 6], CH.E7, [8, 14], 1),
      ...splitChordBar(CH.C, [0, 6], CH.D, [8, 14], 1),
      ...splitChordBar(CH.F, [0, 4], CH.E7, [8, 12], 2),
      ...splitPadBar(CH.Am7, CH.D),
      ...splitPadBar(CH.G, CH.C),
      ...splitPadBar(CH.F, CH.D),
      ...padBar(CH.E7)
    ],
    arp: bars(
      // A: Sparse funk clav winks
      '.   .   E4? .   .   .   .   .   .   .   F#4? .  .   .   .   .',
      '.   .   C4? .   .   .   .   .   .   .   B3? .   .   .   .   .',
      '.   .   E4? .   .   .   .   .   .   .   A4? .   .   .   .   .',
      '.   .   C4? .   .   .   .   .   .   .   G#3? .  .   .   .   .',
      // A2: Clean funk guitar scratches
      'C4? .   .   E4? .   .   .   .   D4? .   .   F#4? .  .   .   .',
      'B3? .   .   D4? .   .   .   .   B3? .   .   E4? .   .   .   .',
      'C4? .   .   E4? .   .   .   .   D4? .   .   A4? .   .   .   .',
      'C4? .   .   A3? .   .   .   .   B3? .   .   D4? .   .   .   .',
      // B: Sparse piano comp
      '.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .',
      '.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .',
      'G3? .   .   C4? .   .   .   .   A3? .   .   D4? .   .   .   .',
      'C4? .   .   .   B3? .   .   .   G#3? .  .   B3? .   .   .   .',
      // C: Laid-back clav comps
      '.   .   G4? .   .   .   .   .   .   .   F#4? .  .   .   .   .',
      '.   .   D4? .   .   .   .   .   .   .   E4? .   .   .   .   .',
      '.   .   C4? .   .   .   .   .   .   .   A3? .   .   .   .   .',
      '.   .   B3? .   .   .   .   .   .   .   .   .   .   .   .   .'
    ),
    counter: bars(
      ...Array(4).fill('.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .'),
      '.   .   .   .   .   .   .   .   .   .   .   .   A3  -   D4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   B3  -   G#4 -',
      '.   .   .   .   .   .   .   .   .   .   .   .   A3  -   D4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   B3  -   E4  -',
      // B: Talkbox answering brass!
      '.   .   .   .   .   .   .   .   .   .   .   .   D4^ -   F#4 -',
      '.   .   .   .   .   .   .   .   .   .   .   .   G#4 -   E4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   F#4^ -  A4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   G#4 -   E4  -',
      // C: Soft talkbox hums
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   A3  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   F#4 -   D4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .'
    ),
    drums:
      'K..hS..hK..hS..h' +
      'K..hS..hK..hS.s.' +
      'K..hS..hK..hS..h' +
      'K..hS..hK.K.S.t.' +
      'K..hS..hK..KS..h' +
      'K..hS..hK..KS.s.' +
      'K..hS..hK..KS..h' +
      'K..hS..hK.K.fTt.' +
      'K..KS..hK..KS..h' +
      'K..KS..hK..KS.t.' +
      'K..KS..hK..KS..h' +
      'K..KS..hK.K.f.t.' +
      'K..hS..hK..hS..h' +
      'K..hS..hK..hS.s.' +
      'K..hS..hK..hS..h' +
      'K..hS..hK..KS...',
    perc:
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      'C...P.......P...' +
      '....P.......P...' +
      '....P.......P...' +
      '....P.......P...' +
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R...........'
  },

  // =========================================================================
  // 3. GLASGOW STREET - "Sauchiehall Brass & Grit" (16 bars, 126 BPM, Am -> C)
  // Simple Minds x Roxette x Deacon Blue
  // =========================================================================
  glasgow_street: {
    bpm: 126,
    loop: true,
    bassStyle: 'picked_rock_bass',
    leadStyle: 'clean_guitar',
    chordStyle: 'rhodes_ep',
    arpStyle: 'clean_guitar_arp',
    counterStyle: 'sax_solo',
    sections: {
      A:  { bassStyle: 'picked_rock_bass', leadStyle: 'clean_guitar', chordStyle: 'strings',       arpStyle: 'clean_guitar_arp', counterStyle: 'clean_guitar', snareStyle: 'gated80s' },
      A2: { bassStyle: 'funk_bass',        leadStyle: 'sax_solo',     chordStyle: 'rhodes_ep',     arpStyle: 'piano_comp',       counterStyle: 'clean_guitar', snareStyle: 'live' },
      B:  { bassStyle: 'picked_rock_bass', leadStyle: 'horn_section', chordStyle: 'rhythm_guitar', arpStyle: 'piano_comp',       counterStyle: 'lead_guitar',  snareStyle: 'gated80s' },
      C:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'rhythm_guitar', arpStyle: 'clean_guitar_arp', counterStyle: 'horn_section', snareStyle: 'live' }
    },
    kickStyle: 'rock',
    snareStyle: 'gated80s',
    swing: 0,
    sidechainDepth: 0.20,
    reverbMix: 0.34,
    delayMix: 0.28,
    sectionFilter: [
      0.86, 0.90, 0.94, 0.96,
      0.94, 0.97, 1.00, 1.02,
      1.02, 1.05, 1.08, 1.08,
      1.00, 1.04, 1.06, 1.04
    ],
    bassVol: 0.29,
    leadVol: 0.16,
    chordVol: 0.078,
    arpVol: 0.050,
    counterVol: 0.092,
    bass: bars(
      // A: Simple Minds stadium driving P-bass (Am -> F -> G -> Em)
      'A1! -   A2  .   E2  -   G2  .   F2! -   F2  .   C3  -   A2  .',
      'G1! -   G2  .   D2  -   B1  .   E2! -   E2  .   B2  -   G2  .',
      'A1! -   A2  .   E2  -   G2  .   F2! -   F2  .   C3  -   A2  .',
      'G1! -   G2  .   D2  -   B1  .   E2! -   -   -   B2  -   G2  .',
      // A2: Deacon Blue soulful stride pocket (Am -> Dm -> G -> C -> F -> Dm -> E7)
      'A1! -   E2  .   A2  -   G2  .   D2! -   A2  .   F2  -   D2  .',
      'G1! -   D2  .   G2  -   D2  .   C2! -   G2  .   E2  -   C2  .',
      'F2! -   C3  .   A2  -   F2  .   D2! -   A2  .   F2  -   D2  .',
      'E2! -   B2  .   G#2 -   E2  .   E2! -   .   G#2 .   B2  .   .',
      // B: HUGE Roxette C-major sing-along chorus! (C -> G -> Am -> F -> C -> G -> F -> G)
      'C2! -   C3  .   G2  -   E2  .   G1! -   G2  .   D2  -   B1  .',
      'A1! -   A2  .   E2  -   C2  .   F2! -   C3  .   A2  -   F2  .',
      'C2! -   C3  .   G2  -   E2  .   G1! -   G2  .   D2  -   B1  .',
      'F2! -   C3  .   A2  -   F2  .   G1! -   G2  .   D2  -   B1  .',
      // C: Anthemic twin-guitar & brass bridge back to Glasgow Am!
      'F2! -   C3  .   A2  -   F2  .   G1! -   G2  .   D2  -   B1  .',
      'A1! -   A2  .   E2  -   G2  .   C2! -   G2  .   E2  -   C2  .',
      'D2! -   A2  .   F2  -   D2  .   F2! -   C3  .   A2  -   F2  .',
      'E2! -   B2  .   G#2 -   E2  .   E2! -   -   -   .   .   .   .'
    ),
    lead: bars(
      // A: Iconic shimmering Simple Minds JC-120 guitar motif (A3-A4!)
      'A3! C4  E4! -   -   -   .   .   F4  -   C4  -   .   .   .   .',
      'D4! -   -   -   B3  G3  .   .   B3  -   -   -   .   .   .   .',
      'A3! C4  E4! -   -   -   .   .   A4! -   F4  -   .   .   .   .',
      'G4! -   -   -   D4  B3  .   .   E4  -   -   -   .   .   .   .',
      // A2: Soulful Deacon Blue sax melody (C4-C5!)
      'E4^ -   -   -   G4  E4  .   .   F4  -   D4  -   .   .   .   .',
      'G4! -   -   -   D4  B3  .   .   E4  -   C4  -   .   .   .   .',
      'A4^ -   -   -   F4  C4  .   .   D4  -   F4  -   .   .   .   .',
      'E4! -   -   -   G#4 -   B4  -   E4v -   .   .   .   .   .   .',
      // B: HUGE sing-along Roxette C-major chorus (C4-E5!)
      'C4! E4  G4! -   -   -   .   .   B4  -   G4  -   .   .   .   .',
      'A4! -   -   -   E4  C4  .   .   A4  -   F4  -   .   .   .   .',
      'C5! -   -   -   G4  E4  .   .   D5! B4  G4  -   .   .   .   .',
      'A4! -   -   -   C5  A4  .   .   B4! -   -   -   .   .   .   .',
      // C: Soaring anthem guitar bridge
      'A4^ -   -   -   C5  A4  .   .   B4! -   G4  -   .   .   .   .',
      'E5! -   -   -   C5  A4  .   .   G4  -   -   -   .   .   .   .',
      'F4^ -   -   -   A4  D4  .   .   F4  -   A4  -   .   .   .   .',
      'B4! -   -   -   G#4 -   E4  -   E4v -   .   .   .   .   .   .'
    ),
    chord: [
      ...splitPadBar(CH.Am, CH.F),
      ...splitPadBar(CH.G, CH.Em),
      ...splitPadBar(CH.Am, CH.F),
      ...splitPadBar(CH.G, CH.Em),
      ...splitChordBar(CH.Am7, [0, 6], CH.Dm7, [8, 14], 1),
      ...splitChordBar(CH.G, [0, 6], CH.C, [8, 14], 1),
      ...splitChordBar(CH.F, [0, 6], CH.Dm7, [8, 14], 1),
      ...stabBar(CH.E7, [0, 6, 10], 2),
      ...splitChordBar(CH.C, [0, 6], CH.G, [8, 14], 1),
      ...splitChordBar(CH.Am, [0, 6], CH.F, [8, 14], 1),
      ...splitChordBar(CH.C, [0, 6], CH.G, [8, 14], 1),
      ...splitChordBar(CH.F, [0, 6], CH.G, [8, 14], 1),
      ...splitChordBar(CH.F, [0, 6], CH.G, [8, 14], 1),
      ...splitChordBar(CH.Am, [0, 6], CH.C, [8, 14], 1),
      ...splitChordBar(CH.Dm, [0, 6], CH.F, [8, 14], 1),
      ...padBar(CH.E7)
    ],
    arp: bars(
      // A: Iconic dotted-8th JC-120 Glasgow clean arps
      'E4? .   .   A3? .   .   .   .   C4? .   .   A3? .   .   .   .',
      'D4? .   .   G3? .   .   .   .   B3? .   .   E3? .   .   .   .',
      'E4? .   .   C4? .   .   .   .   C4? .   .   A3? .   .   .   .',
      'D4? .   .   G3? .   .   .   .   B3? .   .   G3? .   .   .   .',
      // A2: Deacon Blue piano-stride chords
      'C4? .   E4? .   .   .   .   .   A3? .   F4? .   .   .   .   .',
      'B3? .   D4? .   .   .   .   .   C4? .   G4? .   .   .   .   .',
      'C4? .   F4? .   .   .   .   .   A3? .   D4? .   .   .   .   .',
      'B3? .   E4? .   G#3? .  .   .   B3? .   .   .   .   .   .   .',
      // B: Piano stride chorus lift
      'E4? .   .   G4? .   .   .   .   D4? .   .   G4? .   .   .   .',
      'C4? .   .   E4? .   .   .   .   C4? .   .   F4? .   .   .   .',
      'E4? .   .   G4? .   .   .   .   D4? .   .   G4? .   .   .   .',
      'C4? .   .   F4? .   .   .   .   D4? .   .   B3? .   .   .   .',
      // C: Shimmering clean guitar return
      'C4? .   .   A3? .   .   .   .   D4? .   .   B3? .   .   .   .',
      'E4? .   .   C4? .   .   .   .   G4? .   .   E4? .   .   .   .',
      'D4? .   .   A3? .   .   .   .   C4? .   .   F4? .   .   .   .',
      'B3? .   .   G#3? .  .   .   .   .   .   .   .   .   .   .   .'
    ),
    counter: bars(
      ...Array(4).fill('.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .'),
      '.   .   .   .   .   .   .   .   .   .   .   .   A3  -   D4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   G3  -   C4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   A3  -   F4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   G#4 -   B4  -',
      // B: Guitar counter-hooks in chorus breath
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   C4  -   F4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   B3  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   G4  -   D4  -',
      // C: Horn section answers
      '.   .   .   .   .   .   .   .   .   .   .   .   G4  -   D4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   C4  -   A4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   B4  -   .   .'
    ),
    drums:
      'K..KS...K.T.S.t.' +
      'K..KS...K.T.S...' +
      'K..KS...K.T.S.t.' +
      'K..KS...K.K.fTt.' +
      'K..hS..hK..KS..h' +
      'K..hS..hK..KS.s.' +
      'K..hS..hK..KS..h' +
      'K..hS..hK.K.fTt.' +
      'K..KS...K.K.S...' +
      'K..KS...K.K.S.t.' +
      'K..KS...K.K.S...' +
      'K..KS...K.K.fTt.' +
      'K..KS...K..KS...' +
      'K..KS...K..KS.t.' +
      'K..KS...K..KS...' +
      'K..KS...f.T.t...',
    perc:
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      'C...w.......w...' +
      '....w.......w...' +
      '....w.......w...' +
      '....w.......w...' +
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R...........'
  },

  // =========================================================================
  // 4. GLASGOW SUBWAY - "Clockwork Subcrawl Express" (16 bars, 130 BPM, D Minor)
  // Orange Juice x Dogstar x The Jesus and Mary Chain
  // =========================================================================
  glasgow_subway: {
    bpm: 130,
    loop: true,
    bassStyle: 'picked_rock_bass',
    leadStyle: 'clean_guitar',
    chordStyle: 'rhodes_ep',
    arpStyle: 'clean_guitar_arp',
    counterStyle: 'lead_guitar',
    sections: {
      A:  { bassStyle: 'picked_rock_bass', leadStyle: 'clean_guitar', chordStyle: 'rhodes_ep',     arpStyle: 'clean_guitar_arp', counterStyle: 'clean_guitar', snareStyle: 'live' },
      A2: { bassStyle: 'funk_bass',        leadStyle: 'clean_guitar', chordStyle: 'rhythm_guitar', arpStyle: 'funk_clav',        counterStyle: 'sax_solo',     snareStyle: 'live' },
      B:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'rhythm_guitar', arpStyle: 'piano_comp',       counterStyle: 'horn_section', snareStyle: 'gated80s' },
      C:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'hammond_organ', arpStyle: 'clean_guitar_arp', counterStyle: 'lead_guitar',  snareStyle: 'live' }
    },
    kickStyle: 'rock',
    snareStyle: 'live',
    swing: 0,
    sidechainDepth: 0.18,
    reverbMix: 0.34,
    delayMix: 0.24,
    sectionFilter: [
      0.86, 0.90, 0.94, 0.96,
      0.94, 0.98, 1.00, 1.02,
      1.00, 1.04, 1.06, 1.06,
      0.98, 1.02, 1.04, 1.02
    ],
    bassVol: 0.31,
    leadVol: 0.155,
    chordVol: 0.078,
    arpVol: 0.048,
    counterVol: 0.09,
    bass: bars(
      // A: Dogstar melodic P-bass front-and-center! (Dm -> C -> Bb -> A)
      'D2! -   A2  .   F2  -   D2  .   C2! -   G2  .   E2  -   C2  .',
      'Bb1! -  F2  .   D2  -   F2  .   A1! -   E2  .   G2  -   E2  .',
      'D2! -   A2  .   C3  -   A2  .   C2! -   G2  .   E2  -   G2  .',
      'Bb1! -  F2  .   D2  -   F2  .   A1! -   -   -   E2  -   A1  .',
      // A2: Orange Juice indie-funk bounce (Dm7 -> Gm7 -> C -> A)
      'D2! -   .   A2  .   C3  A2  .   G1! -   .   D2  .   F2  D2  .',
      'C2! -   .   G2  .   E2  C2  .   A1! -   .   E2  .   G2  E2  .',
      'D2! -   .   A2  .   C3  A2  .   G1! -   .   D2  .   F2  D2  .',
      'Bb1! -  F2  D2  .   C2  .   .   A1! -   .   E2  .   A1  .   .',
      // B: Jesus & Mary Chain "Just Like Honey" shoegaze fuzz-wall! (Dm -> F -> C -> G -> Bb -> C -> Dm -> A)
      'D2! -   D2  .   A2  -   F2  .   F2! -   F2  .   C3  -   A2  .',
      'C2! -   C2  .   G2  -   E2  .   G1! -   G1  .   D2  -   B1  .',
      'Bb1! -  Bb1 .   F2  -   D2  .   C2! -   C2  .   G2  -   E2  .',
      'D2! -   A2  .   F2  -   D2  .   A1! -   E2  .   C#2 -   A1  .',
      // C: Dogstar melodic alt-rock bass & guitar hook solo
      'D2! -   A2  .   F2  -   G2  .   C2! -   G2  .   E2  -   G2  .',
      'Bb1! -  F2  .   D2  -   F2  .   G1! -   D2  .   A#1 -   D2  .',
      'D2! -   A2  .   C3  -   A2  .   F2! -   C3  .   A2  -   F2  .',
      'G1! -   D2  .   A#1 -   G1  .   A1! -   -   -   E2  -   A1  .'
    ),
    lead: bars(
      // A: Jangly Orange Juice Postcard clean guitar hook (D4-A4)
      'D4! F4  A4! -   -   -   .   .   G4  -   E4  -   .   .   .   .',
      'F4! -   -   -   D4  A3  .   .   E4  -   -   -   .   .   .   .',
      'D4! F4  A4! -   -   -   .   .   G4  -   C5  -   .   .   .   .',
      'F4! -   -   -   D4  F4  .   .   E4  -   -   -   .   .   .   .',
      // A2: Crisp indie-funk riff
      'A4! -   -   -   F4  D4  .   .   G4  -   -   -   .   .   .   .',
      'E4! -   -   -   G4  C4  .   .   E4  -   -   -   .   .   .   .',
      'A4! -   -   -   F4  D4  .   .   G4! -   A#4 -   .   .   .   .',
      'F4! -   -   -   D4  -   G4  -   E4v -   .   .   .   .   .   .',
      // B: Warm JAMC fuzz-wall vocal hook (D4-D5!)
      'D4! -   -   -   F4  A4  .   .   C5! -   A4  -   .   .   .   .',
      'G4! -   -   -   E4  C4  .   .   D4  -   -   -   .   .   .   .',
      'F4! -   -   -   A#4 F4  .   .   G4! -   E4  -   .   .   .   .',
      'A4! -   -   -   F4  D4  .   .   E4! -   -   -   .   .   .   .',
      // C: Dogstar warm mid-register guitar solo
      'A4^ -   -   -   F4  D4  .   .   G4  -   E4  -   .   .   .   .',
      'F4^ -   -   -   D4  F4  .   .   G4  -   -   -   .   .   .   .',
      'A4! -   -   -   C5  A4  .   .   F4  -   C4  -   .   .   .   .',
      'G4^ -   -   -   A#4 G4  .   .   E4v -   -   -   .   .   .   .'
    ),
    chord: [
      ...splitPadBar(CH.Dm7, CH.C),
      ...splitPadBar(CH.Bb, CH.A),
      ...splitPadBar(CH.Dm7, CH.C),
      ...splitPadBar(CH.Bb, CH.A),
      ...splitChordBar(CH.Dm7, [0, 6], CH.Gm7, [8, 14], 1),
      ...splitChordBar(CH.C, [0, 6], CH.A, [8, 14], 1),
      ...splitChordBar(CH.Dm7, [0, 6], CH.Gm7, [8, 14], 1),
      ...splitChordBar(CH.Bb, [0, 4], CH.A, [8, 12], 2),
      ...splitChordBar(CH.Dm5, [0, 6], CH.F, [8, 14], 1),
      ...splitChordBar(CH.C, [0, 6], CH.G, [8, 14], 1),
      ...splitChordBar(CH.Bb, [0, 6], CH.C, [8, 14], 1),
      ...splitChordBar(CH.Dm5, [0, 6], CH.A, [8, 12], 2),
      ...splitPadBar(CH.Dm7, CH.C),
      ...splitPadBar(CH.Bb, CH.Gm7),
      ...splitPadBar(CH.Dm7, CH.F),
      ...splitPadBar(CH.Gm7, CH.A)
    ],
    arp: bars(
      // A: Postcard jangle chords
      'A3? .   .   D4? .   .   .   .   G3? .   .   C4? .   .   .   .',
      'F3? .   .   D4? .   .   .   .   E3? .   .   A3? .   .   .   .',
      'A3? .   .   F4? .   .   .   .   G3? .   .   E4? .   .   .   .',
      'F3? .   .   A#3? .  .   .   .   E3? .   .   C#4? .  .   .   .',
      // A2: Sparse clav groove
      '.   .   F4? .   .   .   .   .   .   .   D4? .   .   .   .   .',
      '.   .   E4? .   .   .   .   .   .   .   C#4? .  .   .   .   .',
      '.   .   F4? .   .   .   .   .   .   .   G4? .   .   .   .   .',
      '.   .   D4? .   .   .   .   .   .   .   E4? .   .   .   .   .',
      // B: Steady fuzz-pop pulse
      '.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .',
      '.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .',
      'D4? .   .   F4? .   .   .   .   E4? .   .   G4? .   .   .   .',
      'F4? .   .   A4? .   .   .   .   E4? .   .   A3? .   .   .   .',
      // C: Clean shimmer under organ/guitar
      'F4? .   .   A3? .   .   .   .   E4? .   .   G3? .   .   .   .',
      'D4? .   .   F3? .   .   .   .   D4? .   .   G3? .   .   .   .',
      'F4? .   .   A3? .   .   .   .   C4? .   .   A3? .   .   .   .',
      'D4? .   .   G3? .   .   .   .   E4? .   .   .   .   .   .   .'
    ),
    counter: bars(
      ...Array(4).fill('.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .'),
      '.   .   .   .   .   .   .   .   .   .   .   .   A#3 -   D4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   C#4 -   E4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   A#3 -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   C#4 -   E4  -',
      // B: Warm brass/guitar reinforcement
      '.   .   .   .   .   .   .   .   .   .   .   .   F4  -   A4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   G4  -   B3  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   C#4 -   A3  -',
      // C: Twin guitar answers
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   A#3 -',
      '.   .   .   .   .   .   .   .   .   .   .   .   A4  -   F4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   C#4 -   .   .'
    ),
    drums:
      'K..hS..hK..KS..h' +
      'K..hS..hK..KS.t.' +
      'K..hS..hK..KS..h' +
      'K..hS..hK.K.fTt.' +
      'K..hS..hK..hS..h' +
      'K..hS..hK..hS.s.' +
      'K..hS..hK..hS..h' +
      'K..hS..hK.K.fTt.' +
      // B: Iconic JAMC "Just Like Honey" boom-boom-bap!
      'K..KS...K.K.S...' +
      'K..KS...K.K.S...' +
      'K..KS...K.K.S...' +
      'K..KS...K.K.fTt.' +
      'K..hS..hK..KS..h' +
      'K..hS..hK..KS.t.' +
      'K..hS..hK..KS..h' +
      'K..KS...f.T.t...',
    perc:
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      'C...P.......P...' +
      '....P.......P...' +
      '....P.......P...' +
      '....P.......P...' +
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R...........'
  },

  // =========================================================================
  // 5. BERLIN STREET - "Kotti Midnight Funk" (16 bars, 124 BPM, E Minor)
  // Pet Shop Boys x TWRP: Cool Euro-disco Juno bass, warm pads & sax/talkbox!
  // =========================================================================
  berlin_street: {
    bpm: 124,
    loop: true,
    bassStyle: 'electro_funk',
    leadStyle: 'synth',
    chordStyle: 'strings',
    arpStyle: 'pluck',
    counterStyle: 'talkbox_lead',
    sections: {
      A:  { bassStyle: 'electro_funk', leadStyle: 'synth',        chordStyle: 'strings',   arpStyle: 'pluck',            counterStyle: 'clean_guitar', snareStyle: 'gated80s' },
      A2: { bassStyle: 'funk_bass',    leadStyle: 'talkbox_lead', chordStyle: 'rhodes_ep', arpStyle: 'funk_clav',        counterStyle: 'sax_solo',     snareStyle: 'gated80s' },
      B:  { bassStyle: 'electro_funk', leadStyle: 'sax_solo',     chordStyle: 'strings',   arpStyle: 'piano_comp',       counterStyle: 'talkbox_lead', snareStyle: 'gated80s' },
      C:  { bassStyle: 'funk_bass',    leadStyle: 'sax_solo',     chordStyle: 'rhodes_ep', arpStyle: 'clean_guitar_arp', counterStyle: 'talkbox_lead', snareStyle: 'live' }
    },
    kickStyle: 'punch',
    snareStyle: 'gated80s',
    swing: 0.04,
    sidechainDepth: 0.24,
    reverbMix: 0.34,
    delayMix: 0.26,
    sectionFilter: [
      0.86, 0.90, 0.92, 0.95,
      0.94, 0.97, 1.00, 1.02,
      1.00, 1.04, 1.06, 1.06,
      0.96, 1.00, 1.02, 1.00
    ],
    bassVol: 0.30,
    leadVol: 0.155,
    chordVol: 0.078,
    arpVol: 0.046,
    counterVol: 0.095,
    bass: bars(
      // A: Cool nocturnal PSB Euro-disco Juno octave pocket (Em -> C -> Am -> B)
      'E2! -   E3  .   B2  -   G2  .   C2! -   C3  .   G2  -   E2  .',
      'A1! -   A2  .   E2  -   G2  .   B1! -   B2  .   F#2 -   D#2 .',
      'E2! -   E3  .   B2  -   G2  .   C2! -   C3  .   G2  -   E2  .',
      'D2! -   D3  .   A2  -   F#2 .   B1! -   B2  .   F#2 -   B1  .',
      // A2: TWRP midnight slap-funk groove (Em7 -> A -> C -> B)
      'E2! -   .   E3  .   D3  B2  .   A1! -   .   A2  .   G2  E2  .',
      'C2! -   .   C3  .   G2  E2  .   B1! -   .   B2  .   A2  F#2 .',
      'E2! -   .   E3  .   D3  B2  .   A1! -   .   A2  .   G2  E2  .',
      'C2! -   G2  E2  .   D2  .   .   B1! -   .   F#2 .   B1  .   .',
      // B: Lush Euro-disco chorus (Em -> G -> D -> C -> Em -> G -> Am -> B)
      'E2! -   E3  .   B2  -   G2  .   G1! -   G2  .   D2  -   B1  .',
      'D2! -   D3  .   A2  -   F#2 .   C2! -   C3  .   G2  -   E2  .',
      'E2! -   E3  .   B2  -   G2  .   G1! -   G2  .   D2  -   B1  .',
      'A1! -   A2  .   E2  -   G2  .   B1! -   B2  .   F#2 -   D#2 .',
      // C: Smooth Berlin midnight sax & talkbox jam
      'C2! -   .   G2  .   E2  G2  .   D2! -   .   A2  .   F#2 D2  .',
      'E2! -   .   B2  .   G2  E2  .   A1! -   .   E2  .   G2  E2  .',
      'C2! -   .   G2  .   E2  C2  .   A1! -   .   E2  .   G2  E2  .',
      'B1! -   .   F#2 .   A2  F#2 .   B1! -   -   -   .   .   .   .'
    ),
    lead: bars(
      // A: Sleek nocturnal Pet Shop Boys synth hook (E3-B4)
      'E4! -   -   -   G4  F#4 .   .   E4  -   G4  -   .   .   .   .',
      'A4! -   -   -   G4  E4  .   .   F#4 -   -   -   .   .   .   .',
      'E4! -   -   -   G4  B4  .   .   G4  -   E4  -   .   .   .   .',
      'F#4 -   -   -   A4  F#4 .   .   F#4 -   -   -   .   .   .   .',
      // A2: Funky TWRP talkbox call
      'B3^ E4  G4! -   -   -   .   .   E4  -   A4  -   .   .   .   .',
      'G4! -   -   -   E4  G4  .   .   F#4 -   -   -   .   .   .   .',
      'B3^ E4  G4! -   -   -   .   .   A4! -   E4  -   .   .   .   .',
      'G4  -   -   -   E4  -   D4  -   F#4v -  .   .   .   .   .   .',
      // B: Warm sax chorus soaring cleanly (G4-D5!)
      'G4! -   -   -   B4  G4  .   .   B4! -   D5  -   .   .   .   .',
      'A4! -   -   -   F#4 D4  .   .   G4  -   -   -   .   .   .   .',
      'G4! -   -   -   B4  E5! .   .   D5  -   B4  -   .   .   .   .',
      'C5! -   -   -   A4  G4  .   .   F#4 -   -   -   .   .   .   .',
      // C: Soulful nocturnal sax solo
      'G4^ -   -   -   E4  G4  .   .   A4  -   F#4 -   .   .   .   .',
      'B4^ -   -   -   G4  E4  .   .   G4  -   -   -   .   .   .   .',
      'E4^ -   -   -   G4  C5  .   .   A4  -   G4  -   .   .   .   .',
      'F#4! -   -   -   A4  F#4 .   .   D#4v -   -   -   .   .   .   .'
    ),
    chord: [
      ...splitPadBar(CH.Em7, CH.C),
      ...splitPadBar(CH.Am7, CH.B),
      ...splitPadBar(CH.Em7, CH.C),
      ...splitPadBar(CH.D, CH.B),
      ...splitChordBar(CH.Em7, [0, 6], CH.A7, [8, 14], 1),
      ...splitChordBar(CH.C, [0, 6], CH.B7, [8, 14], 1),
      ...splitChordBar(CH.Em7, [0, 6], CH.A7, [8, 14], 1),
      ...splitChordBar(CH.C, [0, 4], CH.B7, [8, 12], 2),
      ...splitPadBar(CH.Em7, CH.G),
      ...splitPadBar(CH.D, CH.C),
      ...splitPadBar(CH.Em7, CH.G),
      ...splitPadBar(CH.Am7, CH.B),
      ...splitPadBar(CH.C, CH.D),
      ...splitPadBar(CH.Em7, CH.Am7),
      ...splitPadBar(CH.C, CH.Am7),
      ...padBar(CH.B7)
    ],
    arp: bars(
      // A: Cool Euro-disco pluck pulse
      'B3? .   .   E4? .   .   .   .   G3? .   .   C4? .   .   .   .',
      'E3? .   .   A3? .   .   .   .   F#3? .  .   B3? .   .   .   .',
      'B3? .   .   G4? .   .   .   .   G3? .   .   E4? .   .   .   .',
      'A3? .   .   D4? .   .   .   .   F#3? .  .   B3? .   .   .   .',
      // A2: Funk clav accents
      '.   .   G4? .   .   .   .   .   .   .   E4? .   .   .   .   .',
      '.   .   E4? .   .   .   .   .   .   .   D#4? .  .   .   .   .',
      '.   .   G4? .   .   .   .   .   .   .   C#4? .  .   .   .   .',
      '.   .   E4? .   .   .   .   .   .   .   F#4? .  .   .   .   .',
      // B: Warm piano comp
      'B3? .   .   E4? .   .   .   .   B3? .   .   D4? .   .   .   .',
      'A3? .   .   D4? .   .   .   .   G3? .   .   C4? .   .   .   .',
      'B3? .   .   E4? .   .   .   .   B3? .   .   G4? .   .   .   .',
      'A3? .   .   C4? .   .   .   .   B3? .   .   F#4? .  .   .   .',
      // C: Midnight clean guitar arps
      'E4? .   .   G3? .   .   .   .   F#4? .  .   A3? .   .   .   .',
      'G4? .   .   B3? .   .   .   .   G4? .   .   A3? .   .   .   .',
      'E4? .   .   G3? .   .   .   .   E4? .   .   A3? .   .   .   .',
      'F#4? .  .   B3? .   .   .   .   .   .   .   .   .   .   .   .'
    ),
    counter: bars(
      ...Array(4).fill('.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .'),
      // A2: Sax answering talkbox!
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   A4  -   F#4 -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D#4 -   F#4 -',
      // B: Talkbox answering sax!
      '.   .   .   .   .   .   .   .   .   .   .   .   B3^ -   D4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4^ -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D4^ -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D#4 -   B3  -',
      // C: Smooth talkbox responses
      '.   .   .   .   .   .   .   .   .   .   .   .   D4^ -   A4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4^ -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   C4^ -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   F#4 -   .   .'
    ),
    drums:
      'K..hS..hK..hS..h' +
      'K..hS..hK..hS.t.' +
      'K..hS..hK..hS..h' +
      'K..hS..hK.K.S.t.' +
      'K..hS..hK..KS..h' +
      'K..hS..hK..KS.s.' +
      'K..hS..hK..KS..h' +
      'K..hS..hK.K.fTt.' +
      'K..KS..hK..KS..h' +
      'K..KS..hK..KS.t.' +
      'K..KS..hK..KS..h' +
      'K..KS..hK.K.fTt.' +
      'K..hS..hK..hS..h' +
      'K..hS..hK..hS.s.' +
      'K..hS..hK..hS..h' +
      'K..hS..hK.K.S...',
    perc:
      'C...P.......P...' +
      '....P.......P...' +
      '....P.......P...' +
      '....P.......P...' +
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      'C...P.......P...' +
      '....P.......P...' +
      '....P.......P...' +
      '....P.......P...' +
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R...........'
  },

  // =========================================================================
  // 6. BERLIN CLUB - "Concrete Acid 140" (16 bars, 136 BPM, F# Minor)
  // The Prodigy: Sub-heavy UK big-beat breakbeat, warm filtered 303 & punk riffs!
  // =========================================================================
  berlin_club: {
    bpm: 136,
    loop: true,
    bassStyle: 'acid',
    leadStyle: 'synth',
    chordStyle: 'power_chords',
    arpStyle: 'acid_seq',
    counterStyle: 'lead_guitar',
    sections: {
      A:  { bassStyle: 'acid',             leadStyle: 'synth',       chordStyle: 'power_chords',  arpStyle: 'acid_seq',   counterStyle: 'synth',       snareStyle: 'breakbeat' },
      A2: { bassStyle: 'acid',             leadStyle: 'lead_guitar', chordStyle: 'rhythm_guitar', arpStyle: 'acid_seq',   counterStyle: 'synth',       snareStyle: 'breakbeat' },
      B:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar', chordStyle: 'rhythm_guitar', arpStyle: 'brass_riff', counterStyle: 'lead_guitar', snareStyle: 'breakbeat' },
      C:  { bassStyle: 'sub_reese',        leadStyle: 'lead_guitar', chordStyle: 'pad',           arpStyle: 'acid_seq',   counterStyle: 'synth',       snareStyle: 'breakbeat' }
    },
    kickStyle: 'techno',
    snareStyle: 'breakbeat',
    swing: 0,
    sidechainDepth: 0.28,
    reverbMix: 0.24,
    delayMix: 0.22,
    sectionFilter: [
      0.84, 0.88, 0.92, 0.96,
      0.94, 0.98, 1.00, 1.02,
      1.02, 1.05, 1.08, 1.06,
      0.86, 0.92, 0.98, 1.04
    ],
    bassVol: 0.31,
    leadVol: 0.155,
    chordVol: 0.076,
    arpVol: 0.048,
    counterVol: 0.09,
    bass: bars(
      // A: Warm resonant 303 acid pocket (F#m -> E -> D -> C#m)
      'F#1! -  F#2 .   C#2 -   A1  .   E1! -   E2  .   B1  -   E1  .',
      'D2! -   A2  .   F#2 -   D2  .   C#2! -  G#2 .   E2  -   C#2 .',
      'F#1! -  F#2 .   C#2 -   E2  .   E1! -   E2  .   B1  -   G#1 .',
      'D2! -   A2  .   F#2 -   D2  .   C#2! -  -   -   G#2 -   C#2 .',
      // A2: Acid bass lift with octave slides
      'F#1! -  F#2~ .  A2  -   F#2 .   E1! -   E2~ .   B2  -   E2  .',
      'D2! -   A2~ .   F#2 -   D2  .   C#2! -  G#2 .   B2  -   G#2 .',
      'F#1! -  F#2~ .  C#2 -   E2  .   A1! -   E2  .   A2  -   E2  .',
      'D2! -   A2  .   E2  -   B2  .   F#1! -  .   C#2 .   F#1 .   .',
      // B: Prodigy punk-rave slamming bass! (F#m -> A -> B -> D -> F#m -> E -> D -> C#m)
      'F#1! -  F#2 .   C#2 -   F#1 .   A1! -   A2  .   E2  -   A1  .',
      'B1! -   B2  .   F#2 -   B1  .   D2! -   A2  .   F#2 -   D2  .',
      'F#1! -  F#2 .   C#2 -   F#1 .   E1! -   E2  .   B1  -   E1  .',
      'D2! -   A2  .   F#2 -   D2  .   C#2! -  G#2 .   E2  -   C#2 .',
      // C: Sub-heavy half-time breakdown -> club surge!
      'F#1! -  -   -   .   .   C#2 -   E1! -   -   -   .   .   B1  -',
      'D2! -   -   -   .   .   A2  -   C#2! -  -   -   .   .   G#2 -',
      'F#1! -  F#2 .   E2  -   C#2 .   A1! -   E2  .   A2  -   E2  .',
      'D2! -   A2  .   E2  -   B2  .   F#1! -  -   -   .   .   .   .'
    ),
    lead: bars(
      // A: Dark hypnotic low-mid rave riff (F#3-C#5!)
      'F#3! A3  C#4! -   -   -   .   .   B3  -   G#3 -   .   .   .   .',
      'A3! -   -   -   F#3 D3  .   .   G#3 -   -   -   .   .   .   .',
      'F#3! A3  C#4! -   -   -   .   .   E4! -   B3  -   .   .   .   .',
      'A3! -   -   -   F#3 A3  .   .   G#3 -   -   -   .   .   .   .',
      // A2: Punk guitar enters in warm mid register
      'F#4! -   -   -   E4  C#4 .   .   E4  -   B3  -   .   .   .   .',
      'D4! -   -   -   A3  F#3 .   .   G#3 -   B3  -   .   .   .   .',
      'F#4! -   -   -   E4  C#4 .   .   A4! -   E4  -   .   .   .   .',
      'F#4! -  -   -   E4  -   B3  -   C#4v -  .   .   .   .   .   .',
      // B: Massive Prodigy punk power riff!
      'F#4! -   -   -   A4  F#4 .   .   A4! -   E4  -   .   .   .   .',
      'B4! -   -   -   F#4 D4  .   .   A4  -   F#4 -   .   .   .   .',
      'C#5! -   -   -   A4  F#4 .   .   B4! -   G#4 -   .   .   .   .',
      'A4! -   -   -   F#4 D4  .   .   G#4 -   -   -   .   .   .   .',
      // C: Sub-heavy rave breakdown -> climbing riff
      'F#4^ -   -   -   C#4 -   .   .   E4! -   -   -   B3  -   .   .',
      'D4^ -   -   -   A3  -   .   .   G#4 -   -   -   E4  -   .   .',
      'F#4! A4  C#5! -   -   -   .   .   A4  -   E4  -   .   .   .   .',
      'A4! -   -   -   B4  G#4 .   .   F#4v -   -   -   .   .   .   .'
    ),
    chord: [
      ...splitChordBar(CH.Fsm5, [0, 6], CH.E5, [8, 14], 1),
      ...splitChordBar(CH.D5, [0, 6], CH.Cs5, [8, 14], 1),
      ...splitChordBar(CH.Fsm5, [0, 6], CH.E5, [8, 14], 1),
      ...splitChordBar(CH.D5, [0, 6], CH.Cs5, [8, 12], 2),
      ...splitChordBar(CH.Fsm5, [0, 6], CH.E5, [8, 14], 1),
      ...splitChordBar(CH.D5, [0, 6], CH.Cs5, [8, 14], 1),
      ...splitChordBar(CH.Fsm5, [0, 6], CH.A5, [8, 14], 1),
      ...splitChordBar(CH.D5, [0, 4], CH.E5, [8, 12], 2),
      ...splitChordBar(CH.Fsm5, [0, 6], CH.A5, [8, 14], 1),
      ...splitChordBar(CH.B5, [0, 6], CH.D5, [8, 14], 1),
      ...splitChordBar(CH.Fsm5, [0, 6], CH.E5, [8, 14], 1),
      ...splitChordBar(CH.D5, [0, 6], CH.Cs5, [8, 12], 2),
      ...splitPadBar(CH.Fsm, CH.E),
      ...splitPadBar(CH.D, CH.Csm),
      ...splitPadBar(CH.Fsm, CH.A),
      ...splitPadBar(CH.D, CH.E)
    ],
    arp: bars(
      // A: Sparse warm 303 sub-bubbles
      'F#3? .  .   C#4? .  .   .   .   E3? .   .   B3? .   .   .   .',
      'D3? .   .   A3? .   .   .   .   C#3? .  .   G#3? .  .   .   .',
      'F#3? .  .   A3? .   .   .   .   E3? .   .   B3? .   .   .   .',
      'D3? .   .   A3? .   .   .   .   C#3? .  .   E3? .   .   .   .',
      // A2: Acid pulse
      'F#3? .  C#4? .  .   .   .   .   E3? .   B3? .   .   .   .   .',
      'D3? .   A3? .   .   .   .   .   C#3? .  G#3? .  .   .   .   .',
      'F#3? .  C#4? .  .   .   .   .   A3? .   E4? .   .   .   .   .',
      'D3? .   F#3? .  E3? .   .   .   F#3? .  .   .   .   .   .   .',
      // B: Sparse heavy stabs
      '.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .',
      '.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .',
      'F#3? .  .   .   .   .   .   .   E3? .   .   .   .   .   .   .',
      'D3? .   .   .   .   .   .   .   C#3? .  .   .   .   .   .   .',
      // C: Warm rising acid sequence
      'F#3? .  .   A3? .   .   .   .   E3? .   .   B3? .   .   .   .',
      'D3? .   .   A3? .   .   .   .   C#3? .  .   G#3? .  .   .   .',
      'F#3? .  .   C#4? .  .   .   .   A3? .   .   E4? .   .   .   .',
      'D3? .   .   A3? .   E3? .   .   B3? .   .   .   .   .   .   .'
    ),
    counter: bars(
      ...Array(8).fill('.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .'),
      // B: Punk guitar answer hits
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   A4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   A4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   G#4 -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   C#4 -',
      // C: Dark synth swells
      '.   .   .   .   .   .   .   .   .   .   .   .   G#3 -   B3  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   C#4 -',
      '.   .   .   .   .   .   .   .   .   .   .   .   C#4 -   E4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .'
    ),
    drums:
      // UK Big-Beat breakbeat groove (punchy, NOT overcrowded!)
      'K..hS..sK.K.S..h' +
      'K..hS..sK.K.S.t.' +
      'K..hS..sK.K.S..h' +
      'K..hS..sK.K.fTt.' +
      'K.K.S..sK.K.S..h' +
      'K.K.S..sK.K.S.t.' +
      'K.K.S..sK.K.S..h' +
      'K.K.S..sK.K.fTt.' +
      'K.K.S.s.K.K.S.s.' +
      'K.K.S.s.K.K.S.t.' +
      'K.K.S.s.K.K.S.s.' +
      'K.K.S.s.K.K.fTt.' +
      // C: Half-time drop -> breakbeat surge
      'K.......S...K...' +
      'K.......S...K.t.' +
      'K.K.S..sK.K.S..h' +
      'K.K.S..sf.T.t...',
    perc:
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      'C...H.......H...' +
      '....H.......H...' +
      '....H.......H...' +
      '....H.......H...' +
      'C...P.......P...' +
      '....P.......P...' +
      '....P.......P...' +
      '....P.......P...' +
      'C...............' +
      '................' +
      '....R.......R...' +
      '....R...........'
  },

  // =========================================================================
  // 7. CORVID SANCTUARY - "Parliament of Ravens" (16 bars, 98 BPM, A Minor)
  // Poets of the Fall - TOTAL RESCUE! Baritone cello/clean guitar (A3-C5) -> Alt-Rock Swell!
  // =========================================================================
  corvid_sanctuary: {
    bpm: 98,
    loop: true,
    bassStyle: 'sub_reese',
    leadStyle: 'clean_guitar',
    chordStyle: 'rhodes_ep',
    arpStyle: 'clean_guitar_arp',
    counterStyle: 'choir_lead',
    sections: {
      A:  { bassStyle: 'sub_reese',        leadStyle: 'clean_guitar', chordStyle: 'rhodes_ep',     arpStyle: 'clean_guitar_arp', counterStyle: 'clean_guitar', snareStyle: 'live' },
      A2: { bassStyle: 'picked_rock_bass', leadStyle: 'clean_guitar', chordStyle: 'strings',       arpStyle: 'piano_comp',       counterStyle: 'sax_solo',     snareStyle: 'live' },
      B:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'rhythm_guitar', arpStyle: 'clean_guitar_arp', counterStyle: 'choir_lead',   snareStyle: 'live' },
      C:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'strings',       arpStyle: 'piano_comp',       counterStyle: 'clean_guitar', snareStyle: 'live' }
    },
    kickStyle: 'soft',
    snareStyle: 'live',
    swing: 0,
    sidechainDepth: 0.14,
    reverbMix: 0.42,
    delayMix: 0.30,
    sectionFilter: [
      0.78, 0.82, 0.86, 0.88,
      0.88, 0.92, 0.94, 0.96,
      0.98, 1.02, 1.04, 1.04,
      0.94, 0.98, 1.00, 0.94
    ],
    bassVol: 0.28,
    leadVol: 0.165,
    chordVol: 0.080,
    arpVol: 0.052,
    counterVol: 0.088,
    bass: bars(
      // A: Intimate sustained bass drone (Am -> F -> C -> G)
      'A1  -   -   -   .   .   E2? -   F1  -   -   -   .   .   C2? -',
      'C2  -   -   -   .   .   G2? -   G1  -   -   -   .   .   D2? -',
      'A1  -   -   -   .   .   E2? -   F1  -   -   -   .   .   C2? -',
      'D2  -   -   -   .   .   A2? -   E1  -   -   -   .   .   B1? -',
      // A2: Warm emotional pulse enters (Am -> Dm -> G -> C -> F -> Dm -> E7)
      'A1! -   E2  -   A2  -   E2  .   D2! -   A2  -   F2  -   D2  .',
      'G1! -   D2  -   G2  -   D2  .   C2! -   G2  -   E2  -   C2  .',
      'F1! -   C2  -   A2  -   F2  .   D2! -   A2  -   F2  -   D2  .',
      'E1! -   B1  -   E2  -   B1  .   E1! -   -   -   G#1 -   B1  .',
      // B: Cathartic Poets of the Fall alt-rock chorus! (F -> G -> Am -> C -> F -> G -> Am -> E7)
      'F1! -   C2  .   F2  -   C2  .   G1! -   D2  .   G2  -   D2  .',
      'A1! -   E2  .   A2  -   E2  .   C2! -   G2  .   E2  -   C2  .',
      'F1! -   C2  .   F2  -   C2  .   G1! -   D2  .   G2  -   D2  .',
      'A1! -   E2  .   A2  -   G2  .   E1! -   B1  .   G#1 -   E1  .',
      // C: Singing soulful blues-rock guitar solo (Dm -> Am -> F -> E7 -> Dm -> Am -> G -> E7)
      'D2! -   A2  -   F2  -   D2  .   A1! -   E2  -   A2  -   E2  .',
      'F1! -   C2  -   A2  -   F2  .   E1! -   B1  -   G#1 -   E1  .',
      'D2! -   A2  -   F2  -   D2  .   A1! -   E2  -   G2  -   E2  .',
      'G1! -   D2  -   B1  -   G1  .   E1! -   -   -   .   .   .   .'
    ),
    lead: bars(
      // A: Intimate Marko Saaresto baritone register (A3-G4!! Zero screech!)
      'A3  -   -   -   C4  E4  .   .   F4  -   -   -   .   .   .   .',
      'E4  -   -   -   C4  G3  .   .   B3  -   -   -   .   .   .   .',
      'A3  C4  E4  -   -   -   .   .   F4  -   C4  -   .   .   .   .',
      'D4  -   -   -   F4  A4  .   .   E4  -   -   -   .   .   .   .',
      // A2: Velvety emotional verse lift (A3-A4)
      'E4  -   -   -   G4  E4  .   .   F4  -   D4  -   .   .   .   .',
      'D4  -   -   -   G4  B3  .   .   E4  -   C4  -   .   .   .   .',
      'C4  -   -   -   F4  A4  .   .   F4  -   D4  -   .   .   .   .',
      'E4  -   -   -   G#4 B4  .   .   E4  -   -   -   .   .   .   .',
      // B: Cathartic Poets of the Fall chorus (A3-C5 max, deeply singing!)
      'A4! -   -   -   F4  C4  .   .   G4! -   -   -   .   .   .   .',
      'A4! -   -   -   E4  C4  .   .   G4  -   E4  -   .   .   .   .',
      'A4! -   -   -   C5! A4  .   .   B4! -   G4  -   .   .   .   .',
      'A4! -   -   -   G4  E4  .   .   E4! -   -   -   .   .   .   .',
      // C: Soulful warm blues-rock guitar solo (deep expressive phrasing!)
      'D4^ -   -   -   F4  A4  .   .   E4! -   -   -   .   .   .   .',
      'C4^ -   -   -   F4  A4  .   .   G#4 -   E4  -   .   .   .   .',
      'F4^ -   -   -   A4  D4  .   .   E4! -   G4  -   .   .   .   .',
      'G4! -   -   -   D4  B3  .   .   E4v -   -   -   .   .   .   .'
    ),
    chord: [
      ...splitPadBar(CH.Am, CH.F),
      ...splitPadBar(CH.C, CH.G),
      ...splitPadBar(CH.Am, CH.F),
      ...splitPadBar(CH.Dm, CH.E),
      ...splitPadBar(CH.Am7, CH.Dm7),
      ...splitPadBar(CH.G, CH.C),
      ...splitPadBar(CH.F, CH.Dm7),
      ...padBar(CH.E7),
      ...splitChordBar(CH.F, [0, 6], CH.G, [8, 14], 1),
      ...splitChordBar(CH.Am, [0, 6], CH.C, [8, 14], 1),
      ...splitChordBar(CH.F, [0, 6], CH.G, [8, 14], 1),
      ...splitChordBar(CH.Am, [0, 6], CH.E7, [8, 12], 2),
      ...splitPadBar(CH.Dm, CH.Am),
      ...splitPadBar(CH.F, CH.E),
      ...splitPadBar(CH.Dm, CH.Am7),
      ...splitPadBar(CH.G, CH.E7)
    ],
    arp: bars(
      // A: Warm acoustic/clean-chorus guitar arpeggios
      'E3? .   A3? .   C4? .   .   .   C3? .   F3? .   A3? .   .   .',
      'G3? .   C4? .   E4? .   .   .   D3? .   G3? .   B3? .   .   .',
      'E3? .   A3? .   C4? .   .   .   C3? .   F3? .   A3? .   .   .',
      'A3? .   D4? .   F4? .   .   .   B3? .   E4? .   G#3? .  .   .',
      // A2: Intimate piano pulse
      'E3? .   .   A3? .   .   .   .   F3? .   .   A3? .   .   .   .',
      'D3? .   .   G3? .   .   .   .   E3? .   .   G3? .   .   .   .',
      'C3? .   .   F3? .   .   .   .   D3? .   .   A3? .   .   .   .',
      'E3? .   .   G#3? .  .   .   .   B3? .   .   .   .   .   .   .',
      // B: Shimmering chorus arpeggio
      'F3? .   .   C4? .   .   .   .   G3? .   .   D4? .   .   .   .',
      'A3? .   .   E4? .   .   .   .   G3? .   .   C4? .   .   .   .',
      'F3? .   .   C4? .   .   .   .   G3? .   .   D4? .   .   .   .',
      'A3? .   .   E4? .   .   .   .   G#3? .  .   B3? .   .   .   .',
      // C: Piano comp under singing solo
      'A3? .   .   F3? .   .   .   .   E3? .   .   A3? .   .   .   .',
      'C4? .   .   A3? .   .   .   .   B3? .   .   G#3? .  .   .   .',
      'A3? .   .   D4? .   .   .   .   E3? .   .   G3? .   .   .   .',
      'D3? .   .   B3? .   .   .   .   G#3? .  .   .   .   .   .   .'
    ),
    counter: bars(
      ...Array(4).fill('.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .'),
      '.   .   .   .   .   .   .   .   .   .   .   .   A3  -   F3  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   G3  -   E3  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   A3  -   D4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   B3  -   G#3 -',
      // B: Lush choir/string harmony swells
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   B3  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   G#4 -   B4  -',
      // C: Intimate clean guitar answers
      '.   .   .   .   .   .   .   .   .   .   .   .   C4  -   A3  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   B3  -   E4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   C4  -   A3  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   B3  -   .   .'
    ),
    drums:
      'K.......x.......' +
      'K.......x.......' +
      'K.......x...k...' +
      'K.......x...t...' +
      'K...x...K...x...' +
      'K...x...K...x.t.' +
      'K...x...K..Kx...' +
      'K...S...K.K.S.t.' +
      'K..KS...K.K.S...' +
      'K..KS...K.K.S.t.' +
      'K..KS...K.K.S...' +
      'K..KS...K.K.fTt.' +
      'K...S...K..KS...' +
      'K...S...K..KS.t.' +
      'K...S...K..KS...' +
      'K...S...K...t...',
    perc:
      '....R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '................'
  },

  // =========================================================================
  // 8. BAKI ARENA - "Underground Fight Dome" (16 bars, 138 BPM, E Minor)
  // The Prodigy x Metal Slug: Big-beat breakbeat rock & punchy war brass!
  // =========================================================================
  baki_arena: {
    bpm: 138,
    loop: true,
    bassStyle: 'picked_rock_bass',
    leadStyle: 'horn_section',
    chordStyle: 'power_chords',
    arpStyle: 'brass_riff',
    counterStyle: 'lead_guitar',
    sections: {
      A:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'power_chords',  arpStyle: 'brass_riff', counterStyle: 'horn_section', snareStyle: 'breakbeat' },
      A2: { bassStyle: 'rock',             leadStyle: 'horn_section', chordStyle: 'rhythm_guitar', arpStyle: 'brass_riff', counterStyle: 'lead_guitar',  snareStyle: 'breakbeat' },
      B:  { bassStyle: 'picked_rock_bass', leadStyle: 'horn_section', chordStyle: 'rhythm_guitar', arpStyle: 'piano_comp', counterStyle: 'lead_guitar',  snareStyle: 'live' },
      C:  { bassStyle: 'acid',             leadStyle: 'lead_guitar',  chordStyle: 'hammond_organ', arpStyle: 'brass_riff', counterStyle: 'horn_section', snareStyle: 'breakbeat' }
    },
    kickStyle: 'rock',
    snareStyle: 'breakbeat',
    swing: 0,
    sidechainDepth: 0.22,
    reverbMix: 0.26,
    delayMix: 0.18,
    sectionFilter: [
      0.88, 0.92, 0.94, 0.98,
      0.96, 1.00, 1.02, 1.04,
      1.02, 1.05, 1.08, 1.06,
      0.98, 1.02, 1.05, 1.04
    ],
    bassVol: 0.30,
    leadVol: 0.16,
    chordVol: 0.078,
    arpVol: 0.046,
    counterVol: 0.092,
    bass: bars(
      // A: Tight arena rock pocket (Em -> G -> A -> B)
      'E2! -   B2  .   G2  -   E2  .   G1! -   D2  .   B1  -   G1  .',
      'A1! -   E2  .   G2  -   E2  .   B1! -   F#2 .   A2  -   F#2 .',
      'E2! -   B2  .   G2  -   E2  .   C2! -   G2  .   E2  -   C2  .',
      'D2! -   A2  .   F#2 -   D2  .   B1! -   -   -   F#2 -   B1  .',
      // A2: Heavy drive
      'E2! -   E2  .   B2  -   G2  .   D2! -   D2  .   A2  -   F#2 .',
      'C2! -   C2  .   G2  -   E2  .   B1! -   F#2 .   A2  -   F#2 .',
      'E2! -   E2  .   B2  -   G2  .   G1! -   G1  .   D2  -   B1  .',
      'A1! -   E2  .   C2  -   G2  .   B1! -   .   F#2 .   B1  .   .',
      // B: War brass arena chorus (Em -> C -> D -> Em -> G -> D -> C -> B)
      'E2! -   B2  .   E3  -   B2  .   C2! -   G2  .   C3  -   G2  .',
      'D2! -   A2  .   D3  -   A2  .   E2! -   B2  .   G2  -   E2  .',
      'G1! -   D2  .   G2  -   D2  .   D2! -   A2  .   F#2 -   D2  .',
      'C2! -   G2  .   E2  -   C2  .   B1! -   F#2 .   D#2 -   B1  .',
      // C: Gritty solo duel
      'E2! -   B2  .   G2  -   A2  .   D2! -   A2  .   F#2 -   D2  .',
      'C2! -   G2  .   E2  -   G2  .   B1! -   F#2 .   A2  -   F#2 .',
      'A1! -   E2  .   G2  -   E2  .   C2! -   G2  .   E2  -   C2  .',
      'D2! -   A2  .   F#2 -   D2  .   B1! -   -   -   .   .   .   .'
    ),
    lead: bars(
      // A: Muscular mid-register arena riff (E3-B4)
      'E4! -   -   -   G4  E4  .   .   G4  -   D4  -   .   .   .   .',
      'A4! -   -   -   G4  E4  .   .   F#4 -   -   -   .   .   .   .',
      'E4! -   -   -   G4  B4  .   .   G4  -   E4  -   .   .   .   .',
      'A4! -   -   -   F#4 D4  .   .   F#4v -   -   -   .   .   .   .',
      // A2: Punchy Metal Slug war brass!
      'B4! -   -   -   G4  E4  .   .   A4! -   F#4 -   .   .   .   .',
      'G4! -   -   -   E4  C4  .   .   F#4 -   -   -   .   .   .   .',
      'B4! -   -   -   G4  E4  .   .   D5! -   B4  -   .   .   .   .',
      'C5! -   -   -   A4  -   G4  -   F#4v -  .   .   .   .   .   .',
      // B: Heroic combat brass chorus (E4-E5 peak, G4 median!)
      'E4! G4  B4! -   -   -   .   .   G4  -   E4  -   .   .   .   .',
      'F#4! -   -   -   A4  D4  .   .   E4! -   -   -   .   .   .   .',
      'G4! -   -   -   B4  D5! .   .   A4  -   F#4 -   .   .   .   .',
      'G4! -   -   -   E4  C4  .   .   B4! -   -   -   .   .   .   .',
      // C: Fierce guitar solo duel
      'E4^ -   -   -   G4  B4  .   .   A4! -   F#4 -   .   .   .   .',
      'G4^ -   -   -   E4  G4  .   .   F#4 -   -   -   .   .   .   .',
      'A4^ -   -   -   G4  E4  .   .   G4! -   C5  -   .   .   .   .',
      'A4! -   -   -   F#4 D4  .   .   B4v -   -   -   .   .   .   .'
    ),
    chord: [
      ...splitChordBar(CH.Em5, [0, 6], CH.G5, [8, 14], 1),
      ...splitChordBar(CH.A5, [0, 6], CH.B5, [8, 14], 1),
      ...splitChordBar(CH.Em5, [0, 6], CH.C5, [8, 14], 1),
      ...splitChordBar(CH.D5, [0, 6], CH.B5, [8, 12], 2),
      ...splitChordBar(CH.Em5, [0, 6], CH.D5, [8, 14], 1),
      ...splitChordBar(CH.C5, [0, 6], CH.B5, [8, 14], 1),
      ...splitChordBar(CH.Em5, [0, 6], CH.G5, [8, 14], 1),
      ...splitChordBar(CH.Am, [0, 6], CH.B5, [8, 12], 2),
      ...splitChordBar(CH.Em5, [0, 6], CH.C5, [8, 14], 1),
      ...splitChordBar(CH.D5, [0, 6], CH.Em5, [8, 14], 1),
      ...splitChordBar(CH.G5, [0, 6], CH.D5, [8, 14], 1),
      ...splitChordBar(CH.C5, [0, 6], CH.B, [8, 12], 2),
      ...splitPadBar(CH.Em, CH.D),
      ...splitPadBar(CH.C, CH.B7),
      ...splitPadBar(CH.Am7, CH.C),
      ...splitPadBar(CH.D, CH.B)
    ],
    arp: bars(
      ...Array(4).fill('.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .'),
      'E4\' .   .   .   .   .   .   .   D4\' .   .   .   .   .   .   .',
      'C4\' .   .   .   .   .   .   .   B3\' .   .   .   .   .   .   .',
      'E4\' .   .   .   .   .   .   .   G4\' .   .   .   .   .   .   .',
      'A3\' .   .   .   .   .   .   .   B3\' .   .   .   .   .   .   .',
      'B3? .   .   E4? .   .   .   .   G3? .   .   C4? .   .   .   .',
      'A3? .   .   D4? .   .   .   .   B3? .   .   E4? .   .   .   .',
      'B3? .   .   D4? .   .   .   .   A3? .   .   D4? .   .   .   .',
      'G3? .   .   C4? .   .   .   .   F#3? .  .   B3? .   .   .   .',
      'E4\' .   .   .   .   .   .   .   F#4\' .  .   .   .   .   .   .',
      'E4\' .   .   .   .   .   .   .   D#4\' .  .   .   .   .   .   .',
      'E4\' .   .   .   .   .   .   .   G4\' .   .   .   .   .   .   .',
      'F#4\' .  .   .   .   .   .   .   .   .   .   .   .   .   .   .'
    ),
    counter: bars(
      ...Array(4).fill('.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .'),
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   A3  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   F#4 -   B3  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   B3  -   D4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   F#4 -   B3  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   C4  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   B3  -   E4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   A3  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   F#4 -   D#4 -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   A3  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   F#4 -   A4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   G4  -   E4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   F#4 -   .   .'
    ),
    drums:
      'K.K.S..sK.K.S..h' +
      'K.K.S..sK.K.S.t.' +
      'K.K.S..sK.K.S..h' +
      'K.K.S..sK.K.fTt.' +
      'K..KS.s.K.K.S..h' +
      'K..KS.s.K.K.S.t.' +
      'K..KS.s.K.K.S..h' +
      'K..KS.s.K.K.fTt.' +
      'K..KS...K.K.S...' +
      'K..KS...K.K.S.t.' +
      'K..KS...K.K.S...' +
      'K..KS...K.K.fTt.' +
      'K.K.S..sK.K.S..h' +
      'K.K.S..sK.K.S.t.' +
      'K.K.S..sK.K.S..h' +
      'K..KS...f.T.t...',
    perc:
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      'C...b.......b...' +
      '....b.......b...' +
      '....b.......b...' +
      '....b.......b...' +
      'C...w.......w...' +
      '....w.......w...' +
      '....w.......w...' +
      '....w.......w...' +
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '................'
  },

  // =========================================================================
  // 9. YUJIRO THE OGRE - "The Ogre Descends" (16 bars, 144 BPM, D Minor)
  // Old Gods of Asgard: Heavy Hammond organ & distorted guitar boss duel!
  // =========================================================================
  yujiro_ogre: {
    bpm: 144,
    loop: true,
    bassStyle: 'picked_rock_bass',
    leadStyle: 'lead_guitar',
    chordStyle: 'hammond_organ',
    arpStyle: 'brass_riff',
    counterStyle: 'horn_section',
    sections: {
      A:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'power_chords',  arpStyle: 'brass_riff', counterStyle: 'horn_section', snareStyle: 'live' },
      A2: { bassStyle: 'rock',             leadStyle: 'lead_guitar',  chordStyle: 'hammond_organ', arpStyle: 'brass_riff', counterStyle: 'horn_section', snareStyle: 'live' },
      B:  { bassStyle: 'picked_rock_bass', leadStyle: 'horn_section', chordStyle: 'rhythm_guitar', arpStyle: 'piano_comp', counterStyle: 'lead_guitar',  snareStyle: 'live' },
      C:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'hammond_organ', arpStyle: 'brass_riff', counterStyle: 'horn_section', snareStyle: 'breakbeat' }
    },
    kickStyle: 'rock',
    snareStyle: 'live',
    swing: 0,
    sidechainDepth: 0.20,
    reverbMix: 0.28,
    delayMix: 0.18,
    sectionFilter: [
      0.88, 0.92, 0.96, 1.00,
      0.96, 1.00, 1.04, 1.06,
      1.02, 1.06, 1.08, 1.06,
      0.96, 1.02, 1.06, 1.06
    ],
    bassVol: 0.31,
    leadVol: 0.16,
    chordVol: 0.080,
    arpVol: 0.044,
    counterVol: 0.095,
    bass: bars(
      // A: Menacing drop-D titan march (Dm -> Bb -> Gm -> A)
      'D2! -   A2  .   F2  -   D2  .   Bb1! -  F2  .   D2  -   Bb1 .',
      'G1! -   D2  .   A#1 -   G1  .   A1! -   E2  .   C#2 -   A1  .',
      'D2! -   A2  .   F2  -   D2  .   C2! -   G2  .   E2  -   C2  .',
      'Bb1! -  F2  .   D2  -   Bb1 .   A1! -   -   -   E2  -   A1  .',
      // A2: Hammond duel intensity
      'D2! -   D2  .   A2  -   F2  .   Eb2! -  A#2 .   G2  -   D#2 .',
      'D2! -   D2  .   A2  -   F2  .   A1! -   E2  .   G2  -   E2  .',
      'Bb1! -  F2  .   D2  -   Bb1 .   C2! -   G2  .   E2  -   C2  .',
      'G1! -   D2  .   A#1 -   G1  .   A1! -   .   E2  .   A1  .   .',
      // B: Ferocious Old Gods of Asgard chorus! (Dm -> C -> Bb -> A -> Gm -> Dm -> Bb -> A)
      'D2! -   A2  .   D3  -   A2  .   C2! -   G2  .   C3  -   G2  .',
      'Bb1! -  F2  .   Bb2 -   F2  .   A1! -   E2  .   A2  -   E2  .',
      'G1! -   D2  .   G2  -   D2  .   D2! -   A2  .   F2  -   D2  .',
      'Bb1! -  F2  .   D2  -   Bb1 .   A1! -   E2  .   C#2 -   A1  .',
      // C: Half-time stomp -> guitar vs organ duel!
      'D2! -   -   -   .   .   A2  -   Eb2! -  -   -   .   .   A#2 -',
      'Bb1! -  -   -   .   .   F2  -   A1! -   -   -   .   .   E2  -',
      'D2! -   A2  .   F2  -   D2  .   C2! -   G2  .   E2  -   C2  .',
      'Bb1! -  F2  .   G1  -   D2  .   A1! -   -   -   .   .   .   .'
    ),
    lead: bars(
      // A: Heavy drop-D metal riff (D3-A4!)
      'D4! -   -   -   F4  A4  .   .   F4  -   D4  -   .   .   .   .',
      'G4! -   -   -   A#4 G4  .   .   E4  -   -   -   .   .   .   .',
      'D4! -   -   -   F4  A4  .   .   G4  -   E4  -   .   .   .   .',
      'F4! -   -   -   D4  A#3 .   .   E4v -   -   -   .   .   .   .',
      // A2: Phrygian ogre menace
      'D4! F4  A4! -   -   -   .   .   G4  -   D#4 -   .   .   .   .',
      'F4! -   -   -   A4  D4  .   .   E4  -   -   -   .   .   .   .',
      'A#4! -   -   -   F4  D4  .   .   G4! -   E4  -   .   .   .   .',
      'G4! -   -   -   D4  -   A#3 -   E4v -   .   .   .   .   .   .',
      // B: Towering brass & guitar war chorus (D4-E5 max!)
      'D5! -   -   -   A4  F4  .   .   G4! -   E4  -   .   .   .   .',
      'F4! -   -   -   A#4 F4  .   .   A4  -   -   -   .   .   .   .',
      'A#4! -   -   -   G4  D4  .   .   A4! -   F4  -   .   .   .   .',
      'D5! -   -   -   A#4 F4  .   .   E5! -   -   -   .   .   .   .',
      // C: Half-time titan slam -> soaring guitar duel!
      'D4! -   -   -   A4  -   .   .   G4! -   -   -   D#4 -   .   .',
      'F4! -   -   -   D4  -   .   .   E4! -   -   -   A4  -   .   .',
      'A4^ -   -   -   D5  A4  .   .   C5! -   G4  -   .   .   .   .',
      'A#4! -   -   -   G4  D4  .   .   A4v -   -   -   .   .   .   .'
    ),
    chord: [
      ...splitChordBar(CH.Dm5, [0, 6], CH.Bb5, [8, 14], 1),
      ...splitChordBar(CH.Gm, [0, 6], CH.A5, [8, 14], 1),
      ...splitChordBar(CH.Dm5, [0, 6], CH.C5, [8, 14], 1),
      ...splitChordBar(CH.Bb5, [0, 6], CH.A5, [8, 12], 2),
      ...splitPadBar(CH.Dm, CH.Eb),
      ...splitPadBar(CH.Dm, CH.A),
      ...splitPadBar(CH.Bb, CH.C),
      ...splitPadBar(CH.Gm, CH.A),
      ...splitChordBar(CH.Dm5, [0, 6], CH.C5, [8, 14], 1),
      ...splitChordBar(CH.Bb5, [0, 6], CH.A5, [8, 14], 1),
      ...splitChordBar(CH.Gm, [0, 6], CH.Dm5, [8, 14], 1),
      ...splitChordBar(CH.Bb5, [0, 6], CH.A, [8, 12], 2),
      ...splitPadBar(CH.Dm, CH.Eb),
      ...splitPadBar(CH.Bb, CH.A),
      ...splitPadBar(CH.Dm, CH.C),
      ...splitPadBar(CH.Bb, CH.A)
    ],
    arp: bars(
      ...Array(8).fill('.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .'),
      'A3? .   .   D4? .   .   .   .   G3? .   .   C4? .   .   .   .',
      'F3? .   .   A#3? .  .   .   .   E3? .   .   A3? .   .   .   .',
      'G3? .   .   D4? .   .   .   .   F3? .   .   A3? .   .   .   .',
      'F3? .   .   D4? .   .   .   .   E3? .   .   A3? .   .   .   .',
      'D4\' .   .   .   .   .   .   .   D#4\' .  .   .   .   .   .   .',
      'D4\' .   .   .   .   .   .   .   C#4\' .  .   .   .   .   .   .',
      'D4\' .   .   .   .   .   .   .   E4\' .   .   .   .   .   .   .',
      'D4\' .   .   .   .   .   .   .   .   .   .   .   .   .   .   .'
    ),
    counter: bars(
      ...Array(4).fill('.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .'),
      '.   .   .   .   .   .   .   .   .   .   .   .   G4  -   A#4 -',
      '.   .   .   .   .   .   .   .   .   .   .   .   A4  -   E4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   G4  -   C5  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   C#4 -   E4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   C4  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   A4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   F4  -   D4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   C#4 -   A4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   A#4 -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   C#4 -',
      '.   .   .   .   .   .   .   .   .   .   .   .   G4  -   E4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   .   .'
    ),
    drums:
      'K..KS...K.T.S...' +
      'K..KS...K.T.S.t.' +
      'K..KS...K.T.S...' +
      'K..KS...K.K.fTt.' +
      'K..KS.s.K.K.S...' +
      'K..KS.s.K.K.S.t.' +
      'K..KS.s.K.K.S...' +
      'K..KS.s.K.K.fTt.' +
      'K.K.S...K.K.S...' +
      'K.K.S...K.K.S.t.' +
      'K.K.S...K.K.S...' +
      'K.K.S...K.K.fTt.' +
      'K.......S...t...' +
      'K.......S...Tt..' +
      'K.K.S.s.K.K.S.s.' +
      'K..KS...f.T.t...',
    perc:
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      'C...w.......w...' +
      '....w.......w...' +
      '....w.......w...' +
      '....w.......w...' +
      'C...w.......w...' +
      '....w.......w...' +
      '....w.......w...' +
      '....w.......w...' +
      'C...............' +
      '................' +
      '....R.......R...' +
      '................'
  },

  // =========================================================================
  // 10. FANTASY ZELDA - "Emerald Ruins Adventure" (16 bars, 126 BPM, G Major)
  // Live-band JRPG brass/harp/clean-guitar heroic adventure!
  // =========================================================================
  fantasy_zelda: {
    bpm: 126,
    loop: true,
    bassStyle: 'picked_rock_bass',
    leadStyle: 'clean_guitar',
    chordStyle: 'strings',
    arpStyle: 'harp',
    counterStyle: 'horn_section',
    sections: {
      A:  { bassStyle: 'picked_rock_bass', leadStyle: 'clean_guitar', chordStyle: 'strings',       arpStyle: 'harp',       counterStyle: 'bell',         snareStyle: 'live' },
      A2: { bassStyle: 'funk_bass',        leadStyle: 'horn_section', chordStyle: 'rhodes_ep',     arpStyle: 'harp',       counterStyle: 'clean_guitar', snareStyle: 'live' },
      B:  { bassStyle: 'picked_rock_bass', leadStyle: 'horn_section', chordStyle: 'rhythm_guitar', arpStyle: 'piano_comp', counterStyle: 'lead_guitar',  snareStyle: 'live' },
      C:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'strings',       arpStyle: 'harp',       counterStyle: 'horn_section', snareStyle: 'live' }
    },
    kickStyle: 'acoustic_band',
    snareStyle: 'live',
    swing: 0,
    sidechainDepth: 0.16,
    reverbMix: 0.36,
    delayMix: 0.24,
    sectionFilter: [
      0.86, 0.90, 0.94, 0.96,
      0.94, 0.98, 1.00, 1.02,
      1.02, 1.05, 1.08, 1.06,
      0.98, 1.02, 1.04, 1.02
    ],
    bassVol: 0.29,
    leadVol: 0.16,
    chordVol: 0.078,
    arpVol: 0.052,
    counterVol: 0.092,
    bass: bars(
      // A: Bright emerald adventure groove (G -> D -> Em -> C)
      'G1! -   D2  .   G2  -   D2  .   D2! -   A2  .   F#2 -   D2  .',
      'E2! -   B2  .   G2  -   E2  .   C2! -   G2  .   E2  -   C2  .',
      'G1! -   D2  .   G2  -   B1  .   D2! -   A2  .   F#2 -   D2  .',
      'C2! -   G2  .   E2  -   C2  .   D2! -   -   -   A2  -   D2  .',
      // A2: Heroic quest stride (Em -> C -> G -> D -> Am -> C -> D)
      'E2! -   B2  .   G2  -   E2  .   C2! -   G2  .   E2  -   C2  .',
      'G1! -   D2  .   G2  -   D2  .   D2! -   A2  .   F#2 -   D2  .',
      'A1! -   E2  .   A2  -   E2  .   C2! -   G2  .   E2  -   C2  .',
      'D2! -   A2  .   F#2 -   D2  .   D2! -   .   A2  .   D2  .   .',
      // B: Big brass JRPG anthem chorus! (G -> D -> Em -> Bm -> C -> G -> Am -> D)
      'G1! -   G2  .   D2  -   B1  .   D2! -   D3  .   A2  -   F#2 .',
      'E2! -   E3  .   B2  -   G2  .   B1! -   B2  .   F#2 -   D2  .',
      'C2! -   C3  .   G2  -   E2  .   G1! -   G2  .   D2  -   B1  .',
      'A1! -   A2  .   E2  -   C2  .   D2! -   D3  .   A2  -   F#2 .',
      // C: Sweeping harp & lead guitar bridge
      'C2! -   G2  .   E2  -   C2  .   D2! -   A2  .   F#2 -   D2  .',
      'E2! -   B2  .   G2  -   E2  .   G1! -   D2  .   B1  -   G1  .',
      'A1! -   E2  .   C2  -   A1  .   C2! -   G2  .   E2  -   C2  .',
      'D2! -   A2  .   F#2 -   D2  .   D2! -   -   -   .   .   .   .'
    ),
    lead: bars(
      // A: Soaring sunlit adventure theme (G3-B4!)
      'G3! B3  D4! -   -   -   .   .   F#4 -   D4  -   .   .   .   .',
      'E4! -   -   -   G4  E4  .   .   G4  -   -   -   .   .   .   .',
      'G4! -   -   -   D4  B3  .   .   A4! -   F#4 -   .   .   .   .',
      'G4! -   -   -   E4  C4  .   .   D4  -   -   -   .   .   .   .',
      // A2: Warm heroic brass call
      'G4! -   -   -   B4  G4  .   .   E4  -   G4  -   .   .   .   .',
      'D4! -   -   -   G4  B4  .   .   A4  -   -   -   .   .   .   .',
      'E4! -   -   -   A4  G4  .   .   E4  -   G4  -   .   .   .   .',
      'F#4! -  -   -   A4  -   F#4 -   D4v -   .   .   .   .   .   .',
      // B: Big sing-along adventure chorus (G4-D5 max!)
      'G4! B4  D5! -   -   -   .   .   A4  -   F#4 -   .   .   .   .',
      'G4! -   -   -   E4  B3  .   .   F#4 -   D4  -   .   .   .   .',
      'E4! G4  C5! -   -   -   .   .   B4  -   G4  -   .   .   .   .',
      'A4! -   -   -   E4  G4  .   .   A4! -   -   -   .   .   .   .',
      // C: Singing warm guitar solo
      'E4^ -   -   -   G4  C5  .   .   A4! -   F#4 -   .   .   .   .',
      'G4^ -   -   -   B4  G4  .   .   D4  -   -   -   .   .   .   .',
      'E4^ -   -   -   A4  E4  .   .   G4! -   C5  -   .   .   .   .',
      'A4! -   -   -   F#4 D4  .   .   A4v -   -   -   .   .   .   .'
    ),
    chord: [
      ...splitPadBar(CH.G, CH.D),
      ...splitPadBar(CH.Em, CH.C),
      ...splitPadBar(CH.G, CH.D),
      ...splitPadBar(CH.C, CH.D),
      ...splitPadBar(CH.Em7, CH.C),
      ...splitPadBar(CH.G, CH.D),
      ...splitPadBar(CH.Am7, CH.C),
      ...padBar(CH.D),
      ...splitChordBar(CH.G, [0, 6], CH.D, [8, 14], 1),
      ...splitChordBar(CH.Em, [0, 6], CH.Bm, [8, 14], 1),
      ...splitChordBar(CH.C, [0, 6], CH.G, [8, 14], 1),
      ...splitChordBar(CH.Am, [0, 6], CH.D, [8, 12], 2),
      ...splitPadBar(CH.C, CH.D),
      ...splitPadBar(CH.Em, CH.G),
      ...splitPadBar(CH.Am, CH.C),
      ...padBar(CH.D)
    ],
    arp: bars(
      // A: Sparkling medieval harp arpeggios
      'G3? .   B3? .   D4? .   .   .   A3? .   D4? .   F#4? .  .   .',
      'B3? .   E4? .   G4? .   .   .   G3? .   C4? .   E4? .   .   .',
      'G3? .   B3? .   D4? .   .   .   A3? .   D4? .   F#4? .  .   .',
      'G3? .   C4? .   E4? .   .   .   A3? .   D4? .   F#4? .  .   .',
      // A2: Gentle harp movement
      'B3? .   .   E4? .   .   .   .   G3? .   .   C4? .   .   .   .',
      'B3? .   .   D4? .   .   .   .   A3? .   .   F#4? .  .   .   .',
      'A3? .   .   E4? .   .   .   .   G3? .   .   E4? .   .   .   .',
      'A3? .   .   D4? .   .   .   .   F#4? .  .   .   .   .   .   .',
      // B: Piano comp lift
      'B3? .   .   D4? .   .   .   .   A3? .   .   D4? .   .   .   .',
      'B3? .   .   E4? .   .   .   .   B3? .   .   F#4? .  .   .   .',
      'G3? .   .   C4? .   .   .   .   B3? .   .   D4? .   .   .   .',
      'A3? .   .   C4? .   .   .   .   A3? .   .   F#4? .  .   .   .',
      // C: Flowing harp return
      'G3? .   C4? .   E4? .   .   .   A3? .   D4? .   F#4? .  .   .',
      'B3? .   E4? .   G4? .   .   .   B3? .   D4? .   G4? .   .   .',
      'A3? .   C4? .   E4? .   .   .   G3? .   C4? .   E4? .   .   .',
      'A3? .   D4? .   F#4? .  .   .   .   .   .   .   .   .   .   .'
    ),
    counter: bars(
      ...Array(4).fill('.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .'),
      '.   .   .   .   .   .   .   .   .   .   .   .   G3  -   C4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   F#4 -',
      '.   .   .   .   .   .   .   .   .   .   .   .   G3  -   C4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   A4  -   F#4 -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   A4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   B3  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   G4  -   D4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   F#4 -   D4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   A4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   B3  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   G4  -   E4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   F#4 -   .   .'
    ),
    drums:
      'K..hS..hK..KS..h' +
      'K..hS..hK..KS.t.' +
      'K..hS..hK..KS..h' +
      'K..hS..hK.K.S.t.' +
      'K..KS..hK..KS..h' +
      'K..KS..hK..KS.t.' +
      'K..KS..hK..KS..h' +
      'K..KS..hK.K.fTt.' +
      'K..KS...K.K.S...' +
      'K..KS...K.K.S.t.' +
      'K..KS...K.K.S...' +
      'K..KS...K.K.fTt.' +
      'K..hS..hK..KS..h' +
      'K..hS..hK..KS.t.' +
      'K..hS..hK..KS..h' +
      'K..KS...f.T.t...',
    perc:
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      'C...w.......w...' +
      '....w.......w...' +
      '....w.......w...' +
      '....w.......w...' +
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '................'
  },

  // =========================================================================
  // 11. FANTASY AIRSHIP - "Crystal Sky Dreadnought" (16 bars, 134 BPM, C Major)
  // Roxette x Dogstar x Metal Slug: Breezy sky-rock hooks, P-bass & sky organ!
  // =========================================================================
  fantasy_airship: {
    bpm: 134,
    loop: true,
    bassStyle: 'picked_rock_bass',
    leadStyle: 'lead_guitar',
    chordStyle: 'hammond_organ',
    arpStyle: 'piano_comp',
    counterStyle: 'horn_section',
    sections: {
      A:  { bassStyle: 'picked_rock_bass', leadStyle: 'clean_guitar', chordStyle: 'hammond_organ', arpStyle: 'clean_guitar_arp', counterStyle: 'horn_section', snareStyle: 'live' },
      A2: { bassStyle: 'picked_rock_bass', leadStyle: 'horn_section', chordStyle: 'rhythm_guitar', arpStyle: 'piano_comp',       counterStyle: 'lead_guitar',  snareStyle: 'live' },
      B:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'rhythm_guitar', arpStyle: 'piano_comp',       counterStyle: 'horn_section', snareStyle: 'gated80s' },
      C:  { bassStyle: 'funk_bass',        leadStyle: 'sax_solo',     chordStyle: 'hammond_organ', arpStyle: 'clean_guitar_arp', counterStyle: 'lead_guitar',  snareStyle: 'live' }
    },
    kickStyle: 'rock',
    snareStyle: 'live',
    swing: 0,
    sidechainDepth: 0.18,
    reverbMix: 0.32,
    delayMix: 0.24,
    sectionFilter: [
      0.88, 0.92, 0.95, 0.98,
      0.96, 1.00, 1.02, 1.04,
      1.02, 1.05, 1.08, 1.06,
      0.98, 1.02, 1.04, 1.02
    ],
    bassVol: 0.30,
    leadVol: 0.16,
    chordVol: 0.078,
    arpVol: 0.048,
    counterVol: 0.092,
    bass: bars(
      // A: Breezy driving Dogstar sky-rock P-bass (C -> G -> Am -> F)
      'C2! -   G2  .   E2  -   C2  .   G1! -   D2  .   B1  -   G1  .',
      'A1! -   E2  .   C2  -   A1  .   F2! -   C3  .   A2  -   F2  .',
      'C2! -   G2  .   E2  -   G2  .   G1! -   D2  .   B1  -   D2  .',
      'F2! -   C3  .   A2  -   F2  .   G1! -   -   -   D2  -   G1  .',
      // A2: Soaring airship stride (Am -> F -> C -> G -> Dm -> F -> G)
      'A1! -   E2  .   A2  -   E2  .   F2! -   C3  .   A2  -   F2  .',
      'C2! -   G2  .   C3  -   G2  .   G1! -   D2  .   G2  -   D2  .',
      'D2! -   A2  .   F2  -   D2  .   F2! -   C3  .   A2  -   F2  .',
      'G1! -   D2  .   B1  -   G1  .   G1! -   .   D2  .   G1  .   .',
      // B: Huge sunlit Roxette sky chorus! (C -> G -> F -> G -> Am -> F -> C -> G)
      'C2! -   C3  .   G2  -   E2  .   G1! -   G2  .   D2  -   B1  .',
      'F2! -   C3  .   A2  -   F2  .   G1! -   G2  .   D2  -   B1  .',
      'A1! -   A2  .   E2  -   C2  .   F2! -   C3  .   A2  -   F2  .',
      'C2! -   G2  .   E2  -   C2  .   G1! -   D2  .   B1  -   G1  .',
      // C: Hammond sky organ & sax breeze bridge
      'F2! -   C3  .   A2  -   F2  .   G1! -   D2  .   G2  -   D2  .',
      'E2! -   B2  .   G2  -   E2  .   A1! -   E2  .   G2  -   E2  .',
      'D2! -   A2  .   F2  -   D2  .   F2! -   C3  .   A2  -   F2  .',
      'G1! -   D2  .   B1  -   G1  .   G1! -   -   -   .   .   .   .'
    ),
    lead: bars(
      // A: Crisp breezy sky-rock hook (C4-A4)
      'C4! E4  G4! -   -   -   .   .   D4  -   B3  -   .   .   .   .',
      'E4! -   -   -   C4  A3  .   .   F4  -   -   -   .   .   .   .',
      'E4! G4  C5! -   -   -   .   .   B4  -   G4  -   .   .   .   .',
      'A4! -   -   -   F4  C4  .   .   G4  -   -   -   .   .   .   .',
      // A2: Punchy Metal Slug sky brass!
      'A4! -   -   -   E4  C4  .   .   A4! -   F4  -   .   .   .   .',
      'G4! -   -   -   E4  C4  .   .   D4  -   -   -   .   .   .   .',
      'F4! -   -   -   A4  D4  .   .   A4! -   C5  -   .   .   .   .',
      'B4! -   -   -   G4  -   D4  -   G4v -   .   .   .   .   .   .',
      // B: Big sing-along sky chorus (C4-E5!)
      'E4! G4  C5! -   -   -   .   .   B4  -   G4  -   .   .   .   .',
      'A4! -   -   -   F4  C4  .   .   B4! -   G4  -   .   .   .   .',
      'C5! -   -   -   A4  E4  .   .   A4  -   F4  -   .   .   .   .',
      'G4! -   -   -   E4  C4  .   .   D4! -   -   -   .   .   .   .',
      // C: Warm soaring sax solo
      'A4^ -   -   -   C5  A4  .   .   B4! -   G4  -   .   .   .   .',
      'G4^ -   -   -   E4  B3  .   .   E4  -   G4  -   .   .   .   .',
      'F4^ -   -   -   A4  D4  .   .   A4! -   C5  -   .   .   .   .',
      'B4! -   -   -   G4  D4  .   .   G4v -   -   -   .   .   .   .'
    ),
    chord: [
      ...splitPadBar(CH.C, CH.G),
      ...splitPadBar(CH.Am, CH.F),
      ...splitPadBar(CH.C, CH.G),
      ...splitPadBar(CH.F, CH.G),
      ...splitChordBar(CH.Am, [0, 6], CH.F, [8, 14], 1),
      ...splitChordBar(CH.C, [0, 6], CH.G, [8, 14], 1),
      ...splitChordBar(CH.Dm, [0, 6], CH.F, [8, 14], 1),
      ...padBar(CH.G),
      ...splitChordBar(CH.C, [0, 6], CH.G, [8, 14], 1),
      ...splitChordBar(CH.F, [0, 6], CH.G, [8, 14], 1),
      ...splitChordBar(CH.Am, [0, 6], CH.F, [8, 14], 1),
      ...splitChordBar(CH.C, [0, 6], CH.G, [8, 12], 2),
      ...splitPadBar(CH.F, CH.G),
      ...splitPadBar(CH.Em, CH.Am7),
      ...splitPadBar(CH.Dm, CH.F),
      ...padBar(CH.G)
    ],
    arp: bars(
      'E4? .   .   G3? .   .   .   .   D4? .   .   G3? .   .   .   .',
      'C4? .   .   A3? .   .   .   .   C4? .   .   F3? .   .   .   .',
      'E4? .   .   G3? .   .   .   .   D4? .   .   B3? .   .   .   .',
      'C4? .   .   F3? .   .   .   .   D4? .   .   G3? .   .   .   .',
      'C4? .   .   E4? .   .   .   .   C4? .   .   A3? .   .   .   .',
      'E4? .   .   G3? .   .   .   .   D4? .   .   G3? .   .   .   .',
      'A3? .   .   D4? .   .   .   .   C4? .   .   A3? .   .   .   .',
      'D4? .   .   B3? .   .   .   .   G3? .   .   .   .   .   .   .',
      'E4? .   .   G4? .   .   .   .   D4? .   .   G4? .   .   .   .',
      'C4? .   .   F4? .   .   .   .   D4? .   .   G4? .   .   .   .',
      'C4? .   .   E4? .   .   .   .   C4? .   .   F4? .   .   .   .',
      'E4? .   .   G4? .   .   .   .   D4? .   .   B3? .   .   .   .',
      'C4? .   .   A3? .   .   .   .   D4? .   .   B3? .   .   .   .',
      'B3? .   .   G3? .   .   .   .   C4? .   .   G3? .   .   .   .',
      'A3? .   .   F3? .   .   .   .   C4? .   .   A3? .   .   .   .',
      'D4? .   .   B3? .   .   .   .   .   .   .   .   .   .   .   .'
    ),
    counter: bars(
      ...Array(4).fill('.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .'),
      '.   .   .   .   .   .   .   .   .   .   .   .   C4  -   F4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   B3  -   D4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   C4  -   F4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   B3  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   B3  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   C4  -   F4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   B3  -   D4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   G4  -   D4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   C4  -   E4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   C4  -   F4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   .   .'
    ),
    drums:
      'K..hS..hK..KS..h' +
      'K..hS..hK..KS.t.' +
      'K..hS..hK..KS..h' +
      'K..hS..hK.K.fTt.' +
      'K..KS..hK..KS..h' +
      'K..KS..hK..KS.t.' +
      'K..KS..hK..KS..h' +
      'K..KS..hK.K.fTt.' +
      'K..KS...K.K.S...' +
      'K..KS...K.K.S.t.' +
      'K..KS...K.K.S...' +
      'K..KS...K.K.fTt.' +
      'K..hS..hK..KS..h' +
      'K..hS..hK..KS.t.' +
      'K..hS..hK..KS..h' +
      'K..KS...f.T.t...',
    perc:
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      'C...w.......w...' +
      '....w.......w...' +
      '....w.......w...' +
      '....w.......w...' +
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '................'
  },

  // =========================================================================
  // 12. BOSS - "Iron Slug Showdown" (16 bars, 138 BPM, E Minor)
  // Metal Slug "Steel Beast" x Old Gods of Asgard: Heavy rock kit, Marshall guitar & mid brass!
  // =========================================================================
  boss: {
    bpm: 138,
    loop: true,
    bassStyle: 'picked_rock_bass',
    leadStyle: 'horn_section',
    chordStyle: 'rhythm_guitar',
    arpStyle: 'brass_riff',
    counterStyle: 'lead_guitar',
    sections: {
      A:  { bassStyle: 'picked_rock_bass', leadStyle: 'horn_section', chordStyle: 'rhythm_guitar', arpStyle: 'brass_riff', counterStyle: 'lead_guitar',  snareStyle: 'live' },
      A2: { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'rhythm_guitar', arpStyle: 'brass_riff', counterStyle: 'horn_section', snareStyle: 'live' },
      B:  { bassStyle: 'picked_rock_bass', leadStyle: 'horn_section', chordStyle: 'hammond_organ', arpStyle: 'piano_comp', counterStyle: 'lead_guitar',  snareStyle: 'live' },
      C:  { bassStyle: 'rock',             leadStyle: 'lead_guitar',  chordStyle: 'rhythm_guitar', arpStyle: 'brass_riff', counterStyle: 'horn_section', snareStyle: 'live' }
    },
    kickStyle: 'rock',
    snareStyle: 'live',
    swing: 0,
    sidechainDepth: 0.20,
    reverbMix: 0.28,
    delayMix: 0.20,
    sectionFilter: [
      0.90, 0.94, 0.96, 1.00,
      0.96, 1.00, 1.02, 1.04,
      1.02, 1.06, 1.08, 1.06,
      0.98, 1.02, 1.06, 1.04
    ],
    bassVol: 0.31,
    leadVol: 0.165,
    chordVol: 0.080,
    arpVol: 0.044,
    counterVol: 0.095,
    bass: bars(
      // A: Steel Beast heavy armored march (Em -> C -> D -> B)
      'E2! -   B2  .   G2  -   E2  .   C2! -   G2  .   E2  -   C2  .',
      'D2! -   A2  .   F#2 -   D2  .   B1! -   F#2 .   D#2 -   B1  .',
      'E2! -   B2  .   G2  -   E2  .   A1! -   E2  .   G2  -   E2  .',
      'C2! -   G2  .   E2  -   C2  .   B1! -   -   -   F#2 -   B1  .',
      // A2: Old Gods of Asgard crunch verse (Em -> F -> G -> Em -> Am -> C -> B)
      'E2! -   E2  .   B2  -   G2  .   F2! -   C3  .   A2  -   F2  .',
      'G1! -   D2  .   B1  -   G1  .   E2! -   B2  .   G2  -   E2  .',
      'A1! -   E2  .   G2  -   E2  .   C2! -   G2  .   E2  -   C2  .',
      'D2! -   A2  .   F#2 -   D2  .   B1! -   .   F#2 .   B1  .   .',
      // B: Iconic Metal Slug boss brass chorus! (Em -> G -> A -> C -> Em -> D -> C -> B)
      'E2! -   B2  .   E3  -   B2  .   G1! -   D2  .   G2  -   D2  .',
      'A1! -   E2  .   A2  -   E2  .   C2! -   G2  .   E2  -   C2  .',
      'E2! -   B2  .   E3  -   B2  .   D2! -   A2  .   F#2 -   D2  .',
      'C2! -   G2  .   E2  -   C2  .   B1! -   F#2 .   D#2 -   B1  .',
      // C: Blazing twin-guitar & war horn solo
      'C2! -   G2  .   E2  -   C2  .   D2! -   A2  .   F#2 -   D2  .',
      'E2! -   B2  .   G2  -   E2  .   G1! -   D2  .   B1  -   G1  .',
      'A1! -   E2  .   G2  -   E2  .   C2! -   G2  .   E2  -   C2  .',
      'D2! -   A2  .   F#2 -   D2  .   B1! -   -   -   .   .   .   .'
    ),
    lead: bars(
      // A: Punchy mid-register Metal Slug horn fanfare! (E3-B4!)
      'E4! G4  B4! -   -   -   .   .   G4  -   E4  -   .   .   .   .',
      'F#4! -   -   -   A4  D4  .   .   F#4 -   -   -   .   .   .   .',
      'E4! G4  B4! -   -   -   .   .   A4  -   G4  -   .   .   .   .',
      'G4! -   -   -   E4  C4  .   .   F#4v -   -   -   .   .   .   .',
      // A2: Heavy Marshall lead guitar riff
      'E4! -   -   -   G4  E4  .   .   A4! -   F4  -   .   .   .   .',
      'G4! -   -   -   D4  B3  .   .   E4  -   -   -   .   .   .   .',
      'A4! -   -   -   G4  E4  .   .   G4  -   C4  -   .   .   .   .',
      'F#4! -  -   -   A4  -   D4  -   F#4v -  .   .   .   .   .   .',
      // B: Huge Steel Beast brass anthem! (E4-E5 peak!)
      'B4! -   -   -   G4  E4  .   .   D5! -   B4  -   .   .   .   .',
      'C5! -   -   -   A4  E4  .   .   G4  -   -   -   .   .   .   .',
      'E5! -   -   -   B4  G4  .   .   A4! -   F#4 -   .   .   .   .',
      'G4! -   -   -   E4  C4  .   .   B4! -   -   -   .   .   .   .',
      // C: Expressive rock guitar solo (singing bends, zero spam!)
      'G4^ -   -   -   E4  G4  .   .   A4! -   F#4 -   .   .   .   .',
      'B4^ -   -   -   G4  E4  .   .   G4  -   D4  -   .   .   .   .',
      'A4^ -   -   -   G4  E4  .   .   G4! -   C5  -   .   .   .   .',
      'A4! -   -   -   F#4 D4  .   .   B4v -   -   -   .   .   .   .'
    ),
    chord: [
      ...splitChordBar(CH.Em5, [0, 6], CH.C5, [8, 14], 1),
      ...splitChordBar(CH.D5, [0, 6], CH.B5, [8, 14], 1),
      ...splitChordBar(CH.Em5, [0, 6], CH.A5, [8, 14], 1),
      ...splitChordBar(CH.C5, [0, 6], CH.B5, [8, 12], 2),
      ...splitChordBar(CH.Em5, [0, 6], CH.F5, [8, 14], 1),
      ...splitChordBar(CH.G5, [0, 6], CH.Em5, [8, 14], 1),
      ...splitChordBar(CH.A5, [0, 6], CH.C5, [8, 14], 1),
      ...splitChordBar(CH.D5, [0, 6], CH.B5, [8, 12], 2),
      ...splitPadBar(CH.Em, CH.G),
      ...splitPadBar(CH.Am, CH.C),
      ...splitPadBar(CH.Em, CH.D),
      ...splitPadBar(CH.C, CH.B),
      ...splitChordBar(CH.C5, [0, 6], CH.D5, [8, 14], 1),
      ...splitChordBar(CH.Em5, [0, 6], CH.G5, [8, 14], 1),
      ...splitChordBar(CH.A5, [0, 6], CH.C5, [8, 14], 1),
      ...splitChordBar(CH.D5, [0, 6], CH.B, [8, 12], 2)
    ],
    arp: bars(
      ...Array(8).fill('.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .'),
      'B3? .   .   E4? .   .   .   .   B3? .   .   D4? .   .   .   .',
      'A3? .   .   C4? .   .   .   .   G3? .   .   E4? .   .   .   .',
      'B3? .   .   E4? .   .   .   .   A3? .   .   D4? .   .   .   .',
      'G3? .   .   C4? .   .   .   .   F#3? .  .   B3? .   .   .   .',
      'E4\' .   .   .   .   .   .   .   F#4\' .  .   .   .   .   .   .',
      'G4\' .   .   .   .   .   .   .   D4\' .   .   .   .   .   .   .',
      'E4\' .   .   .   .   .   .   .   G4\' .   .   .   .   .   .   .',
      'F#4\' .  .   .   .   .   .   .   .   .   .   .   .   .   .   .'
    ),
    counter: bars(
      ...Array(4).fill('.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .'),
      '.   .   .   .   .   .   .   .   .   .   .   .   C4  -   F4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   B3  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   F#4 -   B3  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   G4  -   D4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   C4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   A3  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   F#4 -   D#4 -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   A4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   B3  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   G4  -   E4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   F#4 -   .   .'
    ),
    drums:
      'K..KS...K.K.S...' +
      'K..KS...K.K.S.t.' +
      'K..KS...K.K.S...' +
      'K..KS...K.K.fTt.' +
      'K..KS.s.K.K.S...' +
      'K..KS.s.K.K.S.t.' +
      'K..KS.s.K.K.S...' +
      'K..KS.s.K.K.fTt.' +
      'K.K.S...K.K.S...' +
      'K.K.S...K.K.S.t.' +
      'K.K.S...K.K.S...' +
      'K.K.S...K.K.fTt.' +
      'K..KS.s.K.K.S...' +
      'K..KS.s.K.K.S.t.' +
      'K..KS.s.K.K.S...' +
      'K..KS...f.T.t...',
    perc:
      // ZERO crash spam! Strictly 4 crashes in 16 bars!
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      'C...w.......w...' +
      '....w.......w...' +
      '....w.......w...' +
      '....w.......w...' +
      'C...w.......w...' +
      '....w.......w...' +
      '....w.......w...' +
      '....w.......w...' +
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '................'
  },

  // =========================================================================
  // 13. FINAL BOSS - "Empress of Retcon" (16 bars, 140 BPM, E Minor / Phrygian)
  // Poets of the Fall x Pet Shop Boys x NSP: Cathedral Hammond, strings & dark rock!
  // =========================================================================
  final_boss: {
    bpm: 140,
    loop: true,
    bassStyle: 'picked_rock_bass',
    leadStyle: 'lead_guitar',
    chordStyle: 'hammond_organ',
    arpStyle: 'piano_comp',
    counterStyle: 'horn_section',
    sections: {
      A:  { bassStyle: 'sub_reese',        leadStyle: 'clean_guitar', chordStyle: 'hammond_organ', arpStyle: 'piano_comp',       counterStyle: 'choir_lead',   snareStyle: 'live' },
      A2: { bassStyle: 'electro_funk',     leadStyle: 'brass',        chordStyle: 'strings',       arpStyle: 'pluck',            counterStyle: 'horn_section', snareStyle: 'gated80s' },
      B:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'rhythm_guitar', arpStyle: 'piano_comp',       counterStyle: 'horn_section', snareStyle: 'live' },
      C:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'hammond_organ', arpStyle: 'clean_guitar_arp', counterStyle: 'choir_lead',   snareStyle: 'live' }
    },
    kickStyle: 'rock',
    snareStyle: 'live',
    swing: 0,
    sidechainDepth: 0.22,
    reverbMix: 0.36,
    delayMix: 0.24,
    sectionFilter: [
      0.86, 0.90, 0.94, 0.98,
      0.94, 0.98, 1.02, 1.04,
      1.02, 1.06, 1.08, 1.08,
      0.98, 1.02, 1.06, 1.04
    ],
    bassVol: 0.30,
    leadVol: 0.16,
    chordVol: 0.082,
    arpVol: 0.048,
    counterVol: 0.095,
    bass: bars(
      // A: Cathedral gothic opening (Em -> F -> Dm -> Em -> C -> Am -> B)
      'E2! -   -   -   B2  -   G2  .   F2! -   -   -   C3  -   A2  .',
      'D2! -   -   -   A2  -   F2  .   E2! -   -   -   B2  -   G2  .',
      'C2! -   -   -   G2  -   E2  .   A1! -   -   -   E2  -   G2  .',
      'F2! -   -   -   C3  -   A2  .   B1! -   -   -   F#2 -   B1  .',
      // A2: Pet Shop Boys dramatic synth-opera drive!
      'E2! -   E3  .   B2  -   G2  .   C2! -   C3  .   G2  -   E2  .',
      'A1! -   A2  .   E2  -   G2  .   B1! -   B2  .   F#2 -   D#2 .',
      'E2! -   E3  .   B2  -   G2  .   F2! -   C3  .   A2  -   F2  .',
      'D2! -   A2  .   F2  -   D2  .   B1! -   .   F#2 .   B1  .   .',
      // B: Tragic-heroic Poets x NSP climax chorus! (Em -> C -> G -> D -> Em -> C -> Am -> B)
      'E2! -   E3  .   B2  -   G2  .   C2! -   C3  .   G2  -   E2  .',
      'G1! -   G2  .   D2  -   B1  .   D2! -   D3  .   A2  -   F#2 .',
      'E2! -   E3  .   B2  -   G2  .   C2! -   C3  .   G2  -   E2  .',
      'A1! -   A2  .   E2  -   G2  .   B1! -   B2  .   F#2 -   D#2 .',
      // C: Dramatic organ/guitar duel
      'F2! -   C3  .   A2  -   F2  .   G1! -   D2  .   B1  -   G1  .',
      'E2! -   B2  .   G2  -   E2  .   A1! -   E2  .   G2  -   E2  .',
      'C2! -   G2  .   E2  -   C2  .   D2! -   A2  .   F#2 -   D2  .',
      'B1! -   F#2 .   D#2 -   B1  .   B1! -   -   -   .   .   .   .'
    ),
    lead: bars(
      // A: Brooding gothic cathedral theme (E3-B4!)
      'E4! -   -   -   G4  E4  .   .   F4! -   C4  -   .   .   .   .',
      'D4! -   -   -   F4  A4  .   .   G4  -   -   -   .   .   .   .',
      'E4! -   -   -   G4  C4  .   .   E4  -   A4  -   .   .   .   .',
      'F4! -   -   -   C4  A3  .   .   F#4 -   -   -   .   .   .   .',
      // A2: Pet Shop Boys dark drama
      'G4! -   -   -   E4  B3  .   .   G4  -   E4  -   .   .   .   .',
      'A4! -   -   -   G4  E4  .   .   F#4 -   -   -   .   .   .   .',
      'B4! -   -   -   G4  E4  .   .   A4! -   F4  -   .   .   .   .',
      'F4! -   -   -   D4  -   A3  -   F#4v -  .   .   .   .   .   .',
      // B: Huge tragic-heroic dark rock chorus (E4-E5!)
      'E4! G4  B4! -   -   -   .   .   G4  -   E4  -   .   .   .   .',
      'B4! -   -   -   D5! B4  .   .   A4  -   F#4 -   .   .   .   .',
      'E5! -   -   -   B4  G4  .   .   C5! -   G4  -   .   .   .   .',
      'A4! -   -   -   G4  E4  .   .   F#4! -   -   -   .   .   .   .',
      // C: Climactic singing Poets guitar solo!
      'A4^ -   -   -   F4  C4  .   .   B4! -   G4  -   .   .   .   .',
      'E5^ -   -   -   B4  G4  .   .   A4  -   -   -   .   .   .   .',
      'G4^ -   -   -   C5  G4  .   .   A4! -   F#4 -   .   .   .   .',
      'B4! -   -   -   F#4 D#4 .   .   B4v -   -   -   .   .   .   .'
    ),
    chord: [
      ...splitPadBar(CH.Em, CH.F),
      ...splitPadBar(CH.Dm, CH.Em),
      ...splitPadBar(CH.C, CH.Am7),
      ...splitPadBar(CH.F, CH.B),
      ...splitPadBar(CH.Em, CH.C),
      ...splitPadBar(CH.Am7, CH.B),
      ...splitPadBar(CH.Em, CH.F),
      ...splitPadBar(CH.Dm, CH.B),
      ...splitChordBar(CH.Em5, [0, 6], CH.C5, [8, 14], 1),
      ...splitChordBar(CH.G5, [0, 6], CH.D5, [8, 14], 1),
      ...splitChordBar(CH.Em5, [0, 6], CH.C5, [8, 14], 1),
      ...splitChordBar(CH.Am, [0, 6], CH.B, [8, 12], 2),
      ...splitPadBar(CH.F, CH.G),
      ...splitPadBar(CH.Em, CH.Am7),
      ...splitPadBar(CH.C, CH.D),
      ...padBar(CH.B)
    ],
    arp: bars(
      // A: Cathedral grand piano pulse
      'B3? .   .   E4? .   .   .   .   C4? .   .   F4? .   .   .   .',
      'A3? .   .   D4? .   .   .   .   B3? .   .   E4? .   .   .   .',
      'G3? .   .   C4? .   .   .   .   A3? .   .   E4? .   .   .   .',
      'A3? .   .   F4? .   .   .   .   B3? .   .   F#4? .  .   .   .',
      // A2: Gothic synth pluck
      'E4? .   .   B3? .   .   .   .   E4? .   .   G3? .   .   .   .',
      'E4? .   .   A3? .   .   .   .   F#4? .  .   B3? .   .   .   .',
      'G4? .   .   B3? .   .   .   .   F4? .   .   C4? .   .   .   .',
      'F4? .   .   A3? .   .   .   .   F#4? .  .   B3? .   .   .   .',
      // B: Piano comp accents
      'B3? .   .   E4? .   .   .   .   G3? .   .   C4? .   .   .   .',
      'B3? .   .   D4? .   .   .   .   A3? .   .   D4? .   .   .   .',
      'B3? .   .   E4? .   .   .   .   G3? .   .   C4? .   .   .   .',
      'A3? .   .   E4? .   .   .   .   F#3? .  .   B3? .   .   .   .',
      // C: Shimmering guitar arps under organ
      'C4? .   .   F4? .   .   .   .   D4? .   .   G4? .   .   .   .',
      'B3? .   .   E4? .   .   .   .   C4? .   .   E4? .   .   .   .',
      'G3? .   .   E4? .   .   .   .   A3? .   .   F#4? .  .   .   .',
      'F#3? .  .   D#4? .  .   .   .   .   .   .   .   .   .   .   .'
    ),
    counter: bars(
      ...Array(4).fill('.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .'),
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D#4 -   F#4 -',
      '.   .   .   .   .   .   .   .   .   .   .   .   C4  -   F4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D#4 -   B3  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   A4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D#4 -   B4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   G4  -   E4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   A4  -   D4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   F#4 -   .   .'
    ),
    drums:
      'K...S...K...S...' +
      'K...S...K...S.t.' +
      'K...S...K..KS...' +
      'K...S...K.K.fTt.' +
      'K..hS..hK..KS..h' +
      'K..hS..hK..KS.t.' +
      'K..hS..hK..KS..h' +
      'K..hS..hK.K.fTt.' +
      'K.K.S...K.K.S...' +
      'K.K.S...K.K.S.t.' +
      'K.K.S...K.K.S...' +
      'K.K.S...K.K.fTt.' +
      'K..KS...K.K.S...' +
      'K..KS...K.K.S.t.' +
      'K..KS...K.K.S...' +
      'K..KS...f.T.t...',
    perc:
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      'C...P.......P...' +
      '....P.......P...' +
      '....P.......P...' +
      '....P.......P...' +
      'C...w.......w...' +
      '....w.......w...' +
      '....w.......w...' +
      '....w.......w...' +
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '................'
  },

  // =========================================================================
  // 14. RIFT HIGHWAY - "Rift Highway Overdrive" (16 bars, 138 BPM, D Dorian)
  // Roxette "Joyride" x TWRP x OutRun: Rock-funk drive, punchy brass & guitar!
  // =========================================================================
  rift_highway: {
    bpm: 138,
    loop: true,
    bassStyle: 'funk_bass',
    leadStyle: 'talkbox_lead',
    chordStyle: 'rhodes_ep',
    arpStyle: 'piano_comp',
    counterStyle: 'horn_section',
    sections: {
      A:  { bassStyle: 'funk_bass',        leadStyle: 'talkbox_lead', chordStyle: 'rhodes_ep',     arpStyle: 'funk_clav',        counterStyle: 'horn_section', snareStyle: 'gated80s' },
      A2: { bassStyle: 'picked_rock_bass', leadStyle: 'horn_section', chordStyle: 'rhythm_guitar', arpStyle: 'piano_comp',       counterStyle: 'talkbox_lead', snareStyle: 'gated80s' },
      B:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'rhythm_guitar', arpStyle: 'piano_comp',       counterStyle: 'horn_section', snareStyle: 'gated80s' },
      C:  { bassStyle: 'funk_bass',        leadStyle: 'lead_guitar',  chordStyle: 'rhodes_ep',     arpStyle: 'clean_guitar_arp', counterStyle: 'horn_section', snareStyle: 'live' }
    },
    kickStyle: 'punch',
    snareStyle: 'gated80s',
    swing: 0.03,
    sidechainDepth: 0.22,
    reverbMix: 0.30,
    delayMix: 0.24,
    sectionFilter: [
      0.88, 0.92, 0.96, 0.98,
      0.96, 1.00, 1.02, 1.04,
      1.02, 1.06, 1.08, 1.06,
      0.98, 1.02, 1.06, 1.04
    ],
    bassVol: 0.30,
    leadVol: 0.16,
    chordVol: 0.078,
    arpVol: 0.048,
    counterVol: 0.092,
    bass: bars(
      // A: OutRun x TWRP turbo rock-funk bass! (Dm7 -> G -> C -> A7)
      'D2! -   D3  .   A2  -   F2  .   G1! -   G2  .   D2  -   B1  .',
      'C2! -   C3  .   G2  -   E2  .   A1! -   A2  .   E2  -   G2  .',
      'D2! -   D3  .   A2  -   C3  .   G1! -   G2  .   D2  -   B1  .',
      'F2! -   C3  .   A2  -   F2  .   A1! -   -   -   E2  -   A1  .',
      // A2: Joyride highway overdrive! (Dm -> F -> G -> A)
      'D2! -   A2  .   F2  -   D2  .   F2! -   C3  .   A2  -   F2  .',
      'G1! -   D2  .   G2  -   D2  .   A1! -   E2  .   G2  -   E2  .',
      'D2! -   A2  .   C3  -   A2  .   F2! -   C3  .   A2  -   F2  .',
      'G1! -   D2  .   B1  -   G1  .   A1! -   .   E2  .   A1  .   .',
      // B: HUGE Roxette "Joyride" sing-along chorus! (F -> C -> G -> Dm -> F -> C -> G -> A)
      'F2! -   C3  .   A2  -   F2  .   C2! -   G2  .   E2  -   C2  .',
      'G1! -   D2  .   G2  -   D2  .   D2! -   A2  .   F2  -   D2  .',
      'F2! -   C3  .   A2  -   F2  .   C2! -   G2  .   E2  -   C2  .',
      'G1! -   D2  .   B1  -   G1  .   A1! -   E2  .   C#2 -   A1  .',
      // C: Expressive highway guitar & horn call-and-response solo!
      'D2! -   A2  .   F2  -   D2  .   G1! -   D2  .   B1  -   G1  .',
      'F2! -   C3  .   A2  -   F2  .   C2! -   G2  .   E2  -   C2  .',
      'D2! -   A2  .   F2  -   D2  .   G1! -   D2  .   G2  -   D2  .',
      'A1! -   E2  .   G2  -   E2  .   A1! -   -   -   .   .   .   .'
    ),
    lead: bars(
      // A: Funky TWRP talkbox highway hook (D4-A4)
      'D4^ F4  A4! -   -   -   .   .   G4  -   D4  -   .   .   .   .',
      'E4! -   -   -   G4  C4  .   .   E4  -   -   -   .   .   .   .',
      'D4^ F4  A4! -   -   -   .   .   B4! -   G4  -   .   .   .   .',
      'A4! -   -   -   F4  C4  .   .   E4v -   -   -   .   .   .   .',
      // A2: Punchy warm brass drive
      'A4! -   -   -   F4  D4  .   .   A4! -   C5  -   .   .   .   .',
      'B4! -   -   -   G4  D4  .   .   E4  -   -   -   .   .   .   .',
      'A4! -   -   -   F4  D4  .   .   C5! -   A4  -   .   .   .   .',
      'B4! -   -   -   G4  -   D4  -   A4v -   .   .   .   .   .   .',
      // B: Soaring Roxette Joyride sing-along guitar chorus (D4-E5!)
      'A4! -   -   -   C5  A4  .   .   G4! -   E4  -   .   .   .   .',
      'B4! -   -   -   G4  D4  .   .   A4! -   F4  -   .   .   .   .',
      'C5! -   -   -   A4  F4  .   .   E5! -   C5  -   .   .   .   .',
      'D5! -   -   -   B4  G4  .   .   A4! -   -   -   .   .   .   .',
      // C: Singing highway guitar solo!
      'D4^ -   -   -   F4  A4  .   .   B4! -   G4  -   .   .   .   .',
      'A4^ -   -   -   C5  A4  .   .   G4  -   E4  -   .   .   .   .',
      'F4^ -   -   -   A4  D5  .   .   B4! -   G4  -   .   .   .   .',
      'A4! -   -   -   G4  E4  .   .   A4v -   -   -   .   .   .   .'
    ),
    chord: [
      ...splitChordBar(CH.Dm7, [0, 6], CH.G, [8, 14], 1),
      ...splitChordBar(CH.C, [0, 6], CH.A7, [8, 14], 1),
      ...splitChordBar(CH.Dm7, [0, 6], CH.G, [8, 14], 1),
      ...splitChordBar(CH.F, [0, 6], CH.A7, [8, 12], 2),
      ...splitChordBar(CH.Dm, [0, 6], CH.F, [8, 14], 1),
      ...splitChordBar(CH.G, [0, 6], CH.A7, [8, 14], 1),
      ...splitChordBar(CH.Dm, [0, 6], CH.F, [8, 14], 1),
      ...splitChordBar(CH.G, [0, 6], CH.A7, [8, 12], 2),
      ...splitChordBar(CH.F, [0, 6], CH.C, [8, 14], 1),
      ...splitChordBar(CH.G, [0, 6], CH.Dm, [8, 14], 1),
      ...splitChordBar(CH.F, [0, 6], CH.C, [8, 14], 1),
      ...splitChordBar(CH.G, [0, 6], CH.A, [8, 12], 2),
      ...splitPadBar(CH.Dm7, CH.G),
      ...splitPadBar(CH.F, CH.C),
      ...splitPadBar(CH.Dm7, CH.G),
      ...padBar(CH.A7)
    ],
    arp: bars(
      '.   .   F4? .   .   .   .   .   .   .   D4? .   .   .   .   .',
      '.   .   E4? .   .   .   .   .   .   .   C#4? .  .   .   .   .',
      '.   .   F4? .   .   .   .   .   .   .   B3? .   .   .   .   .',
      '.   .   C4? .   .   .   .   .   .   .   E4? .   .   .   .   .',
      'A3? .   .   D4? .   .   .   .   C4? .   .   F4? .   .   .   .',
      'B3? .   .   D4? .   .   .   .   C#4? .  .   E4? .   .   .   .',
      'A3? .   .   F4? .   .   .   .   C4? .   .   A3? .   .   .   .',
      'B3? .   .   G3? .   .   .   .   E4? .   .   .   .   .   .   .',
      'C4? .   .   F4? .   .   .   .   E4? .   .   G4? .   .   .   .',
      'D4? .   .   G4? .   .   .   .   A3? .   .   D4? .   .   .   .',
      'C4? .   .   F4? .   .   .   .   E4? .   .   G4? .   .   .   .',
      'D4? .   .   B3? .   .   .   .   C#4? .  .   E4? .   .   .   .',
      'F4? .   .   A3? .   .   .   .   D4? .   .   B3? .   .   .   .',
      'C4? .   .   A3? .   .   .   .   E4? .   .   G3? .   .   .   .',
      'F4? .   .   A3? .   .   .   .   D4? .   .   G3? .   .   .   .',
      'E4? .   .   G3? .   .   .   .   .   .   .   .   .   .   .   .'
    ),
    counter: bars(
      ...Array(4).fill('.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .'),
      '.   .   .   .   .   .   .   .   .   .   .   .   A3  -   C4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   A3  -   F4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   C#4 -   E4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   C4  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   A3  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   G4  -   E4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   C#4 -   E4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   B3  -   D4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   .   .'
    ),
    drums:
      'K..hS..hK..KS..h' +
      'K..hS..hK..KS.t.' +
      'K..hS..hK..KS..h' +
      'K..hS..hK.K.fTt.' +
      'K..KS..hK..KS..h' +
      'K..KS..hK..KS.t.' +
      'K..KS..hK..KS..h' +
      'K..KS..hK.K.fTt.' +
      'K..KS...K.K.S...' +
      'K..KS...K.K.S.t.' +
      'K..KS...K.K.S...' +
      'K..KS...K.K.fTt.' +
      'K..hS..hK..KS..h' +
      'K..hS..hK..KS.t.' +
      'K..hS..hK..KS..h' +
      'K..KS...f.T.t...',
    perc:
      'C...P.......P...' +
      '....P.......P...' +
      '....P.......P...' +
      '....P.......P...' +
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      'C...w.......w...' +
      '....w.......w...' +
      '....w.......w...' +
      '....w.......w...' +
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '................'
  },

  // =========================================================================
  // 15. BANTER GROOVE - "Grump Lounge Funk" (8 bars, 108 BPM, G Dorian)
  // TWRP x Orange Juice: Ultra-spacious lounge funk so banter dialogue shines!
  // =========================================================================
  banter_groove: {
    bpm: 108,
    loop: true,
    bassStyle: 'funk_bass',
    leadStyle: 'talkbox_lead',
    chordStyle: 'rhodes_ep',
    arpStyle: 'clean_guitar_arp',
    counterStyle: 'clean_guitar',
    sections: {
      A: { bassStyle: 'funk_bass', leadStyle: 'clean_guitar', chordStyle: 'rhodes_ep', arpStyle: 'funk_clav',        counterStyle: 'talkbox_lead', snareStyle: 'live' },
      B: { bassStyle: 'funk_bass', leadStyle: 'talkbox_lead', chordStyle: 'rhodes_ep', arpStyle: 'clean_guitar_arp', counterStyle: 'sax_solo',     snareStyle: 'live' }
    },
    kickStyle: 'soft',
    snareStyle: 'live',
    swing: 0.08,
    sidechainDepth: 0.12,
    reverbMix: 0.28,
    delayMix: 0.20,
    sectionFilter: [0.84, 0.86, 0.88, 0.90, 0.90, 0.92, 0.94, 0.90],
    bassVol: 0.28,
    leadVol: 0.145,
    chordVol: 0.076,
    arpVol: 0.044,
    counterVol: 0.084,
    bass: bars(
      // A: Chill lounge pocket (Gm7 -> C -> F -> D7/Dm7)
      'G1! -   .   D2  .   F2  D2  .   C2! -   .   G2  .   E2  C2  .',
      'F1! -   .   C2  .   A1  F1  .   D2! -   .   A2  .   C3  A2  .',
      'G1! -   .   D2  .   F2  D2  .   C2! -   .   G2  .   E2  C2  .',
      'Eb2! -  .   A#2 .   G2  D#2 .   D2! -   .   A2  .   D2  .   .',
      // B: Cheeky talkbox smile lift
      'G1! -   .   G2  .   F2  D2  .   C2! -   .   C3  .   G2  E2  .',
      'Bb1! -  .   F2  .   D2  Bb1 .   A1! -   .   E2  .   G2  E2  .',
      'G1! -   .   D2  .   F2  D2  .   C2! -   .   G2  .   E2  C2  .',
      'F1! -   .   C2  .   G1  .   .   D2! -   -   -   .   .   .   .'
    ),
    lead: bars(
      // A: Ultra-spacious cheeky lounge guitar winks (G3-A4)
      'G3  A#3 D4! -   -   -   .   .   E4  -   C4  -   .   .   .   .',
      'F4  -   -   -   C4  A3  .   .   D4  -   -   -   .   .   .   .',
      'G3  A#3 D4! -   -   -   .   .   G4  -   E4  -   .   .   .   .',
      'G4  -   -   -   D#4 A#3 .   .   D4  -   -   -   .   .   .   .',
      // B: Warm talkbox smile
      'D4^ -   -   -   F4  G4  .   .   E4  -   C4  -   .   .   .   .',
      'F4^ -   -   -   D4  A#3 .   .   E4  -   -   -   .   .   .   .',
      'G4^ -   -   -   F4  D4  .   .   G4  -   E4  -   .   .   .   .',
      'A4  -   -   -   F4  D4  .   .   D4v -   -   -   .   .   .   .'
    ),
    chord: [
      ...splitPadBar(CH.Gm7, CH.C),
      ...splitPadBar(CH.F, CH.Dm7),
      ...splitPadBar(CH.Gm7, CH.C),
      ...splitPadBar(CH.Eb, CH.Dm7),
      ...splitChordBar(CH.Gm7, [0, 6], CH.C, [8, 14], 1),
      ...splitChordBar(CH.Bb, [0, 6], CH.A7, [8, 14], 1),
      ...splitChordBar(CH.Gm7, [0, 6], CH.C, [8, 14], 1),
      ...splitPadBar(CH.F, CH.Dm7)
    ],
    arp: bars(
      '.   .   D4? .   .   .   .   .   .   .   E4? .   .   .   .   .',
      '.   .   C4? .   .   .   .   .   .   .   A3? .   .   .   .   .',
      '.   .   F4? .   .   .   .   .   .   .   E4? .   .   .   .   .',
      '.   .   G4? .   .   .   .   .   .   .   F4? .   .   .   .   .',
      'D4? .   .   F4? .   .   .   .   E4? .   .   G4? .   .   .   .',
      'D4? .   .   F4? .   .   .   .   C#4? .  .   E4? .   .   .   .',
      'D4? .   .   F4? .   .   .   .   E4? .   .   G4? .   .   .   .',
      'C4? .   .   A3? .   .   .   .   A3? .   .   .   .   .   .   .'
    ),
    counter: bars(
      ...Array(4).fill('.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .'),
      '.   .   .   .   .   .   .   .   .   .   .   .   G3  -   C4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   C#4 -   E4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   G3  -   C4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   F4  -   .   .'
    ),
    drums:
      'K..hx..hK..hx..h' +
      'K..hx..hK..hx.s.' +
      'K..hx..hK..hx..h' +
      'K..hx..hK.K.x.t.' +
      'K..hS..hK..hS..h' +
      'K..hS..hK..hS.s.' +
      'K..hS..hK..hS..h' +
      'K..hS..hK..KS...',
    perc:
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '................'
  },

  // =========================================================================
  // 16. CUTSCENE - "Story Interlude" (8 bars, 92 BPM, A Minor)
  // The Blue Nile x Poets of the Fall: Intimate nocturnal piano, Rhodes & cello!
  // =========================================================================
  cutscene: {
    bpm: 92,
    loop: true,
    bassStyle: 'sub_reese',
    leadStyle: 'clean_guitar',
    chordStyle: 'rhodes_ep',
    arpStyle: 'piano_comp',
    counterStyle: 'choir_lead',
    sections: {
      A: { bassStyle: 'sub_reese', leadStyle: 'clean_guitar', chordStyle: 'rhodes_ep', arpStyle: 'piano_comp',       counterStyle: 'clean_guitar', snareStyle: 'live' },
      B: { bassStyle: 'sub_reese', leadStyle: 'sax_solo',     chordStyle: 'strings',   arpStyle: 'clean_guitar_arp', counterStyle: 'choir_lead',   snareStyle: 'live' }
    },
    kickStyle: 'soft',
    snareStyle: 'live',
    swing: 0,
    sidechainDepth: 0.10,
    reverbMix: 0.44,
    delayMix: 0.30,
    sectionFilter: [0.76, 0.80, 0.84, 0.86, 0.86, 0.90, 0.92, 0.84],
    bassVol: 0.26,
    leadVol: 0.155,
    chordVol: 0.080,
    arpVol: 0.050,
    counterVol: 0.082,
    bass: bars(
      // A: Nocturnal Blue Nile rain stillness (Am -> F -> C -> G -> Dm -> Am -> F -> E)
      'A1  -   -   -   .   .   E2? -   F1  -   -   -   .   .   C2? -',
      'C2  -   -   -   .   .   G2? -   G1  -   -   -   .   .   D2? -',
      'D2  -   -   -   .   .   A2? -   A1  -   -   -   .   .   E2? -',
      'F1  -   -   -   .   .   C2? -   E1  -   -   -   .   .   B1? -',
      // B: Warm cello & strings swell
      'A1  -   -   -   E2  -   .   .   F1  -   -   -   C2  -   .   .',
      'G1  -   -   -   D2  -   .   .   C2  -   -   -   G2  -   .   .',
      'D2  -   -   -   A2  -   .   .   F1  -   -   -   C2  -   .   .',
      'E1  -   -   -   B1  -   .   .   E1  -   -   -   B1? -   .   .'
    ),
    lead: bars(
      // A: Deep intimate baritone melody (A3-A4!)
      'A3  -   -   -   C4  E4  .   .   F4  -   -   -   .   .   .   .',
      'E4  -   -   -   C4  G3  .   .   D4  -   -   -   .   .   .   .',
      'F4  -   -   -   D4  A3  .   .   E4  -   -   -   .   .   .   .',
      'C4  -   -   -   F4  C4  .   .   E4  -   -   -   .   .   .   .',
      // B: Warm nocturnal cello/sax phrase
      'E4  -   -   -   G4  E4  .   .   A4  -   F4  -   .   .   .   .',
      'G4  -   -   -   D4  B3  .   .   E4  -   -   -   .   .   .   .',
      'F4  -   -   -   A4  D4  .   .   C4  -   F4  -   .   .   .   .',
      'E4  -   -   -   G#4 E4  .   .   E4  -   -   -   .   .   .   .'
    ),
    chord: [
      ...splitPadBar(CH.Am, CH.F),
      ...splitPadBar(CH.C, CH.G),
      ...splitPadBar(CH.Dm, CH.Am),
      ...splitPadBar(CH.F, CH.E),
      ...splitPadBar(CH.Am7, CH.F),
      ...splitPadBar(CH.G, CH.C),
      ...splitPadBar(CH.Dm, CH.F),
      ...padBar(CH.E)
    ],
    arp: bars(
      'E3? .   .   A3? .   .   .   .   C3? .   .   F3? .   .   .   .',
      'G3? .   .   C4? .   .   .   .   D3? .   .   G3? .   .   .   .',
      'A3? .   .   D4? .   .   .   .   E3? .   .   A3? .   .   .   .',
      'C3? .   .   F3? .   .   .   .   B3? .   .   G#3? .  .   .   .',
      'E3? .   A3? .   .   .   .   .   C3? .   F3? .   .   .   .   .',
      'D3? .   G3? .   .   .   .   .   E3? .   G3? .   .   .   .   .',
      'A3? .   D4? .   .   .   .   .   C3? .   F3? .   .   .   .   .',
      'B3? .   G#3? .  .   .   .   .   .   .   .   .   .   .   .   .'
    ),
    counter: bars(
      ...Array(4).fill('.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .'),
      '.   .   .   .   .   .   .   .   .   .   .   .   C4  -   A3  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   G3  -   C4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   A3  -   C4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   B3  -   .   .'
    ),
    drums:
      'K.......x.......' +
      'K.......x.......' +
      'K.......x.......' +
      'K.......x.......' +
      'K.......x.......' +
      'K.......x...k...' +
      'K.......x.......' +
      'K.......x.......',
    perc:
      '....R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '................'
  },

  // =========================================================================
  // 17. STAGE CLEAR - "Stage Clear Fanfare" (2 bars, 120 BPM, C Major, non-looping)
  // Triumphant live big-band horn & rock fanfare!
  // =========================================================================
  stage_clear: {
    bpm: 120,
    loop: false,
    bassStyle: 'funk_bass',
    leadStyle: 'horn_section',
    chordStyle: 'rhodes_ep',
    arpStyle: 'piano_comp',
    counterStyle: 'lead_guitar',
    sections: {
      A: { bassStyle: 'funk_bass', leadStyle: 'horn_section', chordStyle: 'rhythm_guitar', arpStyle: 'piano_comp', counterStyle: 'horn_section', snareStyle: 'live' },
      B: { bassStyle: 'funk_bass', leadStyle: 'horn_section', chordStyle: 'rhythm_guitar', arpStyle: 'piano_comp', counterStyle: 'lead_guitar',  snareStyle: 'live' }
    },
    kickStyle: 'acoustic_band',
    snareStyle: 'live',
    swing: 0,
    sidechainDepth: 0.14,
    reverbMix: 0.34,
    delayMix: 0.18,
    sectionFilter: [1.02, 1.06],
    bassVol: 0.30,
    leadVol: 0.175,
    chordVol: 0.082,
    arpVol: 0.050,
    counterVol: 0.10,
    bass: bars(
      'F2! -   .   F2  G1! -   .   G1  A1! -   .   A1  G1! -   B1  .',
      'C2! -   -   -   G2  -   C2! -   -   -   -   -   .   .   .   .'
    ),
    lead: bars(
      'C4! -   F4  -   G4! -   -   -   A4! -   E4  -   B4! -   .   .',
      'C5! -   -   -   -   -   .   .   .   .   .   .   .   .   .   .'
    ),
    chord: [
      CH.F, '-', '-', null, CH.G, '-', '-', null, CH.Am, '-', '-', null, CH.G, '-', '-', null,
      ...stabBar(CH.C, [0, 6], 5)
    ],
    arp: bars(
      'C4? .   .   .   D4? .   .   .   E4? .   .   .   G4? .   .   .',
      'E4? .   G4? .   .   .   .   .   .   .   .   .   .   .   .   .'
    ),
    counter: bars(
      'A3  -   .   .   B3  -   .   .   C4  -   .   .   D4  -   .   .',
      'E4! -   -   -   -   -   .   .   .   .   .   .   .   .   .   .'
    ),
    drums:
      'K..KS..tK..KS.Tt' +
      'K...K.S.K.......',
    perc:
      'C.......R.......' +
      'C...............'
  },

  // =========================================================================
  // 18. VICTORY ENDING - "Birthday Credits Jam" (16 bars, 120 BPM, C Major)
  // Roxette x NSP x TWRP x Deacon Blue: Joyful sunlit birthday credits jam!
  // =========================================================================
  victory_ending: {
    bpm: 120,
    loop: true,
    bassStyle: 'funk_bass',
    leadStyle: 'clean_guitar',
    chordStyle: 'rhodes_ep',
    arpStyle: 'piano_comp',
    counterStyle: 'sax_solo',
    sections: {
      A:  { bassStyle: 'funk_bass',        leadStyle: 'clean_guitar', chordStyle: 'rhodes_ep',     arpStyle: 'piano_comp',       counterStyle: 'sax_solo',     snareStyle: 'live' },
      A2: { bassStyle: 'funk_bass',        leadStyle: 'talkbox_lead', chordStyle: 'rhodes_ep',     arpStyle: 'funk_clav',        counterStyle: 'horn_section', snareStyle: 'gated80s' },
      B:  { bassStyle: 'picked_rock_bass', leadStyle: 'horn_section', chordStyle: 'rhythm_guitar', arpStyle: 'piano_comp',       counterStyle: 'lead_guitar',  snareStyle: 'gated80s' },
      C:  { bassStyle: 'funk_bass',        leadStyle: 'sax_solo',     chordStyle: 'rhodes_ep',     arpStyle: 'clean_guitar_arp', counterStyle: 'horn_section', snareStyle: 'live' }
    },
    kickStyle: 'acoustic_band',
    snareStyle: 'gated80s',
    swing: 0.04,
    sidechainDepth: 0.16,
    reverbMix: 0.34,
    delayMix: 0.24,
    sectionFilter: [
      0.88, 0.92, 0.94, 0.96,
      0.94, 0.98, 1.00, 1.02,
      1.02, 1.05, 1.08, 1.06,
      0.96, 1.00, 1.02, 1.00
    ],
    bassVol: 0.29,
    leadVol: 0.16,
    chordVol: 0.080,
    arpVol: 0.050,
    counterVol: 0.092,
    bass: bars(
      // A: Deacon Blue piano-stride sunlit groove (C -> G -> Am -> F)
      'C2! -   G2  .   E2  -   C2  .   G1! -   D2  .   B1  -   G1  .',
      'A1! -   E2  .   C2  -   A1  .   F2! -   C3  .   A2  -   F2  .',
      'C2! -   G2  .   E2  -   G2  .   F2! -   C3  .   A2  -   F2  .',
      'D2! -   A2  .   F2  -   D2  .   G1! -   -   -   D2  -   G1  .',
      // A2: TWRP birthday funk bounce! (C -> Am -> Dm -> G)
      'C2! -   .   C3  .   G2  E2  .   A1! -   .   A2  .   E2  G2  .',
      'D2! -   .   A2  .   F2  D2  .   G1! -   .   G2  .   D2  B1  .',
      'C2! -   .   C3  .   G2  E2  .   F2! -   .   C3  .   A2  F2  .',
      'D2! -   A2  F2  .   G1  .   .   G1! -   .   D2  .   G1  .   .',
      // B: Huge Roxette x NSP sing-along birthday chorus! (C -> G -> Am -> F -> C -> G -> F -> G)
      'C2! -   C3  .   G2  -   E2  .   G1! -   G2  .   D2  -   B1  .',
      'A1! -   A2  .   E2  -   C2  .   F2! -   C3  .   A2  -   F2  .',
      'C2! -   C3  .   G2  -   E2  .   G1! -   G2  .   D2  -   B1  .',
      'F2! -   C3  .   A2  -   F2  .   G1! -   G2  .   D2  -   B1  .',
      // C: Warm sunlit sax & Rhodes encore!
      'F2! -   C3  .   A2  -   F2  .   C2! -   G2  .   E2  -   C2  .',
      'D2! -   A2  .   F2  -   D2  .   G1! -   D2  .   B1  -   G1  .',
      'A1! -   E2  .   G2  -   E2  .   F2! -   C3  .   A2  -   F2  .',
      'G1! -   D2  .   B1  -   G1  .   C2! -   -   -   .   .   .   .'
    ),
    lead: bars(
      // A: Warm smiling birthday melody (C4-A4)
      'C4! E4  G4! -   -   -   .   .   D4  -   B3  -   .   .   .   .',
      'E4! -   -   -   C4  A3  .   .   F4  -   -   -   .   .   .   .',
      'E4! G4  C5! -   -   -   .   .   A4  -   F4  -   .   .   .   .',
      'F4! -   -   -   D4  A3  .   .   G4  -   -   -   .   .   .   .',
      // A2: Joyful TWRP talkbox hook
      'G4^ -   -   -   E4  C4  .   .   E4  -   A4  -   .   .   .   .',
      'F4^ -   -   -   D4  A3  .   .   B3  -   D4  -   .   .   .   .',
      'G4^ -   -   -   E4  C4  .   .   A4! -   F4  -   .   .   .   .',
      'F4! -   -   -   D4  -   A3  -   G4v -   .   .   .   .   .   .',
      // B: Huge sunlit sing-along celebration chorus! (C4-E5!)
      'C4! E4  G4! -   -   -   .   .   B4  -   G4  -   .   .   .   .',
      'A4! -   -   -   E4  C4  .   .   A4  -   F4  -   .   .   .   .',
      'C5! -   -   -   G4  E4  .   .   D5! B4  G4  -   .   .   .   .',
      'A4! -   -   -   C5  A4  .   .   B4! -   -   -   .   .   .   .',
      // C: Warm nostalgic sax encore!
      'A4^ -   -   -   F4  C4  .   .   G4! -   E4  -   .   .   .   .',
      'F4^ -   -   -   A4  D4  .   .   G4  -   B4  -   .   .   .   .',
      'C5^ -   -   -   A4  E4  .   .   A4! -   F4  -   .   .   .   .',
      'G4! -   -   -   D4  B3  .   .   C4v -   -   -   .   .   .   .'
    ),
    chord: [
      ...splitPadBar(CH.C, CH.G),
      ...splitPadBar(CH.Am, CH.F),
      ...splitPadBar(CH.C, CH.F),
      ...splitPadBar(CH.Dm, CH.G),
      ...splitChordBar(CH.C, [0, 6], CH.Am7, [8, 14], 1),
      ...splitChordBar(CH.Dm7, [0, 6], CH.G, [8, 14], 1),
      ...splitChordBar(CH.C, [0, 6], CH.F, [8, 14], 1),
      ...splitChordBar(CH.Dm7, [0, 4], CH.G, [8, 12], 2),
      ...splitChordBar(CH.C, [0, 6], CH.G, [8, 14], 1),
      ...splitChordBar(CH.Am, [0, 6], CH.F, [8, 14], 1),
      ...splitChordBar(CH.C, [0, 6], CH.G, [8, 14], 1),
      ...splitChordBar(CH.F, [0, 6], CH.G, [8, 12], 2),
      ...splitPadBar(CH.F, CH.C),
      ...splitPadBar(CH.Dm7, CH.G),
      ...splitPadBar(CH.Am7, CH.F),
      ...splitPadBar(CH.G, CH.C)
    ],
    arp: bars(
      // A: Deacon Blue piano-stride comping!
      'E4? .   .   G3? .   .   .   .   D4? .   .   G3? .   .   .   .',
      'C4? .   .   A3? .   .   .   .   C4? .   .   F3? .   .   .   .',
      'E4? .   .   G3? .   .   .   .   C4? .   .   A3? .   .   .   .',
      'A3? .   .   D4? .   .   .   .   B3? .   .   D4? .   .   .   .',
      // A2: Funky clav sparkle
      '.   .   G4? .   .   .   .   .   .   .   E4? .   .   .   .   .',
      '.   .   F4? .   .   .   .   .   .   .   D4? .   .   .   .   .',
      '.   .   E4? .   .   .   .   .   .   .   C4? .   .   .   .   .',
      '.   .   D4? .   .   .   .   .   .   .   B3? .   .   .   .   .',
      // B: Piano-stride celebration
      'E4? .   .   G4? .   .   .   .   D4? .   .   G4? .   .   .   .',
      'C4? .   .   E4? .   .   .   .   C4? .   .   F4? .   .   .   .',
      'E4? .   .   G4? .   .   .   .   D4? .   .   G4? .   .   .   .',
      'C4? .   .   F4? .   .   .   .   D4? .   .   B3? .   .   .   .',
      // C: Warm clean guitar farewell arps
      'C4? .   .   A3? .   .   .   .   E4? .   .   G3? .   .   .   .',
      'A3? .   .   F3? .   .   .   .   D4? .   .   B3? .   .   .   .',
      'E4? .   .   C4? .   .   .   .   C4? .   .   A3? .   .   .   .',
      'D4? .   .   B3? .   .   .   .   E4? .   .   .   .   .   .   .'
    ),
    counter: bars(
      ...Array(4).fill('.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .'),
      '.   .   .   .   .   .   .   .   .   .   .   .   C4  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   B3  -   D4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   C4  -   A4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   B3  -   D4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   C4  -   F4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   B3  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   G4  -   E4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   D4  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   C4  -   F4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   .   .'
    ),
    drums:
      'K..hS..hK..KS..h' +
      'K..hS..hK..KS.s.' +
      'K..hS..hK..KS..h' +
      'K..hS..hK.K.S.t.' +
      'K..KS..hK..KS..h' +
      'K..KS..hK..KS.s.' +
      'K..KS..hK..KS..h' +
      'K..KS..hK.K.fTt.' +
      'K..KS...K.K.S...' +
      'K..KS...K.K.S.t.' +
      'K..KS...K.K.S...' +
      'K..KS...K.K.fTt.' +
      'K..hS..hK..hS..h' +
      'K..hS..hK..hS.t.' +
      'K..hS..hK..hS..h' +
      'K..hS..hK..KS...',
    perc:
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      'C...P.......P...' +
      '....P.......P...' +
      '....P.......P...' +
      '....P.......P...' +
      'C...w.......w...' +
      '....w.......w...' +
      '....w.......w...' +
      '....w.......w...' +
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '................'
  },

  // =========================================================================
  // 19. GAME OVER - "Game Over" (2 bars, 88 BPM, C Minor, non-looping)
  // Warm noir Rhodes, clean guitar & muted horn lament!
  // =========================================================================
  game_over: {
    bpm: 88,
    loop: false,
    bassStyle: 'sub_reese',
    leadStyle: 'sax_solo',
    chordStyle: 'rhodes_ep',
    arpStyle: 'clean_guitar_arp',
    counterStyle: 'clean_guitar',
    sections: {
      A: { bassStyle: 'sub_reese', leadStyle: 'sax_solo', chordStyle: 'rhodes_ep', arpStyle: 'clean_guitar_arp', counterStyle: 'clean_guitar', snareStyle: 'live' },
      B: { bassStyle: 'sub_reese', leadStyle: 'sax_solo', chordStyle: 'rhodes_ep', arpStyle: 'clean_guitar_arp', counterStyle: 'clean_guitar', snareStyle: 'live' }
    },
    kickStyle: 'soft',
    snareStyle: 'live',
    swing: 0,
    sidechainDepth: 0.08,
    reverbMix: 0.44,
    delayMix: 0.28,
    sectionFilter: [0.84, 0.74],
    bassVol: 0.27,
    leadVol: 0.16,
    chordVol: 0.082,
    arpVol: 0.048,
    counterVol: 0.085,
    bass: bars(
      'C2  -   -   -   A#1 -   -   -   G#1 -   -   -   G1  -   -   -',
      'C2  -   -   -   -   -   -   -   .   .   .   .   .   .   .   .'
    ),
    lead: bars(
      'G4  -   -   -   F4  -   D#4 -   D#4 -   D4  -   .   .   .   .',
      'C4  -   -   -   -   -   .   .   .   .   .   .   .   .   .   .'
    ),
    chord: [
      ...splitPadBar(CH.Cm7, CH.Ab),
      ...stabBar(CH.Cm, [0], 7)
    ],
    arp: bars(
      'G3? .   .   D#4? .  .   .   .   D#4? .  .   C4? .   .   .   .',
      'G3? .   D#3? .  .   .   .   .   .   .   .   .   .   .   .   .'
    ),
    counter: bars(
      '.   .   .   .   .   .   .   .   C4  -   .   .   .   .   .   .',
      'D#4 -   -   -   -   -   .   .   .   .   .   .   .   .   .   .'
    ),
    drums:
      'K.......x.......' +
      'K...............',
    perc:
      '....R.......R...' +
      'C...............'
  },

  // =========================================================================
  // 20. SPIRE ASCENT - "Spire Overdrive Ascent" (16 bars, 142 BPM, F#m -> A Maj)
  // The Prodigy x Roxette x Metal Slug: Breakbeat ignition -> huge A-major shmup anthem!
  // =========================================================================
  spire_ascent: {
    bpm: 142,
    loop: true,
    bassStyle: 'picked_rock_bass',
    leadStyle: 'lead_guitar',
    chordStyle: 'power_chords',
    arpStyle: 'pluck',
    counterStyle: 'horn_section',
    sections: {
      A:  { bassStyle: 'acid',             leadStyle: 'synth',        chordStyle: 'power_chords',  arpStyle: 'acid_seq',   counterStyle: 'lead_guitar',  snareStyle: 'breakbeat' },
      A2: { bassStyle: 'picked_rock_bass', leadStyle: 'horn_section', chordStyle: 'rhythm_guitar', arpStyle: 'brass_riff', counterStyle: 'lead_guitar',  snareStyle: 'breakbeat' },
      B:  { bassStyle: 'picked_rock_bass', leadStyle: 'horn_section', chordStyle: 'rhythm_guitar', arpStyle: 'piano_comp', counterStyle: 'lead_guitar',  snareStyle: 'live' },
      C:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'strings',       arpStyle: 'piano_comp', counterStyle: 'horn_section', snareStyle: 'live' }
    },
    kickStyle: 'rock',
    snareStyle: 'breakbeat',
    swing: 0,
    sidechainDepth: 0.22,
    reverbMix: 0.30,
    delayMix: 0.22,
    sectionFilter: [
      0.88, 0.92, 0.96, 1.00,
      0.96, 1.00, 1.04, 1.06,
      1.02, 1.06, 1.08, 1.08,
      1.00, 1.04, 1.06, 1.04
    ],
    bassVol: 0.30,
    leadVol: 0.16,
    chordVol: 0.080,
    arpVol: 0.046,
    counterVol: 0.095,
    bass: bars(
      // A: Breakbeat ignition climb (F#m -> D -> E -> C#m)
      'F#1! -  C#2 .   A1  -   F#1 .   D2! -   A2  .   F#2 -   D2  .',
      'E2! -   B2  .   G#2 -   E2  .   C#2! -  G#2 .   E2  -   C#2 .',
      'F#1! -  C#2 .   A1  -   F#1 .   D2! -   A2  .   F#2 -   D2  .',
      'B1! -   F#2 .   D2  -   B1  .   E2! -   -   -   B2  -   E2  .',
      // A2: Rising clouds tension (F#m -> A -> D -> E)
      'F#1! -  F#2 .   C#2 -   A1  .   A1! -   A2  .   E2  -   C#2 .',
      'D2! -   D3  .   A2  -   F#2 .   E2! -   E3  .   B2  -   G#2 .',
      'F#1! -  F#2 .   C#2 -   A1  .   B1! -   F#2 .   D2  -   B1  .',
      'D2! -   A2  .   F#2 -   D2  .   E2! -   .   B2  .   E2  .   .',
      // B: HUGE warm A-major vertical shmup anthem! (A -> E -> F#m -> D -> A -> E -> D -> E)
      'A1! -   A2  .   E2  -   C#2 .   E2! -   E3  .   B2  -   G#2 .',
      'F#1! -  F#2 .   C#2 -   A1  .   D2! -   D3  .   A2  -   F#2 .',
      'A1! -   A2  .   E2  -   C#2 .   E2! -   E3  .   B2  -   G#2 .',
      'D2! -   A2  .   F#2 -   D2  .   E2! -   B2  .   G#2 -   E2  .',
      // C: Heroic twin-guitar & brass skyward finale!
      'D2! -   A2  .   F#2 -   D2  .   E2! -   B2  .   G#2 -   E2  .',
      'F#1! -  C#2 .   A1  -   F#1 .   A1! -   E2  .   C#2 -   A1  .',
      'B1! -   F#2 .   D2  -   B1  .   D2! -   A2  .   F#2 -   D2  .',
      'E2! -   B2  .   G#2 -   E2  .   E2! -   -   -   .   .   .   .'
    ),
    lead: bars(
      // A: Tense driving F#m climb (F#3-C#5)
      'F#3! A3  C#4! -   -   -   .   .   D4  -   A3  -   .   .   .   .',
      'B3! -   -   -   G#3 E3  .   .   G#3 -   -   -   .   .   .   .',
      'F#3! A3  C#4! -   -   -   .   .   F#4! -   D4  -   .   .   .   .',
      'D4! -   -   -   B3  F#3 .   .   B3  -   -   -   .   .   .   .',
      // A2: Rising war brass climb
      'F#4! -   -   -   C#4 A3  .   .   E4! -   C#4 -   .   .   .   .',
      'F#4! -   -   -   D4  A3  .   .   B4! -   G#4 -   .   .   .   .',
      'A4! -   -   -   F#4 C#4 .   .   D4  -   F#4 -   .   .   .   .',
      'A4! -   -   -   F#4 -   D4  -   G#4v -  .   .   .   .   .   .',
      // B: Huge warm A-major sky anthem! (A3-E5!)
      'A4! -   -   -   E4  C#4 .   .   B4! -   G#4 -   .   .   .   .',
      'A4! -   -   -   F#4 C#4 .   .   F#4 -   D4  -   .   .   .   .',
      'C#5! -   -   -   A4  E4  .   .   B4! -   G#4 -   .   .   .   .',
      'A4! -   -   -   F#4 D4  .   .   B4! -   -   -   .   .   .   .',
      // C: Heroic skyward twin-guitar solo!
      'F#4^ -   -   -   A4  D5  .   .   B4! -   G#4 -   .   .   .   .',
      'C#5^ -   -   -   A4  F#4 .   .   E5! -   C#5 -   .   .   .   .',
      'B4^ -   -   -   F#4 D4  .   .   A4! -   F#4 -   .   .   .   .',
      'B4! -   -   -   G#4 E4  .   .   B4v -   -   -   .   .   .   .'
    ),
    chord: [
      ...splitChordBar(CH.Fsm5, [0, 6], CH.D5, [8, 14], 1),
      ...splitChordBar(CH.E5, [0, 6], CH.Cs5, [8, 14], 1),
      ...splitChordBar(CH.Fsm5, [0, 6], CH.D5, [8, 14], 1),
      ...splitChordBar(CH.Bm, [0, 6], CH.E5, [8, 12], 2),
      ...splitChordBar(CH.Fsm5, [0, 6], CH.A5, [8, 14], 1),
      ...splitChordBar(CH.D5, [0, 6], CH.E5, [8, 14], 1),
      ...splitChordBar(CH.Fsm5, [0, 6], CH.Bm, [8, 14], 1),
      ...splitChordBar(CH.D5, [0, 6], CH.E, [8, 12], 2),
      ...splitChordBar(CH.A, [0, 6], CH.E, [8, 14], 1),
      ...splitChordBar(CH.Fsm, [0, 6], CH.D, [8, 14], 1),
      ...splitChordBar(CH.A, [0, 6], CH.E, [8, 14], 1),
      ...splitChordBar(CH.D, [0, 6], CH.E, [8, 12], 2),
      ...splitPadBar(CH.D, CH.E),
      ...splitPadBar(CH.Fsm, CH.A),
      ...splitPadBar(CH.Bm, CH.D),
      ...padBar(CH.E)
    ],
    arp: bars(
      'F#3? .  .   C#4? .  .   .   .   D3? .   .   A3? .   .   .   .',
      'E3? .   .   B3? .   .   .   .   C#3? .  .   G#3? .  .   .   .',
      'F#3? .  .   A3? .   .   .   .   D3? .   .   A3? .   .   .   .',
      'D3? .   .   F#3? .  .   .   .   E3? .   .   B3? .   .   .   .',
      'F#4\' .  .   .   .   .   .   .   E4\' .   .   .   .   .   .   .',
      'D4\' .   .   .   .   .   .   .   E4\' .   .   .   .   .   .   .',
      'F#4\' .  .   .   .   .   .   .   D4\' .   .   .   .   .   .   .',
      'A3\' .   .   .   .   .   .   .   B3\' .   .   .   .   .   .   .',
      'C#4? .  .   E4? .   .   .   .   B3? .   .   E4? .   .   .   .',
      'C#4? .  .   F#4? .  .   .   .   A3? .   .   D4? .   .   .   .',
      'C#4? .  .   E4? .   .   .   .   B3? .   .   E4? .   .   .   .',
      'A3? .   .   D4? .   .   .   .   B3? .   .   G#3? .  .   .   .',
      'A3? .   .   F#4? .  .   .   .   B3? .   .   G#4? .  .   .   .',
      'C#4? .  .   F#4? .  .   .   .   C#4? .  .   E4? .   .   .   .',
      'D4? .   .   F#4? .  .   .   .   A3? .   .   F#4? .  .   .   .',
      'B3? .   .   G#3? .  .   .   .   .   .   .   .   .   .   .   .'
    ),
    counter: bars(
      ...Array(4).fill('.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .'),
      '.   .   .   .   .   .   .   .   .   .   .   .   C#4 -   A3  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   G#4 -',
      '.   .   .   .   .   .   .   .   .   .   .   .   F#4 -   B3  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   B3  -   E4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   G#4 -',
      '.   .   .   .   .   .   .   .   .   .   .   .   F#4 -   A4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   B3  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   G#4 -   E4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   B4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   A4  -   E4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   A4  -   F#4 -',
      '.   .   .   .   .   .   .   .   .   .   .   .   G#4 -   .   .'
    ),
    drums:
      'K.K.S..sK.K.S..h' +
      'K.K.S..sK.K.S.t.' +
      'K.K.S..sK.K.S..h' +
      'K.K.S..sK.K.fTt.' +
      'K..KS.s.K.K.S..h' +
      'K..KS.s.K.K.S.t.' +
      'K..KS.s.K.K.S..h' +
      'K..KS.s.K.K.fTt.' +
      'K..KS...K.K.S...' +
      'K..KS...K.K.S.t.' +
      'K..KS...K.K.S...' +
      'K..KS...K.K.fTt.' +
      'K..KS...K..KS...' +
      'K..KS...K..KS.t.' +
      'K..KS...K..KS...' +
      'K..KS...f.T.t...',
    perc:
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      'C...w.......w...' +
      '....w.......w...' +
      '....w.......w...' +
      '....w.......w...' +
      'C...w.......w...' +
      '....w.......w...' +
      '....w.......w...' +
      '....w.......w...' +
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '................'
  },

  // =========================================================================
  // 21. COLOSSUS ARENA - "Titan of the Rift" (16 bars, 132 BPM, D Minor)
  // Metal Slug "Steel Beast" x Old Gods of Asgard: Drop-D titan stomp & war horns!
  // =========================================================================
  colossus_arena: {
    bpm: 132,
    loop: true,
    bassStyle: 'picked_rock_bass',
    leadStyle: 'lead_guitar',
    chordStyle: 'rhythm_guitar',
    arpStyle: 'clean_guitar_arp',
    counterStyle: 'horn_section',
    sections: {
      A:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'rhythm_guitar', arpStyle: 'clean_guitar_arp', counterStyle: 'horn_section', snareStyle: 'live' },
      A2: { bassStyle: 'picked_rock_bass', leadStyle: 'horn_section', chordStyle: 'hammond_organ', arpStyle: 'brass_riff',       counterStyle: 'lead_guitar',  snareStyle: 'live' },
      B:  { bassStyle: 'picked_rock_bass', leadStyle: 'horn_section', chordStyle: 'strings',       arpStyle: 'piano_comp',       counterStyle: 'lead_guitar',  snareStyle: 'live' },
      C:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'hammond_organ', arpStyle: 'brass_riff',       counterStyle: 'horn_section', snareStyle: 'live' }
    },
    kickStyle: 'rock',
    snareStyle: 'live',
    swing: 0,
    sidechainDepth: 0.20,
    reverbMix: 0.34,
    delayMix: 0.22,
    sectionFilter: [
      0.88, 0.92, 0.96, 1.00,
      0.96, 1.00, 1.04, 1.06,
      1.02, 1.06, 1.08, 1.06,
      0.94, 0.98, 1.04, 1.06
    ],
    bassVol: 0.31,
    leadVol: 0.165,
    chordVol: 0.082,
    arpVol: 0.046,
    counterVol: 0.095,
    bass: bars(
      // A: Crushing drop-D Old Gods of Asgard colossal stomp (Dm -> Eb -> Bb -> A)
      'D2! -   A2  .   F2  -   D2  .   Eb2! -  A#2 .   G2  -   D#2 .',
      'Bb1! -  F2  .   D2  -   Bb1 .   A1! -   E2  .   C#2 -   A1  .',
      'D2! -   A2  .   F2  -   D2  .   C2! -   G2  .   E2  -   C2  .',
      'Bb1! -  F2  .   D2  -   Bb1 .   A1! -   -   -   E2  -   A1  .',
      // A2: Metal Slug armored counterattack (Dm -> Bb -> Gm -> A)
      'D2! -   D3  .   A2  -   F2  .   Bb1! -  Bb2 .   F2  -   D2  .',
      'G1! -   G2  .   D2  -   A#1 .   A1! -   A2  .   E2  -   C#2 .',
      'D2! -   D3  .   A2  -   F2  .   C2! -   C3  .   G2  -   E2  .',
      'Bb1! -  F2  .   D2  -   Bb1 .   A1! -   .   E2  .   A1  .   .',
      // B: Colossal orchestral-metal chorus! (Bb -> C -> Dm -> F -> Gm -> Dm -> Bb -> A)
      'Bb1! -  F2  .   Bb2 -   F2  .   C2! -   G2  .   C3  -   G2  .',
      'D2! -   A2  .   D3  -   A2  .   F2! -   C3  .   A2  -   F2  .',
      'G1! -   D2  .   G2  -   D2  .   D2! -   A2  .   F2  -   D2  .',
      'Bb1! -  F2  .   D2  -   Bb1 .   A1! -   E2  .   C#2 -   A1  .',
      // C: Bars 13-14 crushing half-time titan stomp -> Bars 15-16 twin-guitar finale!
      'D2! -   -   -   .   .   A2  -   Eb2! -  -   -   .   .   A#2 -',
      'Bb1! -  -   -   .   .   F2  -   A1! -   -   -   .   .   E2  -',
      'D2! -   A2  .   F2  -   D2  .   C2! -   G2  .   E2  -   C2  .',
      'Bb1! -  F2  .   G1  -   D2  .   A1! -   -   -   .   .   .   .'
    ),
    lead: bars(
      // A: Dark drop-D heavy guitar riff (D3-A4)
      'D4! -   -   -   F4  A4  .   .   G4  -   D#4 -   .   .   .   .',
      'F4! -   -   -   D4  A#3 .   .   E4  -   -   -   .   .   .   .',
      'D4! -   -   -   F4  A4  .   .   G4  -   E4  -   .   .   .   .',
      'F4! -   -   -   D4  A#3 .   .   E4v -   -   -   .   .   .   .',
      // A2: Heroic Metal Slug armored brass theme!
      'D4! F4  A4! -   -   -   .   .   F4  -   D4  -   .   .   .   .',
      'G4! -   -   -   A#4 G4  .   .   A4  -   -   -   .   .   .   .',
      'D5! -   -   -   A4  F4  .   .   C5! -   G4  -   .   .   .   .',
      'A#4! -  -   -   F4  -   D4  -   A4v -   .   .   .   .   .   .',
      // B: Colossal warm brass & choir chorus (D4-E5!)
      'F4! -   -   -   A#4 F4  .   .   G4! -   C5  -   .   .   .   .',
      'A4! -   -   -   D5! A4  .   .   C5  -   A4  -   .   .   .   .',
      'A#4! -   -   -   G4  D4  .   .   A4! -   F4  -   .   .   .   .',
      'D5! -   -   -   A#4 F4  .   .   E5! -   -   -   .   .   .   .',
      // C: Half-time titan impact -> singing twin-guitar finale!
      'D4! -   -   -   A4  -   .   .   G4! -   -   -   D#4 -   .   .',
      'F4! -   -   -   D4  -   .   .   E4! -   -   -   A4  -   .   .',
      'A4^ -   -   -   D5  A4  .   .   C5! -   G4  -   .   .   .   .',
      'A#4! -   -   -   G4  D4  .   .   A4v -   -   -   .   .   .   .'
    ),
    chord: [
      ...splitChordBar(CH.Dm5, [0, 6], CH.Eb5, [8, 14], 1),
      ...splitChordBar(CH.Bb5, [0, 6], CH.A5, [8, 14], 1),
      ...splitChordBar(CH.Dm5, [0, 6], CH.C5, [8, 14], 1),
      ...splitChordBar(CH.Bb5, [0, 6], CH.A5, [8, 12], 2),
      ...splitPadBar(CH.Dm, CH.Bb),
      ...splitPadBar(CH.Gm, CH.A),
      ...splitPadBar(CH.Dm, CH.C),
      ...splitPadBar(CH.Bb, CH.A),
      ...splitPadBar(CH.Bb, CH.C),
      ...splitPadBar(CH.Dm, CH.F),
      ...splitPadBar(CH.Gm, CH.Dm),
      ...splitPadBar(CH.Bb, CH.A),
      ...splitPadBar(CH.Dm, CH.Eb),
      ...splitPadBar(CH.Bb, CH.A),
      ...splitPadBar(CH.Dm, CH.C),
      ...splitPadBar(CH.Bb, CH.A)
    ],
    arp: bars(
      // A: Eerie clean guitar echoing over the giant
      'D4? .   .   A3? .   .   .   .   D#4? .  .   A#3? .  .   .   .',
      'D4? .   .   F3? .   .   .   .   E4? .   .   A3? .   .   .   .',
      'D4? .   .   A3? .   .   .   .   C4? .   .   G3? .   .   .   .',
      'D4? .   .   F3? .   .   .   .   E4? .   .   A3? .   .   .   .',
      // A2: Sparse brass punches
      'D4\' .   .   .   .   .   .   .   D4\' .   .   .   .   .   .   .',
      'G3\' .   .   .   .   .   .   .   E4\' .   .   .   .   .   .   .',
      'D4\' .   .   .   .   .   .   .   E4\' .   .   .   .   .   .   .',
      'D4\' .   .   .   .   .   .   .   E4\' .   .   .   .   .   .   .',
      // B: Piano comp under orchestral metal chorus
      'F3? .   .   D4? .   .   .   .   G3? .   .   E4? .   .   .   .',
      'A3? .   .   F4? .   .   .   .   C4? .   .   F4? .   .   .   .',
      'G3? .   .   D4? .   .   .   .   A3? .   .   F4? .   .   .   .',
      'F3? .   .   D4? .   .   .   .   E3? .   .   A3? .   .   .   .',
      // C: Colossal brass impacts
      'D4\' .   .   .   .   .   .   .   D#4\' .  .   .   .   .   .   .',
      'D4\' .   .   .   .   .   .   .   C#4\' .  .   .   .   .   .   .',
      'D4\' .   .   .   .   .   .   .   E4\' .   .   .   .   .   .   .',
      'D4\' .   .   .   .   .   .   .   .   .   .   .   .   .   .   .'
    ),
    counter: bars(
      ...Array(4).fill('.   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .'),
      '.   .   .   .   .   .   .   .   .   .   .   .   F4  -   A#4 -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   C#4 -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   A4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   G4  -   E4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   F4  -   C4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   F4  -   D4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   C#4 -   A4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   A#4 -   G4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   C#4 -',
      '.   .   .   .   .   .   .   .   .   .   .   .   G4  -   E4  -',
      '.   .   .   .   .   .   .   .   .   .   .   .   E4  -   .   .'
    ),
    drums:
      // A: Colossal war-tom stomp!
      'K..KS.T.K.t.S...' +
      'K..KS.T.K.t.S.t.' +
      'K..KS.T.K.t.S...' +
      'K..KS.T.K.K.fTt.' +
      // A2: Armored counterattack
      'K..KS.s.K.K.S...' +
      'K..KS.s.K.K.S.t.' +
      'K..KS.s.K.K.S...' +
      'K..KS.s.K.K.fTt.' +
      // B: Orchestral-metal chorus
      'K.K.S...K.K.S...' +
      'K.K.S...K.K.S.t.' +
      'K.K.S...K.K.S...' +
      'K.K.S...K.K.fTt.' +
      // C: Half-time stomp -> twin-guitar surge!
      'K...T...S...t...' +
      'K...T...S...Tt..' +
      'K.K.S.s.K.K.S.s.' +
      'K..KS...f.T.t...',
    perc:
      'C...R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      '....R.......R...' +
      'C...b.......b...' +
      '....b.......b...' +
      '....b.......b...' +
      '....b.......b...' +
      'C...w.......w...' +
      '....w.......w...' +
      '....w.......w...' +
      '....w.......w...' +
      'C...............' +
      '................' +
      '....w.......w...' +
      '................'
  }
};

export const TRACKS: Record<string, TrackData> = {};
for (const [key, spec] of Object.entries(RAW_TRACKS)) {
  TRACKS[key] = compileTrack(spec);
}

export const MUSIC_TRACK_CATALOG: MusicCatalogItem[] = [
  { id: 'title', title: 'Neon Rain Anthem', world: 'Global', bpm: RAW_TRACKS.title.bpm, mood: 'Blue Nile Rain -> PSB Synth-Pop -> NSP Anthem', bars: TRACKS.title.bars, inspiration: 'The Blue Nile / Pet Shop Boys / NSP' },
  { id: 'select', title: 'Player Select Funk', world: 'Global', bpm: RAW_TRACKS.select.bpm, mood: 'Chill Slap-Bass, Velvety Rhodes & Talkbox', bars: TRACKS.select.bars, inspiration: 'TWRP / NSP' },
  { id: 'glasgow_street', title: 'Sauchiehall Brass & Grit', world: 'W1 Glasgow', bpm: RAW_TRACKS.glasgow_street.bpm, mood: "'80s Glasgow Chorus Guitar, Soul & Arena Chorus", bars: TRACKS.glasgow_street.bars, inspiration: 'Simple Minds / Roxette / Deacon Blue / Metal Slug' },
  { id: 'glasgow_subway', title: 'Clockwork Subcrawl Express', world: 'W1 Glasgow', bpm: RAW_TRACKS.glasgow_subway.bpm, mood: 'Jangly Indie, Melodic P-Bass & Shoegaze Fuzz', bars: TRACKS.glasgow_subway.bars, inspiration: 'Orange Juice / Dogstar / The Jesus and Mary Chain' },
  { id: 'berlin_street', title: 'Kotti Midnight Funk', world: 'W2 Berlin', bpm: RAW_TRACKS.berlin_street.bpm, mood: 'Nocturnal Euro-Disco Bass, Rhodes & Sax/Talkbox', bars: TRACKS.berlin_street.bars, inspiration: 'Pet Shop Boys / TWRP' },
  { id: 'berlin_club', title: 'Concrete Acid 140', world: 'W2 Berlin', bpm: RAW_TRACKS.berlin_club.bpm, mood: 'UK Big-Beat Breakbeat, Warm 303 & Punk Riffs', bars: TRACKS.berlin_club.bars, inspiration: 'The Prodigy' },
  { id: 'corvid_sanctuary', title: 'Parliament of Ravens', world: 'W2 Berlin', bpm: RAW_TRACKS.corvid_sanctuary.bpm, mood: 'Baritone Clean-Guitar Ballad -> Alt-Rock Swell', bars: TRACKS.corvid_sanctuary.bars, inspiration: 'Poets of the Fall' },
  { id: 'baki_arena', title: 'Underground Fight Dome', world: 'W2 Berlin', bpm: RAW_TRACKS.baki_arena.bpm, mood: 'Big-Beat Breakbeat-Rock & War Brass', bars: TRACKS.baki_arena.bars, inspiration: 'The Prodigy / Metal Slug' },
  { id: 'yujiro_ogre', title: 'The Ogre Descends', world: 'W2 Berlin', bpm: RAW_TRACKS.yujiro_ogre.bpm, mood: 'Heavy Hammond Organ & Distorted Guitar Duel', bars: TRACKS.yujiro_ogre.bars, inspiration: 'Poets of the Fall (Old Gods of Asgard)' },
  { id: 'rift_highway', title: 'Rift Highway Overdrive', world: 'W2-R Race', bpm: RAW_TRACKS.rift_highway.bpm, mood: 'Joyride Rock-Funk, Warm Brass & Guitar Chorus', bars: TRACKS.rift_highway.bars, inspiration: 'Roxette / TWRP / OutRun' },
  { id: 'fantasy_zelda', title: 'Emerald Ruins Adventure', world: 'W3 Fantasy', bpm: RAW_TRACKS.fantasy_zelda.bpm, mood: 'Live-Band JRPG Brass, Harp & Guitar Adventure', bars: TRACKS.fantasy_zelda.bars, inspiration: 'NSP / Simple Minds / Metal Slug' },
  { id: 'fantasy_airship', title: 'Crystal Sky Dreadnought', world: 'W3 Fantasy', bpm: RAW_TRACKS.fantasy_airship.bpm, mood: 'Breezy Sky Pop-Rock, Alt-Bass & Hammond Organ', bars: TRACKS.fantasy_airship.bars, inspiration: 'Roxette / Dogstar / Metal Slug' },
  { id: 'spire_ascent', title: 'Spire Overdrive Ascent', world: 'W3-R Ascent', bpm: RAW_TRACKS.spire_ascent.bpm, mood: 'Breakbeat Ignition -> A-Major Shmup Anthem', bars: TRACKS.spire_ascent.bars, inspiration: 'The Prodigy / Roxette / Metal Slug' },
  { id: 'colossus_arena', title: 'Titan of the Rift', world: 'Roaming Boss', bpm: RAW_TRACKS.colossus_arena.bpm, mood: 'Drop-D Titan Stomp, War Horns & Twin Guitars', bars: TRACKS.colossus_arena.bars, inspiration: 'Poets of the Fall (Old Gods of Asgard) / Metal Slug' },
  { id: 'boss', title: 'Iron Slug Showdown', world: 'Combat', bpm: RAW_TRACKS.boss.bpm, mood: 'Heavy Rock Kit, Marshall Guitar & Steel Brass', bars: TRACKS.boss.bars, inspiration: 'Metal Slug / Old Gods of Asgard' },
  { id: 'final_boss', title: 'Empress of Retcon', world: 'W3 Fantasy', bpm: RAW_TRACKS.final_boss.bpm, mood: 'Cathedral Hammond, Symphonic Strings & Dark Rock', bars: TRACKS.final_boss.bars, inspiration: 'Poets of the Fall / Pet Shop Boys / NSP' },
  { id: 'banter_groove', title: 'Grump Lounge Funk', world: 'Story', bpm: RAW_TRACKS.banter_groove.bpm, mood: 'Ultra-Spacious Space-Funk & Indie Guitar Lounge', bars: TRACKS.banter_groove.bars, inspiration: 'TWRP / Orange Juice' },
  { id: 'cutscene', title: 'Story Interlude', world: 'Story', bpm: RAW_TRACKS.cutscene.bpm, mood: 'Intimate Nocturnal Piano, Rhodes & Warm Cello', bars: TRACKS.cutscene.bars, inspiration: 'The Blue Nile / Poets of the Fall' },
  { id: 'stage_clear', title: 'Stage Clear Fanfare', world: 'Jingle', bpm: RAW_TRACKS.stage_clear.bpm, mood: 'Triumphant Live Big-Band Horn Fanfare', bars: TRACKS.stage_clear.bars, inspiration: 'NSP / TWRP' },
  { id: 'victory_ending', title: 'Birthday Credits Jam', world: 'Ending', bpm: RAW_TRACKS.victory_ending.bpm, mood: 'Sunlit Birthday Pop-Rock, Sax & Piano-Stride Jam', bars: TRACKS.victory_ending.bars, inspiration: 'Roxette / NSP / TWRP / Deacon Blue' },
  { id: 'game_over', title: 'Game Over', world: 'Jingle', bpm: RAW_TRACKS.game_over.bpm, mood: 'Warm Noir Rhodes, Clean Guitar & Muted Horn', bars: TRACKS.game_over.bars, inspiration: 'Poets of the Fall / The Blue Nile' }
];
