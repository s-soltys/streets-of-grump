import type { MusicTrack } from '../types/game';

/**
 * Streets of Grump - v2.1 "Metal Slug / Modern Arcade Band + '80s/Alt Homage" Soundtrack (21 Tracks)
 *
 * Upgraded to full 16-bar (256-step, 24-38s) live-band multi-section journeys
 * (A Groove -> A2 Lift -> B Big Chorus -> C Solo/Bridge -> Turnaround):
 * - Composable note articulation syntax:
 *   `!` accent, `?` ghost/soft, `~` legato pitch slide/hammer-on,
 *   `^` blues bend / horn scoop up, `v` big-band brass fall / guitar dive,
 *   `'` staccato / palm-muted chug.
 * - Extended jazz-funk, '80s synth-pop, arena pop-rock, alt-rock, and rave harmony.
 * - Live arcade band & '80s/rave timbres: big-band horn sections, tube-amp lead/rhythm guitars,
 *   stereo-chorus clean guitar & arps, 4-vowel parallel-bandpass talkbox, diode-driven 303 acid,
 *   finger/slap electric bass, Rhodes EP, Hammond B3 rotary organ, solo sax, Clavinet,
 *   3 snare characters (`live`, `gated80s`, `breakbeat`), plus rimshots (`x`), flams (`f`),
 *   timbales (`m`), congas (`g`), cowbell (`b`), and ride bell (`w`).
 * - 100% compatible with live Classic 16-Bit YM2612 FM A/B switching.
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
   * 16-piece live arcade band drum/percussion legend:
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
        vel = 1.24;
        accent = true;
      } else if (ch === '?') {
        vel = 0.54;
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

const restBar = (bars = 1): null[] => new Array<null>(bars * 16).fill(null);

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

/** 4-beat precision chord bar (supports 3- and 4-chord-per-bar progressions with zero root clashes). */
const quarterChordBar = (
  c0: string[],
  c1: string[],
  c2: string[],
  c3: string[],
  tieLen = 3
): ChordToken[] => {
  const bar: ChordToken[] = new Array(16).fill(null);
  const chords = [c0, c1, c2, c3];
  for (let q = 0; q < 4; q++) {
    const start = q * 4;
    bar[start] = chords[q];
    for (let t = 1; t <= tieLen && t < 4; t++) {
      bar[start + t] = '-';
    }
  }
  return bar;
};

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
  const bars = Math.max(1, Math.round(length / 16));
  const defaultFilter = new Array(bars).fill(1.0);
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
    bars,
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
// Extended Jazz-Funk, Fusion & Rock Chord Dictionary (3-4 voice Pi-safe shells)
// ---------------------------------------------------------------------------

const CH = {
  C: ['C3', 'E3', 'G3'],
  Cmaj7: ['C3', 'E3', 'G3', 'B3'],
  Cmaj9: ['C3', 'E3', 'B3', 'D4'],
  C13: ['C3', 'A#3', 'E4', 'A4'],
  Cm: ['C3', 'D#3', 'G3'],
  Cm7: ['C3', 'D#3', 'G3', 'A#3'],
  Cm9: ['C3', 'D#3', 'A#3', 'D4'],
  Csm: ['C#3', 'E3', 'G#3'],
  Csm7: ['C#3', 'E3', 'G#3', 'B3'],
  Cs7s9: ['C#3', 'F3', 'B3', 'E4'],
  D: ['D3', 'F#3', 'A3'],
  Dmaj9: ['D3', 'F#3', 'C#4', 'E4'],
  D6: ['D3', 'F#3', 'A3', 'B3'],
  D7: ['D3', 'F#3', 'A3', 'C4'],
  D13: ['D3', 'F#3', 'C4', 'B4'],
  D7s9: ['D3', 'F#3', 'C4', 'F4'],
  Dsus4: ['D3', 'G3', 'A3', 'D4'],
  Dm: ['D3', 'F3', 'A3'],
  Dm7: ['D3', 'F3', 'A3', 'C4'],
  Dm9: ['D3', 'F3', 'A3', 'E4'],
  Dm11: ['D3', 'F3', 'C4', 'G4'],
  Eb: ['D#3', 'G3', 'A#3'],
  Ebmaj9: ['D#3', 'G3', 'D4', 'F4'],
  EbBb: ['A#2', 'D#3', 'G3'],
  E: ['E3', 'G#3', 'B3'],
  E7: ['E3', 'G#3', 'B3', 'D4'],
  E7s9: ['E3', 'G#3', 'D4', 'G4'],
  E7b9: ['E3', 'G#3', 'D4', 'F4'],
  Esus4: ['E3', 'A3', 'B3', 'E4'],
  Em: ['E3', 'G3', 'B3'],
  Em7: ['E3', 'G3', 'B3', 'D4'],
  Em9: ['E3', 'G3', 'B3', 'F#4'],
  Em11: ['E3', 'G3', 'D4', 'A4'],
  Em7b5: ['E3', 'G3', 'A#3', 'D4'],
  F: ['F3', 'A3', 'C4'],
  Fm: ['F3', 'G#3', 'C4'],
  Fm9: ['F2', 'G#2', 'D#3', 'G3'],
  Fmaj7: ['F3', 'A3', 'C4', 'E4'],
  Fmaj9: ['F2', 'A2', 'E3', 'G3'],
  F13: ['F2', 'D#3', 'A3', 'D4'],
  Fsm: ['F#3', 'A3', 'C#4'],
  Fsm7: ['F#3', 'A3', 'C#4', 'E4'],
  Fsm9: ['F#2', 'A2', 'E3', 'G#3'],
  Fsm7b5: ['F#2', 'A2', 'C3', 'E3'],
  G: ['G3', 'B3', 'D4'],
  Gmaj9: ['G2', 'B2', 'F#3', 'A3'],
  G6: ['G3', 'B3', 'D4', 'E4'],
  G7: ['G3', 'B3', 'D4', 'F4'],
  G13: ['G2', 'F3', 'B3', 'E4'],
  G7s9: ['G3', 'B3', 'F4', 'A#4'],
  G7b9: ['G2', 'B2', 'F3', 'G#3'],
  Gsus4: ['G2', 'C3', 'D3', 'G3'],
  Gm: ['G3', 'A#3', 'D4'],
  Gm7: ['G3', 'A#3', 'D4', 'F4'],
  Gm9: ['G2', 'A#2', 'F3', 'A3'],
  Gsdim: ['G#3', 'B3', 'D4'],
  Ab: ['G#3', 'C4', 'D#4'],
  A: ['A2', 'C#3', 'E3'],
  A7: ['A2', 'C#3', 'E3', 'G3'],
  A7s9: ['A2', 'C#3', 'G3', 'C4'],
  A7b9: ['A2', 'C#3', 'G3', 'A#3'],
  Asus4: ['A2', 'D3', 'E3', 'A3'],
  Am: ['A3', 'C4', 'E4'],
  AmLow: ['A2', 'C3', 'E3'],
  Am7: ['A3', 'C4', 'E4', 'G4'],
  Am9: ['A3', 'C4', 'E4', 'B4'],
  Am11: ['A2', 'C3', 'G3', 'D4'],
  Bb: ['A#2', 'D3', 'F3'],
  Bbmaj7: ['A#2', 'D3', 'F3', 'A3'],
  Bbmaj9: ['A#2', 'D3', 'A3', 'C4'],
  B: ['B2', 'D#3', 'F#3'],
  B7: ['B2', 'D#3', 'F#3', 'A3'],
  B7s9: ['B2', 'D#3', 'A3', 'D4'],
  Bm: ['B2', 'D3', 'F#3'],
  Bm7: ['B2', 'D3', 'F#3', 'A3'],
  Bm9: ['B2', 'D3', 'A3', 'C#4'],
  Bm7b5: ['B2', 'D3', 'F3', 'A3'],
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
  Fsm5: ['F#3', 'C#4', 'F#4'],
  Cs7: ['C#3', 'F3', 'G#3', 'B3'],
  Cs5: ['C#3', 'G#3', 'C#4']
};

const _ = null;

// ---------------------------------------------------------------------------
// 21 v2.1 "Metal Slug / Modern Arcade Band + '80s/Alt Homage" Compositions
// ---------------------------------------------------------------------------

const RAW_TRACKS: Record<MusicTrackExt, TrackSpec> = {
  // =========================================================================
  // 1. TITLE - "Neon Rain Anthem" (256 steps / 16 bars, 124 BPM, E Minor)
  // The Blue Nile x Pet Shop Boys x NSP
  // A (1-4): Rain-slick Blue Nile Rhodes + stereo-chorus guitar arp + midnight bell
  // A2 (5-8): Pet Shop Boys gated80s snare + 16th minor-9th synth-pop bass + spaced orch_hit ([0]/[14])
  // B (9-12): Soaring NSP glam-rock chorus - big horns + supersaw + rhythm guitar!
  // C (13-16): Anthemic glam lead guitar solo over lush chorus strings & horn punches!
  // =========================================================================
  title: {
    bpm: 124,
    loop: true,
    bassStyle: 'sub_reese',
    leadStyle: 'bell',
    chordStyle: 'rhodes_ep',
    arpStyle: 'clean_guitar_arp',
    counterStyle: 'clean_guitar',
    sections: {
      A:  { bassStyle: 'sub_reese',        leadStyle: 'bell',         chordStyle: 'rhodes_ep',     arpStyle: 'clean_guitar_arp', counterStyle: 'clean_guitar', snareStyle: 'live' },
      A2: { bassStyle: 'electro_funk',     leadStyle: 'brass',        chordStyle: 'orch_hit',      arpStyle: 'pluck',            counterStyle: 'supersaw',     snareStyle: 'gated80s' },
      B:  { bassStyle: 'synth',            leadStyle: 'horn_section', chordStyle: 'rhythm_guitar', arpStyle: 'brass_riff',       counterStyle: 'supersaw',     snareStyle: 'gated80s' },
      C:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'strings',       arpStyle: 'piano_comp',       counterStyle: 'horn_section', snareStyle: 'gated80s' }
    },
    kickStyle: 'punch',
    snareStyle: 'gated80s',
    swing: 0,
    sidechainDepth: 0.28,
    reverbMix: 0.40,
    delayMix: 0.28,
    sectionFilter: [
      0.78, 0.86, 0.94, 1.06,
      1.12, 1.18, 1.24, 1.30,
      1.20, 1.26, 1.32, 1.38,
      1.24, 1.30, 1.36, 1.40
    ],
    bassVol: 0.30,
    leadVol: 0.155,
    chordVol: 0.076,
    arpVol: 0.052,
    counterVol: 0.090,
    bass: [
      // Section A: Nocturnal Blue Nile rain drone & gentle glides (Em9 -> Cmaj9 -> Am9 -> Bm7)
      'E2', '-', '-', '-',     'E2?', '-', 'B2~', '-',       'C2', '-', '-', '-',     'C2?', '-', 'G2~', '-',
      'A1', '-', '-', '-',     'A1?', '-', 'E2~', '-',       'B1', '-', '-', '-',     'B1?', '-', 'F#2', '-',
      'E2', '-', '-', 'B2?',   'G2', '-', 'F#2', '-',        'C2', '-', '-', 'G2?',   'E2', '-', 'G2', '-',
      'D2', '-', '-', 'A2?',   'F#2', '-', 'D2', '-',        'B1!', '-', 'F#2', '-',  'B2', '-', 'A2', 'F#2',
      // Section A2: Driving 16th-note Pet Shop Boys Hi-NRG minor-9th octave bass!
      'E2!', 'E2\'', 'E3!', 'E2\'', 'G2', 'E2\'', 'B2', 'E2\'',  'C2!', 'C2\'', 'C3!', 'C2\'', 'G2', 'C2\'', 'B2', 'C2\'',
      'A1!', 'A1\'', 'A2!', 'A1\'', 'E2', 'A1\'', 'G2', 'A1\'',  'B1!', 'B1\'', 'B2!', 'B1\'', 'F#2', 'B1\'', 'A2', 'B1\'',
      'E2!', 'E2\'', 'E3!', 'E2\'', 'F#2', 'E2\'', 'G2', 'B2',   'C2!', 'C2\'', 'C3!', 'C2\'', 'G2', 'E2\'', 'G2', 'B2',
      'D2!', 'D2\'', 'D3!', 'D2\'', 'A2', 'D2\'', 'F#2', 'A2',   'B1!', 'B1\'', 'B2!', 'A2',   'F#2', 'D#2', 'B1', _,
      // Section B: Soaring NSP synth-rock anthem bass (Em9 -> Cmaj9 -> Gmaj9 -> D13 -> Em9 -> Cmaj9 -> Am9 -> B7)
      'E2!', 'E2\'', 'E3!', 'E2\'', 'B2', 'E2\'', 'E3', 'B2',    'C2!', 'C2\'', 'C3!', 'C2\'', 'G2', 'C2\'', 'C3', 'G2',
      'G1!', 'G1\'', 'G2!', 'G1\'', 'D2', 'G1\'', 'G2', 'D2',    'D2!', 'D2\'', 'D3!', 'D2\'', 'A2', 'D2\'', 'F#2', 'A2',
      'E2!', 'E2\'', 'E3!', 'E2\'', 'B2', 'G2',   'A2', 'B2',    'C2!', 'C2\'', 'C3!', 'C2\'', 'G2', 'E2',   'G2', 'B2',
      'A1!', 'A1\'', 'A2!', 'A1\'', 'E2', 'A1\'', 'G2', 'E2',    'B1!', 'B1\'', 'B2!', 'A2',   'F#2', 'D#2', 'B1', _,
      // Section C: Anthemic glam-rock guitar solo bass (Cmaj9 -> D -> Em9 -> G -> Am9 -> Cmaj9 -> D -> B7)
      'C2!', 'C2\'', 'G2', 'C3',    'C2', 'G2',   'C3', 'G2',    'D2!', 'D2\'', 'A2', 'D3',    'D2', 'A2',   'F#2', 'D2',
      'E2!', 'E2\'', 'B2', 'E3',    'E2', 'B2',   'G2', 'E2',    'G1!', 'G1\'', 'D2', 'G2',    'G1', 'D2',   'B1', 'G1',
      'A1!', 'A1\'', 'E2', 'A2',    'A1', 'E2',   'G2', 'E2',    'C2!', 'C2\'', 'G2', 'C3',    'C2', 'G2',   'E2', 'C2',
      'D2!', 'D2\'', 'A2', 'D3',    'F#2', 'A2',  'D3', 'A2',    'B1!', _, 'B2!', _,           'F#2', 'D#2v', _, _
    ],
    lead: [
      // Section A: Rain-slick Blue Nile crystalline bell vocal melody (spacious & evocative)
      'B4', '-', '-', 'E5',    'F#5', '-', 'G5', '-',        'E5', '-', '-', 'D5',    'B4', '-', _, _,
      'C5', '-', '-', 'E5',    'G5', '-', 'F#5', 'E5',       'F#5', '-', '-', '-',    _, _, _, _,
      'B4', '-', 'E5', '-',    'G5!', '-', 'F#5', 'E5',      'G5', '-', 'E5', 'D5',   'B4', '-', _, _,
      'F#5', '-', 'A5', '-',   'F#5', '-', 'E5', 'D5',       'F#5!', '-', '-', 'D#5', 'B4', '-', _, _,
      // Section A2: Pet Shop Boys deadpan-cool minor-9th synth-brass melody!
      'B5!', '-', '-', 'G5',   'F#5', '-', 'E5', '-',        'G5!', '-', '-', 'E5',   'D5', '-', 'B4', _,
      'C5!', '-', 'E5', 'G5',  'B5', '-', 'A5', 'G5',        'F#5!', '-', '-', 'D#5', 'B4', '-', _, _,
      'B5!', '-', '-', 'G5',   'F#5', '-', 'E5', 'G5',       'B5!', '-', '-', 'G5',   'E5', '-', _, _,
      'A5!', '-', 'F#5', 'D5', 'A5', '-', 'F#5', 'D5',       'B5!v', '-', '-', 'A5',  'F#5', 'D#5', _, _,
      // Section B: Soaring NSP octave-leaping glam-rock chorus!
      'E5!', '-', '-', 'G5',   'B5!', '-', '-', 'E6!',       'D6', '-', 'B5', 'G5',   'E5', '-', _, _,
      'G5!', '-', '-', 'A5',   'B5!', '-', '-', 'D6!',       'A5!', '-', '-', 'F#5',  'D5v', '-', _, _,
      'E5!', '-', '-', 'G5',   'B5!', '-', '-', 'E6!',       'D6', '-', 'B5', 'G5',   'G5', 'A5', 'B5', _,
      'C6!', '-', '-', 'B5',   'A5', '-', 'G5', 'E5',        'F#5!', '-', '-', 'B5',  'D#6!v', '-', _, _,
      // Section C: Anthemic NSP x Metal Slug bent glam guitar solo!
      'E5^', '-', 'G5', 'B5~', 'D6!', '-', 'C6', 'B5',       'A5^', '-', 'F#5', 'A5', 'D6!', '-', 'C6', 'A5',
      'B5^', '-', 'E6', 'D6',  'B5', 'A5', 'G5', 'E5',       'G5^', '-', 'B5', 'D6',  'B5', 'A5', 'G5', _,
      'C6!^', '-', 'B5', 'A5', 'E5', 'G5', 'A5', 'C6',       'E6!', '-', 'D6', 'B5',  'G5', 'B5', 'E6', _,
      'F#6!^', '-', 'E6', 'D6','A5^', 'B5', 'D6', 'F#6',     'B5!v', '-', '-', '-',   _, _, _, _
    ],
    chord: [
      // Section A: Rain-slick Blue Nile Rhodes EP pads
      ...splitPadBar(CH.Em9, CH.Cmaj9),
      ...splitPadBar(CH.Am9, CH.Bm7),
      ...splitPadBar(CH.Em9, CH.Cmaj9),
      ...splitPadBar(CH.D13, CH.B7),
      // Section A2: Spaced Pet Shop Boys Fairlight orch_hit ONLY on bar-start ([0]) & turnaround ([14])!
      ...splitChordBar(CH.Em9, [0], CH.Cmaj9, [14], 1),
      ...splitChordBar(CH.Am9, [0], CH.B7, [14], 1),
      ...splitChordBar(CH.Em9, [0], CH.Cmaj9, [14], 1),
      ...splitChordBar(CH.D, [0], CH.B7, [14], 1),
      // Section B: Driving NSP glam rhythm guitar chorus!
      ...splitChordBar(CH.Em9, [0, 3, 6], CH.Cmaj9, [8, 11, 14], 1),
      ...splitChordBar(CH.Gmaj9, [0, 3, 6], CH.D13, [8, 11, 14], 1),
      ...splitChordBar(CH.Em9, [0, 3, 6], CH.Cmaj9, [8, 11, 14], 1),
      ...splitChordBar(CH.Am9, [0, 3, 6], CH.B7, [8, 10, 12, 14], 1),
      // Section C: Lush stereo-chorus sustained strings pads behind glam guitar solo!
      ...splitPadBar(CH.Cmaj9, CH.D),
      ...splitPadBar(CH.Em9, CH.G),
      ...splitPadBar(CH.Am9, CH.Cmaj9),
      ...splitPadBar(CH.D, CH.B7)
    ],
    arp: [
      // Section A: Shimmering Blue Nile stereo-chorus guitar raindrops
      'B4?', _, _, 'F#5', _, _, 'E5?', _,       'G4?', _, _, 'D5', _, _, 'B4?', _,
      'E4?', _, _, 'B4', _, _, 'C5?', _,        'F#4?', _, _, 'D5', _, _, 'A4?', _,
      'B4?', _, _, 'F#5', _, _, 'G5?', _,       'E4?', _, _, 'B4', _, _, 'D5?', _,
      'A4?', _, _, 'E5', _, _, 'F#4?', _,       'F#4?', _, 'A4', _, 'B4', _, 'D#5', _,
      // Section A2: Continuous 16th-note Pet Shop Boys synth-pop minor-9th pulse!
      'E4', 'B4?', 'F#5', 'G4?', 'B4', 'E5?', 'F#5', 'B4?',  'C4', 'G4?', 'D5', 'E4?', 'G4', 'B4?', 'D5', 'G4?',
      'A3', 'E4?', 'B4', 'C4?', 'E4', 'A4?', 'B4', 'E4?',    'B3', 'F#4?', 'A4', 'D#4?', 'F#4', 'B4?', 'A4', 'F#4?',
      'E4', 'B4?', 'F#5', 'G4?', 'B4', 'E5?', 'F#5', 'B4?',  'C4', 'G4?', 'D5', 'E4?', 'G4', 'B4?', 'D5', 'G4?',
      'D4', 'A4?', 'E5', 'F#4?', 'A4', 'D5?', 'E5', 'A4?',   'B3', 'F#4?', 'D#4', 'A4?', 'B4', 'D#5!', _, _,
      // Section B: Punchy NSP brass_riff chorus accents
      'E5\'', _, _, 'B5\'', _, _, 'G5\'', _,    'C5\'', _, _, 'G5\'', _, _, 'E5\'', _,
      'G4\'', _, _, 'D5\'', _, _, 'B4\'', _,    'D5\'', _, _, 'A5\'', _, _, 'F#5\'', _,
      'E5\'', _, _, 'B5\'', _, _, 'G5\'', _,    'C5\'', _, _, 'G5\'', _, _, 'E5\'', _,
      'A4\'', _, _, 'E5\'', _, _, 'C5\'', _,    'B4\'', _, 'D#5', 'F#5', 'B5!', _, _, _,
      // Section C: Sparkling piano_comp under solo
      'C5?', _, 'G5', _, 'E5?', _, 'B5', _,     'D5?', _, 'A5', _, 'F#5?', _, 'D6', _,
      'E5?', _, 'B5', _, 'G5?', _, 'E6', _,     'G4?', _, 'D5', _, 'B4?', _, 'G5', _,
      'A4?', _, 'E5', _, 'C5?', _, 'B5', _,     'C5?', _, 'G5', _, 'E5?', _, 'B5', _,
      'D5?', _, 'A5', _, 'F#5?', _, 'A5', _,    'B4', _, 'D#5', 'F#5', _, _, _, _
    ],
    counter: [
      ...restBar(4),
      // Section A2: Aching Pet Shop Boys high synth-string Andalusian counter-hook!
      _, _, _, _, 'F#5', '-', 'G5', '-',        _, _, _, _, 'E5', '-', 'D5', '-',
      _, _, _, _, 'E5', '-', 'C5', '-',         _, _, _, _, 'D#5', '-', 'F#5', '-',
      _, _, _, _, 'F#5', '-', 'G5', '-',        _, _, _, _, 'D5', '-', 'B4', '-',
      _, _, _, _, 'F#5', '-', 'A5', '-',        _, _, _, _, 'D#5', '-', 'F#5', '-',
      // Section B: Soaring NSP supersaw synth-brass harmony!
      'B4', '-', '-', '-', 'G5', '-', _, _,     'G4', '-', '-', '-', 'E5', '-', _, _,
      'B4', '-', '-', '-', 'D5', '-', _, _,     'A4', '-', '-', '-', 'F#5', '-', _, _,
      'B4', '-', '-', '-', 'G5', '-', _, _,     'G4', '-', '-', '-', 'E5', '-', _, _,
      'C5', '-', '-', '-', 'E5', '-', _, _,     'D#5', '-', 'F#5', '-', 'B5', '-', _, _,
      // Section C: Heroic horn stabs answering glam guitar solo
      _, _, _, _, _, _, 'E5\'', 'G5!',          _, _, _, _, _, _, 'F#5\'', 'A5!',
      _, _, _, _, _, _, 'G5\'', 'B5!',          _, _, _, _, _, _, 'D5\'', 'G5!',
      _, _, _, _, _, _, 'C5\'', 'E5!',          _, _, _, _, _, _, 'E5\'', 'G5!',
      'A5!', '-', 'F#5', _, _, _, _, _,         'B5!v', '-', _, _, _, _, _, _
    ],
    drums:
      // A: Rain-slick Blue Nile rimshot pulse (zero Latin percussion!)
      'K...x...k...x...' +
      'K...x...k...x.t.' +
      'K...x...k..Kx...' +
      'K...S...k.K.fT..' +
      // A2: Crisp Pet Shop Boys gated80s LinnDrum disco-pop!
      'K..hS..hK..hS..h' +
      'K..hS..hK..hS.Tt' +
      'K..hS..hK..hS..h' +
      'K..hS..hK.K.fTSS' +
      // B: Anthemic NSP stadium gated80s drive!
      'K..KS...K.K.S...' +
      'K..KS...K.K.S.Tt' +
      'K..KS...K.K.S...' +
      'K..KS...K.KKfTSS' +
      // C: Glam guitar solo + massive Bar 16 stadium tom turnaround!
      'K..hS..hK..KS..h' +
      'K..hS..hK..KSTtS' +
      'K..hS..hK..KS..h' +
      'K..KS.s.f.TTt...',
    perc:
      '..R...R...R...R.' +
      '..R...R...R...R.' +
      'C.H...H...H...H.' +
      '..H...H...H.P...' +
      'C.H.P.H...H.P.H.' +
      '..H.P.H...H.P...' +
      'C.H.P.H...H.P.H.' +
      '..H.P.H...H.P...' +
      'C.w.P.w.R.w.P.w.' +
      '..w.P.w.R.w.P...' +
      'C.w.P.w.R.w.P.w.' +
      '..w.P.w.R.w.P...' +
      'C.R.P.R.H.R.P.R.' +
      '..R.P.R.H.R.P...' +
      'C.R.P.R.H.R.P.R.' +
      'C...P...C.......'
  },

  // =========================================================================
  // 2. SELECT - "Player Select Funk" (128 steps / 8 bars, 126 BPM, A Dorian)
  // TWRP x NSP: Catchy 2-bar slap-bass & 4-vowel talkbox motif -> NSP Brass Lift!
  // =========================================================================
  select: {
    bpm: 126,
    loop: true,
    bassStyle: 'funk_bass',
    leadStyle: 'talkbox_lead',
    leadStyleB: 'horn_section',
    chordStyle: 'rhodes_ep',
    chordStyleB: 'rhythm_guitar',
    arpStyle: 'funk_clav',
    counterStyle: 'talkbox_lead',
    sections: {
      A: { bassStyle: 'funk_bass', leadStyle: 'talkbox_lead', chordStyle: 'rhodes_ep',     arpStyle: 'funk_clav',  counterStyle: 'bell',         snareStyle: 'gated80s' },
      B: { bassStyle: 'funk_bass', leadStyle: 'horn_section', chordStyle: 'rhythm_guitar', arpStyle: 'brass_riff', counterStyle: 'talkbox_lead', snareStyle: 'gated80s' }
    },
    kickStyle: 'acoustic_band',
    snareStyle: 'gated80s',
    swing: 0.05,
    sidechainDepth: 0.22,
    reverbMix: 0.26,
    delayMix: 0.22,
    sectionFilter: [0.96, 1.02, 1.08, 1.14, 1.16, 1.22, 1.28, 1.32],
    bassVol: 0.30,
    leadVol: 0.148,
    chordVol: 0.074,
    arpVol: 0.048,
    counterVol: 0.090,
    bass: [
      // Section A: Infectious 2-bar TWRP slap-funk motif (repeated bars 1-2 & 3-4 -> >50% motif rep!)
      'A2!', 'A2?', _, 'A3!',  _, 'G2', 'A2~', 'C3',     'D2!', 'D2?', _, 'D3!',  _, 'C3', 'A2', 'G2',
      'F2!', 'F2?', _, 'F3!',  _, 'E2', 'F2~', 'G2',     'E2!', _, 'E3!', 'D3',   'B2', 'G#2', 'E2', 'G2',
      'A2!', 'A2?', _, 'A3!',  _, 'G2', 'A2~', 'C3',     'D2!', 'D2?', _, 'D3!',  _, 'C3', 'A2', 'G2',
      'F2!', 'F2?', _, 'F3!',  _, 'E2', 'F2~', 'G2',     'E2!', 'E2?', 'B2', 'D3','E3!', 'D3', 'B2', 'G#2',
      // Section B: NSP stadium funk-rock lift carrying the same signature slap motif!
      'A2!', 'A2?', _, 'A3!',  _, 'G2', 'A2~', 'C3',     'D2!', 'D2?', _, 'D3!',  _, 'C3', 'A2', 'G2',
      'F2!', 'F2?', _, 'F3!',  _, 'E2', 'F2~', 'G2',     'E2!', _, 'E3!', 'D3',   'B2', 'G#2', 'E2', 'G2',
      'C2!', 'C2?', _, 'C3!',  _, 'G2', 'A2~', 'C3',     'D2!', 'D2?', _, 'D3!',  _, 'C3', 'A2', 'F#2',
      'F2!', _, 'F3!', 'E2',   'D2!', _, 'B1', 'D2',     'E2!', _, 'E3!', 'D3',   'B2', 'G#2v', _, _
    ],
    lead: [
      // Section A: Catchy 2-bar TWRP 4-vowel wah-talkbox hook with scoops (^) & slides (~)!
      'E5^', '-', 'G5', 'A5~', 'G5!', '-', 'E5', 'C5',   'D5^', '-', 'F#5', 'A5~','F#5', 'D5', _, _,
      'A4^', '-', 'C5', 'E5~', 'G5!', '-', 'E5', 'C5',   'E5^', '-', 'G#5', 'B5~','G#5v', '-', _, _,
      'E5^', '-', 'G5', 'A5~', 'G5!', '-', 'E5', 'C5',   'D5^', '-', 'F#5', 'A5~','F#5', 'D5', _, _,
      'A4^', '-', 'C5', 'E5~', 'G5!', '-', 'E5', 'C5',   'E5!', '-', 'G#5', 'B5', 'E6!v', '-', _, _,
      // Section B: Anthemic NSP horn-section lift expanding the 2-bar hook!
      'E5!', '-', 'G5', 'A5~', 'C6!', '-', 'A5', 'G5',   'A5!', '-', 'F#5', 'D5', 'F#5', 'A5', _, _,
      'A5!', '-', 'G5', 'E5',  'C5!', '-', 'E5', 'G5',   'E5!', '-', 'G#5', 'B5', 'E6!v', '-', _, _,
      'G5!', '-', 'E5', 'C5',  'E5!', '-', 'G5', 'C6',   'A5!', '-', 'F#5', 'D5', 'A5', 'C6', _, _,
      'A5!', '-', 'G5', 'E5',  'F5!', '-', 'D5', 'B4',   'E5!', '-', 'G#5', 'B5', 'E6!v', '-', _, _
    ],
    chord: [
      ...splitChordBar(CH.Am11, [0, 3, 6], CH.D13, [8, 11, 14], 1),
      ...splitChordBar(CH.Fmaj9, [0, 3, 6], CH.E7s9, [8, 11, 14], 1),
      ...splitChordBar(CH.Am11, [0, 3, 6], CH.D13, [8, 11, 14], 1),
      ...splitChordBar(CH.Fmaj9, [0, 3, 6], CH.E7s9, [8, 10, 12, 14], 1),
      // Section B: Crunchy NSP rhythm guitar funk-rock chords!
      ...splitChordBar(CH.Am11, [0, 3, 6], CH.D13, [8, 11, 14], 1),
      ...splitChordBar(CH.Fmaj9, [0, 3, 6], CH.E7s9, [8, 11, 14], 1),
      ...splitChordBar(CH.Cmaj9, [0, 3, 6], CH.D13, [8, 11, 14], 1),
      ...quarterChordBar(CH.Fmaj9, CH.Bm7b5, CH.E7s9, CH.E7s9, 2)
    ],
    arp: [
      'A4\'', _, 'E5?', _, 'G5\'', _, 'C5?', _,   'D4\'', _, 'A4?', _, 'C5\'', _, 'F#4?', _,
      'F4\'', _, 'C5?', _, 'E5\'', _, 'A4?', _,   'E4\'', _, 'B4?', _, 'G#4\'', _, 'D5?', _,
      'A4\'', _, 'E5?', _, 'G5\'', _, 'C5?', _,   'D4\'', _, 'A4?', _, 'F#5\'', _, 'C5?', _,
      'F4\'', _, 'C5?', _, 'E5\'', _, 'A4?', _,   'E4\'', _, 'G#4', 'B4', 'E5!', _, _, _,
      // Section B: Punchy NSP brass_riff answers!
      'A4\'', _, _, 'E5\'', _, _, 'C5\'', _,      'D4\'', _, _, 'A4\'', _, _, 'F#4\'', _,
      'F4\'', _, _, 'C5\'', _, _, 'A4\'', _,      'E4\'', _, _, 'G#4\'', _, _, 'B4\'', _,
      'C5\'', _, _, 'G5\'', _, _, 'E5\'', _,      'D4\'', _, _, 'A4\'', _, _, 'F#4\'', _,
      'F4\'', _, 'C5\'', _, 'B3\'', _, 'D4\'', _, 'E4\'', _, 'G#4', 'D5', 'G5!', _, _, _
    ],
    counter: [
      ...restBar(4),
      // Section B: Cheeky TWRP wah-talkbox fills answering NSP brass!
      _, _, _, _, _, _, 'C5^', 'E5!',             _, _, _, _, _, _, 'C5^', 'D5!',
      _, _, _, _, _, _, 'A4^', 'C5!',             _, _, _, _, _, _, 'G#4^', 'B4!',
      _, _, _, _, _, _, 'G4^', 'C5!',             _, _, _, _, _, _, 'A4^', 'F#5!',
      'C5^', '-', 'E5', _, 'D5^', '-', 'F5', _,   'G#5!', '-', 'B5~', 'E6', _, _, _, _
    ],
    drums:
      'K...S.s.K.K.S...' +
      'K...S.s.K.K.STtS' +
      'K...S.s.K.K.S.s.' +
      'K...S.s.K.K.fTTS' +
      'K..hS.s.K.K.S.s.' +
      'K..hS.s.K.K.STtS' +
      'K..hS.s.K.K.S.s.' +
      'K..hS.s.K.KKfTSS',
    perc:
      'C.H.P.H.g.H.P.H.' +
      '..H.P.H.g.H.P...' +
      'C.H.P.H.g.H.P.H.' +
      '..H.P.H.g.H.m...' +
      'C.w.P.w.g.w.P.w.' +
      '..w.P.w.g.w.P...' +
      'C.w.P.w.g.w.P.w.' +
      '..w.P.w.b.w.m...'
  },

  // =========================================================================
  // 3. GLASGOW STREET - "Sauchiehall Brass & Grit" (256 steps / 16 bars, 132 BPM, Am -> C Maj)
  // Simple Minds x Roxette x Deacon Blue x Metal Slug
  // A (1-4): Roxette "The Look" palm-muted 8th guitar + Simple Minds dotted-8th chorus arp + stadium toms
  // A2 (5-8): Deacon Blue bright piano-stride & soulful Glasgow blue-eyed brass lift!
  // B (9-12): Explosive Roxette C-Major sing-along 2-bar earworm chorus + Metal Slug twin horns!
  // C (13-16): Stadium arena lead guitar solo over sustained chorus strings & horn blasts!
  // =========================================================================
  glasgow_street: {
    bpm: 132,
    loop: true,
    bassStyle: 'picked_rock_bass',
    leadStyle: 'lead_guitar',
    chordStyle: 'rhythm_guitar',
    arpStyle: 'clean_guitar_arp',
    counterStyle: 'clean_guitar',
    sections: {
      A:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'rhythm_guitar', arpStyle: 'clean_guitar_arp', counterStyle: 'clean_guitar', snareStyle: 'gated80s' },
      A2: { bassStyle: 'funk_bass',        leadStyle: 'horn_section', chordStyle: 'rhodes_ep',     arpStyle: 'piano_comp',       counterStyle: 'sax_solo',     snareStyle: 'gated80s' },
      B:  { bassStyle: 'picked_rock_bass', leadStyle: 'horn_section', chordStyle: 'rhythm_guitar', arpStyle: 'brass_riff',       counterStyle: 'lead_guitar',  snareStyle: 'gated80s' },
      C:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'strings',       arpStyle: 'clean_guitar_arp', counterStyle: 'horn_section', snareStyle: 'gated80s' }
    },
    kickStyle: 'rock',
    snareStyle: 'gated80s',
    swing: 0,
    sidechainDepth: 0.22,
    reverbMix: 0.34,
    delayMix: 0.26,
    sectionFilter: [
      0.92, 1.00, 1.08, 1.16,
      1.12, 1.18, 1.24, 1.30,
      1.22, 1.28, 1.34, 1.40,
      1.20, 1.28, 1.34, 1.40
    ],
    bassVol: 0.30,
    leadVol: 0.155,
    chordVol: 0.076,
    arpVol: 0.050,
    counterVol: 0.092,
    bass: [
      // Section A: Driving palm-muted 8th-note verse chug (Am -> G -> F -> G -> Am -> C -> F -> E7)
      'A2!', _, 'A2\'', _, 'A2', _, 'A2\'', _,    'G2!', _, 'G2\'', _, 'G2', _, 'G2\'', _,
      'F2!', _, 'F2\'', _, 'F2', _, 'F2\'', _,    'G2!', _, 'G2\'', _, 'G2', _, 'B2', _,
      'A2!', _, 'A2\'', _, 'A2', _, 'E2\'', _,    'C2!', _, 'C2\'', _, 'C2', _, 'G2', _,
      'F2!', _, 'F2\'', _, 'F2', _, 'A2', _,      'E2!', _, 'E2\'', _, 'G#2!', _, 'B2', _,
      // Section A2: Deacon Blue soulful blue-eyed Glasgow lift (Fmaj9 -> G6 -> Am7 -> Cmaj9 -> Dm7 -> C -> F -> G)
      'F2!', _, 'C3', _,   'F2', 'G2', 'A2', _,   'G2!', _, 'D3', _,   'G2', 'A2', 'B2', _,
      'A2!', _, 'E3', _,   'A2', 'G2', 'E2', _,   'C2!', _, 'G2', _,   'C3', 'B2', 'A2', 'G2',
      'D2!', _, 'A2', _,   'D2', 'E2', 'F2', _,   'C2!', _, 'G2', _,   'C2', 'D2', 'E2', _,
      'F2!', _, 'C3', _,   'F2', 'A2', 'C3', _,   'G2!', _, 'D3', _,   'G3!', 'F3', 'D3', 'B2',
      // Section B: Explosive Roxette C-MAJOR Arena Chorus! (C -> G -> Am -> F | C -> G -> F -> G)
      'C2!', 'C2\'', 'C2', 'C2\'', 'C3!', 'C2\'', 'G2', 'C2\'',  'G1!', 'G1\'', 'G1', 'G1\'', 'G2!', 'G1\'', 'D2', 'B1\'',
      'A1!', 'A1\'', 'A1', 'A1\'', 'A2!', 'A1\'', 'E2', 'A1\'',  'F2!', 'F2\'', 'F2', 'F2\'', 'C3!', 'A2\'', 'F2', 'A2\'',
      'C2!', 'C2\'', 'C2', 'C2\'', 'C3!', 'G2\'', 'E2', 'G2\'',  'G1!', 'G1\'', 'G1', 'G1\'', 'G2!', 'D2\'', 'B1', 'D2\'',
      'F2!', 'F2\'', 'F2', 'A2',   'C3!', 'A2',   'F2', 'A2',    'G2!', 'G2\'', 'D3', 'G3',   'D3!', 'B2',   'G2', _,
      // Section C: Simple Minds x Metal Slug arena solo bridge (Dm7 -> G -> Cmaj9 -> Fmaj9 -> Dm7 -> E7 -> Am7 -> G)
      'D2!', _, 'A2', 'D3', 'D2', _, 'A2', 'C3',  'G1!', _, 'D2', 'G2', 'G1', _, 'B1', 'D2',
      'C2!', _, 'G2', 'C3', 'C2', _, 'E2', 'G2',  'F2!', _, 'C3', 'F2', 'F2', _, 'A2', 'C3',
      'D2!', _, 'A2', 'D3', 'F2', _, 'A2', 'D2',  'E2!', _, 'B2', 'E3', 'G#2!', _, 'B2', 'E2',
      'A2!', 'A2\'', 'E2', 'A2', 'C3!', 'B2', 'A2', 'G2', 'G2!', _, 'D3!', _, 'B2', 'G2v', _, _
    ],
    lead: [
      // Section A: Roxette "The Look" crisp palm-muted driving 8th-note verse hook!
      'A4\'', _, 'A4\'', _, 'C5!', _, 'D5', _,    'E5!', '-', 'D5', _, 'B4', '-', _, _,
      'A4\'', _, 'A4\'', _, 'C5!', _, 'A4', _,    'G4!', '-', 'B4', _, 'D5', '-', _, _,
      'A4\'', _, 'C5\'', _, 'E5!', _, 'G5', _,    'E5!', '-', 'C5', _, 'G4', '-', _, _,
      'A4\'', _, 'C5!', _,  'F5!', '-', 'E5', _,  'E5!', '-', 'G#5', 'B5', 'E5v', '-', _, _,
      // Section A2: Deacon Blue uplifting soulful Glasgow brass pre-chorus!
      'A5!', '-', '-', 'G5', 'F5', '-', 'C5', _,  'B5!', '-', '-', 'A5', 'G5', '-', 'D5', _,
      'C6!', '-', '-', 'B5', 'A5', '-', 'E5', _,  'G5!', '-', 'E5', 'C5', 'G5', '-', _, _,
      'A5!', '-', '-', 'F5', 'D5', '-', 'F5', _,  'G5!', '-', '-', 'E5', 'C5', '-', 'E5', _,
      'A5!', '-', 'C6', 'A5','F5', '-', 'A5', _,  'B5!', '-', 'D6', 'B5', 'G5!v', '-', _, _,
      // Section B: Unmistakable Roxette Major-Key Sing-Along 2-Bar Earworm Chorus (7-8 punchy notes/bar + octave leap!)
      'E5!', '-', 'G5', 'C6!', '-', '-', 'B5', 'G5',   'D5!', '-', 'G5', 'B5!', '-', 'A5', 'G5', _,
      'E5!', '-', 'A5', 'C6!', '-', 'B5', 'A5', _,     'A5!', '-', 'G5', 'F5',  'C5', '-', _, _,
      'E5!', '-', 'G5', 'C6!', '-', 'D6', 'E6!', 'C6', 'D6!', '-', 'B5', 'G5',  'B5!', '-', _, _,
      'C6!', '-', 'A5', 'F5',  'A5!', '-', 'C6', _,    'D6!', '-', 'B5', 'G5',  'G5!v', '-', _, _,
      // Section C: Soaring Simple Minds x Metal Slug stadium guitar solo!
      'F5^', '-', 'A5', 'C6~', 'A5', '-', 'F5', 'D5',  'G5^', '-', 'B5', 'D6~', 'B5', '-', 'G5', _,
      'E5^', '-', 'G5', 'C6~', 'E6!', '-', 'D6', 'C6', 'A5^', '-', 'C6', 'F6~', 'E6', 'C6', 'A5', _,
      'F5^', '-', 'A5', 'D6~', 'C6', 'A5', 'F5', 'D5', 'E5^', '-', 'G#5', 'B5', 'E6!^', '-', 'D6', 'B5',
      'C6!', 'B5', 'A5', 'G5', 'E5^', 'G5', 'A5', 'C6','B5!v', '-', '-', '-',   _, _, _, _
    ],
    chord: [
      // Section A: Tight palm-muted Roxette power chords
      ...splitChordBar(CH.A5, [0, 2, 4, 6], CH.G5, [8, 10, 12, 14], 0),
      ...splitChordBar(CH.F5, [0, 2, 4, 6], CH.G5, [8, 10, 12, 14], 0),
      ...splitChordBar(CH.A5, [0, 2, 4, 6], CH.C5, [8, 10, 12, 14], 0),
      ...splitChordBar(CH.F5, [0, 2, 4, 6], CH.E7, [8, 10, 12, 14], 0),
      // Section A2: Warm Deacon Blue soul Rhodes chords
      ...splitChordBar(CH.Fmaj9, [0, 4], CH.G6, [8, 12], 3),
      ...splitChordBar(CH.Am7, [0, 4], CH.Cmaj9, [8, 12], 3),
      ...splitChordBar(CH.Dm7, [0, 4], CH.Cmaj9, [8, 12], 3),
      ...splitChordBar(CH.Fmaj9, [0, 4], CH.G, [8, 12], 3),
      // Section B: Huge Roxette C-Major arena power-chord strums!
      ...splitChordBar(CH.C, [0, 3, 6], CH.G, [8, 11, 14], 1),
      ...splitChordBar(CH.Am, [0, 3, 6], CH.F, [8, 11, 14], 1),
      ...splitChordBar(CH.C, [0, 3, 6], CH.G, [8, 11, 14], 1),
      ...splitChordBar(CH.F, [0, 3, 6], CH.G, [8, 10, 12, 14], 1),
      // Section C: Sustained lush stereo-chorus strings pads (FIXED: zero short 2.2-step stabs!)
      ...splitPadBar(CH.Dm7, CH.G),
      ...splitPadBar(CH.Cmaj9, CH.Fmaj9),
      ...splitPadBar(CH.Dm7, CH.E7),
      ...splitPadBar(CH.Am7, CH.G)
    ],
    arp: [
      // Section A: Iconic Simple Minds "Waterfront" stereo-chorus dotted-8th guitar arp ([0, 3, 6, 9, 12])!
      'E5', _, _, 'A5', _, _, 'E5', _, _, 'G5', _, _, 'D5', _, _, _,
      'C5', _, _, 'F5', _, _, 'C5', _, _, 'G5', _, _, 'D5', _, _, _,
      'E5', _, _, 'A5', _, _, 'E5', _, _, 'G5', _, _, 'E5', _, _, _,
      'C5', _, _, 'F5', _, _, 'C5', _, _, 'B4', _, _, 'G#4', _, _, _,
      // Section A2: Bright Deacon Blue piano-stride comping!
      'F4', _, 'A4', _, 'C5', _, 'E5', _,    'G4', _, 'B4', _, 'D5', _, 'E5', _,
      'A4', _, 'C5', _, 'E5', _, 'G5', _,    'C5', _, 'E5', _, 'G5', _, 'D5', _,
      'D4', _, 'F4', _, 'A4', _, 'C5', _,    'C4', _, 'E4', _, 'G4', _, 'B4', _,
      'F4', _, 'A4', _, 'C5', _, 'E5', _,    'G4', _, 'B4', 'D5', 'G5!', _, _, _,
      // Section B: Metal Slug twin brass_riff chorus punches!
      'C5\'', _, _, 'G5\'', _, _, 'E5\'', _,  'G4\'', _, _, 'D5\'', _, _, 'B4\'', _,
      'A4\'', _, _, 'E5\'', _, _, 'C5\'', _,  'F4\'', _, _, 'C5\'', _, _, 'A4\'', _,
      'C5\'', _, _, 'G5\'', _, _, 'E5\'', _,  'G4\'', _, _, 'D5\'', _, _, 'B4\'', _,
      'F4\'', _, _, 'C5\'', _, _, 'A4\'', _,  'G4\'', _, 'B4', 'D5', 'G5!', _, _, _,
      // Section C: Simple Minds dotted-8th chorus guitar arp returns under stadium solo!
      'D5', _, _, 'A5', _, _, 'F5', _, _, 'B4', _, _, 'D5', _, _, _,
      'E5', _, _, 'G5', _, _, 'C5', _, _, 'F5', _, _, 'A5', _, _, _,
      'D5', _, _, 'A5', _, _, 'F5', _, _, 'E5', _, _, 'G#5', _, _, _,
      'E5', _, _, 'A5', _, _, 'C5', _, _, 'G5', _, _, 'D5', _, _, _
    ],
    counter: [
      ...restBar(4),
      // Section A2: Soulful Deacon Blue sax echoes!
      _, _, _, _, _, _, _, _,                 _, _, _, _, _, _, 'B4^', 'D5',
      _, _, _, _, _, _, _, _,                 _, _, _, _, _, _, 'E5^', 'G5',
      _, _, _, _, _, _, _, _,                 _, _, _, _, _, _, 'E5^', 'G5',
      _, _, _, _, _, _, _, _,                 _, _, _, _, _, _, 'D5', 'G5',
      // Section B: Twin Metal Slug lead_guitar harmony doubling the Roxette chorus hook!
      'C5', '-', 'E5', 'G5!', '-', '-', 'G5', 'D5',   'B4', '-', 'D5', 'G5!', '-', 'D5', 'B4', _,
      'C5', '-', 'E5', 'A5!', '-', 'G5', 'E5', _,     'F5', '-', 'E5', 'C5',  'C5', '-', _, _,
      'C5', '-', 'E5', 'G5!', '-', 'B5', 'C6!', 'G5', 'B5', '-', 'G5', 'D5',  'G5!', '-', _, _,
      'A5', '-', 'F5', 'C5',  'F5!', '-', 'A5', _,    'B5', '-', 'G5', 'D5',  'D5!', '-', _, _,
      // Section C: Stadium horn blasts answering the guitar solo!
      _, _, _, _, _, _, 'A4\'', 'D5!',        _, _, _, _, _, _, 'B4\'', 'G5!',
      _, _, _, _, _, _, 'E5\'', 'G5!',        _, _, _, _, _, _, 'F5\'', 'A5!',
      _, _, _, _, _, _, 'F5\'', 'A5!',        _, _, _, _, _, _, 'G#5\'', 'B5!',
      'A5!', '-', 'E5', _, _, _, _, _,        'G5!v', '-', _, _, _, _, _, _
    ],
    drums:
      // A: Simple Minds stadium toms + driving gated80s backbeat!
      'K...S...K.t.S...' +
      'K...S...K.t.S.Tt' +
      'K..KS...K.t.S...' +
      'K..KS...K.K.fTtS' +
      // A2: Deacon Blue bright Glasgow pop-soul drive
      'K..hS..hK.K.S..h' +
      'K..hS..hK.K.S.Tt' +
      'K..hS..hK.K.S..h' +
      'K..hS..hK.KKfTSS' +
      // B: Massive Roxette x Metal Slug arena chorus!
      'K..KS...K.K.S...' +
      'K..KS...K.K.S.Tt' +
      'K..KS...K.K.S...' +
      'K..KS...K.KKfTSS' +
      // C: Stadium guitar solo + Bar 16 tom avalanche!
      'K..hS..hK.K.S..h' +
      'K..hS..hK.K.STtS' +
      'K..hS..hK.K.S..h' +
      'K..KS.s.f.TTtS..',
    perc:
      'C.H.P.H.R.H.P.H.' +
      '..H.P.H.R.H.P...' +
      'C.H.P.H.R.H.P.H.' +
      '..H.P.H.R.H.P...' +
      'C.H.P.H.R.H.P.H.' +
      '..H.P.H.R.H.P...' +
      'C.H.P.H.R.H.P.H.' +
      '..H.P.H.R.H.P...' +
      'C.w.P.w.R.w.P.w.' +
      '..w.P.w.R.w.P...' +
      'C.w.P.w.R.w.P.w.' +
      '..w.P.w.R.w.P...' +
      'C.R.P.R.H.R.P.R.' +
      '..R.P.R.H.R.P...' +
      'C.R.P.R.H.R.P.R.' +
      'C...P...C.......'
  },

  // =========================================================================
  // 4. GLASGOW SUBWAY - "Clockwork Subcrawl Express" (256 steps / 16 bars, 136 BPM, D Minor)
  // Orange Juice x Dogstar x The Jesus and Mary Chain x Metal Slug
  // A (1-4): Orange Juice jangly clean-Strat Postcard Records Glasgow indie-funk!
  // A2 (5-8): Dogstar prominent melodic picked P-bass alt-rock showcase!
  // B (9-12): The Jesus and Mary Chain fuzz-wall twin guitars over iconic "Just Like Honey" beat!
  // C (13-16): Explodes into Metal Slug tunnel rock-fusion solo + Hammond B3 + brass blasts!
  // =========================================================================
  glasgow_subway: {
    bpm: 136,
    loop: true,
    bassStyle: 'funk_bass',
    leadStyle: 'clean_guitar',
    chordStyle: 'rhodes_ep',
    arpStyle: 'clean_guitar_arp',
    counterStyle: 'clean_guitar',
    sections: {
      A:  { bassStyle: 'funk_bass',        leadStyle: 'clean_guitar', chordStyle: 'rhodes_ep',     arpStyle: 'clean_guitar_arp', counterStyle: 'clean_guitar', snareStyle: 'live' },
      A2: { bassStyle: 'picked_rock_bass', leadStyle: 'clean_guitar', chordStyle: 'rhythm_guitar', arpStyle: 'clean_guitar_arp', counterStyle: 'horn_section', snareStyle: 'live' },
      B:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'rhythm_guitar', arpStyle: 'brass_riff',       counterStyle: 'lead_guitar',  snareStyle: 'gated80s' },
      C:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'hammond_organ', arpStyle: 'funk_clav',        counterStyle: 'horn_section', snareStyle: 'live' }
    },
    kickStyle: 'acoustic_band',
    snareStyle: 'live',
    swing: 0.02,
    sidechainDepth: 0.22,
    reverbMix: 0.34,
    delayMix: 0.24,
    sectionFilter: [
      0.92, 0.98, 1.06, 1.14,
      1.12, 1.18, 1.24, 1.30,
      1.20, 1.26, 1.32, 1.38,
      1.22, 1.28, 1.34, 1.40
    ],
    bassVol: 0.31,
    leadVol: 0.152,
    chordVol: 0.072,
    arpVol: 0.050,
    counterVol: 0.094,
    bass: [
      // Section A: Buoyant Orange Juice "Rip It Up" Glasgow indie-funk bass!
      'D2!', _, 'D3!', 'C3',   'A2', 'G2', 'F2', 'A2',      'G2!', _, 'G3!', 'F3',   'D3', 'A#2', 'G2', 'A2',
      'C2!', _, 'C3!', 'A#2',  'G2', 'E2', 'G2', 'A2',      'F2!', _, 'F3!', 'E3',   'C3', 'A2', 'F2', 'G2',
      'D2!', _, 'D3!', 'C3',   'A2', 'F2', 'G2', 'A2',      'Bb1!', _, 'Bb2!', 'A2', 'F2', 'D2', 'F2', 'A2',
      'G2!', _, 'G3!', 'F3',   'D3', 'A#2', 'G2', 'F2',     'A1!', _, 'A2!', 'C#3',  'E3!', 'C#3', 'A2', _,
      // Section A2: DOGSTAR prominent melodic picked P-bass alt-rock showcase (rides up high to D3/F3/G3/A3!)
      'D3!', 'D3\'', 'F3!', 'D3~', 'C3!', 'A2', 'G2~', 'A2', 'D3!', 'C3', 'A2!', 'G2', 'F2~', 'G2', 'A2!', 'C3',
      'Bb2!', 'Bb2\'', 'D3!', 'C3~', 'A2', 'F2', 'G2', 'A2', 'C3!', 'C3\'', 'E3!', 'D3~', 'C3', 'G2', 'A2', 'C3',
      'D3!', 'D3\'', 'G3!', 'F3~', 'D3!', 'C3', 'A2~', 'F2', 'G2!', 'A#2', 'D3!', 'F3~', 'D3', 'A#2', 'G2', 'F2',
      'Bb2!', 'A2', 'G2', 'F2', 'G2!', 'A#2', 'D3', 'C3',    'A2!', 'C#3', 'E3!', 'G3', 'E3!', 'C#3', 'A2', _,
      // Section B: The Jesus and Mary Chain driving fuzz-wall chorus bass (Dm5 -> Bb5 -> F5 -> C5 | Dm5 -> Bb5 -> G5 -> A5)
      'D2!', 'D2\'', 'D2', 'D2\'', 'D2', 'D2\'', 'D3', 'C3', 'Bb1!', 'Bb1\'', 'Bb1', 'Bb1\'', 'Bb1', 'Bb1\'', 'F2', 'D2',
      'F2!', 'F2\'', 'F2', 'F2\'', 'F2', 'F2\'', 'C3', 'A2', 'C2!', 'C2\'', 'C2', 'C2\'', 'C2', 'C2\'', 'G2', 'E2',
      'D2!', 'D2\'', 'D2', 'D2\'', 'D2', 'D2\'', 'F2', 'A2', 'Bb1!', 'Bb1\'', 'Bb1', 'Bb1\'', 'Bb1', 'Bb1\'', 'D2', 'F2',
      'G1!', 'G1\'', 'G1', 'G1\'', 'G2!', 'F2', 'D2', 'A#1', 'A1!', 'A1\'', 'A2!', 'G2', 'E2', 'C#2', 'A1', _,
      // Section C: Metal Slug tunnel rock-fusion explosion! (Gm9 -> C13 -> Fmaj9 -> Bbmaj9 -> Em7b5 -> A7s9 -> Dm11 -> A7s9)
      'G2!', 'G2?', _, 'G3!',  _, 'D2', 'F2~', 'G2',        'C2!', 'C2?', _, 'C3!',   _, 'G2', 'A#2', 'C3',
      'F2!', 'F2?', _, 'F3!',  _, 'C2', 'E2~', 'F2',        'Bb1!', 'Bb1?', _, 'Bb2!',_, 'F2', 'A2', 'Bb2',
      'E2!', 'E2?', _, 'E3!',  _, 'A#2', 'G2', 'E2',        'A1!', 'A1?', _, 'A2!',   _, 'E2', 'G2', 'C#2',
      'D2!', 'F2', 'G2~', 'A2','C3!', 'A2', 'G2', 'F2',     'A1!', _, 'A2!', _,       'E2', 'C#2v', _, _
    ],
    lead: [
      // Section A: Crisp jangly Orange Juice clean-Strat Postcard funk melody!
      'F5\'', _, 'A5!', 'G5',  'F5\'', _, 'D5', _,          'G5\'', _, 'A#5!', 'A5',  'G5', 'F5', 'D5', _,
      'E5\'', _, 'G5!', 'F5',  'E5\'', _, 'C5', _,          'F5!', '-', 'A5', 'G5',   'F5', 'C5', _, _,
      'A5\'', _, 'F5!', 'D5',  'C5', 'D5', 'F5!', _,        'F5\'', _, 'D5!', 'A#4',  'D5', 'F5', 'A5', _,
      'G5!', '-', 'A#5', 'A5', 'G5', 'F5', 'D5', _,         'E5!', 'C#5', 'A4', 'C#5','E5', 'G5', 'A5v', _,
      // Section A2: Spacious clean-guitar punctuations letting the melodic Dogstar P-bass shine front & center!
      _, _, _, _,              'A5\'', _, 'F5', _,          _, _, _, _,               'C6', '-', 'A5', _,
      _, _, _, _,              'F5\'', _, 'D5', _,          _, _, _, _,               'G5', '-', 'E5', _,
      _, _, _, _,              'A5\'', _, 'F5', _,          _, _, _, _,               'A#5', '-', 'G5', _,
      'F5!', '-', 'D5', _,     'G5!', '-', 'A#5', _,        'A5!', '-', 'G5', 'E5',   'C#5', 'A4', _, _,
      // Section B: The Jesus and Mary Chain hypnotic reverb-soaked fuzz-wall chorus melody!
      'F5!', '-', '-', '-',    'D5', '-', 'F5', 'G5',       'F5!', '-', '-', '-',     'D5', '-', _, _,
      'A5!', '-', '-', '-',    'F5', '-', 'A5', 'C6',       'G5!', '-', '-', '-',     'E5', '-', _, _,
      'F5!', '-', '-', '-',    'A5!', '-', 'G5', 'F5',      'D5!', '-', '-', '-',     'F5', '-', 'A5', _,
      'A#5!', '-', '-', 'A5',  'G5', '-', 'F5', 'D5',       'E5!', '-', 'A5', 'C#6',  'A5!v', '-', _, _,
      // Section C: Metal Slug tunnel rock-fusion blazing guitar solo!
      'G5^', '-', 'A5', 'A#5', 'D6!', '-', 'C6', 'A#5',     'A5', 'G5', 'E5', 'G5',   'A#5!', '-', 'A5', 'G5',
      'A5^', '-', 'G5', 'F5',  'C5', 'E5', 'G5', 'A5',      'F5!', '-', 'A5', 'C6',   'D6!', '-', 'C6', 'A5',
      'A#5!^', '-', 'A5', 'G5','E5', 'G5', 'A#5', 'D6~',    'C#6!', '-', 'A5', 'G5',  'E5', 'G5', 'A5', 'C#6~',
      'D6!', '-', 'C6', 'A5',  'G5^', 'F5', 'D5', 'F5',     'A5!v', '-', '-', '-',    _, _, _, _
    ],
    chord: [
      // Section A: Bright Orange Juice Rhodes/indie-funk comp
      ...splitChordBar(CH.Dm7, [2, 6], CH.Gm7, [10, 14], 1),
      ...splitChordBar(CH.C, [2, 6], CH.Fmaj7, [10, 14], 1),
      ...splitChordBar(CH.Dm7, [2, 6], CH.Bbmaj7, [10, 14], 1),
      ...splitChordBar(CH.Gm7, [2, 6], CH.A7, [8, 11, 14], 1),
      // Section A2: Tight Dogstar alt-rock muted guitar backing (stays out of P-bass's way!)
      ...stabBar(CH.Dm5, [0, 6, 12], 1),
      ...splitChordBar(CH.Bb5, [0, 6], CH.C5, [8, 14], 1),
      ...splitChordBar(CH.Dm5, [0, 6], CH.G5, [8, 14], 1),
      ...splitChordBar(CH.Bb5, [0, 6], CH.A7, [8, 11, 14], 1),
      // Section B: Massive Jesus & Mary Chain fuzz-wall power chords!
      ...splitChordBar(CH.Dm5, [0, 3, 6], CH.Bb5, [8, 11, 14], 1),
      ...splitChordBar(CH.F5, [0, 3, 6], CH.C5, [8, 11, 14], 1),
      ...splitChordBar(CH.Dm5, [0, 3, 6], CH.Bb5, [8, 11, 14], 1),
      ...splitChordBar(CH.G5, [0, 3, 6], CH.A5, [8, 10, 12, 14], 1),
      // Section C: Swirling Metal Slug Hammond B3 tunnel overdrive!
      ...splitPadBar(CH.Gm9, CH.C13),
      ...splitPadBar(CH.Fmaj9, CH.Bbmaj9),
      ...splitPadBar(CH.Em7b5, CH.A7s9),
      ...splitChordBar(CH.Dm11, [0, 3, 6], CH.A7s9, [8, 10], 1)
    ],
    arp: [
      // Section A: Jangly Orange Juice Postcard chorus-guitar offbeats!
      _, 'D5\'', _, 'F5', _, 'A5\'', _, _,        _, 'G4\'', _, 'A#4', _, 'D5\'', _, _,
      _, 'C5\'', _, 'E5', _, 'G5\'', _, _,        _, 'F4\'', _, 'A4', _, 'C5\'', _, _,
      _, 'D5\'', _, 'F5', _, 'A5\'', _, _,        _, 'A#4\'', _, 'D5', _, 'F5\'', _, _,
      _, 'G4\'', _, 'A#4', _, 'D5\'', _, _,       'A4\'', _, 'C#5', 'E5', 'A5!', _, _, _,
      // Section A2: Sparkling Dogstar chorus clean-guitar counter-arps
      'A4?', _, _, 'F5', _, _, 'D5?', _,          'A4?', _, _, 'E5', _, _, 'C5?', _,
      'F4?', _, _, 'D5', _, _, 'A#4?', _,         'G4?', _, _, 'E5', _, _, 'C5?', _,
      'A4?', _, _, 'F5', _, _, 'D5?', _,          'G4?', _, _, 'D5', _, _, 'A#4?', _,
      'F4?', _, _, 'D5', _, _, 'G4?', _,          'A4?', _, 'C#5', _, 'E5', _, _, _,
      // Section B: Punchy Metal Slug brass_riff punches beneath JAMC fuzz wall!
      'D5\'', _, _, _, 'A5\'', _, _, _,           'A#4\'', _, _, _, 'F5\'', _, _, _,
      'F5\'', _, _, _, 'C6\'', _, _, _,           'C5\'', _, _, _, 'G5\'', _, _, _,
      'D5\'', _, _, _, 'F5\'', _, _, _,           'A#4\'', _, _, _, 'D5\'', _, _, _,
      'G4\'', _, _, 'D5\'', _, _, 'A#4\'', _,     'A4\'', _, 'C#5', 'E5', 'A5!', _, _, _,
      // Section C: Funky Clavinet clicks under Hammond/guitar solo
      'G4\'', _, _, 'F5?', _, _, 'A4\'', _,       'C4\'', _, _, 'A#4?', _, _, 'E4\'', _,
      'F4\'', _, _, 'E5?', _, _, 'G4\'', _,       'A#3\'', _, _, 'A4?', _, _, 'C5\'', _,
      'E4\'', _, _, 'D5?', _, _, 'G4\'', _,       'A3\'', _, _, 'G4?', _, 'C#4\'', _, _,
      'D4\'', _, 'A4?', _, 'C5\'', _, _, _,       'A3\'', _, 'C#4', 'G4', _, _, _, _
    ],
    counter: [
      ...restBar(4),
      // Section A2: Subtle warm horn stabs framing the Dogstar P-bass bars
      _, _, _, _, _, _, _, _,                     _, _, _, _, _, _, 'F5\'', 'A5!',
      _, _, _, _, _, _, _, _,                     _, _, _, _, _, _, 'E5\'', 'G5!',
      _, _, _, _, _, _, _, _,                     _, _, _, _, _, _, 'A#4\'', 'D5!',
      _, _, _, _, _, _, _, _,                     _, _, _, _, _, _, 'C#5\'', 'E5!',
      // Section B: Twin stereo JAMC fuzz-wall counter-guitar drones & feedback harmonies!
      'A5', '-', '-', '-', 'F5', '-', _, _,       'A#5', '-', '-', '-', 'F5', '-', _, _,
      'C6', '-', '-', '-', 'A5', '-', _, _,       'C6', '-', '-', '-', 'G5', '-', _, _,
      'A5', '-', '-', '-', 'D6', '-', _, _,       'F5', '-', '-', '-', 'A#5', '-', _, _,
      'D6', '-', 'A#5', '-', 'G5', '-', _, _,     'C#6', '-', 'A5', '-', 'E5', '-', _, _,
      // Section C: Metal Slug big-band horn stabs!
      _, _, _, _, _, _, 'F4\'', 'G4!',            _, _, _, _, _, _, 'A#4\'', 'C5!',
      _, _, _, _, _, _, 'E4\'', 'F4!',            _, _, _, _, _, _, 'A4\'', 'A#4!',
      _, _, _, _, _, _, 'G4\'', 'A#4!',           _, _, _, _, _, _, 'G4\'', 'A4!',
      'F5!', '-', 'D5', _, _, _, _, _,            'A5!v', '-', _, _, _, _, _, _
    ],
    drums:
      // A: Crisp Orange Juice Postcard Records indie-funk groove
      'K.h.S.s..hK.x...' +
      'K.h.S.s..KK.S...' +
      'K.h.S.s..hK.S.s.' +
      'K.K.S.s..hK.fTtS' +
      // A2: Tight Dogstar alt-rock driving pocket
      'K..KS...K.K.S.s.' +
      'K..KS...K.K.S.Tt' +
      'K..KS...K.K.S.s.' +
      'K.K.S.s.K.KKfTSS' +
      // B: Iconic The Jesus and Mary Chain "Just Like Honey" Ronettes beat (K..K..S...K.S...)!
      'K..K..S...K.S...' +
      'K..K..S...K.STtS' +
      'K..K..S...K.S...' +
      'K..K..S...K.fTSS' +
      // C: Metal Slug tunnel rock-fusion explosion!
      'K.h.S.s..hK.S.s.' +
      'K.h.S.s..KK.S.Tt' +
      'K.h.S.s..hK.S.s.' +
      'K..KS.s.f.TTSS..',
    perc:
      'C..h..h.H.g.h.H.' +
      '...h..h.H.g.h.H.' +
      'C..h..h.H.g.h.H.' +
      '...h..h.H..m....' +
      'C.H.P.H.R.H.P.H.' +
      '..H.P.H.R.H.P...' +
      'C.H.P.H.R.H.P.H.' +
      '..H.P.H.b.H.m...' +
      'C...R.P...R.P.R.' +
      '....R.P...R.P...' +
      'C...R.P...R.P.R.' +
      '....R.P...R.P...' +
      'C.R.g.R.m.R.g.R.' +
      '..R.g.R.m.R.P...' +
      'C.R.g.R.b.R.g.R.' +
      'C.m.b.m.C.......'
  },

  // =========================================================================
  // 5. BERLIN STREET - "Kotti Midnight Funk" (256 steps / 16 bars, 130 BPM, E Minor)
  // Pet Shop Boys x TWRP
  // A (1-4): Pulsing Pet Shop Boys minor-9th synth-pop bass + gated80s snare + Rhodes & midnight bells
  // A2 (5-8): TWRP 4-vowel parallel-bandpass wah-talkbox funk showcase over crisp Rhodes & Clavinet!
  // B (9-12): Euphoric chorus - lush chorus strings hold full harmony while horns/brass punctuate bar hits!
  // C (13-16): TWRP funk-rock guitar solo trading riffs with talkbox over Kreuzberg midnight groove!
  // =========================================================================
  berlin_street: {
    bpm: 130,
    loop: true,
    bassStyle: 'electro_funk',
    leadStyle: 'bell',
    chordStyle: 'rhodes_ep',
    arpStyle: 'pluck',
    counterStyle: 'talkbox_lead',
    sections: {
      A:  { bassStyle: 'electro_funk', leadStyle: 'bell',         chordStyle: 'rhodes_ep',     arpStyle: 'pluck',      counterStyle: 'bell',         snareStyle: 'gated80s' },
      A2: { bassStyle: 'funk_bass',    leadStyle: 'talkbox_lead', chordStyle: 'rhodes_ep',     arpStyle: 'funk_clav',  counterStyle: 'bell',         snareStyle: 'gated80s' },
      B:  { bassStyle: 'electro_funk', leadStyle: 'horn_section', chordStyle: 'strings',       arpStyle: 'brass_riff', counterStyle: 'supersaw',     snareStyle: 'gated80s' },
      C:  { bassStyle: 'funk_bass',    leadStyle: 'lead_guitar',  chordStyle: 'rhythm_guitar', arpStyle: 'funk_clav',  counterStyle: 'talkbox_lead', snareStyle: 'gated80s' }
    },
    kickStyle: 'techno',
    snareStyle: 'gated80s',
    swing: 0.02,
    sidechainDepth: 0.34,
    reverbMix: 0.36,
    delayMix: 0.28,
    sectionFilter: [
      0.86, 0.94, 1.04, 1.14,
      1.10, 1.18, 1.24, 1.30,
      1.18, 1.26, 1.32, 1.38,
      1.20, 1.28, 1.34, 1.40
    ],
    bassVol: 0.30,
    leadVol: 0.152,
    chordVol: 0.076,
    arpVol: 0.048,
    counterVol: 0.090,
    bass: [
      // Section A: Pulsing Pet Shop Boys 16th-note minor-9th synth-pop octave bass!
      'E2!', 'E2\'', 'E3!', 'E2\'',  'G2', 'E2\'', 'B2~', 'E2\'',  'E2!', 'E2\'', 'E3!', 'E2\'',  'D3', 'B2', 'G2', 'E2\'',
      'C2!', 'C2\'', 'C3!', 'C2\'',  'G2', 'C2\'', 'B2~', 'C2\'',  'C2!', 'C2\'', 'C3!', 'C2\'',  'G2', 'E2', 'G2', 'B2',
      'D2!', 'D2\'', 'D3!', 'D2\'',  'A2', 'D2\'', 'F#2~', 'D2\'', 'D2!', 'D2\'', 'D3!', 'D2\'',  'A2', 'F#2', 'D2', 'F#2',
      'B1!', 'B1\'', 'B2!', 'B1\'',  'F#2', 'B1\'', 'A2', 'F#2',   'D2!', 'D2\'', 'A2', 'D3',     'B2', 'A2', 'F#2', _,
      // Section A2: Rubbery TWRP slap-funk pocket under 4-vowel talkbox!
      'E2!', 'E2?', 'E3!', _,        'B2', 'A2', 'G2~', 'E2',      'C2!', 'C2?', 'C3!', _,        'G2', 'E2', 'G2', 'B2',
      'D2!', 'D2?', 'D3!', _,        'A2', 'F#2', 'A2', 'D3',      'B1!', 'B1?', 'B2!', _,        'F#2', 'D#2', 'F#2', 'A2',
      'E2!', 'E2?', 'E3!', _,        'D3', 'B2', 'G2', 'E2',       'C2!', 'C2?', 'C3!', _,        'G2', 'A2', 'B2', 'C3',
      'A1!', 'A1?', 'A2!', _,        'D2!', _, 'A2', 'D3',         'B1!', _, 'B2!', 'A2',         'F#2', 'D#2v', _, _,
      // Section B: Euphoric Pet Shop Boys synth-pop octave chorus!
      'C2!', 'C2\'', 'C3!', 'C2\'',  'G2', 'C2\'', 'C3', 'G2',     'D2!', 'D2\'', 'D3!', 'D2\'',  'A2', 'D2\'', 'D3', 'A2',
      'E2!', 'E2\'', 'E3!', 'E2\'',  'B2', 'E2\'', 'E3', 'B2',     'G2!', 'G2\'', 'G3!', 'G2\'',  'D3', 'B2', 'G2', 'B2',
      'A1!', 'A1\'', 'A2!', 'A1\'',  'E2', 'A1\'', 'A2', 'E2',     'B1!', 'B1\'', 'B2!', 'B1\'',  'F#2', 'B1\'', 'B2', 'F#2',
      'C2!', 'C2\'', 'C3!', 'C2\'',  'G2', 'C2\'', 'C3', 'G2',     'D2!', 'D2\'', 'D3!', 'A2',    'F#2', 'G2', 'A2', _,
      // Section C: TWRP funk-rock guitar solo bridge (Am11 -> Bm9 -> Cmaj9 -> D13 -> Gmaj9 -> Cmaj9 -> F#m7b5 -> B7s9)
      'A1!', 'A1?', 'A2!', _,        'E2', 'G2~', 'A2', 'G2',      'B1!', 'B1?', 'B2!', _,        'F#2', 'A2~', 'B2', 'A2',
      'C2!', 'C2?', 'C3!', _,        'G2', 'B2', 'C3', 'B2',       'D2!', 'D2?', 'D3!', _,        'A2', 'F#2', 'D2', 'F#2',
      'G1!', 'G1?', 'G2!', _,        'D2', 'E2', 'G2', 'B2',       'C2!', 'C2?', 'C3!', _,        'G2', 'E2', 'G2', 'A2',
      'F#1!', 'F#1?', 'F#2!', 'E2',  'C2', 'A1', 'F#1', 'A1',      'B1!', _, 'B2!', 'A2',         'F#2', 'D#2v', _, _
    ],
    lead: [
      // Section A: Shimmering Berlin midnight Pet Shop Boys motif
      'B4', '-', 'E5!', '-',   'G5', '-', 'F#5', 'E5',      'D5', _, 'E5', '-',      'B4', '-', _, _,
      'C5', '-', 'E5!', '-',   'G5', '-', 'A5', 'G5',       'E5', '-', 'C5', '-',    'E5', 'G5', _, _,
      'F#5!', '-', 'A5', '-',  'B5!', '-', 'A5', 'F#5',     'D5', '-', 'F#5', 'A5',  'G5', 'F#5', _, _,
      'D5', '-', 'B4', '-',    'F#5', '-', 'E5', 'D5',      'B4', '-', 'D5', 'E5',   'F#5!', '-', _, _,
      // Section A2: Funky TWRP 4-vowel wah-talkbox lead with juicy scoops (^) & glides (~)!
      'B4^', '-', 'E5~', 'G5', 'A5!^', '-', 'G5', 'E5',     'G5^', '-', 'E5~', 'D5', 'C5', 'E5', _, _,
      'F#5^', '-', 'A5~', 'B5','A5!', '-', 'F#5', 'D5',     'F#5^', '-', 'D#5', 'B4','F#5v', '-', _, _,
      'E5^', '-', 'G5~', 'B5', 'D6!^', '-', 'B5', 'G5',     'E5^', '-', 'G5~', 'A5', 'G5', 'E5', _, _,
      'C5^', '-', 'E5~', 'G5', 'F#5!', '-', 'A5', 'D5',     'B5!v', '-', '-', 'A5',  'F#5', 'D#5', _, _,
      // Section B: Soaring Pet Shop Boys x TWRP rooftop brass chorus!
      'G5!', '-', '-', 'E5',   'C5', '-', 'E5', 'G5',       'A5!', '-', '-', 'F#5',  'D5', '-', _, _,
      'B5!', '-', '-', 'A5',   'G5', '-', 'E5', 'G5',       'D6!', '-', '-', 'B5',   'A5', 'G5v', _, _,
      'C6!', '-', '-', 'B5',   'A5', '-', 'E5', _,          'B5!', '-', '-', 'A5',   'F#5', 'D5v', _, _,
      'C6!', '-', 'B5', 'G5',  'E5', '-', _, _,             'A5!', '-', '-', 'F#5',  'D5', 'E5', 'F#5v', _,
      // Section C: TWRP funk-rock electric guitar solo!
      'E5^', '-', 'G5', 'A5~', 'C6!', '-', 'A5', 'G5',      'F#5^', '-', 'A5', 'B5~','D6!', '-', 'B5', 'A5',
      'G5^', '-', 'B5', 'C6',  'E6!', '-', 'D6', 'B5',      'A5!', '-', 'F#5', 'D5', 'F#5', 'A5', 'D6', _,
      'B5^', '-', 'A5', 'G5',  'D5', 'E5', 'G5', 'B5',      'C6!', '-', 'B5', 'G5',  'E5', 'G5', 'C6', _,
      'A5!^', '-', 'G5', 'F#5','E5', 'C5', 'E5', 'A5',      'B5!v', '-', 'A5', 'F#5','D#5', 'B4', _, _
    ],
    chord: [
      // Section A: Midnight Rhodes EP stabs
      ...stabBar(CH.Em9, [2, 6, 10, 14], 1),
      ...stabBar(CH.Cmaj9, [2, 6, 10, 14], 1),
      ...stabBar(CH.D13, [2, 6, 10, 14], 1),
      ...splitChordBar(CH.Bm9, [2, 6], CH.D13, [10, 12, 14], 1),
      // Section A2: Crisp Rhodes EP funk comping (FIXED: no slow-attack strings on short stabs!)
      ...splitChordBar(CH.Em11, [0, 3, 6], CH.Cmaj9, [8, 11, 14], 1),
      ...splitChordBar(CH.D13, [0, 3, 6], CH.B7s9, [8, 11, 14], 1),
      ...splitChordBar(CH.Em9, [0, 3, 6], CH.Cmaj9, [8, 11, 14], 1),
      ...quarterChordBar(CH.Am11, CH.D13, CH.B7s9, CH.B7s9, 2),
      // Section B: Wide pumping stereo-chorus STRINGS holding full harmony (FIXED: ZERO 5-step silent voids!)
      ...splitPadBar(CH.Cmaj9, CH.D13),
      ...splitPadBar(CH.Em11, CH.G13),
      ...splitPadBar(CH.Am11, CH.Bm9),
      ...splitPadBar(CH.Cmaj9, CH.D13),
      // Section C: Funk-rock rhythm guitar skanks!
      ...splitChordBar(CH.Am11, [0, 3, 6], CH.Bm9, [8, 11, 14], 1),
      ...splitChordBar(CH.Cmaj9, [0, 3, 6], CH.D13, [8, 11, 14], 1),
      ...splitChordBar(CH.Gmaj9, [0, 3, 6], CH.Cmaj9, [8, 11, 14], 1),
      ...splitChordBar(CH.Fsm7b5, [0, 3, 6], CH.B7s9, [8, 10, 12], 1)
    ],
    arp: [
      // Section A: Pulsing Pet Shop Boys minor-9th synth-pop arps
      'E4', _, 'B4?', _, 'F#5', _, 'G4?', _,     'E4', _, 'B4?', _, 'D5', _, 'F#5?', _,
      'C4', _, 'G4?', _, 'D5', _, 'E4?', _,      'C4', _, 'G4?', _, 'B4', _, 'D5?', _,
      'D4', _, 'A4?', _, 'F#4', _, 'B4?', _,     'D4', _, 'A4?', _, 'C5', _, 'F#4?', _,
      'B3', _, 'F#4?', _, 'D4', _, 'C#5?', _,    'D4', _, 'A4?', _, 'F#4', _, 'B4?', _,
      // Section A2: Funky TWRP Clavinet groove
      'E4\'', _, 'G4?', _, 'D5\'', _, 'A4?', _,  'C4\'', _, 'E4?', _, 'B4\'', _, 'D5?', _,
      'D4\'', _, 'F#4?', _, 'C5\'', _, 'B4?', _, 'B3\'', _, 'D#4?', _, 'A4\'', _, 'D5?', _,
      'E4\'', _, 'B4?', _, 'F#5\'', _, _, _,     'C4\'', _, 'G4?', _, 'D5\'', _, _, _,
      'A4\'', _, 'D5?', _, 'D4\'', _, 'C5?', _,  'B3\'', _, 'D#4', 'A4', 'D5!', _, _, _,
      // Section B: Dramatic bar-hit brass_riff punches while strings sustain harmony!
      'C5!', _, _, _, _, _, _, _,                'D5!', _, _, _, _, _, 'F#5\'', _,
      'E5!', _, _, _, _, _, _, _,                'G5!', _, _, _, _, _, 'B5\'', _,
      'A4!', _, _, _, _, _, _, _,                'B4!', _, _, _, _, _, 'F#5\'', _,
      'C5!', _, _, _, _, _, 'E5\'', _,           'D5!', _, _, _, 'F#5\'', _, 'A5!', _,
      // Section C: Tight funk-clav behind guitar solo
      'A4\'', _, _, 'G5?', _, _, 'D5\'', _,      'B4\'', _, _, 'A5?', _, _, 'C#5\'', _,
      'C5\'', _, _, 'B5?', _, _, 'D5\'', _,      'D5\'', _, _, 'C6?', _, _, 'B5\'', _,
      'G4\'', _, _, 'F#5?', _, _, 'A4\'', _,     'C5\'', _, _, 'B5?', _, _, 'D5\'', _,
      'F#4\'', _, _, 'E5?', _, _, 'C5\'', _,     'B3\'', _, 'D#4', 'A4', _, _, _, _
    ],
    counter: [
      ...restBar(4),
      // A2: Shimmering bell chimes answering talkbox
      _, _, _, _, _, _, _, _,               _, _, _, _, _, _, 'E5', 'G5',
      _, _, _, _, _, _, _, _,               _, _, _, _, _, _, 'F#5', 'A5',
      _, _, _, _, _, _, _, _,               _, _, _, _, _, _, 'B5', 'G5',
      _, _, _, _, _, _, _, _,               _, _, _, _, _, _, 'F#5', 'D#5',
      // B: Lush Pet Shop Boys supersaw chorus harmony!
      _, _, _, _, 'G4', '-', _, _,          _, _, _, _, _, _, 'A4', 'D5',
      _, _, _, _, 'E5', '-', _, _,          _, _, _, _, _, _, 'B4', 'D5',
      _, _, _, _, 'E5', '-', _, 'A4',       _, _, _, _, _, _, 'F#4', 'B4',
      _, _, _, _, _, _, 'G4', 'C5',         _, _, _, _, 'F#4', '-', _, _,
      // C: Cheeky TWRP talkbox answers trading with guitar solo!
      _, _, _, _, _, _, 'G4^', 'A4!',       _, _, _, _, _, _, 'A4^', 'B4!',
      _, _, _, _, _, _, 'B4^', 'C5!',       _, _, _, _, _, _, 'C5^', 'D5!',
      _, _, _, _, _, _, 'F#4^', 'G4!',      _, _, _, _, _, _, 'B4^', 'C5!',
      'C5^', '-', 'A4', _, _, _, _, _,      'B5!v', '-', _, _, _, _, _, _
    ],
    drums:
      // A: Sleek Berlin synth-pop 4-on-the-floor with gated80s snare!
      'K..hS..hK..hS..h' +
      'K..hS..hK..hS.sh' +
      'K..hS..hK..hS..h' +
      'K..hS..hK.K.sSSS' +
      // A2: TWRP funk pocket with gated80s crack!
      'K..hS.shK..KS.sh' +
      'K..hS.shK..KS.Tt' +
      'K..hS.shK..KS.sh' +
      'K..hS.shK.K.fTSS' +
      // B: Euphoric synth-pop chorus
      'K..hS..hK..hS..h' +
      'K..hS..hK..hS.Tt' +
      'K..hS..hK..hS..h' +
      'K..hS..hK.K.fTSS' +
      // C: TWRP funk-rock guitar solo groove!
      'K..hS.shK..KS.sh' +
      'K..hS.shK..KSTtS' +
      'K..hS.shK..KS.sh' +
      'K..hS.s.f.TTSS..',
    perc:
      'C.H.P.H...H.P.H.' +
      '..H.P.H...H.P.H.' +
      'C.H.P.H...H.P.H.' +
      '..H.P.H...H.P...' +
      'C.H.P.H.g.H.P.H.' +
      '..H.P.H.g.H.P...' +
      'C.H.P.H.g.H.P.H.' +
      '..H.P.H.g.H.m...' +
      'C.w.P.w.R.w.P.w.' +
      '..w.P.w.R.w.P...' +
      'C.w.P.w.R.w.P.w.' +
      '..w.P.w.R.w.m...' +
      'C.R.P.R.b.R.P.R.' +
      '..R.P.R.b.R.m...' +
      'C.R.P.R.b.R.P.R.' +
      'C.b.m.b.C.......'
  },

  // =========================================================================
  // 6. BERLIN CLUB - "Concrete Acid 140" (256 steps / 16 bars, 142 BPM, F# Minor)
  // The Prodigy ("Breathe / Voodoo People / Firestarter")
  // A (1-4): Diode-clipped screaming 303 bass with syncopated rests & slides + punk guitar stabs + Amen breakbeat!
  // A2 (5-8): Snarling chromatic Phrygian punk guitar + active rave counter stabs!
  // B (9-12): Full strobe Voodoo People peak - supersaw + snarling punk counter + diode 303!
  // C (13-16): 2-bar kick-out 303 filter tension build + snare roll -> nuclear drop!
  // =========================================================================
  berlin_club: {
    bpm: 142,
    loop: true,
    bassStyle: 'acid',
    leadStyle: 'lead_guitar',
    chordStyle: 'rhythm_guitar',
    arpStyle: 'acid_seq',
    counterStyle: 'trance',
    sections: {
      A:  { bassStyle: 'acid', leadStyle: 'lead_guitar', chordStyle: 'rhythm_guitar', arpStyle: 'acid_seq', counterStyle: 'trance',       snareStyle: 'breakbeat' },
      A2: { bassStyle: 'acid', leadStyle: 'lead_guitar', chordStyle: 'rhythm_guitar', arpStyle: 'acid_seq', counterStyle: 'trance',       snareStyle: 'breakbeat' },
      B:  { bassStyle: 'acid', leadStyle: 'supersaw',    chordStyle: 'rhythm_guitar', arpStyle: 'acid_seq', counterStyle: 'lead_guitar',  snareStyle: 'breakbeat' },
      C:  { bassStyle: 'acid', leadStyle: 'lead_guitar', chordStyle: 'hammond_organ', arpStyle: 'acid_seq', counterStyle: 'horn_section', snareStyle: 'breakbeat' }
    },
    kickStyle: 'rock',
    snareStyle: 'breakbeat',
    swing: 0,
    humanize: true,
    sidechainDepth: 0.42,
    reverbMix: 0.32,
    delayMix: 0.28,
    sectionFilter: [
      0.74, 0.86, 0.98, 1.12,
      1.12, 1.20, 1.26, 1.34,
      1.24, 1.32, 1.38, 1.44,
      0.72, 0.94, 1.28, 1.46
    ],
    bassVol: 0.30,
    leadVol: 0.152,
    chordVol: 0.072,
    arpVol: 0.050,
    counterVol: 0.090,
    bass: [
      // Section A: Diode-driven TB-303 with authentic syncopated rests, slides (~) & accents (!)!
      'F#2!', _, 'F#3!~', 'F#2?',  _, 'G2!~', 'F#2', _,      'F#2!', _, 'E3!~', 'F#2?',  'C#3', _, 'A2~', 'F#2',
      'D2!', _, 'D3!~', 'D2?',     _, 'E2!~', 'D2', _,       'D2!', _, 'A2!', 'D2?',     'D3~', _, 'A2', 'F#2',
      'E2!', _, 'E3!~', 'E2?',     _, 'G#2!~', 'E2', _,      'E2!', _, 'B2!', 'E2?',     'E3~', _, 'B2', 'G#2',
      'C#2!', _, 'C#3!~', 'C#2?',  'F2!', _, 'G#2!~', _,     'E2!', _, 'E3!~', _,        'B2!', 'G#2', 'E2', _,
      // Section A2: Snarling Prodigy acid-punk groove with slides!
      'F#2!', 'F#2?', 'F#3!~', _,  'G2!~', 'F#2?', 'F#3!', _, 'F#2!', _, 'E3!~', 'C#3',  'A2', _, 'G2~', 'F#2',
      'D2!', 'D2?', 'D3!~', _,     'F#2~', 'D2?', 'D3!', _,   'D2!', _, 'A2!~', 'F#2',   'B2', _, 'A2', 'F#2',
      'E2!', 'E2?', 'E3!~', _,     'G#2~', 'E2?', 'E3!', _,   'E2!', _, 'B2!~', 'G#2',   'C#3', _, 'B2', 'G#2',
      'C#2!', 'C#2?', 'C#3!~', 'F2','G#2!', _, 'E3!~', 'C#3', 'C#2!', _, 'G#2!', 'B2',   'C#3!', 'B2', 'G#2', _,
      // Section B: Full warehouse Voodoo People strobe peak!
      'F#2!', 'F#2?', 'F#3!~', 'A2','C#3!', _, 'F#3!~', 'E3', 'A2!', 'A2?', 'A3!~', 'A2','E3', _, 'C#3', 'G#2',
      'D2!', 'D2?', 'D3!~', 'F#2', 'A2!', _, 'D3!~', 'A2',   'C#2!', 'C#2?', 'C#3!~', 'E2','G#2', _, 'B2', 'G#2',
      'B1!', 'B1?', 'B2!~', 'D2',  'F#2!', _, 'B2!~', 'A2',  'D2!', 'D2?', 'D3!~', 'F#2','A2!', _, 'C#3', 'A2',
      'E2!', 'E2?', 'E3!~', 'G#2', 'B2!', _, 'E3!~', 'B2',   'C#2!', 'C#3!~', 'G#2', 'C#3!','E3!', 'C#3', 'B2', _,
      // Section C: Bars 13-14 kick-out 303 filter rise -> Bars 15-16 nuclear drop!
      'F#2!', '-', 'F#3~', '-',    'F#2?', _, 'G2!~', '-',    'D2!', '-', 'D3~', '-',    'D2?', _, 'F#2!~', '-',
      'B1!', '-', 'B2~', '-',      'B1?', _, 'D2!~', '-',     'C#2!', _, 'C#3!~', _,     'F2!', 'G#2', 'B2', 'C#3',
      'F#2!', _, 'F#3!~', 'A2',    'C#3!', 'F#2?', 'E3!~', 'C#3','D2!', _, 'D3!~', 'F#2','A2!', 'D3', 'C#3', 'A2',
      'E2!', _, 'E3!~', 'G#2',     'B2!', 'E3~', 'D3', 'B2',  'C#2!', 'F2', 'G#2', 'C#3!','E3!', 'C#3', 'B2', _
    ],
    lead: [
      // Section A: Snarling Prodigy "Breathe / Voodoo People" chromatic/Phrygian punk-guitar stabs!
      'F#5\'', 'F#5\'', 'G5!', 'F#5', 'E5\'', 'F#5!~', _, _,  'A5!', 'G5\'', 'F#5\'', _, 'E5', 'F#5\'', _, _,
      'D5\'', 'D5\'', 'F#5!', 'E5',   'D5\'', 'A5!~', _, _,   'F#5!', 'E5\'', 'D5\'', _, 'A4', 'D5\'', _, _,
      'E5\'', 'E5\'', 'G#5!', 'F#5',  'E5\'', 'B5!~', _, _,   'B5!', 'G#5\'', 'E5\'', _, 'G#5', 'B5\'', _, _,
      'G#5!', 'G#5\'', 'C#6!', 'B5',  'G#5\'', 'E5', _, _,    'E5!', 'G#5\'', 'B5!', _,  'G#5', 'E5\'', _, _,
      // Section A2: Razor punk-rave guitar riff climbing higher!
      'F#5^', '-', 'G5', 'F#5~', 'A5!', '-', 'G5', 'F#5',     'F#5!', 'E5\'', 'C#5', 'E5','F#5!', '-', _, _,
      'F#5^', '-', 'A5', 'D6~',  'C#6', 'B5', 'A5', 'F#5',    'A5!', 'F#5\'', 'D5', 'F#5','A5!', '-', _, _,
      'G#5^', '-', 'B5', 'E6~',  'D6', 'B5', 'G#5', 'E5',     'B5!', 'G#5\'', 'E5', 'G#5','B5!', '-', _, _,
      'C#6!', '-', 'B5', 'G#5',  'F5', 'G#5', 'B5', 'C#6',    'E6!v', '-', 'C#6', 'B5',  'G#5', '-', _, _,
      // Section B: Massive strobe supersaw warehouse anthem! (FIXED bar 12 step 12: E5 over Cs7s9, zero F#5 clash!)
      'F#5!', '-', '-', 'A5',   'C#6!', '-', 'B5', 'A5',      'A5!', '-', '-', 'C#6', 'B5', 'A5', _, _,
      'F#5!', '-', '-', 'A5',   'D6!', '-', 'C#6', 'A5',      'G#5!', '-', '-', 'C#6','B5', 'G#5', _, _,
      'D5!', '-', '-', 'F#5',   'B5!', '-', 'A5', 'F#5',      'A5!', '-', '-', 'D6',  'C#6', 'A5', _, _,
      'G#5!', '-', '-', 'B5',   'E6!', '-', 'C#6', 'B5',      'C#6!', '-', 'B5', 'G#5','E5', '-', _, _,
      // Section C: Bars 13-14 haunted tension -> Bars 15-16 nuclear punk-guitar drop! (FIXED bar 16 step 12: E5!)
      'C#5', '-', '-', '-',     'A5', '-', 'F#5', '-',        'D5', '-', '-', '-',    'A5', '-', 'F#5', '-',
      'B4', '-', 'D5', '-',     'F#5', '-', 'A5', '-',        'G#5!', '-', 'B5', 'C#6','E6!^', '-', _, _,
      'F#6!', '-', 'E6', 'C#6', 'A5^', 'C#6', 'E6', 'F#6',    'D6!', '-', 'C#6', 'A5','F#5', 'A5', 'D6', _,
      'E6!', '-', 'D6', 'B5',   'G#5', 'B5', 'E6', _,         'C#6!v', '-', 'B5', 'G#5','E5', '-', _, _
    ],
    chord: [
      // Section A: Snarling punk power-chug guitar stabs (NOT smooth trance!)
      ...stabBar(CH.Fsm5, [0, 3, 6, 10], 0),
      ...stabBar(CH.D5, [0, 3, 6, 10], 0),
      ...stabBar(CH.Em5, [0, 3, 6, 10, 14], 0),
      ...splitChordBar(CH.Cs5, [0, 3, 6], CH.Em5, [8, 11, 14], 0),
      // Section A2: Heavy industrial rhythm guitar chugs
      ...stabBar(CH.Fsm5, [0, 3, 6, 10, 14], 0),
      ...stabBar(CH.D5, [0, 3, 6, 10, 14], 0),
      ...stabBar(CH.E, [0, 3, 6, 10, 14], 0),
      ...stabBar(CH.Cs7s9, [0, 3, 6, 8, 10, 12, 14], 0),
      // Section B: Full rave-punk rhythm guitar chorus!
      ...splitChordBar(CH.Fsm5, [0, 3, 6], CH.A5, [8, 11, 14], 0),
      ...splitChordBar(CH.D5, [0, 3, 6], CH.Cs5, [8, 11, 14], 0),
      ...splitChordBar(CH.B5, [0, 3, 6], CH.D5, [8, 11, 14], 0),
      ...splitChordBar(CH.E, [0, 3, 6], CH.Cs7s9, [8, 10, 12, 14], 0),
      // Section C: Dark swirling Hammond B3 warehouse tension -> drop!
      ...splitPadBar(CH.Fsm9, CH.Dmaj9),
      ...splitPadBar(CH.Bm9, CH.Cs7s9),
      ...splitChordBar(CH.Fsm5, [0, 3, 6], CH.D5, [8, 11, 14], 1),
      ...splitChordBar(CH.E, [0, 3, 6], CH.Cs7s9, [8, 10, 12], 1)
    ],
    arp: [
      'F#4?', _, 'C#5', _, 'A4?', _, 'F#5!', _,  'F#4?', _, 'C#5', _, 'E5!', _, _, _,
      'D4?',  _, 'A4',  _, 'F#4?', _, 'D5!', _,  'D4?',  _, 'A4',  _, 'F#5!', _, _, _,
      'E4?',  _, 'B4',  _, 'G#4?', _, 'E5!', _,  'E4?',  _, 'B4',  _, 'G#5!', _, _, _,
      'C#4?', _, 'G#4', _, 'E4?',  _, 'C#5!', _, 'E4',  _, 'B4',  _, 'G#4', _, 'E5!', _,
      // A2
      'F#4', _, 'A4?', _, 'C#5', _, 'E5!', _,    'F#4', _, 'C#5?', _, 'F#5!', _, _, _,
      'D4',  _, 'F#4?', _, 'A4', _, 'C#5!', _,   'D4',  _, 'A4?', _, 'D5!', _, _, _,
      'E4',  _, 'G#4?', _, 'B4', _, 'E5!', _,    'E4',  _, 'B4?', _, 'G#5!', _, _, _,
      'C#4', _, 'F4?', _, 'G#4', _, 'B4!', _,    'C#5', _, 'E5', 'G#5', 'C#6!', _, _, _,
      // B
      'F#4', _, 'A4!', _, 'C#5', _, 'F#5', _,    'A4', _, 'C#5!', _, 'E5', _, 'A5', _,
      'D4',  _, 'F#4!', _, 'A4', _, 'D5', _,     'C#4', _, 'E4!', _, 'G#4', _, 'C#5', _,
      'B3',  _, 'D4!', _, 'F#4', _, 'B4', _,     'D4', _, 'F#4!', _, 'A4', _, 'D5', _,
      'E4',  _, 'G#4!', _, 'B4', _, 'E5', _,     'C#5', _, 'E5', 'G#5!', 'C#6!', _, _, _,
      // C: Rising tension 303 acid seq -> drop!
      'F#4?', _, 'C#5', _, 'A4!', _, 'F#5', _,   'D4?', _, 'A4', _, 'F#4!', _, 'D5', _,
      'B3?', _, 'F#4', _, 'D4!', _, 'B4', _,     'C#4', _, 'F4', 'G#4', 'B4', 'C#5', 'E5!', _,
      'F#4', _, 'C#5!', _, 'A4', _, 'F#5', _,    'D4', _, 'A4!', _, 'F#4', _, 'D5', _,
      'E4', _, 'B4!', _, 'G#4', _, 'E5', _,      'C#5', _, 'E5', 'G#5!', _, _, _, _
    ],
    counter: [
      ...restBar(4),
      // A2: Active rave-synth counter stabs answering the punk guitar (FIXED: no longer 8-bar silent!)
      _, _, _, _, _, _, 'C#5\'', 'F#5!',         _, _, _, _, _, _, 'E5\'', 'F#5!',
      _, _, _, _, _, _, 'A4\'', 'D5!',           _, _, _, _, _, _, 'F#5\'', 'A5!',
      _, _, _, _, _, _, 'B4\'', 'E5!',           _, _, _, _, _, _, 'G#5\'', 'B5!',
      _, _, _, _, _, _, 'G#5\'', 'C#6!',         _, _, _, _, _, _, 'B5\'', 'G#5!',
      // B: Gritty punk guitar counter beneath supersaw
      'C#5', '-', '-', '-', 'F#5', '-', _, _,    'C#5', '-', '-', '-', 'E5', '-', _, _,
      'D5', '-', '-', '-',  'A5', '-', _, _,     'E5', '-', '-', '-',  'G#5', '-', _, _,
      'B4', '-', '-', '-',  'D5', '-', _, _,     'F#5', '-', '-', '-', 'A5', '-', _, _,
      'E5', '-', '-', '-',  'G#5', '-', _, _,    'G#5', '-', 'E5', '-', 'C#5', '-', _, _,
      // C: Horn blasts hit on bar 15 nuclear drop!
      ...restBar(2),
      'A5!', '-', 'F#5', _, _, _, _, _,          'A5!', '-', 'F#5', _, _, _, _, _,
      'B5!', '-', 'G#5', _, _, _, _, _,          'G#5!v', '-', _, _, _, _, _, _
    ],
    drums:
      // A: Ferocious Prodigy UK big-beat breakbeat (snareStyle: 'breakbeat')!
      'K.s.S.K.k.K.S.s.' +
      'K.s.S.K.k.K.STtS' +
      'K.s.S.K.k.K.S.s.' +
      'K.K.S.K.k.K.fSSS' +
      // A2: Snarling Firestarter/Breathe break + rimshot crack
      'K.s.S.x.k.K.S.s.' +
      'K.s.S.x.k.K.STtS' +
      'K.s.S.x.k.K.S.s.' +
      'K.K.S.x.K.K.fSSS' +
      // B: Voodoo People full rave-punk peak!
      'K..KS.K.k.K.S.s.' +
      'K..KS.K.k.K.STtS' +
      'K..KS.K.k.K.S.s.' +
      'K.K.S.K.K.KKfTSS' +
      // C: 2-bar Prodigy kick-out tension build + snare roll -> nuclear drop!
      '....x.......x...' +
      's...s...s.s.SSSS' +
      'K.s.S.K.k.K.S.s.' +
      'K.K.S.K.f.TTSS..',
    perc:
      'C.H.P.H...H.P.H.' +
      '..H.P.H...H.P.H.' +
      'C.H.P.H...H.P.H.' +
      '..H.P.H...H.P...' +
      'C.H.P.H.R.H.P.H.' +
      '..H.P.H.R.H.P...' +
      'C.H.P.H.R.H.P.H.' +
      '..H.P.H.R.H.P...' +
      'C.w.P.w.R.w.P.w.' +
      '..w.P.w.R.w.P...' +
      'C.w.P.w.R.w.P.w.' +
      '..w.P.w.R.w.P...' +
      'C...R.......R...' +
      '....R.......P...' +
      'C.w.P.w.R.w.P.w.' +
      '..w.P.w.b.w.P...'
  },

  // =========================================================================
  // 7. CORVID SANCTUARY - "Parliament of Ravens" (256 steps / 16 bars, 104 BPM, A Minor)
  // Poets of the Fall ("Carnival of Rust" / "Late Goodbye")
  // A (1-4): Delayed stereo-chorus clean guitar arp + velvety Rhodes + weeping clean guitar!
  // A2 (5-8): Lyrical Marko Saaresto vocal-contour clean guitar + chorus strings + bell echoes!
  // B (9-12): TRUE Poets cathartic alt-rock crescendo - driving 8th rock bass, crunchy rhythm guitar,
  //           live rock snare+crash (K..KS...K.K.S...), soaring bent lead guitar!
  // C (13-16): Hushed prophetic twilight choral resolve gliding gently back to Bar 1!
  // =========================================================================
  corvid_sanctuary: {
    bpm: 104,
    loop: true,
    bassStyle: 'sub_reese',
    leadStyle: 'clean_guitar',
    chordStyle: 'rhodes_ep',
    arpStyle: 'clean_guitar_arp',
    counterStyle: 'bell',
    sections: {
      A:  { bassStyle: 'sub_reese', leadStyle: 'clean_guitar', chordStyle: 'rhodes_ep',     arpStyle: 'clean_guitar_arp', counterStyle: 'bell',         snareStyle: 'live' },
      A2: { bassStyle: 'funk_bass', leadStyle: 'clean_guitar', chordStyle: 'strings',       arpStyle: 'clean_guitar_arp', counterStyle: 'bell',         snareStyle: 'live' },
      B:  { bassStyle: 'rock',      leadStyle: 'lead_guitar',  chordStyle: 'rhythm_guitar', arpStyle: 'clean_guitar_arp', counterStyle: 'horn_section', snareStyle: 'live' },
      C:  { bassStyle: 'sub_reese', leadStyle: 'clean_guitar', chordStyle: 'choir_pad',     arpStyle: 'clean_guitar_arp', counterStyle: 'bell',         snareStyle: 'live' }
    },
    kickStyle: 'acoustic_band',
    snareStyle: 'live',
    swing: 0,
    sidechainDepth: 0.16,
    reverbMix: 0.48,
    delayMix: 0.34,
    sectionFilter: [
      0.76, 0.82, 0.90, 0.98,
      0.98, 1.06, 1.12, 1.18,
      1.22, 1.28, 1.34, 1.38,
      1.12, 1.06, 0.98, 0.88
    ],
    bassVol: 0.27,
    leadVol: 0.152,
    chordVol: 0.082,
    arpVol: 0.054,
    counterVol: 0.086,
    bass: [
      // Section A: Deep moonlit courtyard drone
      'A2', '-', '-', '-',  'A2?', '-', 'E2', '-',         'F2', '-', '-', '-',  'F2?', '-', 'C2', '-',
      'G2', '-', '-', '-',  'G2?', '-', 'D2', '-',         'E2', '-', '-', '-',  'E2?', '-', 'G#2', '-',
      'A2', '-', '-', '-',  'E3?', '-', 'C3', '-',         'F2', '-', '-', '-',  'C3?', '-', 'A2', '-',
      'D2', '-', '-', '-',  'D2?', '-', 'F2', '-',         'E2', '-', 'G#2', '-', 'B2', '-', 'E2', '-',
      // Section A2: Warm gentle bass pulse building emotional tension
      'A2', '-', _, 'E2?',  'A2', '-', 'G2~', 'E2',        'F2', '-', _, 'C2?',  'F2', '-', 'E2', 'C2',
      'G2', '-', _, 'D2?',  'G2', '-', 'F#2', 'D2',        'E2', '-', _, 'B1?',  'E2', '-', 'G#2', 'B2',
      'A2', '-', _, 'E2?',  'C3~', '-', 'B2', 'A2',        'F2', '-', _, 'C2?',  'A2~', '-', 'G2', 'F2',
      'D2', '-', _, 'A2?',  'F2', '-', 'D2', 'F2',         'E2!', '-', 'G#2!', '-', 'B2!', 'E3!', _, _,
      // Section B: TRUE Poets of the Fall cathartic alt-rock crescendo (driving 8th-note rock bass!)
      'F2!', _, 'F2\'', _,  'F2!', _, 'C3', _,             'G2!', _, 'G2\'', _,  'G2!', _, 'D3', _,
      'A2!', _, 'A2\'', _,  'A2!', _, 'E3', _,             'C3!', _, 'C3\'', _,  'G2!', _, 'C3', _,
      'D2!', _, 'D2\'', _,  'D2!', _, 'A2', _,             'E2!', _, 'E2\'', _,  'E2!', _, 'B2', _,
      'F2!', _, 'F2\'', _,  'A2!', _, 'F2', _,             'E2!', _, 'G#2!', _,  'B2!', _, 'E2', _,
      // Section C: Hushed prophetic twilight resolve settling into stillness
      'F2', '-', '-', '-',  'A2?', '-', 'C3', '-',         'G2', '-', '-', '-',  'B2?', '-', 'D3', '-',
      'E2', '-', '-', '-',  'G2?', '-', 'B2', '-',         'A2', '-', '-', '-',  'E2?', '-', 'A2', '-',
      'D2', '-', '-', '-',  'F2?', '-', 'A2', '-',         'F2', '-', '-', '-',  'C2?', '-', 'F2', '-',
      'E2', '-', '-', '-',  'B1?', '-', 'G#2', '-',        'A2', '-', '-', '-',  'E2?', '-', _, _
    ],
    lead: [
      // Section A: Moonlit weeping clean guitar motif
      'E5', '-', 'A5', '-',  'C6', '-', 'B5', 'A5',        'A5', '-', 'F5', '-',  _, _, _, _,
      'G5', '-', 'D5', '-',  'B4', '-', _, _,              'E5', '-', 'G#5', '-', 'B5', '-', _, _,
      'C6', '-', '-', 'B5',  'A5', '-', 'E5', _,           'D6', '-', '-', 'C6',  'A5', '-', _, _,
      'F5', '-', 'A5', 'D6', 'C6', '-', _, _,              'E5', '-', '-', 'G#5', 'B5', '-', _, _,
      // Section A2: Expressive Poets vocal-contour clean guitar melody
      'E5^', '-', '-', 'A5', 'C6!', '-', 'B5~', 'A5',      'G5', '-', 'F5', '-',  'E5', '-', _, _,
      'G5^', '-', '-', 'B5', 'A5', '-', 'G5~', 'D5',       'E5', '-', '-', 'G#5', 'B5!', '-', _, _,
      'A5^', '-', '-', 'C6', 'E6!', '-', 'D6~', 'C6',      'A5', '-', 'F5', '-',  'C6', '-', _, _,
      'A5^', '-', 'F5', 'D5','F5', '-', 'A5', _,           'G#5!', '-', 'B5', 'E6','E6!v', '-', _, _,
      // Section B: Soaring cathartic bent lead_guitar alt-rock chorus! ("Carnival of Rust" climax!)
      'A5!^', '-', 'C6', 'E6~','F6!', '-', 'E6', 'C6',     'B5!^', '-', 'D6', 'G6~','D6!', '-', 'B5', _,
      'C6!^', '-', 'E6', 'A6~','E6!', '-', 'D6', 'C6',     'G5!', '-', 'C6', 'E6!', '-', 'D6', 'C6', _,
      'A5!^', '-', 'F5', 'A5~','D6!', '-', 'C6', 'A5',     'B5!^', '-', 'G5', 'B5~','E6!', '-', 'B5', _,
      'C6!^', '-', 'A5', 'C6~','F6!', '-', 'E6', 'C6',     'B5!^', '-', 'G#5', 'B5','E6!v', '-', _, _,
      // Section C: Hushed clean guitar twilight exhale resolving softly
      'A5', '-', '-', 'F5',  'C6', '-', 'A5', _,           'B5', '-', '-', 'G5',  'D6', '-', 'B5', _,
      'B5', '-', '-', 'G5',  'E6', '-', 'D6', 'B5',        'C6', '-', '-', 'A5',  'E5', '-', _, _,
      'F5', '-', 'A5', '-',  'D6', '-', 'C6', 'A5',        'A5', '-', 'F5', '-',  'C6', '-', _, _,
      'B5', '-', '-', 'G#5', 'E5', '-', 'G#5', 'B5',       'A5', '-', '-', '-',   _, _, _, _
    ],
    chord: [
      // Section A: Intimate moonlit Rhodes EP
      ...splitPadBar(CH.Am9, CH.Fmaj9),
      ...splitPadBar(CH.G13, CH.E7b9),
      ...splitPadBar(CH.Am11, CH.Fmaj9),
      ...splitPadBar(CH.Dm11, CH.E7),
      // Section A2: Lush chorus strings pads swelling toward chorus
      ...splitPadBar(CH.Am9, CH.Fmaj9),
      ...splitPadBar(CH.G6, CH.E7),
      ...splitPadBar(CH.Am9, CH.Fmaj9),
      ...splitPadBar(CH.Dm9, CH.E7),
      // Section B: Crunchy alt-rock rhythm guitar power strums!
      ...splitChordBar(CH.F5, [0, 3, 6], CH.G5, [8, 11, 14], 1),
      ...splitChordBar(CH.A5, [0, 3, 6], CH.C5, [8, 11, 14], 1),
      ...splitChordBar(CH.Dm5, [0, 3, 6], CH.Em5, [8, 11, 14], 1),
      ...splitChordBar(CH.F5, [0, 3, 6], CH.E7, [8, 10, 12, 14], 1),
      // Section C: Hushed prophetic choir pads resolving to stillness
      ...splitPadBar(CH.Fmaj9, CH.Gmaj9),
      ...splitPadBar(CH.Em9, CH.Am9),
      ...splitPadBar(CH.Dm9, CH.Fmaj9),
      ...splitPadBar(CH.E7, CH.Am9)
    ],
    arp: [
      // Section A: Delayed stereo-chorus Poets clean guitar arpeggio
      'A4?', _, 'C5', _, 'E5', _, 'A5?', _,     'F4?', _, 'A4', _, 'C5', _, 'F5?', _,
      'G4?', _, 'B4', _, 'D5', _, 'G5?', _,     'E4?', _, 'G#4', _, 'B4', _, 'E5?', _,
      'A4?', _, 'E5', _, 'C5', _, 'B5?', _,     'F4?', _, 'C5', _, 'A4', _, 'E5?', _,
      'D4?', _, 'A4', _, 'F4', _, 'D5?', _,     'E4?', _, 'B4', _, 'G#4', _, 'E5?', _,
      // Section A2: Flowing chorus arpeggio waves
      'A4?', _, 'E5', _, 'B5?', _, 'E5', _,     'F4?', _, 'C5', _, 'G5?', _, 'C5', _,
      'G4?', _, 'D5', _, 'B5?', _, 'D5', _,     'E4?', _, 'B4', _, 'G#5?', _, 'B4', _,
      'A4?', _, 'E5', _, 'C6?', _, 'A5', _,     'F4?', _, 'C5', _, 'A5?', _, 'F5', _,
      'D4?', _, 'A4', _, 'E5?', _, 'A4', _,     'E4?', _, 'B4', _, 'G#4', _, 'E5?', _,
      // Section B: Shimmering delayed guitar arps weaving through alt-rock guitars!
      'F4', _, 'A4', 'C5', 'F5', _, 'C5', _,    'G4', _, 'B4', 'D5', 'G5', _, 'D5', _,
      'A4', _, 'C5', 'E5', 'A5', _, 'E5', _,    'C5', _, 'E5', 'G5', 'C6', _, 'G5', _,
      'D4', _, 'F4', 'A4', 'D5', _, 'A4', _,    'E4', _, 'G4', 'B4', 'E5', _, 'B4', _,
      'F4', _, 'A4', 'C5', 'F5', _, 'C5', _,    'E4', _, 'G#4', 'B4', 'E5', _, _, _,
      // Section C: Gentle twilight clean-guitar arpeggio exhale
      'F4?', _, 'C5', _, 'G5?', _, 'E5', _,     'G4?', _, 'D5', _, 'A5?', _, 'F#5', _,
      'E4?', _, 'B4', _, 'F#5?', _, 'D5', _,    'A4?', _, 'E5', _, 'B5?', _, 'E5', _,
      'D4?', _, 'A4', _, 'E5?', _, 'A4', _,     'F4?', _, 'C5', _, 'G5?', _, 'C5', _,
      'E4?', _, 'B4', _, 'G#4?', _, 'E5', _,    'A4?', _, 'E5', _, _, _, _, _
    ],
    counter: [
      ...restBar(4),
      // A2: Delicate bell echoes answering lyrical vocal lead (FIXED: bell, NOT sax_solo!)
      _, _, _, _, _, _, _, _,                   _, _, _, _, 'C6?', '-', 'A5?', '-',
      _, _, _, _, _, _, _, _,                   _, _, _, _, 'E6?', '-', 'B5?', '-',
      _, _, _, _, _, _, _, _,                   _, _, _, _, 'C6?', '-', 'A5?', '-',
      _, _, _, _, _, _, _, _,                   _, _, _, _, 'B5?', '-', 'G#5?', '-',
      // B: Symphonic horn/brass swell underpinning the cathartic rock chorus!
      'C5', '-', '-', '-',  'F5', '-', _, _,    'D5', '-', '-', '-',  'G5', '-', _, _,
      'E5', '-', '-', '-',  'A5', '-', _, _,    'E5', '-', '-', '-',  'G5', '-', _, _,
      'D5', '-', '-', '-',  'F5', '-', _, _,    'E5', '-', '-', '-',  'G5', '-', _, _,
      'A5', '-', '-', '-',  'F5', '-', _, _,    'G#5', '-', '-', '-', 'E5', '-', _, _,
      // C: Soft twilight bell droplets
      'F5?', '-', _, _,     _, _, _, _,         'G5?', '-', _, _,     _, _, _, _,
      'G5?', '-', _, _,     _, _, _, _,         'E5?', '-', _, _,     _, _, _, _,
      'D5?', '-', _, _,     _, _, _, _,         'C5?', '-', _, _,     _, _, _, _,
      'E5?', '-', _, _,     _, _, _, _,         'E5?', '-', _, _,     _, _, _, _
    ],
    drums:
      // A: Soft brushed rimshots & intimate pulse
      'K.......x.......' +
      'K.......x.......' +
      'K...h...x...h...' +
      'K...h.k.x...T.t.' +
      // A2: Warm sanctuary heartbeat building into chorus
      'K.......S..s....' +
      'K...k...S..s....' +
      'K.......S..s....' +
      'K...k...S..TTtSS' +
      // B: TRUE Poets cathartic live rock snare + crash (K..KS...K.K.S...)!
      'K..KS...K.K.S...' +
      'K..KS...K.K.S.Tt' +
      'K..KS...K.K.S...' +
      'K..KS...K.KKfTSS' +
      // C: Hushed prophetic cadence settling into stillness
      'K.......S.......' +
      'K...k...S.......' +
      'K.......x.......' +
      'K.......x.......',
    perc:
      'C.......g.......' +
      '....g...H.......' +
      'C...g...H...g...' +
      '....g...H.......' +
      'C...R...g...R...' +
      '....R...g...R...' +
      'C...R...g...R...' +
      '....R...g.......' +
      'C.w.P.w.R.w.P.w.' +
      'C.w.P.w.R.w.P...' +
      'C.w.P.w.R.w.P.w.' +
      'C.w.P.w.R.w.P...' +
      'C...R.......R...' +
      '....R.......R...' +
      'C...g.......g...' +
      '................'
  },

  // =========================================================================
  // 8. BAKI ARENA - "Underground Fight Dome" (256 steps / 16 bars, 150 BPM, E Minor)
  // Metal Slug "Steel Beast" / Guilty Gear arena tournament showdown!
  // A (1-4): Ferocious picked rock bass + palm-muted rhythm guitar + martial lead guitar
  // A2 (5-8): Big-band horn fanfare joins with cowbell & timbale battle percussion!
  // B (9-12): Heroic tournament showdown chorus - soaring horns + strings + twin guitar!
  // C (13-16): Full 4-bar blistering electric guitar tournament shred solo!
  // =========================================================================
  baki_arena: {
    bpm: 150,
    loop: true,
    bassStyle: 'picked_rock_bass',
    leadStyle: 'lead_guitar',
    chordStyle: 'rhythm_guitar',
    arpStyle: 'counter_lead',
    counterStyle: 'lead_guitar',
    sections: {
      A:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'rhythm_guitar', arpStyle: 'acid_seq',     counterStyle: 'horn_section' },
      A2: { bassStyle: 'picked_rock_bass', leadStyle: 'horn_section', chordStyle: 'rhythm_guitar', arpStyle: 'brass_riff',   counterStyle: 'lead_guitar' },
      B:  { bassStyle: 'picked_rock_bass', leadStyle: 'horn_section', chordStyle: 'strings',       arpStyle: 'counter_lead', counterStyle: 'lead_guitar' },
      C:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'horn_stabs',    arpStyle: 'counter_lead', counterStyle: 'horn_section' }
    },
    kickStyle: 'rock',
    swing: 0,
    sidechainDepth: 0.20,
    reverbMix: 0.28,
    delayMix: 0.18,
    sectionFilter: [
      0.96, 1.02, 1.08, 1.16,
      1.12, 1.18, 1.24, 1.30,
      1.20, 1.26, 1.32, 1.38,
      1.24, 1.30, 1.36, 1.42
    ],
    bassVol: 0.30,
    leadVol: 0.155,
    chordVol: 0.076,
    arpVol: 0.050,
    counterVol: 0.095,
    bass: [
      // Section A: Ferocious martial chug
      'E2!', 'E2\'', 'E2\'', 'G2',  'E2!', 'E2\'', 'A2', 'G2',  'E2!', 'E2\'', 'E2\'', 'B2',  'A2', 'G2', 'F#2', 'G2',
      'C2!', 'C2\'', 'C2\'', 'E2',  'D2!', 'D2\'', 'F#2', 'D2', 'E2!', 'E2\'', 'G2', 'B2',    'E2', 'G2', 'F#2', 'D2',
      'E2!', 'E2\'', 'B2', 'E2',    'G2!', 'G2\'', 'D3', 'G2',  'A2!', 'A2\'', 'E3', 'A2',    'B2!', 'B2\'', 'A2', 'G2',
      'C2!', 'C2\'', 'G2', 'C3',    'D2!', 'D2\'', 'A2', 'D3',  'B1!', 'B1\'', 'F#2', 'B2',   'D#2', 'E2', 'F#2', _,
      // Section A2: Driving horn-rock battle lift
      'E2!', 'E2\'', 'E3!', 'D3',   'B2', 'A2', 'G2', 'E2',     'E2!', 'E2\'', 'E3!', 'D3',   'B2', 'G2', 'A2', 'B2',
      'C2!', 'C2\'', 'C3!', 'B2',   'G2', 'E2', 'D2!', 'A2',    'E2!', 'E2\'', 'E3!', 'D3',   'B2', 'G2', 'F#2', 'D2',
      'A1!', 'A1\'', 'A2!', 'G2',   'E2', 'G2', 'B1!', 'F#2',   'C2!', 'C2\'', 'C3!', 'B2',   'D2!', 'A2', 'D3', 'A2',
      'C2!', 'C2\'', 'G2', 'C3',    'D2!', 'D2\'', 'A2', 'D3',  'B1!', 'B1\'', 'F#2', 'B2',   'D#2!', 'F#2', 'B2', _,
      // Section B: Heroic tournament showdown chorus!
      'C2!', 'C2\'', 'G2', 'C3',    'C2', 'G2', 'C3', 'G2',     'D2!', 'D2\'', 'A2', 'D3',    'D2', 'A2', 'D3', 'A2',
      'E2!', 'E2\'', 'B2', 'E3',    'E2', 'B2', 'G2', 'E2',     'G2!', 'G2\'', 'D3', 'G3',    'G2', 'D3', 'B2', 'G2',
      'A1!', 'A1\'', 'E2', 'A2',    'A1', 'E2', 'A2', 'E2',     'C2!', 'C2\'', 'G2', 'C3',    'C2', 'G2', 'C3', 'G2',
      'D2!', 'D2\'', 'A2', 'D3',    'D2', 'A2', 'F#2', 'D2',    'B1!', 'B1\'', 'F#2', 'B2',   'D#2!', 'F#2', 'B2', _,
      // Section C: 4-bar jazz-metal guitar shred bridge!
      'A1!', 'A1\'', 'E2', 'A2',    'G2', 'E2', 'D2!', 'A2',    'D2!', 'D2\'', 'A2', 'D3',    'C3', 'A2', 'F#2', 'D2',
      'G1!', 'G1\'', 'D2', 'G2',    'F#2', 'D2', 'C2!', 'G2',   'C2!', 'C2\'', 'G2', 'C3',    'B2', 'G2', 'E2', 'C2',
      'F#1!', 'F#1\'', 'C2', 'F#2', 'E2', 'C2', 'A1', 'F#1',    'B1!', 'B1\'', 'F#2', 'B2',   'A2', 'F#2', 'D#2', 'B1',
      'E2!', 'G2', 'A2~', 'B2',     'D3!', 'B2', 'A2', 'G2',    'B1!', _, 'B2!', 'A2',        'F#2', 'D#2v', _, _
    ],
    lead: [
      // Section A: Blistering fighting-spirit electric guitar riff
      'E5!', '-', 'G5', 'A5~',  'B5!^', '-', '-', 'G5',      'E5\'', 'E5\'', 'B4', 'E5',  'F#5', 'G5', _, _,
      'C5!', '-', 'E5', 'G5',   'A5!', '-', 'F#5', 'D5',     'E5!', '-', '-', 'B5',       'G5', 'F#5', _, _,
      'E5!', 'G5', 'B5!^', '-', 'D6', 'B5', 'G5', 'B5',      'C6!', '-', '-', 'A5',       'F#5', 'A5', 'B5', _,
      'E5!', 'G5', 'C6!', '-',  'F#5', 'A5', 'D6!', '-',     'B5!v', '-', '-', 'F#5',     'D#5', 'B4', _, _,
      // Section A2: Martial big-band horn fanfare!
      'B5!', '-', 'E6!', '-',   'D6', 'B5', 'A5', 'G5',      'E5!', '-', 'G5', 'A5',      'B5!v', '-', _, _,
      'G5!', '-', 'C6', 'B5',   'A5!', '-', 'F#5', 'D5',     'E5!', '-', 'G5', 'B5',      'E6!v', '-', _, _,
      'C6!', '-', 'A5', 'E5',   'B5!', '-', 'F#5', 'D5',     'C6!', '-', 'G5', 'E5',      'D6!', '-', 'A5', 'F#5',
      'E6!', '-', 'C6', 'G5',   'F#6!', '-', 'D6', 'A5',     'B5!v', '-', '-', 'A5',      'F#5', 'D#5', _, _,
      // Section B: Soaring martial brass showdown chorus!
      'G5!', '-', 'C6!', '-',   '-', 'B5', 'A5', 'G5',       'A5!', '-', 'D6!', '-',      '-', 'C6', 'A5', _,
      'B5!', '-', 'E6!', '-',   '-', 'D6', 'B5', 'G5',       'B5!', '-', '-', 'D6',       'B5', 'G5v', _, _,
      'C6!', '-', '-', 'B5',    'A5', '-', 'E5', 'A5',       'E6!', '-', '-', 'D6',       'C6', 'G5v', _, _,
      'F#6!', '-', '-', 'D6',   'A5', 'D6', 'F#6', _,        'B5!v', '-', '-', 'A5',      'F#5', 'D#5', _, _,
      // Section C: Full 4-bar blistering electric guitar tournament shred solo!
      'E5^', 'G5', 'A5', 'C6!', 'B5', 'A5', 'G5', 'E5',      'F#5^', 'A5', 'B5', 'D6!',   'C6', 'B5', 'A5', 'F#5',
      'G5^', 'B5', 'D6', 'F#6!','E6', 'D6', 'B5', 'G5',      'E5^', 'G5', 'B5', 'E6!',    'D6', 'C6', 'B5', 'G5',
      'A5!^', '-', 'G5', 'F#5', 'E5', 'C5', 'E5', 'A5',      'B5!^', '-', 'A5', 'F#5',    'D#5', 'F#5', 'A5', 'B5~',
      'E6!', 'D6', 'B5', 'A5',  'G5^', 'E5', 'G5', 'B5',     'F#6!v', '-', '-', '-',      _, _, _, _
    ],
    chord: [
      // Section A: 4-beat bass-aligned rhythm guitar power chords
      ...stabBar(CH.Em5, [0, 3, 6, 10, 14], 1),
      ...quarterChordBar(CH.C5, CH.D5, CH.Em5, CH.Em5, 2),
      ...quarterChordBar(CH.Em5, CH.G5, CH.A5, CH.B5, 2),
      ...quarterChordBar(CH.C5, CH.D5, CH.B7s9, CH.B7s9, 2),
      // Section A2: Driving guitar chugs
      ...stabBar(CH.Em5, [0, 3, 6, 10, 14], 1),
      ...quarterChordBar(CH.C5, CH.D5, CH.Em5, CH.Em5, 2),
      ...quarterChordBar(CH.Am11, CH.Bm7, CH.C5, CH.D5, 2),
      ...quarterChordBar(CH.C5, CH.D5, CH.B7s9, CH.B7s9, 2),
      // Section B: Sweeping orchestral tournament strings
      ...splitPadBar(CH.Cmaj9, CH.D),
      ...splitPadBar(CH.Em9, CH.G),
      ...splitPadBar(CH.Am9, CH.Cmaj9),
      ...splitChordBar(CH.D, [0, 4], CH.B7s9, [8, 10, 12, 14], 1),
      // Section C: Punchy big-band horn stabs backing the guitar solo!
      ...splitChordBar(CH.Am11, [0, 6], CH.D13, [8, 14], 1),
      ...splitChordBar(CH.Gmaj9, [0, 6], CH.Cmaj9, [8, 14], 1),
      ...splitChordBar(CH.Fsm7b5, [0, 6], CH.B7s9, [8, 11, 14], 1),
      ...splitChordBar(CH.Em5, [0, 3, 6], CH.B7s9, [8, 10], 1)
    ],
    arp: [
      // Section A: Sparse percussive funk-clav accents
      'E4\'', _, _, 'B4?', _, _, 'G4\'', _,      'E4\'', _, _, 'B4?', _, _, _, _,
      'C4\'', _, _, 'G4?', 'D4\'', _, _, 'A4?',  'E4\'', _, _, 'B4?', _, _, _, _,
      'E4\'', _, 'B4?', _, 'G4\'', _, 'D5?', _,  'A4\'', _, 'E5?', _, 'B4\'', _, 'F#5?', _,
      'C4\'', _, 'G4?', _, 'D4\'', _, 'A4?', _,  'B4\'', _, 'D#5', 'A5', 'B5!', _, _, _,
      // Section A2: Punchy brass_riff answers
      'E4\'', _, _, 'G4\'', _, _, 'B4\'', _,     'E4\'', _, _, 'B4\'', _, _, _, _,
      'C4\'', _, _, 'G4\'', 'D4\'', _, _, 'A4\'','E4\'', _, _, 'B4\'', _, _, _, _,
      'A4\'', _, _, 'E5\'', 'B4\'', _, _, 'F#5\'','C5\'', _, _, 'G5\'', 'D5\'', _, _, 'A5\'',
      'C4\'', _, 'G4\'', _, 'D4\'', _, 'A4\'', _, 'B4\'', _, 'D#5', 'F#5', 'B5!', _, _, _,
      // Section B: Rhythmic orchestral ostinato (8/bar)
      'C5', _, 'E5', 'G5', 'C6', _, 'G5', _,     'D5', _, 'F#5', 'A5', 'D6', _, 'A5', _,
      'E5', _, 'G5', 'B5', 'E6', _, 'B5', _,     'G4', _, 'B4', 'D5', 'G5', _, 'D5', _,
      'A4', _, 'C5', 'E5', 'A5', _, 'E5', _,     'C5', _, 'E5', 'G5', 'C6', _, 'G5', _,
      'D5', _, 'F#5', 'A5', 'D6', _, 'A5', _,    'B4', _, 'D#5', 'F#5', 'B5', _, _, _,
      // Section C: Sparse tension pulses under solo
      'A4?', _, _, 'E5', _, _, _, _,             'D5?', _, _, 'A5', _, _, _, _,
      'G4?', _, _, 'D5', _, _, _, _,             'C5?', _, _, 'G5', _, _, _, _,
      'F#4?', _, _, 'C5', _, _, _, _,            'B4?', _, _, 'F#5', _, _, _, _,
      'E4', _, 'B4', _, _, _, _, _,              'B4', _, 'D#5', 'F#5', _, _, _, _
    ],
    counter: [
      ...restBar(4),
      // A2: Crunchy guitar riff doubling & answering horns
      'G5\'', 'E5\'', _, _, _, _, _, _,          _, _, _, _, 'G5', 'A5', 'B5', _,
      'E5', '-', _, _, 'F#5', '-', _, _,         'G5', '-', _, _, _, _, 'F#5', 'D5',
      'E5', '-', _, _, 'D5', '-', _, _,          'G5', '-', _, _, 'A5', '-', _, _,
      'G5', '-', _, _, 'A5', '-', _, _,          'F#5', '-', 'D#5', '-', _, _, _, _,
      // B: Twin electric guitar harmony!
      'E5', '-', 'G5', '-', 'E5', '-', _, _,     'F#5', '-', 'A5', '-', 'F#5', '-', _, _,
      'G5', '-', 'B5', '-', 'G5', '-', _, _,     'G5', '-', 'B5', '-',  'D5', '-', _, _,
      'A5', '-', 'E5', '-', 'C5', '-', _, _,     'G5', '-', 'C6', '-',  'E5', '-', _, _,
      'A5', '-', 'F#5', '-', 'D5', '-', _, _,    'F#5', '-', 'D#5', '-', 'B4', '-', _, _,
      // C: Big-band horn blasts answering the shred solo!
      _, _, _, _, _, _, 'C5\'', 'E5!',           _, _, _, _, _, _, 'F#5\'', 'A5!',
      _, _, _, _, _, _, 'B4\'', 'D5!',           _, _, _, _, _, _, 'E5\'', 'G5!',
      _, _, _, _, _, _, 'C5\'', 'E5!',           _, _, _, _, _, _, 'D#5\'', 'F#5!',
      'B5!', '-', 'G5', _, _, _, _, _,           'B5!v', '-', _, _, _, _, _, _
    ],
    drums:
      // A: Tight martial rock
      'K.hKS.h.K..KS.h.' +
      'K.hKS...K.KKSTtS' +
      'K.H.S.h.K.H.S...' +
      'K.K.S.h.K.K.fTTS' +
      // A2: War-drum drive with timbale/cowbell
      'K.hKS.s.K..KS.s.' +
      'K.hKS.s.K.KKSTtS' +
      'K.hKS.s.K..KS.s.' +
      'K.K.S.s.K.KKfTSS' +
      // B: Showdown double-kick chorus
      'KK..S.KKK..KS...' +
      'KK..S.KKK.KKSTtS' +
      'KK..S.KKK..KS...' +
      'KK..S.KKK.KKfTSS' +
      // C: Blistering shred-solo drums + thunderous Bar 16 flam/tom avalanche!
      'K..KS.s.K..KS.s.' +
      'K..KS.s.K.KKSTtS' +
      'KK..S.KKK..KS.s.' +
      'KK..S.KKf.TTtS..',
    perc:
      'C.......H...P...' +
      '....H...C...P...' +
      'C.......P...H...' +
      'C...H...P...m...' +
      'C.b.P.b.m.b.P.b.' +
      '..b.P.b.m.b.P...' +
      'C.b.P.b.m.b.P.b.' +
      'C.b.P.b.C.m.P...' +
      'C.w.P.w.C.w.P.w.' +
      '..w.P.w.C.w.P...' +
      'C.w.P.w.C.w.P.w.' +
      'C.w.P.w.C.C.P...' +
      'C.w.b.w.m.w.b.w.' +
      '..w.b.w.m.w.P...' +
      'C.w.P.w.C.w.P.w.' +
      'C.m.b.m.C.......'
  },

  // =========================================================================
  // 9. YUJIRO THE OGRE - "The Ogre Descends" (256 steps / 16 bars, 162 BPM, D Phrygian)
  // The Prodigy x Poets of the Fall (Old Gods of Asgard)
  // A (1-4): Diode-screaming Phrygian 303 acid slides + heavy rhythm guitar + snarling horns
  // A2 (5-8): Blistering Phrygian electric guitar shred + Hammond organ fury!
  // B (9-12): 2-bar Prodigy breakbeat switch-up entering Demon Back -> apocalyptic double-kick!
  // C (13-16): Terrifying Hammond B3 organ vs lead guitar duel over chromatic Phrygian climbs!
  // =========================================================================
  yujiro_ogre: {
    bpm: 162,
    loop: true,
    bassStyle: 'acid',
    leadStyle: 'horn_section',
    chordStyle: 'rhythm_guitar',
    arpStyle: 'acid_seq',
    counterStyle: 'lead_guitar',
    sections: {
      A:  { bassStyle: 'acid',             leadStyle: 'horn_section', chordStyle: 'rhythm_guitar', arpStyle: 'acid_seq',   counterStyle: 'lead_guitar',  snareStyle: 'live' },
      A2: { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'hammond_organ', arpStyle: 'acid_seq',   counterStyle: 'horn_section', snareStyle: 'live' },
      B:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'choir_pad',     arpStyle: 'acid_seq',   counterStyle: 'horn_section', snareStyle: 'breakbeat' },
      C:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'hammond_organ', arpStyle: 'brass_riff', counterStyle: 'horn_section', snareStyle: 'live' }
    },
    kickStyle: 'rock',
    snareStyle: 'live',
    swing: 0,
    sidechainDepth: 0.22,
    reverbMix: 0.34,
    delayMix: 0.20,
    sectionFilter: [
      1.00, 1.08, 1.16, 1.24,
      1.16, 1.24, 1.32, 1.38,
      1.10, 1.22, 1.34, 1.42,
      1.26, 1.34, 1.40, 1.46
    ],
    bassVol: 0.30,
    leadVol: 0.16,
    chordVol: 0.082,
    arpVol: 0.052,
    counterVol: 0.098,
    bass: [
      // Section A: Diode-screaming Phrygian TB-303 acid slides (~) & accents (!)
      'D2!', 'D2?', 'D#2!~', 'D2?',  'D3!~', _, 'A2~', 'D2',     'D2!', 'D2?', 'F2!~', 'E2',   'D2', 'A2~', 'G#2!', 'A2',
      'Bb1!', 'Bb1?', 'Bb2!~', 'F2', 'A1!', 'A1?', 'A2!~', 'E2', 'D2!', 'D2?', 'D3!~', 'A2',   'F2~', 'D2', 'A2', 'D2',
      'D2!', _, 'F2~', 'A2!',        'D3!~', 'F2', 'G#2!~', 'A2','Bb1!', _, 'D2~', 'F2!',      'C2!', 'E2~', 'G2!', 'C3',
      'G#1!', 'G#1?', 'G#2!~', 'D2', 'A1!', 'A1?', 'A2!~', 'E2', 'Bb1!', _, 'Bb2!~', 'F2',     'A1!', 'E2~', 'A2!', _,
      // Section A2: Blistering Phrygian guitar-shred assault!
      'D2!', 'D2\'', 'D#2!', 'D2\'', 'F2', 'D2', 'A2', 'D2',     'D#2!', 'D#2\'', 'A#2', 'D#2','G2', 'D#2', 'F2', 'D#2',
      'G1!', 'G1\'', 'D2', 'G2',     'A1!', 'A1\'', 'E2', 'A2',  'D2!', 'D2\'', 'A2', 'D3',   'C3', 'A#2', 'A2', 'F2',
      'Bb1!', 'Bb1\'', 'F2', 'Bb2',  'C2!', 'C2\'', 'G2', 'C3',  'D2!', 'D2\'', 'A2', 'D3',   'F2', 'G#2', 'A2', 'D2',
      'G#1!', 'G#1\'', 'D2', 'G#2',  'A1!', 'A1\'', 'E2', 'A2',  'C#2!', 'E2', 'G2', 'A2',    'C#3!', 'A2', 'G2', _,
      // Section B: Bars 9-10 Prodigy breakbeat switch-up -> Bars 11-12 apocalyptic fury!
      'D2!', '-', 'A2', _,           'D2!', 'F2~', 'D2', _,      'Bb1!', '-', 'F2', _,        'Bb1!', 'D2~', 'Bb1', _,
      'G1!', 'G1\'', 'D2', 'G2',     'G1', 'D2', 'A#2', 'G2',    'A1!', 'A1\'', 'E2', 'A2',   'C#2', 'E2', 'G2', 'A2',
      'Bb1!', 'Bb1\'', 'F2', 'Bb2',  'C2!', 'C2\'', 'G2', 'C3',  'D2!', 'D2\'', 'A2', 'D3',   'C3', 'A#2', 'A2', 'F2',
      'G1!', 'G1\'', 'D2', 'G2',     'G#1!', 'G#1\'', 'D2', 'G#2','A1!', 'A1\'', 'E2', 'A2',  'C#3!', 'A2', 'G2', _,
      // Section C: Hammond B3 vs Lead Guitar demonic duel!
      'D2!', 'D2\'', 'A2', 'D3',     'D2', 'F2', 'A2', 'D2',     'D#2!', 'D#2\'', 'A#2', 'D#3','D#2', 'G2', 'A#2', 'D#2',
      'G1!', 'G1\'', 'D2', 'G2',     'A#2', 'G2', 'D2', 'G1',    'A1!', 'A1\'', 'E2', 'A2',   'C#3', 'A2', 'G2', 'E2',
      'Bb1!', 'Bb1\'', 'F2', 'Bb2',  'C2!', 'C2\'', 'G2', 'C3',  'G#1!', 'G#1\'', 'D2', 'G#2','A1!', 'A1\'', 'E2', 'A2',
      'D2!', 'D#2', 'F2', 'G#2',     'A2!', 'G#2', 'F2', 'D#2',  'A1!', _, 'A2!', _,          'E2', 'C#2v', _, _
    ],
    lead: [
      // Section A: Snarling ominous horn-section proclamations with brass falls!
      'D5!', '-', 'D#5!', '-',  'A4', '-', 'F5', 'E5',      'D5!', '-', '-', 'C#5',  'A4', 'D5v', _, _,
      'A#5!', '-', 'A5', 'F5',  'E5!', '-', 'A4', 'C#5',    'D5!', '-', '-', 'A5',   'D6!v', '-', _, _,
      'F5!', 'D5', 'A5!', '-',  'G#5', 'F5', 'D5', _,       'A#5!', '-', 'F5', 'D5', 'G5!', '-', 'C6v', _,
      'G#5!', '-', 'D6', 'G#5', 'A5!', '-', 'E6', 'A5',     'A#5!', '-', 'F5', 'D5', 'E5!v', '-', _, _,
      // Section A2: Blistering Phrygian electric guitar shred!
      'D5^', 'D#5', 'F5', 'A5!','G5', 'F5', 'D#5', 'D5',    'D#5!', 'G5', 'A#5', 'D#6!','-', 'A#5', 'G5', _,
      'G5^', 'A#5', 'D6', 'A#5','A5!', 'G5', 'E5', 'C#5',   'D5!', 'F5', 'A5', 'D6!','-', 'A5', 'F5', _,
      'A#5!', '-', 'D6', 'F6',  'E6!', '-', 'C6', 'G5',     'F6!', '-', 'D6', 'A5',  'G#5', 'F5', 'D5', _,
      'G#5!', 'B5', 'D6', 'F6', 'E6!^', '-', 'C#6', 'A5',   'G5', 'E5', 'C#5', 'E5', 'A5!v', '-', _, _,
      // Section B: Towering Demon Back breakbeat slams -> furious shred!
      'D6!', '-', '-', 'A5',    'F5!v', '-', _, _,          'A#5!', '-', '-', 'F5',  'D5!v', '-', _, _,
      'G5!', 'A#5', 'D6!^', '-', '-', 'C6', 'A#5', 'G5',    'A5!', '-', '-', 'E5',   'C#5', 'E5', 'A5', _,
      'A#5!', '-', 'D6', 'F6',  'E6!', '-', 'C6', 'G5',     'F6!', '-', '-', 'D6',   'A5', 'F5', _, _,
      'A#5!', 'A5', 'G5', 'F5', 'G#5!', 'B5', 'D6', 'F6',   'E6!', '-', '-', 'C#6',  'A5', 'G5', 'E5v', _,
      // Section C: Demonic lead guitar solo vs Hammond B3!
      'D6!^', '-', 'C6', 'A#5', 'A5', 'F5', 'D5', 'A5',     'A#5!^', '-', 'G5', 'D#5','G5', 'A#5', 'D#6', _,
      'D6!', 'C6', 'A#5', 'G5', 'F5', 'D5', 'G5', 'A#5',    'C#6!', 'A5', 'G5', 'E5','A5', 'C#6', 'E6', _,
      'F6!', '-', 'D6', 'A#5',  'E6!', '-', 'C6', 'G5',     'F6!', '-', 'D6', 'G#5', 'E6!', '-', 'C#6', 'A5',
      'D6!', 'D#6', 'F6', 'G#6','A6!^', '-', 'F6', 'D6',    'E6!v', '-', '-', '-',   _, _, _, _
    ],
    chord: [
      // Section A: 100% bass-aligned power/diminished chords
      ...stabBar(CH.Dm5, [0, 3, 6, 9, 12], 1),
      ...quarterChordBar(CH.Bb5, CH.A7b9, CH.Dm5, CH.Dm5, 2),
      ...quarterChordBar(CH.Dm5, CH.Dm5, CH.Bb5, CH.C5, 2),
      ...quarterChordBar(CH.Gsdim, CH.A7b9, CH.Bb5, CH.A7b9, 2),
      // Section A2: Phrygian metal rhythm guitar
      ...splitChordBar(CH.Dm5, [0, 3, 6], CH.Eb5, [8, 11, 14], 1),
      ...quarterChordBar(CH.Gm, CH.A7b9, CH.Dm5, CH.Dm5, 2),
      ...quarterChordBar(CH.Bb5, CH.C5, CH.Dm5, CH.Dm5, 2),
      ...quarterChordBar(CH.Gsdim, CH.A7b9, CH.A7b9, CH.A7b9, 2),
      // Section B: Towering demonic orchestral choir pads
      ...splitPadBar(CH.Dm, CH.Bb),
      ...splitPadBar(CH.Gm, CH.A7b9),
      ...quarterChordBar(CH.Bb, CH.C, CH.Dm, CH.Dm7, 3),
      ...quarterChordBar(CH.Gm, CH.Gsdim, CH.A7b9, CH.A7b9, 2),
      // Section C: Screaming Hammond B3 Phrygian battle organ!
      ...splitPadBar(CH.Dm, CH.Eb),
      ...splitPadBar(CH.Gm, CH.A7b9),
      ...quarterChordBar(CH.Bb, CH.C, CH.Gsdim, CH.A7b9, 3),
      ...splitChordBar(CH.Dm5, [0, 3, 6], CH.A7b9, [8, 10], 1)
    ],
    arp: [
      // Section A: Punchy Phrygian rhythmic stabs (8/bar)
      'D4', _, 'F4', 'G#4!', 'A4', _, _, _,        'D4', _, 'F4', 'G#4!', 'A4', _, _, _,
      'A#4', _, 'D5', 'F5!', 'A4', _, 'C#5', 'E5!','D5', _, 'F5', 'A5!', 'D6', _, _, _,
      'D5', _, 'F5', 'A5!', 'D6', _, _, _,         'A#4', _, 'D5', 'F5!', 'C5', _, 'E5', 'G5!',
      'G#4', _, 'B4', 'D5!', 'A4', _, 'C#5', 'E5!','A#4', _, 'D5', 'F5!', 'A4', _, 'E5', _,
      // Section A2: Phrygian acid tension
      'D4', _, 'D#4!', _, 'A4', _, _, _,           'D#4', _, 'G4!', _, 'A#4', _, _, _,
      'G4', _, 'A#4!', _, 'A4', _, 'C#5!', _,      'D5', _, 'F5', 'A5!', 'D6', _, _, _,
      'A#4', _, 'D5!', _, 'C5', _, 'E5!', _,       'D5', _, 'F5', 'A5!', _, _, _, _,
      'G#4', _, 'B4!', _, 'A4', _, 'C#5!', _,      'A4', _, 'E5', 'C#5', _, _, _, _,
      // Section B: Sparse doom plucks during breakbeat -> furious climbs
      'D5', _, 'A5', _, _, _, 'F5', _,             'A#4', _, 'F5', _, _, _, 'D5', _,
      'G4', _, 'D5', 'A#4!', 'G5', _, 'D5', _,     'A4', _, 'E5', 'C#5!', 'A5', _, 'E5', _,
      'A#4', _, 'D5', 'F5!', 'C5', _, 'E5', 'G5!', 'D5', _, 'F5', 'A5!', _, _, _, _,
      'G4', _, 'A#4', 'D5!', 'G#4', _, 'B4', 'D5!', _, _, 'C#5', _, _, _, _, _,
      // Section C: Brass riff answers during organ/guitar duel
      'D5\'', _, _, 'A5\'', _, _, _, _,            'D#5\'', _, _, 'A#5\'', _, _, _, _,
      'G4\'', _, _, 'D5\'', _, _, _, _,            'A4\'', _, _, 'E5\'', _, _, _, _,
      'A#4\'', _, _, 'F5\'', 'C5\'', _, _, 'G5\'', 'G#4\'', _, _, 'D5\'', 'A4\'', _, _, 'E5\'',
      'D5\'', _, 'F5\'', _, 'A5!', _, _, _,        'A4\'', _, 'C#5\'', 'E5!', _, _, _, _
    ],
    counter: [
      ...restBar(4),
      // A2: Snarling brass punches answering guitar
      _, _, _, _, _, _, 'F4\'', 'D#4!',        _, _, _, _, _, _, 'G4\'', 'A#4!',
      _, _, _, _, _, _, 'E4\'', 'A4!',         _, _, _, _, _, _, 'F4\'', 'A4!',
      'D5!', '-', _, _, 'E5!', '-', _, _,      'F5!', '-', _, _, _, _, _, _,
      'G#5!', '-', _, _, 'A5!', '-', _, _,     'G5!', '-', 'E5!', '-', _, _, _, _,
      // B: Horn section harmony during Demon Back
      'F5', '-', '-', '-', _, _, _, _,         'D5', '-', '-', '-', _, _, _, _,
      'A#4', '-', '-', '-', 'D5', '-', _, _,   'C#5', '-', '-', '-', 'A4', '-', _, _,
      'D5', '-', _, _, 'E5', '-', _, _,        'A5', '-', 'F5', '-', 'D5', '-', _, _,
      'D5', '-', 'G5', '-', 'B4', '-', 'D5', '-', 'C#5', '-', 'E5', '-', 'A4', '-', _, _,
      // C: Horn blasts punching Phrygian turns
      'A5!', '-', 'F5', _, _, _, _, _,         'A#5!', '-', 'G5', _, _, _, _, _,
      'A#5!', '-', 'G5', _, _, _, _, _,        'A5!', '-', 'E5', _, _, _, _, _,
      'D5!', '-', _, _, 'E5!', '-', _, _,      'D5!', '-', _, _, 'C#5!', '-', _, _,
      'F5!', '-', 'A5', _, _, _, _, _,         'A5!v', '-', _, _, _, _, _, _
    ],
    drums:
      // A: Relentless Demon Back stomp
      'K.KKShhK.KKS.hKS' +
      'K.KKShhK.KKS.TTt' +
      'KKSKS..KKKSKS..K' +
      'K.KKSTtSK.KKfTTS' +
      // A2: Blistering double-kick shred
      'KK.KSh.KKKKS.hKS' +
      'KK.KSh.KKKKS.TTt' +
      'KKSKS..KKKSKS..K' +
      'KKKKSTtSKKKKfTSS' +
      // B: 2-bar Prodigy UK breakbeat switch-up entering Demon Back -> Bars 11-12 apocalyptic fury!
      'K.s.S.K.k.K.S.s.' +
      'K.s.S.K.k.K.STtS' +
      'KKSKS..KKKSKS..K' +
      'KKKKSTtSKKKKSSSS' +
      // C: Duel fury -> tectonic tom/flam avalanche!
      'KK.KSh.KKKKS.hKS' +
      'KK.KSh.KKKKS.TTt' +
      'KKSKS..KKKSKS..K' +
      'KKKKSTtSf.TTtS..',
    perc:
      'C...P...C...P...' +
      'C...P...C...P...' +
      'C.H.P.H.C.H.P.H.' +
      'C.H.P.H.C...P...' +
      'C.w.P.w.C.w.P.w.' +
      'C.w.P.w.C.w.P...' +
      'C.w.P.w.C.w.P.w.' +
      'C.w.P.w.C.m.P...' +
      'C.H.P.H.R.H.P.H.' +
      'C.H.P.H.R.H.P...' +
      'C.H.P.H.C.H.P.H.' +
      'C.H.P.H.C...P...' +
      'C.w.b.w.C.w.b.w.' +
      'C.w.b.w.C.m.P...' +
      'C.w.P.w.C.w.P.w.' +
      'C.m.b.m.C.......'
  },

  // =========================================================================
  // 10. FANTASY ZELDA - "Emerald Ruins Adventure" (256 steps / 16 bars, 132 BPM, G Major)
  // Modern JRPG fusion-rock live band (Chrono Cross x Metal Slug x Hyrule Field)!
  // A (1-4): Bouncy funk-bass + sparkling harp + Rhodes + noble horn section march
  // A2 (5-8): Heroic electric guitar joins over strumming rhythm guitar!
  // B (9-12): Sweeping symphonic vista chorus - soaring horns + lush strings + harp!
  // C (13-16): Uplifting Celtic-fusion lead guitar & soulful sax bridge!
  // =========================================================================
  fantasy_zelda: {
    bpm: 132,
    loop: true,
    bassStyle: 'funk_bass',
    leadStyle: 'horn_section',
    chordStyle: 'rhodes_ep',
    arpStyle: 'harp',
    counterStyle: 'lead_guitar',
    sections: {
      A:  { bassStyle: 'funk_bass',        leadStyle: 'horn_section', chordStyle: 'rhodes_ep',     arpStyle: 'clean_guitar_arp', counterStyle: 'hero' },
      A2: { bassStyle: 'funk_bass',        leadStyle: 'lead_guitar',  chordStyle: 'rhythm_guitar', arpStyle: 'clean_guitar_arp', counterStyle: 'horn_section' },
      B:  { bassStyle: 'picked_rock_bass', leadStyle: 'horn_section', chordStyle: 'strings',       arpStyle: 'harp',             counterStyle: 'lead_guitar' },
      C:  { bassStyle: 'funk_bass',        leadStyle: 'talkbox_lead', chordStyle: 'rhodes_ep',     arpStyle: 'harp',             counterStyle: 'lead_guitar' }
    },
    kickStyle: 'acoustic_band',
    swing: 0.03,
    sidechainDepth: 0.16,
    reverbMix: 0.40,
    delayMix: 0.24,
    sectionFilter: [
      0.92, 0.98, 1.04, 1.12,
      1.08, 1.14, 1.20, 1.26,
      1.16, 1.22, 1.28, 1.32,
      1.12, 1.18, 1.26, 1.24
    ],
    bassVol: 0.28,
    leadVol: 0.155,
    chordVol: 0.076,
    arpVol: 0.056,
    counterVol: 0.092,
    bass: [
      // Section A: Heroic fusion overworld march (Gmaj9 -> Em11 -> Cmaj9 -> Gmaj9 -> D13 -> Cmaj9 -> D13)
      'G2!', _, 'D3', _,     'G2', 'A2', 'B2~', 'D3',     'G2!', _, 'D3', _,     'G2', 'F#2', 'E2', 'D2',
      'E2!', _, 'B2', _,     'E2', 'F#2', 'G2~', 'B2',    'C3!', _, 'G2', _,     'C3', 'B2', 'A2', 'G2',
      'G2!', _, 'D3', _,     'G2', 'B2', 'D3', 'B2',      'D2!', _, 'A2', _,     'D2', 'F#2', 'A2', 'D3',
      'C3!', _, 'G2', _,     'C3', 'D3', 'E3', 'C3',      'D2!', _, 'A2', _,     'D2', 'D2', 'E2', 'F#2',
      // Section A2: Groovy upbeat adventure lift
      'G2!', 'G2?', 'D3', _, 'B2', 'A2', 'G2', 'B2',      'D2!', 'D2?', 'A2', _, 'F#2', 'E2', 'D2', 'F#2',
      'E2!', 'E2?', 'B2', _, 'G2', 'F#2', 'E2', 'G2',     'C2!', 'C2?', 'G2', _, 'E2', 'G2', 'A2', 'B2',
      'A1!', 'A1?', 'E2', _, 'G2', 'A2', 'B1!', 'F#2',    'C2!', 'C2?', 'G2', _, 'E2', 'G2', 'C3', 'G2',
      'A1!', 'A1?', 'E2', 'G2', 'D2!', 'D2?', 'A2', 'D3', 'D2!', _, 'A2', 'C3',  'B2', 'A2', 'F#2', _,
      // Section B: Sweeping symphonic vista chorus!
      'E2!', _, 'B2', 'E3',  'E2', 'G2', 'B2', 'E2',      'C2!', _, 'G2', 'C3',  'C2', 'E2', 'G2', 'C2',
      'G2!', _, 'D3', 'G2',  'G2', 'B2', 'D3', 'G2',      'D2!', _, 'A2', 'D3',  'D2', 'F#2', 'A2', 'D2',
      'C2!', _, 'G2', 'C3',  'D2!', _, 'A2', 'D3',        'B1!', _, 'F#2', 'B2', 'E2!', _, 'B2', 'E3',
      'C2!', _, 'G2', 'C3',  'B2', 'A2', 'G2', 'E2',      'D2!', _, 'A2', 'D3',  'C3', 'B2', 'A2', _,
      // Section C: Uplifting Celtic-fusion sax & guitar bridge!
      'C2!', 'C2?', _, 'C3', _, 'G2', 'B2~', 'C3',        'B1!', 'B1?', _, 'B2', _, 'F#2', 'A2~', 'B2',
      'A1!', 'A1?', _, 'A2', _, 'E2', 'G2~', 'A2',        'G1!', 'G1?', _, 'G2', _, 'D2', 'F#2', 'G2',
      'C2!', 'C2?', _, 'C3', _, 'G2', 'E2', 'C2',         'A1!', 'A1?', _, 'A2', _, 'E2', 'G2', 'A2',
      'D2!', 'D2?', 'A2', 'D3', 'G2', 'A2', 'D3', 'A2',   'D2!', _, 'A2', 'C3',  'B2', 'A2', 'F#2', _
    ],
    lead: [
      // Section A: Noble warm horn-section march
      'G4!', '-', _, 'B4',   'D5!', '-', 'G5', '-',       'F#5', 'E5', 'D5', '-', 'B4', '-', _, _,
      'E5!', '-', _, 'B4',   'G4', '-', 'E4', 'G4',       'C5!', '-', 'E5', '-',  'G5', 'E5', _, _,
      'D5!', '-', _, 'B4',   'G4', '-', 'B4', 'D5',       'A5!', '-', '-', 'F#5', 'D5', '-', _, _,
      'C5!', '-', _, 'E5',   'G5', '-', 'E5', 'C5',       'D5!', '-', 'F#5', '-', 'A5!', '-', 'F#5', _,
      // Section A2: Heroic electric guitar soaring adventure riff!
      'B5^', '-', 'A5', 'G5', 'D5', 'E5', 'G5~', 'B5',    'A5!', '-', 'F#5', 'D5','A4', 'D5', 'F#5', _,
      'G5^', '-', 'F#5', 'E5','B4', 'E5', 'G5~', 'B5',    'C6!', '-', 'B5', 'G5', 'E5', 'G5', _, _,
      'A5^', '-', 'G5', 'E5', 'F#5!', '-', 'D5', 'B4',    'G5!', '-', 'E5', 'C5', 'E5', 'G5', 'C6', _,
      'B5', 'A5', 'G5', 'E5', 'A5!', '-', 'F#5', 'D5',    'A5!', '-', 'G5', 'F#5','D5v', '-', _, _,
      // Section B: Sweeping symphonic horn vista chorus!
      'B5!', '-', '-', 'G5',  'E5', '-', 'G5', 'B5',      'C6!', '-', '-', 'A5',  'G5', '-', _, _,
      'B5!', '-', '-', 'G5',  'D5', '-', 'G5', 'B5',      'A5!', '-', '-', 'F#5', 'D5', '-', _, _,
      'G5!', '-', 'E5', 'C5', 'A5!', '-', 'F#5', 'D5',    'B5!', '-', 'F#5', 'D5','G5!', '-', 'B5', _,
      'C6!', '-', '-', 'A5',  'G5', '-', 'E5', 'C5',      'D6!', '-', '-', 'B5',  'A5', 'F#5v', _, _,
      // Section C: Uplifting soulful Celtic-fusion sax solo!
      'E5^', '-', 'G5', 'B5~','D6', '-', 'B5', 'G5',      'F#5^', '-', 'A5', 'B5~','D6', '-', 'A5', 'F#5',
      'E5^', '-', 'G5', 'A5', 'C6!', '-', 'B5', 'A5',     'B5!', '-', 'G5', 'D5', 'G5', 'A5', 'B5', _,
      'E5^', '-', 'G5', 'C6', 'B5', '-', 'G5', 'E5',      'A5^', '-', 'G5', 'E5', 'D5', 'E5', 'G5', _,
      'A5!', '-', 'G5', 'F#5','G5!', '-', 'A5', 'B5',     'A5!v', '-', '-', 'F#5','D5', '-', _, _
    ],
    chord: [
      // Section A: Warm Rhodes EP
      ...padBar(CH.Gmaj9),
      ...splitPadBar(CH.Em11, CH.Cmaj9),
      ...splitPadBar(CH.Gmaj9, CH.D13),
      ...splitPadBar(CH.Cmaj9, CH.D13),
      // Section A2: Strumming rhythm guitar!
      ...splitChordBar(CH.Gmaj9, [0, 3, 6], CH.D13, [8, 11, 14], 1),
      ...splitChordBar(CH.Em11, [0, 3, 6], CH.Cmaj9, [8, 11, 14], 1),
      ...quarterChordBar(CH.Am11, CH.Bm9, CH.Cmaj9, CH.Cmaj9, 2),
      ...splitChordBar(CH.Am11, [0, 3, 6], CH.D13, [8, 10, 12], 1),
      // Section B: Lush symphonic string ensemble!
      ...splitPadBar(CH.Em9, CH.Cmaj9),
      ...splitPadBar(CH.Gmaj9, CH.D13),
      ...quarterChordBar(CH.C, CH.D, CH.Bm7, CH.Em, 3),
      ...splitPadBar(CH.Cmaj9, CH.D13),
      // Section C: Warm Rhodes fusion comping
      ...splitPadBar(CH.Cmaj9, CH.Bm9),
      ...splitPadBar(CH.Am11, CH.Gmaj9),
      ...splitPadBar(CH.Cmaj9, CH.Am11),
      ...splitChordBar(CH.Dsus4, [0, 4], CH.D13, [8, 12], 2)
    ],
    arp: [
      // Sparkling Celtic harp cascades (8/bar)
      'G4?', _, 'B4', 'D5', 'G5', _, 'D5?', _,     'G4?', _, 'B4', 'D5', 'G5', _, 'D5?', _,
      'E4?', _, 'G4', 'B4', 'E5', _, 'B4?', _,     'C4?', _, 'E4', 'G4', 'C5', _, 'G4?', _,
      'G4?', _, 'B4', 'D5', 'G5', _, 'D5?', _,     'D4?', _, 'F#4', 'A4', 'D5', _, 'A4?', _,
      'C4?', _, 'E4', 'G4', 'C5', _, 'G4?', _,     'D4?', _, 'F#4', 'A4', 'D5', _, 'F#5', _,
      // A2
      'G4', _, 'D5?', _, 'B4', _, 'F#5?', _,       'D4', _, 'A4?', _, 'F#4', _, 'D5?', _,
      'E4', _, 'B4?', _, 'G4', _, 'D5?', _,        'C4', _, 'G4?', _, 'E4', _, 'B4?', _,
      'A4', _, 'E5?', _, 'B4', _, 'F#5?', _,       'C5', _, 'G5?', _, 'E5', _, 'B5?', _,
      'A4', _, 'E5?', _, 'D4', _, 'A4?', _,        'D4', _, 'F#4', 'A4', 'D5', _, _, _,
      // B
      'E4', _, 'G4', 'B4', 'E5', _, 'B4?', _,      'C4', _, 'E4', 'G4', 'C5', _, 'G4?', _,
      'G4', _, 'B4', 'D5', 'G5', _, 'D5?', _,      'D4', _, 'F#4', 'A4', 'D5', _, 'A4?', _,
      'C4', _, 'E4', 'G4', 'D4', _, 'F#4', 'A4',   'B3', _, 'D4', 'F#4', 'E4', _, 'G4', 'B4',
      'C4', _, 'E4', 'G4', 'C5', _, 'G4?', _,      'D4', _, 'F#4', 'A4', 'D5', _, 'F#5', _,
      // C
      'C4?', _, 'G4', _, 'D5?', _, 'B4', _,        'B3?', _, 'F#4', _, 'C#5?', _, 'A4', _,
      'A3?', _, 'E4', _, 'G4?', _, 'D5', _,        'G3?', _, 'D4', _, 'A4?', _, 'F#4', _,
      'C4?', _, 'G4', _, 'B4?', _, 'E5', _,        'A3?', _, 'E4', _, 'G4?', _, 'C5', _,
      'D4?', _, 'G4', _, 'A4?', _, 'D5', _,        'D4', _, 'F#4', 'A4', 'D5', _, _, _
    ],
    counter: [
      ...restBar(4),
      // A2: Warm horn answers to guitar
      _, _, _, _, _, _, 'D5', 'G5',         _, _, _, _, _, _, 'F#5', 'A5',
      _, _, _, _, _, _, 'E5', 'G5',         _, _, _, _, _, _, 'E5', 'G5',
      'E5', '-', _, _, 'F#5', '-', _, _,    'G5', '-', _, _, _, _, _, _,
      'E5', '-', _, _, 'E5', '-', _, _,     'A5', '-', 'F#5', '-', _, _, _, _,
      // B: Heroic electric guitar harmony beneath horns!
      'G5', '-', '-', '-', 'B4', '-', _, _, 'E5', '-', '-', '-', 'C5', '-', _, _,
      'D5', '-', '-', '-', 'B4', '-', _, _, 'F#5', '-', '-', '-', 'A4', '-', _, _,
      'E5', '-', _, _, 'F#5', '-', _, _,    'D5', '-', _, _, 'E5', '-', _, _,
      'E5', '-', 'G5', '-', 'E5', '-', _, _,'A5', '-', 'F#5', '-', 'D5', '-', _, _,
      // C: Singing guitar echoes trading with sax!
      _, _, _, _, _, _, _, _,               _, _, _, _, _, _, 'A5^', 'B5',
      _, _, _, _, _, _, _, _,               _, _, _, _, _, _, 'G5^', 'A5',
      _, _, _, _, _, _, _, _,               _, _, _, _, _, _, 'E5^', 'G5',
      'G5!', '-', 'A5', _, 'B5!', '-', 'G5', _, 'F#5!', '-', 'D5', _, _, _, _, _
    ],
    drums:
      // A: Snappy march with rimshots
      'K.h.x.s.K.K.x...' +
      'K.h.x.s.K.h.x...' +
      'K.h.S.s.K.K.S...' +
      'K.h.S.s.K.K.fTtS' +
      // A2: Driving fusion adventure
      'K..hS.s.K.K.S.s.' +
      'K..hS.s.K.K.S.Tt' +
      'K..hS.s.K.K.S.s.' +
      'K..hS.s.K.KKfTSS' +
      // B: Symphonic vista chorus
      'K..KS...K..KS.s.' +
      'K..KS...K...S.Tt' +
      'K..KS...K..KS.s.' +
      'K..KS...K.KKfTSS' +
      // C: Celtic-fusion groove -> triumphant snare roll!
      'K..hx.s.K.K.x.s.' +
      'K..hx.s.K.K.S.Tt' +
      'K..hS.s.K.K.S.s.' +
      'K..KS.s.f.TTSS..',
    perc:
      'C...H.g.C...H.g.' +
      '....H.g.....H.g.' +
      'C...H.g.C...H.g.' +
      '....H.g.....H...' +
      'C.R.P.R.g.R.P.R.' +
      '..R.P.R.g.R.P...' +
      'C.R.P.R.g.R.P.R.' +
      '..R.P.R.g.R.m...' +
      'C.w.H.w.C.w.H.w.' +
      '..w.H.w...w.H...' +
      'C.w.H.w.C.w.H.w.' +
      '..w.H.w...w.H...' +
      'C.R.g.R.g.R.g.R.' +
      '..R.g.R.g.R.P...' +
      'C.R.g.R.g.R.g.R.' +
      'C.m.g.m.C.......'
  },

  // =========================================================================
  // 11. FANTASY AIRSHIP - "Crystal Sky Dreadnought" (256 steps / 16 bars, 140 BPM, C Major)
  // Final Fantasy x Metal Slug aerial battleship big-band rock!
  // A (1-4): Driving picked rock bass + crunchy rhythm guitar + heroic horn section fanfare
  // A2 (5-8): High-flying electric guitar takes sky melody while horn stabs punch offbeats!
  // B (9-12): Cloud-piercing chorus - soaring horns + strings + harp!
  // C (13-16): Thrilling sky-pirate Hammond B3 organ + lead guitar solo + timbale fills!
  // =========================================================================
  fantasy_airship: {
    bpm: 140,
    loop: true,
    bassStyle: 'picked_rock_bass',
    leadStyle: 'horn_section',
    chordStyle: 'rhythm_guitar',
    arpStyle: 'harp',
    counterStyle: 'lead_guitar',
    sections: {
      A:  { bassStyle: 'picked_rock_bass', leadStyle: 'horn_section', chordStyle: 'rhythm_guitar', arpStyle: 'harp',             counterStyle: 'lead_guitar' },
      A2: { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'horn_stabs',    arpStyle: 'clean_guitar_arp', counterStyle: 'horn_section' },
      B:  { bassStyle: 'picked_rock_bass', leadStyle: 'horn_section', chordStyle: 'strings',       arpStyle: 'harp',             counterStyle: 'lead_guitar' },
      C:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'hammond_organ', arpStyle: 'piano_comp',       counterStyle: 'horn_section' }
    },
    kickStyle: 'rock',
    swing: 0,
    sidechainDepth: 0.20,
    reverbMix: 0.36,
    delayMix: 0.24,
    sectionFilter: [
      0.96, 1.02, 1.10, 1.18,
      1.12, 1.18, 1.24, 1.30,
      1.18, 1.24, 1.30, 1.36,
      1.20, 1.26, 1.32, 1.38
    ],
    bassVol: 0.29,
    leadVol: 0.155,
    chordVol: 0.074,
    arpVol: 0.054,
    counterVol: 0.094,
    bass: [
      // Section A: Driving sky-ship pedal (Cmaj9 -> Am11 -> Fmaj9 -> G13)
      'C2!', 'C2\'', 'G2', 'C2',  'C2', 'E2', 'G2', 'C2',     'C2!', 'C2\'', 'G2', 'C2',  'C3', 'B2', 'A2', 'G2',
      'A1!', 'A1\'', 'E2', 'A1', 'A1', 'C2', 'E2', 'A1',     'A1!', 'A1\'', 'E2', 'A1',  'A2', 'G2', 'F2', 'E2',
      'F2!', 'F2\'', 'C3', 'F2', 'F2', 'A2', 'C3', 'F2',     'F2!', 'F2\'', 'C3', 'F2',  'F2', 'G2', 'A2', 'F2',
      'G2!', 'G2\'', 'D3', 'G2', 'G2', 'B2', 'D3', 'G2',     'G2!', 'A2', 'B2', 'D3',    'G3', 'F3', 'D3', 'B2',
      // Section A2: Aerial rock drive with guitar lead
      'C2!', 'C2\'', 'C3!', 'B2', 'G2', 'E2', 'G2', 'C3',    'E2!', 'E2\'', 'E3!', 'D3', 'B2', 'G2', 'E2', 'G2',
      'A1!', 'A1\'', 'A2!', 'G2', 'E2', 'C2', 'E2', 'A2',    'F2!', 'F2\'', 'F3!', 'E3', 'C3', 'A2', 'F2', 'A2',
      'D2!', 'D2\'', 'D3!', 'C3', 'A2', 'F2', 'A2', 'D3',    'G2!', 'G2\'', 'G3!', 'F3', 'D3', 'B2', 'G2', 'B2',
      'F2!', 'F2\'', 'C3', 'F2',  'G2!', 'G2\'', 'D3', 'G2', 'G2!', 'A2', 'B2', 'D3',    'G3', 'F3', 'D3', _,
      // Section B: Through the storm clouds chorus!
      'A1!', 'A1\'', 'E2', 'A2',  'A1', 'E2', 'A2', 'G2',    'F2!', 'F2\'', 'C3', 'F2',  'F2', 'A2', 'C3', 'A2',
      'G2!', 'G2\'', 'D3', 'G2',  'G2', 'B2', 'D3', 'B2',    'E2!', 'E2\'', 'B2', 'E3',  'E2', 'G#2', 'B2', 'D3',
      'A1!', 'A1\'', 'E2', 'A2',  'A1', 'E2', 'C2', 'A1',    'D2!', 'D2\'', 'A2', 'D3',  'C3', 'A2', 'F2', 'D2',
      'F2!', 'F2\'', 'C3', 'F2',  'F2', 'A2', 'C3', 'A2',    'G2!', 'G2\'', 'D3', 'G3',  'F3', 'D3', 'B2', _,
      // Section C: Sky-pirate Hammond B3 & guitar solo bridge!
      'F2!', 'F2?', 'F3!', 'E3',  'C3', 'A2', 'F2', 'A2',    'E2!', 'E2?', 'E3!', 'D3',  'B2', 'G2', 'E2', 'G2',
      'D2!', 'D2?', 'D3!', 'C3',  'A2', 'F2', 'D2', 'F2',    'G2!', 'G2?', 'G3!', 'F3',  'D3', 'B2', 'G2', 'B2',
      'A1!', 'A1?', 'A2!', 'G2',  'E2', 'C2', 'G1!', 'D2',   'F2!', 'F2?', 'F3!', 'E3',  'C3', 'A2', 'F2', 'A2',
      'D2!', 'F2', 'A2', 'D3',    'G2!', 'B2', 'D3', 'G3',   'G2!', _, 'G3!', 'F3',      'D3', 'B2v', _, _
    ],
    lead: [
      // Section A: Soaring FF-meets-Metal-Slug airship brass fanfare!
      'G5!', '-', '-', 'E5',    'C5', '-', 'D5', 'E5',       'G5!', '-', 'A5', '-',    'G5v', '-', _, _,
      'A5!', '-', '-', 'E5',    'C5', '-', 'E5', 'A5',       'C6!', '-', 'B5', 'A5',   'E5v', '-', _, _,
      'F5!', '-', '-', 'A5',    'C6!', '-', 'B5', 'A5',      'F5', '-', 'C5', '-',     'F5', '-', 'A5', _,
      'G5!', '-', '-', 'B5',    'D6!', '-', 'B5', 'G5',      'B5', '-', 'A5', 'G5',    'D5', '-', 'F5', 'G5',
      // Section A2: High-flying electric guitar sky melody!
      'E5^', '-', 'G5', 'C6~',  'B5', 'A5', 'G5', 'E5',      'G5!', '-', 'B5', 'E6~',  'D6', 'B5', 'G5', _,
      'C6^', '-', 'B5', 'A5',   'E5', 'A5', 'C6', 'E6',      'F6!', '-', 'E6', 'C6',   'A5', 'F5', _, _,
      'A5^', '-', 'C6', 'D6',   'C6', 'A5', 'F5', 'A5',      'B5!', '-', 'D6', 'G6',   'F6', 'D6', 'B5', _,
      'C6!', '-', 'A5', 'F5',   'D6!', '-', 'B5', 'G5',      'G6!v', '-', 'D6', 'B5',  'G5', '-', _, _,
      // Section B: Cloud-piercing symphonic horn chorus!
      'C6!', '-', '-', 'B5',    'A5', '-', 'E5', 'A5',       'C6!', '-', 'D6', 'C6',   'A5v', '-', _, _,
      'B5!', '-', '-', 'A5',    'G5', '-', 'D5', 'G5',       'B5!', '-', 'E6', 'D6',   'B5v', '-', _, _,
      'A5!', '-', 'C6', 'E6',   'D6', 'C6', 'B5', 'A5',      'F5!', '-', '-', 'A5',    'D6', 'C6', 'A5', _,
      'A5!', '-', 'C6', 'F6',   'E6', 'D6', 'C6', 'A5',      'B5!', '-', '-', 'D6',    'G6', 'D6', 'B5v', _,
      // Section C: Sky-pirate electric guitar solo over Hammond B3!
      'A5^', '-', 'C6', 'E6~',  'D6', 'C6', 'A5', 'F5',      'G5^', '-', 'B5', 'E6~',  'D6', 'B5', 'G5', 'E5',
      'F5^', '-', 'A5', 'D6~',  'C6', 'A5', 'F5', 'D5',      'G5^', '-', 'B5', 'D6',   'F6!', 'E6', 'D6', 'B5',
      'C6!', '-', 'B5', 'A5',   'G5', 'E5', 'D5', 'B4',      'C5^', 'E5', 'A5', 'C6!', 'E6', 'C6', 'A5', 'F5',
      'D6!', 'C6', 'A5', 'F5',  'B5^', 'D6', 'G6!', 'F6',    'D6!v', '-', '-', '-',    _, _, _, _
    ],
    chord: [
      // Section A: Crunchy sky-rock rhythm guitar
      ...stabBar(CH.Cmaj9, [0, 6, 12], 1),
      ...stabBar(CH.Am11, [0, 6, 12], 1),
      ...stabBar(CH.Fmaj9, [0, 6, 12], 1),
      ...stabBar(CH.G13, [0, 6, 10, 14], 1),
      // Section A2: Big-band horn stabs!
      ...splitChordBar(CH.Cmaj9, [0, 6], CH.Em9, [8, 14], 1),
      ...splitChordBar(CH.Am11, [0, 6], CH.Fmaj9, [8, 14], 1),
      ...splitChordBar(CH.Dm11, [0, 6], CH.G13, [8, 14], 1),
      ...splitChordBar(CH.Fmaj9, [0, 6], CH.G13, [8, 11, 14], 1),
      // Section B: Soaring sky-ship strings!
      ...splitPadBar(CH.Am9, CH.Fmaj9),
      ...splitPadBar(CH.G13, CH.E7s9),
      ...splitPadBar(CH.Am9, CH.Dm11),
      ...splitPadBar(CH.Fmaj9, CH.G13),
      // Section C: Swirling Hammond B3 sky-pirate organ!
      ...splitPadBar(CH.Fmaj9, CH.Em7),
      ...splitPadBar(CH.Dm11, CH.G13),
      ...quarterChordBar(CH.Am11, CH.G6, CH.Fmaj9, CH.Fmaj9, 3),
      ...splitChordBar(CH.Dm11, [0, 4], CH.G13, [8, 10, 12], 1)
    ],
    arp: [
      // Section A: Buoyant sky-harp cascades (8/bar)
      'C4', _, 'E4', 'G4', 'C5', _, 'E5', _,     'G4', _, 'E4', 'G4', 'C5', _, _, _,
      'A3', _, 'C4', 'E4', 'A4', _, 'C5', _,     'E4', _, 'C4', 'E4', 'A4', _, _, _,
      'F4', _, 'A4', 'C5', 'F5', _, 'C5', _,     'F4', _, 'A4', 'C5', 'F5', _, _, _,
      'G4', _, 'B4', 'D5', 'G5', _, 'D5', _,     'G4', _, 'B4', 'D5', 'G5', _, _, _,
      // A2
      'C4', _, 'G4?', _, 'D5', _, 'E5?', _,      'E4', _, 'B4?', _, 'F#5', _, 'G5?', _,
      'A4', _, 'E5?', _, 'G5', _, 'D5?', _,      'F4', _, 'C5?', _, 'E5', _, 'G5?', _,
      'D4', _, 'A4?', _, 'C5', _, 'G5?', _,      'G4', _, 'D5?', _, 'F5', _, 'E5?', _,
      'F4', _, 'C5?', _, 'G4', _, 'D5?', _,      'G4', _, 'B4', 'D5', 'G5', _, _, _,
      // B
      'A4', _, 'C5', 'E5', 'A5', _, 'E5', _,     'F4', _, 'A4', 'C5', 'F5', _, 'C5', _,
      'G4', _, 'B4', 'D5', 'G5', _, 'D5', _,     'E4', _, 'G#4', 'B4', 'E5', _, 'B4', _,
      'A4', _, 'E5', 'C5', 'A5', _, 'E5', _,     'D4', _, 'A4', 'F4', 'D5', _, 'A4', _,
      'F4', _, 'C5', 'A4', 'F5', _, 'C5', _,     'G4', _, 'D5', 'B4', 'G5', _, 'D5', _,
      // C: Rhodes/piano_comp sparkles under organ & guitar solo
      'F4?', _, _, 'E5', _, _, 'G4?', _,         'E4?', _, _, 'D5', _, _, 'B4?', _,
      'D4?', _, _, 'C5', _, _, 'G4?', _,         'G4?', _, _, 'F5', _, _, 'E5?', _,
      'A4?', _, _, 'G5', 'G4?', _, _, 'E5',      'F4?', _, _, 'E5', _, _, 'G4?', _,
      'D4?', _, 'C5', _, 'G4?', _, 'F5', _,      'G4', _, 'B4', 'D5', _, _, _, _
    ],
    counter: [
      ...restBar(4),
      // A2: Horn stabs answering guitar melody
      _, _, _, _, _, _, 'E5\'', 'G5!',      _, _, _, _, _, _, 'G5\'', 'B5!',
      _, _, _, _, _, _, 'E5\'', 'A5!',      _, _, _, _, _, _, 'A5\'', 'C6!',
      _, _, _, _, _, _, 'A5\'', 'C6!',      _, _, _, _, _, _, 'B5\'', 'D6!',
      'A5!', '-', 'F5', _, 'B5!', '-', 'G5', _, 'D6!v', '-', _, _, _, _, _, _,
      // B: Twin guitar countermelody!
      'E5', '-', '-', '-', 'A5', '-', _, _, 'A5', '-', '-', '-', 'F5', '-', _, _,
      'G5', '-', '-', '-', 'B5', '-', _, _, 'G#5', '-', '-', '-', 'B5', '-', _, _,
      'C6', '-', 'A5', '-', 'E5', '-', _, _, 'A5', '-', 'F5', '-', 'D5', '-', _, _,
      'C6', '-', 'A5', '-', 'F5', '-', _, _, 'D6', '-', 'B5', '-', 'G5', '-', _, _,
      // C: Horn accents answering solo
      _, _, _, _, _, _, 'E5\'', 'A5!',      _, _, _, _, _, _, 'D5\'', 'G5!',
      _, _, _, _, _, _, 'C5\'', 'F5!',      _, _, _, _, _, _, 'D5\'', 'G5!',
      'E5!', '-', _, _, 'D5!', '-', _, _,   'E5!', '-', 'A5', _, _, _, _, _,
      'F5!', '-', 'A5', _, 'G5!', '-', 'B5', _, 'D6!v', '-', _, _, _, _, _, _
    ],
    drums:
      // A: Aerial battleship march with flams
      'K.h.S.h.K.KK..S.' +
      'K.h.S.h.K.K.S...' +
      'K.h.S.h.K.KK..S.' +
      'K.K.S.h.K.KKfTSS' +
      // A2: Driving sky-rock
      'K..KS.s.K.KK..S.' +
      'K..KS.s.K.K.S.Tt' +
      'K..KS.s.K.KK..S.' +
      'K.K.S.s.K.KKfTSS' +
      // B: Storm-cloud symphonic chorus
      'K..KS...K.KK..S.' +
      'K..KS...K.K.S.Tt' +
      'K..KS...K.KK..S.' +
      'K.K.S...K.KKfTSS' +
      // C: Sky-pirate solo groove + timbales!
      'K..hS.s.K.KK..S.' +
      'K..hS.s.K.K.STtS' +
      'K..hS.s.K.KK..S.' +
      'K.K.S.s.f.TTSS..',
    perc:
      'C...H...C...H...' +
      '....H...C...H...' +
      'C...H...C...H...' +
      '....H...C...m...' +
      'C.w.P.w.C.w.P.w.' +
      '..w.P.w.C.w.P...' +
      'C.w.P.w.C.w.P.w.' +
      '..w.P.w.C.m.P...' +
      'C.w.H.w.C.w.H.w.' +
      '..w.H.w.C.w.H...' +
      'C.w.H.w.C.w.H.w.' +
      '..w.H.w.C...P...' +
      'C.R.m.R.b.R.m.R.' +
      '..R.m.R.b.R.P...' +
      'C.R.m.R.b.R.m.R.' +
      'C.m.b.m.C.......'
  },

  // =========================================================================
  // 12. BOSS - "Iron Slug Showdown" (256 steps / 16 bars, 148 BPM, E Phrygian-Funk)
  // The Prodigy x Metal Slug ("Steel Beast 6 Beats" meets UK Big-Beat!)
  // A (1-4): Sliced Prodigy breakbeat + diode-screaming 303 acid slides trading with Steel Beast horns!
  // A2 (5-8): Breakbeat acid-guitar trade-off over growling Hammond B3!
  // B (9-12): Relentless Metal Slug Phase-2 counterattack chorus - twin horns + brass falls!
  // C (13-16): 4-bar shredding electric guitar boss solo over horn stabs & timbale/flam fills!
  // =========================================================================
  boss: {
    bpm: 148,
    loop: true,
    bassStyle: 'acid',
    leadStyle: 'horn_section',
    chordStyle: 'rhythm_guitar',
    arpStyle: 'acid_seq',
    counterStyle: 'lead_guitar',
    sections: {
      A:  { bassStyle: 'acid',             leadStyle: 'horn_section', chordStyle: 'rhythm_guitar', arpStyle: 'acid_seq',   counterStyle: 'lead_guitar',  snareStyle: 'breakbeat' },
      A2: { bassStyle: 'acid',             leadStyle: 'lead_guitar',  chordStyle: 'hammond_organ', arpStyle: 'acid_seq',   counterStyle: 'horn_section', snareStyle: 'breakbeat' },
      B:  { bassStyle: 'picked_rock_bass', leadStyle: 'horn_section', chordStyle: 'rhythm_guitar', arpStyle: 'brass_riff', counterStyle: 'lead_guitar',  snareStyle: 'live' },
      C:  { bassStyle: 'funk_bass',        leadStyle: 'lead_guitar',  chordStyle: 'horn_stabs',    arpStyle: 'funk_clav',  counterStyle: 'horn_section', snareStyle: 'live' }
    },
    kickStyle: 'rock',
    snareStyle: 'breakbeat',
    swing: 0,
    sidechainDepth: 0.28,
    reverbMix: 0.28,
    delayMix: 0.20,
    sectionFilter: [
      0.98, 1.06, 1.14, 1.24,
      1.16, 1.24, 1.30, 1.36,
      1.20, 1.26, 1.34, 1.40,
      1.24, 1.30, 1.36, 1.42
    ],
    bassVol: 0.30,
    leadVol: 0.158,
    chordVol: 0.076,
    arpVol: 0.050,
    counterVol: 0.095,
    bass: [
      // Section A: Diode-driven 303 acid slides trading off with Steel Beast horns!
      'E2!', 'E2?', 'F2!~', 'E2?',  _, 'E3!~', 'G2', 'F2',       'E2!', 'E2?', 'F2!~', 'E2?',  'A#2!~', 'A2', 'G2', 'F#2',
      'E2!', 'E2?', 'E3!~', 'E2?',  'F2!~', _, 'G2', 'E2',       'E2!', 'E2?', 'E3!~', 'E2?',  'C3~', 'B2', 'A2', 'G2',
      'C2!', 'C2?', 'C3!~', 'C2?',  'D2~', _, 'E2', 'D2',        'D2!', 'D2?', 'D3!~', 'D2?',  'E2~', 'D2', 'F#2', 'E2',
      'B1!', 'B1?', 'B2!~', 'B1?',  'D#2!~', 'B1', 'F#2', 'B1',  'B1!', 'D#2~', 'F#2!', 'A2', 'B2!', 'A2', 'F#2', _,
      // Section A2: Screaming 303 breakbeat groove trading off with bent lead guitar!
      'E2!', 'E2?', 'E3!~', 'D3',   'B2', 'A#2~', 'A2', 'G2',    'F2!', 'F2?', 'F3!~', 'E3',   'C3', 'A2', 'F2', 'G2',
      'E2!', 'E2?', 'E3!~', 'D3',   'B2', 'G2~', 'F#2', 'E2',    'G2!', 'G2?', 'G3!~', 'F3',   'D3', 'B2', 'A2', 'G2',
      'C2!', 'C2?', 'C3!~', 'B2',   'G2', 'E2~', 'G2', 'A2',     'D2!', 'D2?', 'D3!~', 'C3',   'A2', 'F#2', 'A2', 'D3',
      'B1!', 'B1?', 'B2!~', 'A2',   'F#2', 'D#2~', 'F#2', 'A2',  'B1!', _, 'B2!', 'A2',        'F#2', 'D#2v', _, _,
      // Section B: Relentless Phase-2 Metal Slug counterattack chorus!
      'A1!', 'A1\'', 'A2!', 'A1\'', 'C2', 'A1', 'E2', 'A1',      'G1!', 'G1\'', 'G2!', 'G1\'', 'B1', 'G1', 'D2', 'G1',
      'F2!', 'F2\'', 'F3!', 'F2\'', 'A2', 'F2', 'C3', 'F2',      'E2!', 'E2\'', 'E3!', 'E2\'', 'G#2', 'B2', 'D3', 'B2',
      'C2!', 'C2\'', 'C3!', 'G2',   'E2', 'G2', 'C3', 'G2',      'D2!', 'D2\'', 'D3!', 'A2',   'F#2', 'A2', 'D3', 'A2',
      'B1!', 'B1\'', 'B2!', 'B1\'', 'D#2!', 'F#2', 'B2!', 'F#2', 'B1!', 'D#2', 'F#2', 'A2',    'B2!', 'A2', 'F#2', _,
      // Section C: Funk-metal guitar solo bridge!
      'E2!', 'E2?', 'E3!', 'D3~',  'B2', 'A2', 'G2', 'E2',       'A1!', 'A1?', 'A2!', 'G2~',   'E2', 'G2', 'A2', 'C3',
      'D2!', 'D2?', 'D3!', 'C3~',  'A2', 'F#2', 'A2', 'D3',      'G1!', 'G1?', 'G2!', 'F#2~',  'D2', 'G2', 'B2', 'D3',
      'C2!', 'C2?', 'C3!', 'B2',   'F#1!', 'F#1?', 'C2', 'E2',   'B1!', 'B1?', 'B2!', 'A2',    'F#2', 'D#2', 'F#2', 'A2',
      'E2!', 'F2', 'G2~', 'A#2',   'B2!', 'A#2', 'G2', 'F2',     'B1!', _, 'B2!', _,           'F#2', 'D#2v', _, _
    ],
    lead: [
      // Section A: Fiery Metal Slug brass boss riff! (FIXED bar 4 step 8: D6! over CH.B7s9, zero C6 clash!)
      'E5!', 'E5\'', _, 'B4',     'C5!', '-', '-', 'B4',      'E5!', _, 'G5', 'F#5',    'E5', 'D5v', _, _,
      'E5!', '-', 'F5', 'E5',     'G5!', '-', 'F5', 'E5',     'B5!', '-', '-', 'A5',    'G5', 'F#5v', _, _,
      'C5!', 'C5\'', _, 'G4',     'A4', '-', 'C5', 'D5',      'D5!', 'D5\'', _, 'A4',   'B4', '-', 'D5', 'E5',
      'F#5!', '-', 'D#5', 'B4',   'D#5', 'F#5', 'B5!', '-',   'D6!', '-', 'A5', 'F#5',  'D#5', 'F#5', 'B5!v', '-',
      // Section A2: Snarling overdriven lead guitar trading off with 303 & horns!
      'E5^', '-', 'G5', 'A#5~',   'B5!', '-', 'A#5', 'G5',    'F5!', '-', 'A5', 'C6',   'A5', 'F5', _, _,
      'E5^', '-', 'G5', 'B5~',    'E6!', '-', 'D6', 'B5',     'B5^', '-', 'A5', 'G5',   'D5', 'G5', _, _,
      'E5!', 'G5', 'C6!', '-',    'B5', 'G5', 'E5', 'G5',     'F#5!', 'A5', 'D6!', '-', 'C6', 'A5', 'F#5', _,
      'B5!^', '-', 'A5', 'F#5',   'D#5', 'F#5', 'B5', 'D#6',  'B5!v', '-', _, _,        _, _, _, _,
      // Section B: Blazing Phase-2 twin-horn counterattack! (FIXED bar 12 step 8: F#6! over CH.B7s9, zero E6 clash!)
      'A5!', '-', '-', 'C6',      'A5', '-', 'E5', 'A5',      'G5!', '-', '-', 'B5',    'G5v', '-', _, _,
      'F5!', '-', '-', 'A5',      'F5', '-', 'C5', 'F5',      'G#5!', '-', '-', 'B5',   'E6', 'B5', 'G#5v', _,
      'G5!', 'C6', 'E6!', '-',    '-', 'C6', 'B5', 'G5',      'A5!', 'D6', 'F#6!', '-', '-', 'D6', 'C6', 'A5',
      'B5!', '-', 'F#5', 'D#5',   'F#5', 'B5', 'D#6!', '-',   'F#6!', '-', 'D#6', 'B5', 'A5', 'F#5v', _, _,
      // Section C: 4-bar blistering electric guitar boss solo!
      'E5^', 'G5', 'A5', 'A#5~',  'B5!', 'A#5', 'A5', 'G5',   'A5^', 'C6', 'E6!', 'D6', 'C6', 'A5', 'G5', 'E5',
      'F#5^', 'A5', 'C6', 'D6!',  'C6', 'B5', 'A5', 'F#5',    'G5^', 'B5', 'D6!', 'B5', 'A5', 'G5', 'D5', 'G5',
      'E5^', 'G5', 'C6!', 'B5',   'A5', 'G5', 'F#5', 'E5',    'D#5^', 'F#5', 'A5', 'B5!','D#6', 'B5', 'A5', 'F#5',
      'E6!', 'F6', 'E6', 'D6',    'B5^', 'A#5', 'G5', 'E5',   'B5!v', '-', '-', '-',    _, _, _, _
    ],
    chord: [
      // Section A: Crunchy rhythm guitar stabs
      ...stabBar(CH.Em5, [0, 3, 6, 8, 11, 14], 0),
      ...stabBar(CH.Em5, [0, 3, 6, 8, 11, 14], 0),
      ...splitChordBar(CH.C5, [0, 3, 6], CH.D5, [8, 11, 14], 0),
      ...stabBar(CH.B7s9, [0, 3, 6, 8, 10, 12, 14], 0),
      // Section A2: Growling Hammond B3 rotary organ!
      ...splitPadBar(CH.Em9, CH.Fmaj9),
      ...splitPadBar(CH.Em9, CH.G13),
      ...splitPadBar(CH.Cmaj9, CH.D13),
      ...padBar(CH.B7s9),
      // Section B: Driving rhythm guitar chorus
      ...splitChordBar(CH.Am11, [0, 3, 6], CH.G13, [8, 11, 14], 0),
      ...splitChordBar(CH.Fmaj9, [0, 3, 6], CH.E7s9, [8, 11, 14], 0),
      ...splitChordBar(CH.Cmaj9, [0, 3, 6], CH.D13, [8, 11, 14], 0),
      ...stabBar(CH.B7s9, [0, 3, 6, 8, 10, 12, 14], 0),
      // Section C: Explosive big-band horn stabs backing the guitar solo!
      ...splitChordBar(CH.Em11, [0, 6], CH.Am11, [8, 14], 1),
      ...splitChordBar(CH.D13, [0, 6], CH.Gmaj9, [8, 14], 1),
      ...quarterChordBar(CH.Cmaj9, CH.Fsm7b5, CH.B7s9, CH.B7s9, 2),
      ...splitChordBar(CH.Em5, [0, 3, 6], CH.B7s9, [8, 10], 1)
    ],
    arp: [
      // Section A: Screaming diode acid_seq battle trade-off!
      'E4?', _, 'B4!', _, 'F4?', _, 'E5!', _,       'E4?', _, 'G4!', _, 'A#4!', _, _, _,
      'E4?', _, 'B4!', _, 'G4?', _, 'E5!', _,       'E4?', _, 'C5!', _, 'B4', _, _, _,
      'C4\'', _, 'G4?', _, 'D4\'', _, 'A4?', _,     'D4\'', _, 'A4?', _, 'F#4\'', _, _, _,
      'B3\'', _, 'D#4?', _, 'A4\'', _, 'D5!', _,    'B3\'', _, 'D#4', 'A4', 'D5!', _, _, _,
      // A2: Syncopated acid_seq trading with guitar
      'E4\'', _, _, 'B4!', _, 'F4\'', _, 'C5!',     'E4\'', _, _, 'A4?', _, 'F4\'', _, _,
      'E4\'', _, _, 'B4!', _, 'G4\'', _, 'F5!',     'G4\'', _, _, 'D5?', _, _, _, _,
      'C4\'', _, _, 'B4!', _, 'D4\'', _, 'C5!',     'D4\'', _, _, 'A4?', _, _, _, _,
      'B3\'', _, 'D#4?', _, 'A4\'', _, 'D5!', _,    'B3\'', _, 'D#4', 'A4', _, _, _, _,
      // B: Staccato brass_riff chorus punches
      'A4\'', _, _, 'E5\'', _, _, 'C5\'', _,        'G4\'', _, _, 'D5\'', _, _, 'B4\'', _,
      'F4\'', _, _, 'C5\'', _, _, 'A4\'', _,        'E4\'', _, _, 'B4\'', _, _, 'G#4\'', _,
      'C5\'', _, _, 'G5\'', _, _, 'E5\'', _,        'D5\'', _, _, 'A5\'', _, _, 'F#5\'', _,
      'B4\'', _, 'D#5', 'F#5!', 'B5\'', _, 'F#5\'', _, 'B5!', _, 'F#5', _, 'D#5', _, _, _,
      // C: Sparse Clavinet under guitar solo
      'E4\'', _, _, 'D5?', _, 'A4\'', _, _,         'A4\'', _, _, 'G5?', _, _, _, _,
      'D4\'', _, _, 'C5?', _, 'G4\'', _, _,         'G4\'', _, _, 'F#5?', _, _, _, _,
      'C4\'', _, _, 'B4?', 'F#4\'', _, _, 'E5?',    'B3\'', _, _, 'A4?', _, 'D5\'', _, _,
      'E4\'', _, 'G4?', _, 'A#4\'', _, _, _,        'B3\'', _, 'D#4', 'A4', _, _, _, _
    ],
    counter: [
      ...restBar(4),
      // A2: Horn stabs answering guitar
      _, _, _, _, _, _, 'E5\'', 'G5!',          _, _, _, _, _, _, 'F5\'', 'A5!',
      _, _, _, _, _, _, 'E5\'', 'G5!',          _, _, _, _, _, _, 'D5\'', 'G5!',
      _, _, _, _, _, _, 'E5\'', 'G5!',          _, _, _, _, _, _, 'F#5\'', 'A5!',
      'D#5!', '-', 'F#5', _, _, _, _, _,        'B5!v', '-', _, _, _, _, _, _,
      // B: Gritty guitar harmony beneath horns!
      'E5', '-', '-', '-', 'C5', '-', _, _,     'D5', '-', '-', '-', 'B4', '-', _, _,
      'C5', '-', '-', '-', 'A4', '-', _, _,     'B4', '-', 'E5', '-', 'G#5', '-', _, _,
      'E5', '-', 'G5', '-', 'C6', '-', _, _,    'F#5', '-', 'A5', '-', 'D6', '-', _, _,
      'F#5', '-', 'B5', '-', 'A5', '-', _, _,   'D#5', '-', 'B4', '-', _, _, _, _,
      // C: Big-band horn punctuations answering the solo!
      _, _, _, _, _, _, 'G4\'', 'B4!',          _, _, _, _, _, _, 'C5\'', 'E5!',
      _, _, _, _, _, _, 'F#4\'', 'A4!',         _, _, _, _, _, _, 'B4\'', 'D5!',
      'E5!', '-', _, _, 'C5!', '-', _, _,       'D#5!', '-', 'F#5', _, _, _, _, _,
      'G5!', '-', 'A#5', _, _, _, _, _,         'B5!v', '-', _, _, _, _, _, _
    ],
    drums:
      // A: Sliced Prodigy UK big-beat breakbeat trading off with Steel Beast horns!
      'K.s.S.K.k.K.S.s.' +
      'K.s.S.K.k.K.STtS' +
      'K.s.S.K.k.K.S.s.' +
      'K.K.S.K.k.K.fSSS' +
      // A2: Breakbeat acid-rock drive!
      'K.s.S.x.k.K.S.s.' +
      'K.s.S.x.k.K.STtS' +
      'K.s.S.x.k.K.S.s.' +
      'K.K.S.x.K.KKfTSS' +
      // B: Phase-2 Metal Slug chorus intensity
      'KK..S.KKK..KS.KK' +
      'KK..S.KKK.KKSTtS' +
      'KK..S.KKK..KS.KK' +
      'KK..S.KKK.KKfTSS' +
      // C: Blistering guitar-solo drums + timbale/flam turnaround!
      'K..KS.s.K..KS.s.' +
      'K..KS.s.K.KKSTtS' +
      'KK..S.KKK..KS.s.' +
      'KK..S.KKf.TTtS..',
    perc:
      'C.b.H.b.m.b.H.b.' +
      'C.b.H.b.m.b.....' +
      'C.b.H.b.m.b.H.b.' +
      'C.b.H.b.m.......' +
      'C.w.P.w.b.w.P.w.' +
      'C.w.P.w.b.w.P...' +
      'C.w.P.w.b.w.P.w.' +
      'C.w.P.w.b.m.P...' +
      'C.w.P.w.C.w.P.w.' +
      'C.w.P.w.C.w.P...' +
      'C.w.P.w.C.w.P.w.' +
      'C.w.P.w.C.C.P...' +
      'C.w.b.w.m.w.b.w.' +
      '..w.b.w.m.w.P...' +
      'C.w.P.w.C.w.P.w.' +
      'C.m.b.m.C.......'
  },

  // =========================================================================
  // 13. FINAL BOSS - "Empress of Retcon" (256 steps / 16 bars, 156 BPM, E Phrygian Dominant)
  // Poets of the Fall x Pet Shop Boys x NSP gothic progressive band-metal climax!
  // A (1-4): Towering gothic Hammond B3 cathedral-rock proclamation + rhythm guitar
  // A2 (5-8): Explosive neoclassical electric guitar shred + spaced Fairlight orch_hit + ride bell!
  // B (9-12): Tragic-heroic final battle chorus - soaring horns + haunted choir + guitar!
  // C (13-16): Dramatic Bar 13 cathedral-organ solo break -> Bars 14-16 guitar & horn duet!
  // =========================================================================
  final_boss: {
    bpm: 156,
    loop: true,
    bassStyle: 'picked_rock_bass',
    leadStyle: 'lead_guitar',
    chordStyle: 'hammond_organ',
    arpStyle: 'harp',
    counterStyle: 'horn_section',
    sections: {
      A:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'hammond_organ', arpStyle: 'clean_guitar_arp', counterStyle: 'horn_section' },
      A2: { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'orch_hit',      arpStyle: 'harp',             counterStyle: 'horn_section' },
      B:  { bassStyle: 'picked_rock_bass', leadStyle: 'horn_section', chordStyle: 'choir_pad',     arpStyle: 'harp',             counterStyle: 'lead_guitar' },
      C:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'hammond_organ', arpStyle: 'brass_riff',       counterStyle: 'horn_section' }
    },
    kickStyle: 'rock',
    swing: 0,
    sidechainDepth: 0.20,
    reverbMix: 0.44,
    delayMix: 0.24,
    sectionFilter: [
      0.92, 1.08, 1.18, 1.26,
      1.18, 1.26, 1.32, 1.38,
      1.22, 1.30, 1.38, 1.44,
      1.10, 1.28, 1.38, 1.46
    ],
    bassVol: 0.30,
    leadVol: 0.158,
    chordVol: 0.084,
    arpVol: 0.056,
    counterVol: 0.098,
    bass: [
      // Section A: Cathedral organ proclamation exploding into E Phrygian Dominant shred!
      'E2!', '-', '-', '-',     'E2', '-', 'G#2', 'B2',      'F2!', '-', '-', '-',     'F2', 'G#2', 'A2', 'B2',
      'D2!', 'D2\'', 'D3!', 'D2\'', 'F2', 'D2', 'A2', 'D2',  'E2!', 'E2\'', 'E3!', 'E2\'', 'G#2', 'E2', 'B2', 'G#2',
      'A1!', 'A1\'', 'A2!', 'A1\'', 'C2', 'A1', 'E2', 'A1',  'F2!', 'F2\'', 'F3!', 'F2\'', 'A2', 'F2', 'C3', 'A2',
      'D2!', 'D2\'', 'D3!', 'D2\'', 'A2', 'F2', 'D2', 'F2',  'E2!', 'E2\'', 'E3!', 'E2\'', 'B2', 'G#2', 'F2', _,
      // Section A2: Neoclassical shred storm!
      'E2!', 'E2\'', 'B2', 'E3', 'G#2', 'B2', 'E2', 'G#2',   'F2!', 'F2\'', 'C3', 'F3', 'A2', 'C3', 'F2', 'A2',
      'G2!', 'G2\'', 'D3', 'G3', 'F2!', 'C3', 'A2', 'F2',    'E2!', 'E2\'', 'B2', 'E3', 'G#2', 'B2', 'E2', 'G#2',
      'A1!', 'A1\'', 'E2', 'A2', 'C3', 'B2', 'A2', 'G2',     'F2!', 'F2\'', 'C3', 'F3', 'E3', 'C3', 'A2', 'F2',
      'B1!', 'B1\'', 'F#2', 'B2','D#2', 'F#2', 'B2', 'A2',   'E2!', 'E2\'', 'B2', 'E3', 'B2', 'G#2', 'E2', _,
      // Section B: Transcendent gothic symphonic-metal final duel!
      'A1!', 'A1\'', 'E2', 'A2', 'A1', 'C2', 'E2', 'A2',     'F2!', 'F2\'', 'C3', 'F2', 'F2', 'A2', 'C3', 'A2',
      'D2!', 'D2\'', 'A2', 'D3', 'D2', 'F2', 'A2', 'F2',     'E2!', 'E2\'', 'B2', 'E3', 'E2', 'G#2', 'B2', 'G#2',
      'F2!', 'F2\'', 'C3', 'F2', 'G2!', 'G2\'', 'D3', 'G2',  'A1!', 'A1\'', 'E2', 'A2', 'C3', 'B2', 'A2', 'G2',
      'F2!', 'F2\'', 'A2', 'C3', 'B1!', 'B1\'', 'F#2', 'B2', 'E2!', 'E2\'', 'B2', 'E3', 'B2', 'G#2', 'E2', _,
      // Section C: Bar 13 dramatic cathedral-organ break -> Bars 14-16 climactic shred duet!
      'E2!', '-', '-', '-',     'F2!', '-', '-', '-',        'D2!', '-', '-', '-',     'E2!', '-', 'G#2', 'B2',
      'A1!', 'A1\'', 'E2', 'A2','G2!', 'G2\'', 'D3', 'G2',   'F2!', 'F2\'', 'C3', 'F3','E2!', 'E2\'', 'B2', 'E3',
      'D2!', 'D2\'', 'A2', 'D3','C2!', 'C2\'', 'G2', 'C3',   'B1!', 'B1\'', 'F#2', 'B2','A2', 'F#2', 'D#2', 'B1',
      'F2!', 'A2', 'C3', 'F3',  'G#2!', 'B2', 'D3', 'F3',    'E2!', _, 'E3!', _,       'B2', 'G#2v', _, _
    ],
    lead: [
      // Section A: Cathedral proclamation -> Phrygian guitar shred!
      'E5!', '-', '-', '-',     'G#5!^', '-', 'B5', '-',     'C6!', '-', '-', 'A5',    'F5', '-', _, _,
      'D5!', 'F5', 'A5', 'D6!', '-', 'A5', 'F5', 'D5',       'E5!', 'G#5', 'B5', 'E6!','-', 'B5', 'G#5', _,
      'C6!', '-', '-', 'A5',    'E5', 'A5', 'C6', 'E6',      'F6!', '-', '-', 'C6',    'A5', 'F5', _, _,
      'D6!', '-', '-', 'A5',    'F5', 'A5', 'D6', _,         'E6!', 'D6', 'C6', 'B5',  'G#5!v', '-', _, _,
      // Section A2: Virtuosic neoclassical shred!
      'E5^', 'G#5', 'B5', 'E6!','D6', 'C6', 'B5', 'G#5',     'A5^', 'C6', 'F6!', 'E6', 'C6', 'A5', 'F5', _,
      'B5!', 'D6', 'G6', 'F6',  'E6!', 'C6', 'A5', 'F5',     'G#5!', 'B5', 'E6!', '-', 'B5', 'G#5', 'E5', _,
      'A5^', 'C6', 'E6!', 'D6', 'C6', 'B5', 'A5', 'E5',      'F5^', 'A5', 'C6', 'F6!', 'E6', 'C6', 'A5', _,
      'F#5!', 'A5', 'B5', 'D#6!','F#6', 'D#6', 'B5', 'A5',   'G#5!', 'B5', 'E6!v', '-', _, _, _, _,
      // Section B: Tragic-heroic soaring horn-section final battle chorus!
      'E6!', '-', '-', 'C6',    'B5', 'A5', '-', 'E5',       'F6!', '-', '-', 'C6',    'A5v', '-', _, _,
      'D6!', '-', '-', 'A5',    'F5', '-', 'A5', 'D6',       'E6!', '-', '-', 'B5',    'G#5v', '-', _, _,
      'F6!', '-', 'E6', 'C6',   'G6!', '-', 'F6', 'D6',      'E6!', '-', '-', 'C6',    'A5', 'C6', 'E6', _,
      'F6!', '-', 'D6', 'A5',   'F#5!', 'A5', 'B5', 'D#6',   'E6!', '-', '-', 'B5',    'G#5', 'E5v', _, _,
      // Section C: Bar 13 cathedral silence/organ sustain -> Bars 14-16 final solo shred!
      _, _, _, _,               _, _, _, _,                  'D5^', '-', 'F5', 'A5',   'G#5!', '-', 'B5', 'E6~',
      'E6!', 'D6', 'C6', 'A5',  'D6!', 'C6', 'B5', 'G5',     'C6!', 'A5', 'F5', 'A5',  'B5!', 'G#5', 'E5', 'G#5',
      'A5^', 'D6', 'F6!', 'D6', 'G5^', 'C6', 'E6!', 'C6',    'F#5^', 'B5', 'D#6!', 'F#6','D#6', 'B5', 'A5', 'F#5',
      'F6!', 'E6', 'C6', 'A5',  'F6!', 'D6', 'B5', 'G#5',    'E6!v', '-', '-', '-',    _, _, _, _
    ],
    chord: [
      // Section A: Towering gothic Hammond B3 cathedral organ
      ...splitPadBar(CH.E, CH.F),
      ...splitChordBar(CH.Dm, [0, 4], CH.E, [8, 12], 3),
      ...splitChordBar(CH.AmLow, [0, 4], CH.F, [8, 12], 3),
      ...splitChordBar(CH.Dm, [0, 4], CH.E, [8, 12], 3),
      // Section A2: Spaced dramatic Fairlight cathedral orch_hit punches ([0] & [8], clean peak headroom!)
      ...splitChordBar(CH.E, [0], CH.F, [8], 1),
      ...splitChordBar(CH.G, [0], CH.E, [8], 1),
      ...splitChordBar(CH.Am, [0], CH.F, [8], 1),
      ...splitChordBar(CH.B7, [0], CH.E, [8, 14], 1),
      // Section B: Massive haunted cathedral choir pads
      ...splitPadBar(CH.Am, CH.F),
      ...splitPadBar(CH.Dm, CH.E),
      ...quarterChordBar(CH.F, CH.G, CH.Am, CH.Am, 3),
      ...quarterChordBar(CH.F, CH.B7, CH.E, CH.E, 3),
      // Section C: Dramatic cathedral Hammond B3 solo & finale!
      ...quarterChordBar(CH.E, CH.F, CH.Dm, CH.E, 3),
      ...quarterChordBar(CH.Am, CH.G, CH.F, CH.E, 3),
      ...quarterChordBar(CH.Dm, CH.C, CH.B7, CH.B7, 3),
      ...quarterChordBar(CH.F, CH.Gsdim, CH.E, CH.E, 2)
    ],
    arp: [
      // Section A: Baroque gothic harpsichord/harp sweeps (8/bar)
      'E4', _, 'G#4', 'B4', 'E5', _, _, _,        'F4', _, 'A4', 'C5', 'F5', _, _, _,
      'D4', _, 'F4', 'A4', 'D5', _, 'A4', _,      'E4', _, 'G#4', 'B4', 'E5', _, 'B4', _,
      'A4', _, 'C5', 'E5', 'A5', _, 'E5', _,      'F4', _, 'A4', 'C5', 'F5', _, 'C5', _,
      'D4', _, 'F4', 'A4', 'D5', _, 'A4', _,      'E4', _, 'G#4', 'B4', 'E5', _, _, _,
      // A2
      'E4', _, 'G#4', 'B4', 'E5', _, 'B4', _,     'F4', _, 'A4', 'C5', 'F5', _, 'C5', _,
      'G4', _, 'B4', 'D5', 'F4', _, 'A4', 'C5',   'E4', _, 'G#4', 'B4', 'E5', _, _, _,
      'A4', _, 'C5', 'E5', 'A5', _, 'E5', _,      'F4', _, 'A4', 'C5', 'F5', _, 'C5', _,
      'B3', _, 'D#4', 'F#4', 'B4', _, 'F#4', _,   'E4', _, 'G#4', 'B4', 'E5', _, _, _,
      // B
      'A4', _, 'E5', 'C5', 'A5', _, 'E5', _,      'F4', _, 'C5', 'A4', 'F5', _, 'C5', _,
      'D4', _, 'A4', 'F4', 'D5', _, 'A4', _,      'E4', _, 'B4', 'G#4', 'E5', _, 'B4', _,
      'F4', _, 'A4', 'C5', 'G4', _, 'B4', 'D5',   'A4', _, 'C5', 'E5', 'A5', _, 'E5', _,
      'F4', _, 'A4', 'C5', 'B3', _, 'D#4', 'F#4', _, _, 'G#4', 'B4', 'E5', _, _, _,
      // C: Punchy brass_riff orchestral stabs
      'E4\'', _, _, _, 'F4\'', _, _, _,           'D4\'', _, _, _, 'E4\'', _, 'G#4\'', _,
      'A4\'', _, _, 'E5\'', 'G4\'', _, _, 'D5\'', 'F4\'', _, _, 'C5\'', 'E4\'', _, _, 'B4\'',
      'D4\'', _, _, 'A4\'', 'C4\'', _, _, 'G4\'', 'B3\'', _, _, 'F#4\'', 'D#4\'', _, _, _,
      'F4\'', _, 'A4\'', _, 'G#4\'', _, 'B4\'', _, 'E4\'', _, 'G#4', 'B4', _, _, _, _
    ],
    counter: [
      ...restBar(4),
      // A2: Horn punches beneath guitar shred
      'B4!', '-', 'G#4', _, _, _, _, _,           'C5!', '-', 'A4', _, _, _, _, _,
      'D5!', '-', _, _, 'C5!', '-', _, _,         'B4!', '-', 'G#4', _, _, _, _, _,
      'C5!', '-', 'A4', _, _, _, _, _,            'C5!', '-', 'A4', _, _, _, _, _,
      'B4!', '-', 'F#4', _, _, _, _, _,           'B4!', '-', 'G#4', _, _, _, _, _,
      // B: Soaring twin electric guitar harmony!
      'C6', '-', '-', '-', 'A5', '-', _, _,       'C6', '-', '-', '-', 'A5', '-', _, _,
      'A5', '-', '-', '-', 'F5', '-', _, _,       'B5', '-', '-', '-', 'G#5', '-', _, _,
      'C6', '-', 'A5', '-', 'D6', '-', 'B5', '-', 'C6', '-', 'A5', '-', 'E5', '-', _, _,
      'A5', '-', 'F5', '-', 'D#5', '-', 'B5', '-', 'G#5', '-', 'B5', '-', 'E5', '-', _, _,
      // C: Heroic horn duet crowning the finale!
      'B5!', '-', '-', '-', 'C6!', '-', '-', '-', 'A5!', '-', '-', '-', 'G#5!', '-', _, _,
      'C6!', '-', _, _, 'B5!', '-', _, _,         'A5!', '-', _, _, 'G#5!', '-', _, _,
      'F5!', '-', _, _, 'E5!', '-', _, _,         'F#5!', '-', 'D#5', '-', 'B4', '-', _, _,
      'A5!', '-', 'C6', _, 'B5!', '-', 'D6', _,   'B5!v', '-', _, _, _, _, _, _
    ],
    drums:
      // A: Cathedral proclamation -> double-kick storm
      'K...T...K..TTtSS' +
      'KK..S.KKK.KKSTtS' +
      'KK..S.KKK.KK..SS' +
      'KK..S.KKK.KKfTSS' +
      // A2: Neoclassical shred drums
      'KK..S.KKK..KS.KK' +
      'KK..S.KKK.KKSTtS' +
      'KK..S.KKK..KS.KK' +
      'KK..S.KKK.KKfTSS' +
      // B: Final duel chorus
      'KK..S.KKK..KS.KK' +
      'KK..S.KKK.KKSTtS' +
      'KK..S.KKK..KS.KK' +
      'KK..S.KKK.KKfTSS' +
      // C: Bar 13 dramatic cathedral timpani-tom solo -> Bars 14-16 final assault!
      'K...T...K...fTTS' +
      'KK..S.KKK..KS.KK' +
      'KK..S.KKK.KKSTtS' +
      'KKKKSTtSf.TTtS..',
    perc:
      'C.......C..P....' +
      'C.H...H...H.....' +
      'C.H...H...H...H.' +
      'C.H...H...H.P...' +
      'C.w.P.w.C.w.P.w.' +
      'C.w.P.w.C.w.P...' +
      'C.w.P.w.C.w.P.w.' +
      'C.w.P.w.C.m.P...' +
      'C.w.P.w.C.w.P.w.' +
      'C.w.P.w.C.w.P...' +
      'C.w.P.w.C.w.P.w.' +
      'C.w.P.w.C.C.P...' +
      'C...C...C...C...' +
      'C.w.P.w.C.w.P.w.' +
      'C.w.P.w.C.w.P...' +
      'C.m.b.m.C.......'
  },

  // =========================================================================
  // 14. RIFT HIGHWAY - "Rift Highway Overdrive" (256 steps / 16 bars, 152 BPM, D Dorian)
  // W2-R Horizontal High-Speed Racing/Shooter Anthem (Roxette x TWRP x NSP x Metal Slug)!
  // A (1-4): Blazing picked rock bass + rhythm guitar + iconic turbo horn riff + cowbell/timbales
  // A2 (5-8): Expressive 4-vowel TWRP talkbox weaving over punchy offbeat horn stabs!
  // B (9-12): Roxette "Joyride" x Metal Slug punchy 2-bar earworm chorus + gated80s stadium snare!
  // C (13-16): 4-bar nitro electric guitar shred solo + whammy dive + Bar 16 flam-timbale launch!
  // =========================================================================
  rift_highway: {
    bpm: 152,
    loop: true,
    bassStyle: 'picked_rock_bass',
    leadStyle: 'horn_section',
    chordStyle: 'rhythm_guitar',
    arpStyle: 'funk_clav',
    counterStyle: 'lead_guitar',
    sections: {
      A:  { bassStyle: 'picked_rock_bass', leadStyle: 'horn_section', chordStyle: 'rhythm_guitar', arpStyle: 'funk_clav',  counterStyle: 'lead_guitar',  snareStyle: 'live' },
      A2: { bassStyle: 'picked_rock_bass', leadStyle: 'talkbox_lead', chordStyle: 'horn_stabs',    arpStyle: 'funk_clav',  counterStyle: 'horn_section', snareStyle: 'live' },
      B:  { bassStyle: 'picked_rock_bass', leadStyle: 'horn_section', chordStyle: 'rhythm_guitar', arpStyle: 'brass_riff', counterStyle: 'supersaw',     snareStyle: 'gated80s' },
      C:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'horn_stabs',    arpStyle: 'funk_clav',  counterStyle: 'horn_section', snareStyle: 'live' }
    },
    kickStyle: 'acoustic_band',
    snareStyle: 'live',
    swing: 0,
    sidechainDepth: 0.24,
    reverbMix: 0.30,
    delayMix: 0.24,
    sectionFilter: [
      1.00, 1.06, 1.12, 1.20,
      1.14, 1.22, 1.28, 1.34,
      1.22, 1.28, 1.36, 1.42,
      1.26, 1.32, 1.38, 1.44
    ],
    bassVol: 0.30,
    leadVol: 0.158,
    chordVol: 0.076,
    arpVol: 0.050,
    counterVol: 0.094,
    bass: [
      // Section A: Blazing OutRun x Metal Slug highway propulsion (Dm11 -> C13 -> Bbmaj9 -> A7#9)
      'D2!', 'D2\'', 'D3!', 'C3~', 'A2', 'G2', 'F2', 'A2',    'C2!', 'C2\'', 'C3!', 'B2~', 'G2', 'F2', 'E2', 'G2',
      'Bb1!', 'Bb1\'', 'Bb2!', 'A2~', 'F2', 'D2', 'F2', 'G2','A1!', 'A1\'', 'A2!', 'G2',   'E2', 'C#2', 'E2', 'G2',
      'D2!', 'D2\'', 'D3!', 'C3~', 'A2', 'F2', 'G2', 'A2',   'C2!', 'C2\'', 'C3!', 'A#2',  'G2', 'E2', 'G2', 'C3',
      'G2!', 'G2\'', 'G3!', 'F3',  'D3', 'A#2', 'G2', 'F2',  'A1!', 'A1\'', 'A2!', 'C#3',  'E3!', 'C#3', 'A2', _,
      // Section A2: Screaming highway overdrive under 4-vowel talkbox!
      'D2!', 'D2\'', 'D3!', 'D2\'', 'F2', 'G2~', 'A2', 'C3', 'F2!', 'F2\'', 'F3!', 'E3',   'C3', 'A2', 'F2', 'A2',
      'G2!', 'G2\'', 'G3!', 'F3',   'D3', 'A#2', 'C2!', 'G2','A1!', 'A1\'', 'A2!', 'G2',   'E2', 'C#2', 'E2', 'G2',
      'Bb1!', 'Bb1\'', 'Bb2!', 'A2','F2', 'D2', 'C2!', 'G2', 'D2!', 'D2\'', 'D3!', 'C3',   'A2', 'G2', 'F2', 'D2',
      'E2!', 'E2\'', 'E3!', 'D3',   'A#2', 'G2', 'E2', 'G2', 'A1!', _, 'A2!', 'C#3',       'E3!', 'C#3', 'A2v', _,
      // Section B: Full dimensional velocity chorus! (Bbmaj9 -> C13 -> Dm11 -> Fmaj9 -> Gm9 -> Am7 -> Bbmaj9 -> A7#9)
      'Bb1!', 'Bb1\'', 'F2', 'Bb2', 'Bb1', 'F2', 'Bb2', 'A2','C2!', 'C2\'', 'G2', 'C3',    'C2', 'G2', 'C3', 'A#2',
      'D2!', 'D2\'', 'A2', 'D3',    'D2', 'A2', 'C3', 'A2',  'F2!', 'F2\'', 'C3', 'F3',    'E3', 'C3', 'A2', 'F2',
      'G1!', 'G1\'', 'D2', 'G2',    'A1!', 'A1\'', 'E2', 'A2','Bb1!', 'Bb1\'', 'F2', 'Bb2','A2', 'F2', 'D2', 'F2',
      'G1!', 'G1\'', 'D2', 'G2',    'A#2', 'G2', 'F2', 'D2', 'A1!', 'A1\'', 'E2', 'A2',    'C#3!', 'A2', 'G2', _,
      // Section C: 4-bar nitro electric guitar shred bridge!
      'G1!', 'G1\'', 'G2!', 'F2~',  'D2', 'F2', 'G2', 'A#2', 'C2!', 'C2\'', 'C3!', 'A#2~', 'G2', 'E2', 'G2', 'A#2',
      'F2!', 'F2\'', 'F3!', 'E3~',  'C3', 'A2', 'F2', 'A2',  'Bb1!', 'Bb1\'', 'Bb2!', 'A2','F2', 'D2', 'F2', 'A2',
      'E2!', 'E2\'', 'E3!', 'D3',   'A#2', 'G2', 'E2', 'G2', 'A1!', 'A1\'', 'A2!', 'G2',   'E2', 'C#2', 'E2', 'A2',
      'D2!', 'F2', 'G2~', 'A2',     'C3!', 'A2', 'G2', 'F2', 'A1!', _, 'A2!', _,           'E2', 'C#2v', _, _
    ],
    lead: [
      // Section A: Iconic turbo Metal Slug big-band highway horn theme!
      'D5!', '-', 'F5', 'G5~',   'A5!', '-', '-', 'F5',       'G5!', '-', 'E5', 'C5',   'G5', 'A5v', _, _,
      'F5!', '-', 'D5', 'F5',    'A5!', '-', 'G5', 'F5',      'E5!', '-', 'C#5', 'E5',  'A5!v', '-', _, _,
      'D5!', '-', 'F5', 'A5~',   'C6!', '-', '-', 'A5',       'G5!', '-', 'E5', 'G5',   'C6v', '-', _, _,
      'A#5!', '-', 'A5', 'G5',   'F5', 'D5', 'F5', 'G5',      'A5!v', '-', '-', 'G5',   'E5', 'C#5', _, _,
      // Section A2: Juicy TWRP 4-vowel wah-talkbox weaving through traffic!
      'A5^', '-', 'C6~', 'D6!',  'C6', 'A5', 'G5~', 'F5',     'A5^', '-', 'C6~', 'E6!', 'C6', 'A5', 'F5', _,
      'A#5^', '-', 'A5~', 'G5',  'E5^', '-', 'G5~', 'C6!',    'A5^', '-', 'G5', 'E5',   'C#5', 'E5', 'A5v', _,
      'F5^', '-', 'A5~', 'D6!',  'E6^', '-', 'C6~', 'G5',     'D6!', '-', 'C6', 'A5',   'F5', 'G5', 'A5', _,
      'A#5^', '-', 'G5~', 'E5',  'D5^', 'G5', 'A#5!', _,      'A5!v', '-', 'G5', 'E5',  'C#5', 'A4', _, _,
      // Section B: Sharper Roxette "Joyride" x Metal Slug arena earworm chorus (7-8 punchy hook notes/bar + leaps!)
      'F5!', '-', '-', 'A5',     'D6!', '-', 'A5', 'F5',      'G5!', '-', '-', 'C6',    'E6!', '-', 'C6v', _,
      'A5!', '-', '-', 'D6',     'F6!', '-', 'E6', 'D6',      'C6!', '-', '-', 'A5',    'F5', 'A5v', _, _,
      'A#5!', '-', '-', 'G5',    'C6!', '-', '-', 'A5',       'D6!', '-', '-', 'A#5',   'F5', 'A5', 'D6!', _,
      'D6!', '-', 'C6', 'A#5',   'A5!', '-', 'F5', 'D5',      'E6!v', '-', '-', 'C#6',  'A5', 'G5', _, _,
      // Section C: 4-bar nitro electric guitar shred solo + whammy dive!
      'D5^', 'F5', 'G5', 'A#5!', 'D6', 'C6', 'A#5', 'G5',     'E5^', 'G5', 'A#5', 'C6!','E6', 'D6', 'C6', 'A#5',
      'A5^', 'C6', 'E6', 'F6!',  'E6', 'C6', 'A5', 'F5',      'A5^', 'A#5', 'D6!', 'C6','A#5', 'A5', 'F5', 'D5',
      'G5!^', '-', 'E5', 'A#5',  'A5', 'G5', 'E5', 'D5',      'C#5^', 'E5', 'G5', 'A5!','C#6', 'E6', 'G6', 'E6',
      'F6!', 'E6', 'D6', 'C6',   'A5^', 'G5', 'F5', 'D5',     'A5!v', '-', '-', '-',    _, _, _, _
    ],
    chord: [
      // Section A: Turbo rhythm guitar power/funk chords
      ...splitChordBar(CH.Dm11, [0, 3, 6], CH.C13, [8, 11, 14], 1),
      ...splitChordBar(CH.Bbmaj9, [0, 3, 6], CH.A7s9, [8, 11, 14], 1),
      ...splitChordBar(CH.Dm11, [0, 3, 6], CH.C13, [8, 11, 14], 1),
      ...splitChordBar(CH.Gm9, [0, 3, 6], CH.A7s9, [8, 10, 12, 14], 0),
      // Section A2: Punchy offbeat big-band horn stabs!
      ...splitChordBar(CH.Dm11, [0, 6], CH.Fmaj9, [8, 14], 1),
      ...quarterChordBar(CH.Gm9, CH.C13, CH.A7s9, CH.A7s9, 2),
      ...quarterChordBar(CH.Bbmaj9, CH.C13, CH.Dm11, CH.Dm11, 2),
      ...splitChordBar(CH.Em7b5, [0, 6], CH.A7s9, [8, 11, 14], 1),
      // Section B: Full nitro rhythm guitar chorus!
      ...splitChordBar(CH.Bbmaj9, [0, 3, 6], CH.C13, [8, 11, 14], 1),
      ...splitChordBar(CH.Dm11, [0, 3, 6], CH.Fmaj9, [8, 11, 14], 1),
      ...quarterChordBar(CH.Gm9, CH.Am7, CH.Bbmaj9, CH.Bbmaj9, 2),
      ...splitChordBar(CH.Gm9, [0, 3, 6], CH.A7s9, [8, 10, 12, 14], 0),
      // Section C: Explosive big-band horn stabs backing the turbo shred solo!
      ...splitChordBar(CH.Gm9, [0, 6], CH.C13, [8, 14], 1),
      ...splitChordBar(CH.Fmaj9, [0, 6], CH.Bbmaj9, [8, 14], 1),
      ...splitChordBar(CH.Em7b5, [0, 6], CH.A7s9, [8, 11, 14], 1),
      ...splitChordBar(CH.Dm11, [0, 3, 6], CH.A7s9, [8, 10], 1)
    ],
    arp: [
      // Section A: Tight driving funk-clav highway pulse
      'D4\'', _, _, 'C5?', _, 'G4\'', _, _,      'C4\'', _, _, 'A#4?', _, 'E4\'', _, _,
      'A#3\'', _, _, 'A4?', _, 'D4\'', _, _,     'A3\'', _, _, 'G4?', _, 'C#4\'', _, _,
      'D4\'', _, _, 'A4?', _, 'C5\'', _, _,      'C4\'', _, _, 'G4?', _, 'A#4\'', _, _,
      'G4\'', _, _, 'F5?', _, 'A#4\'', _, _,     'A4\'', _, 'C#5', 'G5', 'A5!', _, _, _,
      // A2
      'D4\'', _, 'C5?', _, 'G4\'', _, _, _,      'F4\'', _, 'E5?', _, 'A4\'', _, _, _,
      'G4\'', _, 'F5?', _, 'C4\'', _, 'A#4?', _, 'A3\'', _, 'G4?', _, 'C#4\'', _, _, _,
      'A#3\'', _, 'A4?', _, 'C4\'', _, 'A#4?', _,'D4\'', _, 'C5?', _, 'A4\'', _, _, _,
      'E4\'', _, 'D5?', _, 'G4\'', _, _, _,      'A3\'', _, 'C#4', 'G4', 'A4!', _, _, _,
      // B: Staccato brass_riff chorus punches
      'A#4\'', _, _, 'F5\'', _, _, 'D5\'', _,    'C5\'', _, _, 'G5\'', _, _, 'E5\'', _,
      'D5\'', _, _, 'A5\'', _, _, 'F5\'', _,     'F5\'', _, _, 'C6\'', _, _, 'A5\'', _,
      'G4\'', _, _, 'D5\'', 'A4\'', _, _, 'E5\'','A#4\'', _, _, 'F5\'', _, _, 'D5\'', _,
      'G4\'', _, _, 'D5\'', _, _, 'A#4\'', _,    'A4\'', _, 'C#5', 'E5', 'A5!', _, _, _,
      // C: Sparse Clavinet clicks under solo
      'G4\'', _, _, 'F5?', _, _, _, _,           'C4\'', _, _, 'A#4?', _, _, _, _,
      'F4\'', _, _, 'E5?', _, _, _, _,           'A#3\'', _, _, 'A4?', _, _, _, _,
      'E4\'', _, _, 'D5?', _, _, _, _,           'A3\'', _, _, 'G4?', _, _, _, _,
      'D4\'', _, 'A4?', _, 'C5\'', _, _, _,      'A3\'', _, 'C#4', 'G4', _, _, _, _
    ],
    counter: [
      ...restBar(4),
      // A2: Punchy horn answers to guitar
      _, _, _, _, _, _, 'F5\'', 'A5!',          _, _, _, _, _, _, 'A5\'', 'C6!',
      'A#5!', '-', _, _, 'G5!', '-', _, _,      'A5!', '-', 'G5', _, _, _, _, _,
      'F5!', '-', _, _, 'G5!', '-', _, _,       'A5!', '-', 'F5', _, _, _, _, _,
      'G5!', '-', 'E5', _, _, _, _, _,          'A5!v', '-', _, _, _, _, _, _,
      // B: Soaring OutRun supersaw velocity harmony beneath horns!
      'D5', '-', '-', '-', 'F5', '-', _, _,     'E5', '-', '-', '-', 'G5', '-', _, _,
      'F5', '-', '-', '-', 'A5', '-', _, _,     'A5', '-', '-', '-', 'F5', '-', _, _,
      'G5', '-', _, _, 'A5', '-', _, _,         'A#5', '-', 'F5', '-', 'D5', '-', _, _,
      'A#5', '-', 'G5', '-', 'D5', '-', _, _,   'C#6', '-', 'A5', '-', 'E5', '-', _, _,
      // C: Big-band horn stabs cheering on the shred solo!
      _, _, _, _, _, _, 'A#4\'', 'D5!',         _, _, _, _, _, _, 'A#4\'', 'C5!',
      _, _, _, _, _, _, 'A4\'', 'C5!',          _, _, _, _, _, _, 'A4\'', 'A#4!',
      _, _, _, _, _, _, 'G4\'', 'A#4!',         _, _, _, _, _, _, 'G4\'', 'A4!',
      'A5!', '-', 'F5', _, _, _, _, _,          'A5!v', '-', _, _, _, _, _, _
    ],
    drums:
      // A: Blazing 152 BPM turbo highway beat!
      'K..hS.s.K.K.S.s.' +
      'K..hS.s.K.KKSTtS' +
      'K..hS.s.K.K.S.s.' +
      'K..KS.s.K.KKfTSS' +
      // A2: High-speed overdrive
      'K..KS.s.K.K.S.s.' +
      'K..KS.s.K.KKSTtS' +
      'K..KS.s.K.K.S.s.' +
      'K.K.S.s.K.KKfTSS' +
      // B: Maximum warp chorus!
      'KK..S.s.K.K.S.s.' +
      'KK..S.s.K.KKSTtS' +
      'KK..S.s.K.K.S.s.' +
      'KK..S.s.K.KKfTSS' +
      // C: Turbo guitar solo -> Bar 16 nitro flam-timbale cascade!
      'K..KS.s.K..KS.s.' +
      'K..KS.s.K.KKSTtS' +
      'KK..S.s.K..KS.s.' +
      'KK..S.s.f.TTtS..',
    perc:
      'C.H.b.H.m.H.b.H.' +
      '..H.b.H.m.H.P...' +
      'C.H.b.H.m.H.b.H.' +
      '..H.b.H.m.H.m...' +
      'C.w.P.w.b.w.P.w.' +
      '..w.P.w.b.w.P...' +
      'C.w.P.w.b.w.P.w.' +
      '..w.P.w.b.w.m...' +
      'C.w.P.w.b.w.P.w.' +
      'C.w.P.w.b.w.P...' +
      'C.w.P.w.b.w.P.w.' +
      'C.w.P.w.C.m.P...' +
      'C.w.b.w.m.w.b.w.' +
      '..w.b.w.m.w.P...' +
      'C.w.P.w.b.w.P.w.' +
      'C.m.b.m.C.......'
  },

  // =========================================================================
  // 15. BANTER GROOVE (NEW!) - "Grump Lounge Funk" (256 steps / 16 bars, 112 BPM, G Dorian / F Maj)
  // Slick, funny lounge-funk for comedic Danny / Arin / Ninja Brian cutscenes!
  // River City Girls x Persona x Metal Slug mission briefing cool!
  // A (1-4): Swung funk-bass pocket + velvety Rhodes EP + cross-stick rimshots & congas
  // A2 (5-8): Playful Clavinet + cheeky conversational sax with wide dialogue-friendly rests
  // B (9-12): Smooth upbeat horn section tongue-in-cheek brass motif + piano sparkles!
  // C (13-16): Funky Hammond B3 + walking bass breakdown -> cheeky rimshot & brass fall!
  // =========================================================================
  banter_groove: {
    bpm: 112,
    loop: true,
    bassStyle: 'funk_bass',
    leadStyle: 'clean_guitar',
    chordStyle: 'rhodes_ep',
    arpStyle: 'clean_guitar_arp',
    counterStyle: 'horn_section',
    sections: {
      A:  { bassStyle: 'funk_bass', leadStyle: 'clean_guitar', chordStyle: 'rhodes_ep',     arpStyle: 'clean_guitar_arp', counterStyle: 'sax_solo' },
      A2: { bassStyle: 'funk_bass', leadStyle: 'talkbox_lead', chordStyle: 'rhodes_ep',     arpStyle: 'funk_clav',        counterStyle: 'horn_section' },
      B:  { bassStyle: 'funk_bass', leadStyle: 'horn_section', chordStyle: 'rhodes_ep',     arpStyle: 'piano_comp',       counterStyle: 'clean_guitar' },
      C:  { bassStyle: 'funk_bass', leadStyle: 'sax_solo',     chordStyle: 'hammond_organ', arpStyle: 'funk_clav',        counterStyle: 'horn_section' }
    },
    kickStyle: 'acoustic_band',
    swing: 0.08,
    sidechainDepth: 0.16,
    reverbMix: 0.26,
    delayMix: 0.18,
    sectionFilter: [
      0.86, 0.92, 0.98, 1.04,
      1.02, 1.08, 1.12, 1.16,
      1.12, 1.18, 1.22, 1.20,
      1.08, 1.14, 1.20, 1.16
    ],
    bassVol: 0.28,
    leadVol: 0.135,
    chordVol: 0.076,
    arpVol: 0.044,
    counterVol: 0.080,
    bass: [
      // Section A: Laid-back swung lounge-funk pocket (Gm9 -> C13 -> Fmaj9 -> D7#9)
      'G2!', 'G2?', _, 'G3?',   _, 'D2', 'F2~', 'G2',       'C2!', 'C2?', _, 'C3?',   _, 'G2', 'A#2', 'A2',
      'F2!', 'F2?', _, 'F3?',   _, 'C2', 'E2~', 'F2',       'D2!', 'D2?', _, 'D3?',   _, 'A2', 'C3', 'F#2',
      'G2!', 'G2?', _, 'G3?',   _, 'D2', 'F2~', 'G2',       'C2!', 'C2?', _, 'C3?',   _, 'G2', 'E2', 'G2',
      'A1!', 'A1?', _, 'A2?',   'D2!', _, 'F#2', 'A2',      'G2!', _, 'D2', 'F2',     'G2', 'F2', 'D2', _,
      // Section A2: Playful funk walk under cheeky sax
      'G2!', 'G2?', 'G3!', 'F2', _, 'D2', 'F2~', 'G2',      'C2!', 'C2?', 'C3!', 'A#2', _, 'G2', 'E2', 'G2',
      'F2!', 'F2?', 'F3!', 'E2', _, 'C2', 'E2~', 'F2',      'D2!', 'D2?', 'D3!', 'C3',  'A2', 'F#2', 'D2', 'F#2',
      'G2!', 'G2?', 'G3!', 'F2', _, 'D2', 'F2', 'G2',       'C2!', 'C2?', 'C3!', 'A#2', _, 'G2', 'A2', 'A#2',
      'A1!', 'A1?', 'A2!', 'G2', 'D2!', _, 'A2', 'C3',      'G2!', _, 'G3!', 'F2',    'D2v', _, _, _,
      // Section B: Smooth upbeat lounge-brass hook (Bbmaj9 -> A7#9 -> Dm11 -> G13 -> Gm9 -> C13 -> Fmaj9 -> D7#9)
      'Bb1!', 'Bb1?', _, 'Bb2!', _, 'F2', 'A2~', 'Bb2',     'A1!', 'A1?', _, 'A2!',   _, 'E2', 'G2', 'C#2',
      'D2!', 'D2?', _, 'D3!',    _, 'A2', 'C3~', 'D3',      'G1!', 'G1?', _, 'G2!',   _, 'D2', 'F2', 'B1',
      'G2!', 'G2?', _, 'G3!',    _, 'D2', 'F2', 'G2',       'C2!', 'C2?', _, 'C3!',   _, 'G2', 'A#2', 'G2',
      'F2!', 'F2?', _, 'F3!',    _, 'C2', 'E2', 'F2',       'D2!', _, 'D3!', 'C3',    'A2', 'F#2', 'D2', _,
      // Section C: Cheeky Hammond B3 + bass walk-around! (Ebmaj9 -> D7#9 -> Gm9 -> C13 -> Am11 -> D7#9)
      'D#2!', 'D#2?', _, 'D#3!', _, 'A#2', 'D3~', 'D#3',    'D2!', 'D2?', _, 'D3!',   _, 'A2', 'C3', 'F#2',
      'G2!', 'G2?', _, 'G3!',    _, 'D2', 'F2~', 'G2',      'C2!', 'C2?', _, 'C3!',   _, 'G2', 'A#2', 'G2',
      'A1!', 'A1?', _, 'A2!',    _, 'E2', 'G2~', 'A2',      'D2!', 'D2?', _, 'D3!',   _, 'A2', 'C3', 'F#2',
      'G2!', 'F2', 'D2', 'C2',   'A#1!', 'C2', 'D2~', 'F2', 'D2!', _, 'D3!', _,       'A2', 'F#2v', _, _
    ],
    lead: [
      // Section A: Light glossy electric-bell sparkles (keeps dialogue super legible!)
      'D5', '-', _, 'F5',      'A5', '-', 'G5', _,          'E5', '-', _, 'G5',     'A5', '-', _, _,
      'C5', '-', _, 'E5',      'G5', '-', 'A5', _,          'F#5', '-', _, 'C5',    'F5', '-', _, _,
      'D5', '-', 'F5', 'A5',   'G5', '-', _, _,             'E5', '-', 'G5', 'A#5', 'A5', '-', _, _,
      'G5', '-', 'E5', 'C5',   'F#5', '-', 'A5', _,         'G5', '-', _, _,        _, _, _, _,
      // Section A2: Cheeky conversational saxophone (40%+ breathing rests for banter text!)
      'D5^', '-', 'F5', 'G5~', 'A5', '-', 'G5', 'F5',       'E5', '-', _, _,        _, _, _, _,
      'C5^', '-', 'E5', 'G5~', 'A5', '-', 'G5', 'E5',       'F#5!', '-', 'A5', 'C6','F5v', '-', _, _,
      'A#5^', '-', 'A5', 'G5', 'F5', 'D5', _, _,            'E5^', '-', 'G5', 'A#5','A5', '-', _, _,
      'G5', '-', 'E5', 'D5',   'C5', '-', 'F#5', 'A5',      'G5v', '-', _, _,       _, _, _, _,
      // Section B: Upbeat tongue-in-cheek big-band horn hook!
      'D5!', '-', 'F5', 'A5',  'C6', '-', 'A5', 'F5',       'G5!', '-', 'E5', 'C#5','G5v', '-', _, _,
      'F5!', '-', 'A5', 'C6',  'G5', '-', 'F5', 'D5',       'E5!', '-', 'B4', 'D5', 'F5v', '-', _, _,
      'A#5!', '-', 'A5', 'G5', 'D5', 'F5', 'G5', _,         'A5!', '-', 'G5', 'E5', 'C5', 'E5', _, _,
      'A5!', '-', 'G5', 'E5',  'C5', 'E5', 'G5', _,         'F#5!', '-', 'A5', 'C6','F5v', '-', _, _,
      // Section C: Playful Hammond + sax walk-around
      'G5^', '-', 'F5', 'D5',  'A#4', 'D5', 'F5', _,        'F#5^', '-', 'A5', 'C6','F5v', '-', _, _,
      'A#5^', '-', 'A5', 'G5', 'F5', 'D5', _, _,            'E5^', '-', 'G5', 'A#5','A5', '-', _, _,
      'G5^', '-', 'E5', 'C5',  'D5', 'E5', 'G5', _,         'F#5!', '-', 'A5', 'C6','A5', 'F#5', _, _,
      'G5!', 'F5', 'D5', 'C5', 'A#4^', 'D5', 'G5', _,       'F#5!v', '-', _, _,     _, _, _, _
    ],
    chord: [
      // Section A: Velvety Rhodes EP jazz-funk voicings
      ...splitChordBar(CH.Gm9, [0, 6], CH.C13, [8, 14], 2),
      ...splitChordBar(CH.Fmaj9, [0, 6], CH.D7s9, [8, 14], 2),
      ...splitChordBar(CH.Gm9, [0, 6], CH.C13, [8, 14], 2),
      ...quarterChordBar(CH.Am11, CH.D7s9, CH.Gm9, CH.Gm9, 2),
      // Section A2: Syncopated Rhodes lounge comping
      ...splitChordBar(CH.Gm9, [0, 3, 6], CH.C13, [8, 11, 14], 1),
      ...splitChordBar(CH.Fmaj9, [0, 3, 6], CH.D7s9, [8, 11, 14], 1),
      ...splitChordBar(CH.Gm9, [0, 3, 6], CH.C13, [8, 11, 14], 1),
      ...quarterChordBar(CH.Am11, CH.D7s9, CH.Gm9, CH.Gm9, 2),
      // Section B: Warm Rhodes jazz-ballad swing
      ...splitChordBar(CH.Bbmaj9, [0, 3, 6], CH.A7s9, [8, 11, 14], 1),
      ...splitChordBar(CH.Dm11, [0, 3, 6], CH.G13, [8, 11, 14], 1),
      ...splitChordBar(CH.Gm9, [0, 3, 6], CH.C13, [8, 11, 14], 1),
      ...splitChordBar(CH.Fmaj9, [0, 3, 6], CH.D7s9, [8, 11, 14], 1),
      // Section C: Funky swirling Hammond B3 lounge breakdown!
      ...splitPadBar(CH.Ebmaj9, CH.D7s9),
      ...splitPadBar(CH.Gm9, CH.C13),
      ...splitPadBar(CH.Am11, CH.D7s9),
      ...splitChordBar(CH.Gm9, [0, 3, 6], CH.D7s9, [8, 10], 1)
    ],
    arp: [
      // Section A: Sparse glossy Rhodes upper sparkles
      _, _, _, 'A4?', _, _, 'F4?', _,            _, _, _, 'E4?', _, _, 'A4?', _,
      _, _, _, 'E4?', _, _, 'G4?', _,            _, _, _, 'C4?', _, _, 'F4?', _,
      _, _, _, 'A4?', _, _, 'D5?', _,            _, _, _, 'A#4?', _, _, 'E5?', _,
      _, _, 'G4?', _, _, _, 'C5?', _,            _, _, 'F4?', _, _, _, _, _,
      // Section A2: Cheeky funk-clav comping!
      'G4\'', _, _, 'F5?', _, 'D5\'', _, _,      'C4\'', _, _, 'A#4?', _, 'E4\'', _, _,
      'F4\'', _, _, 'E5?', _, 'A4\'', _, _,      'D4\'', _, _, 'C5?', _, 'F#4\'', _, _,
      'G4\'', _, _, 'A4?', _, 'D5\'', _, _,      'C4\'', _, _, 'A#4?', _, 'A4\'', _, _,
      'A4\'', _, 'G5?', _, 'D4\'', _, 'C5?', _,  'G4\'', _, 'F5?', _, _, _, _, _,
      // Section B: Soft upper Rhodes comp
      _, 'A4?', _, 'C5', _, _, 'F4?', _,         _, 'G4?', _, 'C5', _, _, 'C#4?', _,
      _, 'C5?', _, 'G5', _, _, 'F4?', _,         _, 'F4?', _, 'E5', _, _, 'B4?', _,
      _, 'F4?', _, 'A4', _, _, 'D5?', _,         _, 'A#4?', _, 'E5', _, _, 'A4?', _,
      _, 'E4?', _, 'G4', _, _, 'A4?', _,         _, 'C5?', _, 'F5', _, _, _, _,
      // Section C: Funky Clavinet scratch under Hammond B3!
      'D#4\'', _, _, 'D5?', _, 'G4\'', _, _,     'D4\'', _, _, 'C5?', _, 'F4\'', _, _,
      'G4\'', _, _, 'F5?', _, 'A4\'', _, _,      'C4\'', _, _, 'A#4?', _, 'E4\'', _, _,
      'A4\'', _, _, 'G5?', _, 'D5\'', _, _,      'D4\'', _, _, 'C5?', _, 'F#4\'', _, _,
      'G4\'', _, 'F5?', _, 'A#4\'', _, _, _,     'D4\'', _, 'F#4', 'C5', _, _, _, _
    ],
    counter: [
      ...restBar(4),
      // A2: Cheeky short horn stabs answering sax!
      _, _, _, _, _, _, _, _,                    _, _, _, _, 'E4\'', 'G4!', _, _,
      _, _, _, _, _, _, _, _,                    _, _, _, _, _, _, 'F#4\'', 'A4!',
      _, _, _, _, _, _, _, _,                    _, _, _, _, 'G4\'', 'A#4!', _, _,
      _, _, _, _, _, _, _, _,                    _, _, _, _, 'F4\'', 'G4!', _, _,
      // B: Soft sax echoes beneath horns
      _, _, _, _, _, _, _, _,                    _, _, _, _, _, _, 'C#5', 'E5',
      _, _, _, _, _, _, _, _,                    _, _, _, _, _, _, 'D5', 'F5',
      _, _, _, _, _, _, _, _,                    _, _, _, _, _, _, 'G4', 'A#4',
      _, _, _, _, _, _, _, _,                    _, _, _, _, _, _, 'F#4', 'A4',
      // C: Classy horn accents + Bar 16 cheeky brass fall!
      _, _, _, _, _, _, 'D4\'', 'G4!',           _, _, _, _, _, _, 'C5\'', 'F#4!',
      _, _, _, _, _, _, 'F4\'', 'A4!',           _, _, _, _, _, _, 'A#4\'', 'E4!',
      _, _, _, _, _, _, 'G4\'', 'D5!',           _, _, _, _, _, _, 'C5\'', 'F5!',
      'A#4!', '-', 'G4', _, _, _, _, _,          'F#5!v', '-', _, _, _, _, _, _
    ],
    drums:
      // A: Smooth cross-stick rimshot & soft ghost snare lounge pocket
      'K..hx.s.K..kx.s.' +
      'K..hx.s.K..kx...' +
      'K..hx.s.K..kx.s.' +
      'K..hx.s.K.k.x.t.' +
      // A2: Snappier funk snare enters
      'K..hS.s.K..kS.s.' +
      'K..hS.s.K..kS.t.' +
      'K..hS.s.K..kS.s.' +
      'K..hS.s.K.k.fTt.' +
      // B: Upbeat lounge-funk groove
      'K..hS.s.K.K.S.s.' +
      'K..hS.s.K.K.S.t.' +
      'K..hS.s.K.K.S.s.' +
      'K..hS.s.K.K.fTtS' +
      // C: Laid-back Hammond groove -> cheeky rimshot turnaround!
      'K..hx.s.K..kx.s.' +
      'K..hx.s.K..kS.t.' +
      'K..hS.s.K..kS.s.' +
      'K..kx.s.f.Tt....',
    perc:
      'C.g.R.g.g.R.g.R.' +
      '..g.R.g.g.R.g.R.' +
      'C.g.R.g.g.R.g.R.' +
      '..g.R.g.g.R.....' +
      'C.H.g.H.g.H.g.H.' +
      '..H.g.H.g.H.g...' +
      'C.H.g.H.g.H.g.H.' +
      '..H.g.H.g.H.....' +
      'C.R.P.R.g.R.P.R.' +
      '..R.P.R.g.R.P...' +
      'C.R.P.R.g.R.P.R.' +
      '..R.P.R.g.R.m...' +
      'C.g.R.g.b.R.g.R.' +
      '..g.R.g.b.R.g...' +
      'C.g.R.g.b.R.g.R.' +
      'C.g.m.g.C.......'
  },

  // =========================================================================
  // 16. CUTSCENE - "Story Interlude" (128 steps / 8 bars, 96 BPM, A Minor)
  // Serious dramatic narrative cue upgraded to 8 bars with velvety Rhodes, strings & sax!
  // =========================================================================
  cutscene: {
    bpm: 96,
    loop: true,
    bassStyle: 'sub_reese',
    bassStyleB: 'funk_bass',
    leadStyle: 'bell',
    leadStyleB: 'clean_guitar',
    chordStyle: 'rhodes_ep',
    chordStyleB: 'strings',
    arpStyle: 'clean_guitar_arp',
    counterStyle: 'horn_section',
    kickStyle: 'soft',
    swing: 0.02,
    sidechainDepth: 0.14,
    reverbMix: 0.52,
    delayMix: 0.34,
    sectionFilter: [0.80, 0.88, 0.96, 1.04, 1.02, 1.10, 1.16, 1.00],
    bassVol: 0.24,
    leadVol: 0.14,
    chordVol: 0.080,
    arpVol: 0.048,
    counterVol: 0.082,
    bass: [
      'A2', '-', '-', '-',  '-', '-', 'E2?', _,          'F2', '-', '-', '-',  '-', '-', 'C2?', _,
      'D2', '-', '-', '-',  '-', '-', 'A2?', _,          'E2', '-', '-', '-',  '-', '-', 'G#2', _,
      'F2', '-', '-', '-',  '-', '-', 'C2?', _,          'G2', '-', '-', '-',  '-', '-', 'D2?', _,
      'E2', '-', '-', '-',  '-', '-', 'B1?', _,          'A2', '-', '-', '-',  '-', '-', 'E2?', _,
      // Section B: Deeper emotional swell
      'F2', '-', _, 'C2?',  'F2', '-', 'E2~', 'C2',      'G2', '-', _, 'D2?',  'G2', '-', 'F2', 'D2',
      'E2', '-', _, 'B1?',  'E2', '-', 'G2', 'B2',       'A2', '-', _, 'E2?',  'A2', '-', 'G2', 'E2',
      'D2', '-', _, 'A2?',  'F2', '-', 'D2', 'F2',       'B1', '-', _, 'F2?',  'D2', '-', 'B1', _,
      'E2', '-', _, 'B1?',  'G#2', '-', 'B2', 'E2',      'A2', '-', '-', '-',  'E2?', '-', _, _
    ],
    lead: [
      'E5', '-', '-', 'C5', 'B4', '-', 'A4', '-',        'C5', '-', '-', 'A4', 'F4', '-', _, _,
      'D5', '-', 'F5', '-', 'E5', 'D5', '-', 'C5',       'B4', '-', '-', '-',  '-', _, _, _,
      'A4', '-', 'C5', '-', 'F5', '-', 'E5', 'C5',       'B4', '-', 'D5', '-', 'G5', '-', 'F5', 'D5',
      'E5', '-', 'G5', '-', 'B5', '-', 'G#5', 'E5',      'A5', '-', '-', '-',  'E5', '-', _, _,
      // Section B: Soulful noir saxophone melody
      'A5^', '-', '-', 'G5', 'F5', '-', 'E5', 'C5',      'B5^', '-', '-', 'A5', 'G5', '-', 'D5', _,
      'G5^', '-', '-', 'F#5','E5', '-', 'B4', 'E5',      'C6!', '-', '-', 'B5', 'A5', '-', _, _,
      'F5^', '-', 'A5', 'D6','C6', '-', 'A5', 'F5',      'D5', '-', 'F5', 'A5', 'B5', '-', _, _,
      'G#5!', '-', 'B5', 'E6','D6', '-', 'B5', 'G#5',    'A5', '-', '-', '-',  _, _, _, _
    ],
    chord: [
      ...splitPadBar(CH.Am9, CH.Fmaj9),
      ...splitPadBar(CH.Dm11, CH.E7),
      ...splitPadBar(CH.Fmaj9, CH.G13),
      ...splitPadBar(CH.Em9, CH.Am9),
      ...splitPadBar(CH.Fmaj9, CH.G6),
      ...splitPadBar(CH.Em9, CH.Am9),
      ...splitPadBar(CH.Dm9, CH.Bm7b5),
      ...splitPadBar(CH.E7, CH.Am9)
    ],
    arp: [
      'A4?', _, _, 'E5', _, _, 'C5?', _,         'F4?', _, _, 'C5', _, _, 'A4?', _,
      'D4?', _, _, 'A4', _, _, 'F4?', _,         'E4?', _, _, 'B4', _, _, 'G#4?', _,
      'F4?', _, 'C5', _, 'A4?', _, 'E5', _,      'G4?', _, 'D5', _, 'B4?', _, 'G5', _,
      'E4?', _, 'B4', _, 'G#4?', _, 'E5', _,     'A4?', _, 'E5', _, 'C5?', _, _, _,
      'F4?', _, _, 'C5', _, _, 'G5?', _,         'G4?', _, _, 'D5', _, _, 'B5?', _,
      'E4?', _, _, 'B4', _, _, 'F#5?', _,        'A4?', _, _, 'E5', _, _, 'B5?', _,
      'D4?', _, _, 'A4', _, _, 'E5?', _,         'B3?', _, _, 'F4', _, _, 'A4?', _,
      'E4?', _, 'B4', _, 'G#4?', _, 'E5', _,     'A4?', _, 'E5', _, _, _, _, _
    ],
    counter: [
      ...restBar(4),
      'C5', '-', '-', '-', _, _, _, _,           'D5', '-', '-', '-', _, _, _, _,
      'B4', '-', '-', '-', _, _, _, _,           'E5', '-', '-', '-', _, _, _, _,
      'A4', '-', '-', '-', _, _, _, _,           'F4', '-', '-', '-', _, _, _, _,
      'E5', '-', '-', '-', _, _, _, _,           'E5', '-', '-', '-', _, _, _, _
    ],
    drums:
      'K.......x...k.h.' +
      'K.......x...t.h.' +
      'K.......S...k.h.' +
      'K.......S...T.t.' +
      'K..k....S..sk.h.' +
      'K..k....S..st.h.' +
      'K..k....S..sk.h.' +
      'K.......x...T.t.',
    perc:
      'C...R...g...R...' +
      '....R...g.......' +
      'C...R...g...R...' +
      '....R...P.......' +
      'C...R...g...R...' +
      '....R...P.......' +
      'C...R...g...R...' +
      '....R...........'
  },

  // =========================================================================
  // 17. STAGE CLEAR - "Stage Clear Fanfare" (32 steps / 2 bars, 126 BPM, C Major, non-looping)
  // Explosive Metal Slug big-band horn + electric guitar + flam victory cue!
  // =========================================================================
  stage_clear: {
    bpm: 126,
    loop: false,
    bassStyle: 'funk_bass',
    leadStyle: 'horn_section',
    chordStyle: 'horn_stabs',
    arpStyle: 'bell_sparkle',
    counterStyle: 'talkbox_lead',
    kickStyle: 'acoustic_band',
    swing: 0,
    sidechainDepth: 0.14,
    reverbMix: 0.42,
    delayMix: 0.26,
    sectionFilter: [1.12, 1.30],
    bassVol: 0.29,
    leadVol: 0.165,
    chordVol: 0.082,
    arpVol: 0.062,
    counterVol: 0.10,
    bass: [
      'C3!', _, 'G2', 'C3',   'F2!', _, 'A2', 'F2',    'G2!', _, 'B2', 'G2',    'C3!', _, 'E2', 'G2',
      'Ab2!', '-', 'Ab2', _,  'Bb2!', '-', 'Bb2', _,   'C3!', '-', '-', '-',    '-', '-', '-', '-'
    ],
    lead: [
      'C5!', 'C5\'', 'E5', 'G5','F5!', '-', 'A5', '-', 'G5!', '-', 'B5', '-',   'C6!', '-', 'G5', _,
      'G#5!', '-', 'C6!', '-',  'A#5!', '-', 'D6!', '-','C6!^', '-', '-', '-',  '-', '-', '-', '-'
    ],
    chord: [
      CH.Cmaj9, '-', '-', '-',  CH.Fmaj9, '-', '-', '-', CH.G13, '-', '-', '-', CH.Cmaj9, '-', '-', '-',
      CH.Ab, '-', '-', '-',     CH.Bb, '-', '-', '-',    CH.Cmaj9, '-', '-', '-', '-', '-', '-', '-'
    ],
    arp: [
      'C5', _, 'E5', 'G5',    'F5', _, 'A5', 'C6',     'G5', _, 'B5', 'D6',     'C6', _, 'E6', 'G6',
      'G#5', _, 'C6', 'D#6',  'A#5', _, 'D6', 'F6',    'C6', 'E6', 'G6', 'C7!', '-', '-', _, _
    ],
    counter: [
      'G4', '-', '-', '-',    'A4', '-', '-', '-',     'B4', '-', '-', '-',     'E5', '-', _, _,
      'D#5', '-', '-', '-',   'F5', '-', '-', '-',     'G5!^', '-', '-', '-',   '-', '-', _, _
    ],
    drums:
      'K.h.S.h.K.TTf.h.' +
      'K...K...f.......',
    perc:
      'C.......C...C...' +
      'C...C...C.......'
  },

  // =========================================================================
  // 18. VICTORY ENDING - "Birthday Credits Jam" (256 steps / 16 bars, 124 BPM, C Major)
  // Roxette x NSP x TWRP x Deacon Blue celebratory credits jam!
  // A (1-4): Sunny Rhodes + funk-bass + joyful sax verse
  // A2 (5-8): Expressive 4-vowel TWRP talkbox with juicy scoops (^) & slides (~)!
  // B (9-12): Bright Deacon Blue / Roxette piano-stride & stadium brass chorus with gated80s snare!
  // C (13-16): Celebratory sunlit electric guitar solo bridge + brass cheers!
  // =========================================================================
  victory_ending: {
    bpm: 124,
    loop: true,
    bassStyle: 'funk_bass',
    leadStyle: 'sax_solo',
    chordStyle: 'rhodes_ep',
    arpStyle: 'piano_comp',
    counterStyle: 'horn_section',
    sections: {
      A:  { bassStyle: 'funk_bass', leadStyle: 'sax_solo',     chordStyle: 'rhodes_ep',     arpStyle: 'piano_comp', counterStyle: 'bell',         snareStyle: 'live' },
      A2: { bassStyle: 'funk_bass', leadStyle: 'talkbox_lead', chordStyle: 'rhodes_ep',     arpStyle: 'funk_clav',  counterStyle: 'horn_section', snareStyle: 'live' },
      B:  { bassStyle: 'funk_bass', leadStyle: 'horn_section', chordStyle: 'strings',       arpStyle: 'piano_comp', counterStyle: 'lead_guitar',  snareStyle: 'gated80s' },
      C:  { bassStyle: 'funk_bass', leadStyle: 'lead_guitar',  chordStyle: 'rhythm_guitar', arpStyle: 'piano_comp', counterStyle: 'horn_section', snareStyle: 'gated80s' }
    },
    kickStyle: 'acoustic_band',
    snareStyle: 'live',
    swing: 0.04,
    sidechainDepth: 0.22,
    reverbMix: 0.36,
    delayMix: 0.24,
    sectionFilter: [
      0.94, 1.00, 1.08, 1.14,
      1.10, 1.16, 1.22, 1.26,
      1.18, 1.24, 1.30, 1.28,
      1.18, 1.24, 1.30, 1.26
    ],
    bassVol: 0.29,
    leadVol: 0.15,
    chordVol: 0.076,
    arpVol: 0.052,
    counterVol: 0.090,
    bass: [
      // Section A: Sunny city-pop funk groove
      'C2!', _, 'C3!', 'C2\'', 'E2', 'G2~', 'A2', 'G2',    'G2!', _, 'G3!', 'G2\'', 'D2', 'G2~', 'B2', 'G2',
      'A1!', _, 'A2!', 'A1\'', 'C2', 'E2~', 'G2', 'E2',    'F2!', _, 'F3!', 'F2\'', 'C2', 'F2', 'A2', 'F2',
      'C2!', _, 'C3!', 'C2\'', 'G2', 'C3', 'E2', 'G2',     'F2!', _, 'F3!', 'F2\'', 'A2', 'G2', 'F2', 'E2',
      'G2!', _, 'G3!', 'G2\'', 'D2', 'G2', 'B2', 'D3',     'C2!', _, 'C3!', 'G2',   'E2', 'G2', 'A2', 'B2',
      // Section A2: Lifted funk pocket under 4-vowel TWRP talkbox
      'C2!', 'C2?', 'C3!', 'B2', 'G2', 'E2', 'G2', 'A2',   'E2!', 'E2?', 'E3!', 'D3', 'B2', 'G2', 'E2', 'G2',
      'A1!', 'A1?', 'A2!', 'G2', 'E2', 'C2', 'E2', 'G2',   'F2!', 'F2?', 'F3!', 'E3', 'C3', 'A2', 'F2', 'A2',
      'D2!', 'D2?', 'D3!', 'C3', 'A2', 'F2', 'D2', 'F2',   'G2!', 'G2?', 'G3!', 'F3', 'D3', 'B2', 'G2', 'B2',
      'C2!', 'C2?', 'C3!', 'G2', 'F2!', _, 'A2', 'C3',     'G2!', _, 'G3!', 'F3',   'D3', 'B2v', _, _,
      // Section B: Uplifting Deacon Blue / Roxette sing-along chorus!
      'F2!', _, 'F3!', 'F2\'', 'C2', 'F2', 'A2', 'F2',     'G2!', _, 'G3!', 'G2\'', 'D2', 'G2', 'B2', 'G2',
      'E2!', _, 'E3!', 'E2\'', 'B1', 'E2', 'G2', 'E2',     'A1!', _, 'A2!', 'A1\'', 'E2', 'G2', 'A2', 'G2',
      'D2!', _, 'D3!', 'D2\'', 'A1', 'D2', 'F2', 'A2',     'G2!', _, 'G3!', 'G2\'', 'D2', 'F2', 'G2', 'B2',
      'C2!', _, 'C3!', 'C2\'', 'G2', 'E2', 'C2', 'G2',     'C2!', _, 'G2', 'C3',    'B2', 'A2', 'G2', _,
      // Section C: Celebratory sunlit guitar solo bridge!
      'F2!', 'F2?', 'F3!', 'E3~', 'C3', 'A2', 'F2', 'A2',  'E2!', 'E2?', 'E3!', 'D3~', 'B2', 'G2', 'E2', 'G2',
      'D2!', 'D2?', 'D3!', 'C3~', 'A2', 'F2', 'D2', 'F2',  'C2!', 'C2?', 'C3!', 'B2',  'G2', 'E2', 'G2', 'C3',
      'F2!', 'F2?', 'F3!', 'E3',  'G2!', 'G2?', 'G3!', 'F3','A1!', 'A1?', 'A2!', 'G2', 'E2', 'C2', 'E2', 'A2',
      'D2!', 'F2', 'A2', 'C3',    'G2!', 'B2', 'D3', 'F3', 'C2!', _, 'C3!', 'G2',      'E2', 'G2v', _, _
    ],
    lead: [
      // Section A: Sparkling joyful sax credits melody
      'E5^', '-', 'G5', 'A5~', 'G5', '-', 'E5', 'C5',      'D5!', '-', '-', 'G5',    'B5', '-', _, _,
      'C6^', '-', 'B5', 'A5',  'E5', '-', 'A5', 'G5',      'F5!', '-', '-', 'A5',    'C6', 'A5', _, _,
      'E5!', 'G5', 'C6!', '-', 'B5', 'G5', 'E5', 'C5',     'F5!', 'A5', 'C6!', '-',  'D6', 'C6', 'A5', _,
      'G5!', '-', 'B5', 'D6',  'C6', 'B5', 'G5', 'D5',     'C5!', '-', 'E5', 'G5',   'C6!v', '-', _, _,
      // Section A2: Singing 4-vowel TWRP talkbox with expressive scoops (^) & glides (~)!
      'G5^', '-', 'E5~', 'C5', 'D5^', 'E5', 'G5~', 'C6!',  'B5^', '-', 'G5~', 'E5',  'G5^', 'B5v', _, _,
      'C6^', '-', 'A5~', 'E5', 'G5^', 'A5', 'C6!', _,      'A5^', '-', 'F5~', 'C5',  'A5^', 'C6v', _, _,
      'A5^', '-', 'F5~', 'D5', 'F5^', 'A5', 'C6!', _,      'B5^', '-', 'G5~', 'D5',  'B5^', 'D6v', _, _,
      'E6!^', '-', 'C6~', 'G5','C6^', '-', 'A5~', 'F5',    'D6!v', '-', 'B5', 'G5',  'D5', '-', _, _,
      // Section B: Bright Deacon Blue / Roxette sing-along stadium chorus!
      'A5!', '-', '-', 'C6!',  'D6', '-', 'C6', 'A5',      'B5!', '-', '-', 'D6!',   'E6', '-', 'D6v', _,
      'G5!', '-', '-', 'B5!',  'D6', '-', 'B5', 'G5',      'A5!', '-', '-', 'C6!',   'E6', '-', 'C6v', _,
      'F5!', '-', 'A5', 'C6!', 'D6', '-', 'C6', 'A5',      'B5!', '-', '-', 'D6!',   'G6!', '-', 'E6', 'D6',
      'C6!', '-', 'G5', 'E5',  'G5!', '-', 'C6', 'E6',     'C6!v', '-', '-', '-',    'G5', '-', _, _,
      // Section C: Sunlit joyful electric guitar solo!
      'A5^', '-', 'C6', 'E6~', 'D6', 'C6', 'A5', 'F5',     'G5^', '-', 'B5', 'D6~',  'B5', 'G5', 'E5', _,
      'F5^', '-', 'A5', 'C6~', 'D6', 'C6', 'A5', 'F5',     'E5^', '-', 'G5', 'C6',   'E6!', 'D6', 'C6', 'G5',
      'A5!', '-', 'C6', 'F6',  'D6!', '-', 'B5', 'G5',     'C6!', '-', 'A5', 'E5',   'G5', 'A5', 'C6', _,
      'F5^', 'A5', 'C6', 'D6', 'B5^', 'D6', 'G6!', 'E6',   'C6!v', '-', '-', '-',    _, _, _, _
    ],
    chord: [
      // Section A: Sunny Rhodes EP
      ...splitChordBar(CH.Cmaj9, [0, 2, 6], CH.G13, [8, 10, 14], 1),
      ...splitChordBar(CH.Am11, [0, 2, 6], CH.Fmaj9, [8, 10, 14], 1),
      ...splitChordBar(CH.Cmaj9, [0, 2, 6], CH.Fmaj9, [8, 10, 14], 1),
      ...splitChordBar(CH.G13, [0, 2, 6], CH.Cmaj9, [8, 10, 14], 1),
      // Section A2: Groovy Rhodes comping
      ...splitChordBar(CH.Cmaj9, [0, 3, 6], CH.Em9, [8, 11, 14], 1),
      ...splitChordBar(CH.Am11, [0, 3, 6], CH.Fmaj9, [8, 11, 14], 1),
      ...splitChordBar(CH.Dm11, [0, 3, 6], CH.G13, [8, 11, 14], 1),
      ...quarterChordBar(CH.Cmaj9, CH.Fmaj9, CH.G13, CH.G13, 2),
      // Section B: Warm chorus-shimmer strings!
      ...splitPadBar(CH.Fmaj9, CH.G13),
      ...splitPadBar(CH.Em9, CH.Am11),
      ...splitPadBar(CH.Dm11, CH.G13),
      ...padBar(CH.Cmaj9),
      // Section C: Upbeat rhythm guitar funk-pop!
      ...splitChordBar(CH.Fmaj9, [0, 3, 6], CH.Em9, [8, 11, 14], 1),
      ...splitChordBar(CH.Dm11, [0, 3, 6], CH.Cmaj9, [8, 11, 14], 1),
      ...quarterChordBar(CH.Fmaj9, CH.G13, CH.Am11, CH.Am11, 2),
      ...quarterChordBar(CH.Dm11, CH.G13, CH.Cmaj9, CH.Cmaj9, 2)
    ],
    arp: [
      'C5?', _, 'G5', _, 'E5?', _, 'D6', _,      'G4?', _, 'D5', _, 'B4?', _, 'E5', _,
      'A4?', _, 'E5', _, 'C5?', _, 'G5', _,      'F4?', _, 'C5', _, 'A4?', _, 'E5', _,
      'C5?', _, 'G5', _, 'E5?', _, 'D6', _,      'F4?', _, 'C5', _, 'A4?', _, 'G5', _,
      'G4?', _, 'D5', _, 'B4?', _, 'E5', _,      'C5', _, 'G5', _, 'E5', _, 'D6', _,
      // A2: Funky Clavinet space-funk
      'C5\'', _, 'B5?', _, 'G5\'', _, 'D5?', _,  'E4\'', _, 'D5?', _, 'B4\'', _, 'F#5?', _,
      'A4\'', _, 'G5?', _, 'E5\'', _, 'D5?', _,  'F4\'', _, 'E5?', _, 'C5\'', _, 'G5?', _,
      'D4\'', _, 'C5?', _, 'A4\'', _, 'G5?', _,  'G4\'', _, 'F5?', _, 'D5\'', _, 'E5?', _,
      'C5\'', _, 'G5?', _, 'F4\'', _, 'E5?', _,  'G4\'', _, 'B4', 'D5', 'F5!', _, _, _,
      // B: Bright Deacon Blue / Roxette bouncing piano-stride comp!
      'F4', _, 'A4', _, 'C5', _, 'E5', _,        'G4', _, 'B4', _, 'D5', _, 'E5', _,
      'E4', _, 'G4', _, 'B4', _, 'D5', _,        'A4', _, 'C5', _, 'E5', _, 'G5', _,
      'D4', _, 'F4', _, 'A4', _, 'C5', _,        'G4', _, 'B4', _, 'D5', _, 'F5', _,
      'C5', _, 'E5', _, 'G5', _, 'B5', _,        'C5', _, 'G5', _, 'E5', _, 'C6', _,
      // C: Piano comp under sunny guitar solo
      'F4?', _, _, 'E5', _, _, 'G4?', _,         'E4?', _, _, 'D5', _, _, 'B4?', _,
      'D4?', _, _, 'C5', _, _, 'G4?', _,         'C5?', _, _, 'B5', _, _, 'D5?', _,
      'F4?', _, _, 'E5', 'G4?', _, _, 'F5',      'A4?', _, _, 'G5', _, _, 'D5?', _,
      'D4?', _, 'C5', _, 'G4?', _, 'F5', _,      'C5', _, 'E5', 'G5', _, _, _, _
    ],
    counter: [
      ...restBar(4),
      // A2: Crisp horn cheers answering talkbox
      _, _, _, _, _, _, _, _,                    _, _, _, _, _, _, 'G5', 'B5',
      _, _, _, _, _, _, _, _,                    _, _, _, _, _, _, 'A5', 'C6',
      _, _, _, _, _, _, _, _,                    _, _, _, _, _, _, 'B5', 'D6',
      _, _, _, _, _, _, _, _,                    _, _, _, _, _, _, 'G5', 'B5',
      // B: Warm singing Roxette stadium guitar countermelody!
      'F5', '-', '-', '-', 'A5', '-', _, _,      'G5', '-', '-', '-', 'B5', '-', _, _,
      'E5', '-', '-', '-', 'G5', '-', _, _,      'E5', '-', '-', '-', 'A5', '-', _, _,
      'A5', '-', 'F5', '-', 'D5', '-', _, _,     'G5', '-', 'B5', '-', 'D6', '-', _, _,
      'E5', '-', 'G5', '-', 'C6', '-', _, _,     'G5', '-', '-', '-', _, _, _, _,
      // C: Celebratory horn section cheers!
      _, _, _, _, _, _, 'E5\'', 'A5!',           _, _, _, _, _, _, 'D5\'', 'G5!',
      _, _, _, _, _, _, 'C5\'', 'F5!',           _, _, _, _, _, _, 'G5\'', 'C6!',
      'A5!', '-', _, _, 'B5!', '-', _, _,        'C6!', '-', 'A5', _, _, _, _, _,
      'A5!', '-', 'C6', _, 'B5!', '-', 'D6', _,  'E6!v', '-', _, _, _, _, _, _
    ],
    drums:
      // A: Swung city-pop rimshots -> live snare
      'K...x.s.K...x...' +
      'K...x.s.K...x...' +
      'K...S.s.K...S.s.' +
      'K...S.s.K.K.fTtS' +
      // A2: Lifted funk-pop
      'K..hS.s.K.K.S.s.' +
      'K..hS.s.K.K.S.Tt' +
      'K..hS.s.K.K.S.s.' +
      'K..hS.s.K.KKfTSS' +
      // B: Bright Deacon Blue / Roxette gated80s stadium chorus!
      'K...S.s.K.K.S.s.' +
      'K...S.s.K.K.S...' +
      'K...S.s.K.K.S.s.' +
      'K...S.s.K.K.fTTS' +
      // C: Joyful solo jam!
      'K..hS.s.K.K.S.s.' +
      'K..hS.s.K.K.STtS' +
      'K..hS.s.K.K.S.s.' +
      'K..KS.s.f.TTt...',
    perc:
      'C.H.g.H.g.H.g.H.' +
      '..H.g.H.g.H.g.H.' +
      'C.H.P.H.g.H.P.H.' +
      '..H.P.H.g.H.P...' +
      'C.H.P.H.g.H.P.H.' +
      '..H.P.H.g.H.P...' +
      'C.H.P.H.g.H.P.H.' +
      '..H.P.H.g.H.m...' +
      'C.w.P.w.R.w.P.w.' +
      '..w.P.w.R.w.P.H.' +
      'C.w.P.w.R.w.P.w.' +
      '..w.P.w.R.w.P...' +
      'C.R.g.R.b.R.g.R.' +
      '..R.g.R.b.R.m...' +
      'C.R.g.R.b.R.g.R.' +
      'C.g.m.g.C.......'
  },

  // =========================================================================
  // 19. GAME OVER - "Game Over" (32 steps / 2 bars, 90 BPM, C Minor, non-looping)
  // Soulful noir Rhodes + strings + muted horn lament (Cm9 -> Eb/Bb -> Ab -> G7 -> Cm9)!
  // =========================================================================
  game_over: {
    bpm: 90,
    loop: false,
    bassStyle: 'sub_reese',
    leadStyle: 'horn_section',
    chordStyle: 'rhodes_ep',
    counterStyle: 'clean_guitar',
    kickStyle: 'soft',
    swing: 0,
    sidechainDepth: 0.08,
    reverbMix: 0.58,
    delayMix: 0.28,
    sectionFilter: [0.88, 0.74],
    bassVol: 0.25,
    leadVol: 0.138,
    chordVol: 0.082,
    counterVol: 0.075,
    bass: [
      'C3', '-', 'B2', '-',   'A#2', '-', 'A2', '-',   'G#2', '-', 'G2', '-',   'F2', '-', 'G2', '-',
      'G#2', '-', '-', '-',   'G2', '-', '-', '-',     'C2', '-', '-', '-',     '-', '-', '-', '-'
    ],
    lead: [
      'G4^', '-', 'F#4', '-', 'F4', '-', 'E4', '-',    'D#4', '-', 'D4', '-',   'C4', '-', 'D4', '-',
      'D#4', '-', 'C4', '-',  'B3', '-', 'D4', '-',    'C4v', '-', '-', '-',    '-', '-', '-', '-'
    ],
    chord: [
      ...quarterChordBar(CH.Cm9, CH.EbBb, CH.Ab, CH.G7, 3),
      CH.Ab, '-', '-', '-',   CH.G7, '-', '-', '-',    CH.Cm9, '-', '-', '-',   '-', '-', '-', '-'
    ],
    counter: [
      'D#4', '-', '-', '-',   'D4', '-', '-', '-',     'C4', '-', '-', '-',     'B3', '-', '-', '-',
      'C4', '-', '-', '-',    'B3', '-', '-', '-',     'G3', '-', '-', '-',     '-', '-', '-', '-'
    ],
    drums:
      'x...x...T...t...' +
      'K...T...K.......',
    perc:
      '........C.......' +
      '........C.......'
  },

  // =========================================================================
  // 20. SPIRE ASCENT (NEW!) - "Spire Overdrive Ascent" (256 steps / 16 bars, 156 BPM, F#m -> A Maj)
  // W3-R: RETCON SPIRE ASCENT Vertical Shooter-Racer (The Prodigy x Roxette x Metal Slug)
  // A (1-4): Ignition Breakbeat - diode 303 acid + snarling punk guitar + UK big-beat!
  // A2 (5-8): Vertical Climb Lift - driving picked rock bass + Metal Slug horns + chorus guitar arp!
  // B (9-12): Cloud-Piercing A-MAJOR Shmup Anthem - unforgettable 2-bar Roxette x Metal Slug hook!
  // C (13-16): High-Altitude 2-bar kick-out 303 tension build -> spaced orch_hit + sky-shred climax!
  // =========================================================================
  spire_ascent: {
    bpm: 156,
    loop: true,
    bassStyle: 'acid',
    leadStyle: 'lead_guitar',
    chordStyle: 'rhythm_guitar',
    arpStyle: 'acid_seq',
    counterStyle: 'horn_section',
    sections: {
      A:  { bassStyle: 'acid',             leadStyle: 'lead_guitar',  chordStyle: 'rhythm_guitar', arpStyle: 'acid_seq',         counterStyle: 'horn_section', snareStyle: 'breakbeat' },
      A2: { bassStyle: 'picked_rock_bass', leadStyle: 'horn_section', chordStyle: 'rhythm_guitar', arpStyle: 'clean_guitar_arp', counterStyle: 'lead_guitar',  snareStyle: 'gated80s' },
      B:  { bassStyle: 'picked_rock_bass', leadStyle: 'horn_section', chordStyle: 'rhythm_guitar', arpStyle: 'brass_riff',       counterStyle: 'supersaw',     snareStyle: 'gated80s' },
      C:  { bassStyle: 'acid',             leadStyle: 'lead_guitar',  chordStyle: 'orch_hit',      arpStyle: 'acid_seq',         counterStyle: 'horn_section', snareStyle: 'breakbeat' }
    },
    kickStyle: 'rock',
    snareStyle: 'breakbeat',
    swing: 0,
    sidechainDepth: 0.34,
    reverbMix: 0.30,
    delayMix: 0.24,
    sectionFilter: [
      0.96, 1.04, 1.12, 1.18,
      1.14, 1.20, 1.26, 1.32,
      1.24, 1.30, 1.36, 1.42,
      0.72, 0.98, 1.32, 1.46
    ],
    bassVol: 0.30,
    leadVol: 0.155,
    chordVol: 0.074,
    arpVol: 0.050,
    counterVol: 0.092,
    bass: [
      // Section A: Ignition Breakbeat - screaming diode 303 acid slides (F#m -> D/E -> F#m/A -> D/C#)
      'F#2!', 'F#2?', 'F#3!~', 'A2',   'E2~', 'F#2', 'A2', _,        'F#2!', _, 'E3!~', 'C#3',   'A2', 'G#2', 'F#2', _,
      'D2!', 'D2?', 'D3!~', 'F#2',     'A2~', 'D2', 'F#2', _,        'E2!', 'E2?', 'E3!~', 'G#2','B2~', 'E2', 'G#2', _,
      'F#2!', 'F#2?', 'F#3!~', 'A2',   'C#3~', 'F#2', 'A2', _,       'A2!', 'A2?', 'A3!~', 'E2', 'C#3~', 'A2', 'G#2', _,
      'D2!', 'D2?', 'D3!~', 'A2',      'F#2~', 'D2', 'F#2', _,       'C#2!', 'C#2?', 'C#3!~', 'G#2','B2!', 'G#2', 'F2', _,
      // Section A2: Vertical Climb Lift - driving 8th picked rock bass (D -> E -> F#m -> C# | D -> E -> F#m -> E)
      'D2!', 'D2\'', 'D3!', 'A2',      'D2', 'F#2', 'A2', 'D3',      'E2!', 'E2\'', 'E3!', 'B2', 'E2', 'G#2', 'B2', 'E3',
      'F#2!', 'F#2\'', 'F#3!', 'C#3',  'F#2', 'A2', 'C#3', 'E3',     'C#2!', 'C#2\'', 'C#3!', 'G#2','C#2', 'F2', 'G#2', 'C#3',
      'D2!', 'D2\'', 'D3!', 'A2',      'F#2', 'A2', 'D3', 'A2',      'E2!', 'E2\'', 'E3!', 'B2', 'G#2', 'B2', 'E3', 'B2',
      'F#2!', 'F#2\'', 'C#3!', 'A2',   'F#2', 'A2', 'C#3', 'F#2',    'E2!', 'E2\'', 'B2!', 'G#2','E2', 'G#2', 'B2', _,
      // Section B: Cloud-Piercing A-MAJOR Shmup Anthem! (A -> E -> F#m -> D | A -> E -> D -> E)
      'A1!', 'A1\'', 'E2', 'A2!',      'A1', 'E2', 'A2', 'E2',       'E2!', 'E2\'', 'B2', 'E3!', 'E2', 'G#2', 'B2', 'E2',
      'F#2!', 'F#2\'', 'C#3', 'F#2!',  'F#2', 'A2', 'C#3', 'A2',     'D2!', 'D2\'', 'A2', 'D3!', 'D2', 'F#2', 'A2', 'D2',
      'A1!', 'A1\'', 'E2', 'A2!',      'C#2', 'E2', 'A2', 'E2',      'E2!', 'E2\'', 'B2', 'E3!', 'G#2', 'B2', 'E3', 'B2',
      'D2!', 'D2\'', 'A2', 'D3!',      'F#2', 'A2', 'D3', 'A2',      'E2!', 'E2\'', 'B2', 'E3!', 'D3', 'B2', 'G#2', _,
      // Section C: Bars 13-14 kick-out rising 303 tension build -> Bars 15-16 nitro sky-shred!
      'F#2!', '-', 'F#3!~', '-',       'F#2?', _, 'A2!~', '-',       'D2!', '-', 'D3!~', '-',    'D2?', _, 'F#2!~', '-',
      'B1!', '-', 'B2!~', '-',         'B1?', _, 'D2!~', '-',        'C#2!', _, 'C#3!~', _,      'G#2!', 'B2', 'C#3', 'E3',
      'F#2!', 'F#2?', 'F#3!~', 'A2',   'C#3!', 'F#2?', 'E3!~', 'C#3','D2!', 'D2?', 'D3!~', 'F#2','A2!', 'D3', 'C#3', 'A2',
      'E2!', 'E2?', 'E3!~', 'G#2',     'B2!', 'E3~', 'D3', 'B2',     'C#2!', _, 'C#3!', _,       'G#2', 'F2v', _, _
    ],
    lead: [
      // Section A: Snarling Prodigy staccato punk guitar riff!
      'F#5\'', 'F#5\'', 'A5!', 'G#5',  'F#5', 'E5\'', 'F#5!~', _,    'A5!', 'G#5\'', 'F#5\'', _, 'E5', 'C#5', _, _,
      'D5\'', 'D5\'', 'F#5!', 'A5',    'F#5', 'D5\'', 'A4', _,       'E5!', 'G#5\'', 'B5!', _,   'G#5', 'E5', _, _,
      'F#5\'', 'F#5\'', 'A5!', 'C#6~', 'B5', 'A5', 'F#5', _,         'A5!', 'C#6\'', 'E6!', _,   'C#6', 'A5', _, _,
      'D6!', '-', 'A5', 'F#5',         'D5', 'F#5', 'A5', _,         'C#6!', '-', 'G#5', 'B5',   'G#5!v', '-', _, _,
      // Section A2: Soaring Metal Slug vertical climb horn theme!
      'F#5!', '-', 'A5', 'D6!',        '-', 'A5', 'F#5', 'D5',       'G#5!', '-', 'B5', 'E6!',   '-', 'B5', 'G#5v', _,
      'A5!', '-', 'C#6', 'F#6!',       '-', 'E6', 'C#6', 'A5',       'G#5!', '-', 'C#6', 'B5',   'G#5v', '-', _, _,
      'A5!', '-', 'F#5', 'D5',         'F#5', 'A5', 'D6!', _,        'B5!', '-', 'G#5', 'E5',    'G#5', 'B5', 'E6!', _,
      'C#6!', '-', 'A5', 'F#5',        'A5', 'C#6', 'F#6!', _,       'E6!', '-', 'B5', 'G#5',    'E5!v', '-', _, _,
      // Section B: Cloud-Piercing A-MAJOR Roxette x Metal Slug 2-bar earworm chorus!
      'A5!', '-', '-', 'E6!',          'C#6', '-', 'B5', 'A5',       'B5!', '-', '-', 'E6!',     'B5', 'G#5v', _, _,
      'A5!', '-', '-', 'C#6!',         'A5', '-', 'F#5', _,          'D6!', '-', '-', 'A5!',     'F#5', 'A5v', _, _,
      'A5!', '-', '-', 'E6!',          'F#6', 'E6', 'C#6', 'A5',     'B5!', '-', '-', 'G#5!',    'E5', 'B5v', _, _,
      'F#5!', '-', 'A5', 'D6!',        '-', 'A5', 'F#5', _,          'G#5!', '-', 'B5', 'E6!',   'B5!v', '-', _, _,
      // Section C: Bars 13-14 rising sky tension -> Bars 15-16 blazing guitar sky-shred!
      'C#5', '-', '-', '-',            'F#5', '-', 'A5', '-',        'D5', '-', '-', '-',        'A5', '-', 'F#5', '-',
      'B4', '-', 'D5', '-',            'F#5', '-', 'B5', '-',        'G#5!', '-', 'B5', 'C#6',   'E6!^', '-', _, _,
      'F#6!', 'E6', 'C#6', 'A5^',      'B5', 'C#6', 'F#6!', 'E6',    'D6!', 'C#6', 'A5', 'F#5^', 'A5', 'D6', 'F#6', _,
      'E6!', 'D6', 'B5', 'G#5^',       'B5', 'E6', 'G#6!', 'E6',     'C#6!v', '-', '-', '-',     _, _, _, _
    ],
    chord: [
      // Section A: Heavy muted rhythm guitar chugs
      ...stabBar(CH.Fsm5, [0, 3, 6, 10, 14], 0),
      ...splitChordBar(CH.D5, [0, 3, 6], CH.Em5, [8, 11, 14], 0),
      ...splitChordBar(CH.Fsm5, [0, 3, 6], CH.A5, [8, 11, 14], 0),
      ...splitChordBar(CH.D5, [0, 3, 6], CH.Cs5, [8, 11, 14], 0),
      // Section A2: Driving rock power chords
      ...splitChordBar(CH.D5, [0, 3, 6], CH.Em5, [8, 11, 14], 1),
      ...splitChordBar(CH.Fsm5, [0, 3, 6], CH.Cs5, [8, 11, 14], 1),
      ...splitChordBar(CH.D5, [0, 3, 6], CH.Em5, [8, 11, 14], 1),
      ...splitChordBar(CH.Fsm5, [0, 3, 6], CH.E, [8, 10, 12, 14], 1),
      // Section B: Radiant A-Major Roxette arena power strums!
      ...splitChordBar(CH.A, [0, 3, 6], CH.E, [8, 11, 14], 1),
      ...splitChordBar(CH.Fsm, [0, 3, 6], CH.D, [8, 11, 14], 1),
      ...splitChordBar(CH.A, [0, 3, 6], CH.E, [8, 11, 14], 1),
      ...splitChordBar(CH.D, [0, 3, 6], CH.E, [8, 10, 12, 14], 1),
      // Section C: Silent during kick-out buildup -> explosive spaced orch_hit on Bar 15-16 drop!
      ...restBar(2),
      ...splitChordBar(CH.Fsm5, [0], CH.D5, [8], 1),
      ...splitChordBar(CH.Em5, [0], CH.Cs5, [14], 1)
    ],
    arp: [
      // Section A: Diode-screaming TB-303 acid_seq!
      'F#4?', _, 'C#5!', _, 'A4?', _, 'F#5!', _,     'F#4?', _, 'E5!', _, 'C#5', _, _, _,
      'D4?', _, 'A4!', _, 'F#4?', _, 'D5!', _,       'E4?', _, 'B4!', _, 'G#4', _, 'E5!', _,
      'F#4?', _, 'A4!', _, 'C#5?', _, 'F#5!', _,     'A4?', _, 'E5!', _, 'C#5', _, 'A5!', _,
      'D4?', _, 'A4!', _, 'F#4?', _, 'D5!', _,       'C#4?', _, 'G#4!', _, 'C#5', _, 'E5!', _,
      // Section A2: Shimmering stereo-chorus clean_guitar_arp climb!
      'D5', _, _, 'A5', _, _, 'F#5', _,              'E5', _, _, 'B5', _, _, 'G#5', _,
      'F#5', _, _, 'C#6', _, _, 'A5', _,             'C#5', _, _, 'G#5', _, _, 'C#6', _,
      'D5', _, _, 'A5', _, _, 'F#5', _,              'E5', _, _, 'B5', _, _, 'G#5', _,
      'F#5', _, _, 'C#6', _, _, 'A5', _,             'E5', _, 'G#5', _, 'B5', _, _, _,
      // Section B: Metal Slug brass_riff shmup punches!
      'A4\'', _, _, 'E5\'', _, _, 'C#5\'', _,        'E4\'', _, _, 'B4\'', _, _, 'G#4\'', _,
      'F#4\'', _, _, 'C#5\'', _, _, 'A4\'', _,       'D4\'', _, _, 'A4\'', _, _, 'F#4\'', _,
      'A4\'', _, _, 'E5\'', _, _, 'C#5\'', _,        'E4\'', _, _, 'B4\'', _, _, 'G#4\'', _,
      'D4\'', _, _, 'A4\'', _, _, 'F#4\'', _,        'E4\'', _, 'G#4', 'B4', 'E5!', _, _, _,
      // Section C: Rising 303 tension arp -> full climax!
      'F#4?', _, 'C#5', _, 'A4!', _, 'F#5', _,       'D4?', _, 'A4', _, 'F#4!', _, 'D5', _,
      'B3?', _, 'F#4', _, 'D4!', _, 'B4', _,         'C#4', _, 'G#4', 'B4', 'C#5', 'E5', 'G#5!', _,
      'F#4', _, 'C#5!', _, 'A4', _, 'F#5', _,        'D4', _, 'A4!', _, 'F#4', _, 'D5', _,
      'E4', _, 'B4!', _, 'G#4', _, 'E5', _,          'C#5', _, 'G#5', 'C#6!', _, _, _, _
    ],
    counter: [
      ...restBar(4),
      // Section A2: Crunchy guitar fills answering horns
      _, _, _, _, _, _, 'F#5^', 'A5!',               _, _, _, _, _, _, 'G#5^', 'B5!',
      _, _, _, _, _, _, 'A5^', 'C#6!',               _, _, _, _, _, _, 'G#5^', 'C#6!',
      'D5!', '-', 'F#5', _, _, _, _, _,              'E5!', '-', 'G#5', _, _, _, _, _,
      'F#5!', '-', 'A5', _, _, _, _, _,              'G#5!', '-', 'B5', _, _, _, _, _,
      // Section B: Soaring supersaw A-Major shmup harmony!
      'E5', '-', '-', '-', 'A5', '-', _, _,          'G#5', '-', '-', '-', 'E5', '-', _, _,
      'F#5', '-', '-', '-', 'C#5', '-', _, _,        'F#5', '-', '-', '-', 'A5', '-', _, _,
      'E5', '-', '-', '-', 'C#6', '-', _, _,         'G#5', '-', '-', '-', 'B5', '-', _, _,
      'A5', '-', 'F#5', '-', 'D5', '-', _, _,        'B5', '-', 'G#5', '-', 'E5', '-', _, _,
      // Section C: Big-band horn blasts ignite on Bar 15 drop!
      ...restBar(2),
      'A5!', '-', 'C#6', _, _, _, _, _,              'A5!', '-', 'D6', _, _, _, _, _,
      'B5!', '-', 'E6', _, _, _, _, _,               'G#5!v', '-', _, _, _, _, _, _
    ],
    drums:
      // A: Prodigy UK big-beat breakbeat ignition!
      'K.s.S.K.k.K.S.s.' +
      'K.s.S.K.k.K.STtS' +
      'K.s.S.K.k.K.S.s.' +
      'K.K.S.K.k.K.fSSS' +
      // A2: Driving Roxette gated80s climb
      'K..KS.s.K.K.S.s.' +
      'K..KS.s.K.KKSTtS' +
      'K..KS.s.K.K.S.s.' +
      'K.K.S.s.K.KKfTSS' +
      // B: Cloud-piercing A-Major shmup anthem!
      'KK..S.s.K.K.S.s.' +
      'KK..S.s.K.KKSTtS' +
      'KK..S.s.K.K.S.s.' +
      'KK..S.s.K.KKfTSS' +
      // C: 2-bar kick-out tension build + snare roll -> full double-kick breakbeat shred!
      '....x.......x...' +
      's...s...s.s.SSSS' +
      'KK.KS.K.k.K.S.s.' +
      'KK.KS.K.f.TTtS..',
    perc:
      'C.H.P.H.b.H.P.H.' +
      '..H.P.H.b.H.P...' +
      'C.H.P.H.b.H.P.H.' +
      '..H.P.H.b.H.m...' +
      'C.w.P.w.R.w.P.w.' +
      '..w.P.w.R.w.P...' +
      'C.w.P.w.R.w.P.w.' +
      '..w.P.w.R.w.m...' +
      'C.w.P.w.b.w.P.w.' +
      'C.w.P.w.b.w.P...' +
      'C.w.P.w.b.w.P.w.' +
      'C.w.P.w.C.m.P...' +
      'C...R.......R...' +
      '....R.......P...' +
      'C.w.P.w.b.w.P.w.' +
      'C.m.b.m.C.......'
  },

  // =========================================================================
  // 21. COLOSSUS ARENA (NEW!) - "Titan of the Rift" (256 steps / 16 bars, 136 BPM, D Minor / Phrygian)
  // RoamingBossScene Giant Boss Showdown (Poets of the Fall (Old Gods of Asgard) x Metal Slug x NSP)
  // A (1-4): Awakening the Giant - crushing drop-D bass + dark octave guitar + eerie chorus arp + war toms!
  // A2 (5-8): Metal Slug Armored Counterattack - heroic horn section + swirling Hammond organ + brass riff!
  // B (9-12): Colossal Orchestral-Metal Chorus - soaring horns + choir pad + twin guitar harmony!
  // C (13-16): Half-time colossus stomp (K...T...S...t...) + Hammond roar -> double-kick twin-guitar finale!
  // =========================================================================
  colossus_arena: {
    bpm: 136,
    loop: true,
    bassStyle: 'picked_rock_bass',
    leadStyle: 'lead_guitar',
    chordStyle: 'rhythm_guitar',
    arpStyle: 'clean_guitar_arp',
    counterStyle: 'horn_section',
    sections: {
      A:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'rhythm_guitar', arpStyle: 'clean_guitar_arp', counterStyle: 'horn_section', snareStyle: 'live' },
      A2: { bassStyle: 'picked_rock_bass', leadStyle: 'horn_section', chordStyle: 'hammond_organ', arpStyle: 'brass_riff',       counterStyle: 'lead_guitar',  snareStyle: 'live' },
      B:  { bassStyle: 'picked_rock_bass', leadStyle: 'horn_section', chordStyle: 'choir_pad',     arpStyle: 'clean_guitar_arp', counterStyle: 'lead_guitar',  snareStyle: 'live' },
      C:  { bassStyle: 'picked_rock_bass', leadStyle: 'lead_guitar',  chordStyle: 'hammond_organ', arpStyle: 'brass_riff',       counterStyle: 'horn_section', snareStyle: 'live' }
    },
    kickStyle: 'rock',
    snareStyle: 'live',
    swing: 0,
    sidechainDepth: 0.24,
    reverbMix: 0.42,
    delayMix: 0.24,
    sectionFilter: [
      0.94, 1.02, 1.10, 1.16,
      1.14, 1.20, 1.25, 1.30,
      1.22, 1.28, 1.34, 1.38,
      1.16, 1.26, 1.36, 1.44
    ],
    bassVol: 0.30,
    leadVol: 0.155,
    chordVol: 0.080,
    arpVol: 0.052,
    counterVol: 0.095,
    bass: [
      // Section A: Crushing drop-D Old Gods of Asgard colossal stomp (Dm -> Eb -> Bb -> A -> Dm -> C -> Bb -> A)
      'D2!', 'D2\'', 'F2', 'G2~',    'G#2!', 'G2', 'F2', 'D2',       'D#2!', 'D#2\'', 'A#2', 'D#2','G2', 'A#2', 'G2', 'D#2',
      'Bb1!', 'Bb1\'', 'F2', 'Bb2',  'Bb1', 'F2', 'D2', 'Bb1',       'A1!', 'A1\'', 'E2', 'A2',    'A1', 'E2', 'G2', 'E2',
      'D2!', 'D2\'', 'F2', 'G2~',    'A2!', 'G2', 'F2', 'D2',        'C2!', 'C2\'', 'G2', 'C3',    'C2', 'G2', 'E2', 'C2',
      'Bb1!', 'Bb1\'', 'F2', 'Bb2',  'D2', 'F2', 'Bb2', 'F2',        'A1!', 'A1\'', 'E2', 'A2',    'C#3!', 'A2', 'G2', _,
      // Section A2: Metal Slug Armored Counterattack (Dm -> Bb -> Gm -> A7 -> Dm -> C -> Bb -> A7)
      'D2!', 'D2\'', 'D3!', 'C3',    'A2', 'G2', 'F2', 'D2',         'Bb1!', 'Bb1\'', 'Bb2!', 'A2','F2', 'D2', 'F2', 'Bb2',
      'G1!', 'G1\'', 'G2!', 'F2',    'D2', 'A#1', 'G1', 'D2',        'A1!', 'A1\'', 'A2!', 'G2',   'E2', 'C#2', 'E2', 'A2',
      'D2!', 'D2\'', 'D3!', 'C3',    'A2', 'F2', 'G2', 'A2',         'C2!', 'C2\'', 'C3!', 'A#2',  'G2', 'E2', 'G2', 'C3',
      'Bb1!', 'Bb1\'', 'F2', 'Bb2',  'A2', 'F2', 'D2', 'F2',         'A1!', _, 'A2!', 'C#3',       'E3!', 'C#3', 'A2v', _,
      // Section B: Colossal Orchestral-Metal Chorus (Bb -> C -> Dm -> F -> Gm -> Dm -> Bb -> A7)
      'Bb1!', 'Bb1\'', 'F2', 'Bb2',  'Bb1', 'F2', 'Bb2', 'F2',       'C2!', 'C2\'', 'G2', 'C3',    'C2', 'G2', 'C3', 'G2',
      'D2!', 'D2\'', 'A2', 'D3',     'D2', 'A2', 'D3', 'A2',         'F2!', 'F2\'', 'C3', 'F2',    'F2', 'A2', 'C3', 'A2',
      'G1!', 'G1\'', 'D2', 'G2',     'G1', 'A#1', 'D2', 'G2',        'D2!', 'D2\'', 'A2', 'D3',    'C3', 'A2', 'F2', 'D2',
      'Bb1!', 'Bb1\'', 'F2', 'Bb2',  'D2', 'F2', 'A2', 'F2',         'A1!', 'A1\'', 'E2', 'A2',    'C#3!', 'A2', 'G2', _,
      // Section C: Bars 13-14 crushing half-time colossus stomp -> Bars 15-16 twin-guitar double-kick finale!
      'D2!', '-', '-', 'A2',         'D2!', '-', _, _,               'D#2!', '-', '-', 'A#2',      'D#2!', '-', _, _,
      'Bb1!', '-', '-', 'F2',        'Bb1!', '-', _, _,              'A1!', '-', 'E2', 'A2',       'C#3!', 'A2', 'G2', 'E2',
      'D2!', 'D2\'', 'A2', 'D3',     'C2!', 'C2\'', 'G2', 'C3',      'Bb1!', 'Bb1\'', 'F2', 'Bb2', 'G1!', 'G1\'', 'D2', 'G2',
      'Bb1!', 'D2', 'F2', 'Bb2',     'G1!', 'A#1', 'D2', 'G2',       'A1!', _, 'A2!', _,           'E2', 'C#2v', _, _
    ],
    lead: [
      // Section A: Dark Old Gods of Asgard heavy octave-riff lead guitar!
      'D5!', '-', 'F5', 'G5~',       'G#5!', 'G5', 'F5', 'D5',       'D#5!', '-', 'G5', 'A#5',     'G5', '-', 'D#5', _,
      'F5!', '-', 'D5', 'A#4',       'D5', 'F5', 'A#5!', _,          'E5!', '-', 'A5', 'G5',       'E5', 'C#5', _, _,
      'D5!', '-', 'F5', 'G5~',       'A5!', 'G5', 'F5', 'D5',        'E5!', '-', 'G5', 'C6',       'G5', 'E5', _, _,
      'F5!', '-', 'D5', 'A#4',       'F5', 'A5', 'D6!', _,           'E5!', '-', 'A5', 'C#6',      'A5!v', '-', _, _,
      // Section A2: Heroic Metal Slug Armored Counterattack brass theme!
      'D5!', '-', 'F5', 'A5!',       '-', 'G5', 'F5', 'D5',          'F5!', '-', 'A#5', 'D6!',     '-', 'A#5', 'F5v', _,
      'G5!', '-', 'A#5', 'D6!',      '-', 'A#5', 'G5', 'D5',         'E5!', '-', 'A5', 'C#6!',     '-', 'A5', 'E5v', _,
      'D6!', '-', 'A5', 'F5',        'A5', 'C6', 'D6!', _,           'C6!', '-', 'G5', 'E5',       'G5', 'A#5', 'C6!', _,
      'D6!', '-', 'A#5', 'F5',       'D5', 'F5', 'A#5!', _,          'A5!', '-', 'G5', 'E5',       'C#5', 'A4', 'A5v', _,
      // Section B: Colossal Old Gods of Asgard x NSP Orchestral-Metal Chorus!
      'F5!', '-', '-', 'A5!',        'D6!', '-', 'C6', 'A5',         'G5!', '-', '-', 'C6!',       'E6!v', '-', _, _,
      'A5!', '-', '-', 'D6!',        'F6!', '-', 'E6', 'D6',         'C6!', '-', '-', 'A5!',       'F5', 'A5v', _, _,
      'A#5!', '-', '-', 'D6!',       'A#5', '-', 'G5', 'D5',         'A5!', '-', '-', 'F5!',       'D5', 'F5', 'A5', _,
      'D6!', '-', 'A#5', 'F5',       'A#5!', '-', 'D6', _,           'E6!', '-', 'C#6', 'A5',      'A5!v', '-', _, _,
      // Section C: Bars 13-14 crushing titan impacts -> Bars 15-16 blazing shred duel!
      'D6!', '-', '-', 'A5',         'F5!v', '-', _, _,              'D#6!', '-', '-', 'A#5',      'G5!v', '-', _, _,
      'F5!', '-', 'A#5', 'D6!',      '-', 'A#5', 'F5', _,            'E5^', 'A5', 'C#6', 'E6!',    '-', 'C#6', 'A5', _,
      'D6!^', 'C6', 'A5', 'F5',      'E6!', 'C6', 'G5', 'E5',        'F6!', 'D6', 'A#5', 'F5',     'D6!', 'A#5', 'G5', 'D5',
      'F6!', 'D6', 'A#5', 'F5',      'G6!^', 'D6', 'A#5', 'G5',      'E6!v', '-', '-', '-',        _, _, _, _
    ],
    chord: [
      // Section A: Heavy drop-D rhythm guitar power chords
      ...splitChordBar(CH.Dm5, [0, 3, 6], CH.Eb5, [8, 11, 14], 1),
      ...splitChordBar(CH.Bb5, [0, 3, 6], CH.A5, [8, 11, 14], 1),
      ...splitChordBar(CH.Dm5, [0, 3, 6], CH.C5, [8, 11, 14], 1),
      ...splitChordBar(CH.Bb5, [0, 3, 6], CH.A5, [8, 10, 12, 14], 1),
      // Section A2: Swirling Hammond B3 battle organ!
      ...splitPadBar(CH.Dm, CH.Bb),
      ...splitPadBar(CH.Gm, CH.A7),
      ...splitPadBar(CH.Dm, CH.C),
      ...splitPadBar(CH.Bb, CH.A7),
      // Section B: Massive haunting orchestral choir pads!
      ...splitPadBar(CH.Bb, CH.C),
      ...splitPadBar(CH.Dm, CH.F),
      ...splitPadBar(CH.Gm, CH.Dm),
      ...splitPadBar(CH.Bb, CH.A7),
      // Section C: Roaring Hammond B3 titan sustain -> shredding finale!
      ...splitPadBar(CH.Dm, CH.Eb),
      ...splitPadBar(CH.Bb, CH.A7),
      ...quarterChordBar(CH.Dm, CH.C, CH.Bb, CH.Gm, 3),
      ...quarterChordBar(CH.Bb, CH.Gm, CH.A7, CH.A7, 2)
    ],
    arp: [
      // Section A: Eerie delayed stereo-chorus clean_guitar_arp looming over the giant!
      'D5?', _, _, 'A5', _, _, 'F5?', _,          'D#5?', _, _, 'A#5', _, _, 'G5?', _,
      'D5?', _, _, 'F5', _, _, 'A#4?', _,         'E5?', _, _, 'A5', _, _, 'C#5?', _,
      'D5?', _, _, 'A5', _, _, 'F5?', _,          'C5?', _, _, 'G5', _, _, 'E5?', _,
      'D5?', _, _, 'A#5', _, _, 'F5?', _,         'E5?', _, 'A5', _, 'C#6', _, _, _,
      // Section A2: Punchy Metal Slug brass_riff battle stabs!
      'D5\'', _, _, 'A5\'', _, _, 'F5\'', _,      'A#4\'', _, _, 'F5\'', _, _, 'D5\'', _,
      'G4\'', _, _, 'D5\'', _, _, 'A#4\'', _,     'A4\'', _, _, 'E5\'', _, _, 'C#5\'', _,
      'D5\'', _, _, 'A5\'', _, _, 'F5\'', _,      'C5\'', _, _, 'G5\'', _, _, 'E5\'', _,
      'A#4\'', _, _, 'F5\'', _, _, 'D5\'', _,     'A4\'', _, 'C#5', 'E5', 'A5!', _, _, _,
      // Section B: Shimmering clean_guitar_arp weaving through choral metal chorus!
      'A#4', _, 'D5', 'F5', 'A#5', _, 'F5', _,    'C5', _, 'E5', 'G5', 'C6', _, 'G5', _,
      'D5', _, 'F5', 'A5', 'D6', _, 'A5', _,      'F4', _, 'A4', 'C5', 'F5', _, 'C5', _,
      'G4', _, 'A#4', 'D5', 'G5', _, 'D5', _,     'D5', _, 'F5', 'A5', 'D6', _, 'A5', _,
      'A#4', _, 'D5', 'F5', 'A#5', _, 'F5', _,    'A4', _, 'C#5', 'E5', 'A5', _, _, _,
      // Section C: Colossal beat 1 & 3 brass_riff impacts -> furious finale!
      'D5!', _, _, _, _, _, _, _,                 'D#5!', _, _, _, _, _, _, _,
      'A#4!', _, _, _, _, _, _, _,                'A4!', _, _, _, 'C#5!', _, 'E5!', _,
      'D5\'', _, 'A5\'', _, 'C5\'', _, 'G5\'', _, 'A#4\'', _, 'F5\'', _, 'G4\'', _, 'D5\'', _,
      'A#4\'', _, 'F5\'', _, 'G4\'', _, 'D5\'', _,'A4\'', _, 'C#5', 'E5', _, _, _, _
    ],
    counter: [
      ...restBar(4),
      // Section A2: Twin lead_guitar answers trading with Metal Slug horns!
      _, _, _, _, _, _, 'F5^', 'A5!',             _, _, _, _, _, _, 'F5^', 'A#5!',
      _, _, _, _, _, _, 'G5^', 'A#5!',            _, _, _, _, _, _, 'G5^', 'A5!',
      'A5!', '-', 'F5', _, _, _, _, _,            'G5!', '-', 'E5', _, _, _, _, _,
      'F5!', '-', 'D5', _, _, _, _, _,            'E5!', '-', 'C#5', _, _, _, _, _,
      // Section B: Heroic twin lead_guitar harmony beneath colossal horns & choir!
      'D5', '-', '-', '-', 'F5', '-', _, _,       'E5', '-', '-', '-', 'G5', '-', _, _,
      'F5', '-', '-', '-', 'A5', '-', _, _,       'A5', '-', '-', '-', 'F5', '-', _, _,
      'G5', '-', '-', '-', 'A#5', '-', _, _,      'F5', '-', '-', '-', 'D5', '-', _, _,
      'F5', '-', 'D5', '-', 'A#4', '-', _, _,     'C#5', '-', 'E5', '-', 'A5', '-', _, _,
      // Section C: Towering horn_section titan blasts on beats 1 & 3 -> heroic finale!
      'A5!', '-', _, _, _, _, _, _,               'A#5!', '-', _, _, _, _, _, _,
      'F5!', '-', _, _, _, _, _, _,               'E5!', '-', 'G5!', '-', 'A5!', '-', _, _,
      'A5!', '-', 'F5', _, 'G5!', '-', 'E5', _,   'F5!', '-', 'D5', _, 'G5!', '-', 'D5', _,
      'F5!', '-', 'A#5', _, 'G5!', '-', 'A#5', _, 'A5!v', '-', _, _, _, _, _, _
    ],
    drums:
      // A: Colossal tom-driven war beat!
      'K..KS.T.K.t.S...' +
      'K..KS.T.K.t.S.Tt' +
      'K..KS.T.K.t.S...' +
      'K.K.S.T.K.KKfTSS' +
      // A2: Metal Slug armored counterattack drive
      'K..KS.s.K.K.S.s.' +
      'K..KS.s.K.KKSTtS' +
      'K..KS.s.K.K.S.s.' +
      'K.K.S.s.K.KKfTSS' +
      // B: Colossal orchestral-metal chorus
      'KK..S.KKK..KS.s.' +
      'KK..S.KKK.KKSTtS' +
      'KK..S.KKK..KS.s.' +
      'KK..S.KKK.KKfTSS' +
      // C: Bars 13-14 crushing half-time colossus stomp (K...T...S...t...) -> Bars 15-16 double-kick finale!
      'K...T...S...t...' +
      'K...T...S..TTtSS' +
      'KK.KS.KKK.KKSTtS' +
      'KKKKSTtSf.TTtS..',
    perc:
      'C...P...C...P...' +
      'C...P...C...P...' +
      'C.H.P.H.C.H.P.H.' +
      'C.H.P.H.C...P...' +
      'C.b.P.b.m.b.P.b.' +
      '..b.P.b.m.b.P...' +
      'C.b.P.b.m.b.P.b.' +
      '..b.P.b.m.b.m...' +
      'C.w.P.w.C.w.P.w.' +
      'C.w.P.w.C.w.P...' +
      'C.w.P.w.C.w.P.w.' +
      'C.w.P.w.C.C.P...' +
      'C.......C.......' +
      'C.......C...P...' +
      'C.w.P.w.C.w.P.w.' +
      'C.m.b.m.C.......'
  }
};

export const TRACKS: Record<string, TrackData> = {};
for (const [key, spec] of Object.entries(RAW_TRACKS)) {
  TRACKS[key] = compileTrack(spec);
}

export const MUSIC_TRACK_CATALOG: MusicCatalogItem[] = [
  { id: 'title', title: 'Neon Rain Anthem', world: 'Global', bpm: RAW_TRACKS.title.bpm, mood: 'Blue Nile Rain -> PSB Orch-Hit -> NSP Glam', bars: TRACKS.title.bars, inspiration: 'The Blue Nile / Pet Shop Boys / NSP' },
  { id: 'select', title: 'Player Select Funk', world: 'Global', bpm: RAW_TRACKS.select.bpm, mood: 'Space-Funk Talkbox Slap -> NSP Brass Lift', bars: TRACKS.select.bars, inspiration: 'TWRP / NSP' },
  { id: 'glasgow_street', title: 'Sauchiehall Brass & Grit', world: 'W1 Glasgow', bpm: RAW_TRACKS.glasgow_street.bpm, mood: "'80s Glasgow Chorus-Arp, Soul & Arena Chorus", bars: TRACKS.glasgow_street.bars, inspiration: 'Simple Minds / Roxette / Deacon Blue / Metal Slug' },
  { id: 'glasgow_subway', title: 'Clockwork Subcrawl Express', world: 'W1 Glasgow', bpm: RAW_TRACKS.glasgow_subway.bpm, mood: 'Indie-Funk, P-Bass & Fuzz-Wall Tunnel Rock', bars: TRACKS.glasgow_subway.bars, inspiration: 'Orange Juice / Dogstar / The Jesus and Mary Chain / Metal Slug' },
  { id: 'berlin_street', title: 'Kotti Midnight Funk', world: 'W2 Berlin', bpm: RAW_TRACKS.berlin_street.bpm, mood: 'Synth-Pop Octave Bass, Wah-Talkbox & Strings', bars: TRACKS.berlin_street.bars, inspiration: 'Pet Shop Boys / TWRP' },
  { id: 'berlin_club', title: 'Concrete Acid 140', world: 'W2 Berlin', bpm: RAW_TRACKS.berlin_club.bpm, mood: 'UK Big-Beat Breakbeat, Diode 303 & Punk', bars: TRACKS.berlin_club.bars, inspiration: 'The Prodigy' },
  { id: 'corvid_sanctuary', title: 'Parliament of Ravens', world: 'W2 Berlin', bpm: RAW_TRACKS.corvid_sanctuary.bpm, mood: 'Chorus-Arp Ballad -> Cathartic Alt-Rock Surge', bars: TRACKS.corvid_sanctuary.bars, inspiration: 'Poets of the Fall' },
  { id: 'baki_arena', title: 'Underground Fight Dome', world: 'W2 Berlin', bpm: RAW_TRACKS.baki_arena.bpm, mood: 'Big-Beat Breakbeat-Rock & War Brass', bars: TRACKS.baki_arena.bars, inspiration: 'The Prodigy / Metal Slug' },
  { id: 'yujiro_ogre', title: 'The Ogre Descends', world: 'W2 Berlin', bpm: RAW_TRACKS.yujiro_ogre.bpm, mood: 'Acid-Metal, Breakbeat Switch & Organ Duel', bars: TRACKS.yujiro_ogre.bars, inspiration: 'The Prodigy / Poets of the Fall (Old Gods of Asgard)' },
  { id: 'rift_highway', title: 'Rift Highway Overdrive', world: 'W2-R Race', bpm: RAW_TRACKS.rift_highway.bpm, mood: 'Joyride Arena Pop-Rock, Talkbox & Turbo Brass', bars: TRACKS.rift_highway.bars, inspiration: 'Roxette / TWRP / NSP / Metal Slug' },
  { id: 'fantasy_zelda', title: 'Emerald Ruins Adventure', world: 'W3 Fantasy', bpm: RAW_TRACKS.fantasy_zelda.bpm, mood: 'Stadium Rock-Anthem, Talkbox & Horns', bars: TRACKS.fantasy_zelda.bars, inspiration: 'NSP / TWRP / Simple Minds / Metal Slug' },
  { id: 'fantasy_airship', title: 'Crystal Sky Dreadnought', world: 'W3 Fantasy', bpm: RAW_TRACKS.fantasy_airship.bpm, mood: 'Pop-Rock Hooks, Alt-Bass & Sky Organ', bars: TRACKS.fantasy_airship.bars, inspiration: 'Roxette / Dogstar / Metal Slug' },
  { id: 'spire_ascent', title: 'Spire Overdrive Ascent', world: 'W3-R Ascent', bpm: RAW_TRACKS.spire_ascent.bpm, mood: 'Breakbeat Ignition -> A-Major Shmup Anthem', bars: TRACKS.spire_ascent.bars, inspiration: 'The Prodigy / Roxette / Metal Slug' },
  { id: 'colossus_arena', title: 'Titan of the Rift', world: 'Roaming Boss', bpm: RAW_TRACKS.colossus_arena.bpm, mood: 'Drop-D Titan Metal, War Horns & Half-Time Stomp', bars: TRACKS.colossus_arena.bars, inspiration: 'Poets of the Fall (Old Gods of Asgard) / Metal Slug / NSP' },
  { id: 'boss', title: 'Iron Slug Showdown', world: 'Combat', bpm: RAW_TRACKS.boss.bpm, mood: 'Breakbeat & 303 Acid vs Steel Beast Horns', bars: TRACKS.boss.bars, inspiration: 'The Prodigy / Metal Slug' },
  { id: 'final_boss', title: 'Empress of Retcon', world: 'W3 Fantasy', bpm: RAW_TRACKS.final_boss.bpm, mood: 'Dark Symphonic Alt-Rock & Gothic Orch-Hit', bars: TRACKS.final_boss.bars, inspiration: 'Poets of the Fall / Pet Shop Boys / NSP' },
  { id: 'banter_groove', title: 'Grump Lounge Funk', world: 'Story', bpm: RAW_TRACKS.banter_groove.bpm, mood: 'Cheeky Space-Funk Talkbox & Indie Guitar', bars: TRACKS.banter_groove.bars, inspiration: 'TWRP / Orange Juice' },
  { id: 'cutscene', title: 'Story Interlude', world: 'Story', bpm: RAW_TRACKS.cutscene.bpm, mood: 'Nocturnal Glasgow Glass-Bell & Strings', bars: TRACKS.cutscene.bars, inspiration: 'The Blue Nile / Poets of the Fall' },
  { id: 'stage_clear', title: 'Stage Clear Fanfare', world: 'Jingle', bpm: RAW_TRACKS.stage_clear.bpm, mood: 'Triumphant Big-Band & Talkbox Cue', bars: TRACKS.stage_clear.bars, inspiration: 'NSP / TWRP' },
  { id: 'victory_ending', title: 'Birthday Credits Jam', world: 'Ending', bpm: RAW_TRACKS.victory_ending.bpm, mood: 'Stadium Pop-Rock, Talkbox & Piano-Stride Encore', bars: TRACKS.victory_ending.bars, inspiration: 'Roxette / NSP / TWRP / Deacon Blue' },
  { id: 'game_over', title: 'Game Over', world: 'Jingle', bpm: RAW_TRACKS.game_over.bpm, mood: 'Poignant Rhodes, Clean Guitar & Muted Horn', bars: TRACKS.game_over.bars, inspiration: 'Poets of the Fall / The Blue Nile' }
];
