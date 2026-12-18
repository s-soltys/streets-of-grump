import type { MusicTrack } from '../types/game';

/**
 * Pure Web Audio YM2612-style 2-operator FM synthesizer & chiptune pattern sequencer.
 * Zero external audio files required — runs effortlessly on desktop browsers and Pi Zero 2 W.
 */

type SfxName =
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
  | 'score_tick';

interface TrackData {
  bpm: number;
  loop: boolean;
  bass: (number | null)[];
  lead: (number | null)[];
  chord: (number | null)[];
  drums: string[]; // K = kick, S = snare, H = hat, C = crash, . = rest
}

const NOTE_HZ: Record<string, number> = {};
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
for (let oct = 1; oct <= 6; oct++) {
  for (let i = 0; i < 12; i++) {
    const midi = (oct + 1) * 12 + i;
    NOTE_HZ[`${NOTE_NAMES[i]}${oct}`] = 440 * Math.pow(2, (midi - 69) / 12);
  }
}

const N = (name: string | null): number | null => (name ? NOTE_HZ[name] ?? null : null);

const TRACKS: Record<MusicTrack, TrackData> = {
  title: {
    bpm: 122,
    loop: true,
    bass: [
      'E2', null, 'E2', 'G2', 'A2', null, 'B2', null,
      'C3', null, 'B2', null, 'A2', 'G2', 'F#2', 'D2',
      'E2', null, 'E2', 'G2', 'A2', null, 'B2', null,
      'D3', null, 'C3', null, 'B2', 'A2', 'G2', 'F#2'
    ].map(N),
    lead: [
      'B4', null, null, 'E5', null, 'D5', 'B4', 'G4',
      'A4', null, null, 'C5', 'B4', null, 'A4', null,
      'E5', null, 'F#5', 'G5', null, 'E5', 'D5', 'B4',
      'C5', null, 'B4', 'A4', 'B4', null, null, null
    ].map(N),
    chord: [
      'E3', null, null, null, 'G3', null, null, null,
      'C3', null, null, null, 'D3', null, null, null,
      'E3', null, null, null, 'G3', null, null, null,
      'A3', null, null, null, 'B3', null, null, null
    ].map(N),
    drums: 'K.H.S.H.K.H.S.H.K.H.S.H.K.KHS.HH'.split('')
  },
  glasgow_street: {
    bpm: 132,
    loop: true,
    bass: [
      'A2', 'A2', null, 'C3', 'A2', null, 'G2', 'E2',
      'A2', 'A2', null, 'C3', 'D3', 'C3', 'B2', 'G2',
      'F2', 'F2', null, 'A2', 'F2', null, 'G2', 'A2',
      'E2', 'E2', null, 'G#2', 'B2', 'G#2', 'E2', 'D2'
    ].map(N),
    lead: [
      'E5', null, 'C5', 'A4', null, 'B4', 'C5', 'D5',
      'E5', null, 'G5', null, 'E5', 'D5', 'C5', null,
      'C5', null, 'A4', 'F4', null, 'A4', 'C5', 'D5',
      'B4', null, 'G#4', 'E4', 'G#4', 'B4', 'E5', null
    ].map(N),
    chord: [
      'A3', null, 'A3', null, null, null, 'G3', null,
      'A3', null, 'A3', null, 'C4', null, 'B3', null,
      'F3', null, 'F3', null, null, null, 'G3', null,
      'E3', null, 'E3', null, 'G#3', null, 'B3', null
    ].map(N),
    drums: 'K.HHS.HHK.KHS.HHK.HHS.HHK.KHS.SC'.split('')
  },
  glasgow_subway: {
    bpm: 138,
    loop: true,
    bass: [
      'D2', null, 'D2', 'F2', 'G2', 'D2', 'A2', null,
      'D2', null, 'D2', 'C3', 'Bb2' as string, 'A2', 'G2', 'F2',
      'C2', null, 'C2', 'E2', 'F2', 'C2', 'G2', null,
      'A2', 'A2', null, 'G2', 'F2', 'E2', 'D2', 'C#2'
    ].map((x) => N(x === 'Bb2' ? 'A#2' : x)),
    lead: [
      'A4', 'D5', null, 'F5', 'E5', 'D5', 'C5', 'A4',
      'D5', null, 'F5', 'G5', 'A5', null, 'F5', 'D5',
      'G4', 'C5', null, 'E5', 'D5', 'C5', 'G4', null,
      'A4', null, 'C#5', 'E5', 'A5', 'G5', 'E5', 'C#5'
    ].map(N),
    chord: [
      'D3', null, null, 'D3', null, 'F3', null, null,
      'A#2', null, null, 'A#2', null, 'C3', null, null,
      'C3', null, null, 'C3', null, 'E3', null, null,
      'A2', null, 'C#3', null, 'E3', null, null, null
    ].map(N),
    drums: 'KHS.KHS.K.KHS.H.KHS.KHS.K.KHS.SH'.split('')
  },
  boss: {
    bpm: 150,
    loop: true,
    bass: [
      'E2', 'E2', 'F2', 'E2', 'E2', 'E2', 'G2', 'F2',
      'E2', 'E2', 'F2', 'E2', 'A#2', 'A2', 'G2', 'F#2',
      'C2', 'C2', 'D2', 'C2', 'C2', 'C2', 'E2', 'D2',
      'B1', 'B1', 'C2', 'B1', 'D#2', 'E2', 'F#2', 'G2'
    ].map(N),
    lead: [
      'E5', 'E5', null, 'B4', 'C5', null, 'A#4', 'B4',
      'E5', null, 'G5', 'F#5', 'E5', 'D5', 'B4', 'G4',
      'C5', 'C5', null, 'G4', 'A4', null, 'C5', 'D5',
      'F#5', null, 'D#5', 'B4', 'D#5', 'F#5', 'B5', null
    ].map(N),
    chord: [
      'E3', null, 'E3', null, 'F3', null, 'E3', null,
      'E3', null, 'G3', null, 'A#3', null, 'A3', null,
      'C3', null, 'C3', null, 'D3', null, 'C3', null,
      'B2', null, 'B2', null, 'D#3', null, 'F#3', null
    ].map(N),
    drums: 'KKHSKKHSKKHSKKS.KKHSKKHSK.HSS.SC'.split('')
  },
  cutscene: {
    bpm: 96,
    loop: true,
    bass: [
      'A2', null, null, null, 'F2', null, null, null,
      'G2', null, null, null, 'E2', null, null, null
    ].map(N),
    lead: [
      'E5', null, 'C5', null, 'A4', null, 'B4', null,
      'C5', null, 'D5', null, 'B4', null, null, null
    ].map(N),
    chord: [
      'A3', null, 'C4', null, 'F3', null, 'A3', null,
      'G3', null, 'B3', null, 'E3', null, 'G#3', null
    ].map(N),
    drums: 'K...S...K..HS...'.split('')
  },
  stage_clear: {
    bpm: 146,
    loop: false,
    bass: ['C3', 'G2', 'C3', 'E3', 'G3', null, 'C3', null].map(N),
    lead: ['C5', 'E5', 'G5', 'C6', 'B5', 'C6', null, null].map(N),
    chord: ['C4', null, 'E4', null, 'G4', null, 'C5', null].map(N),
    drums: 'K.H.S.K.C.......'.split('')
  },
  game_over: {
    bpm: 100,
    loop: false,
    bass: ['E3', 'D#3', 'D3', 'C#3', 'C3', null, null, null].map(N),
    lead: ['G4', 'F#4', 'F4', 'E4', 'D4', null, null, null].map(N),
    chord: [null, null, null, null, 'C3', null, null, null].map(N),
    drums: 'S...S...K.......'.split('')
  }
};

class FmSynthEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private timer: number | null = null;
  private step = 0;
  private currentTrack: MusicTrack | null = null;
  private muted = false;
  private musicVol = 0.36;
  private sfxVol = 0.65;

  public unlock(): void {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 1;
        this.masterGain.connect(this.ctx.destination);

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = this.musicVol;
        this.musicGain.connect(this.masterGain);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = this.sfxVol;
        this.sfxGain.connect(this.masterGain);

        this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      // Gracefully ignore audio errors in restricted sandboxes
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 0.5;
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

  public playTrack(track: MusicTrack): void {
    if (this.currentTrack === track && this.timer !== null) return;
    this.stopMusic();
    this.currentTrack = track;
    this.step = 0;
    const data = TRACKS[track];
    const stepMs = (60 / data.bpm / 2) * 1000; // eighth-note grid
    this.tickTrack(data);
    this.timer = window.setInterval(() => this.tickTrack(data), stepMs);
  }

  public stopMusic(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    this.currentTrack = null;
  }

  private tickTrack(data: TrackData): void {
    if (!this.ctx || !this.musicGain || this.muted || this.ctx.state !== 'running') return;
    const len = data.bass.length;
    if (this.step >= len) {
      if (!data.loop) {
        this.stopMusic();
        return;
      }
      this.step = 0;
    }
    const now = this.ctx.currentTime;
    const i = this.step++;
    const stepSec = 60 / data.bpm / 2;

    const bassHz = data.bass[i];
    if (bassHz) this.playFmVoice(bassHz, stepSec * 0.9, 'sawtooth', 2.0, bassHz * 1.6, 0.24, this.musicGain, now);

    const leadHz = data.lead[i];
    if (leadHz) this.playFmVoice(leadHz, stepSec * 0.92, 'square', 3.0, leadHz * 1.2, 0.14, this.musicGain, now);

    const chordHz = data.chord[i];
    if (chordHz) this.playFmVoice(chordHz, stepSec * 1.6, 'triangle', 1.0, chordHz * 0.4, 0.09, this.musicGain, now);

    const drum = data.drums[i % data.drums.length];
    if (drum === 'K') this.playKick(now, 0.34, this.musicGain);
    else if (drum === 'S') this.playSnare(now, 0.2, this.musicGain);
    else if (drum === 'H') this.playHat(now, 0.07, this.musicGain);
    else if (drum === 'C') this.playHat(now, 0.16, this.musicGain, 0.26);
  }

  private playFmVoice(
    freq: number,
    dur: number,
    carrierType: OscillatorType,
    modRatio: number,
    modDepth: number,
    peak: number,
    dest: AudioNode,
    startTime: number
  ): void {
    if (!this.ctx) return;
    const carrier = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const env = this.ctx.createGain();

    carrier.type = carrierType;
    carrier.frequency.setValueAtTime(freq, startTime);
    mod.type = 'sine';
    mod.frequency.setValueAtTime(freq * modRatio, startTime);
    modGain.gain.setValueAtTime(modDepth, startTime);
    modGain.gain.exponentialRampToValueAtTime(1, startTime + dur);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peak, startTime + 0.008);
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

  private playKick(time: number, peak: number, dest: AudioNode): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(150, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);
    env.gain.setValueAtTime(peak, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.13);
    osc.connect(env);
    env.connect(dest);
    osc.start(time);
    osc.stop(time + 0.14);
  }

  private playSnare(time: number, peak: number, dest: AudioNode): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1800, time);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(peak, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.1);
    src.connect(filter);
    filter.connect(env);
    env.connect(dest);
    src.start(time);
    src.stop(time + 0.11);
  }

  private playHat(time: number, peak: number, dest: AudioNode, dur = 0.045): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(6200, time);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(peak, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(filter);
    filter.connect(env);
    env.connect(dest);
    src.start(time);
    src.stop(time + dur + 0.01);
  }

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
    }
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
}

export const fmSynth = new FmSynthEngine();
