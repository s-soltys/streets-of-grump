import { SFX_CATALOG, triggerSfx, type SfxCatalogItem, type SfxName } from './sfx';
import {
  MUSIC_TRACK_CATALOG,
  TRACKS,
  type ArpStyle,
  type BassStyle,
  type ChordStyle,
  type KickStyle,
  type LeadStyle,
  type MusicCatalogItem,
  type MusicTrackExt,
  type TrackData
} from './tracks';

/**
 * Streets of Grump — Modern-Retro Hybrid Web Audio Engine (Zero External Audio Files)
 *
 * Dual-mode architecture controlled live via `fmSynth.setMixMode('modern' | 'classic')`:
 * - 'modern' (default): Stereo master/send FX (procedural 1.15s stereo plate/hall IR reverb,
 *   tempo-synced stereo ping-pong delay, warm analog tanh soft-clipper, kick-triggered
 *   sidechain pump, 3-osc supersaw/formant-choir/string/power-chord/303-acid voices,
 *   layered 10-piece drums, and rich multi-layered combat/weapon SFX).
 * - 'classic': Authentic dry punchy 16-bit Sega Genesis YM2612-style FM rendition of the
 *   exact same 128-step compositions for instant zero-click live A/B comparison.
 *
 * Engineered for Raspberry Pi Zero 2 W & browsers: single shared ConvolverNode + Delay pair,
 * 28-oscillator voice cap, anti-click envelopes, and clean visibilitychange lifecycle.
 */

export type AudioMixMode = 'modern' | 'classic';

export type { SfxName, SfxCatalogItem, MusicTrackExt, MusicCatalogItem };
export { SFX_CATALOG, SFX_CATALOG as SFX_INFO, MUSIC_TRACK_CATALOG, MUSIC_TRACK_CATALOG as TRACK_INFO };

class FmSynthEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private softClipCurve: Float32Array<ArrayBuffer> | null = null;

  // Master & Send Bus Graph (allocated once on unlock())
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterSaturator: WaveShaperNode | null = null;

  private musicGain: GainNode | null = null;
  private musicFadeGain: GainNode | null = null;
  private musicMixFilter: BiquadFilterNode | null = null;
  private musicLowShelf: BiquadFilterNode | null = null;
  private musicDryGain: GainNode | null = null;
  private sidechainGain: GainNode | null = null;

  private musicReverbBus: GainNode | null = null;
  private musicReverbSend: GainNode | null = null;
  private reverbPreHpf: BiquadFilterNode | null = null;
  private reverbConvolver: ConvolverNode | null = null;
  private reverbReturn: GainNode | null = null;

  private musicDelayBus: GainNode | null = null;
  private musicDelaySend: GainNode | null = null;
  private delayL: DelayNode | null = null;
  private delayR: DelayNode | null = null;

  private sfxGain: GainNode | null = null;
  private sfxReverbBus: GainNode | null = null;
  private sfxReverbSend: GainNode | null = null;

  // Sequencer & Lifecycle State
  private timer: number | null = null;
  private step = 0;
  private nextNoteTime = 0;
  private currentTrack: string | null = null;
  private trackStartMs = 0;
  private muted = false;
  private musicVol = 0.36;
  private sfxVol = 0.65;
  private mixMode: AudioMixMode = 'modern';

  // Polyphony & Raspberry Pi Zero 2 W Performance Guardrails
  private activeOscCount = 0;
  private readonly MAX_MUSIC_OSCS = 28;
  private driftStrikes = 0;
  private lowCpuMode = false;
  private pausedByVisibility = false;
  private visibilityBound = false;

  public unlock(): void {
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.buildAudioGraph(this.ctx);
        this.bindVisibilityGuard();
      }
      if (this.ctx.state === 'suspended' && !this.pausedByVisibility) {
        void this.ctx.resume().catch(() => {});
      }
    } catch {
      // Gracefully ignore audio errors in restricted sandboxes
    }
  }

  private buildAudioGraph(ctx: AudioContext): void {
    this.noiseBuffer = this.createNoiseBuffer(ctx);
    this.softClipCurve = this.createSoftClipCurve(1.45);

    // 1. Output Stage: Master Gain -> Analyser (fftSize=64 for Studio 32-bar visualizer) -> Destination
    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 1;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 64;
    this.analyser.smoothingTimeConstant = 0.74;

    this.masterGain.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    // 2. Master Dynamics Compressor & Warm Analog Soft-Clipper
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -12;
    this.compressor.knee.value = 10;
    this.compressor.ratio.value = 3.5;
    this.compressor.attack.value = 0.005;
    this.compressor.release.value = 0.14;
    this.compressor.connect(this.masterGain);

    this.masterSaturator = ctx.createWaveShaper();
    this.masterSaturator.oversample = 'none';
    this.masterSaturator.curve = this.mixMode === 'modern' ? this.softClipCurve : null;
    this.masterSaturator.connect(this.compressor);

    // 3. Music Bus Chain: Dry + Sidechain + Delay -> LowShelf -> MixFilter -> FadeGain -> MusicGain -> Master
    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = this.musicVol;
    this.musicGain.connect(this.masterSaturator);

    this.musicFadeGain = ctx.createGain();
    this.musicFadeGain.gain.value = 1;
    this.musicFadeGain.connect(this.musicGain);

    this.musicMixFilter = ctx.createBiquadFilter();
    this.musicMixFilter.type = 'lowpass';
    this.musicMixFilter.frequency.value = this.mixMode === 'modern' ? 18500 : 8800;
    this.musicMixFilter.Q.value = 0.55;
    this.musicMixFilter.connect(this.musicFadeGain);

    this.musicLowShelf = ctx.createBiquadFilter();
    this.musicLowShelf.type = 'lowshelf';
    this.musicLowShelf.frequency.value = 95;
    this.musicLowShelf.gain.value = this.mixMode === 'modern' ? 2.5 : 0;
    this.musicLowShelf.connect(this.musicMixFilter);

    this.musicDryGain = ctx.createGain();
    this.musicDryGain.gain.value = 1;
    this.musicDryGain.connect(this.musicLowShelf);

    this.sidechainGain = ctx.createGain();
    this.sidechainGain.gain.value = 1;
    this.sidechainGain.connect(this.musicDryGain);

    // 4. Shared Procedural Stereo Plate/Hall Reverb Send (single ConvolverNode)
    this.reverbPreHpf = ctx.createBiquadFilter();
    this.reverbPreHpf.type = 'highpass';
    this.reverbPreHpf.frequency.value = 260;
    this.reverbPreHpf.Q.value = 0.7;

    this.reverbConvolver = ctx.createConvolver();
    this.reverbConvolver.buffer = this.createStereoReverbIR(ctx, 1.15);

    this.reverbReturn = ctx.createGain();
    this.reverbReturn.gain.value = 1.0;

    this.reverbPreHpf.connect(this.reverbConvolver);
    this.reverbConvolver.connect(this.reverbReturn);
    this.reverbReturn.connect(this.masterSaturator);

    this.musicReverbBus = ctx.createGain();
    this.musicReverbBus.gain.value = 1;
    this.musicReverbSend = ctx.createGain();
    this.musicReverbSend.gain.value = 0;
    this.musicReverbBus.connect(this.musicReverbSend);
    this.musicReverbSend.connect(this.reverbPreHpf);

    // 5. Shared Tempo-Synced Stereo Ping-Pong Delay Send (2 DelayNodes, damped feedback)
    this.musicDelayBus = ctx.createGain();
    this.musicDelayBus.gain.value = 1;
    this.musicDelaySend = ctx.createGain();
    this.musicDelaySend.gain.value = 0;

    this.delayL = ctx.createDelay(1.0);
    this.delayR = ctx.createDelay(1.0);
    this.delayL.delayTime.value = 0.36;
    this.delayR.delayTime.value = 0.24;

    const lpfL = ctx.createBiquadFilter();
    lpfL.type = 'lowpass';
    lpfL.frequency.value = 3400;
    lpfL.Q.value = 0.6;

    const lpfR = ctx.createBiquadFilter();
    lpfR.type = 'lowpass';
    lpfR.frequency.value = 3400;
    lpfR.Q.value = 0.6;

    const fbL = ctx.createGain();
    fbL.gain.value = 0.28;
    const fbR = ctx.createGain();
    fbR.gain.value = 0.26;

    this.musicDelayBus.connect(this.musicDelaySend);
    this.musicDelaySend.connect(this.delayL);
    this.delayL.connect(lpfL);
    lpfL.connect(fbL);
    fbL.connect(this.delayR);
    this.delayR.connect(lpfR);
    lpfR.connect(fbR);
    fbR.connect(this.delayL);

    this.connectPannedStatic(ctx, lpfL, this.musicLowShelf, -0.65);
    this.connectPannedStatic(ctx, lpfR, this.musicLowShelf, 0.65);

    // 6. SFX Bus (dry + independent subtle room send into shared ConvolverNode)
    this.sfxGain = ctx.createGain();
    this.sfxGain.gain.value = this.sfxVol;
    this.sfxGain.connect(this.masterSaturator);

    this.sfxReverbBus = ctx.createGain();
    this.sfxReverbBus.gain.value = 1;
    this.sfxReverbSend = ctx.createGain();
    this.sfxReverbSend.gain.value = this.mixMode === 'modern' ? this.sfxVol * 0.28 : 0;
    this.sfxReverbBus.connect(this.sfxReverbSend);
    this.sfxReverbSend.connect(this.reverbPreHpf);

    this.applyMixModeParams(false);
  }

  private connectPannedStatic(ctx: AudioContext, src: AudioNode, dest: AudioNode, pan: number): void {
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      src.connect(p);
      p.connect(dest);
    } else {
      src.connect(dest);
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.9);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private createSoftClipCurve(drive: number): Float32Array<ArrayBuffer> {
    const samples = 1024;
    const curve = new Float32Array(new ArrayBuffer(samples * 4));
    const norm = Math.tanh(drive);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / (samples - 1) - 1;
      curve[i] = Math.tanh(x * drive) / norm;
    }
    return curve;
  }

  /**
   * Procedural 1.15s warm stereo plate/hall impulse response:
   * 12ms pre-delay, decorrelated L/R early reflections, and progressive HF-damped tail.
   */
  private createStereoReverbIR(ctx: AudioContext, durationSec: number): AudioBuffer {
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * durationSec);
    const buf = ctx.createBuffer(2, len, sr);
    const preDelay = Math.floor(sr * 0.012);

    const earlyTapsL = [0.014, 0.021, 0.029, 0.037, 0.046];
    const earlyTapsR = [0.016, 0.024, 0.033, 0.041, 0.051];

    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      const taps = ch === 0 ? earlyTapsL : earlyTapsR;
      for (let k = 0; k < taps.length; k++) {
        const idx = Math.floor(taps[k] * sr);
        if (idx < len) {
          data[idx] += (k % 2 === 0 ? 1 : -1) * (0.42 - k * 0.06);
        }
      }

      let lp = 0;
      const tailLen = Math.max(1, len - preDelay);
      for (let i = preDelay; i < len; i++) {
        const norm = (i - preDelay) / tailLen;
        const env = Math.pow(1 - norm, 2.3) * Math.exp(-3.1 * norm);
        const white = Math.random() * 2 - 1;
        // Progressive warm damping as tail decays
        const damp = 0.62 + norm * 0.28;
        lp = lp * damp + white * (1 - damp);
        data[i] += lp * env * 0.55;
      }

      // Normalize channel peak gently
      let maxAbs = 0.001;
      for (let i = 0; i < len; i++) {
        const a = Math.abs(data[i]);
        if (a > maxAbs) maxAbs = a;
      }
      const scale = 0.68 / maxAbs;
      for (let i = 0; i < len; i++) {
        data[i] *= scale;
      }
    }
    return buf;
  }

  private bindVisibilityGuard(): void {
    if (this.visibilityBound || typeof document === 'undefined') return;
    this.visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx || !this.musicFadeGain) return;
      const now = this.ctx.currentTime;
      if (document.hidden) {
        this.pausedByVisibility = true;
        this.nextNoteTime = 0;
        this.musicFadeGain.gain.setTargetAtTime(0.0001, now, 0.025);
        if (this.musicReverbSend) this.musicReverbSend.gain.setTargetAtTime(0, now, 0.025);
      } else {
        this.pausedByVisibility = false;
        this.nextNoteTime = 0;
        if (this.ctx.state === 'suspended') {
          void this.ctx.resume().catch(() => {});
        }
        this.musicFadeGain.gain.setTargetAtTime(1, now, 0.03);
        this.applyMixModeParams(true);
      }
    });
  }

  // -------------------------------------------------------------------------
  // Public Control API (100% Backwards-Compatible + Live Modern/Classic A/B)
  // -------------------------------------------------------------------------

  public setMixMode(mode: AudioMixMode): void {
    if (this.mixMode === mode) return;
    this.mixMode = mode;
    this.applyMixModeParams(true);
  }

  public setModernMix(enabled: boolean): void {
    this.setMixMode(enabled ? 'modern' : 'classic');
  }

  public getMixMode(): AudioMixMode {
    return this.mixMode;
  }

  private applyMixModeParams(smooth: boolean): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const tc = smooth ? 0.02 : 0.002;
    const modern = this.mixMode === 'modern';
    const track = this.currentTrack ? TRACKS[this.currentTrack] : null;
    const reverbMix = track ? track.reverbMix : 0.34;
    const delayMix = track ? track.delayMix : 0.24;

    if (this.masterSaturator) {
      this.masterSaturator.curve = modern ? this.softClipCurve : null;
    }
    if (this.musicMixFilter) {
      this.musicMixFilter.frequency.setTargetAtTime(modern ? 18500 : 8800, now, tc);
    }
    if (this.musicLowShelf) {
      this.musicLowShelf.gain.setTargetAtTime(modern ? 2.5 : 0, now, tc);
    }
    if (this.musicReverbSend) {
      const val = modern && !this.pausedByVisibility && this.currentTrack ? reverbMix * this.musicVol * 0.58 : 0;
      this.musicReverbSend.gain.setTargetAtTime(val, now, tc);
    }
    if (this.musicDelaySend) {
      const val = modern && !this.pausedByVisibility && this.currentTrack ? delayMix * 0.46 : 0;
      this.musicDelaySend.gain.setTargetAtTime(val, now, tc);
    }
    if (this.sfxReverbSend) {
      this.sfxReverbSend.gain.setTargetAtTime(modern ? this.sfxVol * 0.28 : 0, now, tc);
    }
    if (!modern && this.sidechainGain) {
      this.sidechainGain.gain.cancelScheduledValues(now);
      this.sidechainGain.gain.setTargetAtTime(1, now, tc);
    }
  }

  private syncTempoDelay(bpm: number): void {
    if (!this.ctx || !this.delayL || !this.delayR) return;
    const now = this.ctx.currentTime;
    const beatSec = 60 / Math.max(60, bpm);
    const leftSec = Math.max(0.12, Math.min(0.65, beatSec * 0.75)); // Dotted 8th
    const rightSec = Math.max(0.10, Math.min(0.55, beatSec * 0.5)); // Straight 8th
    this.delayL.delayTime.setTargetAtTime(leftSec, now, 0.03);
    this.delayR.delayTime.setTargetAtTime(rightSec, now, 0.03);
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, 0.015);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolumes(musicVol: number, sfxVol: number): void {
    this.musicVol = Math.max(0, Math.min(1, musicVol));
    this.sfxVol = Math.max(0, Math.min(1, sfxVol));
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.musicGain) {
        this.musicGain.gain.setTargetAtTime(this.musicVol, now, 0.015);
      }
      if (this.sfxGain) {
        this.sfxGain.gain.setTargetAtTime(this.sfxVol, now, 0.015);
      }
      this.applyMixModeParams(true);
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

    // Already playing this exact looping track — no-op
    if (this.currentTrack === track && this.timer !== null && data.loop) return;

    // Non-looping jingle double-trigger guard (fixes StageScene -> StageClearScene 1.5s cut!)
    if (
      !data.loop &&
      this.currentTrack === track &&
      performance.now() - this.trackStartMs < 2500
    ) {
      return;
    }

    this.stopMusic(true);
    this.currentTrack = track;
    this.trackStartMs = performance.now();
    this.step = 0;
    this.nextNoteTime = 0;
    this.driftStrikes = 0;

    if (this.ctx) {
      const now = this.ctx.currentTime;
      this.syncTempoDelay(data.bpm);
      if (this.musicFadeGain && !this.pausedByVisibility) {
        this.musicFadeGain.gain.cancelScheduledValues(now);
        this.musicFadeGain.gain.setValueAtTime(Math.max(0.001, this.musicFadeGain.gain.value), now);
        this.musicFadeGain.gain.linearRampToValueAtTime(1.0, now + 0.018);
      }
      this.applyMixModeParams(true);
    }

    this.schedulerTick(data);
    this.timer = window.setInterval(() => this.schedulerTick(data), 25);
  }

  public stopMusic(switching = false): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    this.currentTrack = null;
    this.nextNoteTime = 0;

    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (!switching && this.musicFadeGain) {
        this.musicFadeGain.gain.setTargetAtTime(0.0001, now, 0.02);
      }
      if (this.musicReverbSend) {
        this.musicReverbSend.gain.setTargetAtTime(0, now, 0.018);
      }
      if (this.musicDelaySend) {
        this.musicDelaySend.gain.setTargetAtTime(0, now, 0.015);
      }
      if (this.sidechainGain) {
        this.sidechainGain.gain.cancelScheduledValues(now);
        this.sidechainGain.gain.setTargetAtTime(1, now, 0.015);
      }
    }
  }

  public sfx(name: SfxName): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted || this.ctx.state !== 'running') return;
    triggerSfx(name, {
      ctx: this.ctx,
      noiseBuffer: this.noiseBuffer,
      dryDest: this.sfxGain,
      verbDest: this.mixMode === 'modern' ? this.sfxReverbBus : null,
      modern: this.mixMode === 'modern'
    });
  }

  // -------------------------------------------------------------------------
  // Lookahead 16th-Note Sequencer with Swing & Pi Zero 2 W Drift Guard
  // -------------------------------------------------------------------------

  private schedulerTick(data: TrackData): void {
    if (
      !this.ctx ||
      !this.musicDryGain ||
      this.muted ||
      this.pausedByVisibility ||
      this.ctx.state !== 'running'
    ) {
      this.nextNoteTime = 0;
      return;
    }

    const now = this.ctx.currentTime;
    const stepSec = 60 / data.bpm / 4;

    if (this.nextNoteTime === 0) {
      this.nextNoteTime = now + 0.02;
    } else if (this.nextNoteTime < now - 0.12) {
      // Recover cleanly after tab backgrounding or CPU spike without burst catch-up
      this.driftStrikes++;
      if (this.driftStrikes >= 4) {
        this.lowCpuMode = true;
      }
      this.nextNoteTime = now + 0.02;
    } else if (now - this.nextNoteTime > 0.08) {
      this.driftStrikes++;
      if (this.driftStrikes >= 4) {
        this.lowCpuMode = true;
      }
    } else if (this.driftStrikes > 0) {
      this.driftStrikes = Math.max(0, this.driftStrikes - 1);
    }

    const lookahead = 0.075;
    while (this.nextNoteTime < now + lookahead) {
      if (this.step >= data.length) {
        if (!data.loop) {
          // Stop timer cleanly while letting final fanfare/reverb tail ring out!
          if (this.timer !== null) {
            window.clearInterval(this.timer);
            this.timer = null;
          }
          return;
        }
        this.step = 0;
      }
      const swingOffset =
        this.mixMode === 'modern' && data.swing > 0 && this.step % 2 === 1
          ? data.swing * stepSec
          : 0;
      this.renderStep(data, this.step, this.nextNoteTime + swingOffset, stepSec);
      this.step++;
      this.nextNoteTime += stepSec;
    }
  }

  private renderStep(data: TrackData, i: number, time: number, stepSec: number): void {
    if (!this.musicDryGain || !this.sidechainGain) return;

    const barIndex = Math.floor(i / 16);
    const inSectionB = data.bars >= 4 && barIndex >= Math.floor(data.bars / 2);
    const barFilter =
      data.sectionFilter[barIndex % data.sectionFilter.length] ?? 1.0;

    // 1. Drums first so Kick sidechain envelope anchors cleanly at `time`
    const d = data.drums[i % data.drums.length];
    if (d && d !== '.') {
      this.triggerDrum(d, time, i, data, stepSec);
    }
    const p = data.perc[i % data.perc.length];
    if (p && p !== '.' && p !== d) {
      this.triggerDrum(p, time, i, data, stepSec);
    }

    // 2. Bass (sub anchor -> dry center; harmonic upper -> sidechain bus)
    const bass = data.bass[i];
    if (bass) {
      const dur = Math.max(stepSec * 0.84, bass.steps * stepSec * (data.loop ? 0.94 : 1.18));
      const bStyle = inSectionB ? data.bassStyleB : data.bassStyle;
      this.playBassVoice(
        bass.hz,
        dur,
        bStyle,
        data.bassVol * bass.vel,
        bass.accent,
        barFilter,
        time
      );
    }

    // 3. Main Lead (stereo supersaw/FM + delayed vibrato + delay/reverb sends)
    const lead = data.lead[i];
    if (lead) {
      const dur = Math.max(stepSec * 0.9, lead.steps * stepSec * (data.loop ? 0.98 : 1.25));
      const lStyle = inSectionB ? data.leadStyleB : data.leadStyle;
      this.playLeadVoice(
        lead.hz,
        dur,
        lStyle,
        data.leadVol * lead.vel,
        lead.steps,
        barFilter,
        0.04,
        time
      );
    }

    // 4. Countermelody / Harmony Line (primarily lifts Section B choruses)
    const counter = data.counter[i];
    if (counter && this.activeOscCount < this.MAX_MUSIC_OSCS - 2) {
      const dur = Math.max(stepSec * 0.9, counter.steps * stepSec * 0.96);
      this.playLeadVoice(
        counter.hz,
        dur,
        data.counterStyle,
        data.counterVol * counter.vel,
        counter.steps,
        barFilter * 0.95,
        -0.30,
        time
      );
    }

    // 5. Chords & Lush Pads (wide stereo 3- and 4-note voicings through sidechain)
    const chord = data.chord[i];
    if (chord) {
      const dur = Math.max(stepSec * 0.92, chord.steps * stepSec * (data.loop ? 0.98 : 1.32));
      const cStyle = inSectionB ? data.chordStyleB : data.chordStyle;
      this.playChordVoice(
        chord.hz,
        dur,
        cStyle,
        data.chordVol * chord.vel,
        barFilter,
        time
      );
    }

    // 6. Stereo Pluck / Harp / Acid Arp (skips gracefully under extreme Pi voice load)
    const arp = data.arp[i];
    if (arp && this.activeOscCount < this.MAX_MUSIC_OSCS - 2) {
      const dur = Math.max(stepSec * 0.72, arp.steps * stepSec * 0.88);
      this.playArpVoice(
        arp.hz,
        dur,
        data.arpStyle,
        data.arpVol * arp.vel,
        barFilter,
        i,
        time
      );
    }
  }

  // -------------------------------------------------------------------------
  // Voice Lifecycle & Routing Utilities
  // -------------------------------------------------------------------------

  private trackSource(src: AudioScheduledSourceNode, cleanupNode?: AudioNode): void {
    this.activeOscCount++;
    src.onended = () => {
      this.activeOscCount = Math.max(0, this.activeOscCount - 1);
      if (cleanupNode) {
        try {
          cleanupNode.disconnect();
        } catch {
          // Ignore already disconnected node
        }
      }
    };
  }

  private routeMusicVoice(
    node: AudioNode,
    pan: number,
    useSidechain: boolean,
    reverbAmt: number,
    delayAmt: number
  ): AudioNode {
    if (!this.ctx || !this.musicDryGain || !this.sidechainGain) return node;
    const modern = this.mixMode === 'modern';
    const dryTarget = useSidechain && modern ? this.sidechainGain : this.musicDryGain;

    let out: AudioNode = node;
    if (modern && Math.abs(pan) > 0.01 && typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(panner);
      out = panner;
    }

    out.connect(dryTarget);

    if (modern && reverbAmt > 0.01 && this.musicReverbBus) {
      const rSend = this.ctx.createGain();
      rSend.gain.value = reverbAmt;
      out.connect(rSend);
      rSend.connect(this.musicReverbBus);
    }

    if (modern && delayAmt > 0.01 && this.musicDelayBus) {
      const dSend = this.ctx.createGain();
      dSend.gain.value = delayAmt;
      out.connect(dSend);
      dSend.connect(this.musicDelayBus);
    }

    return out;
  }

  private triggerSidechain(time: number, depth: number, stepSec: number): void {
    if (this.mixMode !== 'modern' || !this.sidechainGain || depth <= 0.01) return;
    const g = this.sidechainGain.gain;
    const floor = Math.max(0.35, 1 - depth);
    const recover = Math.min(0.18, stepSec * 1.45);
    g.cancelScheduledValues(time);
    g.setValueAtTime(1.0, time);
    g.linearRampToValueAtTime(floor, time + 0.005);
    g.exponentialRampToValueAtTime(1.0, time + recover);
  }

  // -------------------------------------------------------------------------
  // Modern-Retro Hybrid & Classic 16-Bit Instrument Voices
  // -------------------------------------------------------------------------

  private playBassVoice(
    freq: number,
    dur: number,
    style: BassStyle,
    peak: number,
    accent: boolean,
    barFilter: number,
    t: number
  ): void {
    if (!this.ctx || !this.musicDryGain) return;
    const modern = this.mixMode === 'modern';
    const fMod = modern ? barFilter : 1.0;

    // 1. Clean dedicated sub-sine anchor in Modern mode (center dry for tight low end!)
    if (modern && this.activeOscCount < this.MAX_MUSIC_OSCS) {
      const sub = this.ctx.createOscillator();
      const subEnv = this.ctx.createGain();
      sub.type = 'sine';
      const subHz = freq > 98 ? freq * 0.5 : freq;
      sub.frequency.setValueAtTime(subHz, t);

      const subPeak = peak * (style === 'sub_reese' ? 0.62 : 0.48);
      subEnv.gain.setValueAtTime(0.0001, t);
      subEnv.gain.linearRampToValueAtTime(subPeak, t + 0.005);
      subEnv.gain.exponentialRampToValueAtTime(Math.max(0.0005, subPeak * 0.65), t + Math.min(0.08, dur * 0.55));
      subEnv.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      sub.connect(subEnv);
      subEnv.connect(this.musicDryGain);
      this.trackSource(sub, subEnv);
      sub.start(t);
      sub.stop(t + dur + 0.025);
    }

    // 2. Character Bass Voice (Reese / Acid 303 / Slap / Electro-Funk / Rock / Synth)
    if (style === 'sub_reese' && modern) {
      const oscA = this.ctx.createOscillator();
      const oscB = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();

      oscA.type = 'sawtooth';
      oscB.type = 'sawtooth';
      oscA.frequency.setValueAtTime(freq, t);
      oscB.frequency.setValueAtTime(freq, t);
      oscA.detune.setValueAtTime(-14, t);
      oscB.detune.setValueAtTime(14, t);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(1800, 620 * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(220, 340 * fMod), t + dur);
      filter.Q.value = 1.6;

      const bodyPeak = peak * 0.56;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(bodyPeak, t + 0.022);
      env.gain.exponentialRampToValueAtTime(Math.max(0.0005, bodyPeak * 0.72), t + dur * 0.72);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      oscA.connect(filter);
      oscB.connect(filter);
      filter.connect(env);
      const out = this.routeMusicVoice(env, 0, true, 0.14, 0);

      this.trackSource(oscA, out);
      this.trackSource(oscB);
      oscA.start(t);
      oscB.start(t);
      oscA.stop(t + dur + 0.03);
      oscB.stop(t + dur + 0.03);
      return;
    }

    const carrier = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    filter.type = 'lowpass';

    if (style === 'slap' || style === 'electro_funk') {
      carrier.type = modern ? 'sawtooth' : 'triangle';
      mod.type = 'sine';
      mod.frequency.setValueAtTime(freq * 2.0, t);
      const slapAmt = accent ? 4.5 : 3.6;
      modGain.gain.setValueAtTime(freq * slapAmt, t);
      modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.38), t + 0.085);
      const cutStart = Math.min(4600, freq * (accent ? 16 : 12) * fMod);
      filter.frequency.setValueAtTime(cutStart, t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(190, freq * 3.1 * fMod), t + 0.095);
      filter.Q.value = modern ? 2.1 : 1.5;
    } else if (style === 'acid') {
      carrier.type = 'sawtooth';
      mod.type = 'sine';
      mod.frequency.setValueAtTime(freq * 1.0, t);
      modGain.gain.setValueAtTime(freq * (accent ? 4.4 : 3.0), t);
      modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.35), t + 0.09);
      const acidPeak = Math.min(6800, (accent ? 4200 : 2500) * fMod);
      filter.frequency.setValueAtTime(acidPeak, t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(180, 240 * fMod), t + Math.min(0.13, dur));
      filter.Q.value = modern ? (accent ? 8.6 : 6.4) : 5.2;
    } else if (style === 'rock') {
      carrier.type = 'sawtooth';
      mod.type = 'sine';
      mod.frequency.setValueAtTime(freq * 2.0, t);
      modGain.gain.setValueAtTime(freq * (accent ? 3.4 : 2.6), t);
      modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.45), t + 0.075);
      filter.frequency.setValueAtTime(Math.min(3600, 2400 * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(320, 460 * fMod), t + 0.11);
      filter.Q.value = modern ? 1.5 : 1.2;
    } else {
      // warm synth / house bass
      carrier.type = modern ? 'sawtooth' : 'triangle';
      mod.type = 'sine';
      mod.frequency.setValueAtTime(freq * 1.0, t);
      modGain.gain.setValueAtTime(freq * 2.4, t);
      modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.3), t + 0.09);
      filter.frequency.setValueAtTime(Math.min(2800, 1750 * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(220, 340 * fMod), t + 0.11);
      filter.Q.value = modern ? 1.8 : 0.9;
    }

    const bodyPeak = modern ? peak * 0.72 : peak;
    carrier.frequency.setValueAtTime(freq, t);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(bodyPeak, t + 0.005);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0005, bodyPeak * 0.56), t + Math.min(0.075, dur * 0.52));
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(filter);
    filter.connect(env);
    const out = this.routeMusicVoice(env, 0, true, style === 'acid' ? 0.08 : 0.04, 0);

    this.trackSource(carrier, out);
    this.trackSource(mod);
    carrier.start(t);
    mod.start(t);
    carrier.stop(t + dur + 0.025);
    mod.stop(t + dur + 0.025);
  }

  private playLeadVoice(
    freq: number,
    dur: number,
    style: LeadStyle,
    peak: number,
    steps: number,
    barFilter: number,
    pan: number,
    t: number
  ): void {
    if (!this.ctx) return;
    const modern = this.mixMode === 'modern';
    const fMod = modern ? barFilter : 1.0;

    const oscA = this.ctx.createOscillator();
    const oscB = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    let detuneCents = modern ? 9 : 4;
    let attack = 0.01;
    let modRatio = 1.0;
    let modStart = freq * 1.1;
    let modEnd = freq * 0.22;
    let cutoffStart = 4400;
    let cutoffEnd = 1700;
    let filterQ = 1.0;
    let reverbSend = 0.26;
    let delaySend = 0.24;
    let useThirdUnison = false;

    if (style === 'brass') {
      oscA.type = 'sawtooth';
      oscB.type = modern ? 'sawtooth' : 'square';
      detuneCents = modern ? 10 : 4;
      attack = modern ? 0.022 : 0.014;
      modRatio = 1.0;
      modStart = freq * 1.6;
      modEnd = freq * 0.28;
      cutoffStart = 5200;
      cutoffEnd = 1850;
      filterQ = modern ? 1.4 : 0.9;
      reverbSend = 0.28;
      delaySend = 0.22;
      useThirdUnison = true;
    } else if (style === 'supersaw' || style === 'trance') {
      oscA.type = 'sawtooth';
      oscB.type = 'sawtooth';
      detuneCents = modern ? 13 : 6;
      attack = 0.012;
      modRatio = 1.0;
      modStart = freq * 0.7;
      modEnd = freq * 0.16;
      cutoffStart = 6800;
      cutoffEnd = 2600;
      filterQ = modern ? 2.1 : 1.6;
      reverbSend = 0.36;
      delaySend = 0.34;
      useThirdUnison = true;
    } else if (style === 'guitar') {
      oscA.type = 'sawtooth';
      oscB.type = 'square';
      detuneCents = modern ? 8 : 5;
      attack = 0.008;
      modRatio = 2.0;
      modStart = freq * 1.9;
      modEnd = freq * 0.52;
      cutoffStart = 5200;
      cutoffEnd = 2050;
      filterQ = modern ? 2.2 : 1.0;
      reverbSend = 0.24;
      delaySend = 0.20;
      useThirdUnison = true;
    } else if (style === 'hero') {
      oscA.type = modern ? 'sawtooth' : 'square';
      oscB.type = 'triangle';
      detuneCents = modern ? 7 : 4;
      attack = 0.018;
      modRatio = 1.0;
      modStart = freq * 0.75;
      modEnd = freq * 0.16;
      cutoffStart = 4200;
      cutoffEnd = 1750;
      filterQ = 1.1;
      reverbSend = 0.36;
      delaySend = 0.24;
    } else if (style === 'choir_lead') {
      oscA.type = 'sawtooth';
      oscB.type = 'triangle';
      detuneCents = modern ? 11 : 4;
      attack = modern ? 0.065 : 0.016;
      modRatio = 1.0;
      modStart = freq * 0.35;
      modEnd = freq * 0.1;
      cutoffStart = 1850;
      cutoffEnd = 1150;
      filterQ = modern ? 3.2 : 1.0;
      reverbSend = 0.56;
      delaySend = 0.34;
    } else if (style === 'bell') {
      oscA.type = 'triangle';
      oscB.type = 'sine';
      detuneCents = 4;
      attack = 0.006;
      modRatio = 3.0;
      modStart = freq * 2.1;
      modEnd = freq * 0.12;
      cutoffStart = 6800;
      cutoffEnd = 2200;
      reverbSend = 0.44;
      delaySend = 0.38;
    } else {
      // synth
      oscA.type = 'sawtooth';
      oscB.type = 'square';
      detuneCents = modern ? 9 : 4;
      modRatio = 2.0;
      modStart = freq * 1.05;
      modEnd = freq * 0.2;
      cutoffStart = 4600;
      cutoffEnd = 2000;
      reverbSend = 0.28;
      delaySend = 0.28;
    }

    oscA.frequency.setValueAtTime(freq, t);
    oscB.frequency.setValueAtTime(freq, t);
    oscA.detune.setValueAtTime(-detuneCents, t);
    oscB.detune.setValueAtTime(detuneCents, t);

    // Optional 3rd supersaw unison center voice in Modern mode when CPU & voice budget allow
    let oscC: OscillatorNode | null = null;
    if (modern && useThirdUnison && !this.lowCpuMode && this.activeOscCount < this.MAX_MUSIC_OSCS - 5) {
      oscC = this.ctx.createOscillator();
      oscC.type = 'sawtooth';
      oscC.frequency.setValueAtTime(freq, t);
      oscC.detune.setValueAtTime(0, t);
      oscC.connect(filter);
    }

    // Delayed Vibrato LFO on sustained modern notes (steps >= 3) -> living human synth/guitar phrasing!
    let vibOsc: OscillatorNode | null = null;
    if (modern && steps >= 3 && dur >= 0.28 && this.activeOscCount < this.MAX_MUSIC_OSCS - 4) {
      vibOsc = this.ctx.createOscillator();
      const vibGain = this.ctx.createGain();
      vibOsc.type = 'sine';
      vibOsc.frequency.setValueAtTime(5.4, t);
      const vibDepth = style === 'guitar' ? 14 : style === 'choir_lead' ? 11 : 9;
      vibGain.gain.setValueAtTime(0, t);
      vibGain.gain.setValueAtTime(0, t + 0.085);
      vibGain.gain.linearRampToValueAtTime(vibDepth, t + Math.min(dur * 0.65, 0.24));
      vibOsc.connect(vibGain);
      vibGain.connect(oscA.detune);
      vibGain.connect(oscB.detune);
      if (oscC) vibGain.connect(oscC.detune);
    }

    mod.type = 'sine';
    mod.frequency.setValueAtTime(freq * modRatio, t);
    modGain.gain.setValueAtTime(modStart, t);
    modGain.gain.exponentialRampToValueAtTime(Math.max(1, modEnd), t + Math.min(0.14, dur));

    filter.type = modern && style === 'choir_lead' ? 'bandpass' : 'lowpass';
    if (filter.type === 'bandpass') {
      filter.frequency.setValueAtTime(920 * fMod, t);
      filter.frequency.exponentialRampToValueAtTime(720 * fMod, t + dur);
      filter.Q.value = 2.4;
    } else {
      filter.frequency.setValueAtTime(Math.min(12000, cutoffStart * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(420, Math.min(9000, cutoffEnd * fMod)),
        t + Math.min(0.24, dur)
      );
      filter.Q.value = filterQ;
    }

    const normScale = oscC ? 0.44 : 0.56;
    const effPeak = peak * normScale;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(effPeak, t + Math.min(attack, dur * 0.4));
    env.gain.exponentialRampToValueAtTime(
      Math.max(0.0005, effPeak * 0.62),
      t + Math.min(0.18, dur * 0.72)
    );
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur + (modern ? 0.04 : 0));

    mod.connect(modGain);
    modGain.connect(oscA.frequency);
    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(env);
    const out = this.routeMusicVoice(env, pan, false, reverbSend, delaySend);

    const stopAt = t + dur + (modern ? 0.06 : 0.025);
    this.trackSource(oscA, out);
    this.trackSource(oscB);
    this.trackSource(mod);
    oscA.start(t);
    oscB.start(t);
    mod.start(t);
    oscA.stop(stopAt);
    oscB.stop(stopAt);
    mod.stop(stopAt);

    if (oscC) {
      this.trackSource(oscC);
      oscC.start(t);
      oscC.stop(stopAt);
    }
    if (vibOsc) {
      this.trackSource(vibOsc);
      vibOsc.start(t);
      vibOsc.stop(stopAt);
    }
  }

  private playChordVoice(
    freqs: number[],
    dur: number,
    style: ChordStyle,
    peak: number,
    barFilter: number,
    t: number
  ): void {
    if (!this.ctx) return;
    const modern = this.mixMode === 'modern';
    const fMod = modern ? barFilter : 1.0;

    // Trim 4th extension note under heavy polyphony on low-end CPUs
    const maxNotes = this.activeOscCount > this.MAX_MUSIC_OSCS - 6 ? Math.min(3, freqs.length) : freqs.length;
    const notes = freqs.slice(0, maxNotes);

    let oscType: OscillatorType = 'triangle';
    let effDur = dur;
    let attack = 0.008;
    let releaseTail = 0.02;
    let cutoffStart = 2600;
    let cutoffEnd = 1000;
    let filterQ = 1.0;
    let filterType: BiquadFilterType = 'lowpass';
    let reverbSend = 0.30;
    let delaySend = 0.08;
    let detuneSpread = modern ? 8 : 4;

    if (style === 'house') {
      oscType = 'sawtooth';
      effDur = Math.min(dur, 0.26);
      attack = 0.006;
      cutoffStart = 3400;
      cutoffEnd = 920;
      filterQ = 1.4;
      reverbSend = 0.28;
      delaySend = 0.14;
    } else if (style === 'rave') {
      oscType = 'sawtooth';
      effDur = Math.min(dur, 0.18);
      attack = 0.005;
      cutoffStart = 4200;
      cutoffEnd = 1200;
      filterQ = 2.2;
      reverbSend = 0.30;
      delaySend = 0.18;
    } else if (style === 'power_chords') {
      oscType = 'sawtooth';
      effDur = Math.min(dur, 0.32);
      attack = 0.006;
      cutoffStart = 3000;
      cutoffEnd = 980;
      filterQ = 1.8;
      reverbSend = 0.22;
      delaySend = 0.06;
      detuneSpread = modern ? 11 : 4;
    } else if (style === 'organ') {
      oscType = modern ? 'sawtooth' : 'square';
      attack = 0.016;
      releaseTail = modern ? 0.08 : 0.02;
      cutoffStart = 2400;
      cutoffEnd = 1900;
      filterQ = 0.8;
      reverbSend = 0.48;
      delaySend = 0.10;
    } else if (style === 'strings') {
      oscType = modern ? 'sawtooth' : 'triangle';
      attack = modern ? Math.min(0.11, effDur * 0.35) : 0.04;
      releaseTail = modern ? 0.18 : 0.03;
      cutoffStart = 2350;
      cutoffEnd = 1550;
      filterQ = 0.9;
      reverbSend = 0.48;
      delaySend = 0.12;
      detuneSpread = modern ? 11 : 4;
    } else if (style === 'choir_pad') {
      oscType = modern ? 'sawtooth' : 'triangle';
      attack = modern ? Math.min(0.14, effDur * 0.38) : 0.05;
      releaseTail = modern ? 0.22 : 0.04;
      filterType = modern ? 'bandpass' : 'lowpass';
      cutoffStart = modern ? 760 : 1450;
      cutoffEnd = modern ? 620 : 1200;
      filterQ = modern ? 2.2 : 0.6;
      reverbSend = 0.58;
      delaySend = 0.16;
      detuneSpread = modern ? 12 : 4;
    } else if (style === 'pad') {
      oscType = modern ? 'sawtooth' : 'triangle';
      attack = modern ? Math.min(0.10, effDur * 0.35) : 0.05;
      releaseTail = modern ? 0.16 : 0.03;
      cutoffStart = 1850;
      cutoffEnd = 1150;
      filterQ = 0.8;
      reverbSend = 0.46;
      delaySend = 0.14;
      detuneSpread = modern ? 10 : 4;
    } else {
      // stabs
      oscType = modern ? 'sawtooth' : 'triangle';
      effDur = Math.min(dur, 0.28);
      cutoffStart = 2800;
      cutoffEnd = 960;
      filterQ = 1.2;
      reverbSend = 0.26;
      delaySend = 0.12;
    }

    const totalDur = effDur + releaseTail;
    const perNotePeak = (peak * (filterType === 'bandpass' ? 1.55 : 1.0)) / Math.sqrt(notes.length);

    // Spread chord notes across stereo field (-0.55 .. +0.55) in Modern mode!
    notes.forEach((hz, idx) => {
      if (!this.ctx) return;
      const pan =
        modern && notes.length > 1
          ? -0.52 + (idx / (notes.length - 1)) * 1.04
          : 0;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();

      osc.type = oscType;
      osc.frequency.setValueAtTime(hz, t);
      osc.detune.setValueAtTime((idx - (notes.length - 1) * 0.5) * detuneSpread, t);

      filter.type = filterType;
      filter.frequency.setValueAtTime(Math.min(10000, cutoffStart * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(260, Math.min(8000, cutoffEnd * fMod)),
        t + effDur
      );
      filter.Q.value = filterQ;

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(perNotePeak, t + attack);
      if (style === 'organ' || style === 'pad' || style === 'strings' || style === 'choir_pad') {
        env.gain.setValueAtTime(perNotePeak * 0.88, Math.max(t + attack, t + effDur * 0.78));
      }
      env.gain.exponentialRampToValueAtTime(0.0001, t + totalDur);

      osc.connect(filter);
      filter.connect(env);
      const out = this.routeMusicVoice(env, pan, true, reverbSend, delaySend);

      this.trackSource(osc, out);
      osc.start(t);
      osc.stop(t + totalDur + 0.025);
    });

    // Cathedral 16' sub drawbar for organ & warm sub foundation for choir_pad
    if ((style === 'organ' || (style === 'choir_pad' && modern)) && notes.length > 0) {
      const sub = this.ctx.createOscillator();
      const subEnv = this.ctx.createGain();
      sub.type = 'triangle';
      sub.frequency.setValueAtTime(notes[0] * 0.5, t);
      const sp = peak * 0.42;
      subEnv.gain.setValueAtTime(0.0001, t);
      subEnv.gain.linearRampToValueAtTime(sp, t + attack);
      subEnv.gain.exponentialRampToValueAtTime(0.0001, t + totalDur);
      sub.connect(subEnv);
      const out = this.routeMusicVoice(subEnv, 0, true, reverbSend * 0.7, 0);
      this.trackSource(sub, out);
      sub.start(t);
      sub.stop(t + totalDur + 0.025);
    }
  }

  private playArpVoice(
    freq: number,
    dur: number,
    style: ArpStyle,
    peak: number,
    barFilter: number,
    stepIndex: number,
    t: number
  ): void {
    if (!this.ctx) return;
    const modern = this.mixMode === 'modern';
    const fMod = modern ? barFilter : 1.0;

    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    let cutoffStart = 4200;
    let cutoffEnd = 700;
    let q = 1.4;
    let reverbSend = 0.28;
    let delaySend = 0.42;

    if (style === 'harp') {
      osc.type = 'triangle';
      cutoffStart = 5200;
      cutoffEnd = 1200;
      reverbSend = 0.44;
      delaySend = 0.40;
    } else if (style === 'acid_seq') {
      osc.type = 'sawtooth';
      cutoffStart = 4600;
      cutoffEnd = 520;
      q = modern ? 4.8 : 1.5;
      reverbSend = 0.24;
      delaySend = 0.36;
    } else if (style === 'bell_sparkle') {
      osc.type = 'sine';
      cutoffStart = 7200;
      cutoffEnd = 2200;
      reverbSend = 0.48;
      delaySend = 0.46;
    } else if (style === 'counter_lead') {
      osc.type = modern ? 'sawtooth' : 'triangle';
      cutoffStart = 3800;
      cutoffEnd = 1100;
      q = 1.6;
      reverbSend = 0.32;
      delaySend = 0.28;
    } else {
      // pluck
      osc.type = modern ? 'sawtooth' : 'triangle';
      cutoffStart = 3900;
      cutoffEnd = 640;
      q = 1.8;
      reverbSend = 0.28;
      delaySend = 0.44;
    }

    osc.frequency.setValueAtTime(freq, t);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(11000, cutoffStart * fMod), t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(260, cutoffEnd * fMod), t + Math.min(0.09, dur));
    filter.Q.value = q;

    const effPeak = modern && osc.type === 'sawtooth' ? peak * 0.85 : peak;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(effPeak, t + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(filter);
    filter.connect(env);
    // Alternating L/R stereo shimmer on arps!
    const pan = modern ? (stepIndex % 2 === 0 ? -0.42 : 0.42) : 0;
    const out = this.routeMusicVoice(env, pan, true, reverbSend, delaySend);

    this.trackSource(osc, out);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  // -------------------------------------------------------------------------
  // 10-Piece Modern-Retro Layered Drum Kit (K, k, S, s, P, h, H, T, t, C, R)
  // -------------------------------------------------------------------------

  private triggerDrum(
    ch: string,
    time: number,
    stepIndex: number,
    data: TrackData,
    stepSec: number
  ): void {
    switch (ch) {
      case 'K':
        this.playKick(time, 0.42, data.kickStyle, true, data.sidechainDepth, stepSec);
        break;
      case 'k':
        this.playKick(time, 0.22, data.kickStyle, false, 0, stepSec);
        break;
      case 'S':
        this.playSnare(time, 0.27, false);
        break;
      case 's':
        this.playSnare(time, 0.11, true);
        break;
      case 'P':
        this.playClap(time, 0.21);
        break;
      case 'h': {
        const accent = stepIndex % 4 === 0 ? 1.15 : stepIndex % 2 === 0 ? 0.92 : 0.72;
        this.playHat(time, 0.072 * accent, 0.034, 8000, -0.22, false);
        break;
      }
      case 'H':
        this.playHat(time, 0.082, 0.155, 6800, 0.24, true);
        break;
      case 'R':
        this.playHat(time, 0.056, 0.085, 9200, 0.30, true);
        break;
      case 'T': {
        const pan = stepIndex % 3 === 0 ? -0.42 : stepIndex % 3 === 1 ? 0 : 0.42;
        this.playTom(time, stepIndex % 2 === 0 ? 235 : 180, 0.26, pan);
        break;
      }
      case 't':
        this.playTom(time, 128, 0.28, 0.46);
        break;
      case 'C':
        this.playCrash(time, 0.165);
        break;
    }
  }

  private playKick(
    time: number,
    peak: number,
    style: KickStyle,
    triggerDuck: boolean,
    sidechainDepth: number,
    stepSec: number
  ): void {
    if (!this.ctx || !this.musicDryGain) return;
    const modern = this.mixMode === 'modern';

    if (triggerDuck && modern) {
      this.triggerSidechain(time, sidechainDepth, stepSec);
    }

    const startHz = style === 'techno' ? 162 : style === 'rock' ? 178 : style === 'soft' ? 128 : 168;
    const endHz = style === 'techno' ? 40 : style === 'rock' ? 48 : style === 'soft' ? 44 : 44;
    const tailSec = style === 'techno' ? 0.185 : style === 'rock' ? 0.125 : style === 'soft' ? 0.16 : 0.145;
    const effPeak = style === 'soft' ? peak * 0.78 : peak;

    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startHz, time);
    osc.frequency.exponentialRampToValueAtTime(endHz, time + (style === 'techno' ? 0.055 : 0.075));

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(effPeak, time + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, time + tailSec);

    osc.connect(env);
    env.connect(this.musicDryGain);
    this.trackSource(osc, env);
    osc.start(time);
    osc.stop(time + tailSec + 0.02);

    // Snappy beater transient click (cuts through laptop & handheld Pi speakers!)
    const click = this.ctx.createOscillator();
    const cEnv = this.ctx.createGain();
    click.type = 'triangle';
    click.frequency.setValueAtTime(modern ? 420 : 280, time);
    click.frequency.exponentialRampToValueAtTime(75, time + 0.018);
    cEnv.gain.setValueAtTime(0.0001, time);
    cEnv.gain.linearRampToValueAtTime(effPeak * (style === 'soft' ? 0.18 : 0.36), time + 0.0015);
    cEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.026);
    click.connect(cEnv);
    cEnv.connect(this.musicDryGain);
    this.trackSource(click, cEnv);
    click.start(time);
    click.stop(time + 0.032);
  }

  private playSnare(time: number, peak: number, ghost: boolean): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const modern = this.mixMode === 'modern';
    const noiseDur = ghost ? 0.065 : modern ? 0.145 : 0.115;

    // 1. Snare wire crack (bandpass noise + modern gated reverb tail!)
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(modern ? 2350 : 1950, time);
    filter.Q.value = modern ? 0.72 : 0.85;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.002);
    if (modern && !ghost) {
      // Classic 80s/SoR4 gated snare punch contour
      env.gain.setValueAtTime(peak * 0.55, time + 0.055);
    }
    env.gain.exponentialRampToValueAtTime(0.0001, time + noiseDur);

    src.connect(filter);
    filter.connect(env);
    const out = this.routeMusicVoice(env, 0, false, ghost ? 0.12 : 0.42, 0);
    this.trackSource(src, out);
    src.start(time);
    src.stop(time + noiseDur + 0.02);

    // 2. Woody/punchy snare shell body
    const body = this.ctx.createOscillator();
    const bEnv = this.ctx.createGain();
    body.type = modern ? 'sine' : 'triangle';
    body.frequency.setValueAtTime(modern ? 228 : 215, time);
    body.frequency.exponentialRampToValueAtTime(112, time + 0.055);
    bEnv.gain.setValueAtTime(0.0001, time);
    bEnv.gain.linearRampToValueAtTime(peak * 0.62, time + 0.002);
    bEnv.gain.exponentialRampToValueAtTime(0.0001, time + (ghost ? 0.048 : 0.078));
    body.connect(bEnv);
    const bOut = this.routeMusicVoice(bEnv, 0, false, ghost ? 0.05 : 0.16, 0);
    this.trackSource(body, bOut);
    body.start(time);
    body.stop(time + 0.09);
  }

  private playClap(time: number, peak: number): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const modern = this.mixMode === 'modern';
    const offsets = modern ? [0, 0.009, 0.019, 0.028] : [0, 0.011, 0.022];

    for (let k = 0; k < offsets.length; k++) {
      const st = time + offsets[k];
      const last = k === offsets.length - 1;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(modern ? 1380 : 1450, st);
      filter.Q.value = 1.5;
      const env = this.ctx.createGain();
      const tail = last ? (modern ? 0.14 : 0.12) : 0.018;
      env.gain.setValueAtTime(0.0001, st);
      env.gain.linearRampToValueAtTime(peak * (last ? 1 : 0.7), st + 0.002);
      env.gain.exponentialRampToValueAtTime(0.0001, st + tail);

      src.connect(filter);
      filter.connect(env);
      const pan = modern ? (k % 2 === 0 ? -0.18 : 0.18) : 0;
      const out = this.routeMusicVoice(env, pan, false, last ? 0.36 : 0.1, 0);
      this.trackSource(src, out);
      src.start(st);
      src.stop(st + tail + 0.015);
    }
  }

  private playHat(
    time: number,
    peak: number,
    dur: number,
    cutoff: number,
    pan: number,
    open: boolean
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const modern = this.mixMode === 'modern';

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(cutoff, time);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(filter);
    filter.connect(env);
    const out = this.routeMusicVoice(env, pan, false, open ? 0.18 : 0.06, 0);
    this.trackSource(src, out);
    src.start(time);
    src.stop(time + dur + 0.015);

    // Lightweight metallic 808/909 shimmer partial in Modern mode (when voice budget allows)
    if (modern && !this.lowCpuMode && this.activeOscCount < this.MAX_MUSIC_OSCS - 4) {
      const m1 = this.ctx.createOscillator();
      const m2 = this.ctx.createOscillator();
      const hpf = this.ctx.createBiquadFilter();
      const mEnv = this.ctx.createGain();
      m1.type = 'square';
      m2.type = 'square';
      m1.frequency.setValueAtTime(312, time);
      m2.frequency.setValueAtTime(468, time);
      hpf.type = 'highpass';
      hpf.frequency.setValueAtTime(7200, time);
      mEnv.gain.setValueAtTime(0.0001, time);
      mEnv.gain.linearRampToValueAtTime(peak * 0.28, time + 0.002);
      mEnv.gain.exponentialRampToValueAtTime(0.0001, time + dur * 0.85);
      m1.connect(hpf);
      m2.connect(hpf);
      hpf.connect(mEnv);
      const mOut = this.routeMusicVoice(mEnv, pan, false, open ? 0.14 : 0.04, 0);
      this.trackSource(m1, mOut);
      this.trackSource(m2);
      m1.start(time);
      m2.start(time);
      m1.stop(time + dur + 0.015);
      m2.stop(time + dur + 0.015);
    }
  }

  private playTom(time: number, startHz: number, peak: number, pan: number): void {
    if (!this.ctx) return;
    const modern = this.mixMode === 'modern';
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = modern ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(startHz, time);
    osc.frequency.exponentialRampToValueAtTime(startHz * 0.42, time + 0.14);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.0025);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.165);
    osc.connect(env);
    const out = this.routeMusicVoice(env, pan, false, 0.28, 0);
    this.trackSource(osc, out);
    osc.start(time);
    osc.stop(time + 0.185);
  }

  private playCrash(time: number, peak: number): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const modern = this.mixMode === 'modern';
    const dur = modern ? 0.62 : 0.42;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(modern ? 5200 : 4800, time);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(filter);
    filter.connect(env);
    const out = this.routeMusicVoice(env, 0.34, false, 0.38, 0.12);
    this.trackSource(src, out);
    src.start(time);
    src.stop(time + dur + 0.03);
  }
}

export const fmSynth = new FmSynthEngine();
