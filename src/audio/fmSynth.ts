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
 * Streets of Grump — Modern-Retro Hybrid Web Audio Engine (v1.2 Wave 3, Zero External Audio Files)
 *
 * Dual-mode architecture controlled live via `fmSynth.setMixMode('modern' | 'classic')`:
 * - 'modern' (default): Dedicated music glue saturator pre-musicGain (SFX bypasses for clean
 *   transient punch), velvety procedural 1.15s stereo plate/hall IR reverb, HPF-cleaned tempo-synced
 *   stereo ping-pong delay (zero-Doppler track switch flush), smooth kick-triggered sidechain pump,
 *   expressive analog brass bloom / clean 3-osc supersaw / cabinet-EQ synth-guitar / warm formant
 *   choir / DX7 crystal bell / 303-acid voices, layered 10-piece drums, and 45 combat/UI SFX.
 * - 'classic': Authentic dry punchy 16-bit Sega Genesis YM2612-style 2-op FM rendition (sine-carrier
 *   high-index FM slap bass, 2-osc FM brass/bell/leads, crisp pulse/FM chords, tight Genesis FM drums,
 *   9.8kHz DAC lowpass) for instant zero-click live A/B comparison.
 *
 * Engineered for Raspberry Pi Zero 2 W & browsers: single shared ConvolverNode + Delay pair,
 * shared L/R chord buses, 1-source multi-spike claps, 34/22 adaptive voice cap, Pause Menu 650Hz
 * lowpass muffling (`setPausedMuffle`), dynamic 3-tier combat music intensity (`setCombatIntensity`),
 * and `piPerformanceMode` low-CPU hook (`setLowCpuMode`).
 */

export type AudioMixMode = 'modern' | 'classic';
export type CombatIntensityLevel = 0 | 1 | 2;

const NON_COMBAT_TRACKS = new Set<string>([
  'title',
  'select',
  'cutscene',
  'stage_clear',
  'game_over',
  'victory_ending',
  'corvid_sanctuary'
]);

export interface PlaybackPosition {
  bar: number;
  totalBars: number;
  section: 'A' | 'B';
  step: number;
  playing: boolean;
}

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

  private musicGain: GainNode | null = null;
  private musicFadeGain: GainNode | null = null;
  private musicPauseGain: GainNode | null = null;
  private musicMixFilter: BiquadFilterNode | null = null;
  private musicSparkleFilter: BiquadFilterNode | null = null;
  private musicSaturator: WaveShaperNode | null = null;
  private musicLowShelf: BiquadFilterNode | null = null;
  private musicDryGain: GainNode | null = null;
  private musicDrumBus: GainNode | null = null;
  private sidechainGain: GainNode | null = null;

  private musicReverbBus: GainNode | null = null;
  private musicReverbSend: GainNode | null = null;
  private reverbPreHpf: BiquadFilterNode | null = null;
  private reverbConvolver: ConvolverNode | null = null;
  private reverbReturn: GainNode | null = null;

  private musicDelayBus: GainNode | null = null;
  private musicDelaySend: GainNode | null = null;
  private delayPreHpf: BiquadFilterNode | null = null;
  private delayL: DelayNode | null = null;
  private delayR: DelayNode | null = null;
  private delayFbL: GainNode | null = null;
  private delayFbR: GainNode | null = null;

  private sfxGain: GainNode | null = null;
  private sfxReverbBus: GainNode | null = null;
  private sfxReverbSend: GainNode | null = null;

  // Sequencer & Lifecycle State
  private timer: number | null = null;
  private step = 0;
  private lastRenderedStep = 0;
  private nextNoteTime = 0;
  private currentTrack: string | null = null;
  private trackStartMs = 0;
  private muted = false;
  private pausedMuffle = false;
  private combatIntensity: CombatIntensityLevel = 0;
  private musicVol = 0.36;
  private sfxVol = 0.65;
  private mixMode: AudioMixMode = 'modern';

  // Sidechain envelope tracking (zero-click double-kick protection)
  private sidechainStartTime = 0;
  private sidechainEndTime = 0;
  private sidechainFloor = 1;

  // Polyphony & Raspberry Pi Zero 2 W Performance Guardrails
  private activeOscCount = 0;
  private readonly MAX_MUSIC_OSCS_NORMAL = 34;
  private readonly MAX_MUSIC_OSCS_LOW_CPU = 22;
  private driftStrikes = 0;
  private forcedLowCpu = false;
  private autoLowCpu = false;
  private pausedByVisibility = false;
  private visibilityBound = false;

  private isLowCpu(): boolean {
    return this.forcedLowCpu || this.autoLowCpu;
  }

  private getMaxMusicOscs(): number {
    return this.isLowCpu() ? this.MAX_MUSIC_OSCS_LOW_CPU : this.MAX_MUSIC_OSCS_NORMAL;
  }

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
    this.softClipCurve = this.createSoftClipCurve(1.35);

    // 1. Output Stage: Master Protective Limiter -> Master Gain -> Analyser (fftSize=64) -> Destination
    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 1;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 64;
    this.analyser.smoothingTimeConstant = 0.74;

    this.masterGain.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    // Transparent protective limiter (leaves headroom for crisp SFX transients without pumping music)
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -6;
    this.compressor.knee.value = 6;
    this.compressor.ratio.value = 4.0;
    this.compressor.attack.value = 0.003;
    this.compressor.release.value = 0.12;
    this.compressor.connect(this.masterGain);

    // 2. Music Bus Chain:
    //    Sidechain / DrumBus -> DryGain -> LowShelf -> MusicSaturator -> SparkleFilter -> MixFilter -> PauseGain -> FadeGain -> MusicGain -> Compressor
    //    (Saturator sits pre-musicGain so Music Vol never changes distortion & SFX never intermodulate with music!)
    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = this.musicVol;
    this.musicGain.connect(this.compressor);

    this.musicFadeGain = ctx.createGain();
    this.musicFadeGain.gain.value = 1;
    this.musicFadeGain.connect(this.musicGain);

    this.musicPauseGain = ctx.createGain();
    this.musicPauseGain.gain.value = this.pausedMuffle ? 0.63 : 1.0;
    this.musicPauseGain.connect(this.musicFadeGain);

    this.musicMixFilter = ctx.createBiquadFilter();
    this.musicMixFilter.type = 'lowpass';
    this.musicMixFilter.frequency.value = this.getTargetMixFilterFreq();
    this.musicMixFilter.Q.value = this.pausedMuffle ? 0.9 : 0.55;
    this.musicMixFilter.connect(this.musicPauseGain);

    this.musicSparkleFilter = ctx.createBiquadFilter();
    this.musicSparkleFilter.type = 'highshelf';
    this.musicSparkleFilter.frequency.value = 3800;
    this.musicSparkleFilter.gain.value = this.getIntensitySparkleDb();
    this.musicSparkleFilter.connect(this.musicMixFilter);

    this.musicSaturator = ctx.createWaveShaper();
    this.musicSaturator.oversample = 'none';
    this.musicSaturator.curve = this.mixMode === 'modern' ? this.softClipCurve : null;
    this.musicSaturator.connect(this.musicSparkleFilter);

    this.musicLowShelf = ctx.createBiquadFilter();
    this.musicLowShelf.type = 'lowshelf';
    this.musicLowShelf.frequency.value = 95;
    this.musicLowShelf.gain.value = this.mixMode === 'modern' ? 2.2 : 0;
    this.musicLowShelf.connect(this.musicSaturator);

    this.musicDryGain = ctx.createGain();
    this.musicDryGain.gain.value = 1;
    this.musicDryGain.connect(this.musicLowShelf);

    this.musicDrumBus = ctx.createGain();
    this.musicDrumBus.gain.value = this.getIntensityDrumGain();
    this.musicDrumBus.connect(this.musicDryGain);

    this.sidechainGain = ctx.createGain();
    this.sidechainGain.gain.value = 1;
    this.sidechainGain.connect(this.musicDryGain);

    // 3. Shared Procedural Stereo Plate/Hall Reverb Send (single ConvolverNode for Pi Zero 2 W!)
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
    this.reverbReturn.connect(this.compressor);

    this.musicReverbBus = ctx.createGain();
    this.musicReverbBus.gain.value = 1;
    this.musicReverbSend = ctx.createGain();
    this.musicReverbSend.gain.value = 0;
    this.musicReverbBus.connect(this.musicReverbSend);
    this.musicReverbSend.connect(this.reverbPreHpf);

    // 4. Shared Tempo-Synced Stereo Ping-Pong Delay Send (280Hz pre-HPF, damped feedback, returns pre-MixFilter)
    this.musicDelayBus = ctx.createGain();
    this.musicDelayBus.gain.value = 1;
    this.musicDelaySend = ctx.createGain();
    this.musicDelaySend.gain.value = 0;

    this.delayPreHpf = ctx.createBiquadFilter();
    this.delayPreHpf.type = 'highpass';
    this.delayPreHpf.frequency.value = 280;
    this.delayPreHpf.Q.value = 0.7;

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

    this.delayFbL = ctx.createGain();
    this.delayFbL.gain.value = 0.26;
    this.delayFbR = ctx.createGain();
    this.delayFbR.gain.value = 0.24;

    this.musicDelayBus.connect(this.musicDelaySend);
    this.musicDelaySend.connect(this.delayPreHpf);
    this.delayPreHpf.connect(this.delayL);
    this.delayL.connect(lpfL);
    lpfL.connect(this.delayFbL);
    this.delayFbL.connect(this.delayR);
    this.delayR.connect(lpfR);
    lpfR.connect(this.delayFbR);
    this.delayFbR.connect(this.delayL);

    // Return stereo delay into musicSaturator (skips lowShelf bass boost, stays filtered by musicMixFilter on pause!)
    this.connectPannedStatic(ctx, lpfL, this.musicSaturator, -0.65);
    this.connectPannedStatic(ctx, lpfR, this.musicSaturator, 0.65);

    // 5. SFX Bus (dry bypasses musicSaturator for razor-sharp transient punch + clean shared room reverb)
    this.sfxGain = ctx.createGain();
    this.sfxGain.gain.value = this.sfxVol;
    this.sfxGain.connect(this.compressor);

    this.sfxReverbBus = ctx.createGain();
    this.sfxReverbBus.gain.value = 1;
    this.sfxReverbSend = ctx.createGain();
    this.sfxReverbSend.gain.value = this.mixMode === 'modern' ? this.sfxVol * 0.26 : 0;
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
   * Procedural 1.15s velvety stereo plate/hall impulse response:
   * 12ms pre-delay, smooth 1.4ms Hann-windowed decorrelated L/R early reflection clusters
   * (zero harsh Dirac comb-pings under ConvolverNode normalization!), and warm HF-damped tail.
   */
  private createStereoReverbIR(ctx: AudioContext, durationSec: number): AudioBuffer {
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * durationSec);
    const buf = ctx.createBuffer(2, len, sr);
    const preDelay = Math.floor(sr * 0.012);
    const tapWidth = Math.max(8, Math.floor(sr * 0.0014));

    const earlyTapsL = [0.014, 0.022, 0.031, 0.041, 0.052];
    const earlyTapsR = [0.017, 0.026, 0.036, 0.046, 0.057];

    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      const taps = ch === 0 ? earlyTapsL : earlyTapsR;
      for (let k = 0; k < taps.length; k++) {
        const baseIdx = Math.floor(taps[k] * sr);
        const amp = (k % 2 === 0 ? 1 : -1) * (0.15 - k * 0.022);
        for (let j = 0; j < tapWidth && baseIdx + j < len; j++) {
          const w = 0.5 * (1 - Math.cos((2 * Math.PI * j) / Math.max(1, tapWidth - 1)));
          const micro = 0.65 + 0.35 * (Math.random() * 2 - 1);
          data[baseIdx + j] += amp * w * micro;
        }
      }

      let lp = 0;
      const tailLen = Math.max(1, len - preDelay);
      for (let i = preDelay; i < len; i++) {
        const norm = (i - preDelay) / tailLen;
        const env = Math.pow(1 - norm, 2.2) * Math.exp(-3.0 * norm);
        const white = Math.random() * 2 - 1;
        // Progressive warm damping as tail decays
        const damp = 0.64 + norm * 0.26;
        lp = lp * damp + white * (1 - damp);
        data[i] += lp * env * 0.55;
      }

      let maxAbs = 0.001;
      for (let i = 0; i < len; i++) {
        const a = Math.abs(data[i]);
        if (a > maxAbs) maxAbs = a;
      }
      const scale = 0.65 / maxAbs;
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
        if (this.musicDelaySend) this.musicDelaySend.gain.setTargetAtTime(0, now, 0.02);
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
  // Public Control API (100% Backwards-Compatible + Wave 2 Pause Muffle & Pi Mode)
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

  /**
   * Iconic arcade Pause Menu warm lowpass muffle:
   * smoothly dips musicMixFilter to 650Hz & musicPauseGain to -4dB (0.63)
   * while keeping Pause UI SFX crisp & full-bandwidth!
   */
  public setPausedMuffle(paused: boolean): void {
    if (this.pausedMuffle === paused) return;
    this.pausedMuffle = paused;
    this.applyMixModeParams(true, 0.055);
  }

  /**
   * Dynamic combat music intensity tier for real-time arcade momentum:
   * - `0`: Normal groove (1.00x cutoff, normal drive & drum bus)
   * - `1`: High combo (>=10 hits) or Boss wave (1.08x brightness / sparkle + +4% drum punch)
   * - `2`: Boss Phase 2 / OGRE UNLEASHED / GRUMP GOD! (>=18 hits) (1.16x brightness + +8% drums + reverb air lift)
   * Smoothly ramped via 0.18s `setTargetAtTime` (zero clicks); interacts cleanly with pause muffle
   * and Modern/Classic mix modes, and auto-resets to `0` on `stopMusic()` or non-combat tracks.
   */
  public setCombatIntensity(level: CombatIntensityLevel): void {
    const next: CombatIntensityLevel = level >= 2 ? 2 : level <= 0 ? 0 : 1;
    if (this.combatIntensity === next) return;
    this.combatIntensity = next;
    this.applyMixModeParams(true, 0.18);
  }

  public getCombatIntensity(): CombatIntensityLevel {
    return this.combatIntensity;
  }

  private getIntensityCutoffMultiplier(): number {
    return this.combatIntensity === 2 ? 1.16 : this.combatIntensity === 1 ? 1.08 : 1.0;
  }

  private getIntensityDrumGain(): number {
    if (this.pausedMuffle) return 1.0;
    return this.combatIntensity === 2 ? 1.08 : this.combatIntensity === 1 ? 1.04 : 1.0;
  }

  private getIntensitySparkleDb(): number {
    if (this.pausedMuffle || this.mixMode !== 'modern') return 0;
    return this.combatIntensity === 2 ? 2.6 : this.combatIntensity === 1 ? 1.4 : 0;
  }

  private getIntensityReverbLift(): number {
    if (this.pausedMuffle || this.mixMode !== 'modern') return 1.0;
    return this.combatIntensity === 2 ? 1.14 : 1.0;
  }

  private getTargetMixFilterFreq(): number {
    if (this.pausedMuffle) return 650;
    if (this.mixMode !== 'modern') return 9800;
    const nyquistCap = this.ctx ? Math.min(21500, this.ctx.sampleRate * 0.49) : 21500;
    return Math.min(nyquistCap, 18500 * this.getIntensityCutoffMultiplier());
  }

  /**
   * Wires `piPerformanceMode` (Raspberry Pi Zero 2 W) directly into the audio engine
   * to trim optional 3rd-unison/metallic-hat voices and tighten polyphony cap to 22.
   */
  public setLowCpuMode(enabled: boolean): void {
    if (this.forcedLowCpu === enabled) return;
    this.forcedLowCpu = enabled;
    if (!enabled) {
      this.autoLowCpu = false;
      this.driftStrikes = 0;
    }
    this.applyMixModeParams(true);
  }

  /**
   * Returns current 1-indexed bar, total bars, Section A/B indicator, 0-indexed step, and playing state
   * for Dev Studio Jukebox progress pill & dynamic gameplay telemetry.
   */
  public getPlaybackPosition(): PlaybackPosition {
    const data = this.currentTrack ? TRACKS[this.currentTrack] : null;
    const playing = this.isPlaying();
    if (!data || !playing) {
      return {
        bar: 1,
        totalBars: data ? data.bars : 8,
        section: 'A',
        step: 0,
        playing: false
      };
    }
    const step = Math.max(0, Math.min(data.length - 1, this.lastRenderedStep));
    const barIdx = Math.floor(step / 16);
    const section: 'A' | 'B' = data.bars >= 4 && barIdx >= Math.floor(data.bars / 2) ? 'B' : 'A';
    return {
      bar: barIdx + 1,
      totalBars: data.bars,
      section,
      step,
      playing: true
    };
  }

  private applyMixModeParams(smooth: boolean, overrideTc?: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const tc = overrideTc ?? (smooth ? 0.022 : 0.002);
    const modern = this.mixMode === 'modern';
    const track = this.currentTrack ? TRACKS[this.currentTrack] : null;
    const reverbMix = track ? track.reverbMix : 0.34;
    const delayMix = track ? track.delayMix : 0.24;
    const pauseWetScale = this.pausedMuffle ? 0.24 : 1.0;

    if (this.musicSaturator) {
      this.musicSaturator.curve = modern ? this.softClipCurve : null;
    }
    if (this.musicMixFilter) {
      const targetFreq = this.getTargetMixFilterFreq();
      const targetQ = this.pausedMuffle ? 0.9 : 0.55;
      this.musicMixFilter.frequency.setTargetAtTime(targetFreq, now, tc);
      this.musicMixFilter.Q.setTargetAtTime(targetQ, now, tc);
    }
    if (this.musicSparkleFilter) {
      this.musicSparkleFilter.gain.setTargetAtTime(this.getIntensitySparkleDb(), now, tc);
    }
    if (this.musicDrumBus) {
      this.musicDrumBus.gain.setTargetAtTime(this.getIntensityDrumGain(), now, tc);
    }
    if (this.musicPauseGain) {
      this.musicPauseGain.gain.setTargetAtTime(this.pausedMuffle ? 0.63 : 1.0, now, tc);
    }
    if (this.musicLowShelf) {
      this.musicLowShelf.gain.setTargetAtTime(modern ? 2.2 : 0, now, tc);
    }
    if (this.musicReverbSend) {
      const val =
        modern && !this.pausedByVisibility && this.currentTrack
          ? reverbMix * this.musicVol * 0.54 * pauseWetScale * this.getIntensityReverbLift()
          : 0;
      this.musicReverbSend.gain.setTargetAtTime(val, now, tc);
    }
    if (this.musicDelaySend) {
      const val =
        modern && !this.pausedByVisibility && this.currentTrack
          ? delayMix * 0.44 * pauseWetScale
          : 0;
      this.musicDelaySend.gain.setTargetAtTime(val, now, tc);
    }
    if (this.sfxReverbSend) {
      this.sfxReverbSend.gain.setTargetAtTime(modern ? this.sfxVol * 0.26 : 0, now, tc);
    }
    if (!modern && this.sidechainGain) {
      this.sidechainGain.gain.cancelScheduledValues(now);
      this.sidechainGain.gain.setTargetAtTime(1, now, tc);
      this.sidechainEndTime = 0;
    }
  }

  private syncTempoDelay(bpm: number, flushFeedback = false): void {
    if (!this.ctx || !this.delayL || !this.delayR) return;
    const now = this.ctx.currentTime;
    const beatSec = 60 / Math.max(60, bpm);
    const leftSec = Math.max(0.12, Math.min(0.65, beatSec * 0.75)); // Dotted 8th
    const rightSec = Math.max(0.10, Math.min(0.55, beatSec * 0.5)); // Straight 8th

    if (flushFeedback && this.delayFbL && this.delayFbR) {
      // Zero feedback loop before snapping delay times so old track audio never Doppler-warps!
      this.delayFbL.gain.cancelScheduledValues(now);
      this.delayFbR.gain.cancelScheduledValues(now);
      this.delayFbL.gain.setValueAtTime(0, now);
      this.delayFbR.gain.setValueAtTime(0, now);
      this.delayL.delayTime.cancelScheduledValues(now);
      this.delayR.delayTime.cancelScheduledValues(now);
      this.delayL.delayTime.setValueAtTime(leftSec, now + 0.015);
      this.delayR.delayTime.setValueAtTime(rightSec, now + 0.015);
      this.delayFbL.gain.setTargetAtTime(0.26, now + 0.04, 0.02);
      this.delayFbR.gain.setTargetAtTime(0.24, now + 0.04, 0.02);
    } else {
      this.delayL.delayTime.setTargetAtTime(leftSec, now, 0.03);
      this.delayR.delayTime.setTargetAtTime(rightSec, now, 0.03);
    }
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
    if (NON_COMBAT_TRACKS.has(track)) {
      this.combatIntensity = 0;
    }
    this.trackStartMs = performance.now();
    this.step = 0;
    this.lastRenderedStep = 0;
    this.nextNoteTime = 0;
    this.driftStrikes = 0;
    this.autoLowCpu = false;

    if (this.ctx) {
      const now = this.ctx.currentTime;
      this.syncTempoDelay(data.bpm, true);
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
    this.lastRenderedStep = 0;
    this.sidechainEndTime = 0;
    if (!switching) {
      this.combatIntensity = 0;
    }

    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (!switching) {
        if (this.musicFadeGain) {
          this.musicFadeGain.gain.setTargetAtTime(0.0001, now, 0.02);
        }
        if (this.musicMixFilter) {
          this.musicMixFilter.frequency.setTargetAtTime(this.getTargetMixFilterFreq(), now, 0.18);
        }
        if (this.musicSparkleFilter) {
          this.musicSparkleFilter.gain.setTargetAtTime(this.getIntensitySparkleDb(), now, 0.18);
        }
        if (this.musicDrumBus) {
          this.musicDrumBus.gain.setTargetAtTime(this.getIntensityDrumGain(), now, 0.18);
        }
      }
      if (this.musicReverbSend) {
        this.musicReverbSend.gain.setTargetAtTime(0, now, 0.018);
      }
      if (this.musicDelaySend) {
        this.musicDelaySend.gain.setTargetAtTime(0, now, 0.008);
      }
      if (this.delayFbL && this.delayFbR) {
        this.delayFbL.gain.setTargetAtTime(0, now, 0.006);
        this.delayFbR.gain.setTargetAtTime(0, now, 0.006);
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
        this.autoLowCpu = true;
      }
      this.nextNoteTime = now + 0.02;
    } else if (now - this.nextNoteTime > 0.08) {
      this.driftStrikes++;
      if (this.driftStrikes >= 4) {
        this.autoLowCpu = true;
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
      this.lastRenderedStep = this.step;
      this.renderStep(data, this.step, this.nextNoteTime + swingOffset, stepSec);
      this.step++;
      this.nextNoteTime += stepSec;
    }
  }

  private renderStep(data: TrackData, i: number, time: number, stepSec: number): void {
    if (!this.musicDryGain || !this.sidechainGain) return;

    const maxOscs = this.getMaxMusicOscs();
    const barIndex = Math.floor(i / 16);
    const inSectionB = data.bars >= 4 && barIndex >= Math.floor(data.bars / 2);
    const baseBarFilter =
      data.sectionFilter[barIndex % data.sectionFilter.length] ?? 1.0;
    const barFilter =
      this.mixMode === 'modern' && !this.pausedMuffle
        ? baseBarFilter * this.getIntensityCutoffMultiplier()
        : baseBarFilter;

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

    // 3. Main Lead (expressive modern analog/FM or crisp 2-op Genesis FM)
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

    // 4. Countermelody / Harmony Line (lifted Section B choruses & call-and-response)
    const counter = data.counter[i];
    if (counter && this.activeOscCount < maxOscs - 2) {
      const dur = Math.max(stepSec * 0.9, counter.steps * stepSec * 0.96);
      this.playLeadVoice(
        counter.hz,
        dur,
        data.counterStyle,
        data.counterVol * counter.vel,
        counter.steps,
        barFilter * 0.95,
        -0.32,
        time
      );
    }

    // 5. Chords & Lush Pads (shared L/R stereo bus in Modern, mono FM in Classic)
    const chord = data.chord[i];
    if (chord) {
      const dur = Math.max(stepSec * 0.92, chord.steps * stepSec * (data.loop ? 0.96 : 1.28));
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

    // 6. Stereo Pluck / Harp / Acid Arp (graceful voice-cap priority)
    const arp = data.arp[i];
    if (arp && this.activeOscCount < maxOscs - 1) {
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
  // Voice Lifecycle & Routing Utilities (Zero Leaked Send Nodes!)
  // -------------------------------------------------------------------------

  private trackSource(src: AudioScheduledSourceNode, cleanupNodes?: AudioNode[]): void {
    this.activeOscCount++;
    src.onended = () => {
      this.activeOscCount = Math.max(0, this.activeOscCount - 1);
      if (cleanupNodes) {
        for (let i = 0; i < cleanupNodes.length; i++) {
          try {
            cleanupNodes[i].disconnect();
          } catch {
            // Ignore already disconnected node
          }
        }
      }
    };
  }

  private routeMusicVoice(
    node: AudioNode,
    pan: number,
    useSidechain: boolean,
    reverbAmt: number,
    delayAmt: number,
    isDrum = false
  ): AudioNode[] {
    if (!this.ctx || !this.musicDryGain || !this.sidechainGain) return [node];
    const modern = this.mixMode === 'modern';
    const dryTarget =
      isDrum && this.musicDrumBus
        ? this.musicDrumBus
        : useSidechain && modern
          ? this.sidechainGain
          : this.musicDryGain;
    const cleanup: AudioNode[] = [node];

    let out: AudioNode = node;
    if (modern && Math.abs(pan) > 0.01 && typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(panner);
      out = panner;
      cleanup.push(panner);
    }

    out.connect(dryTarget);

    if (modern && reverbAmt > 0.01 && this.musicReverbBus) {
      const rSend = this.ctx.createGain();
      rSend.gain.value = reverbAmt;
      out.connect(rSend);
      rSend.connect(this.musicReverbBus);
      cleanup.push(rSend);
    }

    if (modern && delayAmt > 0.01 && this.musicDelayBus) {
      const dSend = this.ctx.createGain();
      dSend.gain.value = delayAmt;
      out.connect(dSend);
      dSend.connect(this.musicDelayBus);
      cleanup.push(dSend);
    }

    return cleanup;
  }

  private triggerSidechain(time: number, depth: number, stepSec: number): void {
    if (this.mixMode !== 'modern' || !this.sidechainGain || depth <= 0.01) return;
    const g = this.sidechainGain.gain;
    const floor = Math.max(0.35, 1 - depth);
    const recover = Math.min(0.18, stepSec * 1.42);

    // Compute smooth current value if a double-kick overlaps an in-flight recovery (ZERO pop!)
    let curVal = 1.0;
    if (time < this.sidechainEndTime && this.sidechainEndTime > this.sidechainStartTime) {
      const tNorm = Math.max(0, Math.min(1, (time - this.sidechainStartTime) / (this.sidechainEndTime - this.sidechainStartTime)));
      curVal = this.sidechainFloor * Math.pow(1.0 / this.sidechainFloor, tNorm);
    }

    const paramWithHold = g as AudioParam & { cancelAndHoldAtTime?: (t: number) => AudioParam };
    if (typeof paramWithHold.cancelAndHoldAtTime === 'function') {
      paramWithHold.cancelAndHoldAtTime(time);
    } else {
      g.cancelScheduledValues(time);
      g.setValueAtTime(Math.max(0.01, Math.min(1.0, curVal)), time);
    }

    g.linearRampToValueAtTime(floor, time + 0.005);
    g.exponentialRampToValueAtTime(1.0, time + recover);

    this.sidechainStartTime = time + 0.005;
    this.sidechainEndTime = time + recover;
    this.sidechainFloor = floor;
  }

  // -------------------------------------------------------------------------
  // Modern-Retro Hybrid & Authentic Classic 16-Bit YM2612 Instrument Voices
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
    const maxOscs = this.getMaxMusicOscs();

    // 1. Dedicated clean center sub-sine anchor in Modern mode
    //    Fold ONLY >= 150Hz (D#3+ octave slap pops) -> 100% smooth walking bass E1..D3 with zero octave flips!
    if (modern && this.activeOscCount < maxOscs) {
      const sub = this.ctx.createOscillator();
      const subEnv = this.ctx.createGain();
      sub.type = 'sine';
      const subHz = freq >= 150 ? freq * 0.5 : freq;
      sub.frequency.setValueAtTime(subHz, t);

      const subPeak = peak * (style === 'sub_reese' ? 0.62 : 0.46);
      subEnv.gain.setValueAtTime(0.0001, t);
      subEnv.gain.linearRampToValueAtTime(subPeak, t + 0.005);
      subEnv.gain.exponentialRampToValueAtTime(Math.max(0.0005, subPeak * 0.65), t + Math.min(0.08, dur * 0.55));
      subEnv.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      sub.connect(subEnv);
      subEnv.connect(this.musicDryGain);
      this.trackSource(sub, [subEnv]);
      sub.start(t);
      sub.stop(t + dur + 0.025);
    }

    // 2. Character Bass Voice (Reese with 125Hz HPF / Acid 303 / Slap / Electro-Funk / Rock / Synth)
    if (style === 'sub_reese' && modern) {
      const oscA = this.ctx.createOscillator();
      const oscB = this.ctx.createOscillator();
      const hpf = this.ctx.createBiquadFilter();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();

      oscA.type = 'sawtooth';
      oscB.type = 'sawtooth';
      oscA.frequency.setValueAtTime(freq, t);
      oscB.frequency.setValueAtTime(freq, t);
      oscA.detune.setValueAtTime(-12, t);
      oscB.detune.setValueAtTime(12, t);

      // Cleanly carve sub <125Hz from detuned saws so the dry center sub-sine stays phase-pure!
      hpf.type = 'highpass';
      hpf.frequency.setValueAtTime(125, t);
      hpf.Q.value = 0.7;

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(1850, 680 * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(240, 350 * fMod), t + dur);
      filter.Q.value = 1.5;

      const bodyPeak = peak * 0.54;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(bodyPeak, t + 0.020);
      env.gain.exponentialRampToValueAtTime(Math.max(0.0005, bodyPeak * 0.72), t + dur * 0.72);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      oscA.connect(hpf);
      oscB.connect(hpf);
      hpf.connect(filter);
      filter.connect(env);
      const cleanup = this.routeMusicVoice(env, 0, true, 0.14, 0);

      this.trackSource(oscA, cleanup);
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

    if (!modern) {
      // Authentic crisp Sega Genesis YM2612 2-op FM Bass (Yuzo Koshiro slap/synth/rock bite!)
      if (style === 'slap' || style === 'electro_funk') {
        carrier.type = 'sine';
        mod.type = 'sine';
        mod.frequency.setValueAtTime(freq * 2.0, t);
        modGain.gain.setValueAtTime(freq * (accent ? 6.2 : 4.8), t);
        modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.42), t + 0.08);
        filter.frequency.setValueAtTime(Math.min(5800, freq * 18), t);
        filter.frequency.exponentialRampToValueAtTime(Math.max(240, freq * 4.2), t + 0.095);
        filter.Q.value = 1.4;
      } else if (style === 'acid') {
        carrier.type = 'sawtooth';
        mod.type = 'sine';
        mod.frequency.setValueAtTime(freq * 1.0, t);
        modGain.gain.setValueAtTime(freq * (accent ? 4.2 : 2.8), t);
        modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.35), t + 0.085);
        filter.frequency.setValueAtTime(accent ? 3600 : 2200, t);
        filter.frequency.exponentialRampToValueAtTime(220, t + Math.min(0.12, dur));
        filter.Q.value = 5.0;
      } else if (style === 'rock') {
        carrier.type = 'sawtooth';
        mod.type = 'sine';
        mod.frequency.setValueAtTime(freq * 2.0, t);
        modGain.gain.setValueAtTime(freq * (accent ? 3.8 : 2.9), t);
        modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.52), t + 0.075);
        filter.frequency.setValueAtTime(2600, t);
        filter.frequency.exponentialRampToValueAtTime(520, t + 0.11);
        filter.Q.value = 1.1;
      } else {
        // synth / sub_reese -> punchy YM2612 FM synth bass
        carrier.type = 'sine';
        mod.type = 'sine';
        mod.frequency.setValueAtTime(freq * 1.0, t);
        modGain.gain.setValueAtTime(freq * (accent ? 4.6 : 3.6), t);
        modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.55), t + 0.10);
        filter.frequency.setValueAtTime(3200, t);
        filter.frequency.exponentialRampToValueAtTime(480, t + 0.12);
        filter.Q.value = 1.0;
      }
    } else if (style === 'slap' || style === 'electro_funk') {
      carrier.type = 'sawtooth';
      mod.type = 'sine';
      mod.frequency.setValueAtTime(freq * 2.0, t);
      const slapAmt = accent ? 4.4 : 3.4;
      modGain.gain.setValueAtTime(freq * slapAmt, t);
      modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.36), t + 0.082);
      const cutStart = Math.min(4600, freq * (accent ? 16 : 12) * fMod);
      filter.frequency.setValueAtTime(cutStart, t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(200, freq * 3.1 * fMod), t + 0.095);
      filter.Q.value = 2.0;
    } else if (style === 'acid') {
      carrier.type = 'sawtooth';
      mod.type = 'sine';
      mod.frequency.setValueAtTime(freq * 1.0, t);
      modGain.gain.setValueAtTime(freq * (accent ? 4.0 : 2.6), t);
      modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.32), t + 0.085);
      const acidPeak = Math.min(6800, (accent ? 4400 : 2400) * fMod);
      filter.frequency.setValueAtTime(acidPeak, t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(170, 220 * fMod), t + Math.min(0.13, dur));
      filter.Q.value = accent ? 8.8 : 6.4;
    } else if (style === 'rock') {
      carrier.type = 'sawtooth';
      mod.type = 'sine';
      mod.frequency.setValueAtTime(freq * 2.0, t);
      modGain.gain.setValueAtTime(freq * (accent ? 3.2 : 2.4), t);
      modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.42), t + 0.072);
      filter.frequency.setValueAtTime(Math.min(3600, 2450 * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(320, 460 * fMod), t + 0.11);
      filter.Q.value = 1.5;
    } else {
      // warm synth / house bass
      carrier.type = 'sawtooth';
      mod.type = 'sine';
      mod.frequency.setValueAtTime(freq * 1.0, t);
      modGain.gain.setValueAtTime(freq * 2.1, t);
      modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.25), t + 0.085);
      filter.frequency.setValueAtTime(Math.min(2800, 1750 * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(220, 340 * fMod), t + 0.11);
      filter.Q.value = 1.8;
    }

    const bodyPeak = modern ? peak * 0.68 : peak * 0.96;
    carrier.frequency.setValueAtTime(freq, t);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(bodyPeak, t + 0.005);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0005, bodyPeak * 0.56), t + Math.min(0.075, dur * 0.52));
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(filter);
    filter.connect(env);
    const cleanup = this.routeMusicVoice(env, 0, true, style === 'acid' ? 0.08 : 0.04, 0);

    this.trackSource(carrier, cleanup);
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
    const maxOscs = this.getMaxMusicOscs();

    // -----------------------------------------------------------------------
    // CLASSIC 16-BIT MODE: Authentic 2-Oscillator Sega Genesis YM2612 2-Op FM
    // (Cuts Classic lead polyphony 3 -> 2 oscs AND delivers genuine FM bite!)
    // -----------------------------------------------------------------------
    if (!modern) {
      const carrier = this.ctx.createOscillator();
      const mod = this.ctx.createOscillator();
      const modGain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();

      let attack = 0.010;
      let modRatio = 1.0;
      let modStart = freq * 2.8;
      let modEnd = freq * 0.7;
      let cutStart = 5800;
      let cutEnd = 2400;

      if (style === 'brass') {
        carrier.type = 'sine';
        attack = 0.016;
        modRatio = 1.0;
        modStart = freq * 3.4;
        modEnd = freq * 1.1;
        cutStart = 6200;
        cutEnd = 2800;
      } else if (style === 'bell') {
        carrier.type = 'sine';
        attack = 0.004;
        modRatio = 3.5;
        modStart = freq * 4.4;
        modEnd = freq * 0.14;
        cutStart = 7600;
        cutEnd = 2600;
      } else if (style === 'guitar') {
        carrier.type = 'sawtooth';
        attack = 0.006;
        modRatio = 2.0;
        modStart = freq * 2.8;
        modEnd = freq * 0.75;
        cutStart = 5600;
        cutEnd = 2200;
      } else if (style === 'hero' || style === 'choir_lead') {
        carrier.type = 'square';
        attack = 0.014;
        modRatio = 1.0;
        modStart = freq * 1.6;
        modEnd = freq * 0.35;
        cutStart = 4400;
        cutEnd = 2000;
      } else {
        // synth / supersaw / trance -> crisp YM2612 square/FM arcade lead
        carrier.type = 'sine';
        attack = 0.008;
        modRatio = 2.0;
        modStart = freq * 3.6;
        modEnd = freq * 1.0;
        cutStart = 6400;
        cutEnd = 2600;
      }

      carrier.frequency.setValueAtTime(freq, t);
      mod.type = 'sine';
      mod.frequency.setValueAtTime(freq * modRatio, t);
      modGain.gain.setValueAtTime(modStart, t);
      modGain.gain.exponentialRampToValueAtTime(Math.max(1, modEnd), t + Math.min(0.16, dur));

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(cutStart, t);
      filter.frequency.exponentialRampToValueAtTime(cutEnd, t + Math.min(0.22, dur));
      filter.Q.value = 0.9;

      const effPeak = peak * 0.86;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(effPeak, t + Math.min(attack, dur * 0.4));
      env.gain.exponentialRampToValueAtTime(Math.max(0.0005, effPeak * 0.64), t + Math.min(0.18, dur * 0.72));
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      mod.connect(modGain);
      modGain.connect(carrier.frequency);
      carrier.connect(filter);
      filter.connect(env);
      const cleanup = this.routeMusicVoice(env, 0, false, 0, 0);

      const stopAt = t + dur + 0.025;
      this.trackSource(carrier, cleanup);
      this.trackSource(mod);
      carrier.start(t);
      mod.start(t);
      carrier.stop(stopAt);
      mod.stop(stopAt);
      return;
    }

    // -----------------------------------------------------------------------
    // MODERN-RETRO HYBRID MODE: Sleek Analog Brass, Pure Supersaw, Amp Guitar,
    // Warm Formant Choir & Crystalline DX7 Bell!
    // -----------------------------------------------------------------------
    const fMod = barFilter;
    const oscA = this.ctx.createOscillator();
    const oscB = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    let detuneCents = 9;
    let attack = 0.010;
    let useFmMod = false;
    let modRatio = 2.0;
    let modStart = freq * 1.1;
    let modEnd = freq * 0.16;
    let cutoffStart = 4400;
    let cutoffPeak: number | null = null;
    let cutoffPeakTime = 0.028;
    let cutoffEnd = 1750;
    let filterQ = 1.0;
    let formantPeakingHz: number | null = null;
    let formantPeakingDb = 0;
    let formantPeakingQ = 1.4;
    let pitchScoopCents = 0;
    let pitchScoopSec = 0.016;
    let reverbSend = 0.28;
    let delaySend = 0.24;
    let useThirdUnison = false;

    if (style === 'brass') {
      // Iconic CS-80/Prophet analog synth-brass: pure detuned saws + pitch scoop + filter bloom!
      oscA.type = 'sawtooth';
      oscB.type = 'sawtooth';
      detuneCents = 11;
      attack = 0.024;
      useFmMod = false;
      pitchScoopCents = -16;
      pitchScoopSec = 0.020;
      cutoffStart = 1350;
      cutoffPeak = 5400;
      cutoffPeakTime = 0.032;
      cutoffEnd = 2250;
      filterQ = 1.5;
      reverbSend = 0.30;
      delaySend = 0.24;
      useThirdUnison = true;
    } else if (style === 'supersaw' || style === 'trance') {
      // Silky 3-osc detuned supersaw (ZERO FM buzz -> saves 1 osc & eliminates harshness!)
      oscA.type = 'sawtooth';
      oscB.type = 'sawtooth';
      detuneCents = 15;
      attack = 0.011;
      useFmMod = false;
      cutoffStart = 6800;
      cutoffEnd = 2500;
      filterQ = 2.0;
      reverbSend = 0.36;
      delaySend = 0.34;
      useThirdUnison = true;
    } else if (style === 'guitar') {
      // Fierce SoR4 / Guilty Gear synth-rock guitar: saw+square + pick snap + 1.65kHz cabinet bite!
      oscA.type = 'sawtooth';
      oscB.type = 'square';
      detuneCents = 8;
      attack = 0.006;
      useFmMod = false;
      pitchScoopCents = 14;
      pitchScoopSec = 0.009;
      cutoffStart = 5400;
      cutoffEnd = 2150;
      filterQ = 1.6;
      formantPeakingHz = 1650;
      formantPeakingDb = 5.5;
      formantPeakingQ = 1.4;
      reverbSend = 0.24;
      delaySend = 0.22;
      useThirdUnison = true;
    } else if (style === 'hero') {
      // Noble symphonic-synthwave lead: warm saw+tri with gentle horn bloom
      oscA.type = 'sawtooth';
      oscB.type = 'triangle';
      detuneCents = 7;
      attack = 0.018;
      useFmMod = false;
      cutoffStart = 2100;
      cutoffPeak = 4400;
      cutoffPeakTime = 0.026;
      cutoffEnd = 1850;
      filterQ = 1.2;
      reverbSend = 0.36;
      delaySend = 0.26;
    } else if (style === 'choir_lead') {
      // Lush ethereal vocal lead: warm 2.3kHz LPF + 820Hz vocal formant peak (zero thin telephone sound!)
      oscA.type = 'sawtooth';
      oscB.type = 'triangle';
      detuneCents = 11;
      attack = 0.058;
      useFmMod = false;
      cutoffStart = 2300;
      cutoffEnd = 1550;
      filterQ = 1.2;
      formantPeakingHz = 820;
      formantPeakingDb = 6.5;
      formantPeakingQ = 2.1;
      reverbSend = 0.54;
      delaySend = 0.34;
    } else if (style === 'bell') {
      // Crystalline DX7 glass FM bell: pure sine carrier + 3.5 mod ratio shimmer!
      oscA.type = 'sine';
      oscB.type = 'triangle';
      detuneCents = 4;
      attack = 0.004;
      useFmMod = true;
      modRatio = 3.5;
      modStart = freq * 2.6;
      modEnd = freq * 0.08;
      cutoffStart = 7600;
      cutoffEnd = 2400;
      filterQ = 0.9;
      reverbSend = 0.44;
      delaySend = 0.38;
    } else {
      // modern synthwave lead
      oscA.type = 'sawtooth';
      oscB.type = 'square';
      detuneCents = 9;
      attack = 0.009;
      useFmMod = true;
      modRatio = 2.0;
      modStart = freq * 0.85;
      modEnd = freq * 0.12;
      cutoffStart = 4800;
      cutoffEnd = 2050;
      filterQ = 1.3;
      reverbSend = 0.28;
      delaySend = 0.28;
    }

    oscA.frequency.setValueAtTime(freq, t);
    oscB.frequency.setValueAtTime(freq, t);

    if (pitchScoopCents !== 0) {
      oscA.detune.setValueAtTime(-detuneCents + pitchScoopCents, t);
      oscA.detune.linearRampToValueAtTime(-detuneCents, t + pitchScoopSec);
      oscB.detune.setValueAtTime(detuneCents + pitchScoopCents, t);
      oscB.detune.linearRampToValueAtTime(detuneCents, t + pitchScoopSec);
    } else {
      oscA.detune.setValueAtTime(-detuneCents, t);
      oscB.detune.setValueAtTime(detuneCents, t);
    }

    // Optional 3rd supersaw/brass/guitar unison center voice when CPU & voice budget allow
    let oscC: OscillatorNode | null = null;
    if (useThirdUnison && !this.isLowCpu() && this.activeOscCount < maxOscs - 5) {
      oscC = this.ctx.createOscillator();
      oscC.type = 'sawtooth';
      oscC.frequency.setValueAtTime(freq, t);
      if (pitchScoopCents !== 0) {
        oscC.detune.setValueAtTime(pitchScoopCents, t);
        oscC.detune.linearRampToValueAtTime(0, t + pitchScoopSec);
      } else {
        oscC.detune.setValueAtTime(0, t);
      }
      oscC.connect(filter);
    }

    // Expressive Delayed Vibrato LFO on singing notes (steps >= 2 && dur >= 0.22s!)
    let vibOsc: OscillatorNode | null = null;
    if (steps >= 2 && dur >= 0.22 && this.activeOscCount < maxOscs - 4) {
      vibOsc = this.ctx.createOscillator();
      const vibGain = this.ctx.createGain();
      vibOsc.type = 'sine';
      vibOsc.frequency.setValueAtTime(style === 'choir_lead' ? 5.0 : 5.5, t);
      const vibDepth = style === 'guitar' ? 14 : style === 'choir_lead' ? 12 : 9.5;
      const delayOn = Math.min(0.075, dur * 0.28);
      vibGain.gain.setValueAtTime(0, t);
      vibGain.gain.setValueAtTime(0, t + delayOn);
      vibGain.gain.linearRampToValueAtTime(vibDepth, t + Math.min(dur * 0.68, 0.22));
      vibOsc.connect(vibGain);
      vibGain.connect(oscA.detune);
      vibGain.connect(oscB.detune);
      if (oscC) vibGain.connect(oscC.detune);
    }

    // Optional FM modulator ONLY for styles that benefit musically (bell / synth)
    let mod: OscillatorNode | null = null;
    if (useFmMod) {
      mod = this.ctx.createOscillator();
      const modGain = this.ctx.createGain();
      mod.type = 'sine';
      mod.frequency.setValueAtTime(freq * modRatio, t);
      modGain.gain.setValueAtTime(modStart, t);
      modGain.gain.exponentialRampToValueAtTime(Math.max(1, modEnd), t + Math.min(0.11, dur));
      mod.connect(modGain);
      modGain.connect(oscA.frequency);
    }

    filter.type = 'lowpass';
    filter.Q.value = filterQ;
    if (cutoffPeak !== null) {
      // Analog brass/horn bloom envelope!
      filter.frequency.setValueAtTime(Math.max(300, Math.min(12000, cutoffStart * fMod)), t);
      filter.frequency.exponentialRampToValueAtTime(
        Math.min(12000, cutoffPeak * fMod),
        t + Math.min(cutoffPeakTime, dur * 0.4)
      );
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(420, Math.min(9000, cutoffEnd * fMod)),
        t + Math.min(0.28, dur)
      );
    } else {
      filter.frequency.setValueAtTime(Math.min(12000, cutoffStart * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(420, Math.min(9000, cutoffEnd * fMod)),
        t + Math.min(0.24, dur)
      );
    }

    const normScale = oscC ? 0.44 : 0.56;
    const effPeak = peak * normScale;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(effPeak, t + Math.min(attack, dur * 0.4));
    env.gain.exponentialRampToValueAtTime(
      Math.max(0.0005, effPeak * 0.64),
      t + Math.min(0.18, dur * 0.72)
    );
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.04);

    oscA.connect(filter);
    oscB.connect(filter);

    if (formantPeakingHz !== null) {
      const peakEq = this.ctx.createBiquadFilter();
      peakEq.type = 'peaking';
      peakEq.frequency.setValueAtTime(formantPeakingHz, t);
      peakEq.gain.value = formantPeakingDb;
      peakEq.Q.value = formantPeakingQ;
      filter.connect(peakEq);
      peakEq.connect(env);
    } else {
      filter.connect(env);
    }

    const cleanup = this.routeMusicVoice(env, pan, false, reverbSend, delaySend);

    const stopAt = t + dur + 0.055;
    this.trackSource(oscA, cleanup);
    this.trackSource(oscB);
    oscA.start(t);
    oscB.start(t);
    oscA.stop(stopAt);
    oscB.stop(stopAt);

    if (mod) {
      this.trackSource(mod);
      mod.start(t);
      mod.stop(stopAt);
    }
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
    if (!this.ctx || freqs.length === 0) return;
    const modern = this.mixMode === 'modern';
    const fMod = modern ? barFilter : 1.0;
    const maxOscs = this.getMaxMusicOscs();

    // Trim 4th extension note only under tight low-CPU polyphony
    const maxNotes = this.activeOscCount > maxOscs - 6 ? Math.min(3, freqs.length) : freqs.length;
    const notes = freqs.slice(0, maxNotes);

    let oscType: OscillatorType = modern ? 'sawtooth' : 'square';
    let effDur = dur;
    let attack = 0.008;
    let releaseTail = 0.02;
    let cutoffStart = 2600;
    let cutoffEnd = 1000;
    let filterQ = 1.0;
    let formantHz: number | null = null;
    let reverbSend = 0.30;
    let delaySend = 0.08;
    let detuneSpread = modern ? 8 : 3;

    if (style === 'house') {
      oscType = 'sawtooth';
      effDur = Math.min(dur, 0.25);
      attack = 0.006;
      cutoffStart = 3500;
      cutoffEnd = 960;
      filterQ = 1.4;
      reverbSend = 0.28;
      delaySend = 0.14;
    } else if (style === 'rave') {
      oscType = 'sawtooth';
      effDur = Math.min(dur, 0.17);
      attack = 0.005;
      cutoffStart = 4300;
      cutoffEnd = 1200;
      filterQ = 2.1;
      reverbSend = 0.28;
      delaySend = 0.18;
    } else if (style === 'power_chords') {
      oscType = 'sawtooth';
      effDur = Math.min(dur, 0.30);
      attack = 0.006;
      cutoffStart = 3100;
      cutoffEnd = 1020;
      filterQ = 1.8;
      reverbSend = 0.22;
      delaySend = 0.06;
      detuneSpread = modern ? 11 : 4;
    } else if (style === 'organ') {
      oscType = modern ? 'sawtooth' : 'square';
      attack = 0.015;
      releaseTail = modern ? 0.07 : 0.02;
      cutoffStart = 2500;
      cutoffEnd = 1950;
      filterQ = 0.85;
      reverbSend = 0.46;
      delaySend = 0.10;
    } else if (style === 'strings') {
      oscType = modern ? 'sawtooth' : 'sawtooth';
      attack = modern ? Math.min(0.10, effDur * 0.32) : 0.035;
      releaseTail = modern ? 0.13 : 0.025;
      cutoffStart = modern ? 2450 : 2100;
      cutoffEnd = modern ? 1600 : 1400;
      filterQ = 0.9;
      reverbSend = 0.46;
      delaySend = 0.12;
      detuneSpread = modern ? 11 : 4;
    } else if (style === 'choir_pad') {
      // Warm lush vocal pad (LPF + 780Hz peaking formant instead of thin telephone bandpass!)
      oscType = modern ? 'sawtooth' : 'square';
      attack = modern ? Math.min(0.12, effDur * 0.35) : 0.04;
      releaseTail = modern ? 0.14 : 0.03;
      cutoffStart = modern ? 1850 : 1800;
      cutoffEnd = modern ? 1300 : 1250;
      filterQ = modern ? 1.5 : 0.8;
      formantHz = modern ? 780 : null;
      reverbSend = 0.54;
      delaySend = 0.14;
      detuneSpread = modern ? 12 : 3;
    } else if (style === 'pad') {
      oscType = modern ? 'sawtooth' : 'square';
      attack = modern ? Math.min(0.095, effDur * 0.32) : 0.035;
      releaseTail = modern ? 0.12 : 0.025;
      cutoffStart = modern ? 1950 : 1850;
      cutoffEnd = modern ? 1200 : 1150;
      filterQ = 0.85;
      reverbSend = 0.44;
      delaySend = 0.14;
      detuneSpread = modern ? 10 : 3;
    } else {
      // stabs
      oscType = modern ? 'sawtooth' : 'square';
      effDur = Math.min(dur, 0.26);
      cutoffStart = 2900;
      cutoffEnd = 980;
      filterQ = 1.2;
      reverbSend = 0.26;
      delaySend = 0.12;
    }

    const totalDur = effDur + releaseTail;
    const isSustained = style === 'organ' || style === 'pad' || style === 'strings' || style === 'choir_pad';
    const stopAt = t + totalDur + 0.025;

    // Shared chord sub-bus builder: halves AudioNode allocations vs per-note filter/env/panner/sends!
    // Modern uses 2 wide stereo groups (L -0.46, R +0.46); Classic uses 1 crisp mono bus!
    const buildGroup = (groupFreqs: Array<{ hz: number; idx: number }>, pan: number, groupPeak: number) => {
      if (!this.ctx || groupFreqs.length === 0) return;
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(10000, cutoffStart * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(260, Math.min(8000, cutoffEnd * fMod)),
        t + effDur
      );
      filter.Q.value = filterQ;

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(groupPeak, t + attack);
      if (isSustained) {
        // Smooth linearRamp (fixes Wave 1 1-sample setValueAtTime click bug!)
        env.gain.linearRampToValueAtTime(groupPeak * 0.88, Math.max(t + attack + 0.005, t + effDur * 0.78));
      }
      env.gain.exponentialRampToValueAtTime(0.0001, t + totalDur);

      if (formantHz !== null) {
        const formant = this.ctx.createBiquadFilter();
        formant.type = 'peaking';
        formant.frequency.setValueAtTime(formantHz, t);
        formant.gain.value = 5.5;
        formant.Q.value = 2.0;
        filter.connect(formant);
        formant.connect(env);
      } else {
        filter.connect(env);
      }

      const cleanup = this.routeMusicVoice(env, pan, true, reverbSend, delaySend);

      groupFreqs.forEach(({ hz, idx }, localIdx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        osc.type = oscType;
        osc.frequency.setValueAtTime(hz, t);
        osc.detune.setValueAtTime((idx - (notes.length - 1) * 0.5) * detuneSpread, t);
        osc.connect(filter);
        this.trackSource(osc, localIdx === 0 ? cleanup : undefined);
        osc.start(t);
        osc.stop(stopAt);
      });
    };

    const indexed = notes.map((hz, idx) => ({ hz, idx }));
    if (modern && notes.length > 1) {
      const leftNotes = indexed.filter((_, i) => i % 2 === 0);
      const rightNotes = indexed.filter((_, i) => i % 2 === 1);
      const scale = peak / Math.sqrt(notes.length);
      buildGroup(leftNotes, -0.46, scale);
      buildGroup(rightNotes, 0.46, scale);
    } else {
      buildGroup(indexed, 0, (peak * (modern ? 1.0 : 0.82)) / Math.sqrt(notes.length));
    }

    // Cathedral 16' sub drawbar for organ & warm sub foundation for choir_pad
    if ((style === 'organ' || (style === 'choir_pad' && modern)) && this.activeOscCount < maxOscs - 2) {
      const sub = this.ctx.createOscillator();
      const subEnv = this.ctx.createGain();
      sub.type = 'triangle';
      sub.frequency.setValueAtTime(notes[0] * 0.5, t);
      const sp = peak * 0.40;
      subEnv.gain.setValueAtTime(0.0001, t);
      subEnv.gain.linearRampToValueAtTime(sp, t + attack);
      subEnv.gain.exponentialRampToValueAtTime(0.0001, t + totalDur);
      sub.connect(subEnv);
      const cleanup = this.routeMusicVoice(subEnv, 0, true, reverbSend * 0.65, 0);
      this.trackSource(sub, cleanup);
      sub.start(t);
      sub.stop(stopAt);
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
      reverbSend = 0.42;
      delaySend = 0.38;
    } else if (style === 'acid_seq') {
      osc.type = 'sawtooth';
      cutoffStart = 4600;
      cutoffEnd = 520;
      q = modern ? 4.8 : 1.5;
      reverbSend = 0.22;
      delaySend = 0.34;
    } else if (style === 'bell_sparkle') {
      osc.type = 'sine';
      cutoffStart = 7200;
      cutoffEnd = 2200;
      reverbSend = 0.46;
      delaySend = 0.44;
    } else if (style === 'counter_lead') {
      osc.type = modern ? 'sawtooth' : 'square';
      cutoffStart = 3800;
      cutoffEnd = 1100;
      q = 1.6;
      reverbSend = 0.30;
      delaySend = 0.26;
    } else {
      // pluck
      osc.type = modern ? 'sawtooth' : 'square';
      cutoffStart = 3900;
      cutoffEnd = 640;
      q = 1.8;
      reverbSend = 0.28;
      delaySend = 0.42;
    }

    osc.frequency.setValueAtTime(freq, t);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(11000, cutoffStart * fMod), t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(260, cutoffEnd * fMod), t + Math.min(0.09, dur));
    filter.Q.value = q;

    const effPeak = modern && osc.type === 'sawtooth' ? peak * 0.85 : peak * (modern ? 1.0 : 0.84);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(effPeak, t + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(filter);
    filter.connect(env);
    const pan = modern ? (stepIndex % 2 === 0 ? -0.42 : 0.42) : 0;
    const cleanup = this.routeMusicVoice(env, pan, true, reverbSend, delaySend);

    this.trackSource(osc, cleanup);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  // -------------------------------------------------------------------------
  // 10-Piece Modern-Retro & Classic Genesis Drum Kit (K, k, S, s, P, h, H, T, t, C, R)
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
        this.playHat(time, 0.072 * accent, 0.034, 8400, -0.22, false);
        break;
      }
      case 'H':
        this.playHat(time, 0.082, 0.155, 6800, 0.24, true);
        break;
      case 'R':
        this.playHat(time, 0.058, 0.085, 9200, 0.30, true);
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

    const startHz = !modern
      ? 195
      : style === 'techno'
        ? 162
        : style === 'rock'
          ? 178
          : style === 'soft'
            ? 128
            : 168;
    const endHz = !modern
      ? 48
      : style === 'techno'
        ? 40
        : style === 'rock'
          ? 48
          : style === 'soft'
            ? 44
            : 44;
    const tailSec = !modern
      ? 0.115
      : style === 'techno'
        ? 0.185
        : style === 'rock'
          ? 0.125
          : style === 'soft'
            ? 0.16
            : 0.145;
    const effPeak = style === 'soft' ? peak * 0.78 : peak;

    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startHz, time);
    osc.frequency.exponentialRampToValueAtTime(endHz, time + (!modern ? 0.052 : style === 'techno' ? 0.055 : 0.075));

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(effPeak, time + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, time + tailSec);

    const drumOut = this.musicDrumBus ?? this.musicDryGain;
    osc.connect(env);
    env.connect(drumOut);
    this.trackSource(osc, [env]);
    osc.start(time);
    osc.stop(time + tailSec + 0.02);

    // Snappy beater transient click (cuts through laptop & handheld Pi speakers!)
    const click = this.ctx.createOscillator();
    const cEnv = this.ctx.createGain();
    click.type = 'triangle';
    click.frequency.setValueAtTime(modern ? 430 : 340, time);
    click.frequency.exponentialRampToValueAtTime(75, time + 0.018);
    cEnv.gain.setValueAtTime(0.0001, time);
    cEnv.gain.linearRampToValueAtTime(effPeak * (style === 'soft' ? 0.18 : modern ? 0.36 : 0.42), time + 0.0015);
    cEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.026);
    click.connect(cEnv);
    cEnv.connect(drumOut);
    this.trackSource(click, [cEnv]);
    click.start(time);
    click.stop(time + 0.032);
  }

  private playSnare(time: number, peak: number, ghost: boolean): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const modern = this.mixMode === 'modern';
    const noiseDur = ghost ? 0.065 : modern ? 0.145 : 0.11;

    // 1. Snare wire crack (smooth gated contour in Modern — fixes Wave 1 step-click bug!)
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(modern ? 2400 : 1850, time);
    filter.Q.value = modern ? 0.72 : 0.92;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.002);
    if (modern && !ghost) {
      env.gain.linearRampToValueAtTime(peak * 0.58, time + 0.048);
    }
    env.gain.exponentialRampToValueAtTime(0.0001, time + noiseDur);

    src.connect(filter);
    filter.connect(env);
    const cleanup = this.routeMusicVoice(env, 0, false, ghost ? 0.12 : 0.40, 0, true);
    this.trackSource(src, cleanup);
    src.start(time);
    src.stop(time + noiseDur + 0.02);

    // 2. Woody/punchy snare shell body
    const body = this.ctx.createOscillator();
    const bEnv = this.ctx.createGain();
    body.type = modern ? 'sine' : 'triangle';
    body.frequency.setValueAtTime(modern ? 228 : 245, time);
    body.frequency.exponentialRampToValueAtTime(modern ? 112 : 118, time + 0.055);
    bEnv.gain.setValueAtTime(0.0001, time);
    bEnv.gain.linearRampToValueAtTime(peak * (modern ? 0.62 : 0.72), time + 0.002);
    bEnv.gain.exponentialRampToValueAtTime(0.0001, time + (ghost ? 0.048 : 0.078));
    body.connect(bEnv);
    const bCleanup = this.routeMusicVoice(bEnv, 0, false, ghost ? 0.05 : 0.16, 0, true);
    this.trackSource(body, bCleanup);
    body.start(time);
    body.stop(time + 0.09);
  }

  /**
   * 1-Source Multi-Spike Studio Clap:
   * Cuts clap cost from 4 BufferSources / 20 AudioNodes -> 1 BufferSource / 4 AudioNodes!
   */
  private playClap(time: number, peak: number): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const modern = this.mixMode === 'modern';
    const offsets = modern ? [0, 0.009, 0.019, 0.028] : [0, 0.011, 0.022];
    const tail = modern ? 0.14 : 0.11;
    const totalDur = offsets[offsets.length - 1] + tail;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(modern ? 1380 : 1480, time);
    filter.Q.value = 1.45;
    const env = this.ctx.createGain();

    env.gain.setValueAtTime(0.0001, time);
    for (let k = 0; k < offsets.length; k++) {
      const st = time + offsets[k];
      const last = k === offsets.length - 1;
      const amp = peak * (last ? 1.0 : 0.68);
      if (k > 0) env.gain.setValueAtTime(0.0002, st);
      env.gain.linearRampToValueAtTime(amp, st + 0.002);
      if (last) {
        env.gain.exponentialRampToValueAtTime(0.0001, st + tail);
      } else {
        env.gain.exponentialRampToValueAtTime(0.0002, st + 0.0085);
      }
    }

    src.connect(filter);
    filter.connect(env);
    const cleanup = this.routeMusicVoice(env, modern ? 0.14 : 0, false, 0.34, 0, true);
    this.trackSource(src, cleanup);
    src.start(time);
    src.stop(time + totalDur + 0.015);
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
    const maxOscs = this.getMaxMusicOscs();

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(modern ? cutoff : Math.min(7600, cutoff), time);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(filter);
    filter.connect(env);
    const cleanup = this.routeMusicVoice(env, pan, false, open ? 0.18 : 0.05, 0, true);
    this.trackSource(src, cleanup);
    src.start(time);
    src.stop(time + dur + 0.015);

    // Authentic inharmonic metallic 808/909 shimmer ONLY on open hats/rides (saves 2 oscs on every 16th closed hat!)
    // Uses true inharmonic ratio 1 : 1.447 (312Hz & 451.5Hz) via FM ring instead of pitched 2:3 fifth!
    if (modern && open && !this.isLowCpu() && this.activeOscCount < maxOscs - 4) {
      const m1 = this.ctx.createOscillator();
      const m2 = this.ctx.createOscillator();
      const fmGain = this.ctx.createGain();
      const hpf = this.ctx.createBiquadFilter();
      const mEnv = this.ctx.createGain();
      m1.type = 'square';
      m2.type = 'square';
      m1.frequency.setValueAtTime(312, time);
      m2.frequency.setValueAtTime(451.5, time);
      fmGain.gain.setValueAtTime(520, time);
      hpf.type = 'highpass';
      hpf.frequency.setValueAtTime(7400, time);
      mEnv.gain.setValueAtTime(0.0001, time);
      mEnv.gain.linearRampToValueAtTime(peak * 0.24, time + 0.002);
      mEnv.gain.exponentialRampToValueAtTime(0.0001, time + dur * 0.85);
      m2.connect(fmGain);
      fmGain.connect(m1.frequency);
      m1.connect(hpf);
      hpf.connect(mEnv);
      const mCleanup = this.routeMusicVoice(mEnv, pan, false, 0.14, 0, true);
      this.trackSource(m1, mCleanup);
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
    const cleanup = this.routeMusicVoice(env, pan, false, 0.26, 0, true);
    this.trackSource(osc, cleanup);
    osc.start(time);
    osc.stop(time + 0.185);
  }

  private playCrash(time: number, peak: number): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const modern = this.mixMode === 'modern';
    const dur = modern ? 0.58 : 0.38;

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
    const cleanup = this.routeMusicVoice(env, 0.34, false, 0.36, 0.10, true);
    this.trackSource(src, cleanup);
    src.start(time);
    src.stop(time + dur + 0.03);
  }
}

export const fmSynth = new FmSynthEngine();
