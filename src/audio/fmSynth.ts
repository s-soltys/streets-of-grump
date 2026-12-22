import { assetUrl } from '../config/build';
import { SFX_CATALOG, triggerSfx, type SfxCatalogItem, type SfxName } from './sfx';
import { STUDIO_TRACK_MANIFEST, type StudioTrackMeta } from './trackManifest';
import {
  MUSIC_TRACK_CATALOG,
  TRACKS,
  type ArpStyle,
  type BassStyle,
  type ChordStyle,
  type CompiledNote,
  type KickStyle,
  type LeadStyle,
  type MusicCatalogItem,
  type MusicTrackExt,
  type SnareStyle,
  type SongSection,
  type TrackData
} from './tracks';

/**
 * Streets of Grump - v3.0 Hybrid Studio-Rendered MP3 + Rebuilt Warm Web Audio Engine
 *
 * Dual-mode architecture controlled live via `fmSynth.setMixMode('modern' | 'classic')`:
 * - 'modern' (default):
 *     1. Studio Streaming Layer (web / desktop / Raspberry Pi Zero 2 W):
 *        Lazy-fetches 96kbps VBR studio-mastered MP3s (`./assets/audio/<id>.mp3`), decodes via
 *        `decodeAudioData()`, and loops sample-exactly via `AudioBufferSourceNode` (`loopStart` /
 *        `loopEnd` from `trackManifest.ts`) with a 2-track LRU cache (< 9 MB RAM on Pi Zero 2 W),
 *        smooth 180ms equal-power crossfades, and automatic fallback to Warm Web Audio v3.
 *     2. Warm Web Audio v3 Fallback (offline / slow-network interim):
 *        Band-limited `PeriodicWave` analog wavetables, warm anti-fatigue master EQ
 *        (-4.0 dB @ 3.2 kHz, -2.8 dB @ 9.5 kHz velvet shelf, 14.5 kHz LPF), oversampled warm
 *        shared instrument buses with zero stacked upper-mid spikes, and warm low/body combat lift.
 * - 'classic': Beat-synced live A/B toggle to warm band-limited 16-bit YM2612-style 2-op FM synth.
 *
 * Both Studio MP3s and Warm Web Audio v3 share the same downstream `musicMixFilter` (preserving
 * the 650 Hz Pause muffle!), warm `combatEqLow` (85 Hz) + `combatEqBody` (900 Hz) dynamic lift,
 * `masterGain`, and `analyser` (Dev Studio real-time FFT spectrum visualizer).
 */

export type AudioMixMode = 'modern' | 'classic';
export type CombatIntensityLevel = 0 | 1 | 2;
type ActivePlaybackEngine = 'none' | 'studio' | 'synth';
type AnalogWaveKind = 'saw' | 'square' | 'brass' | 'organ' | 'triangle' | 'sine';

const NON_COMBAT_TRACKS = new Set<string>([
  'title',
  'select',
  'cutscene',
  'banter_groove',
  'stage_clear',
  'game_over',
  'victory_ending',
  'corvid_sanctuary'
]);

const SECTION_LABELS: Readonly<Record<SongSection, string>> = {
  A: 'GROOVE',
  A2: 'LIFT',
  B: 'CHORUS',
  C: 'SOLO'
};

/** 4-vowel parallel formant table [F1 Hz, F2 Hz] for TWRP talkbox_lead ("oo", "ow", "aa", "ee"). */
const TALKBOX_VOWELS: ReadonlyArray<readonly [number, number]> = [
  [420, 950],
  [640, 1150],
  [780, 1450],
  [380, 1850]
];

const CROSSFADE_SEC = 0.18;
const MAX_DECODED_LRU_TRACKS = 2;
const MAX_RAW_PREFETCH_TRACKS = 2;
const STUDIO_FALLBACK_TIMEOUT_MS = 380;

export interface PlaybackPosition {
  bar: number;
  totalBars: number;
  section: SongSection;
  sectionLabel: string;
  step: number;
  playing: boolean;
}

export type {
  SfxName,
  SfxCatalogItem,
  MusicTrackExt,
  MusicCatalogItem,
  SongSection,
  SnareStyle,
  StudioTrackMeta
};
export {
  SFX_CATALOG,
  SFX_CATALOG as SFX_INFO,
  MUSIC_TRACK_CATALOG,
  MUSIC_TRACK_CATALOG as TRACK_INFO,
  STUDIO_TRACK_MANIFEST
};

class FmSynthEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private softClipCurve: Float32Array<ArrayBuffer> | null = null;
  private hornClipCurve: Float32Array<ArrayBuffer> | null = null;
  private rotaryClipCurve: Float32Array<ArrayBuffer> | null = null;
  private guitarLeadCurve: Float32Array<ArrayBuffer> | null = null;
  private guitarRhythmCurve: Float32Array<ArrayBuffer> | null = null;
  private acidDriveCurve: Float32Array<ArrayBuffer> | null = null;
  private talkboxSatCurve: Float32Array<ArrayBuffer> | null = null;

  // Band-limited PeriodicWave analog wavetables (allocated once on unlock())
  private warmSawWave: PeriodicWave | null = null;
  private warmSquareWave: PeriodicWave | null = null;
  private warmBrassWave: PeriodicWave | null = null;
  private warmOrganWave: PeriodicWave | null = null;

  // Equal-power crossfade curves (sin / cos, 32-point smooth ramps)
  private fadeInCurve: Float32Array<ArrayBuffer> | null = null;
  private fadeOutCurve: Float32Array<ArrayBuffer> | null = null;

  // Master & Shared Downstream Bus Graph (allocated once on unlock())
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;

  private musicGain: GainNode | null = null;
  private musicFadeGain: GainNode | null = null;
  private musicPauseGain: GainNode | null = null;
  private musicCombatGain: GainNode | null = null;
  private combatEqLow: BiquadFilterNode | null = null;
  private combatEqBody: BiquadFilterNode | null = null;
  private musicMixFilter: BiquadFilterNode | null = null;

  // Studio MP3 Streaming Bus -> musicMixFilter
  private studioMusicBus: GainNode | null = null;

  // Warm Web Audio v3 Synth Master Chain -> synthOutGain -> musicMixFilter
  private synthOutGain: GainNode | null = null;
  private musicSaturator: WaveShaperNode | null = null;
  private synthVelvetLpf: BiquadFilterNode | null = null;
  private synthVelvetShelf: BiquadFilterNode | null = null;
  private synthDeHarshFilter: BiquadFilterNode | null = null;
  private musicLowShelf: BiquadFilterNode | null = null;
  private musicSubHpf: BiquadFilterNode | null = null;
  private musicDryGain: GainNode | null = null;
  private musicDrumBus: GainNode | null = null;
  private sidechainGain: GainNode | null = null;

  // Persistent Shared Instrument Buses (Warm Web Audio v3 Fallback)
  private guitarLeadIn: GainNode | null = null;
  private guitarLeadShaper: WaveShaperNode | null = null;
  private guitarLeadOut: GainNode | null = null;

  private guitarRhythmIn: GainNode | null = null;
  private guitarRhythmShaper: WaveShaperNode | null = null;
  private guitarRhythmOut: GainNode | null = null;

  private hornIn: GainNode | null = null;
  private hornShaper: WaveShaperNode | null = null;
  private hornOut: GainNode | null = null;

  private rotaryIn: GainNode | null = null;
  private rotaryShaper: WaveShaperNode | null = null;
  private rotaryOut: GainNode | null = null;
  private rotaryLfo: OscillatorNode | null = null;
  private rotaryDepthL: GainNode | null = null;
  private rotaryDepthR: GainNode | null = null;

  private chorusIn: GainNode | null = null;
  private chorusOut: GainNode | null = null;
  private chorusLfo: OscillatorNode | null = null;
  private chorusDepthL: GainNode | null = null;
  private chorusDepthR: GainNode | null = null;

  private acidDriveIn: GainNode | null = null;
  private acidShaper: WaveShaperNode | null = null;
  private acidDriveOut: GainNode | null = null;

  private talkboxIn: GainNode | null = null;
  private talkboxShaper: WaveShaperNode | null = null;
  private talkboxOut: GainNode | null = null;

  private musicReverbBus: GainNode | null = null;
  private musicReverbSend: GainNode | null = null;
  private reverbPreHpf: BiquadFilterNode | null = null;
  private reverbConvolver: ConvolverNode | null = null;
  private reverbLpf: BiquadFilterNode | null = null;
  private reverbReturn: GainNode | null = null;

  private musicDelayBus: GainNode | null = null;
  private musicDelaySend: GainNode | null = null;
  private delayPreHpf: BiquadFilterNode | null = null;
  private delayL: DelayNode | null = null;
  private delayR: DelayNode | null = null;
  private delayFbL: GainNode | null = null;
  private delayFbR: GainNode | null = null;

  private sfxGain: GainNode | null = null;
  private sfxDeHarshFilter: BiquadFilterNode | null = null;
  private sfxReverbBus: GainNode | null = null;
  private sfxReverbSend: GainNode | null = null;

  // Studio MP3 Streaming Runtime State + 2-Track LRU Cache (< 9 MB RAM on Pi Zero 2 W!)
  private decodedCache = new Map<string, AudioBuffer>();
  private decodeInFlight = new Map<string, Promise<AudioBuffer | null>>();
  private rawByteCache = new Map<string, ArrayBuffer>();
  /** Set once every track is being downloaded up front: the raw MP3 bytes are then never thrown away. */
  private keepAllRaw = false;
  private rawFetchInFlight = new Map<string, Promise<ArrayBuffer | null>>();
  private activeStudioSource: AudioBufferSourceNode | null = null;
  private activeStudioGain: GainNode | null = null;
  private activeStudioMeta: StudioTrackMeta | null = null;
  private studioStartCtxTime = 0;
  private studioOffsetInLoopSec = 0;
  private activeEngine: ActivePlaybackEngine = 'none';
  private playToken = 0;
  private fallbackTimer: number | null = null;
  private fadeOutTimer: number | null = null;
  private fadeOutGeneration = 0;
  private fadingOut = false;

  // Sequencer & Lifecycle State
  private timer: number | null = null;
  private step = 0;
  private lastRenderedStep = 0;
  private nextNoteTime = 0;
  private currentTrack: string | null = null;
  private playing = false;
  private trackStartMs = 0;
  private muted = false;
  private pausedMuffle = false;
  private combatIntensity: CombatIntensityLevel = 0;
  private musicVol = 0.42;
  private sfxVol = 0.58;
  private mixMode: AudioMixMode = 'modern';

  // Sidechain envelope tracking (zero-click double-kick protection)
  private sidechainStartTime = 0;
  private sidechainEndTime = 0;
  private sidechainFloor = 1;

  // Polyphony & Raspberry Pi Zero 2 W Performance Guardrails
  private activeOscCount = 0;
  private readonly MAX_MUSIC_OSCS_NORMAL = 36;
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

  private isOfflineEnv(): boolean {
    if (typeof window === 'undefined') return true;
    try {
      if (window.location && window.location.protocol === 'file:') return true;
    } catch {
      return true;
    }
    return false;
  }

  private canUseStudioMp3(track: string): boolean {
    if (this.mixMode !== 'modern') return false;
    if (this.isOfflineEnv()) return false;
    if (typeof fetch !== 'function') return false;
    return Boolean(STUDIO_TRACK_MANIFEST[track as MusicTrackExt]);
  }

  private cabinetSuspended = false;

  public setCabinetSuspended(value: boolean): void {
    this.cabinetSuspended = value;
    if (!this.ctx) return;
    if (value) void this.ctx.suspend().catch(() => {});
    else if (!this.pausedByVisibility) void this.ctx.resume().catch(() => {});
  }

  public get audioReady(): boolean {
    return this.ctx?.state === 'running';
  }

  public unlock(): void {
    if (this.cabinetSuspended) return;
    try {
      let createdNow = false;
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.buildAudioGraph(this.ctx);
        this.bindVisibilityGuard();
        createdNow = true;
      }
      if (this.ctx.state === 'suspended' && !this.pausedByVisibility) {
        void this.ctx
          .resume()
          .then(() => {
            this.ensureActiveTrackStarted();
          })
          .catch(() => {});
      }
      if (createdNow || this.ctx.state === 'running') {
        this.ensureActiveTrackStarted();
      }
    } catch {
      // Gracefully ignore audio errors in restricted sandboxes
    }
  }

  private buildAudioGraph(ctx: AudioContext): void {
    this.noiseBuffer = this.createNoiseBuffer(ctx);
    this.softClipCurve = this.createSoftClipCurve(1.15);
    this.hornClipCurve = this.createSoftClipCurve(1.35);
    this.rotaryClipCurve = this.createSoftClipCurve(1.2);
    this.guitarLeadCurve = this.createTubeOverdriveCurve(2.6, 0.10);
    this.guitarRhythmCurve = this.createTubeOverdriveCurve(1.9, 0.08);
    this.acidDriveCurve = this.createDiodeClipCurve(2.6);
    this.talkboxSatCurve = this.createSoftClipCurve(1.45);
    this.createAnalogPeriodicWaves(ctx);
    this.createCrossfadeCurves();

    // 1. Output Stage: Protective Limiter -> Master Gain -> Analyser (fftSize=64) -> Destination
    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 1;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 64;
    this.analyser.smoothingTimeConstant = 0.74;

    this.masterGain.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -6;
    this.compressor.knee.value = 6;
    this.compressor.ratio.value = 4.0;
    this.compressor.attack.value = 0.003;
    this.compressor.release.value = 0.12;
    this.compressor.connect(this.masterGain);

    // 2. Shared Downstream Music Bus (SERVES BOTH Studio MP3s AND Warm Web Audio v3!)
    //    (StudioBus | SynthOut) -> musicMixFilter (650Hz pause muffle!)
    //    -> combatEqLow (85Hz) -> combatEqBody (900Hz) -> musicCombatGain
    //    -> musicPauseGain -> musicFadeGain -> musicGain -> compressor
    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = this.musicVol;
    this.musicGain.connect(this.compressor);

    this.musicFadeGain = ctx.createGain();
    this.musicFadeGain.gain.value = 1;
    this.musicFadeGain.connect(this.musicGain);

    this.musicPauseGain = ctx.createGain();
    this.musicPauseGain.gain.value = this.pausedMuffle ? 0.63 : 1.0;
    this.musicPauseGain.connect(this.musicFadeGain);

    this.musicCombatGain = ctx.createGain();
    this.musicCombatGain.gain.value = this.getIntensityVolumeGain();
    this.musicCombatGain.connect(this.musicPauseGain);

    this.combatEqBody = ctx.createBiquadFilter();
    this.combatEqBody.type = 'peaking';
    this.combatEqBody.frequency.value = 900;
    this.combatEqBody.Q.value = 0.9;
    this.combatEqBody.gain.value = this.getIntensityBodyDb();
    this.combatEqBody.connect(this.musicCombatGain);

    this.combatEqLow = ctx.createBiquadFilter();
    this.combatEqLow.type = 'lowshelf';
    this.combatEqLow.frequency.value = 85;
    this.combatEqLow.gain.value = this.getIntensityLowDb();
    this.combatEqLow.connect(this.combatEqBody);

    this.musicMixFilter = ctx.createBiquadFilter();
    this.musicMixFilter.type = 'lowpass';
    this.musicMixFilter.frequency.value = this.getTargetMixFilterFreq();
    this.musicMixFilter.Q.value = this.pausedMuffle ? 0.9 : 0.55;
    this.musicMixFilter.connect(this.combatEqLow);

    // 2a. Studio MP3 Streaming Bus (already mastered at -14 LUFS -> straight into musicMixFilter!)
    this.studioMusicBus = ctx.createGain();
    this.studioMusicBus.gain.value = 1.0;
    this.studioMusicBus.connect(this.musicMixFilter);

    // 2b. Warm Web Audio v3 Synth Master Chain (only for Fallback & Classic 16-Bit):
    //     musicDryGain -> 30Hz HPF -> +2dB @ 95Hz low shelf -> -4.0dB @ 3.2kHz anti-fatigue EQ
    //     -> -2.8dB @ 9.5kHz velvet roll-off -> 14.5kHz/9.5kHz LPF -> warm saturator -> synthOutGain -> musicMixFilter
    this.synthOutGain = ctx.createGain();
    this.synthOutGain.gain.value = 1.0;
    this.synthOutGain.connect(this.musicMixFilter);

    this.musicSaturator = ctx.createWaveShaper();
    this.musicSaturator.oversample = this.isLowCpu() ? 'none' : '2x';
    this.musicSaturator.curve = this.mixMode === 'modern' ? this.softClipCurve : null;
    this.musicSaturator.connect(this.synthOutGain);

    this.synthVelvetLpf = ctx.createBiquadFilter();
    this.synthVelvetLpf.type = 'lowpass';
    this.synthVelvetLpf.frequency.value = this.getTargetSynthLpfFreq();
    this.synthVelvetLpf.Q.value = 0.6;
    this.synthVelvetLpf.connect(this.musicSaturator);

    this.synthVelvetShelf = ctx.createBiquadFilter();
    this.synthVelvetShelf.type = 'highshelf';
    this.synthVelvetShelf.frequency.value = 9500;
    this.synthVelvetShelf.gain.value = this.mixMode === 'modern' ? -2.8 : -3.2;
    this.synthVelvetShelf.connect(this.synthVelvetLpf);

    this.synthDeHarshFilter = ctx.createBiquadFilter();
    this.synthDeHarshFilter.type = 'peaking';
    this.synthDeHarshFilter.frequency.value = 3200;
    this.synthDeHarshFilter.Q.value = 1.0;
    this.synthDeHarshFilter.gain.value = this.mixMode === 'modern' ? -4.0 : -2.5;
    this.synthDeHarshFilter.connect(this.synthVelvetShelf);

    this.musicLowShelf = ctx.createBiquadFilter();
    this.musicLowShelf.type = 'lowshelf';
    this.musicLowShelf.frequency.value = 95;
    this.musicLowShelf.gain.value = this.mixMode === 'modern' ? 2.0 : 1.0;
    this.musicLowShelf.connect(this.synthDeHarshFilter);

    this.musicSubHpf = ctx.createBiquadFilter();
    this.musicSubHpf.type = 'highpass';
    this.musicSubHpf.frequency.value = 30;
    this.musicSubHpf.Q.value = 0.7;
    this.musicSubHpf.connect(this.musicLowShelf);

    this.musicDryGain = ctx.createGain();
    this.musicDryGain.gain.value = 1;
    this.musicDryGain.connect(this.musicSubHpf);

    this.musicDrumBus = ctx.createGain();
    this.musicDrumBus.gain.value = this.getIntensityDrumGain();
    this.musicDrumBus.connect(this.musicDryGain);

    this.sidechainGain = ctx.createGain();
    this.sidechainGain.gain.value = 1;
    this.sidechainGain.connect(this.musicDryGain);

    // 3. Shared Procedural Warm Plate Reverb Send (single ConvolverNode for Pi Zero 2 W!)
    this.reverbPreHpf = ctx.createBiquadFilter();
    this.reverbPreHpf.type = 'highpass';
    this.reverbPreHpf.frequency.value = 260;
    this.reverbPreHpf.Q.value = 0.7;

    this.reverbConvolver = ctx.createConvolver();
    this.reverbConvolver.buffer = this.createStereoReverbIR(ctx, 1.1);

    this.reverbLpf = ctx.createBiquadFilter();
    this.reverbLpf.type = 'lowpass';
    this.reverbLpf.frequency.value = 5600;
    this.reverbLpf.Q.value = 0.65;

    this.reverbReturn = ctx.createGain();
    this.reverbReturn.gain.value = 0.92;

    this.reverbPreHpf.connect(this.reverbConvolver);
    this.reverbConvolver.connect(this.reverbLpf);
    this.reverbLpf.connect(this.reverbReturn);
    this.reverbReturn.connect(this.compressor);

    this.musicReverbBus = ctx.createGain();
    this.musicReverbBus.gain.value = 1;
    this.musicReverbSend = ctx.createGain();
    this.musicReverbSend.gain.value = 0;
    this.musicReverbBus.connect(this.musicReverbSend);
    this.musicReverbSend.connect(this.reverbPreHpf);

    // 4. Shared Tempo-Synced Warm Tape Ping-Pong Delay Send (260Hz-2500Hz tape band!)
    this.musicDelayBus = ctx.createGain();
    this.musicDelayBus.gain.value = 1;
    this.musicDelaySend = ctx.createGain();
    this.musicDelaySend.gain.value = 0;

    this.delayPreHpf = ctx.createBiquadFilter();
    this.delayPreHpf.type = 'highpass';
    this.delayPreHpf.frequency.value = 260;
    this.delayPreHpf.Q.value = 0.7;

    this.delayL = ctx.createDelay(1.0);
    this.delayR = ctx.createDelay(1.0);
    this.delayL.delayTime.value = 0.36;
    this.delayR.delayTime.value = 0.24;

    const lpfL = ctx.createBiquadFilter();
    lpfL.type = 'lowpass';
    lpfL.frequency.value = 2500;
    lpfL.Q.value = 0.6;

    const lpfR = ctx.createBiquadFilter();
    lpfR.type = 'lowpass';
    lpfR.frequency.value = 2500;
    lpfR.Q.value = 0.6;

    this.delayFbL = ctx.createGain();
    this.delayFbL.gain.value = 0.24;
    this.delayFbR = ctx.createGain();
    this.delayFbR.gain.value = 0.22;

    this.musicDelayBus.connect(this.musicDelaySend);
    this.musicDelaySend.connect(this.delayPreHpf);
    this.delayPreHpf.connect(this.delayL);
    this.delayL.connect(lpfL);
    lpfL.connect(this.delayFbL);
    this.delayFbL.connect(this.delayR);
    this.delayR.connect(lpfR);
    lpfR.connect(this.delayFbR);
    this.delayFbR.connect(this.delayL);

    this.connectPannedStatic(ctx, lpfL, this.synthDeHarshFilter, -0.62);
    this.connectPannedStatic(ctx, lpfR, this.synthDeHarshFilter, 0.62);

    // 5. Persistent Shared Instrument Buses (ZERO stacked upper-mid EQ spikes!)
    const oversampleMode: OverSampleType = this.isLowCpu() ? 'none' : '2x';

    // 5a. Shared Lead Guitar Warm Tube Amp + 4x12 Speaker Cabinet Bus (130Hz - 3.95kHz)
    this.guitarLeadIn = ctx.createGain();
    this.guitarLeadIn.gain.value = 1;
    const glPreHpf = ctx.createBiquadFilter();
    glPreHpf.type = 'highpass';
    glPreHpf.frequency.value = 135;
    glPreHpf.Q.value = 0.7;

    this.guitarLeadShaper = ctx.createWaveShaper();
    this.guitarLeadShaper.curve = this.guitarLeadCurve;
    this.guitarLeadShaper.oversample = oversampleMode;

    const glWarmBody = ctx.createBiquadFilter();
    glWarmBody.type = 'peaking';
    glWarmBody.frequency.value = 520;
    glWarmBody.gain.value = 1.6;
    glWarmBody.Q.value = 1.0;

    const glDeHarsh = ctx.createBiquadFilter();
    glDeHarsh.type = 'peaking';
    glDeHarsh.frequency.value = 3200;
    glDeHarsh.gain.value = -3.5;
    glDeHarsh.Q.value = 1.0;

    const glCabLpf = ctx.createBiquadFilter();
    glCabLpf.type = 'lowpass';
    glCabLpf.frequency.value = 3950;
    glCabLpf.Q.value = 0.75;

    this.guitarLeadOut = ctx.createGain();
    this.guitarLeadOut.gain.value = this.mixMode === 'modern' ? 0.72 : 0;

    const glVerbSend = ctx.createGain();
    glVerbSend.gain.value = 0.24;
    const glDelaySend = ctx.createGain();
    glDelaySend.gain.value = 0.22;

    this.guitarLeadIn.connect(glPreHpf);
    glPreHpf.connect(this.guitarLeadShaper);
    this.guitarLeadShaper.connect(glWarmBody);
    glWarmBody.connect(glDeHarsh);
    glDeHarsh.connect(glCabLpf);
    glCabLpf.connect(this.guitarLeadOut);
    this.guitarLeadOut.connect(this.musicDryGain);
    this.guitarLeadOut.connect(glVerbSend);
    glVerbSend.connect(this.musicReverbBus);
    this.guitarLeadOut.connect(glDelaySend);
    glDelaySend.connect(this.musicDelayBus);

    // 5b. Shared Rhythm Guitar Warm Marshall Crunch Bus (130Hz - 3.75kHz, zero fizz!)
    this.guitarRhythmIn = ctx.createGain();
    this.guitarRhythmIn.gain.value = 1;
    const grPreHpf = ctx.createBiquadFilter();
    grPreHpf.type = 'highpass';
    grPreHpf.frequency.value = 135;
    grPreHpf.Q.value = 0.7;

    this.guitarRhythmShaper = ctx.createWaveShaper();
    this.guitarRhythmShaper.curve = this.guitarRhythmCurve;
    this.guitarRhythmShaper.oversample = oversampleMode;

    const grWarmBody = ctx.createBiquadFilter();
    grWarmBody.type = 'peaking';
    grWarmBody.frequency.value = 360;
    grWarmBody.gain.value = 1.5;
    grWarmBody.Q.value = 1.1;

    const grDeHarsh = ctx.createBiquadFilter();
    grDeHarsh.type = 'peaking';
    grDeHarsh.frequency.value = 3100;
    grDeHarsh.gain.value = -4.0;
    grDeHarsh.Q.value = 1.0;

    const grCabLpf = ctx.createBiquadFilter();
    grCabLpf.type = 'lowpass';
    grCabLpf.frequency.value = 3750;
    grCabLpf.Q.value = 0.75;

    this.guitarRhythmOut = ctx.createGain();
    this.guitarRhythmOut.gain.value = this.mixMode === 'modern' ? 0.66 : 0;

    const grVerbSend = ctx.createGain();
    grVerbSend.gain.value = 0.16;

    this.guitarRhythmIn.connect(grPreHpf);
    grPreHpf.connect(this.guitarRhythmShaper);
    this.guitarRhythmShaper.connect(grWarmBody);
    grWarmBody.connect(grDeHarsh);
    grDeHarsh.connect(grCabLpf);
    grCabLpf.connect(this.guitarRhythmOut);
    this.guitarRhythmOut.connect(this.sidechainGain);
    this.guitarRhythmOut.connect(grVerbSend);
    grVerbSend.connect(this.musicReverbBus);

    // 5c. Shared Warm Big-Band Horn & Sax Bus (warm 600Hz body, -3.5dB @ 3.2kHz tame, 5.6kHz LPF)
    this.hornIn = ctx.createGain();
    this.hornIn.gain.value = 1;

    this.hornShaper = ctx.createWaveShaper();
    this.hornShaper.curve = this.hornClipCurve;
    this.hornShaper.oversample = oversampleMode;

    const hornBody = ctx.createBiquadFilter();
    hornBody.type = 'peaking';
    hornBody.frequency.value = 600;
    hornBody.gain.value = 1.6;
    hornBody.Q.value = 1.1;

    const hornDeHarsh = ctx.createBiquadFilter();
    hornDeHarsh.type = 'peaking';
    hornDeHarsh.frequency.value = 3200;
    hornDeHarsh.gain.value = -3.5;
    hornDeHarsh.Q.value = 1.0;

    const hornLpf = ctx.createBiquadFilter();
    hornLpf.type = 'lowpass';
    hornLpf.frequency.value = 5600;
    hornLpf.Q.value = 0.7;

    this.hornOut = ctx.createGain();
    this.hornOut.gain.value = this.mixMode === 'modern' ? 0.88 : 0;

    const hornVerbSend = ctx.createGain();
    hornVerbSend.gain.value = 0.28;
    const hornDelaySend = ctx.createGain();
    hornDelaySend.gain.value = 0.14;

    this.hornIn.connect(this.hornShaper);
    this.hornShaper.connect(hornBody);
    hornBody.connect(hornDeHarsh);
    hornDeHarsh.connect(hornLpf);
    hornLpf.connect(this.hornOut);
    this.hornOut.connect(this.musicDryGain);
    this.hornOut.connect(hornVerbSend);
    hornVerbSend.connect(this.musicReverbBus);
    this.hornOut.connect(hornDelaySend);
    hornDelaySend.connect(this.musicDelayBus);

    // 5d. Shared Leslie Rotary / Rhodes Stereo Tremolo Bus (1 persistent LFO total!)
    this.rotaryIn = ctx.createGain();
    this.rotaryIn.gain.value = 1;

    this.rotaryShaper = ctx.createWaveShaper();
    this.rotaryShaper.curve = this.rotaryClipCurve;
    this.rotaryShaper.oversample = oversampleMode;

    const rotLpf = ctx.createBiquadFilter();
    rotLpf.type = 'lowpass';
    rotLpf.frequency.value = 5800;
    rotLpf.Q.value = 0.65;

    const rotGainL = ctx.createGain();
    rotGainL.gain.value = 0.82;
    const rotGainR = ctx.createGain();
    rotGainR.gain.value = 0.82;

    this.rotaryOut = ctx.createGain();
    this.rotaryOut.gain.value = this.mixMode === 'modern' ? 0.88 : 0;

    const rotVerbSend = ctx.createGain();
    rotVerbSend.gain.value = 0.30;

    this.rotaryIn.connect(this.rotaryShaper);
    this.rotaryShaper.connect(rotLpf);
    rotLpf.connect(rotGainL);
    rotLpf.connect(rotGainR);
    this.connectPannedStatic(ctx, rotGainL, this.rotaryOut, -0.52);
    this.connectPannedStatic(ctx, rotGainR, this.rotaryOut, 0.52);
    this.rotaryOut.connect(this.sidechainGain);
    this.rotaryOut.connect(rotVerbSend);
    rotVerbSend.connect(this.musicReverbBus);

    this.rotaryLfo = ctx.createOscillator();
    this.rotaryLfo.type = 'sine';
    this.rotaryLfo.frequency.value = 1.6;
    this.rotaryDepthL = ctx.createGain();
    this.rotaryDepthL.gain.value = this.mixMode === 'modern' && !this.isLowCpu() ? 0.14 : 0;
    this.rotaryDepthR = ctx.createGain();
    this.rotaryDepthR.gain.value = this.mixMode === 'modern' && !this.isLowCpu() ? -0.14 : 0;
    this.rotaryLfo.connect(this.rotaryDepthL);
    this.rotaryLfo.connect(this.rotaryDepthR);
    this.rotaryDepthL.connect(rotGainL.gain);
    this.rotaryDepthR.connect(rotGainR.gain);
    this.rotaryLfo.start();

    // 5e. Persistent '80s Roland JC-120 Stereo Chorus Bus (silky 6.0kHz LPF, ZERO 2.8kHz spike!)
    this.chorusIn = ctx.createGain();
    this.chorusIn.gain.value = 1;

    const chorusDry = ctx.createGain();
    chorusDry.gain.value = 0.64;

    const chorusDelayL = ctx.createDelay(0.05);
    chorusDelayL.delayTime.value = 0.012;
    const chorusDelayR = ctx.createDelay(0.05);
    chorusDelayR.delayTime.value = 0.016;

    const chorusWetL = ctx.createGain();
    chorusWetL.gain.value = 0.42;
    const chorusWetR = ctx.createGain();
    chorusWetR.gain.value = 0.42;

    const chorusWarmLpf = ctx.createBiquadFilter();
    chorusWarmLpf.type = 'lowpass';
    chorusWarmLpf.frequency.value = 6000;
    chorusWarmLpf.Q.value = 0.65;

    this.chorusOut = ctx.createGain();
    this.chorusOut.gain.value = this.mixMode === 'modern' ? 0.90 : 0;

    const chorusVerbSend = ctx.createGain();
    chorusVerbSend.gain.value = 0.30;
    const chorusDelaySend = ctx.createGain();
    chorusDelaySend.gain.value = 0.30;

    this.chorusIn.connect(chorusDry);
    chorusDry.connect(chorusWarmLpf);
    this.chorusIn.connect(chorusDelayL);
    this.chorusIn.connect(chorusDelayR);
    chorusDelayL.connect(chorusWetL);
    chorusDelayR.connect(chorusWetR);
    this.connectPannedStatic(ctx, chorusWetL, chorusWarmLpf, -0.74);
    this.connectPannedStatic(ctx, chorusWetR, chorusWarmLpf, 0.74);
    chorusWarmLpf.connect(this.chorusOut);
    this.chorusOut.connect(this.musicDryGain);
    this.chorusOut.connect(chorusVerbSend);
    chorusVerbSend.connect(this.musicReverbBus);
    this.chorusOut.connect(chorusDelaySend);
    chorusDelaySend.connect(this.musicDelayBus);

    this.chorusLfo = ctx.createOscillator();
    this.chorusLfo.type = 'sine';
    this.chorusLfo.frequency.value = 0.52;
    this.chorusDepthL = ctx.createGain();
    this.chorusDepthL.gain.value = this.mixMode === 'modern' && !this.isLowCpu() ? 0.0022 : 0;
    this.chorusDepthR = ctx.createGain();
    this.chorusDepthR.gain.value = this.mixMode === 'modern' && !this.isLowCpu() ? -0.0022 : 0;
    this.chorusLfo.connect(this.chorusDepthL);
    this.chorusLfo.connect(this.chorusDepthR);
    this.chorusDepthL.connect(chorusDelayL.delayTime);
    this.chorusDepthR.connect(chorusDelayR.delayTime);
    this.chorusLfo.start();

    // 5f. Persistent Warm TB-303 Acid Drive Bus (warm drive 2.6, 75Hz HPF -> 3.4kHz LPF, zero screech!)
    this.acidDriveIn = ctx.createGain();
    this.acidDriveIn.gain.value = 1;

    const acidPreHpf = ctx.createBiquadFilter();
    acidPreHpf.type = 'highpass';
    acidPreHpf.frequency.value = 75;
    acidPreHpf.Q.value = 0.7;

    this.acidShaper = ctx.createWaveShaper();
    this.acidShaper.curve = this.acidDriveCurve;
    this.acidShaper.oversample = oversampleMode;

    const acidPostLpf = ctx.createBiquadFilter();
    acidPostLpf.type = 'lowpass';
    acidPostLpf.frequency.value = 3400;
    acidPostLpf.Q.value = 0.75;

    this.acidDriveOut = ctx.createGain();
    this.acidDriveOut.gain.value = this.mixMode === 'modern' ? 0.68 : 0;

    const acidVerbSend = ctx.createGain();
    acidVerbSend.gain.value = 0.10;
    const acidDelaySend = ctx.createGain();
    acidDelaySend.gain.value = 0.16;

    this.acidDriveIn.connect(acidPreHpf);
    acidPreHpf.connect(this.acidShaper);
    this.acidShaper.connect(acidPostLpf);
    acidPostLpf.connect(this.acidDriveOut);
    this.acidDriveOut.connect(this.sidechainGain);
    this.acidDriveOut.connect(acidVerbSend);
    acidVerbSend.connect(this.musicReverbBus);
    this.acidDriveOut.connect(acidDelaySend);
    acidDelaySend.connect(this.musicDelayBus);

    // 5g. Persistent Warm Talkbox Vocal Bus (4.2kHz LPF, oversampled warm tube saturation)
    this.talkboxIn = ctx.createGain();
    this.talkboxIn.gain.value = 1;

    this.talkboxShaper = ctx.createWaveShaper();
    this.talkboxShaper.curve = this.talkboxSatCurve;
    this.talkboxShaper.oversample = oversampleMode;

    const talkboxLpf = ctx.createBiquadFilter();
    talkboxLpf.type = 'lowpass';
    talkboxLpf.frequency.value = 4200;
    talkboxLpf.Q.value = 0.7;

    this.talkboxOut = ctx.createGain();
    this.talkboxOut.gain.value = this.mixMode === 'modern' ? 0.80 : 0;

    const talkboxVerbSend = ctx.createGain();
    talkboxVerbSend.gain.value = 0.24;
    const talkboxDelaySend = ctx.createGain();
    talkboxDelaySend.gain.value = 0.20;

    this.talkboxIn.connect(this.talkboxShaper);
    this.talkboxShaper.connect(talkboxLpf);
    talkboxLpf.connect(this.talkboxOut);
    this.talkboxOut.connect(this.musicDryGain);
    this.talkboxOut.connect(talkboxVerbSend);
    talkboxVerbSend.connect(this.musicReverbBus);
    this.talkboxOut.connect(talkboxDelaySend);
    talkboxDelaySend.connect(this.musicDelayBus);

    // 6. SFX Bus with -2.5 dB @ 3.2 kHz De-Harsh Filter (crisp arcade punch, zero ear fatigue!)
    this.sfxGain = ctx.createGain();
    this.sfxGain.gain.value = this.sfxVol;

    this.sfxDeHarshFilter = ctx.createBiquadFilter();
    this.sfxDeHarshFilter.type = 'peaking';
    this.sfxDeHarshFilter.frequency.value = 3200;
    this.sfxDeHarshFilter.Q.value = 1.0;
    this.sfxDeHarshFilter.gain.value = -2.5;

    this.sfxGain.connect(this.sfxDeHarshFilter);
    this.sfxDeHarshFilter.connect(this.compressor);

    this.sfxReverbBus = ctx.createGain();
    this.sfxReverbBus.gain.value = 1;
    this.sfxReverbSend = ctx.createGain();
    this.sfxReverbSend.gain.value = this.mixMode === 'modern' ? this.sfxVol * 0.22 : 0;
    this.sfxReverbBus.connect(this.sfxReverbSend);
    this.sfxReverbSend.connect(this.reverbPreHpf);

    this.applyMixModeParams(false);
  }

  private createAnalogPeriodicWaves(ctx: AudioContext): void {
    if (typeof ctx.createPeriodicWave !== 'function') return;
    const N = 24;

    // 1. Warm Band-Limited Analog Saw (natural Juno/Prophet high-harmonic rolloff)
    const sawReal = new Float32Array(N);
    const sawImag = new Float32Array(N);
    for (let k = 1; k < N; k++) {
      const rolloff = Math.exp(-0.085 * (k - 1));
      sawImag[k] = (2 / (Math.PI * k)) * rolloff;
    }
    this.warmSawWave = ctx.createPeriodicWave(sawReal, sawImag, { disableNormalization: false });

    // 2. Warm Band-Limited Analog Square / Hollow Pulse (odd harmonics w/ gentle rolloff)
    const sqReal = new Float32Array(N);
    const sqImag = new Float32Array(N);
    for (let k = 1; k < N; k += 2) {
      const rolloff = Math.exp(-0.095 * (k - 1));
      sqImag[k] = (4 / (Math.PI * k)) * rolloff;
    }
    this.warmSquareWave = ctx.createPeriodicWave(sqReal, sqImag, { disableNormalization: false });

    // 3. Warm French-Horn / Studio Brass Wave (rich 1st-5th harmonics, silky upper tail)
    const brReal = new Float32Array(N);
    const brImag = new Float32Array(N);
    const brProfile = [0, 1.0, 0.82, 0.62, 0.44, 0.30, 0.20, 0.13, 0.08, 0.05, 0.03, 0.018, 0.01];
    for (let k = 1; k < Math.min(N, brProfile.length); k++) {
      brImag[k] = brProfile[k];
    }
    this.warmBrassWave = ctx.createPeriodicWave(brReal, brImag, { disableNormalization: false });

    // 4. Authentic Hammond B3 Drawbar Wave (8', 4', 2-2/3', 2', 1-3/5', 1')
    const orgReal = new Float32Array(N);
    const orgImag = new Float32Array(N);
    orgImag[1] = 1.0;
    orgImag[2] = 0.72;
    orgImag[3] = 0.44;
    orgImag[4] = 0.34;
    orgImag[6] = 0.16;
    orgImag[8] = 0.09;
    this.warmOrganWave = ctx.createPeriodicWave(orgReal, orgImag, { disableNormalization: false });
  }

  private createCrossfadeCurves(): void {
    const pts = 32;
    const fin = new Float32Array(new ArrayBuffer(pts * 4));
    const fout = new Float32Array(new ArrayBuffer(pts * 4));
    for (let i = 0; i < pts; i++) {
      const t = i / (pts - 1);
      fin[i] = Math.sin(t * Math.PI * 0.5);
      fout[i] = Math.cos(t * Math.PI * 0.5);
    }
    this.fadeInCurve = fin;
    this.fadeOutCurve = fout;
  }

  private applyOscWave(osc: OscillatorNode, kind: AnalogWaveKind): void {
    if (kind === 'sine' || kind === 'triangle') {
      osc.type = kind;
      return;
    }
    const wave =
      kind === 'saw'
        ? this.warmSawWave
        : kind === 'square'
          ? this.warmSquareWave
          : kind === 'brass'
            ? this.warmBrassWave
            : this.warmOrganWave;
    if (wave && typeof osc.setPeriodicWave === 'function') {
      osc.setPeriodicWave(wave);
    } else {
      osc.type = kind === 'square' ? 'square' : 'sawtooth';
    }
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

  /** Asymmetric tube overdrive curve with zero DC offset at x=0 (warm 2nd-harmonic guitar crunch). */
  private createTubeOverdriveCurve(drive: number, bias: number): Float32Array<ArrayBuffer> {
    const samples = 1024;
    const curve = new Float32Array(new ArrayBuffer(samples * 4));
    const dc = Math.tanh(drive * bias);
    const norm = Math.max(0.1, Math.tanh(drive * (1 + bias)) - dc);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / (samples - 1) - 1;
      const y = (Math.tanh(drive * (x + bias)) - dc) / norm;
      curve[i] = Math.max(-1, Math.min(1, y));
    }
    return curve;
  }

  /** Soft-diode asymmetric clipper with zero DC offset for warm TB-303 resonance. */
  private createDiodeClipCurve(drive: number): Float32Array<ArrayBuffer> {
    const samples = 1024;
    const curve = new Float32Array(new ArrayBuffer(samples * 4));
    const posNorm = Math.tanh(drive * 1.14);
    const negNorm = Math.tanh(drive * 0.88);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / (samples - 1) - 1;
      const y = x >= 0 ? Math.tanh(x * drive * 1.14) / posNorm : Math.tanh(x * drive * 0.88) / negNorm;
      curve[i] = Math.max(-1, Math.min(1, y));
    }
    return curve;
  }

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
        const damp = 0.72 + norm * 0.22;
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
        if (this.ctx.state === 'suspended' && !this.cabinetSuspended) {
          void this.ctx.resume().catch(() => {});
        }
        if (!this.fadingOut && this.playing) {
          this.musicFadeGain.gain.setTargetAtTime(1, now, 0.03);
        }
        this.applyMixModeParams(true);
      }
    });
  }

  // -------------------------------------------------------------------------
  // Public Control API (100% Backwards-Compatible + v3.0 Studio Streaming API)
  // -------------------------------------------------------------------------

  public setMixMode(mode: AudioMixMode): void {
    if (this.mixMode === mode) return;
    const prevTrack = this.currentTrack;
    const wasPlaying = this.playing && prevTrack !== null;
    const prevData = prevTrack ? TRACKS[prevTrack] : null;
    const syncStep = prevData ? this.estimateCurrentStep(prevData) : 0;

    this.mixMode = mode;
    this.applyMixModeParams(true);

    if (wasPlaying && prevTrack && prevData && this.ctx && !this.fadingOut) {
      const token = ++this.playToken;
      this.clearFallbackTimer();
      const stepSec = 60 / prevData.bpm / 4;
      const offsetSec = syncStep * stepSec;
      if (this.canUseStudioMp3(prevTrack)) {
        this.launchStudioTrack(prevTrack, prevData, token, offsetSec, true);
      } else {
        this.startSynthSequencer(prevData, syncStep, true);
      }
    }
  }

  public setModernMix(enabled: boolean): void {
    this.setMixMode(enabled ? 'modern' : 'classic');
  }

  public getMixMode(): AudioMixMode {
    return this.mixMode;
  }

  public setPausedMuffle(paused: boolean): void {
    if (this.pausedMuffle === paused) return;
    this.pausedMuffle = paused;
    this.applyMixModeParams(true, 0.055);
  }

  public setCombatIntensity(level: CombatIntensityLevel): void {
    const next: CombatIntensityLevel = level >= 2 ? 2 : level <= 0 ? 0 : 1;
    if (this.combatIntensity === next) return;
    this.combatIntensity = next;
    this.applyMixModeParams(true, 0.18);
  }

  public getCombatIntensity(): CombatIntensityLevel {
    return this.combatIntensity;
  }

  private getIntensityLowDb(): number {
    if (this.pausedMuffle) return 0;
    return this.combatIntensity === 2 ? 2.2 : this.combatIntensity === 1 ? 1.2 : 0;
  }

  private getIntensityBodyDb(): number {
    if (this.pausedMuffle) return 0;
    return this.combatIntensity === 2 ? 1.4 : this.combatIntensity === 1 ? 0.8 : 0;
  }

  private getIntensityVolumeGain(): number {
    if (this.pausedMuffle) return 1.0;
    return this.combatIntensity === 2 ? 1.18 : this.combatIntensity === 1 ? 1.09 : 1.0;
  }

  private getIntensityDrumGain(): number {
    if (this.pausedMuffle) return 1.0;
    return this.combatIntensity === 2 ? 1.10 : this.combatIntensity === 1 ? 1.05 : 1.0;
  }

  private getTargetMixFilterFreq(): number {
    if (this.pausedMuffle) return 650;
    return this.ctx ? Math.min(20500, this.ctx.sampleRate * 0.48) : 20000;
  }

  private getTargetSynthLpfFreq(): number {
    return this.mixMode === 'modern' ? 14500 : 9500;
  }

  public setLowCpuMode(enabled: boolean): void {
    if (this.forcedLowCpu === enabled) return;
    this.forcedLowCpu = enabled;
    if (!enabled) {
      this.autoLowCpu = false;
      this.driftStrikes = 0;
    }
    this.applyMixModeParams(true);
  }

  private resolveSectionForBar(data: TrackData, barIdx: number): SongSection {
    if (data.bars >= 16) {
      if (barIdx < 4) return 'A';
      if (barIdx < 8) return 'A2';
      if (barIdx < 12) return 'B';
      return 'C';
    }
    if (data.bars >= 4 && barIdx >= Math.floor(data.bars / 2)) {
      return 'B';
    }
    return 'A';
  }

  private estimateCurrentStep(data: TrackData): number {
    if (this.activeEngine === 'studio' && this.ctx && this.activeStudioMeta) {
      const stepSec = 60 / data.bpm / 4;
      const elapsed = Math.max(0, this.ctx.currentTime - this.studioStartCtxTime) + this.studioOffsetInLoopSec;
      const loopDur = Math.max(
        stepSec,
        this.activeStudioMeta.loop
          ? this.activeStudioMeta.loopEndSec - this.activeStudioMeta.loopStartSec
          : data.length * stepSec
      );
      const posSec = this.activeStudioMeta.loop ? elapsed % loopDur : Math.min(loopDur, elapsed);
      return Math.max(0, Math.min(data.length - 1, Math.floor(posSec / stepSec)));
    }
    return Math.max(0, Math.min(data.length - 1, this.lastRenderedStep));
  }

  public getPlaybackPosition(): PlaybackPosition {
    const data = this.currentTrack ? TRACKS[this.currentTrack] : null;
    const playing = this.isPlaying();
    if (!data || !playing) {
      return {
        bar: 1,
        totalBars: data ? data.bars : 16,
        section: 'A',
        sectionLabel: SECTION_LABELS.A,
        step: 0,
        playing: false
      };
    }
    const step = this.estimateCurrentStep(data);
    const barIdx = Math.floor(step / 16);
    const section = this.resolveSectionForBar(data, barIdx);
    return {
      bar: barIdx + 1,
      totalBars: data.bars,
      section,
      sectionLabel: SECTION_LABELS[section],
      step,
      playing: true
    };
  }

  private applyMixModeParams(smooth: boolean, overrideTc?: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const tc = overrideTc ?? (smooth ? 0.022 : 0.002);
    const modern = this.mixMode === 'modern';
    const lowCpu = this.isLowCpu();
    const oversample: OverSampleType = lowCpu ? 'none' : '2x';
    const synthActive = this.activeEngine === 'synth';
    const track = this.currentTrack ? TRACKS[this.currentTrack] : null;
    const reverbMix = track ? track.reverbMix : 0.30;
    const delayMix = track ? track.delayMix : 0.22;
    const pauseWetScale = this.pausedMuffle ? 0.24 : 1.0;

    if (this.musicSaturator) {
      this.musicSaturator.curve = modern ? this.softClipCurve : null;
      this.musicSaturator.oversample = oversample;
    }
    if (this.guitarLeadShaper) this.guitarLeadShaper.oversample = oversample;
    if (this.guitarRhythmShaper) this.guitarRhythmShaper.oversample = oversample;
    if (this.hornShaper) this.hornShaper.oversample = oversample;
    if (this.rotaryShaper) this.rotaryShaper.oversample = oversample;
    if (this.acidShaper) this.acidShaper.oversample = oversample;
    if (this.talkboxShaper) this.talkboxShaper.oversample = oversample;

    if (this.guitarLeadOut) {
      this.guitarLeadOut.gain.setTargetAtTime(modern ? 0.72 : 0, now, tc);
    }
    if (this.guitarRhythmOut) {
      this.guitarRhythmOut.gain.setTargetAtTime(modern ? 0.66 : 0, now, tc);
    }
    if (this.hornOut) {
      this.hornOut.gain.setTargetAtTime(modern ? 0.88 : 0, now, tc);
    }
    if (this.rotaryOut) {
      this.rotaryOut.gain.setTargetAtTime(modern ? 0.88 : 0, now, tc);
    }
    if (this.rotaryLfo) {
      // Smoothly spin Leslie speaker from chorale (1.6Hz) -> rock spin (5.4Hz) on high intensity
      const targetRate = !this.pausedMuffle && this.combatIntensity >= 1 ? 5.4 : 1.6;
      this.rotaryLfo.frequency.setTargetAtTime(targetRate, now, 0.28);
    }
    if (this.rotaryDepthL && this.rotaryDepthR) {
      const depth = modern && !lowCpu ? 0.14 : 0;
      this.rotaryDepthL.gain.setTargetAtTime(depth, now, tc);
      this.rotaryDepthR.gain.setTargetAtTime(-depth, now, tc);
    }
    if (this.chorusOut) {
      this.chorusOut.gain.setTargetAtTime(modern ? 0.90 : 0, now, tc);
    }
    if (this.chorusDepthL && this.chorusDepthR) {
      const cDepth = modern && !lowCpu ? 0.0022 : 0;
      this.chorusDepthL.gain.setTargetAtTime(cDepth, now, tc);
      this.chorusDepthR.gain.setTargetAtTime(-cDepth, now, tc);
    }
    if (this.acidDriveOut) {
      this.acidDriveOut.gain.setTargetAtTime(modern ? 0.68 : 0, now, tc);
    }
    if (this.talkboxOut) {
      this.talkboxOut.gain.setTargetAtTime(modern ? 0.80 : 0, now, tc);
    }
    if (this.musicDryGain) {
      this.musicDryGain.gain.setTargetAtTime(modern ? 0.94 : 1.38, now, tc);
    }
    if (this.synthDeHarshFilter) {
      this.synthDeHarshFilter.gain.setTargetAtTime(modern ? -4.0 : -2.5, now, tc);
    }
    if (this.synthVelvetShelf) {
      this.synthVelvetShelf.gain.setTargetAtTime(modern ? -2.8 : -3.2, now, tc);
    }
    if (this.synthVelvetLpf) {
      this.synthVelvetLpf.frequency.setTargetAtTime(this.getTargetSynthLpfFreq(), now, tc);
    }
    if (this.musicLowShelf) {
      this.musicLowShelf.gain.setTargetAtTime(modern ? 2.0 : 1.0, now, tc);
    }

    // Shared downstream Pause Muffle (650 Hz) + Warm Combat Intensity (85 Hz / 900 Hz -- NEVER 2.5-5.5 kHz!)
    if (this.musicMixFilter) {
      const targetFreq = this.getTargetMixFilterFreq();
      const targetQ = this.pausedMuffle ? 0.9 : 0.55;
      this.musicMixFilter.frequency.setTargetAtTime(targetFreq, now, tc);
      this.musicMixFilter.Q.setTargetAtTime(targetQ, now, tc);
    }
    if (this.combatEqLow) {
      this.combatEqLow.gain.setTargetAtTime(this.getIntensityLowDb(), now, tc);
    }
    if (this.combatEqBody) {
      this.combatEqBody.gain.setTargetAtTime(this.getIntensityBodyDb(), now, tc);
    }
    if (this.musicCombatGain) {
      this.musicCombatGain.gain.setTargetAtTime(this.getIntensityVolumeGain(), now, tc);
    }
    if (this.musicDrumBus) {
      this.musicDrumBus.gain.setTargetAtTime(this.getIntensityDrumGain(), now, tc);
    }
    if (this.musicPauseGain) {
      this.musicPauseGain.gain.setTargetAtTime(this.pausedMuffle ? 0.63 : 1.0, now, tc);
    }

    // Only drive synth reverb/delay buses when Web Audio synth fallback is active!
    if (this.musicReverbSend) {
      const val =
        modern && synthActive && !this.pausedByVisibility && !this.fadingOut && this.currentTrack
          ? reverbMix * this.musicVol * 0.44 * pauseWetScale
          : 0;
      this.musicReverbSend.gain.setTargetAtTime(val, now, tc);
    }
    if (this.musicDelaySend) {
      const val =
        modern && synthActive && !this.pausedByVisibility && !this.fadingOut && this.currentTrack
          ? delayMix * 0.36 * pauseWetScale
          : 0;
      this.musicDelaySend.gain.setTargetAtTime(val, now, tc);
    }
    if (this.sfxReverbSend) {
      this.sfxReverbSend.gain.setTargetAtTime(modern ? this.sfxVol * 0.22 : 0, now, tc);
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
    const leftSec = Math.max(0.12, Math.min(0.65, beatSec * 0.75));
    const rightSec = Math.max(0.10, Math.min(0.55, beatSec * 0.5));

    if (flushFeedback && this.delayFbL && this.delayFbR) {
      this.delayFbL.gain.cancelScheduledValues(now);
      this.delayFbR.gain.cancelScheduledValues(now);
      this.delayFbL.gain.setValueAtTime(0, now);
      this.delayFbR.gain.setValueAtTime(0, now);
      this.delayL.delayTime.cancelScheduledValues(now);
      this.delayR.delayTime.cancelScheduledValues(now);
      this.delayL.delayTime.setValueAtTime(leftSec, now + 0.015);
      this.delayR.delayTime.setValueAtTime(rightSec, now + 0.015);
      this.delayFbL.gain.setTargetAtTime(0.24, now + 0.04, 0.02);
      this.delayFbR.gain.setTargetAtTime(0.22, now + 0.04, 0.02);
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
    return this.playing && this.currentTrack !== null;
  }

  public getCurrentTrack(): string | null {
    return this.currentTrack;
  }

  // -------------------------------------------------------------------------
  // Studio MP3 Streaming Layer: 2-Track LRU Cache, Prefetch & 180ms Crossfade
  // -------------------------------------------------------------------------

  private touchDecodedLru(track: string): AudioBuffer | null {
    const existing = this.decodedCache.get(track);
    if (!existing) return null;
    this.decodedCache.delete(track);
    this.decodedCache.set(track, existing);
    return existing;
  }

  private putDecodedLru(track: string, buf: AudioBuffer): void {
    this.decodedCache.delete(track);
    this.decodedCache.set(track, buf);
    while (this.decodedCache.size > MAX_DECODED_LRU_TRACKS) {
      let evictKey: string | null = null;
      for (const k of this.decodedCache.keys()) {
        if (k !== track && k !== this.currentTrack) {
          evictKey = k;
          break;
        }
      }
      if (!evictKey) {
        for (const k of this.decodedCache.keys()) {
          if (k !== track) {
            evictKey = k;
            break;
          }
        }
      }
      if (!evictKey) break;
      this.decodedCache.delete(evictKey);
    }
  }

  private putRawLru(track: string, raw: ArrayBuffer): void {
    this.rawByteCache.delete(track);
    this.rawByteCache.set(track, raw);
    while (!this.keepAllRaw && this.rawByteCache.size > MAX_RAW_PREFETCH_TRACKS) {
      const oldest = this.rawByteCache.keys().next().value;
      if (!oldest || oldest === track) break;
      this.rawByteCache.delete(oldest);
    }
  }

  private fetchRawTrackBytes(track: string): Promise<ArrayBuffer | null> {
    const meta = STUDIO_TRACK_MANIFEST[track as MusicTrackExt];
    if (!meta || this.isOfflineEnv() || typeof fetch !== 'function') {
      return Promise.resolve(null);
    }
    const cachedRaw = this.rawByteCache.get(track);
    if (cachedRaw) {
      return Promise.resolve(cachedRaw);
    }
    const existing = this.rawFetchInFlight.get(track);
    if (existing) return existing;

    const req = fetch(assetUrl(meta.src))
      .then((res) => {
        if (!res.ok) return null;
        return res.arrayBuffer();
      })
      .then((buf) => {
        this.rawFetchInFlight.delete(track);
        if (buf && buf.byteLength > 256) {
          this.putRawLru(track, buf);
          return buf;
        }
        return null;
      })
      .catch(() => {
        this.rawFetchInFlight.delete(track);
        return null;
      });
    this.rawFetchInFlight.set(track, req);
    return req;
  }

  /** Downloads every song in the background, one after the other, so a scene change never waits for music. */
  public preloadAllTracks(): void {
    if (this.keepAllRaw) return;
    this.keepAllRaw = true;
    void (async () => {
      for (const track of Object.keys(STUDIO_TRACK_MANIFEST)) await this.fetchRawTrackBytes(track);
    })();
  }

  private loadStudioBuffer(track: string): Promise<AudioBuffer | null> {
    if (!this.ctx) return Promise.resolve(null);
    const cached = this.touchDecodedLru(track);
    if (cached) return Promise.resolve(cached);

    const inFlight = this.decodeInFlight.get(track);
    if (inFlight) return inFlight;

    const ctx = this.ctx;
    const job = this.fetchRawTrackBytes(track)
      .then(async (raw) => {
        if (!raw || !this.ctx || this.ctx !== ctx) return null;
        // Slice copy so decodeAudioData never detaches a shared cached ArrayBuffer
        const copy = raw.slice(0);
        const decoded = await ctx.decodeAudioData(copy);
        if (!this.keepAllRaw) this.rawByteCache.delete(track);
        this.putDecodedLru(track, decoded);
        return decoded;
      })
      .catch(() => null)
      .finally(() => {
        this.decodeInFlight.delete(track);
      });

    this.decodeInFlight.set(track, job);
    return job;
  }

  /**
   * Proactively fetches & decodes a Studio MP3 track into the 2-track LRU cache
   * (e.g. stage bossMusic) for 0ms transitions without exceeding < 9 MB RAM on Pi Zero 2 W.
   */
  public prefetchTrack(track: MusicTrackExt | string): void {
    if (!STUDIO_TRACK_MANIFEST[track as MusicTrackExt]) return;
    if (this.isOfflineEnv() || typeof fetch !== 'function') return;
    if (this.touchDecodedLru(track)) return;
    if (this.ctx) {
      void this.loadStudioBuffer(track);
    } else {
      void this.fetchRawTrackBytes(track);
    }
  }

  private applyEqualPowerFadeIn(gainParam: AudioParam, now: number, durSec: number): void {
    gainParam.cancelScheduledValues(now);
    gainParam.setValueAtTime(0.0001, now);
    if (this.fadeInCurve && durSec >= 0.015) {
      try {
        gainParam.setValueCurveAtTime(this.fadeInCurve, now, durSec);
        return;
      } catch {
        // Fallback to linear ramp if overlapping automation exists
      }
    }
    gainParam.linearRampToValueAtTime(1.0, now + Math.max(0.01, durSec));
  }

  private applyEqualPowerFadeOut(gainParam: AudioParam, now: number, durSec: number): void {
    const startVal = Math.max(0.0001, Math.min(1.0, gainParam.value));
    gainParam.cancelScheduledValues(now);
    gainParam.setValueAtTime(startVal, now);
    if (this.fadeOutCurve && durSec >= 0.015) {
      try {
        if (startVal >= 0.98) {
          gainParam.setValueCurveAtTime(this.fadeOutCurve, now, durSec);
          return;
        }
        const scaled = new Float32Array(this.fadeOutCurve.length);
        for (let i = 0; i < this.fadeOutCurve.length; i++) {
          scaled[i] = this.fadeOutCurve[i] * startVal;
        }
        gainParam.setValueCurveAtTime(scaled, now, durSec);
        return;
      } catch {
        // Fallback to linear ramp
      }
    }
    gainParam.linearRampToValueAtTime(0.0001, now + Math.max(0.01, durSec));
  }

  private releaseActiveStudioSource(fadeSec: number): void {
    const src = this.activeStudioSource;
    const gain = this.activeStudioGain;
    this.activeStudioSource = null;
    this.activeStudioGain = null;
    this.activeStudioMeta = null;
    if (!src || !gain || !this.ctx) return;

    const now = this.ctx.currentTime;
    if (fadeSec > 0.005) {
      this.applyEqualPowerFadeOut(gain.gain, now, fadeSec);
      const stopAt = now + fadeSec + 0.025;
      src.onended = () => {
        try {
          src.disconnect();
          gain.disconnect();
        } catch {
          // Ignore already disconnected
        }
      };
      try {
        src.stop(stopAt);
      } catch {
        try {
          src.disconnect();
          gain.disconnect();
        } catch {
          // Ignore
        }
      }
    } else {
      src.onended = null;
      try {
        src.stop(now);
      } catch {
        // Ignore already stopped
      }
      try {
        src.disconnect();
        gain.disconnect();
      } catch {
        // Ignore
      }
    }
  }

  private clearFallbackTimer(): void {
    if (this.fallbackTimer !== null) {
      window.clearTimeout(this.fallbackTimer);
      this.fallbackTimer = null;
    }
  }

  private clearFadeOutTimer(): void {
    if (this.fadeOutTimer !== null) {
      window.clearTimeout(this.fadeOutTimer);
      this.fadeOutTimer = null;
    }
  }

  private stopSynthTimerOnly(fadeOutSec: number): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    this.nextNoteTime = 0;
    this.sidechainEndTime = 0;
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.synthOutGain && fadeOutSec > 0) {
        this.applyEqualPowerFadeOut(this.synthOutGain.gain, now, fadeOutSec);
      }
      if (this.musicReverbSend) {
        this.musicReverbSend.gain.setTargetAtTime(0, now, 0.025);
      }
      if (this.musicDelaySend) {
        this.musicDelaySend.gain.setTargetAtTime(0, now, 0.015);
      }
    }
  }

  private startStudioSource(
    _track: string,
    buf: AudioBuffer,
    meta: StudioTrackMeta,
    offsetInLoopSec: number,
    crossfade: boolean
  ): void {
    if (!this.ctx || !this.studioMusicBus) return;
    const now = this.ctx.currentTime;
    const fadeSec = crossfade ? CROSSFADE_SEC : 0.02;

    // Equal-power crossfade out any previous studio source or active synth fallback
    this.releaseActiveStudioSource(fadeSec);
    if (this.timer !== null || this.activeEngine === 'synth') {
      this.stopSynthTimerOnly(fadeSec);
    } else if (this.synthOutGain) {
      this.synthOutGain.gain.cancelScheduledValues(now);
      this.synthOutGain.gain.setValueAtTime(0.0001, now);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const srcGain = this.ctx.createGain();
    src.connect(srcGain);
    srcGain.connect(this.studioMusicBus);

    let startOffset = 0;
    let effectiveLoopOffset = 0;
    if (meta.loop) {
      const safeStart = Math.max(0, Math.min(buf.duration - 0.05, meta.loopStartSec));
      const safeEnd = Math.max(safeStart + 0.05, Math.min(buf.duration, meta.loopEndSec));
      const loopDur = Math.max(0.05, safeEnd - safeStart);
      src.loop = true;
      src.loopStart = safeStart;
      src.loopEnd = safeEnd;
      effectiveLoopOffset = ((offsetInLoopSec % loopDur) + loopDur) % loopDur;
      startOffset = safeStart + effectiveLoopOffset;
    } else {
      src.loop = false;
      effectiveLoopOffset = Math.max(0, Math.min(Math.max(0, buf.duration - 0.02), offsetInLoopSec));
      startOffset = effectiveLoopOffset;
      src.onended = () => {
        if (this.activeStudioSource === src) {
          this.activeStudioSource = null;
          this.activeStudioGain = null;
          this.activeStudioMeta = null;
          this.activeEngine = 'none';
          this.playing = false;
        }
        try {
          src.disconnect();
          srcGain.disconnect();
        } catch {
          // Ignore
        }
      };
    }

    if (crossfade) {
      this.applyEqualPowerFadeIn(srcGain.gain, now, fadeSec);
    } else {
      srcGain.gain.setValueAtTime(0.0001, now);
      srcGain.gain.linearRampToValueAtTime(1.0, now + 0.015);
    }

    src.start(now, startOffset);
    this.activeStudioSource = src;
    this.activeStudioGain = srcGain;
    this.activeStudioMeta = meta;
    this.studioStartCtxTime = now;
    this.studioOffsetInLoopSec = effectiveLoopOffset;
    this.activeEngine = 'studio';
    this.playing = true;
    this.applyMixModeParams(true);
  }

  private startSynthSequencer(data: TrackData, startStep: number, crossfade: boolean): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const fadeSec = crossfade ? CROSSFADE_SEC : 0.02;

    if (this.activeStudioSource) {
      this.releaseActiveStudioSource(fadeSec);
    }
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }

    this.step = Math.max(0, Math.min(data.length - 1, startStep));
    this.lastRenderedStep = this.step;
    this.nextNoteTime = 0;
    this.driftStrikes = 0;
    this.autoLowCpu = false;
    this.activeEngine = 'synth';
    this.playing = true;

    this.syncTempoDelay(data.bpm, true);
    if (this.synthOutGain) {
      if (crossfade) {
        this.applyEqualPowerFadeIn(this.synthOutGain.gain, now, fadeSec);
      } else {
        this.synthOutGain.gain.cancelScheduledValues(now);
        this.synthOutGain.gain.setValueAtTime(1.0, now);
      }
    }
    this.applyMixModeParams(true);

    this.schedulerTick(data);
    this.timer = window.setInterval(() => this.schedulerTick(data), 25);
  }

  private launchStudioTrack(
    track: string,
    data: TrackData,
    token: number,
    offsetInLoopSec: number,
    crossfade: boolean
  ): void {
    const meta = STUDIO_TRACK_MANIFEST[track as MusicTrackExt];
    if (!meta || !this.ctx) {
      this.startSynthSequencer(data, Math.floor(offsetInLoopSec / (60 / data.bpm / 4)), crossfade);
      return;
    }

    const cached = this.touchDecodedLru(track);
    if (cached) {
      this.startStudioSource(track, cached, meta, offsetInLoopSec, crossfade);
      return;
    }

    // If network/decode takes longer than 380ms, start Warm Web Audio v3 immediately so audio never stalls!
    let interimSynthStarted = false;
    this.clearFallbackTimer();
    this.fallbackTimer = window.setTimeout(() => {
      this.fallbackTimer = null;
      if (this.playToken !== token || this.currentTrack !== track || !this.playing) return;
      if (this.activeEngine !== 'studio') {
        interimSynthStarted = true;
        const startStep = Math.floor(offsetInLoopSec / (60 / data.bpm / 4));
        this.startSynthSequencer(data, startStep, crossfade);
      }
    }, STUDIO_FALLBACK_TIMEOUT_MS);

    void this.loadStudioBuffer(track).then((buf) => {
      this.clearFallbackTimer();
      if (this.playToken !== token || this.currentTrack !== track || !this.playing) return;
      if (this.mixMode !== 'modern' || this.isOfflineEnv()) return;

      if (buf) {
        const stepSec = 60 / data.bpm / 4;
        const handoffOffset = interimSynthStarted ? this.lastRenderedStep * stepSec : offsetInLoopSec;
        this.startStudioSource(track, buf, meta, handoffOffset, crossfade || interimSynthStarted);
      } else if (!interimSynthStarted) {
        // Offline / fetch failure / decode error -> seamless Warm Web Audio v3 fallback!
        const startStep = Math.floor(offsetInLoopSec / (60 / data.bpm / 4));
        this.startSynthSequencer(data, startStep, crossfade);
      }
    });
  }

  private ensureActiveTrackStarted(): void {
    if (!this.ctx || !this.playing || !this.currentTrack || this.fadingOut) return;
    if (this.activeEngine !== 'none') return;
    const track = this.currentTrack;
    const data = TRACKS[track];
    if (!data) return;

    const now = this.ctx.currentTime;
    if (this.musicFadeGain && !this.pausedByVisibility) {
      this.musicFadeGain.gain.cancelScheduledValues(now);
      this.musicFadeGain.gain.setValueAtTime(1.0, now);
    }
    const token = ++this.playToken;
    if (this.canUseStudioMp3(track)) {
      this.launchStudioTrack(track, data, token, 0, false);
    } else {
      this.startSynthSequencer(data, 0, false);
    }
  }

  /**
   * Smoothly fades active music out over `durationMs` (default 180ms) without clicks.
   * Safe to call right before scene transitions: if a subsequent `playTrack()` arrives,
   * the pending stop is cancelled cleanly and the new track fades in smoothly.
   */
  public fadeOutMusic(durationMs = 180): void {
    if (!this.playing && this.activeEngine === 'none') return;
    const durMs = Math.max(20, Math.min(5000, durationMs));
    const durSec = durMs / 1000;
    this.fadingOut = true;
    this.clearFadeOutTimer();
    const gen = ++this.fadeOutGeneration;

    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.musicFadeGain) {
        this.applyEqualPowerFadeOut(this.musicFadeGain.gain, now, durSec);
      }
      if (this.musicReverbSend) {
        this.musicReverbSend.gain.setTargetAtTime(0, now, Math.max(0.015, durSec * 0.35));
      }
      if (this.musicDelaySend) {
        this.musicDelaySend.gain.setTargetAtTime(0, now, Math.max(0.012, durSec * 0.30));
      }
    }

    this.fadeOutTimer = window.setTimeout(() => {
      this.fadeOutTimer = null;
      if (this.fadeOutGeneration !== gen) return;
      this.stopMusic(false);
    }, durMs + 25);
  }

  public playTrack(track: MusicTrackExt | string): void {
    const data = TRACKS[track];
    if (!data) return;

    // Cancel any active fade-out cleanly
    this.clearFadeOutTimer();
    this.fadeOutGeneration++;

    if (this.currentTrack === track && this.playing && data.loop) {
      if (this.fadingOut && this.ctx && this.musicFadeGain && !this.pausedByVisibility) {
        this.fadingOut = false;
        const now = this.ctx.currentTime;
        this.musicFadeGain.gain.cancelScheduledValues(now);
        this.musicFadeGain.gain.setValueAtTime(Math.max(0.001, this.musicFadeGain.gain.value), now);
        this.musicFadeGain.gain.linearRampToValueAtTime(1.0, now + CROSSFADE_SEC);
        this.applyMixModeParams(true);
      }
      return;
    }

    if (
      !data.loop &&
      this.currentTrack === track &&
      !this.fadingOut &&
      performance.now() - this.trackStartMs < 2500
    ) {
      return;
    }

    const hadActiveAudio = this.activeEngine !== 'none' && !this.fadingOut;
    this.fadingOut = false;
    this.clearFallbackTimer();
    const token = ++this.playToken;

    this.currentTrack = track;
    this.playing = true;
    if (NON_COMBAT_TRACKS.has(track)) {
      this.combatIntensity = 0;
    }
    this.trackStartMs = performance.now();
    this.step = 0;
    this.lastRenderedStep = 0;
    this.nextNoteTime = 0;
    this.driftStrikes = 0;
    this.autoLowCpu = false;

    if (!this.ctx) {
      // Pre-unlock call (e.g. TitleScene boot): warm raw MP3 bytes immediately so unlock() starts instantaneously!
      this.activeEngine = 'none';
      if (this.canUseStudioMp3(track)) {
        void this.fetchRawTrackBytes(track);
      }
      return;
    }

    const now = this.ctx.currentTime;
    if (this.musicFadeGain && !this.pausedByVisibility) {
      this.musicFadeGain.gain.cancelScheduledValues(now);
      this.musicFadeGain.gain.setValueAtTime(
        hadActiveAudio ? Math.max(0.001, this.musicFadeGain.gain.value) : 1.0,
        now
      );
      if (hadActiveAudio) {
        this.musicFadeGain.gain.linearRampToValueAtTime(1.0, now + 0.02);
      }
    }

    if (this.canUseStudioMp3(track)) {
      this.launchStudioTrack(track, data, token, 0, hadActiveAudio);
    } else {
      this.startSynthSequencer(data, 0, hadActiveAudio);
    }
  }

  public stopMusic(switching = false): void {
    this.clearFallbackTimer();
    this.clearFadeOutTimer();
    this.fadeOutGeneration++;
    this.playToken++;
    this.fadingOut = false;

    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    if (!switching) {
      this.releaseActiveStudioSource(0.045);
      this.currentTrack = null;
      this.playing = false;
      this.activeEngine = 'none';
      this.combatIntensity = 0;
    }
    this.nextNoteTime = 0;
    this.lastRenderedStep = 0;
    this.sidechainEndTime = 0;

    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (!switching) {
        if (this.musicFadeGain) {
          this.musicFadeGain.gain.setTargetAtTime(0.0001, now, 0.02);
        }
        if (this.musicMixFilter) {
          this.musicMixFilter.frequency.setTargetAtTime(this.getTargetMixFilterFreq(), now, 0.12);
        }
        if (this.combatEqLow) {
          this.combatEqLow.gain.setTargetAtTime(0, now, 0.12);
        }
        if (this.combatEqBody) {
          this.combatEqBody.gain.setTargetAtTime(0, now, 0.12);
        }
        if (this.musicCombatGain) {
          this.musicCombatGain.gain.setTargetAtTime(1.0, now, 0.12);
        }
        if (this.musicDrumBus) {
          this.musicDrumBus.gain.setTargetAtTime(1.0, now, 0.12);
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

  public sfx(name: SfxName, audition?: { mode: string; delay: number }): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted || (!audition && this.ctx.state !== 'running')) return;
    triggerSfx(name, {
      ctx: this.ctx,
      noiseBuffer: this.noiseBuffer,
      dryDest: this.sfxGain,
      verbDest: this.mixMode === 'modern' ? this.sfxReverbBus : null,
      modern: this.mixMode === 'modern'
    }, audition);
  }

  // -------------------------------------------------------------------------
  // Lookahead 16th-Note Sequencer with Swing, 4-Section Routing & Drift Guard
  // (Powers Warm Web Audio v3 Fallback & Classic 16-Bit Live A/B Mode)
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
          if (this.timer !== null) {
            window.clearInterval(this.timer);
            this.timer = null;
          }
          this.playing = false;
          this.activeEngine = 'none';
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
    const section = this.resolveSectionForBar(data, barIndex);
    const timbre = data.sections[section];
    const baseBarFilter =
      data.sectionFilter[barIndex % data.sectionFilter.length] ?? 1.0;
    const barFilter = Math.min(1.06, baseBarFilter);

    // 1. Drums & Latin-Funk Percussion first so Kick sidechain anchors cleanly at `time`
    const d = data.drums[i % data.drums.length];
    if (d && d !== '.') {
      this.triggerDrum(d, time, i, data, stepSec, timbre.snareStyle);
    }
    const p = data.perc[i % data.perc.length];
    if (p && p !== '.' && p !== d) {
      this.triggerDrum(p, time, i, data, stepSec, timbre.snareStyle);
    }

    // 2. Bass (sub anchor -> dry center; expressive finger/slap/rock/acid body -> sidechain/acidDrive bus)
    const bass = data.bass[i];
    if (bass) {
      const baseDur = Math.max(stepSec * 0.84, bass.steps * stepSec * (data.loop ? 0.94 : 1.18));
      const dur = bass.staccato ? Math.max(0.045, stepSec * 0.50) : baseDur;
      this.playBassVoice(
        bass,
        dur,
        timbre.bassStyle,
        data.bassVol * bass.vel,
        barFilter,
        time
      );
    }

    // 3. Main Lead (big-band horn section, tube lead guitar, talkbox, clean chorus guitar, sax, brass...)
    const lead = data.lead[i];
    if (lead) {
      const baseDur = Math.max(stepSec * 0.90, lead.steps * stepSec * (data.loop ? 0.98 : 1.25));
      const dur = lead.staccato ? Math.max(0.048, stepSec * 0.48) : baseDur;
      this.playLeadVoice(
        lead,
        dur,
        timbre.leadStyle,
        data.leadVol * lead.vel,
        barFilter,
        0.08,
        time,
        false,
        i
      );
    }

    // 4. Countermelody / Harmony Line (call-and-response horns, stereo twin guitar, sax, choir...)
    const counter = data.counter[i];
    if (counter && this.activeOscCount < maxOscs - 3) {
      const baseDur = Math.max(stepSec * 0.90, counter.steps * stepSec * 0.96);
      const dur = counter.staccato ? Math.max(0.048, stepSec * 0.48) : baseDur;
      this.playLeadVoice(
        counter,
        dur,
        timbre.counterStyle,
        data.counterVol * counter.vel,
        barFilter * 0.95,
        -0.32,
        time,
        true,
        i
      );
    }

    // 5. Chords & Live Comping (Rhodes EP, Hammond B3 rotary, strummed rhythm guitar, horn stabs...)
    const chord = data.chord[i];
    if (chord) {
      const dur = Math.max(stepSec * 0.92, chord.steps * stepSec * (data.loop ? 0.96 : 1.28));
      this.playChordVoice(
        chord.hz,
        dur,
        chord.steps,
        timbre.chordStyle,
        data.chordVol * chord.vel,
        barFilter,
        time
      );
    }

    // 6. Funk Clavinet / Brass Riff / Piano Comp / Harp / Acid Arp
    const arp = data.arp[i];
    if (arp && this.activeOscCount < maxOscs - 1) {
      const baseDur = Math.max(stepSec * 0.72, arp.steps * stepSec * 0.88);
      const dur = arp.staccato ? Math.max(0.042, stepSec * 0.46) : baseDur;
      this.playArpVoice(
        arp,
        dur,
        timbre.arpStyle,
        data.arpVol * arp.vel,
        barFilter,
        i,
        time
      );
    }
  }

  // -------------------------------------------------------------------------
  // Voice Lifecycle, Pitch Articulation & Shared Bus Routing Utilities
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

  /**
   * Schedules expressive live-musician pitch gestures on any oscillator:
   * - `~` slide/legato glide from `note.prevHz`
   * - `^` blues string bend / jazz horn scoop up
   * - default subtle lip-scoop or guitar pick-sag
   * - `v` big-band brass fall-off / guitar whammy dive on note tail
   */
  private schedulePitchArticulation(
    osc: OscillatorNode,
    targetHz: number,
    note: CompiledNote,
    dur: number,
    t: number,
    opts: {
      scaleRatio?: number;
      scoopCents?: number;
      defaultScoopCents?: number;
      defaultScoopSec?: number;
      fallCents?: number;
    } = {}
  ): void {
    const safeTarget = Math.max(24, targetHz);
    const scaleRatio = opts.scaleRatio ?? 1.0;
    const modern = this.mixMode === 'modern';
    let rampEnd = 0;

    if (note.slide && note.prevHz > 0) {
      const fromHz = Math.max(24, note.prevHz * scaleRatio);
      rampEnd = Math.min(modern ? 0.056 : 0.022, dur * 0.42);
      osc.frequency.setValueAtTime(fromHz, t);
      osc.frequency.exponentialRampToValueAtTime(safeTarget, t + Math.max(0.006, rampEnd));
    } else if (note.scoop) {
      const cents = modern ? (opts.scoopCents ?? -175) : -100;
      const fromHz = Math.max(24, safeTarget * Math.pow(2, cents / 1200));
      rampEnd = Math.min(modern ? 0.060 : 0.022, dur * 0.38);
      osc.frequency.setValueAtTime(fromHz, t);
      osc.frequency.exponentialRampToValueAtTime(safeTarget, t + Math.max(0.006, rampEnd));
    } else if (modern && opts.defaultScoopCents && opts.defaultScoopCents !== 0) {
      const fromHz = Math.max(24, safeTarget * Math.pow(2, opts.defaultScoopCents / 1200));
      rampEnd = Math.min(opts.defaultScoopSec ?? 0.020, dur * 0.30);
      osc.frequency.setValueAtTime(fromHz, t);
      osc.frequency.exponentialRampToValueAtTime(safeTarget, t + Math.max(0.005, rampEnd));
    } else {
      osc.frequency.setValueAtTime(safeTarget, t);
    }

    if (note.fall && dur >= 0.09) {
      const fallCents = modern ? (opts.fallCents ?? -340) : -180;
      const fallStart = Math.max(t + rampEnd + 0.004, t + dur * 0.58);
      const fallEnd = Math.max(fallStart + 0.024, t + dur + 0.02);
      const dropHz = Math.max(24, safeTarget * Math.pow(2, fallCents / 1200));
      osc.frequency.setValueAtTime(safeTarget, fallStart);
      osc.frequency.exponentialRampToValueAtTime(dropHz, fallEnd);
    }
  }

  /** Short zero-click filtered noise transient (guitar pick, horn tongue/breath, bass fret slap, B3 click). */
  private playTransientNoise(
    dest: AudioNode,
    centerHz: number,
    q: number,
    durSec: number,
    peak: number,
    t: number
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    if (this.isLowCpu() || this.activeOscCount >= this.getMaxMusicOscs() - 4) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(centerHz, t);
    filter.Q.value = q;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(peak, t + Math.min(0.002, durSec * 0.25));
    env.gain.exponentialRampToValueAtTime(0.0001, t + durSec);

    src.connect(filter);
    filter.connect(env);
    env.connect(dest);
    this.trackSource(src, [filter, env]);
    src.start(t);
    src.stop(t + durSec + 0.01);
  }

  private routeToSharedBus(
    node: AudioNode,
    busIn: AudioNode,
    pan = 0,
    extraCleanup: AudioNode[] = []
  ): AudioNode[] {
    const cleanup: AudioNode[] = [...extraCleanup, node];
    if (
      this.ctx &&
      this.mixMode === 'modern' &&
      Math.abs(pan) > 0.01 &&
      typeof this.ctx.createStereoPanner === 'function'
    ) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(panner);
      panner.connect(busIn);
      cleanup.push(panner);
    } else {
      node.connect(busIn);
    }
    return cleanup;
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

    let curVal = 1.0;
    if (time < this.sidechainEndTime && this.sidechainEndTime > this.sidechainStartTime) {
      const tNorm = Math.max(
        0,
        Math.min(1, (time - this.sidechainStartTime) / (this.sidechainEndTime - this.sidechainStartTime))
      );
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
  // Instrument Voices: Bass (Funk, Picked Rock, Slap, Acid, Reese, Synth)
  // -------------------------------------------------------------------------

  private playBassVoice(
    note: CompiledNote,
    dur: number,
    style: BassStyle,
    peak: number,
    barFilter: number,
    t: number
  ): void {
    if (!this.ctx || !this.musicDryGain) return;
    const freq = note.hz;
    const accent = note.accent;
    const modern = this.mixMode === 'modern';
    const fMod = modern ? barFilter : 1.0;
    const maxOscs = this.getMaxMusicOscs();

    // 1. Clean dry center sub-sine anchor in Modern mode (tracks slides/scoops/falls!)
    const lowCpu = this.isLowCpu();
    const subRatio = freq >= 150 ? 0.5 : 1.0;
    const includeSub = modern && !lowCpu && this.activeOscCount < maxOscs - 1;
    if (includeSub) {
      const sub = this.ctx.createOscillator();
      const subEnv = this.ctx.createGain();
      sub.type = 'sine';
      this.schedulePitchArticulation(sub, freq * subRatio, note, dur, t, {
        scaleRatio: subRatio,
        scoopCents: -120,
        fallCents: -220
      });

      const subPeak = peak * (style === 'sub_reese' ? 0.62 : 0.46);
      subEnv.gain.setValueAtTime(0.0001, t);
      subEnv.gain.linearRampToValueAtTime(subPeak, t + 0.005);
      subEnv.gain.exponentialRampToValueAtTime(
        Math.max(0.0005, subPeak * 0.65),
        t + Math.min(0.08, dur * 0.55)
      );
      subEnv.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      sub.connect(subEnv);
      subEnv.connect(this.musicDryGain);
      this.trackSource(sub, [subEnv]);
      sub.start(t);
      sub.stop(t + dur + 0.025);
    }

    // 2. Reese Sub-Bass (Modern)
    if (style === 'sub_reese' && modern) {
      const oscA = this.ctx.createOscillator();
      const oscB = lowCpu ? null : this.ctx.createOscillator();
      const hpf = this.ctx.createBiquadFilter();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();

      this.applyOscWave(oscA, 'saw');
      this.schedulePitchArticulation(oscA, freq, note, dur, t, { scoopCents: -110, fallCents: -200 });
      oscA.detune.setValueAtTime(oscB ? -10 : 0, t);
      if (oscB) {
        this.applyOscWave(oscB, 'saw');
        this.schedulePitchArticulation(oscB, freq, note, dur, t, { scoopCents: -110, fallCents: -200 });
        oscB.detune.setValueAtTime(10, t);
      }

      hpf.type = 'highpass';
      hpf.frequency.setValueAtTime(includeSub ? 125 : 42, t);
      hpf.Q.value = 0.7;

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(1450, 620 * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(240, 320 * fMod), t + dur);
      filter.Q.value = 1.3;

      const bodyPeak = peak * (includeSub ? 0.54 : oscB ? 0.82 : 0.96);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(bodyPeak, t + 0.020);
      env.gain.exponentialRampToValueAtTime(Math.max(0.0005, bodyPeak * 0.72), t + dur * 0.72);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      oscA.connect(hpf);
      if (oscB) oscB.connect(hpf);
      hpf.connect(filter);
      filter.connect(env);
      const cleanup = this.routeMusicVoice(env, 0, true, 0.14, 0);
      cleanup.push(hpf, filter);

      const reeseStop = t + dur + (lowCpu ? 0.010 : 0.03);
      this.trackSource(oscA, cleanup);
      oscA.start(t);
      oscA.stop(reeseStop);
      if (oscB) {
        this.trackSource(oscB);
        oscB.start(t);
        oscB.stop(reeseStop);
      }
      return;
    }

    // 3. Expressive Electric Funk / Picked Rock / Acid / Slap / Synth / Classic YM2612 Bass
    const carrier = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();
    const extraNodes: AudioNode[] = [modGain, filter];

    filter.type = 'lowpass';
    let modRatio = 2.0;
    let bodyPeakEq: BiquadFilterNode | null = null;
    const isMuted = note.staccato || note.vel < 0.65;

    if (!modern) {
      // Warm Sega Genesis YM2612 2-op FM Bass (band-limited!)
      if (style === 'slap' || style === 'electro_funk' || style === 'funk_bass') {
        carrier.type = 'sine';
        mod.type = 'sine';
        modRatio = 2.0;
        modGain.gain.setValueAtTime(freq * (accent ? 4.8 : 3.6), t);
        modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.40), t + 0.08);
        filter.frequency.setValueAtTime(Math.min(3400, freq * 14), t);
        filter.frequency.exponentialRampToValueAtTime(Math.max(240, freq * 3.8), t + 0.095);
        filter.Q.value = 1.2;
      } else if (style === 'acid') {
        this.applyOscWave(carrier, 'saw');
        mod.type = 'sine';
        modRatio = 1.0;
        modGain.gain.setValueAtTime(freq * (accent ? 2.8 : 2.0), t);
        modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.30), t + 0.085);
        filter.frequency.setValueAtTime(accent ? 2200 : 1600, t);
        filter.frequency.exponentialRampToValueAtTime(220, t + Math.min(0.12, dur));
        filter.Q.value = 3.2;
      } else if (style === 'rock' || style === 'picked_rock_bass') {
        this.applyOscWave(carrier, 'saw');
        mod.type = 'sine';
        modRatio = 2.0;
        modGain.gain.setValueAtTime(freq * (accent ? 2.8 : 2.2), t);
        modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.45), t + 0.075);
        filter.frequency.setValueAtTime(2100, t);
        filter.frequency.exponentialRampToValueAtTime(480, t + 0.11);
        filter.Q.value = 1.0;
      } else {
        carrier.type = 'sine';
        mod.type = 'sine';
        modRatio = 1.0;
        modGain.gain.setValueAtTime(freq * (accent ? 3.8 : 2.9), t);
        modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.48), t + 0.10);
        filter.frequency.setValueAtTime(2400, t);
        filter.frequency.exponentialRampToValueAtTime(440, t + 0.12);
        filter.Q.value = 1.0;
      }
    } else if (style === 'funk_bass') {
      // Groovy Live Finger & Slap Electric Bass (warm woody pocket!)
      const isPop = accent || freq >= 140;
      this.applyOscWave(carrier, isPop ? 'saw' : 'triangle');
      mod.type = 'sine';
      modRatio = 2.0;
      const slapAmt = isMuted ? 0.9 : isPop ? 3.0 : 1.4;
      modGain.gain.setValueAtTime(freq * slapAmt, t);
      modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.26), t + 0.078);
      const cutStart = isMuted
        ? 640
        : Math.min(2800, (isPop ? freq * 14 : 1350) * fMod);
      const cutEnd = isMuted ? 250 : Math.max(240, (isPop ? 560 : 420) * fMod);
      filter.frequency.setValueAtTime(cutStart, t);
      filter.frequency.exponentialRampToValueAtTime(cutEnd, t + Math.min(0.095, dur));
      filter.Q.value = isPop ? 1.6 : 1.2;

      // Woody jazz-bass low-mid resonance (680Hz)
      bodyPeakEq = this.ctx.createBiquadFilter();
      bodyPeakEq.type = 'peaking';
      bodyPeakEq.frequency.setValueAtTime(680, t);
      bodyPeakEq.gain.value = 2.6;
      bodyPeakEq.Q.value = 1.3;
      extraNodes.push(bodyPeakEq);

      if (isPop && !isMuted && this.sidechainGain) {
        this.playTransientNoise(this.sidechainGain, 1900, 1.8, 0.012, peak * 0.14, t);
      }
    } else if (style === 'picked_rock_bass') {
      // Tight warm P-Bass with woody pick definition
      this.applyOscWave(carrier, 'saw');
      mod.type = 'sine';
      modRatio = 2.0;
      modGain.gain.setValueAtTime(freq * (isMuted ? 1.2 : accent ? 2.4 : 1.8), t);
      modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.30), t + 0.068);
      filter.frequency.setValueAtTime(isMuted ? 820 : Math.min(2400, 1950 * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(isMuted ? 300 : Math.max(320, 480 * fMod), t + Math.min(0.10, dur));
      filter.Q.value = 1.3;

      bodyPeakEq = this.ctx.createBiquadFilter();
      bodyPeakEq.type = 'peaking';
      bodyPeakEq.frequency.setValueAtTime(880, t);
      bodyPeakEq.gain.value = isMuted ? 1.0 : 2.2;
      bodyPeakEq.Q.value = 1.2;
      extraNodes.push(bodyPeakEq);

      if (accent && this.sidechainGain) {
        this.playTransientNoise(this.sidechainGain, 2100, 2.0, 0.009, peak * 0.11, t);
      }
    } else if (style === 'slap' || style === 'electro_funk') {
      this.applyOscWave(carrier, 'saw');
      mod.type = 'sine';
      modRatio = 2.0;
      modGain.gain.setValueAtTime(freq * (accent ? 3.0 : 2.4), t);
      modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.30), t + 0.082);
      filter.frequency.setValueAtTime(Math.min(2800, freq * (accent ? 13 : 10) * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(200, freq * 2.8 * fMod), t + 0.095);
      filter.Q.value = 1.6;
    } else if (style === 'acid') {
      this.applyOscWave(carrier, 'saw');
      mod.type = 'sine';
      modRatio = 1.0;
      modGain.gain.setValueAtTime(freq * (accent ? 2.6 : 1.8), t);
      modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.28), t + 0.085);
      filter.frequency.setValueAtTime(Math.min(2400, (accent ? 2100 : 1450) * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(165, 210 * fMod), t + Math.min(0.14, dur));
      filter.Q.value = accent ? 4.2 : 3.2;
    } else if (style === 'rock') {
      this.applyOscWave(carrier, 'saw');
      mod.type = 'sine';
      modRatio = 2.0;
      modGain.gain.setValueAtTime(freq * (accent ? 2.4 : 1.8), t);
      modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.34), t + 0.072);
      filter.frequency.setValueAtTime(Math.min(2200, 1850 * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(300, 420 * fMod), t + 0.11);
      filter.Q.value = 1.3;
    } else {
      this.applyOscWave(carrier, 'saw');
      mod.type = 'sine';
      modRatio = 1.0;
      modGain.gain.setValueAtTime(freq * 1.6, t);
      modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.22), t + 0.085);
      filter.frequency.setValueAtTime(Math.min(2000, 1450 * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(220, 320 * fMod), t + 0.11);
      filter.Q.value = 1.4;
    }

    const useAcidDrive = modern && style === 'acid' && this.acidDriveIn !== null;
    const bodyPeak = modern
      ? peak * (useAcidDrive ? (includeSub ? 0.64 : 0.88) : includeSub ? 0.68 : 0.94)
      : peak * 0.96;
    this.schedulePitchArticulation(carrier, freq, note, dur, t, { scoopCents: -120, fallCents: -220 });
    this.schedulePitchArticulation(mod, freq * modRatio, note, dur, t, {
      scaleRatio: modRatio,
      scoopCents: -120,
      fallCents: -220
    });

    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(bodyPeak, t + 0.005);
    env.gain.exponentialRampToValueAtTime(
      Math.max(0.0005, bodyPeak * 0.56),
      t + Math.min(0.075, dur * 0.52)
    );
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(filter);
    if (bodyPeakEq) {
      filter.connect(bodyPeakEq);
      bodyPeakEq.connect(env);
    } else {
      filter.connect(env);
    }
    const cleanup =
      useAcidDrive && this.acidDriveIn
        ? this.routeToSharedBus(env, this.acidDriveIn, 0, extraNodes)
        : [...this.routeMusicVoice(env, 0, true, style === 'acid' ? 0.08 : 0.04, 0), ...extraNodes];

    const bassStop = t + dur + (lowCpu ? 0.008 : 0.025);
    this.trackSource(carrier, cleanup);
    this.trackSource(mod);
    carrier.start(t);
    mod.start(t);
    carrier.stop(bassStop);
    mod.stop(bassStop);
  }

  // -------------------------------------------------------------------------
  // Instrument Voices: Leads (Big-Band Horn Section, Tube Lead Guitar, Sax Solo,
  // Parallel-Bandpass Talkbox, Chorus Clean Guitar, Brass, Supersaw, Choir, Bell)
  // -------------------------------------------------------------------------

  private playLeadVoice(
    note: CompiledNote,
    dur: number,
    style: LeadStyle,
    peak: number,
    barFilter: number,
    pan: number,
    t: number,
    isCounter = false,
    stepIndex = 0
  ): void {
    if (!this.ctx) return;
    const freq = note.hz;
    const steps = note.steps;
    const modern = this.mixMode === 'modern';
    const lowCpu = this.isLowCpu();
    const maxOscs = this.getMaxMusicOscs();
    const singleOsc = lowCpu && (isCounter || this.activeOscCount >= maxOscs - 7);
    const tailPad = lowCpu ? 0.012 : 0.04;
    const stopPad = lowCpu ? 0.018 : 0.055;

    // -----------------------------------------------------------------------
    // CLASSIC 16-BIT MODE: Authentic 2-Oscillator Sega Genesis YM2612 2-Op FM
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

      if (style === 'brass' || style === 'horn_section') {
        carrier.type = 'sine';
        attack = 0.015;
        modRatio = 1.0;
        modStart = freq * (note.accent ? 3.2 : 2.6);
        modEnd = freq * 0.85;
        cutStart = 3800;
        cutEnd = 1950;
      } else if (style === 'sax_solo' || style === 'talkbox_lead') {
        this.applyOscWave(carrier, 'square');
        attack = 0.012;
        modRatio = style === 'talkbox_lead' ? 1.5 : 1.0;
        modStart = freq * (style === 'talkbox_lead' ? 2.2 : 1.8);
        modEnd = freq * 0.55;
        cutStart = 3200;
        cutEnd = 1750;
      } else if (style === 'bell' || style === 'clean_guitar') {
        carrier.type = style === 'clean_guitar' ? 'triangle' : 'sine';
        attack = 0.004;
        modRatio = style === 'clean_guitar' ? 2.0 : 3.5;
        modStart = freq * (style === 'clean_guitar' ? 2.0 : 3.2);
        modEnd = freq * 0.14;
        cutStart = 4200;
        cutEnd = 1750;
      } else if (style === 'guitar' || style === 'lead_guitar') {
        this.applyOscWave(carrier, 'saw');
        attack = 0.006;
        modRatio = 2.0;
        modStart = freq * (note.accent ? 2.6 : 2.0);
        modEnd = freq * 0.65;
        cutStart = note.staccato ? 1900 : 3400;
        cutEnd = note.staccato ? 1050 : 1750;
      } else if (style === 'hero' || style === 'choir_lead') {
        this.applyOscWave(carrier, 'square');
        attack = 0.014;
        modRatio = 1.0;
        modStart = freq * 1.3;
        modEnd = freq * 0.30;
        cutStart = 3200;
        cutEnd = 1700;
      } else {
        carrier.type = 'sine';
        attack = 0.008;
        modRatio = 2.0;
        modStart = freq * 2.8;
        modEnd = freq * 0.8;
        cutStart = 3800;
        cutEnd = 1900;
      }

      this.schedulePitchArticulation(carrier, freq, note, dur, t);
      mod.type = 'sine';
      this.schedulePitchArticulation(mod, freq * modRatio, note, dur, t, { scaleRatio: modRatio });
      modGain.gain.setValueAtTime(modStart, t);
      modGain.gain.exponentialRampToValueAtTime(Math.max(1, modEnd), t + Math.min(0.16, dur));

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(cutStart, t);
      filter.frequency.exponentialRampToValueAtTime(cutEnd, t + Math.min(0.22, dur));
      filter.Q.value = 0.9;

      const effPeak = peak * 0.94;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(effPeak, t + Math.min(attack, dur * 0.4));
      env.gain.exponentialRampToValueAtTime(
        Math.max(0.0005, effPeak * 0.64),
        t + Math.min(0.18, dur * 0.72)
      );
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      mod.connect(modGain);
      modGain.connect(carrier.frequency);
      carrier.connect(filter);
      filter.connect(env);
      const cleanup = this.routeMusicVoice(env, 0, false, 0, 0);
      cleanup.push(modGain, filter);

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
    // WARM WEB AUDIO v3 FALLBACK LEAD VOICES (Band-Limited PeriodicWave!)
    // -----------------------------------------------------------------------
    const fMod = Math.min(1.08, barFilter * (note.accent ? 1.06 : 1.0));

    // A. WARM BIG-BAND HORN SECTION (-> Shared Warm Horn Bus!)
    if (style === 'horn_section' && this.hornIn) {
      const oscA = this.ctx.createOscillator();
      const oscB = singleOsc ? null : this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();
      const extraNodes: AudioNode[] = [filter];

      this.applyOscWave(oscA, 'brass');
      oscA.detune.setValueAtTime(oscB ? -8 : 0, t);

      const pitchOpts = {
        scoopCents: -155,
        defaultScoopCents: -35,
        defaultScoopSec: 0.024,
        fallCents: -340
      };
      this.schedulePitchArticulation(oscA, freq, note, dur, t, pitchOpts);
      if (oscB) {
        this.applyOscWave(oscB, 'brass');
        oscB.detune.setValueAtTime(9, t);
        this.schedulePitchArticulation(oscB, freq, note, dur, t, pitchOpts);
      }

      // Optional 3rd octave-down trombone/tenor reinforcement on upper melodies
      let oscSub: OscillatorNode | null = null;
      if (freq >= 330 && !lowCpu && this.activeOscCount < maxOscs - 6) {
        oscSub = this.ctx.createOscillator();
        const subGain = this.ctx.createGain();
        this.applyOscWave(oscSub, 'brass');
        oscSub.detune.setValueAtTime(4, t);
        this.schedulePitchArticulation(oscSub, freq * 0.5, note, dur, t, {
          ...pitchOpts,
          scaleRatio: 0.5
        });
        subGain.gain.value = 0.38;
        oscSub.connect(subGain);
        subGain.connect(filter);
        extraNodes.push(subGain);
      }

      // Expressive vibrato on sustained big-band brass notes
      let vibOsc: OscillatorNode | null = null;
      if (!lowCpu && steps >= 3 && dur >= 0.24 && !note.fall && this.activeOscCount < maxOscs - 5) {
        vibOsc = this.ctx.createOscillator();
        const vibGain = this.ctx.createGain();
        vibOsc.type = 'sine';
        vibOsc.frequency.setValueAtTime(5.4, t);
        const delayOn = Math.min(0.085, dur * 0.30);
        vibGain.gain.setValueAtTime(0, t);
        vibGain.gain.setValueAtTime(0, t + delayOn);
        vibGain.gain.linearRampToValueAtTime(11, t + Math.min(dur * 0.70, 0.24));
        vibOsc.connect(vibGain);
        vibGain.connect(oscA.detune);
        if (oscB) vibGain.connect(oscB.detune);
        if (oscSub) vibGain.connect(oscSub.detune);
        extraNodes.push(vibGain);
      }

      // Warm brass bloom without 3-6kHz screech
      filter.type = 'lowpass';
      filter.Q.value = note.accent ? 1.35 : 1.15;
      filter.frequency.setValueAtTime(Math.max(420, Math.min(3400, (note.accent ? 1050 : 880) * fMod)), t);
      filter.frequency.exponentialRampToValueAtTime(
        Math.min(4200, (note.accent ? 3600 : 3000) * fMod),
        t + Math.min(note.accent ? 0.022 : 0.030, dur * 0.35)
      );
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(680, Math.min(2600, (note.fall ? 900 : 1950) * fMod)),
        t + Math.min(0.24, dur)
      );

      const baseEff = peak * (oscSub ? 0.44 : oscB ? 0.52 : 0.76);
      const effPeak = note.accent ? baseEff * 1.07 : baseEff;
      const atkSec = Math.min(note.accent ? 0.014 : 0.020, dur * 0.35);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(effPeak, t + atkSec);
      env.gain.exponentialRampToValueAtTime(
        Math.max(0.0005, baseEff * (note.accent ? 0.68 : 0.72)),
        t + Math.min(note.accent ? 0.14 : 0.18, dur * 0.72)
      );
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur + tailPad);

      oscA.connect(filter);
      if (oscB) oscB.connect(filter);
      filter.connect(env);
      const cleanup = this.routeToSharedBus(env, this.hornIn, pan, extraNodes);

      this.playTransientNoise(this.hornIn, 1850, 2.0, 0.018, peak * (note.accent ? 0.16 : 0.11), t);

      const stopAt = t + dur + stopPad;
      this.trackSource(oscA, cleanup);
      oscA.start(t);
      oscA.stop(stopAt);
      if (oscB) {
        this.trackSource(oscB);
        oscB.start(t);
        oscB.stop(stopAt);
      }
      if (oscSub) {
        this.trackSource(oscSub);
        oscSub.start(t);
        oscSub.stop(stopAt);
      }
      if (vibOsc) {
        this.trackSource(vibOsc);
        vibOsc.start(t);
        vibOsc.stop(stopAt);
      }
      return;
    }

    // B. WARM OVERDRIVEN ELECTRIC LEAD GUITAR (-> Shared Tube Amp & 4x12 Cabinet Bus!)
    if (style === 'lead_guitar' && this.guitarLeadIn) {
      const oscA = this.ctx.createOscillator();
      const oscB = singleOsc ? null : this.ctx.createOscillator();
      const toneLpf = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();
      const extraNodes: AudioNode[] = [toneLpf];

      this.applyOscWave(oscA, 'saw');
      oscA.detune.setValueAtTime(oscB ? -5 : 0, t);

      const pitchOpts = {
        scoopCents: -200,
        defaultScoopCents: note.slide ? 0 : 18,
        defaultScoopSec: 0.013,
        fallCents: -360
      };
      this.schedulePitchArticulation(oscA, freq, note, dur, t, pitchOpts);
      if (oscB) {
        const oscBGain = this.ctx.createGain();
        this.applyOscWave(oscB, 'square');
        oscB.detune.setValueAtTime(5, t);
        oscBGain.gain.value = 0.50;
        this.schedulePitchArticulation(oscB, freq, note, dur, t, pitchOpts);
        oscB.connect(oscBGain);
        oscBGain.connect(toneLpf);
        extraNodes.push(oscBGain);
      }

      let vibOsc: OscillatorNode | null = null;
      if (!lowCpu && steps >= 2 && dur >= 0.20 && !note.fall && !note.staccato && this.activeOscCount < maxOscs - 5) {
        vibOsc = this.ctx.createOscillator();
        const vibGain = this.ctx.createGain();
        vibOsc.type = 'sine';
        vibOsc.frequency.setValueAtTime(5.8, t);
        const delayOn = Math.min(0.075, dur * 0.28);
        vibGain.gain.setValueAtTime(0, t);
        vibGain.gain.setValueAtTime(0, t + delayOn);
        vibGain.gain.linearRampToValueAtTime(16, t + Math.min(dur * 0.68, 0.21));
        vibOsc.connect(vibGain);
        vibGain.connect(oscA.detune);
        if (oscB) vibGain.connect(oscB.detune);
        extraNodes.push(vibGain);
      }

      toneLpf.type = 'lowpass';
      toneLpf.Q.value = note.staccato ? 1.4 : 0.95;
      toneLpf.frequency.setValueAtTime(
        note.staccato ? 1050 : Math.min(3600, 3200 * fMod),
        t
      );
      toneLpf.frequency.exponentialRampToValueAtTime(
        note.staccato ? 540 : Math.max(1050, 1850 * fMod),
        t + Math.min(0.24, dur)
      );

      const drivePeak = peak * (note.staccato ? 0.62 : oscB ? 0.72 : 0.94);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(drivePeak, t + Math.min(0.005, dur * 0.25));
      env.gain.exponentialRampToValueAtTime(
        Math.max(0.0005, drivePeak * 0.68),
        t + Math.min(0.18, dur * 0.70)
      );
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur + tailPad);

      oscA.connect(toneLpf);
      toneLpf.connect(env);
      const cleanup = this.routeToSharedBus(env, this.guitarLeadIn, pan, extraNodes);

      const pickGain = peak * (note.slide ? 0.06 : note.staccato ? 0.18 : 0.13);
      this.playTransientNoise(this.guitarLeadIn, 2200, 2.0, 0.010, pickGain, t);

      const stopAt = t + dur + stopPad;
      this.trackSource(oscA, cleanup);
      oscA.start(t);
      oscA.stop(stopAt);
      if (oscB) {
        this.trackSource(oscB);
        oscB.start(t);
        oscB.stop(stopAt);
      }
      if (vibOsc) {
        this.trackSource(vibOsc);
        vibOsc.start(t);
        vibOsc.stop(stopAt);
      }
      return;
    }

    // C. CREAMY TENOR SAXOPHONE (-> Shared Warm Horn Bus!)
    if (style === 'sax_solo' && this.hornIn) {
      const oscA = this.ctx.createOscillator();
      const oscB = singleOsc ? null : this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();
      const extraNodes: AudioNode[] = [filter];

      this.applyOscWave(oscA, 'square');
      oscA.detune.setValueAtTime(oscB ? -5 : 0, t);

      const pitchOpts = {
        scoopCents: -170,
        defaultScoopCents: -45,
        defaultScoopSec: 0.032,
        fallCents: -300
      };
      this.schedulePitchArticulation(oscA, freq, note, dur, t, pitchOpts);
      if (oscB) {
        const oscBGain = this.ctx.createGain();
        this.applyOscWave(oscB, 'brass');
        oscB.detune.setValueAtTime(6, t);
        oscBGain.gain.value = 0.45;
        this.schedulePitchArticulation(oscB, freq, note, dur, t, pitchOpts);
        oscB.connect(oscBGain);
        oscBGain.connect(filter);
        extraNodes.push(oscBGain);
      }

      let vibOsc: OscillatorNode | null = null;
      if (!lowCpu && steps >= 2 && dur >= 0.22 && !note.fall && this.activeOscCount < maxOscs - 5) {
        vibOsc = this.ctx.createOscillator();
        const vibGain = this.ctx.createGain();
        vibOsc.type = 'sine';
        vibOsc.frequency.setValueAtTime(5.2, t);
        const delayOn = Math.min(0.09, dur * 0.30);
        vibGain.gain.setValueAtTime(0, t);
        vibGain.gain.setValueAtTime(0, t + delayOn);
        vibGain.gain.linearRampToValueAtTime(14, t + Math.min(dur * 0.72, 0.25));
        vibOsc.connect(vibGain);
        vibGain.connect(oscA.detune);
        if (oscB) vibGain.connect(oscB.detune);
        extraNodes.push(vibGain);
      }

      filter.type = 'lowpass';
      filter.Q.value = 1.25;
      filter.frequency.setValueAtTime(Math.max(480, Math.min(2800, 1100 * fMod)), t);
      filter.frequency.exponentialRampToValueAtTime(
        Math.min(3100, 2450 * fMod),
        t + Math.min(0.035, dur * 0.4)
      );
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(650, 1550 * fMod),
        t + Math.min(0.28, dur)
      );

      const effPeak = peak * (oscB ? 0.56 : 0.74);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(effPeak, t + Math.min(0.026, dur * 0.35));
      env.gain.exponentialRampToValueAtTime(
        Math.max(0.0005, effPeak * 0.72),
        t + Math.min(0.20, dur * 0.75)
      );
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur + tailPad);

      oscA.connect(filter);
      filter.connect(env);
      const cleanup = this.routeToSharedBus(env, this.hornIn, pan, extraNodes);

      this.playTransientNoise(this.hornIn, 1600, 1.8, 0.016, peak * 0.10, t);

      const stopAt = t + dur + stopPad;
      this.trackSource(oscA, cleanup);
      oscA.start(t);
      oscA.stop(stopAt);
      if (oscB) {
        this.trackSource(oscB);
        oscB.start(t);
        oscB.stop(stopAt);
      }
      if (vibOsc) {
        this.trackSource(vibOsc);
        vibOsc.start(t);
        vibOsc.stop(stopAt);
      }
      return;
    }

    // C2. TWRP SPACE-FUNK TALKBOX LEAD (Warm 4-Vowel Formant Wah -> Talkbox Bus!)
    if (style === 'talkbox_lead') {
      const oscA = this.ctx.createOscillator();
      const oscB = singleOsc ? null : this.ctx.createOscillator();
      const preSum = this.ctx.createGain();
      const f1 = this.ctx.createBiquadFilter();
      const f2 = this.ctx.createBiquadFilter();
      const f1Gain = this.ctx.createGain();
      const f2Gain = this.ctx.createGain();
      const chestLp = this.ctx.createBiquadFilter();
      const chestGain = this.ctx.createGain();
      const env = this.ctx.createGain();
      const extraNodes: AudioNode[] = [preSum, f1, f2, f1Gain, f2Gain, chestLp, chestGain];

      this.applyOscWave(oscA, 'saw');
      oscA.detune.setValueAtTime(oscB ? -5 : 0, t);
      const pitchOpts = {
        scoopCents: -195,
        defaultScoopCents: note.slide ? 0 : -55,
        defaultScoopSec: 0.036,
        fallCents: -310
      };
      this.schedulePitchArticulation(oscA, freq, note, dur, t, pitchOpts);
      if (oscB) {
        const oscBGain = this.ctx.createGain();
        this.applyOscWave(oscB, 'saw');
        oscB.detune.setValueAtTime(5, t);
        oscBGain.gain.value = 0.65;
        this.schedulePitchArticulation(oscB, freq, note, dur, t, pitchOpts);
        oscB.connect(oscBGain);
        oscBGain.connect(preSum);
        extraNodes.push(oscBGain);
      }

      let vibOsc: OscillatorNode | null = null;
      if (!lowCpu && steps >= 2 && dur >= 0.20 && !note.fall && this.activeOscCount < maxOscs - 5) {
        vibOsc = this.ctx.createOscillator();
        const vibGain = this.ctx.createGain();
        vibOsc.type = 'sine';
        vibOsc.frequency.setValueAtTime(5.6, t);
        const delayOn = Math.min(0.08, dur * 0.28);
        vibGain.gain.setValueAtTime(0, t);
        vibGain.gain.setValueAtTime(0, t + delayOn);
        vibGain.gain.linearRampToValueAtTime(14, t + Math.min(dur * 0.70, 0.22));
        vibOsc.connect(vibGain);
        vibGain.connect(oscA.detune);
        if (oscB) vibGain.connect(oscB.detune);
        extraNodes.push(vibGain);
      }

      // 4-vowel formant cycle ("oo", "ow", "aa", "ee" kept warmly below 1.9 kHz)
      const baseIdx = Math.floor(stepIndex / 2) % 4;
      const v0 = note.scoop ? TALKBOX_VOWELS[0] : note.accent ? TALKBOX_VOWELS[1] : TALKBOX_VOWELS[baseIdx];
      const v1 = note.scoop || note.accent ? TALKBOX_VOWELS[2] : TALKBOX_VOWELS[(baseIdx + 1) % 4];
      const v2 = note.scoop || note.accent ? TALKBOX_VOWELS[3] : TALKBOX_VOWELS[(baseIdx + 2) % 4];
      const midT = t + Math.min(0.062, dur * 0.40);
      const endT = Math.max(midT + 0.018, t + Math.min(0.26, dur));

      f1.type = 'bandpass';
      f1.Q.value = 4.6;
      f1.frequency.setValueAtTime(v0[0], t);
      f1.frequency.exponentialRampToValueAtTime(v1[0], midT);
      f1.frequency.exponentialRampToValueAtTime(v2[0], endT);
      f1Gain.gain.value = 1.0;

      f2.type = 'bandpass';
      f2.Q.value = 5.0;
      f2.frequency.setValueAtTime(v0[1], t);
      f2.frequency.exponentialRampToValueAtTime(v1[1], midT);
      f2.frequency.exponentialRampToValueAtTime(v2[1], endT);
      f2Gain.gain.value = 0.72;

      chestLp.type = 'lowpass';
      chestLp.frequency.setValueAtTime(480, t);
      chestLp.Q.value = 0.8;
      chestGain.gain.value = 0.24;

      const effPeak = peak * (oscB ? 0.86 : 1.12);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(effPeak, t + Math.min(0.022, dur * 0.30));
      env.gain.exponentialRampToValueAtTime(
        Math.max(0.0005, effPeak * 0.74),
        t + Math.min(0.18, dur * 0.72)
      );
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur + tailPad);

      oscA.connect(preSum);
      preSum.connect(f1);
      preSum.connect(f2);
      preSum.connect(chestLp);
      f1.connect(f1Gain);
      f2.connect(f2Gain);
      chestLp.connect(chestGain);
      f1Gain.connect(env);
      f2Gain.connect(env);
      chestGain.connect(env);

      const cleanup = this.talkboxIn
        ? this.routeToSharedBus(env, this.talkboxIn, pan, extraNodes)
        : [...this.routeMusicVoice(env, pan, false, 0.26, 0.22), ...extraNodes];

      const stopAt = t + dur + stopPad;
      this.trackSource(oscA, cleanup);
      oscA.start(t);
      oscA.stop(stopAt);
      if (oscB) {
        this.trackSource(oscB);
        oscB.start(t);
        oscB.stop(stopAt);
      }
      if (vibOsc) {
        this.trackSource(vibOsc);
        vibOsc.start(t);
        vibOsc.stop(stopAt);
      }
      return;
    }

    // C3. WARM '80s CHORUS-DELAYED CLEAN ELECTRIC GUITAR (-> Persistent JC-120 Chorus Bus!)
    if (style === 'clean_guitar') {
      const oscA = this.ctx.createOscillator();
      const oscB = singleOsc ? null : this.ctx.createOscillator();
      const hpf = this.ctx.createBiquadFilter();
      const bodyEq = this.ctx.createBiquadFilter();
      const lpf = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();
      const extraNodes: AudioNode[] = [hpf, bodyEq, lpf];

      oscA.type = 'triangle';
      oscA.detune.setValueAtTime(oscB ? -9 : 0, t);
      const pitchOpts = {
        scoopCents: -160,
        defaultScoopCents: note.slide ? 0 : 12,
        defaultScoopSec: 0.011,
        fallCents: -240
      };
      this.schedulePitchArticulation(oscA, freq, note, dur, t, pitchOpts);
      if (oscB) {
        const oscBGain = this.ctx.createGain();
        this.applyOscWave(oscB, 'saw');
        oscB.detune.setValueAtTime(10, t);
        oscBGain.gain.value = 0.30;
        this.schedulePitchArticulation(oscB, freq, note, dur, t, pitchOpts);
        oscB.connect(oscBGain);
        oscBGain.connect(hpf);
        extraNodes.push(oscBGain);
      }

      hpf.type = 'highpass';
      hpf.frequency.setValueAtTime(190, t);
      hpf.Q.value = 0.7;

      // Warm guitar neck-pickup body at 480Hz (replaced harsh +3.6dB @ 2.45kHz spike!)
      bodyEq.type = 'peaking';
      bodyEq.frequency.setValueAtTime(480, t);
      bodyEq.gain.value = 1.4;
      bodyEq.Q.value = 1.0;

      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(Math.min(4200, 3400 * fMod), t);
      lpf.frequency.exponentialRampToValueAtTime(Math.max(1050, 1550 * fMod), t + Math.min(0.28, dur));
      lpf.Q.value = 0.8;

      const effPeak = peak * (oscB ? 0.94 : 1.22);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(effPeak, t + 0.004);
      env.gain.exponentialRampToValueAtTime(
        Math.max(0.0005, effPeak * 0.54),
        t + Math.min(0.18, dur * 0.65)
      );
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur + tailPad);

      oscA.connect(hpf);
      hpf.connect(bodyEq);
      bodyEq.connect(lpf);
      lpf.connect(env);
      const cleanup = this.chorusIn
        ? this.routeToSharedBus(env, this.chorusIn, pan, extraNodes)
        : [...this.routeMusicVoice(env, pan, false, 0.36, 0.36), ...extraNodes];

      const pickDest = this.chorusIn ?? this.musicDryGain;
      if (pickDest) {
        this.playTransientNoise(pickDest, 2200, 2.0, 0.009, peak * 0.09, t);
      }

      const stopAt = t + dur + stopPad;
      this.trackSource(oscA, cleanup);
      oscA.start(t);
      oscA.stop(stopAt);
      if (oscB) {
        this.trackSource(oscB);
        oscB.start(t);
        oscB.stop(stopAt);
      }
      return;
    }

    // D. ANALOG LEAD STYLES (brass, supersaw, trance, guitar, hero, choir_lead, bell, synth)
    const oscA = this.ctx.createOscillator();
    const oscB = singleOsc ? null : this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();
    const extraNodes: AudioNode[] = [filter];

    let detuneCents = 9;
    let attack = 0.010;
    let useFmMod = false;
    let modRatio = 2.0;
    let modStart = freq * 1.1;
    let modEnd = freq * 0.16;
    let cutoffStart = 3100;
    let cutoffPeak: number | null = null;
    let cutoffPeakTime = 0.028;
    let cutoffEnd = 1550;
    let filterQ = 0.95;
    let formantPeakingHz: number | null = null;
    let formantPeakingDb = 0;
    let formantPeakingQ = 1.2;
    let pitchScoopCents = 0;
    let pitchScoopSec = 0.016;
    let reverbSend = 0.26;
    let delaySend = 0.22;
    let useThirdUnison = false;

    if (style === 'brass') {
      this.applyOscWave(oscA, 'brass');
      if (oscB) this.applyOscWave(oscB, 'brass');
      detuneCents = 10;
      attack = 0.022;
      pitchScoopCents = -16;
      pitchScoopSec = 0.020;
      cutoffStart = 1150;
      cutoffPeak = 3200;
      cutoffPeakTime = 0.032;
      cutoffEnd = 1750;
      filterQ = 1.2;
      reverbSend = 0.28;
      delaySend = 0.22;
      useThirdUnison = true;
    } else if (style === 'supersaw' || style === 'trance') {
      this.applyOscWave(oscA, 'saw');
      if (oscB) this.applyOscWave(oscB, 'saw');
      detuneCents = 13;
      attack = 0.011;
      cutoffStart = 3600;
      cutoffEnd = 1750;
      filterQ = 1.35;
      reverbSend = 0.32;
      delaySend = 0.28;
      useThirdUnison = true;
    } else if (style === 'guitar') {
      this.applyOscWave(oscA, 'saw');
      if (oscB) this.applyOscWave(oscB, 'square');
      detuneCents = 8;
      attack = 0.006;
      pitchScoopCents = 14;
      pitchScoopSec = 0.009;
      cutoffStart = 3200;
      cutoffEnd = 1650;
      filterQ = 1.2;
      formantPeakingHz = 520;
      formantPeakingDb = 1.8;
      formantPeakingQ = 1.1;
      reverbSend = 0.22;
      delaySend = 0.20;
      useThirdUnison = true;
    } else if (style === 'hero') {
      this.applyOscWave(oscA, 'saw');
      if (oscB) oscB.type = 'triangle';
      detuneCents = 7;
      attack = 0.018;
      cutoffStart = 1650;
      cutoffPeak = 3100;
      cutoffPeakTime = 0.026;
      cutoffEnd = 1550;
      filterQ = 1.1;
      reverbSend = 0.32;
      delaySend = 0.24;
    } else if (style === 'choir_lead') {
      this.applyOscWave(oscA, 'saw');
      if (oscB) oscB.type = 'triangle';
      detuneCents = 10;
      attack = 0.058;
      cutoffStart = 2100;
      cutoffEnd = 1400;
      filterQ = 1.0;
      formantPeakingHz = 720;
      formantPeakingDb = 3.2;
      formantPeakingQ = 1.6;
      reverbSend = 0.46;
      delaySend = 0.28;
    } else if (style === 'bell') {
      oscA.type = 'sine';
      if (oscB) oscB.type = 'triangle';
      detuneCents = 4;
      attack = 0.004;
      useFmMod = !singleOsc;
      modRatio = 3.5;
      modStart = freq * 2.0;
      modEnd = freq * 0.08;
      cutoffStart = 4200;
      cutoffEnd = 1750;
      filterQ = 0.85;
      reverbSend = 0.38;
      delaySend = 0.32;
    } else {
      this.applyOscWave(oscA, 'saw');
      if (oscB) this.applyOscWave(oscB, 'square');
      detuneCents = 9;
      attack = 0.009;
      useFmMod = !singleOsc;
      modRatio = 2.0;
      modStart = freq * 0.75;
      modEnd = freq * 0.12;
      cutoffStart = 3200;
      cutoffEnd = 1650;
      filterQ = 1.15;
      reverbSend = 0.26;
      delaySend = 0.24;
    }

    const pitchOpts = {
      defaultScoopCents: pitchScoopCents,
      defaultScoopSec: pitchScoopSec
    };
    this.schedulePitchArticulation(oscA, freq, note, dur, t, pitchOpts);
    oscA.detune.setValueAtTime(oscB ? -detuneCents : 0, t);
    if (oscB) {
      this.schedulePitchArticulation(oscB, freq, note, dur, t, pitchOpts);
      oscB.detune.setValueAtTime(detuneCents, t);
    }

    let oscC: OscillatorNode | null = null;
    if (useThirdUnison && !lowCpu && this.activeOscCount < maxOscs - 6) {
      oscC = this.ctx.createOscillator();
      this.applyOscWave(oscC, style === 'brass' ? 'brass' : 'saw');
      this.schedulePitchArticulation(oscC, freq, note, dur, t, pitchOpts);
      oscC.detune.setValueAtTime(0, t);
      oscC.connect(filter);
    }

    let vibOsc: OscillatorNode | null = null;
    if (!lowCpu && steps >= 2 && dur >= 0.22 && !note.fall && this.activeOscCount < maxOscs - 5) {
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
      if (oscB) vibGain.connect(oscB.detune);
      if (oscC) vibGain.connect(oscC.detune);
      extraNodes.push(vibGain);
    }

    let mod: OscillatorNode | null = null;
    if (useFmMod) {
      mod = this.ctx.createOscillator();
      const modGain = this.ctx.createGain();
      mod.type = 'sine';
      this.schedulePitchArticulation(mod, freq * modRatio, note, dur, t, {
        ...pitchOpts,
        scaleRatio: modRatio
      });
      modGain.gain.setValueAtTime(modStart, t);
      modGain.gain.exponentialRampToValueAtTime(Math.max(1, modEnd), t + Math.min(0.11, dur));
      mod.connect(modGain);
      modGain.connect(oscA.frequency);
      extraNodes.push(modGain);
    }

    filter.type = 'lowpass';
    filter.Q.value = filterQ;
    if (cutoffPeak !== null) {
      filter.frequency.setValueAtTime(Math.max(300, Math.min(4800, cutoffStart * fMod)), t);
      filter.frequency.exponentialRampToValueAtTime(
        Math.min(4800, cutoffPeak * fMod),
        t + Math.min(cutoffPeakTime, dur * 0.4)
      );
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(420, Math.min(3600, cutoffEnd * fMod)),
        t + Math.min(0.28, dur)
      );
    } else {
      filter.frequency.setValueAtTime(Math.min(12000, cutoffStart * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(420, Math.min(9000, cutoffEnd * fMod)),
        t + Math.min(0.24, dur)
      );
    }

    const normScale = oscC ? 0.44 : oscB ? 0.56 : 0.80;
    const effPeak = peak * normScale;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(effPeak, t + Math.min(attack, dur * 0.4));
    env.gain.exponentialRampToValueAtTime(
      Math.max(0.0005, effPeak * 0.64),
      t + Math.min(0.18, dur * 0.72)
    );
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur + tailPad);

    oscA.connect(filter);
    if (oscB) oscB.connect(filter);

    if (formantPeakingHz !== null) {
      const peakEq = this.ctx.createBiquadFilter();
      peakEq.type = 'peaking';
      peakEq.frequency.setValueAtTime(formantPeakingHz, t);
      peakEq.gain.value = formantPeakingDb;
      peakEq.Q.value = formantPeakingQ;
      filter.connect(peakEq);
      peakEq.connect(env);
      extraNodes.push(peakEq);
    } else {
      filter.connect(env);
    }

    const cleanup = this.routeMusicVoice(env, pan, false, reverbSend, delaySend);
    cleanup.push(...extraNodes);

    const stopAt = t + dur + stopPad;
    this.trackSource(oscA, cleanup);
    oscA.start(t);
    oscA.stop(stopAt);
    if (oscB) {
      this.trackSource(oscB);
      oscB.start(t);
      oscB.stop(stopAt);
    }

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

  // -------------------------------------------------------------------------
  // Instrument Voices: Chords (Rhodes EP, Hammond B3, Rhythm Guitar, Horn Stabs,
  // Strings, Choir Pad, House, Rave, Power Chords)
  // -------------------------------------------------------------------------

  private playChordVoice(
    freqs: number[],
    dur: number,
    steps: number,
    style: ChordStyle,
    peak: number,
    barFilter: number,
    t: number
  ): void {
    if (!this.ctx || freqs.length === 0) return;
    const modern = this.mixMode === 'modern';
    const lowCpu = this.isLowCpu();
    const fMod = modern ? barFilter : 1.0;
    const maxOscs = this.getMaxMusicOscs();

    // Trim chord voicing cleanly under tight low-CPU polyphony
    const maxNotes = lowCpu
      ? this.activeOscCount > maxOscs - 9
        ? Math.min(2, freqs.length)
        : Math.min(3, freqs.length)
      : this.activeOscCount > maxOscs - 7
        ? Math.min(3, freqs.length)
        : freqs.length;
    const notes = freqs.slice(0, maxNotes);

    // -----------------------------------------------------------------------
    // 1. VELVETY FENDER RHODES MARK I ELECTRIC PIANO (-> Shared Rotary Bus!)
    //    Uses pure sine per note + 1 single shared bell-tine partial (only N+1 oscs!)
    // -----------------------------------------------------------------------
    if (style === 'rhodes_ep' && modern && this.rotaryIn) {
      const effDur = Math.max(0.18, dur);
      const releaseTail = lowCpu ? 0.016 : 0.14;
      const totalDur = effDur + releaseTail;
      const stopAt = t + totalDur + (lowCpu ? 0.010 : 0.025);

      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(6800, 3100 * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(850, 1450 * fMod), t + effDur);
      filter.Q.value = 0.85;

      const groupPeak = (peak * 1.42) / Math.sqrt(notes.length);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(groupPeak, t + 0.005);
      env.gain.exponentialRampToValueAtTime(
        Math.max(0.0005, groupPeak * 0.52),
        t + Math.min(0.24, effDur * 0.65)
      );
      env.gain.exponentialRampToValueAtTime(0.0001, t + totalDur);

      filter.connect(env);
      const cleanup = this.routeToSharedBus(env, this.rotaryIn, 0, [filter]);

      notes.forEach((hz, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(hz, t);
        osc.detune.setValueAtTime((idx - (notes.length - 1) * 0.5) * 4.5, t);
        osc.connect(filter);
        this.trackSource(osc, idx === 0 ? cleanup : undefined);
        osc.start(t);
        osc.stop(stopAt);
      });

      // Single shared Rhodes bell-tine shimmer on top voicing note (55ms glassy ping!)
      if (!lowCpu && this.activeOscCount < maxOscs - 5) {
        const tine = this.ctx.createOscillator();
        const tineEnv = this.ctx.createGain();
        tine.type = 'triangle';
        tine.frequency.setValueAtTime(notes[notes.length - 1] * 4.0, t);
        tineEnv.gain.setValueAtTime(0.0001, t);
        tineEnv.gain.linearRampToValueAtTime(groupPeak * 0.22, t + 0.002);
        tineEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.068);
        tine.connect(tineEnv);
        tineEnv.connect(this.rotaryIn);
        this.trackSource(tine, [tineEnv]);
        tine.start(t);
        tine.stop(t + 0.08);
      }
      return;
    }

    // -----------------------------------------------------------------------
    // 2. SOULFUL HAMMOND B3 ORGAN WITH LESLIE ROTARY (-> Shared Rotary Bus!)
    // -----------------------------------------------------------------------
    if (style === 'hammond_organ' && modern && this.rotaryIn) {
      const releaseTail = lowCpu ? 0.014 : 0.065;
      const totalDur = dur + releaseTail;
      const stopAt = t + totalDur + (lowCpu ? 0.010 : 0.025);

      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(7200, 3200 * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(1200, 2250 * fMod), t + dur);
      filter.Q.value = 1.05;

      const groupPeak = (peak * 1.18) / Math.sqrt(notes.length);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(groupPeak, t + 0.006);
      env.gain.linearRampToValueAtTime(groupPeak * 0.90, Math.max(t + 0.012, t + dur * 0.84));
      env.gain.exponentialRampToValueAtTime(0.0001, t + totalDur);

      filter.connect(env);
      const cleanup = this.routeToSharedBus(env, this.rotaryIn, 0, [filter]);

      notes.forEach((hz, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        this.applyOscWave(osc, idx % 2 === 0 ? 'organ' : 'triangle');
        osc.frequency.setValueAtTime(hz, t);
        osc.detune.setValueAtTime((idx - (notes.length - 1) * 0.5) * 6, t);
        osc.connect(filter);
        this.trackSource(osc, idx === 0 ? cleanup : undefined);
        osc.start(t);
        osc.stop(stopAt);
      });

      // Iconic Hammond B3 16' sub drawbar + 3rd harmonic percussion ping + key click!
      if (!lowCpu && this.activeOscCount < maxOscs - 4) {
        const sub = this.ctx.createOscillator();
        const subEnv = this.ctx.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(notes[0] * 0.5, t);
        subEnv.gain.setValueAtTime(0.0001, t);
        subEnv.gain.linearRampToValueAtTime(groupPeak * 0.44, t + 0.006);
        subEnv.gain.exponentialRampToValueAtTime(0.0001, t + totalDur);
        sub.connect(subEnv);
        subEnv.connect(this.rotaryIn);
        this.trackSource(sub, [subEnv]);
        sub.start(t);
        sub.stop(stopAt);
      }
      if (!lowCpu && this.activeOscCount < maxOscs - 5) {
        const perc = this.ctx.createOscillator();
        const percEnv = this.ctx.createGain();
        perc.type = 'sine';
        perc.frequency.setValueAtTime(notes[notes.length - 1] * 3.0, t);
        percEnv.gain.setValueAtTime(0.0001, t);
        percEnv.gain.linearRampToValueAtTime(groupPeak * 0.24, t + 0.003);
        percEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.052);
        perc.connect(percEnv);
        percEnv.connect(this.rotaryIn);
        this.trackSource(perc, [percEnv]);
        perc.start(t);
        perc.stop(t + 0.065);
        this.playTransientNoise(this.rotaryIn, 2200, 2.0, 0.009, groupPeak * 0.14, t);
      }
      return;
    }

    // 3. WARM STRUMMED RHYTHM GUITAR (-> Shared Marshall Crunch Amp Bus!)
    if (style === 'rhythm_guitar' && modern && this.guitarRhythmIn) {
      const strumNotes = notes.slice(0, 3);
      const isFunkSkank = steps <= 2;
      const effDur = isFunkSkank ? Math.min(dur, 0.155) : Math.min(dur, 0.34);
      const stopAt = t + effDur + (lowCpu ? 0.015 : 0.04);

      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();
      const extraNodes: AudioNode[] = [filter];
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(3400, (isFunkSkank ? 3000 : 2500) * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(820, 1300 * fMod), t + effDur);
      filter.Q.value = isFunkSkank ? 1.4 : 1.05;

      const groupPeak = (peak * 1.15) / Math.sqrt(strumNotes.length);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(groupPeak, t + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0001, t + effDur + (lowCpu ? 0.010 : 0.02));

      filter.connect(env);
      const cleanup = this.routeToSharedBus(env, this.guitarRhythmIn, 0, extraNodes);

      strumNotes.forEach((hz, idx) => {
        if (!this.ctx) return;
        const st = t + idx * 0.0055;
        const osc = this.ctx.createOscillator();
        const strGain = this.ctx.createGain();
        this.applyOscWave(osc, 'saw');
        osc.frequency.setValueAtTime(hz, st);
        osc.detune.setValueAtTime((idx - 1) * 7, st);
        strGain.gain.setValueAtTime(0.0001, st);
        strGain.gain.linearRampToValueAtTime(1.0, st + 0.003);
        osc.connect(strGain);
        strGain.connect(filter);
        extraNodes.push(strGain);
        this.trackSource(osc, idx === 0 ? cleanup : undefined);
        osc.start(st);
        osc.stop(stopAt);
      });

      this.playTransientNoise(this.guitarRhythmIn, 2100, 1.8, 0.010, groupPeak * 0.14, t);
      return;
    }

    // 4. WARM BIG-BAND HORN STABS (-> Shared Warm Horn Bus!)
    if (style === 'horn_stabs' && modern && this.hornIn) {
      const effDur = Math.min(dur, 0.24);
      const stopAt = t + effDur + (lowCpu ? 0.015 : 0.04);

      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.max(480, 1050 * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(Math.min(3400, 3000 * fMod), t + 0.024);
      filter.frequency.exponentialRampToValueAtTime(Math.max(850, 1650 * fMod), t + effDur);
      filter.Q.value = 1.15;

      const groupPeak = (peak * 1.12) / Math.sqrt(notes.length);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(groupPeak, t + 0.014);
      env.gain.exponentialRampToValueAtTime(0.0001, t + effDur + (lowCpu ? 0.010 : 0.024));

      filter.connect(env);
      const cleanup = this.routeToSharedBus(env, this.hornIn, 0, [filter]);

      notes.forEach((hz, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        this.applyOscWave(osc, 'brass');
        const scoopHz = Math.max(24, hz * Math.pow(2, -25 / 1200));
        osc.frequency.setValueAtTime(scoopHz, t);
        osc.frequency.exponentialRampToValueAtTime(hz, t + 0.018);
        osc.detune.setValueAtTime((idx - (notes.length - 1) * 0.5) * 9, t);
        osc.connect(filter);
        this.trackSource(osc, idx === 0 ? cleanup : undefined);
        osc.start(t);
        osc.stop(stopAt);
      });

      this.playTransientNoise(this.hornIn, 1850, 1.8, 0.014, groupPeak * 0.12, t);
      return;
    }

    // 4b. PET SHOP BOYS FAIRLIGHT ORCHESTRA HIT (Warm Brass+String+Timpani Stab!)
    if (style === 'orch_hit' && modern && this.hornIn) {
      const effDur = Math.min(Math.max(dur, 0.20), 0.34);
      const stopAt = t + effDur + (lowCpu ? 0.015 : 0.045);

      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(3800, 3400 * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(1050, 1650 * fMod), t + effDur);
      filter.Q.value = 1.2;

      const groupPeak = (peak * 0.92) / Math.sqrt(notes.length);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(groupPeak, t + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0001, t + effDur + (lowCpu ? 0.012 : 0.032));

      filter.connect(env);
      const cleanup = this.routeToSharedBus(env, this.hornIn, 0, [filter]);

      notes.forEach((hz, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        this.applyOscWave(osc, 'brass');
        const pitch = idx === notes.length - 1 && hz < 440 ? hz * 2.0 : hz;
        osc.frequency.setValueAtTime(pitch, t);
        osc.detune.setValueAtTime((idx - (notes.length - 1) * 0.5) * 14, t);
        osc.connect(filter);
        this.trackSource(osc, idx === 0 ? cleanup : undefined);
        osc.start(t);
        osc.stop(stopAt);
      });

      if (!lowCpu && this.activeOscCount < maxOscs - 4 && this.musicDryGain) {
        const timp = this.ctx.createOscillator();
        const tEnv = this.ctx.createGain();
        timp.type = 'sine';
        timp.frequency.setValueAtTime(142, t);
        timp.frequency.exponentialRampToValueAtTime(64, t + 0.065);
        tEnv.gain.setValueAtTime(0.0001, t);
        tEnv.gain.linearRampToValueAtTime(peak * 0.52, t + 0.004);
        tEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);
        timp.connect(tEnv);
        const tClean = this.routeMusicVoice(tEnv, 0, false, 0.24, 0);
        this.trackSource(timp, tClean);
        timp.start(t);
        timp.stop(t + 0.11);
      }
      this.playTransientNoise(this.hornIn, 2100, 1.5, 0.018, groupPeak * 0.14, t);
      return;
    }

    // -----------------------------------------------------------------------
    // 5. CLASSIC 16-BIT FALLBACK & WARM ANALOG CHORD STYLES
    // -----------------------------------------------------------------------
    let waveKind: AnalogWaveKind = modern ? 'saw' : 'square';
    let effDur = dur;
    let attack = 0.008;
    let releaseTail = 0.02;
    let cutoffStart = 2400;
    let cutoffEnd = 960;
    let filterQ = 0.95;
    let formantHz: number | null = null;
    let reverbSend = 0.28;
    let delaySend = 0.08;
    let detuneSpread = modern ? 8 : 3;

    if (style === 'house' || (!modern && style === 'rhodes_ep')) {
      waveKind = modern ? 'saw' : 'triangle';
      effDur = Math.min(dur, style === 'rhodes_ep' ? 0.34 : 0.25);
      attack = 0.006;
      cutoffStart = 2800;
      cutoffEnd = 920;
      filterQ = 1.2;
      reverbSend = 0.26;
      delaySend = 0.12;
    } else if (style === 'rave' || (!modern && (style === 'horn_stabs' || style === 'orch_hit'))) {
      waveKind = 'brass';
      effDur = Math.min(dur, 0.19);
      attack = 0.006;
      cutoffStart = 3100;
      cutoffEnd = 1150;
      filterQ = 1.4;
      reverbSend = 0.26;
      delaySend = 0.16;
    } else if (style === 'power_chords' || (!modern && style === 'rhythm_guitar')) {
      waveKind = 'saw';
      effDur = Math.min(dur, 0.30);
      attack = 0.006;
      cutoffStart = 2500;
      cutoffEnd = 980;
      filterQ = 1.3;
      reverbSend = 0.20;
      delaySend = 0.06;
      detuneSpread = modern ? 10 : 4;
    } else if (style === 'organ' || (!modern && style === 'hammond_organ')) {
      waveKind = 'organ';
      attack = 0.015;
      releaseTail = modern && !lowCpu ? 0.07 : 0.016;
      cutoffStart = 2200;
      cutoffEnd = 1750;
      filterQ = 0.85;
      reverbSend = 0.42;
      delaySend = 0.08;
    } else if (style === 'strings') {
      waveKind = 'saw';
      attack = modern ? Math.min(0.085, effDur * 0.26) : 0.030;
      releaseTail = modern && !lowCpu ? 0.13 : 0.018;
      cutoffStart = modern ? 2200 : 1950;
      cutoffEnd = modern ? 1450 : 1300;
      filterQ = 0.85;
      reverbSend = 0.40;
      delaySend = 0.10;
      detuneSpread = modern ? 10 : 4;
    } else if (style === 'choir_pad') {
      waveKind = modern ? 'saw' : 'square';
      attack = modern ? Math.min(0.12, effDur * 0.35) : 0.04;
      releaseTail = modern && !lowCpu ? 0.14 : 0.018;
      cutoffStart = modern ? 1750 : 1700;
      cutoffEnd = modern ? 1250 : 1200;
      filterQ = modern ? 1.25 : 0.8;
      formantHz = modern ? 720 : null;
      reverbSend = 0.48;
      delaySend = 0.12;
      detuneSpread = modern ? 11 : 3;
    } else if (style === 'pad') {
      waveKind = modern ? 'saw' : 'square';
      attack = modern ? Math.min(0.095, effDur * 0.32) : 0.035;
      releaseTail = modern && !lowCpu ? 0.12 : 0.018;
      cutoffStart = modern ? 1850 : 1750;
      cutoffEnd = modern ? 1150 : 1100;
      filterQ = 0.85;
      reverbSend = 0.40;
      delaySend = 0.12;
      detuneSpread = modern ? 10 : 3;
    } else {
      waveKind = modern ? 'saw' : 'square';
      effDur = Math.min(dur, 0.26);
      cutoffStart = 2500;
      cutoffEnd = 960;
      filterQ = 1.1;
      reverbSend = 0.24;
      delaySend = 0.10;
    }

    const totalDur = effDur + releaseTail;
    const isSustained =
      style === 'organ' ||
      style === 'hammond_organ' ||
      style === 'pad' ||
      style === 'strings' ||
      style === 'choir_pad';
    const stopAt = t + totalDur + (lowCpu ? 0.010 : 0.025);

    const buildGroup = (groupFreqs: Array<{ hz: number; idx: number }>, pan: number, groupPeak: number) => {
      if (!this.ctx || groupFreqs.length === 0) return;
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();
      const extra: AudioNode[] = [filter];

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(4200, cutoffStart * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(260, Math.min(3200, cutoffEnd * fMod)),
        t + effDur
      );
      filter.Q.value = filterQ;

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(groupPeak, t + attack);
      if (isSustained) {
        env.gain.linearRampToValueAtTime(
          groupPeak * 0.88,
          Math.max(t + attack + 0.005, t + effDur * 0.78)
        );
      }
      env.gain.exponentialRampToValueAtTime(0.0001, t + totalDur);

      if (formantHz !== null) {
        const formant = this.ctx.createBiquadFilter();
        formant.type = 'peaking';
        formant.frequency.setValueAtTime(formantHz, t);
        formant.gain.value = 3.0;
        formant.Q.value = 1.6;
        filter.connect(formant);
        formant.connect(env);
        extra.push(formant);
      } else {
        filter.connect(env);
      }

      const cleanup = this.routeMusicVoice(env, pan, true, reverbSend, delaySend);
      if (modern && style === 'strings' && this.chorusIn) {
        const cSend = this.ctx.createGain();
        cSend.gain.value = 0.36;
        env.connect(cSend);
        cSend.connect(this.chorusIn);
        cleanup.push(cSend);
      }
      cleanup.push(...extra);

      groupFreqs.forEach(({ hz, idx }, localIdx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        this.applyOscWave(osc, waveKind);
        osc.frequency.setValueAtTime(hz, t);
        osc.detune.setValueAtTime((idx - (notes.length - 1) * 0.5) * detuneSpread, t);
        osc.connect(filter);
        this.trackSource(osc, localIdx === 0 ? cleanup : undefined);
        osc.start(t);
        osc.stop(stopAt);
      });
    };

    const indexed = notes.map((hz, idx) => ({ hz, idx }));
    if (modern && !lowCpu && notes.length > 1) {
      const leftNotes = indexed.filter((_, i) => i % 2 === 0);
      const rightNotes = indexed.filter((_, i) => i % 2 === 1);
      const scale = peak / Math.sqrt(notes.length);
      buildGroup(leftNotes, -0.46, scale);
      buildGroup(rightNotes, 0.46, scale);
    } else {
      buildGroup(indexed, 0, (peak * (modern ? 1.0 : 0.90)) / Math.sqrt(notes.length));
    }

    if (
      !lowCpu &&
      (style === 'organ' || (style === 'choir_pad' && modern)) &&
      this.activeOscCount < maxOscs - 3
    ) {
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

  // -------------------------------------------------------------------------
  // Instrument Voices: Funk Clavinet, Brass Riff, Piano Comp, Harp & Arps
  // -------------------------------------------------------------------------

  private playArpVoice(
    note: CompiledNote,
    dur: number,
    style: ArpStyle,
    peak: number,
    barFilter: number,
    stepIndex: number,
    t: number
  ): void {
    if (!this.ctx) return;
    const freq = note.hz;
    const modern = this.mixMode === 'modern';
    const fMod = modern ? barFilter : 1.0;

    // 1. Staccato Secondary Horn Riff (-> Shared Warm Horn Bus)
    if (style === 'brass_riff' && modern && this.hornIn) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();
      const effDur = Math.min(dur, 0.13);

      this.applyOscWave(osc, 'brass');
      this.schedulePitchArticulation(osc, freq, note, effDur, t, {
        defaultScoopCents: -25,
        defaultScoopSec: 0.016
      });
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(3400, 2900 * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(760, 1400 * fMod), t + effDur);
      filter.Q.value = 1.2;

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(peak * 0.92, t + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0001, t + effDur);

      osc.connect(filter);
      filter.connect(env);
      const pan = stepIndex % 2 === 0 ? -0.36 : 0.36;
      const cleanup = this.routeToSharedBus(env, this.hornIn, pan, [filter]);
      this.trackSource(osc, cleanup);
      osc.start(t);
      osc.stop(t + effDur + 0.02);
      return;
    }

    // 2. Hohner Clavinet D6 / Muted Funk Wah Comp
    if (style === 'funk_clav' && modern) {
      const osc = this.ctx.createOscillator();
      const wah = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();
      const effDur = Math.min(dur, 0.092);

      this.applyOscWave(osc, 'saw');
      this.schedulePitchArticulation(osc, freq, note, effDur, t);

      wah.type = 'bandpass';
      wah.frequency.setValueAtTime(Math.min(2400, 1950 * fMod), t);
      wah.frequency.exponentialRampToValueAtTime(Math.max(480, 720 * fMod), t + effDur);
      wah.Q.value = 2.6;

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(peak * 1.12, t + 0.003);
      env.gain.exponentialRampToValueAtTime(0.0001, t + effDur);

      osc.connect(wah);
      wah.connect(env);
      const pan = stepIndex % 2 === 0 ? -0.38 : 0.38;
      const cleanup = this.routeMusicVoice(env, pan, true, 0.14, 0.20);
      cleanup.push(wah);
      this.trackSource(osc, cleanup);
      osc.start(t);
      osc.stop(t + effDur + 0.02);
      return;
    }

    // 3. Glossy Rhodes Upper Piano Comp
    if (style === 'piano_comp' && modern && this.rotaryIn) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();
      const effDur = Math.max(0.10, dur);

      osc.type = 'triangle';
      this.schedulePitchArticulation(osc, freq, note, effDur, t);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(3400, 2700 * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(1050, t + effDur);
      filter.Q.value = 0.85;

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(peak * 1.10, t + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, t + effDur);

      osc.connect(filter);
      filter.connect(env);
      const pan = stepIndex % 2 === 0 ? -0.44 : 0.44;
      const cleanup = this.routeToSharedBus(env, this.rotaryIn, pan, [filter]);
      this.trackSource(osc, cleanup);
      osc.start(t);
      osc.stop(t + effDur + 0.02);
      return;
    }

    // 3b. Delayed Warm Clean Chorus Guitar Arpeggio (-> Persistent JC-120 Chorus Bus!)
    if (style === 'clean_guitar_arp' && modern) {
      const lowCpu = this.isLowCpu();
      const oscA = this.ctx.createOscillator();
      const useBody = !lowCpu && this.activeOscCount < this.getMaxMusicOscs() - 5;
      const oscB = useBody ? this.ctx.createOscillator() : null;
      const hpf = this.ctx.createBiquadFilter();
      const lpf = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();
      const extraNodes: AudioNode[] = [hpf, lpf];
      const effDur = Math.max(0.11, dur);

      oscA.type = 'triangle';
      oscA.detune.setValueAtTime(stepIndex % 2 === 0 ? 5 : -5, t);
      this.schedulePitchArticulation(oscA, freq, note, effDur, t);

      if (oscB) {
        const bodyGain = this.ctx.createGain();
        oscB.type = 'triangle';
        oscB.detune.setValueAtTime(-10, t);
        bodyGain.gain.value = 0.42;
        this.schedulePitchArticulation(oscB, freq, note, effDur, t);
        oscB.connect(bodyGain);
        bodyGain.connect(hpf);
        extraNodes.push(bodyGain);
      }

      hpf.type = 'highpass';
      hpf.frequency.setValueAtTime(220, t);
      hpf.Q.value = 0.7;

      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(Math.min(3600, 3000 * fMod), t);
      lpf.frequency.exponentialRampToValueAtTime(Math.max(920, 1350 * fMod), t + effDur);
      lpf.Q.value = 0.9;

      const arpPeak = peak * (oscB ? 0.82 : 1.02);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(arpPeak, t + 0.003);
      env.gain.exponentialRampToValueAtTime(0.0001, t + effDur);

      oscA.connect(hpf);
      hpf.connect(lpf);
      lpf.connect(env);
      const pan = stepIndex % 2 === 0 ? -0.44 : 0.44;
      const cleanup = this.chorusIn
        ? this.routeToSharedBus(env, this.chorusIn, pan, extraNodes)
        : [...this.routeMusicVoice(env, pan, true, 0.34, 0.38), ...extraNodes];

      const pickDest = this.chorusIn ?? this.musicDryGain;
      if (pickDest) {
        this.playTransientNoise(pickDest, 2200, 2.0, 0.008, peak * 0.10, t);
      }

      const stopAt = t + effDur + 0.02;
      this.trackSource(oscA, cleanup);
      oscA.start(t);
      oscA.stop(stopAt);
      if (oscB) {
        this.trackSource(oscB);
        oscB.start(t);
        oscB.stop(stopAt);
      }
      return;
    }

    // 4. Classic Fallbacks & Harp / Acid Seq / Bell Sparkle / Pluck / Counter Lead
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    let waveKind: AnalogWaveKind = modern ? 'saw' : 'square';
    let cutoffStart = 2900;
    let cutoffEnd = 680;
    let q = 1.2;
    let reverbSend = 0.24;
    let delaySend = 0.34;

    if (style === 'harp' || style === 'piano_comp' || style === 'clean_guitar_arp') {
      waveKind = 'triangle';
      cutoffStart = 3400;
      cutoffEnd = 1100;
      reverbSend = 0.36;
      delaySend = 0.32;
    } else if (style === 'acid_seq') {
      waveKind = 'saw';
      cutoffStart = note.accent ? 2600 : 2100;
      cutoffEnd = 400;
      q = modern ? (note.accent ? 3.8 : 3.0) : 1.4;
      reverbSend = 0.18;
      delaySend = 0.28;
    } else if (style === 'bell_sparkle') {
      waveKind = 'sine';
      cutoffStart = 3800;
      cutoffEnd = 1600;
      reverbSend = 0.38;
      delaySend = 0.36;
    } else if (style === 'counter_lead' || style === 'brass_riff') {
      waveKind = modern ? 'brass' : 'square';
      cutoffStart = 2800;
      cutoffEnd = 1050;
      q = 1.25;
      reverbSend = 0.26;
      delaySend = 0.22;
    } else {
      waveKind = modern ? 'saw' : 'square';
      cutoffStart = 2800;
      cutoffEnd = 620;
      q = 1.35;
      reverbSend = 0.24;
      delaySend = 0.34;
    }

    this.applyOscWave(osc, waveKind);
    this.schedulePitchArticulation(osc, freq, note, dur, t);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(4200, cutoffStart * fMod), t);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(260, cutoffEnd * fMod),
      t + Math.min(0.09, dur)
    );
    filter.Q.value = q;

    const useAcidArp = modern && style === 'acid_seq' && this.acidDriveIn !== null;
    const effPeak = useAcidArp
      ? peak * 0.88
      : modern && waveKind === 'saw'
        ? peak * 0.85
        : peak * (modern ? 1.0 : 0.90);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(effPeak, t + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(filter);
    filter.connect(env);
    const pan = modern ? (stepIndex % 2 === 0 ? -0.42 : 0.42) : 0;
    const cleanup =
      useAcidArp && this.acidDriveIn
        ? this.routeToSharedBus(env, this.acidDriveIn, pan, [filter])
        : [...this.routeMusicVoice(env, pan, true, reverbSend, delaySend), filter];

    this.trackSource(osc, cleanup);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  // -------------------------------------------------------------------------
  // 16-Piece Live Arcade Band, '80s Gated & UK Breakbeat Drum Kit
  // (K, k, S, s, x, f, P, h, H, T, t, C, R, w, m, g, b) + Deterministic Humanization
  // -------------------------------------------------------------------------

  private humanizeTime(ch: string, time: number, stepIndex: number, data: TrackData): number {
    if (!this.ctx || this.mixMode !== 'modern' || !data.humanize) return time;
    // Never shift downbeat kicks (K), backbeat snares (S), flams (f), or crashes (C)!
    if (ch === 's' || ch === 'h' || ch === 'g' || ch === 'm' || ch === 'T' || ch === 't') {
      const hash = ((stepIndex * 73 + Math.floor(stepIndex / 16) * 19) % 7) - 3; // -3..+3 ms
      return Math.max(this.ctx.currentTime + 0.001, time + hash * 0.001);
    }
    return time;
  }

  private triggerDrum(
    ch: string,
    rawTime: number,
    stepIndex: number,
    data: TrackData,
    stepSec: number,
    snareStyle: SnareStyle = 'live'
  ): void {
    const time = this.humanizeTime(ch, rawTime, stepIndex, data);
    switch (ch) {
      case 'K':
        this.playKick(time, 0.42, data.kickStyle, true, data.sidechainDepth, stepSec, snareStyle);
        break;
      case 'k':
        this.playKick(time, 0.22, data.kickStyle, false, 0, stepSec, snareStyle);
        break;
      case 'S':
        this.playSnare(time, 0.27, false, snareStyle);
        break;
      case 's':
        this.playSnare(time, 0.105, true, snareStyle);
        break;
      case 'x':
        this.playRimshot(time, 0.23);
        break;
      case 'f': {
        // Real drummer snare flam: -15ms grace note into cracking main strike!
        if (!this.isLowCpu()) {
          const graceTime = this.ctx
            ? Math.max(this.ctx.currentTime + 0.001, time - 0.015)
            : time;
          if (graceTime < time - 0.004) {
            this.playSnare(graceTime, 0.11, true, snareStyle);
          }
        }
        this.playSnare(time, 0.29, false, snareStyle);
        break;
      }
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
      case 'w':
        this.playRideBell(time, 0.105);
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
      case 'm':
        this.playTimbale(time, stepIndex % 2 === 0, 0.23);
        break;
      case 'g':
        this.playConga(time, stepIndex % 2 === 0, 0.21);
        break;
      case 'b':
        this.playCowbell(time, 0.15);
        break;
    }
  }

  private playKick(
    time: number,
    peak: number,
    style: KickStyle,
    triggerDuck: boolean,
    sidechainDepth: number,
    stepSec: number,
    snareStyle: SnareStyle = 'live'
  ): void {
    if (!this.ctx || !this.musicDryGain) return;
    const modern = this.mixMode === 'modern';

    if (triggerDuck && modern) {
      this.triggerSidechain(time, sidechainDepth, stepSec);
    }

    const isAcoustic = style === 'acoustic_band';
    const isBreakbeat = snareStyle === 'breakbeat';
    const startHz = !modern
      ? 195
      : isBreakbeat
        ? 188
        : isAcoustic
          ? 148
          : style === 'techno'
            ? 162
            : style === 'rock'
              ? 178
              : style === 'soft'
                ? 128
                : 168;
    const endHz = !modern
      ? 48
      : isBreakbeat
        ? 46
        : isAcoustic
          ? 46
          : style === 'techno'
            ? 40
            : style === 'rock'
              ? 48
              : 44;
    const tailSec = !modern
      ? 0.115
      : isBreakbeat
        ? 0.118
        : isAcoustic
          ? 0.128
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
    const lowCpu = this.isLowCpu();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(lowCpu ? startHz + 32 : startHz, time);
    osc.frequency.exponentialRampToValueAtTime(
      endHz,
      time + (!modern ? 0.052 : isBreakbeat ? 0.044 : isAcoustic ? 0.048 : style === 'techno' ? 0.055 : 0.075)
    );

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(effPeak, time + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, time + tailSec);

    const drumOut = this.musicDrumBus ?? this.musicDryGain;
    osc.connect(env);
    env.connect(drumOut);
    this.trackSource(osc, [env]);
    osc.start(time);
    osc.stop(time + tailSec + (lowCpu ? 0.010 : 0.02));

    // Snappy beater transient click (skipped in lowCpuMode where pitch sweep carries snap)
    if (!lowCpu) {
      const click = this.ctx.createOscillator();
      const cEnv = this.ctx.createGain();
      click.type = 'triangle';
      click.frequency.setValueAtTime(modern ? (isBreakbeat ? 520 : isAcoustic ? 260 : 430) : 340, time);
      click.frequency.exponentialRampToValueAtTime(isBreakbeat ? 110 : isAcoustic ? 92 : 75, time + 0.020);
      cEnv.gain.setValueAtTime(0.0001, time);
      cEnv.gain.linearRampToValueAtTime(
        effPeak * (style === 'soft' ? 0.18 : isBreakbeat ? 0.48 : isAcoustic ? 0.42 : modern ? 0.36 : 0.42),
        time + 0.0015
      );
      cEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.028);
      click.connect(cEnv);
      cEnv.connect(drumOut);
      this.trackSource(click, [cEnv]);
      click.start(time);
      click.stop(time + 0.034);

      if (modern && (isAcoustic || isBreakbeat)) {
        this.playTransientNoise(
          drumOut,
          isBreakbeat ? 2600 : 2800,
          1.8,
          isBreakbeat ? 0.012 : 0.014,
          effPeak * (isBreakbeat ? 0.22 : 0.16),
          time
        );
      }
    }
  }

  private playSnare(
    time: number,
    peak: number,
    ghost: boolean,
    style: SnareStyle = 'live'
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const modern = this.mixMode === 'modern';
    const lowCpu = this.isLowCpu();

    // 1. Snare wire / gated room / pitched-up Amen crack
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const env = this.ctx.createGain();

    let noiseDur = ghost ? 0.054 : modern ? 0.148 : 0.11;
    let reverbAmt = ghost ? 0.10 : 0.38;

    if (style === 'gated80s') {
      // '80s Pet Shop Boys / Roxette / Simple Minds LinnDrum Gated Snare!
      noiseDur = ghost ? 0.052 : modern ? 0.155 : 0.13;
      reverbAmt = ghost ? 0.12 : 0.44;
      filter.frequency.setValueAtTime(modern ? (ghost ? 2500 : 2150) : 1750, time);
      filter.Q.value = modern ? 0.65 : 0.85;
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(peak * 0.96, time + 0.002);
      if (modern && !ghost) {
        // Classic 150ms plateau noise gate -> sharp slam shut by 155ms!
        env.gain.linearRampToValueAtTime(peak * 0.85, time + 0.095);
        env.gain.exponentialRampToValueAtTime(0.0001, time + 0.155);
      } else {
        env.gain.exponentialRampToValueAtTime(0.0001, time + noiseDur);
      }
    } else if (style === 'breakbeat') {
      // The Prodigy / Amen pitched-up vinyl breakbeat snare crack!
      noiseDur = ghost ? 0.044 : modern ? 0.105 : 0.09;
      reverbAmt = ghost ? 0.08 : 0.22;
      filter.frequency.setValueAtTime(modern ? (ghost ? 3550 : 3350) : 2350, time);
      filter.Q.value = modern ? 1.15 : 1.05;
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(peak * 1.04, time + 0.0018);
      env.gain.exponentialRampToValueAtTime(0.0001, time + noiseDur);
    } else {
      // Metal Slug live brass-shell snare
      filter.frequency.setValueAtTime(modern ? (ghost ? 2900 : 2650) : 1850, time);
      filter.Q.value = modern ? 0.78 : 0.92;
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(peak, time + 0.002);
      if (modern && !ghost) {
        env.gain.linearRampToValueAtTime(peak * 0.58, time + 0.048);
      }
      env.gain.exponentialRampToValueAtTime(0.0001, time + noiseDur);
    }

    src.connect(filter);
    filter.connect(env);
    const cleanup = this.routeMusicVoice(env, 0, false, reverbAmt, 0, true);
    cleanup.push(filter);
    this.trackSource(src, cleanup);
    src.start(time);
    src.stop(time + noiseDur + (lowCpu ? 0.010 : 0.02));

    // Crisp '80s LinnDrum clap blend layered on non-ghost gated80s backbeats (Pi-safe guard!)
    if (
      style === 'gated80s' &&
      modern &&
      !ghost &&
      !lowCpu &&
      this.activeOscCount < this.getMaxMusicOscs() - 4 &&
      this.musicDrumBus
    ) {
      this.playTransientNoise(this.musicDrumBus, 1480, 1.6, 0.055, peak * 0.42, time + 0.006);
    }

    // 2. Resonant snare shell body (skip on soft ghost notes under lowCpu)
    if (lowCpu && ghost) return;
    const body = this.ctx.createOscillator();
    const bEnv = this.ctx.createGain();
    body.type = modern ? 'sine' : 'triangle';

    let bodyStart = modern ? 205 : 245;
    let bodyEnd = modern ? 122 : 118;
    let bodySweep = 0.052;
    let bodyTail = ghost ? 0.042 : 0.078;
    let bodyPeakScale = modern ? 0.65 : 0.72;

    if (style === 'gated80s') {
      bodyStart = modern ? 185 : 215;
      bodyEnd = modern ? 115 : 112;
      bodySweep = 0.068;
      bodyTail = ghost ? 0.046 : 0.105;
      bodyPeakScale = modern ? 0.76 : 0.74;
    } else if (style === 'breakbeat') {
      bodyStart = modern ? 248 : 270;
      bodyEnd = modern ? 148 : 142;
      bodySweep = 0.038;
      bodyTail = ghost ? 0.036 : 0.060;
      bodyPeakScale = modern ? 0.68 : 0.72;
    }

    body.frequency.setValueAtTime(bodyStart, time);
    body.frequency.exponentialRampToValueAtTime(bodyEnd, time + bodySweep);
    bEnv.gain.setValueAtTime(0.0001, time);
    bEnv.gain.linearRampToValueAtTime(peak * bodyPeakScale, time + 0.002);
    bEnv.gain.exponentialRampToValueAtTime(0.0001, time + bodyTail);
    body.connect(bEnv);
    const bCleanup = this.routeMusicVoice(bEnv, 0, false, ghost ? 0.05 : 0.16, 0, true);
    this.trackSource(body, bCleanup);
    body.start(time);
    body.stop(time + bodyTail + (lowCpu ? 0.010 : 0.016));
  }

  /** Crisp funk-rock snare rimshot / cross-stick (`x`). */
  private playRimshot(time: number, peak: number): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const modern = this.mixMode === 'modern';

    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(modern ? 480 : 520, time);
    osc.frequency.exponentialRampToValueAtTime(modern ? 310 : 280, time + 0.036);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak * 0.72, time + 0.0015);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.048);
    osc.connect(env);
    const cleanup = this.routeMusicVoice(env, -0.08, false, 0.24, 0, true);
    this.trackSource(osc, cleanup);
    osc.start(time);
    osc.stop(time + 0.06);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(modern ? 3400 : 2600, time);
    bp.Q.value = 2.4;
    const nEnv = this.ctx.createGain();
    nEnv.gain.setValueAtTime(0.0001, time);
    nEnv.gain.linearRampToValueAtTime(peak * 0.85, time + 0.0015);
    nEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.042);
    src.connect(bp);
    bp.connect(nEnv);
    const nCleanup = this.routeMusicVoice(nEnv, -0.08, false, 0.28, 0, true);
    nCleanup.push(bp);
    this.trackSource(src, nCleanup);
    src.start(time);
    src.stop(time + 0.055);
  }

  /** Classic Metal Slug Latin-funk ringing high/low timbale (`m`). */
  private playTimbale(time: number, high: boolean, peak: number): void {
    if (!this.ctx) return;
    const modern = this.mixMode === 'modern';
    const pan = high ? -0.35 : 0.35;
    const f0 = high ? 385 : 295;
    const f1 = high ? 305 : 232;

    const carrier = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(f0, time);
    carrier.frequency.exponentialRampToValueAtTime(f1, time + 0.14);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.175);

    const extra: AudioNode[] = [];
    let mod: OscillatorNode | null = null;
    if (modern && !this.isLowCpu() && this.activeOscCount < this.getMaxMusicOscs() - 4) {
      mod = this.ctx.createOscillator();
      const modGain = this.ctx.createGain();
      mod.type = 'sine';
      mod.frequency.setValueAtTime(f0 * 2.18, time);
      modGain.gain.setValueAtTime(f0 * 2.6, time);
      modGain.gain.exponentialRampToValueAtTime(12, time + 0.085);
      mod.connect(modGain);
      modGain.connect(carrier.frequency);
      extra.push(modGain);
    }

    carrier.connect(env);
    const cleanup = this.routeMusicVoice(env, pan, false, 0.30, 0, true);
    cleanup.push(...extra);
    this.trackSource(carrier, cleanup);
    carrier.start(time);
    carrier.stop(time + 0.195);
    if (mod) {
      this.trackSource(mod);
      mod.start(time);
      mod.stop(time + 0.195);
    }

    if (modern && this.musicDrumBus) {
      this.playTransientNoise(this.musicDrumBus, 3800, 2.2, 0.025, peak * 0.45, time);
    }
  }

  /** Warm woody high/low hand-drum conga slap (`g`). */
  private playConga(time: number, high: boolean, peak: number): void {
    if (!this.ctx) return;
    const pan = high ? -0.28 : 0.28;
    const f0 = high ? 270 : 198;
    const f1 = high ? 196 : 142;

    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f0 * 1.15, time);
    osc.frequency.exponentialRampToValueAtTime(f0, time + 0.014);
    osc.frequency.exponentialRampToValueAtTime(f1, time + 0.125);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.0025);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.145);

    osc.connect(env);
    const cleanup = this.routeMusicVoice(env, pan, false, 0.20, 0, true);
    this.trackSource(osc, cleanup);
    osc.start(time);
    osc.stop(time + 0.165);

    if (this.mixMode === 'modern' && this.musicDrumBus) {
      this.playTransientNoise(this.musicDrumBus, 1250, 1.8, 0.018, peak * 0.35, time);
    }
  }

  /** Authentic TR-808 / brass funk-rock cowbell (`b`). */
  private playCowbell(time: number, peak: number): void {
    if (!this.ctx) return;
    const modern = this.mixMode === 'modern';
    const bp = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(960, time);
    bp.Q.value = 2.6;

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.095);

    const o1 = this.ctx.createOscillator();
    this.applyOscWave(o1, 'square');
    o1.frequency.setValueAtTime(545, time);
    o1.connect(bp);

    let o2: OscillatorNode | null = null;
    if (!this.isLowCpu() && this.activeOscCount < this.getMaxMusicOscs() - 3) {
      o2 = this.ctx.createOscillator();
      this.applyOscWave(o2, 'square');
      o2.frequency.setValueAtTime(815, time);
      o2.connect(bp);
    }

    bp.connect(env);
    const cleanup = this.routeMusicVoice(env, modern ? 0.26 : 0, false, 0.18, 0, true);
    cleanup.push(bp);
    this.trackSource(o1, cleanup);
    o1.start(time);
    o1.stop(time + 0.11);
    if (o2) {
      this.trackSource(o2);
      o2.start(time);
      o2.stop(time + 0.11);
    }
  }

  /** Warm bronze ride-bell shimmer (`w`, zero harsh square-FM screech). */
  private playRideBell(time: number, peak: number): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const modern = this.mixMode === 'modern';

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(6400, time);
    bp.Q.value = 1.1;
    const nEnv = this.ctx.createGain();
    nEnv.gain.setValueAtTime(0.0001, time);
    nEnv.gain.linearRampToValueAtTime(peak * 0.44, time + 0.002);
    nEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.10);
    src.connect(bp);
    bp.connect(nEnv);
    const nClean = this.routeMusicVoice(nEnv, modern ? 0.32 : 0, false, 0.20, 0, true);
    nClean.push(bp);
    this.trackSource(src, nClean);
    src.start(time);
    src.stop(time + 0.12);

    if (modern && !this.isLowCpu() && this.activeOscCount < this.getMaxMusicOscs() - 4) {
      const m1 = this.ctx.createOscillator();
      const m2 = this.ctx.createOscillator();
      const fmGain = this.ctx.createGain();
      const bellBp = this.ctx.createBiquadFilter();
      const bEnv = this.ctx.createGain();
      m1.type = 'sine';
      m2.type = 'triangle';
      m1.frequency.setValueAtTime(520, time);
      m2.frequency.setValueAtTime(758, time);
      fmGain.gain.setValueAtTime(340, time);
      bellBp.type = 'bandpass';
      bellBp.frequency.setValueAtTime(2400, time);
      bellBp.Q.value = 2.4;
      bEnv.gain.setValueAtTime(0.0001, time);
      bEnv.gain.linearRampToValueAtTime(peak * 0.38, time + 0.002);
      bEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.088);
      m2.connect(fmGain);
      fmGain.connect(m1.frequency);
      m1.connect(bellBp);
      bellBp.connect(bEnv);
      const bClean = this.routeMusicVoice(bEnv, 0.32, false, 0.18, 0, true);
      bClean.push(fmGain, bellBp);
      this.trackSource(m1, bClean);
      this.trackSource(m2);
      m1.start(time);
      m2.start(time);
      m1.stop(time + 0.105);
      m2.stop(time + 0.105);
    }
  }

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
    filter.frequency.setValueAtTime(modern ? 1320 : 1420, time);
    filter.Q.value = 1.45;
    const env = this.ctx.createGain();

    env.gain.setValueAtTime(0.0001, time);
    for (let k = 0; k < offsets.length; k++) {
      const st = time + offsets[k];
      const last = k === offsets.length - 1;
      const amp = peak * (last ? 0.92 : 0.62);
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
    const cleanup = this.routeMusicVoice(env, modern ? 0.14 : 0, false, 0.28, 0, true);
    cleanup.push(filter);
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

    // Silky band-limited bronze hi-hat (tucked softly above 6.8kHz, zero 3-6kHz bite!)
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(modern ? Math.min(8200, cutoff) : Math.min(7200, cutoff), time);
    filter.Q.value = 0.9;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak * 0.72, time + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(filter);
    filter.connect(env);
    const cleanup = this.routeMusicVoice(env, pan, false, open ? 0.14 : 0.04, 0, true);
    cleanup.push(filter);
    this.trackSource(src, cleanup);
    src.start(time);
    src.stop(time + dur + 0.015);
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
    const cleanup = this.routeMusicVoice(env, pan, false, 0.24, 0, true);
    this.trackSource(osc, cleanup);
    osc.start(time);
    osc.stop(time + 0.185);
  }

  /** Warm bronze crash cymbal from 1 noise BufferSource (Pi-safe, zero harsh 3.8kHz spike!). */
  private playCrash(time: number, peak: number): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const modern = this.mixMode === 'modern';
    const dur = modern ? 0.56 : 0.36;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const env = this.ctx.createGain();
    const extra: AudioNode[] = [];

    if (modern) {
      const airBp = this.ctx.createBiquadFilter();
      airBp.type = 'bandpass';
      airBp.frequency.setValueAtTime(6400, time);
      airBp.Q.value = 0.85;

      src.connect(airBp);
      airBp.connect(env);
      extra.push(airBp);
    } else {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(5600, time);
      filter.Q.value = 0.85;
      src.connect(filter);
      filter.connect(env);
      extra.push(filter);
    }

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak * (modern ? 0.52 : 0.65), time + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    const cleanup = this.routeMusicVoice(env, 0.30, false, 0.28, 0.08, true);
    cleanup.push(...extra);
    this.trackSource(src, cleanup);
    src.start(time);
    src.stop(time + dur + 0.03);
  }
}

export const fmSynth = new FmSynthEngine();
